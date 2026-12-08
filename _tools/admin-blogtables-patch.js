// Blog TABLES in the admin editor (RAZA 2026-12-04: "lets also add a table in lumoscore blogs").
//
// One set of string edits, applied to BOTH the source (_tools/_adminblogs.js) and the three live admin pages
// (dist-admin/lumoscore-admin-blogs{,-dark,-mobile}.html). The live pages are patched IN PLACE rather than rebuilt
// from the source, because the source carries an unreleased change (the cut-at-a-word slugify) that is not live
// on admin, and rebuilding would ship it along. Idempotent: a page that already has the marker is skipped.
// Each anchor must occur exactly once, or the file is left alone and the run fails.
//
//   node _tools/admin-blogtables-patch.js            -> patch source + dist-admin
//   node _tools/admin-blogtables-patch.js --check    -> report only
//
// Also: functions/lxapi/blog.js (server allowlist) gets table/thead/tbody/tr/th/td. That file ships with
// `npm run deploy:admin` (the admin host is the only place posts are written).
//
// Inside the editor SCRIPT (a template literal in the source): no backticks, no backslash escapes.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MARK = 'lxbTblTools';

const TOOLBAR_OLD = '<button type="button" data-cmd="image" title="Insert an image">Image</button>';
const TOOLBAR_NEW = TOOLBAR_OLD + '\n'
  + '              <button type="button" data-cmd="table" title="Insert a table">Table</button>\n'
  + '              <span class="lxb-tt" id="lxbTblTools" hidden>'
  + '<button type="button" data-cmd="trow" title="Add a row below">+ Row</button>'
  + '<button type="button" data-cmd="tcol" title="Add a column to the right">+ Column</button>'
  + '<button type="button" data-cmd="trowdel" title="Remove this row">&minus; Row</button>'
  + '<button type="button" data-cmd="tcoldel" title="Remove this column">&minus; Column</button>'
  + '<button type="button" data-cmd="tdel" title="Remove the whole table">Delete table</button></span>';

const CSS_OLD = '.lxb-body img.lxb-uploading{opacity:.45;filter:grayscale(1)}';
const CSS_NEW = CSS_OLD + '\n'
  + '.lxb-tt{display:inline-flex;flex-wrap:wrap;gap:6px;padding-left:8px;border-left:1px solid var(--border)}\n'
  + '.lxb-tt[hidden]{display:none}\n'
  + '.lxb-body table{width:100%;border-collapse:collapse;margin:14px 0;font-size:14px;line-height:1.5}\n'
  + '.lxb-body th,.lxb-body td{border:1px solid var(--border);padding:7px 10px;min-width:70px;text-align:left;vertical-align:top}\n'
  + '.lxb-body th{background:rgba(127,127,140,.12);font-weight:700}';

const OK_OLD = 'var OK={P:1,H2:1,H3:1,UL:1,OL:1,LI:1,BLOCKQUOTE:1,A:1,STRONG:1,EM:1,BR:1,B:1,I:1,IMG:1,FIGURE:1,FIGCAPTION:1};';
const OK_NEW = 'var OK={P:1,H2:1,H3:1,UL:1,OL:1,LI:1,BLOCKQUOTE:1,A:1,STRONG:1,EM:1,BR:1,B:1,I:1,IMG:1,FIGURE:1,FIGCAPTION:1,'
  + 'TABLE:1,THEAD:1,TBODY:1,TR:1,TH:1,TD:1};';

