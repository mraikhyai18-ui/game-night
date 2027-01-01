'use strict';
// LAN Game Night: one host, many phone-friendly games over the local network.
// Usage: node server.js            (port 3000)
//        PORT=8080 node server.js

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { handleUpgrade } = require('./ws');
const { Store: KithbaStore } = require('./games/kithba-store');
const { Store: NuktaStore } = require('./games/nukta-store');
const { createAdmin } = require('./admin');
const { PlayHistory } = require('./games/play-history');
const { Chat } = require('./chat');

const GAMES = {
  pong: require('./games/pong'),
  battleship: require('./games/battleship'),
  cornhole: require('./games/cornhole'),
  khamsa: require('./games/khamsa'),
  shilla: require('./games/shilla'),
  jibna: require('./games/jibna'),
  kithba: require('./games/kithba'),
  nukta: require('./games/nukta'),
  connect4: require('./games/connect4'),
  quickdraw: require('./games/quickdraw'),
};

const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
const BOT_NAMES = ['Napoleon', 'Cleopatra', 'Genghis', 'Alexander', 'Hannibal', 'Joan', 'Saladin', 'Boudica'];
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

// iPhones drop their connection whenever the screen locks or another app comes to the front. That isn't leaving: the seat
// is kept for a while, and the phone takes it back with a private key that only it was given.
const HOLD = 5 * 60;   // seconds a seat is kept
const HOST_GRACE = 10; // a host who's away this long hands the crown on, and gets it back when they return
const STALE = 5;       // phones say something every 2 s, so one that's been quiet this long has probably lost its connection
const COUNT_IN = 3;    // seconds before a real-time game carries on after a pause
const GONE = { send() {}, ping() {}, close() {}, terminate() {}, alive: true }; // the connection of a phone that's away
const IDLE_PHASES = ['lobby', 'waiting', 'over'];

function cleanName(n) {
  const s = String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
  return s || 'Player';
}

