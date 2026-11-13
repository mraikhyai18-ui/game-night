'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Match, C } = require('../games/pong-physics');

const seeded = (s = 42) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const run = (m, secs, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) m.step(dt); };

test('match waits until started, then holds ball at server', () => {
  const m = new Match({ rng: seeded() });
  assert.equal(m.state, 'waiting');
  assert.equal(m.serve(0), false);
  m.start();
  assert.equal(m.state, 'serve');
  m.step(1 / 60);
  assert.ok(Math.abs(m.ball.y - m.pads[0].y) < 1, 'ball follows server paddle');
});

test('only the server can serve', () => {
  const m = new Match({ rng: seeded() });
  m.start();
  assert.equal(m.serve(1), false);
  assert.equal(m.serve(0), true);
  assert.equal(m.state, 'play');
  assert.ok(m.ball.vx > 0, 'side 0 serves toward side 1');
});

test('undefended ball scores for the hitter', () => {
  const m = new Match({ rng: seeded() });
  m.start();
  m.setInput(1, C.L - 10, 0); // move receiver out of the way
  run(m, 0.5);
  m.serve(0);
  run(m, 4);
  assert.deepEqual(m.score, [1, 0]);
});

test('paddle in the ball path returns it', () => {
  const m = new Match({ rng: seeded() });
  m.start();
  m.pads[0].vy = 0;
  m.serve(0);
  m.ball.vy = 0; m.ball.vx = 500; m.ball.y = C.W / 2;
  m.pads[1].x = m.pads[1].tx = C.L - 60;
  m.pads[1].y = m.pads[1].ty = C.W / 2;
  run(m, 2.2);
  assert.ok(m.rally >= 1, 'rally counted');
  assert.equal(m.lastHit, 1);
  assert.ok(m.ball.vx < 0 || m.score[1] === 1, 'ball heads back to side 0');
});

test('walls reflect the ball', () => {
  const m = new Match({ rng: seeded() });
  m.start(); m.serve(0);
  m.ball.x = 500; m.ball.y = 20; m.ball.vx = 300; m.ball.vy = -900; m.ball.spin = 0;
  run(m, 0.1);
  assert.ok(m.ball.vy > 0);
  assert.ok(m.ball.y >= C.BALL_R);
});

test('input is clamped to own zone and ignores garbage', () => {
  const m = new Match();
  m.setInput(0, 900, -50);
  assert.equal(m.pads[0].tx, C.ZONE);
  assert.equal(m.pads[0].ty, 0);
  m.setInput(1, 0, 9999);
  assert.equal(m.pads[1].tx, C.L - C.ZONE);
  assert.equal(m.pads[1].ty, C.W);
  m.setInput(0, NaN, 5);
  assert.equal(m.pads[0].tx, C.ZONE);
  m.setInput(5, 1, 1); // no crash on bad side
});

test('serve rotates every two points, every point at deuce, win by two', () => {
  const m = new Match();
  m.start();
  const servers = [];
  for (let i = 0; i < 4; i++) { m.pointTo(i % 2); servers.push(m.server); }
  assert.deepEqual(servers, [0, 1, 1, 0]); // after 1,2,3,4 points
  m.score = [9, 10]; m.pointTo(0); // 10-10
  assert.equal(m.state, 'point');
  const s1 = m.server; m.pointTo(0); // 11-10
  assert.notEqual(m.server, s1);
  assert.equal(m.state, 'point', 'no win at 11-10');
  m.pointTo(0); // 12-10
  assert.equal(m.state, 'over');
  assert.equal(m.winner, 0);
});

test('11-0 ends the game', () => {
  const m = new Match();
  m.start();
  for (let i = 0; i < 11; i++) m.pointTo(1);
  assert.equal(m.state, 'over');
  assert.equal(m.winner, 1);
  assert.equal(m.rematch(), true);
  assert.deepEqual(m.score, [0, 0]);
  assert.equal(m.server, 1, 'first server alternates on rematch');
});

test('auto-serve fires after the timeout', () => {
  const m = new Match({ rng: seeded() });
  m.start();
  run(m, C.AUTO_SERVE + 0.1);
  assert.equal(m.state, 'play');
});

test('soak: 200 bot-vs-bot games finish with valid scores and no NaN', () => {
  const rng = seeded(7);
  let totalHits = 0;
  for (let g = 0; g < 200; g++) {
    const m = new Match({ rng });
    m.start();
    let t = 0;
    const aim = [C.W / 2, C.W / 2];
    while (m.state !== 'over' && t < 7200) {
      for (const s of [0, 1]) {
        // human-ish bot: hand speed limited to 700 units/s, plus aiming noise
        const want = m.ball.y + (rng() - 0.5) * 60;
        const step = 700 / 60;
        aim[s] += Math.max(-step, Math.min(step, want - aim[s]));
        const homeX = s === 0 ? 60 : C.L - 60;
        m.setInput(s, homeX, aim[s]);
      }
      if (m.state === 'serve' && rng() < 0.05) m.serve(m.server);
      m.step(1 / 60);
      for (const e of m.takeEvents()) if (e === 'hit') totalHits++;
      const b = m.ball;
      assert.ok([b.x, b.y, b.vx, b.vy, b.spin].every(Number.isFinite), 'finite ball state');
      assert.ok(b.y >= C.BALL_R - 0.01 && b.y <= C.W - C.BALL_R + 0.01, 'ball on table width');
      assert.ok(Math.hypot(b.vx, b.vy) <= C.MAX_SPEED + 1, 'speed capped');
      t += 1 / 60;
    }
    assert.equal(m.state, 'over', `game ${g} finished`);
    const [a, b] = m.score;
    assert.ok(Math.max(a, b) >= C.WIN && Math.abs(a - b) >= 2);
  }
  assert.ok(totalHits > 1000, `bots actually rally (hits=${totalHits})`);
});
