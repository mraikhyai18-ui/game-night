'use strict';
GN.register('quickdraw', (root, api) => {
  root.innerHTML = `
    <style>
      .qd { position:absolute; inset:0; display:flex; flex-direction:column; }
      .qd-zone { flex:1; display:grid; place-items:center; text-align:center; touch-action:manipulation; cursor:pointer; transition: background .08s;
        padding: 16px; }
      .qd-zone h2 { font-size: clamp(34px, 11vw, 72px); margin: 0; letter-spacing: -0.02em; }
      .qd-zone p { margin: 8px 0 0; font-size: 16px; opacity: .85; }
      .qd-wait { background: #3b1220; } .qd-fake { background: #8a6d00; } .qd-go { background: #13a35e; } .qd-idle { background: var(--bg); }
      .qd-board { flex:none; display:flex; flex-wrap:wrap; gap:6px; padding:10px 12px max(12px, env(safe-area-inset-bottom)); border-top:1px solid var(--line);
        justify-content:center; background: var(--panel); }
      .qd-chip { padding:6px 10px; border-radius:999px; border:1px solid var(--line); font-size:13px; display:flex; gap:6px; align-items:center; }
      .qd-chip.me { border-color: var(--accent); }
      .qd-chip.done { opacity: .55; }
      .qd-dots { letter-spacing: 1px; color: var(--accent); }
      .qd-res { width: min(92vw, 380px); text-align:left; margin: 14px auto 0; }
      .qd-res div { display:flex; justify-content:space-between; padding:8px 12px; border-radius:10px; background: rgba(0,0,0,.25); margin-top:5px; font-size:15px; }
      .qd-res div.win { background: var(--good); color: #062; font-weight: 800; }
      /* the shared screen: who's in, who's fastest, and the score. Never the signal itself: it could be a moment earlier or later than on the phones */
      body.tv .qd { font-family:Fredoka, system-ui; } body.tv .qd-zone { cursor:default; background:linear-gradient(#8a4216, #431d08); padding:2vh 3vw; } body.tv .qd-zone h2 { font-size:clamp(34px, 9.5vh, 120px); line-height:1.1; } body.tv .qd-zone p { font-size:clamp(17px, 3.6vh, 46px); margin-top:1.4vh; } body.tv .qd-zone .eye { font-size:clamp(60px, 17vh, 220px); line-height:1; animation:qdeye 1.1s ease-in-out infinite alternate; } @keyframes qdeye { to { transform:translateY(-1.4vh) rotate(4deg); } }
      body.tv .qd-res { width:min(88vw, 104vh); margin-top:2vh; } body.tv .qd-res div { font-size:clamp(17px, 3.3vh, 42px); padding:1vh 2vw; margin-top:.9vh; border-radius:1.4vh; } body.tv .qd-zone .gset, body.tv .qd-zone .gset h4 { text-align:center; } body.tv .qd-zone .gset { margin-top:2vh; } body.tv .qd-zone .gset .opts { justify-content:center; }
      body.tv .qd-board { gap:1.2vh 1vw; padding:1.6vh 2vw; border-top:3px solid var(--ink); } body.tv .qd-chip { font-size:clamp(16px, 2.9vh, 36px); padding:.35em .9em; border:3px solid var(--ink); background:var(--panel-2); font-weight:700; gap:.6em; } body.tv .qd-chip.done { opacity:1; background:#ffd23f; color:var(--dark); } body.tv .qd-chip.done .qd-dots { color:var(--dark); }
      body.tv .qd-zone .g-actions { padding:0; margin-top:2.4vh; } body.tv .qd-zone .g-actions .btn { min-height:clamp(50px, 7.6vh, 84px); padding:4px clamp(22px, 3vw, 54px); font-size:clamp(18px, 3vh, 36px); }
      @media (orientation:portrait) and (max-width:600px) { body.tv .qd-over { overflow-y:auto; } body.tv .qd-over .qd-res { display:none; } body.tv .qd-over ~ .qd-board .qd-chip { font-size:15px; } }
      @media (orientation:landscape) and (max-height:480px) { body.tv .qd-zone { padding:4px 14px; overflow-y:auto; } body.tv .qd-zone h2 { font-size:26px !important; } body.tv .qd-zone p { font-size:15px; margin-top:4px; } body.tv .qd-zone .eye { font-size:56px; } body.tv .qd-res { width:min(92vw, 560px); display:grid; grid-template-columns:1fr 1fr; gap:4px 8px; margin-top:4px; } body.tv .qd-res div { font-size:14px; padding:3px 11px; margin:0; border-radius:9px; }
        body.tv .qd-over .qd-res { display:none; } body.tv .qd-zone .gset { display:flex; align-items:center; justify-content:center; gap:10px; margin:8px 0 0; } body.tv .qd-zone .gset h4 { margin:0; } body.tv .qd-zone .gset button { padding:5px 11px; } body.tv .qd-zone .g-actions { margin-top:8px; } body.tv .qd-zone .g-actions .btn { min-height:42px; font-size:16px; } body.tv .qd-zone .tvl-strip { margin-top:8px; font-size:14px; } body.tv .qd-board { padding:6px 10px; gap:5px 7px; } body.tv .qd-chip { font-size:14px; border-width:2px; } }
    </style>
    <div class="qd">
      <div class="qd-zone qd-idle" id="qz"></div>
      <div class="qd-board" id="qb"></div>
    </div>`;
  const q = (id) => root.querySelector('#' + id);
  let v = null, goT0 = 0, tappedRound = -1, localMsg = null, drawn = '';
  const isScreen = () => document.body.classList.contains('tv'), inLobby = () => !v || v.phase === 'lobby';
  const lobby = GN.screenLobby(api, { logo: 'QUICK DRAW', tagline: 'Wait for green. Tap first. Jump the gun and you sit out.', rerender: () => render(),
    theme: { ink: '#3b1a08', shadow: '#2a1004', accent: '#c92a2a', soft: '#ffdcc2', mute: '#8a5a3c', logo2: '#ffd23f', faint: '#b58b70', bg: 'linear-gradient(#9a4a18, #4a2009)' } });
  const cover = lobby.cover(root);

  const inPlay = () => v && v.inPlay.includes(api.me);

  q('qz').addEventListener('pointerdown', (e) => {
    if (!v || !inPlay() || tappedRound === v.n) return;
    if (v.phase === 'wait' || v.phase === 'fake') {
      tappedRound = v.n;
      localMsg = { title: 'Too soon! ✋', sub: 'False start — you sit this round out' };
      api.send({ a: 'tap' });
      api.sound('bad'); api.vibrate(200);
      render();
    } else if (v.phase === 'go') {
      tappedRound = v.n;
      const ms = goT0 ? e.timeStamp - goT0 : null;
      localMsg = { title: ms != null ? `${Math.round(ms)} ms` : 'Tapped!', sub: 'Waiting for the others…' };
      api.send({ a: 'tap', ms });
      api.sound('tap');
      render();
    }
  });

  function render() {
    cover(isScreen() && inLobby());
    if (!v || (isScreen() && inLobby())) return;
    const z = q('qz'), me = api.me;
    const scores = new Map(v.scores.map((s) => [s.id, s.score]));
    let cls = 'qd-idle', html = '';
    if (['wait', 'fake', 'go'].includes(v.phase) && isScreen()) {
      html = `<div><div class="eye">🤠</div><h2>Round ${v.round}</h2><p>Eyes on your own phone. Tap the moment it turns green!</p></div>`;
    } else if (['wait', 'fake', 'go'].includes(v.phase) && !inPlay()) {
      html = `<div><h2>👀</h2><p>Watching — you're in from the next round</p></div>`;
      cls = v.phase === 'go' ? 'qd-go' : v.phase === 'fake' ? 'qd-fake' : 'qd-wait';
    } else if (tappedRound === v.n && localMsg && v.phase !== 'result' && v.phase !== 'over') {
      html = `<div><h2>${localMsg.title}</h2><p>${localMsg.sub}</p></div>`;
      cls = v.phase === 'go' ? 'qd-go' : 'qd-wait';
    } else if (v.phase === 'wait') {
      cls = 'qd-wait'; html = `<div><h2>Wait for it…</h2><p>Tap the moment it turns green. Round ${v.round}</p></div>`;
    } else if (v.phase === 'fake') {
      cls = 'qd-fake'; html = `<div><h2>Not yet…</h2><p>Hold!</p></div>`;
    } else if (v.phase === 'go') {
      cls = 'qd-go'; html = `<div><h2>TAP!</h2></div>`;
    } else if (v.phase === 'result' || v.phase === 'over') {
      const r = v.result;
      const rows = r ? r.rows.map((x) => `<div class="${x.id === r.winner ? 'win' : ''}"><span>${api.esc(x.name)}${x.id === me ? ' (you)' : ''}</span>
        <span>${x.fs ? 'false start' : x.none ? 'no tap' : x.ms + ' ms'}</span></div>`).join('') : '';
      const champ = v.phase === 'over';
      const title = champ ? (v.winner === me ? 'You win the match! 🏆' : `${api.esc(api.nameOf(v.winner))} wins the match`)
        : r && r.winner != null ? (r.winner === me ? 'You were fastest! ⚡' : `${api.esc(api.nameOf(r.winner))} was fastest`) : 'Nobody scored';
      html = `<div style="width:100%"><h2 style="font-size:clamp(24px,7vw,40px)">${title}</h2>
        <div class="qd-res">${rows}</div>
        ${champ ? (api.isHost ? api.settingsHtml() + '<div class="g-actions"><button class="btn primary" id="qagain">Play again</button></div>' : `<p>Waiting for ${api.esc(api.hostName)} to start again</p>`) + lobby.strip() : '<p>Next round coming up…</p>'}</div>`;
    }
    z.className = 'qd-zone ' + cls + (v.phase === 'over' ? ' qd-over' : '');
    if (html !== drawn) { drawn = html; z.innerHTML = html; }
    const again = q('qagain'); if (again) again.onclick = (e) => { e.stopPropagation(); api.send({ a: 'start' }); };
    // scoreboard
    q('qb').innerHTML = api.members().filter((m) => m.seat >= 0).map((m) => {
      const s = scores.get(m.id) || 0;
      const done = ['wait', 'fake', 'go'].includes(v.phase) && v.tapped.includes(m.id);
      return `<span class="qd-chip ${m.id === me ? 'me' : ''} ${done ? 'done' : ''}">${api.esc(m.name)}
        <span class="qd-dots">${'●'.repeat(s)}${'○'.repeat(Math.max(0, v.target - s))}</span></span>`;
    }).join('') + `<span class="qd-chip" style="border:0;color:var(--muted)">first to ${v.target}</span>`;
  }

  return {
    update(nv, prev) {
      v = nv;
      if (v.phase === 'go' && (!prev || prev.phase !== 'go')) {
        goT0 = 0;
        render();
        // time from the first frame that actually shows green
        requestAnimationFrame((t) => { goT0 = t; });
        if (inPlay() && tappedRound !== v.n) api.sound('go'); // (never from a shared screen)
        return;
      }
      if (prev && v.phase === 'result' && prev.phase !== 'result') api.sound(v.result.winner === api.me ? 'score' : 'tap');
      if (prev && v.phase === 'over' && prev.phase !== 'over') api.sound(v.winner === api.me || isScreen() ? 'win' : 'lose');
      if (v.phase === 'fake' && (!prev || prev.phase !== 'fake')) api.vibrate(30);
      render();
    },
    room() { render(); },
    ownLobby: () => isScreen() && inLobby(),
    destroy() { lobby.destroy(); },
  };
});
