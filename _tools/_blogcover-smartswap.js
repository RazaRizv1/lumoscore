// Cover for "Introducing Smart Swap on Stellar" (RAZA 2026-12-08). Same card kit as the other covers. The picture: one swap,
// two routes -- the classic market (dim, above) and a Soroban pool (lit, below) -- and the trade takes the better one.
// Output: argv[2] or ./smart-swap-on-stellar.png
const fs = require('fs'), path = require('path'); const K = require('./_ogkit.js');
if (!K.hasFont()) { console.error('missing font'); process.exit(1); }
const L = 790, R = 1060, Y = 305;
const node = (cx) => '<circle cx="' + cx + '" cy="' + Y + '" r="58" fill="#0d0d10" stroke="#ffffff" stroke-opacity=".16" stroke-width="1.5"/>'
  + '<circle cx="' + cx + '" cy="' + Y + '" r="80" fill="none" stroke="#ffffff" stroke-opacity=".05"/>';
let dots = '';
for (let i = 1; i < 12; i++) { const t = i / 12, x = (1 - t) * (1 - t) * L + 2 * (1 - t) * t * 925 + t * t * R, y = (1 - t) * (1 - t) * Y + 2 * (1 - t) * t * 470 + t * t * Y;
  if (Math.abs(x - 925) > 40) dots += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3" fill="#3fd0ea" fill-opacity="' + (0.35 + 0.5 * Math.sin(Math.PI * t)).toFixed(2) + '"/>'; }
const defs = '<radialGradient id="ssglow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#3fd0ea" stop-opacity=".22"/><stop offset="1" stop-color="#3fd0ea" stop-opacity="0"/></radialGradient>';
const svg = '<circle cx="925" cy="' + Y + '" r="220" fill="url(#ssglow)"/>'
  // classic route: dim, above
  + '<path d="M' + L + ' ' + Y + ' Q925 140 ' + R + ' ' + Y + '" fill="none" stroke="#ffffff" stroke-opacity=".10" stroke-width="2" stroke-dasharray="3 9" stroke-linecap="round"/>'
  // Soroban route: lit, below
  + '<path d="M' + L + ' ' + Y + ' Q925 470 ' + R + ' ' + Y + '" fill="none" stroke="#3fd0ea" stroke-opacity=".55" stroke-width="2.5"/>' + dots
  + node(L) + node(R)
  // left: an arrow in; right: a tick
  + '<path d="M772 ' + Y + ' h34 m-12 -12 l12 12 l-12 12" fill="none" stroke="#dddce2" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>'
  + '<circle cx="' + R + '" cy="' + Y + '" r="15" fill="none" stroke="#dddce2" stroke-width="3.5"/><path d="M1053 ' + Y + ' l5 5 l9 -10" fill="none" stroke="#dddce2" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>'
  // the bolt, on the chosen route
  + '<circle cx="925" cy="388" r="34" fill="#0d0d10" stroke="#3fd0ea" stroke-opacity=".7" stroke-width="1.6"/>'
  + '<path d="M929 366 L912 392 H926 L921 410 L939 383 H925 Z" fill="#3fd0ea"/>';
const png = K.render(K.card({ eyebrow: 'Stellar', title: 'Smart Swap', sub: ['Every swap priced on two markets.', 'You get the better one.'],
  chipList: [{ t: 'Aquarius', dot: '#3fd0ea' }, { t: 'SushiSwap', dot: '#e2557f' }, { t: 'One signature', dot: '#1fa968' }], visual: { defs, svg } }));
const out = process.argv[2] || path.join(process.cwd(), 'smart-swap-on-stellar.png');
fs.writeFileSync(out, png); console.log('cover', out, png.length, 'bytes');