const BLOCK_OLD = 'var BLOCK={P:1,H2:1,H3:1,UL:1,OL:1,BLOCKQUOTE:1,IMG:1,FIGURE:1};';
const BLOCK_NEW = [
  '// TABLE CELLS hold inline text only. Enter inside a cell makes a div (mapped to p above), and a p in a cell',
  '// would carry the article paragraph margin into the table -- so paragraphs in a cell become line breaks.',
  '  [].slice.call(doc.querySelectorAll("td,th")).forEach(function(c){',
  '    [].slice.call(c.querySelectorAll("p,h2,h3,blockquote")).forEach(function(p){',
  '      var f=document.createDocumentFragment(); while(p.firstChild)f.appendChild(p.firstChild);',
  '      if(p.previousSibling)f.insertBefore(document.createElement("br"),f.firstChild);',
  '      p.parentNode.replaceChild(f,p); });',
  '    while(c.lastChild&&((c.lastChild.nodeType===1&&c.lastChild.tagName==="BR")||(c.lastChild.nodeType===3&&!c.lastChild.textContent.trim())))c.removeChild(c.lastChild);',
  '  });',
  '  [].slice.call(doc.querySelectorAll("tr")).forEach(function(r){ if(!r.cells.length)r.parentNode.removeChild(r); });',
  '  [].slice.call(doc.querySelectorAll("table")).forEach(function(t){ if(!t.rows.length)t.parentNode.removeChild(t); });',
  '  // The empty line the Table button leaves after a table, when nothing was ever typed into it.',
  '  while(doc.lastChild&&doc.lastChild.nodeType===1&&doc.lastChild.tagName==="P"&&!doc.lastChild.textContent.trim()&&!doc.lastChild.querySelector("img"))doc.removeChild(doc.lastChild);',
  '  var BLOCK={P:1,H2:1,H3:1,UL:1,OL:1,BLOCKQUOTE:1,IMG:1,FIGURE:1,TABLE:1};',
].join('\n');

const SYNC_OLD = 'var tl=q("#lxbTools"); if(!tl)return;';
const SYNC_NEW = SYNC_OLD + ' var tt=q("#lxbTblTools"); if(tt){ var inT=!!tblCell(); if(tt.hidden===inT)tt.hidden=!inT; }';

const ON_OLD = '    on.link=upTag("A");';
const ON_NEW = ON_OLD + '\n    on.table=!!tblCell();';

const CMD_OLD = 'else if(name==="image"){ saveSel(); var fi=q("#lxbBodyFile"); if(fi){ fi.value=""; fi.click(); } }';
const CMD_NEW = CMD_OLD + '\n    else if(Object.prototype.hasOwnProperty.call(TBL,name))TBL[name]();';

