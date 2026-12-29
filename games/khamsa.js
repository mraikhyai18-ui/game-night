'use strict';
// Khamsa (خمسة, "five"): playing cards, chips and a 10x10 board, for 2-12 people in two or three teams.
//  - Two standard decks (104 cards). Every card except the Jacks has two squares on the board, well apart. The board is
//    laid out in order so a card is easy to find, or shuffled if the host prefers. The four corners are free: they
//    count for everybody.
//  - Your turn: play a card, put a chip on one of its squares, draw a card. A red Jack is wild: a chip on any empty
//    square. A black Jack removes an enemy chip. A card whose squares are both covered can be swapped, once a turn.
//  - Five of your team's chips in a line is a row, and black Jacks can't touch it. The next row may share one chip with
//    it. Two teams race to 2 rows, three teams to 1 (the host can change both).
//  - The teams take turns, and so do the players inside each team, so uneven teams still get equal turns. A team that's
//    short of players holds extra cards (in simulated games 2 against 1 went from 75% wins for the pair to about 60%).
//  - Last call: once nobody has room for another row, everyone gets one more turn (a black Jack can reopen the board).
//    Then the most rows wins, then the most fours in a row, then threes.
// Computer players fill empty seats, and take over anyone who leaves mid-game.

const { takesOver } = require('./away');
const SIZE = 10, CELLS = SIZE * SIZE, RUN = 5;
const SUITS = ['♥', '♠', '♦', '♣'];                   // red and black take turns, so the ordered board has clear bands
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], JACK = 10;
const DECK = SUITS.length * RANKS.length;            // a card is suit * 13 + rank, 0-51
const FREE = -1;                                     // on the board: a corner. In chips: an empty square
const GAP = 4;                                       // how far apart a card's two squares are, at least
const MAX_HAND = 9;                                  // what fits on a phone
const IDLE = 30;                                     // seconds before the host may have the computer play for someone
const TEAMS = [{ name: 'Blue', color: '#2ea8ff' }, { name: 'Yellow', color: '#ffc928' }, { name: 'Pink', color: '#ff72b6' }]; // never red or black: those are the cards

const rowOf = (c) => Math.floor(c / SIZE), colOf = (c) => c % SIZE;
const CORNER = new Set([0, SIZE - 1, CELLS - SIZE, CELLS - 1]);
const handSize = (players) => (players <= 2 ? 7 : players <= 4 ? 6 : players <= 6 ? 5 : players <= 9 ? 4 : 3);
// cards per player for each team, given the team sizes: a team with fewer players holds more each
function handSizes(sizes) {
  const base = handSize(sizes.reduce((a, b) => a + b, 0)), big = Math.max(...sizes);
  return sizes.map((n) => (n ? Math.min(MAX_HAND, base + Math.ceil((base * (big / n - 1)) / 2 - 0.5)) : base));
}
const suitOf = (card) => Math.floor(card / RANKS.length), rankOf = (card) => card % RANKS.length;
const isJack = (card) => rankOf(card) === JACK, isRed = (card) => suitOf(card) % 2 === 0;
const isWild = (card) => isJack(card) && isRed(card), isRemover = (card) => isJack(card) && !isRed(card);
const ON_BOARD = Array.from({ length: DECK }, (_, k) => k).filter((k) => !isJack(k)); // the 48 cards with squares
const cardName = (card) => `${RANKS[rankOf(card)]}${SUITS[suitOf(card)]}\ufe0e`; // the last character stops phones drawing the suit as an emoji
const shared = (a, b) => a.filter((c) => b.includes(c)).length;

// every straight run of `len` squares on the board
const runs = (len) => [[0, 1], [1, 0], [1, 1], [1, -1]].flatMap(([dr, dc], dir) => Array.from({ length: CELLS }, (_, c) => c)
  .filter((c) => rowOf(c) + dr * (len - 1) < SIZE && colOf(c) + dc * (len - 1) >= 0 && colOf(c) + dc * (len - 1) < SIZE)
  .map((c) => ({ dir, cells: Array.from({ length: len }, (_, k) => c + k * (dr * SIZE + dc)) })));
const FIVES = runs(RUN), FOURS = runs(4), THREES = runs(3);
const FIVES_AT = Array.from({ length: CELLS }, (_, c) => FIVES.filter((f) => f.cells.includes(c)));

function shuffle(a, rng) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const fullDeck = () => Array.from({ length: DECK * 2 }, (_, i) => i % DECK);

