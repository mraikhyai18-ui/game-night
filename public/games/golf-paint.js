'use strict';
// Golf course painter: bakes a hole into one detailed texture (the 3D ground and the mini-map use it).
(function () {
  const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function pointAt(pts, s) {
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], l = D(a, b);
      if (s <= acc + l || i === pts.length - 2) { const u = (s - acc) / l, t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], t, n: [t[1], -t[0]] }; }
      acc += l;
    }
    return { p: pts[0], t: [0, 1], n: [1, 0] };
  }
  function cut(pts, s1, s2) {
    const out = [pointAt(pts, s1).p]; let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) { acc += D(pts[i], pts[i + 1]); if (acc > s1 && acc < s2 && i < pts.length - 2) out.push(pts[i + 1]); }
    out.push(pointAt(pts, s2).p); return out;
  }
  function sub(pts, s1, s2, dOff, step) { const o = []; for (let s = s1; s < s2; s += step) { const q = pointAt(pts, s); o.push([q.p[0] + q.n[0] * dOff, q.p[1] + q.n[1] * dOff]); } const q = pointAt(pts, s2); o.push([q.p[0] + q.n[0] * dOff, q.p[1] + q.n[1] * dOff]); return o; }
  let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const PAL = {
    pine: { ground: '#183d22', deep: '#2a5a2c', rough: '#3b7934', fair: '#5aaa49', fair2: '#6bbb57', green: '#7fd16a', green2: '#8fdc7a', fringe: '#4e9a40', tree: ['#0c2914', '#174424', '#2b6a35', '#3f8a45'], sand: '#ecdcab', sandDark: '#c5aa6b', water: ['#174f86', '#2a7fbf', '#8fd0f0'], path: '#dad3c1', trunk: '#5a3b22' },
    coastal: { ground: '#dcc995', deep: '#a8b36c', rough: '#88ac57', fair: '#76be55', fair2: '#86ca64', green: '#86dc73', green2: '#96e584', fringe: '#62a748', tree: ['#8c7d50', '#a69567', '#c2b07c', '#d8c690'], sand: '#f1e3b6', sandDark: '#cdb57b', water: ['#145a92', '#2b8ccc', '#9fdcf5'], path: '#e0d9c6', trunk: '#6b5030' },
    highland: { ground: '#3f5f37', deep: '#5a7a40', rough: '#6b9044', fair: '#82b556', fair2: '#90c163', green: '#9be17a', green2: '#a9e98a', fringe: '#6fa24a', tree: ['#1e3820', '#2c4e2b', '#406a37', '#5a8a47'], rock: ['#5f6268', '#7d8087', '#a3a6ad'], sand: '#e6d6a2', sandDark: '#bea468', water: ['#1d5b8a', '#3a8cc2', '#9fd4ef'], path: '#d3cdbd', trunk: '#4d3520' },
    volcanic: { ground: '#1f1f24', deep: '#2f4a2c', rough: '#3f6b33', fair: '#5aa646', fair2: '#67b252', green: '#8cd86a', green2: '#9ae27a', fringe: '#5a913f', tree: ['#141418', '#26262c', '#3a3a42', '#55555f'], rock: ['#121216', '#25252b', '#3d3d46'], sand: '#cbbd98', sandDark: '#9c8c64', water: ['#1d4f7a', '#2f7bb0', '#8cc8e6'], path: '#bdb6a8', trunk: '#2b211a' },
    spooky: { ground: '#0d1a13', deep: '#1c3524', rough: '#284b2d', fair: '#3c723d', fair2: '#467f46', green: '#5aab54', green2: '#66b85f', fringe: '#356a34', tree: ['#060d09', '#0e1d13', '#1a3020', '#284430'], sand: '#a9a083', sandDark: '#7d7559', water: ['#0e2c40', '#1b4a66', '#5f8fa8'], path: '#8f8b80', trunk: '#2a1d14' },
  };
  function noisePattern(ctx, dark, light, n = 160) {
    const c = document.createElement('canvas'); c.width = c.height = n;
    const x = c.getContext('2d'), img = x.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { const v = Math.random(); const a = v < 0.5 ? dark : light; img.data[i * 4] = a[0]; img.data[i * 4 + 1] = a[1]; img.data[i * 4 + 2] = a[2]; img.data[i * 4 + 3] = Math.abs(v - 0.5) * 2 * a[3]; }
    x.putImageData(img, 0, 0);
    return ctx.createPattern(c, 'repeat');
  }

  // world -> texture pixels: x right, y up (flipped)
  function bake(h, opts = {}) {
    const P = PAL[h.venue] || PAL.pine;
    const outer = h.hw + h.rough + h.deep;
    // bounding box
    const M = opts.margin || 170; const pts = [...sub(h.line, -M, h.len + M, -outer - M, 10), ...sub(h.line, -M, h.len + M, outer + M, 10)];
    let x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
    // pixels per yard, kept inside what phones allow for one canvas / texture
    const maxSide = opts.maxSide || 4096, maxPx = opts.maxPx || 9e6;
    const ppy = Math.min(opts.ppy || 5, maxSide / (x1 - x0), maxSide / (y1 - y0), Math.sqrt(maxPx / ((x1 - x0) * (y1 - y0))));
    const W = Math.ceil((x1 - x0) * ppy), H = Math.ceil((y1 - y0) * ppy);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.setTransform(ppy, 0, 0, -ppy, -x0 * ppy, y1 * ppy);
    const px = 1 / ppy; // one texture pixel in yards
    seed = 7 + h.n * 13 + Math.round(h.len);
    const poly = (p, w, c, cap = 'round') => { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.lineCap = cap; ctx.lineJoin = 'round'; ctx.stroke(); };
    const fillPoly = (p, c) => { ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); };
    const ell = (s, grow = 0) => { ctx.beginPath(); ctx.ellipse(s.c[0], s.c[1], s.rx + grow, s.ry + grow, s.rot, 0, Math.PI * 2); };
    const circ = (c, r) => { ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, Math.PI * 2); };
    const soft = (blur, col, ox = 0.6, oy = -0.6) => { ctx.shadowColor = col; ctx.shadowBlur = blur * ppy; ctx.shadowOffsetX = ox * ppy; ctx.shadowOffsetY = -oy * ppy; };
    const noSoft = () => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; };

    // ---- ground and the sides of the hole ----
    ctx.fillStyle = h.crossing ? P.water[0] : P.ground; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const far = 3000, a0 = pointAt(h.line, -200), a1 = pointAt(h.line, h.len + 200), mid = cut(h.line, -200, h.len + 200);
    const sides = [];
    if (!h.crossing) h.edges.forEach((e, i) => {
      const sg = i ? 1 : -1;
      const pg = [...mid, [a1.p[0] + a1.t[0] * far + a1.n[0] * sg * far, a1.p[1] + a1.t[1] * far + a1.n[1] * sg * far], [a0.p[0] - a0.t[0] * far + a0.n[0] * sg * far, a0.p[1] - a0.t[1] * far + a0.n[1] * sg * far]];
      sides.push({ e, sg });
      fillPoly(pg, e === 'sea' ? P.water[0] : e === 'rock' ? (P.rock ? P.rock[0] : '#444') : e === 'dunes' ? P.ground : P.ground);
    });
    // the sea: lighter shallows near the shore, and surf lines
    for (const { e, sg } of sides) if (e === 'sea') {
      for (let k = 6; k >= 1; k--) poly(sub(h.line, -120, h.len + 120, sg * (outer + k * 7), 8), 14, `rgba(80,170,220,${0.08 + 0.02 * (6 - k)})`);
      poly(sub(h.line, -120, h.len + 120, sg * (outer + 4), 6), 5, '#e9dca8'); // beach
      poly(sub(h.line, -120, h.len + 120, sg * (outer + 7), 6), 0.9, 'rgba(255,255,255,.75)');
      poly(sub(h.line, -120, h.len + 120, sg * (outer + 11), 6), 0.5, 'rgba(255,255,255,.35)');
    }
    // mountainside: shaded slope
    for (const { e, sg } of sides) if (e === 'rock' && P.rock) {
      for (let i = 0; i < 900; i++) { const s = -150 + rnd() * (h.len + 300), dd = sg * (outer + 4 + rnd() * 150), q = pointAt(h.line, s); const p = [q.p[0] + q.n[0] * dd, q.p[1] + q.n[1] * dd]; ctx.fillStyle = rnd() < 0.5 ? P.rock[1] : 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(p[0], p[1], 0.6 + rnd() * 2.2, 0.5 + rnd() * 1.4, rnd() * 3, 0, 6.28); ctx.fill(); }
    }
    if (h.crossing) {
      // deep water with lighter shallows round each island
      for (const is of h.islands) {
        const g = ctx.createRadialGradient(is.c[0], is.c[1], is.r, is.c[0], is.c[1], is.r + 26);
        g.addColorStop(0, P.water[2]); g.addColorStop(0.25, P.water[1]); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; circ(is.c, is.r + 26); ctx.fill();
      }
      for (const is of h.islands) {
        soft(3, 'rgba(0,0,0,.45)'); ctx.fillStyle = '#e8d9a5'; circ(is.c, is.r + 1.6); ctx.fill(); noSoft();
        ctx.fillStyle = P.rough; circ(is.c, is.r); ctx.fill();
        ctx.fillStyle = P.fair; circ(is.c, is.r - 3); ctx.fill();
      }
    } else {
      // ---- the corridor: deep rough, rough, fairway, with soft edges ----
      const ext = cut(h.line, -60, h.len + 60), rl = cut(h.line, -20, h.len + 25), fw = cut(h.line, h.fwStart, h.len);
      soft(2.5, 'rgba(0,0,0,.35)', 0, 0); poly(ext, outer * 2, P.deep); noSoft();
      soft(2, 'rgba(0,0,0,.25)', 0, 0); poly(rl, (h.hw + h.rough) * 2, P.rough); noSoft();
      // tufts in the rough
      for (let i = 0; i < 2600; i++) {
        const s = -50 + rnd() * (h.len + 100), d = (rnd() - 0.5) * 2 * outer, q = pointAt(h.line, s);
        if (Math.abs(d) < h.hw + 1 && s > h.fwStart) continue;
        const p = [q.p[0] + q.n[0] * d, q.p[1] + q.n[1] * d], deep = Math.abs(d) > h.hw + h.rough;
        ctx.strokeStyle = rnd() < 0.5 ? (deep ? 'rgba(10,40,15,.45)' : 'rgba(20,60,25,.35)') : 'rgba(170,220,120,.18)';
        ctx.lineWidth = px * 1.2; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + (rnd() - 0.5) * 0.8, p[1] + 0.6 + rnd() * 0.6); ctx.stroke();
      }
      soft(1.6, 'rgba(0,0,0,.35)', 0.3, -0.3); poly(fw, h.hw * 2 + 0.6, P.fringe, 'butt'); noSoft();
      poly(fw, h.hw * 2, P.fair, 'butt');
      // mowing stripes, with a gentle cross pattern
      for (let s = h.fwStart; s < h.len; s += 20) poly(cut(h.line, s, Math.min(h.len, s + 10)), h.hw * 2, P.fair2, 'butt');
      // a light 'sheen' across the fairway
      const sheen = ctx.createLinearGradient(x0, y1, x1, y0); sheen.addColorStop(0, 'rgba(255,255,230,.10)'); sheen.addColorStop(0.5, 'rgba(255,255,230,0)'); sheen.addColorStop(1, 'rgba(0,0,30,.08)');
      ctx.save(); ctx.globalCompositeOperation = 'source-atop'; poly(fw, h.hw * 2, sheen, 'butt'); ctx.restore();
    }
    // ---- tee box ----
    ctx.save(); ctx.translate(h.tee[0], h.tee[1]); const ta = Math.atan2(h.line[1][0] - h.line[0][0], h.line[1][1] - h.line[0][1]); ctx.rotate(-ta);
    soft(1, 'rgba(0,0,0,.35)'); ctx.fillStyle = P.fair2; ctx.beginPath(); ctx.roundRect(-5.5, -3.5, 11, 7, 1.2); ctx.fill(); noSoft();
    for (let k = -2; k <= 2; k++) { ctx.fillStyle = k % 2 ? P.fair : P.fair2; ctx.fillRect(-5.5, k * 1.4 - 0.7, 11, 1.4); }
    ctx.fillStyle = '#fff'; circ([-4, 2.5], 0.6); ctx.fill(); circ([4, 2.5], 0.6); ctx.fill();
    ctx.restore();
    // ---- cart path ----
    if (h.path) { soft(0.8, 'rgba(0,0,0,.4)', 0.2, -0.2); poly(h.path.pts, h.path.w + 0.5, '#8d8676'); noSoft(); poly(h.path.pts, h.path.w, P.path); poly(h.path.pts, 0.18, 'rgba(255,255,255,.55)'); }
    // ---- water: ponds, the burn, island and portal rings ----
    const water = (drawShape, fillShape) => {
      ctx.save(); drawShape(); ctx.clip();
      ctx.fillStyle = P.water[0]; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      ctx.restore();
      // shallows: a lighter band inside the shore
      ctx.save(); drawShape(); ctx.clip(); ctx.lineWidth = 7; ctx.strokeStyle = P.water[1]; drawShape(); ctx.stroke(); ctx.lineWidth = 2.5; ctx.strokeStyle = P.water[2]; ctx.globalAlpha = 0.55; drawShape(); ctx.stroke(); ctx.restore();
      // shoreline: a dark lip then a thin bright line
      ctx.lineWidth = 0.9; ctx.strokeStyle = 'rgba(20,40,20,.55)'; drawShape(); ctx.stroke();
      ctx.lineWidth = 0.35; ctx.strokeStyle = 'rgba(255,255,255,.7)'; drawShape(); ctx.stroke();
      void fillShape;
    };
    if (h.island) water(() => circ(h.green.c, h.island.water));
    if (h.portal) water(() => circ(h.portal.c, h.portal.water));
    for (const s of h.shapes) if (s.k === 'water') water(() => ell(s));
    if (h.burn) {
      const a = h.burn.a, b = h.burn.b, w = h.burn.w;
      poly([a, b], w + 2.2, '#3d5a2a'); poly([a, b], w + 0.8, '#7b6a45');
      poly([a, b], w, P.water[0]); poly([a, b], w * 0.55, P.water[1]); poly([a, b], w * 0.2, 'rgba(160,215,245,.5)');
    }
    if (h.bridge) {
      const a = h.bridge.a, b = h.bridge.b, l = D(a, b), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [t[1], -t[0]];
      soft(1.5, 'rgba(0,0,0,.5)', 0.8, -0.8); poly([a, b], h.bridge.w, '#7c552f', 'butt'); noSoft();
      for (let k = 0; k <= l; k += 0.9) { const p = [a[0] + t[0] * k, a[1] + t[1] * k]; poly([[p[0] - n[0] * h.bridge.w / 2, p[1] - n[1] * h.bridge.w / 2], [p[0] + n[0] * h.bridge.w / 2, p[1] + n[1] * h.bridge.w / 2]], 0.7, k % 1.8 < 0.9 ? '#a77845' : '#94663a', 'butt'); }
      poly([[a[0] + n[0] * h.bridge.w / 2, a[1] + n[1] * h.bridge.w / 2], [b[0] + n[0] * h.bridge.w / 2, b[1] + n[1] * h.bridge.w / 2]], 0.45, '#4e3218', 'butt');
      poly([[a[0] - n[0] * h.bridge.w / 2, a[1] - n[1] * h.bridge.w / 2], [b[0] - n[0] * h.bridge.w / 2, b[1] - n[1] * h.bridge.w / 2]], 0.45, '#4e3218', 'butt');
    }
    if (h.drop) { ctx.fillStyle = 'rgba(255,255,255,.18)'; circ(h.drop, 4); ctx.fill(); ctx.setLineDash([1, 0.8]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.35; circ(h.drop, 4); ctx.stroke(); ctx.setLineDash([]); }
    // ---- bunkers, leaves, lava ----
    for (const s of h.shapes) {
      if (s.k === 'bunker') {
        soft(1.2, 'rgba(0,0,0,.35)', 0, 0); ctx.fillStyle = P.fringe; ell(s, 0.8); ctx.fill(); noSoft();
        ctx.fillStyle = P.sand; ell(s); ctx.fill();
        ctx.save(); ell(s); ctx.clip();
        const g = ctx.createLinearGradient(s.c[0] - s.rx, s.c[1] + s.ry, s.c[0] + s.rx, s.c[1] - s.ry); g.addColorStop(0, 'rgba(120,90,40,.45)'); g.addColorStop(0.35, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(255,255,240,.35)');
        ctx.fillStyle = g; ctx.fillRect(s.c[0] - 20, s.c[1] - 20, 40, 40);
        for (let i = 0; i < 90; i++) { ctx.fillStyle = rnd() < 0.5 ? 'rgba(150,120,60,.35)' : 'rgba(255,255,255,.35)'; ctx.fillRect(s.c[0] + (rnd() - 0.5) * s.rx * 2, s.c[1] + (rnd() - 0.5) * s.rx * 2, px * 1.2, px * 1.2); }
        // rake lines
        ctx.strokeStyle = 'rgba(160,130,70,.25)'; ctx.lineWidth = px;
        for (let k = -s.rx; k < s.rx; k += 1.1) { ctx.beginPath(); ctx.ellipse(s.c[0], s.c[1], Math.abs(k) + 0.5, (Math.abs(k) + 0.5) * s.ry / s.rx, s.rot, 0, Math.PI * 2); ctx.stroke(); }
        ctx.restore();
      } else if (s.k === 'leaves') {
        for (let i = 0; i < 70; i++) {
          const a = rnd() * 6.28, r = Math.sqrt(rnd()), p = [s.c[0] + Math.cos(a) * s.rx * r, s.c[1] + Math.sin(a) * s.ry * r];
          ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(rnd() * 6.28);
          ctx.fillStyle = ['#c1561e', '#e08a2a', '#f2b541', '#9c3f17', '#d46d22'][Math.floor(rnd() * 5)];
          ctx.beginPath(); ctx.ellipse(0, 0, 0.75, 0.42, 0, 0, 6.28); ctx.fill(); ctx.restore();
        }
      } else if (s.k === 'lava') {
        soft(4, 'rgba(255,90,20,.9)', 0, 0); ctx.fillStyle = '#2a1410'; ell(s, 1.2); ctx.fill(); noSoft();
        const g = ctx.createRadialGradient(s.c[0], s.c[1], 0.5, s.c[0], s.c[1], Math.max(s.rx, s.ry));
        g.addColorStop(0, '#fff2a8'); g.addColorStop(0.3, '#ffb22e'); g.addColorStop(0.7, '#ff5a1a'); g.addColorStop(1, '#b81f0d');
        ctx.save(); ell(s); ctx.clip(); ctx.fillStyle = g; ctx.fillRect(s.c[0] - 20, s.c[1] - 20, 40, 40);
        ctx.strokeStyle = 'rgba(60,15,5,.55)'; ctx.lineWidth = 0.5; // crust plates
        for (let i = 0; i < 9; i++) { ctx.beginPath(); let p = [s.c[0] + (rnd() - 0.5) * s.rx * 2, s.c[1] + (rnd() - 0.5) * s.ry * 2]; ctx.moveTo(p[0], p[1]); for (let k = 0; k < 4; k++) { p = [p[0] + (rnd() - 0.5) * 4, p[1] + (rnd() - 0.5) * 4]; ctx.lineTo(p[0], p[1]); } ctx.stroke(); }
        ctx.restore();
      }
    }
    // ---- the animal's patch ----
    if (h.animal) { ctx.save(); ctx.setLineDash([1.2, 0.9]); ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 0.35; ell(h.animal); ctx.fillStyle = 'rgba(80,50,20,.18)'; ctx.fill(); ctx.stroke(); ctx.restore(); }
    // ---- greens ----
    const green = (c, r, col, col2, collar) => {
      soft(1.8, 'rgba(0,0,0,.4)', 0.4, -0.4); ctx.fillStyle = collar; circ(c, r + 1.3); ctx.fill(); noSoft();
      const g = ctx.createRadialGradient(c[0] - r * 0.35, c[1] + r * 0.35, r * 0.1, c[0], c[1], r);
      g.addColorStop(0, col2); g.addColorStop(1, col);
      ctx.fillStyle = g; circ(c, r); ctx.fill();
      ctx.save(); circ(c, r); ctx.clip(); ctx.globalAlpha = 0.12; // checker mowing
      for (let k = -r; k < r; k += 2.2) { ctx.fillStyle = Math.round(k / 2.2) % 2 ? '#ffffff' : '#000000'; ctx.fillRect(c[0] + k, c[1] - r, 1.1, r * 2); }
      ctx.restore();
    };
    if (h.portal) { green(h.portal.c, h.portal.r, P.green, P.green2, P.fringe); }
    if (h.island) { ctx.fillStyle = '#e8d9a5'; circ(h.green.c, h.island.r + 0.8); ctx.fill(); ctx.fillStyle = P.rough; circ(h.green.c, h.island.r); ctx.fill(); }
    green(h.green.c, h.green.r, P.green, P.green2, P.fringe);
    // ---- trees and rocks along the edges (each with a soft shadow) ----
    if (!opts.noTrees) paintTrees(ctx, h, P, outer, sides, soft, noSoft, circ);
    return { canvas: cv, x0, y0, x1, y1, ppy };
  }
  function paintTrees(ctx, h, P, outer, sides, soft, noSoft, circ) {
    const trees = treeList(h, outer, sides);
    // shadows first (all of them), then the crowns, so no shadow lands on a crown
    ctx.fillStyle = 'rgba(0,0,0,.32)';
    for (const t of trees) { ctx.beginPath(); ctx.ellipse(t.p[0] + t.r * 0.55, t.p[1] - t.r * 0.55, t.r * 1.05, t.r * 0.9, -0.6, 0, 6.28); ctx.fill(); }
    for (const t of trees) {
      if (t.rock) {
        const R = P.rock || ['#333', '#555', '#777'];
        ctx.fillStyle = R[0]; star(ctx, t.p, t.r, t.r * 0.82, 7, t.rot); ctx.fill();
        ctx.fillStyle = R[1]; star(ctx, [t.p[0] - t.r * 0.18, t.p[1] + t.r * 0.18], t.r * 0.7, t.r * 0.6, 7, t.rot); ctx.fill();
        ctx.fillStyle = R[2]; star(ctx, [t.p[0] - t.r * 0.35, t.p[1] + t.r * 0.35], t.r * 0.3, t.r * 0.25, 5, t.rot); ctx.fill();
        continue;
      }
      // a conifer seen from above: layered star shapes, lit from the top left
      const T = P.tree;
      ctx.fillStyle = T[0]; star(ctx, t.p, t.r, t.r * 0.62, 9, t.rot); ctx.fill();
      ctx.fillStyle = T[1]; star(ctx, [t.p[0] - t.r * 0.08, t.p[1] + t.r * 0.08], t.r * 0.78, t.r * 0.48, 9, t.rot + 0.3); ctx.fill();
      ctx.fillStyle = T[2]; star(ctx, [t.p[0] - t.r * 0.16, t.p[1] + t.r * 0.16], t.r * 0.52, t.r * 0.32, 8, t.rot + 0.6); ctx.fill();
      ctx.fillStyle = T[3]; star(ctx, [t.p[0] - t.r * 0.24, t.p[1] + t.r * 0.24], t.r * 0.22, t.r * 0.14, 6, t.rot); ctx.fill();
    }
    void soft; void noSoft; void circ;
  }
  function treeList(h, outer, sides) {
    const out = [];
    for (const { e, sg } of sides) {
      if (e !== 'trees' && e !== 'rock' && e !== 'dunes') continue;
      const step = e === 'dunes' ? 26 : 6.5, rows = e === 'dunes' ? 1 : 5;
      for (let s = -50; s < h.len + 60; s += step) for (let row = 0; row < rows; row++) {
        const r1 = rnd(), r2 = rnd();
        const q = pointAt(h.line, s + r1 * step), dd = sg * (outer + 2.5 + row * 7.5 + r2 * 4);
        const p = [q.p[0] + q.n[0] * dd, q.p[1] + q.n[1] * dd];
        out.push({ p, r: e === 'rock' ? 2.2 + r1 * 2.6 : e === 'dunes' ? 1.6 + r2 : 3.4 + r2 * 2.6 - row * 0.1, rock: e === 'rock', rot: r1 * 6.28, h: 9 + r2 * 9 });
      }
    }
    out.sort((a, b) => b.p[1] - a.p[1]);
    return out;
  }
  function star(ctx, c, ro, ri, n, rot) {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro, a = rot + (i * Math.PI) / n; const x = c[0] + Math.cos(a) * r, y = c[1] + Math.sin(a) * r; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.closePath();
  }
  window.GolfPaint = { bake, PAL, pointAt, cut, sub, treeList, D };
})();
