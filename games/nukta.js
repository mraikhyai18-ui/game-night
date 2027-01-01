'use strict';
// Nukta (نكتة, "a joke"): a Quiplash-style party game.
// Rounds 1 and 2: every player gets two prompts, and every prompt goes to exactly two players.
// Their answers then go head to head and everyone else votes for the funnier one.
// The points for a matchup are split by vote share. Winning every vote is a "NUKTA!" and earns a bonus.
// Final round, "The Last Nukta": everyone answers the same prompt and gets 3 votes to hand out.

const PROMPTS = require('./nukta-prompts');
const { UsedSet } = require('./play-history');
const { CATEGORIES, IDS: CAT_IDS, ADULT, DEFAULT_ON, catOf } = require('./nukta-categories');
const { isHere, moveOn } = require('./away');

// The host picks how many head-to-head rounds come before The Last Nukta.
// Round 1 is worth x1, every later round x2, the final x3.
const ROUND_CHOICES = [1, 2, 3, 4];
const DEFAULT_ROUNDS = 2;
const buildRounds = (k) => [
  ...Array.from({ length: k }, (_, i) => ({ name: `Round ${i + 1}`, mult: i ? 2 : 1 })),
  { name: 'The Last Nukta', mult: 3, final: true },
];
const ROUNDS = buildRounds(DEFAULT_ROUNDS); // the default game (tests use it)
const POINTS = { MATCH: 1000, WIN: 100, NUKTA: 250, FORFEIT: 500, FINAL_VOTE: 100 };
const TIME = { INTRO: 4, WRITE: 90, VOTE: 20, RESULT: 7, SHORT: 4.5, SCORES: 7, FWRITE: 60, FVOTE: 30, FRESULT: 12 };
const MAX_ANSWER = 45;
const FINAL_VOTES = 3;
const FALLBACK = ['A suspiciously warm samboosa', 'My uncle\'s Corolla', 'Karak, obviously', 'Free parking', 'The AC remote', 'Traffic on the causeway',
  'A very confused camel', 'Grandma\'s WhatsApp voice note', 'Forty missed calls', 'A pigeon with a plan', 'Sand. Everywhere.', 'The neighbour\'s goat'];

const tidy = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER);
// two answers "jinx" when they are the same once case, punctuation and spacing are ignored
const { key } = require('./nukta-store'); // the same rule the admin page uses for duplicates

class Nukta {
  constructor(room, opts = {}) {
    this.room = room;
    this.rng = opts.rng || Math.random;
    this.speed = opts.speed || 1;           // tests run the clock faster
    // where prompts come from: a fixed list (tests), the admin's live store, or the built-in bank
    this.source = opts.prompts ? () => opts.prompts : opts.nuktaStore ? () => opts.nuktaStore.bank() : () => PROMPTS;
    this.fillerSource = opts.nuktaStore ? () => opts.nuktaStore.fillers() : () => PROMPTS;
    this.botDelay = opts.botDelay ?? 2.5;   // seconds before a computer player answers or votes
    // prompts played recently: shared by every room and kept on disk when the server passes a history
    this.used = opts.history ? opts.history.for('nukta') : new UsedSet();
    this.gameUsed = new Set();  // within the current game
    this.n = 0;
    this.phase = 'lobby';
    this.scores = new Map();
    this.names = new Map();
    this.cats = DEFAULT_ON.slice(); // categories the host picked; Spicy starts switched off
    this.rounds = ROUNDS;
    this.dirty = true;
  }