// the two squares of a card are at least GAP apart on either board
const farApart = (a, b) => Math.max(Math.abs(rowOf(a) - rowOf(b)), Math.abs(colOf(a) - colOf(b))) >= GAP;
// in order: all 48 cards by suit, A to K, over the top half; then the same again over the bottom half
function orderedBoard() {
  let k = 0;
  return Array.from({ length: CELLS }, (_, c) => (CORNER.has(c) ? FREE : ON_BOARD[k++ % ON_BOARD.length]));
}
// shuffled: a new arrangement every game
function shuffledBoard(rng) {
  const at = shuffle(Array.from({ length: CELLS }, (_, c) => c).filter((c) => !CORNER.has(c)), rng); // card k gets at[2k], at[2k+1]
  for (let b = 1; b < at.length; b += 2) {
    if (farApart(at[b - 1], at[b])) continue;
    // too close: trade one of them with a square from another pair, if that leaves both pairs far apart
    const from = Math.floor(rng() * at.length);
    for (let k = 0; k < at.length; k++) {
      const j = (from + k) % at.length;
      if (j !== b && j !== b - 1 && farApart(at[b - 1], at[j]) && farApart(at[j ^ 1], at[b])) { [at[b], at[j]] = [at[j], at[b]]; break; }
    }
  }
  const board = new Array(CELLS).fill(FREE);
  at.forEach((c, i) => { board[c] = ON_BOARD[i >> 1]; });
  return board;
}

class Khamsa {
  constructor(room, opts = {}) {
    this.room = room;
    this.rng = opts.rng || Math.random;
    this.botDelay = opts.botDelay ?? 1.2;
    this.phase = 'lobby';
    this.pick = new Map(); // which team each person is on (client id -> team), kept from game to game
    this.n = 0;            // counts moves, so phones can tell a new one from a repeat
    this.games = 0;
    this.first = -1;
    this.dirty = true;
  }

  // ---------- people and teams ----------
  setting(k, def = 'auto') { const s = this.room.settings; return String((s && s[k]) ?? def); }
  seated() { return this.room.seats.filter(Boolean); }
  member(seat) { return this.room.seats[seat] || null; }
  isAI(seat) { const m = this.member(seat); return !m || !!m.bot; }
  nameOf(seat) {
    const m = this.member(seat), p = this.players[seat];
    return this.phase === 'over' ? p.played : m ? m.name : `${p.name} (AI)`; // the results keep the names of the people who played
  }

  teamCount() {
    const n = this.seated().length, s = this.setting('teams');
    return n >= 3 && (s === '3' || (s === 'auto' && n === 3)) ? 3 : 2;
  }
  goalFor(teams) { const g = Number(this.setting('goal')); return g >= 1 && g <= 3 ? g : teams === 3 ? 1 : 2; }

  sizes(count) {
    const out = new Array(count).fill(0);
    for (const m of this.seated()) { const t = this.pick.get(m.id); if (t < count) out[t]++; }
    return out;
  }
  // give everyone a team. The teams people chose stay as they are, unless one is left empty or the number of teams changes
  syncTeams() {
    const here = this.seated(), count = this.teamCount(), level = count !== this.count;
    this.count = count;
    for (const id of [...this.pick.keys()]) if (!here.some((m) => m.id === id)) this.pick.delete(id);
    for (const m of here) {
      if (this.pick.get(m.id) < count) continue;
      this.pick.delete(m.id);
      const s = this.sizes(count);
      this.pick.set(m.id, s.indexOf(Math.min(...s)));
    }
    for (;;) {
      const s = this.sizes(count), big = Math.max(...s), small = Math.min(...s);
      if (big - small < 2 || (small > 0 && !level)) break;
      const mover = here.filter((m) => this.pick.get(m.id) === s.indexOf(big)).pop(); // the latest to arrive moves over
      this.pick.set(mover.id, s.indexOf(small));
    }
  }
  setTeam(id, team) {
    const old = this.pick.get(id), count = this.teamCount(), here = this.seated();
    if (old === undefined || !(team >= 0 && team < count) || team === old) return;
    this.pick.set(id, team);
    if (here.length === count) { // one each: taking someone's colour trades places with them
      const other = here.find((m) => m.id !== id && this.pick.get(m.id) === team);
      if (other) this.pick.set(other.id, old);
    }
  }

