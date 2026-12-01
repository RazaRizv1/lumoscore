// ADMIN XRPL payout fix (RAZA 2026-12-02 "Yes, deploy admin"). The 01:32 round paid 13 wallets, then hit row 14 --
// raFCDs...vvVj, the PAYING wallet itself (it earns LP rewards too). The ledger refuses a payment to yourself, the loop
// read the error as a cancel and stopped, and after a reload every row showed "pending" again, so pressing Send
// would have paid the first 13 twice. Now sendXrpl:
//   1. leaves out the paying wallet ("This is the paying wallet: nothing to send."),
//   2. reads the paying wallet's own history on the ledger first and marks every wallet it already paid a
//      "LumosCore: LUMOS rewards" payment in the last 10 days as sent -- if that read fails, NOTHING is sent.
// Applies the same replacement to _tools/_adminrewards.js (source, where the page text is a JS string, so
// "—" is written "\\u2014") and to every dist-admin page in place. Idempotent. Run: node _tools/_adminxrplpaid.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MARK = 'xPaidFrom(';
const NEW = [
  '// Payments this wallet already made for a round, read from the ledger: {destination: hash}. A round is paid',
  '// once per fortnight, so 10 days back covers the round being paid now and never the one before it. A failed read',
  '// is an ERROR, not "nothing paid" -- guessing empty here is exactly how a resumed round pays people twice.',
  'function xPaidFrom(from){',
  '  var memo=xMemo("LumosCore: LUMOS rewards").Memo.MemoData, since=Date.now()-10*864e5, paid={};',
  '  function page(marker,n){',
  '    var q={account:from,limit:200,forward:false,ledger_index_min:-1,ledger_index_max:-1}; if(marker)q.marker=marker;',
  '    return xrpc("account_tx",q).then(function(d){',
  '      if(!d)throw new Error("Could not read the paying wallet\'s history from the ledger. Nothing was sent, so nobody is paid twice. Try again.");',
  '      var old=false;',
  '      (d.transactions||[]).forEach(function(t){',
  '        var tx=t.tx||t.tx_json||{}, m=t.meta||{}; if(((tx.date||0)+946684800)*1000<since){ old=true; return; }',
  '        if(tx.TransactionType!=="Payment"||tx.Account!==from||m.TransactionResult!=="tesSUCCESS")return;',
  '        var a=tx.Amount||tx.DeliverMax; if(!a||a.currency!==X_CUR||a.issuer!==X_ISSUER)return;',
  '        if(!(tx.Memos||[]).some(function(x){ return x.Memo&&x.Memo.MemoData===memo; }))return;',
  '        if(!paid[tx.Destination])paid[tx.Destination]=t.hash||tx.hash||"paid"; });',
  '      if(old||!d.marker||n>=20)return paid; return page(d.marker,n+1); }); }',
  '  return page(null,1);',
  '}',
  'function sendXrpl(w,due,p){',
  '  return w.addr().then(function(from){',
  '    // The paying wallet can be on the list (it earns rewards like anyone). Paying yourself is refused by the ledger.',
  '    due.forEach(function(r){ if(r.addr===from){ r.hold=true; r.err="This is the paying wallet: nothing to send."; } });',
  '    p.textContent="Checking the ledger for payments already made from "+shortG(from)+"...";',
  '    return xPaidFrom(from).then(function(paid){',
  '      var done=0; due.forEach(function(r){ if(!r.hold&&!r.sent&&paid[r.addr]){ r.sent=true; r.tx=paid[r.addr]; done++; } });',
  '      var todo=due.filter(function(r){ return !r.sent&&!r.hold; }); render();',
  '      var i=0, stop=null;',
  '      function step(){',
  '        if(i>=todo.length||stop)return stop?Promise.reject(stop):Promise.resolve();',
  '        var r=todo[i];',
  '        p.textContent=(done?done+" already paid (skipped). ":"")+"Payment "+(i+1)+" of "+todo.length+" - "+num(r.total)+" LUMOS to "',
  '          +shortG(r.addr)+" - approve in GemWallet...";',
  '        var tx={TransactionType:"Payment",Account:from,Destination:r.addr,',
  '          Amount:{currency:X_CUR,issuer:X_ISSUER,value:r.total.toFixed(6)},',
  '          Memos:[xMemo("LumosCore: LUMOS rewards")]};',
  '        return w.submit(tx).then(function(hash){',
  '          r.sent=true; r.tx=hash;',
  '        }).catch(function(e){',
  '          var m=(e&&e.message)||String(e);',
  '          if(/reject|cancel|denied|did not respond|not installed/i.test(m)){ stop=new Error(m); return; }',
  '          r.err=m;',
  '        }).then(function(){ render(); i++; return step(); }); }',
  '      return step(); }); });',
  '}',
].join('\n');
const START = 'function sendXrpl(w,due,p){';
function patch(file, esc) {
  let s = fs.readFileSync(file, 'utf8');
  if (s.indexOf(MARK) >= 0) return 'already';
  const a = s.indexOf(START); if (a < 0) return 'no block';
  // The end is the first line that is just "}" -- dist-admin pages use CRLF, the source LF.
  const mm = /\r?\n\}\r?\n/.exec(s.slice(a)); if (!mm) throw new Error('no end in ' + file);
  const b = a + mm.index, crlf = mm[0].charAt(0) === '\r';
  let body = esc ? NEW.split('\\').join('\\\\') : NEW;
  if (crlf) body = body.split('\n').join('\r\n');
  s = s.slice(0, a) + body + s.slice(b + mm[0].indexOf('}') + 1);
  fs.writeFileSync(file, s); return 'patched';
}
console.log('_tools/_adminrewards.js', patch(path.join(ROOT, '_tools/_adminrewards.js'), true));
const D = path.join(ROOT, 'dist-admin'); const tally = {};
for (const f of fs.readdirSync(D).filter((x) => x.endsWith('.html'))) { const r = patch(path.join(D, f), false); tally[r] = (tally[r] || 0) + 1; }
console.log('dist-admin', JSON.stringify(tally));
