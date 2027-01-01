'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('net');
const { encodeFrame, FrameParser, acceptKey } = require('../ws');
const { createGameServer, cleanName, GAMES } = require('../server');

test('websocket accept key and framing', () => {
  assert.equal(acceptKey('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
  for (const n of [0, 125, 126, 65535]) {
    const p = new FrameParser(1 << 20);
    const out = p.push(encodeFrame('x'.repeat(n), 1, true));
    assert.equal(out[0].payload.length, n);
  }
  assert.throws(() => new FrameParser().push(encodeFrame('y'.repeat(70000), 1, true)), /too large/);
  assert.equal(cleanName('<b>hi</b>'), 'bhi/b');
});

const fs = require('fs');
const os = require('os');
const path = require('path');
async function startServer(opts = {}) {
  // every test server gets its own throwaway data folder (questions, admin PIN)
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn-test-'));
  const g = createGameServer({ dataDir, ...opts });
  await new Promise((r) => g.server.listen(0, '127.0.0.1', r));
  const close = g.close;
  return { ...g, port: g.server.address().port, url: `http://127.0.0.1:${g.server.address().port}`,
    close: async () => { await close(); fs.rmSync(dataDir, { recursive: true, force: true }); } };
}

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox = [];
  const waiters = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    inbox.push(m);
    if (inbox.length > 3000) inbox.splice(0, 1000);
    for (const w of [...waiters]) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m); }
  };
  return {
    ws, inbox,
    ready: new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }),
    send: (o) => ws.send(JSON.stringify(o)),
    g: (o) => ws.send(JSON.stringify({ t: 'g', ...o })),
    wait(pred, ms = 4000) {
      for (let i = inbox.length - 1; i >= 0; i--) if (pred(inbox[i])) return Promise.resolve(inbox[i]);
      return new Promise((resolve, reject) => {
        const w = { pred, resolve };
        waiters.push(w);
        setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) { waiters.splice(i, 1); reject(new Error('timeout')); } }, ms);
      });
    },
    next(pred, ms) { inbox.length = 0; return this.wait(pred, ms); },
    latest(t = 'v') { for (let i = inbox.length - 1; i >= 0; i--) if (inbox[i].t === t) return inbox[i]; return null; },
  };
}

async function pair(srv, game, n = 2) {
  const cs = Array.from({ length: n }, () => client(srv.port));
  await Promise.all(cs.map((c) => c.ready));
  cs[0].send({ t: 'join', name: 'P0', mode: 'create', game });
  const { code } = await cs[0].wait((m) => m.t === 'joined');
  for (let i = 1; i < n; i++) {
    cs[i].send({ t: 'join', name: 'P' + i, mode: 'code', code });
    await cs[i].wait((m) => m.t === 'joined');
  }
  await cs[0].wait((m) => m.t === 'room' && m.members.length === n);
  return { cs, code };
}
const closeAll = (cs) => cs.forEach((c) => c.ws.close());
const leaveAll = (cs) => cs.forEach((c) => c.send({ t: 'leave' })); // the Leave button; closing the browser only makes someone "away"

test('every game is listed and every page/script is served', async () => {
  const srv = await startServer();
  try {
    const games = await (await fetch(srv.url + '/api/games')).json();
    assert.deepEqual(games.map((g) => g.id).sort(), Object.keys(GAMES).sort());
    const html = await (await fetch(srv.url + '/')).text();
    for (const id of Object.keys(GAMES)) {
      assert.ok(html.includes(`games/${id}.js`), `index loads ${id}`);
      assert.equal((await fetch(`${srv.url}/games/${id}.js`)).status, 200);
    }
    assert.equal((await fetch(srv.url + '/shell.js')).status, 200);
    const raw = await new Promise((resolve) => {
      const s = net.connect(srv.port, '127.0.0.1', () => s.write('GET /../server.js HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'));
      let d = ''; s.on('data', (c) => (d += c)); s.on('end', () => resolve(d));
    });
    assert.match(raw, /^HTTP\/1\.1 (403|404)/);
  } finally { await srv.close(); }
});

test('quick match pairs players of the same game only', async () => {
  const srv = await startServer();
  try {
    const cs = Array.from({ length: 4 }, () => client(srv.port));
    await Promise.all(cs.map((c) => c.ready));
    cs[0].send({ t: 'join', name: 'A', mode: 'quick', game: 'connect4' });
    cs[1].send({ t: 'join', name: 'B', mode: 'quick', game: 'battleship' });
    const a = await cs[0].wait((m) => m.t === 'joined');
    const b = await cs[1].wait((m) => m.t === 'joined');
    assert.notEqual(a.code, b.code);
    cs[2].send({ t: 'join', name: 'C', mode: 'quick', game: 'connect4' });
    assert.equal((await cs[2].wait((m) => m.t === 'joined')).code, a.code);
    cs[3].send({ t: 'join', name: 'D', mode: 'quick', game: 'nope' });
    assert.match((await cs[3].wait((m) => m.t === 'error')).msg, /Unknown/);
    const list = await (await fetch(srv.url + '/api/rooms')).json();
    assert.equal(list.length, 2);
    closeAll(cs);
  } finally { await srv.close(); }
});

test('connect four plays to a win over the network', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b] } = await pair(srv, 'connect4');
    await a.wait((m) => m.t === 'v' && m.phase === 'play');
    const moves = [[a, 0], [b, 6], [a, 1], [b, 6], [a, 2], [b, 6], [a, 3]];
    for (const [c, col] of moves) {
      c.g({ a: 'drop', col });
      await a.next((m) => m.t === 'v' && m.board.some((x) => x >= 0) && m.last && m.last.col === col);
    }
    const end = await b.wait((m) => m.t === 'v' && m.phase === 'over');
    assert.equal(end.winner, 0);
    closeAll([a, b]);
  } finally { await srv.close(); }
});

test('battleship never leaks the enemy fleet over the wire', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b] } = await pair(srv, 'battleship');
    const va = await a.wait((m) => m.t === 'v' && m.phase === 'placing');
    const vb = await b.wait((m) => m.t === 'v' && m.phase === 'placing');
    assert.equal(va.my.ships.length, 5);
    assert.equal(va.enemy.sunk.length, 0);
    // A's entire message must not contain any of B's ship coordinates as ship objects
    const bShips = JSON.stringify(vb.my.ships);
    assert.ok(!JSON.stringify(va).includes(bShips));
    a.g({ a: 'ready' }); b.g({ a: 'ready' });
    const battle = await a.wait((m) => m.t === 'v' && m.phase === 'battle');
    assert.equal(battle.turn, 0);
    // A fires on a known B ship cell, sees hit; B sees the hit on its own fleet
    const s = vb.my.ships[0];
    a.g({ a: 'fire', x: s.x, y: s.y });
    const after = await a.wait((m) => m.t === 'v' && m.last);
    assert.equal(after.last.hit, true);
    const bView = await b.wait((m) => m.t === 'v' && m.my.hits.length === 1);
    assert.deepEqual(bView.my.hits[0], { x: s.x, y: s.y, hit: true });
    closeAll([a, b]);
  } finally { await srv.close(); }
});

test('quick draw: host starts, both play a round, round resolves', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b, c] } = await pair(srv, 'quickdraw', 3);
    b.g({ a: 'start' }); // not host
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(a.latest().phase, 'lobby');
    a.g({ a: 'start' });
    await a.wait((m) => m.t === 'v' && m.phase === 'wait');
    c.g({ a: 'tap' }); // false start
    await a.wait((m) => m.t === 'v' && m.phase === 'go', 7000);
    a.g({ a: 'tap', ms: 230 });
    b.g({ a: 'tap', ms: 310 });
    const res = await b.wait((m) => m.t === 'v' && m.phase === 'result');
    assert.equal(res.result.rows[0].name, 'P0');
    assert.equal(res.result.rows.find((r) => r.name === 'P2').fs, true);
    closeAll([a, b, c]);
  } finally { await srv.close(); }
});

test('cornhole: a full round over the network', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b] } = await pair(srv, 'cornhole');
    await a.wait((m) => m.t === 'v' && m.phase === 'aim');
    for (let i = 0; i < 8; i++) {
      const v = a.latest();
      const thrower = v.turn === 0 ? a : b;
      thrower.g({ a: 'throw', p: 0.2, aim: 0 });
      const fl = await b.next((m) => m.t === 'v' && m.phase === 'flying');
      assert.ok(fl.last.frames.length >= 1, 'animation frames sent to every phone');
      await a.next((m) => m.t === 'v' && (m.phase === 'aim' || m.phase === 'tally'), 8000);
    }
    const t = await b.wait((m) => m.t === 'v' && m.phase === 'tally');
    assert.deepEqual(t.thrown, [4, 4]);
    assert.ok(t.tally);
    assert.equal(t.bags[0].p.length, 48, '16 particles per bag sent to phones');
    closeAll([a, b]);
  } finally { await srv.close(); }
});

test('cornhole: physics runs off the main thread (server keeps ticking during a throw)', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b] } = await pair(srv, 'cornhole');
    const pg = await pair(srv, 'pong');
    await a.wait((m) => m.t === 'v' && m.phase === 'aim');
    const pong = pg.cs[0];
    await pong.wait((m) => m.t === 'v' && m.st === 'serve');
    a.g({ a: 'throw', p: require('../games/cornhole-physics').powerFor(180 + 0.46 * 360, 0.25), aim: 0, h: 0.25 });
    await a.wait((m) => m.t === 'v' && m.phase === 'throwing', 2000);
    pong.inbox.length = 0;
    const t0 = Date.now();
    await a.next((m) => m.t === 'v' && m.phase === 'flying', 8000);
    const gap = Date.now() - t0;
    const n = pong.inbox.filter((m) => m.t === 'v').length;
    assert.ok(n >= Math.floor(gap / 1000 * 60 * 0.6), `pong kept streaming during the physics (${n} updates in ${gap} ms)`);
    closeAll([a, b, ...pg.cs]);
  } finally { await srv.close(); }
});

test('computer players: only the host adds and removes them, they play, and a room with nobody else in it closes', async () => {
  const srv = await startServer();
  try {
    const { cs: [host, guest] } = await pair(srv, 'khamsa');
    guest.send({ t: 'bot', op: 'add' }); // not host: ignored
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(host.latest('room').members.length, 2);
    host.send({ t: 'bot', op: 'add' });
    const r = await host.wait((m) => m.t === 'room' && m.members.length === 3);
    const bot = r.members.find((m) => m.bot);
    assert.ok(bot && bot.seat >= 0 && /🤖/.test(bot.name));
    host.send({ t: 'bot', op: 'add' }); guest.send({ t: 'bot', op: 'remove', id: bot.id }); host.send({ t: 'bot', op: 'remove', id: bot.id });
    await host.wait((m) => m.t === 'room' && m.members.length === 3 && !m.members.some((x) => x.id === bot.id));
    const room = [...srv.rooms.values()].find((x) => x.type === 'khamsa'), g = room.game;
    g.botDelay = 0.02;
    host.g({ a: 'start' });
    await host.wait((m) => m.t === 'v' && m.phase === 'play');
    // the computer plays when its turn comes
    const seat = host.latest('room').members.find((m) => m.bot).seat;
    while (g.cur !== seat) g.turn++;
    g.beginTurn(); g.dirty = true;
    const n = g.n;
    await host.wait((m) => m.t === 'v' && m.last && m.last.seat === seat && m.last.n > n, 5000);
    // both humans leave: the room must close even though a computer is still seated
    leaveAll([host, guest]);
    await new Promise((r2) => setTimeout(r2, 200));
    assert.equal(srv.rooms.size, 0);
  } finally { await srv.close(); }
});