  // ---------- setup ----------
  start() {
    this.syncTeams();
    this.teams = this.teamCount();
    this.goal = this.goalFor(this.teams);
    this.players = {};
    this.roster = Array.from({ length: this.teams }, () => []); // each team's seats, in playing order
    this.room.seats.forEach((m, seat) => {
      if (!m) return;
      const team = this.pick.get(m.id);
      this.players[seat] = { seat, team, name: m.name.replace(/^🤖\s*/, ''), hand: [], fresh: -1, movedAt: this.n, ctrl: this.control(seat) };
      this.roster[team].push(seat);
    });
    this.board = this.setting('board', 'order') === 'mixed' ? shuffledBoard(this.rng) : orderedBoard();
    this.squares = Array.from({ length: DECK }, () => []); // a card's two squares (none for a Jack)
    this.board.forEach((card, c) => { if (card >= 0) this.squares[card].push(c); });
    this.chips = new Array(CELLS).fill(FREE);
    this.placedAt = new Array(CELLS).fill(0);
    this.lines = []; // finished rows: { team, cells }
    this.deck = shuffle(fullDeck(), this.rng);
    this.discard = [];
    const hands = handSizes(this.roster.map((r) => r.length));
    for (const p of Object.values(this.players)) for (let k = hands[p.team]; k > 0; k--) p.hand.push(this.draw());
    // the first team is drawn at random; after that they take it in turns to go first
    this.first = this.first < 0 ? Math.floor(this.rng() * this.teams) : (this.first + 1) % this.teams;
    this.games++;
    this.turn = 0;
    this.passes = 0;
    this.call = 0; // last call: turns left, or 0 when it's not on
    this.last = null;
    this.winner = -1;
    this.how = '';
    this.phase = 'play';
    this.beginTurn();
  }

  // whose turn it is `ahead` turns from now: teams alternate, and each team goes round its own players
  seatAt(ahead) {
    const k = this.turn + ahead, r = this.roster[(this.first + k) % this.teams];
    return r[(Math.floor(k / this.teams) + this.games) % r.length];
  }
  get cur() { return this.seatAt(0); }
  beginTurn() {
    this.swapped = false;
    this.age = 0;
    this.idle = false;
    this.wait = this.botDelay * (0.8 + this.rng() * 0.5);
    this.dirty = true;
  }
  draw() {
    if (!this.deck.length) { this.deck = shuffle(this.discard, this.rng); this.discard = []; }
    return this.deck.pop();
  }

  // ---------- rules ----------
  safe(c) { return this.lines.some((l) => l.cells.includes(c)); }
  // the squares a card can be played on right now
  targets(card, team) {
    if (isWild(card)) return this.chips.flatMap((k, c) => (k === FREE && !CORNER.has(c) ? [c] : []));
    if (isRemover(card)) return this.chips.flatMap((k, c) => (k !== FREE && k !== team && !this.safe(c) ? [c] : []));
    return this.squares[card].filter((c) => this.chips[c] === FREE);
  }
  isDead(card) { return !isJack(card) && this.squares[card].every((c) => this.chips[c] !== FREE); }
  canSwap(seat) { return seat === this.cur && !this.swapped && this.players[seat].hand.some((k) => this.isDead(k)); }
  isStuck(seat) {
    const p = this.players[seat];
    return seat === this.cur && !this.canSwap(seat) && !p.hand.some((k) => this.targets(k, p.team).length);
  }
  score(team) { return this.lines.filter((l) => l.team === team).length; }

  // could this five still become a row for the team? (it may share only one chip with each one they have)
  counts(team, cells) { return this.lines.every((l) => l.team !== team || shared(l.cells, cells) <= 1); }
  // the rows a chip on `cell` completes
  newLines(team, cell) {
    const mine = (c) => CORNER.has(c) || this.chips[c] === team;
    const out = [];
    for (let dir = 0; dir < 4; dir++) {
      const full = FIVES_AT[cell].filter((f) => f.dir === dir && f.cells.every(mine) && this.counts(team, f.cells));
      if (!full.length) continue;
      const before = full.find((f) => f.cells[RUN - 1] === cell), after = full.find((f) => f.cells[0] === cell);
      if (before && after) { out.push(before.cells, after.cells); continue; } // nine in a row, joined by this chip
      // six to eight in a row: lock the five that leaves the most towards another one
      const left = (five) => Math.max(0, ...FIVES.filter((f) => f.dir === dir && shared(f.cells, five.cells) === 1 && f.cells.every((c) => mine(c) || this.chips[c] === FREE))
        .map((f) => f.cells.filter(mine).length));
      out.push(full.reduce((a, b) => (left(b) > left(a) ? b : a)).cells);
    }
    return out;
  }

