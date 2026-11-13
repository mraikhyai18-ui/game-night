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
    </style>
    <div class="c4">
      <div class="g-status" id="cst"></div>
      <div class="c4-board" id="cb"></div>
      <div class="c4-who" id="cwho"></div>
      <div class="g-actions" id="cact"></div>
    </div>`;
  const q = (id) => root.querySelector('#' + id);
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
    q('cact').innerHTML = '';
    if (v.phase === 'over') {
      const draw = v.winner === 2, won = v.winner === me;
      st.innerHTML = draw ? "It's a draw" : `${won ? 'You win! 🎉' : `${nm(v.winner)} wins`}`;
      if (me >= 0) {
        const b = document.createElement('button');
        b.className = 'btn primary'; b.textContent = 'Rematch'; b.onclick = () => api.send({ a: 'rematch' });
        q('cact').append(b);
      }
    }
  }

  return {
    update(nv, prev) {
      const newMove = nv.last && (!prev || !prev.last || prev.last.n !== nv.last.n);
      v = nv;
      if (newMove) api.sound('drop');
      if (prev && prev.phase === 'play' && v.phase === 'over') api.sound(v.winner === api.seat ? 'win' : v.winner === 2 ? 'score' : 'lose');
      if (prev && prev.phase !== 'play' && v.phase === 'play' && v.turn === api.seat) api.vibrate(40);
      if (newMove && v.phase === 'play' && v.turn === api.seat) api.vibrate(30);
      render(newMove);
    },
    room() { render(false); },
    destroy() {},
  };
});
