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
      /* the shared screen: both seas, side by side or one above the other */
      .bst { position:absolute; inset:0; display:none; flex-direction:column; gap:1.4vh; padding:1.4vh 2vw; font-family:Fredoka, system-ui; background:linear-gradient(#0c3c63, #071f38); overflow:hidden; } body.tv .bst { display:flex; } body.tv .bs { display:none; }
      .bst h2 { flex:none; margin:0; text-align:center; font-size:clamp(22px, 4.8vh, 60px); font-weight:700; line-height:1.15; } .bst .seas { flex:1; min-height:0; display:flex; gap:3vw; justify-content:center; align-items:stretch; }
      .bst { --s:min(42vw, calc(100vh - 335px)); } .bst .sea { align-self:flex-start; width:var(--s); display:flex; flex-direction:column; gap:.9vh; }
      .bst .hd { display:flex; align-items:center; gap:.5em; padding:.2em .7em; border-radius:.7em; border:3px solid var(--ink); background:var(--panel); font-size:clamp(17px, 3.2vh, 40px); font-weight:700; } .bst .hd span { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .bst .hd small span { display:inline; } .bst .hd small { flex:none; font-size:.68em; font-weight:600; opacity:.85; } .bst .sea.aim .hd { background:#ffd23f; color:var(--dark); } .bst .sea.won .hd { background:#4ade80; color:var(--dark); }
      .bst .bs-board { width:var(--s); gap:max(1px, .25vmin); padding:max(3px, .5vmin); border:3px solid var(--ink); border-radius:max(10px, 1.6vmin); touch-action:auto; } .bst .bs-c { border-radius:max(3px, .6vmin); font-size:calc(var(--s) * .055); cursor:default; } .bst .bs-c.ship { background:#8fa4b8; }
      .bst .fleet { display:flex; flex-wrap:wrap; gap:.4em; justify-content:center; font-size:clamp(11px, 1.8vh, 22px); font-weight:600; } .bst .fleet span { padding:.1em .7em; border-radius:99px; background:rgba(0,0,0,.28); } .bst .fleet .dead { background:#8c2335; text-decoration:line-through; }
      .bst .g-actions { flex:none; padding:0; gap:14px; } .bst .g-actions .btn { min-height:clamp(46px, 7vh, 76px); padding:4px clamp(18px, 2.2vw, 40px); font-size:clamp(17px, 2.8vh, 32px); } .bst .tvl-strip { margin:0; font-size:clamp(14px, 2.2vh, 24px); }
      .bst.tall .seas { flex-direction:column; align-items:center; justify-content:center; gap:1.2vh; } .bst.tall .sea { align-self:center; } .bst.tall .fleet { display:none; } .bst.tall .hd { font-size:min(3vh, 5vw); padding:.15em .6em; } .bst.tall h2 { font-size:min(4.6vh, 7vw); }
      @media (orientation:landscape) and (max-height:480px) { .bst { gap:4px; padding:4px 12px; } .bst h2 { font-size:19px; } .bst .fleet, .bst .hd .w { display:none; } .bst .sea { gap:4px; } .bst .hd { font-size:15px; padding:1px 8px; border-width:2px; } .bst .g-actions .btn { min-height:40px; font-size:16px; } }
    </style>
    <div class="bs">
      <div class="g-status" id="bst"></div>
      <div class="bs-label" id="bl1"></div>
      <div class="bs-board big" id="b1"></div>
      <div class="bs-fleet" id="bfleet"></div>
      <div class="g-actions" id="bact"></div>
      <div class="bs-label" id="bl2"></div>
      <div class="bs-board mini" id="b2"></div>
    </div>
    <div class="bst" id="bst2"></div>`;
  const q = (id) => root.querySelector('#' + id);
  let v = null, sel = null, overEl = null;
  const isScreen = () => document.body.classList.contains('tv'), waiting = () => !v || v.phase === 'waiting';
  const lobby = GN.screenLobby(api, { logo: 'BATTLESHIP', tagline: 'Hide your fleet, hunt theirs.', rerender: () => render(),
    theme: { ink: '#0b2a47', shadow: '#041a30', accent: '#c2255c', soft: '#c3dcf2', mute: '#4a6c8a', logo2: '#ffd23f', faint: '#7f9cb5', bg: 'linear-gradient(#0e4a7a, #072440)' } });
  const cover = lobby.cover(root);
  let shownAt = ''; // the last shot the shared screen has drawn

  // the shared screen: who's shooting at whom, and what has gone down so far
  function renderTv() {
    const nm = (s) => api.esc(api.nameOfSeat(s)), over = v.phase === 'over', placing = v.phase === 'placing', l = v.last;
    const title = placing ? (v.ready.some(Boolean) ? `Waiting for ${nm(v.ready[0] ? 1 : 0)} to place their ships` : 'Place your ships on your phones') : over ? `🏆 ${nm(v.winner)} wins` : `🎯 ${nm(v.turn)} is aiming…`;
    const sea = (i) => {
      const s = v.seas[i], cls = new Array(N * N).fill('bs-c');
      for (const sh of s.ships) for (const [x, y] of cellsOf(sh)) cls[y * N + x] += sh.sunk ? ' sunk' : ' ship';
      for (const k of s.shots) cls[k.y * N + k.x] += k.hit ? ' hit' : ' miss';
      if (l && l.by === 1 - i && !placing) cls[l.y * N + l.x] += ' pulse';
      const dead = new Set(s.ships.filter((sh) => sh.sunk).map((sh) => sh.i));
      return `<div class="sea ${v.phase === 'battle' && v.turn === i ? 'aim' : ''} ${over && v.winner === i ? 'won' : ''}"><div class="hd"><span ${api.napSeat(i)}>${nm(i)}</span><small>${placing ? (v.ready[i] ? 'Ready ✓' : 'Placing…') : `${s.left}<span class="w"> ship${s.left === 1 ? '' : 's'}</span> left`}</small></div>
        <div class="bs-board">${cls.map((c) => `<i class="${c}"></i>`).join('')}</div><div class="fleet">${v.names.map((n, k) => `<span class="${dead.has(k) ? 'dead' : ''}">${n}</span>`).join('')}</div></div>`;
    };
    const html = `<h2>${title}</h2><div class="seas">${sea(0)}${sea(1)}</div>${over ? `<div class="g-actions">${api.againHtml()}</div>${lobby.strip()}` : ''}`, el = q('bst2');
    el.classList.toggle('ended', over);
    if (html !== shownAt) { shownAt = html; el.innerHTML = html; fit(); }
  }
  // both seas as big as the screen allows: side by side on a wide one, one above the other on a tall one
  function fit() {
    const el = q('bst2'), box = el.querySelector('.seas'); if (!box || !el.clientHeight) return;
    el.classList.toggle('tall', el.clientHeight > el.clientWidth);
    const sea = box.firstElementChild, tall = el.classList.contains('tall'), W = box.clientWidth, H = box.clientHeight, css = getComputedStyle(box), gap = parseFloat(tall ? css.rowGap : css.columnGap) || 0;
    for (let i = 0; i < 2; i++) { const more = sea.offsetHeight - sea.querySelector('.bs-board').offsetHeight; el.style.setProperty('--s', Math.max(90, Math.floor(tall ? Math.min(W, (H - gap) / 2 - more) : Math.min((W - gap) / 2, H - more))) + 'px'); }
  }
  const watchSize = new ResizeObserver(fit); watchSize.observe(q('bst2'));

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
    cover(isScreen() && waiting());
    if (!v) return;
    if (isScreen()) { if (!waiting() && v.seas) renderTv(); return; }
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
        <div class="g-again"></div><button class="btn block" data-x>See boards</button></div>`;
      overEl.querySelector('[data-x]').onclick = () => { overEl.style.display = 'none'; };
      root.append(overEl);
      api.sound(won || me < 0 ? 'win' : 'lose');
    } else if (v.phase !== 'over' && overEl) { overEl.remove(); overEl = null; }
    if (overEl) { const g = overEl.querySelector('.g-again'), h = api.againHtml(); if (g.dataset.h !== h) { g.dataset.h = h; g.innerHTML = h; } act.innerHTML = h; }
  }

  return {
    update(nv, prev) {
      if (prev && nv.phase !== prev.phase) sel = null;
      v = nv;
      const l = v.last;
      if (isScreen() && prev && prev.phase === 'battle' && v.phase === 'over') setTimeout(() => api.sound('win'), 500);
      if (l && (!prev || !prev.last || prev.last.n !== l.n)) {
        const mine = l.by === v.you;
        api.sound(l.hit ? 'boom' : 'splash');
        if (l.hit && !mine) api.vibrate(l.sunk >= 0 ? [80, 60, 160] : 60);
        if (l.sunk >= 0) api.toast(v.you < 0 ? `${api.nameOfSeat(l.by)} sank ${api.nameOfSeat(1 - l.by)}'s ${l.name}! 💥` : mine ? `You sank their ${l.name}! 💥` : `Your ${l.name} was sunk`);
      }
      render();
    },
    room() { render(); },
    ownLobby: () => isScreen() && waiting(),
    destroy() { watchSize.disconnect(); lobby.destroy(); },
  };
});
