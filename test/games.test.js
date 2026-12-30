'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const battleship = require('../games/battleship');
const connect4 = require('../games/connect4');
const quickdraw = require('../games/quickdraw');
const cornhole = require('../games/cornhole');
const PH = require('../games/cornhole-physics');
const risk = require('../games/risk');
const RMAP = require('../public/games/risk-map.js');
const kithba = require('../games/kithba');
const KQ = require('../games/kithba-questions');

const seeded = (s = 42) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

function fakeRoom(n, max) {
  const members = Array.from({ length: n }, (_, i) => ({ id: i + 1, name: 'P' + (i + 1), seat: i < max ? i : -1 }));
  const room = {
    members,
    seats: Array.from({ length: max }, (_, i) => members[i] || null),
    host: 1,
    toasts: [],
    toast(c, msg) { this.toasts.push([c.id, msg]); },
  };
  return room;
}
const run = (g, secs, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) g.tick(dt); };

// ---------------- Battleship ----------------
test('battleship: random fleets are always valid', () => {
  const { randomFleet, valid, FLEET } = battleship._test;
  const rng = seeded(3);
  for (let i = 0; i < 500; i++) {
    const f = randomFleet(rng);
    assert.equal(f.length, FLEET.length);
    assert.ok(valid(f));
  }
});

test('battleship: placing, moving, rotating, ready', () => {
  const room = fakeRoom(2, 2);
  const g = battleship.create(room, { rng: seeded() });
  assert.equal(g.phase, 'waiting');
  g.seatsChanged();
  assert.equal(g.phase, 'placing');
  const [a, b] = room.members;
  // move destroyer into a known empty-ish spot: first clear by building a known fleet
  g.p[0].ships = [
    { x: 0, y: 0, len: 5, dir: 0 }, { x: 0, y: 2, len: 4, dir: 0 }, { x: 0, y: 4, len: 3, dir: 0 },
    { x: 0, y: 6, len: 3, dir: 0 }, { x: 0, y: 8, len: 2, dir: 0 },
  ];
  g.message(a, { a: 'move', i: 4, x: 8, y: 8, dir: 0 });
  assert.deepEqual(g.p[0].ships[4], { x: 8, y: 8, len: 2, dir: 0 });
  g.message(a, { a: 'move', i: 4, x: 8, y: 8, dir: 1 }); // rotate in place
  assert.equal(g.p[0].ships[4].dir, 1);
  g.message(a, { a: 'move', i: 0, x: 0, y: 1, dir: 0 }); // overlaps nothing? row1 empty -> ok
  g.message(a, { a: 'move', i: 0, x: 0, y: 2, dir: 0 }); // overlaps battleship -> rejected
  assert.equal(g.p[0].ships[0].y, 1);
  assert.ok(room.toasts.length >= 1);
  g.message(a, { a: 'move', i: 0, x: 7, y: 0, dir: 0 }); // off board -> rejected
  assert.equal(g.p[0].ships[0].x, 0);
  g.message(a, { a: 'ready' });
  g.message(a, { a: 'random' }); // ignored once ready
  assert.equal(g.p[0].ships[0].y, 1);
  g.message(a, { a: 'fire', x: 0, y: 0 }); // can't fire while placing
  assert.equal(g.p[1].shots.length, 0);
  g.message(b, { a: 'ready' });
  assert.equal(g.phase, 'battle');
});

test('battleship: turns, hits, sinking, win, hidden info', () => {
  const room = fakeRoom(3, 2); // third member spectates
  const g = battleship.create(room, { rng: seeded() });
  g.seatsChanged();
  const [a, b, spec] = room.members;
  g.p[1].ships = [
    { x: 0, y: 0, len: 5, dir: 0 }, { x: 0, y: 1, len: 4, dir: 0 }, { x: 0, y: 2, len: 3, dir: 0 },
    { x: 0, y: 3, len: 3, dir: 0 }, { x: 0, y: 4, len: 2, dir: 0 },
  ];
  g.message(a, { a: 'ready' }); g.message(b, { a: 'ready' });
  assert.equal(g.turn, 0);
  g.message(b, { a: 'fire', x: 0, y: 0 }); // not b's turn
  assert.equal(g.p[0].shots.length, 0);

  // A's view never contains B's unsunk ships
  const va = g.view(a);
  assert.equal(va.enemy.sunk.length, 0);
  assert.ok(!JSON.stringify(va.enemy).includes('"len":5'));
  assert.equal(va.my.ships.length, 5);
  // spectator sees no ships
  assert.equal(g.view(spec).my.ships.length, 0);

  // A fires at the destroyer (0,4),(1,4); B misses each time at unique cells
  let missX = 0;
  const bMiss = () => { g.message(b, { a: 'fire', x: missX % 10, y: 9 - Math.floor(missX / 10) }); missX++; };
  g.message(a, { a: 'fire', x: 0, y: 4 });
  assert.equal(g.last.hit, true);
  assert.equal(g.turn, 1);
  g.message(a, { a: 'fire', x: 1, y: 4 }); // out of turn: ignored
  assert.equal(g.p[1].shots.length, 1);
  bMiss();
  g.message(a, { a: 'fire', x: 0, y: 4 }); // repeat cell: ignored, still A's turn
  assert.equal(g.turn, 0);
  g.message(a, { a: 'fire', x: 1, y: 4 });
  assert.equal(g.last.sunk, 4);
  assert.equal(g.last.name, 'Destroyer');
  assert.equal(g.view(a).enemy.sunk.length, 1);

  // sink everything else
  const targets = [];
  for (const sh of g.p[1].ships.slice(0, 4)) for (let i = 0; i < sh.len; i++) targets.push([sh.x + i, sh.y]);
  for (const [x, y] of targets) { bMiss(); g.message(a, { a: 'fire', x, y }); }
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, 0);
  assert.equal(g.view(b).enemy.sunk.length, 5, 'loser sees whole enemy fleet at the end');
  g.message(a, { a: 'rematch' });
  assert.equal(g.phase, 'placing');
  assert.equal(g.turn, 1, 'other player starts the rematch');
});

test('battleship: opponent leaving resets to waiting', () => {
  const room = fakeRoom(2, 2);
  const g = battleship.create(room, { rng: seeded() });
  g.seatsChanged();
  room.seats[1] = null;
  g.seatsChanged();
  assert.equal(g.phase, 'waiting');
});

// ---------------- Connect Four ----------------
test('connect4: win detection in all directions', () => {
  const { findWin, COLS } = connect4._test;
  const empty = () => new Array(42).fill(-1);
  const put = (b, cs, v) => { for (const [c, r] of cs) b[r * COLS + c] = v; return b; };
  assert.equal(findWin(put(empty(), [[0, 5], [1, 5], [2, 5], [3, 5]], 1)).who, 1);
  assert.equal(findWin(put(empty(), [[6, 2], [6, 3], [6, 4], [6, 5]], 0)).who, 0);
  assert.equal(findWin(put(empty(), [[0, 5], [1, 4], [2, 3], [3, 2]], 0)).who, 0);
  assert.equal(findWin(put(empty(), [[3, 5], [4, 4], [5, 3], [6, 2]], 1)).who, 1);
  assert.equal(findWin(put(empty(), [[0, 5], [1, 5], [2, 5]], 1)), null);
});

test('connect4: turn order, full column, win and rematch', () => {
  const room = fakeRoom(2, 2);
  const g = connect4.create(room);
  g.seatsChanged();
  const [a, b] = room.members;
  g.message(b, { a: 'drop', col: 0 }); // not b's turn
  assert.ok(g.board.every((x) => x < 0));
  for (let i = 0; i < 6; i++) g.message(i % 2 ? b : a, { a: 'drop', col: 0 });
  g.message(a, { a: 'drop', col: 0 });
  assert.match(room.toasts.at(-1)[1], /full/);
  // a wins horizontally on bottom row: a plays cols 1,2,3,4; b plays col 6
  g.message(a, { a: 'drop', col: 1 }); g.message(b, { a: 'drop', col: 6 });
  g.message(a, { a: 'drop', col: 2 }); g.message(b, { a: 'drop', col: 6 });
  g.message(a, { a: 'drop', col: 3 }); g.message(b, { a: 'drop', col: 6 });
  g.message(a, { a: 'drop', col: 4 });
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, 0);
  assert.equal(g.line.length, 4);
  g.message(b, { a: 'drop', col: 5 });
  assert.equal(g.board[5 * 7 + 5], -1, 'no moves after game over');
  g.message(b, { a: 'rematch' });
  assert.equal(g.phase, 'play');
  assert.equal(g.turn, 1);
});

test('connect4: full board is a draw', () => {
  const room = fakeRoom(2, 2);
  const g = connect4.create(room);
  g.seatsChanged();
  // fill with a pattern that has no four-in-a-row, last move completes the board
  const pattern = [0, 0, 1, 1, 0, 0, 1].map((x, c) => c);
  const rows = ['0011001', '1100110', '0011001', '1100110', '0011001', '1100110'];
  g.board = rows.flatMap((r) => [...r].map(Number));
  assert.equal(connect4._test.findWin(g.board), null, 'pattern has no win');
  g.board[0] = -1; // leave top-left open
  g.turn = rows[0][0] === '0' ? 0 : 1;
  g.message(room.members[g.turn], { a: 'drop', col: 0 });
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, 2);
  void pattern;
});

// ---------------- Quick Draw ----------------
test('quickdraw: only host starts, needs 2 players', () => {
  const room = fakeRoom(1, 8);
  const g = quickdraw.create(room, { rng: seeded() });
  g.message(room.members[0], { a: 'start' });
  assert.equal(g.phase, 'lobby');
  const room2 = fakeRoom(3, 8);
  const g2 = quickdraw.create(room2, { rng: seeded() });
  g2.message(room2.members[1], { a: 'start' }); // not host
  assert.equal(g2.phase, 'lobby');
  g2.message(room2.members[0], { a: 'start' });
  assert.equal(g2.phase, 'wait');
});

test('quickdraw: false starts, fastest wins, too-fast counts as false start', () => {
  const room = fakeRoom(4, 8);
  const g = quickdraw.create(room, { rng: seeded(9) });
  const [a, b, c, d] = room.members;
  g.message(a, { a: 'start' });
  g.message(d, { a: 'tap' }); // jumps the gun
  while (g.phase !== 'go') g.tick(1 / 60);
  g.tick(0.3);
  g.message(a, { a: 'tap', ms: 260 });
  g.message(b, { a: 'tap', ms: 210 });
  g.message(c, { a: 'tap', ms: 50 }); // inhumanly fast
  g.message(b, { a: 'tap', ms: 1 }); // second tap ignored
  g.tick(1 / 60);
  assert.equal(g.phase, 'result', 'resolves as soon as everyone tapped');
  assert.equal(g.result.winner, b.id);
  const row = (id) => g.result.rows.find((r) => r.id === id);
  assert.equal(row(d.id).fs, true);
  assert.equal(row(c.id).fs, true);
  assert.equal(row(a.id).ms, 260);
  assert.equal(g.scores.get(b.id), 1);
});

test('quickdraw: claimed time cannot beat the real elapsed time by much', () => {
  const room = fakeRoom(2, 8);
  const g = quickdraw.create(room, { rng: seeded(9) });
  g.message(room.members[0], { a: 'start' });
  while (g.phase !== 'go') g.tick(1 / 60);
  g.tick(0.5);
  g.message(room.members[0], { a: 'tap', ms: 'abc' });
  g.message(room.members[1], { a: 'tap', ms: 9e9 });
  g.tick(1 / 60);
  assert.ok(g.result.rows.every((r) => r.ms >= 400 && r.ms <= 800));
});

test('quickdraw: first to 5 wins; no-tap round scores nobody', () => {
  const room = fakeRoom(2, 8);
  const g = quickdraw.create(room, { rng: seeded(5) });
  const [a] = room.members;
  g.message(a, { a: 'start' });
  // a round where nobody taps
  while (g.phase !== 'result') g.tick(1 / 60);
  assert.equal(g.result.winner, null);
  for (let i = 0; i < 5; i++) {
    while (g.phase !== 'go') g.tick(1 / 60);
    g.tick(0.2);
    g.message(a, { a: 'tap', ms: 200 });
    while (g.phase === 'go') g.tick(1 / 60);
  }
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, a.id);
  g.message(a, { a: 'start' });
  assert.equal(g.phase, 'wait');
  assert.equal(g.scores.get(a.id), 0);
});

test('quickdraw: dropping below 2 players returns to lobby', () => {
  const room = fakeRoom(2, 8);
  const g = quickdraw.create(room, { rng: seeded() });
  g.message(room.members[0], { a: 'start' });
  room.seats[1] = null;
  g.seatsChanged();
  assert.equal(g.phase, 'lobby');
});

test('quickdraw: fake-out phase happens sometimes and tapping on it is a false start', () => {
  let sawFake = false;
  for (let s = 1; s < 40 && !sawFake; s++) {
    const room = fakeRoom(2, 8);
    const g = quickdraw.create(room, { rng: seeded(s) });
    g.message(room.members[0], { a: 'start' });
    for (let i = 0; i < 400 && g.phase !== 'go'; i++) {
      g.tick(1 / 60);
      if (g.phase === 'fake' && !sawFake) {
        sawFake = true;
        g.message(room.members[1], { a: 'tap', ms: 300 });
        assert.equal(g.taps.get(room.members[1].id).fs, true);
      }
    }
  }
  assert.ok(sawFake);
});

// ---------------- Cornhole (3D physics) ----------------
const zero = () => 0.5; // no throw noise
const centre = (bag) => { let x = 0, y = 0, z = 0; for (let i = 0; i < 16; i++) { x += bag.pts[i * 3]; y += bag.pts[i * 3 + 1]; z += bag.pts[i * 3 + 2]; } return [x / 16, y / 16, z / 16]; };
function settledBag(id, by, x, y, yaw = 0.03) {
  const w = PH.World.fromBags([{ id, by, st: 'board', first: 'board', touchedBoard: true, pts: new Array(48).fill(0) }]);
  PH.placeFlat(w.pos, 0, x, y, PH.surf(y) + 1, yaw); w.bags[0].awake = true;
  for (let s = 0; s < 3000 && w.bags[0].awake; s++) w.step(PH.SIM.DT);
  return w.toBags()[0];
}
// Tests describe a throw by where it should come down (as a 0..1 "distance" from 15 to 45 ft, the
// old power scale) and a height ('slide' = low and flat, 'lob' = high, or a number 0..1).
// powerFor() turns that into the release speed the player would need.
const distP = (d, h) => PH.powerFor(180 + d * 360, PH.heightOf(h));
const toss = (bags, by, d, h, aim = 0) => PH.simulateThrow(bags, { id: bags.length, by }, distP(d, h), aim, PH.heightOf(h), zero);

test('cornhole: regulation dimensions', () => {
  const B = PH.B;
  assert.equal(B.W, 24); assert.equal(B.L, 48); assert.equal(B.HOLE_R * 2, 6);
  assert.equal(B.Y1 - B.HOLE_Y, 9, 'hole centre 9" from the top edge');
  assert.equal(B.Y0, 27 * 12, 'front edge 27 ft from the foul line');
  assert.equal(B.ZB, 12); assert.ok(B.ZF >= 2.5 && B.ZF <= 4);
  assert.equal(PH.BAG.N * PH.BAG.SP, 6, 'bags are 6" square');
});

test('cornhole: a bag at rest on the sloped board does not creep', () => {
  const b = settledBag(0, 0, 0, 340);
  const w = PH.World.fromBags([b]); w.bags[0].awake = true;
  const c0 = centre(b);
  for (let s = 0; s < 600; s++) w.step(PH.SIM.DT);
  const c1 = centre(w.toBags()[0]);
  assert.ok(Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) < 0.05, 'moved ' + Math.hypot(c1[0] - c0[0], c1[1] - c0[1]));
});

test('cornhole: short is a foul, long goes off, centred lands in the hole', () => {
  assert.equal(toss([], 0, 0.3, 'lob').result, 'foul');
  assert.ok(['off', 'foul'].includes(toss([], 0, 0.62, 'lob').result));
  assert.equal(toss([], 0, 0.52, 'lob').result, 'hole');
});

test('cornhole: lobs stick, slides slide', () => {
  const restY = (r) => centre(r.bags[r.bags.length - 1])[1];
  const lob = toss([], 0, 0.44, 'lob'), slide = toss([], 0, 0.42, 'slide');
  assert.equal(lob.result, 'board'); assert.equal(slide.result, 'board');
  const lobLand = 180 + 0.44 * 360;
  assert.ok(Math.abs(restY(lob) - lobLand) < 10, `lob rested near where it was aimed (${restY(lob).toFixed(1)} vs ${lobLand})`);
  assert.ok(restY(slide) - (180 + 0.42 * 360) > 10, 'slide skids well past its landing spot');
});

test('cornhole: height and power — every height can reach the hole, and the board is never a pin-prick', () => {
  for (let h = 0; h <= 1.0001; h += 0.1) {
    const front = PH.powerFor(PH.B.Y0, h), hole = PH.powerFor(PH.B.HOLE_Y, h), back = PH.powerFor(PH.B.Y1, h);
    assert.ok(front > 0.05 && back < 0.98, `height ${h.toFixed(1)}: the board is within the power range (${front.toFixed(2)}..${back.toFixed(2)})`);
    assert.ok(back - front >= 0.06, `height ${h.toFixed(1)}: board window is ${(back - front).toFixed(3)} of the pull`);
    assert.ok(hole > front && hole < back);
  }
  // more power always goes further; at the same power, height changes where it lands
  for (const h of [0, 0.5, 1]) for (let p = 0.1; p < 0.9; p += 0.1) assert.ok(PH.landingDistance(p + 0.05, h) > PH.landingDistance(p, h));
  assert.notEqual(Math.round(PH.landingDistance(0.5, 0.1)), Math.round(PH.landingDistance(0.5, 0.9)));
  // angles: 12..60 degrees
  assert.equal(Math.round(PH.angleOf(0) * 180 / Math.PI), 12);
  assert.equal(Math.round(PH.angleOf(1) * 180 / Math.PI), 60);
});

test('cornhole: flat throws skid further than high ones (aimed at the same spot)', () => {
  const restY = (r) => centre(r.bags[r.bags.length - 1])[1];
  const land = 0.42; // comes down about 2 ft onto the board
  const skid = [0.2, 0.5, 0.9].map((h) => restY(toss([], 0, land, h)) - (180 + land * 360));
  assert.ok(skid[0] > skid[1] && skid[1] > skid[2], `skid by height low→high: ${skid.map((x) => x.toFixed(1)).join(', ')}`);
  assert.ok(skid[2] < 8, 'a high throw sticks close to where it lands');
  // the very flattest throws are knock-shots: aimed at the front of the board they skid right off the back
  assert.equal(toss([], 0, (340 - 180) / 360, 0).result, 'off');
});

test('cornhole: a bag mostly over the hole drops in; one on the lip hangs', () => {
  assert.equal(settledBag(0, 0, 0, 363).st, 'hole');
  assert.equal(settledBag(0, 0, 0, 361.5).st, 'hole');
  assert.equal(settledBag(0, 0, 0, 360).st, 'board', 'hanger');
  assert.equal(settledBag(0, 0, -3, 363).st, 'board', 'side hanger');
});

test('cornhole: sliders knock a hanging bag into the hole', () => {
  const hanger = settledBag(0, 1, 0, 360.5);
  let ins = 0;
  for (let p = 0.41; p <= 0.49; p += 0.01) if (toss([hanger], 0, p, 'slide').bags[0].st === 'hole') ins++;
  assert.ok(ins >= 6, `pushed in ${ins}/9`);
});

test('cornhole: a lob onto another bag stacks on it and still counts', () => {
  const base = settledBag(0, 1, 0, 345);
  const r = toss([base], 0, 0.463, 'lob');
  const top = r.bags[1];
  assert.equal(top.st, 'board');
  assert.ok(centre(top)[2] > PH.surf(centre(top)[1]) + 1.2, 'resting on top of the other bag');
});

test('cornhole: a bag hanging off the edge onto the grass does not count', () => {
  const r = toss([], 0, 0.45, 'lob', 0.045);
  assert.ok(['off', 'foul'].includes(r.result), r.result);
});

test('cornhole: physics soak — valid states, no NaN, bags never deeply overlap, sims settle', () => {
  let s = 21; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let inning = 0; inning < 25; inning++) {
    let bags = []; const pile = { n: 0 };
    for (let i = 0; i < 8; i++) {
      const h = rng();
      const r = PH.simulateThrow(bags, { id: i, by: i % 2 }, distP(0.38 + rng() * 0.16, h), (rng() - 0.5) * 0.05, h, rng, pile);
      bags = r.bags;
      assert.ok(r.t < PH.SIM.MAX_T + 0.01);
      for (const b of bags) {
        assert.ok(b.pts.every(Number.isFinite));
        assert.ok(['board', 'hole', 'off', 'foul'].includes(b.st), b.st);
      }
      const onB = bags.filter((b) => b.st === 'board');
      for (let a = 0; a < onB.length; a++) for (let c = a + 1; c < onB.length; c++) {
        let minD = Infinity;
        for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
          const d = Math.hypot(onB[a].pts[i * 3] - onB[c].pts[j * 3], onB[a].pts[i * 3 + 1] - onB[c].pts[j * 3 + 1], onB[a].pts[i * 3 + 2] - onB[c].pts[j * 3 + 2]);
          minD = Math.min(minD, d);
        }
        assert.ok(minD > 2 * PH.BAG.R * 0.6, `bags interpenetrate: ${minD.toFixed(2)}`);
      }
    }
  }
});

function cornholeGame(rng = zero) {
  const room = fakeRoom(2, 2);
  const g = cornhole.create(room, { rng, sync: true });
  g.seatsChanged();
  return { room, g, a: room.members[0], b: room.members[1] };
}
const settle = (g) => { let n = 0; while ((g.phase === 'flying' || g.phase === 'throwing') && n++ < 2000) g.tick(1 / 30); };

test('cornhole: alternating turns, 4 bags each, no throwing out of turn, junk ignored', () => {
  const { g, a, b } = cornholeGame();
  assert.equal(g.phase, 'aim');
  g.message(b, { a: 'throw', p: 0.45, aim: 0 });
  assert.equal(g.bags.length, 0);
  g.message(a, { a: 'throw', p: 'x', aim: 0 });
  assert.equal(g.bags.length, 0);
  g.message(a, { a: 'throw', p: distP(0.45, 'lob'), aim: 0, h: PH.heightOf('lob') });
  assert.equal(g.phase, 'flying');
  g.message(a, { a: 'throw', p: 0.45, aim: 0 });
  assert.equal(g.bags.length, 1, 'one bag in the air at a time');
  settle(g);
  const order = [];
  for (let i = 0; i < 7; i++) { order.push(g.turn); g.message(g.turn === 0 ? a : b, { a: 'throw', p: 0, aim: 0, h: 0.5 }); settle(g); }
  assert.deepEqual(order, [1, 0, 1, 0, 1, 0, 1]);
  assert.equal(g.phase, 'tally');
});

test('cornhole: the host takes height from the phone (clamped), and still understands old slide/lob throws', () => {
  for (const [msg, want] of [[{ h: 0.7 }, 0.7], [{ h: 5 }, 1], [{ h: -1 }, 0], [{ style: 'lob' }, PH.heightOf('lob')], [{ h: 'junk', style: 'slide' }, PH.heightOf('slide')], [{}, PH.heightOf('slide')]]) {
    const { g, a } = cornholeGame();
    g.message(a, { a: 'throw', p: 0.5, aim: 0, ...msg });
    assert.ok(Math.abs(g.last.h - want) < 1e-9, `${JSON.stringify(msg)} -> ${g.last.h}`);
  }
});

