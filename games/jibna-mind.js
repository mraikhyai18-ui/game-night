'use strict';
// How Jibna's computer players plan a turn: what every space, load of goods and improvement is likely to be worth by the
// end, against how long it keeps a helper busy. Then the best combination of one cheese and one trip for goods, with the
// vats on top. The table is open to everybody, so there's nothing to peek at.
const { PLACES, SOUQ, CAFE, KASHTA, ORDER, STALL_POINTS, SCORES, fruitScore } = require('./jibna-board');

const HABITS = {
  busy: 1.13,      // what a turn of a helper's time is worth
  stall: 2.6,      // a first cheese on another stall, at least: they add up later
  pair: 1.1,       // an open plate at your table
  rug: 0.45,       // a free rug next to your group
  town: 1.5,       // how sharply a lead in a town counts
  fruit: 1.4,      // dates and figs multiply: what one more is worth early on
  order: 1.4, milk: 1.4, bricks: 1.25, fruitGood: 1.35,
  up: 1,           // how keen on improvements
  vat: 1,          // how picky about where a vat goes
  noise: 0.5,
};

// roughly how many more turns there will be
function turnsLeft(g) { return Math.max(0, ...[Math.min(...g.list().map((p) => p.left / 1.2))]); }

// what a cheese on this space adds, now and probably later
function worth(g, p, s, H, T) {
  const mine = g.cheese, seat = p.seat, later = Math.min(1, T / 6); // near the end only real points count
  const gain = (place) => { const a = SCORES[place](g.board, mine, seat).points; mine[s.id] = seat; const b = SCORES[place](g.board, mine, seat).points; delete mine[s.id]; return b - a; };
  let v = 0;
  if (s.place === 'souq') {
    const on = new Set(g.board.spaces.filter((x) => x.place === 'souq' && mine[x.id] === seat).map((x) => x.stall)), st = g.board.stalls[s.stall];
    const now = on.has(s.stall) ? 0 : SOUQ[on.size + 1] - SOUQ[on.size];
    v = (on.has(s.stall) ? 0 : Math.max(now, H.stall * later)) + (st.points || 0) + (st.gift ? goodWorth(g, p, st.gift, H, T) : 0);
  } else if (s.place === 'cafe') {
    v = gain('cafe');
    const other = g.board.spaces.find((x) => x.place === 'cafe' && x.table === s.table && x.id !== s.id), who = mine[other.id];
    if (who === undefined) v += H.pair * later; else if (who !== seat) v += 0.6; // room for a pair, or in the way of somebody else's
  } else if (s.place === 'kashta') {
    v = gain('kashta');
    const rugs = g.board.spaces.filter((x) => x.place === 'kashta' && Math.abs(x.r - s.r) + Math.abs(x.c - s.c) === 1);
    v += later * H.rug * rugs.filter((x) => mine[x.id] === undefined).length + 0.25 * rugs.filter((x) => mine[x.id] !== undefined && mine[x.id] !== seat).length;
  } else {
    const open = g.board.spaces.filter((x) => x.place === 'towns' && mine[x.id] === undefined);
    for (const t of s.touch) {
      const n = {}; for (const x of g.board.spaces) if (x.place === 'towns' && mine[x.id] !== undefined && x.touch.includes(t)) n[mine[x.id]] = (n[mine[x.id]] || 0) + 1;
      const me = n[seat] || 0, best = Math.max(0, ...Object.entries(n).filter(([k]) => Number(k) !== seat).map(([, x]) => x)), room = open.filter((x) => x.touch.includes(t)).length - 1;
      const soft = 0.45 + 0.3 * Math.min(1, room / 3) * later, chance = (d) => 1 / (1 + Math.exp((-d * H.town) / soft / 1.6 + 0.35));
      v += g.board.towns[t].points * (chance(me + 1 - best) - chance(me - best));
    }
  }
  if (s.fruit) {
    const f = fruitScore(g.board, mine, seat), [a, b] = s.fruit === 1 ? [f.dates, f.figs] : [f.figs, f.dates];
    v += Math.max(b, later * (a <= b ? H.fruit + 0.35 * b : H.fruit * 0.7)) - goodWorth(g, p, 'fruit', H, T) * 0.75;
  }
  const o = p.orders.findIndex((x) => x.type === s.type && x.age === s.age);
  if (o >= 0) v += ORDER[s.age - 1];
  const dock = p.ups.find((u) => u.built && u.kind === 'stall' && u.place === s.place);
  if (dock) v += goodWorth(g, p, dock.good, H, T);
  return v;
}

// what one more of these is worth
function goodWorth(g, p, good, H, T, ahead = 0) {
  const sign = p.ups.find((u) => u.kind === 'sign'), extra = sign.built && sign.good === good ? 0.7 : 0, spare = 0.45;
  if (T < 1.2) return spare;
  if (good === 'milk') { const need = p.vats.reduce((a, v) => a + (v.used ? 0 : v.milk), 0) - p.goods.milk - ahead; return need > 0 && T > 2 ? H.milk + extra : spare; }
  if (good === 'fruit') return p.goods.fruit + ahead < 3 && T > 1.5 ? H.fruitGood + extra : spare;
  if (good === 'orders') return p.orders.length + ahead < 4 && T > 2 ? H.order * (1 - 0.13 * (p.orders.length + ahead)) + extra : spare;
  const need = p.ups.reduce((a, u) => a + (u.built ? 0 : u.bricks), 0) - p.goods.bricks - ahead;
  return need > 0 && T > 3 ? H.bricks * Math.min(1.25, 0.55 + T / 14) + extra : spare;
}
// what an improvement is still going to bring
function upWorth(g, p, u, H, T) {
  const each = goodWorth(g, p, u.good, H, T), is = (kind) => p.ups.find((x) => x.kind === kind).built;
  if (u.kind === 'barn') return T * 0.8 * Math.max(0.2, each * (is('cart') ? 2 : 1) - H.busy * 0.75);
  if (u.kind === 'cart') return T * each * (is('barn') ? 0.8 : 0.25);
  if (u.kind === 'stall') return (T / 4) * 1.15 * each;
  return p.used[u.good] + (u.good === 'bricks' ? u.bricks : 0) + T * 0.3;
}