function createGameServer({ tickRate = 60, rng, dataDir, adminPin, adminLocalBypass = true, hold = HOLD, hostGrace = HOST_GRACE, countIn = COUNT_IN } = {}) {
  const DATA_DIR = dataDir || process.env.GN_DATA || path.join(__dirname, 'data');
  const kithbaStore = new KithbaStore(DATA_DIR);
  const nuktaStore = new NuktaStore(DATA_DIR);
  const history = new PlayHistory(DATA_DIR); // questions/prompts played recently, across rooms and restarts
  const admin = createAdmin({ store: kithbaStore, nuktaStore, history, dataDir: DATA_DIR, pin: adminPin || process.env.ADMIN_PIN, localBypass: adminLocalBypass });
  const rooms = new Map();
  const links = new Set(); // open connections: { conn, client }. A returning phone's new connection takes over its old client
  let nextId = 1;

  const send = (client, obj) => client.conn.send(JSON.stringify(obj));
  const secs = () => performance.now() / 1000;
  const newKey = () => crypto.randomBytes(16).toString('hex');
  const isPerson = (m) => !m.bot && !m.watchOnly;
  const isOff = (m) => !!(m.away || m.hidden); // the game isn't on their screen: no connection, or the phone said so
  const leftOf = (m) => Math.max(0, Math.ceil(hold - (secs() - m.awayAt))); // seconds until an away member's seat is given up
  const reachable = (m) => !m.away && (m.hidden || secs() - m.seen < STALE); // still connected, as far as we know
  const phaseOf = (room) => room.game.phase || (room.game.match && room.game.match.state);
  const between = (room) => IDLE_PHASES.includes(phaseOf(room)); // no game is running

  function newCode() {
    for (;;) {
      let c = '';
      for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      if (!rooms.has(c)) return c;
    }
  }

  function createRoom(type, isPublic, screen = false) {
    const mod = GAMES[type];
    const room = {
      code: newCode(),
      type,
      mod,
      isPublic,
      seats: new Array(mod.meta.max).fill(null),
      members: [],
      host: null,   // who's in charge (the 👑): a person, or the device that hosts
      wants: null,  // a screen that would like to be, until whoever is has answered
      screen,       // hosted: a shared screen has been put in charge. The room lives as long as that screen does, and games wait for Start
      toast: (client, msg) => send(client, { t: 'toast', msg }),
      broadcast: (obj) => { const s = JSON.stringify(obj); for (const m of room.members) m.conn.send(s); },
      // host-chosen options a game declares in meta.settings (e.g. how many rounds); games read them at the start
      settings: Object.fromEntries(Object.entries(mod.meta.settings || {}).map(([k, d]) => [k, d.def])),
      chat: mod.meta.chat ? new Chat(!isPublic) : null, // strangers can walk into a public room, so nobody types there
    };
    room.game = mod.create(room, { rng, kithbaStore, nuktaStore, history });
    rooms.set(room.code, room);
    return room;
  }

  function roomInfo(room) {
    return {
      t: 'room',
      code: room.code,
      game: room.type,
      pub: room.isPublic,
      screen: room.screen,
      host: room.host,
      wants: room.wants,
      meta: room.mod.meta,
      settings: room.settings,
      // away: the game isn't on their screen. left: the connection has gone too, and their seat is kept this many seconds more
      members: room.members.map((m) => ({ id: m.id, name: m.name, seat: m.seat, bot: !!m.bot, tv: !!m.watchOnly, ...(isOff(m) ? { away: true } : {}), ...(m.away ? { left: leftOf(m) } : {}) })),
      chat: room.chat && room.chat.info(),
      still: !!room.still, // the game is standing still until someone's back...
      countIn: room.still ? 0 : Math.ceil(room.countIn || 0), // ...and a real-time one counts in before it carries on
    };
  }
  function changed(room) { room.broadcast(roomInfo(room)); room.game.dirty = true; }

  function sendViews(room) {
    const g = room.game;
    if (room.mod.meta.sharedView) {
      const s = JSON.stringify({ t: 'v', ...g.view(null) });
      for (const m of room.members) m.conn.send(s);
    } else {
      for (const m of room.members) if (!m.bot && !m.away) send(m, { t: 'v', ...g.view(m) });
    }
  }

  const greet = (m, back) => send(m, { t: 'joined', code: m.room.code, game: m.room.type, you: m.id, key: m.key, tv: !!m.watchOnly, ...(back ? { back: true } : {}) });
  function joinRoom(client, room, watch = false, hosts = false) { // hosts: this device wants to show the game and be in charge of it
    leaveRoom(client);
    client.room = room;
    client.watchOnly = !!watch; // a TV/big screen: never takes a seat
    room.members.push(client);
    const seat = watch ? -1 : room.seats.indexOf(null);
    client.seat = seat;
    if (seat >= 0) { room.seats[seat] = client; client.satAt = secs(); }
    if (room.host == null && !watch) room.host = client.id;
    client.key = watch ? '' : newKey();
    client.away = false; client.seen = secs();
    look(client, true);
    if (hosts && watch) { // whoever is in charge now is asked first, if they're there to ask
      if (room.members.some((m) => m.id === room.host && !isOff(m))) room.wants = client.id; else crown(room, client);
    }
    greet(client);
    if (room.chat) send(client, room.chat.state());
    room.game.seatsChanged();
    pause(room);
    changed(room);
  }

  // ---------- who's in charge (the 👑) ----------
  // The first person in, unless a device hosts: then that shared screen is. Whoever has the crown can hand it to anyone.
  const hosted = (room) => room.members.some((m) => m.watchOnly && m.key); // only screens that have been in charge have a key
  function crown(room, m) {
    room.host = m.id; room.owner = null; room.wants = null;
    if (m.watchOnly && !m.key) m.key = newKey(); // so that it can come back after a dropped connection, as players can
    room.screen = hosted(room);
  }
  // who takes over when whoever is in charge has gone: the screen that hosts, or else a person
  function heir(room, here) {
    const can = room.members.filter((m) => (isPerson(m) || (m.watchOnly && m.key)) && m.id !== room.host), now = can.filter((m) => !isOff(m));
    return now.find((m) => m.watchOnly) || now[0] || (here ? undefined : can[0]);
  }

  // ---------- phones that drop out and come back ----------
  function byKey(key) {
    if (typeof key !== 'string' || key.length < 16) return null;
    for (const room of rooms.values()) for (const m of room.members) if (m.key && m.key === key) return m;
    return null;
  }

  // the game came onto someone's screen, or went off it (games/away.js says what the games do with awayFor and covered)
  function look(m, here) {
    m.hidden = !here;
    if (here) { m.offAt = 0; m.awayFor = 0; m.covered = false; } else if (!m.offAt) { m.offAt = secs(); m.awayFor = 0.001; }
    const room = m.room;
    if (here && room && (room.owner === m.id || (room.host == null && !m.watchOnly))) { room.host = m.id; room.owner = null; } // the crown comes back too
  }

  // the connection ended without pressing Leave
  function dropped(client) {
    const room = client.room;
    if (!room) return;
    client.conn = GONE;
    if ((client.watchOnly && !client.key) || !(hold > 0)) { leaveRoom(client); return; } // a TV that only shows the game has nothing to keep
    look(client, false);
    client.away = true; client.awayAt = secs();
    pause(room);
    changed(room);
  }

  // a new connection takes over a player who was away (or whose old connection is dead, or open in another tab)
  function comeBack(link, member) {
    const room = member.room, old = member.conn;
    if (link.client.room) leaveRoom(link.client);
    link.client = member;
    member.conn = link.conn;
    old.send(JSON.stringify({ t: 'moved' })); old.close();
    member.away = false; member.seen = secs();
    look(member, true);
    greet(member, true);
    if (room.chat) send(member, room.chat.state()); // including what was said meanwhile
    if (fillSeats(room)) room.game.seatsChanged();
    welcome(member);
  }

  // a phone says whether the game is on its screen: when that changes, with every ping, and by playing
  function present(client, here) {
    if (!client.room || client.watchOnly || here !== !!client.hidden) return; // nothing new
    look(client, here);
    welcome(client);
  }

  // someone's back: if the game was waiting for them, it carries on and says so
  function welcome(member) {
    const room = member.room, waiting = room.still;
    pause(room);
    if (waiting && !room.still) for (const m of room.members) if (m !== member) send(m, { t: 'toast', msg: `${member.name} is back` });
    changed(room);
  }

  // Does the game have to stand still? When nobody who's playing has it on their screen (and there's no TV to watch), or
  // when it says it's stuck without someone who's away. Returns whether anything changed.
  function pause(room) {
    const g = room.game, people = room.seats.filter((m) => m && !m.bot), idle = between(room);
    const nobody = people.length > 0 && people.every(isOff) && !room.members.some((m) => m.watchOnly && !m.away);
    const still = !idle && (nobody || !!(g.stuck && g.stuck()));
    if (still === !!room.still && !(idle && room.countIn > 0)) return false;
    const resumed = room.still && !still && !idle;
    room.still = still;
    room.countIn = resumed && room.mod.meta.realtime ? countIn : 0;
    if (resumed && g.resumed) g.resumed();
    return true;
  }

  // Runs with the game clock: how long people have been away, seats that have been kept long enough, and who's host
  // meanwhile. Returns whether the game itself may run.
  function mindTheAway(room, dt) {
    const t = secs();
    for (const m of [...room.members]) {
      if (m.offAt) m.awayFor = Math.max(0.001, t - m.offAt);
      if (m.away && t - m.awayAt >= hold) leaveRoom(m, 'late');
    }
    if (!rooms.has(room.code)) return false;
    const host = room.members.find((m) => m.id === room.host);
    if (host && host.awayFor >= hostGrace) {
      const next = heir(room, true);
      if (next) { if (room.owner == null) room.owner = host.id; room.host = next.id; changed(room); }
    }
    if (pause(room)) changed(room);
    if (room.countIn > 0) { room.countIn -= dt; if (room.countIn <= 0) { room.countIn = 0; changed(room); } }
    return !room.still && !(room.countIn > 0);
  }

  // people who are watching take the free seats
  function fillSeats(room) {
    let any = false;
    for (let i = 0; i < room.seats.length; i++) {
      if (room.seats[i]) continue;
      const spec = room.members.find((m) => m.seat < 0 && !m.watchOnly && !m.away);
      if (!spec) break;
      room.seats[i] = spec;
      spec.seat = i; spec.satAt = secs();
      send(spec, { t: 'toast', msg: 'A seat opened up — you are playing now' });
      any = true;
    }
    return any;
  }

  function leaveRoom(client, why) {
    const room = client.room;
    if (!room) return;
    room.members = room.members.filter((m) => m !== client);
    if (client.seat >= 0 && room.seats[client.seat] === client) room.seats[client.seat] = null;
    client.room = null;
    client.seat = -1;
    client.key = '';
    room.screen = hosted(room);
    if (room.owner === client.id) room.owner = null;
    if (room.wants === client.id) room.wants = null;
    if (room.host === client.id) { const h = heir(room); room.host = h ? h.id : null; }
    fillSeats(room);
    const humans = room.members.some(isPerson); // someone who's away still counts: their seat is being kept
    if (!humans && room.screen) {
      // a hosted room waits for the next players; drop leftover computer players
      room.members = room.members.filter((m) => !m.bot);
      room.seats = room.seats.map((m) => (m && m.bot ? null : m));
      room.game.seatsChanged();
      pause(room);
      changed(room);
      return;
    }
    if (!humans) { // only computers / TVs left
      for (const m of room.members) if (m.watchOnly) { m.room = null; m.seat = -1; send(m, { t: 'lobby' }); }
      rooms.delete(room.code); return;
    }
    room.broadcast({ t: 'left', name: client.name, why, ...(client.watchOnly ? { tv: true } : {}) });
    room.game.seatsChanged();
    pause(room);
    changed(room);
  }

  function onMessage(link, raw) {
    if (raw.length > 4096) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const client = link.client;
    switch (m.t) {
      case 'rejoin': { // a phone that was here before wants its seat back
        const who = byKey(m.key);
        if (!who) { send(client, { t: 'gone', open: rooms.has(String(m.code || '')) }); return; } // open: the table's still there, to join afresh
        if (who === client) return;
        // a second tab doesn't push out one that's still playing, unless that was asked for
        if (!m.take && reachable(who)) { send(client, { t: 'busy', code: who.room.code, game: who.room.type }); return; }
        comeBack(link, who);
        break;
      }
      case 'join': {
        client.name = cleanName(m.name);
        let room;
        if (m.mode === 'code') {
          room = rooms.get(String(m.code || '').toUpperCase().trim());
          if (!room) { send(client, { t: 'error', msg: 'No room with that code. Check it and try again.' }); return; }
          const mine = byKey(m.key);
          if (mine && mine.room === room && mine !== client && !reachable(mine)) { comeBack(link, mine); return; }
          // the same name as someone who's away: perhaps it's them on another phone or browser. Ask.
          const twin = !m.watch && !m.fresh && room.members.find((x) => x.away && x.name.toLowerCase() === client.name.toLowerCase());
          if (twin && m.claim) { comeBack(link, twin); return; }
          if (twin) { send(client, { t: 'twin', code: room.code, game: room.type, name: twin.name }); return; }
        } else {
          const type = String(m.game || '');
          if (!GAMES[type]) { send(client, { t: 'error', msg: 'Unknown game.' }); return; }
          if (m.mode === 'screen') { // a device hosts: it opens a room of its own, shows the QR code and has the crown. Only people with the code get in
            room = createRoom(type, false, true);
            m.watch = m.host = true;
          } else if (m.mode === 'create') room = createRoom(type, false);
          else room = [...rooms.values()].find((r) => r.type === type && r.isPublic && r.seats.includes(null) && r.members.some((x) => !x.bot && !isOff(x))) || createRoom(type, true);
        }
        const before = byKey(m.key); // joining something else gives up the seat this phone was still being kept
        if (before && before.away && before !== client) {
          if (before.room === room) { comeBack(link, before); return; } // quick match found the same table again
          leaveRoom(before);
        }
        joinRoom(client, room, !!m.watch, !!m.host);
        break;
      }
      case 'crown': { // who's in charge: handed on (to), asked for by a screen (ask), or not given up (no)
        const room = client.room;
        if (!room) return;
        if (m.ask) {
          if (!client.watchOnly || room.host === client.id) return;
          const now = room.members.find((x) => x.id === room.host);
          if (now && !isOff(now)) room.wants = client.id; else { crown(room, client); greet(client); }
          changed(room);
          return;
        }
        if (room.host !== client.id) return;
        if (m.no) {
          const who = room.members.find((x) => x.id === room.wants);
          room.wants = null;
          if (who) send(who, { t: 'toast', msg: `${client.watchOnly ? 'The other screen' : client.name} keeps the 👑. This screen just shows the game.` });
          changed(room);
          return;
        }
        const to = room.members.find((x) => x.id === Number(m.to));
        if (!to || to.bot || to === client || isOff(to)) { room.toast(client, 'They have to be here to take it over'); return; }
        crown(room, to);
        if (to.watchOnly) greet(to); // with a key of its own now
        room.game.seatsChanged(); // a two-player game may have been waiting for Start, or has to from now on
        pause(room);
        changed(room);
        break;
      }
      case 'screen': { // whoever is in charge turns the device in their hand into the shared screen, and gives up the seat on it
        const room = client.room;
        if (!room || client.watchOnly || room.host !== client.id) return;
        if (!between(room)) { room.toast(client, 'You can do that between games'); return; }
        if (client.seat >= 0) room.seats[client.seat] = null;
        client.seat = -1; client.watchOnly = true; client.name = '📺 Screen';
        crown(room, client);
        fillSeats(room);
        room.game.seatsChanged();
        greet(client, true);
        pause(room);
        changed(room);
        break;
      }
      case 'next': { // a two-player game with more people than seats: the next one in line plays the winner
        const room = client.room;
        if (!room || room.host !== client.id || room.seats.length !== 2 || room.seats.includes(null) || !between(room)) return;
        const up = room.members.find((x) => isPerson(x) && x.seat < 0 && !isOff(x));
        if (!up) { room.toast(client, 'Nobody is waiting for a turn'); return; }
        const g = room.game, w = phaseOf(room) === 'over' ? (g.match || g).winner : -1;
        const out = w === 0 || w === 1 ? room.seats[1 - w] : room.seats.slice().sort((a, b) => a.satAt - b.satAt)[0]; // a draw: whoever has been sitting there longest
        const i = out.seat;
        room.seats[i] = null; out.seat = -1;
        g.seatsChanged(); // that was the end of their game
        room.members.push(...room.members.splice(room.members.indexOf(out), 1)); // and to the back of the line
        room.seats[i] = up; up.seat = i; up.satAt = secs();
        g.seatsChanged();
        if (phaseOf(room) === 'waiting') g.message(client, { a: 'start' });
        send(up, { t: 'toast', msg: 'You\'re up!' });
        pause(room);
        changed(room);
        break;
      }
      case 'here': // Android phones stay connected in the background, so they say when they go there
        present(client, !!m.on);
        break;
      case 'drop': { // the host stops waiting for someone who's away
        const room = client.room;
        const who = room && room.host === client.id && room.members.find((x) => isPerson(x) && isOff(x) && x.id === Number(m.id));
        if (who) { leaveRoom(who, 'host'); send(who, { t: 'out' }); }
        break;
      }
      case 'say': { // a chat message: typed (text) or a quick reply (q)
        const room = client.room;
        if (!room || !room.chat || client.watchOnly) return;
        present(client, true);
        const said = room.chat.say(client, m, secs());
        if (typeof said === 'string') send(client, { t: 'unsaid', msg: said });
        else if (said) room.broadcast({ t: 'said', ...said });
        break;
      }
      case 'chat': { // the host switches the chat off, or on again
        const room = client.room;
        if (!room || !room.chat || room.host !== client.id || typeof m.on !== 'boolean' || m.on === room.chat.on) return;
        room.chat.turn(m.on);
        room.broadcast(room.chat.state());
        room.broadcast(roomInfo(room));
        break;
      }
      case 'g':
        if (client.room) {
          const room = client.room;
          present(client, true);
          if (room.still || room.countIn > 0) return; // paused
          if (m.a === 'start' && room.host === client.id) {
            const seated = room.seats.filter(Boolean), away = seated.filter((x) => x.away);
            if (!seated.some((x) => !x.bot)) { room.toast(client, 'Nobody has joined yet'); return; } // (a hosting screen doesn't play itself)
            if (away.length && seated.length - away.length < room.mod.meta.min) {
              const names = away.map((x) => x.name), last = names.pop();
              room.toast(client, names.length ? `${names.join(', ')} and ${last} are away and have to open the game first` : `${last} is away and has to open the game first`);
              return;
            }
          }
          try { client.room.game.message(client, m); } catch (e) { console.error('game error', e); }
          client.room.game.dirty = true;
        }
        break;
      case 'bot': {
        const room = client.room;
        if (!room || !room.mod.meta.bots || room.host !== client.id) return;
        const ph = room.game.phase;
        if (ph !== 'lobby' && ph !== 'over' && ph !== 'waiting') { send(client, { t: 'toast', msg: 'Add computer players before the game starts' }); return; }
        if (m.op === 'add') {
          const seat = room.seats.indexOf(null);
          if (seat < 0) { send(client, { t: 'toast', msg: 'The table is full' }); return; }
          const taken = new Set(room.members.map((x) => x.name));
          const name = '🤖 ' + (BOT_NAMES.find((n) => !taken.has('🤖 ' + n)) || 'Bot ' + nextId);
          const bot = { id: nextId++, name, bot: true, seat, room, conn: { send() {}, ping() {}, terminate() {}, alive: true } };
          room.members.push(bot);
          room.seats[seat] = bot;
        } else if (m.op === 'remove') {
          const bot = room.members.find((x) => x.bot && x.id === Number(m.id));
          if (!bot) return;
          room.members = room.members.filter((x) => x !== bot);
          if (bot.seat >= 0) room.seats[bot.seat] = null;
          fillSeats(room);
        }
        room.game.seatsChanged();
        changed(room);
        break;
      }
      case 'set': { // the host changes a game setting, before a game or between games
        const room = client.room;
        if (!room || room.host !== client.id) return;
        const def = (room.mod.meta.settings || {})[m.key];
        if (!def) return;
        const opt = def.options.find((o) => String(o.v) === String(m.v));
        if (!opt) return;
        const g = room.game;
        const open = g.settingsOpen ? g.settingsOpen() : ['lobby', 'waiting', 'over'].includes(g.phase);
        if (!open) { send(client, { t: 'toast', msg: 'You can change that between games' }); return; }
        room.settings[m.key] = opt.v;
        if (g.settingsChanged) g.settingsChanged(m.key);
        room.broadcast(roomInfo(room));
        g.dirty = true;
        break;
      }
      case 'leave':
        leaveRoom(client);
        send(client, { t: 'lobby' });
        break;
      case 'ping':
        if (typeof m.on === 'boolean') present(client, m.on);
        send(client, { t: 'pong', ts: m.ts });
        break;
    }
  }

  function serveStatic(req, res) {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/admin/')) { admin.handle(req, res, url); return; }
    if (url.pathname === '/admin' || url.pathname === '/admin/') { req.url = '/admin.html'; return serveStatic(req, res); }
    if (url.pathname === '/admin/nukta' || url.pathname === '/admin/nukta/') { req.url = '/admin-nukta.html'; return serveStatic(req, res); }
    if (url.pathname === '/api/rooms') {
      const list = [...rooms.values()].filter((r) => r.isPublic && r.members.some((m) => !m.bot && !isOff(m))).map((r) => ({
        code: r.code,
        game: r.type,
        players: r.seats.filter(Boolean).map((m) => m.name),
        open: r.seats.includes(null),
        watching: r.members.filter((m) => m.seat < 0).length,
      }));
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(list));
      return;
    }
    if (url.pathname === '/api/room') {
      // an invitation: which game a link or QR code leads to and who's in it, shown before anyone types their name
      const r = rooms.get(String(url.searchParams.get('code') || '').toUpperCase().trim());
      const people = r ? r.members.filter(isPerson).sort((a, b) => (b.id === r.host) - (a.id === r.host)) : [];
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(r ? { ok: true, code: r.code, game: r.type, players: people.map((m) => ({ name: m.name, ...(isOff(m) ? { away: true } : {}) })), full: !r.seats.includes(null), screen: r.screen } : { ok: false }));
      return;
    }
    if (url.pathname === '/api/seat' && req.method === 'POST') {
      // the home page asks whether this phone still has a seat somewhere, for the Rejoin button, or gives it up
      let body = '';
      req.on('data', (d) => { body += d; if (body.length > 500) req.destroy(); });
      req.on('end', () => {
        let m = null; try { m = JSON.parse(body); } catch {}
        let who = m && byKey(m.key);
        if (who && m.quit) { leaveRoom(who); send(who, { t: 'out' }); who = null; }
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        // live: it's open somewhere else right now, e.g. in another tab
        res.end(JSON.stringify(who ? { ok: true, code: who.room.code, game: who.room.type, name: who.name, ...(who.watchOnly ? { tv: true } : {}), live: reachable(who), left: who.away ? leftOf(who) : hold } : { ok: false }));
      });
      return;
    }
    if (url.pathname === '/api/info') {
      // where phones should connect: the big screen uses this to build its QR code
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      const playing = [...rooms.values()].reduce((n, r) => n + r.members.filter((m) => isPerson(m) && !m.away).length, 0); // to see, before an update restarts the server, whether anybody is in a game
      res.end(JSON.stringify({ ips: lanAddresses(), port: req.socket.localPort, playing }));
      return;
    }
    if (url.pathname === '/api/games') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(Object.values(GAMES).map((g) => g.meta)));
      return;
    }
    let rel;
    try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end(); return; }
    if (rel === '/') rel = '/index.html';
    const file = path.normalize(path.join(PUBLIC_DIR, rel));
    if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
  }

  const server = http.createServer(serveStatic);
  server.on('upgrade', (req, socket, head) => {
    if (new URL(req.url, 'http://x').pathname !== '/ws') { socket.destroy(); return; }
    const conn = handleUpgrade(req, socket, head);
    if (!conn) return;
    const link = { conn, client: { id: nextId++, conn, name: 'Player', room: null, seat: -1, seen: secs() } };
    links.add(link);
    // (once another connection has taken over the player, this one has no say any more)
    conn.on('message', (raw) => { if (link.client.conn === conn) { link.client.seen = secs(); onMessage(link, raw); } });
    conn.on('close', () => { links.delete(link); if (link.client.conn === conn) dropped(link.client); });
  });

  let last = process.hrtime.bigint();
  const loop = setInterval(() => {
    const now = process.hrtime.bigint();
    const dt = Math.min(0.1, Number(now - last) / 1e9);
    last = now;
    for (const room of rooms.values()) {
      const g = room.game;
      const running = mindTheAway(room, dt);
      if (!rooms.has(room.code)) continue;
      try { if (running && g.tick) g.tick(dt); } catch (e) { console.error('tick error', e); }
      if ((room.mod.meta.realtime && running) || g.dirty) {
        g.dirty = false;
        sendViews(room);
      }
    }
  }, 1000 / tickRate);

  const heartbeat = setInterval(() => {
    for (const { conn } of links) {
      if (!conn.alive) { conn.terminate(); continue; }
      conn.alive = false;
      conn.ping();
    }
  }, 5000); // a phone that vanished is noticed within 10 seconds

  function close() {
    clearInterval(loop);
    clearInterval(heartbeat);
    for (const { conn } of [...links]) conn.terminate();
    for (const g of Object.values(GAMES)) if (g.shutdown) g.shutdown();
    history.flush();
    return new Promise((r) => server.close(() => r()));
  }

  return { server, rooms, links, close, kithbaStore, nuktaStore, history, adminPin: admin.pin, dataDir: DATA_DIR };
}

