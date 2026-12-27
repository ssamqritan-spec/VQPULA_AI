/* AD-X engine: one shared animation loop, pauses when hidden, honours reduced motion. */
(() => {
  'use strict';
  const AX = (window.AX = window.AX || {});
  AX.$ = (s, r = document) => r.querySelector(s);
  AX.$$ = (s, r = document) => [...r.querySelectorAll(s)];
  AX.esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  AX.icon = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;

  const tickers = new Set();
  let raf = 0, last = 0;
  AX.reduced = false;
  AX.fps = 40;
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < 1000 / AX.fps - 2) return;
    const dt = Math.min(0.1, (t - last) / 1000 || 0.016);
    last = t;
    tickers.forEach(fn => fn(t / 1000, dt));
  }
  AX.start = () => { if (!raf && !document.hidden && !AX.reduced) raf = requestAnimationFrame(frame); };
  AX.stop = () => { cancelAnimationFrame(raf); raf = 0; };
  AX.addTicker = fn => { tickers.add(fn); fn(performance.now() / 1000, 0.016); return () => tickers.delete(fn); };
  /* Draw a single still frame (used when motion is off). */
  AX.renderOnce = () => tickers.forEach(fn => fn(performance.now() / 1000, 0.016));
  AX.setReduced = v => {
    AX.reduced = v;
    document.documentElement.classList.toggle('reduced-motion', v);
    if (v) { AX.stop(); AX.renderOnce(); } else AX.start();
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? AX.stop() : AX.start()));
  window.addEventListener('pagehide', AX.stop);
  window.addEventListener('pageshow', AX.start);
})();
