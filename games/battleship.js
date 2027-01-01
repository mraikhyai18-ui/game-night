'use strict';
// Classic Battleship, 10x10, alternate turns. Each player only ever receives their own fleet;
// enemy ships are revealed only when sunk or at game end.

const { isHere } = require('./away');
const N = 10;
const FLEET = [5, 4, 3, 3, 2];
const NAMES = ['Carrier', 'Battleship', 'Cruiser', 'Submarine', 'Destroyer'];

function cells(s) {
  const out = [];
  for (let i = 0; i < s.len; i++) out.push([s.x + (s.dir ? 0 : i), s.y + (s.dir ? i : 0)]);
  return out;
}

function valid(ships) {
  const occ = new Set();
  for (const s of ships) {
    for (const [x, y] of cells(s)) {
      if (x < 0 || y < 0 || x >= N || y >= N) return false;
      const k = y * N + x;
      if (occ.has(k)) return false;
      occ.add(k);
    }
  }
  return true;
}

function randomFleet(rng) {
  for (;;) {
    const ships = [];
    for (const len of FLEET) {
      for (let tries = 0; tries < 300; tries++) {
        const dir = rng() < 0.5 ? 0 : 1;
        const s = {
          len, dir,
          x: Math.floor(rng() * (dir ? N : N - len + 1)),
          y: Math.floor(rng() * (dir ? N - len + 1 : N)),
        };
        if (valid([...ships, s])) { ships.push(s); break; }
      }
    }
    if (ships.length === FLEET.length) return ships;
  }
}

const isSunk = (ship, shots) => cells(ship).every(([x, y]) => shots.some((q) => q.hit && q.x === x && q.y === y));

class Battleship {
  constructor(room, opts = {}) {
    this.room = room;
    this.rng = opts.rng || Math.random;
    this.first = 0;
    this.n = 0;
    this.reset('waiting');
  }

  reset(phase) {
    this.phase = phase;
    this.p = [0, 1].map(() => ({ ships: randomFleet(this.rng), shots: [], ready: false }));
    this.turn = this.first;
    this.winner = -1;
    this.last = null;
    this.dirty = true;
  }

  // waiting for someone who's away: it's their turn, or only their ships still have to be placed
  stuck() {
    const on = this.phase === 'placing' ? [0, 1].filter((s) => !this.p[s].ready) : [this.turn];
    return on.length === 1 && !isHere(this.room.seats[on[0]]);
  }

  full() { return !!(this.room.seats[0] && this.room.seats[1]); }
  seatsChanged() {
    const full = this.full();
    if (full && this.phase === 'waiting' && !this.room.screen) this.reset('placing'); // (a hosted room waits for Start)
    else if (!full && this.phase !== 'waiting') this.reset('waiting');
  }

  message(c, m) {
    const s = c.seat, host = c.id === this.room.host;
    if (m.a === 'start') { if (host && this.phase === 'waiting' && this.full()) this.reset('placing'); return; }
    if (s !== 0 && s !== 1 && !(host && m.a === 'rematch')) return;
    const me = this.p[s];
    const placing = this.phase === 'placing' && !!me && !me.ready;
    switch (m.a) {
      case 'random':
        if (placing) me.ships = randomFleet(this.rng);
        break;
      case 'move': {
        if (!placing) return;
        const i = m.i | 0;
        if (!me.ships[i]) return;
        const ships = me.ships.slice();
        ships[i] = { ...ships[i], x: m.x | 0, y: m.y | 0, dir: m.dir ? 1 : 0 };
        if (!valid(ships)) { this.room.toast(c, m.dir !== me.ships[i].dir ? 'No room to rotate there' : "That doesn't fit there"); return; }
        me.ships = ships;
        break;
      }
      case 'ready':
        if (this.phase !== 'placing') return;
        me.ready = !me.ready;
        if (this.p[0].ready && this.p[1].ready) { this.phase = 'battle'; this.turn = this.first; }
        break;
      case 'fire': {
        if (this.phase !== 'battle' || this.turn !== s) return;
        const x = m.x | 0, y = m.y | 0;
        if (x < 0 || y < 0 || x >= N || y >= N) return;
        const opp = this.p[1 - s];
        if (opp.shots.some((q) => q.x === x && q.y === y)) return;
        const idx = opp.ships.findIndex((sh) => cells(sh).some(([a, b]) => a === x && b === y));
        const hit = idx >= 0;
        opp.shots.push({ x, y, hit });
        const sunk = hit && isSunk(opp.ships[idx], opp.shots) ? idx : -1;
        this.last = { n: ++this.n, by: s, x, y, hit, sunk, name: sunk >= 0 ? NAMES[sunk] : null };
        if (opp.ships.every((sh) => isSunk(sh, opp.shots))) { this.phase = 'over'; this.winner = s; }
        else this.turn = 1 - s;
        break;
      }
      case 'rematch':
        if (this.phase !== 'over') return;
        this.first = 1 - this.first;
        this.reset('placing');
        break;
    }
  }

  view(c) {
    const s = c && c.seat >= 0 ? c.seat : -1;
    const mine = s >= 0 ? this.p[s] : null;
    const oppIdx = s >= 0 ? 1 - s : 1;
    const opp = this.p[oppIdx];
    const watch = s < 0 ? this.p[0] : null; // spectators see player 0's waters without ships
    const reveal = this.phase === 'over';
    return {
      phase: this.phase,
      you: s,
      turn: this.turn,
      winner: this.winner,
      last: this.last,
      ready: [this.p[0].ready, this.p[1].ready],
      names: NAMES,
      my: mine ? { ships: mine.ships, hits: mine.shots } : { ships: reveal ? watch.ships : [], hits: watch.shots },
      enemy: {
        shots: opp.shots,
        sunk: opp.ships.map((sh, i) => ({ ...sh, i })).filter((sh) => reveal || isSunk(sh, opp.shots)),
        left: opp.ships.filter((sh) => !isSunk(sh, opp.shots)).length,
      },
      myLeft: (mine || watch).ships.filter((sh) => !isSunk(sh, (mine || watch).shots)).length,
      // the shared screen shows both seas side by side: what's been hit and sunk, never where a ship still is
      ...(c && c.watchOnly ? { seas: this.p.map((p) => ({ shots: p.shots, left: p.ships.filter((sh) => !isSunk(sh, p.shots)).length, ships: p.ships.map((sh, i) => ({ ...sh, i, sunk: isSunk(sh, p.shots) })).filter((sh) => reveal || sh.sunk) })) } : {}),
    };
  }
}

module.exports = {
  meta: { id: 'battleship', name: 'Battleship', icon: '⚓', min: 2, max: 2,
    blurb: 'Hide your fleet, hunt theirs. Tap to fire.' },
  create: (room, opts) => new Battleship(room, opts),
  _test: { cells, valid, randomFleet, FLEET, N },
};
