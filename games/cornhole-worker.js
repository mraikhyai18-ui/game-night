'use strict';
// Runs cornhole throw simulations off the main thread so a busy board never stalls other rooms.
const { parentPort } = require('worker_threads');
const PH = require('./cornhole-physics');

parentPort.on('message', (job) => {
  try {
    const seq = job.rand.slice();
    const rng = () => (seq.length ? seq.shift() : 0.5);
    const pile = { n: job.pile };
    const res = PH.simulateThrow(job.bags, job.bag, job.p, job.aim, job.h, rng, pile);
    parentPort.postMessage({ id: job.id, ok: true, res, pile: pile.n });
  } catch (e) {
    parentPort.postMessage({ id: job.id, ok: false, error: String(e && e.stack || e) });
  }
});