test('invitations: a link or QR code can show its game and who is in before anyone joins', async () => {
  const srv = await startServer();
  try {
    const ask = async (code) => (await fetch(`${srv.url}/api/room?code=${encodeURIComponent(code)}`)).json(), playing = async () => (await (await fetch(`${srv.url}/api/info`)).json()).playing;
    assert.equal(await playing(), 0);
    const { cs: [a, b], code } = await pair(srv, 'khamsa');
    a.send({ t: 'bot', op: 'add' }); await a.wait((m) => m.t === 'room' && m.members.length === 3);
    const tv = client(srv.port); await tv.ready; tv.send({ t: 'join', name: '📺 Screen', mode: 'code', code, watch: true }); await tv.wait((m) => m.t === 'joined');
    assert.deepEqual(await ask(code), { ok: true, code, game: 'khamsa', players: [{ name: 'P0' }, { name: 'P1' }], full: false, screen: false }, 'people only: no computers, no TV; a private room too');
    assert.equal((await ask(` ${code.toLowerCase()} `)).code, code);
    for (const wrong of ['ZZZZ', '', '%00', 'x'.repeat(3000)]) assert.deepEqual(await ask(wrong), { ok: false });
    assert.equal(await playing(), 2);
    drop(b); await a.wait((m) => m.t === 'room' && member(m, 'P1').away);
    assert.deepEqual((await ask(code)).players, [{ name: 'P0' }, { name: 'P1', away: true }]); assert.equal(await playing(), 1);
    const { cs, code: two } = await pair(srv, 'connect4'); assert.equal((await ask(two)).full, true);
    leaveAll([a, ...cs]); await nap(150); assert.deepEqual(await ask(two), { ok: false }, 'closed again');
    closeAll([a, tv, ...cs]);
  } finally { await srv.close(); }
});

test('games that have been taken out: a clear answer for old pages and links, and nothing left of them', async () => {
  const srv = await startServer();
  try {
    const list = await (await fetch(`${srv.url}/api/games`)).json(), page = await (await fetch(`${srv.url}/`)).text();
    for (const game of ['golf', 'risk']) {
      assert.ok(!list.some((g) => g.id === game));
      for (const mode of ['create', 'quick', 'screen']) {
        const c = client(srv.port); await c.ready;
        c.send({ t: 'join', name: 'Old page', mode, game, watch: mode === 'screen' });
        assert.match((await c.wait((m) => m.t === 'error')).msg, /Unknown game/);
        closeAll([c]);
      }
    }
    assert.equal(srv.rooms.size, 0);
    for (const [, file] of page.matchAll(/<script src="([^"]+)"/g)) assert.equal((await fetch(`${srv.url}/${file}`)).status, 200, file);
    for (const g of list) assert.ok(page.includes(`games/${g.id}.js`), `${g.id} has a screen`);
  } finally { await srv.close(); }
});

test('kithba: a question over the network, plus a watch-only TV screen', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b, c], code } = await pair(srv, 'kithba', 3);
    const tv = client(srv.port); await tv.ready;
    tv.send({ t: 'join', name: 'TV', mode: 'code', code, watch: true });
    const r = await a.wait((m) => m.t === 'room' && m.members.length === 4);
    const tvm = r.members.find((m) => m.name === 'TV');
    assert.equal(tvm.seat, -1); assert.equal(tvm.tv, true);
    const room = [...srv.rooms.values()].find((x) => x.type === 'kithba');
    room.game.speed = 20;
    a.g({ a: 'start' });
    await a.wait((m) => m.t === 'v' && m.phase === 'lie', 5000);
    a.g({ a: 'lie', text: 'one lie' }); b.g({ a: 'lie', text: 'two lie' }); c.g({ a: 'lie', text: 'three lie' });
    const pv = await b.wait((m) => m.t === 'v' && m.phase === 'pick', 5000);
    const tvv = await tv.wait((m) => m.t === 'v' && m.phase === 'pick', 5000);
    assert.equal(tvv.playing, false);
    assert.ok(tvv.options.every((o) => !o.mine));
    for (const x of [a, b, c]) { const v = x.latest(); x.g({ a: 'pick', opt: v.options.find((o) => !o.mine).id }); }
    const sv = await tv.wait((m) => m.t === 'v' && m.phase === 'scores', 10000);
    assert.equal(sv.reveal[sv.reveal.length - 1].kind, 'truth');
    assert.ok(sv.src.startsWith('https://'));
    void pv;
    // the TV never takes a seat, even when one frees up, and never becomes host
    a.send({ t: 'leave' });
    const r2 = await tv.wait((m) => m.t === 'room' && m.members.length === 3);
    assert.equal(r2.members.find((m) => m.name === 'TV').seat, -1);
    assert.notEqual(r2.host, tvm.id);
    // when every real player has gone, the room closes and the TV is sent back
    leaveAll([b, c]);
    await tv.wait((m) => m.t === 'lobby', 3000);
    assert.equal([...srv.rooms.values()].filter((x) => x.type === 'kithba').length, 0);
    tv.ws.close();
  } finally { await srv.close(); }
});

// ---------- Kithba question admin ----------
async function adminCall(srv, method, p, body, pin) {
  const res = await fetch(`${srv.url}/api/admin/${p}`, { method, headers: { 'Content-Type': 'application/json', ...(pin !== undefined ? { 'X-Admin-Pin': pin } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let j = {}; try { j = await res.json(); } catch {}
  return { status: res.status, ...j };
}

// a device that hosts: the shared screen, with the crown
async function hosting(srv, game) {
  const tv = client(srv.port); await tv.ready;
  tv.send({ t: 'join', name: '📺 Screen', mode: 'screen', game, watch: true });
  const j = await tv.wait((m) => m.t === 'joined');
  return { tv, code: j.code, key: j.key, id: j.you, room: srv.rooms.get(j.code) };
}
async function joins(srv, code, name, more = {}) {
  const c = client(srv.port); await c.ready; c.send({ t: 'join', name, mode: 'code', code, ...more });
  const j = await c.wait((m) => m.t === 'joined'); c.id = j.you; c.key = j.key; c.joined = j;
  return c;
}
const phaseIn = (room) => room.game.phase || room.game.match.state, hasRoom = (c, pred) => c.wait((m) => m.t === 'room' && pred(m));

test('hosting: in every game a device can open a room, show it and start the game; nobody else can', async () => {
  const srv = await startServer();
  try {
    const qr = await fetch(srv.url + '/vendor/qrcode.js'); assert.equal(qr.status, 200);
    for (const [game, mod] of Object.entries(GAMES)) {
      const { tv, code, key, id, room } = await hosting(srv, game), max = mod.meta.max, n = Math.max(2, mod.meta.min);
      const first = await hasRoom(tv, (m) => m.members.length === 1);
      assert.ok(key.length >= 16); assert.equal(first.host, id, `${game}: the screen is in charge`); assert.equal(first.screen, true);
      assert.deepEqual([first.members[0].seat, first.members[0].tv], [-1, true]);
      tv.g({ a: 'start' }); await tv.wait((m) => m.t === 'toast' && /Nobody has joined yet/.test(m.msg));
      const ps = []; for (let i = 0; i < n; i++) ps.push(await joins(srv, code, 'P' + i));
      await hasRoom(tv, (m) => m.members.length === n + 1); await nap(60);
      assert.equal(room.host, id, 'phones joining doesn\'t change that');
      assert.ok(['lobby', 'waiting'].includes(phaseIn(room)), `${game} waits for Start, also with ${n} of ${max} in`);
      ps[0].g({ a: 'start' }); await nap(60); assert.ok(['lobby', 'waiting'].includes(phaseIn(room)), `${game}: a player can't start it`);
      tv.g({ a: 'start' }); for (let i = 0; i < 80 && ['lobby', 'waiting'].includes(phaseIn(room)); i++) await nap(25);
      assert.ok(!['lobby', 'waiting'].includes(phaseIn(room)), `${game}: the screen starts it`);
      const v = await tv.wait((m) => m.t === 'v' && !['lobby', 'waiting'].includes(m.phase)); assert.ok(v);
      // everyone leaves: it stays open for the next group, and the screen stays in charge
      leaveAll(ps); await tv.next((m) => m.t === 'room' && m.members.length === 1);
      assert.equal(room.host, id); for (let i = 0; i < 80 && !['lobby', 'waiting'].includes(phaseIn(room)); i++) await nap(25);
      assert.ok(['lobby', 'waiting'].includes(phaseIn(room)), game);
      tv.send({ t: 'leave' }); await tv.wait((m) => m.t === 'lobby'); assert.ok(!srv.rooms.has(code), 'Exit with nobody there closes the room');
      closeAll([tv, ...ps]);
    }
  } finally { await srv.close(); }
});

test('hosting: only people with the code get in', async () => {
  const srv = await startServer();
  try {
    const { tv, code } = await hosting(srv, 'kithba');
    const q = client(srv.port); await q.ready; q.send({ t: 'join', name: 'Stranger', mode: 'quick', game: 'kithba' });
    assert.notEqual((await q.wait((m) => m.t === 'joined')).code, code, 'quick match goes elsewhere');
    await joins(srv, code, 'Ali');
    assert.ok(!(await (await fetch(srv.url + '/api/rooms')).json()).some((r) => r.code === code), 'and it isn\'t on the list of open tables');
    const seen = await (await fetch(`${srv.url}/api/room?code=${code}`)).json(); assert.deepEqual([seen.players, seen.screen], [[{ name: 'Ali' }], true]);
    closeAll([tv, q]);
  } finally { await srv.close(); }
});

test('hosting: another device can take over a room, if whoever runs it agrees', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b], code } = await pair(srv, 'khamsa'), room = srv.rooms.get(code), mo = room.host;
    const tv = await joins(srv, code, '📺 Screen', { watch: true, host: true });
    assert.equal(tv.key, '', 'not in charge yet'); await hasRoom(a, (m) => m.wants === tv.id); assert.equal(room.host, mo);
    b.send({ t: 'crown', to: tv.id }); await nap(50); assert.equal(room.host, mo, 'only the host can hand it over');
    a.send({ t: 'crown', no: true }); assert.match((await tv.wait((m) => m.t === 'toast')).msg, /P0 keeps the 👑/); await hasRoom(a, (m) => m.wants === null && m.members.length === 3);
    assert.deepEqual([room.host, room.screen], [mo, false]);
    // asked again, and this time it's a yes
    tv.send({ t: 'crown', ask: true }); await a.next((m) => m.t === 'room' && m.wants === tv.id); a.send({ t: 'crown', to: tv.id });
    const again = await tv.next((m) => m.t === 'joined'); assert.ok(again.key.length >= 16 && again.tv); await nap(40); assert.deepEqual([room.host, room.screen, room.wants], [tv.id, true, null]);
    a.g({ a: 'start' }); await nap(50); assert.equal(room.game.phase, 'lobby'); tv.g({ a: 'start' }); await a.wait((m) => m.t === 'v' && m.phase === 'play');
    assert.ok(a.latest().hand, 'and the one who ran it before plays on');
    // the screen hands it to a phone, which then runs the game while the screen goes on showing it
    tv.send({ t: 'crown', to: b.latest('joined').you }); await nap(50); assert.equal(room.host, b.latest('joined').you); assert.equal(room.screen, true);
    // that phone leaves: the screen is in charge again, not just anybody
    b.send({ t: 'leave' }); await nap(60); assert.equal(room.host, tv.id);
    // the screen leaves: a person takes over, and the game goes on
    tv.send({ t: 'leave' }); assert.equal((await a.wait((m) => m.t === 'left' && m.tv)).tv, true); await nap(40); assert.deepEqual([room.host, room.screen, room.game.phase], [mo, false, 'play']);
    // whoever runs it isn't looking at their phone: a screen that wants to host doesn't have to wait for an answer
    a.send({ t: 'here', on: false }); await nap(40); const tv2 = await joins(srv, code, '📺 Screen', { watch: true, host: true }); assert.equal(room.host, tv2.id); assert.ok(tv2.key);
    a.send({ t: 'here', on: true }); await nap(40); assert.equal(room.host, tv2.id, 'and keeps it');
    for (const bad of [{ to: 99999 }, { to: 'x' }, { to: tv2.id }, {}]) tv2.send({ t: 'crown', ...bad }); await nap(50); assert.equal(room.host, tv2.id);
    closeAll([a, b, tv, tv2]);
  } finally { await srv.close(); }
});

