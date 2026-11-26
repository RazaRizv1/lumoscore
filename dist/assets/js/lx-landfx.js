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

    function spot() {
      var cards = document.querySelectorAll(CARDS), i;
      for (i = 0; i < cards.length; i++) {
        var c = cards[i];
        if (c.querySelector(':scope > .lx-spot')) continue;
        c.classList.add('lx-fxc');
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
              var kids = grid.querySelectorAll(':scope > .lx-fxc, :scope > li.lx-fxc');
              for (var k = 0; k < kids.length; k++) {
                var r = kids[k].getBoundingClientRect();
                kids[k].style.setProperty('--mx', (ev.clientX - r.left) + 'px');
                kids[k].style.setProperty('--my', (ev.clientY - r.top) + 'px');
              }
            });
          };
        })(g), { passive: true });
      }
    }

    function reveal() {
      if (reduce || !('IntersectionObserver' in window)) return;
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
