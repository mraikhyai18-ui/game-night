'use strict';
// App shell: game menu, joining rooms, the waiting/lobby panel, sounds. Each game is a module
// that registers with GN.register(id, factory) and only draws its own play area.
window.GN = (() => {
  const $ = (id) => document.getElementById(id);
  const factories = {};
  let games = [];
  let ws = null;
  let me = null;           // my client id
  let mine = null;         // the place to get back to if the connection drops: { key, code, game }, with watch for a shared screen. One that only shows the game has no key
  let room = null;         // latest room info
  let view = null;         // latest game view
  let current = null;      // mounted module instance
  let currentType = null;
  let rtt = 0;
  let pickedGame = null;
  let screenGame = null;      // set when this device hosts: which game
  let screenFallback = false; // a refreshed big screen whose room is gone opens a new one

  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- sound & haptics ----------
  const audio = {
    ctx: null,
    unlock() {
      if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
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
    chat: () => { audio.tone(660, 0.07, 'sine', 0.12); setTimeout(() => audio.tone(880, 0.09, 'sine', 0.12), 70); },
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

  // ---------- what this phone remembers (private browsing may refuse: then it just forgets) ----------
  const load = (where, key) => { try { return JSON.parse(window[where].getItem(key)); } catch { return null; } };
  const save = (where, key, v) => { try { if (v == null) window[where].removeItem(key); else window[where].setItem(key, JSON.stringify(v)); } catch {} };
  const TAB = 'sessionStorage', PHONE = 'localStorage'; // a tab's own seat survives a reload; the phone's last seat also survives closing the tab
  const SEAT = 'gn-seat', HOST = 'gn-host'; // a player's seat; a device that hosts. One browser can have both, in two tabs
  const phoneSeat = (slot = SEAT) => { const s = load(PHONE, slot); return s && s.key ? s : null; };
  function keepSeat(m) { // what the server calls this device from now on
    mine = { key: m.key, code: m.code, game: m.game, ...(m.tv ? { watch: true } : {}) };
    const [slot, other] = m.tv ? [HOST, SEAT] : [SEAT, HOST], old = phoneSeat(other);
    save(TAB, slot, m.key ? mine : null); save(TAB, other, null);
    if (m.key) save(PHONE, slot, mine);
    if (old && old.key === m.key) save(PHONE, other, null); // a player's device that has become the screen
  }
  function forgetSeat() {
    for (const slot of [SEAT, HOST]) { const p = phoneSeat(slot); if (p && mine && p.key === mine.key) save(PHONE, slot, null); save(TAB, slot, null); } // (it could be another tab's by now)
    mine = null;
  }

  // ---------- networking ----------
  let openTimer = 0, joining = null, joinTimer = 0;
  let heard = 0;           // when the server last said anything (Date.now(), like everything here: other clocks stop while a phone sleeps)
  function connect(hello) {
    hangUp();
    const s = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    openTimer = setTimeout(noAnswer, mine ? Math.min(10, 4 + tries * 2) * 1000 : 20000);
    s.onopen = () => { clearTimeout(openTimer); heard = Date.now(); hello(); };
    s.onmessage = (e) => { heard = Date.now(); handle(JSON.parse(e.data)); };
    s.onclose = lost;
  }
  function hangUp() { // done with this connection, whatever state it's in
    clearTimeout(openTimer);
    const s = ws; ws = null;
    if (s) { s.onopen = s.onmessage = s.onclose = null; try { s.close(); } catch {} }
  }
  function rawSend(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
  const ping = () => rawSend({ t: 'ping', ts: performance.now(), on: !document.hidden });

  function join(msg) {
    const name = msg.name || $('name').value.trim() || 'Player';
    if (!msg.name) { try { localStorage.setItem('gn-name', name); } catch {} }
    oops('');
    audio.unlock();
    msg = { t: 'join', name, ...msg };
    if (!msg.watch && !asNew && phoneSeat()) msg.key = phoneSeat().key; // still have a seat there? then it's that one
    joining = { msg, since: Date.now() };
    drawInvite();
    if (ws && ws.readyState === 1 && Date.now() - heard < 5000) rawSend(msg); else connect(() => rawSend(msg));
    clearTimeout(joinTimer);
    joinTimer = setTimeout(() => { if (joining && ws && ws.readyState === 1) connect(() => rawSend(msg)); }, 5000); // open, but no reply: that connection was no good
  }
  const answered = () => { joining = null; clearTimeout(joinTimer); drawInvite(); };
  function joinFailed() { // keep trying for a while: a free server that has gone to sleep needs about a minute to wake up
    const { msg, since } = joining, giveUp = Date.now() - since > 75000;
    const text = giveUp ? 'Could not reach the game. Check your connection and try again.' : 'Can\'t reach the game yet. Still trying…';
    if ($('err').textContent !== text) { oops(text); if (!invited()) toast(text); }
    clearTimeout(joinTimer);
    if (giveUp) answered(); else joinTimer = setTimeout(() => { if (joining) connect(() => rawSend(msg)); }, 2000);
  }

  // ---------- staying in the game ----------
  // iPhones cut the connection whenever the screen locks or another app comes to the front. The server keeps the seat for
  // five minutes, and this page takes it back by itself with the key it was given. Only Leave gives a seat up.
  let down = 0;            // when the connection went, 0 while all is well
  let tries = 0, retryTimer = 0;

  function lost() { // the connection has gone, or couldn't be made
    hangUp();
    if (!mine) { if (joining) joinFailed(); return; }
    if (!down) { down = Date.now(); tries = 0; }
    drawHold();
    clearTimeout(retryTimer);
    retryTimer = setTimeout(getBack, document.hidden ? 20000 : [0, 400, 1000, 2000][tries] ?? 3000); // hidden: no hurry, the seat is kept
    tries++;
  }
  function getBack() {
    if (!mine) return;
    if (!down) { down = Date.now(); tries = 0; }
    drawHold();
    connect(() => {
      if (mine.key) rawSend({ t: 'rejoin', key: mine.key, code: mine.code, take: true });
      else { screenFallback = !!screenGame; rawSend({ t: 'join', name: '📺 Screen', mode: 'code', code: mine.code, watch: true }); }
    });
  }
  // On some iPhones a page that has been in the background can't open a new connection, though everything else works (a
  // Safari bug). Reloading the page cures it, and the reloaded page comes straight back to this seat.
  async function noAnswer() {
    if (!mine || document.hidden) { lost(); return; }
    hangUp();
    const up = await Promise.race([fetch('/api/info', { cache: 'no-store' }).then((r) => r.ok, () => false), new Promise((r) => setTimeout(r, 2500))]);
    if (ws || !mine) return; // something else happened meanwhile
    const last = load(TAB, 'gn-reload') || 0;
    if (up && Date.now() - last > 30000 && (mine.watch || load(TAB, SEAT))) {
      save(TAB, 'gn-reload', Date.now());
      if (load(TAB, 'gn-reload') > last) { keepDraft(); location.reload(); return; }
    }
    lost();
  }
  function wake() { // back on the screen, or the network changed: is the connection still good?
    if (!mine || document.hidden) return;
    if (!ws || ws.readyState > 1) { tries = 0; clearTimeout(retryTimer); getBack(); return; }
    if (ws.readyState === 0) return; // busy connecting: that has its own time limit
    const s = ws, asked = Date.now();
    ping();
    setTimeout(() => { if (ws === s && heard < asked && mine) lost(); }, 2500);
  }
  let beat = Date.now();
  setInterval(() => {
    const now = Date.now(), slept = now - beat > 6000;
    beat = now;
    ping();
    if (awake) keepAwake(); // (it has a time limit)
    if (!mine || document.hidden) return;
    if (slept) wake(); // the phone was asleep, whatever the browser says
    else if (ws && ws.readyState === 1 && now - heard > 6500) lost(); // three pings went unanswered
  }, 2000);
  document.addEventListener('visibilitychange', () => {
    rawSend({ t: 'here', on: !document.hidden }); // Android phones stay connected in the background, so say so
    if (document.hidden) keepDraft(); else { touched = Date.now(); wake(); keepAwake(); }
  });
  window.addEventListener('pageshow', (e) => { if (e.persisted) wake(); });
  window.addEventListener('pagehide', () => keepDraft());
  window.addEventListener('online', wake);

  // half-typed answers survive a reconnect or a reload
  let draft = load(TAB, 'gn-draft');
  function keepDraft() {
    if (!current) return;
    const d = current.keep && current.keep();
    draft = d ? { game: currentType, d } : null;
    save(TAB, 'gn-draft', draft);
  }

  // Keep the screen on while playing. Needs https (or this computer itself), and browsers drop it when the page is hidden.
  // A phone nobody has touched for ten minutes may go to sleep after all: its battery matters more, and its seat is kept.
  let awake = null, asking = false, touched = Date.now();
  async function keepAwake() {
    if (!mine || document.hidden || !(mine.watch || Date.now() - touched < 600000)) {
      if (awake) { awake.release().catch(() => {}); awake = null; }
      return;
    }
    if (awake || asking || !navigator.wakeLock) return;
    asking = true;
    try {
      const lock = awake = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { if (awake === lock) awake = null; });
      if (!mine) keepAwake(); // left while it was being asked for
    } catch { /* e.g. battery saver */ }
    asking = false;
  }
  document.addEventListener('pointerup', () => { touched = Date.now(); if (!awake) keepAwake(); }, true); // (Safari wants a finished tap first)

  // the table chat (chat.js), made the first time a game has one
  let chatUi = null;
  const chat = () => chatUi || (chatUi = GN.chat(api, { send: rawSend, game: () => current }));

  function handle(m) {
    switch (m.t) {
      case 'joined':
        answered();
        screenFallback = false;
        me = m.you;
        keepSeat(m);
        document.body.classList.toggle('tv', !!m.tv);
        if (m.tv && m.key) screenGame = m.game;
        if (document.hidden) rawSend({ t: 'here', on: false });
        enterRoom(m.game, m.code, m.back || down);
        keepAwake();
        break;
      case 'room': {
        // who's away is drawn by the shell; games only redraw when something else about the table changed
        const key = JSON.stringify({ ...m, still: 0, countIn: 0, members: m.members.map(({ away, left, ...x }) => x) });
        const was = room;
        room = m; roomAt = Date.now();
        if (was && was.code === m.code && was.host !== me && m.host === me) toast(mine && mine.watch ? '👑 This screen runs the game now' : '👑 You\'re in charge now');
        if (m.game !== currentType) enterRoom(m.game, m.code);
        renderPanel();
        if (key !== roomKey) { roomKey = key; current && current.room && current.room(room); }
        drawAway(); drawWish();
        if (m.chat || chatUi) chat().room(m);
        break;
      }
      case 'chat': chat().state(m, mine ? mine.code : ''); break;
      case 'said': chat().said(m); break;
      case 'unsaid': chat().unsaid(m); break;
      case 'v': {
        const prev = view, before = prev && ['lobby', 'waiting'].includes(prev.phase);
        view = m;
        if (asked === 'qr' && before && !['lobby', 'waiting'].includes(m.phase)) closeAsk(); // the last one has scanned it, and the game has begun
        if (current) current.update(view, prev);
        renderPanel(); // after the game has seen the view (it may draw its own lobby)
        if (prev && prev.phase !== m.phase) drawWish();
        if (down) { down = 0; drawAway(); } // properly back: the game is on the screen again
        if (chatUi) chatUi.follow();
        break;
      }
      case 'toast': toast(m.msg); break;
      case 'left': toast(m.tv ? 'The shared screen has gone. The game goes on here.' : m.why === 'late' ? `${m.name} was away too long and lost their seat` : m.why === 'host' ? `${m.name} was taken out` : `${m.name} left`); break;
      case 'gone': { // the seat isn't there any more
        const s = mine, code = s ? s.code : (phoneSeat() || {}).code;
        answered();
        if (!s) { save(PHONE, SEAT, null); break; } // only looked, on opening a link: carry on as a newcomer
        forgetSeat();
        if (s.watch) { if (m.open) hostRoom(s.code); else hostGame(s.game); break; } // the server was restarted, or it took too long: host again, with a new QR code if need be
        goHome(m.open ? { text: `You were away for a while, so your seat in room ${code} was given up.`, label: 'Join again', go: () => join({ mode: 'code', code }) }
          : { text: 'That game has finished: everybody left, or the game\'s computer was restarted.' });
        break;
      }
      case 'out': { // the host stopped waiting
        const code = mine && mine.code;
        forgetSeat();
        goHome({ text: 'You were taken out of the game while you were away.', label: 'Join again', go: () => join({ mode: 'code', code }) });
        break;
      }
      case 'busy': answered(); break; // the seat is in use in another tab, which the card on the home page offers to take over
      case 'moved': // another tab or phone has taken over this seat; don't fight over it
        hangUp(); save(TAB, SEAT, null); save(TAB, HOST, null); mine = null;
        goHome();
        break;
      case 'twin': { // someone with this name is away: is it them, on another phone or browser?
        const msg = joining ? joining.msg : {}; answered();
        ask(`<h2>Is that you, ${esc(m.name)}?</h2><p>${esc(m.name)} is in this game and away right now.</p>
          <button class="btn primary block" data-a="claim">Yes, that's my seat</button><button class="btn block" data-a="fresh">No, I'm someone else</button>`,
        (a) => { closeAsk(); if (a) join({ ...msg, [a]: true }); });
        break;
      }
      case 'lobby': // the table has closed (only a big screen can still be there to hear it)
        if (mine && mine.watch) { forgetSeat(); goHome({ text: 'Everybody has left, so that table is closed.' }); }
        break;
      case 'error':
        answered();
        if (screenFallback) { screenFallback = false; hostGame(screenGame); break; }
        if (mine) { mine = null; goHome({ text: m.msg }); break; } // a big screen whose room is gone
        oops(m.msg); if (invited()) lookUp(); else toast(m.msg); break;
      case 'pong': rtt = performance.now() - m.ts; $('net').textContent = `${Math.round(rtt)} ms`; break;
    }
  }

  // ---------- module API ----------
  const api = {
    // 't' routes the message, so a game can never overwrite it
    send: (o) => rawSend({ ...o, t: 'g' }),
    get me() { return me; },
    get room() { return room; },
    get seat() { const m = room && room.members.find((x) => x.id === me); return m ? m.seat : -1; },
    get isHost() { return !!room && room.host === me; },
    get hostName() { const m = room && room.members.find((x) => x.id === room.host); return !m ? 'the host' : m.tv ? 'the shared screen' : m.name; }, // "Waiting for …"
    nameOf(id) { const m = room && room.members.find((x) => x.id === id); return m ? m.name : 'Player'; },
    nameOfSeat(s) { const m = room && room.members.find((x) => x.seat === s); return m ? m.name : '—'; },
    members() { return room ? room.members : []; },
    toast, sound, vibrate, esc,
    // a host-chosen setting declared in the game's meta.settings (falls back to its default)
    setting(key) { const d = room && room.meta.settings && room.meta.settings[key]; return room && room.settings && key in room.settings ? room.settings[key] : d ? d.def : undefined; },
    // the settings as chips: the host can change them, everyone else sees the choice
    settingsHtml() {
      const defs = room && room.meta.settings;
      if (!defs) return '';
      const host = room.host === me;
      return Object.entries(defs).map(([k, d]) => {
        const cur = api.setting(k);
        const opt = d.options.find((o) => String(o.v) === String(cur)) || d.options[0];
        return host
          ? `<div class="gset"><h4>${esc(d.label)}${d.hint ? `<small>${esc(d.hint)}</small>` : ''}</h4><div class="opts">${d.options.map((o) => `<button data-set="${esc(k)}" data-v="${esc(String(o.v))}" class="${String(o.v) === String(cur) ? 'on' : ''}" aria-pressed="${String(o.v) === String(cur)}">${esc(o.label)}</button>`).join('')}</div></div>`
          : `<div class="gset"><h4>${esc(d.label)}</h4><span class="ro">${esc(opt.long || opt.label)}</span></div>`;
      }).join('');
    },
    // who plays next, in a two-player game with more people than seats: whoever has been waiting longest
    get nextUp() { return room && room.meta.max === 2 ? room.members.find((m) => m.seat < 0 && !m.tv && !m.bot && !m.away) : null; },
    // the end of a two-player game: another one for the same two (they or the host say so), or the next one in line plays the winner (the host says so)
    againHtml() {
      const next = api.isHost && api.nextUp;
      return `${api.seat >= 0 || api.isHost ? '<button class="btn primary" data-go="rematch">Rematch</button>' : ''}${next ? `<button class="btn" data-go="next">${esc(next.name)} plays next</button>` : ''}`;
    },
    openCrown: () => openCrown(), openQr: () => openQr(), openChat: () => chat().open(),
    askCrown: () => rawSend({ t: 'crown', ask: true }),
    addBot: () => rawSend({ t: 'bot', op: 'add' }),
    leave: () => {
      // if the connection is down, or may be, make sure the seat is given up all the same
      if (mine && mine.key && (!ws || ws.readyState !== 1 || Date.now() - heard > 3000)) askSeat({ key: mine.key, quit: true }, true);
      rawSend({ t: 'leave' });
      forgetSeat();
      goHome();
    },
    // for a name on the screen: marks it with 💤 while that person is away (the shell keeps the marks up to date)
    nap(id) { const m = room && room.members.find((x) => x.id === id); return m ? `data-nap="${m.id}"${m.away ? ' data-away' : ''}` : ''; },
    napSeat(s) { const m = room && room.members.find((x) => x.seat === s); return m ? api.nap(m.id) : ''; },
    awaySeat(s) { const m = room && room.members.find((x) => x.seat === s); return !!(m && m.away); },
    // in a lobby, the host can take out someone who's away
    outBtn(m) { return m.away && room.host === me ? `<button class="x" data-out="${m.id}" data-now aria-label="Take ${esc(m.name)} out">✕</button>` : ''; },
  };

  function register(id, factory) { factories[id] = factory; }
  // one handler for what games show in many places: settings chips, a computer player's ✕, and the buttons after a two-player game
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-set], [data-rm], [data-go]');
    if (!b || !room) return;
    const { set, v, rm, go } = b.dataset;
    if (go === 'rematch') api.send({ a: 'rematch' });
    else if (room.host !== me) return;
    else if (go === 'next') rawSend({ t: 'next' });
    else if (rm) rawSend({ t: 'bot', op: 'remove', id: Number(rm) });
    else rawSend({ t: 'set', key: set, v });
    sound('tap');
  });

  // ---------- screens ----------
  // Every game gets a play area of its own. One that has been used still listens to taps for the game that was on it before
  // (or for the same game, before the connection dropped), and then every tap would count twice.
  function freshMount() { const el = $('mount').cloneNode(false); $('mount').replaceWith(el); return el; }
  function enterRoom(type, code, again) { // again: back after a break, so draw everything afresh
    if (again) keepDraft();
    $('home').classList.add('hidden');
    $('room').classList.remove('hidden');
    closeSheet();
    const meta = games.find((g) => g.id === type) || { name: type, icon: '' };
    $('roomTitle').textContent = `${meta.icon} ${meta.name}`;
    $('roomCode').textContent = code;
    // a big screen keeps tv=1 (and which game it hosts) so a refresh rejoins as the screen, not as a player
    const tvq = document.body.classList.contains('tv') ? `&tv=1${screenGame ? `&screen=${screenGame}` : ''}` : '';
    try { history.replaceState(null, '', `?room=${code}${tvq}`); } catch {}
    if (currentType !== type || again) {
      if (current && current.destroy) current.destroy();
      const area = freshMount();
      view = null; roomKey = '';
      currentType = type;
      current = factories[type] ? factories[type](area, api, draft && draft.game === type ? draft.d : null) : null;
      draft = null; save(TAB, 'gn-draft', null);
    }
  }

  function goHome(note) {
    if (current && current.destroy) current.destroy();
    current = null; currentType = null; room = null; view = null; roomKey = '';
    down = 0; clearTimeout(retryTimer);
    closeAsk(); drawAway(); keepAwake();
    if (chatUi) chatUi.gone();
    document.body.classList.remove('tv'); screenGame = null;
    freshMount();
    $('room').classList.add('hidden');
    $('home').classList.remove('hidden');
    $('panel').classList.add('hidden');
    closeInvite();
    oops('');
    try { history.replaceState(null, '', location.pathname); } catch {}
    drawCard(note || null);
    try { scrollTo(0, 0); } catch {}
    refreshTables();
  }

  // ---------- who's away ----------
  let roomKey = '', roomAt = 0;
  const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const left = (m) => Math.max(0, m.left - Math.floor((Date.now() - roomAt) / 1000)); // seconds their seat is still kept
  const listOf = (a) => (a.length > 3 ? `${a.slice(0, 2).join(', ')} and ${a.length - 2} others` : a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
  const naps = () => (room ? room.members.filter((m) => m.away && m.seat >= 0 && m.id !== me) : []);
  const whyOf = (m) => (m.left === undefined ? 'looking at another app' : `seat kept for ${clock(left(m))}`);
  function drawAway() {
    const list = naps(), chip = $('away');
    const key = JSON.stringify([list.map((m) => [m.id, m.name]), !!down]);
    if (key !== chipKey) { // (rebuilding it under a finger would lose the tap)
      chipKey = key;
      chip.classList.toggle('hidden', !list.length || !!down);
      chip.innerHTML = list.length === 1 ? `💤 <span>${esc(list[0].name)}</span><i>&nbsp;is away</i>` : `💤 <span>${list.length} away</span>`;
    }
    for (const el of document.querySelectorAll('[data-nap]')) el.toggleAttribute('data-away', !!room && room.members.some((m) => m.away && m.id === Number(el.dataset.nap)));
    drawHold();
    if (asked === 'away') openAway(); // keep an open list up to date
    else if (list.length && !awayTick) awayTick = setInterval(() => { if (!naps().length) { clearInterval(awayTick); awayTick = 0; } drawHold(); if (asked === 'away') openAway(); }, 1000);
  }
  let awayTick = 0, chipKey = '';
  $('away').onclick = () => openAway();
  function openAway() {
    const list = naps(), host = room && room.host === me;
    if (!list.length) { closeAsk(); return; }
    const key = JSON.stringify([list.map((m) => m.id), host]);
    if (asked !== 'away' || $('ask').dataset.key !== key) {
      ask(`<h2>💤 Away</h2><ul>${list.map((m) => `<li><span><b>${esc(m.name)}</b><small data-why="${m.id}"></small></span>${host ? `<button class="btn" data-out="${m.id}">Take out</button>` : ''}</li>`).join('')}</ul>
        <p>They get their seat${view && view.phase !== 'lobby' && view.phase !== 'waiting' ? ' and score' : ''} back as soon as they open the game again.${currentType === 'khamsa' ? ' If it\'s their turn, the computer plays it after 30 seconds.' : ['shilla', 'jibna'].includes(currentType) ? ' Once everyone else is done, the computer plays for them after 30 seconds.' : ''}</p>
        <button class="btn block" data-a="">OK</button>`, closeAsk, 'away');
      $('ask').dataset.key = key;
    }
    for (const m of list) { const el = $('ask').querySelector(`[data-why="${m.id}"]`); if (el) el.textContent = whyOf(m); }
  }
  // Taking someone out of a running game needs a second tap. (Caught early, so a name's own tap action doesn't fire too.)
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-out]');
    if (!b) return;
    e.stopPropagation();
    if (b.dataset.sure === undefined && b.dataset.now === undefined) {
      const was = b.textContent;
      b.dataset.sure = ''; b.textContent = b.dataset.warn || 'Sure?'; b.classList.add('primary');
      setTimeout(() => { delete b.dataset.sure; b.textContent = was; b.classList.remove('primary'); }, 3500);
      return;
    }
    for (const id of b.dataset.out.split(',')) rawSend({ t: 'drop', id: Number(id) });
  }, true);

  // The card over a game that's standing still: my own connection, someone who's away, or the count-in after that
  let holdKey = '', countEnd = 0, countTimer = 0;
  function drawHold() {
    const el = $('hold'), list = naps(), host = room && room.host === me, tv = document.body.classList.contains('tv');
    let key = '', html = '';
    if (down) {
      key = 'down';
      html = `<div class="box"><b>Reconnecting…</b><p>${mine && mine.watch ? 'Hang on.' : 'Your seat is kept.'}</p></div>`;
    } else if (room && room.still && list.length) {
      const names = listOf(list.map((m) => esc(m.name)));
      key = JSON.stringify(['still', list.map((m) => m.id), host, tv]);
      html = `<div class="box"><div><b>💤 Waiting for ${names}</b><p data-why></p></div>${host ? `<button class="btn" data-out="${list.map((m) => m.id)}" data-warn="Sure? ${room.meta.max === 2 ? 'This ends the game' : `${list.length > 1 ? 'They lose their seats' : `${esc(list[0].name)} loses the seat`}`}">Stop waiting</button>` : ''}</div>`;
    } else if (room && room.countIn) {
      key = 'count';
      html = '<strong></strong>';
    }
    if (key !== holdKey) {
      holdKey = key;
      el.className = key ? (key === 'down' ? 'down' : key === 'count' ? 'count' : `still${room.meta.realtime ? '' : ' soon'}`) : 'hidden'; // soon: let the last move be seen first
      el.innerHTML = html;
      clearInterval(countTimer);
      if (key === 'count') {
        countEnd = roomAt + room.countIn * 1000;
        const show = () => { const n = Math.max(1, Math.ceil((countEnd - Date.now()) / 1000)); if (el.firstChild && el.firstChild.textContent !== String(n)) { el.firstChild.textContent = n; sound('tap'); } };
        show(); countTimer = setInterval(show, 100);
      }
    }
    const why = el.querySelector('[data-why]');
    if (why) why.textContent = tv ? 'Open the game on your phone to carry on.' : list.length === 1 ? (list[0].left === undefined ? 'They\'re looking at another app.' : `Their seat is kept for ${clock(left(list[0]))}.`) : 'Their seats are kept for up to five minutes.';
    if (down && Date.now() - down > 10000) el.querySelector('p').textContent = 'Still trying. Check your Wi-Fi or mobile data.';
  }

  // ---------- a small question or list over whatever is on the screen ----------
  let asked = '', onAsk = null;
  function ask(html, then, kind = 'ask') {
    asked = kind; onAsk = then;
    $('ask').firstElementChild.innerHTML = html;
    $('ask').classList.remove('hidden');
  }
  function closeAsk() { asked = ''; onAsk = null; $('ask').classList.add('hidden'); setTimeout(() => { if (!asked) drawWish(); }, 300); }
  $('ask').onclick = (e) => {
    const b = e.target.closest('[data-a]');
    if (b || e.target === $('ask')) { const f = onAsk; if (f) f(b ? b.dataset.a : ''); }
  };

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
    const key = JSON.stringify([room.members.map(({ left, ...m }) => m), room.host, room.screen, phase, me, extra, roster, room.settings]);
    if (key === panelKey) return;
    panelKey = key;
    const byHand = meta.hostStart || room.screen; // somebody presses Start. (Two-player games begin by themselves, unless a device hosts)
    const free = players.length < meta.max;
    let action = '';
    if (!byHand) action = `<div class="hint">Starts automatically when ${meta.max} players are in.</div>`;
    else if (room.host !== me) action = `<div class="hint">Waiting for ${esc(api.hostName)} to start…</div>`;
    else {
      action = `${meta.bots ? `<button class="btn block" id="addBot" ${free ? '' : 'disabled'} style="margin-bottom:8px">🤖 Add computer player</button>` : ''}
        <button class="btn primary block" id="startBtn" ${players.length >= meta.min ? '' : 'disabled'}>Start game</button>
        <div class="hint">${players.length < meta.min ? `Need ${meta.min - players.length} more player${meta.min - players.length > 1 ? 's' : ''}.` : free ? `Up to ${meta.max} players. Others can still join.` : 'Everyone\'s here. New people can watch.'}</div>`;
    }
    const li = (m) => `<li>${m.id === room.host && byHand ? '👑' : m.bot ? '' : '•'} ${esc(m.name)}${m.id === me ? ' <b>(you)</b>' : ''}<span class="tag">${m.bot ? 'computer' : m.tv ? 'shared screen' : m.away ? '💤 away' : m.seat >= 0 ? 'playing' : 'watching'}</span>${m.bot && room.host === me ? `<button class="x" data-rm="${m.id}" aria-label="Remove">✕</button>` : api.outBtn(m)}</li>`;
    $('panelBox').innerHTML = `
      <h2><span class="ic">${meta.icon}</span> ${byHand ? 'Lobby' : 'Waiting for an opponent'}</h2>
      ${joinCard()}
      ${roster}
      ${roster && !watchers.length ? '' : `<ul>${roster ? '' : players.map(li).join('')}${watchers.map(li).join('')}</ul>`}
      ${extra}
      ${api.settingsHtml()}
      ${action}
      ${room.screen ? '<div class="hint" style="margin-top:14px">📺 Watch the shared screen. You play on this phone.</div>' : ''}
      ${room.host === me ? `<button class="btn ghost block crownbtn" data-crown>${room.screen ? '👑 Let another device run it' : '📺 Host on another device'}</button>` : ''}`;
    const sb = $('startBtn');
    if (sb) sb.onclick = () => { audio.unlock(); api.send({ a: 'start' }); };
    const ab = $('addBot');
    if (ab) ab.onclick = () => api.addBot();
    $('panelBox').onclick = (e) => { if (e.target.closest('[data-qr]')) openQr(); else if (e.target.closest('[data-crown]')) openCrown(); else if (current && current.panelClick) current.panelClick(e); };
  }

  // ---------- who's in charge: the 👑 ----------
  // Whoever has it can pass it to another phone or screen in the room, or make the device in their hand the shared screen.
  function openCrown() {
    if (!room || room.host !== me) return;
    const tv = !!(mine && mine.watch), idle = !view || ['lobby', 'waiting', 'over'].includes(view.phase), { host } = GN.joining.host();
    const others = room.members.filter((m) => m.id !== me && !m.bot && !m.away);
    GN.joining.find(() => { if (asked === 'crown') openCrown(); });
    ask(`<h2>👑 Who runs the game?</h2><p>${tv ? 'This screen does: it has the Start button and the settings.' : 'You do, on this device.'}</p>
      ${others.length ? `<div class="pick"><small>Hand it over to</small>${others.map((m) => `<button class="btn block" data-a="${m.id}">${m.tv ? '' : '📱 '}${esc(m.name)}</button>`).join('')}</div>` : ''}
      ${!tv && idle ? '<div class="pick"><small>Or show the game here</small><button class="btn block" data-a="here">📺 Make this the shared screen</button><em>You give up your seat on this device. To play too, join again with another one.</em></div>' : ''}
      ${tv ? '' : `<div class="pick"><small>On a TV, laptop or tablet</small><em>Open <b>${esc(host || location.host)}</b> there, tap <b>Host on this device</b> and type <b>${esc(room.code)}</b>.</em></div>`}
      <button class="btn block" data-a="">Close</button>`, (a) => {
      closeAsk();
      if (a === 'here') rawSend({ t: 'screen' }); else if (a) rawSend({ t: 'crown', to: Number(a) });
      if (a) sound('tap');
    }, 'crown');
  }
  // A device that has just joined would like to host: whoever is in charge decides. Not in the middle of a fast game.
  function drawWish() {
    const who = room && room.host === me && room.wants != null && room.members.find((m) => m.id === room.wants);
    if (!who) { if (asked === 'wish') closeAsk(); return; }
    if (asked || (room.meta.realtime && view && !['waiting', 'over'].includes(view.phase))) return; // (asked again when that's over)
    ask(`<h2>📺 Let the other device host?</h2><p>A device that has just joined wants to show the game to everyone and run it. You keep your seat and play here.</p>
      <button class="btn primary block" data-a="yes">Yes, hand over the 👑</button><button class="btn block" data-a="no">No, it can just show the game</button>`, (a) => {
      if (!a) return; // (a tap beside the box isn't an answer)
      const id = room.wants; room.wants = null; closeAsk();
      rawSend(a === 'yes' ? { t: 'crown', to: id } : { t: 'crown', no: true }); sound('tap');
    }, 'wish');
  }

  // ---------- how others get in: a QR code to scan, in every lobby. During a game, a tap on the room code shows it ----------
  const redrawJoin = () => { panelKey = ''; renderPanel(); if (asked === 'qr') openQr(); }; // this computer's address is known now, or another one was picked
  function joinCard() {
    const url = GN.joining.url(room.code);
    GN.joining.find(redrawJoin);
    return `<button class="joincard" type="button" data-qr aria-label="Show the QR code big">${url ? GN.joining.qr(url, 'class="qr"') : '<span class="qr none"></span>'}
      <span><b>Scan to join</b><small>or type this code</small><strong>${esc(room.code)}</strong><i>Tap to make it big</i></span></button>`;
  }
  function openQr() {
    if (!room) return;
    const { host, warn, many } = GN.joining.host(), url = GN.joining.url(room.code), full = room.members.filter((m) => m.seat >= 0).length >= room.meta.max;
    GN.joining.find(redrawJoin);
    ask(`<div class="qrbig">${url ? GN.joining.qr(url, 'class="qr"') : ''}<div><h2>Scan to join</h2><strong>${esc(room.code)}</strong>
      <p>${warn ? esc(warn) : host ? `Or open <b>${esc(host)}</b> and type the code.` : 'Looking for this computer\'s address…'}${full ? ' All the seats are taken, so new people watch.' : ''}</p>
      ${many ? '<button class="btn block" data-a="ip">Phones can\'t connect? Try another address</button>' : ''}
      <div class="row">${url && (navigator.share || navigator.clipboard) ? `<button class="btn primary" data-a="send">${navigator.share ? 'Send link' : 'Copy link'}</button>` : ''}<button class="btn" data-a="">Close</button></div></div></div>`, async (a) => {
      if (a === 'ip') { GN.joining.next(); redrawJoin(); return; }
      if (a !== 'send') { closeAsk(); return; }
      const g = games.find((x) => x.id === (room && room.game)) || { name: 'the game' };
      if (navigator.share) { navigator.share({ title: 'LAN Game Night', text: `Join me in ${g.name}`, url }).catch(() => {}); return; } // (they may change their mind)
      try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast(url); }
    }, 'qr');
  }
  $('roomCode').onclick = () => openQr();

  // ---------- home ----------
  // The card at the top: why you're back here, or a seat that's still being kept for this phone
  let note = null, kept = null, keptAt = 0, cardKey = '';
  const askSeat = (body, keepalive = false) => fetch('/api/seat', { method: 'POST', body: JSON.stringify(body), keepalive }).then((r) => r.json()).catch(() => null);
  function takeSeat(s) { // back to a seat this phone had
    audio.unlock();
    mine = { key: s.key, code: s.code, game: s.game, ...(s.watch ? { watch: true } : {}) };
    if (s.watch) { document.body.classList.add('tv'); screenGame = s.game; }
    down = Date.now(); tries = 0;
    $('home').classList.add('hidden');
    $('room').classList.remove('hidden');
    const g = games.find((x) => x.id === s.game);
    $('roomTitle').textContent = g ? `${g.icon} ${g.name}` : '';
    $('roomCode').textContent = s.code;
    drawAway();
  }
  async function checkSeat() {
    for (const slot of [HOST, SEAT]) {
      const s = phoneSeat(slot);
      if (!s) continue;
      const r = await askSeat({ key: s.key });
      if (!r || $('home').classList.contains('hidden')) return;
      if (r.ok) { kept = { ...r, key: s.key, watch: r.tv }; keptAt = Date.now(); drawCard(); return; }
      const p = phoneSeat(slot); if (p && p.key === s.key) save(PHONE, slot, null);
    }
    kept = null; drawCard();
  }
  function drawCard(n) {
    if (n !== undefined) note = n;
    const g = kept && (games.find((x) => x.id === kept.game) || { icon: '', name: kept.game });
    const here = !!kept && !kept.tv && invited() && kept.code === inviteCode; // the link they opened is for the game they're already in
    const key = JSON.stringify(note ? [note.text, note.label] : kept ? [kept.key, kept.live, here, asNew, invited()] : '');
    if (key !== cardKey) {
      cardKey = key;
      $('card').classList.toggle('hidden', !note && (!kept || (here && asNew) || !!(kept.tv && invited()))); // (whoever opens a link on a laptop that hosts wants to play)
      $('card').innerHTML = note ? `<p>${esc(note.text)}</p><div class="row">${note.label ? `<button class="btn primary" data-c="go">${esc(note.label)}</button>` : ''}<button class="btn" data-c="ok">OK</button></div>`
        : kept && kept.tv ? `<h3>${g.icon} ${esc(g.name)}</h3><p>This device hosts room <b>${esc(kept.code)}</b>${kept.live ? ', maybe in another tab' : ''}.</p>
          <div class="row"><button class="btn primary" data-c="back">${kept.live ? 'Host here' : 'Carry on'}</button><button class="btn" data-c="quit">Stop hosting</button></div>`
        : kept ? `<h3>${g.icon} ${esc(g.name)}</h3><p>${kept.live ? `You're still in this game as <b>${esc(kept.name)}</b>, maybe in another tab.` : `Your seat is kept for <b data-left></b>, ${esc(kept.name)}.`}</p>
          <div class="row${here ? ' stack' : ''}"><button class="btn primary" data-c="back">${kept.live ? 'Play here' : 'Rejoin'}</button>${here ? '<button class="btn" data-c="new">I\'m someone else</button>' : kept.live ? '' : '<button class="btn" data-c="quit">Give it up</button>'}</div>` : '';
    }
    drawInvite();
    const el = $('card').querySelector('[data-left]');
    if (el) { const s = Math.max(0, kept.left - Math.floor((Date.now() - keptAt) / 1000)); el.textContent = clock(s); if (!s) checkSeat(); }
  }
  setInterval(() => { if (kept && !$('home').classList.contains('hidden')) drawCard(); }, 1000);
  $('card').onclick = (e) => {
    const b = e.target.closest('[data-c]'), act = b && b.dataset.c;
    if (act === 'go') { const go = note.go; drawCard(null); go(); }
    else if (act === 'ok') drawCard(null);
    else if (act === 'back') { const s = kept; kept = null; drawCard(); takeSeat(s); getBack(); }
    else if (act === 'new') { asNew = true; $('inName').value = ''; oops(''); drawCard(); $('inName').focus(); } // two people on one laptop or phone
    else if (act === 'quit') { askSeat({ key: kept.key, quit: true }); save(PHONE, kept.tv ? HOST : SEAT, null); kept = null; drawCard(); }
  };
  function openSheet(g) {
    pickedGame = g;
    $('shIc').textContent = g.icon;
    $('shName').textContent = g.name;
    $('shBlurb').textContent = `${g.blurb} ${g.min === g.max ? `${g.max} players.` : `${g.min}–${g.max} players.`}`;
    showSheet(false);
  }
  function showSheet(host) { // one game and how to play it, or (host) every game to choose one from
    $('shGame').classList.toggle('hidden', host); $('shPick').classList.toggle('hidden', !host);
    $('sheet').classList.remove('hidden'); $('sheet').scrollTop = 0;
    $('sheetBack').classList.remove('hidden');
  }
  function closeSheet() { $('sheet').classList.add('hidden'); $('sheetBack').classList.add('hidden'); }
  $('sheetBack').onclick = closeSheet;
  $('shCancel').onclick = closeSheet;
  $('shQuick').onclick = () => join({ mode: 'quick', game: pickedGame.id });
  $('shCreate').onclick = () => join({ mode: 'create', game: pickedGame.id });
  $('shHost').onclick = () => hostGame(pickedGame.id);
  $('hostCard').onclick = () => { $('hostErr').textContent = ''; showSheet(true); }; // (all of it, not only its button)
  $('hostGames').onclick = (e) => { const b = e.target.closest('[data-game]'); if (b) hostGame(b.dataset.game); };
  $('hostCodeBtn').onclick = () => {
    const code = $('hostCode').value.trim().toUpperCase();
    if (code.length !== 4) { oops('Room codes are 4 characters.'); return; }
    hostRoom(code);
  };
  $('hostCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('hostCodeBtn').click(); });
  $('joinBtn').onclick = () => {
    const code = $('code').value.trim().toUpperCase();
    if (code.length !== 4) { oops('Room codes are 4 characters.'); return; }
    join({ mode: 'code', code });
  };
  $('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('joinBtn').click(); });
  $('leave').onclick = () => api.leave();

  // ---------- hosting: this device is the shared screen and runs the game, and everybody plays on their own phone ----------
  const hostGame = (game) => join({ mode: 'screen', game, watch: true, name: '📺 Screen' });                // a room of its own, with a QR code
  const hostRoom = (code) => join({ mode: 'code', code, watch: true, host: true, name: '📺 Screen' });      // one that's open already: whoever runs it is asked

  // ---------- invited: somebody opened a room's link or scanned its QR code ----------
  // They get a page of their own, with only that game: who's in, a box for their name and one button.
  let inviteCode = '', invite = null, sameName = ''; // invite: what the server says about the room, null until it has
  let asNew = false; // this browser has a seat in that room already, but it's somebody else who wants to join
  const invited = () => !!inviteCode;
  const oops = (text) => { for (const id of ['err', 'inErr', 'hostErr']) $(id).textContent = text; };
  function openInvite(code) {
    inviteCode = code; asNew = false;
    $('home').classList.add('invited');
    for (const id of ['invite', 'inHome', 'inHost']) $(id).classList.remove('hidden');
    $('inName').value = $('name').value;
    drawInvite();
    if (!$('inName').value) setTimeout(() => { try { $('inName').focus(); } catch {} }, 100);
  }
  function closeInvite() { // on to the ordinary home page
    if (!invited()) return;
    $('name').value = $('inName').value.trim() || $('name').value;
    $('code').value = invite && invite.ok ? inviteCode : '';
    inviteCode = ''; invite = null; asNew = false;
    $('home').classList.remove('invited');
    for (const id of ['invite', 'inHome', 'inHost']) $(id).classList.add('hidden');
    drawCard();
  }
  async function lookUp() { // which game is it, and who's in?
    const code = inviteCode;
    let r; try { r = await (await fetch(`/api/room?code=${encodeURIComponent(code)}`, { cache: 'no-store' })).json(); } catch { return; } // no connection: the box works as soon as there is one
    if (inviteCode === code) { invite = r; drawInvite(); }
  }
  function drawInvite() {
    if (!invited()) return;
    const r = invite, gone = !!r && !r.ok, g = r && games.find((x) => x.id === r.game), names = r && r.ok ? r.players.map((p) => p.name) : [];
    const who = gone ? 'Everybody has left, or the game was restarted. Ask for a new link, or start a game yourself.'
      : !r ? 'You\'re invited.'
      : (!names.length ? 'You\'re the first one in.' : `<b>${esc(listOf(names))}</b> ${names.length > 1 ? 'are' : 'is'} already in.`)
        + (r.full ? ' All the seats are taken, so you\'ll watch until one is free.' : '');
    const put = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
    const already = !!kept && !kept.tv && kept.code === inviteCode && !asNew;
    $('inHost').classList.toggle('hidden', already || gone || !r || !!r.screen); // (one that has a shared screen doesn't need another)
    $('invite').classList.toggle('hidden', already); // they're in it already: the card above says so, and takes them back
    $('invite').dataset.game = g ? g.id : '';
    $('invite').classList.toggle('gone', gone);
    put('inIc', gone ? '🚪' : g ? g.icon : '🎲');
    put('inGame', gone ? 'This room has closed' : g ? esc(g.name) : 'Join the game');
    put('inCode', esc(inviteCode));
    put('inWho', who);
    put('inJoin', joining ? 'Joining…' : r && r.full ? 'Watch' : 'Join');
    $('inJoin').disabled = !!joining;
  }
  $('invite').onsubmit = (e) => { // (a tap on the button, or Go on the phone's keyboard)
    e.preventDefault();
    if (joining || !invited()) return;
    const box = $('inName'), name = box.value.trim(), low = name.toLowerCase();
    const ask = (text) => { oops(text); box.focus(); box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); };
    if (!name) { ask('Type your name first.'); return; }
    // two people with one name are hard to tell apart, so say so once. (If the other one is away, the server asks whether it's them.)
    const twin = sameName !== low && invite && invite.ok && invite.players.find((p) => !p.away && p.name.toLowerCase() === low);
    if (twin) { sameName = low; ask(`${twin.name} is already in this game. Add a letter so people can tell you apart, or tap again to keep the name.`); return; }
    $('name').value = name; box.blur();
    join({ mode: 'code', code: inviteCode });
  };
  $('inName').addEventListener('input', () => oops(''));
  $('inHost').onclick = () => hostRoom(inviteCode);
  $('inHome').onclick = () => { closeInvite(); oops(''); try { history.replaceState(null, '', location.pathname); scrollTo(0, 0); } catch {} refreshTables(); };

  const SECTIONS = [
    { id: 'party', title: 'Party games', sub: 'Quick, physical, tap-and-go' },
    { id: 'board', title: 'Board games', sub: 'Sit down and plot. Computer players can fill empty seats.' },
  ];
  async function loadGames() {
    try { games = await (await fetch('/api/games')).json(); } catch { games = []; }
    const wrap = $('games');
    wrap.innerHTML = '';
    $('hostGames').innerHTML = SECTIONS.flatMap((sec) => games.filter((g) => (g.category || 'party') === sec.id)).map((g) => `<button class="btn" data-game="${g.id}"><i>${g.icon}</i>${esc(g.name)}</button>`).join('');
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
          <span class="ppl">${g.min === g.max ? `${g.max} players` : `${g.min}–${g.max} players`}${g.coop ? ' · one team' : g.bots ? ' · vs computer' : ''}</span>`;
        b.onclick = () => openSheet(g);
        grid.append(b);
      }
      wrap.append(h, grid);
    }
  }

  async function refreshTables() {
    if ($('home').classList.contains('hidden')) return;
    if (invited()) { await lookUp(); checkSeat(); return; }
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
    checkSeat();
  }
  setInterval(refreshTables, 3000);

  try { $('name').value = localStorage.getItem('gn-name') || ''; } catch {}
  const params = new URLSearchParams(location.search), preset = (params.get('room') || '').trim().toUpperCase(), isTvPage = params.get('tv') === '1' || params.has('screen');
  // This tab was in a game, or hosting one, when it was reloaded, or when the phone threw the page away to save memory: straight back in
  const had = load(TAB, isTvPage ? HOST : SEAT) || (isTvPage && preset ? phoneSeat(HOST) : null);
  const resume = had && had.key && (!preset || preset === had.code) ? had : null;
  if (resume) takeSeat(resume);
  else if (preset && !isTvPage) openInvite(preset);
  const ready = new Promise((r) => { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', r); else r(); }); // the games' own scripts come after this one
  Promise.all([loadGames(), ready]).then(() => {
    refreshTables();
    if (resume) { if (mine) getBack(); return; }
    // the shared link opened again on a phone that still has a seat there: also straight back in, unless it's open in another tab
    const s = phoneSeat();
    if (preset && !isTvPage && s && s.code === preset) { connect(() => rawSend({ t: 'rejoin', key: s.key, code: s.code })); return; }
    // typed by hand or bookmarked: /?room=CODE&tv=1 only shows that game here, /?screen=kithba hosts a new one
    const wanted = params.get('screen'), sg = games.some((g) => g.id === wanted) ? wanted : null; // null: an old bookmark for a game that isn't here any more
    if (wanted && !sg) toast('That game isn\'t in the app any more');
    if (preset && params.get('tv') === '1') {
      if (sg) { screenGame = sg; screenFallback = true; }
      join({ mode: 'code', code: preset, watch: true, name: '📺 Screen' });
    } else if (sg) hostGame(sg);

  });
  for (const ev of ['pointerdown', 'pointerup']) document.addEventListener(ev, () => audio.unlock(), true); // every time: iPhones switch the sound off when the page has been in the background

  return { register, api, get view() { return view; }, get room() { return room; } };
})();
