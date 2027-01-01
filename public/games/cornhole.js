'use strict';
// 3D Cornhole client. Units are inches; x = left/right, y = down the lane, z = up (three.js uses
// z-up here via camera.up). The host simulates every throw; we replay its recorded frames.
GN.register('cornhole', (root, api) => {
  const COL = ['#e63946', '#2f80ed'];
  const COL_CSS_DARK = ['#a3202b', '#1d5bb3'];
  root.innerHTML = `
    <style>
      .ch { position:absolute; inset:0; display:flex; flex-direction:column; }
      .ch-hud { display:flex; align-items:center; gap:8px; padding:6px 12px; border-bottom:1px solid var(--line); flex:none; }
      .ch-pl { flex:1; display:flex; align-items:center; gap:8px; min-width:0; }
      .ch-pl.r { justify-content:flex-end; }
      .ch-pl b { font-size:26px; min-width:1.3em; text-align:center; font-variant-numeric: tabular-nums; }
      .ch-nm { font-size:13px; color:var(--muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .ch-pl.turn .ch-nm { color: var(--text); font-weight:700; }
      .ch-bags { display:flex; gap:3px; }
      .ch-bags i { width:9px; height:9px; border-radius:2px; display:block; }
      .ch-mid { font-size:11px; color:var(--muted); text-align:center; line-height:1.2; }
      .ch-stage { position:relative; flex:1; min-height:0; touch-action:none; background:#9ec9ec; }
      .ch-stage canvas { position:absolute; inset:0; width:100%; height:100%; display:block; }
      .ch-status { position:absolute; left:0; right:0; top:8px; text-align:center; font-weight:700; font-size:16px; pointer-events:none;
        text-shadow:0 1px 4px rgba(0,0,0,.9); padding:0 12px; color:#fff; }
      .ch-status small { display:block; font-weight:500; font-size:13px; opacity:.9; }
      .ch-call { position:absolute; left:50%; top:24%; transform:translate(-50%,-50%); font-size:30px; font-weight:900; color:#fff; pointer-events:none;
        text-shadow:0 2px 10px rgba(0,0,0,.8); opacity:0; transition: opacity .25s, transform .25s; white-space:nowrap; text-align:center; }
      .ch-call small { display:block; font-size:15px; font-weight:700; }
      .ch-call.show { opacity:1; transform:translate(-50%,-60%); }
      .ch-ctl { position:absolute; left:10px; right:10px; top:84px; display:flex; flex-direction:column; gap:6px; z-index:4; max-width:520px; margin:0 auto; pointer-events:none; }
      .ch-ctl > * { pointer-events:auto; }
      /* trajectory indicator: side view of the lane + a height slider. No numbers: the arc's shape is the
         height, its length and colour (green -> yellow -> red) are the power. */
      .ch-traj { display:flex; gap:6px; background:rgba(13,27,42,.78); border:1px solid rgba(255,255,255,.22); border-radius:14px; padding:6px; width:100%; }
      .ch-stage .ch-traj canvas { position:static; inset:auto; flex:1; min-width:0; width:auto; height:118px; border-radius:9px; display:block; } /* not the full-stage canvas rule */
      .ch-hs { flex:none; width:40px; display:flex; flex-direction:column; align-items:center; gap:2px; color:#cfe0f0; font-size:10px; font-weight:800; letter-spacing:.04em; text-transform:uppercase; touch-action:none; cursor:ns-resize; user-select:none; }
      .ch-hs .tk { position:relative; flex:1; width:12px; border-radius:6px; background:linear-gradient(#ffffff55, #ffffff18); margin:2px 0; }
      .ch-hs .tk i { position:absolute; left:50%; width:30px; height:22px; margin-left:-15px; margin-top:-11px; border-radius:8px; background:#fff; box-shadow:0 2px 6px rgba(0,0,0,.5); display:grid; place-items:center; font-style:normal; color:#0d1b2a; font-size:13px; }
      .ch-cam { position:absolute; right:10px; top:44px; z-index:4; border:1px solid rgba(255,255,255,.25); background:rgba(13,27,42,.7);
        color:#fff; border-radius:10px; padding:7px 10px; font-size:13px; font-weight:700; }
      .ch-tally { position:absolute; left:50%; top:42%; transform:translate(-50%,-50%); background:rgba(13,27,42,.93); border:1px solid var(--line);
        border-radius:16px; padding:16px 20px; text-align:center; min-width:250px; pointer-events:none; z-index:5; }
      .ch-tally h3 { margin:0 0 8px; font-size:20px; }
      .ch-tally .row { display:flex; justify-content:space-between; gap:16px; font-size:14px; padding:3px 0; }
      .ch-load { position:absolute; inset:0; display:grid; place-items:center; color:#fff; font-weight:700; text-shadow:0 1px 4px #000; }
      /* the shared screen: everything big enough to read from the sofa */
      body.tv .ch-hud { gap:2vw; padding:1vh 2vw; } body.tv .ch-pl { gap:1.4vw; } body.tv .ch-pl b { font-size:clamp(34px, 7.4vh, 92px); line-height:1; } body.tv .ch-nm { font-size:clamp(18px, 3.6vh, 46px); line-height:1.15; color:#fff; font-weight:700; } body.tv .ch-bags { gap:.6vh; margin-top:.5vh; } body.tv .ch-bags i { width:clamp(12px, 2.2vh, 28px); height:clamp(12px, 2.2vh, 28px); border-radius:.5vh; } body.tv .ch-mid { font-size:clamp(13px, 2.3vh, 28px); } body.tv .ch-pl.turn .ch-nm { color:#ffd23f; }
      body.tv .ch-status { top:2vh; font-size:clamp(20px, 4.4vh, 54px); line-height:1.2; } body.tv .ch-status small { font-size:.6em; } body.tv .ch-call { font-size:clamp(34px, 9vh, 110px); top:30%; } body.tv .ch-call small { font-size:.4em; } body.tv .ch-cam { display:none !important; }
      body.tv .ch-tally { padding:3vh 3vw; min-width:min(86vw, 62vh); } body.tv .ch-tally h3 { font-size:clamp(24px, 5.4vh, 66px); margin-bottom:1.6vh; } body.tv .ch-tally .row { font-size:clamp(16px, 3.1vh, 38px); padding:.6vh 0; gap:2.4vw; }
    </style>
    <div class="ch">
      <div class="ch-hud">
        <div class="ch-pl" id="chL"><b id="chSL">0</b><div style="min-width:0"><div class="ch-nm" id="chNL"></div><div class="ch-bags" id="chBL"></div></div></div>
        <div class="ch-mid" id="chMid">to 21</div>
        <div class="ch-pl r" id="chR"><div style="min-width:0;text-align:right"><div class="ch-nm" id="chNR"></div><div class="ch-bags" id="chBR" style="justify-content:flex-end"></div></div><b id="chSR">0</b></div>
      </div>
      <div class="ch-stage" id="chStage">
        <canvas id="ch3d"></canvas>
        <canvas id="chUi"></canvas>
        <div class="ch-load" id="chLoad">Loading 3D…</div>
        <div class="ch-status" id="chSt"></div>
        <div class="ch-call" id="chCall"></div>
        <button class="ch-cam" id="chCam">🔍 Board</button>
        <div class="ch-ctl" id="chCtl">
          <div class="ch-traj" id="chTraj">
            <div class="ch-hs" id="chHs" role="slider" aria-label="Throw height" aria-valuemin="0" aria-valuemax="100" tabindex="0"><span>High</span><div class="tk" id="chTk"><i id="chHt">⇕</i></div><span>Low</span></div>
            <canvas id="chTrajCv"></canvas>
          </div>
        </div>
      </div>
    </div>`;
  const q = (id) => root.querySelector('#' + id);
  const isScreen = () => document.body.classList.contains('tv'), waiting = () => !v || v.phase === 'waiting';
  const lobby = GN.screenLobby(api, { logo: 'CORNHOLE', tagline: 'Hole: 3 points. Board: 1. Only the difference counts.', rerender: () => render(),
    theme: { ink: '#1d3a12', shadow: '#12260b', accent: '#c92a2a', soft: '#d9f0c4', mute: '#55703f', logo2: '#ffd23f', faint: '#86a06f', bg: 'linear-gradient(#3b7a2c, #1b4214)' } });
  const cover = lobby.cover(root);
  const stage = q('chStage'), cv3 = q('ch3d'), ui = q('chUi'), uctx = ui.getContext('2d');
  let v = null, alive = true, T = null, dims = null;
  // throw height 0 (flat, skids) .. 1 (high, drops and sticks); remembered on this phone
  let height = 0.45, lastP = 0.35;
  try { const hv = parseFloat(localStorage.getItem('gn-ch-h')); if (Number.isFinite(hv)) height = Math.max(0, Math.min(1, hv)); } catch {}
  let zoomBoard = false;
  let anim = null;       // replay of the last throw
  let drag = null;
  let tallyEl = null, overEl = null;
  const bagMeshes = new Map(); // id -> { mesh, by, pts:Float32Array(48) }

  function setHeight(h) {
    height = Math.max(0, Math.min(1, h));
    try { localStorage.setItem('gn-ch-h', String(Math.round(height * 1000) / 1000)); } catch {}
    q('chHt').style.top = `${(1 - height) * 100}%`;
    q('chHs').setAttribute('aria-valuenow', String(Math.round(height * 100)));
  }
  {
    // drag the handle (or anywhere on the slider) up for a higher throw
    const hs = q('chHs'), tk = q('chTk');
    let on = false;
    const fromY = (e) => { const r = tk.getBoundingClientRect(); setHeight(1 - (e.clientY - r.top) / Math.max(1, r.height)); };
    hs.addEventListener('pointerdown', (e) => { e.stopPropagation(); on = true; try { hs.setPointerCapture(e.pointerId); } catch {} fromY(e); });
    hs.addEventListener('pointermove', (e) => { if (on) { e.stopPropagation(); fromY(e); } });
    const end = (e) => { if (on) { e.stopPropagation(); on = false; api.sound('tap'); } };
    hs.addEventListener('pointerup', end); hs.addEventListener('pointercancel', end);
    hs.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setHeight(height + (e.key === 'ArrowUp' ? 0.05 : -0.05)); } });
    q('chTraj').addEventListener('pointerdown', (e) => e.stopPropagation());
  }
  setHeight(height);
  q('chCam').addEventListener('pointerdown', (e) => e.stopPropagation());
  q('chCam').addEventListener('click', () => { zoomBoard = !zoomBoard; q('chCam').textContent = zoomBoard ? '🎯 Thrower' : '🔍 Board'; });

  // ---------- 3D scene ----------
  let renderer, scene, camera, sun;
  const camState = { pos: null, look: null };
  import('/vendor/three.module.min.js').then((THREE) => { if (alive) { T = THREE; build(); } }).catch((e) => {
    q('chLoad').textContent = 'Could not load 3D: ' + e.message;
  });

  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  function build() {
    q('chLoad').remove();
    renderer = new T.WebGLRenderer({ canvas: cv3, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    scene = new T.Scene();
    scene.background = new T.Color('#9ec9ec');
    scene.fog = new T.Fog('#9ec9ec', 700, 1600);
    camera = new T.PerspectiveCamera(16, 1, 5, 3000);
    camera.up.set(0, 0, 1);

    scene.add(new T.HemisphereLight('#dff1ff', '#4a6b2a', 1.1));
    sun = new T.DirectionalLight('#fff4dd', 2.2);
    sun.position.set(-120, 260, 260);
    sun.target.position.set(0, 348, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 50, far: 700 });
    sun.shadow.bias = -0.0008;
    scene.add(sun, sun.target);

    // grass
    const grassTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#4f8a3a'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4000; i++) { g.fillStyle = `hsl(${95 + Math.random() * 25} ${35 + Math.random() * 25}% ${25 + Math.random() * 20}%)`; g.fillRect(Math.random() * w, Math.random() * h, 1, 2 + Math.random() * 3); }
    });
    grassTex.wrapS = grassTex.wrapT = T.RepeatWrapping; grassTex.repeat.set(60, 60);
    const ground = new T.Mesh(new T.PlaneGeometry(3000, 3000), new T.MeshLambertMaterial({ map: grassTex }));
    ground.position.set(0, 300, 0); ground.receiveShadow = true;
    scene.add(ground);
    // foul line & a far board for scenery
    const line = new T.Mesh(new T.PlaneGeometry(60, 1.2), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 }));
    line.position.set(0, 0, 0.05); scene.add(line);

    buildBoard();
    resize();
    requestAnimationFrame(frame);
    if (v) syncBags(true);
  }

  function buildBoard() {
    const { B } = dims || { B: { W: 24, L: 48, Y0: 324, Y1: 372, ZF: 4, ZB: 12, HOLE_Y: 363, HOLE_R: 3 } };
    const ang = Math.atan2(B.ZB - B.ZF, B.L);
    const len = Math.hypot(B.L, B.ZB - B.ZF);
    const wood = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = '#d8b07a'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(120,80,40,${0.05 + Math.random() * 0.08})`; g.lineWidth = 1 + Math.random() * 2; g.beginPath(); const x = Math.random() * w; g.moveTo(x, 0); g.bezierCurveTo(x + 10, h * 0.3, x - 10, h * 0.6, x + 4, h); g.stroke(); }
      // painted lane stripe and a ring around the hole
      g.fillStyle = 'rgba(25,55,110,0.85)'; g.fillRect(0, h * 0.82, w, h * 0.06);
      g.strokeStyle = 'rgba(25,55,110,0.85)'; g.lineWidth = 10;
      g.beginPath(); g.arc(w / 2, h * (9 / 48), w * (5 / 24), 0, Math.PI * 2); g.stroke();
    });
    // top deck: a 24x48 panel with a real 6" hole, extruded 0.75" thick
    const shape = new T.Shape();
    shape.moveTo(-B.W / 2, 0); shape.lineTo(B.W / 2, 0); shape.lineTo(B.W / 2, len); shape.lineTo(-B.W / 2, len); shape.lineTo(-B.W / 2, 0);
    const hole = new T.Path();
    const hy = ((B.HOLE_Y - B.Y0) / B.L) * len;
    hole.absarc(0, hy, B.HOLE_R, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const deckGeo = new T.ExtrudeGeometry(shape, { depth: 0.75, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, curveSegments: 40 });
    // UVs for the top face: map x,y onto the texture
    const uv = deckGeo.attributes.uv, pos = deckGeo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + B.W / 2) / B.W, pos.getY(i) / len); // canvas top = back of board
    const deck = new T.Mesh(deckGeo, new T.MeshStandardMaterial({ map: wood, roughness: 0.55, metalness: 0 }));
    deck.castShadow = true; deck.receiveShadow = true;
    const deckGroup = new T.Group();
    deckGroup.add(deck);
    deck.position.z = -0.75; // top face at the group's origin plane
    deckGroup.rotation.x = ang;
    deckGroup.position.set(0, B.Y0, B.ZF);
    scene.add(deckGroup);
    // frame: sides, front apron, back
    const frameMat = new T.MeshStandardMaterial({ color: '#b78a52', roughness: 0.7 });
    const sideShape = new T.Shape();
    sideShape.moveTo(B.Y0, 0); sideShape.lineTo(B.Y1, 0); sideShape.lineTo(B.Y1, B.ZB - 0.8); sideShape.lineTo(B.Y0, B.ZF - 0.8); sideShape.lineTo(B.Y0, 0);
    for (const sx of [-1, 1]) {
      const g = new T.ExtrudeGeometry(sideShape, { depth: 0.75, bevelEnabled: false });
      const m = new T.Mesh(g, frameMat);
      m.rotation.set(Math.PI / 2, Math.PI / 2, 0); // shape x->world y, shape y->world z, extrude->world x
      m.position.set(sx > 0 ? B.W / 2 - 0.75 : -B.W / 2, 0, 0);
      m.castShadow = true; m.receiveShadow = true;
      scene.add(m);
    }
    const front = new T.Mesh(new T.BoxGeometry(B.W, 0.75, B.ZF - 0.8), frameMat);
    front.position.set(0, B.Y0 + 0.375, (B.ZF - 0.8) / 2); front.castShadow = true; scene.add(front);
    const back = new T.Mesh(new T.BoxGeometry(B.W, 0.75, B.ZB - 0.8), frameMat);
    back.position.set(0, B.Y1 - 0.375, (B.ZB - 0.8) / 2); back.castShadow = true; scene.add(back);
    // dark inside of the box, seen through the hole
    const inside = new T.Mesh(new T.PlaneGeometry(B.W - 1.6, B.L - 1.6), new T.MeshBasicMaterial({ color: '#120a04' }));
    inside.position.set(0, (B.Y0 + B.Y1) / 2, 0.06); scene.add(inside);
    // a second board 27' away behind the thrower is off camera; add a simple one far beyond for depth
  }

  // ---------- bag mesh: a pillow skinned over the 4x4 particle grid ----------
  const S = 7; // samples per side
  function bagGeometry() {
    const g = new T.BufferGeometry();
    const n = S * S;
    g.setAttribute('position', new T.BufferAttribute(new Float32Array((2 * n) * 3), 3));
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array((2 * n) * 2), 2));
    const idx = [];
    const top = (i, j) => j * S + i, bot = (i, j) => n + j * S + i;
    for (let j = 0; j < S - 1; j++) for (let i = 0; i < S - 1; i++) {
      idx.push(top(i, j), top(i + 1, j), top(i + 1, j + 1), top(i, j), top(i + 1, j + 1), top(i, j + 1));
      idx.push(bot(i, j), bot(i + 1, j + 1), bot(i + 1, j), bot(i, j), bot(i, j + 1), bot(i + 1, j + 1));
    }
    // sew the edges
    const ring = [];
    for (let i = 0; i < S - 1; i++) ring.push([i, 0]);
    for (let j = 0; j < S - 1; j++) ring.push([S - 1, j]);
    for (let i = S - 1; i > 0; i--) ring.push([i, S - 1]);
    for (let j = S - 1; j > 0; j--) ring.push([0, j]);
    for (let k = 0; k < ring.length; k++) {
      const [i0, j0] = ring[k], [i1, j1] = ring[(k + 1) % ring.length];
      idx.push(top(i0, j0), bot(i0, j0), bot(i1, j1), top(i0, j0), bot(i1, j1), top(i1, j1));
    }
    g.setIndex(idx);
    const uv = g.attributes.uv;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { uv.setXY(j * S + i, i / (S - 1), j / (S - 1)); uv.setXY(n + j * S + i, i / (S - 1), j / (S - 1)); }
    return g;
  }
  const bagTex = [0, 1].map((by) => null);
  function bagMaterial(by) {
    if (!bagTex[by]) {
      bagTex[by] = canvasTex(128, 128, (g, w, h) => {
        g.fillStyle = COL[by]; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 1200; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(Math.random() * w, Math.random() * h, 1, 1); }
        g.strokeStyle = 'rgba(255,255,255,0.55)'; g.setLineDash([5, 4]); g.lineWidth = 2; g.strokeRect(9, 9, w - 18, h - 18);
      });
    }
    return new T.MeshStandardMaterial({ map: bagTex[by], roughness: 0.95, side: T.DoubleSide });
  }
  // sample the particle grid at fractional index (a, b) with linear extrapolation at the edges
  function sample(pts, a, b, out) {
    const ia = Math.min(2, Math.max(0, Math.floor(a))), ib = Math.min(2, Math.max(0, Math.floor(b)));
    const fa = a - ia, fb = b - ib;
    for (let c = 0; c < 3; c++) {
      const p00 = pts[(ib * 4 + ia) * 3 + c], p10 = pts[(ib * 4 + ia + 1) * 3 + c];
      const p01 = pts[((ib + 1) * 4 + ia) * 3 + c], p11 = pts[((ib + 1) * 4 + ia + 1) * 3 + c];
      out[c] = p00 * (1 - fa) * (1 - fb) + p10 * fa * (1 - fb) + p01 * (1 - fa) * fb + p11 * fa * fb;
    }
    return out;
  }
  const tmp = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  function updateBagGeometry(geo, pts) {
    const pos = geo.attributes.position.array;
    const n = S * S, H = 0.72;
    for (let j = 0; j < S; j++) {
      for (let i = 0; i < S; i++) {
        const a = -0.45 + (3.9 * i) / (S - 1), b = -0.45 + (3.9 * j) / (S - 1);
        const p = sample(pts, a, b, tmp[0]);
        const pa = sample(pts, a + 0.1, b, tmp[1]), pb = sample(pts, a, b + 0.1, tmp[2]);
        const ux = pa[0] - p[0], uy = pa[1] - p[1], uz = pa[2] - p[2];
        const vx = pb[0] - p[0], vy = pb[1] - p[1], vz = pb[2] - p[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        // pillow: full thickness in the middle, thinner at the seams
        const edge = Math.min(i, j, S - 1 - i, S - 1 - j);
        const h = edge === 0 ? 0.12 : edge === 1 ? H * 0.8 : H;
        const k = (j * S + i) * 3, kb = (n + j * S + i) * 3;
        pos[k] = p[0] + nx * h; pos[k + 1] = p[1] + ny * h; pos[k + 2] = p[2] + nz * h;
        pos[kb] = p[0] - nx * h; pos[kb + 1] = p[1] - ny * h; pos[kb + 2] = p[2] - nz * h;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }
  function bagMesh(id, by) {
    let e = bagMeshes.get(id);
    if (e && e.by === by) return e;
    if (e) { scene.remove(e.mesh); e.mesh.geometry.dispose(); }
    const mesh = new T.Mesh(bagGeometry(), bagMaterial(by));
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    scene.add(mesh);
    e = { mesh, by, pts: new Float32Array(48), from: new Float32Array(48), to: new Float32Array(48) };
    bagMeshes.set(id, e);
    return e;
  }
  function setPts(e, ints) { for (let i = 0; i < 48; i++) e.pts[i] = ints[i] / 10; updateBagGeometry(e.mesh.geometry, e.pts); }

  // Show the bags of the current view (when not replaying a throw)
  function syncBags(force) {
    if (!T || !v) return;
    const ids = new Set(v.bags.map((b) => b.id));
    for (const [id, e] of bagMeshes) if (!ids.has(id)) { scene.remove(e.mesh); e.mesh.geometry.dispose(); bagMeshes.delete(id); }
    if (anim && !force) return;
    for (const b of v.bags) {
      const e = bagMesh(b.id, b.by);
      e.mesh.visible = true;
      setPts(e, b.p);
    }
  }

  // ---------- camera ----------
  const CAMS = {
    thrower: { pos: [0, -40, 64], look: [0, 350, 6], fovFor: (asp) => (asp < 1 ? 15 / Math.max(0.5, asp) * 0.52 : 8.5) },
    board: { pos: [-30, 258, 60], look: [0, 350, 6], fovFor: (asp) => (asp < 1 ? 36 : 26) },
  };
  function camTarget() {
    if (anim && !anim.done) {
      // follow the throw: drift from the thrower's view toward the board view as the bag travels
      const k = Math.min(1, Math.max(0, (anim.frontY - 120) / 200));
      return blendCam(CAMS.thrower, CAMS.board, k * k * (3 - 2 * k));
    }
    if (v && (v.phase === 'flying' || v.phase === 'tally' || v.phase === 'throwing' && anim)) return blendCam(CAMS.thrower, CAMS.board, 1);
    return zoomBoard || isScreen() ? blendCam(CAMS.thrower, CAMS.board, 1) : blendCam(CAMS.thrower, CAMS.board, 0); // (between throws a shared screen shows what's on the board)
  }
  function blendCam(a, b, k) {
    const asp = Math.max(0.3, ui.clientWidth / Math.max(1, ui.clientHeight));
    const lerp = (x, y) => x + (y - x) * k;
    return { pos: a.pos.map((x, i) => lerp(x, b.pos[i])), look: a.look.map((x, i) => lerp(x, b.look[i])), fov: lerp(a.fovFor(asp), b.fovFor(asp)) };
  }

  function resize() {
    const r = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ui.width = Math.max(1, Math.round(r.width * dpr)); ui.height = Math.max(1, Math.round(r.height * dpr));
    if (renderer) { renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); }
  }
  const ro = new ResizeObserver(resize); ro.observe(stage);

  // ---------- replay ----------
  function startReplay(L, prevBags) {
    const start = new Map(prevBags.map((b) => [b.id, b.p]));
    anim = { n: L.n, t0: performance.now(), frames: L.frames, id: L.id, by: L.by, result: L.result, pushed: L.pushed, h: L.h, done: false, frontY: 0, start };
    // prepare meshes at their pre-throw positions; the thrown bag appears at frame 0
    for (const b of prevBags) { const e = bagMesh(b.id, b.by); setPts(e, b.p); }
    const f0 = L.frames[0].find((x) => x[0] === L.id);
    const e = bagMesh(L.id, L.by); setPts(e, f0.slice(1));
    if (isScreen()) { const c = blendCam(CAMS.thrower, CAMS.board, 0); camState.pos = c.pos; camState.look = c.look; camState.fov = c.fov; } // cut to the thrower's end, then follow the bag
    api.sound('tap');
  }
  function stepReplay(now) {
    if (!anim || anim.done) return;
    const fps = dims ? dims.FPS : 30;
    // rAF timestamps can be a hair earlier than when the replay started: never go below frame 0
    const t = Math.max(0, ((now - anim.t0) / 1000) * fps);
    const fi = Math.min(anim.frames.length - 1, Math.floor(t));
    const frac = Math.min(1, t - fi);
    const cur = anim.frames[fi], nxt = anim.frames[Math.min(anim.frames.length - 1, fi + 1)];
    const nxtMap = new Map(nxt.map((x) => [x[0], x]));
    // bags not listed in a frame keep their last known pose
    for (const ent of cur) {
      const e = bagMeshes.get(ent[0]); if (!e) continue;
      const nx = nxtMap.get(ent[0]);
      for (let i = 0; i < 48; i++) {
        const a = ent[i + 1] / 10, b = nx ? nx[i + 1] / 10 : a;
        e.pts[i] = a + (b - a) * frac;
      }
      updateBagGeometry(e.mesh.geometry, e.pts);
      if (ent[0] === anim.id) { let y = 0; for (let i = 0; i < 16; i++) y += e.pts[i * 3 + 1]; anim.frontY = y / 16; }
    }
    if (t >= anim.frames.length) {
      anim.done = true;
      announce();
      syncBags(true);
      render();
    }
  }

  function announce() {
    const r = anim.result, mine = anim.by === api.seat;
    const pushedIn = (anim.pushed || []).filter((p) => p.to === 'hole');
    const knockedOff = (anim.pushed || []).filter((p) => p.from === 'board' && p.to !== 'hole' && p.to !== 'board');
    let big = { hole: 'CORNHOLE! +3', board: 'On the board +1', off: 'Off the board', foul: 'Foul — hit the ground first' }[r] || '';
    let small = '';
    if (r === 'hole' && anim.frames.length < 45) big = 'AIRMAIL! +3';
    if (pushedIn.length) small = pushedIn.map((p) => (p.by === anim.by ? 'Pushed your bag in!' : 'Knocked theirs in (+3 to them)')).join(' · ');
    if (knockedOff.length) small += (small ? ' · ' : '') + knockedOff.map((p) => (p.by === anim.by ? 'Knocked your own off' : 'Knocked theirs off!')).join(' · ');
    if (r === 'board' && !small) {
      // hanging on the lip?
      const e = bagMeshes.get(anim.id), B = dims.B;
      if (e) { let x = 0, y = 0; for (let i = 0; i < 16; i++) { x += e.pts[i * 3]; y += e.pts[i * 3 + 1]; } x /= 16; y /= 16; if (Math.hypot(x, y - B.HOLE_Y) < B.HOLE_R + 2.5) small = 'Hanging on the lip…'; }
    }
    const el = q('chCall');
    el.innerHTML = `${big}${small ? `<small>${api.esc(small)}</small>` : ''}`;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 1800);
    const good = r === 'hole' || pushedIn.some((p) => p.by === anim.by);
    if (good) { api.sound('score'); if (mine) api.vibrate([30, 40, 60]); }
    else if (r === 'board') api.sound('drop');
    else api.sound('splash');
  }

  // ---------- 2D overlay: hand, aim, power ----------
  const myTurn = () => v && v.phase === 'aim' && v.turn === api.seat && (!anim || anim.done);
  const handHome = () => [ui.width / 2, ui.height * 0.72];
  function maxPull() { return Math.max(110, Math.min(220, stage.clientHeight * 0.3)); }
  function pullVec() {
    const dx = drag.x - drag.x0, dy = drag.y - drag.y0, m = maxPull(), len = Math.hypot(dx, dy);
    const k = len > m ? m / len : 1;
    return { dx: dx * k, dy: dy * k };
  }
  function dragToThrow() {
    const { dx, dy } = pullVec();
    return { p: Math.max(0, Math.min(1, dy / maxPull())), aim: Math.max(-dims.AIM_MAX, Math.min(dims.AIM_MAX, -dx / 1400)) };
  }
  function drawUi(now) {
    const W = ui.width, H = ui.height, dpr = W / Math.max(1, stage.clientWidth);
    uctx.clearRect(0, 0, W, H);
    if (!v || v.phase !== 'aim' || (anim && !anim.done) || isScreen()) return;
    const mine = myTurn();
    const s = Math.min(W, H) * 0.1;
    const [hx0, hy0] = handHome();
    let x = hx0, y = hy0;
    if (drag && mine && camera) {
      const { p, aim } = dragToThrow();
      const pull = pullVec();
      x += pull.dx * dpr; y += pull.dy * dpr;
      // aim line from the hand to the board's front edge along the throw direction
      const target = new T.Vector3(Math.tan(aim) * dims.B.Y0, dims.B.Y0 - 6, 0).project(camera);
      const tx = (target.x * 0.5 + 0.5) * W, ty = (-target.y * 0.5 + 0.5) * H;
      // faint guide to the board, then the throw arrow along it: longer and hotter the harder you pull
      uctx.setLineDash([5 * dpr, 7 * dpr]); uctx.strokeStyle = 'rgba(255,255,255,.45)'; uctx.lineWidth = 2 * dpr;
      uctx.beginPath(); uctx.moveTo(hx0, hy0); uctx.lineTo(tx, ty); uctx.stroke(); uctx.setLineDash([]);
      const f = 0.25 + 0.95 * p, ex = hx0 + (tx - hx0) * f, ey = hy0 + (ty - hy0) * f;
      const sx0 = hx0 + (tx - hx0) * 0.06, sy0 = hy0 + (ty - hy0) * 0.06;
      uctx.strokeStyle = powerColor(p); uctx.fillStyle = powerColor(p); uctx.lineWidth = (5 + p * 6) * dpr; uctx.lineCap = 'round';
      uctx.shadowColor = 'rgba(0,0,0,.45)'; uctx.shadowBlur = 6 * dpr;
      uctx.beginPath(); uctx.moveTo(sx0, sy0); uctx.lineTo(ex, ey); uctx.stroke();
      const ang = Math.atan2(ey - sy0, ex - sx0), ah = (16 + p * 10) * dpr;
      uctx.beginPath(); uctx.moveTo(ex + Math.cos(ang) * ah * 0.7, ey + Math.sin(ang) * ah * 0.7);
      uctx.lineTo(ex + Math.cos(ang + 2.4) * ah, ey + Math.sin(ang + 2.4) * ah); uctx.lineTo(ex + Math.cos(ang - 2.4) * ah, ey + Math.sin(ang - 2.4) * ah); uctx.closePath(); uctx.fill();
      uctx.shadowBlur = 0; uctx.lineCap = 'butt';
      ui.dataset.arrow = String(Math.round(Math.hypot(ex - sx0, ey - sy0) / dpr)); // for tests
      // the pull itself, in the power colour (no numbers anywhere)
      uctx.strokeStyle = 'rgba(255,255,255,.35)'; uctx.lineWidth = 2 * dpr; uctx.lineCap = 'round';
      uctx.beginPath(); uctx.moveTo(hx0, hy0); uctx.lineTo(x, y); uctx.stroke(); uctx.lineCap = 'butt';
    }
    if (mine) drawTrajectory(drag ? dragToThrow().p : null);
    const bob = mine && !drag ? Math.sin(now / 300) * 3 * dpr : 0;
    uctx.save(); uctx.translate(x, y + bob); uctx.rotate(-0.12);
    uctx.fillStyle = 'rgba(0,0,0,.3)'; uctx.fillRect(-s / 2 + 4 * dpr, -s / 2 + 6 * dpr, s, s);
    uctx.fillStyle = COL[v.turn]; uctx.strokeStyle = COL_CSS_DARK[v.turn]; uctx.lineWidth = 2 * dpr;
    uctx.beginPath(); uctx.roundRect ? uctx.roundRect(-s / 2, -s / 2, s, s, s * 0.18) : uctx.rect(-s / 2, -s / 2, s, s); uctx.fill(); uctx.stroke();
    uctx.setLineDash([3 * dpr, 3 * dpr]); uctx.strokeStyle = 'rgba(255,255,255,.5)'; uctx.strokeRect(-s * 0.36, -s * 0.36, s * 0.72, s * 0.72); uctx.setLineDash([]);
    uctx.restore();
    if (mine && !drag) {
      uctx.fillStyle = '#fff'; uctx.font = `700 ${13 * dpr}px system-ui`; uctx.textAlign = 'center';
      uctx.shadowColor = 'rgba(0,0,0,.8)'; uctx.shadowBlur = 4 * dpr;
      uctx.fillText('Set the height, then pull back & release', W / 2, hy0 + s * 1.05); uctx.shadowBlur = 0;
    }
  }

  // power colour: soft green -> yellow -> orange -> hot red
  const powerColor = (p, a = 1) => `hsla(${Math.round(125 - Math.max(0, Math.min(1, p)) * 125)}, 90%, ${52 + Math.max(0, Math.min(1, p)) * 6}%, ${a})`;

  // Side view of the lane, to scale: the thrower on the left, the board on the right, and the first part of
  // the throw's real flight path (same physics as the host, without the random wobble). The arc's angle is
  // the height; it reaches further and turns from green to red as you pull harder. It deliberately stops
  // short of the board: you still have to judge the landing.
  const trajCv = q('chTrajCv'), tctx = trajCv.getContext('2d');
  function drawTrajectory(pNow) {
    if (!dims || !dims.SPEED) return;
    const r = trajCv.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (trajCv.width !== W || trajCv.height !== H) { trajCv.width = W; trajCv.height = H; }
    const B = dims.B, REL = dims.RELEASE, Gr = dims.G || 386.09;
    const pad = 6 * dpr, Ymax = B.Y1 + 24, Zmax = 170;
    const kx = (W - pad * 2) / Ymax, kz = (H - pad * 2) / Zmax; // heights are stretched so the arc's shape is easy to read
    const X = (y) => pad + y * kx, Z = (z) => H - pad - z * kz;
    // sky + ground
    const sky = tctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#173455'); sky.addColorStop(1, '#2b5c86');
    tctx.fillStyle = sky; tctx.fillRect(0, 0, W, H);
    tctx.fillStyle = '#3f7d3a'; tctx.fillRect(0, Z(0), W, H - Z(0));
    // foul line + thrower (a hand at release height)
    tctx.strokeStyle = 'rgba(255,255,255,.5)'; tctx.lineWidth = 1 * dpr; tctx.beginPath(); tctx.moveTo(X(0), Z(0)); tctx.lineTo(X(0), Z(0) + 4 * dpr); tctx.stroke();
    tctx.strokeStyle = '#e8eef5'; tctx.lineWidth = 2 * dpr; tctx.lineCap = 'round';
    tctx.beginPath(); tctx.moveTo(X(-2), Z(0)); tctx.lineTo(X(0), Z(REL.z * 0.55)); tctx.lineTo(X(REL.y), Z(REL.z)); tctx.stroke();
    tctx.fillStyle = v ? COL[v.turn] : '#fff'; tctx.beginPath(); tctx.arc(X(REL.y), Z(REL.z), 3.5 * dpr, 0, Math.PI * 2); tctx.fill();
    // the board: sloped top with the hole marked
    tctx.fillStyle = '#c8a46a'; tctx.beginPath(); tctx.moveTo(X(B.Y0), Z(0)); tctx.lineTo(X(B.Y0), Z(B.ZF)); tctx.lineTo(X(B.Y1), Z(B.ZB)); tctx.lineTo(X(B.Y1), Z(0)); tctx.closePath(); tctx.fill();
    const zs = (y) => B.ZF + ((y - B.Y0) / B.L) * (B.ZB - B.ZF);
    tctx.strokeStyle = '#111'; tctx.lineWidth = 2.5 * dpr; tctx.beginPath();
    tctx.moveTo(X(B.HOLE_Y - B.HOLE_R), Z(zs(B.HOLE_Y - B.HOLE_R))); tctx.lineTo(X(B.HOLE_Y + B.HOLE_R), Z(zs(B.HOLE_Y + B.HOLE_R))); tctx.stroke();
    tctx.lineCap = 'butt';
    // the arc
    const live = pNow != null;
    const p = live ? pNow : lastP;
    const th = dims.HEIGHT.MIN + height * (dims.HEIGHT.MAX - dims.HEIGHT.MIN);
    const sp = dims.SPEED.MIN + Math.max(0, Math.min(1, p)) * (dims.SPEED.MAX - dims.SPEED.MIN);
    const vh = sp * Math.cos(th), vz = sp * Math.sin(th);
    const TW = 0.42; // seconds of flight shown
    const pts = [];
    for (let t = 0; t <= TW + 1e-9; t += TW / 40) {
      const y = REL.y + vh * t, z = REL.z + vz * t - 0.5 * Gr * t * t;
      if (z < 0) break;
      pts.push([X(y), Math.max(pad * 0.5, Z(z))]);
    }
    if (pts.length < 2) return;
    const col = live ? powerColor(p) : 'rgba(255,255,255,.55)';
    tctx.strokeStyle = col; tctx.lineWidth = (live ? 3 + p * 3 : 2.5) * dpr; tctx.lineJoin = 'round'; tctx.lineCap = 'round';
    if (!live) tctx.setLineDash([5 * dpr, 4 * dpr]);
    tctx.beginPath(); pts.forEach(([x, y], i) => (i ? tctx.lineTo(x, y) : tctx.moveTo(x, y))); tctx.stroke();
    tctx.setLineDash([]);
    // arrowhead along the last segment
    const [x1, y1] = pts[pts.length - 1], [x0, y0] = pts[pts.length - 2];
    const ang = Math.atan2(y1 - y0, x1 - x0), ah = (live ? 9 + p * 5 : 8) * dpr;
    tctx.fillStyle = col; tctx.beginPath();
    tctx.moveTo(x1 + Math.cos(ang) * ah * 0.6, y1 + Math.sin(ang) * ah * 0.6);
    tctx.lineTo(x1 + Math.cos(ang + 2.5) * ah, y1 + Math.sin(ang + 2.5) * ah);
    tctx.lineTo(x1 + Math.cos(ang - 2.5) * ah, y1 + Math.sin(ang - 2.5) * ah);
    tctx.closePath(); tctx.fill();
    trajCv.dataset.len = String(Math.round(Math.hypot(x1 - pts[0][0], y1 - pts[0][1]) / dpr)); // for tests
    trajCv.dataset.color = col;
  }

  stage.addEventListener('pointerdown', (e) => {
    // on a slow phone the last throw's replay can still be running when it's already your turn:
    // touching the screen skips straight to the end so you can throw
    if (v && v.phase === 'aim' && v.turn === api.seat && anim && !anim.done) {
      anim.done = true; anim = null; syncBags(true); render();
    }
    if (!myTurn() || !dims) return;
    const r = stage.getBoundingClientRect();
    drag = { x0: e.clientX - r.left, y0: e.clientY - r.top, x: e.clientX - r.left, y: e.clientY - r.top };
    try { stage.setPointerCapture(e.pointerId); } catch {}
    if (zoomBoard) { zoomBoard = false; q('chCam').textContent = '🔍 Board'; }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const r = stage.getBoundingClientRect();
    drag.x = e.clientX - r.left; drag.y = e.clientY - r.top;
  });
  stage.addEventListener('pointerup', () => {
    if (!drag) return;
    const t = dragToThrow();
    drag = null;
    if (!myTurn()) return;
    if (t.p < 0.08) { api.toast('Pull further back to throw'); return; }
    lastP = t.p;
    api.send({ a: 'throw', p: Math.round(t.p * 1000) / 1000, aim: Math.round(t.aim * 10000) / 10000, h: Math.round(height * 1000) / 1000 });
  });
  stage.addEventListener('pointercancel', () => { drag = null; });

  // ---------- main loop ----------
  let lastNow = 0;
  function frame(now) {
    if (!alive) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.25, lastNow ? (now - lastNow) / 1000 : 0.016);
    lastNow = now;
    stepReplay(now);
    const c = camTarget();
    if (!camState.pos) { camState.pos = c.pos.slice(); camState.look = c.look.slice(); camState.fov = c.fov; }
    // time-based easing so the camera moves at the same speed on fast and slow phones
    const k = 1 - Math.exp(-dt * (anim && !anim.done ? 7 : 3.5));
    for (let i = 0; i < 3; i++) { camState.pos[i] += (c.pos[i] - camState.pos[i]) * k; camState.look[i] += (c.look[i] - camState.look[i]) * k; }
    camState.fov += (c.fov - camState.fov) * k;
    camera.position.set(...camState.pos);
    camera.lookAt(...camState.look);
    if (Math.abs(camera.fov - camState.fov) > 0.01) { camera.fov = camState.fov; camera.updateProjectionMatrix(); }
    renderer.render(scene, camera);
    drawUi(now);
  }

  // ---------- HUD / overlays ----------
  function render() {
    cover(isScreen() && waiting());
    if (!v) return;
    const me = api.seat;
    const nm = (s) => api.esc(api.nameOfSeat(s)) + (s === me ? ' (you)' : '');
    q('chNL').innerHTML = nm(0); q('chNR').innerHTML = nm(1);
    q('chSL').textContent = v.score[0]; q('chSR').textContent = v.score[1];
    q('chSL').style.color = COL[0]; q('chSR').style.color = COL[1];
    const pips = (s) => Array.from({ length: v.bagsPer }, (_, i) => `<i style="background:${i < v.bagsPer - v.thrown[s] ? COL[s] : 'rgba(255,255,255,.12)'}"></i>`).join('');
    q('chBL').innerHTML = pips(0); q('chBR').innerHTML = pips(1);
    q('chL').classList.toggle('turn', v.phase === 'aim' && v.turn === 0);
    q('chR').classList.toggle('turn', v.phase === 'aim' && v.turn === 1);
    q('chMid').innerHTML = v.rounds ? (v.inning > v.rounds ? `Extra round<br>level after ${v.rounds}` : `Round ${v.inning}<br>of ${v.rounds}`) : `Round ${v.inning}<br>to ${v.win}`;
    const replaying = anim && !anim.done;
    q('chCtl').style.display = myTurn() ? '' : 'none';
    q('chCam').style.display = v.phase === 'aim' && !replaying ? '' : 'none';
    const live = v.live.pts;
    const liveTxt = `<small>This round: ${api.esc(api.nameOfSeat(0))} ${live[0]} · ${api.esc(api.nameOfSeat(1))} ${live[1]}</small>`;
    const st = q('chSt');
    if (v.phase === 'aim' && !replaying) {
      const left = v.bagsPer - v.thrown[v.turn];
      st.innerHTML = (v.turn === me ? `Your throw — ${left} bag${left === 1 ? '' : 's'} left` : `${api.esc(api.nameOfSeat(v.turn))} is throwing…`) + liveTxt;
    } else if (v.phase === 'throwing') st.innerHTML = 'Throwing…';
    else if (v.phase === 'flying' || replaying) st.innerHTML = liveTxt;
    else st.innerHTML = '';

    if (v.phase === 'tally' && v.tally && !tallyEl && !replaying) {
      const t = v.tally;
      tallyEl = document.createElement('div');
      tallyEl.className = 'ch-tally';
      const row = (s) => `<div class="row"><span style="color:${COL[s]};font-weight:700">${api.esc(api.nameOfSeat(s))}</span><span>${t.holes[s]}×3 + ${t.board[s]}×1 = <b>${t.pts[s]}</b></span></div>`;
      tallyEl.innerHTML = `<h3>${t.to < 0 ? 'Wash — no points' : `${api.esc(api.nameOfSeat(t.to))} +${t.gain}`}</h3>${row(0)}${row(1)}
        <div class="row" style="color:var(--muted);justify-content:center">Points cancel: only the difference counts</div>`;
      stage.append(tallyEl);
      api.sound(t.to === me ? 'score' : 'tap');
    } else if (v.phase !== 'tally' && tallyEl) { tallyEl.remove(); tallyEl = null; }

    if (v.phase === 'over' && !overEl) {
      if (tallyEl) { tallyEl.remove(); tallyEl = null; }
      const won = v.winner === me;
      overEl = document.createElement('div');
      overEl.className = 'g-over';
      overEl.innerHTML = `<div class="box"><h2>${me < 0 ? `🏆 ${api.esc(api.nameOfSeat(v.winner))} wins` : won ? 'You win! 🏆' : 'You lose'}</h2>
        <p>${v.score[0]} – ${v.score[1]} after ${v.inning} round${v.inning === 1 ? '' : 's'}</p>
        <div data-chset></div><div class="g-again"></div></div>`;
      stage.append(overEl);
      api.sound(won || me < 0 ? 'win' : 'lose');
    } else if (v.phase !== 'over' && overEl) { overEl.remove(); overEl = null; }
    // the host can change the game length for the rematch
    const slot = overEl && overEl.querySelector('[data-chset]');
    for (const [el, h] of [[slot, api.settingsHtml()], [overEl && overEl.querySelector('.g-again'), api.againHtml() + lobby.strip()]]) if (el && el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
  }

  // test hook (read-only)
  root.__ch = () => ({ ready: !!renderer, anim: anim && { n: anim.n, done: anim.done }, bags: bagMeshes.size });

  return {
    update(nv, prev) {
      const first = !dims;
      if (nv.dims) dims = nv.dims;
      const prevBags = prev ? prev.bags : [];
      v = nv;
      if (v.last && v.last.frames && v.phase === 'flying' && (!anim || anim.n !== v.last.n) && T) startReplay(v.last, prevBags);
      if (!anim || anim.done) syncBags();
      if (v.phase === 'aim' && anim && anim.done) anim = null;
      if (prev && prev.phase !== 'aim' && v.phase === 'aim' && v.turn === api.seat) api.vibrate(25);
      if (first && T && scene) syncBags(true);
      render();
    },
    room() { resize(); render(); },
    ownLobby: () => isScreen() && waiting(),
    destroy() { alive = false; lobby.destroy(); ro.disconnect(); if (renderer) renderer.dispose(); },
  };
});
