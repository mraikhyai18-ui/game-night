'use strict';
// Reaction duel for 2-8. Wait for GO, tap first. Tapping early (including on the fake-out)
// is a false start. Each phone times its own reaction from the moment it shows GO, so a
// slightly slower Wi-Fi link doesn't decide the winner.

const TARGET = 5; // default; the host can pick another
const TARGET_CHOICES = [3, 5, 7, 10];
const MIN_HUMAN_MS = 100; // faster than this is a guess, as in sprint starts

class QuickDraw {
  constructor(room, opts = {}) {
    this.room = room;
    this.rng = opts.rng || Math.random;
    this.n = 0;
    this.toLobby();
  }

  toLobby() {
    this.phase = 'lobby';
    this.scores = new Map();
    this.result = null;
    this.round = 0;
    this.winner = null;
    this.dirty = true;
  }

  seated() { return this.room.seats.filter(Boolean); }
  isAway(id) { return this.seated().some((c) => c.id === id && c.away); } // lost their connection: they sit out, and keep their score
  stuck() { return this.seated().filter((c) => !c.away).length < 2; }

  seatsChanged() {
    const ids = new Set(this.seated().map((c) => c.id));
    if (this.inPlay) for (const id of [...this.inPlay]) if (!ids.has(id)) this.inPlay.delete(id);
    if (this.phase !== 'lobby' && this.phase !== 'over' && ids.size < 2) this.toLobby();
  }

  // round wins needed, from the host's setting (rooms in tests have no settings: the default)
  pickTarget() {
    const t = Number(this.room.settings && this.room.settings.target);
    return TARGET_CHOICES.includes(t) ? t : TARGET;
  }

  start() {
    this.target = this.pickTarget();
    this.scores = new Map(this.seated().map((c) => [c.id, 0]));
    this.round = 0;
    this.winner = null;
    this.startRound();
  }

  startRound() {
    this.round++;
    this.phase = 'wait';
    this.timer = 0;
    this.goAt = 1.5 + this.rng() * 3.5;
    this.fakeAt = this.rng() < 0.35 ? 0.6 + this.rng() * Math.max(0.2, this.goAt - 1.6) : -1;
    this.fakeShown = false;
    this.inPlay = new Set(this.seated().filter((c) => !c.away).map((c) => c.id));
    for (const id of this.inPlay) if (!this.scores.has(id)) this.scores.set(id, 0);
    this.taps = new Map();
    this.n++;
    this.dirty = true;
  }

  message(c, m) {
    if (m.a === 'start') {
      if (c.id !== this.room.host) return;
      if (this.phase !== 'lobby' && this.phase !== 'over') return;
      if (this.seated().length < 2) { this.room.toast(c, 'Need at least 2 players'); return; }
      this.start();
      return;
    }
    if (m.a === 'tap') {
      if (!this.inPlay || !this.inPlay.has(c.id) || this.taps.has(c.id)) return;
      if (this.phase === 'wait' || this.phase === 'fake') {
        this.taps.set(c.id, { fs: true });
      } else if (this.phase === 'go') {
        let ms = Number(m.ms);
        const serverMs = this.timer * 1000;
        if (!Number.isFinite(ms) || ms < 0 || ms > serverMs + 250) ms = serverMs; // sanity bound
        this.taps.set(c.id, ms < MIN_HUMAN_MS ? { fs: true, ms } : { ms });
      }
    }
  }

  resolve() {
    let best = null;
    for (const [id, t] of this.taps) if (!t.fs && (!best || t.ms < best.ms)) best = { id, ms: t.ms };
    if (best) this.scores.set(best.id, (this.scores.get(best.id) || 0) + 1);
    const nameOf = (id) => (this.room.members.find((m) => m.id === id) || {}).name || 'Player';
    const rows = [...this.inPlay].map((id) => {
      const t = this.taps.get(id);
      return { id, name: nameOf(id), ms: t && !t.fs ? Math.round(t.ms) : null, fs: !!(t && t.fs), none: !t };
    }).sort((a, b) => (a.ms ?? 1e9) - (b.ms ?? 1e9));
    this.result = { n: this.n, winner: best ? best.id : null, rows };
    const champ = [...this.scores].find(([, s]) => s >= this.target);
    this.phase = champ ? 'over' : 'result';
    if (champ) this.winner = champ[0];
    this.timer = 0;
    this.dirty = true;
  }

  tick(dt) {
    if (this.phase === 'wait' || this.phase === 'fake' || this.phase === 'go') {
      this.timer += dt;
      if (this.phase === 'wait' && this.fakeAt >= 0 && !this.fakeShown && this.timer >= this.fakeAt) {
        this.phase = 'fake'; this.fakeShown = true; this.fakeUntil = this.timer + 0.7; this.dirty = true;
      } else if (this.phase === 'fake' && this.timer >= this.fakeUntil) {
        this.phase = 'wait'; this.dirty = true;
      }
      if (this.phase === 'wait' && this.timer >= this.goAt) {
        this.phase = 'go'; this.timer = 0; this.dirty = true;
      }
      const allIn = this.inPlay.size > 0 && [...this.inPlay].every((id) => this.taps.has(id) || this.isAway(id));
      if (allIn || (this.phase === 'go' && this.timer >= 2.5)) this.resolve();
    } else if (this.phase === 'result') {
      this.timer += dt;
      if (this.timer >= 3.2) this.startRound();
    }
  }

  view() {
    return {
      phase: this.phase,
      n: this.n,
      round: this.round,
      target: this.phase === 'lobby' ? this.pickTarget() : this.target,
      inPlay: this.inPlay ? [...this.inPlay] : [],
      tapped: this.taps ? [...this.taps.keys()] : [],
      scores: [...this.scores].map(([id, score]) => ({ id, score })),
      result: this.result,
      winner: this.winner,
    };
  }
}

module.exports = {
  meta: { id: 'quickdraw', name: 'Quick Draw', icon: '🤠', min: 2, max: 8, hostStart: true, sharedView: true,
    settings: { target: { label: 'First to', hint: 'round wins', def: TARGET,
      options: TARGET_CHOICES.map((v) => ({ v, label: String(v), long: `First to ${v} round wins` })) } },
    blurb: 'Wait for green. Tap first. Jump the gun and you sit out.' },
  create: (room, opts) => new QuickDraw(room, opts),
};