test('cornhole: cancellation scoring, scorer throws first, first to 21', () => {
  const { g, a, b } = cornholeGame();
  const t = (who, d, h = 'lob') => { g.message(who, { a: 'throw', p: distP(d, h), aim: 0, h: PH.heightOf(h) }); settle(g); };
  t(a, 0.52); // hole
  for (let i = 0; i < 3; i++) { t(b, 0.2); t(a, 0.2); }
  t(b, 0.2);
  assert.equal(g.tally.to, 0);
  assert.equal(g.tally.gain, 3);
  for (let i = 0; i < 200 && g.phase === 'tally'; i++) g.tick(1 / 30);
  assert.equal(g.turn, 0, 'scorer opens the next round');
  assert.equal(g.bags.length, 0);
  g.score = [20, 3];
  t(a, 0.52); for (let i = 0; i < 3; i++) { t(b, 0.2); t(a, 0.2); } t(b, 0.2);
  for (let i = 0; i < 200 && g.phase === 'tally'; i++) g.tick(1 / 30);
  assert.equal(g.phase, 'over'); assert.equal(g.winner, 0);
  g.message(b, { a: 'rematch' });
  assert.equal(g.phase, 'aim'); assert.deepEqual(g.score, [0, 0]); assert.equal(g.turn, 1);
});

// ---------------- Risk ----------------
test('risk: map is the classic board', () => {
  assert.equal(RMAP.TERR.length, 42);
  assert.equal(RMAP.EDGES.length, 83);
  assert.deepEqual(RMAP.CONTINENTS.map((c) => c.bonus), [5, 2, 5, 3, 7, 2]);
  const counts = {}; for (const t of RMAP.TERR) counts[t.cont] = (counts[t.cont] || 0) + 1;
  assert.deepEqual(counts, { na: 9, sa: 4, eu: 7, af: 6, as: 12, au: 4 });
  const adj = (a, b) => RMAP.ADJ[RMAP.NAMES.indexOf(a)].includes(RMAP.NAMES.indexOf(b));
  assert.ok(adj('Alaska', 'Kamchatka') && adj('Brazil', 'North Africa') && adj('Siam', 'Indonesia') && adj('Greenland', 'Iceland'));
  assert.ok(!adj('Alaska', 'Greenland'));
});

test('risk: card sets and progressive values', () => {
  const R = risk._test;
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(R.tradeValue), [4, 6, 8, 10, 12, 15, 20, 25]);
  const c = (type) => ({ type });
  assert.ok(R.validSet([c('infantry'), c('infantry'), c('infantry')]));
  assert.ok(R.validSet([c('infantry'), c('cavalry'), c('artillery')]));
  assert.ok(R.validSet([c('infantry'), c('cavalry'), c('wild')]));
  assert.ok(!R.validSet([c('infantry'), c('infantry'), c('cavalry')]));
  assert.equal(R.findSets([c('infantry'), c('infantry'), c('cavalry'), c('cavalry')]).length, 0);
  assert.equal(R.findSets([c('infantry'), c('infantry'), c('cavalry'), c('artillery')]).length, 2);
});

function riskGame(n, seed = 7, humans = n) {
  let s = seed; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const members = Array.from({ length: n }, (_, i) => ({ id: i + 1, name: 'P' + i, seat: i, bot: i >= humans }));
  const room = { members, seats: members.slice(), host: 1, toasts: [], toast(c, m) { this.toasts.push(m); } };
  const g = risk.create(room, { rng, botDelay: 0 });
  g.message(members[0], { a: 'start' });
  return { g, room, m: members };
}

test('risk: setup deals every territory and the right starting armies', () => {
  for (const [n, armies] of [[2, 40], [3, 35], [4, 30], [5, 25], [6, 20]]) {
    const { g } = riskGame(n);
    for (const s of g.order) {
      const own = g.owned(s);
      assert.ok(own.length >= Math.floor(42 / n) && own.length <= Math.ceil(42 / n));
      assert.equal(own.reduce((a, t) => a + g.terr[t].armies, 0), armies);
    }
    assert.equal(g.phase, 'reinforce');
  }
});

test('risk: reinforcement = territories/3 (min 3) + continent bonus', () => {
  const { g } = riskGame(3);
  const s = g.cur;
  for (let t = 0; t < 42; t++) g.terr[t].owner = (s + 1) % 3;
  const SA = RMAP.TERR.filter((t) => t.cont === 'sa').map((t) => t.i);
  for (const t of SA) g.terr[t].owner = s;
  assert.equal(g.income(s).n, 3 + 2, 'min 3 + South America');
  for (let t = 0; t < 14; t++) g.terr[t].owner = s; // 14 + SA overlap
  const own = g.owned(s).length;
  assert.ok(g.income(s).n >= Math.floor(own / 3));
});

test('risk: placing, then attack rules and dice limits', () => {
  const { g, m } = riskGame(2, 3);
  const s = g.cur, me = m[s], other = m[1 - s];
  assert.match(g.act(1 - s, { a: 'place', terr: g.owned(1 - s)[0], n: 1 }), /not your turn/);
  const enemy = g.owned(1 - s)[0];
  assert.match(g.act(s, { a: 'place', terr: enemy, n: 1 }), /own territory/);
  const mine = g.owned(s).find((t) => RMAP.ADJ[t].some((b) => g.terr[b].owner !== s));
  const r = g.remaining;
  assert.equal(g.act(s, { a: 'place', terr: mine, n: 999 }), null);
  assert.equal(g.remaining, 0); assert.equal(g.phase, 'attack');
  assert.ok(g.terr[mine].armies >= r + 1);
  const target = RMAP.ADJ[mine].find((b) => g.terr[b].owner !== s);
  const far = g.owned(1 - s).find((t) => !RMAP.ADJ[mine].includes(t));
  assert.match(g.act(s, { a: 'attack', from: mine, to: far, dice: 3 }), /adjacent/);
  assert.match(g.act(s, { a: 'attack', from: mine, to: g.owned(s).find((t) => t !== mine), dice: 3 }), /yourself|adjacent/);
  const before = g.terr[mine].armies + g.terr[target].armies;
  g.terr[target].armies = 5;
  assert.equal(g.act(s, { a: 'attack', from: mine, to: target, dice: 3 }), null);
  const L = g.lastRoll;
  assert.ok(L.a.length <= 3 && L.d.length <= 2);
  assert.equal(L.aLoss + L.dLoss, Math.min(L.a.length, L.d.length));
  void before; void me; void other;
});

test('risk: one attacking army means one die; defender never more than 2', () => {
  const { g } = riskGame(2, 5);
  const s = g.cur;
  g.act(s, { a: 'place', terr: g.owned(s)[0], n: g.remaining });
  const from = g.owned(s).find((t) => RMAP.ADJ[t].some((b) => g.terr[b].owner !== s));
  const to = RMAP.ADJ[from].find((b) => g.terr[b].owner !== s);
  g.terr[from].armies = 2; g.terr[to].armies = 9;
  g.act(s, { a: 'attack', from, to, dice: 3 });
  assert.equal(g.lastRoll.a.length, 1);
  assert.equal(g.lastRoll.d.length, 2);
  g.terr[from].armies = 1;
  assert.match(g.act(s, { a: 'attack', from, to, dice: 1 }), /2 armies/);
});

test('risk: conquest, occupy limits, elimination takes cards, card only if you conquered', () => {
  const { g } = riskGame(3, 9);
  const s = g.cur, victim = g.order.find((x) => x !== s);
  g.act(s, { a: 'place', terr: g.owned(s)[0], n: g.remaining });
  // give the victim a single territory next to a big stack of ours
  const from = g.owned(s)[0];
  const to = RMAP.ADJ[from][0];
  for (let t = 0; t < 42; t++) if (g.terr[t].owner === victim) g.terr[t].owner = s;
  g.terr[to].owner = victim; g.terr[to].armies = 1;
  g.terr[from].armies = 30;
  g.players[victim].cards = [{ t: 0, type: 'infantry' }, { t: 1, type: 'cavalry' }];
  g.act(s, { a: 'attack', from, to, dice: 3, blitz: true });
  assert.equal(g.terr[to].owner, s);
  assert.equal(g.players[victim].alive, false);
  assert.equal(g.players[s].cards.length, 2, 'took the cards');
  assert.equal(g.phase, 'occupy');
  assert.equal(g.occupy.max, 29);
  assert.ok(g.occupy.min >= 1 && g.occupy.min <= 3);
  g.act(s, { a: 'move', n: 500 });
  assert.equal(g.terr[to].armies, 29); assert.equal(g.terr[from].armies, 1);
  assert.equal(g.phase, 'attack');
  g.act(s, { a: 'endAttack' });
  g.act(s, { a: 'endTurn' });
  assert.equal(g.players[s].cards.length, 3, 'earned a card for conquering');
  // next player conquers nothing -> no card
  const nxt = g.cur;
  const cardsBefore = g.players[nxt].cards.length;
  g.act(nxt, { a: 'place', terr: g.owned(nxt)[0], n: g.remaining });
  g.act(nxt, { a: 'endTurn' });
  assert.equal(g.players[nxt].cards.length, cardsBefore);
});

test('risk: 5+ cards forces a trade; trade gives progressive armies and +2 on owned card territory', () => {
  const { g } = riskGame(2, 4);
  const s = g.cur;
  const mineT = g.owned(s)[0];
  g.players[s].cards = [{ t: mineT, type: 'infantry' }, { t: -1, type: 'wild' }, { t: 5, type: 'cavalry' }, { t: 6, type: 'cavalry' }, { t: 7, type: 'artillery' }];
  assert.match(g.act(s, { a: 'place', terr: mineT, n: 1 }), /trade/);
  const r0 = g.remaining, a0 = g.terr[mineT].armies;
  assert.equal(g.act(s, { a: 'trade', cards: [0, 1, 2] }), null);
  assert.equal(g.remaining, r0 + 4);
  assert.equal(g.terr[mineT].armies, a0 + 2);
  assert.equal(g.players[s].cards.length, 2);
  assert.match(g.act(s, { a: 'trade', cards: [0, 1, 1] }), /3 cards/);
});

test('risk: fortify only along your own chain, then the turn ends', () => {
  const { g } = riskGame(2, 8);
  const s = g.cur;
  g.act(s, { a: 'place', terr: g.owned(s)[0], n: g.remaining });
  g.act(s, { a: 'endAttack' });
  // build a chain a-b-c of ours and an island d of ours
  const a = RMAP.NAMES.indexOf('Alaska'), b = RMAP.NAMES.indexOf('Alberta'), c = RMAP.NAMES.indexOf('Western United States'), d = RMAP.NAMES.indexOf('Japan');
  for (const t of [a, b, c, d]) g.terr[t].owner = s;
  for (const t of RMAP.ADJ[d]) g.terr[t].owner = 1 - s;
  g.terr[a].armies = 6;
  assert.match(g.act(s, { a: 'fortify', from: a, to: d, n: 2 }), /connected/);
  assert.match(g.act(s, { a: 'fortify', from: a, to: c, n: 6 }), /leave 1/);
  const turn = g.turnNo;
  assert.equal(g.act(s, { a: 'fortify', from: a, to: c, n: 5 }), null);
  assert.equal(g.terr[c].armies >= 6, true);
  assert.equal(g.turnNo, turn + 1);
});

test('risk: computer players always finish a game, for 2 to 6 players', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    for (let k = 0; k < 4; k++) {
      const { g } = riskGame(n, 100 + k * 7 + n, 0);
      let steps = 0;
      while (g.phase !== 'over' && steps < 300000) { g.tick(0.01); steps++; }
      assert.equal(g.phase, 'over', `${n} players game ${k}`);
      assert.equal(g.owned(g.winner).length, 42);
      assert.equal(g.order.filter((s) => g.players[s].alive).length, 1);
    }
  }
});

test('risk: someone leaving mid-game is replaced by the computer, and play continues', () => {
  const { g, room, m } = riskGame(3, 12, 3);
  const leaver = g.cur;
  room.seats[leaver] = null;
  g.seatsChanged();
  assert.ok(g.isAI(leaver));
  assert.ok(g.view(m[(leaver + 1) % 3]).players.find((p) => p.seat === leaver).ai);
  const turn = g.turnNo;
  for (let i = 0; i < 2000 && g.cur === leaver; i++) g.tick(0.01);
  assert.ok(g.turnNo > turn, 'the computer finished the leaver\'s turn');
});

test('risk: views hide other players\' cards', () => {
  const { g, m } = riskGame(2, 2);
  g.players[0].cards = [{ t: 3, type: 'infantry' }];
  g.players[1].cards = [{ t: 9, type: 'cavalry' }, { t: 10, type: 'wild' }];
  const v0 = g.view(m[0]);
  assert.equal(v0.myCards.length, 1);
  assert.equal(v0.players.find((p) => p.seat === 1).cards, 2);
  assert.ok(!JSON.stringify(v0).includes('"t":9'));
});

// ---------------- Kithba (Fibbage-style, Bahrain facts) ----------------
const KT = kithba._test;

