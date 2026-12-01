// ADMIN Rewards: a "Retry failed (N)" button (RAZA 2026-12-02: "there needs to be a button Retry failed, so that it
// specifically retry to the ones that failed"). It appears beside Send when rows have failed, and sends to those rows
// only (all three chains; XRPL still re-checks the ledger first, so a wallet that did get paid is never paid twice).
// Also: the paying wallet's row now reads "paying wallet" instead of a red "failed".
// Pairs are applied to _tools/_adminrewards.js and every dist-admin page; each must match exactly once. Idempotent.
// Run: node _tools/_adminretryfailed.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MARK = 'lxrRetry';
const RENDER_END = "      +\"<td style='text-align:right'>\"+st+\"</td></tr>\"; }).join(\"\");";
const PAIRS = [
  ['function send(btn){', 'function send(btn,only){'],
  ['var due=rd.rows.filter(function(r){ return !r.sent&&!r.noline&&!r.hold&&r.total>0.0000001; });',
   'var due=rd.rows.filter(function(r){ return !r.sent&&!r.noline&&!r.hold&&r.total>0.0000001&&(!only||r.err); });'],
  ['if(!confirm("Send "+num(tot,0)',
   'if(!confirm((only?"Retry the "+due.length+" failed payment"+(due.length===1?"":"s")+". ":"")+"Send "+num(tot,0)'],
  ['  btn.disabled=true;\n  var p=progress();',
   '  btn.disabled=true; window.__lxrBusy=true; var _sb=q("#lxrSend"); if(_sb)_sb.disabled=true; render();\n  var p=progress();'],
  ['}).then(function(){ btn.disabled=false; paint(); });',
   '}).then(function(){ window.__lxrBusy=false; btn.disabled=false; paint(); });'],
  ['var st=r.sent?"<span class=\'lxr-st sent\'>sent</span>"',
   'var st=r.self?"<span class=\'lxr-st skip\' title=\'The wallet paying this round. A wallet cannot pay itself, so it is sent nothing.\'>paying wallet</span>":r.sent?"<span class=\'lxr-st sent\'>sent</span>"'],
  ['r.hold=true; r.err="This is the paying wallet: nothing to send.";', 'r.hold=true; r.self=true;'],
  [RENDER_END, RENDER_END + '\n' + [
    '  // Retry failed (N): beside Send, only while some row failed; sends to the failed rows only.',
    '  var rb=q("#lxrRetry"), sb=q("#lxrSend"), nf=rd.rows.filter(function(r){ return r.err&&!r.sent&&!r.hold; }).length;',
    '  if(!rb&&sb&&sb.parentNode){ rb=document.createElement("button"); rb.type="button"; rb.id="lxrRetry"; rb.className="adm-btn";',
    '    rb.style.marginRight="8px"; sb.parentNode.insertBefore(rb,sb); rb.addEventListener("click",function(){ send(rb,true); }); }',
    '  if(rb){ rb.style.display=nf?"":"none"; rb.textContent="Retry failed ("+nf+")"; rb.disabled=!!window.__lxrBusy; }',
  ].join('\n')],
];
function patch(file) {
  let s = fs.readFileSync(file, 'utf8');
  if (s.indexOf('function send(btn') < 0) return 'no block';
  if (s.indexOf(MARK) >= 0) return 'already';
  const crlf = s.indexOf('\r\n') >= 0, nl = (x) => (crlf ? x.split('\n').join('\r\n') : x);
  for (const [o, n] of PAIRS) {
    const O = nl(o), c = s.split(O).length - 1;
    if (c !== 1) throw new Error(path.basename(file) + ': expected 1 match, got ' + c + ' for: ' + o.slice(0, 60));
    s = s.split(O).join(nl(n));
  }
  fs.writeFileSync(file, s); return 'patched';
}
console.log('_tools/_adminrewards.js', patch(path.join(ROOT, '_tools/_adminrewards.js')));
const D = path.join(ROOT, 'dist-admin'), tally = {};
for (const f of fs.readdirSync(D).filter((x) => x.endsWith('.html'))) { const r = patch(path.join(D, f)); tally[r] = (tally[r] || 0) + 1; }
console.log('dist-admin', JSON.stringify(tally));
