/* lx-landfx.js -- landing page effects (RAZA 2026-11-27 "i want amazing effects so that it looks very modern").
   1. Cursor spotlight: every card in a grid gets a light + border glow that follows the pointer (--mx/--my, relative
      to each card, so neighbours light up at their edges too).
   2. Scroll reveal: section heads and cards fade up out of a blur, staggered, once.
   The CSS lives in the lx-landsty layer (.lx-spot, .lx-fxc, .lx-fxgrid, .lx-rv, .lx-in). Reduced motion: no reveal. */
(function () {
  try {
    var GRIDS = '#products .products-grid,.lx-pt2-grid,.lx-pt2-tiles,.lx-why .lx-whyspec';
    var CARDS = '#products .product-card,.lx-pt2-card,.lx-pt2-tile,.lx-why .lx-wsrow';
    var REVEAL = '#products .center-head,#products .product-card,#partners .lx-pthead,.lx-pt2-card,'
      + '.lx-why .lx-whyhead,.lx-why .lx-whyfig,.lx-why .lx-wsrow';
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var fine = window.matchMedia && matchMedia('(pointer: fine)').matches;

    // v2 (2026-11-27): the pointer position goes into ONE constructed stylesheet (a rule per card), not into each card's
    // style attribute. The page's logo painter watches every class/style change in the DOM and rescans the whole page
    // 120 ms later, so writing style attributes on every pointer move kept that scan running while the mouse moved.
    var sheet = null, rules = [];
    try { if (document.adoptedStyleSheets && typeof CSSStyleSheet === 'function') { sheet = new CSSStyleSheet(); document.adoptedStyleSheets = document.adoptedStyleSheets.concat([sheet]); } } catch (e) { sheet = null; }
    function setPos(el, x, y) {
      var n = el.__fxi;
      if (sheet && n != null) {
        if (!rules[n]) { sheet.insertRule('[data-fxi="' + n + '"]{}', sheet.cssRules.length); rules[n] = sheet.cssRules[sheet.cssRules.length - 1]; }
        rules[n].style.setProperty('--mx', x + 'px'); rules[n].style.setProperty('--my', y + 'px'); return;
      }
      el.style.setProperty('--mx', x + 'px'); el.style.setProperty('--my', y + 'px');
    }
    var fxN = 0;
    function spot() {
      var cards = document.querySelectorAll(CARDS), i;
      for (i = 0; i < cards.length; i++) {
        var c = cards[i];
        if (c.querySelector(':scope > .lx-spot')) continue;
        c.classList.add('lx-fxc'); c.__fxi = fxN; c.setAttribute('data-fxi', String(fxN++));
        var s = document.createElement('i'); s.className = 'lx-spot'; s.setAttribute('aria-hidden', 'true');
        c.appendChild(s);
      }
      if (!fine) return;
      var grids = document.querySelectorAll(GRIDS);
      for (i = 0; i < grids.length; i++) {
        var g = grids[i];
        if (g.__lxfx) continue; g.__lxfx = 1; g.classList.add('lx-fxgrid');
        g.addEventListener('pointermove', (function (grid) {
          var raf = 0, ev = null;
          return function (e) {
            ev = e; if (raf) return;
            raf = requestAnimationFrame(function () {
              raf = 0;
              // read every rect first, THEN write: a read after a write forces a fresh style/layout pass per card
              var kids = grid.querySelectorAll(':scope > .lx-fxc, :scope > li.lx-fxc'), rs = [], k;
              for (k = 0; k < kids.length; k++) rs.push(kids[k].getBoundingClientRect());
              for (k = 0; k < kids.length; k++) setPos(kids[k], Math.round(ev.clientX - rs[k].left), Math.round(ev.clientY - rs[k].top));
            });
          };
        })(g), { passive: true });
      }
    }

    function reveal() {
      if (reduce || !('IntersectionObserver' in window)) return;
      // phones: the product cards sit in a sideways swipe row, where each card would blur in again as it is swiped to
      if (window.matchMedia && matchMedia('(max-width: 900px)').matches) REVEAL = REVEAL.replace('#products .product-card,', '');
      var els = document.querySelectorAll(REVEAL); if (!els.length) return;
      document.documentElement.classList.add('lx-fxon');
      var io = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          var en = entries[i]; if (!en.isIntersecting) continue;
          var el = en.target; io.unobserve(el);
          var d = (+el.getAttribute('data-rvi') || 0) * 80;
          el.style.setProperty('transition', 'opacity .8s cubic-bezier(.2,.7,.2,1) ' + d + 'ms,transform .9s cubic-bezier(.2,.7,.2,1) ' + d + 'ms,filter .8s cubic-bezier(.2,.7,.2,1) ' + d + 'ms', 'important');
          el.classList.add('lx-in');
          setTimeout((function (x) { return function () { x.classList.remove('lx-rv', 'lx-in'); x.style.removeProperty('transition'); }; })(el), d + 1000);
        }
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
      for (var i = 0; i < els.length; i++) {
        var el = els[i], p = el.parentNode, idx = 0, sib = p ? p.children : [];
        for (var k = 0; k < sib.length; k++) { if (sib[k] === el) break; if (sib[k].matches && sib[k].matches(REVEAL)) idx++; }
        el.setAttribute('data-rvi', Math.min(idx, 6));
        el.classList.add('lx-rv'); io.observe(el);
      }
    }

    function start() { spot(); reveal(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  } catch (e) {}
})();