const FN_OLD = 'function cmd(name){';
const FN_NEW = [
  '// ---- tables -------------------------------------------------------------------------------------',
  '// Table inserts a grid with a header row. The row and column buttons show only while the caret is in a',
  '// table. Plain DOM edits, because browsers have no execCommand for tables. Tab moves to the next cell;',
  '// Tab in the last cell adds a row.',
  'function tblCell(){',
  '  var b=q("#lxbBody"), n=selNode();',
  '  while(n&&n!==b){ if(n.tagName==="TD"||n.tagName==="TH")return n; n=n.parentNode; }',
  '  return null;',
  '}',
  'function caretIn(el){',
  '  try{ var b=q("#lxbBody"); if(b)b.focus();',
  '    var r=document.createRange(); r.selectNodeContents(el); r.collapse(true);',
  '    var s=window.getSelection(); s.removeAllRanges(); s.addRange(r); saveSel(); }catch(_){}',
  '}',
  'function tblMake(rows){',
  '  var n=0; rows.forEach(function(r){ n=Math.max(n,r.length); });',
  '  var h="<table><thead><tr>", i, j;',
  '  for(i=0;i<n;i++)h+="<th>"+(rows[0][i]?esc(rows[0][i]):"<br>")+"</th>";',
  '  h+="</tr></thead><tbody>";',
  '  for(j=1;j<rows.length;j++){ h+="<tr>"; for(i=0;i<n;i++)h+="<td>"+(rows[j][i]?esc(rows[j][i]):"<br>")+"</td>"; h+="</tr>"; }',
  '  return h+"</tbody></table>";',
  '}',
  'function tblBlank(c,r){ var rows=[], j, i; for(j=0;j<r;j++){ var x=[]; for(i=0;i<c;i++)x.push(""); rows.push(x); } return rows; }',
  'function tblInsert(html,after){',
  '  var id="lxbt"+Date.now();',
  '  document.execCommand("insertHTML",false,html.replace("<table>","<table id=\'"+id+"\'>")+"<p><br></p>");',
  '  var t=document.getElementById(id); if(!t)return;',
  '  t.removeAttribute("id"); var f=after?t.nextElementSibling:t.querySelector("th,td"); if(f)caretIn(f);',
  '}',
  'var TBLWS=new RegExp("["+String.fromCharCode(32,9,10,13,160)+"]+","g");',
  '// Pasting a table from Google Sheets, Excel or a web page keeps it as a table (text only, first row as',
  '// the header). Everything else still pastes as plain text.',
  'function pastedTable(cd){',
  '  try{',
  '    if(!cd||tblCell())return "";',
  '    var h=cd.getData("text/html")||""; if(h.toLowerCase().indexOf("<table")<0)return "";',
  '    var t=new DOMParser().parseFromString(h,"text/html").querySelector("table"); if(!t)return "";',
  '    var rows=[].slice.call(t.rows).slice(0,60).map(function(r){',
  '      return [].slice.call(r.cells).slice(0,10).map(function(c){ return (c.textContent||"").replace(TBLWS," ").trim(); }); })',
  '      .filter(function(r){ return r.join("").length>0; });',
  '    if(!rows.length)return "";',
  '    if(rows.length===1)rows.push(rows[0].map(function(){ return ""; }));',
  '    return tblMake(rows);',
  '  }catch(_){ return ""; }',
  '}',
  'var TBL={',
  '  table:function(){',
  '    if(tblCell())return;',
  '    saveSel();',
  '    var v=prompt("Table size: columns x rows (the first row is the header)","3 x 4");',
  '    if(v==null)return;',
  '    var m=String(v).match(/([0-9]+)[^0-9]+([0-9]+)/);',
  '    var c=m?Math.max(1,Math.min(8,+m[1])):3, r=m?Math.max(2,Math.min(40,+m[2])):4;',
  '    restoreSel();',
  '    tblInsert(tblMake(tblBlank(c,r)));',
  '  },',
  '  trow:function(){',
  '    var c=tblCell(); if(!c)return;',
  '    var row=c.parentNode, t=row.parentNode.parentNode, n=0, i;',
  '    [].slice.call(t.rows).forEach(function(r){ n=Math.max(n,r.cells.length); });',
  '    var tr=document.createElement("tr");',
  '    for(i=0;i<n;i++){ var d=document.createElement("td"); d.appendChild(document.createElement("br")); tr.appendChild(d); }',
  '    if(row.parentNode.tagName==="THEAD"){',
  '      var tb=t.tBodies[0]; if(!tb){ tb=document.createElement("tbody"); t.appendChild(tb); }',
  '      tb.insertBefore(tr,tb.firstChild);',
  '    } else row.parentNode.insertBefore(tr,row.nextSibling);',
  '    caretIn(tr.cells[0]);',
  '  },',
  '  tcol:function(){',
  '    var c=tblCell(); if(!c)return;',
  '    var at=c.cellIndex, row=c.parentNode, t=row.parentNode.parentNode, mine=null;',
  '    [].slice.call(t.rows).forEach(function(r){',
  '      var d=document.createElement(r.parentNode.tagName==="THEAD"?"th":"td"); d.appendChild(document.createElement("br"));',
  '      r.insertBefore(d,r.cells[at+1]||null); if(r===row)mine=d; });',
  '    if(mine)caretIn(mine);',
  '  },',
  '  trowdel:function(){',
  '    var c=tblCell(); if(!c)return;',
  '    var row=c.parentNode, at=c.cellIndex;',
  '    if(row.parentNode.tagName==="THEAD"){ status("The header row stays. Use Delete table to remove the whole table."); return; }',
  '    var t=row.parentNode.parentNode, near=row.nextElementSibling||row.previousElementSibling;',
  '    row.parentNode.removeChild(row);',
  '    if(!near)near=t.rows[0];',
  '    if(near&&near.cells.length)caretIn(near.cells[Math.min(at,near.cells.length-1)]);',
  '  },',
  '  tcoldel:function(){',
  '    var c=tblCell(); if(!c)return;',
  '    var at=c.cellIndex, row=c.parentNode, t=row.parentNode.parentNode;',
  '    if(row.cells.length<2){ TBL.tdel(); return; }',
  '    [].slice.call(t.rows).forEach(function(r){ if(r.cells[at])r.deleteCell(at); });',
  '    caretIn(row.cells[Math.min(at,row.cells.length-1)]);',
  '  },',
  '  tdel:function(){',
  '    var c=tblCell(); if(!c)return;',
  '    var t=c.parentNode.parentNode.parentNode;',
  '    if(!confirm("Delete this table?"))return;',
  '    var p=document.createElement("p"); p.appendChild(document.createElement("br"));',
  '    t.parentNode.replaceChild(p,t); caretIn(p);',
  '  }',
  '};',
  FN_OLD,
].join('\n');

