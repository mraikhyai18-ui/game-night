'use strict';
// Runs cornhole throw simulations off the main thread so a busy board never stalls other rooms.
const { parentPort } = require('worker_threads');
const PH = require('./cornhole-physics');

function work(job) {
  const seq = job.rand.slice();
  const rng = () => (seq.length ? seq.shift() : 0.5);
  const pile = { n: job.pile };
  const res = PH.simulateThrow(job.bags, job.bag, job.p, job.aim, job.h, rng, pile);
  return { id: job.id, ok: true, res, pile: pile.n };
}

parentPort.on('message', (job) => {
  try { parentPort.postMessage(work(job)); }
  catch (e) { parentPort.postMessage({ id: job.id, ok: false, error: String(e && e.stack || e) }); }
});

// ---------- practice, so that the first real throws are as quick as the later ones ----------
// Node only makes code fast once it has seen it at work, and starts over whenever something new happens: the first bag on top
// of another, the first one in the hole, the first one to come to rest. On the small free server that held the first bags back
// for one to three seconds. So as soon as this thread starts (when a table opens, well before anybody throws) it goes through
// all of that once. Nobody sees it and nothing is kept. It's done in small pieces, so a real throw that comes in meanwhile
// goes before the next one.
function* practice() {
  // one board on which everything happens at once, before Node settles on how to run it
  const on = (y) => PH.surf(y) + 0.76, LYING = { st: 'board', first: 'board', touchedBoard: true }; // on: touching the board
  const crowd = [ // x, y, height, speed (none: asleep), what came before
    [0, 345, on(345), null, LYING],                    // is about to be hit...
    [0.7, 342, on(342) + 1.3, [0, 150, -120]],         // ...by this one
    [9, 340, on(340), null, LYING],                    // has another one lying on it
    [9, 340, on(340) + 1.48, [0, 0, 0], LYING],
    [0.4, 361, on(361), [0, 40, -200]],                // over the rim and into the hole
    [8, 322.6, 3, [0, 150, -60]],                      // against the front of the board
    [24, 345, 0.75, [0, 0, 0], { first: 'ground' }],   // on the ground, and about to fall asleep
  ];
  const w = PH.World.fromBags(crowd.map(([x, y, z, v, before], id) => {
    const b = { id, by: id % 2, st: 'air', pts: [], ...before };
    PH.placeFlat(b.pts, 0, x, y, z, id / 10);
    return v ? b : structuredClone(b); // (a bag that was already out comes as a copy, in a message, and Node tells the two apart)
  }));
  w.bags.forEach((b, i) => {
    const v = crowd[i][3];
    if (!v) return;
    b.awake = true; b.still = 1;
    for (let j = 0; j < PH.PER; j++) w.vel.set(v, (b.base + j) * 3);
  });
  for (let i = 0; i < 10; i++) { for (let j = 0; j < 10; j++) w.step(PH.SIM.DT); yield; }
  // then six whole throws, three on each of two boards (power, aim, height)
  const throws = [
    [0.27, -0.016, 0.8], [0.37, 0.01, 0.5], [0.76, 0.012, 0], // too short; on the board; hard and flat, knocking that one off on its way into the hole
    [0.43, -0.002, 0.3], [0.5, 0, 0.2], [0.35, 0.026, 0.2],
  ];
  let bags = [], pile = 0;
  for (const [i, [p, aim, h]] of throws.entries()) {
    if (i === 3) { bags = []; pile = 0; }
    const r = work(structuredClone({ id: 0, bags, bag: { id: i % 3, by: 0 }, p, aim, h, rand: [0.5, 0.5, 0.5], pile }));
    bags = r.res.bags; pile = r.pile;
    yield;
  }
}
const pieces = practice();
function practise() {
  try { if (!pieces.next().done) setTimeout(practise, 20); } catch (e) { console.error('cornhole practice', e); } // (real throws work without it)
}
setTimeout(practise, 20);