test('kithba: question bank is well formed and every fact has a source', () => {
  assert.ok(KQ.length >= 35);
  assert.equal(new Set(KQ.map((q) => q.id)).size, KQ.length);
  for (const q of KQ) {
    assert.equal((q.q.match(/_____/g) || []).length, 1, q.id);
    assert.ok(q.house.length >= 4, q.id);
    assert.match(q.src, /^https:\/\//, q.id);
    for (const h of q.house) assert.ok(!KT.isTruthy(h, q), `house lie "${h}" counts as the truth in ${q.id}`);
    assert.ok(KT.isTruthy(q.a, q), q.id);
  }
  assert.ok(KQ.filter((q) => q.final).length >= 3, 'enough final-round questions');
  // categories: every question has one, and every category has enough for whole games on its own
  const { CATEGORIES } = require('../games/kithba-categories');
  const ids = new Set(CATEGORIES.map((c) => c.id));
  for (const q of KQ) assert.ok(ids.has(q.cat) && q.cat !== 'custom', `${q.id} has category ${q.cat}`);
  for (const c of ['bahrain', 'hollywood', 'bollywood', 'tv', 'animated', 'football', 'cars', 'geography', 'proverbs', 'trivia']) {
    const n = KQ.filter((q) => q.cat === c);
    assert.ok(n.length >= 15, `${c}: ${n.length} questions`);
    assert.ok(n.some((q) => q.final), `${c} has a Final Kithba question`);
  }
  assert.ok(!KQ.some((q) => q.cat === 'movies'), 'the old Movies & TV category is fully split up');
  // the agreed film/TV list: 20 new questions per category, each with its own source
  const film = require('../games/kithba-questions-film');
  for (const c of ['hollywood', 'bollywood', 'tv', 'animated']) assert.equal(film.filter((q) => q.cat === c).length, 20, c);
  // 'movies' from an old saved bank or export lands in Hollywood, not "Your questions"
  const { catOf } = require('../games/kithba-categories');
  assert.equal(catOf({ cat: 'movies' }), 'hollywood');
  assert.equal(catOf({ cat: 'nope' }), 'custom');
  assert.equal(new Set(KQ.map((q) => KT.key(q.q))).size, KQ.length, 'no duplicate questions');
  for (const q of KQ) assert.ok(q.q.length <= 220 && q.a.length <= 40, q.id);
});

test('kithba: the host picks categories; a game only uses those (topping up when a category is tiny)', () => {
  const room = fakeRoom(3, 8);
  let s = 3; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = kithba.create(room, { rng, speed: 50 });
  const info = g.view(room.members[0]).cats;
  assert.ok(info.all && info.list.length === 10, 'all 10 categories on by default');
  g.message(room.members[1], { a: 'cats', cats: ['cars'] });            // not the host: ignored
  assert.equal(g.cats, null);
  g.message(room.members[0], { a: 'cats', cats: [] });                  // nothing picked: refused
  assert.equal(g.cats, null);
  g.message(room.members[0], { a: 'cats', cats: ['cars', 'nonsense'] });
  assert.deepEqual(g.cats, ['cars']);
  for (let game = 0; game < 3; game++) {
    g.message(room.members[0], { a: 'start' });
    assert.ok(g.plan.every((p) => p.q.cat === 'cars'), 'only car-logo questions');
    assert.equal(new Set(g.plan.map((p) => p.q.id)).size, 7);
    g.phase = 'over';
  }
  g.message(room.members[0], { a: 'cats', cats: ['hollywood', 'football'] });
  g.message(room.members[0], { a: 'start' });
  assert.ok(g.plan.every((p) => ['hollywood', 'football'].includes(p.q.cat)));
  g.phase = 'over';
  // picking every category is the same as "all"
  g.message(room.members[0], { a: 'cats', cats: info.list.map((c) => c.id) });
  assert.equal(g.cats, null);
  // a category with only 2 questions: the game still has 7, yours first
  const mine = [0, 1].map((i) => ({ id: 'c-' + i, q: `My question ${i} is _____`, a: 'x' + i, alts: [], house: ['a', 'b', 'c', 'd'], cat: 'custom' }));
  const g2 = kithba.create(fakeRoom(3, 8), { rng, speed: 50, questions: [...mine, ...KQ] });
  g2.message(g2.room.members[0], { a: 'cats', cats: ['custom'] });
  assert.deepEqual(g2.cats, ['custom']);
  assert.equal(g2.view(g2.room.members[0]).cats.short, true, 'lobby warns the pick is short');
  g2.message(g2.room.members[0], { a: 'start' });
  assert.equal(g2.plan.length, 7);
  assert.ok(mine.every((m) => g2.plan.some((p) => p.q.id === m.id)), 'both of yours are in');
  // the question view says which category it is
  kbTick(g2, 'lie');
  assert.ok(g2.view(g2.room.members[0]).cat.name);
});

test('kithba: the truth (and near-misses) cannot be submitted as a lie', () => {
  const q = (id) => KQ.find((x) => x.id === id);
  const yes = [['dive747', '747'], ['dive747', 'a jumbo jet'], ['fatehdome', 'Fiberglass'], ['passport', 'mcdonalds'], ['oilflow', '9600 barrels'], ['flag', 'twenty-eight'], ['buick', 'buik'], ['kwd', 'Kuwait']];
  const no = [['dive747', 'oil tanker'], ['fatehdome', 'glass'], ['halwa', 'brass'], ['flag', '82'], ['dukhan', 'ghosts']];
  for (const [id, t] of yes) assert.ok(KT.isTruthy(t, q(id)), `${t} should count as the truth for ${id}`);
  for (const [id, t] of no) assert.ok(!KT.isTruthy(t, q(id)), `${t} should be allowed as a lie for ${id}`);
});

function kbGame(n = 3, seed = 4) {
  let s = seed; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const room = fakeRoom(n, 8);
  const g = kithba.create(room, { rng, speed: 50 });
  g.message(room.members[0], { a: 'start' });
  return { g, room, m: room.members };
}
const kbTick = (g, phase) => { let i = 0; while (g.phase !== phase && i++ < 100000) g.tick(0.02); };

test('kithba: 3 rounds — 3 + 3 + 1 Final Kithba, with x1/x2/x3 points', () => {
  const { g } = kbGame();
  assert.equal(g.plan.length, 7);
  assert.deepEqual(g.plan.map((p) => p.round), [0, 0, 0, 1, 1, 1, 2]);
  assert.ok(g.plan[6].q.final, 'the final question comes from the final-worthy set');
  assert.equal(new Set(g.plan.map((p) => p.q.id)).size, 7, 'no repeats in a game');
  assert.deepEqual(KT.ROUNDS.map((r) => r.mult), [1, 2, 3]);
});

test('kithba: only the host starts, and it needs 2 players', () => {
  const room1 = fakeRoom(1, 8); const g1 = kithba.create(room1, {});
  g1.message(room1.members[0], { a: 'start' });
  assert.equal(g1.phase, 'lobby');
  const room2 = fakeRoom(3, 8); const g2 = kithba.create(room2, {});
  g2.message(room2.members[1], { a: 'start' });
  assert.equal(g2.phase, 'lobby');
  g2.message(room2.members[0], { a: 'start' });
  assert.equal(g2.phase, 'intro');
});

test('kithba: scoring — truth +1000, +500 per player fooled, merged identical lies both score', () => {
  const { g, m } = kbGame(4);
  kbTick(g, 'lie');
  const [a, b, c, d] = m;
  g.message(a, { a: 'lie', text: g.cur.q.a });               // the truth: refused
  assert.equal(g.cur.lies.has(a.id), false);
  g.message(a, { a: 'lie', text: 'Purple Penguins' });
  g.message(b, { a: 'lie', text: 'purple  penguins!' });       // same lie, different spelling: merged
  g.message(c, { a: 'lie', text: 'Golden Gerbils' });
  g.message(d, { a: 'lie', text: 'Silver Snails' });
  g.tick(0.01);
  assert.equal(g.phase, 'pick');
  const opt = (t) => g.cur.options.find((o) => o.text.toLowerCase().replace(/[^a-z]/g, '') === t);
  const pp = opt('purplepenguins');
  assert.deepEqual(pp.authors.sort(), [a.id, b.id].sort());
  const truth = g.cur.options.find((o) => o.truth);
  assert.ok(g.cur.options.length >= 5, 'padded with house lies');
  g.message(a, { a: 'pick', opt: pp.id });                    // own lie: refused
  assert.equal(g.cur.picks.has(a.id), false);
  g.message(a, { a: 'pick', opt: truth.id });                  // a finds the truth
  g.message(b, { a: 'pick', opt: opt('goldengerbils').id });   // b fooled by c
  g.message(c, { a: 'pick', opt: pp.id });                     // c fooled by a+b
  g.message(d, { a: 'pick', opt: pp.id });                     // d fooled by a+b
  g.tick(0.01);
  assert.equal(g.phase, 'reveal');
  assert.equal(g.scores.get(a.id), 1000 + 500 * 2);
  assert.equal(g.scores.get(b.id), 500 * 2);
  assert.equal(g.scores.get(c.id), 500);
  assert.equal(g.scores.get(d.id), 0);
  const steps = g.cur.reveal;
  assert.equal(steps[steps.length - 1].kind, 'truth', 'the truth is revealed last');
  assert.ok(steps.slice(0, -1).every((s, i, arr) => i === 0 || arr[i - 1].pickers.length <= s.pickers.length), 'least-picked lie first');
});

test('kithba: round 2 doubles and the final triples the points', () => {
  const { g, m } = kbGame(2);
  for (let qn = 0; qn < 7; qn++) {
    kbTick(g, 'lie');
    g.message(m[0], { a: 'lie', text: 'zzz lie one ' + qn });
    g.message(m[1], { a: 'lie', text: 'zzz lie two ' + qn });
    g.tick(0.01);
    const truth = g.cur.options.find((o) => o.truth);
    const before = g.scores.get(m[0].id);
    g.message(m[0], { a: 'pick', opt: truth.id });
    g.message(m[1], { a: 'pick', opt: g.cur.options.find((o) => o.authors.includes(m[0].id)).id });
    g.tick(0.01);
    const mult = KT.ROUNDS[g.cur.round].mult;
    assert.equal(g.scores.get(m[0].id) - before, (1000 + 500) * mult, `question ${qn + 1}`);
  }
  kbTick(g, 'over');
  assert.equal(g.ranking[0].id, m[0].id);
  assert.equal(g.awards.liar.id, m[0].id);
  assert.equal(g.awards.sleuth.id, m[0].id);
});

test('kithba: nobody waits forever — timers advance, leavers stop holding up the round', () => {
  const { g, room, m } = kbGame(3);
  kbTick(g, 'lie');
  g.message(m[0], { a: 'lie', text: 'a thing' });
  g.message(m[1], { a: 'lie', text: 'another thing' });
  room.seats[2] = null; g.seatsChanged();                  // third player leaves mid-question
  g.tick(0.01);
  assert.equal(g.phase, 'pick');
  // timer runs out on picking: still moves on
  kbTick(g, 'reveal');
  assert.equal(g.phase, 'reveal');
  // dropping below 2 players returns to the lobby
  room.seats[1] = null; g.seatsChanged();
  assert.equal(g.phase, 'lobby');
});

test('kithba: likes never reveal the truth, and only lies earn them', () => {
  const { g, m } = kbGame(3);
  kbTick(g, 'lie');
  g.message(m[0], { a: 'lie', text: 'cheeky lie' });
  g.message(m[1], { a: 'lie', text: 'boring lie' });
  g.message(m[2], { a: 'lie', text: 'odd lie' });
  g.tick(0.01);
  const truth = g.cur.options.find((o) => o.truth);
  const cheeky = g.cur.options.find((o) => o.text === 'cheeky lie');
  g.message(m[1], { a: 'like', opt: truth.id });
  assert.ok(g.view(m[1]).myLikes.includes(truth.id), 'liking the truth looks exactly like liking a lie');
  g.message(m[1], { a: 'like', opt: cheeky.id });
  g.message(m[2], { a: 'like', opt: cheeky.id });
  g.message(m[0], { a: 'like', opt: cheeky.id });              // can't like your own
  for (const x of m) g.message(x, { a: 'pick', opt: g.cur.options.find((o) => !o.authors.includes(x.id)).id });
  g.tick(0.01);
  assert.equal(g.stat(m[0].id).likes, 2);
  assert.equal(g.bestLie.text, 'cheeky lie');
});

test('kithba: players never see who wrote which lie (or which is true) before the reveal', () => {
  const { g, m } = kbGame(3);
  kbTick(g, 'lie');
  g.message(m[0], { a: 'lie', text: 'secret one' });
  g.message(m[1], { a: 'lie', text: 'secret two' });
  g.message(m[2], { a: 'lie', text: 'secret three' });
  g.tick(0.01);
  const v = g.view(m[1]);
  for (const o of v.options) assert.deepEqual(Object.keys(o).sort(), ['id', 'mine', 'text'], 'options carry no authorship or truth flags');
  assert.equal(v.reveal, undefined);
  assert.ok(v.options.find((o) => o.text === 'secret two').mine);
  assert.ok(!v.options.find((o) => o.text === 'secret one').mine);
  assert.equal(v.answer, undefined);
});

test('kithba: lie for me offers house lies that are not the truth', () => {
  const { g, m } = kbGame(2);
  kbTick(g, 'lie');
  g.message(m[0], { a: 'lieforme' });
  const sug = g.view(m[0]).suggest;
  assert.ok(sug.length >= 2);
  for (const t of sug) assert.ok(!KT.isTruthy(t, g.cur.q));
  g.message(m[0], { a: 'lie', text: 'x'.repeat(100) });
  assert.equal(g.cur.lies.get(m[0].id).length, 40, 'lies are capped at 40 characters');
});

// ---------------- Kithba question store ----------------
const { Store: KStore, validate: kValidate } = require('../games/kithba-store');
const kfs = require('fs'), kos = require('os'), kpath = require('path');

test('kithba store: validation rules', () => {
  const ok = kValidate({ q: 'Tea in Bahrain is called _____', a: 'chai', alts: 'chay, shai', house: ['karak', 'qahwa', 'sulaimani'] });
  assert.deepEqual(ok.errors, []);
  assert.equal(kValidate({ q: 'Two __ blanks __', a: 'x', house: ['a', 'b', 'c'] }).errors.length > 0, true);
  assert.match(kValidate({ q: 'x _____', a: 'y', house: ['a', 'b'] }).errors[0], /at least 3/);
  // a question exported before the split, still tagged 'movies', imports as Hollywood
  assert.equal(kValidate({ q: 'Old _____', a: 'film', house: ['a', 'b', 'c'], cat: 'movies' }).q.cat, 'hollywood');
  assert.equal(kValidate({ q: 'Odd _____', a: 'film', house: ['a', 'b', 'c'], cat: 'weird' }).q.cat, 'custom');
  assert.match(kValidate({ q: 'x _____', a: 'Boeing 747', house: ['747', 'b', 'c', 'd'] }).errors[0], /too close/);
  assert.ok(kValidate({ q: 'The answer Riffa is _____', a: 'Riffa', house: ['a', 'b', 'c'] }).warnings.some((w) => /gives it away/.test(w)));
  assert.equal(kValidate({ q: 'x _____', a: 'y', house: ['a', 'b', 'c'], src: 'example.com/fact' }).q.src, 'https://example.com/fact');
  assert.equal(kValidate({ q: '<script>x</script> _____', a: 'y', house: ['a', 'b', 'c'] }).q.q.includes('<'), false);
});

test('kithba store: custom questions get a category (yours by default) and keep it through export', () => {
  assert.equal(kValidate({ q: 'x _____', a: 'y', house: ['a', 'b', 'c'] }).q.cat, 'custom');
  assert.equal(kValidate({ q: 'x _____', a: 'y', house: ['a', 'b', 'c'], cat: 'football' }).q.cat, 'football');
  assert.equal(kValidate({ q: 'x _____', a: 'y', house: ['a', 'b', 'c'], cat: 'hacking' }).q.cat, 'custom');
  const dir = kfs.mkdtempSync(kpath.join(kos.tmpdir(), 'gn-kcat-'));
  try {
    const st = new KStore(dir);
    st.add({ q: 'Our team\'s mascot is a _____', a: 'goat', house: ['camel', 'falcon', 'oryx'], cat: 'football' });
    assert.equal(st.exportData().questions[0].cat, 'football');
  } finally { kfs.rmSync(dir, { recursive: true, force: true }); }
});

test('kithba store: Arabic questions and answers', () => {
  const r = kValidate({ q: 'عاصمة البحرين هي _____', a: 'المنامة', house: ['المحرق', 'الرفاع', 'سترة'] });
  assert.deepEqual(r.errors, []);
  assert.ok(KT.isTruthy('منامه', r.q), 'spelling variants of the answer are caught');
  assert.ok(!KT.isTruthy('المحرق', r.q));
});

test('kithba store: bank modes, disabling, and top-up when you have fewer than 7', () => {
  const dir = kfs.mkdtempSync(kpath.join(kos.tmpdir(), 'kbs-'));
  try {
    const st = new KStore(dir);
    assert.equal(st.bank().length, KQ.length);
    st.setEnabled('dukhan', false);
    assert.equal(st.bank().length, KQ.length - 1);
    const a = st.add({ q: 'Mine _____', a: 'yes', house: ['no', 'maybe', 'later'] });
    st.setMode('mine');
    assert.deepEqual(st.bank().map((q) => q.id), [a.q.id]);
    // a game still gets 7 questions: yours first, topped up from the built-ins
    const room = fakeRoom(2, 8);
    const g = kithba.create(room, { kithbaStore: st });
    g.message(room.members[0], { a: 'start' });
    assert.equal(g.plan.length, 7);
    assert.ok(g.plan.some((p) => p.q.id === a.q.id));
    // a corrupt file is kept aside, not silently wiped
    kfs.writeFileSync(kpath.join(dir, 'kithba-questions.json'), '{not json');
    const st2 = new KStore(dir);
    assert.equal(st2.data.custom.length, 0);
    assert.ok(kfs.readdirSync(dir).some((f) => f.includes('.broken-')));
  } finally { kfs.rmSync(dir, { recursive: true, force: true }); }
});

test('kithba store: "only mine" games use all of yours first, your final question last, and never a switched-off one', () => {
  for (let trial = 0; trial < 60; trial++) {
    const dir = kfs.mkdtempSync(kpath.join(kos.tmpdir(), 'kbp-'));
    try {
      const st = new KStore(dir);
      const fin = st.add({ q: 'Karak at _____ is best', a: 'Haji', house: ['x1', 'x2', 'x3'], final: true });
      const other = st.add({ q: 'Second one _____', a: 'two', house: ['x1', 'x2', 'x3'] });
      st.setEnabled('dukhan', false); st.setEnabled('dive747', false);
      st.setMode('mine');
      const room = fakeRoom(2, 8);
      const g = kithba.create(room, { kithbaStore: st });
      g.message(room.members[0], { a: 'start' });
      const ids = g.plan.map((p) => p.q.id);
      assert.equal(ids.length, 7);
      assert.equal(new Set(ids).size, 7);
      assert.equal(ids[6], fin.q.id);
      assert.ok(ids.includes(other.q.id));
      assert.ok(!ids.includes('dukhan') && !ids.includes('dive747'));
    } finally { kfs.rmSync(dir, { recursive: true, force: true }); }
  }
});

// ---------------- Nukta (Quiplash-style) ----------------
const nukta = require('../games/nukta');
const NT = nukta._test;
function nkGame(n = 4, seed = 9, opts = {}) {
  let s = seed; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const room = fakeRoom(n, 8);
  room.toast = function (c, msg) { (this.toasts = this.toasts || []).push([c.id, msg]); };
  const g = nukta.create(room, { rng, speed: 50, ...opts });
  g.message(room.members[0], { a: 'start' });
  return { g, room, m: room.members };
}
const nkTick = (g, phase) => { let i = 0; while (g.phase !== phase && i++ < 200000) g.tick(0.02); };
const nkAnswerAll = (g, m, fn = (id, mi) => `answer ${id}-${mi}`) => {
  for (const p of m) for (const t of g.tasksOf(p.id)) g.message(p, { a: 'answer', mi: t.mi, text: fn(p.id, t.mi) });
};

test('nukta: prompt bank is well formed (unique ids, two distinct safety quips, fit the answer limit)', () => {
  assert.ok(NT.PROMPTS.length >= 100);
  assert.equal(new Set(NT.PROMPTS.map((p) => p.id)).size, NT.PROMPTS.length);
  assert.equal(new Set(NT.PROMPTS.map((p) => NT.key(p.q))).size, NT.PROMPTS.length, 'no duplicate prompts');
  for (const p of NT.PROMPTS) {
    assert.ok(p.q.length > 10 && p.q.length < 120, p.id);
    assert.equal(p.safe.length, 2, p.id);
    assert.notEqual(NT.key(p.safe[0]), NT.key(p.safe[1]), p.id);
    for (const s of p.safe) assert.ok(s.length <= 45, `${p.id}: "${s}" is longer than an answer may be`);
  }
});

test('nukta: categories (Classic, No offense, Fill the blank, Quick wits, Spicy), 30 new prompts each', () => {
  const NC = require('../games/nukta-categories');
  const count = (c) => NT.PROMPTS.filter((p) => p.cat === c).length;
  assert.equal(count('classic'), 120);
  for (const c of ['roast', 'blanks', 'quick', 'spicy']) {
    assert.equal(count(c), 30, c);
    assert.ok(NT.PROMPTS.some((p) => p.cat === c && p.final), `${c} has a Last Nukta prompt`);
  }
  for (const p of NT.PROMPTS) {
    assert.ok(NC.IDS.has(p.cat) && p.cat !== 'custom', p.id);
    assert.equal(/\{name\}/.test(p.q), p.cat === 'roast', `${p.id}: only "No offense" prompts name a player`);
    if (p.cat === 'blanks') assert.match(p.q, /_____/, p.id);
  }
  assert.deepEqual(NC.DEFAULT_ON.includes('spicy'), false, 'Spicy starts switched off');
  assert.equal(NC.catOf({ cat: 'nope' }), 'custom');
});

test('nukta: the VIP picks categories; Spicy is never used unless switched on', () => {
  const room = fakeRoom(8, 8);
  let s = 11; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = nukta.create(room, { rng, speed: 1000, botDelay: 0 });
  const info = g.view(room.members[0]).cats;
  assert.deepEqual(info.list.filter((c) => c.on).map((c) => c.id), ['classic', 'roast', 'blanks', 'quick']);
  assert.ok(info.list.find((c) => c.id === 'spicy' && c.adult && !c.on));
  assert.equal(info.spicy, false);
  const cat = (p) => NT.PROMPTS.find((x) => x.id === p.id).cat;
  const promptsOfGame = () => {
    g.start();
    const ids = g.cur.matches.map((m) => m.p).concat([g.finalPrompt]);
    g.phase = 'over'; g.cur = null; // end it; we only want what was picked
    return ids;
  };
  // 15 games of 17 prompts: well over the 210 non-spicy prompts, so the recycling path runs too
  for (let i = 0; i < 15; i++) for (const p of promptsOfGame()) assert.notEqual(cat(p), 'spicy', 'no spicy prompt while Spicy is off');
  g.message(room.members[1], { a: 'cats', cats: ['spicy'] });          // not the VIP: ignored
  assert.ok(!g.cats.includes('spicy'));
  g.message(room.members[0], { a: 'cats', cats: [] });                 // nothing: refused
  assert.ok(g.cats.length > 0);
  g.message(room.members[0], { a: 'cats', cats: ['spicy', 'bogus'] });
  assert.deepEqual(g.cats, ['spicy']);
  assert.equal(g.view(room.members[3]).cats.spicy, true, 'everyone can see Spicy is on');
  for (const p of promptsOfGame()) assert.equal(cat(p), 'spicy');
  // a tiny category tops up from the others, but still never from Spicy when it's off
  g.message(room.members[0], { a: 'cats', cats: ['quick'] });
  for (let i = 0; i < 4; i++) for (const p of promptsOfGame()) assert.notEqual(cat(p), 'spicy');
  assert.equal(g.view(room.members[0]).cats.short, false);
});

test('nukta: "No offense" prompts name a player who is not answering them', () => {
  const room = fakeRoom(5, 8);
  room.members.forEach((m, i) => { m.name = ['Mo', 'Fatima', 'Yusuf', 'Noora', 'Ali'][i]; });
  const g = nukta.create(room, { speed: 1000, botDelay: 0 });
  g.message(room.members[0], { a: 'cats', cats: ['roast'] });
  for (let game = 0; game < 4; game++) {
    g.start();
    for (const m of g.cur.matches) {
      assert.ok(!/\{name\}/i.test(m.p.q), m.p.q);
      const named = room.members.filter((x) => m.p.q.includes(x.name)).map((x) => x.id);
      assert.equal(named.length, 1, m.p.q);
      assert.ok(named[0] !== m.a && named[0] !== m.b, `${m.p.q} is answered by the person it's about`);
    }
    // what the phones see is the filled-in text
    nkTick(g, 'write');
    for (const m of room.members) for (const t of g.view(m).tasks) assert.ok(!/\{name\}/i.test(t.q));
    g.phase = 'over'; g.cur = null;
  }
});

test('nukta: needs 3 players and only the VIP starts', () => {
  const r2 = fakeRoom(2, 8); const g2 = nukta.create(r2, {});
  g2.message(r2.members[0], { a: 'start' });
  assert.equal(g2.phase, 'lobby');
  assert.match(r2.toasts[0][1], /3 players/);
  const r3 = fakeRoom(3, 8); const g3 = nukta.create(r3, {});
  g3.message(r3.members[1], { a: 'start' });
  assert.equal(g3.phase, 'lobby');
  g3.message(r3.members[0], { a: 'start' });
  assert.equal(g3.phase, 'intro');
});

test('nukta: every player gets exactly 2 prompts, every prompt goes to exactly 2 different players', () => {
  for (const n of [3, 4, 5, 8]) {
    const { g, m } = nkGame(n, 11 + n);
    const ms = g.cur.matches;
    assert.equal(ms.length, n);
    for (const x of ms) assert.notEqual(x.a, x.b);
    for (const p of m) assert.equal(g.tasksOf(p.id).length, 2, `player ${p.id} in a ${n}-player game`);
    assert.equal(new Set(ms.map((x) => x.p.id)).size, n, 'different prompts');
  }
});

test('nukta: points split by vote share, winner bonus, NUKTA bonus for a clean sweep', () => {
  const { g, m } = nkGame(5);
  nkTick(g, 'write');
  nkAnswerAll(g, m);
  g.tick(0.01);
  assert.equal(g.phase, 'vote');
  const mt = g.cur.matches[g.cur.mi];
  const voters = g.voters(mt);
  assert.equal(voters.length, 3, 'everyone but the two authors votes');
  // authors can't vote on their own matchup
  g.message(m.find((x) => x.id === mt.a), { a: 'vote', side: 'b' });
  assert.equal(mt.votes.size, 0);
  // 2-1 split: 1000 split 667/333, winner +100
  const vs = voters.map((id) => m.find((x) => x.id === id));
  g.message(vs[0], { a: 'vote', side: 'a' }); g.message(vs[1], { a: 'vote', side: 'a' }); g.message(vs[2], { a: 'vote', side: 'b' });
  g.tick(0.01);
  assert.equal(g.phase, 'result');
  assert.equal(mt.res.pa, 667 + 100);
  assert.equal(mt.res.pb, 333);
  assert.equal(mt.res.nukta, null);
  // next matchup: a clean sweep is a NUKTA (+250)
  nkTick(g, 'vote');
  const m2 = g.cur.matches[g.cur.mi];
  for (const id of g.voters(m2)) g.message(m.find((x) => x.id === id), { a: 'vote', side: 'b' });
  g.tick(0.01);
  assert.equal(m2.res.pb, 1000 + 100 + 250);
  assert.equal(m2.res.pa, 0);
  assert.equal(m2.res.nukta, 'b');
});

test('nukta: identical answers JINX (no points), a missing answer loses by default, no answers skips the matchup', () => {
  const { g, m } = nkGame(4, 21);
  nkTick(g, 'write');
  const [m0, m1, m2] = g.cur.matches;
  const P = (id) => m.find((x) => x.id === id);
  g.message(P(m0.a), { a: 'answer', mi: 0, text: 'A Sweaty Camel!' });
  g.message(P(m0.b), { a: 'answer', mi: 0, text: 'a sweaty  camel' });   // jinx
  g.message(P(m1.a), { a: 'answer', mi: 1, text: 'Something' });         // m1.b never answers
  // m2: nobody answers
  const before = new Map(g.scores);
  g.timer = 0; g.tick(0.01);
  assert.equal(m0.kind, 'jinx');
  assert.equal(m1.kind, 'forfeit');
  assert.ok(!g.cur.queue.includes(2), 'unanswered matchup skipped');
  assert.equal(g.phase, 'result', 'jinx resolves without a vote');
  assert.equal(m0.res.pa + m0.res.pb, 0);
  nkTick(g, 'scores');
  assert.equal(g.scores.get(m1.a) - before.get(m1.a) >= 500, true, 'forfeit winner gets 500');
});

test('nukta: round 2 doubles the points', () => {
  const { g, m } = nkGame(4, 5);
  nkTick(g, 'write'); g.timer = 0; g.tick(0.01); // round 1: nobody answers
  nkTick(g, 'scores'); nkTick(g, 'intro');
  assert.equal(g.round, 1);
  nkTick(g, 'write');
  nkAnswerAll(g, m); g.tick(0.01);
  const mt = g.cur.matches[g.cur.mi];
  for (const id of g.voters(mt)) g.message(m.find((x) => x.id === id), { a: 'vote', side: 'a' });
  g.tick(0.01);
  assert.equal(mt.res.pa, (1000 + 100 + 250) * 2);
});

test('nukta: the Last Nukta — one prompt for all, 3 votes each, never your own, 300 per vote', () => {
  const { g, m } = nkGame(5, 33);
  g.round = 1; g.nextRound();                      // jump to the final round
  assert.ok(g.cur.final);
  nkTick(g, 'fwrite');
  const texts = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'alpha!'];  // the 5th jinxes with the 1st
  m.forEach((p, i) => g.message(p, { a: 'answer', mi: 0, text: texts[i] }));
  g.tick(0.01);
  assert.equal(g.phase, 'fvote');
  const ent = (t) => g.cur.entries.find((e) => NT.key(e.text) === NT.key(t));
  assert.ok(ent('Alpha').jinx, 'identical final answers are a jinx');
  assert.equal(g.cur.entries.length, 4);
  // m[1] wrote Bravo: can't vote for it, and gets at most 3 votes (Alpha is jinxed: Charlie, Delta left = 2)
  g.message(m[1], { a: 'fvote', id: ent('Bravo').id });
  assert.equal((g.cur.votes.get(m[1].id) || new Set()).size, 0);
  assert.equal(g.finalQuota(m[1].id), 2);
  g.message(m[1], { a: 'fvote', id: ent('Alpha').id });   // jinxed: refused
  assert.equal((g.cur.votes.get(m[1].id) || new Set()).size, 0);
  g.message(m[1], { a: 'fvote', id: ent('Charlie').id });
  g.message(m[1], { a: 'fvote', id: ent('Delta').id });
  g.message(m[1], { a: 'fvote', id: ent('Delta').id });   // toggles off
  assert.equal(g.cur.votes.get(m[1].id).size, 1);
  for (const p of m) for (const t of ['Bravo', 'Charlie', 'Delta']) if (!(g.cur.votes.get(p.id) || new Set()).has(ent(t).id)) g.message(p, { a: 'fvote', id: ent(t).id });
  g.tick(0.01);
  assert.equal(g.phase, 'fresult');
  const charlieVotes = ent('Charlie').voters.length;
  assert.equal(g.scores.get(m[2].id) >= charlieVotes * 300, true);
  assert.equal(ent('Alpha').pts, 0);
  nkTick(g, 'over');
  assert.ok(g.ranking.length === 5 && g.ranking[0].score >= g.ranking[4].score);
});

test('nukta: nobody sees anyone else\'s answers or the authors before the result', () => {
  const { g, m } = nkGame(4, 41);
  nkTick(g, 'write');
  nkAnswerAll(g, m, (id, mi) => `SECRET-${id}-${mi}`);
  const w = JSON.stringify(g.view(m[0]));
  const mine = g.tasksOf(m[0].id).map((t) => `SECRET-${m[0].id}-${t.mi}`);
  for (const p of m.slice(1)) for (const t of g.tasksOf(p.id)) if (!mine.includes(`SECRET-${p.id}-${t.mi}`)) assert.ok(!w.includes(`SECRET-${p.id}-${t.mi}`), 'another player\'s answer leaked while writing');
  g.tick(0.01);
  assert.equal(g.phase, 'vote');
  const voterView = JSON.stringify(g.view(m.find((x) => g.voters(g.cur.matches[g.cur.mi]).includes(x.id))));
  for (const p of m) assert.ok(!voterView.includes(`"authorA"`) && !voterView.includes(`"idA"`), 'author leaked during voting');
});

test('nukta: computer players answer with safety quips, vote, and a full game finishes', () => {
  let s = 77; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const room = fakeRoom(1, 8);
  for (let i = 0; i < 3; i++) { const b = { id: 100 + i, name: 'Bot' + i, bot: true, seat: i + 1 }; room.members.push(b); room.seats[i + 1] = b; }
  room.toast = () => {};
  const g = nukta.create(room, { rng, speed: 50, botDelay: 0.5 });
  g.message(room.members[0], { a: 'start' });
  nkTick(g, 'write');
  g.message(room.members[0], { a: 'safety', mi: g.tasksOf(1)[0].mi });
  assert.ok(g.tasksOf(1)[0].answer, 'safety quip fills the answer');
  g.message(room.members[0], { a: 'answer', mi: g.tasksOf(1)[1].mi, text: 'My own joke' });
  let i = 0;
  while (g.phase !== 'over' && i++ < 400000) {
    if (g.phase === 'fwrite' && !g.cur.answers.has(1)) g.message(room.members[0], { a: 'answer', mi: 0, text: 'Final joke' });
    g.tick(0.02);
  }
  assert.equal(g.phase, 'over');
  assert.ok(g.ranking.some((r) => r.score > 0), 'somebody scored');
  assert.ok(g.awards.safe && g.awards.safe.id === 1, 'the safety quip is counted');
  // bots never jinx each other with their safety quips
  assert.ok([...g.stats.values()].length >= 1);
});

test('nukta: a player leaving mid-game: still 3+ keeps going, fewer goes back to the lobby', () => {
  const { g, room, m } = nkGame(4, 51);
  nkTick(g, 'write');
  room.seats[3] = null; room.members = room.members.filter((x) => x.id !== 4);
  g.seatsChanged();
  assert.equal(g.phase, 'write');
  nkAnswerAll(g, m.slice(0, 3)); g.tick(0.01);
  assert.notEqual(g.phase, 'write', 'the leaver does not hold up the round');
  room.seats[2] = null; room.members = room.members.filter((x) => x.id !== 3);
  g.seatsChanged();
  assert.equal(g.phase, 'lobby');
});

// ---------------- Nukta prompt store (admin page) ----------------
const { Store: NStore, validate: nValidate } = require('../games/nukta-store');
const tmpDir = () => kfs.mkdtempSync(kpath.join(kos.tmpdir(), 'gn-nks-'));

