'use strict';
// 3D Cornhole for 2 (regulation board, soft bags). Each round both players throw 4 bags,
// alternating. Hole = 3, board = 1, cancellation scoring; first to 21 at the end of a round.
// Bags that touch the ground (or hit the ground before the board) are cleared, as in real play.
// The host runs the physics for every throw and streams the recorded motion to all phones.

const path = require('path');
const PH = require('./cornhole-physics');
const { isHere } = require('./away');

// One shared background thread for all cornhole rooms (lazy). Tests pass { sync: true }.
let worker = null, jobId = 0;
const pending = new Map();
function getWorker() {
  if (worker) return worker;
  const { Worker } = require('worker_threads');
  worker = new Worker(path.join(__dirname, 'cornhole-worker.js'));
  worker.unref();
  worker.on('message', (m) => { const cb = pending.get(m.id); pending.delete(m.id); if (cb) cb(m); });
  worker.on('error', (e) => { console.error('cornhole worker crashed', e); for (const cb of pending.values()) cb({ ok: false, error: String(e) }); pending.clear(); worker = null; });
  return worker;
}
function shutdown() {
  if (!worker) return;
  const w = worker; worker = null;
  for (const cb of pending.values()) cb({ ok: false, error: 'shutting down' });
  pending.clear();
  return w.terminate();
}
function simulateAsync(job) {
  return new Promise((resolve) => {
    const id = ++jobId;
    pending.set(id, resolve);
    getWorker().postMessage({ ...job, id });
  });
}

const RULES = { BAGS: 4, WIN: 21, TALLY_TIME: 4 };
// How long a game lasts, chosen by the host: first to N points (the standard game is 21), or a fixed
// number of rounds where the higher score wins (level after the last round: extra rounds until it isn't).
const LENGTHS = {
  21: { win: 21 }, 11: { win: 11 },
  r4: { rounds: 4 }, r8: { rounds: 8 },
};
const enc = (pts) => pts.map((v) => Math.round(v * 10));

class Cornhole {
  constructor(room, opts = {}) {
    this.room = room;
    this.rng = opts.rng || Math.random;
    this.sync = !!opts.sync;
    if (!this.sync) getWorker(); // warm it up before the first throw
    this.first = 0;
    this.n = 0;
    this.reset('waiting');
  }

  pickLength() {
    const k = this.room.settings && this.room.settings.length;
    return LENGTHS[k] || LENGTHS[RULES.WIN];
  }

  // a new setting applies straight away while waiting for the opponent, otherwise from the next game
  settingsChanged() { if (this.phase === 'waiting') { this.len = this.pickLength(); this.dirty = true; } }

  reset(phase) {
    this.len = this.pickLength();
    this.score = [0, 0];
    this.inning = 0;
    this.winner = -1;
    this.tally = null;
    this.startInning(this.first);
    this.phase = phase;
  }

  startInning(firstThrower) {
    this.inning++;
    this.bags = [];
    this.pile = { n: 0 };
    this.thrown = [0, 0];
    this.turn = firstThrower;
    this.inningFirst = firstThrower;
    this.last = null;
    this.phase = 'aim';
    this.dirty = true;
  }

  stuck() { return this.phase === 'aim' && !isHere(this.room.seats[this.turn]); } // it's the turn of someone who's away

  full() { return !!(this.room.seats[0] && this.room.seats[1]); }
  begin() { this.len = this.pickLength(); this.phase = 'aim'; }
  seatsChanged() {
    const full = this.full();
    if (full && this.phase === 'waiting' && !this.room.screen) this.begin(); // (a hosted room waits for Start)
    else if (!full && this.phase !== 'waiting') this.reset('waiting');
    this.dirty = true;
  }

  message(c, m) {
    const s = c.seat, host = c.id === this.room.host;
    if (m.a === 'start') { if (host && this.phase === 'waiting' && this.full()) this.begin(); return; }
    if (s !== 0 && s !== 1 && !(host && m.a === 'rematch')) return;
    if (m.a === 'throw') {
      if (this.phase !== 'aim' || this.turn !== s) return;
      const p = Number(m.p), aim = Number(m.aim);
      if (!Number.isFinite(p) || !Number.isFinite(aim)) return;
      // height 0..1 (older clients sent style 'slide' / 'lob' instead)
      const h = Number.isFinite(Number(m.h)) && m.h !== null && m.h !== '' ? Math.max(0, Math.min(1, Number(m.h))) : PH.heightOf(m.style === 'lob' ? 'lob' : 'slide');
      const bag = { id: this.bags.length, by: s };
      const rand = [this.rng(), this.rng(), this.rng()];
      const inning = this.inning;
      this.phase = 'throwing'; // physics running
      this.dirty = true;
      const apply = (res, pileN) => {
        if (this.phase !== 'throwing' || this.inning !== inning) return; // reset while we were busy
        this.pile.n = pileN;
        this.bags = res.bags;
        this.thrown[s]++;
        this.last = { n: ++this.n, by: s, id: bag.id, h, frames: res.frames, result: res.result, pushed: this.pushedSummary(res) };
        this.phase = 'flying';
        this.timer = 0;
        this.flyTime = res.frames.length / PH.SIM.FPS + 0.8;
        this.dirty = true;
      };
      const job = { bags: this.bags, bag, p, aim, h, rand, pile: this.pile.n };
      if (this.sync) {
        const seq = rand.slice(); const pile = { n: job.pile };
        apply(PH.simulateThrow(job.bags, bag, p, aim, h, () => (seq.length ? seq.shift() : 0.5), pile), pile.n);
      } else {
        simulateAsync(job).then((r) => {
          if (r.ok) apply(r.res, r.pile);
          else { console.error('cornhole sim failed', r.error); if (this.phase === 'throwing') { this.phase = 'aim'; this.dirty = true; } }
        });
      }
    } else if (m.a === 'rematch' && this.phase === 'over') {
      this.first = 1 - this.first;
      this.reset('aim');
    }
  }