  t(k) { return TIME[k] / this.speed; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  seated() { return this.room.seats.filter(Boolean); }
  member(id) { return this.room.members.find((x) => x.id === id); }
  isBot(id) { const m = this.member(id); return !!(m && m.bot); }
  nameOf(id) { const m = this.member(id); if (m) this.names.set(id, m.name); return this.names.get(id) || 'Player'; }
  stat(id) { if (!this.stats.has(id)) this.stats.set(id, { wins: 0, nuktas: 0, votes: 0, safety: 0 }); return this.stats.get(id); }
  setPhase(p, timerKey) { this.phase = p; this.timer = this.t(timerKey); this.elapsed = 0; this.n++; this.dirty = true; }

  // Prompts not used recently in this room. If the active list is too short (e.g. "only mine" with a
  // few of your own), top up with switched-on built-ins, used only after every one of yours.
  // For the final round, prompts marked "Last Nukta" go first.
  // Only the chosen categories are used; if they run short, other categories top up, but an adult
  // (Spicy) prompt is never used unless the host switched Spicy on.
  takePrompts(k, final = false) {
    const inCats = (p) => this.cats.includes(catOf(p));
    const allowed = (p) => inCats(p) || !ADULT.has(catOf(p));
    const ids = new Set();
    const tier = (list) => list.filter((p) => !ids.has(p.id) && allowed(p)).filter((p) => (ids.add(p.id), true));
    const bank = tier(this.source().filter(inCats));
    const tiers = [
      tier(this.fillerSource().filter(inCats)),
      tier(PROMPTS.filter(inCats)),      // only if the chosen built-ins are switched off on the admin page
      tier(this.source()),               // then other categories
      tier(this.fillerSource()),
      tier(PROMPTS),
    ];
    const avail = (list) => list.filter((p) => !this.gameUsed.has(p.id)); // never twice in one game
    const fresh = (list) => this.shuffle(avail(list).filter((p) => !this.used.has(p.id)));
    // your own prompts come back round (the longest-ago played first) before any built-in filler is used
    const want = Math.min(k, avail(bank).length);
    if (fresh(bank).length < want) this.used.release(avail(bank).map((p) => p.id), want - fresh(bank).length);
    // ordinary rounds save "Last Nukta" prompts for later finals (within each tier, so yours still come first)
    const order = (list) => (final ? list : [...list.filter((p) => !p.final), ...list.filter((p) => p.final)]);
    const all = () => [bank, ...tiers].flatMap((t) => order(fresh(t)));
    let pool = all();
    if (pool.length < k) { // everything allowed has been played: bring back the longest-ago ones
      this.used.release([bank, ...tiers].flatMap(avail).map((p) => p.id), k - pool.length);
      pool = all();
    }
    if (final) pool.sort((a, b) => (b.final ? 1 : 0) - (a.final ? 1 : 0)); // stable: "Last Nukta" prompts first
    const out = pool.slice(0, k);
    for (const p of out) { this.used.add(p.id); this.gameUsed.add(p.id); }
    return out;
  }

  // "No offense" prompts are about someone in the room: {name} becomes a player who isn't answering it
  personalise(p, authors) {
    if (!/\{name\}/i.test(p.q + (p.safe || []).join(' '))) return p;
    const seated = this.seated();
    const others = seated.filter((m) => !authors.includes(m.id));
    const pool = others.length ? others : seated;
    const who = pool.length ? pool[Math.floor(this.rng() * pool.length)].name : 'your friend';
    const fill = (t) => String(t).replace(/\{name\}/gi, who);
    return { ...p, q: fill(p.q), safe: (p.safe || []).map(fill), about: who };
  }

  // the round plan from the host's setting (rooms in tests have no settings: the default)
  roundPlan() {
    const k = Number(this.room.settings && this.room.settings.rounds);
    return buildRounds(ROUND_CHOICES.includes(k) ? k : DEFAULT_ROUNDS);
  }

  // what the lobby shows: every category that has prompts right now, and which are picked
  catInfo() {
    const counts = new Map();
    for (const p of this.source()) counts.set(catOf(p), (counts.get(catOf(p)) || 0) + 1);
    const list = CATEGORIES.filter((c) => counts.get(c.id)).map((c) => ({ id: c.id, name: c.name, icon: c.icon, adult: ADULT.has(c.id), n: counts.get(c.id), on: this.cats.includes(c.id) }));
    const chosen = list.filter((c) => c.on).reduce((n, c) => n + c.n, 0);
    const need = (this.roundPlan().length - 1) * Math.max(3, this.seated().length) + 1; // one prompt per player per round, plus the final
    return { list, chosen, short: chosen < need, spicy: list.some((c) => c.adult && c.on) };
  }

  // ---------- flow ----------
  start() {
    this.scores = new Map(this.seated().map((m) => [m.id, 0]));
    this.stats = new Map();
    this.best = null; // best answer of the game: { text, by, q, votes }
    this.gameUsed = new Set();
    this.rounds = this.roundPlan();
    // choose the final prompt first, so a "Last Nukta" prompt isn't used up in round 1
    [this.finalPrompt] = this.takePrompts(1, true);
    this.round = -1;
    this.nextRound();
  }

  nextRound() {
    this.round++;
    if (this.round >= this.rounds.length) { this.finish(); return; }
    const r = this.rounds[this.round];
    const players = this.shuffle(this.seated().map((m) => m.id));
    for (const id of players) if (!this.scores.has(id)) this.scores.set(id, 0);
    if (r.final) {
      const p = this.personalise(this.finalPrompt || this.takePrompts(1, true)[0], []);
      this.cur = { final: true, mult: r.mult, p, players, answers: new Map(), safety: new Set(), votes: new Map(), entries: null };
    } else {
      // a ring: prompt i goes to player i and player i+1, so everyone gets exactly two prompts
      const n = players.length;
      const ps = this.takePrompts(n);
      const matches = ps.map((p, i) => ({ p: this.personalise(p, [players[i], players[(i + 1) % n]]), a: players[i], b: players[(i + 1) % n], ans: {}, safe: {} }));
      this.cur = { final: false, mult: r.mult, players, matches, mi: -1, queue: null };
    }
    this.setPhase('intro', 'INTRO');
  }

  tasksOf(id) {
    const c = this.cur;
    if (!c) return [];
    if (c.final) return c.players.includes(id) ? [{ mi: 0, q: c.p.q, answer: c.answers.get(id) || null }] : [];
    return c.matches.map((m, mi) => ({ m, mi })).filter(({ m }) => m.a === id || m.b === id)
      .map(({ m, mi }) => ({ mi, q: m.p.q, answer: m.ans[id] || null }));
  }
  doneWriting(id) { return this.tasksOf(id).every((t) => t.answer); }

  // ---------- the head-to-head rounds ----------
  endWriting() {
    const c = this.cur;
    // what kind of matchup each one is, now that the answers are in
    c.queue = [];
    c.matches.forEach((m, i) => {
      const A = m.ans[m.a], B = m.ans[m.b];
      if (!A && !B) return; // nobody answered: skip it
      m.kind = !A || !B ? 'forfeit' : key(A) === key(B) ? 'jinx' : 'vote';
      m.votes = new Map();
      c.queue.push(i);
    });
    c.qi = -1;
    this.nextMatch();
  }

  nextMatch() {
    const c = this.cur;
    c.qi++;
    if (c.qi >= c.queue.length) { this.setPhase('scores', 'SCORES'); return; }
    c.mi = c.queue[c.qi];
    const m = c.matches[c.mi];
    if (m.kind === 'vote' && this.voters(m).length) this.setPhase('vote', 'VOTE');
    else { this.resolve(m); this.setPhase('result', 'SHORT'); }
  }

  // everyone in the room except the two authors and the TV screens: players, watchers and computer players
  voters(m) { return this.room.members.filter((x) => !x.watchOnly && x.id !== m.a && x.id !== m.b).map((x) => x.id); }

  resolve(m) {
    const c = this.cur, mult = c.mult;
    const res = { va: 0, vb: 0, pa: 0, pb: 0, winner: null, nukta: null, kind: m.kind, votersA: [], votersB: [] };
    if (m.kind === 'forfeit') {
      const w = m.ans[m.a] ? 'a' : 'b';
      res.winner = w;
      res[w === 'a' ? 'pa' : 'pb'] = POINTS.FORFEIT * mult;
    } else if (m.kind === 'vote') {
      for (const [voter, side] of m.votes) (side === 'a' ? res.votersA : res.votersB).push(voter);
      res.va = res.votersA.length; res.vb = res.votersB.length;
      const total = res.va + res.vb;
      if (total) {
        res.pa = Math.round((POINTS.MATCH * mult * res.va) / total);
        res.pb = Math.round((POINTS.MATCH * mult * res.vb) / total);
      }
      if (res.va !== res.vb) {
        res.winner = res.va > res.vb ? 'a' : 'b';
        res[res.winner === 'a' ? 'pa' : 'pb'] += POINTS.WIN * mult;
        // NUKTA!: every vote went one way (needs at least 2 votes, so a 3-player game isn't all bonuses)
        if (Math.min(res.va, res.vb) === 0 && total >= 2) { res.nukta = res.winner; res[res.winner === 'a' ? 'pa' : 'pb'] += POINTS.NUKTA * mult; }
      }
    } // jinx: identical answers, nobody scores
    for (const [side, id] of [['a', m.a], ['b', m.b]]) {
      const pts = side === 'a' ? res.pa : res.pb;
      this.scores.set(id, (this.scores.get(id) || 0) + pts);
      const s = this.stat(id);
      s.votes += side === 'a' ? res.va : res.vb;
      if (res.winner === side) s.wins++;
      if (res.nukta === side) s.nuktas++;
      const votes = side === 'a' ? res.va : res.vb;
      if (votes && (!this.best || votes > this.best.votes)) this.best = { text: m.ans[id], by: id, q: m.p.q, votes };
    }
    m.res = res;
  }

  // ---------- the final round ----------
  endFinalWriting() {
    const c = this.cur;
    const byKey = new Map();
    const entries = [];
    for (const [id, text] of c.answers) {
      const k = key(text);
      if (byKey.has(k)) { const e = byKey.get(k); e.authors.push(id); e.jinx = true; continue; }
      const e = { text, authors: [id], jinx: false };
      byKey.set(k, e); entries.push(e);
    }
    this.shuffle(entries).forEach((e, i) => { e.id = i; });
    c.entries = entries;
    const votable = entries.filter((e) => !e.jinx);
    if (votable.length >= 2) this.setPhase('fvote', 'FVOTE');
    else this.endFinalVoting();
  }

  finalVoters() { return this.room.members.filter((x) => !x.watchOnly).map((x) => x.id); }
  finalQuota(id) { // up to 3 votes, never more than the answers you're allowed to vote for
    return Math.min(FINAL_VOTES, this.cur.entries.filter((e) => !e.jinx && !e.authors.includes(id)).length);
  }

  endFinalVoting() {
    const c = this.cur;
    for (const e of c.entries) {
      e.voters = [...c.votes].filter(([, set]) => set.has(e.id)).map(([id]) => id);
      e.pts = e.jinx ? 0 : e.voters.length * POINTS.FINAL_VOTE * c.mult;
      for (const a of e.authors) {
        this.scores.set(a, (this.scores.get(a) || 0) + e.pts);
        this.stat(a).votes += e.voters.length;
      }
      if (!e.jinx && e.voters.length && (!this.best || e.voters.length > this.best.votes)) this.best = { text: e.text, by: e.authors[0], q: c.p.q, votes: e.voters.length };
    }
    c.entries.sort((x, y) => y.voters.length - x.voters.length);
    this.setPhase('fresult', 'FRESULT');
  }

  finish() {
    this.phase = 'over';
    this.cur = null;
    this.n++;
    this.ranking = [...this.scores].sort((a, b) => b[1] - a[1]).map(([id, s]) => ({ id, name: this.nameOf(id), score: s }));
    const top = (f) => { let best = null; for (const [id, s] of this.stats) if (f(s) > 0 && (!best || f(s) > f(best[1]))) best = [id, s]; return best ? { id: best[0], n: f(best[1]) } : null; };
    this.awards = { nukta: top((s) => s.nuktas), crowd: top((s) => s.votes), wins: top((s) => s.wins), safe: top((s) => s.safety) };
    this.dirty = true;
  }

  // ---------- people who are away (phone locked, or in another app) ----------
  missing() { // who still has to answer or vote
    const c = this.cur, people = (ids, done) => ids.map((id) => this.member(id)).filter((m) => m && !done(m.id));
    const writers = () => c.players.filter((id) => this.member(id) && this.member(id).seat >= 0);
    switch (this.phase) {
      case 'write': return people(writers(), (id) => this.doneWriting(id));
      case 'vote': return people(this.voters(c.matches[c.mi]), (id) => c.matches[c.mi].votes.has(id));
      case 'fwrite': return people(writers(), (id) => c.answers.has(id));
      case 'fvote': return people(this.finalVoters(), (id) => (c.votes.get(id) || new Set()).size >= this.finalQuota(id));
      default: return [];
    }
  }
  stuck() { // everyone here is done, and there are too few of them to play on without the others
    const m = this.cur ? this.missing() : [];
    return m.length > 0 && !m.some(isHere) && this.seated().filter(isHere).length < 3;
  }
  resumed() { if (this.cur && this.missing().length) this.timer = Math.max(this.timer, 20 / this.speed); } // time to answer for whoever just got back

  // ---------- events ----------
  seatsChanged() {
    for (const m of this.room.members) this.names.set(m.id, m.name);
    if (this.phase === 'lobby' || this.phase === 'over') { this.dirty = true; return; }
    if (this.seated().length < 3) {
      this.phase = 'lobby'; this.cur = null; this.dirty = true;
      for (const m of this.room.members) if (!m.bot) this.room.toast(m, 'Not enough players left: back to the lobby');
      return;
    }
    this.dirty = true;
  }

  message(cl, msg) {
    const toast = (s) => this.room.toast(cl, s);
    if (msg.a === 'start') {
      if (cl.id !== this.room.host || (this.phase !== 'lobby' && this.phase !== 'over')) return;
      if (this.seated().length < 3) { toast('Nukta needs at least 3 players (computer players count)'); return; }
      this.start();
      return;
    }
    if (msg.a === 'cats') { // the host picks the prompt categories in the lobby or between games
      if (cl.id !== this.room.host || (this.phase !== 'lobby' && this.phase !== 'over')) return;
      const avail = new Set(this.catInfo().list.map((x) => x.id));
      const want = Array.isArray(msg.cats) ? [...new Set(msg.cats.map(String))].filter((id) => CAT_IDS.has(id) && avail.has(id)) : [];
      if (!want.length) { toast('Pick at least one category'); return; }
      this.cats = want;
      this.dirty = true;
      return;
    }
    if (msg.a === 'skip') { // the host can hurry things along
      if (cl.id === this.room.host && this.cur && ['intro', 'write', 'vote', 'fwrite', 'fvote'].includes(this.phase)) this.timer = 0;
      return;
    }
    const c = this.cur;
    if (!c) return;
    if ((msg.a === 'answer' || msg.a === 'safety') && (this.phase === 'write' || this.phase === 'fwrite')) {
      const task = this.tasksOf(cl.id).find((t) => t.mi === Number(msg.mi));
      if (!task) return;
      let text = msg.a === 'safety' ? this.safetyFor(cl.id, task.mi) : tidy(msg.text);
      if (!text) { toast('Write something first'); return; }
      if (msg.a === 'safety') this.stat(cl.id).safety++;
      this.setAnswer(cl.id, task.mi, text);
    } else if (msg.a === 'vote' && this.phase === 'vote') {
      const m = c.matches[c.mi];
      if (!this.voters(m).includes(cl.id) || (msg.side !== 'a' && msg.side !== 'b')) return;
      m.votes.set(cl.id, msg.side);
      this.dirty = true;
    } else if (msg.a === 'fvote' && this.phase === 'fvote') {
      const e = c.entries.find((x) => x.id === Number(msg.id));
      if (!e || e.jinx) return;
      if (e.authors.includes(cl.id)) { toast('You can\'t vote for your own answer'); return; }
      if (!c.votes.has(cl.id)) c.votes.set(cl.id, new Set());
      const set = c.votes.get(cl.id);
      if (set.has(e.id)) set.delete(e.id);
      else if (set.size < this.finalQuota(cl.id)) set.add(e.id);
      else { toast(`You only get ${FINAL_VOTES} votes. Tap one to take it back.`); return; }
      this.dirty = true;
    }
  }

  setAnswer(id, mi, text) {
    const c = this.cur;
    if (c.final) c.answers.set(id, text); else c.matches[mi].ans[id] = text;
    this.dirty = true;
  }

  // a safety quip that won't jinx with what the other player already wrote
  safetyFor(id, mi) {
    const c = this.cur;
    const p = c.final ? c.p : c.matches[mi].p;
    const taken = new Set(c.final ? [...c.answers.values()].map(key) : Object.values(c.matches[mi].ans).map(key));
    const side = c.final ? 0 : c.matches[mi].a === id ? 0 : 1;
    const options = [p.safe[side], p.safe[1 - side], ...this.shuffle(FALLBACK.slice())];
    return options.find((s) => s && !taken.has(key(s))) || FALLBACK[0];
  }

  botsAct() {
    const c = this.cur;
    const bots = this.room.members.filter((x) => x.bot);
    if (!bots.length || this.elapsed < this.botDelay / this.speed) return;
    if (this.phase === 'write' || this.phase === 'fwrite') {
      for (const b of bots) for (const t of this.tasksOf(b.id)) if (!t.answer) this.setAnswer(b.id, t.mi, this.safetyFor(b.id, t.mi));
    } else if (this.phase === 'vote') {
      const m = c.matches[c.mi];
      for (const b of bots) if (this.voters(m).includes(b.id) && !m.votes.has(b.id)) { m.votes.set(b.id, this.rng() < 0.5 ? 'a' : 'b'); this.dirty = true; }
    } else if (this.phase === 'fvote') {
      for (const b of bots) {
        if (c.votes.has(b.id)) continue;
        const ok = this.shuffle(c.entries.filter((e) => !e.jinx && !e.authors.includes(b.id)));
        c.votes.set(b.id, new Set(ok.slice(0, this.finalQuota(b.id)).map((e) => e.id)));
        this.dirty = true;
      }
    }
  }

  tick(dt) {
    if (!this.cur || this.phase === 'lobby' || this.phase === 'over') return;
    const c = this.cur;
    this.timer -= dt;
    this.elapsed += dt;
    const secs = Math.ceil(Math.max(0, this.timer));
    if (secs !== this.lastSecs) { this.lastSecs = secs; this.dirty = true; }
    this.botsAct();
    switch (this.phase) {
      case 'intro':
        if (this.timer <= 0) this.setPhase(c.final ? 'fwrite' : 'write', c.final ? 'FWRITE' : 'WRITE');
        break;
      case 'write':
        if (this.timer <= 0 || moveOn(this, this.missing(), dt)) this.endWriting();
        break;
      case 'vote': {
        const m = c.matches[c.mi];
        if (this.timer <= 0 || (this.voters(m).length && moveOn(this, this.missing(), dt))) { this.resolve(m); this.setPhase('result', 'RESULT'); }
        break;
      }
      case 'result':
        if (this.timer <= 0) this.nextMatch();
        break;
      case 'scores':
        if (this.timer <= 0) this.nextRound();
        break;
      case 'fwrite':
        if (this.timer <= 0 || moveOn(this, this.missing(), dt)) this.endFinalWriting();
        break;
      case 'fvote':
        if (this.timer <= 0 || moveOn(this, this.missing(), dt)) this.endFinalVoting();
        break;
      case 'fresult':
        if (this.timer <= 0) this.nextRound();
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
      for (const [k, v] of Object.entries(this.awards || {})) if (v) aw[k] = { id: v.id, name: this.nameOf(v.id), n: v.n };
      return { ...base, ranking: this.ranking, awards: aw, cats: this.catInfo(), best: this.best && { ...this.best, by: this.nameOf(this.best.by) } };
    }
    const c = this.cur, r = this.rounds[this.round];
    const v = {
      ...base, board,
      round: { name: r.name, mult: r.mult, final: !!r.final, i: this.round },
      left: Math.max(0, Math.ceil(this.timer)),
      total: this.timer > 0 ? Math.round(TIME[{ intro: 'INTRO', write: 'WRITE', vote: 'VOTE', result: 'RESULT', scores: 'SCORES', fwrite: 'FWRITE', fvote: 'FVOTE', fresult: 'FRESULT' }[this.phase]] / this.speed) : 0,
      playing: c.players.includes(me),
      points: { match: POINTS.MATCH * r.mult, nukta: POINTS.NUKTA * r.mult, vote: POINTS.FINAL_VOTE * r.mult },
    };
    if (this.phase === 'write' || this.phase === 'fwrite' || this.phase === 'intro') {
      v.tasks = this.tasksOf(me); // only my own prompts and answers
      v.players = c.players.map((id) => ({ id, name: this.nameOf(id), done: this.phase !== 'intro' && this.doneWriting(id) }));
      if (c.final) v.q = c.p.q;
    }
    if (!c.final && (this.phase === 'vote' || this.phase === 'result')) {
      const m = c.matches[c.mi];
      const reveal = this.phase === 'result';
      v.match = {
        no: c.qi + 1, of: c.queue.length, q: m.p.q, kind: m.kind,
        a: m.ans[m.a] || null, b: m.ans[m.b] || null,
        mine: m.a === me ? 'a' : m.b === me ? 'b' : null,
        canVote: this.phase === 'vote' && this.voters(m).includes(me),
        myVote: m.votes && m.votes.has(me) ? m.votes.get(me) : null,
        voted: this.phase === 'vote' ? m.votes.size : undefined, voters: this.phase === 'vote' ? this.voters(m).length : undefined,
      };
      if (reveal && m.res) { // authors and who voted for what are only shown after voting
        const res = m.res;
        Object.assign(v.match, {
          authorA: this.nameOf(m.a), authorB: this.nameOf(m.b), idA: m.a, idB: m.b,
          res: { ...res, votersA: res.votersA.map((id) => this.nameOf(id)), votersB: res.votersB.map((id) => this.nameOf(id)) },
        });
      }
    }
    if (c.final && (this.phase === 'fvote' || this.phase === 'fresult')) {
      v.q = c.p.q;
      const mine = c.votes.get(me) || new Set();
      v.final = {
        quota: this.phase === 'fvote' ? this.finalQuota(me) : 0,
        canVote: this.phase === 'fvote' && !(cl && cl.watchOnly),
        myVotes: [...mine],
        entries: c.entries.map((e) => {
          const o = { id: e.id, text: e.text, jinx: e.jinx, mine: e.authors.includes(me) };
          if (this.phase === 'fresult') Object.assign(o, { authors: e.authors.map((id) => this.nameOf(id)), authorIds: e.authors, votes: e.voters.length, pts: e.pts });
          return o;
        }),
        votedCount: [...c.votes.values()].filter((s) => s.size).length, voters: this.finalVoters().length,
      };
    }
    if (this.phase === 'scores') v.gainRound = this.round;
    return v;
  }
}

module.exports = {
  meta: { id: 'nukta', name: 'Nukta', icon: '😂', min: 3, max: 8, hostStart: true, bots: true, category: 'party', tv: true,
    settings: { rounds: { label: 'Rounds', hint: 'head to head, then The Last Nukta', def: DEFAULT_ROUNDS,
      options: ROUND_CHOICES.map((v) => ({ v, label: String(v), long: `${v} round${v > 1 ? 's' : ''} + The Last Nukta` })) } },
    blurb: 'Quiplash-style: write the funniest answer, then vote head to head.' },
  create: (room, opts) => new Nukta(room, opts),
  _test: { ROUNDS, buildRounds, POINTS, TIME, PROMPTS, FALLBACK, key, tidy, CATEGORIES },
};