test('nukta store: validation rules', () => {
  const ok = nValidate({ q: '  The real reason   Abdulla is always late ', safe: 'He stops at every majlis\nHis car only reverses' });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.q.q, 'The real reason Abdulla is always late');
  assert.deepEqual(ok.q.safe, ['He stops at every majlis', 'His car only reverses']);
  assert.match(nValidate({ q: '' }).errors[0], /Write the prompt/);
  assert.match(nValidate({ q: 'Hmm' }).errors[0], /too short/);
  assert.match(nValidate({ q: 'x'.repeat(121) }).errors[0], /120 characters/);
  assert.equal(nValidate({ q: 'A spicy one from the admin page', cat: 'spicy' }).q.cat, 'spicy');
  assert.equal(nValidate({ q: 'An odd one from an old export' }).q.cat, 'custom');
  assert.ok(nValidate({ q: '{name} and {name} walk into a bar' }).warnings.some((w) => /once/.test(w)));
  assert.match(nValidate({ q: 'A fine prompt here', safe: ['y'.repeat(46)] }).errors[0], /45/);
  assert.match(nValidate({ q: 'A fine prompt here', safe: ['a', 'b', 'c'] }).errors[0], /at most 2/);
  // commas are part of a quip, not separators; duplicates (ignoring case/punctuation) collapse
  assert.deepEqual(nValidate({ q: 'A fine prompt here', safe: 'Yes, habibi\nyes habibi!' }).q.safe, ['Yes, habibi']);
  assert.ok(nValidate({ q: 'A fine prompt here' }).warnings.some((w) => /No safety quips/.test(w)));
  assert.ok(nValidate({ q: 'A fine prompt here', safe: ['one'] }).warnings.some((w) => /second safety quip/.test(w)));
  assert.equal(nValidate({ q: '<b>Bold</b> prompt text' }).q.q.includes('<'), false);
  assert.deepEqual(nValidate({ q: 'أسوأ شيء تقوله في المجلس', safe: ['منو عزمك؟'] }).errors, [], 'Arabic works');
});

test('nukta store: add, duplicate check, modes, disabling, persistence, wrong-game import refused', () => {
  const dir = tmpDir();
  try {
    const st = new NStore(dir);
    assert.equal(st.bank().length, 240);
    const a = st.add({ q: 'The real reason Abdulla is always late', safe: ['Majlis stops', 'Reverse-only car'], final: true });
    assert.deepEqual(a.errors, []);
    assert.match(a.q.id, /^c-/);
    assert.match(st.add({ q: 'the REAL reason abdulla is always late!' }).errors[0], /already exists/);
    assert.match(st.add({ q: 'A terrible name for a perfume' }).errors[0], /already exists/, 'built-in duplicates are caught too');
    assert.equal(st.bank().length, 241);
    st.setMode('mine');
    assert.equal(st.bank().length, 1);
    assert.match(st.summary().warning, /top up/);
    assert.ok(st.setEnabled('n001', false));
    assert.ok(!st.fillers().some((p) => p.id === 'n001'));
    const st2 = new NStore(dir); // reloaded from disk
    assert.equal(st2.data.mode, 'mine');
    assert.equal(st2.data.custom.length, 1);
    assert.ok(!st2.isEnabled('n001'));
    const ex = st2.exportData();
    assert.equal(ex.type, 'nukta-prompts');
    assert.deepEqual(Object.keys(ex.questions[0]).sort(), ['cat', 'final', 'id', 'q', 'safe']);
    const bad = st2.importData({ type: 'kithba-questions', questions: [{ q: 'x _____', a: 'y' }] });
    assert.match(bad.error, /kithba file/);
    const imp = st2.importData({ type: 'nukta-prompts', questions: [{ q: 'A brand new imported prompt' }, { q: 'no' }, ex.questions[0]] });
    assert.equal(imp.added, 1);
    assert.equal(imp.skipped.length, 2);
    // and the Kithba store refuses a Nukta file
    const ks = new KStore(dir);
    assert.match(ks.importData(ex).error, /nukta file/);
  } finally { kfs.rmSync(dir, { recursive: true, force: true }); }
});

test('nukta: games use your prompts — first, never twice in a game, recycled before built-ins, your Last Nukta in the final', () => {
  const dir = tmpDir();
  try {
    const st = new NStore(dir);
    const mine = [];
    for (let i = 0; i < 6; i++) mine.push(st.add({ q: `My own prompt number ${i}`, safe: [`quip ${i}a`, `quip ${i}b`], final: i === 5 }).q.id);
    st.setMode('mine');
    st.setEnabled('n002', false);
    for (let trial = 0; trial < 40; trial++) {
      let s = 1000 + trial; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const room = fakeRoom(4, 8); room.toast = () => {};
      const g = nukta.create(room, { rng, speed: 50, nuktaStore: st });
      for (let game = 0; game < 2; game++) { // two games in the same room
        g.message(room.members[0], { a: 'start' });
        const ids = [];
        ids.push(...g.cur.matches.map((m) => m.p.id));        // round 1: 4 prompts
        g.round = 0; g.nextRound(); ids.push(...g.cur.matches.map((m) => m.p.id)); // round 2: 4 more
        g.round = 1; g.nextRound(); const fin = g.cur.p.id;    // final
        ids.push(fin);
        assert.equal(new Set(ids).size, 9, 'no prompt twice in a game');
        assert.ok(!ids.includes('n002'), 'switched-off built-ins never appear');
        const own = ids.filter((id) => mine.includes(id));
        assert.equal(own.length, 6, `all 6 of yours are used in game ${game + 1} (trial ${trial})`);
        assert.ok(ids.slice(0, 4).every((id) => mine.includes(id)), 'yours come before any filler');
        assert.equal(fin, mine[5], 'your Last Nukta prompt is the final');
        g.phase = 'over';
      }
    }
  } finally { kfs.rmSync(dir, { recursive: true, force: true }); }
});

test('nukta: a prompt without safety quips still gets a safety answer (and computer players can answer it)', () => {
  const room = fakeRoom(3, 8); room.toast = () => {};
  const g = nukta.create(room, { speed: 50, prompts: [{ id: 'c-1', q: 'Prompt one, no quips', safe: [] }, { id: 'c-2', q: 'Prompt two, no quips', safe: [] }, { id: 'c-3', q: 'Prompt three', safe: [] }, { id: 'c-4', q: 'Prompt four', safe: [] }] });
  g.message(room.members[0], { a: 'start' });
  nkTick(g, 'write');
  const t = g.tasksOf(1);
  g.message(room.members[0], { a: 'safety', mi: t[0].mi });
  const ans = g.tasksOf(1)[0].answer;
  assert.ok(NT.FALLBACK.includes(ans), 'generic fallback used: ' + ans);
  // the other author's safety quip on the same prompt is a different one (no jinx)
  const m = g.cur.matches[t[0].mi];
  const other = m.a === 1 ? m.b : m.a;
  g.message(room.members.find((x) => x.id === other), { a: 'safety', mi: t[0].mi });
  assert.notEqual(NT.key(m.ans[other]), NT.key(ans));
});

// ---------------- host-chosen game length ----------------
test('rounds setting: Kithba plays 1-4 rounds of 3 before the Final, x1 then x2, final x3', () => {
  for (const k of [1, 2, 3, 4]) {
    const room = fakeRoom(3, 8);
    room.settings = { rounds: k };
    const g = kithba.create(room, { rng: seeded(k), speed: 50 });
    g.message(room.members[0], { a: 'start' });
    assert.equal(g.plan.length, 3 * k + 1, `${k} rounds`);
    assert.equal(new Set(g.plan.map((p) => p.q.id)).size, g.plan.length, 'no repeats');
    assert.deepEqual(g.rounds.map((r) => r.mult), [...Array.from({ length: k }, (_, i) => (i ? 2 : 1)), 3]);
    assert.ok(g.plan[g.plan.length - 1].q.final, 'the last question is a Final Kithba one');
    assert.equal(g.view(room.members[0]).round.of, 3 * k + 1);
  }
  // nonsense falls back to the default
  const room = fakeRoom(3, 8); room.settings = { rounds: 99 };
  const g = kithba.create(room, { speed: 50 }); g.message(room.members[0], { a: 'start' });
  assert.equal(g.plan.length, 7);
  assert.equal(kithba.meta.settings.rounds.def, 2);
});

test('rounds setting: Nukta plays the chosen number of head-to-head rounds, then The Last Nukta', () => {
  for (const k of [1, 3]) {
    let s = 5; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const room = fakeRoom(1, 8); room.settings = { rounds: k }; room.toast = () => {};
    for (let i = 0; i < 3; i++) { const b = { id: 100 + i, name: 'Bot' + i, bot: true, seat: i + 1 }; room.members.push(b); room.seats[i + 1] = b; }
    const g = nukta.create(room, { rng, speed: 50, botDelay: 0.2 });
    g.message(room.members[0], { a: 'start' });
    const seen = [];
    let i = 0;
    while (g.phase !== 'over' && i++ < 600000) {
      if (g.phase === 'intro' && seen[seen.length - 1] !== g.round) seen.push(g.round);
      for (const t of g.tasksOf(1)) if (!t.answer && (g.phase === 'write' || g.phase === 'fwrite')) g.message(room.members[0], { a: 'answer', mi: t.mi, text: 'joke ' + t.mi + g.round });
      g.tick(0.02);
    }
    assert.equal(g.phase, 'over');
    assert.deepEqual(seen, Array.from({ length: k + 1 }, (_, j) => j), `${k} rounds + the final`);
    assert.deepEqual(g.rounds.map((r) => r.mult), [...Array.from({ length: k }, (_, j) => (j ? 2 : 1)), 3]);
    assert.equal(g.gameUsed.size, 4 * k + 1, 'one prompt per player per round, plus the final');
  }
});

test('rounds setting: Quick Draw first to 3', () => {
  const room = fakeRoom(2, 8); room.settings = { target: 3 };
  const g = quickdraw.create(room, { rng: seeded(5) });
  const [a] = room.members;
  assert.equal(g.view().target, 3, 'the lobby shows the chosen target');
  g.message(a, { a: 'start' });
  for (let i = 0; i < 3; i++) {
    while (g.phase !== 'go') g.tick(1 / 60);
    g.tick(0.2); g.message(a, { a: 'tap', ms: 200 });
    while (g.phase === 'go') g.tick(1 / 60);
  }
  assert.equal(g.phase, 'over');
  assert.equal(g.view().target, 3);
});

test('rounds setting: Cornhole to 11, or a fixed number of rounds with extra rounds when level', () => {
  const play = (g, a, b, aScores) => { // one round: a holes one bag (or not), everything else short
    const t = (who, d) => { g.message(who, { a: 'throw', p: distP(d, 'lob'), aim: 0, h: PH.heightOf('lob') }); settle(g); };
    const first = g.turn === 0 ? a : b, second = first === a ? b : a;
    for (let i = 0; i < 4; i++) { t(first, first === a && aScores && i === 0 ? 0.52 : 0.2); t(second, second === a && aScores && i === 0 ? 0.52 : 0.2); }
    for (let i = 0; i < 300 && g.phase === 'tally'; i++) g.tick(1 / 30);
  };
  // first to 11
  let { g, a, b, room } = cornholeGame();
  room.settings = { length: '11' };
  g.message(a, { a: 'rematch' }); // not over yet: ignored
  g.reset('aim');
  assert.equal(g.view().win, 11);
  g.score = [10, 0]; play(g, a, b, true);
  assert.equal(g.phase, 'over'); assert.equal(g.winner, 0);
  // 4 rounds: a wash every round stays level, so it goes to an extra round, which a wins
  ({ g, a, b, room } = cornholeGame());
  room.settings = { length: 'r4' };
  g.reset('aim');
  assert.equal(g.view().rounds, 4); assert.equal(g.view().win, null);
  for (let r = 0; r < 4; r++) { assert.notEqual(g.phase, 'over'); play(g, a, b, false); }
  assert.equal(g.phase, 'aim', 'level after 4 rounds: an extra round');
  assert.equal(g.inning, 5);
  play(g, a, b, true);
  assert.equal(g.phase, 'over'); assert.equal(g.winner, 0);
  // the setting chosen while waiting for an opponent applies to that game
  const r2 = fakeRoom(1, 2); r2.seats[1] = null;
  const g2 = cornhole.create(r2, { sync: true }); g2.seatsChanged();
  r2.settings = { length: 'r8' }; g2.settingsChanged();
  assert.equal(g2.view().rounds, 8);
});

// ---------------- play history: no repeats across rooms and restarts ----------------
const { PlayHistory, UsedSet } = require('../games/play-history');

test('play history: least-recently played come back first; saved to disk and read back', () => {
  const u = new UsedSet();
  for (const id of ['a', 'b', 'c', 'd']) u.add(id);
  u.add('a'); // played again: now the newest
  assert.equal(u.release(['a', 'b', 'c', 'd'], 2), 2);
  assert.deepEqual(u.ids(), ['d', 'a'], 'b and c (the oldest) were freed');
  const dir = tmpDir();
  try {
    const h = new PlayHistory(dir);
    h.for('kithba').add('q1'); h.for('kithba').add('q2'); h.for('nukta').add('n1');
    h.flush();
    const h2 = new PlayHistory(dir); // a restart
    assert.deepEqual(h2.for('kithba').ids(), ['q1', 'q2']);
    assert.deepEqual(h2.for('nukta').ids(), ['n1']);
    assert.deepEqual(h2.stats('kithba', ['q1', 'q9']), { played: 1, total: 2 });
    h2.reset('kithba');
    assert.equal(new PlayHistory(dir).for('kithba').size, 0, 'start fresh is saved too');
    assert.equal(new PlayHistory(dir).for('nukta').size, 1, 'only that game');
    kfs.writeFileSync(require('path').join(dir, 'play-history.json'), '{not json');
    assert.equal(new PlayHistory(dir).for('kithba').size, 0, 'a broken file just starts fresh');
  } finally { kfs.rmSync(dir, { recursive: true, force: true }); }
});

test('play history: Kithba never repeats a question across rooms or restarts until the bank is used up', () => {
  const dir = tmpDir();
  try {
    const bank = KQ.filter((q) => q.cat === 'bahrain'); // 39 questions, 6 marked final
    const games = [];
    let h = new PlayHistory(dir);
    let s = 9; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const play = () => {
      const room = fakeRoom(3, 8);
      const g = kithba.create(room, { rng, speed: 50, history: h });
      g.cats = ['bahrain'];
      g.message(room.members[0], { a: 'start' });
      games.push(g.plan.map((p) => p.q.id));
      h.flush();
    };
    play(); play();                       // two rooms, same evening
    h = new PlayHistory(dir); play();     // the server restarted
    play(); play();
    const seen = games.flat();
    assert.equal(seen.length, 35);
    assert.equal(new Set(seen).size, 35, '5 games, 35 of the 39 questions: no repeats across rooms or the restart');
    assert.ok(seen.every((id) => bank.some((q) => q.id === id)));
    play(); // the bank has run out: the questions played longest ago come back first
    const last = new Set(games[4]);
    assert.ok(games[5].every((id) => !last.has(id)), 'the previous game\'s questions are not the first to come back');
  } finally { kfs.rmSync(dir, { recursive: true, force: true }); }
});

test('play history: Nukta prompts do not repeat across rooms; Classic now has Last Nukta prompts', () => {
  const dir = tmpDir();
  try {
    const h = new PlayHistory(dir);
    const used = [];
    for (let i = 0; i < 3; i++) {
      const room = fakeRoom(4, 8);
      const g = nukta.create(room, { speed: 1000, history: h });
      g.cats = ['quick']; // 30 prompts, 9 per 4-player game
      g.start();
      used.push(...g.gameUsed);
    }
    assert.ok(used.length >= 15);
    assert.equal(new Set(used).size, used.length, 'three rooms, no prompt twice');
    assert.ok(NT.PROMPTS.filter((p) => p.cat === 'classic' && p.final).length >= 10);
  } finally { kfs.rmSync(dir, { recursive: true, force: true }); }
});

// ---------------- Golf ----------------
const golf = require('../games/golf');
const GC = require('../games/golf-course');
// a plain straight test hole: 600 yd, fairway all the way, green at 550, no wind
const testHole = (x = {}) => ({ n: 1, par: 5, venue: 'pine', line: [[0, 0], [0, 600]], len: 600, tee: [0, 0], hw: 20, rough: 10, deep: 12, fwStart: 0,
  edges: ['trees', 'trees'], shapes: [], green: { c: [0, 550], r: 12, tilt: 0 }, pin: [0, 550], rings: { gold: 3.4, pale: 7.6 }, wind: { dir: 0, mph: 0 }, ...x });
const fly = (h, ball, shot, rng = null, t0 = 0) => GC.simulateShot(h, { x: 0, y: 0, lie: 'fairway', ...ball }, { aim: 0, club: 'D', p: 0.97, ...shot }, t0, rng);

test('golf: courses come from a seed (today\'s is the same for everyone), 5 venues, sensible pars, every hole playable', () => {
  const a = GC.generateCourse({ seed: 'daily-2026-11-02-9' }), b = GC.generateCourse({ seed: 'daily-2026-11-02-9' });
  assert.deepEqual(a, b, 'same seed, same course');
  assert.notDeepEqual(GC.generateCourse({ seed: 'daily-2026-11-03-9' }).holes[0].line, a.holes[0].line);
  const venues = new Set();
  for (let k = 0; k < 40; k++) {
    const c = GC.generateCourse({ seed: 't' + k, venue: GC.VENUE_IDS[k % 5] });
    venues.add(c.venue);
    assert.equal(c.holes.length, 9);
    assert.ok(c.par >= 33 && c.par <= 41, `par ${c.par}`);
    for (const h of c.holes) {
      assert.equal(GC.surfaceAt(h, h.tee), 'tee', `${c.name} ${h.n}: tee`);
      assert.equal(GC.surfaceAt(h, h.pin), 'green', `${c.name} ${h.n}: pin on the green`);
      assert.ok(h.rings.gold < h.rings.pale && h.rings.pale < h.green.r);
    }
  }
  assert.equal(venues.size, 5);
  const w3 = GC.generateCourse({ seed: 'w', holes: 3 });
  assert.equal(w3.holes.length, 3);
  // a computer golfer gets round every hole of 15 courses without picking up too often
  let holes = 0, finished = 0;
  for (let k = 0; k < 15; k++) {
    const c = GC.generateCourse({ seed: 'play' + k, venue: GC.VENUE_IDS[k % 5] });
    for (const h of c.holes) {
      let ball = { x: 0, y: 0, lie: 'tee' }, n = 0, done = false; const rng = GC.rngFor('r' + k + h.n);
      while (!done && n < h.par + 3) {
        const s = GC.planShot(h, ball, n * 5);
        const r = GC.simulateShot(h, ball, s, n * 5, rng);
        n += 1 + r.penalty; ball = { x: r.end[0], y: r.end[1], lie: r.lie };
        assert.ok(r.frames.every((f) => f.every(Number.isFinite)), 'no NaN in the flight');
        done = r.holed || r.lie === 'green';
      }
      holes++; if (done) finished++;
    }
  }
  assert.ok(finished / holes > 0.97, `${finished}/${holes} holes reached the green in time`);
});

test('golf: swing meter — pure flies furthest and straightest, controlled is a part swing, overswing curves', () => {
  const h = testHole();
  const solid = fly(h, {}, { p: 0.85 }).carry, pure = fly(h, {}, { p: 0.98 }).carry, half = fly(h, {}, { p: 0.5 }).carry;
  assert.ok(pure > solid && solid > half, `${half} < ${solid} < ${pure}`);
  assert.ok(Math.abs(fly(h, {}, { p: GC.METER.PURE }).carry - 278) <= 2, 'the table distance is the bottom of the pure band');
  assert.ok(fly(h, {}, { p: 1 }).carry <= 278 * 1.08 + 2, 'pure adds up to 8%');
  assert.equal(GC.strike(0.98).q, 'pure'); assert.equal(GC.strike(0.8).q, 'solid'); assert.equal(GC.strike(0.5).q, 'controlled'); assert.equal(GC.strike(1.1).q, 'over');
  // past full: little extra distance, and it bends
  const over = fly(h, {}, { p: 1.15 });
  assert.ok(over.carry < 278 * 1.08 * 1.12, 'overswing adds only a third as much');
  assert.ok(Math.abs(over.end[0]) > 10, 'overswing curves offline');
  // the spread: pure is tighter than solid over many shots
  const spread = (p) => { const rng = GC.rngFor('s' + p); let s = 0; for (let i = 0; i < 200; i++) s += Math.abs(fly(h, {}, { p }, rng).end[0]); return s / 200; };
  assert.ok(spread(0.98) < spread(0.9) * 0.8, 'pure strikes are straighter');
});

test('golf: lies change distance (rough 84%, deep 62%, bunker 70% and capped at 160) and surfaces change the roll', () => {
  const h = testHole({ hw: 200, rough: 0, deep: 0 }); // all fairway, so only the lie matters
  const c = (lie, club = 'D') => fly(h, { lie }, { club, p: GC.METER.PURE }).carry;
  assert.ok(Math.abs(c('rough') / c('fairway') - 0.84) < 0.02);
  assert.ok(Math.abs(c('deep') / c('fairway') - 0.62) < 0.02);
  assert.ok(c('bunker') <= 161, 'nothing carries more than 160 from a bunker');
  assert.ok(Math.abs(c('bunker', 'PW') / c('fairway', 'PW') - 0.7) < 0.02);
  // rollout: a cart path runs much further than fairway, rough kills it
  const rollOn = (x) => { const r = fly(testHole(x), {}, { club: '8i', p: GC.METER.PURE }); return r.end[1] - r.carry; };
  const onFair = rollOn({});
  const onPath = rollOn({ path: { pts: [[0, 100], [0, 300]], w: 6 } });
  const onRough = rollOn({ fwStart: 500 }); // rough up to 500
  assert.ok(onPath > onFair * 1.6, `path ${onPath} vs fairway ${onFair}`);
  assert.ok(onRough < onFair * 0.45, `rough ${onRough} vs fairway ${onFair}`);
});

test('golf: wind — 0.4% carry per mph head/tail, crosswind pushes the ball sideways', () => {
  const still = fly(testHole(), {}, {}).carry;
  const head = fly(testHole({ wind: { dir: Math.PI, mph: 15 } }), {}, {}).carry;
  const tail = fly(testHole({ wind: { dir: 0, mph: 15 } }), {}, {}).carry;
  assert.ok(Math.abs(head / still - 0.94) < 0.015, `headwind ${head}/${still}`);
  assert.ok(tail > still);
  const cross = fly(testHole({ wind: { dir: Math.PI / 2, mph: 15 } }), {}, {});
  assert.ok(cross.end[0] > 8 && cross.end[0] < 20, `a 15 mph crosswind moves a drive ~${cross.end[0]} yd`);
});

test('golf: water and lava cost a stroke and drop on playable ground; a crossing replays from the island; an island green has a drop zone', () => {
  const pond = testHole({ shapes: [{ k: 'water', c: [0, 290], rx: 40, ry: 25, rot: 0 }] });
  const r = fly(pond, {}, {});
  assert.equal(r.penalty, 1); assert.ok(r.events.includes('water'));
  assert.ok(['fairway', 'rough', 'deep', 'tee'].includes(GC.surfaceAt(pond, r.end)), 'dropped on playable ground');
  assert.ok(r.end[1] < 290, 'behind the water');
  const lava = fly(testHole({ shapes: [{ k: 'lava', c: [0, 290], rx: 40, ry: 25, rot: 0 }] }), {}, {});
  assert.equal(lava.penalty, 1); assert.ok(lava.events.includes('lava'));
  // crossing: back to where you played from
  const cr = testHole({ crossing: true, islands: [{ c: [0, 0], r: 13 }, { c: [0, 150], r: 20 }, { c: [0, 550], r: 18 }] });
  const cx = fly(cr, { lie: 'tee' }, { p: 0.97 });
  assert.equal(cx.penalty, 1); assert.deepEqual(cx.end, [0, 0]);
  // island green: short goes to the drop zone
  const isl = testHole({ par: 3, len: 160, line: [[0, 0], [0, 160]], green: { c: [0, 160], r: 11, tilt: 0 }, pin: [0, 160], island: { r: 13.5, water: 32 }, drop: [0, 120] });
  const short = fly(isl, {}, { club: 'PW', p: 0.98 });
  assert.equal(short.penalty, 1); assert.deepEqual(short.end, [0, 120]);
});