test('hosting: a screen that loses its connection keeps its room and its crown', async () => {
  const srv = await startServer({ hostGrace: 0.15, hold: 1 });
  try {
    const { tv, code, key, id, room } = await hosting(srv, 'quickdraw');
    // nobody has joined yet: still the same room, so the code people are typing stays right
    drop(tv); await nap(80); assert.ok(srv.rooms.has(code)); const tv2 = await rejoin(srv, key); const back = await tv2.wait((m) => m.t === 'joined'); assert.deepEqual([back.you, back.tv, back.back], [id, true, true]); await nap(40); assert.equal(room.host, id);
    const a = await joins(srv, code, 'Ali'), b = await joins(srv, code, 'Bee'); tv2.g({ a: 'start' }); await a.wait((m) => m.t === 'v' && m.phase !== 'lobby');
    drop(tv2); await hasRoom(a, (m) => m.host === a.id); assert.ok(room.members.some((m) => m.id === id && m.away), 'a phone runs the game meanwhile');
    const tv3 = await rejoin(srv, key); await tv3.wait((m) => m.t === 'joined'); await nap(60); assert.equal(room.host, id, 'and gives it back');
    // gone for good: the room becomes an ordinary one
    drop(tv3); const left = await a.wait((m) => m.t === 'left' && m.tv, 3000); assert.equal(left.why, 'late'); await nap(40); assert.deepEqual([room.screen, room.host], [false, a.id]);
    const late = await rejoin(srv, key, { code }); assert.deepEqual(await late.wait((m) => m.t === 'gone'), { t: 'gone', open: true });
    // a screen with an empty room that never comes back doesn't stay for ever
    const h = await hosting(srv, 'pong'); drop(h.tv); await nap(1300); assert.ok(!srv.rooms.has(h.code));
    closeAll([a, b, late]);
  } finally { await srv.close(); }
});

test('hosting: whoever runs the room can turn the device in their hand into the shared screen', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b, c], code } = await pair(srv, 'shilla', 3), room = srv.rooms.get(code), id = room.host, key = a.latest('joined').key;
    b.send({ t: 'screen' }); await nap(40); assert.equal(room.screen, false, 'only the host can');
    a.send({ t: 'screen' }); const j = await a.next((m) => m.t === 'joined'); assert.deepEqual([j.you, j.key, j.tv, j.back], [id, key, true, true]); await nap(40);
    assert.deepEqual([room.host, room.screen, room.seats.filter(Boolean).length], [id, true, 2]); assert.deepEqual(room.members.map((m) => [m.name, !!m.watchOnly]), [['📺 Screen', true], ['P1', false], ['P2', false]]);
    const mine = await joins(srv, code, 'P0'); await nap(40); assert.equal(room.seats.filter(Boolean).length, 3, 'their phone can join as a player');
    a.g({ a: 'start' }); await b.wait((m) => m.t === 'v' && m.phase !== 'lobby'); assert.ok(a.latest().players && !a.latest().hand, 'the screen sees no cards');
    closeAll([a, b, c, mine]);
    // not in the middle of a game
    const two = await pair(srv, 'connect4'), r2 = srv.rooms.get(two.code); two.cs[0].send({ t: 'screen' }); await two.cs[0].wait((m) => m.t === 'toast' && /between games/.test(m.msg)); assert.equal(r2.game.phase, 'play'); closeAll(two.cs);
  } finally { await srv.close(); }
});

test('hosting: in two-player games the next in line plays the winner', async () => {
  const srv = await startServer();
  try {
    for (const game of ['connect4', 'pong', 'battleship', 'cornhole']) {
      const { tv, code, room } = await hosting(srv, game), G = room.game, names = () => room.seats.map((m) => m && m.name);
      const over = (w) => { if (G.match) { G.match.state = 'over'; G.match.winner = w; } else { G.phase = 'over'; G.winner = w; } };
      const ps = []; for (const n of ['Ali', 'Bee', 'Cee', 'Dee']) ps.push(await joins(srv, code, n));
      await hasRoom(tv, (m) => m.members.length === 5); tv.g({ a: 'start' }); await nap(60); assert.ok(!['waiting', 'over'].includes(phaseIn(room)), game);
      tv.send({ t: 'next' }); await nap(40); assert.deepEqual(names(), ['Ali', 'Bee'], 'not while they\'re playing');
      over(1); ps[2].send({ t: 'next' }); await nap(40); assert.deepEqual(names(), ['Ali', 'Bee'], 'only the host says so');
      tv.send({ t: 'next' }); await ps[2].wait((m) => m.t === 'toast' && /You're up/.test(m.msg)); await nap(40);
      assert.deepEqual(names(), ['Cee', 'Bee'], `${game}: the loser makes room`); assert.ok(!['waiting', 'over'].includes(phaseIn(room)), `${game}: and it has begun`);
      over(0); tv.send({ t: 'next' }); await nap(60); assert.deepEqual(names(), ['Cee', 'Dee']);
      over(1); tv.send({ t: 'next' }); await nap(60); assert.deepEqual(names(), ['Ali', 'Dee'], 'whoever lost first is back first');
      over(2); tv.send({ t: 'next' }); await nap(60); assert.deepEqual(names(), ['Ali', 'Bee'], 'a draw: whoever had been playing longest');
      // another one for the same two: they can ask for it themselves, and so can the host
      over(0); tv.g({ a: 'rematch' }); await nap(40); assert.ok(!['waiting', 'over'].includes(phaseIn(room)), game); over(0); ps[2].g({ a: 'rematch' }); await nap(40); assert.equal(phaseIn(room), 'over', 'watchers can\'t'); ps[0].g({ a: 'rematch' }); await nap(40); assert.notEqual(phaseIn(room), 'over');
      leaveAll(ps); tv.send({ t: 'leave' }); await nap(40); assert.ok(!srv.rooms.has(code)); closeAll([tv, ...ps]);
    }
  } finally { await srv.close(); }
});

test('hosting: with the screen gone, two players who were waiting for Start just begin', async () => {
  const srv = await startServer();
  try {
    const { tv, code, room } = await hosting(srv, 'connect4'), a = await joins(srv, code, 'Ali'), b = await joins(srv, code, 'Bee'); await nap(40);
    assert.equal(room.game.phase, 'waiting'); tv.send({ t: 'crown', to: a.id }); await nap(40); assert.equal(room.game.phase, 'waiting', 'the phone has the Start button now'); tv.send({ t: 'leave' }); await nap(60); assert.equal(room.game.phase, 'play');
    // and the other way round: an ordinary room that a screen takes over waits from then on
    const c = client(srv.port); await c.ready; c.send({ t: 'join', name: 'Cee', mode: 'create', game: 'connect4' }); const two = (await c.wait((m) => m.t === 'joined')).code, r2 = srv.rooms.get(two);
    const s2 = await joins(srv, two, '📺 Screen', { watch: true, host: true }); await hasRoom(c, (m) => m.wants === s2.id); c.send({ t: 'crown', to: s2.id }); await nap(40); const d = await joins(srv, two, 'Dee'); await nap(50);
    assert.equal(r2.game.phase, 'waiting'); s2.g({ a: 'start' }); await nap(50); assert.equal(r2.game.phase, 'play');
    closeAll([tv, a, b, c, d, s2]);
  } finally { await srv.close(); }
});

test('nukta over the network: a screen hosts and adds a computer player, prompts stay private', async () => {
  const srv = await startServer();
  try {
    const tv = client(srv.port), a = client(srv.port), b = client(srv.port);
    await Promise.all([tv.ready, a.ready, b.ready]);
    tv.send({ t: 'join', name: 'TV', mode: 'screen', game: 'nukta' });
    const { code } = await tv.wait((m) => m.t === 'joined');
    a.send({ t: 'join', name: 'Ali', mode: 'code', code });
    await a.wait((m) => m.t === 'joined');
    b.send({ t: 'join', name: 'Bee', mode: 'code', code });
    await b.wait((m) => m.t === 'joined');
    tv.g({ a: 'start' });                                  // only 2 players: refused
    await tv.wait((m) => m.t === 'toast' && /3 players/.test(m.msg));
    b.send({ t: 'bot', op: 'add' });                       // only the host may add computer players
    tv.send({ t: 'bot', op: 'add' });
    const r = await tv.wait((m) => m.t === 'room' && m.members.filter((x) => x.seat >= 0).length === 3);
    assert.equal(r.members.filter((x) => x.bot).length, 1);
    tv.g({ a: 'start' });
    await tv.wait((m) => m.t === 'v' && m.phase === 'intro');
    tv.g({ a: 'skip' });
    const va = await a.wait((m) => m.t === 'v' && m.phase === 'write');
    const vb = await b.wait((m) => m.t === 'v' && m.phase === 'write');
    const vt = await tv.wait((m) => m.t === 'v' && m.phase === 'write');
    assert.equal(va.tasks.length, 2);
    assert.equal(vb.tasks.length, 2);
    assert.equal(vt.tasks.length, 0, 'the TV is not a player');
    for (const t of va.tasks) a.g({ a: 'answer', mi: t.mi, text: 'ALI-' + t.mi });
    const va2 = await a.wait((m) => m.t === 'v' && m.phase === 'write' && m.tasks.every((t) => t.answer));
    assert.ok(va2.tasks.every((t) => t.answer.startsWith('ALI-')));
    const vb2 = await b.wait((m) => m.t === 'v' && m.phase === 'write' && m.players.find((p) => p.name === 'Ali').done);
    assert.ok(!JSON.stringify(vb2).includes('ALI-'), 'Bee cannot see Ali\'s answers while writing');
    for (const t of vb.tasks) b.g({ a: 'safety', mi: t.mi });
    // the computer player answers on its own; voting starts once all three are in
    const vote = await tv.wait((m) => m.t === 'v' && (m.phase === 'vote' || m.phase === 'result'), 8000);
    assert.ok(vote.match && vote.match.q);
    closeAll([tv, a, b]);
  } finally { await srv.close(); }
});

test('kithba categories over the network: host picks, everyone sees it, the game follows it; admin lists categories', async () => {
  const srv = await startServer();
  try {
    const list = await adminCall(srv, 'GET', 'questions');
    assert.ok(list.categories.some((c) => c.id === 'hollywood') && !list.categories.some((c) => c.id === 'movies'));
    assert.ok(list.builtIn.every((q) => q.cat));
    const { cs: [a, b, c], code } = await pair(srv, 'kithba', 3);
    b.g({ a: 'cats', cats: ['geography'] }); // not the host
    a.g({ a: 'cats', cats: ['geography', 'proverbs'] });
    const v = await c.wait((m) => m.t === 'v' && m.cats && !m.cats.all);
    assert.deepEqual(v.cats.list.filter((x) => x.on).map((x) => x.id).sort(), ['geography', 'proverbs']);
    const room = srv.rooms.get(code);
    a.g({ a: 'start' });
    await a.wait((m) => m.t === 'v' && m.phase === 'intro');
    assert.ok(room.game.plan.every((p) => ['geography', 'proverbs'].includes(p.q.cat)));
    a.g({ a: 'skip' });
    const q = await b.wait((m) => m.t === 'v' && m.phase === 'lie');
    assert.ok(['Geography', 'Proverbs'].includes(q.cat.name));
    closeAll([a, b, c]);
  } finally { await srv.close(); }
});

test('admin: page is served, PIN is required off the host computer, wrong PINs get locked out', async () => {
  const srv = await startServer({ adminLocalBypass: false, adminPin: '246810' });
  try {
    const page = await fetch(srv.url + '/admin');
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Kithba questions/);
    assert.equal((await adminCall(srv, 'GET', 'whoami')).needPin, true);
    assert.equal((await adminCall(srv, 'GET', 'questions')).status, 401);
    assert.equal((await adminCall(srv, 'GET', 'questions', undefined, '000000')).status, 401);
    const ok = await adminCall(srv, 'GET', 'questions', undefined, '246810');
    assert.equal(ok.status, 200);
    assert.equal(ok.builtIn.length >= 35, true);
    for (let i = 0; i < 8; i++) await adminCall(srv, 'POST', 'login', {}, '111111');
    const locked = await adminCall(srv, 'GET', 'questions', undefined, '246810');
    assert.equal(locked.status, 429, 'locked out after repeated wrong PINs, even with the right one');
  } finally { await srv.close(); }
});

