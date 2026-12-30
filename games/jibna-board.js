'use strict';
// Jibna's round table: four places with room for cheese, laid out afresh for every game, and what cheese there is worth.
// Every space says which kind of cheese it takes (type), how long that has to age there (age, 1-3 turns), and sometimes
// that it needs fruit (1: dates, 2: figs). The more players, the more spaces.
//  - Souq: seven stalls. The more different stalls you're on, the better. Older stalls hand out presents or points.
//  - Café: tables for two. Both plates at one table make a pair, and every pair makes all your plates worth more.
//  - Kashta (a picnic in the desert): groups of rugs side by side. Shared baskets count as everybody's.
//  - Towns: a map of the island. The most cheese around a town wins it. Older cheese reaches more towns.

const PLACES = ['souq', 'cafe', 'kashta', 'towns'];
const TYPES = ['Soft', 'Hard', 'Blue'];
const GOODS = ['milk', 'fruit', 'bricks', 'orders'];

const SOUQ = [0, 1, 3, 6, 10, 15, 20, 26];                                     // for 0-7 different stalls
const STALL_POINTS = 3;                                                        // for a cheese on an old stall
const CAFE = [[1, 2, 4], [2, 4, 6], [3, 5, 7], [4, 6, 9], [5, 8, 11]];         // [pairs][age - 1] for each plate; four pairs is the most that counts
const KASHTA = (n) => (n < 1 ? 0 : [0, 1, 2, 4, 7, 10, 14][n] ?? 14 + 4 * (n - 6)); // for a group of n
const ORDER = [1, 2, 4];                                                       // a delivered order, by age

// the island: Budaiya, Manama and Muharraq in the north, Hamad Town in the west, Isa Town in the middle, Riffa in the
// south; and where cheese touches one, two or three of them (the first six are a town of its own each)
const TOWNS = ['Budaiya', 'Manama', 'Muharraq', 'Hamad Town', 'Isa Town', 'Riffa'];
const TOUCH = [
  [[0], [1], [2], [3], [4], [5], [2], [5]],
  [[0, 1], [1, 2], [1, 2], [0, 3], [3, 5], [2, 4], [4, 5], [0, 4]],
  [[0, 1, 4], [1, 2, 4], [0, 3, 4], [3, 4, 5]],
];

function shuffle(a, rng) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const range = (n) => Array.from({ length: n }, (_, i) => i);
const near = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;

// where the shared baskets stand in the picnic: no rug may have more than two next to it, and some have none
function picnic(rows, cols, baskets, want, rng) {
  const cells = range(rows * cols).map((i) => ({ r: Math.floor(i / cols), c: i % cols }));
  let best = null, off = Infinity;
  for (let k = 0; k < 400 && off > 0; k++) {
    const shared = shuffle([...cells], rng).slice(0, baskets), rugs = cells.filter((x) => !shared.includes(x));
    const next = rugs.map((x) => shared.filter((s) => near(x, s)).length);
    if (Math.max(...next) > 2 || shared.some((s) => shared.some((t) => near(s, t)))) continue;
    const have = [0, 1, 2].map((n) => next.filter((x) => x === n).length), d = have.reduce((a, n, i) => a + Math.abs(n - want[i]), 0);
    if (d < off) { off = d; best = { shared, rugs: rugs.map((x, i) => ({ ...x, age: next[i] + 1 })) }; }
  }
  return best;
}