test('golf: the gust pushes a low ball but not one flying over it; rocks kick it on; the arm flings it; animals move it; the portal comes out by the pin', () => {
  // gust right where a wedge comes down (low) vs high up in the middle of a drive's flight
  const g = { s1: 100, s2: 135, top: 20, speed: 45, period: 4, phase: Math.PI / 2 }; // full push at t = 0
  const low = fly(testHole({ gust: g }), {}, { club: 'PW', p: 0.98 });
  assert.ok(low.events.includes('gust') && Math.abs(low.end[0]) > 4, `low ball pushed ${low.end[0]}`);
  const high = fly(testHole({ gust: { ...g, s1: 120, s2: 150 } }), {}, { club: 'D', p: 0.97 });
  assert.ok(!high.events.includes('gust'), 'a drive at the top of its flight sails over the gust');
  // a kick boulder in the roll
  const plain = fly(testHole(), {}, { club: '8i', p: GC.METER.PURE });
  const rock = fly(testHole({ shapes: [{ k: 'rock', c: [0, plain.carry + 3], r: 3 }] }), {}, { club: '8i', p: GC.METER.PURE });
  assert.ok(rock.events.includes('kick') && rock.end[1] > plain.end[1] + 10, 'kicked up the hole');
  // the arm sweeping through the landing spot
  const armHole = testHole({ arm: { c: [0, plain.carry - 8], len: 22, w: 0.0001, phase: Math.PI / 2 } }); // pointing up the hole, standing still
  const armed = fly(armHole, {}, { club: '8i', p: GC.METER.PURE });
  assert.ok(armed.events.includes('arm'), 'the arm flings the ball');
  // an animal patch where the ball stops
  const an = { id: 'squirrel', icon: '🐿️', name: 'squirrel', c: plain.end, rx: 8, ry: 8, rot: 0, home: [25, plain.end[1] - 28] };
  const took = fly(testHole({ animal: an }), {}, { club: '8i', p: GC.METER.PURE });
  assert.ok(took.events.includes('animal')); assert.deepEqual(took.end, an.home); assert.equal(took.lie, 'rough');
  // the portal's satellite green
  const portal = testHole({ portal: { c: plain.end, r: 14, water: 15, exit: [1, 551] } });
  const pt = fly(portal, {}, { club: '8i', p: GC.METER.PURE });
  assert.ok(pt.events.includes('portal')); assert.deepEqual(pt.end, [1, 551]); assert.equal(GC.puttsFor(portal, pt.end), 1);
});

test('golf: on the green — gold ring one putt, pale ring two, anywhere else three', () => {
  const h = testHole();
  assert.equal(GC.puttsFor(h, [0, 552]), 1);
  assert.equal(GC.puttsFor(h, [0, 556]), 2);
  assert.equal(GC.puttsFor(h, [0, 560]), 3);
});

function golfRoom(n = 1, settings = {}) {
  const room = fakeRoom(n, 8);
  room.settings = { holes: 3, course: 'daily', ...settings };
  return room;
}
const golfPlay = (g, m, maxTicks = 200000) => { // everyone plays the expected best shot until the round is over
  let i = 0;
  while (g.phase === 'play' && i++ < maxTicks) {
    for (const mm of m) {
      const p = g.players.get(mm.id);
      if (!p) continue;
      if (p.holeDone) g.message(mm, { a: 'next' });
      else if (!p.done && !p.pending && g.clock >= p.busyUntil) { const s = GC.planShot(g.course.holes[p.hole], p.ball, g.clock); g.message(mm, { a: 'shot', ...s }); }
    }
    g.tick(0.05);
  }
};

test('golf: solo round — shots count, the hole ends on the green with ring putts, the round ends with a card', () => {
  const room = golfRoom(1);
  const g = golf.create(room, { today: () => '2026-11-02' });
  g.message(room.members[0], { a: 'start' });
  assert.equal(g.phase, 'play');
  assert.equal(g.course.holes.length, 3);
  assert.equal(g.course.seed, 'daily-2026-11-02-3');
  const p = g.players.get(1);
  g.message(room.members[0], { a: 'shot', aim: 0, club: 'XX', p: 1 }); // not a club
  assert.equal(p.pending, null);
  g.message(room.members[0], { a: 'shot', aim: 0.02, club: '6i', p: 0.9 });
  assert.ok(p.pending, 'shot in the air');
  g.message(room.members[0], { a: 'shot', aim: 0.02, club: '6i', p: 0.9 }); // can't hit while it's moving
  assert.equal(p.shotN, 1);
  const v = g.view(room.members[0]);
  assert.ok(v.me.busy && v.me.shot.frames.length > 5, 'the flight is sent to the phone');
  golfPlay(g, room.members);
  assert.equal(g.phase, 'over');
  assert.equal(g.ranking[0].card.length, 3);
  assert.ok(g.ranking[0].card.every((s) => s >= 1 && s <= 9));
  assert.equal(g.ranking[0].total, g.ranking[0].card.reduce((a, b) => a + b, 0));
});

test('golf: you pick up after par + 3 without finishing, and score par + 4', () => {
  const room = golfRoom(1);
  const g = golf.create(room, { today: () => '2026-11-02' });
  g.message(room.members[0], { a: 'start' });
  const p = g.players.get(1), h = g.course.holes[0];
  for (let i = 0; i < 30 && !p.holeDone; i++) {
    g.message(room.members[0], { a: 'shot', aim: Math.PI, club: 'PW', p: 0.06 }); // tiny shots backwards
    for (let k = 0; k < 400 && p.pending; k++) g.tick(0.05);
  }
  assert.ok(p.holeDone);
  assert.equal(p.holeDone.how, 'pickup');
  assert.equal(p.card[0], h.par + 4);
});

test('golf: multiplayer — same course, own pace, others visible on your hole, computer golfers, host can end it', () => {
  const room = golfRoom(3);
  room.members[2].bot = true;
  const g = golf.create(room, { today: () => '2026-11-02' });
  g.message(room.members[1], { a: 'start' }); // not the host
  assert.equal(g.phase, 'lobby');
  g.message(room.members[0], { a: 'start' });
  // player 1 hits; player 2 (same hole) sees the shot
  g.message(room.members[0], { a: 'shot', aim: 0.01, club: '8i', p: 0.9 });
  const v2 = g.view(room.members[1]);
  assert.ok(v2.players.find((x) => x.id === 1).shot, 'the other phone gets the flight');
  // the computer golfer plays on its own
  for (let i = 0; i < 2000; i++) g.tick(0.05);
  assert.ok(g.players.get(3).card.length >= 1 || g.players.get(3).strokes > 0, 'the computer golfer is playing');
  // a late arrival starts at hole 1
  room.members.push({ id: 9, name: 'Late', seat: 3 }); room.seats[3] = room.members[3];
  g.seatsChanged();
  assert.equal(g.players.get(9).hole, 0);
  g.message(room.members[1], { a: 'end' }); // only the host
  assert.equal(g.phase, 'play');
  g.message(room.members[0], { a: 'end' });
  assert.equal(g.phase, 'over');
  assert.equal(g.ranking.length, 4);
});

test('golf: settings — Wild Three or 9 holes; today\'s course is the same in every room that day; venues', () => {
  const mk = (s) => { const r = golfRoom(1, s); const g = golf.create(r, { today: () => '2026-11-02' }); g.message(r.members[0], { a: 'start' }); return g; };
  assert.equal(mk({ holes: 9 }).course.holes.length, 9);
  assert.deepEqual(mk({ holes: 9 }).course.holes.map((h) => h.len), mk({ holes: 9 }).course.holes.map((h) => h.len), 'today\'s course, two rooms');
  assert.equal(mk({ course: 'volcanic' }).course.venue, 'volcanic');
  assert.notDeepEqual(mk({ course: 'random' }).course.holes[0].line, mk({ course: 'random' }).course.holes[0].line);
  assert.deepEqual(golf.meta.settings.course.options.map((o) => o.v), ['daily', 'random', 'pine', 'coastal', 'highland', 'volcanic', 'spooky']);
});

// ---------------- Khamsa (cards, chips, five in a row) ----------------
const khamsa = require('../games/khamsa');
const KM = khamsa._test;
const WILD = 10, REMOVE = 23; // J♥ and J♠

// n people (the ones listed in `bots` are computers), started unless lobby is set
function khamsaRoom(n, { settings = {}, bots = [], seed = 5, lobby = false, delay = 0 } = {}) {
  const room = fakeRoom(n, khamsa.meta.max);
  room.members.forEach((m, i) => { if (bots.includes(i)) { m.bot = true; m.name = '🤖 ' + m.name; } });
  room.settings = { teams: 'auto', goal: 'auto', ...settings };
  const g = khamsa.create(room, { rng: seeded(seed), botDelay: delay });
  g.seatsChanged();
  if (!lobby) g.message(room.members[0], { a: 'start' });
  return { room, g, m: room.members, on: (seat) => { while (g.cur !== seat) g.turn++; g.beginTurn(); return g.players[seat]; } };
}
const kmPut = (g, team, cells) => cells.forEach((c) => { g.chips[c] = team; });
// put a chip on an exact square, by handing the player whose turn it is the card for it
function kmPlay(g, seat, cell) { g.players[seat].hand[0] = g.board[cell]; return g.act(seat, { a: 'play', card: g.board[cell], cell }); }

test('khamsa: two real decks; every card but the Jacks is on the board twice, well apart, in order or shuffled', () => {
  const check = (b) => {
    const at = new Map();
    b.forEach((card, c) => { if (card >= 0) at.set(card, [...(at.get(card) || []), c]); });
    assert.equal(at.size, 48);
    for (const [card, cells] of at) { assert.ok(!KM.isJack(card)); assert.equal(cells.length, 2, KM.cardName(card)); assert.ok(KM.farApart(...cells), KM.cardName(card)); }
    assert.deepEqual(b.flatMap((card, c) => (card === KM.FREE ? [c] : [])), [0, 9, 90, 99]);
  };
  const names = (cells) => cells.map((c) => KM.cardName(c).replace('\ufe0e', '')).join(' ');
  const order = KM.orderedBoard();
  check(order);
  assert.equal(names(order.slice(1, 9)), 'A♥ 2♥ 3♥ 4♥ 5♥ 6♥ 7♥ 8♥');
  assert.equal(names(order.slice(10, 16)), '9♥ 10♥ Q♥ K♥ A♠ 2♠', 'no Jacks, then the next suit');
  assert.deepEqual(order.slice(50, 90), order.filter((c) => c >= 0).slice(48, 88), 'the bottom half starts again');
  const seen = new Set();
  for (let s = 1; s <= 400; s++) { const b = KM.shuffledBoard(seeded(s * 31)); check(b); seen.add(b.join()); }
  assert.equal(seen.size, 400, 'a new shuffle every game');
  const deck = KM.fullDeck();
  assert.equal(deck.length, 104);
  for (let k = 0; k < 52; k++) assert.equal(deck.filter((x) => x === k).length, 2);
  assert.equal(names(deck.filter(KM.isWild)), 'J♥ J♦ J♥ J♦', 'red Jacks are wild');
  assert.equal(names(deck.filter(KM.isRemover)), 'J♠ J♣ J♠ J♣', 'black Jacks remove a chip');
  assert.equal(KM.FIVES.length, 192);
  // the host's choice is what you get
  assert.deepEqual(khamsaRoom(2).g.board, order);
  assert.notDeepEqual(khamsaRoom(2, { settings: { board: 'mixed' } }).g.board, order);
});

