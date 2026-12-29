'use strict';
// LAN Game Night: one host, many phone-friendly games over the local network.
// Usage: node server.js            (port 3000)
//        PORT=8080 node server.js

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { handleUpgrade } = require('./ws');
const { Store: KithbaStore } = require('./games/kithba-store');
const { Store: NuktaStore } = require('./games/nukta-store');
const { createAdmin } = require('./admin');
const { PlayHistory } = require('./games/play-history');

const GAMES = {
  pong: require('./games/pong'),
  battleship: require('./games/battleship'),
  cornhole: require('./games/cornhole'),
  risk: require('./games/risk'),
  khamsa: require('./games/khamsa'),
  kithba: require('./games/kithba'),
  nukta: require('./games/nukta'),
  connect4: require('./games/connect4'),
  quickdraw: require('./games/quickdraw'),
  golf: require('./games/golf'),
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

function cleanName(n) {
  const s = String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
  return s || 'Player';
}

function createGameServer({ tickRate = 60, rng, dataDir, adminPin, adminLocalBypass = true } = {}) {
  const DATA_DIR = dataDir || process.env.GN_DATA || path.join(__dirname, 'data');
  const kithbaStore = new KithbaStore(DATA_DIR);
  const nuktaStore = new NuktaStore(DATA_DIR);
  const history = new PlayHistory(DATA_DIR); // questions/prompts played recently, across rooms and restarts
  const admin = createAdmin({ store: kithbaStore, nuktaStore, history, dataDir: DATA_DIR, pin: adminPin || process.env.ADMIN_PIN, localBypass: adminLocalBypass });
  const rooms = new Map();
  const clients = new Set();
  let nextId = 1;

  const send = (client, obj) => client.conn.send(JSON.stringify(obj));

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
      host: null,
      screen, // opened by a big screen (TV): the room lives as long as that screen is connected
      toast: (client, msg) => send(client, { t: 'toast', msg }),
      broadcast: (obj) => { const s = JSON.stringify(obj); for (const m of room.members) m.conn.send(s); },
      // host-chosen options a game declares in meta.settings (e.g. how many rounds); games read them at the start
      settings: Object.fromEntries(Object.entries(mod.meta.settings || {}).map(([k, d]) => [k, d.def])),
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
      meta: room.mod.meta,
      settings: room.settings,
      members: room.members.map((m) => ({ id: m.id, name: m.name, seat: m.seat, bot: !!m.bot, tv: !!m.watchOnly })),
    };
  }

  function sendViews(room) {
    const g = room.game;
    if (room.mod.meta.sharedView) {
      const s = JSON.stringify({ t: 'v', ...g.view(null) });
      for (const m of room.members) m.conn.send(s);
    } else {
      for (const m of room.members) if (!m.bot) send(m, { t: 'v', ...g.view(m) });
    }
  }

  function joinRoom(client, room, watch = false) {
    leaveRoom(client);
    client.room = room;
    client.watchOnly = !!watch; // a TV/big screen: never takes a seat
    room.members.push(client);
    const seat = watch ? -1 : room.seats.indexOf(null);
    client.seat = seat;
    if (seat >= 0) room.seats[seat] = client;
    if (room.host == null && !watch) room.host = client.id;
    send(client, { t: 'joined', code: room.code, game: room.type, you: client.id });
    room.game.seatsChanged();
    room.broadcast(roomInfo(room));
    room.game.dirty = true;
  }

  function leaveRoom(client) {
    const room = client.room;
    if (!room) return;
    room.members = room.members.filter((m) => m !== client);
    if (client.seat >= 0 && room.seats[client.seat] === client) room.seats[client.seat] = null;
    client.room = null;
    client.seat = -1;
    if (room.host === client.id) { const h = room.members.find((m) => !m.bot && !m.watchOnly); room.host = h ? h.id : null; }
    // first spectator takes the free seat
    for (let i = 0; i < room.seats.length; i++) {
      if (room.seats[i]) continue;
      const spec = room.members.find((m) => m.seat < 0 && !m.watchOnly);
      if (!spec) break;
      room.seats[i] = spec;
      spec.seat = i;
      send(spec, { t: 'toast', msg: 'A seat opened up — you are playing now' });
    }
    const humans = room.members.some((m) => !m.bot && !m.watchOnly);
    if (!humans && room.screen && room.members.some((m) => m.watchOnly)) {
      // a big-screen room waits for the next players; drop leftover computer players
      room.members = room.members.filter((m) => !m.bot);
      room.seats = room.seats.map((m) => (m && m.bot ? null : m));
      room.host = null;
      room.game.seatsChanged();
      room.broadcast(roomInfo(room));
      room.game.dirty = true;
      return;
    }
    if (!humans) { // only computers / TVs left
      for (const m of room.members) if (m.watchOnly) { m.room = null; m.seat = -1; send(m, { t: 'lobby' }); }
      rooms.delete(room.code); return;
    }
    room.broadcast({ t: 'left', name: client.name });
    room.game.seatsChanged();
    room.broadcast(roomInfo(room));
    room.game.dirty = true;
  }

  function onMessage(client, raw) {
    if (raw.length > 4096) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    switch (m.t) {
      case 'join': {
        client.name = cleanName(m.name);
        let room;
        if (m.mode === 'code') {
          room = rooms.get(String(m.code || '').toUpperCase().trim());
          if (!room) { send(client, { t: 'error', msg: 'No room with that code. Check it and try again.' }); return; }
        } else {
          const type = String(m.game || '');
          if (!GAMES[type]) { send(client, { t: 'error', msg: 'Unknown game.' }); return; }
          if (m.mode === 'screen') {
            // a TV/laptop opens a public room and shows the code + QR; the first phone in becomes the VIP
            if (!GAMES[type].meta.tv) { send(client, { t: 'error', msg: 'That game has no big-screen mode.' }); return; }
            room = createRoom(type, true, true);
            m.watch = true;
          } else if (m.mode === 'create') room = createRoom(type, false);
          // quick match prefers a big-screen room that is still in its lobby
          else {
            const open = [...rooms.values()].filter((r) => r.type === type && r.isPublic && r.seats.includes(null));
            room = open.find((r) => r.screen && r.game.phase === 'lobby') || open[0] || createRoom(type, true);
          }
        }
        joinRoom(client, room, !!m.watch);
        break;
      }
      case 'g':
        if (client.room) {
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
          for (let i = 0; i < room.seats.length; i++) {
            if (room.seats[i]) continue;
            const spec = room.members.find((x) => x.seat < 0 && !x.watchOnly);
            if (!spec) break;
            room.seats[i] = spec; spec.seat = i;
          }
        }
        room.game.seatsChanged();
        room.broadcast(roomInfo(room));
        room.game.dirty = true;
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
      const list = [...rooms.values()].filter((r) => r.isPublic).map((r) => ({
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
    if (url.pathname === '/api/info') {
      // where phones should connect: the big screen uses this to build its QR code
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ips: lanAddresses(), port: req.socket.localPort }));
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
    const client = { id: nextId++, conn, name: 'Player', room: null, seat: -1 };
    clients.add(client);
    conn.on('message', (raw) => onMessage(client, raw));
    conn.on('close', () => { leaveRoom(client); clients.delete(client); });
  });

  let last = process.hrtime.bigint();
  const loop = setInterval(() => {
    const now = process.hrtime.bigint();
    const dt = Math.min(0.1, Number(now - last) / 1e9);
    last = now;
    for (const room of rooms.values()) {
      const g = room.game;
      try { if (g.tick) g.tick(dt); } catch (e) { console.error('tick error', e); }
      if (room.mod.meta.realtime || g.dirty) {
        g.dirty = false;
        sendViews(room);
      }
    }
  }, 1000 / tickRate);

  const heartbeat = setInterval(() => {
    for (const c of clients) {
      if (!c.conn.alive) { c.conn.terminate(); continue; }
      c.conn.alive = false;
      c.conn.ping();
    }
  }, 10000);

  function close() {
    clearInterval(loop);
    clearInterval(heartbeat);
    for (const c of clients) c.conn.terminate();
    for (const g of Object.values(GAMES)) if (g.shutdown) g.shutdown();
    history.flush();
    return new Promise((r) => server.close(() => r()));
  }

  return { server, rooms, clients, close, kithbaStore, nuktaStore, history, adminPin: admin.pin, dataDir: DATA_DIR };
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