  // one move, checked. People and computer players both come through here. Returns what's wrong, or null.
  act(seat, m) {
    if (this.phase !== 'play') return 'No game is running';
    if (seat !== this.cur) return 'It\'s not your turn yet';
    const p = this.players[seat];
    if (m.a === 'pass') {
      if (!this.isStuck(seat)) return 'You still have a move';
      this.last = { n: ++this.n, seat, team: p.team, kind: 'pass' };
      if (++this.passes >= Object.keys(this.players).length) this.settle(); // nobody can move
      else this.endTurn(p);
      return null;
    }
    const card = Number(m.card), i = p.hand.indexOf(card);
    if (i < 0) return 'You don\'t have that card';
    if (m.a === 'swap') {
      if (!this.isDead(card)) return 'You can only swap a card when both its squares are covered';
      if (this.swapped) return 'You can swap one card a turn';
      this.swapped = true;
      this.last = { n: ++this.n, seat, team: p.team, kind: 'swap', card };
      this.replace(p, i);
      this.age = 0;
      return null;
    }
    if (m.a !== 'play') return 'Unknown move';
    const cell = Number(m.cell);
    if (!this.targets(card, p.team).includes(cell)) {
      if (isRemover(card)) return this.chips[cell] === p.team ? 'That\'s your own team\'s chip' : this.safe(cell) ? 'That chip is part of a finished row, so it\'s safe' : 'Pick an enemy chip';
      if (this.chips[cell] >= 0) return 'That square is taken';
      return isWild(card) ? 'Pick an empty square' : `${cardName(card)} doesn't go there`;
    }
    this.last = { n: ++this.n, seat, team: p.team, kind: isRemover(card) ? 'remove' : isWild(card) ? 'wild' : 'place', card, cell, on: this.board[cell], made: 0 };
    this.passes = 0;
    if (isRemover(card)) {
      this.last.from = this.chips[cell];
      this.chips[cell] = FREE;
    } else {
      this.chips[cell] = p.team;
      const made = this.newLines(p.team, cell);
      for (const cells of made) this.lines.push({ team: p.team, cells });
      this.last.made = made.length;
    }
    this.placedAt[cell] = this.n;
    this.replace(p, i);
    if (this.score(p.team) >= this.goal) this.finish(p.team, 'goal');
    else this.endTurn(p);
    return null;
  }
  replace(p, i) { this.discard.push(p.hand[i]); p.hand[i] = this.draw(); p.fresh = i; } // the new card takes the old one's place
  endTurn(p) {
    p.movedAt = this.n;
    if (this.hasRoom()) this.call = 0;
    else if (!this.call) this.call = Object.keys(this.players).length;
    else if (--this.call === 0) { this.settle(); return; }
    this.turn++;
    this.beginTurn();
  }
  // could any team still make a row, without a black Jack's help?
  hasRoom() {
    return this.roster.some((_, team) => FIVES.some((f) => f.cells.every((c) => CORNER.has(c) || this.chips[c] === FREE || this.chips[c] === team) && this.counts(team, f.cells)));
  }
  // the team's fours or threes in a row, leaving out the ones inside a finished row of five
  inRow(team, list) { return list.filter((f) => f.cells.every((c) => CORNER.has(c) || this.chips[c] === team) && this.counts(team, f.cells)).map((f) => f.cells); }
  tally(team) { return [this.score(team), this.inRow(team, FOURS).length, this.inRow(team, THREES).length]; }
  settle() { // the board is full up: most rows, then fours, then threes
    const all = this.roster.map((_, team) => ({ team, tally: this.tally(team) }));
    for (const [i, how] of ['rows', 'fours', 'threes'].entries()) {
      const best = Math.max(...all.map((x) => x.tally[i])), top = all.filter((x) => x.tally[i] === best);
      if (top.length === 1) { this.finish(top[0].team, how); return; }
      all.splice(0, all.length, ...top); // still level: only they go on to the next tie-break
    }
    this.finish(-1, 'draw');
  }
  finish(team, how) {
    for (const p of Object.values(this.players)) p.played = this.nameOf(p.seat);
    this.phase = 'over'; this.winner = team; this.how = how; this.call = 0; this.dirty = true;
  }

