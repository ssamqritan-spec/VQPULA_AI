/* Mechanical thinking wheel (true 3D projection on 2D canvas), embers, sparklines and charts. */
(() => {
  'use strict';
  const AX = window.AX;
  const SPEED = { idle: .25, listening: .45, thinking: 1.7, searching: 1.1, analysing: 1.2, executing: 1.5, speaking: .14, error: .35 };
  AX.wheelMode = 'idle';

  AX.Wheel = function (canvas) {
    const ctx = canvas.getContext('2d');
    let spin = 0, speed = .25;
    const rot = (p, ax, ay, az) => {
      let [x, y, z] = p, c, s;
      c = Math.cos(az); s = Math.sin(az); [x, y] = [x * c - y * s, x * s + y * c];
      c = Math.cos(ax); s = Math.sin(ax); [y, z] = [y * c - z * s, y * s + z * c];
      c = Math.cos(ay); s = Math.sin(ay); [x, z] = [x * c + z * s, -x * s + z * c];
      return [x, y, z];
    };
    return AX.addTicker((t, dt) => {
      if (!canvas.offsetParent) return;
      const d = Math.min(window.devicePixelRatio || 1, 1.5), W = canvas.clientWidth, H = canvas.clientHeight;
      if (canvas.width !== Math.round(W * d)) canvas.width = Math.round(W * d);
      if (canvas.height !== Math.round(H * d)) canvas.height = Math.round(H * d);
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H);
      const mode = AX.wheelMode, err = mode === 'error';
      speed += (SPEED[mode] - speed) * Math.min(1, dt * 3);
      spin += AX.reduced ? 0 : dt * speed;
      const R = Math.min(W, H) * .43, cx = W / 2 + (err && !AX.reduced ? Math.sin(t * 40) * 1.5 : 0), cy = H / 2;
      const pr = p => { const f = 3.4 / (3.4 - p[2]); return [cx + p[0] * R * f, cy + p[1] * R * f, p[2]]; };
      const hot = mode !== 'idle' && mode !== 'speaking';
      const colour = a => `rgba(${err ? '255,120,40' : '255,52,64'},${a})`;
      const steel = a => `rgba(176,186,205,${a})`;
      function ring(radius, ax, ay, az, opt) {
        const n = opt.n || 72;
        for (let i = 0; i < n; i++) {
          if (opt.gap && i % opt.gap[0] < opt.gap[1]) continue;
          const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, rr = radius;
          const p = pr(rot([Math.cos(a) * rr, Math.sin(a) * rr, 0], ax, ay, az));
          const q = pr(rot([Math.cos(b) * rr, Math.sin(b) * rr, 0], ax, ay, az));
          const depth = .35 + .65 * ((p[2] + 1) / 2);
          ctx.strokeStyle = (opt.c || colour)(depth * (opt.a || 1));
          ctx.lineWidth = (opt.w || 1.5) * (.7 + depth * .6);
          ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
          if (opt.teeth && i % opt.teeth === 0) {
            const o = pr(rot([Math.cos(a) * rr * 1.09, Math.sin(a) * rr * 1.09, 0], ax, ay, az));
            ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(o[0], o[1]); ctx.stroke();
          }
        }
      }
      const split = mode === 'analysing' ? 1 : .35;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      g.addColorStop(0, colour(hot ? .5 : .28)); g.addColorStop(1, colour(0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ring(1.0, .28, 0, spin * .6, { teeth: 3, w: 2.2, c: steel, a: .8 });
      ring(.92, .28, 0, -spin, { gap: [12, 3], w: 3.5 });
      ring(.75, .9 * split + Math.sin(spin * .7) * .3, spin * .8 * split, spin, { gap: [18, 2], w: 1.6, c: steel });
      ring(.62, -.8 * split, -spin * 1.3 * split, -spin * 1.4, { gap: [24, 8], w: 3 });
      ring(.47, .5 + spin * split, .3, spin * 2, { teeth: 6, w: 1.4 });
      if (mode === 'searching') {
        const a = t * 2.6;
        for (let i = 0; i < 18; i++) {
          ctx.fillStyle = colour(.22 * (1 - i / 18)); ctx.beginPath(); ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, R * .98, a - (i + 1) * .06, a - i * .06); ctx.fill();
        }
      }
      if (mode === 'executing') {
        const k = (t * 1.1) % 1;
        ctx.strokeStyle = colour(1 - k); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, R * (.25 + k * .85), 0, 6.2832); ctx.stroke();
      }
      const beat = AX.reduced ? 1 : 1 + Math.sin(t * (hot ? 7 : 1.6)) * .08;
      const c = R * .27 * beat;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) { const a = spin * -.8 + i * 1.0472; ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * c, cy + Math.sin(a) * c); }
      ctx.closePath(); ctx.fillStyle = '#14080b'; ctx.fill(); ctx.strokeStyle = colour(1); ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - c * .55); ctx.lineTo(cx + c * .5, cy + c * .35); ctx.lineTo(cx, cy + c * .08); ctx.lineTo(cx - c * .5, cy + c * .35); ctx.closePath();
      ctx.fillStyle = colour(1); ctx.fill();
    });
  };

  AX.embers = function (canvas) {
    const ctx = canvas.getContext('2d');
    const dots = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), s: .5 + Math.random() * 1.6, v: .008 + Math.random() * .025 }));
    let acc = 0;
    AX.addTicker((t, dt) => {
      acc += dt; if (acc < .06 || !canvas.offsetParent) return;
      const W = canvas.clientWidth, H = canvas.clientHeight;
      if (canvas.width !== W) canvas.width = W; if (canvas.height !== H) canvas.height = H;
      ctx.clearRect(0, 0, W, H);
      dots.forEach(p => {
        p.y -= p.v * acc; if (p.y < 0) { p.y = 1; p.x = Math.random(); }
        ctx.fillStyle = `rgba(255,${60 + p.s * 40},50,${.25 + .45 * p.y})`;
        ctx.fillRect(p.x * W + Math.sin(t + p.s * 9) * 6, p.y * H, p.s, p.s);
      });
      acc = 0;
    });
  };

  const path = (vals, W, H, min, max) => vals.map((v, i) =>
    `${i ? 'L' : 'M'}${(i / (vals.length - 1) * W).toFixed(1)} ${(H - (v - min) / (max - min || 1) * H).toFixed(1)}`).join('');

  AX.spark = (vals, colour) => {
    const d = path(vals, 120, 34, Math.min(...vals), Math.max(...vals));
    return `<svg class="spark" viewBox="0 -2 120 38" preserveAspectRatio="none" aria-hidden="true">
      <path d="${d}L120 36L0 36Z" fill="${colour}" opacity=".14"/><path d="${d}" fill="none" stroke="${colour}" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg>`;
  };

  AX.series = (n, seed, base, rise, noise) => {
    let s = seed;
    return Array.from({ length: n }, (_, i) => { s = (s * 16807) % 2147483647; return base + rise * (i / n) + (s / 2147483647 - .5) * noise; });
  };

  AX.lineChart = (el, sets, label) => {
    const all = sets.flatMap(s => s.values), max = Math.max(...all) * 1.08;
    el.innerHTML = `<svg viewBox="0 0 500 160" preserveAspectRatio="none" role="img" aria-label="${label}">
      <path class="grid-lines" d="M0 40H500M0 80H500M0 120H500M0 159H500"/>` +
      sets.map(s => { const d = path(s.values, 500, 150, 0, max);
        return (s.fill ? `<path d="${d}L500 160L0 160Z" fill="${s.colour}" opacity=".2"/>` : '') +
          `<path d="${d}" fill="none" stroke="${s.colour}" stroke-width="2" vector-effect="non-scaling-stroke"/>`; }).join('') + '</svg>';
  };

  /* Dot-matrix world map built from coarse continent outlines. */
  const LAND = [
    [[20,40],[60,18],[140,14],[170,30],[150,55],[135,60],[125,85],[105,92],[112,108],[95,104],[70,88],[52,62],[25,58]],
    [[125,115],[150,108],[185,130],[175,150],[160,165],[145,200],[132,205],[134,165],[120,140]],
    [[180,12],[220,8],[215,30],[195,38]],
    [[232,45],[245,35],[262,20],[300,18],[305,45],[285,62],[262,58],[238,70]],
    [[235,85],[262,74],[295,80],[318,108],[305,120],[298,150],[280,175],[268,168],[262,128],[232,108]],
    [[305,22],[380,10],[460,18],[495,35],[470,48],[448,70],[430,95],[405,90],[395,118],[378,100],[360,120],[345,92],[315,95],[300,75],[300,45]],
    [[408,138],[432,128],[445,140],[462,135],[470,165],[445,175],[412,170]]
  ];
  AX.worldDots = () => {
    const inside = (x, y, p) => p.reduce((c, a, i) => { const b = p[(i + 1) % p.length];
      return (a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] ? !c : c; }, false);
    let d = '';
    for (let y = 8; y < 210; y += 6) for (let x = 14; x < 500; x += 6) if (LAND.some(p => inside(x, y, p))) d += `M${x} ${y}h3v3h-3z`;
    return `<svg viewBox="0 0 510 215" role="img" aria-label="Stylised world map with sample reach hotspots"><path class="land" d="${d}"/>
      <path class="links" d="M95 60Q180 -5 262 45T420 60M150 140Q215 70 290 105T435 150"/>
      <g class="hot">${[[95,60,6],[150,140,5],[262,45,6],[290,105,7],[420,60,5],[435,150,4],[370,75,4]].map(([x,y,r]) =>
        `<circle class="wave" cx="${x}" cy="${y}" r="${r*2}"/><circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g></svg>`;
  };
})();
