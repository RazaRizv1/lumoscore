// ADMIN XRPL payout: wait out the node's rate limit instead of failing the row (RAZA 2026-12-02, rpbq...RFQt kept failing:
// GemWallet "Transaction rejected -- rate limit: units quota (2000 per 10s) exhausted, retry in ~15458ms"). The ledger read
// just before the first payment (and the round's own reads) use the same node budget, so the FIRST payments of a run were
// the ones refused. Now a rate-limit error waits the time the node names (+2 s, capped at 60 s) and resends the same payment,
// up to 3 times; nothing was submitted when it is refused, so resending cannot pay twice. Idempotent.
// Run: node _tools/_adminxrplratelimit.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MARK = 'rate.?limit';
const PAIRS = [
  ['      var i=0, stop=null;\n      function step(){\n        if(i>=todo.length||stop)return stop?Promise.reject(stop):Promise.resolve();',
   '      var i=0, stop=null, tries=0;\n      function step(){\n        if(i>=todo.length||stop)return stop?Promise.reject(stop):Promise.resolve();'],
  ['        return w.submit(tx).then(function(hash){\n          r.sent=true; r.tx=hash;\n        }).catch(function(e){\n          var m=(e&&e.message)||String(e);\n          if(/reject|cancel|denied|did not respond|not installed/i.test(m)){ stop=new Error(m); return; }\n          r.err=m;\n        }).then(function(){ render(); i++; return step(); }); }',
   '        return w.submit(tx).then(function(hash){\n          r.sent=true; r.tx=hash; delete r.err;\n        }).catch(function(e){\n          var m=(e&&e.message)||String(e);\n          // The node\'s rate limit: nothing was submitted. Wait the time it names and send the same payment again.\n          if(/rate.?limit|quota/i.test(m)&&tries<3){ tries++; var ms=Math.min(60000,(+((m.match(/retry in ~?(\\d+)/i)||[])[1])||15000)+2000);\n            p.textContent="The XRPL node is busy (rate limit). Waiting "+Math.ceil(ms/1000)+" s, then asking again for "+shortG(r.addr)+"...";\n            return new Promise(function(res){ setTimeout(res,ms); }).then(function(){ return "again"; }); }\n          if(/reject|cancel|denied|did not respond|not installed/i.test(m)){ stop=new Error(m); return; }\n          r.err=m;\n        }).then(function(again){ render(); if(again!=="again"){ i++; tries=0; } return step(); }); }'],
];
function patch(file, esc) {
  let s = fs.readFileSync(file, 'utf8');
  if (s.indexOf('function sendXrpl(') < 0) return 'no block';
  if (new RegExp('/' + MARK.replace(/[.?]/g, (c) => '\\' + c)).test(s) || s.indexOf('rate.?limit|quota') >= 0) return 'already';
  const crlf = s.indexOf('\r\n') >= 0, nl = (x) => (crlf ? x.split('\n').join('\r\n') : x), ex = (x) => (esc ? x.split('\\').join('\\\\') : x);
  for (const [o, n] of PAIRS) {
    const O = nl(ex(o)), c = s.split(O).length - 1;
    if (c !== 1) throw new Error(path.basename(file) + ': expected 1 match, got ' + c + ' for: ' + o.slice(0, 50));
    s = s.split(O).join(nl(ex(n)));
  }
  fs.writeFileSync(file, s); return 'patched';
}
console.log('_tools/_adminrewards.js', patch(path.join(ROOT, '_tools/_adminrewards.js'), true));
const D = path.join(ROOT, 'dist-admin'), tally = {};
for (const f of fs.readdirSync(D).filter((x) => x.endsWith('.html'))) { const r = patch(path.join(D, f), false); tally[r] = (tally[r] || 0) + 1; }
console.log('dist-admin', JSON.stringify(tally));