function makeBoard(players, rng, short = false) {
  const size = players <= 2 ? 0 : players === 3 ? 1 : 2; // small, middle or large
  const spaces = [];
  const add = (place, age, more) => spaces.push({ id: spaces.length, place, age, type: 0, fruit: 0, ...more });

  // the souq: three young stalls, two that hand out a present, two that are worth points
  const presents = shuffle([...GOODS], rng);
  const stalls = shuffle([{ age: 1 }, { age: 1 }, { age: 1 }, { age: 2, gift: presents[0] }, { age: 2, gift: presents[1] }, { age: 3, points: STALL_POINTS }, { age: 3, points: STALL_POINTS }], rng);
  const room = { 1: [2, 3, 3], 2: [2, 2, 3], 3: [1, 1, 2] };
  let extra = [0, 1, 1][size]; // one of the old stalls has an extra space, to make the numbers right
  stalls.forEach((s, i) => { for (let k = 0; k < room[s.age][size]; k++) add('souq', s.age, { stall: i }); });
  for (let i = 0; i < stalls.length && extra > 0; i++) if (stalls[i].age === 3) { add('souq', 3, { stall: i }); extra--; }

  // the café: ages in pairs
  const tables = [[[1, 1], [1, 2], [1, 2], [2, 2], [1, 3], [2, 3]], [[1, 1], [1, 2], [1, 2], [2, 2], [1, 3], [2, 3], [1, 2], [1, 3]], [[1, 1], [1, 1], [1, 2], [1, 2], [1, 2], [1, 2], [2, 2], [2, 3], [2, 3], [3, 3]]][size];
  shuffle([...tables], rng).forEach((pair, table) => shuffle([...pair], rng).forEach((age) => add('cafe', age, { table })));

  // the picnic
  const [rows, cols, baskets, want] = [[4, 4, 4, [4, 5, 3]], [4, 5, 4, [6, 7, 3]], [5, 5, 5, [8, 8, 4]]][size];
  const p = picnic(rows, cols, baskets, want, rng);
  p.rugs.forEach((x) => add('kashta', x.age, { r: x.r, c: x.c }));

  // the towns
  const keep = [[5, 5, 2], [6, 7, 3], [8, 8, 4]][size];
  const worth = shuffle([[4, 4, 5, 5, 6, 6], [5, 5, 6, 6, 7, 8], [6, 7, 7, 8, 8, 9]][size].map((x) => x - (short ? (size ? 2 : 1) : 0)), rng);
  let spots;
  do { // with fewer players some spaces stay closed, but every town can be reached in at least two ways
    spots = TOUCH.flatMap((list, a) => {
      const all = list.map((touch, spot) => ({ touch, spot, age: a + 1 }));
      return (a ? shuffle(all, rng) : [...shuffle(all.slice(0, 6), rng), ...shuffle(all.slice(6), rng)]).slice(0, keep[a]);
    });
  } while (TOWNS.some((_, i) => spots.filter((x) => x.touch.includes(i)).length < 2));
  spots.sort((x, y) => x.age - y.age || x.spot - y.spot).forEach(({ age, ...x }) => add('towns', age, x));

  // kinds of cheese and fruit: spread evenly over every place, and over every age in it
  for (const place of PLACES) {
    const mine = spaces.filter((s) => s.place === place);
    let kind = Math.floor(rng() * 3);
    for (const age of shuffle([1, 2, 3], rng)) for (const s of shuffle(mine.filter((x) => x.age === age), rng)) s.type = kind++ % 3;
    shuffle([...mine], rng).slice(0, [3, 4, 5][size]).forEach((s, i) => { s.fruit = 1 + ((i + PLACES.indexOf(place)) % 2); });
  }
  return { size, spaces, stalls, rows, cols, baskets: p.shared, towns: TOWNS.map((name, i) => ({ name, points: worth[i] })), gives: Object.fromEntries(shuffle([...GOODS], rng).map((g, i) => [PLACES[i], g])) };
}

// ---------- what it's worth. `cheese[id]` is whose cheese is on a space (a seat), or undefined ----------
function souqScore(board, cheese, seat) {
  const mine = board.spaces.filter((s) => s.place === 'souq' && cheese[s.id] === seat);
  return { points: SOUQ[new Set(mine.map((s) => s.stall)).size] + mine.reduce((a, s) => a + (board.stalls[s.stall].points || 0), 0), count: new Set(mine.map((s) => s.stall)).size };
}
function cafeScore(board, cheese, seat) {
  const mine = board.spaces.filter((s) => s.place === 'cafe' && cheese[s.id] === seat), at = {};
  for (const s of mine) at[s.table] = (at[s.table] || 0) + 1;
  const pairs = Object.values(at).filter((n) => n === 2).length, row = CAFE[Math.min(4, pairs)];
  return { points: mine.reduce((a, s) => a + row[s.age - 1], 0), count: pairs };
}
function kashtaGroups(board, cheese, seat) { // your rugs side by side, with the shared baskets between them
  const cells = [...board.spaces.filter((s) => s.place === 'kashta' && cheese[s.id] === seat), ...board.baskets.map((b) => ({ ...b, shared: true }))];
  const left = new Set(cells), out = [];
  for (const start of cells) {
    if (!left.has(start)) continue;
    const group = [start]; left.delete(start);
    for (let i = 0; i < group.length; i++) for (const x of [...left]) if (near(group[i], x)) { left.delete(x); group.push(x); }
    if (group.some((x) => !x.shared)) out.push(group);
  }
  return out;
}
function kashtaScore(board, cheese, seat) {
  const groups = kashtaGroups(board, cheese, seat);
  return { points: groups.reduce((a, g) => a + KASHTA(g.length), 0), count: Math.max(0, ...groups.map((g) => g.length)), groups: groups.length };
}
// how much cheese each seat has around a town, who has the most, and what they get: a tie is worth half to each
function townState(board, cheese, town) {
  const n = {};
  for (const s of board.spaces) if (s.place === 'towns' && cheese[s.id] !== undefined && s.touch.includes(town)) n[cheese[s.id]] = (n[cheese[s.id]] || 0) + 1;
  const most = Math.max(0, ...Object.values(n)), first = Object.keys(n).filter((x) => n[x] === most).map(Number);
  return { n, most, first, points: first.length > 1 ? Math.floor(board.towns[town].points / 2) : board.towns[town].points };
}
function townsScore(board, cheese, seat) {
  let points = 0, count = 0;
  board.towns.forEach((_, i) => { const t = townState(board, cheese, i); if (t.first.includes(seat)) { points += t.points; count++; } });
  return { points, count };
}
const SCORES = { souq: souqScore, cafe: cafeScore, kashta: kashtaScore, towns: townsScore };
function fruitScore(board, cheese, seat) { // dates times figs
  const n = [0, 0, 0];
  for (const s of board.spaces) if (s.fruit && cheese[s.id] === seat) n[s.fruit]++;
  return { points: n[1] * n[2], dates: n[1], figs: n[2] };
}

module.exports = { PLACES, TYPES, GOODS, TOWNS, TOUCH, SOUQ, CAFE, KASHTA, ORDER, STALL_POINTS, makeBoard, SCORES, fruitScore, kashtaGroups, townState, shuffle, range };