test('admin: hosted online (behind a proxy on the same machine) the PIN is always needed', async () => {
  const srv = await startServer({ adminPin: '135790' });
  try {
    const call = (p, h) => fetch(`${srv.url}/api/admin/${p}`, { headers: h }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));
    assert.equal((await call('whoami', { 'X-Forwarded-For': '203.0.113.9' })).needPin, true);
    assert.equal((await call('questions', { 'X-Forwarded-For': '203.0.113.9' })).status, 401);
    assert.equal((await call('questions', { Forwarded: 'for=203.0.113.9' })).status, 401);
    assert.equal((await call('questions', { 'X-Forwarded-For': '203.0.113.9', 'X-Admin-Pin': '135790' })).status, 200);
  } finally { await srv.close(); }
});

test('admin: on the host computer no PIN is needed; a PIN is generated and saved', async () => {
  const srv = await startServer();
  try {
    assert.equal((await adminCall(srv, 'GET', 'whoami')).needPin, false);
    assert.equal((await adminCall(srv, 'GET', 'questions')).status, 200);
    assert.match(srv.adminPin, /^\d{6}$/);
    const saved = JSON.parse(fs.readFileSync(path.join(srv.dataDir, 'admin.json'), 'utf8'));
    assert.equal(saved.pin, srv.adminPin);
  } finally { await srv.close(); }
});

test('admin: add, validate, edit, toggle, delete, mode, export/import — and it all persists', async () => {
  const srv = await startServer();
  try {
    const bad = await adminCall(srv, 'POST', 'questions', { q: 'no blank', a: '', house: ['x'] });
    assert.equal(bad.status, 400);
    assert.ok(bad.errors.length >= 2);
    const close = await adminCall(srv, 'POST', 'questions', { q: 'Mo drives a _____', a: 'Land Cruiser', house: ['landcruiser', 'Patrol', 'Tahoe', 'Prado'] });
    assert.equal(close.status, 400);
    assert.match(close.errors[0], /too close/);
    const check = await adminCall(srv, 'POST', 'check', { q: 'Mo drives a _____', a: 'Land Cruiser', house: ['Patrol', 'Tahoe', 'Prado'], lie: 'land cruisers' });
    assert.equal(check.lie.accepted, false);
    const add = await adminCall(srv, 'POST', 'questions', { q: 'Mo drives a ___', a: 'Land Cruiser', alts: 'LC, cruiser', house: 'Patrol\nTahoe\nPrado\nRange Rover', final: true });
    assert.equal(add.status, 200);
    const id = add.q.id;
    assert.equal(add.q.q, 'Mo drives a _____', 'short blanks are normalised');
    assert.deepEqual(add.q.alts, ['LC', 'cruiser']);
    assert.equal((await adminCall(srv, 'POST', 'questions', { q: 'Mo drives a _____', a: 'x', house: ['a', 'b', 'c'] })).status, 400, 'duplicates refused');
    const ed = await adminCall(srv, 'PUT', 'questions/' + id, { q: 'Mo drives a white _____', a: 'Land Cruiser', house: ['Patrol', 'Tahoe', 'Prado'] });
    assert.equal(ed.status, 200);
    assert.equal(ed.q.id, id);
    assert.equal((await adminCall(srv, 'POST', 'questions/dukhan/enabled', { on: false })).status, 200);
    let all = await adminCall(srv, 'GET', 'questions');
    assert.equal(all.builtIn.find((q) => q.id === 'dukhan').enabled, false);
    assert.equal(all.custom[0].q, 'Mo drives a white _____');
    // survives a restart
    const reread = new (require('../games/kithba-store').Store)(srv.dataDir);
    assert.equal(reread.data.custom.length, 1);
    assert.ok(reread.data.disabled.includes('dukhan'));
    // export -> import into a fresh store
    const ex = await adminCall(srv, 'GET', 'export');
    assert.equal(ex.questions.length, 1);
    await adminCall(srv, 'DELETE', 'questions/' + id);
    all = await adminCall(srv, 'GET', 'questions');
    assert.equal(all.custom.length, 0);
    const imp = await adminCall(srv, 'POST', 'import', { data: { questions: [...ex.questions, { q: 'broken' }] } });
    assert.equal(imp.added, 1);
    assert.equal(imp.skipped.length, 1);
    const m = await adminCall(srv, 'POST', 'mode', { mode: 'mine' });
    assert.equal(m.summary.mode, 'mine');
    assert.match(m.summary.warning, /top up/);
    assert.equal((await adminCall(srv, 'DELETE', 'questions/dukhan')).status, 404, 'built-ins can only be switched off, not deleted');
    const huge = await fetch(srv.url + '/api/admin/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'x'.repeat(1100000) }).catch(() => ({ status: 413 }));
    assert.equal(huge.status, 413);
  } finally { await srv.close(); }
});

test('admin: games use your questions straight away (only-mine mode)', async () => {
  const srv = await startServer();
  try {
    const mine = [];
    for (let i = 0; i < 8; i++) {
      const r = await adminCall(srv, 'POST', 'questions', { q: `Custom fact number ${i} is _____`, a: `answer${i}`, house: ['fake one', 'fake two', 'fake three'], final: i === 0 });
      mine.push(r.q.id);
    }
    await adminCall(srv, 'POST', 'mode', { mode: 'mine' });
    const { cs: [a, b] } = await pair(srv, 'kithba');
    const room = [...srv.rooms.values()].find((x) => x.type === 'kithba');
    room.game.speed = 20;
    a.g({ a: 'start' });
    const v = await a.wait((m) => m.t === 'v' && (m.phase === 'lie' || m.phase === 'intro') && m.q, 5000);
    assert.match(v.q, /Custom fact number \d is _____/);
    assert.ok(room.game.plan.every((p) => mine.includes(p.q.id)), 'every question in the game is one of yours');
    assert.equal(room.game.plan[6].q.id, mine[0], 'your final-round question is used for the Final Kithba');
    closeAll([a, b]);
  } finally { await srv.close(); }
});

test('nukta admin: page served, same PIN, add/check/edit/toggle/delete/mode/export/import, and games use them', async () => {
  const srv = await startServer({ adminLocalBypass: false, adminPin: '246810' });
  try {
    for (const p of ['/admin/nukta', '/admin/nukta/']) {
      const html = await (await fetch(srv.url + p)).text();
      assert.match(html, /Nukta prompts/);
    }
    assert.match(await (await fetch(srv.url + '/admin')).text(), /href="\/admin\/nukta"/, 'Kithba admin links to the Nukta admin');
    const P = '246810';
    assert.equal((await adminCall(srv, 'GET', 'nukta/questions')).status, 401, 'PIN required');
    assert.equal((await adminCall(srv, 'GET', 'nukta/questions', undefined, '000000')).status, 401);
    const list = await adminCall(srv, 'GET', 'nukta/questions', undefined, P);
    assert.equal(list.status, 200);
    assert.equal(list.builtIn.length, 240);
    assert.ok(list.categories.some((c) => c.id === 'spicy') && list.categories.some((c) => c.id === 'roast'));
    // dry-run check: errors, warnings, duplicates
    const c1 = await adminCall(srv, 'POST', 'nukta/check', { q: 'A terrible name for a perfume' }, P);
    assert.ok(c1.duplicate && c1.duplicate.builtIn);
    const c2 = await adminCall(srv, 'POST', 'nukta/check', { q: 'Fine new prompt', safe: ['z'.repeat(50)] }, P);
    assert.match(c2.errors[0], /45/);
    // add
    const add = await adminCall(srv, 'POST', 'nukta/questions', { q: 'What Mo really does at work', safe: ['Naps with his eyes open', 'Orders karak for everyone'], final: true }, P);
    assert.equal(add.status, 200);
    const id = add.q.id;
    assert.equal((await adminCall(srv, 'POST', 'nukta/questions', { q: 'what mo REALLY does at work?' }, P)).status, 400, 'duplicate refused');
    // editing keeps its own text from counting as a duplicate
    assert.equal((await adminCall(srv, 'POST', 'nukta/check', { q: 'What Mo really does at work', id }, P)).duplicate, null);
    const ed = await adminCall(srv, 'PUT', 'nukta/questions/' + id, { q: 'What Mo really does at work all day', safe: ['Naps with his eyes open'], final: true }, P);
    assert.equal(ed.status, 200);
    assert.equal(ed.q.q, 'What Mo really does at work all day');
    assert.equal((await adminCall(srv, 'PUT', 'nukta/questions/n001', { q: 'Hacking a built-in prompt' }, P)).status, 400, 'built-ins cannot be edited');
    assert.equal((await adminCall(srv, 'POST', 'nukta/questions/n001/enabled', { on: false }, P)).status, 200);
    // Kithba and Nukta are separate banks
    assert.equal((await adminCall(srv, 'GET', 'questions', undefined, P)).custom.length, 0);
    assert.equal(srv.nuktaStore.data.custom.length, 1);
    // export / import, and a Kithba file is refused
    const ex = await adminCall(srv, 'GET', 'nukta/export', undefined, P);
    assert.equal(ex.type, 'nukta-prompts');
    const kx = await adminCall(srv, 'GET', 'export', undefined, P);
    assert.equal((await adminCall(srv, 'POST', 'nukta/import', { data: kx }, P)).status, 400);
    const imp = await adminCall(srv, 'POST', 'nukta/import', { data: { type: 'nukta-prompts', questions: [{ q: 'Imported prompt number one' }, { q: 'Imported prompt number two' }] } }, P);
    assert.equal(imp.added, 2);
    // persisted to disk
    const reread = new (require('../games/nukta-store').Store)(srv.dataDir);
    assert.equal(reread.data.custom.length, 3);
    assert.ok(!reread.isEnabled('n001'));
    // games use them straight away
    await adminCall(srv, 'POST', 'nukta/mode', { mode: 'mine' }, P);
    const cs = [client(srv.port), client(srv.port), client(srv.port)];
    await Promise.all(cs.map((c) => c.ready));
    cs[0].send({ t: 'join', name: 'A', mode: 'create', game: 'nukta' });
    const { code } = await cs[0].wait((m) => m.t === 'joined');
    for (const c of cs.slice(1)) { c.send({ t: 'join', name: 'B', mode: 'code', code }); await c.wait((m) => m.t === 'joined'); }
    await cs[0].wait((m) => m.t === 'room' && m.members.length === 3);
    cs[0].g({ a: 'start' });
    await cs[0].wait((m) => m.t === 'v' && m.phase === 'intro');
    const room = [...srv.rooms.values()].find((r) => r.type === 'nukta');
    assert.equal(room.game.finalPrompt.id, id, 'your Last Nukta prompt is the final');
    const r1 = room.game.cur.matches.map((m) => m.p.id);
    assert.equal(r1.filter((x) => x.startsWith('c-')).length, 2, 'round 1 uses your other 2 prompts first, then tops up with built-ins');
    assert.ok(!r1.includes('n001'), 'switched-off built-in not used');
    // delete
    assert.equal((await adminCall(srv, 'DELETE', 'nukta/questions/' + id, undefined, P)).status, 200);
    assert.equal((await adminCall(srv, 'DELETE', 'nukta/questions/' + id, undefined, P)).status, 404);
    closeAll(cs);
  } finally { await srv.close(); }
});

test('table tennis still works inside the hub', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b] } = await pair(srv, 'pong');
    await a.wait((m) => m.t === 'v' && m.st === 'serve');
    b.g({ a: 'i', x: 990, y: 0 });
    a.g({ a: 'serve' });
    const s = await a.wait((m) => m.t === 'v' && m.sc[0] === 1, 6000);
    assert.ok(s);
    closeAll([a, b]);
  } finally { await srv.close(); }
});

