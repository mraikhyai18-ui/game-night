'use strict';
// 3D Cornhole client. Units are inches; x = left/right, y = down the lane, z = up (three.js uses
// z-up here via camera.up). The host simulates every throw; we replay its recorded frames.
// The arena around it (board, bags, lights, crowd) is drawn by cornhole-arena.js.
GN.register('cornhole', (root, api) => {
  const COL = ['#e63946', '#2f80ed'];
  const COL_CSS_DARK = ['#a3202b', '#1d5bb3'];
  root.innerHTML = `
    <style>
      .ch { position:absolute; inset:0; display:flex; flex-direction:column; font-family:Fredoka, system-ui; }
      /* the score bar */
      .ch-hud { display:flex; align-items:center; gap:10px; padding:7px 12px 9px; background:var(--panel); border-bottom:2.5px solid var(--ink); flex:none; }
      .ch-pl { flex:1; display:flex; align-items:center; gap:10px; min-width:0; } .ch-pl.r { justify-content:flex-end; text-align:right; } .ch-pl > div { min-width:0; }
      .ch-pl b { flex:none; min-width:42px; height:42px; padding:0 5px; display:grid; place-items:center; background:var(--c); color:#fff; border:2.5px solid var(--ink); border-radius:13px; box-shadow:0 3px 0 var(--ink);
        font-size:25px; font-weight:700; line-height:1; font-variant-numeric:tabular-nums; text-shadow:0 2px 0 rgba(8,5,26,.45); position:relative; }
      .ch-pl.me b::after { content:'YOU'; position:absolute; left:50%; bottom:-8px; transform:translateX(-50%); padding:0 5px; background:#ffd23f; color:#1a1030; border:2px solid var(--ink); border-radius:7px; font-size:10px; line-height:12px; letter-spacing:.02em; text-shadow:none; }
      .ch-nm { font-size:14px; font-weight:700; color:var(--muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; text-align:left; } .ch-pl.r .ch-nm { text-align:right; } .ch-pl.turn .ch-nm { color:#ffd23f; }
      .ch-bags { display:flex; gap:4px; margin-top:3px; } .ch-pl.r .ch-bags { justify-content:flex-end; }
      .ch-bags i { width:15px; height:15px; border-radius:30%; display:block; position:relative; box-shadow:0 0 0 2px var(--ink); background:linear-gradient(rgba(255,255,255,.34), rgba(0,0,0,.2)), var(--c); }
      .ch-bags i::after { content:''; position:absolute; inset:20%; border:1px dashed rgba(255,255,255,.75); border-radius:15%; } .ch-bags i.out { background:rgba(255,255,255,.1); } .ch-bags i.out::after { display:none; }
      .ch-mid { font-size:11px; color:var(--muted); text-align:center; line-height:1.2; }
      .ch-stage { position:relative; flex:1; min-height:0; touch-action:none; background:#1b1040; }
      .ch-stage canvas { position:absolute; inset:0; width:100%; height:100%; display:block; }
      .ch-load { position:absolute; inset:0; display:grid; place-items:center; background:#1b1040; color:#fff; font-size:17px; font-weight:700; z-index:3; padding:20px; text-align:center; }
      /* whose throw it is, and the points on the board */
      .ch-status { position:absolute; left:0; right:0; top:10px; z-index:1; text-align:center; font-weight:700; font-size:18px; line-height:1.2; pointer-events:none; padding:0 12px; color:#fff; --o:#150c34; text-shadow:.08em 0 0 var(--o), -.08em 0 0 var(--o), 0 .08em 0 var(--o), 0 -.08em 0 var(--o), .057em .057em 0 var(--o), -.057em .057em 0 var(--o), .057em -.057em 0 var(--o), -.057em -.057em 0 var(--o), 0 .16em 0 var(--o), 0 0 .7em rgba(8,5,26,.7); }
      .ch-status::before { content:''; position:absolute; inset:-10px 0 auto; height:120px; z-index:-1; background:linear-gradient(rgba(20,12,44,.5), rgba(20,12,44,0)); }
      .ch-live { display:flex; align-items:center; justify-content:center; gap:.5em; width:fit-content; margin:5px auto 0; background:rgba(20,12,44,.6); border-radius:.9em; padding:.22em .3em; font-size:13px; text-shadow:none; }
      .ch-live i { min-width:1.95em; height:1.95em; padding:0 .4em; display:inline-grid; place-items:center; border-radius:.55em; background:var(--c); border:2px solid var(--ink); font-style:normal; font-weight:700; } .ch-live i span { font-size:1.16em; line-height:1; }
      /* big words, with an outline made of shadows: it works in every browser */
      .ch-call, .ch-pop { --o:#08051a; font-weight:700; line-height:1; text-shadow:.07em 0 0 var(--o), -.07em 0 0 var(--o), 0 .07em 0 var(--o), 0 -.07em 0 var(--o), .05em .05em 0 var(--o), -.05em .05em 0 var(--o), .05em -.05em 0 var(--o), -.05em -.05em 0 var(--o), .066em .027em 0 var(--o), -.066em .027em 0 var(--o), .066em -.027em 0 var(--o), -.066em -.027em 0 var(--o), .05em .13em 0 var(--o), -.05em .13em 0 var(--o), 0 .17em 0 var(--o); }
      .ch-call { position:absolute; left:10px; right:10px; top:calc(var(--sh, 600px) * .175); z-index:5; transform:translateY(-50%); font-size:clamp(27px, calc(var(--sh, 600px) * .066), 40px); color:#ffd23f; pointer-events:none; opacity:0; transition:opacity .25s, transform .25s; text-align:center; text-wrap:balance; }
      .ch-call small { display:block; margin-top:.35em; font-size:max(16px, .46em); font-weight:700; color:#fff; } .ch-call.show { opacity:1; transform:translateY(-60%); }
      .ch-pop { position:absolute; z-index:6; transform:translate(-50%,-50%); font-size:clamp(32px, calc(var(--sh, 600px) * .075), 46px); color:#fff; pointer-events:none; animation:chpop 1.45s cubic-bezier(.2,1.4,.4,1) both; }
      .ch-pop::before { content:''; position:absolute; inset:-.2em -.34em -.16em; z-index:-1; background:var(--c); border:.065em solid var(--o); border-radius:.4em; box-shadow:0 .11em 0 var(--o); }
      @keyframes chpop { 0% { transform:translate(-50%,-20%) scale(.2) rotate(-18deg); opacity:0; } 22% { transform:translate(-50%,-62%) scale(1.1) rotate(-6deg); opacity:1; } 78% { transform:translate(-50%,-78%) scale(1) rotate(-6deg); opacity:1; } 100% { transform:translate(-50%,-100%) scale(.9) rotate(-6deg); opacity:0; } }
      /* the aiming box: a side view of the lane and a height slider, see-through. No numbers: the arc's shape is the height, its
         length and colour (green -> yellow -> red) are the power. resize() gives it the height that keeps it clear of the board */
      .ch-ctl { position:absolute; left:10px; right:10px; top:78px; z-index:4; max-width:520px; margin:0 auto; pointer-events:none; } .ch-ctl > * { pointer-events:auto; }
      .ch-traj { display:flex; gap:6px; padding:6px; width:100%; background:linear-gradient(rgba(20,12,44,.62), rgba(20,12,44,.55)); border:2px solid rgba(255,255,255,.34); border-radius:18px; box-shadow:0 6px 18px rgba(8,5,26,.28); }
      .ch-stage .ch-traj canvas { position:static; inset:auto; flex:1; min-width:0; width:auto; height:var(--box, 118px); display:block; } /* not the full-stage canvas rule */
      .ch-hs { flex:none; width:40px; display:flex; flex-direction:column; align-items:center; gap:2px; color:#fff; font-size:11px; font-weight:700; letter-spacing:.04em; text-transform:uppercase; text-shadow:0 1px 3px #08051a; touch-action:none; cursor:ns-resize; user-select:none; }
      .ch-hs .tk { position:relative; flex:1; width:12px; border-radius:6px; background:rgba(255,255,255,.38); margin:2px 0; }
      .ch-hs .tk i { position:absolute; left:50%; width:32px; height:24px; margin-left:-16px; margin-top:-12px; border-radius:9px; background:#ffd23f; border:2px solid var(--ink); box-shadow:0 3px 0 var(--ink); display:grid; place-items:center; font-style:normal; color:#0d1b2a; font-size:13px; text-shadow:none; }
      .ch-tight .ch-ctl { top:70px; } .ch-tight .ch-traj { padding:4px 6px; } .ch-tight .ch-hs { padding:8px 0; } .ch-tight .ch-hs span { display:none; }
      .ch-side .ch-ctl { top:52px; right:auto; width:min(36%, 330px); margin:0; }
      .ch-cam { position:absolute; right:10px; top:34px; z-index:4; border:2.5px solid var(--ink); background:rgba(27,21,51,.72); color:#fff; border-radius:13px; box-shadow:0 3px 0 var(--ink), var(--rim); padding:7px 9px; font-size:13px; font-weight:700; } .ch-side .ch-cam { top:10px; }
      .ch-tiny .ch-status { text-align:left; font-size:17px; } .ch-tiny .ch-live { margin-left:0; } .ch-tiny.ch-aim .ch-live { display:none; } .ch-tiny .ch-cam { top:4px; padding:5px 8px; } .ch-tiny .ch-ctl { top:42px; }
      .ch-tally { position:absolute; left:50%; top:44%; transform:translate(-50%,-50%); background:rgba(44,36,82,.94); border:2.5px solid var(--ink); box-shadow:0 6px 0 var(--ink), var(--rim);
        border-radius:20px; padding:15px 18px 14px; text-align:center; width:max-content; max-width:calc(100% - 24px); pointer-events:none; z-index:5; font-size:15px; }
      .ch-tally h3 { margin:0 0 11px; font-size:1.55em; line-height:1.1; overflow-wrap:anywhere; }
      .ch-tally .row { display:flex; align-items:center; gap:.65em; margin-top:.5em; text-align:left; } .ch-tally .row i { flex:none; min-width:2.1em; height:2.1em; padding:0 .3em; display:grid; place-items:center; background:var(--c); border:2.5px solid var(--ink); border-radius:.65em; box-shadow:0 .16em 0 var(--ink); font-style:normal; font-weight:700; } .ch-tally .row i span { font-size:1.25em; line-height:1; }
      .ch-tally .row b { flex:1; min-width:0; text-align:left; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .ch-tally .row em { flex:none; font-style:normal; color:var(--muted); font-variant-numeric:tabular-nums; }
      .ch-tally p { margin:12px 0 0; font-size:.86em; color:var(--muted); }
      .ch-stage .g-over { background:radial-gradient(75% 60% at 50% 50%, rgba(12,6,38,.72), rgba(12,6,38,.4)); } /* light enough to see the confetti */
      /* the shared screen: everything big enough to read from the sofa */
      body.tv .ch-hud { gap:2vw; padding:1vh 2vw 1.4vh; } body.tv .ch-pl { gap:1.4vw; } body.tv .ch-pl b { min-width:var(--t); height:var(--t); --t:clamp(42px, min(9.4vh, 11vw), 120px); font-size:clamp(25px, min(6.3vh, 7.4vw), 82px); border-radius:clamp(13px, 2.2vh, 28px); }
      body.tv .ch-nm { font-size:clamp(15px, min(3.6vh, 4.3vw), 46px); line-height:1.15; color:#fff; font-weight:700; } body.tv .ch-pl.turn .ch-nm { color:#ffd23f; } body.tv .ch-bags { gap:max(4px, .8vh); margin-top:.5vh; } body.tv .ch-bags i { width:clamp(14px, min(2.7vh, 3.6vw), 34px); height:clamp(14px, min(2.7vh, 3.6vw), 34px); } body.tv .ch-mid { font-size:clamp(11px, min(2.3vh, 3.2vw), 28px); }
      body.tv .ch-status { top:2vh; font-size:clamp(18px, min(4.4vh, 5.6vw), 54px); } body.tv .ch-status::before { inset:-2vh 0 auto; height:22vh; } body.tv .ch-live { font-size:clamp(13px, min(2.9vh, 3.8vw), 36px); margin-top:1vh; }
      body.tv .ch-side .ch-status { top:auto; bottom:2.2vh; display:flex; align-items:center; justify-content:center; gap:1.6vw; } body.tv .ch-side .ch-status::before { inset:auto 0 -2.2vh; height:16vh; background:linear-gradient(rgba(20,12,44,0), rgba(20,12,44,.62)); } body.tv .ch-side .ch-live { margin:0; } /* (at the top it would hide the LED boards) */
      body.tv .ch-call { font-size:clamp(34px, 9vh, 110px); } body.tv .ch-call small { font-size:.42em; } body.tv .ch-pop { font-size:clamp(36px, 8.4vh, 104px); } body.tv .ch-cam { display:none !important; }
      body.tv .ch-tally { padding:3vh 2.6vw; font-size:clamp(16px, 3.3vh, 42px); border-radius:clamp(20px, 3.4vh, 42px); } body.tv .ch-tally h3 { margin-bottom:2vh; } body.tv .ch-tally p { margin-top:2.2vh; }
    </style>
    <div class="ch">
      <div class="ch-hud">
        <div class="ch-pl" id="chL" style="--c:${COL[0]}"><b id="chSL">0</b><div><div class="ch-nm" id="chNL" dir="auto"></div><div class="ch-bags" id="chBL"></div></div></div>
        <div class="ch-mid" id="chMid">to 21</div>
        <div class="ch-pl r" id="chR" style="--c:${COL[1]}"><div><div class="ch-nm" id="chNR" dir="auto"></div><div class="ch-bags" id="chBR"></div></div><b id="chSR">0</b></div>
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
    theme: { ink: '#1b1040', shadow: '#0c0626', accent: '#e0246f', soft: '#dcd2ff', mute: '#5a4a92', logo2: '#ffd23f', faint: '#8a79c2', bg: 'radial-gradient(70% 55% at 50% 0, rgba(178,139,255,.5), transparent), radial-gradient(45% 60% at 0 100%, rgba(255,79,139,.34), transparent), radial-gradient(45% 60% at 100% 100%, rgba(56,182,255,.3), transparent), linear-gradient(#35219a, #170c3a)' } });
  const cover = lobby.cover(root);
  const stage = q('chStage'), cv3 = q('ch3d'), ui = q('chUi'), uctx = ui.getContext('2d');
  let v = null, alive = true, T = null, dims = null;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // throw height 0 (flat, skids) .. 1 (high, drops and sticks); remembered on this phone
  let height = 0.45, lastP = 0.35;
  try { const hv = parseFloat(localStorage.getItem('gn-ch-h')); if (Number.isFinite(hv)) height = Math.max(0, Math.min(1, hv)); } catch {}
  let zoomBoard = false;
  let wide = false;      // the stage is a good deal wider than it's high: resize() says so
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
    // drag the handle up for a higher throw, or touch the slider anywhere. On a short phone the slider is short, so there the
    // finger moves further than the handle: 82 points from low to high at least, or the height would be hard to set
    const hs = q('chHs'), tk = q('chTk');
    let on = null; // where the finger went down, and the height at that moment
    hs.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); try { hs.setPointerCapture(e.pointerId); } catch {}
      const r = tk.getBoundingClientRect(), at = 1 - (e.clientY - r.top) / Math.max(1, r.height);
      if (Math.abs(at - height) * r.height > 15) setHeight(at); // not on the handle: it comes to the finger
      on = { y: e.clientY, h: height, reach: Math.max(82, r.height) };
    });
    hs.addEventListener('pointermove', (e) => { if (on) { e.stopPropagation(); setHeight(on.h - (e.clientY - on.y) / on.reach); } });
    const end = (e) => { if (on) { e.stopPropagation(); on = null; api.sound('tap'); } };
    hs.addEventListener('pointerup', end); hs.addEventListener('pointercancel', end);
    hs.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setHeight(height + (e.key === 'ArrowUp' ? 0.05 : -0.05)); } });
    q('chTraj').addEventListener('pointerdown', (e) => e.stopPropagation());
  }
  setHeight(height);
  q('chCam').addEventListener('pointerdown', (e) => e.stopPropagation());
  const look = (board) => { zoomBoard = board; q('chCam').textContent = board ? '🎯 Thrower' : '🔍 Board'; wake(); render(); }; // at the board, without the hand and the aiming box in the way
  q('chCam').addEventListener('click', () => look(!zoomBoard));

  // ---------- 3D scene: the arena, and a camera in it ----------
  let renderer, scene, camera, arena;
  const camState = { pos: null, look: null };
  Promise.all([import('/vendor/three.module.min.js'), import('/games/cornhole-arena.js')]).then(([three, made]) => { if (!alive) return; T = three; try { build(made); } catch (e) { T = null; throw e; } }).catch((e) => {
    const l = q('chLoad'); if (!l) throw e;
    l.textContent = 'Could not load 3D: ' + e.message;
  });

  function build({ default: makeArena, LOOK }) {
    renderer = new T.WebGLRenderer({ canvas: cv3, antialias: true });
    renderer.setPixelRatio(sharpness());
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false; // only when a bag has moved, and now
    renderer.shadowMap.needsUpdate = true;
    cv3.addEventListener('webglcontextrestored', () => { renderer.shadowMap.needsUpdate = true; }); // (a phone can take the graphics away while it's locked)
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.toneMappingExposure = LOOK.exposure;
    scene = new T.Scene();
    scene.background = new T.Color(LOOK.background);
    camera = new T.PerspectiveCamera(16, 1, 5, 6000);
    camera.up.set(0, 0, 1);
    arena = makeArena(T, board(), { calm });
    scene.add(arena.group);
    led();
    resize();
    requestAnimationFrame(frame);
    if (v) syncBags(true);
  }
  const board = () => (dims ? dims.B : { W: 24, L: 48, Y0: 324, Y1: 372, ZF: 4, ZB: 12, HOLE_Y: 363, HOLE_R: 3 });
  const deckAt = (y) => { const B = board(); return B.ZF + ((y - B.Y0) / B.L) * (B.ZB - B.ZF); }; // how high the top of the board is there

  // what the LED boards say: the names and the score, and for a moment what has just happened
  let shout = null;
  function led() {
    if (!arena) return;
    const twice = (a, b) => [a, b, a, b], nm = (s) => api.nameOfSeat(s).toUpperCase();
    if (waiting()) arena.say(twice(['CORNHOLE', 'gold'], ['GAME NIGHT', 'white']));
    else if (v.phase === 'over') arena.say(twice([`${nm(v.winner)} WINS!`, v.winner], [`${v.score[0]} – ${v.score[1]}`, 'gold']));
    else if (shout) arena.say(twice([shout.text, 'gold'], [`${nm(shout.by)} +3`, shout.by]));
    else if (v.phase === 'tally' && v.tally) arena.say(twice(v.tally.to < 0 ? ['WASH', 'white'] : [`${nm(v.tally.to)} +${v.tally.gain}`, v.tally.to], [`ROUND ${v.tally.inning}`, 'gold']));
    else arena.say([[`${nm(0)}  ${v.score[0]}`, 0], ['GAME NIGHT', 'gold'], [`${nm(1)}  ${v.score[1]}`, 1], ['CORNHOLE', 'white']]);
  }

  // ---------- bag mesh: a pillow skinned over the 4x4 particle grid ----------
  const S = 11; // samples per side
  // where on the particle grid each sample is, and how thick the bag is there: full in the middle, thin at the seams, with soft corners
  const PILLOW = Array.from({ length: S * S }, (_, k) => {
    const u = (2 * (k % S)) / (S - 1) - 1, w = (2 * Math.floor(k / S)) / (S - 1) - 1, c = 1 - 0.1 * u * u * w * w;
    return [1.5 + 1.95 * u * c * (1 - 0.035 * (1 - w * w)), 1.5 + 1.95 * w * c * (1 - 0.035 * (1 - u * u)), 0.1 + 0.7 * Math.sqrt(Math.max(0, (1 - u ** 6) * (1 - w ** 6)))];
  });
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
    const n = S * S;
    for (let j = 0; j < S; j++) {
      for (let i = 0; i < S; i++) {
        const [a, b, h] = PILLOW[j * S + i];
        const p = sample(pts, a, b, tmp[0]);
        const pa = sample(pts, a + 0.1, b, tmp[1]), pb = sample(pts, a, b + 0.1, tmp[2]);
        const ux = pa[0] - p[0], uy = pa[1] - p[1], uz = pa[2] - p[2];
        const vx = pb[0] - p[0], vy = pb[1] - p[1], vz = pb[2] - p[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const k = (j * S + i) * 3, kb = (n + j * S + i) * 3;
        pos[k] = p[0] + nx * h; pos[k + 1] = p[1] + ny * h; pos[k + 2] = p[2] + nz * h;
        pos[kb] = p[0] - nx * h; pos[kb + 1] = p[1] - ny * h; pos[kb + 2] = p[2] - nz * h;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    renderer.shadowMap.needsUpdate = true;
  }
  function bagMesh(id, by) {
    let e = bagMeshes.get(id);
    if (e && e.by === by) return e;
    if (e) { scene.remove(e.mesh); e.mesh.geometry.dispose(); }
    const mesh = new T.Mesh(bagGeometry(), arena.bag(by));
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
    for (const [id, e] of bagMeshes) if (!ids.has(id)) { scene.remove(e.mesh); e.mesh.geometry.dispose(); bagMeshes.delete(id); renderer.shadowMap.needsUpdate = true; }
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
    tv: { pos: [-27, 228, 60.4], look: [0, 350, 9.6], fovFor: () => 25.5 }, // a wide shared screen, between throws: the board and the LED boards behind it
  };
  function camTarget() {
    if (anim && !anim.done) {
      // follow the throw: drift from the thrower's view toward the board view as the bag travels
      const k = Math.min(1, Math.max(0, (anim.frontY - 120) / 200));
      return blendCam(CAMS.thrower, CAMS.board, k * k * (3 - 2 * k));
    }
    if (v && (v.phase === 'flying' || v.phase === 'tally' || v.phase === 'throwing' && anim)) return blendCam(CAMS.thrower, CAMS.board, 1);
    if (isScreen() && wide) return blendCam(CAMS.tv, CAMS.tv, 0);
    if (isScreen()) return blendCam(CAMS.thrower, CAMS.board, 1); // (between throws a shared screen shows what's on the board)
    return blendCam(CAMS.thrower, CAMS.board, zoomBoard ? 1 : 0);
  }
  function blendCam(a, b, k) {
    const asp = Math.max(0.3, ui.clientWidth / Math.max(1, ui.clientHeight));
    const lerp = (x, y) => x + (y - x) * k;
    return { pos: a.pos.map((x, i) => lerp(x, b.pos[i])), look: a.look.map((x, i) => lerp(x, b.look[i])), fov: lerp(a.fovFor(asp), b.fovFor(asp)) };
  }

  // how far down the stage the back edge of the board is in the thrower's view (0 = top, 1 = bottom)
  function boardTop(asp) {
    const { pos: [, cy, cz], look: [, ly, lz], fovFor } = CAMS.thrower, B = board(), d = Math.hypot(ly - cy, lz - cz), fy = (ly - cy) / d, fz = (lz - cz) / d, y = B.Y1 - cy, z = B.ZB + 1 - cz;
    return 0.5 - (z * fy - y * fz) / (y * fy + z * fz) / Math.tan((fovFor(asp) * Math.PI) / 360) / 2;
  }
  function resize() {
    const r = stage.getBoundingClientRect(), w = r.width, h = Math.max(1, r.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ui.width = Math.max(1, Math.round(w * dpr)); ui.height = Math.max(1, Math.round(h * dpr));
    if (renderer) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    // the aiming box never covers the board: it gets lower on a short phone, and goes to the left when the stage is wide
    wide = w > h * 1.25; const top = boardTop(Math.max(0.3, w / h)) * h, tight = !wide && top < 196, tiny = tight && top < 138;
    for (const [c, on] of [['ch-side', wide], ['ch-tight', tight], ['ch-tiny', tiny]]) stage.classList.toggle(c, on);
    stage.style.setProperty('--sh', `${Math.round(h)}px`);
    stage.style.setProperty('--box', `${Math.round(wide ? Math.max(70, Math.min(150, h * 0.42)) : Math.max(48, Math.min(118, top - 8 - (tiny ? 54 : tight ? 82 : 94))))}px`);
    wake();
  }
  const ro = new ResizeObserver(resize); ro.observe(stage);

  // ---------- replay ----------
  function startReplay(L, prevBags, points) {
    const start = new Map(prevBags.map((b) => [b.id, b.p]));
    anim = { n: L.n, t0: performance.now(), frames: L.frames, id: L.id, by: L.by, result: L.result, pushed: L.pushed, h: L.h, done: false, frontY: 0, start };
    // prepare meshes at their pre-throw positions; the thrown bag appears at frame 0
    for (const b of prevBags) { const e = bagMesh(b.id, b.by); setPts(e, b.p); }
    const f0 = L.frames[0].find((x) => x[0] === L.id);
    const e = bagMesh(L.id, L.by); setPts(e, f0.slice(1));
    anim.marks = marks(L); anim.before = points; arena.start();
    if (isScreen()) { const c = blendCam(CAMS.thrower, CAMS.board, 0); camState.pos = c.pos; camState.look = c.look; camState.fov = c.fov; } // cut to the thrower's end, then follow the bag
    api.sound('tap');
  }
  // The moments the picture answers to, worked out from the recorded motion: when the thrown bag first touches something, and
  // when it, or a bag it pushed, drops through the hole.
  function marks(L) {
    const B = board(), out = [], hole = { x: 0, y: B.HOLE_Y, z: deckAt(B.HOLE_Y) + 0.2 };
    const middle = (e) => { let x = 0, y = 0, z = 0; for (let k = 1; k < 49; k += 3) { x += e[k]; y += e[k + 1]; z += e[k + 2]; } return { x: x / 160, y: y / 160, z: z / 160 }; };
    for (let i = 0; i < L.frames.length - 2; i++) {
      const e = L.frames[i].find((x) => x[0] === L.id); if (!e) continue;
      let low = Infinity, over = 0;
      for (let k = 1; k < 49; k += 3) { const x = e[k] / 10, y = e[k + 1] / 10, on = Math.abs(x) < B.W / 2 + 0.5 && y > B.Y0 - 0.5 && y < B.Y1 + 0.5; over += on ? 1 : 0; low = Math.min(low, e[k + 2] / 10 - (on ? deckAt(y) : 0)); }
      if (low > 1.35) continue;
      const at = middle(e), deck = over > 7; if (L.result !== 'hole' || Math.hypot(at.x, at.y - B.HOLE_Y) > B.HOLE_R + 0.2) out.push({ i, kind: deck ? 'board' : 'floor', by: L.by, at: { x: at.x, y: at.y, z: deck ? deckAt(at.y) + 0.1 : 0.1 } });
      break;
    }
    const sunk = [...(L.result === 'hole' ? [L] : []), ...(L.pushed || []).filter((b) => b.to === 'hole')];
    sunk.forEach((b, n) => {
      const i = L.frames.findIndex((f) => { const e = f.find((x) => x[0] === b.id), m = e && middle(e); return m && Math.hypot(m.x, m.y - B.HOLE_Y) < B.HOLE_R + 0.6 && m.z > 0 && m.z < deckAt(m.y) - 0.7; });
      out.push({ i: i < 0 ? L.frames.length - 1 : i, kind: 'hole', by: b.by, at: hole, n });
    });
    return out.sort((a, b) => a.i - b.i);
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
      if (ent[0] === anim.id) {
        const c = [0, 0, 0]; for (let i = 0; i < 48; i++) c[i % 3] += e.pts[i] / 16;
        anim.frontY = c[1]; if (!anim.landed) arena.fly(c, anim.by);
      }
    }
    while (anim.marks.length && anim.marks[0].i <= t) hit(anim.marks.shift());
    if (t >= anim.frames.length) {
      anim.done = true;
      announce();
      syncBags(true);
      render();
    }
  }

  // the picture's answer: dust, a ring of light, confetti, and the points rising out of the hole
  function hit(m) {
    anim.landed = true; arena.land(m.kind, m.at, m.by); wake(2800);
    if (m.kind !== 'hole') return;
    if (!calm) pop('+3', m);
    anim.before = null; render();
    shout = { text: m.by === anim.by && m.n === 0 && anim.result === 'hole' && anim.frames.length < 45 ? 'AIRMAIL!' : 'CORNHOLE!', by: m.by, until: performance.now() + 4200 }; led();
  }
  const pops = new Set();
  function pop(text, m) {
    const d = document.createElement('div'), p = { d, at: m.at, aside: m.n * 1.5 }; d.className = 'ch-pop'; d.textContent = text; d.style.setProperty('--c', COL[m.by]);
    stage.append(d); pops.add(p); setTimeout(() => { d.remove(); pops.delete(p); }, 1500);
  }
  function placePops() { for (const { d, at, aside } of pops) { const p = new T.Vector3(at.x, at.y, at.z + 1).project(camera); d.style.left = `calc(${((p.x / 2 + 0.5) * 100).toFixed(2)}% + ${aside}em)`; d.style.top = `${((0.5 - p.y / 2) * 100).toFixed(2)}%`; } }

  function announce() {
    const r = anim.result, mine = anim.by === api.seat;
    const pushedIn = (anim.pushed || []).filter((p) => p.to === 'hole');
    const knockedOff = (anim.pushed || []).filter((p) => p.from === 'board' && p.to !== 'hole' && p.to !== 'board');
    const three = calm ? ' +3' : ''; // (otherwise the +3 is already rising out of the hole)
    let big = { hole: `CORNHOLE!${three}`, board: 'On the board +1', off: 'Off the board', foul: 'Foul!' }[r] || '';
    let small = r === 'foul' ? 'It hit the ground first' : '';
    if (r === 'hole' && anim.frames.length < 45) big = `AIRMAIL!${three}`;
    if (pushedIn.length) small += (small ? ' · ' : '') + pushedIn.map((p) => (p.by === anim.by ? 'Pushed your bag in!' : 'Knocked theirs in (+3 to them)')).join(' · ');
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
  function maxPull() { return Math.max(110, Math.min(220, (root.clientHeight - 50) * 0.3)); } // (50 was the score bar when this was tuned. A taller one must not turn the same pull into a harder throw)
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
    if (!v || v.phase !== 'aim' || (anim && !anim.done) || isScreen() || zoomBoard) return;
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
    // the bag in the hand
    const n = s * 1.16, c = uctx;
    c.save(); c.translate(x, y + bob); c.rotate(-0.1);
    c.shadowColor = 'rgba(8,5,26,.5)'; c.shadowBlur = 10 * dpr; c.shadowOffsetY = 7 * dpr;
    c.beginPath(); if (c.roundRect) c.roundRect(-n / 2, -n / 2, n, n, n * 0.2); else c.rect(-n / 2, -n / 2, n, n);
    c.fillStyle = COL_CSS_DARK[v.turn]; c.fill(); c.shadowColor = 'transparent';
    c.save(); c.clip(); c.drawImage(arena.art(v.turn), -n / 2, -n / 2, n, n);
    const sheen = c.createLinearGradient(0, -n / 2, 0, n / 2); sheen.addColorStop(0, 'rgba(255,255,255,.16)'); sheen.addColorStop(0.4, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(0,0,0,.24)');
    c.fillStyle = sheen; c.fillRect(-n / 2, -n / 2, n, n); c.restore();
    c.strokeStyle = '#08051a'; c.lineWidth = 2.5 * dpr; c.stroke(); c.restore();
    if (mine && !drag) {
      uctx.fillStyle = '#fff'; uctx.font = `700 ${14 * dpr}px Fredoka, system-ui`; uctx.textAlign = 'center';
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
    // the floor (the box is see-through: the arena shows behind it)
    tctx.clearRect(0, 0, W, H); tctx.strokeStyle = 'rgba(255,255,255,.55)'; tctx.lineWidth = 2 * dpr; tctx.lineCap = 'round';
    tctx.beginPath(); tctx.moveTo(pad, Z(0)); tctx.lineTo(W - pad, Z(0)); tctx.stroke();
    // foul line + thrower (a hand at release height)
    tctx.strokeStyle = 'rgba(255,255,255,.5)'; tctx.lineWidth = 1 * dpr; tctx.beginPath(); tctx.moveTo(X(0), Z(0)); tctx.lineTo(X(0), Z(0) + 4 * dpr); tctx.stroke();
    tctx.strokeStyle = '#e8eef5'; tctx.lineWidth = 2 * dpr; tctx.lineCap = 'round';
    tctx.beginPath(); tctx.moveTo(X(-2), Z(0)); tctx.lineTo(X(0), Z(REL.z * 0.55)); tctx.lineTo(X(REL.y), Z(REL.z)); tctx.stroke();
    tctx.fillStyle = v ? COL[v.turn] : '#fff'; tctx.beginPath(); tctx.arc(X(REL.y), Z(REL.z), 3.5 * dpr, 0, Math.PI * 2); tctx.fill();
    // the board: sloped top with the hole marked
    tctx.fillStyle = '#8f78ff'; tctx.beginPath(); tctx.moveTo(X(B.Y0), Z(0)); tctx.lineTo(X(B.Y0), Z(B.ZF)); tctx.lineTo(X(B.Y1), Z(B.ZB)); tctx.lineTo(X(B.Y1), Z(0)); tctx.closePath(); tctx.fill();
    const zs = (y) => B.ZF + ((y - B.Y0) / B.L) * (B.ZB - B.ZF);
    tctx.strokeStyle = '#ffd23f'; tctx.lineWidth = 2 * dpr; tctx.beginPath(); tctx.moveTo(X(B.Y0), Z(B.ZF)); tctx.lineTo(X(B.Y1), Z(B.ZB)); tctx.stroke();
    tctx.strokeStyle = '#08051a'; tctx.lineWidth = 3.5 * dpr; tctx.beginPath();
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
    wake(); if (zoomBoard) look(false);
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
  // Between throws the picture moves slowly, so a phone draws it 30 times a second and saves its battery. wake() asks for every
  // frame, for a moment.
  let lively = 0, drawn = 0, lastRaf = 0, lastNow = 0;
  const wake = (ms = 1800) => { lively = Math.max(lively, performance.now() + ms); };

  // A device that can't keep up gets a simpler picture, in up to three steps: less sharp, then without the beams of light too. What
  // counts is the time between two pictures while something is moving. If that doesn't make it any quicker, then it's the device that
  // keeps the speed down (a battery saver does), and it gets the good picture back.
  const STEPS = [1, 0.75, 0.56, 0.42];
  let step = 0, settled = false, warm = 12, usual = 0, times = [];
  const sharpness = () => Math.max(0.5, Math.min(window.devicePixelRatio || 1, 2) * STEPS[step]);
  function setStep(n) { step = n; warm = 6; times = []; renderer.setPixelRatio(sharpness()); arena.extras(step < 2); resize(); }
  function pace(ms) {
    if (settled || ms > 250 || warm-- > 0) return;
    times.push(ms); if (times.length < 40) return;
    const mid = times.sort((a, b) => a - b)[20]; times = [];
    if (mid < 24) return;
    if (!step) usual = mid;
    if (step >= 2 && mid > usual * 0.85) { settled = true; setStep(0); } else if (step < 3) setStep(step + 1); else settled = true;
  }

  function frame(now) {
    if (!alive) return;
    requestAnimationFrame(frame);
    const gap = now - lastRaf, busy = drag || (anim && !anim.done) || now < lively; lastRaf = now;
    const load = q('chLoad');
    if (!load && isScreen() && waiting()) return; // (its waiting room covers the picture)
    if (busy) pace(gap); else if (!isScreen() && !load && now - drawn < 30) return;
    drawn = now;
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
    if (!anim || anim.done || anim.landed) arena.flown(dt);
    if (shout && now > shout.until) { shout = null; led(); }
    arena.update(now / 1000, dt, camera);
    renderer.render(scene, camera);
    if (load) load.remove(); // the note goes once there is a picture
    placePops();
    drawUi(now);
  }

  // ---------- HUD / overlays ----------
  function render() {
    cover(isScreen() && waiting());
    if (!v) return;
    const me = api.seat;
    q('chNL').textContent = api.nameOfSeat(0); q('chNR').textContent = api.nameOfSeat(1);
    q('chL').classList.toggle('me', me === 0); q('chR').classList.toggle('me', me === 1);
    q('chSL').textContent = v.score[0]; q('chSR').textContent = v.score[1];
    const pips = (s) => Array.from({ length: v.bagsPer }, (_, i) => `<i class="${i < v.bagsPer - v.thrown[s] ? '' : 'out'}"></i>`).join('');
    q('chBL').innerHTML = pips(0); q('chBR').innerHTML = pips(1);
    q('chL').classList.toggle('turn', v.phase === 'aim' && v.turn === 0);
    q('chR').classList.toggle('turn', v.phase === 'aim' && v.turn === 1);
    q('chMid').innerHTML = v.rounds ? (v.inning > v.rounds ? `Extra round<br>level after ${v.rounds}` : `Round ${v.inning}<br>of ${v.rounds}`) : `Round ${v.inning}<br>to ${v.win}`;
    const replaying = anim && !anim.done;
    const aiming = !!myTurn() && !zoomBoard; q('chCtl').style.display = aiming ? '' : 'none'; stage.classList.toggle('ch-aim', aiming); if (arena) arena.quiet(v.phase === 'aim' && (aiming || zoomBoard || (isScreen() && !wide))); // (wherever words or the aiming box are in front of the LED boards, they turn down)
    q('chCam').style.display = v.phase === 'aim' && !replaying ? '' : 'none';
    const live = (replaying && anim.before) || v.live.pts; // (the host already knows where the bag will land: don't give it away)
    const chip = (s) => `<i style="--c:${COL[s]}"><span>${live[s]}</span></i>`, liveTxt = `<div class="ch-live" role="img" aria-label="This round: ${api.esc(api.nameOfSeat(0))} ${live[0]}, ${api.esc(api.nameOfSeat(1))} ${live[1]}">${chip(0)}this round${chip(1)}</div>`;
    const st = q('chSt');
    if (v.phase === 'aim' && !replaying) {
      const left = v.bagsPer - v.thrown[v.turn];
      st.innerHTML = (v.turn === me ? `Your throw — ${left} bag${left === 1 ? '' : 's'} left` : `${api.esc(api.nameOfSeat(v.turn))} is throwing…`) + liveTxt;
    } else if (v.phase === 'throwing') st.innerHTML = 'Throwing…';
    else if (v.phase === 'flying' || replaying) st.innerHTML = liveTxt;
    else st.innerHTML = '';

    if (v.phase === 'tally' && v.tally && !tallyEl && !replaying) {
      const t = v.tally;
      q('chCall').classList.remove('show');
      tallyEl = document.createElement('div');
      tallyEl.className = 'ch-tally';
      const row = (s) => `<div class="row" style="--c:${COL[s]}"><i><span>${t.pts[s]}</span></i><b dir="auto">${api.esc(api.nameOfSeat(s))}</b><em>${t.holes[s]}×3 + ${t.board[s]}×1</em></div>`;
      tallyEl.innerHTML = `<h3>${t.to < 0 ? 'Wash: no points' : `${api.esc(api.nameOfSeat(t.to))} +${t.gain}`}</h3>${row(0)}${row(1)}<p>Points cancel: only the difference counts</p>`;
      stage.append(tallyEl);
      api.sound(t.to === me ? 'score' : 'tap');
    } else if (v.phase !== 'tally' && tallyEl) { tallyEl.remove(); tallyEl = null; }

    if (v.phase === 'over' && !overEl) {
      if (tallyEl) { tallyEl.remove(); tallyEl = null; }
      const won = v.winner === me; if (arena) arena.win(v.winner); wake(8000);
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
    led();
    for (const [el, h] of [[slot, api.settingsHtml()], [overEl && overEl.querySelector('.g-again'), api.againHtml() + lobby.strip()]]) if (el && el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
  }

  // test hook (read-only)
  root.__ch = () => ({ ready: !!arena && !q('chLoad'), anim: anim && { n: anim.n, done: anim.done }, bags: bagMeshes.size, step, settled, boxOver: boardTop(Math.max(0.3, stage.clientWidth / Math.max(1, stage.clientHeight))) * stage.clientHeight });

  return {
    update(nv, prev) {
      const first = !dims;
      if (nv.dims) dims = nv.dims;
      const prevBags = prev ? prev.bags : [];
      v = nv; wake();
      if (v.last && v.last.frames && v.phase === 'flying' && (!anim || anim.n !== v.last.n) && T) startReplay(v.last, prevBags, prev && prev.live.pts);
      if (!anim || anim.done) syncBags();
      if (v.phase === 'aim' && anim && anim.done) anim = null;
      if (prev && prev.phase !== 'aim' && v.phase === 'aim' && v.turn === api.seat) api.vibrate(25);
      if (first && T && scene) syncBags(true);
      render();
    },
    room() { resize(); render(); },
    ownLobby: () => isScreen() && waiting(),
    destroy() {
      alive = false; lobby.destroy(); ro.disconnect();
      for (const [, e] of bagMeshes) e.mesh.geometry.dispose();
      if (arena) arena.dispose();
      if (renderer) { renderer.dispose(); renderer.forceContextLoss(); } // give the graphics memory back at once
    },
  };
});