function plan(g, p, habits) {
  const H = { ...HABITS, ...habits }, T = turnsLeft(g), moves = [], noise = () => (g.rng() - 0.5) * H.noise;
  // improvements first: they may help right away
  let bricks = p.goods.bricks;
  const ups = p.ups.map((u, i) => ({ u, i, v: upWorth(g, p, u, H, T) })).filter((x) => !x.u.built).sort((a, b) => b.v / b.u.bricks - a.v / a.u.bricks);
  for (const { u, i, v } of ups) if (bricks >= u.bricks && v * H.up > u.bricks * 0.6) { moves.push({ a: 'build', up: i }); bricks -= u.bricks; }
  const built = (kind) => { const i = p.ups.findIndex((u) => u.kind === kind); return p.ups[i].built || moves.some((m) => m.a === 'build' && m.up === i) ? p.ups[i] : null; };

  const place = g.placeOf(p), here = g.board.spaces.filter((s) => s.place === place && g.cheese[s.id] === undefined);
  const ready = [0, 1, 2].filter((h) => !p.helpers[h]), good = g.board.gives[place], cart = built('cart'), barn = built('barn');
  const cost = (turns) => H.busy * Math.min(turns, T + 0.3);
  const loads = [null, ...[1, 2, 3].filter((n) => !g.spots[place][n])];
  const loadWorth = (n) => { if (!n) return 0; let v = 0; const all = n + (cart && cart.good === good && !p.carted ? 1 : 0); for (let k = 0; k < all; k++) v += goodWorth(g, p, good, H, T, k); return v - cost(n); };
  const values = new Map(here.map((s) => [s, worth(g, p, s, H, T) + noise()]));
  const cheeses = [null, ...here.filter((s) => ready.includes(s.type) && p.left > 0)];
  // fruit fetched this turn can go straight onto a cheese, so the trip comes first when it has to
  let best = { v: -0.01, make: null, n: null };
  for (const s of cheeses) for (const n of loads) {
    const free = ready.filter((h) => !s || h !== s.type);
    if (n && !free.length) continue;
    if (s && s.fruit && !p.goods.fruit && !(n && good === 'fruit')) continue;
    let v = (s ? values.get(s) - cost(s.age) : 0) + loadWorth(n);
    let use = -1;
    if (n) { // send the helper who'd have the least to do at the next places
      const next = [1, 2, 3].slice(0, Math.min(3, n)).map((k) => PLACES[(PLACES.indexOf(place) + k) % 4]);
      const need = (h) => next.reduce((a, pl, k) => a + (k < n - 1 ? g.board.spaces.filter((x) => x.place === pl && x.type === h && g.cheese[x.id] === undefined).length : 0), 0);
      use = [...free].sort((a, b) => need(a) - need(b))[0];
    }
    const third = free.filter((h) => h !== use);
    const hut = barn && !p.barned && third.length ? goodWorth(g, p, barn.good, H, T) - cost(1) : -1;
    if (hut > 0) v += hut;
    if (v > best.v) best = { v, make: s, n, use, hut: hut > 0 ? third[0] : -1 };
  }
  const trip = best.n ? { a: 'fetch', n: best.n, helper: best.use } : null, first = best.make && best.make.fruit && !p.goods.fruit;
  if (trip && first) moves.push(trip);
  if (best.make) moves.push({ a: 'make', space: best.make.id });
  if (trip && !first) moves.push(trip);
  if (best.hut >= 0) moves.push({ a: 'barn', helper: best.hut });

  // vats: once a space comes along that's good for its age, or time is running out
  let milk = p.goods.milk + (best.n && good === 'milk' ? best.n : 0), fruit = p.goods.fruit - (best.make && best.make.fruit ? 1 : 0), left = p.left - (best.make ? 1 : 0);
  const taken = new Set(best.make ? [best.make.id] : []);
  p.vats.map((v, i) => ({ v, i })).filter((x) => !x.v.used).sort((a, b) => b.v.age - a.v.age).forEach(({ v, i }) => {
    if (milk < v.milk || left < 1) return;
    const s = here.filter((x) => x.type === v.type && x.age === v.age && !taken.has(x.id) && (!x.fruit || fruit > 0)).sort((a, b) => values.get(b) - values.get(a))[0];
    if (!s || values.get(s) < H.vat * [2.2, 3.4, 5.4][v.age - 1] * Math.min(1, T / 5)) return;
    moves.push({ a: 'vat', vat: i, space: s.id });
    milk -= v.milk; left--; taken.add(s.id); if (s.fruit) fruit--;
  });
  moves.push({ a: 'done' });
  return moves;
}

module.exports = { plan, HABITS, turnsLeft, CAFE, KASHTA, STALL_POINTS };
