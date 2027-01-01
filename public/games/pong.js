'use strict';
GN.register('pong', (root, api) => {
  const C = { L: 1000, W: 560, BALL_R: 9, PAD_R: 34, ZONE: 300 };
  root.innerHTML = `
    <style>
      /* the shared screen: names and score big enough to read from the sofa, each beside the colour of their bat */
      .pg-bat { display:none; flex:none; width:1em; height:1em; border-radius:50%; border:3px solid var(--ink); }
      body.tv .pg-top { padding:1vh 2vw !important; gap:2vw !important; font-family:Fredoka, system-ui; background:var(--panel); } body.tv .pg-top b { font-size:clamp(34px, 7.4vh, 92px) !important; line-height:1; } body.tv .pg-top .nm { font-size:clamp(20px, 4vh, 50px) !important; color:#fff !important; font-weight:700; } body.tv .pg-top .to { font-size:clamp(13px, 2.2vh, 26px) !important; } body.tv .pg-bat { display:block; font-size:clamp(18px, 3.8vh, 46px); } body.tv .pg-top .dot { width:clamp(12px, 2vh, 24px) !important; height:clamp(12px, 2vh, 24px) !important; }
      .pg-top .dot { flex:none; } @media (orientation:portrait) { body.tv .pg-top { gap:10px !important; padding:8px 12px !important; } body.tv .pg-top b { flex:none; font-size:min(7vh, 11vw) !important; min-width:0 !important; } body.tv .pg-top .nm { font-size:min(3.6vh, 4.8vw) !important; white-space:normal !important; line-height:1.05; } body.tv .pg-bat { font-size:min(3.4vh, 5vw); } body.tv .pg-top .to, body.tv .pg-top .dot { display:none; } }
      body.tv #pmsg { font-size:clamp(34px, min(8vh, 11vw), 96px) !important; white-space:nowrap; font-family:Fredoka, system-ui; -webkit-text-stroke:.05em #08051a; paint-order:stroke; }
    </style>
    <div style="position:absolute;inset:0;display:flex;flex-direction:column">
      <div class="pg-top" style="display:flex;align-items:center;gap:10px;padding:6px 12px;border-bottom:1px solid var(--line)">
        <div id="pL" style="flex:1;display:flex;align-items:center;gap:8px;min-width:0">
          <span id="dL" class="dot" style="width:8px;height:8px;border-radius:50%;background:var(--accent);visibility:hidden"></span>
          <b id="sL" style="font-size:24px;min-width:1.3em;text-align:center">0</b><i class="pg-bat" style="background:#ff5d73"></i><span id="nL" class="nm" style="color:var(--muted);font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span></div>
        <div class="to" style="font-size:11px;color:var(--muted)">to 11</div>
        <div id="pR" style="flex:1;display:flex;align-items:center;gap:8px;justify-content:flex-end;min-width:0">
          <span id="nR" class="nm" style="color:var(--muted);font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span><i class="pg-bat" style="background:#e8eef5"></i><b id="sR" style="font-size:24px;min-width:1.3em;text-align:center">0</b>
          <span id="dR" class="dot" style="width:8px;height:8px;border-radius:50%;background:var(--accent);visibility:hidden"></span></div>
      </div>
      <div id="pst" style="position:relative;flex:1;min-height:0;touch-action:none">
        <canvas id="pcv" style="position:absolute;inset:0;width:100%;height:100%;display:block;cursor:none"></canvas>
        <div id="pmsg" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:22px;font-weight:800;pointer-events:none;text-shadow:0 2px 8px #000"></div>
      </div>
    </div>`;
  const q = (id) => root.querySelector('#' + id);
  const isScreen = () => document.body.classList.contains('tv'), waiting = () => !state || state.st === 'waiting';
  const lobby = GN.screenLobby(api, { logo: 'TABLE TENNIS', tagline: 'Your phone is the bat. First to 11.', rerender: () => cover(isScreen() && waiting()),
    theme: { ink: '#0b2a47', shadow: '#06233f', accent: '#d9480f', soft: '#c5e3fb', mute: '#456887', logo2: '#ffd23f', faint: '#7f9cb5', bg: 'linear-gradient(#1a629f, #0b2f55)' } });
  const cover = lobby.cover(root);
  const cv = q('pcv'), ctx = cv.getContext('2d');
  let state = null, stateAt = 0, alive = true;
  const target = { x: 60, y: 280, has: false };
  const keys = new Set();
  let lastSent = 0, trail = [], flash = null, overEl = null;
  let view = { k: 1, ox: 0, oy: 0, portrait: false, dpr: 1 };

  const side = () => api.seat;
  const me = () => (side() === 1 ? 1 : 0);
  const toView = (x, y) => (me() === 1 ? [C.L - x, C.W - y] : [x, y]);
  const fromView = (u, v) => (me() === 1 ? [C.L - u, C.W - v] : [u, v]);
  function toScreen(x, y) {
    const [u, v] = toView(x, y), { k, ox, oy, portrait } = view;
    return portrait ? [ox + v * k, oy + (C.L - u) * k] : [ox + u * k, oy + v * k];
  }
  function fromScreen(sx, sy) {
    const { k, ox, oy, portrait } = view;
    return portrait ? fromView(C.L - (sy - oy) / k, (sx - ox) / k) : fromView((sx - ox) / k, (sy - oy) / k);
  }
  function resize() {
    const r = cv.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
    const portrait = r.height > r.width, m = 18 * dpr;
    const w = portrait ? C.W : C.L, h = portrait ? C.L : C.W;
    const k = Math.min((cv.width - 2 * m) / w, (cv.height - 2 * m) / h);
    view = { k, dpr, portrait, ox: (cv.width - w * k) / 2, oy: (cv.height - h * k) / 2 };
  }
  const ro = new ResizeObserver(resize); ro.observe(cv);

  function clampZone(x, y) {
    const lo = side() === 1 ? C.L - C.ZONE : 10, hi = side() === 1 ? C.L - 10 : C.ZONE;
    return [Math.min(hi, Math.max(lo, x)), Math.min(C.W, Math.max(0, y))];
  }
  function pointer(e) {
    if (side() < 0) return;
    const r = cv.getBoundingClientRect();
    let sx = (e.clientX - r.left) * view.dpr, sy = (e.clientY - r.top) * view.dpr;
    if (e.pointerType === 'touch') { const off = 60 * view.dpr; if (view.portrait) sy -= off; else sx += off; }
    [target.x, target.y] = clampZone(...fromScreen(sx, sy));
    target.has = true;
  }
  const trySERVE = () => { if (state && state.st === 'serve' && state.srv === side()) api.send({ a: 'serve' }); };
  cv.addEventListener('pointermove', pointer);
  cv.addEventListener('pointerdown', (e) => { pointer(e); try { cv.setPointerCapture(e.pointerId); } catch {} trySERVE(); });
  const kd = (e) => {
    if (e.code === 'Space') { e.preventDefault(); trySERVE(); return; }
    keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault();
  };
  const ku = (e) => keys.delete(e.code);
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

  function keyboardMove(dt) {
    if (side() < 0 || !keys.size) return;
    let sx = 0, sy = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) sx--;
    if (keys.has('ArrowRight') || keys.has('KeyD')) sx++;
    if (keys.has('ArrowUp') || keys.has('KeyW')) sy--;
    if (keys.has('ArrowDown') || keys.has('KeyS')) sy++;
    if (!sx && !sy) return;
    const sp = 900 * dt;
    const [du, dv] = view.portrait ? [-sy * sp, sx * sp] : [sx * sp, sy * sp];
    const [cu, cv2] = toView(target.x, target.y);
    [target.x, target.y] = clampZone(...fromView(cu + du, cv2 + dv));
    target.has = true;
  }

  function hud() {
    cover(isScreen() && waiting());
    const L = me(), R = 1 - L, s = side();
    q('nL').textContent = api.nameOfSeat(L) + (L === s ? ' (you)' : '');
    q('nR').textContent = api.nameOfSeat(R) + (R === s ? ' (you)' : '');
    if (!state) return;
    q('sL').textContent = state.sc[L]; q('sR').textContent = state.sc[R];
    const on = state.st === 'serve' || state.st === 'play' || state.st === 'point';
    q('dL').style.visibility = on && state.srv === L ? 'visible' : 'hidden';
    q('dR').style.visibility = on && state.srv === R ? 'visible' : 'hidden';
    let msg = '';
    if (state.st === 'point') msg = state.lp === s ? 'Your point' : `${api.nameOfSeat(state.lp)} scores`;
    q('pmsg').textContent = msg;
    // game over card
    if (state.st === 'over' && !overEl) {
      overEl = document.createElement('div');
      overEl.className = 'g-over';
      const won = state.w === s;
      overEl.innerHTML = `<div class="box"><h2>${s < 0 ? `🏆 ${api.esc(api.nameOfSeat(state.w))} wins` : won ? 'You win! 🏆' : 'You lose'}</h2>
        <p>${state.sc[me()]} – ${state.sc[1 - me()]}</p><div class="g-again"></div></div>`;
      root.querySelector('#pst').append(overEl);
      api.sound(won || s < 0 ? 'win' : 'lose');
    } else if (state.st !== 'over' && overEl) { overEl.remove(); overEl = null; }
    if (overEl) { const g = overEl.querySelector('.g-again'), h = api.againHtml() + lobby.strip(); if (g.dataset.h !== h) { g.dataset.h = h; g.innerHTML = h; } }
  }

  function drawTable() {
    const { k, dpr } = view;
    const [x0, y0] = toScreen(0, 0), [x1, y1] = toScreen(C.L, C.W);
    const left = Math.min(x0, x1), top = Math.min(y0, y1), w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(left + 6 * dpr, top + 8 * dpr, w, h);
    const g = ctx.createLinearGradient(left, top, left + w, top + h);
    g.addColorStop(0, '#1f5a96'); g.addColorStop(1, '#174a7e');
    ctx.fillStyle = g; ctx.fillRect(left, top, w, h);
    if (side() >= 0) {
      const [a1, b1] = toScreen(side() === 0 ? 0 : C.L - C.ZONE, 0), [a2, b2] = toScreen(side() === 0 ? C.ZONE : C.L, C.W);
      ctx.fillStyle = 'rgba(255,138,61,0.07)';
      ctx.fillRect(Math.min(a1, a2), Math.min(b1, b2), Math.abs(a2 - a1), Math.abs(b2 - b1));
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = Math.max(2, 6 * k); ctx.strokeRect(left, top, w, h);
    ctx.lineWidth = Math.max(1, 2.5 * k); ctx.beginPath();
    let [p, r] = toScreen(0, C.W / 2); ctx.moveTo(p, r); [p, r] = toScreen(C.L, C.W / 2); ctx.lineTo(p, r); ctx.stroke();
    const [n0x, n0y] = toScreen(C.L / 2, -14), [n1x, n1y] = toScreen(C.L / 2, C.W + 14);
    ctx.strokeStyle = 'rgba(15,25,35,0.85)'; ctx.lineWidth = Math.max(3, 10 * k);
    ctx.beginPath(); ctx.moveTo(n0x, n0y); ctx.lineTo(n1x, n1y); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, 3 * k);
    ctx.beginPath(); ctx.moveTo(n0x, n0y); ctx.lineTo(n1x, n1y); ctx.stroke();
  }
  function circle(x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  function drawPaddle(x, y, color, mine) {
    const { k } = view, [sx, sy] = toScreen(x, y), r = C.PAD_R * k;
    circle(sx + 4 * k, sy + 6 * k, r, 'rgba(0,0,0,0.3)');
    circle(sx, sy, r, color);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1.5, 4 * k); ctx.stroke();
    circle(sx - r * 0.25, sy - r * 0.25, r * 0.45, 'rgba(255,255,255,0.18)');
    if (mine) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = Math.max(1, 2 * k); ctx.beginPath(); ctx.arc(sx, sy, r + 6 * k, 0, Math.PI * 2); ctx.stroke(); }
  }
  function drawBall(x, y) {
    const { k } = view, [sx, sy] = toScreen(x, y), r = C.BALL_R * k;
    trail.push([sx, sy]); if (trail.length > 10) trail.shift();
    trail.forEach(([tx, ty], i) => { const a = (i + 1) / trail.length; circle(tx, ty, r * a, `rgba(255,170,90,${a * 0.25})`); });
    circle(sx + 5 * k, sy + 8 * k, r, 'rgba(0,0,0,0.35)');
    circle(sx, sy, r, '#ffb46b');
    circle(sx - r * 0.3, sy - r * 0.3, r * 0.4, '#fff3e6');
  }
  function drawHint() {
    if (!state || state.st !== 'serve') return;
    const { dpr } = view, mine = state.srv === side();
    const text = mine ? `Your serve — tap${state.tm <= 3 ? ` (auto in ${state.tm})` : ''}` : `${api.nameOfSeat(state.srv)} to serve`;
    const px = isScreen() ? Math.max(16, Math.min(40, view.k / dpr * 46, cv.width / dpr / 17)) : 14;
    ctx.font = `600 ${px * dpr}px Fredoka, system-ui, sans-serif`; ctx.textAlign = 'center';
    ctx.fillStyle = mine ? '#ffb46b' : 'rgba(232,238,245,0.75)';
    const [, a] = toScreen(0, 0), [, b] = toScreen(C.L, C.W);
    ctx.fillText(text, cv.width / 2, isScreen() ? (view.portrait ? Math.min(a, b) + Math.abs(a - b) * 0.58 : Math.max(a, b) - px * dpr) : Math.min(cv.height - 4 * dpr, Math.max(a, b) + 14 * dpr)); // (on a shared screen it's on the table, where there's room)
  }
  function drawFlash(now) {
    if (!flash) return;
    const t = (now - flash.at) / 700;
    if (t > 1) { flash = null; return; }
    const x = flash.who === 0 ? C.L : 0;
    const [a, b] = toScreen(x, 0), [c, d] = toScreen(x, C.W);
    ctx.strokeStyle = `rgba(255,93,115,${1 - t})`; ctx.lineWidth = 14 * view.k;
    ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke();
  }

  let lastFrame = performance.now();
  function frame(now) {
    if (!alive) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastFrame) / 1000); lastFrame = now;
    keyboardMove(dt);
    if (side() >= 0 && target.has && now - lastSent > 15) {
      api.send({ a: 'i', x: Math.round(target.x * 10) / 10, y: Math.round(target.y * 10) / 10 });
      lastSent = now;
    }
    ctx.fillStyle = '#0d1b2a'; ctx.fillRect(0, 0, cv.width, cv.height);
    drawTable(); drawFlash(now);
    if (state) {
      const age = Math.min(0.05, (now - stateAt) / 1000), s = side();
      for (let i = 0; i < 2; i++) {
        let [px, py] = state.p[i];
        if (i === s && target.has) { px = target.x; py = target.y; }
        drawPaddle(px, py, i === me() ? '#ff5d73' : '#e8eef5', i === s);
      }
      let [bx, by, vx, vy] = state.b;
      if (state.st === 'play') { bx += vx * age; by += vy * age; } else trail = [];
      drawBall(bx, by);
      drawHint();
    }
  }
  requestAnimationFrame(frame);

  return {
    update(v, prev) {
      if (!state || (prev && prev.phase === 'waiting')) {
        target.x = side() === 1 ? C.L - 60 : 60; target.y = C.W / 2; target.has = false;
      }
      state = v; stateAt = performance.now();
      for (const ev of v.ev || []) api.sound(ev === 'serve' ? 'hit' : ev === 'over' ? null : ev);
      if (prev && prev.sc && v.sc.join() !== prev.sc.join() && v.lp >= 0) flash = { who: v.lp, at: performance.now() };
      hud();
    },
    room() { hud(); resize(); },
    ownLobby: () => isScreen() && waiting(),
    destroy() { alive = false; lobby.destroy(); ro.disconnect(); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); },
  };
});
