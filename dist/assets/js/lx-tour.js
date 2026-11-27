/* LumosCore welcome tour (RAZA 2026-11-27).
   DASHBOARD: opens by itself ONCE PER WALLET (RAZA: "even after connecting from a new wallet, the tour doesnt appear"),
   right after that wallet reaches the dashboard -- also when the wallet is switched without a page reload. The dashboard
   sends visitors without a wallet back to the home page, so being here means a wallet is connected.
   STORAGE: only localStorage "lumos.tourSeen" in the visitor's own browser = a JSON list of short one-way codes of the
   wallets that have seen it (not the addresses themselves); nothing is sent anywhere (Privacy policy 04 names it).
   The old value "1" (per-browser, first release) is ignored.
   END: a "You're all set" screen with a confetti burst, then the visitor STAYS on the page (RAZA: "instead of keeping me
   on the dashboard, it takes me to trading main page").
   REPLAY: "Take the tour" button bottom-right on desktop; on phones a "Take the tour" row in the side menu.
   LANDING "/": never opens by itself (no wallet connected there) -- button / menu row only; its end screen offers the
   page's own Launch App button. Network-neutral copy. window.lxOpenTour() opens it. */
(function () {
  if (window.__lxTour) return; window.__lxTour = 1;
  var KEY = 'lumos.tourSeen';
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function here() { var p = location.pathname.replace(/\/+$/, ''); return p === '' ? '/' : p; }
  function code(s) { var h = 2166136261; s = String(s || '').toLowerCase(); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  function seenList() { try { var v = JSON.parse(get(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function seen(addr) { return seenList().indexOf(code(addr)) >= 0; }
  function markSeen(addr) { if (!addr) return; var l = seenList(), c = code(addr); if (l.indexOf(c) < 0) { l.push(c); if (l.length > 50) l = l.slice(-50); set(KEY, JSON.stringify(l)); } }
  function short(a) { a = String(a || ''); return a.length > 14 ? a.slice(0, 5) + '…' + a.slice(-4) : a; }

  var A = { y: '#ffcf5a', c: '#3fd0ea', g: '#1fa968', p: '#a78bfa', b: '#5b8cff' };
  function ring(cx, cy, r, o, dash) { return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="currentColor" stroke-opacity="' + o + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>'; }
  function chip(x, y, w, label, dot) { return '<g><rect x="' + x + '" y="' + y + '" width="' + w + '" height="30" rx="15" fill="var(--lxt-tile)" stroke="var(--border)"/><circle cx="' + (x + 16) + '" cy="' + (y + 15) + '" r="4.5" fill="' + dot + '"/><text x="' + (x + 28) + '" y="' + (y + 20) + '" font-size="12.5" font-weight="600" fill="var(--text)">' + label + '</text></g>'; }
  function tok(cx, cy, r, label, fill) { return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill + '" stroke="var(--lxt-bg)" stroke-width="3"/><text x="' + cx + '" y="' + (cy + r * 0.2) + '" font-size="' + (r * 0.55) + '" font-weight="700" fill="#fff" text-anchor="middle">' + label + '</text>'; }
  // v4: staggered entrance for one piece of a visual (opacity + a small rise); delay in seconds
  function S(d, inner) { return '<g class="lxt-s" style="animation-delay:' + d + 's">' + inner + '</g>'; }
  // one asset row of the wallet visual: coin, name, amount, value
  function row(x, y, col, letter, name, amt, val) {
    var coin = col ? '<circle cx="' + (x + 10) + '" cy="' + y + '" r="10" fill="' + col + '"/><text x="' + (x + 10) + '" y="' + (y + 4) + '" font-size="10" font-weight="800" fill="#fff" text-anchor="middle">' + letter + '</text>'
      : '<image href="/assets/tokens/lumos.png" x="' + x + '" y="' + (y - 10) + '" width="20" height="20"/>';
    return '<line x1="' + x + '" y1="' + (y - 14) + '" x2="' + (x + 352) + '" y2="' + (y - 14) + '" stroke="var(--border)"/>' + coin
      + '<text x="' + (x + 30) + '" y="' + (y + 4) + '" font-size="12" font-weight="700" fill="var(--text)">' + name + '</text>'
      + '<text x="' + (x + 230) + '" y="' + (y + 4) + '" font-size="11.5" font-weight="600" fill="var(--text-soft)" text-anchor="end">' + amt + '</text>'
      + '<text x="' + (x + 352) + '" y="' + (y + 4) + '" font-size="12" font-weight="700" fill="var(--text)" text-anchor="end">' + val + '</text>';
  }
  var VIS = {
    welcome: '<svg viewBox="0 0 440 180"><g class="lxt-spin">' + ring(220, 90, 76, .07, '1 9') + '</g>' + ring(220, 90, 58, .1) + '<circle cx="220" cy="90" r="44" fill="var(--lxt-tile)" stroke="var(--border)"/><image href="/assets/tokens/lumos.png" x="190" y="60" width="60" height="60"/>'
      + '<g class="lxt-float"><circle cx="318" cy="46" r="5" fill="' + A.y + '"/><circle cx="128" cy="138" r="4" fill="' + A.c + '"/><circle cx="316" cy="142" r="3.5" fill="' + A.g + '"/><circle cx="118" cy="50" r="3" fill="' + A.p + '"/></g></svg>',
    trade: '<svg viewBox="0 0 440 180"><rect x="40" y="26" width="360" height="128" rx="16" fill="var(--lxt-tile)" stroke="var(--border)"/>'
      + '<path d="M62 126 L102 114 L138 120 L176 96 L214 102 L252 76 L290 84 L330 60 L378 52 L378 142 L62 142Z" fill="' + A.g + '" fill-opacity=".08"/>'
      + '<path class="lxt-draw" d="M62 126 L102 114 L138 120 L176 96 L214 102 L252 76 L290 84 L330 60 L378 52" fill="none" stroke="' + A.g + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle class="lxt-pop" cx="378" cy="52" r="5" fill="' + A.g + '"/>'
      + '<g class="lxt-pop2" transform="translate(58 42)"><rect width="128" height="34" rx="17" fill="var(--lxt-bg)" stroke="var(--border)"/><circle cx="17" cy="17" r="10" fill="#2775ca"/><circle cx="33" cy="17" r="10" fill="' + A.p + '" stroke="var(--lxt-bg)" stroke-width="2"/><text x="50" y="22" font-size="12.5" font-weight="700" fill="var(--text)">Best route</text></g>'
      // v4 (RAZA 2026-11-27 "mention that 0.2% only and 0.1% with 250,000 LUMOS")
      + '<g transform="translate(236 104)">' + S(1.0, '<rect width="150" height="40" rx="12" fill="var(--lxt-bg)" stroke="var(--border)"/><text x="14" y="18" font-size="13.5" font-weight="800" fill="var(--text)">0.2% fee</text><text x="14" y="32" font-size="9.5" font-weight="600" fill="var(--text-soft)">0.1% with 250,000 LUMOS</text>') + '</g></svg>',
    pools: '<svg viewBox="0 0 440 180">' + ring(220, 82, 70, .06) + '<g class="lxt-float">' + tok(194, 82, 38, 'A', '#2775ca') + tok(246, 82, 38, 'B', '#7c5cff') + '</g>'
      + '<rect x="110" y="142" width="220" height="10" rx="5" fill="var(--lxt-tile)" stroke="var(--border)"/><rect class="lxt-grow" x="110" y="142" width="132" height="10" rx="5" fill="' + A.c + '" fill-opacity=".85"/>'
      + '<g class="lxt-pop2">' + chip(318, 24, 96, 'Add', A.g) + chip(26, 24, 112, 'Withdraw', A.y) + '</g></svg>',
    bridge: '<svg viewBox="0 0 440 180"><circle cx="92" cy="104" r="36" fill="var(--lxt-tile)" stroke="var(--border)"/><circle cx="348" cy="104" r="36" fill="var(--lxt-tile)" stroke="var(--border)"/>'
      + '<text x="92" y="109" font-size="13" font-weight="700" fill="var(--text-soft)" text-anchor="middle">From</text><text x="348" y="109" font-size="13" font-weight="700" fill="var(--text-soft)" text-anchor="middle">To</text>'
      + '<path id="lxtArc" class="lxt-flow" d="M128 94 C 182 22, 258 22, 312 94" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round"/>'
      + '<circle r="16" fill="' + A.c + '" fill-opacity=".16"><animateMotion dur="2.4s" repeatCount="indefinite" path="M128 94 C 182 22, 258 22, 312 94"/></circle><circle r="8" fill="' + A.c + '"><animateMotion dur="2.4s" repeatCount="indefinite" path="M128 94 C 182 22, 258 22, 312 94"/></circle>'
      + '<g class="lxt-pop2">' + chip(150, 138, 140, 'Routes compared', A.y) + '</g></svg>',
    // v4 (RAZA 2026-11-27 "I hate the launchpad animation. it doesn't explain anything"): the actual flow -- name a token,
    // press Launch for $25, and it comes out live with its first pool and the minter fee share.
    launch: '<svg viewBox="0 0 440 180"><defs><clipPath id="lxtTc"><rect x="22" y="36" width="0" height="20"><animate attributeName="width" from="0" to="74" begin="0.35s" dur="0.7s" fill="freeze"/></rect></clipPath></defs>'
      + '<g transform="translate(20 18)">' + S(0, '<rect width="182" height="144" rx="14" fill="var(--lxt-tile)" stroke="var(--border)"/>'
        + '<text x="14" y="22" font-size="9.5" font-weight="700" letter-spacing=".08em" fill="var(--text-soft)">NEW TOKEN</text>'
        + '<rect x="12" y="32" width="158" height="28" rx="8" fill="var(--lxt-bg)" stroke="var(--border)"/>'
        + '<text x="24" y="50.5" font-size="12.5" font-weight="700" fill="var(--text)" clip-path="url(#lxtTc)">MYTOKEN</text>'
        + '<rect class="lxt-caret" x="24" y="40" width="1.6" height="14" rx=".8" fill="var(--text)"><animate attributeName="x" from="24" to="89" begin="0.35s" dur="0.7s" fill="freeze"/></rect>')
        + S(0.9, '<rect x="12" y="66" width="158" height="28" rx="8" fill="var(--lxt-bg)" stroke="var(--border)"/><text x="24" y="84.5" font-size="11.5" font-weight="600" fill="var(--text-soft)">Supply  1,000,000</text>')
        + S(1.15, '<g class="lxt-press"><rect x="12" y="104" width="158" height="28" rx="9" fill="#ea6a2c"/><text x="91" y="122.5" font-size="12.5" font-weight="800" fill="#fff" text-anchor="middle">Launch for $25</text></g>')
      + '</g>'
      + S(1.75, '<path d="M210 90 H236 M229 83 L236 90 L229 97" fill="none" stroke="var(--text-soft)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>')
      + '<g transform="translate(244 26)">' + S(1.95, '<rect width="176" height="128" rx="14" fill="var(--lxt-tile)" stroke="var(--border)"/>'
        + '<circle cx="30" cy="32" r="17" fill="#7c5cff"/><text x="30" y="37" font-size="14" font-weight="800" fill="#fff" text-anchor="middle">M</text>'
        + '<text x="56" y="29" font-size="13" font-weight="800" fill="var(--text)">MYTOKEN</text><text x="56" y="44" font-size="10" font-weight="600" fill="var(--text-soft)">Live on the DEX</text>')
        + S(2.25, '<rect x="12" y="62" width="152" height="26" rx="13" fill="rgba(31,169,104,.14)" stroke="rgba(31,169,104,.45)"/><path d="M24 75 l4 4 8-8" fill="none" stroke="' + A.g + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><text x="42" y="79" font-size="11.5" font-weight="700" fill="' + A.g + '">First pool created</text>')
        + S(2.55, '<rect x="12" y="94" width="152" height="26" rx="13" fill="var(--lxt-bg)" stroke="var(--border)"/><circle cx="26" cy="107" r="4.5" fill="' + A.y + '"/><text x="38" y="111" font-size="11.5" font-weight="700" fill="var(--text)">Fee share up to 70%</text>')
      + '</g></svg>',
    // v4 (RAZA: "Wallet animation can be so much better. its just empty"): a portfolio with its value, a chart that draws,
    // assets sliding in, and the rewards badge.
    wallet: '<svg viewBox="0 0 440 180">'
      + S(0, '<rect x="24" y="12" width="392" height="156" rx="16" fill="var(--lxt-tile)" stroke="var(--border)"/>'
        + '<text x="44" y="38" font-size="10.5" font-weight="700" letter-spacing=".06em" fill="var(--text-soft)">PORTFOLIO</text>')
      + S(0.15, '<text x="44" y="64" font-size="23" font-weight="800" fill="var(--text)">$8,405.12</text><rect x="160" y="50" width="52" height="20" rx="10" fill="rgba(31,169,104,.14)"/><text x="186" y="64" font-size="10.5" font-weight="700" fill="' + A.g + '" text-anchor="middle">+2.4%</text>')
      + '<path class="lxt-draw" d="M226 62 L238 58 L248 61 L260 50 L272 53 L284 44 L296 40" fill="none" stroke="' + A.g + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'
      + '<g transform="translate(296 30)">' + S(1.15, '<rect width="114" height="26" rx="13" fill="var(--lxt-bg)" stroke="rgba(31,169,104,.45)"/><circle cx="14" cy="13" r="4" fill="' + A.g + '"/><text x="24" y="17.5" font-size="10.5" font-weight="700" fill="var(--text)">LUMOS rewards</text>') + '</g>'
      + S(0.45, row(44, 90, '#2775ca', 'U', 'USDC', '4,200.00', '$4,200.00'))
      + S(0.6, row(44, 117, null, '', 'LUMOS', '250,000', '$725.12'))
      + S(0.75, row(44, 144, '#3f7bd9', 'E', 'EURC', '3,180.00', '$3,480.00')) + '</svg>',
    mcp: '<svg viewBox="0 0 440 180"><rect x="44" y="18" width="352" height="144" rx="14" fill="var(--lxt-term)" stroke="var(--border)"/>'
      + '<circle cx="64" cy="36" r="4.5" fill="#ff5f57"/><circle cx="80" cy="36" r="4.5" fill="#febc2e"/><circle cx="96" cy="36" r="4.5" fill="#28c840"/>'
      + '<text class="lxt-l1" x="64" y="74" font-size="13" font-family="JetBrains Mono, monospace" fill="#c9c7d1"><tspan fill="' + A.c + '">you</tspan>  swap 100 USDC for LUMOS</text>'
      + '<text class="lxt-l2" x="64" y="100" font-size="13" font-family="JetBrains Mono, monospace" fill="#c9c7d1"><tspan fill="' + A.p + '">agent</tspan> quote ready, best route found</text>'
      + '<g class="lxt-l3"><rect x="64" y="116" width="232" height="28" rx="8" fill="rgba(31,169,104,.14)" stroke="rgba(31,169,104,.45)"/><text x="78" y="134.5" font-size="12.5" font-weight="700" fill="' + A.g + '">Sign in your wallet to finish</text></g></svg>'
  };
  var ICON = {   // small line icons for the step label
    welcome: '<path d="M12 3c.4 4.6 2.4 6.6 7 7-4.6.4-6.6 2.4-7 7-.4-4.6-2.4-6.6-7-7 4.6-.4 6.6-2.4 7-7z"/>',
    trade: '<path d="M7 17V7M7 7l-3 3M7 7l3 3M17 7v10M17 17l-3-3M17 17l3-3"/>',
    pools: '<path d="M12 3s6 6.2 6 10.5A6 6 0 0 1 6 13.5C6 9.2 12 3 12 3z"/>',
    bridge: '<path d="M4 12h16M4 12l4-4M4 12l4 4M20 12l-4-4M20 12l-4 4"/>',
    launch: '<path d="M5 19c1-3 3-5 5-6M14 4c3 0 6 3 6 6-2 4-6 7-9 8l-5-5c1-3 4-7 8-9z"/><circle cx="15" cy="9" r="1.6"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12.5h2"/>',
    mcp: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 10l3 2-3 2M12 15h5"/>'
  };
  var STEPS = [
    ['welcome', 'Welcome', 'Welcome to LumosCore', 'Trade, provide liquidity, launch tokens and move assets across networks, all from your own wallet. Here is a quick look around.'],
    ['trade', 'Trade', 'Swap at the best rate', 'Swap any listed asset. LumosCore compares routes and shows what you get before you sign. The fee is a flat 0.2% per trade, or 0.1% when you hold 250,000 LUMOS.'],
    ['pools', 'Pools', 'Manage your liquidity', 'Add a token pair to a pool, see your position, and withdraw any time.'],
    ['bridge', 'Bridge', 'Move assets across networks', 'Pick a destination and an asset. Every route that gets there is shown with its cost and timing.'],
    ['launch', 'Launchpad', 'Launch your own token', 'Create a token and its first pool in one transaction for just $25, no code needed. As the minter, you receive up to 70% of the fees LumosCore collects on its trades.'],
    ['wallet', 'Wallet and Rewards', 'Everything you hold, in one place', 'See every balance, pool position and open order with its value. Send, receive or swap from the same screen, and follow the LUMOS rewards you collect each round.'],
    ['mcp', 'MCP', 'Let your AI agent help', 'Connect an AI agent to LumosCore. It prepares swaps, quotes and launches, and nothing moves until you sign in your wallet.']
  ];
  var CSS = ':root{--lxt-bg:var(--surface,#131317);--lxt-tile:var(--surface-2,#1a1a1f);--lxt-term:#0b0b0e}'
    + '.lxt-ov{position:fixed;inset:0;z-index:100050;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(6,6,8,.55);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);animation:lxtFade .25s ease both}'
    + 'html[data-theme="light"] .lxt-ov{background:rgba(15,15,20,.24)}'
    + '.lxt-card{position:relative;width:100%;max-width:500px;background:var(--lxt-bg);border:1px solid var(--border);border-radius:24px;box-shadow:0 30px 80px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.04);overflow:hidden;color:var(--text);font-family:"Hanken Grotesk",system-ui,-apple-system,"Segoe UI",sans-serif;animation:lxtUp .34s cubic-bezier(.2,.8,.2,1) both}'
    + 'html[data-theme="light"] .lxt-card{box-shadow:0 30px 60px rgba(15,15,20,.16)}'
    + '.lxt-bar{position:absolute;top:0;left:0;right:0;z-index:2;display:flex;gap:4px;padding:12px 16px 0}.lxt-bar i{flex:1;height:3px;border-radius:3px;background:rgba(140,145,165,.22);overflow:hidden;position:relative}'
    + '.lxt-bar i b{position:absolute;inset:0;width:0;background:var(--text);border-radius:3px}.lxt-bar i.done b{width:100%}.lxt-bar i.on b{animation:lxtFill .5s ease forwards}'
    + '.lxt-vis{position:relative;height:214px;display:flex;align-items:center;justify-content:center;color:var(--text);border-bottom:1px solid var(--border);overflow:hidden}'
    + '.lxt-vis:before{content:"";position:absolute;inset:-40%;background:radial-gradient(30% 35% at 30% 40%,rgba(63,208,234,.16),transparent 70%),radial-gradient(28% 32% at 70% 35%,rgba(167,139,250,.16),transparent 70%),radial-gradient(30% 30% at 55% 75%,rgba(31,169,104,.12),transparent 70%);animation:lxtAur 14s ease-in-out infinite alternate}'
    + 'html[data-theme="light"] .lxt-vis:before{opacity:.7}'
    + '.lxt-vis:after{content:"";position:absolute;inset:0;background-image:radial-gradient(rgba(140,145,165,.16) 1px,transparent 1px);background-size:18px 18px;-webkit-mask-image:radial-gradient(70% 70% at 50% 50%,#000,transparent);mask-image:radial-gradient(70% 70% at 50% 50%,#000,transparent)}'
    + '.lxt-vis svg{position:relative;z-index:1;width:100%;max-width:440px;height:180px;margin-top:14px;font-family:inherit;overflow:visible}'
    + '.lxt-step{animation:lxtIn .32s cubic-bezier(.2,.8,.2,1) both}.lxt-step.back{animation-name:lxtInB}'
    + '.lxt-body{padding:20px 26px 24px}'
    + '.lxt-k{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:600;color:var(--text-soft)}'
    + '.lxt-kl{display:inline-flex;align-items:center;gap:8px;letter-spacing:.06em;text-transform:uppercase}'
    + '.lxt-ki{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;background:var(--lxt-tile);border:1px solid var(--border);color:var(--text)}.lxt-ki svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}'
    + '.lxt-n{font-weight:600;opacity:.7;letter-spacing:.02em;text-transform:none}'
    + '.lxt-skip{border:0;background:transparent;color:var(--text-soft);font:600 13px/1 "Hanken Grotesk",system-ui,-apple-system,"Segoe UI",sans-serif;padding:6px 2px;cursor:pointer}.lxt-skip:hover{color:var(--text)}'
    + '.lxt-t{margin:14px 0 8px;font-size:23px;font-weight:700;letter-spacing:-.02em;line-height:1.2;color:var(--text)}'
    + '.lxt-p{margin:0;font-size:14.5px;line-height:1.62;color:var(--text-muted,var(--text-soft));min-height:47px}'
    + '.lxt-foot{display:flex;align-items:center;justify-content:space-between;margin-top:22px;gap:10px}'
    + '.lxt-btns{display:flex;gap:8px;margin-left:auto}'
    + '.lxt-b{height:42px;padding:0 18px;border-radius:12px;font:700 14px/1 "Hanken Grotesk",system-ui,-apple-system,"Segoe UI",sans-serif;cursor:pointer;border:1px solid var(--border);background:transparent;color:var(--text);display:inline-flex;align-items:center;gap:7px;transition:background .15s,transform .15s}.lxt-b:hover{background:var(--lxt-tile)}.lxt-b:active{transform:scale(.97)}'
    + '.lxt-b.pri{background:var(--accent,#ea6a2c);border-color:var(--accent,#ea6a2c);color:#fff}.lxt-b.pri:hover{filter:brightness(1.07);background:var(--accent,#ea6a2c)}.lxt-b.pri svg{width:15px;height:15px;transition:transform .15s}.lxt-b.pri:hover svg{transform:translateX(2px)}'
    + '.lxt-who{display:inline-flex;align-items:center;gap:7px;height:28px;padding:0 11px;border-radius:999px;background:var(--lxt-tile);border:1px solid var(--border);font:600 12.5px/1 "Hanken Grotesk",system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--text-soft)}.lxt-who i{width:7px;height:7px;border-radius:50%;background:' + A.g + ';box-shadow:0 0 0 3px rgba(31,169,104,.2)}'
    + '.lxt-b:focus-visible,.lxt-skip:focus-visible,.lxt-pill:focus-visible{outline:none;box-shadow:0 0 0 3px rgba(140,145,165,.3)}'
    + '.lxt-done{padding:34px 28px 28px;text-align:center}'
    + '.lxt-check{width:84px;height:84px;margin:6px auto 18px;position:relative}.lxt-check svg{width:84px;height:84px}'
    + '.lxt-check .c1{fill:none;stroke:rgba(31,169,104,.25);stroke-width:3}.lxt-check .c2{fill:none;stroke:' + A.g + ';stroke-width:3;stroke-linecap:round;stroke-dasharray:226;stroke-dashoffset:226;animation:lxtRing .7s .1s ease-out forwards;transform:rotate(-90deg);transform-origin:42px 42px}'
    + '.lxt-check .tk{fill:none;stroke:' + A.g + ';stroke-width:4;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:44;stroke-dashoffset:44;animation:lxtTick .35s .65s ease-out forwards}'
    + '.lxt-check:before{content:"";position:absolute;inset:-14px;border-radius:50%;background:radial-gradient(circle,rgba(31,169,104,.22),transparent 65%);animation:lxtPulse 2.2s .8s ease-in-out infinite}'
    + '.lxt-done .lxt-t{margin-top:0;font-size:26px}.lxt-done .lxt-p{max-width:360px;margin:0 auto;min-height:0}.lxt-done .lxt-btns{justify-content:center;margin:24px 0 0}'
    + '.lxt-conf{position:fixed;inset:0;z-index:100060;pointer-events:none}'
    + '.lxt-pill{position:fixed;right:22px;bottom:calc(22px + env(safe-area-inset-bottom));z-index:100040;display:flex;align-items:center;gap:8px;height:40px;padding:0 15px 0 12px;border-radius:999px;background:var(--lxt-bg);border:1px solid var(--border);color:var(--text);font:600 13.5px/1 "Hanken Grotesk",system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.28);cursor:pointer;animation:lxtUp .4s ease both;transition:transform .15s,border-color .15s}'
    + 'html[data-theme="light"] .lxt-pill{box-shadow:0 8px 22px rgba(15,15,20,.1)}.lxt-pill:hover{border-color:var(--text-soft);transform:translateY(-1px)}.lxt-pill svg{color:' + A.y + '}'
    + '.lxt-flow{animation:lxtDash 1.4s linear infinite}.lxt-tw{animation:lxtTw 2.4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}.lxt-draw{stroke-dasharray:420;animation:lxtDraw 1.1s ease-out both}'
    + '.lxt-grow{transform-origin:110px 147px;animation:lxtGrow .9s ease-out both}.lxt-grow2{transform-origin:84px 0;animation:lxtGrowX .8s ease-out both}'
    + '.lxt-spin{transform-origin:center;transform-box:fill-box;animation:lxtSpin 30s linear infinite}.lxt-float{animation:lxtFloat 4s ease-in-out infinite}'
    + '.lxt-pop{transform-box:fill-box;transform-origin:center;animation:lxtPop .45s .9s cubic-bezier(.3,1.6,.5,1) both}.lxt-pop2{animation:lxtFade .5s .35s ease both}'
    + '.lxt-l1{animation:lxtFade .3s .15s both}.lxt-l2{animation:lxtFade .3s .7s both}.lxt-l3{animation:lxtFade .35s 1.2s both}'
    + '@keyframes lxtFade{from{opacity:0}to{opacity:1}}@keyframes lxtUp{from{opacity:0;transform:translateY(16px) scale(.98)}to{opacity:1;transform:none}}'
    + '@keyframes lxtIn{from{opacity:0;transform:translateX(14px)}to{opacity:1;transform:none}}@keyframes lxtInB{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:none}}'
    + '@keyframes lxtFill{from{width:0}to{width:100%}}@keyframes lxtAur{0%{transform:translate(0,0) rotate(0)}100%{transform:translate(4%,-3%) rotate(8deg)}}'
    + '@keyframes lxtDash{to{stroke-dashoffset:-20}}@keyframes lxtTw{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.6;transform:scale(.88)}}@keyframes lxtDraw{from{stroke-dashoffset:420}to{stroke-dashoffset:0}}'
    + '@keyframes lxtGrow{from{transform:scaleX(0)}to{transform:scaleX(1)}}@keyframes lxtGrowX{from{transform:scaleX(0)}to{transform:scaleX(1)}}@keyframes lxtSpin{to{transform:rotate(360deg)}}'
    + '@keyframes lxtFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}@keyframes lxtPop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:scale(1)}}'
    + '@keyframes lxtRing{to{stroke-dashoffset:0}}@keyframes lxtTick{to{stroke-dashoffset:0}}@keyframes lxtPulse{0%,100%{opacity:.6;transform:scale(1)}50%{opacity:1;transform:scale(1.08)}}'
    + '@media (prefers-reduced-motion:reduce){.lxt-ov,.lxt-card,.lxt-step,.lxt-pill,.lxt-flow,.lxt-tw,.lxt-draw,.lxt-grow,.lxt-grow2,.lxt-spin,.lxt-float,.lxt-pop,.lxt-pop2,.lxt-l1,.lxt-l2,.lxt-l3,.lxt-vis:before,.lxt-check:before{animation:none!important}.lxt-bar i.on b{animation:none;width:100%}.lxt-check .c2,.lxt-check .tk{animation:none;stroke-dashoffset:0}}'
    // v3 (RAZA 2026-11-27 "make the tour more attractive and modernistic"): frosted-glass card with a light hairline edge,
    // and on desktop a SPOTLIGHT on the matching sidebar item with the card gliding beside it.
    + '.lxt-card{background:rgba(22,22,27,.78);-webkit-backdrop-filter:blur(22px) saturate(150%);backdrop-filter:blur(22px) saturate(150%);box-shadow:0 40px 100px -20px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.04)}'
    + '.lxt-card:after{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;z-index:3;background:linear-gradient(160deg,rgba(255,255,255,.28),rgba(255,255,255,.04) 38%,rgba(255,255,255,0) 60%,rgba(255,255,255,.12));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}'
    + 'html[data-theme="light"] .lxt-card{background:rgba(255,255,255,.8);box-shadow:0 40px 90px -24px rgba(15,15,20,.32),0 0 0 1px rgba(15,15,20,.05)}'
    + 'html[data-theme="light"] .lxt-card:after{background:linear-gradient(160deg,rgba(255,255,255,.95),rgba(255,255,255,.2) 40%,rgba(15,15,20,.05))}'
    + '.lxt-t{font-size:25px;letter-spacing:-.025em}'
    + '.lxt-ov.lxt-spotmode{background:transparent;-webkit-backdrop-filter:none;backdrop-filter:none}'
    + '.lxt-spot{position:fixed;border-radius:12px;pointer-events:none;z-index:1;box-shadow:0 0 0 9999px rgba(6,6,8,.64);transition:left .5s cubic-bezier(.2,.8,.2,1),top .5s cubic-bezier(.2,.8,.2,1),width .5s cubic-bezier(.2,.8,.2,1),height .5s cubic-bezier(.2,.8,.2,1);animation:lxtFade .3s ease both}'
    + '.lxt-spot:after{content:"";position:absolute;inset:-3px;border-radius:14px;border:1.5px solid rgba(255,255,255,.75);animation:lxtRingP 1.9s ease-out infinite}'
    + 'html[data-theme="light"] .lxt-spot{box-shadow:0 0 0 9999px rgba(15,15,20,.38)}html[data-theme="light"] .lxt-spot:after{border-color:rgba(255,255,255,.95)}'
    + '.lxt-line{position:fixed;height:1.5px;z-index:1;pointer-events:none;background:linear-gradient(90deg,rgba(255,255,255,.8),rgba(255,255,255,.15));transition:left .5s cubic-bezier(.2,.8,.2,1),top .5s cubic-bezier(.2,.8,.2,1),width .5s cubic-bezier(.2,.8,.2,1)}'
    + '.lxt-line:before{content:"";position:absolute;left:-3px;top:-2.5px;width:6.5px;height:6.5px;border-radius:50%;background:#fff;box-shadow:0 0 10px rgba(255,255,255,.8)}'
    + '.lxt-spotmode .lxt-card{position:fixed;z-index:2;width:440px;max-width:calc(100vw - 32px);animation:none;transition:left .5s cubic-bezier(.2,.8,.2,1),top .5s cubic-bezier(.2,.8,.2,1)}'
    + '.lxt-spotmode .lxt-card{background:rgba(22,22,27,.94)}html[data-theme="light"] .lxt-spotmode .lxt-card{background:rgba(255,255,255,.96)}'
    + '.lxt-ov:not(.lxt-spotmode):before{content:"";position:absolute;width:760px;height:560px;left:50%;top:50%;transform:translate(-50%,-50%);border-radius:50%;pointer-events:none;background:radial-gradient(closest-side,rgba(255,255,255,.07),rgba(255,255,255,0));animation:lxtFade .5s ease both}'
    + '.lxt-spotmode .lxt-vis{height:176px}.lxt-spotmode .lxt-vis svg{height:150px}'
    + '@keyframes lxtRingP{0%{opacity:.95;box-shadow:0 0 0 0 rgba(255,255,255,.45)}100%{opacity:.35;box-shadow:0 0 0 12px rgba(255,255,255,0)}}'
    + '@media (prefers-reduced-motion:reduce){.lxt-spot,.lxt-spot:after,.lxt-line,.lxt-spotmode .lxt-card{animation:none!important;transition:none!important}}'
    // v4 (RAZA 2026-11-27): GREEN progress bar with a moving sheen and glow; smoother step changes; staggered visuals
    + '.lxt-bar{gap:5px;padding:13px 18px 0}.lxt-bar i{height:4px;border-radius:4px;background:rgba(140,145,165,.2)}'
    + '.lxt-bar i b{border-radius:4px;background:linear-gradient(90deg,#14915a,#2fd389 60%,#7cf0b8)}'
    + '.lxt-bar i.on b{box-shadow:0 0 10px rgba(47,211,137,.55);animation:lxtFill .7s cubic-bezier(.22,1,.36,1) forwards}'
    + '.lxt-bar i.on b:after{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(90deg,transparent,rgba(255,255,255,.65),transparent);background-size:40% 100%;background-repeat:no-repeat;animation:lxtSheen 1.8s .7s ease-in-out infinite}'
    + 'html[data-theme="light"] .lxt-bar i{background:rgba(20,22,30,.1)}'
    + '@keyframes lxtSheen{0%{background-position:-40% 0}100%{background-position:140% 0}}'
    + '.lxt-step{animation:lxtIn4 .55s cubic-bezier(.22,1,.36,1) both}.lxt-step.back{animation-name:lxtIn4B}'
    + '.lxt-body .lxt-step .lxt-t{animation:lxtRise .5s .05s cubic-bezier(.22,1,.36,1) both}.lxt-body .lxt-step .lxt-p{animation:lxtRise .5s .12s cubic-bezier(.22,1,.36,1) both}'
    + '@keyframes lxtIn4{from{opacity:0;transform:translateX(18px);filter:blur(4px)}to{opacity:1;transform:none;filter:none}}@keyframes lxtIn4B{from{opacity:0;transform:translateX(-18px);filter:blur(4px)}to{opacity:1;transform:none;filter:none}}'
    + '@keyframes lxtRise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}'
    + '.lxt-s{animation:lxtSIn .6s cubic-bezier(.22,1,.36,1) both}@keyframes lxtSIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}'
    + '.lxt-caret{animation:lxtBlink 1s steps(1) infinite}@keyframes lxtBlink{50%{opacity:0}}'
    + '.lxt-press{transform-box:fill-box;transform-origin:center;animation:lxtPress .45s 1.5s ease both}@keyframes lxtPress{0%,100%{transform:scale(1)}45%{transform:scale(.93)}}'
    + '.lxt-p{min-height:70px}.lxt-foot{align-items:center;flex-wrap:nowrap;column-gap:10px}.lxt-who{flex:0 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:inline-flex}.lxt-btns{flex:0 0 auto}.lxt-who i{flex:0 0 7px}'
    + '@media (prefers-reduced-motion:reduce){.lxt-s,.lxt-caret,.lxt-press,.lxt-bar i.on b:after,.lxt-body .lxt-step .lxt-t,.lxt-body .lxt-step .lxt-p{animation:none!important;opacity:1}}'
    + '@media (max-width:640px){.lxt-ov{align-items:flex-end;padding:0}.lxt-card{max-width:none;border-radius:24px 24px 0 0;padding-bottom:env(safe-area-inset-bottom)}.lxt-vis{height:196px}.lxt-body{padding:18px 20px 24px}.lxt-t{font-size:20px}.lxt-done{padding:30px 22px 26px}@keyframes lxtUp{from{transform:translateY(60px)}to{transform:none}}}';

  var ov = null, idx = 0, dir = 1, prevFocus = null, pill = null, curAddr = null;
  var ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  function isPhone() { return !!document.querySelector('.nb-bar') || window.matchMedia('(max-width: 640px)').matches; }
  function style() { if (document.getElementById('lx-tour-css')) return; var s = document.createElement('style'); s.id = 'lx-tour-css'; s.textContent = CSS; document.head.appendChild(s); }
  function bar(active) { var h = '<div class="lxt-bar" aria-hidden="true">'; for (var j = 0; j < STEPS.length; j++) h += '<i class="' + (j < active ? 'done' : j === active ? 'on' : '') + '"><b></b></i>'; return h + '</div>'; }
  // desktop only: the sidebar row this step is about (null = centred card)
  var NAV = { trade: 'Trade', pools: 'Pools', bridge: 'Bridge', launch: 'Launchpad', wallet: 'Wallet', mcp: 'MCP' };
  function target(key) {
    if (isPhone() || !NAV[key]) return null;
    var side = document.querySelector('aside.nx-side'); if (!side || side.getBoundingClientRect().width < 40) return null;
    var rows = side.querySelectorAll('a'), want = NAV[key].toLowerCase();
    for (var i = 0; i < rows.length; i++) { var t = (rows[i].textContent || '').replace(/\s+/g, ' ').trim().toLowerCase(); var r = rows[i].getBoundingClientRect();
      if (t === want && r.width > 0 && r.height > 0) return rows[i]; }
    return null;
  }
  var lastPos = null;
  function place(el) {
    var card = ov && ov.querySelector('.lxt-card'), spot = ov && ov.querySelector('.lxt-spot'), line = ov && ov.querySelector('.lxt-line');
    if (!card || !spot || !el) return;
    var r = el.getBoundingClientRect(), pad = 6, gap = 30, ch = card.offsetHeight;
    var s = { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
    var cx = s.x + s.w + gap, cy = Math.max(16, Math.min(innerHeight - ch - 16, r.top + r.height / 2 - ch / 2)), ly = r.top + r.height / 2;
    var to = { sx: s.x, sy: s.y, sw: s.w, sh: s.h, cx: cx, cy: cy, ly: ly };
    function put(p) {
      spot.style.left = p.sx + 'px'; spot.style.top = p.sy + 'px'; spot.style.width = p.sw + 'px'; spot.style.height = p.sh + 'px';
      card.style.left = p.cx + 'px'; card.style.top = p.cy + 'px';
      line.style.left = (p.sx + p.sw) + 'px'; line.style.top = p.ly + 'px'; line.style.width = (p.cx - p.sx - p.sw) + 'px';
    }
    if (lastPos) { put(lastPos); void card.offsetHeight; requestAnimationFrame(function () { put(to); }); } else put(to);
    lastPos = to;
  }
  function draw() {
    var st = STEPS[idx], last = idx === STEPS.length - 1, cls = 'lxt-step' + (dir < 0 ? ' back' : '');
    // v4: the connected-wallet chip sits on the button row, vertically centred with the button (it used to float on a
    // line of its own under the text -- RAZA: "connected wallet address on the first slide doesnt look aligned")
    var who = (idx === 0 && curAddr) ? '<span class="lxt-who"><i></i>Connected ' + short(curAddr) + '</span>' : '', addr = '';
    var el = target(st[0]); ov.classList.toggle('lxt-spotmode', !!el); if (!el) lastPos = null;
    ov.innerHTML = (el ? '<i class="lxt-spot" aria-hidden="true"></i><i class="lxt-line" aria-hidden="true"></i>' : '') + '<div class="lxt-card" role="dialog" aria-modal="true" aria-labelledby="lxtT">' + bar(idx)
      + '<div class="lxt-vis"><div class="' + cls + '" style="width:100%;display:flex;justify-content:center">' + VIS[st[0]] + '</div></div>'
      + '<div class="lxt-body"><div class="lxt-k"><span class="lxt-kl"><span class="lxt-ki"><svg viewBox="0 0 24 24">' + ICON[st[0]] + '</svg></span>' + st[1] + ' <b class="lxt-n">' + (idx + 1) + ' / ' + STEPS.length + '</b></span>'
      + '<button type="button" class="lxt-skip" data-a="close">Skip</button></div>'
      + '<div class="' + cls + '"><h3 class="lxt-t" id="lxtT">' + st[2] + '</h3><p class="lxt-p">' + st[3] + '</p>' + addr + '</div>'
      + '<div class="lxt-foot">' + who + '<div class="lxt-btns">' + (idx ? '<button type="button" class="lxt-b" data-a="back">Back</button>' : '')
      + '<button type="button" class="lxt-b pri" data-a="next">' + (idx === 0 ? 'Show me around' : last ? 'Finish' : 'Next') + ARROW + '</button></div></div></div></div>';
    if (el) place(el);
    focusCard();
  }
  function onResize() { if (!ov || ov.querySelector('.lxt-done')) return; var el = target(STEPS[idx][0]); if (el && ov.classList.contains('lxt-spotmode')) { lastPos = null; place(el); } else if (!!el !== ov.classList.contains('lxt-spotmode')) draw(); }
  function focusCard() { var card = ov.querySelector('.lxt-card'); card.setAttribute('tabindex', '-1'); card.style.outline = 'none'; card.focus({ preventScroll: true }); }
  function finish() {
    if (curAddr) markSeen(curAddr);
    ov.classList.remove('lxt-spotmode'); lastPos = null;
    var landing = here() === '/', menuWord = isPhone() ? 'the menu' : 'the Take the tour button';
    var txt = landing ? 'Connect a wallet and everything you just saw is one tap away. You can replay this tour any time from ' + menuWord + '.'
      : 'Your wallet is connected and everything you just saw is one tap away. You can replay this tour any time from ' + menuWord + '.';
    ov.innerHTML = '<div class="lxt-card" role="dialog" aria-modal="true" aria-labelledby="lxtT">' + bar(STEPS.length)
      + '<div class="lxt-done lxt-step"><div class="lxt-check"><svg viewBox="0 0 84 84"><circle class="c1" cx="42" cy="42" r="36"/><circle class="c2" cx="42" cy="42" r="36"/><path class="tk" d="M28 43l9 9 19-19"/></svg></div>'
      + '<h3 class="lxt-t" id="lxtT">' + (landing ? 'Ready when you are' : 'You are all set') + '</h3><p class="lxt-p">' + txt + '</p>'
      + '<div class="lxt-btns">' + (landing ? '<button type="button" class="lxt-b" data-a="close">Close</button><button type="button" class="lxt-b pri" data-a="launch">Get started' + ARROW + '</button>'
        : '<button type="button" class="lxt-b pri" data-a="close">Explore LumosCore' + ARROW + '</button>') + '</div></div></div>';
    focusCard(); confetti();
  }
  // a short burst from the middle of the screen, in the mint page's colours, gone after ~3s
  function confetti() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var cv = document.createElement('canvas'); cv.className = 'lxt-conf'; document.body.appendChild(cv);
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    var g = cv.getContext('2d'); g.scale(dpr, dpr);
    var cols = ['#ea6a2c', '#35c07f', '#ffb547', '#8b7bff', '#3fd0ea', '#ff5b8a'], P = [], ox = W / 2, oy = Math.min(H * 0.42, H - 260);
    for (var i = 0; i < 140; i++) { var a = Math.random() * Math.PI * 2, v = 5 + Math.random() * 9; P.push({ x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 5, w: 5 + Math.random() * 6, h: 8 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[i % cols.length], round: Math.random() < .25 }); }
    var t0 = performance.now();
    (function frame(t) {
      var k = (t - t0) / 1000; g.clearRect(0, 0, W, H);
      for (var j = 0; j < P.length; j++) { var p = P[j]; p.vy += .32; p.vx *= .985; p.vy *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        g.save(); g.globalAlpha = Math.max(0, 1 - Math.max(0, k - 1.8) / 1.2); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c;
        if (p.round) { g.beginPath(); g.arc(0, 0, p.w / 2, 0, 7); g.fill(); } else g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1); g.restore(); }
      if (k < 3.1) requestAnimationFrame(frame); else cv.remove();
    })(t0);
  }
  function close() {
    if (!ov) return; if (curAddr && here() === '/dashboard') markSeen(curAddr);
    ov.remove(); ov = null; lastPos = null; document.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', onResize);
    document.documentElement.style.overflow = ''; showPill(); try { if (prevFocus && prevFocus.focus) prevFocus.focus(); } catch (e) {}
  }
  function onKey(e) {
    if (!ov) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowRight' && !ov.querySelector('.lxt-done')) { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft' && !ov.querySelector('.lxt-done')) { e.preventDefault(); go(-1); }
    else if (e.key === 'Tab') { var f = ov.querySelectorAll('button'); if (!f.length) return; var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  }
  function go(d) { var n = idx + d; if (n < 0) return; dir = d; if (n >= STEPS.length) { finish(); return; } idx = n; draw(); }
  function launch() {   // landing page: use the page's own Launch App button so its normal connect flow runs
    var b = [].slice.call(document.querySelectorAll('a,button')).filter(function (x) { return /^\s*Launch App/.test(x.textContent || '') && !x.closest('.lxt-ov') && x.getBoundingClientRect().width > 0; })[0];
    close(); if (b) b.click(); else location.href = '/dashboard';
  }
  function open() {
    style(); if (ov) return; hidePill(); idx = 0; dir = 1; prevFocus = document.activeElement;
    curAddr = here() === '/dashboard' ? get('lumos.address') : null;
    ov = document.createElement('div'); ov.className = 'lxt-ov';
    ov.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a');
      if (a === 'close') close(); else if (a === 'back') go(-1); else if (a === 'launch') launch(); else go(1); });
    document.body.appendChild(ov); document.documentElement.style.overflow = 'hidden'; document.addEventListener('keydown', onKey, true); window.addEventListener('resize', onResize); draw();
  }
  window.lxOpenTour = open;
  var STAR = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c.4 4.6 2.4 6.6 7 7-4.6.4-6.6 2.4-7 7-.4-4.6-2.4-6.6-7-7 4.6-.4 6.6-2.4 7-7z"/></svg>';
  function showPill() {
    style(); if (isPhone()) { menuItem(); return; }
    if (!pill) { pill = document.createElement('button'); pill.type = 'button'; pill.className = 'lxt-pill'; pill.innerHTML = STAR + 'Take the tour'; pill.addEventListener('click', open); }
    if (!pill.isConnected) document.body.appendChild(pill);
  }
  function hidePill() { if (pill && pill.isConnected) pill.remove(); }
  function menuItem() {
    var menu = document.querySelector('.slide-menu'); if (!menu || menu.querySelector('.lxt-mi')) return;
    // copy the look of the last menu row that has an icon (e.g. LUMOS Token), swap its icon and label;
    // the landing page's menu rows have no icons, so there the last plain text row (Rewards) is copied
    var rows = [].slice.call(menu.querySelectorAll('a')).filter(function (a) { return a.textContent.trim() && !/menu-close/.test(a.className); });
    var links = rows.filter(function (a) { return a.querySelector('svg'); }); if (!links.length) links = rows;
    var ref = links[links.length - 1]; if (!ref) return;
    var a = ref.cloneNode(true); a.classList.add('lxt-mi'); a.classList.remove('lx-mm-on'); a.removeAttribute('aria-current'); a.setAttribute('href', '#');
    var w = document.createTreeWalker(a, NodeFilter.SHOW_TEXT), t, lastT = null; while ((t = w.nextNode())) if (t.nodeValue.trim()) lastT = t;
    if (lastT) lastT.nodeValue = lastT.nodeValue.replace(lastT.nodeValue.trim(), 'Take the tour');
    var ic = a.querySelector('svg'); if (ic) ic.outerHTML = STAR.replace('width="16" height="16"', 'width="' + (ic.getAttribute('width') || 18) + '" height="' + (ic.getAttribute('height') || 18) + '"');
    a.addEventListener('click', function (e) { e.preventDefault(); var c = menu.querySelector('.menu-close'); if (c) c.click(); setTimeout(open, 180); });
    ref.parentNode.insertBefore(a, ref.nextSibling);
  }
  function blocked() { return !!document.querySelector('.modal-overlay.open, .lxw-bd, .lx-lhiw:not([hidden]), .lx-hiw:not([hidden])'); }
  // open for a wallet that has not seen it yet, once nothing else is in the way
  function maybeOpen() {
    var addr = get('lumos.address'); if (!addr || ov) return;
    if (seen(addr)) { showPill(); return; }
    if (blocked()) { var t = 0, iv = setInterval(function () { if (!blocked() || ++t > 20) { clearInterval(iv); if (!blocked() && !seen(get('lumos.address') || '')) open(); else showPill(); } }, 500); return; }
    open();
  }
  function boot() {
    if (here() === '/') { setTimeout(function () { if (here() === '/') showPill(); }, 1200); return; }   // landing: button only
    if (here() !== '/dashboard') return;
    setTimeout(function () {
      if (here() !== '/dashboard') return;   // sent away: no wallet connected
      maybeOpen();
      // a wallet switched on this page without a reload gets its own first-time tour
      var last = get('lumos.address');
      setInterval(function () { var a = get('lumos.address'); if (a && a !== last) { last = a; if (!ov) setTimeout(maybeOpen, 1200); } }, 2000);
    }, 1400);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
