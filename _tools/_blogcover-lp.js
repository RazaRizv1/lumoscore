// Network-free covers for the Native LP and Ecosystem LP rewards blog posts (RAZA 2026-11-27: "replace the other two
// covers too"). Same card kit as the share cards and the whale cover. No network name or coin is drawn.
// Output: dist/assets/blog/lumos-native-lp-rewards.png, dist/assets/blog/lumos-ecosystem-lp-rewards.png
const fs = require('fs'), path = require('path'); const K = require('./_ogkit.js');
if (!K.hasFont()) { console.error('missing font'); process.exit(1); }
const out = path.join(__dirname, '..', 'dist', 'assets', 'blog'); fs.mkdirSync(out, { recursive: true });
const lumos = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'dist', 'assets', 'tokens', 'lumos.png')).toString('base64');
const CARDS = {
  'lumos-native-lp-rewards': { eyebrow: 'LUMOS Rewards', title: 'Native LP', sub: ['Provide liquidity to the native', 'LUMOS pool, rewarded every round.'],
    chipList: [{ t: '1,000,000 LUMOS per round', dot: '#ffcf5a' }, { t: 'Nothing to claim', dot: '#3fd0ea' }], visual: K.VIS.orb() },
  'lumos-ecosystem-lp-rewards': { eyebrow: 'LUMOS Rewards', title: 'Ecosystem LP', sub: ['10 selected LUMOS pools,', '100,000 LUMOS each, every round.'],
    chipList: [{ t: 'Reselected every 6 months', dot: '#ffcf5a' }, { t: 'Nothing to claim', dot: '#3fd0ea' }], visual: K.VIS.pair(lumos, '', 'LUMOS', '10') },
};
for (const [name, c] of Object.entries(CARDS)) { const png = K.render(K.card(c)); fs.writeFileSync(path.join(out, name + '.png'), png); console.log(name, png.length, 'bytes'); }
