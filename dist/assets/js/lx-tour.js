/* LumosCore welcome tour (RAZA 2026-11-27).
   Opens by itself ONCE per browser, on the dashboard, after a wallet is connected (the dashboard sends visitors
   without a wallet back to the home page, so being here means a wallet is connected). The only thing stored is
   localStorage "lumos.tourSeen" = "1" in the visitor's own browser; nothing is sent anywhere (Privacy policy 04).
   Replay: a "Take the tour" button bottom-right on desktop; on phones a "Take the tour" item in the side menu
   (the bottom bar sits in that corner). Network-neutral copy; works on every network's dashboard. */
(function () {
  if (window.__lxTour) return; window.__lxTour = 1;
  var KEY = 'lumos.tourSeen';
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var A = { y: '#ffcf5a', c: '#3fd0ea', g: '#1fa968', p: '#a78bfa' };
  function ring(cx, cy, r, o, dash) { return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="currentColor" stroke-opacity="' + o + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>'; }
  function chip(x, y, w, label, dot) { return '<g><rect x="' + x + '" y="' + y + '" width="' + w + '" height="30" rx="15" fill="var(--lxt-tile)" stroke="var(--border)"/><circle cx="' + (x + 16) + '" cy="' + (y + 15) + '" r="4.5" fill="' + dot + '"/><text x="' + (x + 28) + '" y="' + (y + 20) + '" font-size="12.5" font-weight="600" fill="var(--text)">' + label + '</text></g>'; }
  function tok(cx, cy, r, label, fill) { return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill + '" stroke="var(--lxt-bg)" stroke-width="3"/><text x="' + cx + '" y="' + (cy + r * 0.2) + '" font-size="' + (r * 0.55) + '" font-weight="700" fill="#fff" text-anchor="middle">' + label + '</text>'; }
  var VIS = {
    welcome: '<svg viewBox="0 0 440 170">' + ring(220, 85, 70, .06) + ring(220, 85, 54, .1, '2 6') + '<image href="/assets/tokens/lumos.png" x="186" y="51" width="68" height="68"/><circle class="lxt-tw" cx="300" cy="44" r="4" fill="' + A.y + '"/><circle class="lxt-tw" cx="142" cy="128" r="3.5" fill="' + A.c + '"/><circle class="lxt-tw" cx="296" cy="132" r="3" fill="' + A.g + '"/></svg>',
    trade: '<svg viewBox="0 0 440 170"><rect x="40" y="26" width="360" height="118" rx="16" fill="var(--lxt-tile)" stroke="var(--border)"/>'
      + '<path d="M62 116 L102 104 L138 110 L176 86 L214 92 L252 66 L290 74 L330 50 L378 44 L378 132 L62 132Z" fill="' + A.g + '" fill-opacity=".08"/>'
      + '<path class="lxt-draw" d="M62 116 L102 104 L138 110 L176 86 L214 92 L252 66 L290 74 L330 50 L378 44" fill="none" stroke="' + A.g + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'
      + '<g transform="translate(250 98)"><rect width="128" height="34" rx="17" fill="var(--lxt-bg)" stroke="var(--border)"/><circle cx="17" cy="17" r="10" fill="#2775ca"/><circle cx="33" cy="17" r="10" fill="#e98a2c" stroke="var(--lxt-bg)" stroke-width="2"/><text x="50" y="22" font-size="12.5" font-weight="700" fill="var(--text)">Best route</text></g></svg>',
    pools: '<svg viewBox="0 0 440 170">' + ring(220, 78, 66, .06) + tok(196, 78, 36, 'A', '#2775ca') + tok(244, 78, 36, 'B', '#7c5cff')
      + '<rect x="110" y="132" width="220" height="10" rx="5" fill="var(--lxt-tile)" stroke="var(--border)"/><rect class="lxt-grow" x="110" y="132" width="132" height="10" rx="5" fill="' + A.c + '" fill-opacity=".85"/>'
      + chip(318, 24, 96, 'Add', A.g) + chip(26, 24, 112, 'Withdraw', A.y) + '</svg>',
    bridge: '<svg viewBox="0 0 440 170"><circle cx="92" cy="96" r="34" fill="var(--lxt-tile)" stroke="var(--border)"/><circle cx="348" cy="96" r="34" fill="var(--lxt-tile)" stroke="var(--border)"/>'
      + '<text x="92" y="101" font-size="13" font-weight="700" fill="var(--text-soft)" text-anchor="middle">From</text><text x="348" y="101" font-size="13" font-weight="700" fill="var(--text-soft)" text-anchor="middle">To</text>'
      + '<path class="lxt-flow" d="M126 86 C 180 18, 260 18, 314 86" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round"/>'
      + '<circle cx="220" cy="37" r="16" fill="' + A.c + '" fill-opacity=".15"/><circle cx="220" cy="37" r="9" fill="' + A.c + '"/>'
      + chip(150, 122, 140, 'Routes compared', A.y) + '</svg>',
    launch: '<svg viewBox="0 0 440 170">' + ring(150, 80, 58, .06) + '<circle cx="150" cy="80" r="40" fill="var(--lxt-tile)" stroke="var(--border)"/>'
      + '<path class="lxt-tw" d="M150 58 C152 76 154 78 172 80 C154 82 152 84 150 102 C148 84 146 82 128 80 C146 78 148 76 150 58Z" fill="' + A.y + '"/>'
      + '<rect x="104" y="132" width="92" height="26" rx="13" fill="rgba(31,169,104,.14)" stroke="rgba(31,169,104,.45)"/><text x="150" y="149.5" font-size="12" font-weight="700" fill="' + A.g + '" text-anchor="middle">Minted</text>'
      + '<g transform="translate(232 44)"><rect width="184" height="82" rx="14" fill="var(--lxt-tile)" stroke="var(--border)"/><text x="16" y="28" font-size="12" font-weight="600" fill="var(--text-soft)">Minter fee share</text><text x="16" y="60" font-size="26" font-weight="800" fill="var(--text)">up to 70%</text></g></svg>',
    wallet: '<svg viewBox="0 0 440 170"><rect x="60" y="22" width="320" height="126" rx="16" fill="var(--lxt-tile)" stroke="var(--border)"/>'
      + '<text x="84" y="54" font-size="12" font-weight="600" fill="var(--text-soft)">Portfolio</text><rect x="84" y="66" width="132" height="16" rx="5" fill="currentColor" fill-opacity=".16"/>'
      + '<rect x="84" y="100" width="190" height="9" rx="4.5" fill="currentColor" fill-opacity=".08"/><rect x="84" y="118" width="150" height="9" rx="4.5" fill="currentColor" fill-opacity=".08"/>'
      + '<g class="lxt-tw" transform="translate(262 40)"><rect width="100" height="32" rx="16" fill="rgba(31,169,104,.14)" stroke="rgba(31,169,104,.45)"/><text x="50" y="21" font-size="12.5" font-weight="700" fill="' + A.g + '" text-anchor="middle">+ LUMOS</text></g></svg>',
    mcp: '<svg viewBox="0 0 440 170"><rect x="44" y="16" width="352" height="138" rx="14" fill="var(--lxt-term)" stroke="var(--border)"/>'
      + '<circle cx="64" cy="34" r="4.5" fill="#ff5f57"/><circle cx="80" cy="34" r="4.5" fill="#febc2e"/><circle cx="96" cy="34" r="4.5" fill="#28c840"/>'
      + '<text x="64" y="70" font-size="13" font-family="JetBrains Mono, monospace" fill="#c9c7d1"><tspan fill="' + A.c + '">you</tspan>  swap 100 USDC for LUMOS</text>'
      + '<text x="64" y="96" font-size="13" font-family="JetBrains Mono, monospace" fill="#c9c7d1"><tspan fill="' + A.p + '">agent</tspan> quote ready, best route found</text>'
      + '<g class="lxt-tw"><rect x="64" y="112" width="232" height="28" rx="8" fill="rgba(31,169,104,.14)" stroke="rgba(31,169,104,.45)"/><text x="78" y="130.5" font-size="12.5" font-weight="700" fill="' + A.g + '">Sign in your wallet to finish</text></g></svg>'
  };
  var STEPS = [
    ['welcome', 'Welcome', 'Welcome to LumosCore', 'Trade, provide liquidity, launch tokens and move assets across networks, all from your own wallet. Here is a quick look around.'],
    ['trade', 'Trade', 'Swap at the best rate', 'Swap any listed asset. LumosCore compares routes for you and shows what you get before you sign.'],
    ['pools', 'Pools', 'Manage your liquidity', 'Add a token pair to a pool, see your position, and withdraw any time.'],
    ['bridge', 'Bridge', 'Move assets across networks', 'Pick a destination and an asset. Every route that gets there is shown with its cost and timing.'],
    ['launch', 'Launchpad', 'Launch your own token', 'Create a token and its first pool in one transaction, no code. As the minter, you receive up to 70% of the fees LumosCore collects on its trades.'],
    ['wallet', 'Wallet and Rewards', 'Everything you hold, in one place', 'Balances, pools and activity at a glance. Hold or provide LUMOS liquidity and receive LUMOS rewards every round.'],
    ['mcp', 'MCP', 'Let your AI agent help', 'Connect an AI agent to LumosCore. It prepares swaps, quotes and launches, and nothing moves until you sign in your wallet.']
  ];
  var CSS = ':root{--lxt-bg:var(--surface,#131317);--lxt-tile:var(--surface-2,#1a1a1f);--lxt-term:#0b0b0e}'
    + '.lxt-ov{position:fixed;inset:0;z-index:100050;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(6,6,8,.5);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);animation:lxtFade .22s ease both}'
    + 'html[data-theme="light"] .lxt-ov{background:rgba(15,15,20,.22)}'
    + '.lxt-card{width:100%;max-width:480px;background:var(--lxt-bg);border:1px solid var(--border);border-radius:20px;box-shadow:0 24px 60px rgba(0,0,0,.4);overflow:hidden;color:var(--text);font-family:inherit;animation:lxtUp .28s cubic-bezier(.2,.8,.2,1) both}'
    + 'html[data-theme="light"] .lxt-card{box-shadow:0 24px 50px rgba(15,15,20,.14)}'
    + '.lxt-vis{position:relative;height:190px;display:flex;align-items:center;justify-content:center;color:var(--text);background:radial-gradient(120% 90% at 50% 0%,rgba(140,145,165,.10),transparent 70%);border-bottom:1px solid var(--border)}'
    + '.lxt-vis svg{width:100%;max-width:440px;height:170px;font-family:inherit}.lxt-step{animation:lxtIn .26s ease both}'
    + '.lxt-body{padding:20px 24px 22px}'
    + '.lxt-k{font-size:11.5px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--text-soft);display:flex;justify-content:space-between;align-items:center}'
    + '.lxt-n{font-weight:600;color:var(--text-soft);opacity:.7;margin-left:6px;letter-spacing:.02em}'
    + '.lxt-skip{border:0;background:transparent;color:var(--text-soft);font:600 13px/1 inherit;padding:4px 0;cursor:pointer;text-transform:none;letter-spacing:0}.lxt-skip:hover{color:var(--text)}'
    + '.lxt-t{margin:8px 0 6px;font-size:21px;font-weight:700;letter-spacing:-.01em;color:var(--text)}'
    + '.lxt-p{margin:0;font-size:14.5px;line-height:1.6;color:var(--text-muted,var(--text-soft));min-height:46px}'
    + '.lxt-foot{display:flex;align-items:center;justify-content:space-between;margin-top:20px}'
    + '.lxt-dots{display:flex;gap:6px}.lxt-dots i{width:6px;height:6px;border-radius:999px;background:var(--border);transition:width .2s,background .2s}.lxt-dots i.on{width:20px;background:var(--text)}'
    + '.lxt-btns{display:flex;gap:8px}'
    + '.lxt-b{height:40px;padding:0 16px;border-radius:11px;font:700 14px/1 inherit;cursor:pointer;border:1px solid var(--border);background:transparent;color:var(--text)}.lxt-b:hover{background:var(--lxt-tile)}'
    + '.lxt-b.pri{background:var(--accent,#ea6a2c);border-color:var(--accent,#ea6a2c);color:#fff}.lxt-b.pri:hover{filter:brightness(1.06);background:var(--accent,#ea6a2c)}'
    + '.lxt-b:focus-visible,.lxt-skip:focus-visible,.lxt-pill:focus-visible{outline:none;box-shadow:0 0 0 3px rgba(140,145,165,.3)}'
    + '.lxt-pill{position:fixed;right:22px;bottom:22px;z-index:100040;display:flex;align-items:center;gap:8px;height:40px;padding:0 14px 0 12px;border-radius:999px;background:var(--lxt-bg);border:1px solid var(--border);color:var(--text);font:600 13.5px/1 inherit;box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer;animation:lxtFade .3s ease both}'
    + 'html[data-theme="light"] .lxt-pill{box-shadow:0 8px 22px rgba(15,15,20,.1)}.lxt-pill:hover{border-color:var(--text-soft)}.lxt-pill svg{color:' + A.y + '}'
    + '.lxt-flow{animation:lxtDash 1.4s linear infinite}.lxt-tw{animation:lxtTw 2.4s ease-in-out infinite}.lxt-draw{stroke-dasharray:420;animation:lxtDraw 1.1s ease-out both}.lxt-grow{transform-origin:110px 137px;animation:lxtGrow .9s ease-out both}'
    + '@keyframes lxtFade{from{opacity:0}to{opacity:1}}@keyframes lxtUp{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}@keyframes lxtIn{from{opacity:0;transform:translateX(10px)}to{opacity:1;transform:none}}'
    + '@keyframes lxtDash{to{stroke-dashoffset:-20}}@keyframes lxtTw{0%,100%{opacity:1}50%{opacity:.45}}@keyframes lxtDraw{from{stroke-dashoffset:420}to{stroke-dashoffset:0}}@keyframes lxtGrow{from{transform:scaleX(0)}to{transform:scaleX(1)}}'
    + '@media (prefers-reduced-motion:reduce){.lxt-ov,.lxt-card,.lxt-step,.lxt-pill,.lxt-flow,.lxt-tw,.lxt-draw,.lxt-grow{animation:none!important}}'
    + '@media (max-width:640px){.lxt-ov{align-items:flex-end;padding:0}.lxt-card{max-width:none;border-radius:20px 20px 0 0;padding-bottom:env(safe-area-inset-bottom)}.lxt-vis{height:170px}.lxt-body{padding:18px 20px 24px}.lxt-t{font-size:19px}@keyframes lxtUp{from{transform:translateY(40px)}to{transform:none}}}';
  var ov = null, idx = 0, prevFocus = null, pill = null;
  function isPhone() { return !!document.querySelector('.nb-bar') || window.matchMedia('(max-width: 640px)').matches; }
  function style() { if (document.getElementById('lx-tour-css')) return; var s = document.createElement('style'); s.id = 'lx-tour-css'; s.textContent = CSS; document.head.appendChild(s); }
  function draw() {
    var st = STEPS[idx], last = idx === STEPS.length - 1, dots = '';
    for (var j = 0; j < STEPS.length; j++) dots += '<i class="' + (j === idx ? 'on' : '') + '"></i>';
    ov.innerHTML = '<div class="lxt-card" role="dialog" aria-modal="true" aria-labelledby="lxtT"><div class="lxt-vis"><div class="lxt-step" style="width:100%;display:flex;justify-content:center">' + VIS[st[0]] + '</div></div>'
      + '<div class="lxt-body"><div class="lxt-k"><span>' + st[1] + ' <b class="lxt-n">' + (idx + 1) + ' / ' + STEPS.length + '</b></span><button type="button" class="lxt-skip" data-a="close">' + (last ? 'Close' : 'Skip') + '</button></div>'
      + '<div class="lxt-step"><h3 class="lxt-t" id="lxtT">' + st[2] + '</h3><p class="lxt-p">' + st[3] + '</p></div>'
      + '<div class="lxt-foot"><div class="lxt-dots" aria-hidden="true">' + dots + '</div><div class="lxt-btns">' + (idx ? '<button type="button" class="lxt-b" data-a="back">Back</button>' : '')
      + '<button type="button" class="lxt-b pri" data-a="next">' + (idx === 0 ? 'Take the tour' : last ? 'Start trading' : 'Next') + '</button></div></div></div></div>';
    // focus stays inside the dialog for keyboard users without drawing a ring on a button nobody chose
    var card = ov.querySelector('.lxt-card'); card.setAttribute('tabindex', '-1'); card.style.outline = 'none'; card.focus({ preventScroll: true });
  }
  function close() {
    if (!ov) return; ov.remove(); ov = null; document.removeEventListener('keydown', onKey, true);
    document.documentElement.style.overflow = ''; showPill(); try { if (prevFocus && prevFocus.focus) prevFocus.focus(); } catch (e) {}
  }
  function onKey(e) {
    if (!ov) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    else if (e.key === 'Tab') { var f = ov.querySelectorAll('button'); if (!f.length) return; var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  }
  function go(d) { var n = idx + d; if (n < 0) return; if (n >= STEPS.length) { close(); location.href = '/trade'; return; } idx = n; draw(); }
  function open() {
    style(); if (ov) return; set(KEY, '1'); hidePill(); idx = 0; prevFocus = document.activeElement;
    ov = document.createElement('div'); ov.className = 'lxt-ov';
    ov.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a'); if (a === 'close') close(); else if (a === 'back') go(-1); else go(1); });
    document.body.appendChild(ov); document.documentElement.style.overflow = 'hidden'; document.addEventListener('keydown', onKey, true); draw();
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
    // copy the look of the last menu row that has an icon (e.g. LUMOS Token), swap its icon and label
    var links = [].slice.call(menu.querySelectorAll('a')).filter(function (a) { return a.textContent.trim() && a.querySelector('svg') && !/menu-close/.test(a.className); });
    var ref = links[links.length - 1]; if (!ref) return;
    var a = ref.cloneNode(true); a.classList.add('lxt-mi'); a.classList.remove('lx-mm-on'); a.removeAttribute('aria-current'); a.setAttribute('href', '#');
    var w = document.createTreeWalker(a, NodeFilter.SHOW_TEXT), t, lastT = null; while ((t = w.nextNode())) if (t.nodeValue.trim()) lastT = t;
    if (lastT) lastT.nodeValue = lastT.nodeValue.replace(lastT.nodeValue.trim(), 'Take the tour');
    var ic = a.querySelector('svg'); if (ic) ic.outerHTML = STAR.replace('width="16" height="16"', 'width="' + (ic.getAttribute('width') || 18) + '" height="' + (ic.getAttribute('height') || 18) + '"');
    a.addEventListener('click', function (e) { e.preventDefault(); var c = menu.querySelector('.menu-close'); if (c) c.click(); setTimeout(open, 180); });
    ref.parentNode.insertBefore(a, ref.nextSibling);
  }
  function blocked() { return !!document.querySelector('.modal-overlay.open, .lxw-bd, .lx-lhiw:not([hidden]), .lx-hiw:not([hidden])'); }
  function boot() {
    if (location.pathname.replace(/\/+$/, '') !== '/dashboard') return;
    setTimeout(function () {
      if (location.pathname.replace(/\/+$/, '') !== '/dashboard') return;   // sent away: no wallet connected
      if (!get('lumos.address')) return;
      if (get(KEY) === '1') { showPill(); return; }
      if (blocked()) { var t = 0, iv = setInterval(function () { if (!blocked() || ++t > 20) { clearInterval(iv); if (!blocked()) open(); else showPill(); } }, 500); return; }
      open();
    }, 1400);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
