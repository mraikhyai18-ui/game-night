'use strict';
// Golf: a 3D view from behind the ball (golf3d.js) with a mini-map, or the top-down map on a canvas.
// Tap the course to aim (drag to fine-tune), pick a club, press Swing and stop the meter.
// On the big screen (TV) it shows the live leaderboard instead.
GN.register('golf', (root, api) => {
  const CLUBS = [['D', 'Driver', 278, 26, 34], ['3W', '3 wood', 243, 20, 32], ['5W', '5 wood', 221, 16, 31], ['4i', '4 iron', 199, 12, 30], ['6i', '6 iron', 179, 9, 30], ['8i', '8 iron', 156, 7, 31], ['PW', 'Wedge', 131, 5, 32]];
  const LIE = { tee: ['Tee', 1], fairway: ['Fairway', 1], green: ['Green', 1], rough: ['Rough', 0.84], deep: ['Deep rough', 0.62], bunker: ['Bunker', 0.7, 160], leaves: ['Leaves', 0.7, 160], path: ['Cart path', 0.92], bridge: ['Bridge', 0.94] };
  const METER = { PURE: 0.945, SOLID: 0.72, MAX: 1.15, SWEEP: 1.55 }; // seconds from 0 to the top of the bar
  const PCOL = ['#ff5d73', '#2f80ed', '#ffd23f', '#3ddc97', '#c77dff', '#ff8a3d', '#4cc9f0', '#f72585'];
  const THEME = {
    pine: { ground: '#1f4a2a', deep: '#2d6631', rough: '#3d8139', fair: '#5cae4f', stripe: '#67ba59', tree: ['#163d22', '#245c32'], green: '#7fd36e' },
    coastal: { ground: '#d9c592', deep: '#9fae6a', rough: '#7fa651', fair: '#7cbf5a', stripe: '#88c965', tree: ['#a99868', '#c7b483'], green: '#8ee07a', sea: '#2a78b5' },
    highland: { ground: '#4a6b3d', deep: '#5c7d43', rough: '#6d9147', fair: '#86b55a', stripe: '#91bf64', tree: ['#2c4a2a', '#3d6236'], green: '#9ee07c', rock: '#7d7f86' },
    volcanic: { ground: '#26262b', deep: '#3a4a2f', rough: '#4f6a36', fair: '#6aa046', stripe: '#74aa50', tree: ['#1a1a1e', '#33333a'], green: '#8fd86b', rock: '#2e2e33' },
    spooky: { ground: '#101d17', deep: '#1f3b26', rough: '#2b5130', fair: '#3f7740', stripe: '#468147', tree: ['#0b1510', '#18291e'], green: '#5fae58' },
  };
  root.innerHTML = `
    <style>
      .gf { position:absolute; inset:0; overflow:hidden; background:#0d1b2a; touch-action:none; user-select:none; -webkit-user-select:none; }
      .gf canvas { position:absolute; inset:0; width:100%; height:100%; display:block; }
      .gf-top { position:absolute; left:0; right:0; top:0; display:flex; gap:8px; align-items:flex-start; padding:8px 10px; pointer-events:none;
        background:linear-gradient(rgba(0,0,0,.55), transparent); }
      .gf-top .hole { font-weight:800; font-size:17px; line-height:1.15; text-shadow:0 1px 3px #000; }
      .gf-top .hole small { display:block; font-weight:600; font-size:12.5px; opacity:.85; }
      .gf-wind { margin-left:auto; text-align:center; font-weight:800; font-size:13px; text-shadow:0 1px 3px #000; }
      .gf-wind i { display:block; font-style:normal; font-size:26px; line-height:1; transition: transform .3s; }
      .gf-btns { position:absolute; right:10px; top:58px; display:flex; flex-direction:column; gap:6px; }
      .gf-btns button { width:42px; height:42px; border-radius:12px; border:1px solid rgba(255,255,255,.25); background:rgba(13,27,42,.75); color:#fff; font-size:18px; cursor:pointer; }
      .gf-lie { position:absolute; left:10px; top:58px; background:rgba(13,27,42,.78); border:1px solid rgba(255,255,255,.18); border-radius:10px; padding:5px 9px; font-size:12.5px; pointer-events:none; }
      .gf-lie b { font-size:14px; }
      .gf-others { position:absolute; left:10px; top:100px; display:flex; flex-direction:column; gap:4px; pointer-events:none; }
      .gf-others span { background:rgba(13,27,42,.7); border-radius:999px; padding:3px 9px 3px 4px; font-size:12px; display:flex; gap:5px; align-items:center; }
      .gf-others i { width:16px; height:16px; border-radius:50%; display:inline-block; }
      .gf-bot { position:absolute; left:0; right:0; bottom:0; padding:8px 10px max(10px, env(safe-area-inset-bottom)); background:linear-gradient(transparent, rgba(0,0,0,.7) 30%); }
      .gf-clubs { display:flex; gap:5px; overflow-x:auto; padding-bottom:6px; scrollbar-width:none; }
      .gf-clubs button { flex:none; border:1px solid rgba(255,255,255,.25); background:rgba(13,27,42,.8); color:#fff; border-radius:12px; padding:6px 9px; font-weight:800; font-size:14px; cursor:pointer; min-width:52px; }
      .gf-clubs button small { display:block; font-weight:600; font-size:11px; opacity:.75; }
      .gf-clubs button.on { background:#fff; color:#0d1b2a; }
      .gf-row { display:flex; gap:8px; align-items:center; }
      .gf-swing { flex:1; border:0; border-radius:16px; padding:15px; font-size:19px; font-weight:900; background:#ff8a3d; color:#2b1300; cursor:pointer; }
      .gf-swing:disabled { opacity:.45; }
      .gf-info { font-size:12.5px; color:#d5e2ee; min-width:84px; text-align:right; line-height:1.25; }
      .gf-meter { position:absolute; right:14px; bottom:120px; width:34px; height:min(46vh, 330px); border-radius:12px; background:rgba(0,0,0,.6); border:2px solid #fff; overflow:hidden; display:none; }
      .gf-meter.on { display:block; }
      .gf-meter .z { position:absolute; left:0; right:0; }
      .gf-meter .fill { position:absolute; left:4px; right:4px; bottom:0; top:0; background:#fff; border-radius:6px; opacity:.9; transform-origin:50% 100%; transform:scaleY(0); will-change:transform; }
      .gf-meter .tgt { position:absolute; left:0; right:0; height:4px; margin-bottom:-2px; background:#ff8a3d; box-shadow:0 0 0 1px #2b1300; display:none; }
      .gf-meter .tgt.on { display:block; }
      .gf-meter .tick { position:absolute; left:-4px; right:-4px; height:2px; background:#fff; }
      .gf-tapnote { position:absolute; left:0; right:60px; bottom:130px; text-align:center; font-weight:900; font-size:22px; text-shadow:0 2px 6px #000; display:none; pointer-events:none; }
      .gf-tapnote.on { display:block; }
      .gf-toast { position:absolute; left:50%; top:96px; transform:translateX(-50%); background:rgba(13,27,42,.9); border:1px solid rgba(255,255,255,.2); border-radius:14px; padding:8px 14px; font-weight:800; font-size:15px; text-align:center; pointer-events:none; opacity:0; transition:opacity .3s; max-width:88vw; }
      .gf-toast.on { opacity:1; }
      .gf-card { position:absolute; inset:0; background:rgba(5,12,20,.88); display:none; align-items:center; justify-content:center; padding:16px; z-index:5; }
      .gf-card.on { display:flex; }
      .gf-box { background:#13263b; border:1px solid #24405e; border-radius:18px; padding:18px; width:100%; max-width:560px; max-height:100%; overflow:auto; text-align:center; }
      .gf-box h2 { margin:0 0 4px; font-size:28px; }
      .gf-box .sub { color:#8aa1b8; margin:0 0 12px; }
      .gf-tbl { width:100%; border-collapse:collapse; font-size:13px; font-variant-numeric:tabular-nums; }
      .gf-tbl th, .gf-tbl td { padding:5px 3px; text-align:center; border-bottom:1px solid #24405e; }
      .gf-tbl td.nm { text-align:left; max-width:110px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:700; }
      .gf-tbl .sc { display:inline-block; min-width:22px; height:22px; line-height:22px; border-radius:4px; }
      .gf-tbl .b1 { border:2px solid #ffd23f; border-radius:50%; line-height:18px; }
      .gf-tbl .b2 { border:2px solid #ffd23f; border-radius:50%; box-shadow:0 0 0 2px #13263b, 0 0 0 4px #ffd23f; line-height:18px; }
      .gf-tbl .o1 { border:2px solid #8aa1b8; line-height:18px; }
      .gf-tbl .o2 { border:2px solid #ff5d73; line-height:18px; }
      .gf-tbl .cur { color:#ff8a3d; }
      .gf-tbl tr.me td { background:rgba(255,138,61,.12); }
      .gf-big { font-size:clamp(30px, 9vw, 52px); font-weight:950; margin:0; }
      .gf-act { display:flex; gap:8px; justify-content:center; margin-top:14px; flex-wrap:wrap; }
      .gf-act button { border:0; border-radius:14px; padding:13px 20px; font-weight:900; font-size:16px; background:#ff8a3d; color:#2b1300; cursor:pointer; }
      .gf-act button.ghost { background:transparent; color:#fff; border:1px solid #24405e; }
      /* the big screen */
      .gf-tv { position:absolute; inset:0; overflow:auto; padding:24px 34px; background:radial-gradient(circle at 80% 0%, rgba(120,200,90,.25), transparent 55%), #0b2416; }
      .gf-tv h1 { margin:0; font-size:44px; }
      .gf-tv h1 small { font-size:20px; font-weight:600; color:#b9d6c2; margin-left:10px; }
      .gf-tv .gf-tbl { font-size:22px; margin-top:18px; }
      .gf-tv .gf-tbl th, .gf-tv .gf-tbl td { padding:9px 6px; }
      .gf-tv .gf-tbl .sc { min-width:34px; height:34px; line-height:34px; }
      .gf-tv .gf-tbl .b1, .gf-tv .gf-tbl .b2, .gf-tv .gf-tbl .o1, .gf-tv .gf-tbl .o2 { line-height:30px; }
      .gf-feed { margin-top:18px; font-size:22px; color:#d9f0de; }
      .gf-feed div { padding:4px 0; }
      /* the 3D view from behind the ball */
      .gf canvas.gf-3d { display:none; }
      .gf.is3d canvas.gf-3d { display:block; }
      .gf.is3d #gfc, .gf.is3d #gfIn, .gf.is3d #gfOut { display:none; }
      .gf-vig { position:absolute; inset:0; pointer-events:none; display:none; background:radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,.28) 100%); }
      .gf.is3d .gf-vig { display:block; }
      .gf canvas.gf-mini { position:absolute; inset:auto; right:10px; top:58px; width:66px; height:134px; border-radius:12px; border:2px solid rgba(255,255,255,.7); box-shadow:0 4px 12px rgba(0,0,0,.5); background:#000; display:none; cursor:crosshair; }
      .gf.is3d canvas.gf-mini { display:block; }
      .gf.is3d .gf-btns { top:200px; }
      .gf-dist { position:absolute; left:0; top:0; transform:translate(-50%,-100%); font-weight:900; font-size:13px; background:rgba(10,20,30,.72); border-radius:8px; padding:3px 7px; white-space:nowrap; pointer-events:none; display:none; }
      .gf.is3d .gf-dist.on { display:block; }
      .gf-load { position:absolute; left:50%; top:45%; transform:translate(-50%,-50%); background:rgba(13,27,42,.85); border-radius:12px; padding:8px 14px; font-weight:800; display:none; pointer-events:none; }
      .gf-load.on { display:block; }
    </style>
    <div class="gf" id="gf">
      <canvas id="gfc"></canvas>
      <div class="gf-vig"></div>
      <div class="gf-dist" id="gfDist"></div>
      <div class="gf-load" id="gfLoad">Loading the course…</div>
      <div class="gf-top"><div class="hole" id="gfHole"></div><div class="gf-wind" id="gfWind"></div></div>
      <div class="gf-lie" id="gfLie"></div>
      <div class="gf-others" id="gfOthers"></div>
      <canvas class="gf-mini" id="gfMini" aria-label="Map of the hole: tap to aim"></canvas>
      <div class="gf-btns"><button id="gfCard" aria-label="Scorecard">📋</button><button id="gfCenter" aria-label="Back to the ball">🎯</button><button id="gfView" aria-label="Switch view">🗺️</button><button id="gfIn" aria-label="Zoom in">＋</button><button id="gfOut" aria-label="Zoom out">－</button></div>
      <div class="gf-toast" id="gfToast"></div>
      <div class="gf-meter" id="gfMeter"></div>
      <div class="gf-tapnote" id="gfTap">TAP!</div>
      <div class="gf-bot" id="gfBot"><div class="gf-clubs" id="gfClubs"></div><div class="gf-row"><button class="gf-swing" id="gfSwing">Swing</button><div class="gf-info" id="gfInfo"></div></div></div>
      <div class="gf-card" id="gfCardBox"><div class="gf-box" id="gfBox"></div></div>
      <div class="gf-tv" id="gfTv" style="display:none"></div>
    </div>`;
  const q = (id) => root.querySelector('#' + id);
  const esc = api.esc;
  const cv = q('gfc'), ctx = cv.getContext('2d');
  let v = null, recvAt = 0, W = 0, H = 0, DPR = 1;
  let cam = { x: 0, y: 0, rot: 0, scale: 2 }, camTarget = null, userCam = false, zoom = 1;
  let aim = null, club = 'D', manualClub = false, aimFor = '';
  let meter = null; // { t0 }
  let anim = new Map(); // player id -> { n, frames, t0 (local seconds), from }
  let seenShot = new Map(), lastHoleKey = '', showCard = false, toastT = 0, lastFrame = 0, raf = 0;
  const isScreen = () => document.body.classList.contains('tv');
  const lobby = GN.screenLobby(api, {
    logo: 'GOLF', tagline: 'Nine holes on your phone. Pick a club, tap to aim, stop the swing meter.',
    divider: '<div style="height:12px;background:repeating-linear-gradient(90deg,#5cae4f 0 22px,#67ba59 22px 44px)"></div>', rerender: () => renderTv(true),
    theme: { ink: '#0b2416', shadow: '#2d6631', accent: '#2d8a3e', soft: '#cfe8d6', mute: '#40604a', logo2: '#ffd23f', faint: '#7fa38a' },
  });
  const nowS = () => performance.now() / 1000;
  const serverNow = () => (v ? v.now + (nowS() - recvAt) : 0);

  // ---------- geometry helpers (yards; y runs up the hole) ----------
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
  function sub(pts, s1, s2, dOff = 0, step = 6) { // the polyline between s1 and s2, offset sideways
    const out = [];
    for (let s = s1; s < s2; s += step) { const q = pointAt(pts, s); out.push([q.p[0] + q.n[0] * dOff, q.p[1] + q.n[1] * dOff]); }
    const q = pointAt(pts, s2); out.push([q.p[0] + q.n[0] * dOff, q.p[1] + q.n[1] * dOff]);
    return out;
  }
  // the exact piece of a polyline between s1 and s2 (only its real corners, so strokes stay cheap)
  function cut(pts, s1, s2) {
    const out = [pointAt(pts, s1).p];
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) { acc += D(pts[i], pts[i + 1]); if (acc > s1 && acc < s2 && i < pts.length - 2) out.push(pts[i + 1]); }
    out.push(pointAt(pts, s2).p);
    return out;
  }
  const hash = (a, b) => { let x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  const hole = () => v && v.course && v.me && v.course.holes[v.me.hole];

  // ---------- camera ----------
  const CY = 0.5; // the camera centre's height on screen
  function setTransform() {
    const s = cam.scale, c = Math.cos(cam.rot), sn = Math.sin(cam.rot), cx = W / 2, cy = H * CY;
    ctx.setTransform(DPR * s * c, DPR * -s * sn, DPR * -s * sn, DPR * -s * c, DPR * (cx - s * (c * cam.x - sn * cam.y)), DPR * (cy + s * (sn * cam.x + c * cam.y)));
  }
  function toScreen(p) {
    const s = cam.scale, c = Math.cos(cam.rot), sn = Math.sin(cam.rot), x = p[0] - cam.x, y = p[1] - cam.y;
    return [W / 2 + s * (x * c - y * sn), H * CY - s * (x * sn + y * c)];
  }
  function toWorld(sx, sy) {
    const s = cam.scale, c = Math.cos(cam.rot), sn = Math.sin(cam.rot);
    const x = (sx - W / 2) / s, y = -(sy - H * CY) / s;
    return [cam.x + x * c + y * sn, cam.y - x * sn + y * c];
  }
  // frame the ball and where it's going: the line to the pin points up the screen
  function wantCam() {
    const h = hole(); if (!h) return null;
    const b = ballPos();
    const tgt = aim || h.pin;
    const rot = Math.atan2(h.pin[0] - b[0], h.pin[1] - b[1]);
    // the ball sits low on the screen (above the club bar), the target near the top
    const d = Math.max(45, Math.min(330, D(b, tgt)));
    const scale = ((H * 0.5) / (d + 18)) * zoom;
    const k = (H * 0.27) / scale; // the ball is 27% of the screen below the centre
    const u = [Math.sin(rot), Math.cos(rot)];
    return { x: b[0] + u[0] * k, y: b[1] + u[1] * k, rot, scale };
  }
  function camSettled() {
    if (!camTarget) return true;
    return Math.abs(camTarget.x - cam.x) < 0.05 && Math.abs(camTarget.y - cam.y) < 0.05 && Math.abs(camTarget.scale - cam.scale) < 0.002 && Math.abs(camTarget.rot - cam.rot) < 0.002;
  }
  function ballPos() {
    const a = v && anim.get(api.me);
    if (a && !a.done) { const f = frameAt(a, nowS() - a.t0); return [f[0], f[1]]; }
    return v && v.me ? [v.me.ball.x, v.me.ball.y] : [0, 0];
  }

  // ---------- drawing ----------
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    const r = root.getBoundingClientRect(); W = r.width; H = r.height;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    if (g3) g3.resize(W, H);
  }
  function poly(pts, width, color, cap = 'round') {
    if (pts.length < 2) return;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.lineWidth = width; ctx.strokeStyle = color; ctx.lineCap = cap; ctx.lineJoin = 'round'; ctx.stroke();
  }
  const circle = (c, r, fill) => { ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); };
  function ellipse(s, fill, stroke, lw) {
    ctx.beginPath(); ctx.ellipse(s.c[0], s.c[1], s.rx, s.ry, s.rot, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 0.8; ctx.stroke(); }
  }
  // emoji are drawn once per size onto a small canvas and reused: text drawing is slow on some devices
  const sprites = new Map();
  function sprite(ch, px) {
    const k = ch + '|' + px;
    let c = sprites.get(k);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = Math.ceil(px * 1.4 * DPR);
      const x = c.getContext('2d'); x.scale(DPR, DPR);
      x.font = `${px}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(ch, px * 0.7, px * 0.72);
      if (sprites.size > 200) sprites.clear();
      sprites.set(k, c);
    }
    return c;
  }
  function emoji(p, ch, px) { // drawn upright in screen space
    if (window.__gfNoEmoji) return;
    px = Math.max(12, Math.min(96, Math.round(px / 4) * 4));
    const sp = toScreen(p), img = sprite(ch, px), w = img.width / DPR;
    ctx.save(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.drawImage(img, sp[0] - w / 2, sp[1] - w / 2, w, w);
    ctx.restore();
  }
  // the static parts of a hole (offset lines, tree positions) are worked out once per hole
  const geoCache = new Map();
  function geo(h) {
    const key = `${v.course.seed}:${h.n}`;
    if (geoCache.has(key)) return geoCache.get(key);
    const outer = h.hw + h.rough + h.deep, g = { outer, edge: [], trees: [] };
    g.ext = cut(h.line, -60, h.len + 60);
    g.roughL = cut(h.line, -20, h.len + 25);
    g.fair = cut(h.line, h.fwStart, h.len);
    g.stripes = []; for (let s = h.fwStart; s < h.len; s += 24) g.stripes.push(cut(h.line, s, Math.min(h.len, s + 12)));
    // each side of the hole: a big polygon from the centre line outwards (the corridor is drawn over it)
    const far = 3000, a0 = pointAt(h.line, -200), a1 = pointAt(h.line, h.len + 200), mid = cut(h.line, -200, h.len + 200);
    if (!h.crossing) h.edges.forEach((e, i) => {
      const sg = i ? 1 : -1;
      g.edge.push({ e, poly: [...mid, [a1.p[0] + a1.t[0] * far + a1.n[0] * sg * far, a1.p[1] + a1.t[1] * far + a1.n[1] * sg * far], [a0.p[0] - a0.t[0] * far + a0.n[0] * sg * far, a0.p[1] - a0.t[1] * far + a0.n[1] * sg * far]] });
      if (e !== 'trees' && e !== 'rock') return;
      for (let s = -40; s < h.len + 50; s += 9) for (let row = 0; row < 3; row++) {
        const r1 = hash(s + row * 7, i + 3), r2 = hash(s * 1.7, row + i * 5);
        const q = pointAt(h.line, s + r1 * 7), dd = sg * (outer + 3 + row * 9 + r2 * 5);
        g.trees.push({ p: [q.p[0] + q.n[0] * dd, q.p[1] + q.n[1] * dd], r: e === 'rock' ? 2.5 + r1 * 2.5 : 3.6 + r2 * 2.4, rock: e === 'rock' });
      }
    });
    if (h.gust) { g.gustL = sub(h.line, h.gust.s1, h.gust.s2, -outer - 30, 4); g.gustR = sub(h.line, h.gust.s1, h.gust.s2, outer + 30, 4).reverse(); }
    if (geoCache.size > 30) geoCache.clear();
    geoCache.set(key, g);
    return g;
  }
  function drawHole(h, t) {
    const T = THEME[h.venue] || THEME.pine;
    const g = geo(h), outer = g.outer, SK = window.__gfSkip || {};
    // ground beyond the corridor
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = h.crossing ? '#2a78b5' : T.ground; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore();
    setTransform();
    if (!h.crossing) {
      if (!SK.edge) for (const { e, poly: pg } of g.edge) { // left and right of the corridor
        ctx.beginPath(); pg.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
        ctx.fillStyle = e === 'sea' ? '#2a78b5' : e === 'rock' ? (T.rock || '#555') : e === 'dunes' ? '#d9c592' : T.ground; ctx.fill();
      }
      if (h.edges.includes('sea')) { // waves
        const sg = h.edges[1] === 'sea' ? 1 : -1;
        for (let k = 0; k < 40; k++) { const s = (k * 23 + (t * 6) % 23) - 40, dd = outer + 12 + (k % 5) * 14; const p = sub(h.line, s, s + 10, sg * dd, 5); poly(p, 0.7, 'rgba(255,255,255,.35)'); }
      }
      if (!SK.bands) poly(g.ext, outer * 2, T.deep);
      poly(g.roughL, (h.hw + h.rough) * 2, T.rough);
      poly(g.fair, h.hw * 2, T.fair, 'butt');
      for (const st of g.stripes) poly(st, h.hw * 2, T.stripe, 'butt'); // mowing stripes
      // trees / rocks along the edges (only the ones on screen)
      const vw = (Math.hypot(W, H) / cam.scale) / 2 + 10;
      if (!SK.trees) for (const tr of g.trees) {
        if (Math.abs(tr.p[0] - cam.x) > vw || Math.abs(tr.p[1] - cam.y) > vw) continue;
        circle([tr.p[0] + 0.8, tr.p[1] - 0.8], tr.r, 'rgba(0,0,0,.25)');
        circle(tr.p, tr.r, tr.rock ? (T.rock || '#555') : T.tree[0]);
        circle([tr.p[0] - tr.r * 0.25, tr.p[1] + tr.r * 0.25], tr.r * 0.6, tr.rock ? 'rgba(255,255,255,.12)' : T.tree[1]);
      }
    } else {
      for (const is of h.islands) { circle(is.c, is.r, T.rough); circle(is.c, is.r - 3, T.fair); }
      for (let k = 0; k < 30; k++) { const p = [h.tee[0] + (hash(k, 1) - 0.5) * 260, h.tee[1] + hash(k, 2) * h.len * 1.2]; ctx.beginPath(); ctx.ellipse(p[0] + ((t * 3) % 10), p[1], 5, 0.6, 0, 0, 7); ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 0.6; ctx.stroke(); }
    }
    // tee
    ctx.save(); ctx.translate(h.tee[0], h.tee[1]); ctx.fillStyle = '#7cc76b'; ctx.fillRect(-4.5, -3, 9, 6); ctx.restore();
    circle([h.tee[0] - 3.5, h.tee[1] + 2.5], 0.7, '#fff'); circle([h.tee[0] + 3.5, h.tee[1] + 2.5], 0.7, '#fff');
    // cart path
    if (h.path && !SK.path) { poly(h.path.pts, h.path.w + 0.6, '#9d9686'); poly(h.path.pts, h.path.w, '#d8d1bf'); poly(h.path.pts, 0.25, 'rgba(255,255,255,.6)'); }
    // water: ponds, the burn, island and portal rings
    if (h.island) { circle(h.green.c, h.island.water, '#2a78b5'); circle(h.green.c, h.island.water, 'rgba(255,255,255,0)'); }
    if (h.portal) circle(h.portal.c, h.portal.water, '#2a78b5');
    for (const s of h.shapes) if (s.k === 'water') ellipse(s, '#2a78b5', 'rgba(255,255,255,.35)', 0.8);
    if (h.burn) { poly([h.burn.a, h.burn.b], h.burn.w + 1.5, '#5b7f3a'); poly([h.burn.a, h.burn.b], h.burn.w, '#2a78b5'); }
    if (h.bridge) { poly([h.bridge.a, h.bridge.b], h.bridge.w + 0.8, '#5a3b1f', 'butt'); poly([h.bridge.a, h.bridge.b], h.bridge.w, '#a0703c', 'butt'); }
    if (h.drop) { circle(h.drop, 4, 'rgba(255,255,255,.18)'); ctx.beginPath(); ctx.arc(h.drop[0], h.drop[1], 4, 0, 7); ctx.setLineDash([1.2, 1.2]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.4; ctx.stroke(); ctx.setLineDash([]); }
    if (!SK.shapes) for (const s of h.shapes) {
      if (s.k === 'bunker') ellipse(s, '#ecdca8', '#c9b57a', 0.6);
      else if (s.k === 'leaves') { ellipse(s, '#c46f2a', '#8e4b1a', 0.5); for (let k = 0; k < 6; k++) circle([s.c[0] + (hash(k, s.c[0]) - 0.5) * s.rx, s.c[1] + (hash(s.c[1], k) - 0.5) * s.ry], 0.6, '#f2a541'); }
      else if (s.k === 'lava') {
        const g = 0.6 + 0.4 * Math.sin(t * 2.4 + s.c[0]);
        ellipse({ ...s, rx: s.rx + 2, ry: s.ry + 2 }, `rgba(255,90,20,${0.25 * g})`); ellipse(s, '#ff5a1f', '#ffd166', 0.6);
        ellipse({ ...s, rx: s.rx * 0.5, ry: s.ry * 0.5 }, `rgba(255,220,100,${0.5 * g})`);
      }
    }
    // greens: the portal's satellite and exit, then the green with its putting rings
    if (h.portal) { circle(h.portal.c, h.portal.r, T.green); ctx.beginPath(); ctx.arc(h.portal.c[0], h.portal.c[1], 1.6, 0, 7); ctx.fillStyle = '#19c1b3'; ctx.fill(); ctx.lineWidth = 0.5; ctx.strokeStyle = '#7ff5ea'; ctx.beginPath(); ctx.arc(h.portal.c[0], h.portal.c[1], 2.6 + Math.sin(t * 3) * 0.4, 0, 7); ctx.stroke(); }
    if (h.island) circle(h.green.c, h.island.r, T.rough);
    circle(h.green.c, h.green.r + 1.2, T.fair);
    circle(h.green.c, h.green.r, T.green);
    ctx.lineWidth = 0.45;
    ctx.beginPath(); ctx.arc(h.pin[0], h.pin[1], h.rings.pale, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(h.pin[0], h.pin[1], h.rings.gold, 0, 7); ctx.fillStyle = 'rgba(255,210,63,.3)'; ctx.fill(); ctx.strokeStyle = '#ffd23f'; ctx.stroke();
    circle(h.pin, 0.5, '#111');
    if (h.portal) { ctx.beginPath(); ctx.arc(h.portal.exit[0], h.portal.exit[1], 1.3, 0, 7); ctx.strokeStyle = '#a855f7'; ctx.lineWidth = 0.6; ctx.stroke(); }
    // rocks and lanterns, the animal's patch
    for (const s of h.shapes) if (s.k === 'rock') { if (s.icon) emoji(s.c, s.icon, Math.max(14, s.r * 2.4 * cam.scale)); else { circle([s.c[0] + 0.5, s.c[1] - 0.5], s.r, 'rgba(0,0,0,.35)'); circle(s.c, s.r, h.venue === 'volcanic' ? '#1b1b1f' : '#8b8d93'); circle([s.c[0] - s.r * 0.3, s.c[1] + s.r * 0.3], s.r * 0.45, 'rgba(255,255,255,.18)'); } }
    if (h.animal && !SK.animal) { setTransform(); ctx.setLineDash([1.5, 1.2]); ellipse(h.animal, 'rgba(255,255,255,.08)', 'rgba(255,255,255,.7)', 0.5); ctx.setLineDash([]); emoji(h.animal.c, h.animal.icon, Math.max(16, 5 * cam.scale)); }
    setTransform();
    // the gust: a band of moving air
    if (h.gust && !SK.gust) {
      const push = h.gust.speed * Math.sin((2 * Math.PI * t) / h.gust.period + h.gust.phase);
      ctx.save();
      const mid = pointAt(h.line, (h.gust.s1 + h.gust.s2) / 2);
      ctx.fillStyle = `rgba(200,235,255,${0.08 + 0.1 * Math.abs(push) / h.gust.speed})`;
      ctx.beginPath();
      [...g.gustL, ...g.gustR].forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill();
      for (let k = 0; k < 18; k++) {
        const s = h.gust.s1 + hash(k, 9) * (h.gust.s2 - h.gust.s1), base = (hash(k, 4) - 0.5) * 2 * (outer + 30);
        const dd = ((base + push * t * 0.6 + 1000 * (outer + 30)) % (2 * (outer + 30))) - (outer + 30);
        const q = pointAt(h.line, s), a = [q.p[0] + q.n[0] * dd, q.p[1] + q.n[1] * dd], len = 4 + Math.abs(push) * 0.15;
        poly([a, [a[0] + q.n[0] * Math.sign(push) * len, a[1] + q.n[1] * Math.sign(push) * len]], 0.5, 'rgba(255,255,255,.7)');
      }
      ctx.restore();
      void mid;
    }
    // the sweeping arm
    if (h.arm && !SK.arm) {
      const a = h.arm.phase + h.arm.w * serverNow();
      const e = [h.arm.c[0] + Math.cos(a) * h.arm.len, h.arm.c[1] + Math.sin(a) * h.arm.len];
      ctx.beginPath(); ctx.arc(h.arm.c[0], h.arm.c[1], h.arm.len, 0, 7); ctx.strokeStyle = 'rgba(255,80,80,.25)'; ctx.lineWidth = 0.4; ctx.setLineDash([1, 1.5]); ctx.stroke(); ctx.setLineDash([]);
      poly([h.arm.c, e], 2.2, '#7a0d16'); poly([h.arm.c, e], 1.5, '#e5383b'); circle(h.arm.c, 1.8, '#3b0a0e'); circle(h.arm.c, 1.1, '#ffd23f');
    }
    // scenery
    const ds = h.decorSide || 1, sideP = (s, dd) => { const q = pointAt(h.line, s); return [q.p[0] + q.n[0] * dd, q.p[1] + q.n[1] * dd]; };
    if (SK.decor) { /* skip */ } else if (h.venue === 'spooky') {
      emoji(sideP(h.len * 0.5, ds * (outer + 22)), '🏚️', Math.max(26, 12 * cam.scale));
      for (let k = 0; k < 5; k++) emoji(sideP(h.len * (0.2 + k * 0.15), -ds * (outer + 6 + hash(k, 3) * 6)), '🪦', Math.max(12, 3.5 * cam.scale));
      for (let k = 0; k < 3; k++) { const s = (h.len * (0.3 + k * 0.25)), q = sideP(s + Math.sin(t * 0.8 + k) * 20, Math.cos(t * 0.6 + k * 2) * 25); emoji(q, '🦇', 16); }
    } else if (h.venue === 'volcanic') emoji(sideP(h.len + 45, -ds * 30), '🌋', Math.max(30, 16 * cam.scale));
    else if (h.venue === 'highland') { const sg = h.edges[1] === 'rock' ? 1 : -1; for (let k = 0; k < 4; k++) emoji(sideP(h.len * (0.1 + k * 0.28), sg * (outer + 30)), '⛰️', Math.max(26, 14 * cam.scale)); }
    setTransform();
  }
  function frameAt(a, el) {
    const f = a.frames; if (!f.length) return [a.from[0], a.from[1], 0];
    if (el <= 0) return [a.from[0], a.from[1], 0];
    let i = 0; while (i < f.length - 1 && f[i][3] < el) i++;
    const b = f[i], p = i ? f[i - 1] : [a.from[0], a.from[1], 0, 0];
    const u = b[3] > p[3] ? Math.max(0, Math.min(1, (el - p[3]) / (b[3] - p[3]))) : 1;
    return [p[0] + (b[0] - p[0]) * u, p[1] + (b[1] - p[1]) * u, p[2] + (b[2] - p[2]) * u];
  }
  function drawBall(p, h0, color, label) {
    setTransform();
    const r = 0.9;
    ctx.beginPath(); ctx.ellipse(p[0] + h0 * 0.15, p[1] - h0 * 0.15, r * (1 + h0 / 60), r * 0.8 * (1 + h0 / 60), 0, 0, 7); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fill();
    const sp = toScreen(p), lift = h0 * cam.scale * 0.45, rad = Math.max(4, r * cam.scale) * (1 + h0 / 45);
    ctx.save(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.beginPath(); ctx.arc(sp[0], sp[1] - lift, rad, 0, 7); ctx.fillStyle = color || '#fff'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.stroke();
    if (label) { ctx.font = '700 11px system-ui'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(label, sp[0], sp[1] - lift - rad - 4); }
    ctx.restore();
  }
  function drawFlag(h) {
    const sp = toScreen(h.pin);
    ctx.save(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const len = Math.max(26, Math.min(60, 9 * cam.scale));
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sp[0], sp[1]); ctx.lineTo(sp[0], sp[1] - len); ctx.stroke();
    ctx.fillStyle = '#e5383b'; ctx.beginPath(); ctx.moveTo(sp[0], sp[1] - len); ctx.lineTo(sp[0] + len * 0.5, sp[1] - len * 0.82); ctx.lineTo(sp[0], sp[1] - len * 0.64); ctx.fill();
    ctx.restore();
  }
  function carryPreview() {
    const c = CLUBS.find((x) => x[0] === club) || CLUBS[0], L = LIE[v.me.ball.lie] || LIE.fairway;
    let carry = c[2] * L[1]; if (L[2]) carry = Math.min(carry, L[2]);
    return carry;
  }
  // ---------- the 3D view ----------
  let g3 = null, g3Key = '', g3Loading = false, g3Failed = false, g3Moving = true, d3 = null, alive = true;
  const store = (k, val) => { try { if (val === undefined) return localStorage.getItem(k); localStorage.setItem(k, val); } catch (e) { /* private mode */ } return null; };
  let view = window.__gfView || store('gfView') || '3d'; // '3d' (behind the ball) or '2d' (the map)
  const use3d = () => !!g3 && view === '3d';
  function hasWebGL() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }
  // weaker phones start in low detail; a slow first flight switches it on too (and it's remembered)
  const lowHint = () => (window.__gfLow !== undefined ? !!window.__gfLow : store('gfLow') === '1' || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3);
  function load3d() {
    if (g3 || g3Loading || g3Failed || view !== '3d' || isScreen()) return;
    if (!window.Golf3D || !window.GolfPaint || !hasWebGL()) { g3Failed = true; apply3d(); return; }
    g3Loading = true; q('gfLoad').classList.add('on');
    import('/vendor/three.module.min.js').then((THREE) => {
      if (!alive) return;
      g3 = window.Golf3D.create(THREE, q('gf'), { low: lowHint() });
      q('gf').insertBefore(g3.el, q('gfc')); // under the HUD
      g3.resize(W, H);
      bind3d(g3.el);
    }).catch((e) => { g3Failed = true; console.warn('golf 3D unavailable, using the map', e); })
      .finally(() => { g3Loading = false; q('gfLoad').classList.remove('on'); apply3d(); });
  }
  function apply3d() {
    q('gf').classList.toggle('is3d', use3d());
    q('gfView').textContent = use3d() ? '🗺️' : '🎥';
    q('gfView').style.display = g3Failed ? 'none' : '';
    if (v && v.me) renderHud();
  }
  // where my ball is (and is about to be: after its flight, before the server counts the stroke)
  function restPos() {
    const a = anim.get(api.me);
    if (a && a.done && v.me.busy && a.frames.length) { const f = a.frames[a.frames.length - 1]; return [f[0], f[1]]; }
    return [v.me.ball.x, v.me.ball.y];
  }
  let fps = [], fpsAt = 0, fpsChecked = false;
  function draw3d(h, t, a, flying) {
    const key = `${v.course.seed}:${h.n}`;
    if (g3Key !== key) { g3.setHole(h); g3Key = key; sceneAt = nowS(); }
    const rest = restPos();
    let ball = rest, z = 0, fd = null, fe = null;
    if (flying) {
      const el = nowS() - a.t0, f = frameAt(a, el), L = a.frames[a.frames.length - 1];
      ball = [f[0], f[1]]; z = f[2];
      const land = a.frames.find((x) => x[3] > 0.2 && x[2] === 0) || L; fe = [land[0], land[1]]; // where it first comes down
      const dx = L[0] - a.from[0], dy = L[1] - a.from[1], l = Math.hypot(dx, dy) || 1; fd = [dx / l, dy / l];
      if (el > L[3] + 0.2) a.done = true;
    }
    const canShoot = !v.me.busy && !v.me.holeDone && !v.me.done && !flying;
    // the preview: dots to where a full swing lands (before wind), and the target if it's shorter than that
    let land = null, target = null, apex = 30;
    if (canShoot && aim) {
      const c = CLUBS.find((x) => x[0] === club) || CLUBS[0], dA = D(rest, aim), ang = Math.atan2(aim[0] - rest[0], aim[1] - rest[1]), full = carryPreview();
      land = [rest[0] + Math.sin(ang) * full, rest[1] + Math.cos(ang) * full]; apex = c[4];
      if (dA < full * 0.97) target = aim;
    }
    const others = [];
    v.players.forEach((p, i) => {
      if (p.id === api.me) return;
      const an = anim.get(p.id);
      if (an && !an.done) { const f = frameAt(an, nowS() - an.t0); others.push({ p: [f[0], f[1]], z: f[2], color: PCOL[i % PCOL.length] }); if (nowS() - an.t0 > an.frames[an.frames.length - 1][3] + 0.2) an.done = true; }
      else if (p.ball) others.push({ p: p.ball, z: 0, color: PCOL[i % PCOL.length] });
    });
    g3Moving = g3.render({ t, rest, ball, z, flying, flightDir: fd, flightEnd: fe, aim: flying ? null : aim, land, target, apex, others, onTee: v.me.ball.lie === 'tee' && !flying });
    g3.drawMini(q('gfMini'), { rest, ball, land, target, trail: v.me.trail, others });
    // the label: the target's distance, and what a full swing would carry when that's further
    const lp = target || land, dl = q('gfDist'), sp = lp && g3.project(lp, target ? 3.2 : 2);
    if (sp) { dl.classList.add('on'); dl.innerHTML = target ? `${Math.round(D(rest, target))} yd <small style="opacity:.75;font-weight:700">· full ${Math.round(D(rest, land))}</small>` : `${Math.round(D(rest, land))} yd`; dl.style.left = `${sp[0]}px`; dl.style.top = `${sp[1] - 10}px`; } else dl.classList.remove('on');
  }
  // input on the 3D view: tap the course to aim there; drag sideways to turn the aim, up/down for distance
  function canAim() { return v && v.me && !v.me.busy && !v.me.holeDone && !v.me.done; }
  function setAim(p) { if (!p || !canAim()) return; aim = p; if (!manualClub) club = suggestClub(D(restPos(), aim)); renderHud(); }
  function bind3d(el) {
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (e) => { if (meter || strayTap(e)) { d3 = null; return; } try { el.setPointerCapture(e.pointerId); } catch (err) { /* not a live pointer */ } d3 = { x: e.clientX, y: e.clientY, moved: 0, t: performance.now(), aim0: aim && aim.slice() }; });
    el.addEventListener('pointermove', (e) => {
      if (!d3) return;
      const dx = e.clientX - d3.x, dy = e.clientY - d3.y;
      d3.moved = Math.max(d3.moved, Math.hypot(dx, dy));
      if (d3.moved <= 8 || !d3.aim0 || !canAim()) return;
      const b = restPos(), a0 = Math.atan2(d3.aim0[0] - b[0], d3.aim0[1] - b[1]) + dx * 0.0025, r0 = D(b, d3.aim0) - dy * 0.5; // half a yard per pixel up (longer) or down (shorter)
      const r = Math.max(5, Math.min(Math.max(400, D(b, d3.aim0)), r0)); // never shortens a long aim (e.g. set on the mini-map) just by turning it
      aim = [b[0] + Math.sin(a0) * r, b[1] + Math.cos(a0) * r];
      if (!manualClub) club = suggestClub(r);
      renderHud();
    });
    const up = (e) => { if (!d3) return; if (d3.moved <= 8 && performance.now() - d3.t < 350) { const r = el.getBoundingClientRect(); const p = g3.pick(e.clientX - r.left, e.clientY - r.top); if (p) { setAim(p); api.sound('tap'); } } d3 = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { d3 = null; });
  }
  q('gfMini').addEventListener('pointerdown', (e) => {
    if (meter || !g3 || strayTap(e)) return;
    const c = q('gfMini'), r = c.getBoundingClientRect();
    setAim(g3.miniFromXY((e.clientX - r.left) * (c.width / r.width), (e.clientY - r.top) * (c.height / r.height)));
    api.sound('tap');
  });
  q('gfView').onclick = () => {
    view = view === '3d' ? '2d' : '3d'; store('gfView', view);
    if (view === '3d') load3d();
    userCam = false; camTarget = null; apply3d();
  };

  function draw() {
    raf = requestAnimationFrame(draw);
    if (!v || isScreen() || v.phase === 'lobby') return;
    const h = hole(); if (!h) return;
    const t = serverNow();
    // full frame rate only while something moves (a ball, the camera, the meter, a finger);
    // otherwise ~20 fps is plenty for the water, the gust and the arm, and saves the battery
    if (meter) return; // the meter animates by itself: leave the phone free to catch the tap
    const moving = drag || d3 || [...anim.values()].some((x) => !x.done) || (use3d() ? g3Moving : !camSettled());
    const covered = q('gfCardBox').classList.contains('on'); // the scorecard covers the course: barely redraw
    if (!moving && nowS() - lastFrame < (covered ? 0.5 : 0.05)) { fpsAt = 0; return; }
    lastFrame = nowS();
    const a = anim.get(api.me);
    const flying = a && !a.done;
    if (use3d()) {
      // a slow phone: watch the first flight and drop to low detail if it stutters
      if (flying && !fpsChecked) {
        if (fpsAt) fps.push(nowS() - fpsAt);
        fpsAt = nowS();
        if (fps.length >= 40) {
          fpsChecked = true;
          const med = fps.slice().sort((x, y) => x - y)[fps.length >> 1];
          if (med > 0.05 && !g3.isLow() && window.__gfLow === undefined) { g3.setLow(true); store('gfLow', '1'); }
        }
      }
      draw3d(h, t, a, flying);
      if (nowS() - toastT > 2.6) q('gfToast').classList.remove('on');
      return;
    }
    // camera: follow the flight, otherwise frame the shot (unless the player is looking around)
    if (flying) { const p = ballPos(); camTarget = { x: p[0], y: p[1], rot: cam.rot, scale: Math.min(cam.scale, (H * 0.78) / 160 * zoom) }; userCam = false; }
    else if (!userCam) camTarget = wantCam();
    if (camTarget) {
      const k = 0.12;
      cam.x += (camTarget.x - cam.x) * k; cam.y += (camTarget.y - cam.y) * k; cam.scale += (camTarget.scale - cam.scale) * k;
      let dr = camTarget.rot - cam.rot; while (dr > Math.PI) dr -= 2 * Math.PI; while (dr < -Math.PI) dr += 2 * Math.PI; cam.rot += dr * k;
    }
    drawHole(h, t);
    // the path so far
    if (v.me.trail && v.me.trail.length > 1) { setTransform(); ctx.setLineDash([1, 1.6]); poly(v.me.trail, 0.35, 'rgba(255,255,255,.55)'); ctx.setLineDash([]); }
    // aim preview: the line, and where a full swing of this club carries (before wind)
    const canShoot = !v.me.busy && !v.me.holeDone && !v.me.done && !flying;
    if (canShoot && aim) {
      setTransform();
      const b = [v.me.ball.x, v.me.ball.y], ang = Math.atan2(aim[0] - b[0], aim[1] - b[1]), carry = carryPreview();
      const land = [b[0] + Math.sin(ang) * carry, b[1] + Math.cos(ang) * carry];
      ctx.setLineDash([2, 2]); poly([b, land], 0.5, 'rgba(255,255,255,.85)'); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(land[0], land[1], Math.max(2.5, carry * 0.03), 0, 7); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.beginPath(); ctx.arc(aim[0], aim[1], 1.4, 0, 7); ctx.fillStyle = 'rgba(255,138,61,.9)'; ctx.fill();
    }
    drawFlag(h);
    // other golfers on this hole
    v.players.forEach((p, i) => {
      if (p.id === api.me) return;
      const an = anim.get(p.id);
      let pos = null, hh = 0;
      if (an && !an.done) { const f = frameAt(an, nowS() - an.t0); pos = [f[0], f[1]]; hh = f[2]; } else if (p.ball) pos = p.ball;
      if (pos) drawBall(pos, hh, PCOL[i % PCOL.length], p.name.replace(/^\W+/, '').slice(0, 1).toUpperCase());
    });
    // my ball
    let bp = [v.me.ball.x, v.me.ball.y], bh = 0;
    if (flying) { const el = nowS() - a.t0; const f = frameAt(a, el); bp = [f[0], f[1]]; bh = f[2]; if (el > a.frames[a.frames.length - 1][3] + 0.2) a.done = true; }
    drawBall(bp, bh, '#fff');
    if (nowS() - toastT > 2.6) q('gfToast').classList.remove('on');
  }

  // ---------- the HUD ----------
  function buildMeter() {
    const z = (a, b, c) => `<div class="z" style="bottom:${(a / METER.MAX) * 100}%;height:${((b - a) / METER.MAX) * 100}%;background:${c}"></div>`;
    q('gfMeter').innerHTML = z(0, METER.SOLID, 'rgba(255,255,255,.08)') + z(METER.SOLID, METER.PURE, 'rgba(61,220,151,.45)') + z(METER.PURE, 1, '#ffd23f') + z(1, METER.MAX, 'rgba(255,93,115,.6)')
      + `<div class="fill" id="gfMeterFill"></div><div class="tick" style="bottom:${(1 / METER.MAX) * 100}%"></div><div class="tgt" id="gfMeterTgt"></div>`;
  }
  buildMeter();
  function lieText() { const L = LIE[v.me.ball.lie] || LIE.fairway; return `${L[0]}${L[1] < 1 ? ` · ${Math.round(L[1] * 100)}%` : ''}${L[2] ? ` · max ${L[2]}` : ''}`; }
  function renderHud() {
    const h = hole(); if (!h || !v.me) return;
    const b = [v.me.ball.x, v.me.ball.y];
    q('gfHole').innerHTML = `Hole ${h.n} · Par ${h.par}<small>${Math.round(D(b, h.pin))} yd to the pin · shot ${v.me.strokes + 1}${h.crossing ? ' · crossing' : ''}</small>`;
    const ap = aim || h.pin, vr = use3d() ? Math.atan2(ap[0] - b[0], ap[1] - b[1]) : cam.rot; // which way the view faces
    const wr = h.wind.dir - vr;
    q('gfWind').innerHTML = `<i style="transform:rotate(${(wr * 180) / Math.PI}deg)">⬆</i>${Math.round(h.wind.mph)} mph`;
    q('gfLie').innerHTML = `<b>${esc(lieText())}</b>`;
    const lieMul = (LIE[v.me.ball.lie] || LIE.fairway);
    q('gfClubs').innerHTML = CLUBS.map(([id, , c]) => `<button data-club="${id}" class="${id === club ? 'on' : ''}">${id}<small>${Math.round(Math.min(c * lieMul[1], lieMul[2] || 999))}</small></button>`).join('');
    const can = !v.me.busy && !v.me.holeDone && !v.me.done;
    q('gfSwing').disabled = !can || !aim;
    q('gfSwing').textContent = meter ? 'Tap to stop!' : 'Swing';
    const c = CLUBS.find((x) => x[0] === club);
    q('gfInfo').innerHTML = aim ? `${esc(c[1])}<br>aim ${Math.round(D(b, aim))} yd` : 'Tap the course<br>to aim';
    q('gfOthers').innerHTML = v.players.filter((p) => p.id !== api.me).map((p) => `<span ${api.nap(p.id)}><i style="background:${PCOL[v.players.indexOf(p) % PCOL.length]}"></i>${esc(p.name)} · ${p.done ? 'done' : `H${p.hole + 1}`} · ${fmtPar(p.toPar)}</span>`).join('');
  }
  const fmtPar = (n) => (n === 0 ? 'E' : n > 0 ? `+${n}` : String(n));
  function toast(text) { q('gfToast').innerHTML = text; q('gfToast').classList.add('on'); toastT = nowS(); }
  function cardTable(players, holes, me, full) {
    const cell = (s, par) => { if (s == null) return ''; const d = s - par; const cls = s === 1 || d <= -2 ? 'b2' : d === -1 ? 'b1' : d === 1 ? 'o1' : d >= 2 ? 'o2' : ''; return `<span class="sc ${cls}">${s}</span>`; };
    return `<table class="gf-tbl"><tr><th></th>${holes.map((h) => `<th>${h.n}</th>`).join('')}<th>Tot</th><th>±</th></tr>
      <tr><td class="nm" style="color:#8aa1b8">Par</td>${holes.map((h) => `<td>${h.par}</td>`).join('')}<td>${holes.reduce((a, h) => a + h.par, 0)}</td><td></td></tr>
      ${players.map((p) => `<tr class="${p.id === me ? 'me' : ''}"><td class="nm" ${api.nap(p.id)}>${esc(p.name)}</td>${holes.map((h, i) => `<td class="${!p.done && p.hole === i && full ? 'cur' : ''}">${p.card[i] != null ? cell(p.card[i], h.par) : !p.done && p.hole === i && full ? '•' : ''}</td>`).join('')}<td><b>${p.total || ''}</b></td><td><b>${p.card.length ? fmtPar(p.toPar) : ''}</b></td></tr>`).join('')}</table>`;
  }
  const sortedPlayers = () => v.players.slice().sort((a, b) => (b.card.length - a.card.length) || (a.toPar - b.toPar));
  let cardKey = '';
  function renderCard() {
    const box = q('gfBox'), card = q('gfCardBox');
    // rebuild only when something on it changed, so a tap on its buttons is never lost to a redraw
    const key = JSON.stringify([v.phase, v.n, v.me && v.me.holeDone, v.me && v.me.done, v.me && v.me.hole, showCard, v.players.map((p) => [p.card, p.hole, p.done]), api.isHost, api.room && api.room.settings, v.ranking && v.ranking.length]);
    if (key === cardKey) return;
    cardKey = key;
    if (v.phase === 'over') {
      const r = v.ranking || [], w = r[0];
      box.innerHTML = `<p class="gf-big">🏆 ${w ? esc(w.name) : ''}</p><p class="sub">${esc(v.course.name)} · ${esc(v.course.venueName)} · par ${v.course.par}${w ? ` · ${w.total} (${fmtPar(w.toPar)})` : ''}</p>
        ${cardTable(sortedPlayers(), v.course.holes, api.me, false)}
        ${api.isHost ? api.settingsHtml('over') : ''}
        <div class="gf-act">${api.isHost ? '<button data-act="start">Play again</button>' : `<span class="sub">Waiting for ${esc(api.nameOf(api.room.host))} to start again</span>`}</div>`;
      card.classList.add('on');
      return;
    }
    const hd = v.me && v.me.holeDone;
    if (hd) {
      const h = hole();
      const how = hd.how === 'ace' ? 'Straight in! ⛳' : hd.how === 'holed' ? 'Holed it!' : hd.how === 'pickup' ? 'Picked up' : `${hd.putts} putt${hd.putts > 1 ? 's' : ''}`;
      box.innerHTML = `<p class="gf-big">${esc(hd.label)}</p><p class="sub">Hole ${h.n} · par ${h.par} · ${hd.strokes} stroke${hd.strokes > 1 ? 's' : ''} · ${how}</p>
        ${cardTable(sortedPlayers(), v.course.holes, api.me, true)}
        <div class="gf-act"><button data-act="next">${v.me.hole >= v.course.holes.length - 1 ? 'Finish round' : 'Next hole ➜'}</button></div>`;
      card.classList.add('on');
      return;
    }
    if (v.me && v.me.done) {
      box.innerHTML = `<p class="gf-big">Round done</p><p class="sub">Waiting for the others to finish…</p>${cardTable(sortedPlayers(), v.course.holes, api.me, true)}
        ${api.isHost ? '<div class="gf-act"><button class="ghost" data-act="end">End the round now</button></div>' : ''}`;
      card.classList.add('on');
      return;
    }
    if (showCard) {
      box.innerHTML = `<p class="sub" style="margin:0 0 8px">${esc(v.course.name)} · ${esc(v.course.venueName)} · par ${v.course.par}</p>${cardTable(sortedPlayers(), v.course.holes, api.me, true)}
        <div class="gf-act"><button class="ghost" data-act="close">Close</button>${api.isHost ? '<button class="ghost" data-act="end">End round</button>' : ''}</div>`;
      card.classList.add('on');
      return;
    }
    if (card.classList.contains('on')) cardClosedAt = nowS(); // a finger still down on "Next hole" mustn't aim the next shot
    card.classList.remove('on');
  }
  // a touch that began before (or just after) the course in front of you changed isn't an aim: a finger still on
  // "Next hole", a tap queued while a new hole was being built, the tap that stopped the meter. Judged by when the finger
  // touched (the event's timestamp), since the page may only get to it later.
  let cardClosedAt = 0, sceneAt = 0, meterEndAt = 0;
  const touchTime = (e) => { const t = e && e.timeStamp / 1000; return Number.isFinite(t) && t > 0 && t <= nowS() + 0.05 ? t : nowS(); };
  const strayTap = (e) => touchTime(e) < Math.max(cardClosedAt, sceneAt, meterEndAt) + 0.45;
  function renderTv(force) {
    const tv = q('gfTv');
    if (!isScreen()) { tv.style.display = 'none'; return; }
    tv.style.display = '';
    if (!v || v.phase === 'lobby') { tv.innerHTML = lobby.html(); lobby.mark(tv, true); return; }
    lobby.mark(tv, false);
    const c = v.course;
    const head = `<h1>${v.phase === 'over' ? '🏆 Final scores' : '⛳ Leaderboard'}<small>${esc(c.name)} · ${esc(c.venueName)} · par ${c.par} · ${c.yards.toLocaleString()} yd${c.daily ? ' · today\'s course' : ''}</small></h1>`;
    tv.innerHTML = head + cardTable(sortedPlayers(), c.holes, -1, v.phase !== 'over') + `<div class="gf-feed">${(v.feed || []).slice(-5).reverse().map((f) => `<div>${esc(f)}</div>`).join('')}</div>` + lobby.strip();
    void force;
  }

  // ---------- input ----------
  let ptrs = new Map(), drag = null;
  cv.addEventListener('pointerdown', (e) => {
    if (meter || strayTap(e)) return;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* not a live pointer */ }
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: 0, t: performance.now() };
    else drag = { pinch: true, d0: (() => { const [a, b] = [...ptrs.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); })(), z0: zoom };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId) || !drag) return;
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (drag.pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; zoom = Math.max(0.35, Math.min(4, drag.z0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / (drag.d0 || 1))); if (camTarget) camTarget.scale = (wantCam() || camTarget).scale; return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
    if (drag.moved > 8) { // look around
      userCam = true;
      const c = Math.cos(cam.rot), sn = Math.sin(cam.rot), x = -dx / cam.scale, y = dy / cam.scale;
      cam.x = drag.cx + x * c + y * sn; cam.y = drag.cy - x * sn + y * c;
      camTarget = { ...cam };
    }
  });
  const up = (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (drag && !drag.pinch && drag.moved <= 8 && performance.now() - drag.t < 600) tapAim(e);
    if (!ptrs.size) drag = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); drag = null; });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.35, Math.min(4, zoom * (e.deltaY < 0 ? 1.12 : 0.89))); if (!userCam) camTarget = wantCam(); else camTarget.scale = cam.scale * (e.deltaY < 0 ? 1.12 : 0.89); }, { passive: false });
  function tapAim(e) {
    if (!v || !v.me || v.me.busy || v.me.holeDone || v.me.done) return;
    const r = cv.getBoundingClientRect();
    aim = toWorld(e.clientX - r.left, e.clientY - r.top);
    if (!manualClub) club = suggestClub(D([v.me.ball.x, v.me.ball.y], aim));
    api.sound('tap');
    renderHud();
  }
  function suggestClub(d) {
    const L = LIE[v.me.ball.lie] || LIE.fairway, h = hole(), water = h && h.crossing; // over water it has to carry, with room to spare
    for (let i = CLUBS.length - 1; i >= 0; i--) { const c = CLUBS[i], full = Math.min(c[2] * L[1], L[2] || 999); if ((water ? full * 0.9 : full * 0.97 + c[3] * 0.6) >= d) return c[0]; }
    return 'D';
  }
  // the default line: the pin if it's in range, otherwise straight down the middle of the hole
  function defaultAim() {
    const h = hole(), b = [v.me.ball.x, v.me.ball.y];
    const L = LIE[v.me.ball.lie] || LIE.fairway, reach = Math.min(278 * L[1], L[2] || 999) + 20;
    const dp = D(b, h.pin);
    if (dp <= reach || h.crossing) { aim = h.crossing && dp > reach ? nextIsland(h, b) : h.pin.slice(); }
    else {
      let bestS = 0, bd = 1e9; // where am I along the hole
      for (let s = 0; s <= h.len; s += 4) { const d = D(pointAt(h.line, s).p, b); if (d < bd) { bd = d; bestS = s; } }
      aim = pointAt(h.line, Math.min(h.len, bestS + reach - 25)).p;
    }
    manualClub = false;
    club = suggestClub(D(b, aim));
  }
  function nextIsland(h, b) { const ahead = h.islands.filter((is) => D(is.c, h.pin) < D(b, h.pin) - 10); return (ahead[0] || h.islands[h.islands.length - 1]).c.slice(); }

  q('gfClubs').addEventListener('click', (e) => { const b = e.target.closest('[data-club]'); if (!b) return; club = b.dataset.club; manualClub = true; api.sound('tap'); renderHud(); });
  // the meter's bar runs as a CSS transition, so it stays smooth even while the phone is busy, and the power comes
  // from when the finger actually touched (the event's timestamp), not from when the page got round to handling it
  q('gfSwing').addEventListener('click', () => {
    if (meter) return; if (!aim || !v.me || v.me.busy) return;
    const fill = q('gfMeterFill'), tg = q('gfMeterTgt');
    // where to stop for the target, when it's short of a full swing (carry is proportional to the meter up to the gold band)
    // it allows for the roll after landing: about the club's roll, twice that on the green, both shrinking with a softer swing
    const dT = D(restPos(), aim), full = carryPreview(), c = CLUBS.find((x) => x[0] === club) || CLUBS[0], h = hole();
    const rollK = D(aim, h.green.c) <= h.green.r ? 2 : h.crossing ? 0.3 : 1, needCarry = dT / (1 + (c[3] * rollK) / full);
    if (dT < full * 0.97) { tg.style.bottom = `${((METER.PURE * needCarry / full) / METER.MAX) * 100}%`; tg.classList.add('on'); } else tg.classList.remove('on');
    q('gfMeter').classList.add('on'); q('gfTap').classList.add('on');
    fill.style.transition = 'none'; fill.style.transform = 'scaleY(0)'; void fill.offsetHeight;
    fill.style.transition = `transform ${METER.SWEEP}s linear`; fill.style.transform = 'scaleY(1)';
    meter = { t0: nowS() };
    // at the top it waits a moment for a tap that happened in time but is still queued, then counts as a full overswing
    // at the top it waits a moment for a tap that happened in time but is still queued (the page may have been busy),
    // then counts as a full overswing. Two steps, so a queued tap is handled before the second timer.
    clearTimeout(meterTimer); meterTimer = setTimeout(() => { meterTimer = setTimeout(() => stopMeter(meter && meter.t0 + METER.SWEEP), 250); }, METER.SWEEP * 1000 + 50);
    renderHud(); api.sound('tap');
  });
  let meterTimer = 0;
  // while the meter runs, a tap anywhere stops it
  root.addEventListener('pointerdown', (e) => { if (meter && touchTime(e) - meter.t0 > 0.08) { e.preventDefault(); e.stopPropagation(); stopMeter(touchTime(e)); } }, true);
  function stopMeter(at) {
    if (!meter) return;
    clearTimeout(meterTimer);
    const when = Number.isFinite(at) && at > meter.t0 && at <= nowS() + 0.05 ? at : nowS();
    const p = Math.min(METER.MAX, ((when - meter.t0) / METER.SWEEP) * METER.MAX);
    const fill = q('gfMeterFill'); fill.style.transition = 'none'; fill.style.transform = `scaleY(${p / METER.MAX})`;
    meter = null; meterEndAt = nowS();
    q('gfMeter').classList.remove('on'); q('gfTap').classList.remove('on');
    const b = [v.me.ball.x, v.me.ball.y];
    api.send({ a: 'shot', aim: Math.atan2(aim[0] - b[0], aim[1] - b[1]), club, p: Math.round(p * 1000) / 1000 });
    toast(p > 1 ? 'Overswing!' : p >= METER.PURE ? 'Pure! ✨' : p >= METER.SOLID ? 'Solid' : `${Math.round(p * 100)}% swing`);
    api.sound(p >= METER.PURE && p <= 1 ? 'perfect' : 'tap'); api.vibrate(25);
    renderHud();
  }
  q('gfCenter').onclick = () => { userCam = false; camTarget = wantCam(); if (use3d() && canAim()) { defaultAim(); renderHud(); } };
  q('gfIn').onclick = () => { zoom = Math.min(4, zoom * 1.3); if (!userCam) camTarget = wantCam(); else camTarget.scale = cam.scale * 1.3; };
  q('gfOut').onclick = () => { zoom = Math.max(0.35, zoom / 1.3); if (!userCam) camTarget = wantCam(); else camTarget.scale = cam.scale / 1.3; };
  q('gfCard').onclick = () => { showCard = true; renderCard(); };
  q('gfCardBox').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'next') api.send({ a: 'next' });
    else if (a === 'start') api.send({ a: 'start' });
    else if (a === 'end') api.send({ a: 'end' });
    else if (a === 'close') { showCard = false; renderCard(); }
  });
  q('gfTv').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) lobby.click(b.dataset.act); });

  // what happened on a shot, in words
  const EVENTS = { water: 'Splash! +1 stroke, drop', lava: 'Into the lava! +1 stroke, drop', trees: 'Into the trees', gust: 'Caught by the gust 💨', kick: 'Kicked on up the hole!', arm: 'The arm flung it!', portal: 'Through the portal! 🌀', dunk: 'Dunked it! ⛳', holed: 'In the hole! ⛳' };
  function shotEvents(s) {
    const out = [];
    for (const e of s.events) if (e === 'animal') { const an = hole() && hole().animal; out.push(`${an ? an.icon : '🐾'} The ${an ? an.name : 'animal'} carried it off to the rough`); } else if (EVENTS[e]) out.push(EVENTS[e]);
    return out;
  }

  root.__gf = () => ({ v, aim, club, cam, meter: !!meter, meterT0: meter && meter.t0, anim: [...anim.entries()].map(([k, a]) => [k, a.done]), view3d: use3d(), low: !!(g3 && g3.isLow()), g3, failed: g3Failed }); // test hook (read-only)
  resize();
  apply3d();
  window.addEventListener('resize', resize);
  raf = requestAnimationFrame(draw);

  return {
    update(nv, prev) {
      v = nv; recvAt = nowS();
      document.body.classList.toggle('tvlobby', isScreen() && v.phase === 'lobby');
      if (isScreen()) { q('gf').querySelectorAll('.gf-top,.gf-lie,.gf-btns,.gf-bot,.gf-others').forEach((x) => { x.style.display = 'none'; }); renderTv(); return; }
      q('gfBot').style.display = v.phase === 'play' && v.me ? '' : 'none';
      if (v.phase === 'play') load3d();
      if (v.phase !== 'play' && v.phase !== 'over') { q('gfCardBox').classList.remove('on'); return; }
      // start animations for shots we haven't seen yet
      const shots = [[api.me, v.me && v.me.shot], ...v.players.map((p) => [p.id, p.shot])];
      for (const [id, s] of shots) {
        if (!s || seenShot.get(id) === `${v.n}:${s.n}`) continue;
        seenShot.set(id, `${v.n}:${s.n}`);
        const already = Math.max(0, serverNow() - s.at - (nowS() - recvAt));
        anim.set(id, { frames: s.frames, from: s.from, t0: nowS() - Math.min(already, 0.25), done: false });
        if (id === api.me) { aim = null; setTimeout(() => { for (const t of shotEvents(s)) toast(t); }, Math.max(300, s.dur * 1000 - 200)); }
      }
      if (v.me) {
        const hk = `${v.n}:${v.me.hole}`;
        if (hk !== lastHoleKey) { lastHoleKey = hk; userCam = false; anim.delete(api.me); aim = null; }
        if (!aim && !v.me.busy && !v.me.holeDone && !v.me.done) defaultAim();
        if (prev && prev.me && !prev.me.holeDone && v.me.holeDone) api.sound(v.me.holeDone.toPar < 0 ? 'win' : 'score');
      }
      renderHud(); renderCard();
    },
    room() { if (isScreen()) renderTv(true); else if (v && v.phase !== 'lobby') { cardKey = ''; renderCard(); } },
    ownLobby: () => isScreen() && v && v.phase === 'lobby',
    destroy() { alive = false; cancelAnimationFrame(raf); window.removeEventListener('resize', resize); lobby.destroy(); if (g3) g3.dispose(); g3 = null; },
  };
});
