'use strict';
// Kithba (كذبة, "a lie"): a Fibbage-style bluffing game with true facts (Bahrain, Hollywood, Bollywood, TV, animated films, football,
// car logos, geography, proverbs, general trivia; the host picks the categories).
// Each question: everyone writes a convincing lie for the blank -> all lies + the truth are shown
// -> everyone picks what they think is true. You score for finding the truth and for every
// player who falls for your lie. 3 rounds: x1, x2, then a single Final Kithba at x3.

const QUESTIONS = require('./kithba-questions');
const { CATEGORIES, IDS: CAT_IDS, catOf } = require('./kithba-categories');
const { UsedSet } = require('./play-history');
const { isHere, moveOn } = require('./away');

// The host picks how many rounds (3 questions each) come before the Final Kithba.
// Round 1 is worth x1, every later round x2, the final x3.
const ROUND_CHOICES = [1, 2, 3, 4];
const DEFAULT_ROUNDS = 2;
const buildRounds = (k) => [
  ...Array.from({ length: k }, (_, i) => ({ name: `Round ${i + 1}`, n: 3, mult: i ? 2 : 1 })),
  { name: 'Final Kithba', n: 1, mult: 3, final: true },
];
const ROUNDS = buildRounds(DEFAULT_ROUNDS); // the default game (tests use it)
const POINTS = { TRUTH: 1000, FOOL: 500 };
const TIME = { INTRO: 4, LIE: 60, PICK: 30, STEP: 3.4, TRUTH_STEP: 4.2, SCORES: 6 };
const MAX_LIE = 40;

// ---------- answer matching (shared with the admin page) ----------
const { norm, key, isTruthy } = require('./kithba-match');
const tidy = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_LIE);

class Kithba {
  constructor(room, opts = {}) {
    this.room = room;
    this.rng = opts.rng || Math.random;
    this.speed = opts.speed || 1; // tests run the clock faster
    // where questions come from: fixed list (tests), the admin's live store, or the built-in bank
    this.source = opts.questions ? () => opts.questions : opts.kithbaStore ? () => opts.kithbaStore.bank() : () => QUESTIONS;
    this.fillerSource = opts.kithbaStore ? () => opts.kithbaStore.fillers() : () => QUESTIONS;
    // questions played recently: shared by every room and kept on disk when the server passes a history
    this.used = opts.history ? opts.history.for('kithba') : new UsedSet();
    this.cats = null; // categories the host picked (null = all of them)
    this.rounds = ROUNDS;
    this.n = 0;
    this.phase = 'lobby';
    this.scores = new Map();
    this.names = new Map();
    this.dirty = true;
  }

