'use strict';
GN.register('risk', (root, api) => {
  const M = window.RISK_MAP;
  const NT = M.TERR.length;
  root.innerHTML = `
    <style>
      .rk { position:absolute; inset:0; display:flex; flex-direction:column; background:#0b2238; }
      .rk-top { display:flex; gap:6px; padding:6px 8px; overflow-x:auto; flex:none; border-bottom:1px solid var(--line); background:var(--panel); scrollbar-width:none; }
      .rk-top::-webkit-scrollbar { display:none; }
      .rk-p { flex:none; display:flex; align-items:center; gap:6px; padding:4px 9px 4px 6px; border-radius:999px; border:1px solid var(--line); font-size:12px; white-space:nowrap; }
      .rk-p i { width:12px; height:12px; border-radius:50%; display:block; flex:none; }
      .rk-p.cur { border-color:#fff; background:rgba(255,255,255,.08); font-weight:700; }
      .rk-p.dead { opacity:.4; text-decoration:line-through; }
      .rk-p small { color:var(--muted); font-weight:500; }
      .rk-main { flex:1; min-height:0; display:flex; flex-direction:column; }
      .rk-map { position:relative; flex:1; min-height:0; touch-action:none; overflow:hidden; }
      @media (orientation: landscape) and (max-height: 560px) {
        .rk-main { flex-direction:row; }
        .rk-bar { width: min(320px, 40vw); border-top:0; border-left:1px solid var(--line); overflow-y:auto; padding-bottom:10px; }
        .rk-row .btn { min-height:38px; }
      }
      .rk-map canvas { position:absolute; inset:0; width:100%; height:100%; display:block; }
      .rk-tools { position:absolute; right:8px; top:8px; display:flex; flex-direction:column; gap:6px; z-index:3; }
      .rk-tools button { width:40px; height:40px; border-radius:12px; border:1px solid rgba(255,255,255,.2); background:rgba(13,27,42,.8); color:#fff; font-size:17px; position:relative; }
      .rk-tools .badge { position:absolute; top:-5px; right:-5px; background:var(--accent); color:#1a0d03; font-size:11px; font-weight:800; border-radius:999px; min-width:18px; height:18px; display:grid; place-items:center; padding:0 4px; }
      .rk-bar { flex:none; background:var(--panel); border-top:1px solid var(--line); padding:10px 12px max(10px, env(safe-area-inset-bottom)); }
      .rk-bar h4 { margin:0; font-size:15px; display:flex; align-items:center; gap:8px; }
      .rk-bar h4 i { width:12px; height:12px; border-radius:50%; display:inline-block; }
      .rk-bar p { margin:3px 0 0; color:var(--muted); font-size:13px; }
      .rk-row { display:flex; gap:8px; margin-top:8px; align-items:center; flex-wrap:wrap; }
      .rk-row .btn { min-height:42px; padding:8px 14px; flex:1; }
      .rk-chip { border:1px solid var(--line); background:none; color:var(--text); border-radius:10px; min-width:42px; height:38px; font-weight:700; }
      .rk-chip.on { background:var(--accent); color:#1a0d03; border-color:var(--accent); }
      .rk-step { display:flex; align-items:center; gap:6px; }
      .rk-step b { min-width:2.4em; text-align:center; font-size:20px; }
      .rk-sheet { position:absolute; inset:0; z-index:8; background:rgba(0,0,0,.55); display:flex; align-items:flex-end; }
      .rk-sheet .in { width:100%; max-height:80%; overflow:auto; background:var(--panel); border-radius:18px 18px 0 0; border-top:1px solid var(--line); padding:16px; }
      .rk-sheet h3 { margin:0 0 10px; }
      .rk-cards { display:flex; gap:8px; flex-wrap:wrap; }
      .rk-card { width:88px; border:1px solid var(--line); border-radius:10px; padding:8px; font-size:12px; text-align:center; background:var(--panel-2); }
      .rk-card .ico { font-size:26px; }
      .rk-set { display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 0; border-top:1px solid var(--line); }
      .rk-log div { padding:6px 0; border-bottom:1px solid var(--line); font-size:13px; }
      .rk-dice { position:absolute; left:50%; top:12px; transform:translateX(-50%); background:rgba(13,27,42,.94); border:1px solid var(--line);
        border-radius:14px; padding:10px 14px; z-index:6; text-align:center; pointer-events:none; transition:opacity .3s; min-width:220px; }
      .rk-dice .dd { display:flex; gap:6px; justify-content:center; margin:4px 0; }
      .rk-die { width:30px; height:30px; border-radius:7px; display:grid; place-items:center; font-weight:900; font-size:17px; color:#fff; box-shadow: inset 0 -3px 0 rgba(0,0,0,.25); }
      .rk-die.lost { opacity:.35; }
      .rk-dice small { color:var(--muted); font-size:12px; }
      .rk-cont { display:flex; justify-content:space-between; padding:8px 0; border-top:1px solid var(--line); font-size:14px; }
    </style>
    <div class="rk">
      <div class="rk-top" id="rkTop"></div>
      <div class="rk-main">
      <div class="rk-map" id="rkMap">
        <canvas id="rkCv"></canvas>
        <div class="rk-tools">
          <button id="rkCards" aria-label="Cards">🃏<span class="badge" id="rkCardN" style="display:none"></span></button>
          <button id="rkCont" aria-label="Continents">🗺️</button>
          <button id="rkLog" aria-label="Log">📜</button>
          <button id="rkFit" aria-label="Fit map">⤢</button>
        </div>
      </div>
      <div class="rk-bar" id="rkBar"></div>
      </div>
    </div>`;
  const q = (id) => root.querySelector('#' + id);
  const mapEl = q('rkMap'), cv = q('rkCv'), ctx = cv.getContext('2d');
  let v = null, alive = true;
  let sel = -1, tgt = -1, dice = 3, placeAmt = 1, fortN = 0, occN = 0;
  let sheet = null;
  let diceEl = null, diceTimer = 0;

  // ---------- map raster (built once per page) ----------
  const SC = 1.4, MW = Math.round(M.W * SC), MH = Math.round(M.H * SC);
  const R = window.__riskRaster || (window.__riskRaster = buildRaster());
  function buildRaster() {
    const label = new Int8Array(MW * MH).fill(-1);
    const poly = new Int8Array(MW * MH).fill(-1);
    M.LAND.forEach((land, k) => {
      const pts = land.pts.map(([x, y]) => [x * SC, y * SC]);
      let y0 = Infinity, y1 = -Infinity;
      for (const [, y] of pts) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(MH - 1, Math.ceil(y1)); y++) {
        const yc = y + 0.5, xs = [];
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > yc) !== (yj > yc)) xs.push(xi + ((yc - yi) * (xj - xi)) / (yj - yi));
        }
        xs.sort((a, b) => a - b);
        for (let a = 0; a + 1 < xs.length; a += 2) {
          for (let x = Math.max(0, Math.ceil(xs[a] - 0.5)); x <= Math.min(MW - 1, Math.floor(xs[a + 1] - 0.5)); x++) poly[y * MW + x] = k;
        }
      }
    });
    const seeds = M.TERR.map((t) => [t.x * SC, t.y * SC]);
    for (let y = 0; y < MH; y++) {
      for (let x = 0; x < MW; x++) {
        const k = poly[y * MW + x];
        if (k < 0) continue;
        let best = -1, bd = Infinity;
        for (const t of M.LAND[k].terr) {
          const dx = x - seeds[t][0], dy = y - seeds[t][1], d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = t; }
        }
        label[y * MW + x] = best;
      }
    }
    // edges: 1 = between territories, 2 = coast or continent boundary
    const edge = new Uint8Array(MW * MH);
    const cont = M.TERR.map((t) => t.cont);
    for (let y = 1; y < MH - 1; y++) {
      for (let x = 1; x < MW - 1; x++) {
        const i = y * MW + x, l = label[i];
        if (l < 0) continue;
        for (const j of [i - 1, i + 1, i - MW, i + MW]) {
          const o = label[j];
          if (o === l) continue;
          edge[i] = Math.max(edge[i], o < 0 || cont[o] !== cont[l] ? 2 : 1);
        }
      }
    }
    // per-territory bounding boxes (for cheap highlight overlays)
    const bbox = M.TERR.map(() => [MW, MH, 0, 0]);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const l = label[y * MW + x]; if (l < 0) continue;
      const b = bbox[l]; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
    }
    return { label, edge, bbox };
  }

  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const CONT_TINT = { na: [255, 214, 140], sa: [255, 160, 140], eu: [160, 190, 255], af: [255, 190, 110], as: [150, 230, 160], au: [230, 160, 255] };
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = MW; mapCanvas.height = MH;
  const mctx = mapCanvas.getContext('2d');
  const mapImg = mctx.createImageData(MW, MH);
  let paintedKey = '';
  function paintMap() {
    const owners = v && v.terr ? v.terr.map((t) => t[0]) : M.TERR.map(() => -1);
    const key = owners.join(',');
    if (key === paintedKey) return;
    paintedKey = key;
    const colorOf = new Map((v && v.players ? v.players : []).map((p) => [p.seat, hex(p.color)]));
    const d = mapImg.data, { label, edge } = R;
    for (let y = 0; y < MH; y++) {
      for (let x = 0; x < MW; x++) {
        const i = y * MW + x, o = i * 4, l = label[i];
        if (l < 0) {
          // ocean with soft depth and graticule
          const grid = (x % Math.round(100 * SC) === 0 || y % Math.round(100 * SC) === 0) ? 10 : 0;
          d[o] = 14 + grid; d[o + 1] = 46 + grid + (y / MH) * 10; d[o + 2] = 78 + grid + (y / MH) * 12; d[o + 3] = 255;
          continue;
        }
        const own = owners[l];
        const base = own >= 0 && colorOf.has(own) ? colorOf.get(own) : [120, 130, 140];
        const tint = CONT_TINT[M.TERR[l].cont];
        // owner colour, lightly tinted by continent so continents stay readable
        let r = base[0] * 0.78 + tint[0] * 0.22, g = base[1] * 0.78 + tint[1] * 0.22, b = base[2] * 0.78 + tint[2] * 0.22;
        const e = edge[i];
        if (e === 2) { r *= 0.25; g *= 0.25; b *= 0.25; } else if (e === 1) { r *= 0.55; g *= 0.55; b *= 0.55; }
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
    }
    mctx.putImageData(mapImg, 0, 0);
  }

  // highlight overlay for a set of territories (white tint), rebuilt on selection change
  const hiCanvas = document.createElement('canvas');
  hiCanvas.width = MW; hiCanvas.height = MH;
  const hctx = hiCanvas.getContext('2d');
  let hiKey = '';
  function paintHighlight(list, selT) {
    const key = list.join(',') + '|' + selT;
    if (key === hiKey) return;
    hiKey = key;
    hctx.clearRect(0, 0, MW, MH);
    const all = [...list, ...(selT >= 0 ? [selT] : [])];
    for (const t of all) {
      const [x0, y0, x1, y1] = R.bbox[t];
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      const img = hctx.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y0 + y) * MW + (x0 + x);
        if (R.label[i] !== t) continue;
        const o = (y * w + x) * 4;
        img.data[o] = 255; img.data[o + 1] = 255; img.data[o + 2] = t === selT ? 255 : 210; img.data[o + 3] = R.edge[i] ? 255 : (t === selT ? 110 : 80);
      }
      hctx.putImageData(img, x0, y0);
    }
  }

  // ---------- view transform ----------
  const view = { s: 1, ox: 0, oy: 0, fitted: false };
  let W = 1, H = 1, dpr = 1;
  function resize() {
    const r = mapEl.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    if (!view.fitted) fit(true);
    clamp();
  }
  const ro = new ResizeObserver(resize); ro.observe(mapEl);
  function minScale() { return Math.min((W - PAD.r) / M.W, H / M.H) * 0.95; }
  function fit(initial) {
    const fw = W / M.W, fh = H / M.H;
    view.s = initial ? Math.max(fw, Math.min(fh, 0.78)) : Math.min(fw, fh);
    view.ox = (W - M.W * view.s) / 2;
    view.oy = (H - M.H * view.s) / 2;
    view.fitted = true;
    if (initial && v && v.players) focusMine();
  }
  function focusMine() {
    const me = api.seat;
    if (!v || !v.terr || me < 0) return;
    const mine = v.terr.map((t, i) => (t[0] === me ? i : -1)).filter((i) => i >= 0);
    if (!mine.length) return;
    const cx = mine.reduce((a, i) => a + M.TERR[i].x, 0) / mine.length, cy = mine.reduce((a, i) => a + M.TERR[i].y, 0) / mine.length;
    view.ox = W / 2 - cx * view.s; view.oy = H / 2 - cy * view.s;
    clamp();
  }
  // the map may scroll a little past its edges so nothing is stuck under the floating buttons
  const PAD = { l: 16, r: 60, t: 16, b: 16 };
  function clamp() {
    view.s = Math.max(minScale(), Math.min(4, view.s));
    const mw = M.W * view.s, mh = M.H * view.s;
    view.ox = mw + PAD.l + PAD.r <= W ? (W - mw - PAD.r + PAD.l) / 2 : Math.min(PAD.l, Math.max(W - mw - PAD.r, view.ox));
    view.oy = mh + PAD.t + PAD.b <= H ? (H - mh) / 2 : Math.min(PAD.t, Math.max(H - mh - PAD.b, view.oy));
  }
  const toScreen = (x, y) => [view.ox + x * view.s, view.oy + y * view.s];
  const toMap = (sx, sy) => [(sx - view.ox) / view.s, (sy - view.oy) / view.s];
  function zoomAt(sx, sy, f) {
    const [mx, my] = toMap(sx, sy);
    view.s *= f; clamp();
    view.ox = sx - mx * view.s; view.oy = sy - my * view.s; clamp();
  }

  // ---------- gestures ----------
  const pts = new Map();
  let gesture = null, lastTap = 0;
  mapEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.rk-tools')) return;
    try { mapEl.setPointerCapture(e.pointerId); } catch {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) gesture = { type: 'tap', x0: e.clientX, y0: e.clientY, ox: view.ox, oy: view.oy, moved: false };
    else if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      gesture = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), s0: view.s, mid: [(a.x + b.x) / 2, (a.y + b.y) / 2], ox: view.ox, oy: view.oy };
    }
  });
  mapEl.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = mapEl.getBoundingClientRect();
    if (gesture && gesture.type === 'pinch' && pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = gesture.mid[0] - r.left, my = gesture.mid[1] - r.top;
      const [wx, wy] = [(mx - gesture.ox) / gesture.s0, (my - gesture.oy) / gesture.s0];
      view.s = gesture.s0 * (d / Math.max(1, gesture.d0)); clamp();
      const nmx = (a.x + b.x) / 2 - r.left, nmy = (a.y + b.y) / 2 - r.top;
      view.ox = nmx - wx * view.s; view.oy = nmy - wy * view.s; clamp();
    } else if (gesture && (gesture.type === 'tap' || gesture.type === 'pan')) {
      const dx = e.clientX - gesture.x0, dy = e.clientY - gesture.y0;
      if (gesture.type === 'tap' && Math.hypot(dx, dy) > 8) gesture.type = 'pan';
      if (gesture.type === 'pan') { view.ox = gesture.ox + dx; view.oy = gesture.oy + dy; clamp(); }
    }
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (gesture && gesture.type === 'tap' && pts.size === 0) {
      const r = mapEl.getBoundingClientRect();
      const sx = e.clientX - r.left, sy = e.clientY - r.top;
      const now = performance.now();
      const t = hitTest(sx, sy);
      if (t >= 0) tapTerritory(t);
      else if (now - lastTap < 300) zoomAt(sx, sy, 1.8);
      lastTap = now;
    }
    if (pts.size === 0) gesture = null;
    else if (pts.size === 1) { const [p] = [...pts.values()]; gesture = { type: 'pan', x0: p.x, y0: p.y, ox: view.ox, oy: view.oy }; }
  };
  mapEl.addEventListener('pointerup', up);
  mapEl.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); gesture = null; });
  mapEl.addEventListener('wheel', (e) => { e.preventDefault(); const r = mapEl.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  q('rkFit').onclick = () => { fit(false); };

  function badgeR() { return Math.max(10, Math.min(16, 7 + 6 * view.s)); }
  function hitTest(sx, sy) {
    // badges first (they're the big tap targets), then the region under the finger
    const br = badgeR() + 6;
    let best = -1, bd = Infinity;
    for (const t of M.TERR) {
      const [x, y] = toScreen(t.x, t.y);
      const d = Math.hypot(sx - x, sy - y);
      if (d < br && d < bd) { bd = d; best = t.i; }
    }
    if (best >= 0) return best;
    const [mx, my] = toMap(sx, sy);
    const px = Math.floor(mx * SC), py = Math.floor(my * SC);
    if (px < 0 || py < 0 || px >= MW || py >= MH) return -1;
    return R.label[py * MW + px];
  }

  // ---------- game interactions ----------
  const myTurn = () => v && v.cur === api.seat && api.seat >= 0;
  const T = (i) => v.terr[i];
  const mineT = (i) => T(i)[0] === api.seat;
  function reachable(from) {
    const seen = new Set([from]); const st = [from];
    while (st.length) { const a = st.pop(); for (const b of M.ADJ[a]) if (!seen.has(b) && mineT(b)) { seen.add(b); st.push(b); } }
    seen.delete(from); return [...seen];
  }
  function targets() {
    if (!v || !myTurn() || sel < 0) return [];
    if (v.phase === 'attack') return M.ADJ[sel].filter((b) => !mineT(b));
    if (v.phase === 'fortify') return reachable(sel);
    return [];
  }

  function tapTerritory(t) {
    if (!v || !v.terr) return;
    api.sound('tap');
    if (!myTurn()) { info(t); return; }
    if (v.phase === 'reinforce') {
      if (v.mustTrade) { openCards(); return; }
      if (!mineT(t)) { info(t); return; }
      const n = placeAmt === 0 ? v.remaining : Math.min(placeAmt, v.remaining);
      api.send({ a: 'place', terr: t, n });
      flashT = { t, at: performance.now(), text: '+' + n };
      return;
    }
    if (v.phase === 'attack') {
      if (mineT(t)) {
        if (T(t)[1] < 2) { api.toast('Need 2+ armies to attack from there'); sel = t; tgt = -1; return renderBar(); }
        sel = t; tgt = -1; dice = Math.min(3, T(t)[1] - 1);
      } else if (sel >= 0 && M.ADJ[sel].includes(t)) { tgt = t; }
      else { info(t); }
      return renderBar();
    }
    if (v.phase === 'fortify') {
      if (sel >= 0 && mineT(t) && t !== sel && reachable(sel).includes(t)) { tgt = t; fortN = T(sel)[1] - 1; }
      else if (mineT(t) && T(t)[1] >= 2) { sel = t; tgt = -1; }
      else if (mineT(t)) { api.toast('Pick a territory with 2+ armies to move from'); }
      else info(t);
      return renderBar();
    }
  }
  function info(t) {
    const p = v.players.find((x) => x.seat === T(t)[0]);
    const c = M.CONTINENTS.find((x) => x.id === M.TERR[t].cont);
    api.toast(`${M.NAMES[t]} — ${p ? p.name : 'nobody'}, ${T(t)[1]} armies (${c.name})`);
  }

  // ---------- drawing ----------
  let flashT = null;
  function draw(now) {
    const c = ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#0b2238'; c.fillRect(0, 0, W, H);
    paintMap();
    c.imageSmoothingEnabled = true;
    c.drawImage(mapCanvas, view.ox, view.oy, M.W * view.s, M.H * view.s);
    const tg = targets();
    paintHighlight(tg, myTurn() && v && (v.phase === 'attack' || v.phase === 'fortify') ? sel : -1);
    if (tg.length || sel >= 0) {
      c.globalAlpha = 0.55 + 0.35 * Math.sin(now / 220);
      c.drawImage(hiCanvas, view.ox, view.oy, M.W * view.s, M.H * view.s);
      c.globalAlpha = 1;
    }
    // sea lanes
    c.setLineDash([5, 5]); c.lineWidth = 1.5; c.strokeStyle = 'rgba(200,225,255,.55)';
    const landOf = (i) => M.LAND.findIndex((l) => l.terr.includes(i));
    for (const [a, b] of M.EDGES) {
      if (landOf(a) === landOf(b)) continue;
      const wrap = M.WRAP.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
      const [ax, ay] = toScreen(M.TERR[a].x, M.TERR[a].y), [bx, by] = toScreen(M.TERR[b].x, M.TERR[b].y);
      c.beginPath();
      if (wrap) {
        const [lx] = toScreen(0, 0), [rx] = toScreen(M.W, 0);
        const [L, Rr] = M.TERR[a].x < M.TERR[b].x ? [[ax, ay], [bx, by]] : [[bx, by], [ax, ay]];
        c.moveTo(L[0], L[1]); c.lineTo(lx, L[1] - 10); c.moveTo(Rr[0], Rr[1]); c.lineTo(rx, Rr[1] - 10);
      } else { c.moveTo(ax, ay); c.lineTo(bx, by); }
      c.stroke();
    }
    c.setLineDash([]);
    // attack arrow
    if (myTurn() && sel >= 0 && tgt >= 0) {
      const [ax, ay] = toScreen(M.TERR[sel].x, M.TERR[sel].y), [bx, by] = toScreen(M.TERR[tgt].x, M.TERR[tgt].y);
      c.strokeStyle = v.phase === 'attack' ? '#ff5d73' : '#3ddc97'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
      const ang = Math.atan2(by - ay, bx - ax);
      c.beginPath(); c.moveTo(bx - Math.cos(ang) * badgeR(), by - Math.sin(ang) * badgeR());
      c.lineTo(bx - Math.cos(ang - 0.5) * (badgeR() + 12), by - Math.sin(ang - 0.5) * (badgeR() + 12));
      c.moveTo(bx - Math.cos(ang) * badgeR(), by - Math.sin(ang) * badgeR());
      c.lineTo(bx - Math.cos(ang + 0.5) * (badgeR() + 12), by - Math.sin(ang + 0.5) * (badgeR() + 12)); c.stroke();
    }
    // last attack (others' turns too)
    if (v && v.lastRoll && now - lastRollAt < 2200) {
      const L = v.lastRoll;
      const [ax, ay] = toScreen(M.TERR[L.from].x, M.TERR[L.from].y), [bx, by] = toScreen(M.TERR[L.to].x, M.TERR[L.to].y);
      c.strokeStyle = `rgba(255,93,115,${1 - (now - lastRollAt) / 2200})`; c.lineWidth = 3;
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
    }
    // badges
    if (v && v.terr) {
      const colorOf = new Map(v.players.map((p) => [p.seat, p.color]));
      const r = badgeR();
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const t of M.TERR) {
        const [x, y] = toScreen(t.x, t.y);
        if (x < -30 || y < -30 || x > W + 30 || y > H + 30) continue;
        const [own, n] = v.terr[t.i];
        c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.arc(x + 1, y + 2, r, 0, 7); c.fill();
        c.fillStyle = colorOf.get(own) || '#777'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
        const isSel = myTurn() && t.i === sel, isTgt = myTurn() && t.i === tgt;
        c.lineWidth = isSel || isTgt ? 3 : 1.5;
        c.strokeStyle = isSel ? '#fff' : isTgt ? '#ffd23f' : 'rgba(0,0,0,.55)';
        c.stroke();
        c.fillStyle = '#fff'; c.font = `800 ${Math.round(r * 1.05)}px system-ui`;
        c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 2;
        c.fillText(String(n), x, y + 0.5); c.shadowBlur = 0;
        if (view.s > 1.15) {
          c.font = `600 ${Math.round(9 + view.s)}px system-ui`; c.fillStyle = 'rgba(255,255,255,.9)';
          c.shadowColor = 'rgba(0,0,0,.9)'; c.shadowBlur = 3;
          c.fillText(t.name, x, y + r + 9); c.shadowBlur = 0;
        }
      }
    }
    if (flashT) {
      const k = (now - flashT.at) / 800;
      if (k > 1) flashT = null;
      else {
        const [x, y] = toScreen(M.TERR[flashT.t].x, M.TERR[flashT.t].y);
        c.globalAlpha = 1 - k; c.fillStyle = '#ffd23f'; c.font = '900 18px system-ui';
        c.fillText(flashT.text, x, y - badgeR() - 8 - k * 18); c.globalAlpha = 1;
      }
    }
  }
  let lastRollAt = 0;
  function frame(now) { if (!alive) return; requestAnimationFrame(frame); draw(now); }
  requestAnimationFrame(frame);

  // ---------- panels ----------
  const curP = () => v.players.find((p) => p.seat === v.cur);
  const nameT = (i) => api.esc(M.NAMES[i]);
  function renderTop() {
    q('rkTop').innerHTML = v.players.map((p) => `<div class="rk-p ${p.seat === v.cur && v.phase !== 'over' ? 'cur' : ''} ${p.alive ? '' : 'dead'}" ${api.napSeat(p.seat)}>
      <i style="background:${p.color}"></i>${api.esc(p.name)}${p.seat === api.seat ? ' (you)' : ''}
      <small>${p.terr}🏳 ${p.armies}⚔ ${p.cards}🃏</small></div>`).join('');
    const n = v.myCards.length;
    q('rkCardN').style.display = n ? '' : 'none';
    q('rkCardN').textContent = n;
  }

  function renderBar() {
    if (!v || !v.players) return;
    const bar = q('rkBar');
    const cp = curP();
    const who = `<i style="background:${cp.color}"></i>`;
    if (v.phase === 'over') {
      const w = v.players.find((p) => p.seat === v.winner);
      bar.innerHTML = `<h4>${w ? `<i style="background:${w.color}"></i>` : ''}${w ? api.esc(w.name) : 'Nobody'} conquered the world${v.winner === api.seat ? ' — that\'s you! 🏆' : ''}</h4>
        <div class="rk-row">${api.isHost ? '<button class="btn primary" id="rkAgain">New game</button>' : '<p>Waiting for the host to start a new game.</p>'}</div>`;
      const b = q('rkAgain'); if (b) b.onclick = () => api.send({ a: 'start' });
      return;
    }
    if (!myTurn()) {
      const phaseTxt = { reinforce: 'is reinforcing', attack: 'is attacking', occupy: 'is moving in', fortify: 'is fortifying' }[v.phase] || '';
      const last = v.log.length ? v.log[v.log.length - 1].text : '';
      const away = api.awaySeat(cp.seat) && !/is away, so/.test(last) && v.phase === 'reinforce';
      bar.innerHTML = `<h4>${who}${api.esc(cp.name)} ${away ? 'is away' : `${phaseTxt}…`}</h4><p>${away ? 'The computer plays this turn if they\'re not back soon.' : api.esc(last)}</p>`;
      return;
    }
    if (v.phase === 'reinforce') {
      if (v.mustTrade) {
        bar.innerHTML = `<h4>${who}${v.midTurnTrade ? 'Too many cards!' : 'You have 5+ cards'}</h4><p>Trade a set to continue (worth ${v.nextTrade} armies).</p>
          <div class="rk-row"><button class="btn primary" id="rkTradeNow">Trade cards</button></div>`;
        q('rkTradeNow').onclick = openCards;
        return;
      }
      const amts = [[1, '+1'], [3, '+3'], [0, 'All']];
      bar.innerHTML = `<h4>${who}Place ${v.remaining} ${v.remaining === 1 ? 'army' : 'armies'}</h4>
        <p>Tap your territories.${v.mySets.length ? ` You can trade cards for ${v.nextTrade}.` : ''}</p>
        <div class="rk-row">${amts.map(([n, l]) => `<button class="rk-chip ${placeAmt === n ? 'on' : ''}" data-amt="${n}">${l}</button>`).join('')}
        ${v.mySets.length ? `<button class="btn" id="rkTr">🃏 Trade (+${v.nextTrade})</button>` : ''}</div>`;
      bar.querySelectorAll('[data-amt]').forEach((b) => { b.onclick = () => { placeAmt = Number(b.dataset.amt); renderBar(); }; });
      const tr = q('rkTr'); if (tr) tr.onclick = openCards;
      return;
    }
    if (v.phase === 'occupy') {
      const o = v.occupy;
      if (occN < o.min || occN > o.max) occN = o.max;
      bar.innerHTML = `<h4>${who}Conquered ${nameT(o.to)}!</h4><p>Move armies in from ${nameT(o.from)}.</p>
        <div class="rk-row"><div class="rk-step"><button class="rk-chip" id="rkMdec">−</button><b id="rkMN">${occN}</b><button class="rk-chip" id="rkMinc">+</button></div>
        <button class="rk-chip" id="rkMmin">${o.min}</button><button class="rk-chip" id="rkMmax">All ${o.max}</button>
        <button class="btn primary" id="rkMove">Move ${occN}</button></div>`;
      const setN = (n) => { occN = Math.max(o.min, Math.min(o.max, n)); renderBar(); };
      q('rkMdec').onclick = () => setN(occN - 1); q('rkMinc').onclick = () => setN(occN + 1);
      q('rkMmin').onclick = () => setN(o.min); q('rkMmax').onclick = () => setN(o.max);
      q('rkMove').onclick = () => { api.send({ a: 'move', n: occN }); sel = o.to; tgt = -1; };
      return;
    }
    if (v.phase === 'attack') {
      if (sel >= 0 && (!mineT(sel))) { sel = -1; tgt = -1; }
      if (tgt >= 0 && mineT(tgt)) tgt = -1;
      let html = `<h4>${who}Attack</h4>`;
      if (sel < 0) html += `<p>Tap one of your territories (2+ armies), then an enemy next to it.</p>`;
      else if (tgt < 0) html += `<p>From <b>${nameT(sel)}</b> (${T(sel)[1]}). Now tap a highlighted enemy.</p>`;
      else {
        const maxD = Math.max(1, Math.min(3, T(sel)[1] - 1));
        dice = Math.min(dice, maxD);
        html += `<p><b>${nameT(sel)}</b> (${T(sel)[1]}) ➜ <b>${nameT(tgt)}</b> (${T(tgt)[1]})</p>
          <div class="rk-row">${[1, 2, 3].map((n) => `<button class="rk-chip ${dice === n ? 'on' : ''}" data-d="${n}" ${n > maxD ? 'disabled' : ''}>${n}🎲</button>`).join('')}
          <button class="btn primary" id="rkRoll" ${T(sel)[1] < 2 ? 'disabled' : ''}>Roll</button><button class="btn" id="rkBlitz" ${T(sel)[1] < 2 ? 'disabled' : ''}>⚡ Blitz</button></div>`;
      }
      html += `<div class="rk-row"><button class="btn ghost" id="rkEndA">End attack ➜ fortify</button></div>`;
      bar.innerHTML = html;
      bar.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => { dice = Number(b.dataset.d); renderBar(); }; });
      const roll = q('rkRoll'); if (roll) roll.onclick = () => api.send({ a: 'attack', from: sel, to: tgt, dice });
      const bl = q('rkBlitz'); if (bl) bl.onclick = () => api.send({ a: 'attack', from: sel, to: tgt, dice: 3, blitz: true });
      q('rkEndA').onclick = () => { sel = -1; tgt = -1; api.send({ a: 'endAttack' }); };
      return;
    }
    if (v.phase === 'fortify') {
      if (sel >= 0 && !mineT(sel)) { sel = -1; tgt = -1; }
      let html = `<h4>${who}Fortify</h4>`;
      if (sel < 0) html += `<p>Optional: move armies once between connected territories, then your turn ends.</p>`;
      else if (tgt < 0) html += `<p>From <b>${nameT(sel)}</b> (${T(sel)[1]}). Tap a highlighted territory.</p>`;
      else {
        const max = T(sel)[1] - 1;
        fortN = Math.max(1, Math.min(max, fortN || max));
        html += `<p><b>${nameT(sel)}</b> ➜ <b>${nameT(tgt)}</b></p>
          <div class="rk-row"><div class="rk-step"><button class="rk-chip" id="rkFdec">−</button><b>${fortN}</b><button class="rk-chip" id="rkFinc">+</button></div>
          <button class="btn primary" id="rkFort">Move ${fortN} & end turn</button></div>`;
      }
      html += `<div class="rk-row"><button class="btn ghost" id="rkEndT">End turn</button></div>`;
      bar.innerHTML = html;
      const setF = (n) => { fortN = Math.max(1, Math.min(T(sel)[1] - 1, n)); renderBar(); };
      if (q('rkFdec')) { q('rkFdec').onclick = () => setF(fortN - 1); q('rkFinc').onclick = () => setF(fortN + 1); }
      const fb = q('rkFort'); if (fb) fb.onclick = () => { api.send({ a: 'fortify', from: sel, to: tgt, n: fortN }); sel = tgt = -1; };
      q('rkEndT').onclick = () => { sel = tgt = -1; api.send({ a: 'endTurn' }); };
    }
  }

  // ---------- sheets ----------
  function openSheet(html, bind) {
    closeSheet();
    sheet = document.createElement('div');
    sheet.className = 'rk-sheet';
    sheet.innerHTML = `<div class="in">${html}<div class="rk-row"><button class="btn" data-close>Close</button></div></div>`;
    sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('[data-close]')) closeSheet(); });
    root.querySelector('.rk').append(sheet);
    if (bind) bind(sheet);
  }
  function closeSheet() { if (sheet) { sheet.remove(); sheet = null; } }
  const ICON = { infantry: '💂', cavalry: '🐎', artillery: '💣', wild: '⭐' };
  function openCards() {
    if (!v || !v.myCards) return;
    const cards = v.myCards;
    const canTrade = myTurn() && v.phase === 'reinforce';
    const html = `<h3>Your cards (${cards.length})</h3>
      ${cards.length ? `<div class="rk-cards">${cards.map((c) => `<div class="rk-card"><div class="ico">${ICON[c.type]}</div>${c.t >= 0 ? nameT(c.t) : 'Wild'}<br><small>${c.type}</small></div>`).join('')}</div>` : '<p>No cards yet. Conquer at least one territory in a turn to earn one.</p>'}
      <p style="color:var(--muted);font-size:13px">Sets: 3 of a kind, one of each, or any 2 + a wild. Next trade is worth <b>${v.nextTrade}</b>. +2 armies if you own a territory on a traded card.</p>
      ${v.mySets.map((s) => `<div class="rk-set"><span>${s.map((i) => ICON[cards[i].type]).join(' ')} ${s.map((i) => (cards[i].t >= 0 ? nameT(cards[i].t) : 'Wild')).join(', ')}</span>
        <button class="btn primary" data-set="${s.join(',')}" ${canTrade ? '' : 'disabled'}>Trade +${v.nextTrade}</button></div>`).join('')}
      ${v.mySets.length && !canTrade ? '<p style="color:var(--muted);font-size:13px">You can trade at the start of your turn.</p>' : ''}`;
    openSheet(html, (el) => {
      el.querySelectorAll('[data-set]').forEach((b) => { b.onclick = () => { api.send({ a: 'trade', cards: b.dataset.set.split(',').map(Number) }); closeSheet(); }; });
    });
  }
  q('rkCards').onclick = openCards;
  q('rkCont').onclick = () => {
    if (!v || !v.terr) return;
    const rows = M.CONTINENTS.map((c) => {
      const ts = M.TERR.filter((t) => t.cont === c.id);
      const owners = new Set(ts.map((t) => v.terr[t.i][0]));
      const holder = owners.size === 1 ? v.players.find((p) => p.seat === [...owners][0]) : null;
      const mine = ts.filter((t) => v.terr[t.i][0] === api.seat).length;
      return `<div class="rk-cont"><span>${c.name} <small style="color:var(--muted)">(${ts.length})</small></span><span>${holder ? `<b style="color:${holder.color}">${api.esc(holder.name)}</b> · ` : ''}${api.seat >= 0 ? `you ${mine}/${ts.length} · ` : ''}<b>+${c.bonus}</b></span></div>`;
    }).join('');
    openSheet(`<h3>Continent bonuses</h3><p style="color:var(--muted);font-size:13px">Hold a whole continent at the start of your turn for extra armies.</p>${rows}`);
  };
  q('rkLog').onclick = () => {
    if (!v || !v.log) return;
    openSheet(`<h3>Game log</h3><div class="rk-log">${v.log.slice().reverse().map((l) => {
      const p = v.players.find((x) => x.seat === l.seat);
      return `<div>${p ? `<span style="color:${p.color}">●</span> ` : ''}${api.esc(l.text)}</div>`;
    }).join('')}</div>`);
  };

  function showDice(L) {
    if (diceEl) diceEl.remove();
    const pa = v.players.find((p) => p.seat === L.by), pd = v.players.find((p) => p.seat === L.def);
    const die = (n, col, lost) => `<div class="rk-die ${lost ? 'lost' : ''}" style="background:${col}">${n}</div>`;
    const pairs = Math.min(L.a.length, L.d.length);
    diceEl = document.createElement('div');
    diceEl.className = 'rk-dice';
    diceEl.innerHTML = `<small>${api.esc(pa.name)} ➜ ${nameT(L.to)}${L.blitz ? ` · blitz, ${L.rounds} roll${L.rounds > 1 ? 's' : ''}` : ''}</small>
      <div class="dd">${L.a.map((n, i) => die(n, pa.color, i < pairs && n <= L.d[i])).join('')}</div>
      <div class="dd">${L.d.map((n, i) => die(n, pd ? pd.color : '#777', i < pairs && L.a[i] > n)).join('')}</div>
      <small>${L.conquered ? `<b style="color:#3ddc97">Conquered!</b> ` : ''}Attacker lost ${L.aLoss} · Defender lost ${L.dLoss}</small>`;
    q('rkMap').append(diceEl);
    clearTimeout(diceTimer);
    diceTimer = setTimeout(() => { if (diceEl) { diceEl.style.opacity = '0'; setTimeout(() => { if (diceEl) { diceEl.remove(); diceEl = null; } }, 300); } }, L.blitz ? 2400 : 1800);
  }

  // test hook (read-only)
  root.__rk = { tap: (t) => tapTerritory(t), hit: (sx, sy) => hitTest(sx, sy), get gesture() { return gesture; }, centerOn: (t) => { view.ox = W / 2 - M.TERR[t].x * view.s; view.oy = H / 2 - M.TERR[t].y * view.s; clamp(); }, screenOf: (t) => { const [x, y] = toScreen(M.TERR[t].x, M.TERR[t].y); const r = mapEl.getBoundingClientRect(); return [r.left + x, r.top + y]; }, view, get sel() { return sel; }, get tgt() { return tgt; } };

  return {
    update(nv, prev) {
      const firstGame = (!v || !v.players) && nv.players;
      v = nv;
      if (!v.players) return;
      if (firstGame) { view.fitted = false; resize(); }
      if (v.lastRoll && (!prev || !prev.lastRoll || prev.lastRoll.n !== v.lastRoll.n)) {
        lastRollAt = performance.now();
        showDice(v.lastRoll);
        api.sound(v.lastRoll.conquered ? 'score' : v.lastRoll.dLoss > v.lastRoll.aLoss ? 'hit' : 'wall');
        if (v.lastRoll.def === api.seat) api.vibrate(v.lastRoll.conquered ? [60, 40, 120] : 40);
      }
      if (prev && prev.cur !== v.cur) {
        sel = tgt = -1; placeAmt = 1;
        if (myTurn()) { api.sound('go'); api.vibrate([30, 30, 30]); api.toast('Your turn!'); }
      }
      if (prev && prev.phase !== v.phase && v.phase !== 'occupy') { if (v.phase === 'fortify' || v.phase === 'reinforce') { sel = tgt = -1; } }
      if (prev && prev.phase !== 'over' && v.phase === 'over') api.sound(v.winner === api.seat ? 'win' : 'lose');
      if (tgt >= 0 && v.phase === 'attack' && mineT(tgt)) { sel = tgt; tgt = -1; } // we just took it: keep attacking from there
      renderTop();
      renderBar();
      if (sheet && v.mustTrade === false && prev && prev.mustTrade) closeSheet();
    },
    room() { if (v && v.players) { renderTop(); renderBar(); } },
    destroy() { alive = false; ro.disconnect(); clearTimeout(diceTimer); },
  };
});