test('spectator promotion, host handover, empty room cleanup', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b, c] } = await pair(srv, 'connect4', 3);
    const r = c.latest('room');
    assert.equal(r.members.find((m) => m.name === 'P2').seat, -1);
    a.send({ t: 'leave' });
    const r2 = await c.wait((m) => m.t === 'room' && m.members.length === 2);
    assert.equal(r2.members.find((m) => m.name === 'P2').seat, 0, 'spectator took the free seat');
    assert.equal(r2.host, r2.members.find((m) => m.name === 'P1').id, 'host moved on');
    await c.wait((m) => m.t === 'toast' && /seat/.test(m.msg));
    leaveAll([b, c]);
    await new Promise((res) => setTimeout(res, 150));
    assert.equal(srv.rooms.size, 0);
  } finally { await srv.close(); }
});

test('khamsa over the network: teams, a TV, private hands, and a whole game played from what each phone can see', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b, c], code } = await pair(srv, 'khamsa', 3);
    const tv = client(srv.port); await tv.ready;
    tv.send({ t: 'join', name: 'TV', mode: 'code', code, watch: true });
    await tv.wait((m) => m.t === 'joined');
    await a.wait((m) => m.t === 'v' && m.phase === 'lobby' && m.teams.length === 3); // three people: everyone for themselves
    a.send({ t: 'set', key: 'teams', v: '2' });
    await b.wait((m) => m.t === 'v' && m.phase === 'lobby' && m.teams.length === 2);
    b.g({ a: 'start' }); // not the host
    a.send({ t: 'bot', op: 'add' });
    await a.wait((m) => m.t === 'v' && m.phase === 'lobby' && m.pick.length === 4);
    a.g({ a: 'start' });
    const first = await Promise.all([a, b, c].map((x) => x.wait((m) => m.t === 'v' && m.phase === 'play')));
    assert.equal(first.length, 3);
    srv.rooms.get(code).game.botDelay = 0.01;

    // each phone picks a random legal move using only its own messages
    const CORNERS = [0, 9, 90, 99];
    const spots = (v, k) => v.chips.flatMap((t, i) => (k === 23 || k === 49 ? t >= 0 && t !== v.team && !v.lines.some((l) => l.cells.includes(i)) : t < 0 && (k === 10 || k === 36 ? !CORNERS.includes(i) : v.board[i] === k)) ? [i] : []); // J♠ J♣ remove, J♥ J♦ are wild
    let end = null, turns = 0;
    const seats = [a, b, c].map((x) => x.latest().seat);
    assert.equal(new Set(seats).size, 3);
    for (let k = 0; k < 4000 && !end; k++) {
      const v = a.latest();
      if (v.phase === 'over') { end = v; break; }
      const i = seats.indexOf(v.queue[0]);
      if (i < 0) { await new Promise((r) => setTimeout(r, 5)); continue; } // the computer's turn
      const me = [a, b, c][i], mine = await me.wait((m) => m.t === 'v' && (m.phase === 'over' || (m.last ? m.last.n : 0) >= (v.last ? v.last.n : 0)));
      if (mine.phase === 'over') continue;
      const dead = mine.dead.indexOf(true), n = mine.last ? mine.last.n : 0;
      const moves = mine.hand.flatMap((card) => spots(mine, card).map((cell) => ({ a: 'play', card, cell })));
      me.g(mine.canSwap ? { a: 'swap', card: mine.hand[dead] } : moves.length ? moves[(k * 7) % moves.length] : { a: 'pass' });
      await me.wait((m) => m.t === 'v' && m.last && m.last.n > n);
      turns++;
    }
    assert.ok(end, 'the game ended');
    assert.ok(turns > 5);
    assert.deepEqual([a, b, c].flatMap((x) => x.inbox.filter((m) => m.t === 'toast')), [], 'no move was refused');
    const shown = await tv.wait((m) => m.t === 'v' && m.phase === 'over');
    assert.equal(shown.winner, end.winner);
    assert.ok(tv.inbox.filter((m) => m.t === 'v').every((m) => !('hand' in m) && !('dead' in m)), 'the TV never gets a hand');
    a.g({ a: 'lobby' });
    await b.wait((m) => m.t === 'v' && m.phase === 'lobby');
    closeAll([a, b, c, tv]);
  } finally { await srv.close(); }
});

test('shilla over the network: a crew with a computer diver, a TV, private cards, and whole dives played from what each phone can see', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b, c], code } = await pair(srv, 'shilla', 3);
    const tv = client(srv.port); await tv.ready;
    tv.send({ t: 'join', name: 'TV', mode: 'code', code, watch: true });
    await tv.wait((m) => m.t === 'joined');
    a.send({ t: 'set', key: 'level', v: 'easy' });
    a.send({ t: 'bot', op: 'add' });
    await a.wait((m) => m.t === 'room' && m.members.length === 5);
    b.g({ a: 'start' }); // not the host
    a.g({ a: 'start' });
    const phones = [a, b, c], first = await Promise.all(phones.map((x) => x.wait((m) => m.t === 'v' && m.phase === 'round')));
    const seats = first.map((v) => v.seat);
    assert.equal(new Set(seats).size, 3);
    assert.equal(new Set(first.flatMap((v) => v.hand)).size, 6, 'six different cards in three hands');
    const G = srv.rooms.get(code).game; G.pace = 0.01;
    let end = null, taken = 0;
    for (let k = 0; k < 6000 && !end; k++) {
      const i = k % 3, me = phones[i], v = me.latest(), p = v.players.find((x) => x.seat === v.seat);
      if (v.phase === 'over') { end = v; break; }
      if (v.phase === 'result' && !p.ok) me.g({ a: 'ok' });
      else if (v.phase === 'round' && !p.places[v.round]) {
        const held = v.players.map((x) => x.places[v.round]), free = [1, 2, 3, 4].filter((n) => !held.includes(n));
        me.g({ a: 'take', place: free.length && k % 5 ? free[k % free.length] : 1 + (k % 4) }); taken++; // now and then somebody else's
      } else if (v.phase === 'round' && !p.ok && v.players.every((x) => x.places[v.round])) me.g({ a: 'ok' });
      await new Promise((r) => setTimeout(r, 4));
    }
    assert.ok(end, `the game ended: ${JSON.stringify(a.latest()).slice(0, 300)}`);
    assert.ok(taken >= 12);
    assert.ok(end.pearls === 3 || end.sharks === 3);
    for (const x of [...phones, tv]) for (const v of x.inbox.filter((m) => m.t === 'v' && m.phase === 'round')) {
      assert.ok(v.players.every((p) => !p.cards), 'nobody\'s cards are sent before they are shown');
      assert.equal('hand' in v, x !== tv);
      assert.ok(v.board.length <= [0, 3, 4, 5][v.round]);
    }
    a.g({ a: 'lobby' });
    await b.wait((m) => m.t === 'v' && m.phase === 'lobby');
    closeAll([...phones, tv]);
  } finally { await srv.close(); }
});

test('jibna over the network: everyone at once, a TV, a phone that drops out half way, and a whole game from what each phone is told', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b, c], code } = await pair(srv, 'jibna', 3);
    const tv = client(srv.port); await tv.ready;
    tv.send({ t: 'join', name: 'TV', mode: 'code', code, watch: true });
    await tv.wait((m) => m.t === 'joined');
    a.send({ t: 'set', key: 'length', v: 'short' });
    a.send({ t: 'bot', op: 'add' });
    await a.wait((m) => m.t === 'room' && m.members.length === 5);
    a.g({ a: 'start' });
    const phones = [a, b, c];
    await Promise.all([...phones, tv].map((x) => x.wait((m) => m.t === 'v' && m.phase === 'play' && m.board && m.tables)));
    srv.rooms.get(code).game.pace = 0.01;
    const key = b.latest('joined').key, mine = (v) => JSON.stringify([v.phase, v.turn, v.can]); let end = null, moves = 0, dropped = false;
    for (let k = 0; k < 6000 && !end; k++) {
      const i = k % 3, me = phones[i], v = me.latest();
      if (v.phase === 'over') { end = v; break; }
      if (v.turn === 3 && !dropped) { // a phone locks and comes back: same seat, and the layout of the table again
        dropped = true; drop(b); await nap(60); phones[1] = await rejoin(srv, key);
        const back = await phones[1].wait((m) => m.t === 'v' && m.phase === 'play' && m.board); assert.equal(back.players.find((p) => p.seat === back.seat).name, 'P1'); continue;
      }
      const o = v.can; // null once you're done
      if (o) {
        const vat = o.vats.findIndex((x) => x.length), up = o.build.indexOf(true);
        if (o.make.length) me.g({ a: 'make', space: o.make[(k * 7) % o.make.length] });
        else if (vat >= 0) me.g({ a: 'vat', vat, space: o.vats[vat][k % o.vats[vat].length] });
        else if (up >= 0) me.g({ a: 'build', up });
        else if (o.fetch.length && k % 4) me.g({ a: 'fetch', n: o.fetch[k % o.fetch.length], helper: o.ready[k % o.ready.length] });
        else if (o.barn) me.g({ a: 'barn', helper: o.ready[0] });
        else me.g({ a: 'done' });
        moves++;
        for (let t = 0; t < 200 && mine(me.latest()) === mine(v); t++) await nap(3); // until it has gone through
      } else await nap(3);
    }
    assert.ok(end, `the game ended: ${JSON.stringify(a.latest()).slice(0, 300)}`);
    assert.ok(moves > 30, `${moves}`);
    assert.deepEqual(phones.flatMap((x) => x.inbox.filter((m) => m.t === 'toast' && !/back/.test(m.msg || ''))), [], 'no move was refused');
    const shown = await tv.wait((m) => m.t === 'v' && m.phase === 'over');
    assert.deepEqual(shown.winners, end.winners);
    assert.equal(tv.inbox.filter((m) => m.t === 'v' && m.board).length, 1, 'the layout is only sent once');
    a.g({ a: 'lobby' });
    await c.wait((m) => m.t === 'v' && m.phase === 'lobby');
    closeAll([...phones, tv]);
  } finally { await srv.close(); }
});

