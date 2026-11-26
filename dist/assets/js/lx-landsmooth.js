/* lx-landsmooth.js -- landing page: smoother scroll scenes (RAZA 2026-11-27 "make the scroll animation smoother").
   The hero scene was driven straight by the scroll position, so every wheel notch made it jump a step.
   This takes over those scroll-linked animations and follows the scroll with a short glide instead.
   Native scroll timelines only; the old fallback still covers other browsers. Reduced motion: left alone. */
(function () {
  try {
    if (!(window.CSS && CSS.supports && CSS.supports('animation-timeline', 'scroll()'))) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!document.getAnimations || !window.ScrollTimeline) return;
    var D = 1000, items = [], cur = -1, raf = 0, last = 0, tries = 0;
    function isRootScroll(t) {
      if (!t || !(t instanceof ScrollTimeline)) return false;
      if (window.ViewTimeline && t instanceof ViewTimeline) return false;
      return true;
    }
    function toPx(s) {
      var m = /^(-?[0-9.]+)(vh|px|%)?$/.exec(String(s).trim());
      if (!m) return null;
      var n = parseFloat(m[1]), u = m[2] || 'px', H = innerHeight;
      if (u === 'vh') return n * H / 100;
      if (u === '%') return n * (document.documentElement.scrollHeight - H) / 100;
      return n;
    }
    function range(el, name) {
      var cs = getComputedStyle(el);
      var names = String(cs.animationName).split(',');
      var ranges = String(cs.animationRangeStart || '').split(',');
      var rangesE = String(cs.animationRangeEnd || '').split(',');
      for (var i = 0; i < names.length; i++) {
        if (names[i].trim() !== name) continue;
        var a = toPx((ranges[i] || '0').replace('normal', '0'));
        var b = toPx((rangesE[i] || '').replace('normal', ''));
        if (a === null || b === null || !(b > a)) return null;
        return [a, b];
      }
      return null;
    }
    function measure() {
      for (var i = 0; i < items.length; i++) {
        var r = range(items[i].el, items[i].name);
        if (r) { items[i].a = r[0]; items[i].b = r[1]; }
      }
    }
    function collect() {
      var all = document.getAnimations(), got = 0;
      for (var i = 0; i < all.length; i++) {
        var an = all[i];
        if (!isRootScroll(an.timeline)) continue;
        var el = an.effect && an.effect.target;
        if (!el || !an.animationName) continue;
        var r = range(el, an.animationName);
        if (!r) continue;
        try {
          an.timeline = document.timeline;
          an.effect.updateTiming({ duration: D, delay: 0, endDelay: 0, fill: 'both' });
          an.pause();
        } catch (e) { continue; }
        items.push({ an: an, el: el, name: an.animationName, a: r[0], b: r[1] });
        got++;
      }
      return got;
    }
    function paint(y) {
      for (var i = 0; i < items.length; i++) {
        var it = items[i], p = (y - it.a) / (it.b - it.a);
        if (p < 0) p = 0; else if (p > 1) p = 1;
        try { it.an.currentTime = p * D; } catch (e) {}
      }
    }
    function frame(now) {
      raf = 0;
      var target = scrollY, dt = last ? Math.min(64, now - last) : 16;
      last = now;
      if (cur < 0) cur = target;
      cur += (target - cur) * (1 - Math.exp(-dt / 110));
      if (Math.abs(target - cur) < 0.4) cur = target;
      paint(cur);
      if (cur !== target) raf = requestAnimationFrame(frame); else last = 0;
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }
    function start() {
      if (!collect()) { if (++tries < 20) setTimeout(start, 250); return; }
      cur = scrollY; paint(cur);
      addEventListener('scroll', kick, { passive: true });
      addEventListener('resize', function () { measure(); cur = scrollY; paint(cur); }, { passive: true });
      setTimeout(function () { collect(); measure(); paint(cur); }, 2500);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  } catch (e) {}
})();
