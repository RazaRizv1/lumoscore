// Cover for the "Revenue Sharing for Minters" blog post (RAZA 2026-11-27). Same card kit as the share cards, no network
// named (the post applies to every network). Output: dist/assets/blog/revenue-sharing-for-minters.png
const fs = require('fs'), path = require('path'); const K = require('./_ogkit.js');
if (!K.hasFont()) { console.error('missing font'); process.exit(1); }
const out = path.join(__dirname, '..', 'dist', 'assets', 'blog'); fs.mkdirSync(out, { recursive: true });
const png = K.render(K.card({ eyebrow: 'Launchpad', title: 'Revenue Sharing', sub: ['Minters receive up to 70%', 'of the fee on every trade.'],
  chipList: [{ t: 'Paid inside the trade', dot: '#1fa968' }, { t: 'Nothing to claim', dot: '#3fd0ea' }], visual: K.VIS.launch() }));
fs.writeFileSync(path.join(out, 'revenue-sharing-for-minters.png'), png); console.log('cover', png.length, 'bytes');
