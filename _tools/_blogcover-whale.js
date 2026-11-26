// Network-free cover for the Whale Holder Rewards blog post (RAZA 2026-11-27: "replace the whale cover with a
// network-free one"). Same card kit as the share cards; the old art carried Stellar coin icons.
// Output: dist/assets/blog/lumos-whale-holder-rewards.png
const fs = require('fs'), path = require('path'); const K = require('./_ogkit.js');
if (!K.hasFont()) { console.error('missing font'); process.exit(1); }
const out = path.join(__dirname, '..', 'dist', 'assets', 'blog'); fs.mkdirSync(out, { recursive: true });
const png = K.render(K.card({ eyebrow: 'LUMOS Rewards', title: 'Whale Holders', sub: ['Hold 5,000,000+ LUMOS and receive', 'a share of every round.'],
  chipList: [{ t: '1 share per 5M LUMOS', dot: '#ffcf5a' }, { t: 'Nothing to claim', dot: '#3fd0ea' }], visual: K.VIS.rewards() }));
fs.writeFileSync(path.join(out, 'lumos-whale-holder-rewards.png'), png); console.log('cover', png.length, 'bytes');
