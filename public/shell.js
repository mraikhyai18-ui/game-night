'use strict';
// App shell: game menu, joining rooms, the waiting/lobby panel, sounds. Each game is a module
// that registers with GN.register(id, factory) and only draws its own play area.
window.GN = (() => {
  const $ = (id) => document.getElementById(id);
  const factories = {};
  let games = [];
  let ws = null;
  let me = null;           // my client id
  let room = null;         // latest room info
  let view = null;         // latest game view
  let current = null;      // mounted module instance
  let currentType = null;
  let rtt = 0;
  let pickedGame = null;
  let screenGame = null;      // set when this page is a big screen hosting a game
  let screenFallback = false; // a refreshed big screen whose room is gone opens a new one

  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- sound & haptics ----------
  const audio = {
    ctx: null,
    unlock() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch {}
    },
    tone(freq, dur, type = 'sine', vol = 0.15, slide = 0) {
      const a = this.ctx; if (!a) return;
      const o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, a.currentTime);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), a.currentTime + dur);
      g.gain.setValueAtTime(vol, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
      o.connect(g).connect(a.destination);
      o.start(); o.stop(a.currentTime + dur);
    },
    noise(dur, vol = 0.2) {
      const a = this.ctx; if (!a) return;
      const b = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const s = a.createBufferSource(), g = a.createGain();
      s.buffer = b; g.gain.value = vol; s.connect(g).connect(a.destination); s.start();
    },
  };
  const SOUNDS = {
    hit: () => audio.tone(720 + Math.random() * 120, 0.07, 'triangle', 0.25),
    tap: () => audio.tone(540, 0.05, 'triangle', 0.15),
    wall: () => audio.tone(320, 0.05, 'square', 0.06),
    score: () => { audio.tone(520, 0.12); setTimeout(() => audio.tone(780, 0.18), 110); },
    win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => audio.tone(f, 0.2), i * 130)),
    lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => audio.tone(f, 0.25, 'triangle'), i * 160)),
    splash: () => { audio.noise(0.25, 0.12); audio.tone(300, 0.2, 'sine', 0.06, 0.5); },
    boom: () => { audio.noise(0.45, 0.35); audio.tone(110, 0.4, 'sawtooth', 0.15, 0.4); },
    drop: () => audio.tone(260, 0.12, 'sine', 0.25, 0.6),
    go: () => audio.tone(880, 0.25, 'square', 0.12),
    bad: () => audio.tone(160, 0.3, 'sawtooth', 0.12),
    kick: () => { audio.tone(180, 0.08, 'sine', 0.35, 0.5); audio.noise(0.05, 0.15); },
    perfect: () => { audio.tone(988, 0.08, 'triangle', 0.2); setTimeout(() => audio.tone(1318, 0.12, 'triangle', 0.2), 70); },
  };
  const sound = (n) => { try { SOUNDS[n] && SOUNDS[n](); } catch {} };
  // only buzz phones someone has actually touched (TV screens and idle tabs stay quiet)
  const vibrate = (p) => { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); } catch {} };

  let toastTimer = 0;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // ---------- networking ----------
  function connect(onOpen) {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}/ws`);
    ws.onopen = onOpen;
    ws.onmessage = (e) => handle(JSON.parse(e.data));
    ws.onclose = () => {
      ws = null;
      if (!$('room').classList.contains('hidden')) goHome('Lost connection to the host. Is the server still running?');
    };
    ws.onerror = () => { $('err').textContent = 'Could not reach the host.'; };
  }
  function rawSend(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }

  function join(msg) {
    const name = msg.name || $('name').value.trim() || 'Player';
    if (!msg.name) { try { localStorage.setItem('gn-name', name); } catch {} }
    $('err').textContent = '';
    audio.unlock();
    msg = { t: 'join', name, ...msg };
    if (ws && ws.readyState === 1) rawSend(msg); else connect(() => rawSend(msg));
  }

  function handle(m) {
    switch (m.t) {
      case 'joined':
        screenFallback = false;
        me = m.you;
        enterRoom(m.game, m.code);
        break;
      case 'room':
        room = m;
        if (m.game !== currentType) enterRoom(m.game, m.code);
        renderPanel();
        current && current.room && current.room(room);
        break;
      case 'v': {
        const prev = view;
        view = m;
        if (current) current.update(view, prev);
        renderPanel(); // after the game has seen the view (it may draw its own lobby)
        break;
      }
      case 'toast': toast(m.msg); break;
      case 'left': toast(`${m.name} left`); break;
      case 'error':
        if (screenFallback) { screenFallback = false; openScreen(screenGame); break; }
        $('err').textContent = m.msg; toast(m.msg); break;
      case 'pong': rtt = performance.now() - m.ts; $('net').textContent = `${Math.round(rtt)} ms`; break;
    }
  }
  setInterval(() => rawSend({ t: 'ping', ts: performance.now() }), 2000);

  // ---------- module API ----------
  const api = {
    // 't' routes the message, so a game can never overwrite it
    send: (o) => rawSend({ ...o, t: 'g' }),
    get me() { return me; },
    get room() { return room; },
    get seat() { const m = room && room.members.find((x) => x.id === me); return m ? m.seat : -1; },
    get isHost() { return !!room && room.host === me; },
    nameOf(id) { const m = room && room.members.find((x) => x.id === id); return m ? m.name : 'Player'; },
    nameOfSeat(s) { const m = room && room.members.find((x) => x.seat === s); return m ? m.name : '—'; },
    members() { return room ? room.members : []; },
    toast, sound, vibrate, esc,
    // a host-chosen setting declared in the game's meta.settings (falls back to its default)
    setting(key) { const d = room && room.meta.settings && room.meta.settings[key]; return room && room.settings && key in room.settings ? room.settings[key] : d ? d.def : undefined; },
    // the settings as chips: the host can change them (not on the TV); everyone else sees the choice
    settingsHtml(where) {
      const defs = room && room.meta.settings;
      if (!defs) return '';
      const host = room.host === me && where !== 'tv';
      return Object.entries(defs).map(([k, d]) => {
        const cur = api.setting(k);
        const opt = d.options.find((o) => String(o.v) === String(cur)) || d.options[0];
        return host
          ? `<div class="gset"><h4>${esc(d.label)}${d.hint ? `<small>${esc(d.hint)}</small>` : ''}</h4><div class="opts">${d.options.map((o) => `<button data-set="${esc(k)}" data-v="${esc(String(o.v))}" class="${String(o.v) === String(cur) ? 'on' : ''}" aria-pressed="${String(o.v) === String(cur)}">${esc(o.label)}</button>`).join('')}</div></div>`
          : `<div class="gset"><h4>${esc(d.label)}</h4><span class="ro">${esc(opt.long || opt.label)}</span></div>`;
      }).join('');
    },
    leave: () => { rawSend({ t: 'leave' }); goHome(); },
  };

  function register(id, factory) { factories[id] = factory; }
  // one handler for every settings chip, wherever a game shows them
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-set]');
    if (!b || !room || room.host !== me) return;
    rawSend({ t: 'set', key: b.dataset.set, v: b.dataset.v });
    sound('tap');
  });

  // ---------- screens ----------
  function enterRoom(type, code) {
    $('home').classList.add('hidden');
    $('room').classList.remove('hidden');
    closeSheet();
    const meta = games.find((g) => g.id === type) || { name: type, icon: '' };
    $('roomTitle').textContent = `${meta.icon} ${meta.name}`;
    $('roomCode').textContent = code;
    // a big screen keeps tv=1 (and which game it hosts) so a refresh rejoins as the screen, not as a player
    const tvq = document.body.classList.contains('tv') ? `&tv=1${screenGame ? `&screen=${screenGame}` : ''}` : '';
    try { history.replaceState(null, '', `?room=${code}${tvq}`); } catch {}
    if (currentType !== type) {
      if (current && current.destroy) current.destroy();
      $('mount').innerHTML = '';
      view = null;
      currentType = type;
      current = factories[type] ? factories[type]($('mount'), api) : null;
    }
  }

  function goHome(err) {
    if (current && current.destroy) current.destroy();
    current = null; currentType = null; room = null; view = null;
    document.body.classList.remove('tv'); screenGame = null;
    $('mount').innerHTML = '';
    $('room').classList.add('hidden');
    $('home').classList.remove('hidden');
    $('panel').classList.add('hidden');
    $('err').textContent = err || '';
    try { history.replaceState(null, '', location.pathname); } catch {}
    refreshTables();
  }

  // Waiting / lobby panel shared by every game
  let panelKey = '';
  function renderPanel() {
    if (!room) return;
    const meta = room.meta;
    const phase = view && view.phase;
    const own = current && current.ownLobby && current.ownLobby();
    const show = (phase === 'waiting' || phase === 'lobby' || !view) && !own;
    $('panel').classList.toggle('hidden', !show);
    if (!show) { panelKey = ''; return; }
    const players = room.members.filter((m) => m.seat >= 0);
    const watchers = room.members.filter((m) => m.seat < 0);
    // a game can add its own lobby settings under the player list (e.g. Kithba's categories)
    const extra = current && current.panelExtra ? current.panelExtra() : '';
    // ...or draw the player list itself (Khamsa shows it as teams)
    const roster = current && current.panelPlayers ? current.panelPlayers() : '';
    const key = JSON.stringify([room.members, room.host, phase, me, extra, roster, room.settings]);
    if (key === panelKey) return;
    panelKey = key;
    const link = `${location.host}/?room=${room.code}`;
    const canStart = meta.hostStart && players.length >= meta.min;
    let action = '';
    if (meta.hostStart) {
      const free = room.members.filter((m) => m.seat >= 0).length < meta.max;
      const botBtn = meta.bots && room.host === me ? `<button class="btn block" id="addBot" ${free ? '' : 'disabled'} style="margin-bottom:8px">🤖 Add computer player</button>` : '';
      if (room.host === me) {
        action = botBtn + `<button class="btn primary block" id="startBtn" ${canStart ? '' : 'disabled'}>${room.screen ? 'Everybody\'s in — start' : players.length === 1 && meta.min === 1 ? 'Start solo' : 'Start game'}</button>
          ${room.screen ? '<div class="hint">⭐ You\'re the VIP: you start the game.</div>' : ''}
          <div class="hint">${players.length < meta.min ? `Need ${meta.min - players.length} more player${meta.min - players.length > 1 ? 's' : ''}.` : `Up to ${meta.max} players. Others can still join.`}</div>`;
      } else action = `<div class="hint">Waiting for ${esc(api.nameOf(room.host))} to start…</div>`;
    } else {
      action = `<div class="hint">Starts automatically when ${meta.max} players are in.</div>`;
    }
    const li = (m) => `<li>${m.id === room.host && meta.hostStart ? '👑' : m.bot ? '' : '•'} ${esc(m.name)}${m.id === me ? ' <b>(you)</b>' : ''}<span class="tag">${m.bot ? 'computer' : m.tv ? 'big screen' : m.seat >= 0 ? 'playing' : 'watching'}</span>${m.bot && room.host === me ? `<button class="x" data-rm="${m.id}" aria-label="Remove">✕</button>` : ''}</li>`;
    $('panelBox').innerHTML = `
      <div class="big">${meta.icon}</div>
      <h2>${meta.hostStart ? 'Lobby' : 'Waiting for an opponent'}</h2>
      <div class="hint">Others join with code</div>
      <div class="codeBig">${esc(room.code)}</div>
      <div class="link">or open ${esc(link)}</div>
      ${roster}
      ${roster && !watchers.length ? '' : `<ul>${roster ? '' : players.map(li).join('')}${watchers.map(li).join('')}</ul>`}
      ${extra}
      ${api.settingsHtml('panel')}
      ${action}
      ${room.screen ? '<div class="hint" style="margin-top:14px">📺 Watch the big screen — your phone is your controller.</div>' : ''}
      ${meta.tv && !room.members.some((m) => m.tv) ? `<div class="hint" style="margin-top:14px">📺 Got a TV or laptop? Open <b style="user-select:all;-webkit-user-select:all">${esc(location.host)}/?room=${esc(room.code)}&amp;tv=1</b> on it to show the game on the big screen.</div>` : ''}`;
    const sb = $('startBtn');
    if (sb) sb.onclick = () => { audio.unlock(); api.send({ a: 'start' }); };
    const ab = $('addBot');
    if (ab) ab.onclick = () => rawSend({ t: 'bot', op: 'add' });
    $('panelBox').onclick = (e) => { if (current && current.panelClick) current.panelClick(e); };
    $('panelBox').querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => rawSend({ t: 'bot', op: 'remove', id: Number(b.dataset.rm) }); });
  }

  // ---------- home ----------
  function openSheet(g) {
    pickedGame = g;
    $('shIc').textContent = g.icon;
    $('shName').textContent = g.name;
    $('shBlurb').textContent = `${g.blurb} ${g.min === g.max ? `${g.max} players.` : `${g.min}–${g.max} players.`}`;
    $('sheet').classList.remove('hidden');
    $('sheetBack').classList.remove('hidden');
  }
  function closeSheet() { $('sheet').classList.add('hidden'); $('sheetBack').classList.add('hidden'); }
  $('sheetBack').onclick = closeSheet;
  $('shCancel').onclick = closeSheet;
  $('shQuick').onclick = () => join({ mode: 'quick', game: pickedGame.id });
  $('shCreate').onclick = () => join({ mode: 'create', game: pickedGame.id });
  $('joinBtn').onclick = () => {
    const code = $('code').value.trim().toUpperCase();
    if (code.length !== 4) { $('err').textContent = 'Room codes are 4 characters.'; return; }
    join({ mode: 'code', code });
  };
  $('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('joinBtn').click(); });
  $('leave').onclick = () => api.leave();

  // ---------- big screen (Jackbox-style): this page hosts the room and shows a QR code ----------
  function openScreen(game) {
    screenGame = game;
    document.body.classList.add('tv');
    join({ mode: 'screen', game, watch: true, name: '📺 Screen' });
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); } catch {} // keep the TV awake (needs https or localhost)
  }
  $('tvStart').onclick = () => openScreen('kithba');
  $('tvStartNk').onclick = () => openScreen('nukta');
  $('tvStartGolf').onclick = () => openScreen('golf');
  $('jhPlay').onclick = () => $('joinBtn').click();
  $('name').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !$('joinHero').classList.contains('hidden')) $('joinBtn').click(); });

  const SECTIONS = [
    { id: 'party', title: 'Party games', sub: 'Quick, physical, tap-and-go' },
    { id: 'board', title: 'Board games', sub: 'Sit down and plot. Computer players can fill empty seats.' },
  ];
  async function loadGames() {
    try { games = await (await fetch('/api/games')).json(); } catch { games = []; }
    const wrap = $('games');
    wrap.innerHTML = '';
    for (const sec of SECTIONS) {
      const list = games.filter((g) => (g.category || 'party') === sec.id);
      if (!list.length) continue;
      const h = document.createElement('div');
      h.className = 'sec-h';
      h.innerHTML = `<h3>${esc(sec.title)}</h3><span>${esc(sec.sub)}</span>`;
      const grid = document.createElement('div');
      grid.className = 'grid';
      grid.id = 'sec-' + sec.id;
      for (const g of list) {
        const b = document.createElement('button');
        b.className = 'card' + (sec.id === 'board' ? ' board' : '');
        b.dataset.game = g.id;
        b.innerHTML = `<span class="ic">${g.icon}</span><b>${esc(g.name)}</b><small>${esc(g.blurb)}</small>
          <span class="ppl">${g.min === g.max ? `${g.max} players` : `${g.min}–${g.max} players`}${g.bots ? ' · vs computer' : ''}</span>`;
        b.onclick = () => openSheet(g);
        grid.append(b);
      }
      wrap.append(h, grid);
    }
  }

  async function refreshTables() {
    if ($('home').classList.contains('hidden')) return;
    try {
      const list = await (await fetch('/api/rooms')).json();
      const ul = $('tables');
      ul.innerHTML = '';
      for (const r of list) {
        const g = games.find((x) => x.id === r.game) || { icon: '', name: r.game };
        const li = document.createElement('li');
        const label = document.createElement('span');
        label.textContent = `${g.icon} ${g.name} · ${r.players.join(', ') || 'empty'}${r.watching ? ` · ${r.watching} watching` : ''}`;
        const b = document.createElement('button');
        b.className = 'btn';
        b.textContent = r.open ? 'Join' : 'Watch';
        b.onclick = () => join({ mode: 'code', code: r.code });
        li.append(label, b);
        ul.append(li);
      }
      $('openWrap').classList.toggle('hidden', list.length === 0);
    } catch {}
  }
  setInterval(refreshTables, 3000);

  try { $('name').value = localStorage.getItem('gn-name') || ''; } catch {}
  const preset = new URLSearchParams(location.search).get('room');
  const params0 = new URLSearchParams(location.search);
  if (preset) $('code').value = preset.toUpperCase();
  if (preset && params0.get('tv') !== '1') {
    // arrived from a QR code or shared link: make joining one obvious step
    $('jhCode').textContent = preset.toUpperCase();
    $('joinHero').classList.remove('hidden');
    // name box goes inside the card, above Play; the "host on a big screen" pitch isn't for this phone
    const lab = document.querySelector('label[for="name"]');
    $('joinHero').insertBefore(lab, $('jhPlay')); $('joinHero').insertBefore($('name'), $('jhPlay'));
    lab.style.marginTop = '12px';
    $('tvSec').classList.add('hidden');
    setTimeout(() => { if (!$('name').value) try { $('name').focus(); } catch {} }, 100);
  }
  loadGames().then(() => {
    refreshTables();
    // big-screen mode: ?room=CODE&tv=1 joins as a watch-only display
    const params = new URLSearchParams(location.search);
    const sg = params.get('screen');
    if (preset && params.get('tv') === '1') {
      document.body.classList.add('tv');
      if (sg) { screenGame = sg; screenFallback = true; }
      join({ mode: 'code', code: preset.toUpperCase(), watch: true, name: '📺 Screen' });
    } else if (sg) openScreen(sg); // e.g. a bookmark: /?screen=kithba

  });
  document.addEventListener('pointerdown', () => audio.unlock(), { once: true });

  return { register, api, get view() { return view; }, get room() { return room; } };
})();
