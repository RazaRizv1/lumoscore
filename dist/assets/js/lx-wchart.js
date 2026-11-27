/* lx-wchart.js -- wallet page portfolio chart (RAZA 2026-11-27): "make it red or green (or grey if no change)... also show
   how much percentage change (in green or red) for each time (1D, 1W, 1M, 1Y, ALL)". /wallet, all three networks.
   COLOUR: read from the drawn line itself (#heroChart > svg: the area path + the line path), so it always agrees with
   what is on screen -- end higher than start = green, lower = red, flat = grey. Line, area fill and hover dot recoloured.
   PERCENT per range: the chart on every network is the native token's USD price over the range times the wallet's
   holdings, so the change for a range is the change of that price series. Each network's own source is used:
     Stellar  CoinGecko stellar market_chart, days 1/7/30/365/1825, clipped to the account's creation (as the page does)
     XRPL     /lxapi/xrplchart?tf=
     NEAR     CoinGecko near market_chart, days 1/7/30/365/max (the page's own sessionStorage cache is reused)
   Fetched one at a time after the page's chart has loaded, cached 30 min (1D: 5 min) in sessionStorage; a failed
   range shows nothing rather than a guess. DEFAULT RANGE: 1D on page load. */
(function () {
  try {
    if (window.__lxWChart) return; window.__lxWChart = 1;
    var TFS = ['1D', '1W', '1M', '1Y', 'ALL'];
    var GREEN = '#1fa968', RED = '#e5484d';
    function chain() {
      var c = ''; try { c = (document.cookie.match(/(?:^|;\s*)lx_chain=([a-z]+)/) || [])[1] || localStorage.getItem('lumos.chain') || ''; } catch (e) {}
      return c === 'xrpl' || c === 'near' ? c : 'stellar';
    }
    var NET = chain();
    function css() {
      if (document.getElementById('lx-wchart-css')) return;
      var s = document.createElement('style'); s.id = 'lx-wchart-css';
      s.textContent = '.tf-row .tf-btn.lxw-has{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;line-height:1.1;height:auto!important;min-height:36px;padding-top:4px!important;padding-bottom:4px!important}'
        + '.tf-btn .lxw-pc{display:block;font-size:10.5px;font-weight:700;letter-spacing:0;font-variant-numeric:tabular-nums;opacity:.95}'
        + '.lxw-up{color:' + GREEN + '!important}.lxw-dn{color:' + RED + '!important}.lxw-fl{color:var(--text-soft)!important}'
        + '.lxw-chip{display:inline-flex;align-items:center;gap:5px;margin-left:10px;padding:2px 8px;border-radius:999px;font-size:11.5px;text-transform:none;letter-spacing:0;line-height:1.5;font-weight:700;vertical-align:middle;font-variant-numeric:tabular-nums}'
        + '.lxw-chip.lxw-up{background:rgba(31,169,104,.14)}.lxw-chip.lxw-dn{background:rgba(229,72,77,.14)}.lxw-chip.lxw-fl{background:rgba(140,145,165,.14)}'
        + '.lxw-chip i{font-style:normal;font-weight:600;opacity:.75}';
      document.head.appendChild(s);
    }
    function fmtPct(p) { var a = Math.abs(p); return (p > 0 ? '+' : p < 0 ? '−' : '') + (a < 10 ? a.toFixed(2) : a.toFixed(1)) + '%'; }
    function cls(p) { return Math.abs(p) < 0.005 ? 'lxw-fl' : p > 0 ? 'lxw-up' : 'lxw-dn'; }

    // ---------- colour the drawn line ----------
    function ends(d) {
      var m = String(d || '').match(/-?\d+(?:\.\d+)?/g); if (!m || m.length < 4) return null;
      return { y0: +m[1], y1: +m[m.length - 1] };
    }
    function paint() {
      var host = document.getElementById('heroChart'); if (!host) return;
      var svg = host.querySelector('svg'); if (!svg) return;
      var paths = svg.querySelectorAll('path'), line = null, area = null;
      for (var i = 0; i < paths.length; i++) { var f = paths[i].getAttribute('fill'); if (f === 'none') line = paths[i]; else if (f && f.indexOf('url(') === 0) area = paths[i]; }
      if (!line) return;
      var e = ends(line.getAttribute('d')); if (!e) return;
      var dy = e.y0 - e.y1, dir = Math.abs(dy) < 0.5 ? 0 : dy > 0 ? 1 : -1;   // SVG y grows downward
      var col = dir > 0 ? GREEN : dir < 0 ? RED : 'rgba(140,145,165,.9)';
      if (line.getAttribute('data-lxw') === col) return;
      line.setAttribute('stroke', col); line.setAttribute('data-lxw', col); line.setAttribute('stroke-width', '1.8');
      var stops = svg.querySelectorAll('linearGradient stop');
      for (var k = 0; k < stops.length; k++) stops[k].setAttribute('stop-color', col);
      if (area) area.setAttribute('data-lxw', col);
      var dot = host.querySelector('.lx-cd'); if (dot) dot.style.background = col;
    }

    // ---------- per-range change ----------
    var CG = { '1D': 1, '1W': 7, '1M': 30, '1Y': 365, 'ALL': NET === 'near' ? 'max' : 1825 };
    function cacheGet(tf) { try { var c = JSON.parse(sessionStorage.getItem('lxw.pct.' + NET + '.' + tf) || 'null'); if (c && Date.now() - c.t < (tf === '1D' ? 300000 : 1800000)) return c.p; } catch (e) {} return null; }
    function cachePut(tf, p) { try { sessionStorage.setItem('lxw.pct.' + NET + '.' + tf, JSON.stringify({ t: Date.now(), p: p })); } catch (e) {} }
    function pctOf(pts) {   // pts: [[t,v]] or [{t,v}]
      if (!pts || pts.length < 2) return null;
      var a = pts[0], b = pts[pts.length - 1], v0 = Array.isArray(a) ? +a[1] : +a.v, v1 = Array.isArray(b) ? +b[1] : +b.v;
      if (!(v0 > 0) || !(v1 > 0)) return null;
      return (v1 - v0) / v0 * 100;
    }
    function series(tf) {
      if (NET === 'xrpl') return fetch('/lxapi/xrplchart?tf=' + encodeURIComponent(tf)).then(function (r) { return r.json(); }).then(function (d) { return d && d.ok ? d.pts : null; });
      if (NET === 'near') {
        try { var c = JSON.parse(sessionStorage.getItem('lxn.nearchart.' + tf) || 'null'); if (c && c.pts && c.pts.length > 1) return Promise.resolve(c.pts); } catch (e) {}
        // written into the page's OWN cache in the page's own shape, so a later click on this range draws from it
        // instead of making a second CoinGecko request (its free API refuses a burst from one address)
        return fetch('https://api.coingecko.com/api/v3/coins/near/market_chart?vs_currency=usd&days=' + CG[tf]).then(function (r) { if (!r.ok) { STOP = 1; throw 0; } return r.json(); }).then(function (j) {
          var raw = (j && j.prices) || [], pts = [], step = Math.max(1, Math.floor(raw.length / 240));
          for (var i = 0; i < raw.length; i += step) if (raw[i] && raw[i][1] > 0) pts.push([+raw[i][0], +raw[i][1]]);
          var last = raw[raw.length - 1]; if (last && pts.length && pts[pts.length - 1][0] !== +last[0]) pts.push([+last[0], +last[1]]);
          if (pts.length > 1) { try { sessionStorage.setItem('lxn.nearchart.' + tf, JSON.stringify({ t: Date.now(), pts: pts })); } catch (e) {} }
          return pts;
        });
      }
      // Stellar: the page's own in-memory cache first, then the same request it makes, clipped to the account's age
      try { var cc = window.__lxCC && window.__lxCC[tf]; if (cc && cc.pts && cc.pts.length > 1) return Promise.resolve(cc.pts); } catch (e) {}
      var ac = window.__lxAcctCreated || 0, days = CG[tf];
      if (ac) days = Math.min(days, Math.max(1, Math.ceil((Date.now() - ac) / 86400000)));
      return fetch('https://api.coingecko.com/api/v3/coins/stellar/market_chart?vs_currency=usd&days=' + days).then(function (r) { if (!r.ok) { STOP = 1; throw 0; } return r.json(); }).then(function (j) {
        var p = ((j && j.prices) || []).map(function (x) { return { t: x[0], v: +x[1] }; }).filter(function (x) { return x.v > 0; });
        if (ac) { var f = p.filter(function (x) { return x.t >= ac; }); if (f.length >= 2) p = f; }
        if (p.length > 500) { var st = Math.ceil(p.length / 500); p = p.filter(function (x, i) { return i % st === 0 || i === p.length - 1; }); }
        // same shape the page caches ({pts:[{t,v}], ts}), so clicking this range later draws without a new request
        try { var C = window.__lxCC || (window.__lxCC = {}); if (p.length > 1 && !(C[tf] && C[tf].pts && C[tf].pts.length > 1)) C[tf] = { pts: p, ts: Date.now() }; } catch (e) {}
        return p;
      });
    }
    var PCT = {}, STOP = 0;
    // the smallest element whose own text is "Total portfolio" (the eye icon sits in it too)
    function labelRow() {
      var all = document.querySelectorAll('section.hero *');
      for (var i = 0; i < all.length; i++) { var e = all[i], t = '';
        for (var k = 0; k < e.childNodes.length; k++) if (e.childNodes[k].nodeType === 3) t += e.childNodes[k].nodeValue;
        if (/^\s*total portfolio\s*$/i.test(t)) return e; }
      return null;
    }
    function show() {
      css();
      var btns = document.querySelectorAll('.tf-row .tf-btn'), active = null;
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i], tf = (b.getAttribute('data-lxw-tf') || (b.childNodes[0] && b.childNodes[0].nodeType === 3 ? b.childNodes[0].nodeValue : b.textContent) || '').trim().toUpperCase();
        if (TFS.indexOf(tf) < 0) continue;
        b.setAttribute('data-lxw-tf', tf);
        if (b.classList.contains('active')) active = tf;
        var p = PCT[tf], lab = b.querySelector('.lxw-pc');
        if (p == null) { if (lab) lab.remove(); if (b.classList.contains('lxw-has')) b.classList.remove('lxw-has'); continue; }
        if (!lab) { lab = document.createElement('span'); lab.className = 'lxw-pc'; b.appendChild(lab); }
        // only write what changed: the class observer below would otherwise re-run show() on its own writes
        var lc = 'lxw-pc ' + cls(p), lt = fmtPct(p);
        if (lab.className !== lc) lab.className = lc; if (lab.textContent !== lt) lab.textContent = lt;
        if (!b.classList.contains('lxw-has')) b.classList.add('lxw-has');
      }
      // the change for the selected range, as a small badge at the end of the "TOTAL PORTFOLIO" label row
      var host = labelRow(), chip = document.querySelector('.lxw-chip');
      var ap = active ? PCT[active] : null;
      if (!host || ap == null) { if (chip) chip.remove(); return; }
      if (!chip) { chip = document.createElement('span'); }
      var cc = 'lxw-chip ' + cls(ap), ch = fmtPct(ap) + ' <i>' + (active === 'ALL' ? 'all time' : active) + '</i>';
      if (chip.className !== cc) chip.className = cc; if (chip.innerHTML !== ch) chip.innerHTML = ch;
      if (chip.parentNode !== host) host.appendChild(chip);
    }
    // the TEXT of a button with our label inside is "1D+2.4%": keep the page's own handlers reading "1D"
    function guardText() {
      var btns = document.querySelectorAll('.tf-row .tf-btn');
      for (var i = 0; i < btns.length; i++) (function (b) {
        if (b.__lxwg) return; b.__lxwg = 1;
        try { Object.defineProperty(b, 'textContent', { configurable: true, get: function () { return b.getAttribute('data-lxw-tf') || Object.getOwnPropertyDescriptor(Node.prototype, 'textContent').get.call(b); }, set: function (v) { Object.getOwnPropertyDescriptor(Node.prototype, 'textContent').set.call(b, v); } }); } catch (e) {}
      })(btns[i]);
    }
    function loadAll() {
      var order = TFS.slice(), active = document.querySelector('.tf-row .tf-btn.active');
      var at = active ? (active.getAttribute('data-lxw-tf') || '').trim() : '';
      if (at) order = [at].concat(order.filter(function (t) { return t !== at; }));
      (function next(i) {
        if (i >= order.length || STOP) return;   // the source refused once: stop asking, show what we have
        var tf = order[i], c = cacheGet(tf);
        if (c != null) { PCT[tf] = c; show(); next(i + 1); return; }
        series(tf).then(function (pts) { var p = pctOf(pts); if (p != null) { PCT[tf] = p; cachePut(tf, p); show(); } })
          .catch(function () {}).then(function () { setTimeout(function () { next(i + 1); }, 2500); });
      })(0);
    }

    function boot(tries) {
      var host = document.getElementById('heroChart'), btns = document.querySelectorAll('.tf-row .tf-btn');
      if (!host || !btns.length) { if (tries < 40) setTimeout(function () { boot(tries + 1); }, 250); return; }
      css(); guardText(); show();
      new MutationObserver(function () { paint(); }).observe(host, { childList: true, subtree: true });
      new MutationObserver(function () { show(); }).observe(document.querySelector('.tf-row') || host, { attributes: true, subtree: true, attributeFilter: ['class'] });
      paint();
      // 1D is the default range (RAZA): switch once the page's own chart has drawn, so its first load is not raced
      var waited = 0, iv = setInterval(function () {
        waited += 300;
        if (host.classList.contains('lx-chart-ready') && host.querySelector('svg') || waited > 9000) {
          clearInterval(iv);
          var one = document.querySelector('.tf-row .tf-btn[data-lxw-tf="1D"]'), act = document.querySelector('.tf-row .tf-btn.active');
          if (one && act !== one) one.click();
          setTimeout(loadAll, 1500);
        }
      }, 300);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { boot(0); }); else boot(0);
  } catch (e) {}
})();