test('junk messages and bad game actions never crash the server', async () => {
  const srv = await startServer();
  try {
    const cs = [];
    for (const game of Object.keys(GAMES)) {
      const { cs: pairCs } = await pair(srv, game, Math.max(2, GAMES[game].meta.min));
      cs.push(...pairCs);
    }
    const junk = ['nope', '{}', 'null', '[]', '{"t":"g"}', '{"t":"g","a":"fire","x":"zz"}', '{"t":"g","a":"move","i":99}',
      '{"t":"g","a":"drop","col":-5}', '{"t":"g","a":"pass","to":"x"}', '{"t":"g","a":"kick","n":null}', '{"t":"g","a":"i","x":1e309}',
      '{"t":"g","a":"tap","ms":-1}', '{"t":"g","a":"team","team":"x"}', '{"t":"g","a":"team","id":{},"team":1}', '{"t":"g","a":"start"}', '{"t":"g","a":"play","card":null,"cell":1e9}', '{"t":"g","a":"play","card":49,"cell":-1}', '{"t":"g","a":"play","card":-1,"cell":0}', '{"t":"g","a":"swap","card":[]}', '{"t":"g","a":"nudge"}', '{"t":"g","a":"lobby"}', '{"t":"g","a":"rematch"}',
      '{"t":"g","a":"make","space":"x"}', '{"t":"g","a":"vat","vat":-1,"space":{}}', '{"t":"g","a":"vat","vat":{},"space":1e9}', '{"t":"g","a":"fetch","n":9,"helper":"a"}', '{"t":"g","a":"fetch","n":1,"helper":-1}', '{"t":"g","a":"barn"}', '{"t":"g","a":"build","up":[9]}', '{"t":"g","a":"undo"}', '{"t":"g","a":"more"}', '{"t":"g","a":"board"}', '{"t":"g","a":"go"}', '{"t":"g","a":"done"}',
      '{"t":"g","a":"take","place":[]}', '{"t":"g","a":"take","place":1e9}', '{"t":"g","a":"use","card":{},"to":"x","rank":-1}', '{"t":"g","a":"agree","yes":"?"}', '{"t":"g","a":"guess","v":{}}', '{"t":"g","a":"drop","card":99}', '{"t":"g","a":"pass","card":null}', '{"t":"g","a":"ok"}', 'x'.repeat(5000)];
    for (const c of cs) for (const j of junk) c.ws.send(j);
    for (const c of cs) { c.send({ t: 'ping', ts: 7 }); await c.wait((m) => m.t === 'pong'); }
    closeAll(cs);
  } finally { await srv.close(); }
});

test('load: 40 phones across all games', async () => {
  const srv = await startServer();
  try {
    const all = [];
    const ids = Object.keys(GAMES);
    for (let i = 0; i < 8; i++) {
      const { cs } = await pair(srv, ids[i % ids.length], i % ids.length >= 2 && ids[i % ids.length] !== 'connect4' ? 5 : 5);
      all.push(...cs);
    }
    assert.equal(all.length, 40);
    await Promise.all(all.map((c) => c.wait((m) => m.t === 'v')));
    const t0 = Date.now();
    await new Promise((r) => setTimeout(r, 1000));
    // pong rooms stream at ~60 Hz; make sure the loop keeps up under load
    const pongClient = all.find((c) => c.latest('room') && c.latest('room').game === 'pong');
    pongClient.inbox.length = 0;
    await new Promise((r) => setTimeout(r, 1000));
    const n = pongClient.inbox.filter((m) => m.t === 'v').length;
    assert.ok(n > 45, `pong updates per second under load: ${n}`);
    void t0;
    closeAll(all);
  } finally { await srv.close(); }
});

test('game settings over the network: only the host, only valid choices, only between games; everyone sees them', async () => {
  const srv = await startServer();
  try {
    const games = await (await fetch(srv.url + '/api/games')).json();
    for (const id of ['kithba', 'nukta', 'quickdraw', 'cornhole']) assert.ok(games.find((g) => g.id === id).settings, `${id} declares a length setting`);
    const { cs: [a, b, c], code } = await pair(srv, 'kithba', 3);
    const room = srv.rooms.get(code);
    assert.equal((await c.wait((m) => m.t === 'room')).settings.rounds, 2, 'default');
    b.send({ t: 'set', key: 'rounds', v: 4 });                 // not the host: ignored
    a.send({ t: 'set', key: 'rounds', v: 9 });                 // not an option: ignored
    a.send({ t: 'set', key: 'nonsense', v: 1 });               // not a setting: ignored
    a.send({ t: 'set', key: 'rounds', v: '3' });
    const r = await c.wait((m) => m.t === 'room' && m.settings.rounds === 3);
    assert.equal(r.settings.rounds, 3, 'everyone sees the new choice');
    assert.equal(room.settings.rounds, 3);
    a.g({ a: 'start' });
    await a.wait((m) => m.t === 'v' && m.phase === 'intro');
    assert.equal(room.game.plan.length, 10, '3 rounds of 3 + the final');
    a.send({ t: 'set', key: 'rounds', v: 1 });                 // mid-game: refused with a message
    await a.wait((m) => m.t === 'toast' && /between games/.test(m.msg));
    assert.equal(room.settings.rounds, 3);
    closeAll([a, b, c]);
  } finally { await srv.close(); }
});

test('play history over the network: shared by rooms, survives a restart, admin shows it and can start fresh', async () => {
  const dir = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'gn-hist-'));
  let srv = await startServer({ dataDir: dir });
  try {
    const { cs: [a, b], code } = await pair(srv, 'kithba', 2);
    a.g({ a: 'start' });
    await a.wait((m) => m.t === 'v' && m.phase === 'intro');
    const first = srv.rooms.get(code).game.plan.map((p) => p.q.id);
    closeAll([a, b]);
    const list = await adminCall(srv, 'GET', 'questions');
    assert.equal(list.played.played, 7);
    assert.equal(list.played.total, list.builtIn.length);
    await srv.close();
    srv = await startServer({ dataDir: dir }); // restart
    assert.equal((await adminCall(srv, 'GET', 'questions')).played.played, 7, 'remembered after a restart');
    const p2 = await pair(srv, 'kithba', 2);
    p2.cs[0].g({ a: 'start' });
    await p2.cs[0].wait((m) => m.t === 'v' && m.phase === 'intro');
    const second = srv.rooms.get(p2.code).game.plan.map((p) => p.q.id);
    assert.ok(second.every((id) => !first.includes(id)), 'a new room after a restart gets different questions');
    closeAll(p2.cs);
    const r = await adminCall(srv, 'DELETE', 'history');
    assert.equal(r.played.played, 0);
    assert.equal((await adminCall(srv, 'GET', 'nukta/questions')).played.played, 0, 'Nukta has its own history');
  } finally { await srv.close(); require('fs').rmSync(dir, { recursive: true, force: true }); }
});

// ---------- phones that drop out and come back ----------
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const drop = (c) => { c.ws.close(); }; // what a phone does when its screen locks
const member = (r, name) => r.members.find((m) => m.name === name) || {};
async function rejoin(srv, key, extra = {}) { const c = client(srv.port); await c.ready; c.send({ t: 'rejoin', key, ...extra }); return c; }
const joined = (c) => c.latest('joined');
const seatApi = async (srv, body) => (await fetch(`${srv.url}/api/seat`, { method: 'POST', body: JSON.stringify(body) })).json();

test('away: a phone that drops out keeps its seat, its cards and its place, and gets them back with its key', async () => {
  const srv = await startServer();
  try {
    const { cs: [host, sara], code } = await pair(srv, 'khamsa');
    host.g({ a: 'start' });
    const before = await sara.wait((m) => m.t === 'v' && m.phase === 'play');
    const { key, you } = joined(sara);
    assert.match(key, /^[0-9a-f]{32}$/);
    drop(sara);
    const r = await host.wait((m) => m.t === 'room' && member(m, 'P1').away);
    assert.equal(r.members.length, 2);
    assert.ok(member(r, 'P1').left > 290 && member(r, 'P1').left <= 300, 'kept for five minutes');
    assert.equal(host.latest('left'), null, 'nobody is told she left');
    assert.equal(host.latest().phase, 'play');
    const again = await rejoin(srv, key);
    const j = await again.wait((m) => m.t === 'joined');
    assert.deepEqual([j.you, j.code, j.game, j.back, j.key], [you, code, 'khamsa', true, key]);
    const v = await again.wait((m) => m.t === 'v');
    assert.equal(v.phase, 'play');
    assert.deepEqual(v.hand, before.hand);
    assert.equal(v.seat, before.seat);
    const r2 = await host.wait((m) => m.t === 'room' && !member(m, 'P1').away);
    assert.equal(member(r2, 'P1').id, you);
    assert.equal(srv.rooms.size, 1);
    // the key is the only way in, so nobody else may ever see it
    const seen = JSON.stringify(host.inbox) + await (await fetch(srv.url + '/api/rooms')).text() + await (await fetch(srv.url + '/api/info')).text();
    assert.ok(!seen.includes(key));
    closeAll([host, again]);
  } finally { await srv.close(); }
});

test('away: the seat is given up after the hold; a late phone is told, and can join afresh', async () => {
  const srv = await startServer({ hold: 0.4 });
  try {
    const { cs: [a, b], code } = await pair(srv, 'connect4');
    await a.wait((m) => m.t === 'v' && m.phase === 'play');
    const { key } = joined(b);
    drop(b);
    const left = await a.wait((m) => m.t === 'left');
    assert.deepEqual([left.name, left.why], ['P1', 'late']);
    await a.wait((m) => m.t === 'v' && m.phase === 'waiting');
    const late = await rejoin(srv, key, { code });
    assert.equal((await late.wait((m) => m.t === 'gone')).open, true, 'the table is still there');
    late.send({ t: 'join', name: 'P1', mode: 'code', code, key });
    assert.equal((await late.wait((m) => m.t === 'joined')).back, undefined);
    // when everyone has been gone for that long, the room closes
    drop(a); drop(late);
    await nap(700);
    assert.equal(srv.rooms.size, 0);
    const c = await rejoin(srv, key, { code });
    assert.equal((await c.wait((m) => m.t === 'gone')).open, false);
    drop(c);
  } finally { await srv.close(); }
});

test('away: only the Leave button really quits', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b] } = await pair(srv, 'battleship');
    const { key } = joined(b);
    b.send({ t: 'leave' });
    assert.equal((await a.wait((m) => m.t === 'left')).why, undefined);
    assert.equal((await a.wait((m) => m.t === 'room' && m.members.length === 1)).members[0].name, 'P0');
    const c = await rejoin(srv, key); await c.wait((m) => m.t === 'gone');
    closeAll([a, b, c]);
  } finally { await srv.close(); }
});

test('away: alone against computers, the game waits for you', async () => {
  for (const game of ['khamsa', 'shilla', 'jibna']) {
    const srv = await startServer();
    try {
      const a = client(srv.port); await a.ready;
      a.send({ t: 'join', name: 'Mo', mode: 'create', game });
      const { key } = await a.wait((m) => m.t === 'joined');
      for (let i = 0; i < 2; i++) a.send({ t: 'bot', op: 'add' });
      await a.wait((m) => m.t === 'room' && m.members.length === 3);
      const room = [...srv.rooms.values()][0]; room.game.botDelay = 0.01; room.game.pace = 0.01;
      a.g({ a: 'start' }); await a.wait((m) => m.t === 'v' && m.phase !== 'lobby' && (m.players || m.chips));
      drop(a); await nap(60);
      assert.equal(room.still, true, game);
      const now = () => JSON.stringify(room.game.view(null)), was = now(); await nap(300);
      assert.equal(now(), was, `${game}: the computers do not play on by themselves`);
      const b = await rejoin(srv, key); await b.wait((m) => m.t === 'v' && m.phase !== 'lobby' && (m.players || m.chips));
      assert.equal(b.latest('room').still, false);
      closeAll([b]);
    } finally { await srv.close(); }
  }
});

