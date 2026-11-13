'use strict';
GN.register('battleship', (root, api) => {
  const N = 10;
  root.innerHTML = `
    <style>
      .bs { position:absolute; inset:0; overflow:auto; display:flex; flex-direction:column; align-items:center; padding-bottom:16px; }
      .bs-board { display:grid; grid-template-columns: repeat(10, 1fr); gap:2px; background:#0b2a47; padding:3px; border-radius:10px;
        border:1px solid var(--line); touch-action: manipulation; }
      .bs-board.big { width: min(94vw, 58vh, 440px); }
      .bs-board.mini { width: min(52vw, 26vh, 220px); gap:1px; padding:2px; }
      .bs-c { aspect-ratio: 1; background: var(--sea); border-radius: 3px; border: 0; padding: 0; position: relative; display:grid; place-items:center;
        font-size: min(3.6vw, 18px); line-height: 1; color: #fff; }
      .bs-board.mini .bs-c { border-radius: 2px; font-size: 8px; }
      .bs-board.fire .bs-c:not(.shot) { cursor: crosshair; }
      .bs-board.fire .bs-c:not(.shot):active { background: #2a6aa8; }
      .bs-c.ship { background: #8fa4b8; }
      .bs-c.sel { background: var(--accent); }
      .bs-c.sunk { background: #5b2733; }
      .bs-c.miss::after { content:''; width:28%; height:28%; border-radius:50%; background: rgba(255,255,255,0.55); }
      .bs-c.hit { background: var(--bad); }
      .bs-c.hit::after { content:'✕'; font-weight:900; }
      .bs-c.sunk.hit { background: #8c2335; }
      .bs-label { font-size:12px; color:var(--muted); margin:10px 0 4px; text-transform:uppercase; letter-spacing:.08em; }
      .bs-fleet { display:flex; gap:6px; flex-wrap:wrap; justify-content:center; font-size:12px; color:var(--muted); margin-top:6px; }
      .bs-fleet span { padding:3px 8px; border:1px solid var(--line); border-radius:999px; }
      .bs-fleet span.dead { text-decoration: line-through; opacity:.45; }
    </style>
    <div class="bs">
      <div class="g-status" id="bst"></div>
      <div class="bs-label" id="bl1"></div>
      <div class="bs-board big" id="b1"></div>
      <div class="bs-fleet" id="bfleet"></div>
      <div class="g-actions" id="bact"></div>
      <div class="bs-label" id="bl2"></div>
      <div class="bs-board mini" id="b2"></div>
    </div>`;
  const q = (id) => root.querySelector('#' + id);
  let v = null, sel = null, overEl = null;

  function makeBoard(el, onTap) {
    el.innerHTML = '';
    const cells = [];
    for (let i = 0; i < N * N; i++) {
      const b = document.createElement('button');
      b.className = 'bs-c';
      b.setAttribute('aria-label', `${'ABCDEFGHIJ'[i % N]}${Math.floor(i / N) + 1}`);
      if (onTap) b.onclick = () => onTap(i % N, Math.floor(i / N));
      el.append(b); cells.push(b);
    }
    return cells;
  }
  const big = makeBoard(q('b1'), (x, y) => tapBig(x, y));
  const mini = makeBoard(q('b2'));

  const cellsOf = (s) => Array.from({ length: s.len }, (_, i) => [s.x + (s.dir ? 0 : i), s.y + (s.dir ? i : 0)]);
  const shipAt = (ships, x, y) => ships.findIndex((s) => cellsOf(s).some(([a, b]) => a === x && b === y));

  function tapBig(x, y) {
    if (!v) return;
    const me = v.you;
    if (v.phase === 'placing' && me >= 0 && !v.ready[me]) {
      const ships = v.my.ships;
      const hitShip = shipAt(ships, x, y);
      if (sel === null) { if (hitShip >= 0) { sel = hitShip; render(); } return; }
      if (hitShip === sel) { // rotate
        const s = ships[sel];
        api.send({ a: 'move', i: sel, x: s.x, y: s.y, dir: s.dir ? 0 : 1 });
        return;
      }
      if (hitShip >= 0) { sel = hitShip; render(); return; }
      const s = ships[sel];
      const nx = s.dir ? x : Math.min(x, N - s.len), ny = s.dir ? Math.min(y, N - s.len) : y;
      api.send({ a: 'move', i: sel, x: nx, y: ny, dir: s.dir });
      return;
    }
    if (v.phase === 'battle' && v.turn === me) {
      if (v.enemy.shots.some((s) => s.x === x && s.y === y)) return;
      api.sound('tap');
      api.send({ a: 'fire', x, y });
    }
  }

  function paint(cells, { ships = [], shots = [], sunk = [], selIdx = null }) {
    const sunkSet = new Set();
    for (const s of sunk) for (const [a, b] of cellsOf(s)) sunkSet.add(b * N + a);
    cells.forEach((c) => { c.className = 'bs-c'; });
    ships.forEach((s, i) => { for (const [a, b] of cellsOf(s)) cells[b * N + a].classList.add(i === selIdx ? 'sel' : 'ship'); });
    for (const k of sunkSet) cells[k].classList.add('sunk');
    for (const s of shots) { const c = cells[s.y * N + s.x]; c.classList.add('shot', s.hit ? 'hit' : 'miss'); }
  }

  function render() {
    if (!v) return;
    const me = v.you, opp = me >= 0 ? 1 - me : 1;
    const oppName = me >= 0 ? api.nameOfSeat(opp) : api.nameOfSeat(1);
    const st = q('bst'), act = q('bact');
    q('b1').classList.toggle('fire', v.phase === 'battle' && v.turn === me);
    act.innerHTML = '';
    const btn = (label, fn, cls = '') => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.textContent = label; b.onclick = fn; act.append(b); return b; };

    if (v.phase === 'placing') {
      const ready = me >= 0 && v.ready[me];
      st.innerHTML = me < 0 ? 'Players are placing ships…'
        : ready ? `Ready! <small>Waiting for ${api.esc(oppName)}${v.ready[opp] ? '' : ' to place their ships'}…</small>`
          : `Place your fleet <small>${sel === null ? 'Tap a ship, then tap where it goes. Tap it again to rotate.' : `Moving your ${v.names[sel]} — tap a square, or tap it to rotate`}</small>`;
      q('bl1').textContent = 'Your waters';
      paint(big, { ships: v.my.ships, selIdx: ready ? null : sel });
      q('bl2').textContent = ''; q('b2').style.display = 'none';
      q('bfleet').innerHTML = '';
      if (me >= 0) {
        if (!ready) btn('🔀 Shuffle', () => { sel = null; api.send({ a: 'random' }); });
        btn(ready ? 'Not ready' : 'Ready ✓', () => { sel = null; api.send({ a: 'ready' }); }, ready ? '' : 'primary');
      }
    } else {
      // battle or over: big = enemy waters, mini = mine
      const myTurn = v.turn === me;
      if (v.phase === 'battle') {
        st.innerHTML = me < 0 ? `${api.esc(api.nameOfSeat(v.turn))} is aiming…`
          : myTurn ? '🎯 Your turn — tap to fire' : `${api.esc(oppName)} is aiming… <small>Watch your fleet below</small>`;
      } else st.innerHTML = '';
      q('bl1').textContent = me < 0 ? `${api.nameOfSeat(1)}'s waters` : `${oppName}'s waters · ${v.enemy.left} ship${v.enemy.left === 1 ? '' : 's'} left`;
      paint(big, { ships: v.phase === 'over' ? v.enemy.sunk : [], shots: v.enemy.shots, sunk: v.enemy.sunk });
      q('b2').style.display = '';
      q('bl2').textContent = me < 0 ? `${api.nameOfSeat(0)}'s waters` : `Your fleet · ${v.myLeft} left`;
      paint(mini, { ships: v.my.ships, shots: v.my.hits, sunk: [] });
      const sunkIdx = new Set(v.enemy.sunk.map((s) => s.i));
      q('bfleet').innerHTML = v.names.map((n, i) => `<span class="${sunkIdx.has(i) ? 'dead' : ''}">${n}</span>`).join('');
      // highlight last shot
      if (v.last) {
        const onEnemy = v.last.by === me || (me < 0 && v.last.by === 0);
        const cells = onEnemy ? big : mini;
        const c = cells[v.last.y * N + v.last.x];
        c.classList.remove('pulse'); void c.offsetWidth; c.classList.add('pulse');
      }
    }

    if (v.phase === 'over' && !overEl) {
      const won = v.winner === me;
      overEl = document.createElement('div');
      overEl.className = 'g-over';
      overEl.innerHTML = `<div class="box"><h2>${me < 0 ? api.esc(api.nameOfSeat(v.winner)) + ' wins' : won ? 'Victory! ⚓' : 'Fleet lost'}</h2>
        <p>${me < 0 ? '' : won ? `You sank all of ${api.esc(oppName)}'s ships.` : `${api.esc(oppName)} found every ship. Their fleet is revealed.`}</p>
        <div class="g-actions" style="padding:0">${me >= 0 ? '<button class="btn primary" data-r>Rematch</button>' : ''}<button class="btn" data-x>See boards</button></div></div>`;
      overEl.querySelector('[data-x]').onclick = () => { overEl.style.display = 'none'; };
      const r = overEl.querySelector('[data-r]'); if (r) r.onclick = () => api.send({ a: 'rematch' });
      root.append(overEl);
      api.sound(won ? 'win' : 'lose');
      if (me >= 0) btn('Rematch', () => api.send({ a: 'rematch' }), 'primary');
    } else if (v.phase === 'over' && me >= 0) {
      btn('Rematch', () => api.send({ a: 'rematch' }), 'primary');
    } else if (v.phase !== 'over' && overEl) { overEl.remove(); overEl = null; }
  }

  return {
    update(nv, prev) {
      if (prev && nv.phase !== prev.phase) sel = null;
      v = nv;
      const l = v.last;
      if (l && (!prev || !prev.last || prev.last.n !== l.n)) {
        const mine = l.by === v.you;
        api.sound(l.hit ? 'boom' : 'splash');
        if (l.hit && !mine) api.vibrate(l.sunk >= 0 ? [80, 60, 160] : 60);
        if (l.sunk >= 0) api.toast(mine ? `You sank their ${l.name}! 💥` : `Your ${l.name} was sunk`);
      }
      render();
    },
    room() { render(); },
    destroy() {},
  };
});