  // what happened to bags that were already out (knocked in / knocked off)
  pushedSummary(res) {
    const out = [];
    for (const b of res.bags) {
      if (b.id === res.bags.length - 1) continue;
      const before = this.prevStates && this.prevStates[b.id];
      if (before && before !== b.st) out.push({ id: b.id, by: b.by, from: before, to: b.st });
    }
    this.prevStates = Object.fromEntries(res.bags.map((b) => [b.id, b.st]));
    return out;
  }

  tick(dt) {
    if (this.phase === 'flying') {
      this.timer += dt;
      if (this.timer < this.flyTime) return;
      if (this.thrown[0] >= RULES.BAGS && this.thrown[1] >= RULES.BAGS) {
        const t = PH.inningPoints(this.bags);
        const diff = t.pts[0] - t.pts[1];
        const to = diff > 0 ? 0 : diff < 0 ? 1 : -1;
        if (to >= 0) this.score[to] += Math.abs(diff);
        this.tally = { inning: this.inning, ...t, gain: Math.abs(diff), to };
        this.phase = 'tally';
        this.timer = 0;
      } else {
        const other = 1 - this.turn;
        this.turn = this.thrown[other] < RULES.BAGS ? other : this.turn;
        this.phase = 'aim';
      }
      this.dirty = true;
    } else if (this.phase === 'tally') {
      this.timer += dt;
      if (this.timer < RULES.TALLY_TIME) return;
      const [a, b] = this.score;
      const w = this.len.win ? this.score.findIndex((v) => v >= this.len.win)
        : this.inning >= this.len.rounds && a !== b ? (a > b ? 0 : 1) : -1;
      if (w >= 0) { this.phase = 'over'; this.winner = w; this.dirty = true; return; }
      this.prevStates = null;
      this.startInning(this.tally.to >= 0 ? this.tally.to : this.inningFirst);
    }
  }

  view() {
    const last = this.last && {
      n: this.last.n, by: this.last.by, id: this.last.id, h: this.last.h, result: this.last.result, pushed: this.last.pushed,
      frames: this.phase === 'flying' ? this.last.frames : undefined,
    };
    return {
      phase: this.phase,
      turn: this.turn,
      score: this.score,
      inning: this.inning,
      thrown: this.thrown,
      bagsPer: RULES.BAGS,
      win: this.len.win || null,
      rounds: this.len.rounds || null,
      bags: this.bags.map((b) => ({ id: b.id, by: b.by, st: b.st, p: enc(b.pts) })),
      live: PH.inningPoints(this.bags),
      last,
      tally: this.phase === 'tally' || this.phase === 'over' ? this.tally : null,
      winner: this.winner,
      dims: { B: PH.B, BAG: PH.BAG, FPS: PH.SIM.FPS, AIM_MAX: PH.AIM_MAX, RELEASE: PH.RELEASE, HEIGHT: PH.HEIGHT, SPEED: PH.SPEED, G: PH.G },
    };
  }
}

module.exports = {
  meta: { id: 'cornhole', name: 'Cornhole', icon: '🎯', min: 2, max: 2, sharedView: true, category: 'party',
    settings: { length: { label: 'Game length', def: String(RULES.WIN), options: [
      { v: '21', label: 'To 21', long: 'First to 21 (standard)' }, { v: '11', label: 'To 11', long: 'First to 11' },
      { v: 'r4', label: '4 rounds', long: '4 rounds, highest score wins' }, { v: 'r8', label: '8 rounds', long: '8 rounds, highest score wins' }] } },
    blurb: '3D, regulation board. Pick your height and power; push bags in, knock theirs off.' },
  create: (room, opts) => new Cornhole(room, opts),
  shutdown,
  RULES,
};