test('away: a second tab asks first; taking over sends the old one away for good', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b] } = await pair(srv, 'connect4');
    const { key, you } = joined(a);
    const tab = await rejoin(srv, key);
    assert.equal((await tab.wait((m) => m.t === 'busy')).game, 'connect4');
    tab.send({ t: 'rejoin', key, take: true });
    assert.equal((await tab.wait((m) => m.t === 'joined')).you, you);
    await a.wait((m) => m.t === 'moved');
    await nap(80);
    const r = b.latest('room');
    assert.equal(r.members.length, 2, 'never listed twice');
    assert.ok(!member(r, 'P0').away, 'the old connection closing does not make the player away');
    closeAll([tab, b]);
  } finally { await srv.close(); }
});

test('away: a connection that died without a goodbye does not lock its owner out', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b] } = await pair(srv, 'connect4');
    const { key, you } = joined(b);
    for (const m of [...srv.rooms.values()][0].members) m.seen -= 30; // the server hasn't heard from either phone for 30 s
    const c = await rejoin(srv, key);
    assert.equal((await c.wait((m) => m.t === 'joined')).you, you);
    closeAll([a, c]);
  } finally { await srv.close(); }
});

test('away: joining with the code gives the same phone its seat back; the same name from another phone is asked', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b], code } = await pair(srv, 'quickdraw');
    const { key, you } = joined(b), hostId = joined(a).you;
    drop(b); await a.wait((m) => m.t === 'room' && member(m, 'P1').away);
    // the shared link opened again on the same phone
    const c = client(srv.port); await c.ready;
    c.send({ t: 'join', name: 'P1', mode: 'code', code, key });
    let j = await c.wait((m) => m.t === 'joined'); assert.equal(j.you, you); assert.equal(j.back, true);
    drop(c); await a.next((m) => m.t === 'room' && member(m, 'P1').away);
    // another phone or browser, which doesn't have the key
    const d = client(srv.port); await d.ready;
    d.send({ t: 'join', name: 'p1', mode: 'code', code });
    assert.equal((await d.wait((m) => m.t === 'twin')).name, 'P1');
    assert.equal(a.latest('room').members.length, 2, 'nothing happens until they answer');
    const e = client(srv.port); await e.ready;
    e.send({ t: 'join', name: 'P1', mode: 'code', code, fresh: true }); // "No, I'm someone else"
    j = await e.wait((m) => m.t === 'joined'); assert.notEqual(j.you, you);
    d.send({ t: 'join', name: 'p1', mode: 'code', code, claim: true }); // "Yes, that's me"
    j = await d.wait((m) => m.t === 'joined'); assert.equal(j.you, you);
    assert.equal(a.latest('room').members.length, 3);
    // someone who's here is never offered to a namesake
    const f = client(srv.port); await f.ready;
    f.send({ t: 'join', name: 'P0', mode: 'code', code, claim: true });
    j = await f.wait((m) => m.t === 'joined'); assert.notEqual(j.you, hostId);
    closeAll([a, d, e, f]);
  } finally { await srv.close(); }
});

test('away: starting something else gives the kept seat up straight away', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b] } = await pair(srv, 'connect4');
    const { key } = joined(b); drop(b);
    await a.wait((m) => m.t === 'room' && member(m, 'P1').away);
    const c = client(srv.port); await c.ready;
    c.send({ t: 'join', name: 'P1', mode: 'create', game: 'quickdraw', key });
    await c.wait((m) => m.t === 'joined' && m.game === 'quickdraw');
    await a.wait((m) => m.t === 'room' && m.members.length === 1);
    closeAll([a, c]);
  } finally { await srv.close(); }
});

test('away: the crown moves on after a while and comes back with its owner; the acting host can remove someone', async () => {
  const srv = await startServer({ hostGrace: 0.2 });
  try {
    const { cs: [a, b, c] } = await pair(srv, 'kithba', 3);
    const ids = [a, b, c].map((x) => joined(x).you), { key } = joined(a);
    drop(a);
    let r = await b.wait((m) => m.t === 'room' && member(m, 'P0').away);
    assert.equal(r.host, ids[0], 'not at once: it may be a short glance at another app');
    r = await b.wait((m) => m.t === 'room' && m.host === ids[1]);
    drop(c); await b.wait((m) => m.t === 'room' && member(m, 'P2').away);
    const a2 = await rejoin(srv, key);
    r = await b.wait((m) => m.t === 'room' && m.host === ids[0]);
    b.send({ t: 'drop', id: ids[2] }); await nap(80);
    assert.equal(b.latest('room').members.length, 3, 'only the host can remove someone');
    a2.send({ t: 'drop', id: ids[1] }); await nap(80);
    assert.equal(b.latest('room').members.length, 3, 'and only someone who is away');
    a2.send({ t: 'drop', id: ids[2] });
    const left = await b.wait((m) => m.t === 'left');
    assert.deepEqual([left.name, left.why], ['P2', 'host']);
    await nap(50); assert.equal(b.latest('room').members.length, 2);
    closeAll([a2, b]);
  } finally { await srv.close(); }
});

test('away: two-player games let you finish your move, then wait; the seat of a phone in another app never runs out', async () => {
  const srv = await startServer({ hold: 0.5 });
  try {
    const { cs: [a, b] } = await pair(srv, 'connect4');
    const v = await a.wait((m) => m.t === 'v' && m.phase === 'play');
    const [cur, other] = v.turn === 0 ? [a, b] : [b, a];
    other.send({ t: 'here', on: false }); // an Android phone: still connected, but showing another app
    let r = await cur.wait((m) => m.t === 'room' && m.members.some((x) => x.away));
    assert.equal(r.members.find((x) => x.away).left, undefined);
    assert.equal(r.still, false);
    cur.g({ a: 'drop', col: 2 });
    r = await cur.wait((m) => m.t === 'room' && m.still);
    await nap(700);
    assert.equal(cur.latest('room').members.length, 2, 'still connected, so the seat stays');
    other.send({ t: 'here', on: true });
    r = await cur.next((m) => m.t === 'room');
    assert.equal(r.still, false); assert.ok(!r.members.some((x) => x.away));
    other.g({ a: 'drop', col: 2 });
    await cur.wait((m) => m.t === 'v' && m.board.filter((x) => x >= 0).length === 2);
    // the host can take someone out who's only looking at another app, and their phone is told
    b.send({ t: 'here', on: false }); await a.wait((m) => m.t === 'room' && member(m, 'P1').away);
    a.send({ t: 'drop', id: joined(b).you });
    await b.wait((m) => m.t === 'out');
    await a.wait((m) => m.t === 'v' && m.phase === 'waiting');
    closeAll([a, b]);
  } finally { await srv.close(); }
});

test('away: table tennis stops at once, and counts in when both are back', async () => {
  const srv = await startServer({ countIn: 0.4 });
  try {
    const { cs: [a, b] } = await pair(srv, 'pong');
    await a.wait((m) => m.t === 'v' && m.phase === 'serve');
    const { key } = joined(b), room = [...srv.rooms.values()][0];
    room.game.match.score = [5, 3];
    drop(b);
    await a.wait((m) => m.t === 'room' && m.still);
    await nap(50); a.inbox.length = 0; await nap(150);
    assert.equal(a.inbox.filter((m) => m.t === 'v').length, 0, 'the ball stands still');
    const c = await rejoin(srv, key);
    const r = await a.wait((m) => m.t === 'room' && !m.still);
    assert.equal(r.countIn, 1);
    await a.wait((m) => m.t === 'room' && !m.still && m.countIn === 0);
    const v = await a.next((m) => m.t === 'v');
    assert.deepEqual(v.sc, [5, 3], 'and the score is what it was');
    // no count-in when the host stops waiting: there's no match left to count in
    drop(c); await a.next((m) => m.t === 'room' && m.still);
    a.send({ t: 'drop', id: joined(c).you });
    await a.wait((m) => m.t === 'room' && m.members.length === 1);
    await nap(60);
    assert.ok(a.inbox.filter((m) => m.t === 'room').every((m) => !m.countIn));
    assert.equal(a.latest('room').still, false); assert.equal(a.latest().phase, 'waiting');
    closeAll([a]);
  } finally { await srv.close(); }
});

test('away: a screen that only shows the game has nothing to keep: it just comes back; an away player keeps the room open', async () => {
  const srv = await startServer({ hold: 0.8 });
  try {
    const a = client(srv.port); await a.ready; a.send({ t: 'join', name: 'Ali', mode: 'create', game: 'kithba' }); const aj = await a.wait((m) => m.t === 'joined'), code = aj.code;
    const tv = await joins(srv, code, 'TV', { watch: true }); assert.equal(tv.key, '', 'no key'); assert.equal(tv.joined.tv, true);
    drop(a); await tv.wait((m) => m.t === 'room' && m.members.some((x) => x.away));
    drop(tv); await nap(60); assert.ok(srv.rooms.has(code)); assert.equal(srv.rooms.get(code).members.length, 1);
    const tv2 = await joins(srv, code, 'TV', { watch: true }), a2 = await rejoin(srv, aj.key); await a2.wait((m) => m.t === 'joined');
    assert.equal(tv2.latest('room').host, aj.you);
    drop(a2); await tv2.wait((m) => m.t === 'lobby', 3000); // the hold ran out, and nobody is left: the table closes
    assert.ok(!srv.rooms.has(code)); drop(tv2);
  } finally { await srv.close(); }
});

test('away: a game cannot start until enough people are really there', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b] } = await pair(srv, 'khamsa');
    drop(b); await a.wait((m) => m.t === 'room' && member(m, 'P1').away);
    a.g({ a: 'start' });
    assert.equal((await a.wait((m) => m.t === 'toast')).msg, 'P1 is away and has to open the game first');
    assert.equal((await a.wait((m) => m.t === 'v')).phase, 'lobby');
    a.send({ t: 'bot', op: 'add' }); await a.wait((m) => m.t === 'room' && m.members.length === 3);
    a.g({ a: 'start' });
    await a.wait((m) => m.t === 'v' && m.phase === 'play');
    closeAll([a]);
  } finally { await srv.close(); }
});

test('away: the home page can ask about a kept seat and give it up; empty tables are not advertised', async () => {
  const srv = await startServer();
  try {
    const a = client(srv.port), b = client(srv.port); await Promise.all([a.ready, b.ready]);
    a.send({ t: 'join', name: 'Ali', mode: 'quick', game: 'connect4' }); const { key, code } = await a.wait((m) => m.t === 'joined');
    assert.deepEqual(await seatApi(srv, { key }), { ok: true, code, game: 'connect4', name: 'Ali', live: true, left: 300 });
    assert.equal((await (await fetch(srv.url + '/api/rooms')).json()).length, 1);
    drop(a); await nap(60);
    const s = await seatApi(srv, { key });
    assert.equal(s.live, false); assert.ok(s.left > 290);
    assert.deepEqual(await (await fetch(srv.url + '/api/rooms')).json(), [], 'nobody is there');
    b.send({ t: 'join', name: 'Bee', mode: 'quick', game: 'connect4' });
    assert.notEqual((await b.wait((m) => m.t === 'joined')).code, code, 'and a stranger is not sent to wait there');
    assert.deepEqual(await seatApi(srv, { key: 'nonsense' }), { ok: false });
    for (const body of ['', '{', '[]', '"x"', 'null', '{"key":123}', '{"key":{"a":1}}']) assert.deepEqual(await (await fetch(srv.url + '/api/seat', { method: 'POST', body })).json(), { ok: false });
    assert.deepEqual(await seatApi(srv, { key, quit: true }), { ok: false });
    assert.ok(!srv.rooms.has(code));
    closeAll([b]);
  } finally { await srv.close(); }
});