const BD_OLD = 'var bd=q("#lxbBody"); if(bd&&!bd.__lx){ bd.__lx=1; bd.addEventListener("input",wordCount);';
const BD_NEW = BD_OLD + '\n'
  + '    bd.addEventListener("keydown",function(e){ if(e.key!=="Tab")return; var c=tblCell(); if(!c)return; e.preventDefault();\n'
  + '      var all=[].slice.call(c.parentNode.parentNode.parentNode.querySelectorAll("th,td")), i=all.indexOf(c);\n'
  + '      if(e.shiftKey){ if(i>0)caretIn(all[i-1]); return; }\n'
  + '      if(i<all.length-1)caretIn(all[i+1]); else TBL.trow(); syncTools(); });';

const PASTE_OLD = 'bd.addEventListener("paste",function(e){ try{ var t=(e.clipboardData||window.clipboardData).getData("text/plain");';
const PASTE_NEW = 'bd.addEventListener("paste",function(e){ try{ var tm=pastedTable(e.clipboardData||window.clipboardData);\n'
  + '      if(tm){ e.preventDefault(); tblInsert(tm,true); wordCount(); return; }\n'
  + '      var t=(e.clipboardData||window.clipboardData).getData("text/plain");';

// [old, new, desktopOnly]
const PAIRS = [
  [TOOLBAR_OLD, TOOLBAR_NEW, true], [CSS_OLD, CSS_NEW], [OK_OLD, OK_NEW], [BLOCK_OLD, BLOCK_NEW],
  [SYNC_OLD, SYNC_NEW], [ON_OLD, ON_NEW], [CMD_OLD, CMD_NEW], [FN_OLD, FN_NEW], [BD_OLD, BD_NEW], [PASTE_OLD, PASTE_NEW],
];

function patch(file, isPage, check) {
  let s = fs.readFileSync(file, 'utf8');
  if (s.indexOf(MARK) >= 0 || s.indexOf('function tblCell(){') >= 0) return 'already patched';
  const mobile = /-mobile\.html$/.test(file);
  const eol = isPage && s.indexOf('\r\n') >= 0 ? '\r\n' : '\n';
  let n = 0;
  for (const [o, nw, deskOnly] of PAIRS) {
    if (deskOnly && mobile) continue;
    const c = s.split(o).length - 1;
    if (c !== 1) throw new Error(path.basename(file) + ': anchor x' + c + ': ' + o.slice(0, 60));
    const rep = nw.split('\n').join(eol);
    s = s.split(o).join(rep); n++;
  }
  // In the source the editor SCRIPT is a template literal: a backtick or ${ in the new code would break it.
  if (!isPage && /[`]|\$\{/.test(PAIRS.map((p) => p[1]).join(''))) throw new Error('backtick or ${ in new code');
  if (!check) fs.writeFileSync(file, s);
  return n + ' edits';
}

const check = process.argv.includes('--check');
const out = [];
out.push('_adminblogs.js: ' + patch(path.join(ROOT, '_tools/_adminblogs.js'), false, check));
for (const f of ['lumoscore-admin-blogs.html', 'lumoscore-admin-blogs-dark.html', 'lumoscore-admin-blogs-mobile.html'])
  out.push(f + ': ' + patch(path.join(ROOT, 'dist-admin', f), true, check));
// Server allowlist
const bf = path.join(ROOT, 'functions/lxapi/blog.js');
const SAN_FROM = "'br', 'b', 'i', 'img', 'figure', 'figcaption']);";
const SAN_TO = "'br', 'b', 'i', 'img', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tr', 'th', 'td']);";
let bs = fs.readFileSync(bf, 'utf8');
if (bs.indexOf("'table', 'thead'") >= 0) out.push('blog.js: already patched');
else {
  if (bs.split(SAN_FROM).length !== 2) throw new Error('blog.js anchor not found once');
  if (!check) fs.writeFileSync(bf, bs.split(SAN_FROM).join(SAN_TO));
  out.push('blog.js: allowlist +6 table tags');
}
console.log((check ? '[check] ' : '') + out.join('\n'));