  // ---------- computer players ----------
  // what a chip on this empty square is worth: fives it builds for the team, and enemy fives it gets in the way of
  worth(team, cell) {
    const BUILD = [0, 1, 4, 14, 60, 5000], BLOCK = [0, 1, 3, 12, 160];
    let s = 0;
    for (const f of FIVES_AT[cell]) {
      const seen = this.scan(f, cell);
      if (seen.teams.length > 1) continue;
      const who = seen.teams.length ? seen.teams[0] : team;
      if (!this.counts(who, f.cells)) continue;
      const have = seen.n + seen.corners;
      s += who === team ? BUILD[have + 1] : BLOCK[have] * (this.score(who) === this.goal - 1 ? 3 : 1);
    }
    return s;
  }
  // what taking this enemy chip off is worth
  steal(team, cell) {
    const HURT = [0, 0, 2, 12, 110], OPEN = [0, 1, 4, 14, 60];
    const foe = this.chips[cell];
    let s = 0;
    for (const f of FIVES_AT[cell]) {
      const rest = this.scan(f, cell), have = rest.n + rest.corners;
      if (rest.teams.length > 1) continue;
      if ((!rest.teams.length || rest.teams[0] === foe) && this.counts(foe, f.cells)) s += HURT[Math.min(4, have + 1)] * (this.score(foe) === this.goal - 1 ? 3 : 1);
      if (rest.teams[0] === team && this.counts(team, f.cells)) s += OPEN[have] / 2;
    }
    return s;
  }
  // who has chips in a five, leaving out one square
  scan(f, skip) {
    const teams = []; let n = 0, corners = 0;
    for (const c of f.cells) {
      if (c === skip) continue;
      if (CORNER.has(c)) { corners++; continue; }
      const k = this.chips[c];
      if (k === FREE) continue;
      n++;
      if (!teams.includes(k)) teams.push(k);
    }
    return { teams, n, corners };
  }
  think(seat) {
    const p = this.players[seat];
    const dead = p.hand.find((k) => this.isDead(k));
    if (dead !== undefined && !this.swapped) return { a: 'swap', card: dead };
    let best = { a: 'pass' }, top = -Infinity;
    for (const card of new Set(p.hand)) {
      for (const cell of this.targets(card, p.team)) {
        // Jacks are kept for when they matter; a little noise keeps the computer from being predictable
        const v = (isRemover(card) ? this.steal(p.team, cell) - 60 : this.worth(p.team, cell) - (isWild(card) ? 75 : 0)) + this.rng() * 2;
        if (v > top) { top = v; best = { a: 'play', card, cell }; }
      }
    }
    return best;
  }

  // ---------- room plumbing ----------
  control(seat) { return this.isAI(seat) ? 'ai' : `human:${this.member(seat).id}`; }
  seatsChanged() {
    this.dirty = true;
    if (this.phase !== 'play') { this.syncTeams(); return; }
    // whoever left is played by the computer now; whoever takes their seat plays on
    for (const p of Object.values(this.players)) {
      const c = this.control(p.seat);
      if (p.ctrl === c) continue;
      p.ctrl = c;
      if (p.seat === this.cur) { this.age = 0; this.idle = false; this.wait = Math.max(this.wait, this.botDelay); }
    }
    if (Object.values(this.players).every((p) => p.ctrl === 'ai')) { this.phase = 'lobby'; this.syncTeams(); }
  }
  settingsChanged() { if (this.phase !== 'play') this.syncTeams(); }

  message(c, m) {
    this.dirty = true;
    const host = c.id === this.room.host, between = this.phase !== 'play';
    switch (m.a) {
      case 'start': {
        if (!host || !between) return;
        const n = this.seated().length;
        if (n < 2) { this.room.toast(c, 'Need at least 2 players (add a computer player)'); return; }
        const empty = this.sizes(this.teamCount()).indexOf(0);
        if (empty >= 0) { this.room.toast(c, `Nobody is on ${TEAMS[empty].name} yet`); return; }
        this.start();
        return;
      }
      case 'team': { // pick your own team; the host can move anyone
        const id = m.id === undefined ? c.id : Number(m.id);
        if (this.phase !== 'lobby' || (id !== c.id && !host)) return;
        this.setTeam(id, Number(m.team));
        return;
      }
      case 'mix': { // the host deals everyone into random teams
        if (!host || this.phase !== 'lobby') return;
        const count = this.teamCount(), off = Math.floor(this.rng() * count);
        shuffle(this.seated(), this.rng).forEach((p, i) => this.pick.set(p.id, (i + off) % count));
        return;
      }
      case 'lobby': // back to the lobby to change teams or settings
        if (host && this.phase === 'over') this.phase = 'lobby';
        return;
      case 'nudge': // someone's gone quiet: the host has the computer take that one turn
        if (host && this.phase === 'play' && this.idle) this.act(this.cur, this.think(this.cur));
        return;
      default: {
        if (between || !this.players[c.seat]) return;
        const err = this.act(c.seat, m);
        if (err) this.room.toast(c, err);
      }
    }
  }