test('away: playing, or a ping, shows that someone is here after all: nobody can get stuck marked as away', async () => {
  const srv = await startServer();
  try {
    const { cs: [a, b] } = await pair(srv, 'connect4');
    const v = await a.wait((m) => m.t === 'v' && m.phase === 'play');
    const [cur, other] = v.turn === 0 ? [a, b] : [b, a];
    cur.send({ t: 'here', on: false });
    await other.wait((m) => m.t === 'room' && m.still);
    cur.g({ a: 'drop', col: 3 }); // the phone never said it was back, but here's a move
    const moved = await other.wait((m) => m.t === 'v' && m.board.some((x) => x >= 0));
    assert.notEqual(moved.turn, v.turn);
    assert.ok(!other.latest('room').members.some((m) => m.away));
    assert.match((await other.wait((m) => m.t === 'toast')).msg, /is back/);
    cur.send({ t: 'ping', ts: 1, on: false }); await other.wait((m) => m.t === 'room' && m.members.some((x) => x.away));
    cur.send({ t: 'ping', ts: 2, on: true }); await nap(80);
    assert.ok(!other.latest('room').members.some((m) => m.away));
    cur.send({ t: 'ping', ts: 3 }); await nap(40); // an older page doesn't say
    assert.ok(!other.latest('room').members.some((m) => m.away));
    closeAll([a, b]);
  } finally { await srv.close(); }
});

// ---------- the table chat (Khamsa) ----------
const { QUICK, tidy, LONGEST, KEEP, BURST } = require('../chat');
const heard = (c) => c.inbox.filter((m) => m.t === 'said').map((m) => m.text);

test('chat: everyone at the table hears every message, watchers and the TV too; what is typed is made safe to show', async () => {
  const srv = await startServer();
  try {
    const { cs: [mo, sara], code } = await pair(srv, 'khamsa');
    const tv = client(srv.port); await tv.ready; tv.send({ t: 'join', name: 'TV', mode: 'code', code, watch: true });
    const info = (await tv.wait((m) => m.t === 'room')).chat;
    assert.deepEqual(info, { on: true, typing: true }, 'a private room: typing is fine');
    assert.deepEqual((await mo.wait((m) => m.t === 'chat')).quick, QUICK);
    sara.send({ t: 'say', text: '  haha   who\nblocked me?? 😂 ' });
    for (const c of [mo, sara, tv]) {
      const m = await c.wait((x) => x.t === 'said');
      assert.deepEqual(m, { t: 'said', n: 1, id: joined(sara).you, name: 'P1', text: 'haha who blocked me?? 😂' });
    }
    mo.send({ t: 'say', q: QUICK.indexOf('Yalla! ⏳') });
    assert.equal((await sara.wait((m) => m.t === 'said' && m.n === 2)).text, 'Yalla! ⏳');
    // a TV can't talk, and neither can someone who hasn't sat down
    tv.send({ t: 'say', text: 'I am the TV' });
    const lost = client(srv.port); await lost.ready; lost.send({ t: 'say', text: 'hello?' }); lost.send({ t: 'chat', on: false });
    for (const bad of [{}, { text: '' }, { text: '   ' }, { text: 42 }, { text: { a: 1 } }, { text: '\u200b\u202e' }, { q: 99 }, { q: -1 }, { q: '0' }, { q: 1.5 }]) mo.send({ t: 'say', ...bad });
    await nap(120);
    assert.deepEqual(heard(sara), ['haha who blocked me?? 😂', 'Yalla! ⏳']);
    assert.equal(tidy('<b>hi</b> & "bye"'), '<b>hi</b> & "bye"', 'sent as it is; the phones show it as text, never as code');
    assert.equal(tidy('يلا يا جماعة، دور منو؟'), 'يلا يا جماعة، دور منو؟');
    assert.equal(tidy('كَلِمَةٌ'), 'كَلِمَةٌ', 'vowel marks stay');
    assert.equal(tidy('👨‍👩‍👧 ❤️ 🇧🇭'), '👨‍👩‍👧 ❤️ 🇧🇭');
    assert.equal(tidy('abc\u202edcba\u2066'), 'abcdcba');
    assert.ok(tidy('Z' + '\u0301'.repeat(60)).length <= 4);
    assert.equal([...tidy('😂'.repeat(400))].length, LONGEST);
    closeAll([mo, sara, tv, lost]);
  } finally { await srv.close(); }
});

test('chat: where strangers can walk in there are only the quick replies', async () => {
  const srv = await startServer();
  try {
    const a = client(srv.port), b = client(srv.port); await Promise.all([a.ready, b.ready]);
    a.send({ t: 'join', name: 'Ali', mode: 'quick', game: 'khamsa' });
    assert.deepEqual((await a.wait((m) => m.t === 'room')).chat, { on: true, typing: false });
    b.send({ t: 'join', name: 'Bee', mode: 'quick', game: 'khamsa' }); await a.wait((m) => m.t === 'room' && m.members.length === 2);
    b.send({ t: 'say', text: 'call me on 3333' });
    assert.match((await b.wait((m) => m.t === 'unsaid')).msg, /only send the quick replies/);
    b.send({ t: 'say', q: 0, text: 'sneaky' });
    assert.equal((await a.wait((m) => m.t === 'said')).text, QUICK[0]);
    // a room that a device hosts is private, so people can type there. The screen itself can't, but it can switch the chat off
    const { tv, code } = await hosting(srv, 'khamsa'), c = await joins(srv, code, 'Cee');
    assert.equal((await tv.wait((m) => m.t === 'room')).chat.typing, true); tv.send({ t: 'say', q: 0 }); c.send({ t: 'say', text: 'hello' }); assert.equal((await tv.wait((m) => m.t === 'said')).text, 'hello');
    tv.send({ t: 'chat', on: false }); await hasRoom(c, (m) => m.chat.on === false); closeAll([c]);
    closeAll([a, b, tv]);
  } finally { await srv.close(); }
});

test('chat: only the host can switch it off, which wipes it for everyone, and on again', async () => {
  const srv = await startServer();
  try {
    const { cs: [mo, sara] } = await pair(srv, 'khamsa');
    sara.send({ t: 'say', text: 'one' }); await mo.wait((m) => m.t === 'said');
    sara.send({ t: 'chat', on: false }); await nap(60);
    assert.equal(mo.latest('room').chat.on, true);
    mo.send({ t: 'chat', on: false });
    assert.deepEqual((await sara.wait((m) => m.t === 'chat' && m.list.length === 0 && sara.latest('said'))).list, []);
    await sara.wait((m) => m.t === 'room' && !m.chat.on);
    for (const c of [sara, mo]) { c.send({ t: 'say', text: 'two' }); assert.match((await c.wait((m) => m.t === 'unsaid')).msg, /switched the chat off/); }
    mo.send({ t: 'chat', on: 'yes' }); mo.send({ t: 'chat' }); await nap(60);
    assert.equal(mo.latest('room').chat.on, false);
    mo.send({ t: 'chat', on: true }); await sara.wait((m) => m.t === 'room' && m.chat.on);
    sara.send({ t: 'say', text: 'three' }); await mo.wait((m) => m.t === 'said' && m.text === 'three');
    assert.deepEqual([...srv.rooms.values()][0].chat.list.map((m) => m.text), ['three']);
    closeAll([mo, sara]);
  } finally { await srv.close(); }
});

test('chat: nobody can flood it', async () => {
  const srv = await startServer();
  try {
    const { cs: [mo, sara] } = await pair(srv, 'khamsa');
    for (let i = 0; i < 30; i++) sara.send({ t: 'say', text: 'spam ' + i });
    assert.match((await sara.wait((m) => m.t === 'unsaid')).msg, /Not so fast/); await nap(100);
    assert.equal(heard(mo).length, BURST);
    mo.send({ t: 'say', text: 'stop it' }); await sara.wait((m) => m.t === 'said' && m.text === 'stop it'); // others aren't held up by it
    await nap(1700); sara.send({ t: 'say', text: 'sorry' }); await mo.wait((m) => m.t === 'said' && m.text === 'sorry');
    closeAll([mo, sara]);
  } finally { await srv.close(); }
});

test('chat: a phone that was locked gets what it missed, a newcomer the last messages, and a paused game can still talk', async () => {
  const srv = await startServer();
  try {
    const { cs: [mo, sara], code } = await pair(srv, 'khamsa'); const { key } = joined(sara);
    mo.g({ a: 'start' }); await mo.wait((m) => m.t === 'v' && m.phase === 'play');
    drop(sara); await mo.wait((m) => m.t === 'room' && member(m, 'P1').away);
    mo.send({ t: 'say', text: 'where are you?' }); await mo.wait((m) => m.t === 'said');
    const back = await rejoin(srv, key);
    assert.deepEqual((await back.wait((m) => m.t === 'chat')).list.map((m) => m.text), ['where are you?']);
    back.send({ t: 'say', text: 'here!' }); assert.equal((await mo.wait((m) => m.t === 'said' && m.text === 'here!')).id, joined(back).you);
    // chatting is not playing: nothing in the game moves
    const room = [...srv.rooms.values()][0], before = JSON.stringify(room.game.view(room.members[0]));
    mo.send({ t: 'say', text: 'hm' }); await back.wait((m) => m.t === 'said' && m.text === 'hm');
    assert.equal(JSON.stringify(room.game.view(room.members[0])), before);
    room.chat.list = Array.from({ length: KEEP }, (_, i) => ({ n: i + 1, id: 1, name: 'x', text: String(i) })); room.chat.n = KEEP;
    await nap(1600); mo.send({ t: 'say', text: 'newest' }); await back.wait((m) => m.t === 'said' && m.text === 'newest');
    const late = client(srv.port); await late.ready; late.send({ t: 'join', name: 'Late', mode: 'code', code });
    const list = (await late.wait((m) => m.t === 'chat')).list;
    assert.equal(list.length, KEEP); assert.equal(list[KEEP - 1].text, 'newest'); assert.equal(list[0].text, '1');
    // writing also counts as being here
    back.send({ t: 'here', on: false }); await mo.wait((m) => m.t === 'room' && member(m, 'P1').away);
    back.send({ t: 'say', text: 'still here' }); await mo.next((m) => m.t === 'room' && !member(m, 'P1').away);
    closeAll([mo, back, late]);
  } finally { await srv.close(); }
});

test('chat: gone with the room, never written down, and only in games that ask for it', async () => {
  const srv = await startServer();
  try {
    const { cs: [mo, sara] } = await pair(srv, 'khamsa'); const secret = 'pineapple on machboos';
    sara.send({ t: 'say', text: secret }); await mo.wait((m) => m.t === 'said');
    const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(dir, f.name)) : [path.join(dir, f.name)]));
    leaveAll([mo, sara]); await nap(200); assert.equal(srv.rooms.size, 0); srv.history.flush();
    for (const f of files(srv.dataDir)) assert.ok(!fs.readFileSync(f, 'utf8').includes(secret), f);
    assert.ok(!(await (await fetch(srv.url + '/api/rooms')).text()).includes(secret));
    const { cs: [a, b] } = await pair(srv, 'connect4');
    assert.equal((await a.wait((m) => m.t === 'room')).chat, null); a.send({ t: 'say', text: 'psst' }); a.send({ t: 'chat', on: false }); await nap(80);
    assert.equal(b.inbox.filter((m) => m.t === 'said' || m.t === 'chat').length, 0);
    closeAll([a, b]);
  } finally { await srv.close(); }
});