  t(k) { return TIME[k] / this.speed; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  seated() { return this.room.seats.filter(Boolean); }
  nameOf(id) { const m = this.room.members.find((x) => x.id === id); if (m) this.names.set(id, m.name); return this.names.get(id) || 'Player'; }

  // the round plan from the host's setting (rooms in tests have no settings: the default)
  roundPlan() {
    const k = Number(this.room.settings && this.room.settings.rounds);
    return buildRounds(ROUND_CHOICES.includes(k) ? k : DEFAULT_ROUNDS);
  }

  // ---------- flow ----------
  pickQuestions() {
    const ROUNDS = this.rounds;
    // A game needs 7 questions. If the active list is shorter (e.g. "only mine" with a few of your
    // own), top it up with switched-on built-ins, used only after every one of yours.
    const need = ROUNDS.reduce((n, r) => n + r.n, 0);
    const inCats = (q) => !this.cats || this.cats.includes(catOf(q));
    this.bank = this.source().filter(inCats);
    const fillers = new Set();
    const topUp = (list) => {
      for (const q of this.shuffle(list.filter((x) => !this.bank.some((b) => b.id === x.id)))) {
        if (this.bank.length >= need) break;
        this.bank.push(q); fillers.add(q.id);
      }
    };
    // too few in the chosen categories: top up from the same categories first, then any category
    topUp(this.fillerSource().filter(inCats));
    topUp(this.fillerSource());
    topUp(QUESTIONS.filter(inCats));
    topUp(QUESTIONS); // last resort: everything switched off and too few of your own
    const ownFinal = this.bank.some((q) => q.final && !fillers.has(q.id));
    const hasFinal = this.bank.some((q) => q.final);
    const fresh = (pred) => {
      let pool = this.bank.filter((q) => pred(q) && !this.used.has(q.id));
      if (!pool.length) { // all played: bring back the older half, so the most recent stay out a while longer
        const ids = this.bank.filter(pred).map((q) => q.id).filter((id) => this.used.has(id));
        this.used.release(ids, Math.max(1, Math.ceil(ids.length / 2)));
        pool = this.bank.filter((q) => pred(q) && !this.used.has(q.id));
        if (!pool.length) pool = this.bank.filter(pred);
      }
      // shuffle, then keep your own questions ahead of any filler
      return this.shuffle(pool.slice()).sort((a, b) => (fillers.has(a.id) ? 1 : 0) - (fillers.has(b.id) ? 1 : 0));
    };
    // choose the final round first, so a "final-worthy" question isn't used up in round 1
    const order = ROUNDS.map((r, i) => i).sort((a, b) => (ROUNDS[b].final ? 1 : 0) - (ROUNDS[a].final ? 1 : 0));
    const picked = ROUNDS.map(() => []);
    const taken = (q) => picked.some((list) => list.some((x) => x.id === q.id));
    for (const ri of order) {
      const r = ROUNDS[ri];
      const finalOk = (q) => q.final && (!ownFinal || !fillers.has(q.id));
      const pool = fresh((q) => (r.final && hasFinal ? finalOk(q) : true) && !taken(q));
      // ordinary rounds save the final-worthy questions for later finals (yours still come before fillers)
      if (!r.final) pool.sort((a, b) => ((fillers.has(a.id) ? 2 : 0) + (a.final ? 1 : 0)) - ((fillers.has(b.id) ? 2 : 0) + (b.final ? 1 : 0)));
      for (let i = 0; i < r.n; i++) {
        const q = pool.find((x) => !taken(x)) || fresh((x) => !taken(x))[0];
        picked[ri].push(q);
        this.used.add(q.id);
      }
    }
    return picked.flatMap((list, round) => list.map((q) => ({ q, round })));
  }

  // what the lobby shows: every category that has questions right now, and which are picked
  catInfo() {
    const counts = new Map();
    for (const q of this.source()) counts.set(catOf(q), (counts.get(catOf(q)) || 0) + 1);
    const list = CATEGORIES.filter((c) => counts.get(c.id)).map((c) => ({ ...c, n: counts.get(c.id), on: !this.cats || this.cats.includes(c.id) }));
    const chosen = list.filter((c) => c.on).reduce((n, c) => n + c.n, 0);
    return { list, all: !this.cats, chosen, short: chosen < this.roundPlan().reduce((n, r) => n + r.n, 0) };
  }

  start() {
    this.scores = new Map(this.seated().map((m) => [m.id, 0]));
    this.stats = new Map(); // id -> { fooled, truths, likes }
    this.bestLie = null;    // { text, by:[ids], likes }
    this.rounds = this.roundPlan();
    this.plan = this.pickQuestions();
    this.qi = -1;
    this.nextQuestion();
  }

  stat(id) { if (!this.stats.has(id)) this.stats.set(id, { fooled: 0, truths: 0, likes: 0, fooledBy: 0 }); return this.stats.get(id); }

  nextQuestion() {
    this.qi++;
    if (this.qi >= this.plan.length) { this.finish(); return; }
    const { q, round } = this.plan[this.qi];
    const newRound = this.qi === 0 || this.plan[this.qi - 1].round !== round;
    this.cur = {
      q, round, mult: this.rounds[round].mult,
      players: this.seated().map((m) => m.id),
      lies: new Map(),       // id -> text
      picks: new Map(),      // id -> option id
      likes: new Map(),      // id -> Set(option id)
      suggest: new Map(),    // id -> [house lies]
      options: null,
      reveal: [], step: -1,
    };
    for (const id of this.cur.players) if (!this.scores.has(id)) this.scores.set(id, 0);
    this.phase = newRound ? 'intro' : 'lie';
    this.timer = newRound ? this.t('INTRO') : this.t('LIE');
    this.n++;
    this.dirty = true;
  }

  buildOptions() {
    const c = this.cur, q = c.q;
    const opts = [];
    const byKey = new Map();
    for (const [id, text] of c.lies) {
      const k = key(text);
      if (byKey.has(k)) { byKey.get(k).authors.push(id); continue; }
      const o = { text, authors: [id], house: false, truth: false };
      byKey.set(k, o); opts.push(o);
    }
    opts.push({ text: q.a, authors: [], house: false, truth: true });
    // pad with the house's own lies so even a small game has a real choice
    const want = Math.max(4, Math.min(9, opts.length + (c.players.length <= 3 ? 2 : 1)));
    for (const h of this.shuffle(q.house.slice())) {
      if (opts.length >= want) break;
      if (byKey.has(key(h)) || isTruthy(h, q)) continue;
      byKey.set(key(h), true);
      opts.push({ text: h, authors: [], house: true, truth: false });
    }
    this.shuffle(opts).forEach((o, i) => { o.id = i; });
    c.options = opts;
  }

  score() {
    const c = this.cur, m = c.mult;
    const gain = new Map(c.players.map((id) => [id, 0]));
    const add = (id, p) => { if (gain.has(id) || this.scores.has(id)) gain.set(id, (gain.get(id) || 0) + p); };
    const steps = [];
    const pickersOf = (o) => [...c.picks].filter(([, opt]) => opt === o.id).map(([id]) => id);
    // reveal the lies people fell for (least popular first), then the truth
    const fooled = c.options.filter((o) => !o.truth && pickersOf(o).length)
      .sort((a, b) => pickersOf(a).length - pickersOf(b).length);
    for (const o of fooled) {
      const pickers = pickersOf(o);
      for (const a of o.authors) { add(a, POINTS.FOOL * m * pickers.length); this.stat(a).fooled += pickers.length; }
      for (const p of pickers) this.stat(p).fooledBy++;
      steps.push({ kind: o.house ? 'house' : 'lie', id: o.id, text: o.text, pickers, authors: o.authors, pts: o.house ? 0 : POINTS.FOOL * m * pickers.length });
    }
    const truth = c.options.find((o) => o.truth);
    const finders = pickersOf(truth);
    for (const p of finders) { add(p, POINTS.TRUTH * m); this.stat(p).truths++; }
    steps.push({ kind: 'truth', id: truth.id, text: truth.text, pickers: finders, authors: [], pts: POINTS.TRUTH * m });
    for (const [id, g] of gain) this.scores.set(id, (this.scores.get(id) || 0) + g);
    // likes feed the "crowd favourite" award and the lie of the game
    for (const o of c.options) {
      if (o.truth || o.house) continue;
      const likes = [...c.likes.values()].filter((s) => s.has(o.id)).length;
      for (const a of o.authors) this.stat(a).likes += likes;
      if (likes && (!this.bestLie || likes > this.bestLie.likes)) this.bestLie = { text: o.text, by: o.authors.slice(), likes, q: c.q.q };
    }
    c.gain = Object.fromEntries(gain);
    c.reveal = steps;
    c.step = 0;
  }

  finish() {
    this.phase = 'over';
    this.cur = null;
    const ranking = [...this.scores].sort((a, b) => b[1] - a[1]);
    const best = (f) => { let top = null; for (const [id, s] of this.stats) if (f(s) > 0 && (!top || f(s) > f(top[1]))) top = [id, s]; return top ? { id: top[0], n: f(top[1]) } : null; };
    this.awards = {
      liar: best((s) => s.fooled),
      sleuth: best((s) => s.truths),
      fan: best((s) => s.likes),
      gullible: best((s) => s.fooledBy),
    };
    this.ranking = ranking.map(([id, s]) => ({ id, name: this.nameOf(id), score: s }));
    this.dirty = true;
  }

  // ---------- people who are away (phone locked, or in another app) ----------
  missing() { // who still has to answer
    const done = this.phase === 'lie' ? this.cur.lies : this.phase === 'pick' ? this.cur.picks : null;
    return done ? this.seated().filter((m) => this.cur.players.includes(m.id) && !done.has(m.id)) : [];
  }
  stuck() { // everyone here has answered, and there are too few of them to play on without the others
    const m = this.cur ? this.missing() : [];
    return m.length > 0 && !m.some(isHere) && this.seated().filter(isHere).length < 2;
  }
  resumed() { if (this.cur && this.missing().length) this.timer = Math.max(this.timer, 20 / this.speed); } // time to answer for whoever just got back

  // ---------- events ----------
  seatsChanged() {
    for (const m of this.room.members) this.names.set(m.id, m.name);
    if (this.phase === 'lobby' || this.phase === 'over') { this.dirty = true; return; }
    const ids = new Set(this.seated().map((m) => m.id));
    if (ids.size < 2) { this.phase = 'lobby'; this.cur = null; this.dirty = true; return; }
    if (this.cur) this.cur.players = this.cur.players.filter((id) => ids.has(id)); // leavers stop holding things up
    this.dirty = true;
  }

  message(c, m) {
    const toast = (msg) => this.room.toast(c, msg);
    if (m.a === 'start') {
      if (c.id !== this.room.host) return;
      if (this.phase !== 'lobby' && this.phase !== 'over') return;
      if (this.seated().length < 2) { toast('Need at least 2 players'); return; }
      this.start();
      return;
    }
    if (m.a === 'cats') { // host picks the categories in the lobby or between games
      if (c.id !== this.room.host || (this.phase !== 'lobby' && this.phase !== 'over')) return;
      const avail = new Set(this.catInfo().list.map((x) => x.id));
      const want = Array.isArray(m.cats) ? [...new Set(m.cats.map(String))].filter((id) => CAT_IDS.has(id) && avail.has(id)) : [];
      if (!want.length) { toast('Pick at least one category'); return; }
      this.cats = want.length === avail.size ? null : want;
      this.dirty = true;
      return;
    }
    if (m.a === 'skip') { // host can hurry things along if someone's gone quiet
      if (c.id !== this.room.host || !this.cur) return;
      if (['intro', 'lie', 'pick'].includes(this.phase)) this.timer = 0;
      return;
    }
    const cur = this.cur;
    if (!cur || !cur.players.includes(c.id)) return;
    if (m.a === 'lie' && this.phase === 'lie') {
      const text = tidy(m.text);
      if (!text) { toast('Type a lie first'); return; }
      if (isTruthy(text, cur.q)) { toast('Wallah, that\'s the truth (or too close)! Write a lie.'); return; }
      cur.lies.set(c.id, text);
      this.dirty = true;
    } else if (m.a === 'lieforme' && this.phase === 'lie') {
      const taken = new Set([...cur.lies.values()].map(key));
      const pool = this.shuffle(cur.q.house.filter((h) => !taken.has(key(h)) && !isTruthy(h, cur.q)));
      cur.suggest.set(c.id, pool.slice(0, 3));
      this.dirty = true;
    } else if (m.a === 'pick' && this.phase === 'pick') {
      const o = cur.options.find((x) => x.id === Number(m.opt));
      if (!o) return;
      if (o.authors.includes(c.id)) { toast('That\'s your own lie!'); return; }
      cur.picks.set(c.id, o.id);
      this.dirty = true;
    } else if (m.a === 'like' && (this.phase === 'pick' || this.phase === 'reveal')) {
      const o = cur.options && cur.options.find((x) => x.id === Number(m.opt));
      if (!o || o.authors.includes(c.id)) return; // likes on the truth are kept (so they don't give it away) but never counted
      if (!cur.likes.has(c.id)) cur.likes.set(c.id, new Set());
      const s = cur.likes.get(c.id);
      if (s.has(o.id)) s.delete(o.id); else s.add(o.id);
      this.dirty = true;
    }
  }

  tick(dt) {
    if (!this.cur || this.phase === 'over' || this.phase === 'lobby') return;
    const c = this.cur;
    this.timer -= dt;
    const secs = Math.ceil(Math.max(0, this.timer));
    if (secs !== this.lastSecs) { this.lastSecs = secs; this.dirty = true; }
    switch (this.phase) {
      case 'intro':
        if (this.timer <= 0) { this.phase = 'lie'; this.timer = this.t('LIE'); this.dirty = true; }
        break;
      case 'lie':
        if (this.timer <= 0 || moveOn(this, this.missing(), dt)) {
          this.buildOptions();
          this.phase = 'pick'; this.timer = this.t('PICK'); this.dirty = true;
        }
        break;
      case 'pick':
        if (this.timer <= 0 || moveOn(this, this.missing(), dt)) {
          this.score();
          this.phase = 'reveal';
          this.timer = c.reveal[0].kind === 'truth' ? this.t('TRUTH_STEP') : this.t('STEP');
          this.dirty = true;
        }
        break;
      case 'reveal':
        if (this.timer <= 0) {
          c.step++;
          if (c.step >= c.reveal.length) { this.phase = 'scores'; this.timer = this.t('SCORES'); }
          else this.timer = c.reveal[c.step].kind === 'truth' ? this.t('TRUTH_STEP') : this.t('STEP');
          this.dirty = true;
        }
        break;
      case 'scores':
        if (this.timer <= 0) this.nextQuestion();
        break;
    }
  }

  view(cl) {
    const me = cl ? cl.id : -1;
    const base = { phase: this.phase, n: this.n };
    const board = [...this.scores].map(([id, s]) => ({ id, name: this.nameOf(id), score: s })).sort((a, b) => b.score - a.score);
    if (this.phase === 'lobby') return { ...base, board, cats: this.catInfo() };
    if (this.phase === 'over') {
      const aw = {};
      for (const [k, v] of Object.entries(this.awards || {})) if (v) aw[k] = { name: this.nameOf(v.id), id: v.id, n: v.n };
      return { ...base, ranking: this.ranking, awards: aw, cats: this.catInfo(), bestLie: this.bestLie && { ...this.bestLie, by: this.bestLie.by.map((id) => this.nameOf(id)) } };
    }
    const c = this.cur;
    const r = this.rounds[c.round];
    const v = {
      ...base,
      round: { name: r.name, mult: r.mult, i: c.round, final: !!r.final, qi: this.qi, of: this.plan.length,
        qInRound: this.plan.slice(0, this.qi + 1).filter((p) => p.round === c.round).length, nInRound: r.n },
      q: c.q.q,
      cat: (({ name, icon }) => ({ name, icon }))(CATEGORIES.find((x) => x.id === catOf(c.q))),
      left: Math.max(0, Math.ceil(this.timer)),
      playing: c.players.includes(me),
      players: c.players.map((id) => ({ id, name: this.nameOf(id), score: this.scores.get(id) || 0,
        done: this.phase === 'lie' ? c.lies.has(id) : this.phase === 'pick' ? c.picks.has(id) : false })),
      board,
      myLie: c.lies.get(me) || null,
      suggest: this.phase === 'lie' ? c.suggest.get(me) || [] : [],
      points: { truth: POINTS.TRUTH * r.mult, fool: POINTS.FOOL * r.mult },
    };
    if (this.phase === 'pick' || this.phase === 'reveal' || this.phase === 'scores') {
      v.options = c.options.map((o) => ({ id: o.id, text: o.text, mine: o.authors.includes(me) }));
      v.myPick = c.picks.has(me) ? c.picks.get(me) : null;
      v.myLikes = c.likes.has(me) ? [...c.likes.get(me)] : [];
    }
    if (this.phase === 'reveal' || this.phase === 'scores') {
      const upto = this.phase === 'scores' ? c.reveal.length : c.step + 1;
      v.reveal = c.reveal.slice(0, upto).map((s) => ({ ...s, pickers: s.pickers.map((id) => this.nameOf(id)), pickerIds: s.pickers, authors: s.authors.map((id) => this.nameOf(id)), authorIds: s.authors }));
      v.answer = this.phase === 'scores' || c.reveal[c.step].kind === 'truth' ? c.q.a : null;
    }
    if (this.phase === 'scores') {
      v.gain = c.gain;
      v.src = c.q.src;
      // the house lies that nobody picked, so people can see what else was on the table
      v.unpicked = c.options.filter((o) => !o.truth && !c.reveal.some((s) => s.id === o.id)).map((o) => ({ text: o.text, authors: o.authors.map((id) => this.nameOf(id)), house: o.house }));
    }
    return v;
  }
}

module.exports = {
  meta: { id: 'kithba', name: 'Kithba', icon: '🤥', min: 2, max: 8, hostStart: true, category: 'party', tv: true,
    settings: { rounds: { label: 'Rounds', hint: '3 questions each, then the Final Kithba', def: DEFAULT_ROUNDS,
      options: ROUND_CHOICES.map((v) => ({ v, label: String(v), long: `${v} round${v > 1 ? 's' : ''} + Final (${v * 3 + 1} questions)` })) } },
    blurb: 'Fibbage-style bluffing. Bahrain, Hollywood, Bollywood, TV, cartoons, football, car logos & more.' },
  create: (room, opts) => new Kithba(room, opts),
  _test: { isTruthy, norm, key, ROUNDS, buildRounds, POINTS, TIME, QUESTIONS },
};