  tick(dt) {
    if (this.phase !== 'play') return;
    if (!this.isAI(this.cur)) {
      const m = this.member(this.cur);
      this.age += dt;
      if (!takesOver(this.room, m, this.age)) { // the computer plays for people who are away, but not for someone who's just thinking
        if (!this.idle && !m.awayFor && this.age >= IDLE) { this.idle = true; this.dirty = true; }
        return;
      }
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = this.botDelay;
    this.act(this.cur, this.think(this.cur));
    this.dirty = true;
  }

  view(c) {
    if (this.phase === 'lobby') {
      const teams = this.teamCount();
      return { phase: 'lobby', teams: TEAMS.slice(0, teams), goal: this.goalFor(teams), hands: handSizes(this.sizes(teams)), pick: [...this.pick] };
    }
    const playing = this.phase === 'play';
    const me = c && !c.watchOnly && c.seat >= 0 ? this.players[c.seat] : null;
    const v = {
      phase: this.phase,
      game: this.games,
      teams: TEAMS.slice(0, this.teams).map((t, i) => ({ ...t, score: this.score(i) })),
      goal: this.goal,
      board: this.board,
      chips: this.chips,
      lines: this.lines,
      players: Object.values(this.players).map((p) => ({ seat: p.seat, name: this.nameOf(p.seat), team: p.team, ai: this.isAI(p.seat) })),
      // the next turns, as seats, starting with whoever is playing now
      queue: playing ? Array.from({ length: Object.keys(this.players).length }, (_, k) => this.seatAt(k)) : [],
      deck: this.deck.length,
      last: this.last,
      idle: playing && this.idle,
      lastCall: this.call,
    };
    if (!playing) {
      v.winner = this.winner; v.how = this.how; v.tally = this.roster.map((_, i) => this.tally(i));
      v.proof = this.winner >= 0 && { fours: FOURS, threes: THREES }[this.how] ? this.inRow(this.winner, { fours: FOURS, threes: THREES }[this.how]) : []; // what the tie-break counted
    }
    if (me) {
      v.seat = me.seat;
      v.team = me.team;
      v.hand = me.hand; // only ever your own
      v.dead = me.hand.map((k) => this.isDead(k));
      v.fresh = me.fresh;
      v.canSwap = playing && this.canSwap(me.seat);
      v.stuck = playing && this.isStuck(me.seat);
      v.news = this.placedAt.flatMap((n, cell) => (n > me.movedAt ? [cell] : [])); // what changed since your last turn
    }
    return v;
  }
}

const choice = (v, label, long) => ({ v, label, long: long || label });
module.exports = {
  meta: { id: 'khamsa', name: 'Khamsa', icon: '🖐️', min: 2, max: 12, hostStart: true, bots: true, category: 'board', tv: true, chat: true,
    settings: {
      teams: { label: 'Teams', def: 'auto', options: [choice('auto', 'Auto', 'Automatic'), choice('2', '2 teams'), choice('3', '3 teams')] },
      goal: { label: 'Rows to win', def: 'auto', options: [choice('auto', 'Auto', 'Automatic'), choice('1', '1'), choice('2', '2'), choice('3', '3')] },
      board: { label: 'Board', def: 'order', options: [choice('order', 'In order', 'Cards in order'), choice('mixed', 'Shuffled')] },
    },
    blurb: 'Play a card, put a chip on its square, get five in a row. Solo or in teams.' },
  create: (room, opts) => new Khamsa(room, opts),
  _test: { Khamsa, TEAMS, SUITS, RANKS, DECK, ON_BOARD, FREE, SIZE, CELLS, CORNER, FIVES, IDLE, isJack, isWild, isRemover, handSizes, cardName, fullDeck, orderedBoard, shuffledBoard, farApart },
};
