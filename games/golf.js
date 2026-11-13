'use strict';
// Golf (9 holes, or a Wild Three): solo or 2-8 players on the same course, each playing their own ball
// at their own pace while everyone's scorecard fills in live. Computer golfers can join.
// The course comes from a seed: "Today's course" is the same for everyone on the same day.
// Course generation and the shot physics live in golf-course.js.

const C = require('./golf-course');

const TIME = { BOT_THINK: 1.1, AUTO_NEXT: 20 };
const LABELS = { '-4': 'Condor', '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' };
const label = (strokes, par) => (strokes === 1 ? 'Hole in one!' : LABELS[strokes - par] || `+${strokes - par}`);
const VENUE_CHOICES = ['daily', 'random', ...C.VENUE_IDS];

function today() { // the host computer's local date
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

class Golf {
  constructor(room, opts = {}) {
    this.room = room;
    this.rng = opts.rng || Math.random;
    this.today = opts.today || today;
    this.n = 0;
    this.clock = 0;
    this.phase = 'lobby';
    this.players = new Map();
    this.names = new Map();
    this.feed = [];
    this.dirty = true;
  }

  setting(k, def) { const s = this.room.settings; return s && s[k] !== undefined ? s[k] : def; }
  seated() { return this.room.seats.filter(Boolean); }
  member(id) { return this.room.members.find((m) => m.id === id); }
  nameOf(id) { const m = this.member(id); if (m) this.names.set(id, m.name); return this.names.get(id) || 'Player'; }

  // which course: today's (same for everyone today), a random one, or a random one at a chosen venue
  courseOpts() {
    const holes = Number(this.setting('holes', 9)) === 3 ? 3 : 9;
    const v = String(this.setting('course', 'daily'));
    if (v === 'daily') return { seed: `daily-${this.today()}-${holes}`, holes, daily: true };
    const seed = `r-${Math.floor(this.rng() * 1e9)}`;
    return { seed, holes, venue: C.VENUES[v] ? v : undefined };
  }

  start() {
    const o = this.courseOpts();
    this.course = C.generateCourse(o);
    this.course.daily = !!o.daily;
    this.course.date = o.daily ? this.today() : null;
    this.players = new Map();
    for (const m of this.seated()) this.addPlayer(m.id);
    this.feed = [];
    this.phase = 'play';
    this.ranking = null;
    this.n++;
    this.dirty = true;
  }

  addPlayer(id) {
    const p = { id, hole: 0, card: [], done: false, shotN: 0, rng: C.rngFor(`${this.course.seed}-${id}-${this.n}`) };
    this.resetHole(p);
    this.players.set(id, p);
    this.nameOf(id);
  }
  resetHole(p) {
    const h = this.course.holes[p.hole];
    p.ball = { x: h.tee[0], y: h.tee[1], lie: 'tee' };
    p.strokes = 0;
    p.trail = [[h.tee[0], h.tee[1]]];
    p.holeDone = null;
    p.pending = null;
    p.shot = null;
    p.busyUntil = 0;
    p.thinkAt = this.clock + TIME.BOT_THINK;
  }

  hit(p, shot) {
    const h = this.course.holes[p.hole];
    const t0 = this.clock;
    const r = C.simulateShot(h, p.ball, shot, t0, p.rng);
    p.shotN++;
    const dur = r.frames.length ? r.frames[r.frames.length - 1][3] : 0.5;
    p.shot = { n: p.shotN, from: [p.ball.x, p.ball.y], frames: r.frames, at: t0, dur, club: shot.club, quality: r.quality, events: r.events, carry: r.carry, penalty: r.penalty };
    p.pending = r;
    p.busyUntil = t0 + dur + 0.35;
    this.dirty = true;
  }

  // the ball has stopped: count the stroke, then see whether the hole is over
  commit(p) {
    const r = p.pending, h = this.course.holes[p.hole];
    p.pending = null;
    p.strokes += 1 + r.penalty;
    p.ball = { x: r.end[0], y: r.end[1], lie: r.lie };
    p.trail.push([r.end[0], r.end[1]]);
    const who = this.nameOf(p.id);
    let done = null;
    if (r.holed) done = { strokes: p.strokes, putts: 0, how: p.strokes === 1 ? 'ace' : 'holed' };
    else if (r.lie === 'green') { const putts = C.puttsFor(h, r.end); p.strokes += putts; done = { strokes: p.strokes, putts, how: 'green' }; }
    else if (p.strokes >= h.par + 3) { p.strokes = h.par + 4; done = { strokes: p.strokes, putts: 0, how: 'pickup' }; }
    if (r.events.includes('water') || r.events.includes('lava')) this.say(`${who} found the ${r.events.includes('lava') ? 'lava' : 'water'} on ${h.n}`);
    if (done) {
      done.label = label(done.strokes, h.par);
      done.toPar = done.strokes - h.par;
      p.holeDone = done;
      p.card[p.hole] = done.strokes;
      p.nextAt = this.clock + TIME.AUTO_NEXT;
      p.thinkAt = this.clock + 2.5; // a computer golfer moves on after a moment
      if (done.how === 'ace') this.say(`⛳ ${who}: HOLE IN ONE on ${h.n}!`);
      else if (done.toPar < 0) this.say(`${who}: ${done.label.toLowerCase()} on ${h.n}`);
      if (p.hole === this.course.holes.length - 1) p.done = true;
    }
    this.dirty = true;
  }

  nextHole(p) {
    if (!p.holeDone) return;
    if (p.hole >= this.course.holes.length - 1) { p.done = true; p.holeDone = null; this.checkOver(); this.dirty = true; return; }
    p.hole++;
    this.resetHole(p);
    this.dirty = true;
  }

  say(text) { this.feed.push({ t: this.clock, text }); if (this.feed.length > 12) this.feed.shift(); }

  checkOver() {
    const here = new Set(this.seated().map((m) => m.id));
    const active = [...this.players.values()].filter((p) => here.has(p.id));
    if (!active.length || !active.every((p) => p.done && !p.holeDone)) return;
    this.finish();
  }
  finish() {
    const par = (p) => this.course.holes.slice(0, p.card.length).reduce((a, h) => a + h.par, 0);
    const rows = [...this.players.values()].map((p) => ({ id: p.id, name: this.nameOf(p.id), total: p.card.reduce((a, b) => a + (b || 0), 0), holes: p.card.length, toPar: p.card.reduce((a, b) => a + (b || 0), 0) - par(p), card: p.card }));
    rows.sort((a, b) => b.holes - a.holes || a.toPar - b.toPar);
    this.ranking = rows;
    this.phase = 'over';
    this.n++;
    this.dirty = true;
  }

  seatsChanged() {
    for (const m of this.room.members) this.names.set(m.id, m.name);
    if (this.phase === 'play') {
      for (const m of this.seated()) if (!this.players.has(m.id)) this.addPlayer(m.id); // late arrivals start at hole 1
      if (!this.seated().length) { this.phase = 'lobby'; }
      else this.checkOver();
    }
    this.dirty = true;
  }

  message(cl, m) {
    if (m.a === 'start') {
      if (cl.id !== this.room.host || (this.phase !== 'lobby' && this.phase !== 'over')) return;
      if (!this.seated().length) return;
      this.start();
      return;
    }
    if (this.phase !== 'play') return;
    if (m.a === 'end' && cl.id === this.room.host) { this.finish(); return; } // the host can call it a day
    const p = this.players.get(cl.id);
    if (!p || p.done && !p.holeDone) return;
    if (m.a === 'shot') {
      if (p.pending || p.holeDone || this.clock < p.busyUntil) return;
      const aim = Number(m.aim);
      if (!Number.isFinite(aim) || !C.CLUB[m.club]) return;
      this.hit(p, { aim, club: m.club, p: Math.max(0, Math.min(C.METER.MAX, Number(m.p) || 0)) });
    } else if (m.a === 'next') this.nextHole(p);
  }

  botPlay(p) {
    if (p.holeDone) { if (this.clock >= p.thinkAt) { this.nextHole(p); p.thinkAt = this.clock + TIME.BOT_THINK; } return; }
    if (p.done || p.pending || this.clock < p.busyUntil || this.clock < p.thinkAt) return;
    const h = this.course.holes[p.hole];
    const plan = C.planShot(h, p.ball, this.clock);
    plan.p = Math.max(0.05, Math.min(C.METER.MAX, plan.p + (p.rng() - 0.5) * 0.07)); // nobody times it perfectly
    plan.aim += (p.rng() - 0.5) * 0.03;
    this.hit(p, plan);
    p.thinkAt = p.busyUntil + TIME.BOT_THINK;
  }

  tick(dt) {
    if (this.phase !== 'play') return;
    this.clock += dt;
    for (const p of this.players.values()) {
      if (p.pending && this.clock >= p.busyUntil) this.commit(p);
      const m = this.member(p.id);
      if (m && m.bot) this.botPlay(p);
      else if (p.holeDone && this.clock >= p.nextAt) this.nextHole(p); // keep things moving if someone wanders off
    }
    this.checkOver();
  }

  view(cl) {
    const me = cl ? cl.id : -1;
    const base = { phase: this.phase, n: this.n, now: Math.round(this.clock * 100) / 100 };
    if (this.phase === 'lobby') return base;
    const mine = this.players.get(me);
    const players = [...this.players.values()].map((p) => {
      const o = { id: p.id, name: this.nameOf(p.id), hole: p.hole, strokes: p.strokes, card: p.card, done: p.done && !p.holeDone, bot: !!(this.member(p.id) || {}).bot,
        toPar: p.card.reduce((a, b, i) => a + (b || 0) - this.course.holes[i].par, 0), total: p.card.reduce((a, b) => a + (b || 0), 0) };
      // other golfers on my hole: where their ball is, and their shot in flight
      if (mine && p.id !== me && p.hole === mine.hole && !p.done) { o.ball = p.pending ? null : [p.ball.x, p.ball.y]; if (p.shot && this.clock - p.shot.at < p.shot.dur + 1) o.shot = p.shot; }
      return o;
    });
    const v = { ...base, course: this.course, players, feed: this.feed.filter((f) => this.clock - f.t < 30).map((f) => f.text), host: this.room.host };
    if (mine) {
      v.me = { hole: mine.hole, ball: mine.ball, strokes: mine.strokes, card: mine.card, done: mine.done && !mine.holeDone, holeDone: mine.holeDone, trail: mine.trail,
        busy: !!mine.pending || this.clock < mine.busyUntil, shot: mine.shot };
    }
    if (this.phase === 'over') v.ranking = this.ranking;
    return v;
  }
}

module.exports = {
  meta: { id: 'golf', name: 'Golf', icon: '⛳', min: 1, max: 8, hostStart: true, bots: true, category: 'party', tv: true,
    settings: {
      holes: { label: 'Holes', def: 9, options: [{ v: 9, label: '9 holes', long: '9 holes' }, { v: 3, label: 'Wild Three', long: 'Wild Three (3 holes)' }] },
      course: { label: 'Course', hint: 'today\'s is the same for everyone today', def: 'daily', options: VENUE_CHOICES.map((v) => ({ v, label: v === 'daily' ? 'Today\'s' : v === 'random' ? 'Random' : C.VENUES[v].name, long: v === 'daily' ? 'Today\'s course' : v === 'random' ? 'A random course' : `A random ${C.VENUES[v].name} course` })) },
    },
    blurb: 'Nine holes, solo or together. Pick a club, tap to aim, stop the swing meter. Wind, water, gusts and more.' },
  create: (room, opts) => new Golf(room, opts),
  _test: { Golf, label, today, TIME },
};