test('khamsa: a card goes on its own empty squares only, the new card takes its place, then it\'s the other team\'s turn', () => {
  const { g, on, m, room } = khamsaRoom(2);
  const p = on(0);
  assert.equal(p.hand.length, 7);
  const card = p.hand[2] = 14, [a, b] = g.squares[14];
  g.message(m[1], { a: 'play', card: g.players[1].hand[0], cell: 5 });
  assert.match(room.toasts.at(-1)[1], /not your turn/);
  assert.match(g.act(0, { a: 'play', card: 47, cell: g.squares[47][0] }) || 'have it', /have/);
  assert.match(g.act(0, { a: 'play', card, cell: (a + 1) % 100 === b ? a + 2 : a + 1 }), /doesn't go there|taken/);
  assert.match(g.act(0, { a: 'play', card, cell: 'x' }), /doesn't go there/);
  const deck = g.deck.length;
  assert.equal(g.act(0, { a: 'play', card, cell: a }), null);
  assert.equal(g.chips[a], p.team);
  assert.equal(p.hand.length, 7);
  assert.equal(p.fresh, 2, 'the new card sits where the old one was');
  assert.equal(g.deck.length, deck - 1);
  assert.equal(g.cur, 1);
  g.players[1].hand[0] = 14;
  assert.match(g.act(1, { a: 'play', card: 14, cell: a }), /taken/);
  assert.equal(g.act(1, { a: 'play', card: 14, cell: b }), null);
});

test('khamsa: a red Jack goes on any empty square; a black Jack removes an enemy chip, but never your own, a safe one or thin air', () => {
  const { g, on } = khamsaRoom(2);
  const p = on(0), foe = 1 - p.team;
  p.hand[0] = WILD;
  kmPut(g, foe, [55]);
  for (const cell of [0, 9, 90, 99, 55]) assert.ok(g.act(0, { a: 'play', card: WILD, cell }), `a red Jack can't go on ${cell}`);
  assert.equal(g.act(0, { a: 'play', card: WILD, cell: 44 }), null);
  assert.equal(g.chips[44], p.team);
  on(0);
  p.hand[0] = REMOVE;
  kmPut(g, foe, [11, 12, 13, 14, 15]);
  g.lines.push({ team: foe, cells: [11, 12, 13, 14, 15] });
  assert.match(g.act(0, { a: 'play', card: REMOVE, cell: 13 }), /safe/);
  assert.match(g.act(0, { a: 'play', card: REMOVE, cell: 44 }), /own team/);
  assert.match(g.act(0, { a: 'play', card: REMOVE, cell: 77 }), /enemy/);
  assert.match(g.act(0, { a: 'play', card: REMOVE, cell: 0 }), /enemy/);
  assert.equal(g.act(0, { a: 'play', card: REMOVE, cell: 55 }), null);
  assert.equal(g.chips[55], KM.FREE);
  assert.equal(g.last.from, foe);
  assert.equal(g.cur, 1, 'removing a chip is your whole turn');
});

test('khamsa: five in a row counts in every direction, and a corner counts for everyone', () => {
  for (const cells of [[41, 42, 43, 44, 45], [15, 25, 35, 45, 55], [22, 33, 44, 55, 66], [27, 36, 45, 54, 63], [0, 1, 2, 3, 4], [90, 81, 72, 63, 54], [99, 98, 97, 96, 95], [9, 19, 29, 39, 49]]) {
    const { g, on } = khamsaRoom(2, { settings: { goal: '1' } });
    const p = on(0), real = cells.filter((c) => !KM.CORNER.has(c));
    kmPut(g, p.team, real.slice(0, -1));
    assert.equal(kmPlay(g, 0, real.at(-1)), null);
    assert.equal(g.phase, 'over', `${cells}`);
    assert.equal(g.winner, p.team);
    assert.deepEqual([...g.lines[0].cells].sort((a, b) => a - b), [...cells].sort((a, b) => a - b));
  }
  // rows don't wrap round the edge of the board
  const { g, on } = khamsaRoom(2, { settings: { goal: '1' } });
  const p = on(0);
  kmPut(g, p.team, [47, 48, 49, 50]);
  kmPlay(g, 0, 51);
  assert.equal(g.lines.length, 0);
});

test('khamsa: a sixth chip isn\'t a second row, nine in a row is two, and crossing lines both count', () => {
  const { g, on } = khamsaRoom(2, { settings: { goal: '3' } });
  const p = on(0);
  kmPut(g, p.team, [31, 32, 33, 34]);
  kmPlay(g, 0, 35);
  assert.equal(g.score(p.team), 1);
  on(0); kmPlay(g, 0, 36);
  assert.equal(g.score(p.team), 1, 'six in a row is still one');
  kmPut(g, p.team, [37, 38]);
  on(0); kmPlay(g, 0, 39);
  assert.equal(g.score(p.team), 2, 'nine in a row is two, sharing one chip');
  assert.equal(g.last.made, 1);
  // one chip that finishes a row and a column at once
  const two = khamsaRoom(2, { settings: { goal: '2' }, seed: 9 }), q = two.on(0);
  kmPut(two.g, q.team, [51, 52, 53, 54, 15, 25, 35, 45]);
  kmPlay(two.g, 0, 55);
  assert.equal(two.g.last.made, 2);
  assert.equal(two.g.phase, 'over');
  // one chip that joins four and four
  const nine = khamsaRoom(2, { settings: { goal: '3' }, seed: 9 }), r = nine.on(0);
  kmPut(nine.g, r.team, [61, 62, 63, 64, 66, 67, 68, 69]);
  kmPlay(nine.g, 0, 65);
  assert.equal(nine.g.score(r.team), 2);
});

test('khamsa: a dead card can be swapped, once a turn, and only when both its squares are covered', () => {
  const { g, on } = khamsaRoom(2);
  const p = on(0);
  p.hand[1] = 20; p.hand[3] = 21;
  kmPut(g, 1 - p.team, [g.squares[20][0]]);
  assert.match(g.act(0, { a: 'swap', card: 20 }), /both/);
  kmPut(g, p.team, [g.squares[20][1], ...g.squares[21]]);
  assert.deepEqual(g.view({ id: 1, seat: 0 }).dead.map((d, i) => (d ? i : -1)).filter((i) => i >= 0 && [1, 3].includes(i)), [1, 3]);
  assert.equal(g.act(0, { a: 'swap', card: 20 }), null);
  assert.equal(g.cur, 0, 'still your turn');
  assert.equal(p.fresh, 1);
  assert.match(g.act(0, { a: 'swap', card: 21 }), /one card a turn/);
});

test('khamsa: teams alternate, players inside a team take turns, and a short-handed team holds more cards', () => {
  const { g } = khamsaRoom(5, { bots: [1, 2, 3, 4] });
  assert.deepEqual(g.roster.map((r) => r.length), [3, 2]);
  const teams = [], who = {};
  for (let k = 0; k < 60; k++) { const s = g.seatAt(k); teams.push(g.players[s].team); who[s] = (who[s] || 0) + 1; }
  for (let k = 1; k < 60; k++) assert.notEqual(teams[k], teams[k - 1]);
  assert.deepEqual(g.roster[0].map((s) => who[s]), [10, 10, 10]);
  assert.deepEqual(g.roster[1].map((s) => who[s]), [15, 15]);
  assert.deepEqual(Object.values(g.players).map((p) => p.hand.length).sort(), [5, 5, 5, 6, 6]);
  assert.deepEqual([[1, 1], [2, 1], [2, 2], [3, 2], [6, 6], [1, 1, 1], [4, 4, 4], [11, 1]].map((s) => KM.handSizes(s)), [[7, 7], [6, 9], [6, 6], [5, 6], [3, 3], [6, 6, 6], [3, 3, 3], [3, 9]]);
});

test('khamsa: lobby teams — pick your own, the host moves anyone, nobody is left with an empty team', () => {
  const teamOf = (g) => Object.fromEntries(g.view(null).pick);
  const { g, m, room } = khamsaRoom(4, { lobby: true, bots: [3] });
  assert.deepEqual(teamOf(g), { 1: 0, 2: 1, 3: 0, 4: 1 });
  g.message(m[1], { a: 'team', team: 0 });
  g.message(m[1], { a: 'team', id: 1, team: 1 }); // a guest can't move someone else
  g.message(m[1], { a: 'team', team: 7 });
  assert.deepEqual(teamOf(g), { 1: 0, 2: 0, 3: 0, 4: 1 });
  g.message(m[0], { a: 'team', id: 4, team: 0 });
  g.message(m[0], { a: 'start' });
  assert.equal(g.phase, 'lobby');
  assert.match(room.toasts.at(-1)[1], /Nobody is on Yellow/);
  g.message(m[1], { a: 'mix' }); // not the host
  assert.deepEqual(g.sizes(2), [4, 0]);
  g.message(m[0], { a: 'mix' });
  assert.deepEqual(g.sizes(2), [2, 2]);
  // one against one: taking the other colour trades places
  const duel = khamsaRoom(2, { lobby: true });
  duel.g.message(duel.m[0], { a: 'team', team: 1 });
  assert.deepEqual(teamOf(duel.g), { 1: 1, 2: 0 });
  // someone leaves: their team isn't left empty
  const left = khamsaRoom(3, { lobby: true, settings: { teams: '2' } });
  left.room.seats[1] = null; left.room.members.splice(1, 1); left.g.seatsChanged();
  assert.deepEqual(left.g.sizes(2), [1, 1]);
});

test('khamsa: two or three teams, and how many rows win, follow the host\'s settings', () => {
  for (const [n, settings, teams, goal] of [[2, {}, 2, 2], [3, {}, 3, 1], [3, { teams: '2' }, 2, 2], [2, { teams: '3' }, 2, 2], [6, { teams: '3' }, 3, 1], [6, { teams: '3', goal: '2' }, 3, 2], [4, { goal: '1' }, 2, 1], [12, {}, 2, 2]]) {
    const { g } = khamsaRoom(n, { settings });
    assert.equal(g.teams, teams, `${n} ${JSON.stringify(settings)}`);
    assert.equal(g.goal, goal);
  }
  // switching a full table to three teams shares everyone out again
  const { g, room } = khamsaRoom(12, { lobby: true });
  room.settings.teams = '3'; g.settingsChanged('teams');
  assert.deepEqual(g.sizes(3), [4, 4, 4]);
});

test('khamsa: last call when nobody has room for five, a black Jack can cancel it, then rows, fours and threes decide', () => {
  // a pattern with both colours in every stretch of four, so nobody can ever get five; only 44 is empty
  const { g, on } = khamsaRoom(2, { seed: 3 });
  const p = on(0), q = g.players[1];
  for (let c = 0; c < 100; c++) if (!KM.CORNER.has(c)) g.chips[c] = ((c % 10) + 2 * Math.floor(c / 10)) % 4 < 2 ? 0 : 1;
  kmPut(g, q.team, [71, 72, 73, 74]); kmPut(g, p.team, [70, 75]); // one chip away from room for player 1
  g.chips[44] = KM.FREE;
  assert.equal(g.hasRoom(), false);
  kmPlay(g, 0, 44);
  assert.equal(g.phase, 'play');
  assert.equal(g.view(null).lastCall, 2, 'one more turn each');
  q.hand[0] = REMOVE;
  assert.equal(g.act(1, { a: 'play', card: REMOVE, cell: 75 }), null);
  assert.equal(g.view(null).lastCall, 0, 'the black Jack opened the board again');
  g.players[0].hand[0] = g.board[75];
  assert.equal(g.act(0, { a: 'play', card: g.board[75], cell: 75 }), null);
  assert.equal(g.view(null).lastCall, 2, 'and closing it brings last call back');
  for (const seat of [1, 0]) { // nobody does anything about it: the game is settled after a turn each
    g.players[seat].hand = new Array(7).fill(WILD); // no empty square, so nothing to play
    assert.equal(g.phase, 'play');
    assert.equal(g.act(seat, { a: 'pass' }), null);
  }
  assert.equal(g.phase, 'over');
  // the deciding order
  const level = khamsaRoom(2, { seed: 4 }).g;
  level.settle(); assert.deepEqual([level.winner, level.how], [-1, 'draw']);
  const threes = khamsaRoom(2, { seed: 4 }).g; kmPut(threes, 1, [33, 34, 35]); threes.settle(); assert.deepEqual([threes.winner, threes.how], [1, 'threes']);
  const fours = khamsaRoom(2, { seed: 4 }).g; kmPut(fours, 1, [33, 34, 35, 53, 54, 55]); kmPut(fours, 0, [71, 72, 73, 74]); fours.settle(); assert.deepEqual([fours.winner, fours.how], [0, 'fours']);
  assert.deepEqual(fours.view(null).proof, [[71, 72, 73, 74]], 'the board shows what decided it');
  const most = khamsaRoom(2, { seed: 4 }).g; most.lines.push({ team: 1, cells: [11, 12, 13, 14, 15] }); kmPut(most, 0, [71, 72, 73, 74]); most.settle(); assert.deepEqual([most.winner, most.how], [1, 'rows']);
});

test('khamsa: with no legal move you pass, and only then', () => {
  const { g, on } = khamsaRoom(2);
  const p = on(0);
  assert.match(g.act(0, { a: 'pass' }), /still have a move/);
  p.hand = new Array(7).fill(REMOVE); // nobody has a chip down yet
  assert.ok(g.view({ id: 1, seat: 0 }).stuck);
  assert.equal(g.act(0, { a: 'pass' }), null);
  assert.equal(g.cur, 1);
  g.players[1].hand = new Array(7).fill(REMOVE);
  assert.equal(g.act(1, { a: 'pass' }), null);
  assert.equal(g.phase, 'over', 'everyone passed in a row: settle it');
});

test('khamsa: computer players finish every kind of game without an illegal move or a lost card', () => {
  for (const [n, settings] of [[2, {}], [2, { board: 'mixed' }], [3, {}], [3, { teams: '2' }], [4, { goal: '3' }], [5, {}], [6, { teams: '3' }], [7, {}], [8, {}], [9, { teams: '3' }], [11, {}], [12, {}], [12, { teams: '3', goal: '3' }]]) {
    for (let k = 0; k < 6; k++) {
      const { g } = khamsaRoom(n, { settings, seed: 700 + k * 11 + n, bots: [...Array(n).keys()] });
      for (let i = 0; g.phase === 'play'; i++) {
        assert.ok(i < 2500, `${n} players ${JSON.stringify(settings)}: never ended`);
        assert.equal(g.act(g.cur, g.think(g.cur)), null);
        const hands = Object.values(g.players).flatMap((p) => p.hand);
        assert.ok(hands.every(Number.isInteger));
        assert.equal(hands.length + g.deck.length + g.discard.length, 104);
      }
      for (const l of g.lines) assert.ok(l.cells.every((c) => KM.CORNER.has(c) || g.chips[c] === l.team), 'a finished row stays whole');
    }
  }
});

test('khamsa: the computer takes over when someone leaves, gives the seat back, and the host can hurry a sleeper along', () => {
  const { g, room, m, on } = khamsaRoom(3, { settings: { teams: '2' }, delay: 0.5 });
  on(1);
  const hand = g.players[1].hand, before = g.turn;
  room.seats[1] = null; room.members = m.filter((x) => x.id !== 2);
  g.seatsChanged();
  assert.match(g.view(m[0]).players.find((p) => p.seat === 1).name, /P2 \(AI\)/);
  run(g, 1.5);
  assert.ok(g.turn > before, 'the computer played their turn');
  const back = { id: 77, name: 'P2 again', seat: 1 };
  room.seats[1] = back; room.members.push(back);
  g.seatsChanged();
  assert.deepEqual(g.view(back).hand, hand, 'same cards as before');
  on(1); run(g, 5);
  assert.equal(g.cur, 1, 'waits for a person');
  g.message(m[0], { a: 'nudge' });
  assert.equal(g.cur, 1, 'not that fast');
  run(g, KM.IDLE);
  assert.ok(g.view(m[0]).idle);
  g.message(back, { a: 'nudge' });
  assert.equal(g.cur, 1, 'only the host can');
  g.message(m[0], { a: 'nudge' });
  assert.notEqual(g.cur, 1);
  g.finish(g.players[1].team, 'goal');
  room.seats[1] = null; g.seatsChanged();
  assert.equal(g.view(m[0]).players.find((p) => p.seat === 1).name, 'P2 again', 'the results keep their name');
  g.message(m[0], { a: 'start' });
  room.seats.fill(null); room.members = [];
  g.seatsChanged();
  assert.equal(g.phase, 'lobby', 'everyone left');
});

test('khamsa: you only ever see your own hand', () => {
  const { g, m } = khamsaRoom(4);
  const tv = { id: 50, seat: -1, watchOnly: true }, late = { id: 51, name: 'Late', seat: 8 };
  for (const who of [tv, late, null]) { const v = g.view(who); assert.equal(v.hand, undefined); assert.equal(v.dead, undefined); }
  const v = g.view(m[2]);
  assert.deepEqual(v.hand, g.players[2].hand);
  assert.equal(typeof v.deck, 'number', 'the deck is just a count');
  assert.ok(v.players.every((p) => !('hand' in p)));
  assert.ok(!('discard' in v));
});

// ---------------- People whose phone is locked or in another app ----------------
// what the server does to a member: off(m) as time passes, back(m) when the game is on their screen again
const away = require('../games/away');
const off = (m, secs = 0.02, lost = true) => { m.away = lost; m.awayFor = secs; };
const back = (m) => { m.away = false; m.awayFor = 0; m.covered = false; };
const pass = (g, people, secs, dt = 0.1) => { for (let t = 0; t < secs - 1e-9; t += dt) { for (const m of people) m.awayFor += dt; g.tick(dt); } };

test('away: a round waits ten seconds for someone who has gone, then goes on without them', () => {
  const g = {}, here = { id: 1 }, gone = { id: 2, away: true, awayFor: 0.1 };
  const secsToGo = (missing) => { let t = 0; while (!away.moveOn(g, missing, 0.5)) { t += 0.5; for (const m of missing) if (m.awayFor) m.awayFor += 0.5; if (t > 60) return Infinity; } return t; };
  assert.equal(secsToGo([]), 0);
  assert.equal(secsToGo([here]), Infinity, 'nobody is hurried while they are here');
  assert.equal(secsToGo([here, gone]), Infinity);
  assert.ok(secsToGo([{ id: 3, away: true, awayFor: 0.1 }]) >= 9);
  const slept = { id: 3, away: true, awayFor: 200 }; // e.g. a phone that fell asleep while everyone watched the scores on the TV
  const first = secsToGo([slept]); assert.ok(first >= 9 && first <= 10.5, 'still gets a fair chance to wake up');
  assert.equal(secsToGo([slept]), 0, 'but someone who missed one is not waited for again and again');
  back(slept); slept.awayFor = 3; assert.ok(secsToGo([slept]) >= 9, 'until they have been back');
});

test('away: khamsa waits 30 seconds into an away player\'s turn, then the computer plays it; back means back', () => {
  const { g, m, on } = khamsaRoom(3, { delay: 0.5 });
  const sara = m[1];
  on(0); off(sara);
  pass(g, [sara], 90); // her phone has been asleep for ages, but it isn't her turn
  assert.equal(g.cur, 0, 'the player who is here may think as long as they like');
  on(1); const cards = g.players[1].hand.slice();
  pass(g, [sara], 29);
  assert.equal(g.cur, 1, 'she gets her full 30 seconds to wake the phone');
  assert.equal(g.idle, false, 'no "Play for them" button as well');
  pass(g, [sara], 3);
  assert.notEqual(g.cur, 1, 'then the computer plays');
  assert.notDeepEqual(g.players[1].hand, cards);
  assert.equal(g.players[1].ctrl, `human:${sara.id}`, 'and it is still her seat');
  assert.equal(g.nameOf(1), 'P2');
  on(1); pass(g, [sara], 9); assert.equal(g.cur, 1);
  pass(g, [sara], 3); assert.notEqual(g.cur, 1, 'her next turns are quicker while she stays away');
  on(1); pass(g, [sara], 5); back(sara);
  run(g, 60, 0.1);
  assert.equal(g.cur, 1, 'back in time: her turn is hers');
  assert.equal(g.idle, true);
  off(sara); pass(g, [sara], 25); assert.equal(g.cur, 1, 'and a new absence starts from the full 30 seconds');
});

test('away: the computer never plays on when nobody is there to wait for it', () => {
  const { g, m, on } = khamsaRoom(3, { bots: [1, 2], delay: 0.2 });
  on(0); off(m[0]);
  pass(g, [m[0]], 200);
  assert.equal(g.cur, 0, 'alone against computers: your turn keeps');
  const two = khamsaRoom(2, { delay: 0.2 });
  two.on(0); off(two.m[0]); off(two.m[1]);
  pass(two.g, two.m, 200);
  assert.equal(two.g.cur, 0);
});

test('away: risk hands an away player\'s turn to the computer after 30 seconds, and says so once', () => {
  const room = fakeRoom(3, 6);
  const g = risk.create(room, { rng: seeded(8), botDelay: 0.05 });
  g.message(room.members[0], { a: 'start' });
  const seat = g.cur, m = room.seats[seat], turn = g.turnNo;
  off(m); pass(g, [m], 29.5);
  assert.equal(g.turnNo, turn); assert.equal(g.phase, 'reinforce');
  pass(g, [m], 60, 0.05);
  assert.ok(g.turnNo > turn, 'the turn got finished');
  assert.equal(g.log.filter((l) => /is away, so the computer plays/.test(l.text)).length, 1);
  assert.equal(g.isAI(seat), false);
  assert.ok(!/AI/.test(g.nameOf(seat)));
  // the next player is here, and is left alone
  const cur = g.cur, t2 = g.turnNo; pass(g, [m], 120);
  assert.equal(g.cur, cur); assert.equal(g.turnNo, t2);
});

test('away: risk in the middle of your own turn: a glance at another app does not cost you the rest of it', () => {
  const room = fakeRoom(2, 6);
  const g = risk.create(room, { rng: seeded(3), botDelay: 0.05 });
  g.message(room.members[0], { a: 'start' });
  const m = room.seats[g.cur], turn = g.turnNo;
  run(g, 100, 0.1);                       // thinking for a long time
  off(m); pass(g, [m], 20); back(m);      // 20 seconds away
  assert.equal(g.turnNo, turn); assert.equal(g.phase, 'reinforce');
});

test('away: kithba goes on without someone who has gone, keeps their score, and takes their answer if they make it back', () => {
  const room = fakeRoom(3, 8);
  const g = kithba.create(room, { rng: seeded(4), speed: 1 });
  g.start(); g.scores.set(3, 700);
  while (g.phase !== 'lie') g.tick(0.1);
  const [a, b, c] = room.members;
  g.message(a, { a: 'lie', text: 'one lie' }); off(c);
  pass(g, [c], 15); assert.equal(g.phase, 'lie', 'P2 is here and still writing');
  g.message(b, { a: 'lie', text: 'two lie' });
  pass(g, [c], 8); assert.equal(g.phase, 'lie', 'P3 has ten seconds to wake her phone up');
  pass(g, [c], 3); assert.equal(g.phase, 'pick', 'then the round goes on');
  assert.equal(g.stuck(), false);
  g.message(a, { a: 'pick', opt: g.cur.options.find((o) => o.truth).id }); g.message(b, { a: 'pick', opt: g.cur.options.find((o) => o.truth).id });
  back(c); g.tick(0.1); assert.equal(g.phase, 'pick', 'but she is back now, so the round waits for her');
  g.message(c, { a: 'pick', opt: g.cur.options.find((o) => o.truth).id });
  g.tick(0.1); assert.equal(g.phase, 'reveal');
  assert.ok(g.scores.get(3) > 700);
});

test('away: with only two in kithba the clock stops for the one who is away, but never interrupts the one who is writing', () => {
  const room = fakeRoom(2, 8);
  const g = kithba.create(room, { rng: seeded(4), speed: 1 });
  g.start(); while (g.phase !== 'lie') g.tick(0.1);
  const [a, b] = room.members;
  off(b, 40); assert.equal(g.stuck(), false, 'P1 is still writing');
  g.message(a, { a: 'lie', text: 'one lie' });
  assert.equal(g.stuck(), true);
  g.timer = 1; back(b); assert.equal(g.stuck(), false);
  g.resumed(); assert.ok(g.timer >= 20, 'and gets a fair amount of time on returning');
  g.message(b, { a: 'lie', text: 'two lie' }); off(b, 40);
  assert.equal(g.stuck(), false, 'already answered: a sleeping phone holds nothing up');
});

test('away: nukta goes on with three or more, stops below that, and computer players count', () => {
  const start = (n, bots = 0) => {
    const room = fakeRoom(n, 8); room.members.slice(n - bots).forEach((m) => { m.bot = true; });
    const g = nukta.create(room, { rng: seeded(6), speed: 1, botDelay: 0 });
    g.message(room.members[0], { a: 'start' }); while (g.phase !== 'write') g.tick(0.1);
    return { room, g, answer: (m) => g.tasksOf(m.id).forEach((t) => g.message(m, { a: 'answer', mi: t.mi, text: `joke ${m.id} ${t.mi}` })) };
  };
  const four = start(4), gone = four.room.members[3];
  four.room.members.slice(0, 3).forEach(four.answer); off(gone);
  assert.equal(four.g.stuck(), false);
  pass(four.g, [gone], 8); assert.equal(four.g.phase, 'write');
  pass(four.g, [gone], 4); assert.notEqual(four.g.phase, 'write');
  const three = start(3); three.room.members.slice(0, 2).forEach(three.answer);
  assert.equal(three.g.stuck(), false); off(three.room.members[2], 50); assert.equal(three.g.stuck(), true);
  const mixed = start(4, 2), m = mixed.room.members; mixed.answer(m[0]); mixed.g.tick(0.1); off(m[1], 50); // two people, two computers
  assert.equal(mixed.g.stuck(), false, 'one person and two computers can play on');
});

test('away: quick draw leaves out whoever lost their connection, and keeps their score', () => {
  const room = fakeRoom(3, 8);
  const g = quickdraw.create(room, { rng: seeded(2) });
  g.message(room.members[0], { a: 'start' }); g.scores.set(2, 3);
  off(room.members[1]);
  while (g.phase !== 'go') g.tick(0.05);
  g.message(room.members[0], { a: 'tap', ms: 300 }); g.message(room.members[2], { a: 'tap', ms: 400 });
  g.tick(0.05); assert.equal(g.phase, 'result', 'the round does not wait for the missing tap');
  while (g.phase === 'result') g.tick(0.1);
  assert.deepEqual([...g.inPlay], [1, 3]);
  assert.equal(g.stuck(), false); assert.equal(g.scores.get(2), 3);
  off(room.members[2]); assert.equal(g.stuck(), true, 'one player left is not a duel');
  back(room.members[1]); while (g.phase !== 'result') g.tick(0.1); while (g.phase === 'result') g.tick(0.1);
  assert.ok(g.inPlay.has(2)); assert.equal(g.scores.get(2), 3);
});

test('away: the two-player games stand still only when it is the away player\'s move', () => {
  const c4 = fakeRoom(2, 2), g = connect4.create(c4, {}); g.seatsChanged();
  const other = 1 - g.turn, cur = g.turn;
  off(c4.members[other], 60); assert.equal(g.stuck(), false, 'you can finish your own move');
  g.message(c4.members[cur], { a: 'drop', col: 3 }); assert.equal(g.stuck(), true);
  back(c4.members[other]); assert.equal(g.stuck(), false);
  const bs = fakeRoom(2, 2), b = battleship.create(bs, { rng: seeded(9) }); b.seatsChanged();
  off(bs.members[1], 60); assert.equal(b.stuck(), false, 'place your ships in peace');
  b.message(bs.members[0], { a: 'ready' }); assert.equal(b.stuck(), true);
  back(bs.members[1]); b.message(bs.members[1], { a: 'ready' }); assert.equal(b.phase, 'battle');
  off(bs.members[b.turn], 5); assert.equal(b.stuck(), true); back(bs.members[b.turn]); off(bs.members[1 - b.turn], 5); assert.equal(b.stuck(), false);
  const ch = fakeRoom(2, 2), c = cornhole.create(ch, { sync: true }); c.seatsChanged();
  off(ch.members[c.turn], 5); assert.equal(c.stuck(), true); c.phase = 'flying'; assert.equal(c.stuck(), false, 'a bag in the air still lands');
  const pg = fakeRoom(2, 2), p = require('../games/pong').create(pg, {}); p.seatsChanged();
  assert.equal(p.stuck(), false); off(pg.members[1], 0.1, false); assert.equal(p.stuck(), true, 'table tennis needs both, all the time');
});

// ---------------- Shilla (one crew, a rope, and who has the better hand) ----------------
const shilla = require('../games/shilla');
const SH = shilla._test;
const hands = require('../games/card-hands');
// 'K♠' style names, so a test says what it means: h(eart) s(pade) d(iamond) c(lub)
const C = (...names) => names.map((n) => (n === 'J*' ? hands.JACK : 'hsdc'.indexOf(n.slice(-1)) * 13 + hands.RANKS.indexOf(n.slice(0, -1))));

test('shilla: the ranking of hands is right for every one of the 2,598,960 fives, and for more cards', () => {
  const n = new Array(9).fill(0), levels = new Set();
  for (let a = 0; a < 48; a++) for (let b = a + 1; b < 49; b++) for (let c = b + 1; c < 50; c++) for (let d = c + 1; d < 51; d++) for (let e = d + 1; e < 52; e++) { const v = hands.value([a, b, c, d, e]); n[hands.kindOf(v)]++; levels.add(v); }
  assert.deepEqual(n, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]); assert.equal(levels.size, 7462);
  const name = (...x) => hands.best(C(...x)).name;
  assert.equal(name('Kh', '7s'), 'King high'); assert.equal(name('7h', '7s'), 'Pair of 7s');
  assert.equal(name('Ah', '2s', '3d', '4c', '5h', 'Kd', 'Ks'), 'Straight up to the 5'); assert.equal(name('10h', 'Jh', 'Qh', 'Kh', 'Ah', 'As', 'Ad'), 'Royal flush');
  assert.equal(name('Kh', 'Ks', 'Kd', '4c', '4h', 'Ad', '2s'), 'Full house: Kings and 4s'); assert.equal(name('9h', '9s', 'Kd', 'Kc', 'Qh', 'Qd', '2s'), 'Two pairs: Kings and Queens');
  const better = (a, b) => assert.ok(hands.value(C(...a)) > hands.value(C(...b)), `${a} beats ${b}`), level = (a, b) => assert.equal(hands.value(C(...a)), hands.value(C(...b)));
  better(['2h', '5h', '7h', '9h', 'Jh'], ['10h', 'Js', 'Qd', 'Kc', 'Ah']); better(['8h', '8s', 'Ad', '3c', '2h'], ['8d', '8c', 'Kd', 'Qc', 'Jh']); better(['6h', '7s', '8d', '9c', '10h'], ['Ah', '2s', '3d', '4c', '5h']);
  level(['Ah', 'Ks', '9d', '9c', '4h', '3d', '2s'], ['Ad', 'Kc', '9d', '9c', '4h', '2h', '3s']); // only the best five count
  assert.equal(name('Jh', 'J*', '4d', '5c', '9s'), 'Pair of Jacks'); assert.notEqual(hands.best(C('2h', '3h', '4h', '9h', 'J*')).kind, 5); // the spare Jack has no suit
  assert.deepEqual(hands.best(C('Jh', 'Js', 'Jd', 'Jc', 'J*', '9h', '7h')).five.length, 5);
});

// n divers (the ones in `bots` are computers), in the first round of the first dive unless lobby is set
function shillaRoom(n, { level = 'easy', bots = [], seed = 5, lobby = false, pace = 0 } = {}) {
  const room = fakeRoom(n, shilla.meta.max);
  room.members.forEach((m, i) => { m.awayFor = 0; if (bots.includes(i)) { m.bot = true; m.name = '🤖 ' + m.name; } });
  room.settings = { level };
  const g = shilla.create(room, { rng: seeded(seed), pace });
  g.seatsChanged();
  if (!lobby) g.message(room.members[0], { a: 'start' });
  const go = (i, a, more = {}) => g.message(room.members[i], { a, ...more });
  return { room, g, m: room.members, go, p: (i) => g.players[i] };
}
// give everybody exact cards, and put exact ones on the table
function shillaDeal(g, table, ...own) { g.table = C(...table); own.forEach((x, i) => { g.players[i].cards = C(...x); }); g.board = g.table.slice(0, g.board.length); g.weigh(); }
const shillaPlaces = (go, list) => list.forEach((place, i) => place && go(i, 'take', { place }));
const shillaRound = (go, list) => { shillaPlaces(go, list); list.forEach((_, i) => go(i, 'ok')); };
const shillaShow = (g) => { for (let k = 0; k < 40 && g.phase === 'show'; k++) g.tick(1 / 60); };
const lastToast = (room) => (room.toasts.at(-1) || [])[1];

test('shilla: four rounds of taking places, from the boat or from each other, and everyone has to be happy', () => {
  const { g, go, p, room } = shillaRoom(3);
  assert.equal(g.phase, 'round'); assert.deepEqual([g.round, g.board.length, p(0).cards.length], [0, 0, 2]);
  assert.equal(new Set([...g.table, ...g.list().flatMap((x) => x.cards), ...g.deck]).size, 52);
  go(0, 'take', { place: 2 }); go(1, 'take', { place: 2 });
  assert.deepEqual([p(0).places[0], p(1).places[0]], [0, 2], 'taken from the first, who has to pick again');
  go(0, 'ok'); assert.equal(p(0).ok, false, 'not before everybody has a place');
  for (const place of [0, 4, -1, 1.5, 'x', undefined]) go(0, 'take', { place });
  assert.equal(p(0).places[0], 0); assert.match(lastToast(room), /no such place/);
  go(0, 'take', { place: 3 }); go(0, 'take', { place: 3, back: true }); assert.equal(p(0).places[0], 0, 'tapping your own place steps back');
  go(0, 'take', { place: 3 }); go(2, 'take', { place: 1 }); go(0, 'ok'); go(1, 'ok'); assert.equal(g.round, 0);
  go(2, 'take', { place: 3 }); assert.deepEqual(g.list().map((x) => x.ok), [false, false, false], 'any change and everyone is asked again');
  go(0, 'take', { place: 1 }); for (const i of [0, 1]) go(i, 'ok'); assert.equal(g.round, 0); go(2, 'ok');
  assert.deepEqual([g.round, g.board.length], [1, 3]); assert.deepEqual(p(0).places, [1, 0, 0, 0]);
  shillaRound(go, [1, 2, 3]); assert.deepEqual([g.round, g.board.length], [2, 4]);
  shillaRound(go, [1, 2, 3]); assert.deepEqual([g.round, g.board.length], [3, 5]);
  shillaRound(go, [1, 2, 3]); assert.equal(g.phase, 'show'); go(0, 'take', { place: 2 }); assert.equal(p(0).places[3], 1, 'too late now');
});

test('shilla: right order finds a pearl, wrong order meets a shark, exact ties may go either way; three of either ends it', () => {
  const { g, go } = shillaRoom(4);
  const play = (table, own, places) => { shillaDeal(g, table, ...own); for (let r = 0; r < 4; r++) shillaRound(go, places); assert.equal(g.phase, 'show'); shillaShow(g); };
  const T = ['2h', '7s', '9d', 'Jc', '4h'];
  play(T, [['Ah', 'As'], ['3c', '5d'], ['9h', '9s'], ['Jh', '2c']], [2, 1, 4, 3]); // 5... Jack high? pair of Aces < two pairs < three 9s
  assert.deepEqual([g.phase, g.pearls, g.sharks, g.trouble], ['result', 1, 0, null]);
  for (let i = 0; i < 4; i++) go(i, 'ok'); assert.equal(g.dive, 2); assert.equal(g.phase, 'round'); assert.deepEqual(g.players[0].places, [0, 0, 0, 0]);
  play(T, [['Ah', 'As'], ['3c', '5d'], ['9h', '9s'], ['Jh', '2c']], [3, 1, 4, 2]); // the Aces are deeper than two pairs
  assert.deepEqual([g.pearls, g.sharks], [1, 1]); assert.deepEqual(g.trouble, { high: 3, low: 0 });
  for (let i = 0; i < 4; i++) go(i, 'ok');
  const board = ['Ah', 'Ks', 'Qd', 'Jc', '10h']; // the table makes everybody's hand
  play(board, [['2h', '3s'], ['4c', '5d'], ['9h', '9s'], ['8h', '2c']], [4, 2, 1, 3]); assert.equal(g.pearls, 2);
  for (let i = 0; i < 4; i++) go(i, 'ok');
  play(board, [['2h', '3s'], ['4c', '5d'], ['9h', '9s'], ['Ac', 'As']], [4, 2, 1, 3]); assert.equal(g.phase, 'over'); assert.equal(g.pearls, 3);
  const v = g.view(null); assert.equal(v.won, true); assert.equal(v.good, true); assert.equal(v.hand, undefined);
  go(1, 'start'); assert.equal(g.phase, 'over'); go(0, 'start'); assert.deepEqual([g.phase, g.pearls, g.dive], ['round', 0, 1]);
  for (let k = 0; k < 3; k++) { play(T, [['Ah', 'As'], ['3c', '5d'], ['9h', '9s'], ['Jh', '2c']], [1, 2, 3, 4]); if (g.phase === 'result') for (let i = 0; i < 4; i++) go(i, 'ok'); }
  assert.deepEqual([g.phase, g.sharks, g.view(null).won], ['over', 3, false]);
});

test('shilla: taps that come twice or too late, as they do online, do no harm', () => {
  const { g, go, p, room, m } = shillaRoom(3); go(0, 'take', { place: 2, round: 0 }); const n = g.n; go(0, 'take', { place: 2, round: 0 }); assert.equal(p(0).places[0], 2, 'an impatient second tap keeps the place'); assert.equal(g.n, n);
  go(1, 'take', { place: 2, round: 0 }); go(0, 'take', { place: 2, round: 0, back: true }); assert.deepEqual([p(0).places[0], p(1).places[0]], [0, 2], 'stepping back from a place somebody has just taken'); go(0, 'take', { place: 1 }); go(2, 'take', { place: 3 });
  const seen = g.view(m[0]).last.n; go(2, 'take', { place: 1 }); go(0, 'take', { place: 3 }); go(1, 'ok', { n: seen }); assert.equal(p(1).ok, false, 'happy with an order that has changed since'); go(1, 'ok', { n: g.view(m[1]).last.n }); assert.equal(p(1).ok, true);
  go(0, 'ok', { n: g.n }); go(2, 'ok', { n: g.n }); assert.equal(g.round, 1); go(0, 'take', { place: 1, round: 0 }); assert.equal(p(0).places[1], 0, 'meant for the round before'); go(0, 'take', { place: 1, round: 1 }); assert.equal(p(0).places[1], 1);
  go(0, 'drop', { card: p(0).cards[0] }); go(0, 'pass', { card: p(0).cards[0] }); assert.equal(p(0).cards.length, 2); assert.deepEqual(room.toasts, []);
});

test('shilla: twists', () => {
  const set = (twist, n = 3) => { const r = shillaRoom(n, { level: 'normal', seed: 11 }); const deal = r.g.drawTwist; r.g.drawTwist = () => twist; r.g.log = [true]; r.g.dive = 1; r.g.rules = SH.LEVELS.normal; r.g.deal(); r.g.drawTwist = deal; assert.deepEqual(r.g.twists, [twist]); return r; };
  const all = [1, 2, 3];
  let r = set('straight'); assert.deepEqual([r.g.round, r.g.board.length], [1, 3]); assert.deepEqual(r.g.view(r.m[0]).skip, [0]);
  r = set('breath'); shillaRound(r.go, all); shillaRound(r.go, all); assert.deepEqual([r.g.round, r.g.board.length], [3, 5]);
  r = set('fog'); shillaRound(r.go, all); assert.deepEqual(r.g.view(r.m[0]).players[1].places, [0, 0, 0, 0]); assert.deepEqual(r.g.players[1].places, [2, 0, 0, 0]);
  r = set('anchor'); r.go(0, 'take', { place: 1 }); r.go(1, 'take', { place: 1 }); assert.match(lastToast(r.room), /can't be moved/); r.go(0, 'take', { place: 2 }); assert.match(lastToast(r.room), /final/); assert.equal(r.p(0).places[0], 1); assert.deepEqual(r.g.view(r.m[0]).fixed, [1]);
  for (let k = 0; k < 3; k++) shillaRound(r.go, k ? all : [0, 2, 3]); r.go(0, 'take', { place: 1 }); r.go(1, 'take', { place: 1 }); assert.equal(r.p(1).places[3], 1, 'not in the last round');
  r = set('knot'); r.go(0, 'take', { place: 3 }); r.go(1, 'take', { place: 3 }); assert.equal(r.p(0).places[0], 3);
  for (const [twist, table, who] of [['waves', ['Kh', '2s', '3d', '4c', '5c'], 0], ['waves', ['9h', '2s', '3d', 'Kc', 'Qc'], -1], ['calm', ['9h', '2s', '3d', 'Kc', 'Qc'], 2], ['calm', ['Kh', '2s', '3d', '4c', '5c'], -1]]) {
    r = set(twist); r.g.table = C(...table); r.g.deck = r.g.deck.filter((c) => !r.g.table.includes(c)); const before = r.g.list().map((x) => x.cards.join()); shillaRound(r.go, all);
    assert.deepEqual(r.g.list().map((x, i) => x.cards.join() !== before[i]), [0, 1, 2].map((i) => i === who), twist); if (who >= 0) assert.equal(r.g.last.seat, who);
  }
  r = set('three'); assert.ok(r.g.list().every((x) => x.cards.length === 3)); assert.equal(r.g.view(r.m[0]).hand.length, 3);
  r = set('air'); assert.equal(r.g.view(r.m[0]).air, SH.AIR); r.go(0, 'take', { place: 3 }); run(r.g, SH.AIR + 0.2, 1 / 20); assert.equal(r.g.round, 1); assert.equal(r.p(0).places[0], 3); assert.deepEqual(r.g.list().map((x) => x.places[0]).sort(), [1, 2, 3]);
  // the guesses
  for (const [twist, right, wrong] of [['card', hands.RANKS.indexOf('Q'), hands.RANKS.indexOf('K')], ['hand', hands.KINDS.indexOf('Pair'), hands.KINDS.indexOf('Two pairs')]]) for (const answer of [right, wrong]) {
    r = set(twist); shillaDeal(r.g, ['2h', '7s', '9d', 'Jc', '4h'], ['3c', '5d'], ['As', '6d'], ['Qh', 'Qs']); r.g.board = []; for (let k = 0; k < 4; k++) shillaRound(r.go, all); shillaShow(r.g);
    assert.equal(r.g.phase, 'guess'); assert.equal(r.g.shown, 2); assert.equal(r.g.view(r.m[0]).players[2].cards, undefined, 'the deepest cards are still hidden');
    r.go(2, 'guess', { v: right }); r.go(0, 'guess', { v: 99 }); r.go(0, 'guess', { v: answer }); r.go(1, 'guess', { v: answer === 3 ? 4 : 3 }); assert.equal(r.g.phase, 'guess', 'they have to agree'); r.go(1, 'guess', { v: answer });
    assert.equal(r.g.phase, 'show'); shillaShow(r.g); assert.equal(r.g.phase, 'result'); assert.deepEqual([r.g.pearls, r.g.guess.right, r.g.trouble], [answer === right ? 1 : 0, answer === right, null], twist);
  }
});

test('shilla: helpers, used once everybody agrees', () => {
  const set = (id, n = 3, bots = []) => { const r = shillaRoom(n, { level: 'normal', seed: 21, bots }); r.g.log = [false]; r.g.helperPile = [id, ...Object.keys(SH.HELPERS).filter((x) => x !== id)]; r.g.deal(); assert.equal(r.g.helper.id, id); return r; };
  const agree = (r) => { r.go(1, 'agree', { yes: true }); assert.equal(r.g.helper.used, false); r.go(2, 'agree', { yes: true }); assert.equal(r.g.helper.used, true); };
  let r = set('whisper'); const [secret] = r.p(0).cards;
  r.go(0, 'use', { card: 51 - 60, to: 1 }); r.go(0, 'use', { card: secret, to: 0 }); assert.equal(r.g.offer, null);
  r.go(0, 'use', { card: secret, to: 1 }); r.go(2, 'agree', { yes: false }); assert.equal(r.g.offer, null, 'someone would rather wait');
  r.go(0, 'use', { card: secret, to: 1 }); assert.ok(!JSON.stringify(r.g.view(r.m[1]).helper).includes(`"card":`)); agree(r);
  assert.deepEqual(r.g.view(r.m[1]).sees, [{ seat: 0, card: secret }]); assert.deepEqual(r.g.view(r.m[2]).sees, []); r.go(0, 'use', { card: secret, to: 2 }); assert.match(lastToast(r.room), /no helper/);
  r = set('shout'); shillaDeal(r.g, ['2h', '7s', '9d', 'Jc', '4h'], ['7c', '7d'], ['As', '6d'], ['Qh', '3s']); r.go(0, 'use'); agree(r); assert.deepEqual(r.g.list().map((x) => x.note), ['Pair', '', '']);
  r = set('pictures'); shillaDeal(r.g, ['2h', '7s', '9d', 'Jc', '4h'], ['Kc', 'Jd'], ['As', '6d'], ['Qh', '3s']); r.go(0, 'use'); agree(r); assert.deepEqual(r.g.list().map((x) => x.note), ['2 pictures', 'No pictures', '1 picture']);
  r = set('sum'); shillaDeal(r.g, ['2h', '7s', '9d', 'Jc', '4h'], ['Kc', 'Jd'], ['As', '6d'], ['10h', '3s']); r.go(0, 'use'); agree(r); assert.deepEqual(r.g.list().map((x) => x.note), ['Adds up to 20', 'Adds up to 17', 'Adds up to 13']);
  r = set('ask'); shillaDeal(r.g, ['2h', '7s', '9d', 'Jc', '4h'], ['Kc', 'Kd'], ['As', '6d'], ['10h', '3s']); r.go(0, 'use', { rank: 13 }); assert.equal(r.g.offer, null); r.go(0, 'use', { rank: 11 }); agree(r); assert.equal(r.p(0).note, '2 Kings');
  r = set('fresh'); shillaPlaces(r.go, [1, 2, 3]); r.go(0, 'use'); agree(r); assert.equal(r.p(0).cards.length, 3); for (let i = 0; i < 3; i++) r.go(i, 'ok'); assert.equal(r.g.round, 0, 'not before a card has gone'); r.go(1, 'drop', { card: r.p(1).cards[0] }); assert.equal(r.p(1).cards.length, 2); const keep = r.p(0).cards.slice(1); r.go(0, 'drop', { card: r.p(0).cards[0] }); assert.deepEqual(r.p(0).cards, keep); assert.equal(r.g.step, null);
  r = set('jack'); const [out, stay] = r.p(0).cards; r.go(0, 'use', { card: out }); agree(r); assert.deepEqual(r.p(0).cards, [hands.JACK, stay]);
  r = set('pass'); const had = r.g.list().map((x) => [...x.cards]); r.go(0, 'use'); agree(r); r.go(0, 'take', { place: 1 }); assert.equal(r.p(0).places[0], 0); for (let i = 0; i < 3; i++) r.go(i, 'pass', { card: had[i][1] });
  assert.deepEqual(r.g.list().map((x) => x.cards), [[had[0][0], had[2][1]], [had[1][0], had[0][1]], [had[2][0], had[1][1]]]); assert.deepEqual(r.p(0).sees, [{ seat: 1, card: had[0][1] }]);
  r = set('mix'); assert.equal(r.g.phase, 'look'); const old = r.g.list().map((x) => x.cards), pool = old.flat().sort((a, b) => a - b); assert.deepEqual(r.g.view(r.m[0]).hand, old[0]); for (let i = 0; i < 3; i++) r.go(i, 'ok'); assert.equal(r.g.phase, 'round'); assert.deepEqual(r.g.list().flatMap((x) => x.cards).sort((a, b) => a - b), pool); assert.deepEqual(r.g.view(r.m[1]).had, old[1]);
  // the lucky charm wins a tie against the same kind of hand, whichever is higher
  for (const [places, good] of [[[3, 1, 2], true], [[2, 1, 3], false]]) { r = set('charm'); shillaDeal(r.g, ['2h', '7s', '9d', 'Jc', '4h'], ['3c', '3d'], ['As', '6d'], ['Ah', 'Ac']); r.g.board = []; r.go(0, 'use'); agree(r); for (let k = 0; k < 4; k++) shillaRound(r.go, places); shillaShow(r.g); assert.equal(r.g.log.at(-1), good); }
  // computers always agree, and someone who's away isn't asked
  r = set('shout', 3, [2]); r.go(0, 'use'); assert.equal(r.g.helper.used, false); r.m[1].awayFor = 3; r.g.tick(1 / 60); assert.equal(r.g.helper.used, true);
});

test('shilla: levels decide on twists and helpers, and which twists go together', () => {
  const next = (g, good) => { g.log.push(good); g.deal(); return [g.twists.length, !!g.helper]; };
  let { g } = shillaRoom(3); assert.deepEqual([next(g, true), next(g, false)], [[0, false], [0, false]]); assert.equal(g.rules.sharks, 3);
  ({ g } = shillaRoom(3, { level: 'normal' })); assert.deepEqual([g.twists.length, !!g.helper], [0, false]); assert.deepEqual([next(g, true), next(g, false)], [[1, false], [0, true]]);
  ({ g } = shillaRoom(3, { level: 'hard' })); const [stays] = g.twists; assert.deepEqual(next(g, true), [2, false]); assert.deepEqual(next(g, false), [1, true]); assert.equal(g.twists[0], stays); assert.deepEqual(g.view(null).stay, [stays]);
  ({ g } = shillaRoom(3, { level: 'expert' })); assert.equal(g.rules.sharks, 2); const seen = new Set();
  for (let k = 0; k < 60; k++) { const [a, b] = g.twists; assert.notEqual(a, b); assert.ok(!SH.CLASH.some((c) => c.includes(a) && c.includes(b)), `${a} ${b}`); seen.add(a); assert.deepEqual(next(g, k % 2 === 0), [2, false]); assert.equal(g.twists[0], b, 'the older one goes'); }
  assert.equal(seen.size, Object.keys(SH.TWISTS).length);
});

test('shilla: you only ever see your own cards, and nobody sees what is still to come', () => {
  const { g, m, go } = shillaRoom(4, { bots: [3] }); const watcher = { id: 50, seat: -1 }, tv = { id: 51, seat: -1, watchOnly: true };
  const look = (c, mine) => { const s = JSON.stringify(g.view(c)), hidden = [...g.list().filter((x) => x.seat !== mine).flatMap((x) => x.cards), ...g.table.slice(g.board.length)]; const v = g.view(c); const all = [...(v.hand || []), ...v.board, ...(v.five || []), ...v.players.flatMap((p) => p.cards || [])]; assert.ok(hidden.every((x) => !all.includes(x)), s); assert.ok(!/"(table|deck|mind|wait|grabs)"/.test(s)); };
  for (let r = 0; r < 4; r++) { for (const c of [...m.slice(0, 3), watcher, tv]) look(c, c.seat); assert.equal(g.view(tv).hand, undefined); [1, 2, 3].forEach((p, i) => go(i, 'take', { place: p })); g.players[3].places[r] = 4; g.players[3].ok = true; for (let i = 0; i < 3; i++) go(i, 'ok'); }
  assert.equal(g.phase, 'show'); g.tick(1 / 60); g.tick(1 / 60); const v = g.view(tv); assert.equal(v.players.filter((p) => p.cards).length, g.shown); assert.ok(g.shown < 4);
});

test('shilla: computer divers go by their own cards and what everybody can see, never by hidden cards', () => {
  for (let seed = 1; seed < 8; seed++) {
    const wishes = [0, 1].map((other) => { const { g, m, go } = shillaRoom(4, { bots: [1, 2, 3], seed }); void m; go(0, 'take', { place: 3 }); while (!g.mind.ready) g.mind.work(20); const rest = g.deck.splice(0, 4); // the same diver, with different cards in the others' hands
      if (other) { for (const s of [0, 2]) g.players[s].cards = rest.splice(0, 2); g.deck.reverse(); g.table = [...g.board, ...g.deck.slice(0, 5 - g.board.length)]; } return g.wish(g.players[1]); });
    assert.equal(wishes[0], wishes[1]);
  }
  // and they play whole games on every level, in every size of crew, without getting stuck
  for (const level of ['easy', 'normal', 'hard', 'expert']) for (const n of [3, 5, 8]) { const { g } = shillaRoom(n, { level, seed: 40 + n, bots: [...Array(n).keys()].slice(1) }); g.isAI = () => true; let k = 0; while (g.phase !== 'over' && k++ < 60000) g.tick(1 / 60); assert.equal(g.phase, 'over', `${level} ${n}: ${g.phase} ${g.twists} ${JSON.stringify(g.step)}`); assert.ok(g.pearls === 3 || g.sharks === g.rules.sharks); }
});

test('shilla: people who leave are played by the computer until the dive is over; newcomers join the next one', () => {
  const { g, room, m, go } = shillaRoom(4); go(0, 'take', { place: 1 }); go(1, 'take', { place: 2 }); go(2, 'take', { place: 3 });
  const cards = g.players[3].cards; room.seats[3] = null; g.seatsChanged(); assert.match(g.view(m[0]).players[3].name, /\(AI\)/); run(g, 1); assert.ok(g.players[3].places[0]); assert.equal(g.players[3].cards, cards);
  room.seats[5] = { id: 9, name: 'Late', seat: 5, awayFor: 0 }; room.members.push(room.seats[5]); g.seatsChanged(); assert.equal(g.view(room.seats[5]).hand, undefined, 'watches this dive');
  for (let k = 0; k < 60 && g.phase === 'round'; k++) { for (let i = 0; i < 3; i++) if (!g.players[i].places[g.round]) go(i, 'take', { place: [1, 2, 3, 4].find((n) => !g.holder(n)) }); run(g, 0.3); for (let i = 0; i < 3; i++) go(i, 'ok'); run(g, 0.1); } shillaShow(g); run(g, 1);
  assert.equal(g.phase, 'result'); for (let i = 0; i < 3; i++) go(i, 'ok'); run(g, 0.1); assert.equal(g.dive, 2); assert.deepEqual(Object.keys(g.players), ['0', '1', '2', '5']); assert.equal(g.view(room.seats[5]).hand.length, 2);
  // two left: the computer stands in, so there are always three
  for (const s of [2, 5]) room.seats[s] = null; g.seatsChanged(); g.log.push(true); g.deal(); assert.equal(g.list().length, 3); assert.equal(g.isAI(g.list()[2].seat), true);
  room.seats[0] = null; room.seats[1] = null; g.seatsChanged(); assert.equal(g.phase, 'lobby');
});

test('shilla: away — once everyone here is done the computer covers after 30 seconds; the host can carry on without a sleeper', () => {
  const { g, m, go } = shillaRoom(3); m[2].awayFor = 0.1; go(0, 'take', { place: 1 }); run(g, 40); assert.equal(g.players[2].places[0], 0, 'somebody who is here is still choosing'); go(1, 'take', { place: 2 }); run(g, 29); assert.equal(g.players[2].places[0], 0); run(g, 1.5); assert.equal(g.players[2].places[0], 3);
  go(0, 'ok'); go(1, 'ok'); run(g, 0.2); assert.equal(g.round, 1, 'no second wait in the same absence'); m[2].awayFor = 0; m[2].covered = false;
  go(0, 'take', { place: 1 }); go(1, 'take', { place: 2 }); go(0, 'go'); assert.equal(g.round, 1); run(g, SH.IDLE + 1, 1 / 20); assert.equal(g.view(m[0]).idle, true); go(1, 'go'); assert.equal(g.players[2].places[1], 0, 'only the host'); go(0, 'go'); assert.deepEqual([g.players[2].places[1], g.players[2].ok, g.round], [3, true, 1]); go(0, 'ok'); go(1, 'ok'); assert.equal(g.round, 2);
  go(0, 'take', { place: 1 }); run(g, SH.IDLE + 1, 1 / 20); go(0, 'go'); assert.ok(g.players[1].ok && g.players[2].ok, 'two sleepers, one tap'); go(0, 'ok'); assert.equal(g.round, 3);
  run(g, 60, 1 / 10); assert.equal(g.round, 3, 'nobody who is here is ever played for without the host asking');
});

// ---------------- Jibna ----------------
const jibna = require('../games/jibna');
const JB = require('../games/jibna-board');
const { plan: jbPlan } = require('../games/jibna-mind');

// n cheesemakers (the ones in `bots` are computers), in the first turn unless lobby is set
function jibnaRoom(n, { length = 'full', bots = [], seed = 5, lobby = false, pace = 0 } = {}) {
  const room = fakeRoom(n, jibna.meta.max);
  room.members.forEach((m, i) => { m.awayFor = 0; if (bots.includes(i)) { m.bot = true; m.name = '🤖 ' + m.name; } });
  room.settings = { length };
  const g = jibna.create(room, { rng: seeded(seed), pace });
  g.seatsChanged();
  if (!lobby) g.message(room.members[0], { a: 'start' });
  const go = (i, a, more = {}) => g.message(room.members[i], { a, ...more });
  return { room, g, m: room.members, go, p: (i) => g.players[i] };
}
const jbHere = (g, i, f = () => true) => g.board.spaces.filter((s) => s.place === g.placeOf(g.players[i]) && g.cheese[s.id] === undefined && f(s)); // free spaces in front of somebody
const jbAll = (g, go) => g.list().forEach((p) => go(p.seat, 'done')); // everybody's done: the table turns
const jbUntil = (g, go, i, place) => { for (let k = 0; k < 4 && g.placeOf(g.players[i]) !== place; k++) jbAll(g, go); assert.equal(g.placeOf(g.players[i]), place); };

test('jibna: the table is fair and complete, whatever the number of players', () => {
  for (const [n, spaces, fruit] of [[2, 12, 3], [3, 16, 4], [4, 20, 5]]) for (let seed = 1; seed < 150; seed++) {
    const b = JB.makeBoard(n, seeded(seed * 77), seed % 2 === 0), of = (place) => b.spaces.filter((s) => s.place === place);
    b.spaces.forEach((s, i) => assert.equal(s.id, i));
    for (const place of JB.PLACES) {
      const all = of(place); assert.equal(all.length, spaces); assert.equal(all.filter((s) => s.fruit).length, fruit);
      for (const t of [0, 1, 2]) assert.ok(Math.abs(all.filter((s) => s.type === t).length - spaces / 3) < 1, 'as much of every kind of cheese');
      for (const age of [1, 2, 3]) { const k = all.filter((s) => s.age === age); assert.ok(k.length > 0 && Math.max(...[0, 1, 2].map((t) => k.filter((s) => s.type === t).length)) <= Math.ceil(k.length / 3)); }
      assert.ok([1, 2].every((f) => all.some((s) => s.fruit === f)), 'dates and figs');
    }
    assert.deepEqual(b.stalls.map((s) => (s.gift ? 'gift' : s.points || 0)).sort(), [0, 0, 0, 3, 3, 'gift', 'gift']); b.stalls.forEach((s, i) => assert.ok(of('souq').some((x) => x.stall === i && x.age === s.age) && of('souq').every((x) => x.stall !== i || x.age === s.age)));
    for (let t = 0; t < spaces / 2; t++) assert.equal(of('cafe').filter((s) => s.table === t).length, 2);
    for (const s of of('kashta')) assert.equal(s.age, 1 + b.baskets.filter((x) => Math.abs(x.r - s.r) + Math.abs(x.c - s.c) === 1).length, 'older cheese starts next to more baskets');
    assert.equal(of('kashta').length + b.baskets.length, b.rows * b.cols);
    for (const s of of('towns')) assert.equal(s.touch.length, s.age); assert.equal(b.towns.length, 6); b.towns.forEach((t, i) => { assert.ok(t.points >= 3 && t.points <= 9); assert.ok(of('towns').filter((s) => s.touch.includes(i)).length >= 2); });
    assert.deepEqual(Object.values(b.gives).sort(), [...JB.GOODS].sort());
  }
});

test('jibna: everybody starts at another place, with another dairy and other goods; the host starts, with at least two', () => {
  const one = jibnaRoom(1); assert.equal(one.g.phase, 'lobby'); assert.match(lastToast(one.room), /at least 2/);
  const l = jibnaRoom(3, { lobby: true }); l.go(1, 'start'); assert.equal(l.g.phase, 'lobby', 'only the host'); assert.deepEqual(l.g.view(l.m[0]), { phase: 'lobby' });
  for (let seed = 1; seed < 30; seed++) for (const n of [2, 3, 4]) {
    const { g, p } = jibnaRoom(n, { seed }), ps = g.list(), places = ps.map((x) => JB.PLACES.indexOf(g.placeOf(x)));
    assert.equal(new Set(places).size, n); if (n === 2) assert.equal(Math.abs(places[0] - places[1]), 2, 'opposite each other');
    assert.equal(new Set(ps.map((x) => x.dairy)).size, n); assert.equal(new Set(ps.map((x) => x.color)).size, n);
    for (const x of ps) { const at = JB.PLACES.indexOf(g.placeOf(x)), want = { milk: 0, fruit: 0, bricks: 0, orders: 0 }; want[g.board.gives[JB.PLACES[(at + 3) % 4]]] += 2; want[g.board.gives[JB.PLACES[(at + 2) % 4]]] += 1; assert.deepEqual({ ...x.goods, orders: x.orders.length }, want); assert.equal(x.left, 15); }
    assert.equal(g.turn, 0); assert.equal(p(0).fin, false);
  }
  assert.equal(jibnaRoom(2, { length: 'short' }).p(0).left, 10);
});

test('jibna: a turn is one cheese and one load of goods; helpers stay as long as it takes, the cheese for good, and then the table turns', () => {
  const { g, go, p, room } = jibnaRoom(3); const at = g.placeOf(p(0)), good = g.board.gives[at], had = good === 'orders' ? p(0).orders.length : p(0).goods[good];
  const elsewhere = g.board.spaces.find((s) => s.place !== at); go(0, 'make', { space: elsewhere.id }); assert.match(lastToast(room), /isn't in front of you/); assert.deepEqual(g.cheese, {});
  p(0).goods.fruit = 0; const s2 = jbHere(g, 0, (s) => s.age === 2 && !s.fruit)[0], dates = jbHere(g, 0, (s) => s.fruit)[0]; go(0, 'make', { space: dates.id }); assert.match(lastToast(room), /needs fruit/);
  go(0, 'make', { space: s2.id }); assert.equal(g.cheese[s2.id], 0); assert.equal(p(0).left, 14); assert.equal(p(0).helpers[s2.type].until, 2);
  go(0, 'make', { space: jbHere(g, 0, (s) => s.type !== s2.type && !s.fruit)[0].id }); assert.match(lastToast(room), /One cheese a turn/); assert.equal(p(0).left, 14);
  go(0, 'fetch', { n: 1, helper: s2.type }); assert.match(lastToast(room), /still away/); const h = (s2.type + 1) % 3, h3 = (s2.type + 2) % 3;
  go(0, 'fetch', { n: 3, helper: h }); assert.equal(good === 'orders' ? p(0).orders.length : p(0).goods[good], had + 3); assert.deepEqual(g.spots[at][3], { seat: 0, until: 3, helper: h });
  go(0, 'fetch', { n: 1, helper: h3 }); assert.match(lastToast(room), /once a turn/);
  assert.equal(g.turn, 0); go(0, 'done'); go(1, 'done'); assert.equal(g.turn, 0, 'still waiting for one'); go(0, 'fetch', { n: 1, helper: h3 }); assert.match(lastToast(room), /You're done/); go(2, 'done');
  // the next turn: one place on, the helpers still away
  assert.equal(g.turn, 1); assert.equal(g.placeOf(p(0)), JB.PLACES[(JB.PLACES.indexOf(at) + 1) % 4]); assert.ok(p(0).helpers[s2.type] && p(0).helpers[h] && !p(0).helpers[h3]);
  const same = jbHere(g, 0, (s) => s.type === s2.type && !s.fruit)[0]; go(0, 'make', { space: same.id }); assert.match(lastToast(room), /cheese helper is back in the next turn/);
  // whoever has the place after you finds your cheese there, and your helper fetching
  const next = g.list().find((x) => g.placeOf(x) === at); if (next) { const free = next.helpers.findIndex((x) => !x); go(next.seat, 'make', { space: s2.id }); assert.match(lastToast(room), /cheese there already/); go(next.seat, 'fetch', { n: 3, helper: free }); assert.match(lastToast(room), /Somebody is there/); }
  jbAll(g, go); assert.equal(p(0).helpers[s2.type], null, 'back after two turns'); assert.ok(p(0).helpers[h]); assert.ok(g.spots[at][3]);
  jbAll(g, go); assert.equal(p(0).helpers[h], null, 'back after three'); assert.equal(g.spots[at][3], undefined); assert.equal(g.cheese[s2.id], 0, 'the cheese stays'); jbAll(g, go); assert.equal(g.placeOf(p(0)), at, 'round again');
});

test('jibna: fruit goes with some cheeses, stalls hand out presents, orders deliver themselves, and full vats are extra cheese', () => {
  const { g, go, p, room } = jibnaRoom(2); jbUntil(g, go, 0, 'souq'); Object.assign(p(0).goods, { milk: 0, fruit: 1, bricks: 0 }); p(0).orders = [];
  const f = jbHere(g, 0, (s) => s.fruit && !g.board.stalls[s.stall].gift)[0]; p(0).orders = [{ type: f.type, age: f.age }, { type: f.type, age: f.age }, { type: (f.type + 1) % 3, age: f.age }];
  go(0, 'make', { space: f.id }); assert.deepEqual([p(0).goods.fruit, p(0).used.fruit], [0, 1]); assert.equal(p(0).orders.length, 2, 'one cheese is one order'); assert.deepEqual(p(0).done, [{ type: f.type, age: f.age }]); assert.equal(g.score(p(0)).orders.points, JB.ORDER[f.age - 1]);
  // a vat: exactly its kind and age, nobody has to stay, on top of the cheese already made
  const want = jbHere(g, 0, (s) => !s.fruit && !g.board.stalls[s.stall].gift)[0]; p(0).vats[0] = { milk: 2, type: want.type, age: want.age, used: false }; const other = jbHere(g, 0, (s) => !s.fruit && (s.type !== want.type || s.age !== want.age))[0], away = JSON.stringify(p(0).helpers), left = p(0).left;
  go(0, 'vat', { vat: 0, space: want.id }); assert.match(lastToast(room), /takes 2 milk/); p(0).goods.milk = 3; go(0, 'vat', { vat: 0, space: other.id }); assert.match(lastToast(room), /doesn't go there/);
  go(0, 'vat', { vat: 0, space: want.id }); assert.equal(g.cheese[want.id], 0); assert.deepEqual([p(0).goods.milk, p(0).used.milk, p(0).left], [1, 2, left - 1]); assert.equal(JSON.stringify(p(0).helpers), away); go(0, 'vat', { vat: 0, space: want.id }); assert.match(lastToast(room), /vat is empty/);
  // presents
  const { g: g2, go: go2, p: p2 } = jibnaRoom(2, { seed: 9 }); jbUntil(g2, go2, 1, 'souq'); const i = g2.board.stalls.findIndex((s) => s.gift && s.gift !== 'orders'), gift = g2.board.stalls[i].gift, spot = jbHere(g2, 1, (s) => s.stall === i && !s.fruit)[0]; const had = p2(1).goods[gift];
  p2(1).helpers = [null, null, null]; go2(1, 'make', { space: spot.id }); assert.equal(p2(1).goods[gift], had + 1);
});

test('jibna: two bricks for a barn, a cart, a stall or a sign', () => {
  const { g, go, p, room } = jibnaRoom(2, { seed: 3 }); const x = p(0); x.ups = [['barn', 'fruit'], ['cart', 'milk'], ['stall', 'bricks', 'cafe'], ['sign', 'bricks']].map(([kind, good, place]) => ({ kind, good, place, bricks: 2, built: false })); x.helpers = [null, null, null];
  Object.assign(x.goods, { milk: 0, fruit: 0, bricks: 1 }); x.orders = []; go(0, 'build', { up: 0 }); assert.match(lastToast(room), /takes 2 bricks/); go(0, 'barn', { helper: 0 }); assert.match(lastToast(room), /Build the barn first/);
  x.goods.bricks = 8; for (const up of [0, 1, 2, 3]) go(0, 'build', { up }); assert.ok(x.ups.every((u) => u.built)); assert.deepEqual([x.goods.bricks, x.used.bricks], [0, 8]); go(0, 'build', { up: 0 }); assert.match(lastToast(room), /built already/); assert.equal(g.score(x).sign.points, 8, 'a point for every brick used');
  go(0, 'barn', { helper: 0 }); assert.equal(x.goods.fruit, 1); assert.equal(x.helpers[0].until, g.turn + 1); go(0, 'barn', { helper: 1 }); assert.match(lastToast(room), /room for one/);
  const at = (good) => JB.PLACES.find((k) => g.board.gives[k] === good); jbUntil(g, go, 0, at('milk')); x.helpers = [null, null, null]; const milk = x.goods.milk; go(0, 'fetch', { n: 1, helper: 0 }); assert.equal(x.goods.milk, milk + 2, 'the cart brings one more');
  jbUntil(g, go, 0, 'cafe'); x.helpers = [null, null, null]; const bricks = x.goods.bricks; go(0, 'make', { space: jbHere(g, 0, (s) => !s.fruit)[0].id }); assert.equal(x.goods.bricks, bricks + 1, 'the stall brings one');
});

test('jibna: until you say you\'re done, you can take your turn back; and until the table turns, carry on', () => {
  const { g, go, p, m } = jibnaRoom(2, { length: 'short' }); const good = () => g.board.gives[g.placeOf(p(0))]; while (good() === 'orders') jbAll(g, go);
  const before = JSON.stringify([g.cheese, g.spots, { ...p(0), undo: 0, wait: 0 }]), s = jbHere(g, 0, (x) => !x.fruit && !(x.place === 'souq' && g.board.stalls[x.stall].gift === 'orders'))[0]; assert.equal(g.view(m[0]).changed, false);
  go(0, 'make', { space: s.id }); go(0, 'fetch', { n: 2, helper: (s.type + 1) % 3 }); assert.equal(g.view(m[0]).changed, true); assert.notEqual(JSON.stringify([g.cheese, g.spots, { ...p(0), undo: 0, wait: 0 }]), before);
  go(0, 'undo'); assert.equal(JSON.stringify([g.cheese, g.spots, { ...p(0), undo: 0, wait: 0 }]), before); assert.equal(g.view(m[0]).changed, false);
  go(0, 'done'); assert.equal(p(0).fin, true); go(0, 'more'); assert.equal(p(0).fin, false); go(0, 'make', { space: s.id }); assert.equal(g.cheese[s.id], 0); go(0, 'done'); go(1, 'done'); assert.equal(g.turn > 0, true); go(0, 'undo'); assert.equal(g.cheese[s.id], 0, 'too late now');
  // orders that have been turned over can't be put back
  while (good() !== 'orders') jbAll(g, go); p(0).helpers = [null, null, null]; const n = p(0).orders.length; go(0, 'fetch', { n: 1, helper: 0 }); assert.equal(p(0).orders.length, n + 1); assert.equal(g.view(m[0]).changed, false); go(0, 'undo'); assert.equal(p(0).orders.length, n + 1);
  // taking back the last cheese takes back the end of the game as well
  jbAll(g, go); while (good() === 'orders') jbAll(g, go); p(0).left = 1; p(0).helpers = [null, null, null]; g.remember(p(0)); const last = jbHere(g, 0, (x) => !x.fruit && !(x.place === 'souq' && g.board.stalls[x.stall].gift))[0];
  go(0, 'make', { space: last.id }); assert.equal(g.ending, true); go(0, 'undo'); assert.equal(g.ending, false); jbAll(g, go); assert.equal(g.phase, 'play'); p(0).left = 1; g.remember(p(0)); const l2 = jbHere(g, 0, (x) => !x.fruit && !p(0).helpers[x.type])[0]; go(0, 'make', { space: l2.id }); go(0, 'done'); assert.equal(g.phase, 'play', 'everybody gets the same number of turns'); go(1, 'done'); assert.equal(g.phase, 'over');
});

test('jibna: what the souq, the café, the kashta, the towns and the fruit are worth', () => {
  const S = JB.SCORES, sp = (place, more, i) => ({ id: i, place, type: 0, age: 1, fruit: 0, ...more });
  const souq = { stalls: [{}, {}, { points: 3 }, { gift: 'milk' }], spaces: [0, 0, 1, 2, 2, 3].map((stall, i) => sp('souq', { stall }, i)) };
  assert.equal(S.souq(souq, {}, 0).points, 0); assert.equal(S.souq(souq, { 0: 0, 1: 0 }, 0).points, 1, 'the same stall twice counts once'); assert.equal(S.souq(souq, { 0: 0, 2: 0, 5: 0, 3: 1 }, 0).points, 6); assert.equal(S.souq(souq, { 0: 0, 3: 0, 4: 0 }, 0).points, 3 + 6, 'three points for every cheese on an old stall');
  assert.deepEqual(JB.SOUQ, [0, 1, 3, 6, 10, 15, 20, 26]);
  const cafe = { spaces: [[0, 1], [0, 2], [1, 3], [1, 1], [2, 2], [2, 2]].map(([table, age], i) => sp('cafe', { table, age }, i)) };
  assert.equal(S.cafe(cafe, { 0: 0, 2: 0, 1: 1 }, 0).points, 1 + 4); assert.equal(S.cafe(cafe, { 0: 0, 1: 0, 2: 0 }, 0).points, 2 + 4 + 6, 'one pair makes every plate worth more'); assert.equal(S.cafe(cafe, { 0: 0, 1: 0, 2: 0, 3: 0 }, 0).points, 3 + 5 + 7 + 3); assert.equal(S.cafe(cafe, { 0: 0, 1: 1 }, 1).points, 2);
  // rugs: a . b / c * d / e f g, with a shared basket in the middle of the top row and one in the centre
  const kashta = { baskets: [{ r: 0, c: 1 }, { r: 1, c: 1 }], spaces: [[0, 0], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2]].map(([r, c], i) => sp('kashta', { r, c }, i)) };
  assert.deepEqual(S.kashta(kashta, {}, 0), { points: 0, count: 0, groups: 0 }); assert.deepEqual(S.kashta(kashta, { 4: 0 }, 0), { points: 1, count: 1, groups: 1 }); assert.deepEqual(S.kashta(kashta, { 0: 0 }, 0), { points: JB.KASHTA(3), count: 3, groups: 1 }, 'both baskets come with it'); assert.deepEqual(S.kashta(kashta, { 0: 0, 6: 0 }, 0), { points: JB.KASHTA(3) + 1, count: 3, groups: 2 }, 'not from corner to corner'); assert.equal(S.kashta(kashta, { 0: 0, 5: 0, 6: 0 }, 0).points, JB.KASHTA(5)); assert.equal(S.kashta(kashta, { 0: 0, 3: 1 }, 1).points, JB.KASHTA(3), 'the baskets are everybody\'s');
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(JB.KASHTA), [1, 2, 4, 7, 10, 14, 18, 22]);
  const towns = { towns: [{ points: 7 }, { points: 4 }, { points: 9 }], spaces: [[0], [0, 1], [0, 1, 2], [2]].map((touch, i) => sp('towns', { touch, age: touch.length }, i)) };
  assert.equal(S.towns(towns, { 0: 0 }, 0).points, 7); assert.equal(S.towns(towns, { 0: 0, 1: 1 }, 0).points, 3, 'a tie: half, rounded down'); assert.equal(S.towns(towns, { 0: 0, 1: 1 }, 1).points, 3 + 4); assert.equal(S.towns(towns, { 0: 0, 1: 1, 2: 1 }, 1).points, 7 + 4 + 9); assert.equal(S.towns(towns, { 0: 0, 1: 1, 2: 1 }, 0).points, 0); assert.deepEqual(JB.townState(towns, { 0: 0, 1: 1, 3: 2 }, 0).first, [0, 1]);
  const fruit = { spaces: [1, 1, 2, 2, 2, 0].map((f, i) => sp('cafe', { fruit: f }, i)) }; assert.deepEqual(JB.fruitScore(fruit, { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, 0), { points: 6, dates: 2, figs: 3 }); assert.equal(JB.fruitScore(fruit, { 0: 0, 1: 0 }, 0).points, 0);
});

test('jibna: what the phone promises for a space is exactly what you get there', () => {
  let checked = 0;
  for (let seed = 1; seed < 40; seed++) { const n = 2 + (seed % 3), { g, m } = jibnaRoom(n, { seed, length: seed % 2 ? 'full' : 'short' }); for (let t = 0; t < seed % 9; t++) { for (const x of g.list()) if (!x.fin) g.cover(x); g.check(); } if (g.phase !== 'play') continue;
    for (const x of g.list()) { const v = g.view(m[x.seat]); if (!v.can) continue; for (const id of v.can.make) { const a = g.score(x), snap = JSON.stringify([g.cheese, g.spots, { ...x, undo: 0 }]); assert.equal(g.act(x, { a: 'make', space: id }), null); const b = g.score(x), s = g.board.spaces[id], [here, f, o] = v.plus[id]; assert.equal(b[s.place].points - a[s.place].points, here); assert.equal(b.fruit.points - a.fruit.points, f); assert.equal(b.orders.points - a.orders.points, o); checked++; if (s.place === 'souq' && g.board.stalls[s.stall].gift === 'orders' || x.ups.some((u) => u.built && u.kind === 'stall' && u.place === s.place && u.good === 'orders')) break; g.undo(x); assert.equal(JSON.stringify([g.cheese, g.spots, { ...x, undo: 0 }]), snap); } } }
  assert.ok(checked > 400, `${checked}`);
});

test('jibna: the end — totals add up, more cheese breaks a tie, and it can be shared', () => {
  const { g, go, p, m, room } = jibnaRoom(3, { length: 'short', seed: 21 }); for (let k = 0; k < 6; k++) { for (const x of g.list()) g.cover(x); g.check(); } const x = p(1), s = g.score(x); assert.equal(s.total, s.souq.points + s.cafe.points + s.kashta.points + s.towns.points + s.fruit.points + s.orders.points + s.sign.points + s.spare.points); assert.equal(s.spare.points, Math.floor((x.goods.milk + x.goods.fruit + x.goods.bricks + x.orders.length) / 2)); assert.ok(s.total > 8);
  const totals = (a, lefts) => { g.phase = 'play'; g.score = (q) => ({ total: a[q.seat] }); lefts.forEach((l, i) => { p(i).left = l; }); g.finish(); return [g.winners, g.ranking]; };
  assert.deepEqual(totals([30, 35, 20], [2, 2, 0]), [[1], [1, 0, 2]]); assert.deepEqual(totals([30, 30, 20], [2, 1, 0]), [[1], [1, 0, 2]]); assert.deepEqual(totals([30, 20, 30], [2, 0, 2]), [[0, 2], [0, 2, 1]]);
  delete g.score; room.seats[2] = null; const v = g.view(m[0]); assert.equal(v.phase, 'over'); assert.deepEqual(v.winners, [0, 2]); assert.equal(v.players[2].name, 'P3', 'the table still says who played'); go(1, 'lobby'); assert.equal(g.phase, 'over'); go(0, 'start'); assert.equal(g.phase, 'play'); assert.equal(g.list().length, 2); assert.equal(g.turn, 0); assert.deepEqual(g.cheese, {});
});

test('jibna: computer players finish every kind of game without a move that is refused', () => {
  const totals = [];
  for (const n of [2, 3, 4]) for (const length of ['short', 'full']) for (let seed = 1; seed < 9; seed++) {
    const { g, room } = jibnaRoom(n, { length, seed: seed * 31 + n, bots: [...Array(n).keys()].slice(1) }); g.isAI = () => true; let k = 0;
    const act = g.act.bind(g); g.act = (p, m) => { const err = act(p, m); assert.equal(err, null, `${JSON.stringify(m)}: ${err}`); return err; };
    while (g.phase === 'play' && k++ < 20000) g.tick(1 / 20);
    assert.equal(g.phase, 'over'); assert.ok(g.turn >= (length === 'short' ? 5 : 8) && g.turn < 26, `${n} ${length}: ${g.turn} turns`); assert.deepEqual(room.toasts, []);
    for (const p of g.list()) { assert.equal(Object.values(g.cheese).filter((s) => s === p.seat).length, g.total - p.left); assert.ok(p.goods.milk >= 0 && p.goods.fruit >= 0 && p.goods.bricks >= 0 && p.left >= 0); totals.push(g.scores[p.seat].total); }
    assert.ok(g.list().some((p) => !p.left)); assert.equal(g.scores[g.winners[0]].total, Math.max(...g.list().map((p) => g.scores[p.seat].total)));
  }
  assert.ok(Math.min(...totals) > 15 && Math.max(...totals) < 130, `${Math.min(...totals)}-${Math.max(...totals)}`);
  // a plan is only made of what's allowed, straight away and in that order
  const { g, p } = jibnaRoom(4, { seed: 77 }); for (const x of g.list()) for (const mv of jbPlan(g, x)) assert.equal(g.act(x, mv), null); assert.ok(p(0).fin);
});

test('jibna: whoever leaves is played by the computer, whoever takes the seat plays on; away people are covered, sleepers only when the host says so', () => {
  const { g, room, m, go, p } = jibnaRoom(3); go(0, 'done'); go(1, 'done'); room.seats[2] = null; g.seatsChanged(); assert.match(g.view(m[0]).players[2].name, /\(AI\)/); run(g, 1, 1 / 20); assert.equal(g.turn, 1); assert.ok(p(2).left < 15 || p(2).helpers.some(Boolean), 'and made something of it');
  const late = { id: 9, name: 'Late', seat: 2, awayFor: 0 }; room.seats[2] = late; room.members.push(late); g.seatsChanged(); assert.equal(p(2).fin, true, 'the computer had already played this turn'); g.message(late, { a: 'more' }); assert.equal(p(2).fin, false, 'but it can still be changed'); assert.equal(g.view(late).seat, 2); assert.equal(g.view(late).players[2].name, 'Late');
  // away
  go(0, 'done'); late.awayFor = 0.1; run(g, 40, 1 / 20); assert.equal(g.turn, 1, 'somebody who is here is still busy'); go(1, 'done'); run(g, 29, 1 / 20); assert.equal(g.turn, 1); run(g, 1.5, 1 / 20); assert.equal(g.turn, 2); go(0, 'done'); go(1, 'done'); run(g, 0.2, 1 / 20); assert.equal(g.turn, 3, 'no second wait in the same absence'); late.awayFor = 0; late.covered = false;
  // a sleeper
  go(0, 'done'); go(1, 'done'); run(g, 30, 1 / 20); go(0, 'go'); assert.equal(g.turn, 3, 'too early'); run(g, JB.PLACES.length + jibna._test.IDLE - 30, 1 / 20); assert.equal(g.view(m[0]).idle, true); go(1, 'go'); assert.equal(g.turn, 3, 'only the host'); go(0, 'go'); assert.equal(g.turn, 4); run(g, 100, 1 / 10); assert.equal(g.turn, 4, 'nobody who is here is ever played for without the host asking');
  for (const s of [0, 1, 2]) room.seats[s] = null; g.seatsChanged(); assert.equal(g.phase, 'lobby');
});

test('jibna: the layout of the table is sent once per game and connection, and again when a phone asks', () => {
  const { g, m, go } = jibnaRoom(2); const watcher = { id: 60, seat: -1 }, tv = { id: 61, seat: -1, watchOnly: true };
  for (const c of [m[0], m[1], watcher, tv]) { const a = g.view(c); assert.ok(a.board && a.tables.souq); const b = g.view(c); assert.equal(b.board, undefined); assert.equal(b.tables, undefined); assert.equal(b.players.length, 2); assert.equal(b.can === undefined, c === watcher || c === tv); }
  m[0].conn = {}; assert.ok(g.view(m[0]).board, 'a new connection'); assert.equal(g.view(m[0]).board, undefined); go(0, 'board'); assert.ok(g.view(m[0]).board, 'asked for'); assert.ok(g.view(null).board);
  while (g.phase === 'play') { for (const x of g.list()) if (!x.fin) g.cover(x); g.check(); } assert.equal(g.view(m[1]).board, undefined); go(0, 'start'); assert.ok(g.view(m[1]).board, 'a new game'); assert.ok(JSON.stringify(g.view(m[1])).length < 7000);
});
