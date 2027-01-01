'use strict';
GN.register('connect4', (root, api) => {
  root.innerHTML = `
    <style>
      .c4 { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; overflow:auto; }
      .c4-board { position:relative; display:grid; grid-template-columns:repeat(7,1fr); gap:6px; padding:8px; background:#1b4f9c;
        border-radius:16px; width:min(94vw, 64vh, 460px); margin-top:6px; box-shadow: 0 8px 0 #123a75; touch-action: manipulation; overflow:hidden; }
      .c4-col { display:flex; flex-direction:column; gap:6px; border:0; padding:0; background:none; cursor:pointer; border-radius:999px; }
      .c4-board.mine .c4-col:active .c4-cell:not(.p0):not(.p1) { background:#0a2346; }
      .c4-cell { aspect-ratio:1; border-radius:50%; background:#0d1b2a; box-shadow: inset 0 3px 6px rgba(0,0,0,.6); }
      .c4-cell.p0 { background: var(--p0); box-shadow: inset 0 -4px 0 rgba(0,0,0,.25); }
      .c4-cell.p1 { background: var(--p1); box-shadow: inset 0 -4px 0 rgba(0,0,0,.2); }
      .c4-cell.win { outline: 4px solid #fff; outline-offset: -4px; }
      .c4-cell.drop { animation: c4drop .38s cubic-bezier(.4,0,.8,.6); }
      @keyframes c4drop { from { transform: translateY(var(--from)); } 80% { transform: translateY(4%); } }
      .c4-who { display:flex; gap:10px; justify-content:center; margin-top:14px; font-size:14px; }
      .c4-who span { display:flex; align-items:center; gap:6px; padding:6px 12px; border-radius:999px; border:1px solid var(--line); }
      .c4-who span.turn { border-color: var(--accent); background: var(--panel); font-weight:700; }
      .c4-who i { width:14px; height:14px; border-radius:50%; display:inline-block; }
      /* the shared screen: a big board, and the two players beside it (under it on an upright one) */
      body.tv .c4 { justify-content:center; gap:1.6vh; padding:1.2vh 2vw; overflow:hidden; font-family:Fredoka, system-ui; }
      body.tv .c4 .g-status { min-height:0; padding:0; font-size:clamp(24px, 5.2vh, 64px); line-height:1.15; } body.tv .c4 .g-status small { display:none; }
      body.tv .c4-board { margin:0; gap:min(1.2vw, 1.3vh); padding:min(1.6vw, 1.7vh); border-radius:min(3vw, 3.4vh); border:3px solid var(--ink); } body.tv .c4-col { gap:min(1.2vw, 1.3vh); cursor:default; }
      body.tv .c4-cell.win { outline-width:max(4px, .8vh); outline-offset:calc(max(4px, .8vh) * -1); }
      body.tv .c4-who { margin:0; gap:2vw; font-size:clamp(18px, 3.4vh, 42px); } body.tv .c4-who span { gap:.5em; padding:.35em 1em .35em .5em; border:3px solid var(--ink); background:var(--panel); font-weight:700; } body.tv .c4-who span.turn { background:#fff; color:var(--dark); box-shadow:0 0 0 4px #ffd23f; } body.tv .c4-who i { width:1.5em; height:1.5em; border:3px solid var(--ink); }
      body.tv .c4 .g-actions { padding:0; gap:14px; } body.tv .c4 .g-actions .btn { min-height:clamp(46px, 7vh, 76px); padding:4px clamp(18px, 2.2vw, 40px); font-size:clamp(17px, 2.8vh, 32px); } body.tv .c4 .tvl-strip { margin:0; font-size:clamp(14px, 2.2vh, 24px); }
      @media (orientation:landscape) { body.tv .c4 { display:grid; grid-template-columns:minmax(0, 1fr) auto minmax(0, 1fr); grid-template-rows:auto minmax(0, auto) auto auto; align-content:center; justify-items:center; align-items:center; } body.tv .c4 > :not(.c4-who) { grid-column:1 / -1; } body.tv .c4 > .c4-board { grid-column:2; grid-row:2; width:min(54vw, calc((100vh - 245px) * 1.16)); } body.tv .c4.ended > .c4-board { width:min(54vw, calc((100vh - 325px) * 1.16)); }
        body.tv .c4-who { display:contents; } body.tv .c4-who span { grid-row:2; max-width:100%; flex-direction:column; text-align:center; padding:.7em .8em; border-radius:1em; gap:.4em; overflow-wrap:anywhere; } body.tv .c4-who span:first-child { grid-column:1; } body.tv .c4-who span:last-child { grid-column:3; } body.tv .c4-who i { width:3em; height:3em; } }
      @media (orientation:landscape) and (max-height:480px) { body.tv .c4 { gap:5px; padding:5px 12px; } body.tv .c4 > .c4-board { width:min(50vw, calc((100vh - 118px) * 1.16)); } body.tv .c4.ended > .c4-board { width:min(50vw, calc((100vh - 196px) * 1.16)); } body.tv .c4 .g-status { font-size:20px; } body.tv .c4-who { font-size:16px; } body.tv .c4-who i { width:2em; height:2em; } body.tv .c4 .g-actions .btn { min-height:40px; font-size:16px; } }
      @media (orientation:portrait) { body.tv .c4 .g-status { font-size:min(5.2vh, 7.4vw); } body.tv .c4-board { width:min(94vw, 62vh); } body.tv .c4.ended > .c4-board { width:min(94vw, 54vh); } body.tv .c4-who span { flex:1; } body.tv .c4-who { width:100%; } }
    </style>
    <div class="c4">
      <div class="g-status" id="cst"></div>
      <div class="c4-board" id="cb"></div>
      <div class="c4-who" id="cwho"></div>
      <div class="g-actions" id="cact"></div>
      <div id="cstrip"></div>
    </div>`;
  const q = (id) => root.querySelector('#' + id);
  const isScreen = () => document.body.classList.contains('tv'), waiting = () => !v || v.phase === 'waiting';
  const lobby = GN.screenLobby(api, { logo: 'CONNECT FOUR', tagline: 'Drop discs, line up four.', rerender: () => render(false),
    theme: { ink: '#10224f', shadow: '#0a1a44', accent: '#d31560', soft: '#c9d8ff', mute: '#4a5b8a', logo2: '#ffd23f', faint: '#7d8cb5', bg: 'linear-gradient(#1d47a0, #0f2357)' } });
  const cover = lobby.cover(root);
  const COLS = 7, ROWS = 6;
  const cells = [];
  for (let c = 0; c < COLS; c++) {
    const col = document.createElement('button');
    col.className = 'c4-col';
    col.setAttribute('aria-label', `Column ${c + 1}`);
    col.onclick = () => {
      if (v && v.phase === 'play' && v.turn === api.seat) { api.send({ a: 'drop', col: c }); }
    };
    for (let r = 0; r < ROWS; r++) {
      const d = document.createElement('div');
      d.className = 'c4-cell';
      col.append(d);
      cells[r * COLS + c] = d;
    }
    q('cb').append(col);
  }
  let v = null, overEl = null;

  function render(animate) {
    cover(isScreen() && waiting());
    if (!v) return;
    const me = api.seat;
    const win = new Set(v.line);
    v.board.forEach((val, i) => {
      const el = cells[i];
      el.className = 'c4-cell' + (val >= 0 ? ` p${val}` : '') + (win.has(i) ? ' win' : '');
    });
    if (animate && v.last) {
      const el = cells[v.last.row * COLS + v.last.col];
      el.style.setProperty('--from', `${-(v.last.row + 1) * 115}%`);
      el.classList.add('drop');
    }
    q('cb').classList.toggle('mine', v.phase === 'play' && v.turn === me);
    const nm = (s) => api.esc(api.nameOfSeat(s));
    q('cwho').innerHTML = [0, 1].map((s) => `<span class="${v.phase === 'play' && v.turn === s ? 'turn' : ''}"><i style="background:var(--p${s})"></i>${nm(s)}${s === me ? ' (you)' : ''}</span>`).join('');
    const st = q('cst');
    if (v.phase === 'play') st.innerHTML = v.turn === me ? 'Your turn <small>Tap a column</small>' : `${nm(v.turn)}'s turn`;
    else st.innerHTML = '';
    const over = v.phase === 'over', again = over ? api.againHtml() : '', strip = over ? lobby.strip() : '';
    if (over) st.innerHTML = v.winner === 2 ? "It's a draw" : v.winner === me ? 'You win! 🎉' : `${isScreen() ? '🏆 ' : ''}${nm(v.winner)} wins`;
    root.querySelector('.c4').classList.toggle('ended', over);
    if (q('cact').dataset.h !== again) { q('cact').dataset.h = again; q('cact').innerHTML = again; }
    if (q('cstrip').dataset.h !== strip) { q('cstrip').dataset.h = strip; q('cstrip').innerHTML = strip; }
  }

  return {
    update(nv, prev) {
      const newMove = nv.last && (!prev || !prev.last || prev.last.n !== nv.last.n);
      v = nv;
      if (newMove) api.sound('drop');
      if (prev && prev.phase === 'play' && v.phase === 'over') api.sound(v.winner === api.seat || (api.seat < 0 && v.winner !== 2) ? 'win' : v.winner === 2 ? 'score' : 'lose');
      if (prev && prev.phase !== 'play' && v.phase === 'play' && v.turn === api.seat) api.vibrate(40);
      if (newMove && v.phase === 'play' && v.turn === api.seat) api.vibrate(30);
      render(newMove);
    },
    room() { render(false); },
    ownLobby: () => isScreen() && waiting(),
    destroy() { lobby.destroy(); },
  };
});