function lanAddresses() {
  const out = [];
  const virtual = /vethernet|virtualbox|vmware|vmnet|hyper-v|wsl|docker|tailscale|zerotier|loopback/i;
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal && !virtual.test(name) && !a.address.startsWith('169.254.')) out.push(a.address);
    }
  }
  return out;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const g = createGameServer();
  const { server } = g;
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') console.error(`Port ${port} is busy (is another copy running?). Try: set PORT=3001 && node server.js`);
    else console.error(e);
    process.exit(1);
  });
  // Ctrl+C or closing the window: save what's been played before going
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(sig, () => { g.history.flush(); process.exit(0); });
  process.on('exit', () => g.history.flush());
  server.listen(port, '0.0.0.0', () => {
    console.log('\n  LAN Game Night is running\n');
    console.log(`  This computer:   http://localhost:${port}`);
    const ips = lanAddresses();
    for (const ip of ips) console.log(`  Same network:    http://${ip}:${port}`);
    if (!ips.length) console.log('  (No Wi-Fi/Ethernet address found — are you connected?)');
    console.log('\n  Open a "Same network" link on each phone. Trouble connecting? Run nettest.bat.');
    console.log(`\n  Question admin (Kithba + Nukta):  http://${ips[0] || 'localhost'}:${port}/admin   PIN: ${g.adminPin}`);
    console.log('  (No PIN needed when you open it on this computer: http://localhost:' + port + '/admin)\n');
  });
}

module.exports = { createGameServer, cleanName, GAMES };
