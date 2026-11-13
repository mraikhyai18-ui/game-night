'use strict';
// Golf: course generator and shot physics, in yards. Top-down world: x = right, y = up the hole
// (the tee is near the origin and the green is further up). Height above the ground is h.
//
// The mechanics follow the "daily nine holes" style of browser golf: pick a club, tap to aim, stop a
// swing meter for power (a pure strike flies further and straighter, an overswing curves), the lie
// changes distance and spread, every surface has its own rollout, there is one wind per hole, and
// landing on the green finishes the hole: inside the gold ring is one putt, the pale ring two,
// anywhere else on the green three.
//
// Venues: Pine Forest, Coastal Links, Highland Peaks, Volcanic Island, Spooky Forest, each with its
// own hazards, plus obstacles any venue can have: the burn (a diagonal river, sometimes bridged),
// crossings (island to island over water), gusts (a moving band of air you can fly over),
// island greens (with a drop zone), portals, the sweeping arm and cart paths.

// ---------- random numbers (deterministic from a seed, so a course is the same for everyone) ----------
function hashStr(s) { let h = 1779033703 ^ s.length; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return h >>> 0; }
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rngFor = (seed) => mulberry(hashStr(String(seed)));
const rr = (rng, a, b) => a + (b - a) * rng();
const ri = (rng, a, b) => Math.floor(rr(rng, a, b + 1));
const pick = (rng, list) => list[Math.floor(rng() * list.length) % list.length];
const chance = (rng, p) => rng() < p;
function gauss(rng) { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

// ---------- tables ----------
// Full swing, pure strike at the bottom of the pure band, from a good lie, no wind.
const CLUBS = [
  { id: 'D', name: 'Driver', carry: 278, roll: 26, spread: 1.0, apex: 34 },
  { id: '3W', name: '3 wood', carry: 243, roll: 20, spread: 0.88, apex: 32 },
  { id: '5W', name: '5 wood', carry: 221, roll: 16, spread: 0.78, apex: 31 },
  { id: '4i', name: '4 iron', carry: 199, roll: 12, spread: 0.68, apex: 30 },
  { id: '6i', name: '6 iron', carry: 179, roll: 9, spread: 0.6, apex: 30 },
  { id: '8i', name: '8 iron', carry: 156, roll: 7, spread: 0.52, apex: 31 },
  { id: 'PW', name: 'Pitching wedge', carry: 131, roll: 5, spread: 0.45, apex: 32 },
];
const CLUB = Object.fromEntries(CLUBS.map((c) => [c.id, c]));
// distance multiplier, sideways spread multiplier, optional carry cap
const LIES = {
  tee: { name: 'Tee', d: 1, sp: 1 },
  fairway: { name: 'Fairway', d: 1, sp: 1 },
  green: { name: 'Green', d: 1, sp: 1 },
  rough: { name: 'Rough', d: 0.84, sp: 1.75 },
  deep: { name: 'Deep rough', d: 0.62, sp: 2.45 },
  bunker: { name: 'Bunker', d: 0.7, sp: 1.95, cap: 160 },
  leaves: { name: 'Leaves', d: 0.7, sp: 1.95, cap: 160 },
  path: { name: 'Cart path', d: 0.92, sp: 1 },
  bridge: { name: 'Bridge', d: 0.94, sp: 1 },
};
// rollout multiplier by surface (fairway = 1)
const ROLL = { tee: 1, fairway: 1, green: 2, sat: 2, rough: 0.3, deep: 0.14, bunker: 0.04, leaves: 0.04, path: 2, bridge: 3.2 };
const METER = { PURE: 0.945, SOLID: 0.72, MAX: 1.15 };
const RINGS = { GOLD: 3.4, PALE: 7.6 }; // yards, on a flat green
const CUP = 0.45;

const VENUES = {
  pine: { name: 'Pine Forest', animal: { id: 'squirrel', icon: '🐿️', name: 'squirrel', to: 'rough' } },
  coastal: { name: 'Coastal Links', animal: { id: 'gull', icon: '🐦', name: 'gull', to: 'rough' } },
  highland: { name: 'Highland Peaks', animal: { id: 'marmot', icon: '🦫', name: 'marmot', to: 'rough' } },
  volcanic: { name: 'Volcanic Island', animal: { id: 'crab', icon: '🦀', name: 'crab', to: 'rough' } },
  spooky: { name: 'Spooky Forest', animal: { id: 'ghost', icon: '👻', name: 'ghost', to: 'deep' } },
};
const VENUE_IDS = Object.keys(VENUES);
const NAMES = {
  pine: [['Pine', 'Fir', 'Spruce', 'Cedar', 'Larch', 'Thorn'], ['hollow', 'wood', 'brook', 'glen', 'dale', 'combe'], ['Old Course', 'Woods', 'Forest Course', 'Park']],
  coastal: [['Salt', 'Gull', 'Shell', 'Tide', 'Dune', 'Kestrel'], ['marsh', 'haven', 'point', 'sands', 'moor', 'head'], ['Links', 'Shore Course', 'Old Links', 'Head']],
  highland: [['Crag', 'Ben', 'Glen', 'Stag', 'Heather', 'Eagle'], ['more', 'fell', 'tor', 'ridge', 'crest', 'pike'], ['Peaks', 'Hill Course', 'Highland Course', 'Summit']],
  volcanic: [['Ember', 'Basalt', 'Ash', 'Cinder', 'Obsidian', 'Magma'], ['rock', 'cone', 'bay', 'crater', 'reef', 'flow'], ['Island Course', 'Lava Links', 'Caldera', 'Volcano Course']],
  spooky: [['Raven', 'Grim', 'Hollow', 'Mourn', 'Shade', 'Bat'], ['wood', 'moor', 'crypt', 'mere', 'gate', 'fen'], ['Manor', 'Haunted Course', 'Night Course', 'Old Manor']],
};

// ---------- geometry ----------
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function project(pts, p) { // closest point on a polyline: s along it, signed d (+ = right of travel)
  let best = null, acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1e-9;
    let u = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (len * len);
    const first = i === 0, last = i === pts.length - 2;
    const uc = Math.max(first ? -Infinity : 0, Math.min(last ? Infinity : 1, u));
    const cx = a[0] + dx * uc, cy = a[1] + dy * uc;
    const dd = Math.hypot(p[0] - cx, p[1] - cy);
    const side = Math.sign(dx * (p[1] - a[1]) - dy * (p[0] - a[0])) || 1; // left of travel is +cross
    if (!best || dd < best.dist) best = { dist: dd, s: acc + uc * len, d: -side * dd, tan: [dx / len, dy / len] };
    acc += len;
  }
  return best;
}
function pointAt(pts, s) { // position and direction at distance s along a polyline
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], len = dist(a, b);
    if (s <= acc + len || i === pts.length - 2) {
      const u = (s - acc) / len, t = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], t, n: [t[1], -t[0]] }; // n points right
    }
    acc += len;
  }
  return { p: pts[0], t: [0, 1], n: [1, 0] };
}
const polyLen = (pts) => pts.reduce((n, p, i) => (i ? n + dist(pts[i - 1], p) : 0), 0);
const off = (pt, n, k) => [pt[0] + n[0] * k, pt[1] + n[1] * k];
function inEllipse(e, p) {
  const c = Math.cos(-e.rot), s = Math.sin(-e.rot);
  const x = (p[0] - e.c[0]) * c - (p[1] - e.c[1]) * s, y = (p[0] - e.c[0]) * s + (p[1] - e.c[1]) * c;
  return (x * x) / (e.rx * e.rx) + (y * y) / (e.ry * e.ry) <= 1;
}
function segDist(a, b, p) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-9;
  const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dy * u);
}
const inCapsule = (c, p) => segDist(c.a, c.b, p) <= c.w / 2;
function inPath(path, p) { for (let i = 0; i < path.pts.length - 1; i++) if (segDist(path.pts[i], path.pts[i + 1], p) <= path.w / 2) return i; return -1; }
const round1 = (v) => Math.round(v * 10) / 10;
const rp = (p) => [round1(p[0]), round1(p[1])];

// ---------- course generation ----------
function courseName(rng, venue) { const [a, b, c] = NAMES[venue]; return `${pick(rng, a)}${pick(rng, b)} ${pick(rng, c)}`; }

// pars for a round: 2-3 par 3s, 1-3 par 5s, the rest par 4, and now and then a par 6
function parPlan(rng, n) {
  if (n <= 3) return [4, 3, 5].sort(() => rng() - 0.5);
  const pars = Array(9).fill(4);
  const p3 = ri(rng, 2, 3), p5 = ri(rng, 1, 3);
  const idx = [...Array(9).keys()].sort(() => rng() - 0.5);
  idx.slice(0, p3).forEach((i) => { pars[i] = 3; });
  idx.slice(p3, p3 + p5).forEach((i) => { pars[i] = 5; });
  if (chance(rng, 0.06)) pars[idx[p3 + p5]] = 6;
  if (pars[0] === 3) { const j = pars.findIndex((x) => x === 4); if (j > 0) [pars[0], pars[j]] = [pars[j], pars[0]]; }
  return pars;
}

// opts: { seed, venue ('pine'..), holes (9|3) }
function generateCourse(opts = {}) {
  const seed = String(opts.seed ?? 'course');
  const rng = rngFor(seed);
  const venue = VENUES[opts.venue] ? opts.venue : pick(rng, VENUE_IDS);
  const n = opts.holes === 3 ? 3 : 9;
  const pars = parPlan(rng, n);
  // the day's wind: one direction and strength, each hole a little different
  const windDir = rr(rng, 0, Math.PI * 2), windMph = rr(rng, 3.5, 17);
  // one crossing in about 1 round in 6 (more on the coast); Wild Three sets carry at most one obstacle
  const crossingAt = chance(rng, venue === 'coastal' ? 0.33 : 0.16) ? pars.findIndex((p) => p === 3 || p === 4) : -1;
  let budget = n === 3 ? (chance(rng, 0.4) ? 1 : 0) : 99;
  const holes = pars.map((par, i) => {
    const h = buildHole(rng, { par, venue, idx: i, crossing: i === crossingAt && budget > 0, budget: () => budget, spend: () => { budget--; } });
    h.wind = { dir: round1(windDir + rr(rng, -0.3, 0.3)), mph: Math.max(0, round1(windMph + rr(rng, -3, 3))) };
    return h;
  });
  return { seed, venue, venueName: VENUES[venue].name, name: courseName(rng, venue), par: pars.reduce((a, b) => a + b, 0),
    yards: holes.reduce((a, h) => a + h.len, 0), holes, animal: VENUES[venue].animal };
}

function buildHole(rng, o) {
  const { par, venue } = o;
  const h = { n: o.idx + 1, par, venue, shapes: [] };
  // ---- the line of the hole ----
  let L = par === 3 ? rr(rng, 125, 210) : par === 4 ? rr(rng, 335, 455) : par === 5 ? rr(rng, 480, 570) : rr(rng, 600, 670);
  if (o.crossing && par === 4) L = rr(rng, 320, 385); // island to island has to be reachable
  const bends = par === 3 ? 0 : par === 4 ? (chance(rng, 0.6) ? 1 : 0) : ri(rng, 1, 2);
  const cuts = bends === 0 ? [] : bends === 1 ? [rr(rng, 0.52, 0.66)] : [rr(rng, 0.38, 0.48), rr(rng, 0.68, 0.78)];
  let ang = rr(rng, -0.08, 0.08), sign = chance(rng, 0.5) ? 1 : -1;
  const pts = [[0, 0]];
  let last = 0;
  for (const c of [...cuts, 1]) {
    const segLen = (c - last) * L;
    const p = pts[pts.length - 1];
    pts.push([p[0] + Math.sin(ang) * segLen, p[1] + Math.cos(ang) * segLen]);
    ang += sign * rr(rng, 0.26, 0.6); sign = -sign; last = c;
  }
  h.line = pts.map(rp);
  h.len = Math.round(polyLen(h.line));
  const end = pointAt(h.line, h.len);
  h.tee = [0, 0];
  h.hw = round1(par === 3 ? rr(rng, 12, 16) : rr(rng, 14, 21));
  h.rough = round1(rr(rng, 9, 13));
  h.deep = round1(rr(rng, 11, 15));
  h.fwStart = par === 3 ? Math.max(20, Math.round(h.len - rr(rng, 55, 80))) : Math.round(rr(rng, 95, 125));
  // edges beyond the deep rough: [left, right]
  const side = chance(rng, 0.5) ? 1 : -1; // +1 = right
  const E = { pine: ['trees', 'trees'], coastal: ['dunes', 'dunes'], highland: ['trees', 'trees'], volcanic: ['rock', 'rock'], spooky: ['trees', 'trees'] }[venue].slice();
  if (venue === 'coastal') E[side > 0 ? 1 : 0] = 'sea';
  if (venue === 'highland') { E[side > 0 ? 1 : 0] = 'rock'; h.slope = { side: -side, k: round1(rr(rng, 0.05, 0.1)) }; } // rolls away from the high ground
  h.edges = E;
  h.decorSide = side;
  // ---- the green ----
  h.green = { c: rp(end.p), r: round1(par === 3 ? rr(rng, 10.5, 13.5) : rr(rng, 12, 16)), tilt: round1(rr(rng, 0, 1)) };
  const pa = rr(rng, 0, Math.PI * 2), pr = rr(rng, 0, h.green.r * 0.45);
  h.pin = rp([h.green.c[0] + Math.cos(pa) * pr, h.green.c[1] + Math.sin(pa) * pr]);
  const shrink = 1 - 0.35 * h.green.tilt;
  h.rings = { gold: round1(RINGS.GOLD * shrink), pale: round1(RINGS.PALE * (1 - 0.3 * h.green.tilt)) };

  const at = (s, d) => { const q = pointAt(h.line, s); return rp(off(q.p, q.n, d)); };
  const tanAng = (s) => { const q = pointAt(h.line, s); return Math.atan2(q.t[1], q.t[0]); };
  const landing = Math.min(h.len - 70, rr(rng, 225, 270)); // where drives come down

  // ---- crossing: island to island over open water ----
  if (o.crossing) {
    o.spend();
    h.crossing = true;
    h.islands = [{ c: [0, 0], r: 13 }];
    if (par >= 4) {
      const ms = h.len * rr(rng, 0.5, 0.6);
      h.islands.push({ c: at(ms, rr(rng, -18, 18)), r: round1(rr(rng, 19, 25)) });
    }
    h.islands.push({ c: h.green.c, r: round1(h.green.r + 6) });
    return finish(h);
  }
  // ---- bunkers round the green ----
  const nb = ri(rng, 1, 3);
  for (let i = 0; i < nb; i++) {
    const a = tanAng(h.len) + Math.PI + rr(rng, -1.6, 1.6) + (i * 2.1);
    const d = h.green.r + rr(rng, 2.5, 5);
    h.shapes.push({ k: 'bunker', c: rp([h.green.c[0] + Math.cos(a) * d, h.green.c[1] + Math.sin(a) * d]), rx: round1(rr(rng, 5, 8)), ry: round1(rr(rng, 3, 4.5)), rot: round1(a + Math.PI / 2) });
  }
  // ---- island green (short holes) ----
  const islandGreen = par === 3 && chance(rng, venue === 'coastal' ? 0.5 : 0.22) && o.budget() > 0;
  if (islandGreen) {
    o.spend();
    h.shapes = h.shapes.filter((s) => s.k !== 'bunker');
    h.island = { r: round1(h.green.r + 2.5), water: round1(h.green.r + rr(rng, 18, 24)) };
    h.drop = at(h.len - h.island.water - 7, 0);
    return finish(h);
  }
  // ---- fairway bunkers ----
  if (par >= 4) for (let i = 0, k = ri(rng, 0, 2); i < k; i++) {
    const s = landing + rr(rng, -25, 25), sd = chance(rng, 0.5) ? 1 : -1;
    h.shapes.push({ k: 'bunker', c: at(s, sd * (h.hw + rr(rng, -3, 5))), rx: round1(rr(rng, 6, 10)), ry: round1(rr(rng, 3.5, 5)), rot: round1(tanAng(s)) });
  }
  // ---- venue hazards ----
  const pond = (s, sd) => h.shapes.push({ k: 'water', c: at(s, sd * (h.hw + h.rough + rr(rng, 2, 8))), rx: round1(rr(rng, 22, 34)), ry: round1(rr(rng, 10, 15)), rot: round1(tanAng(s)) });
  if (venue === 'pine') {
    for (let i = 0, k = ri(rng, 0, 2); i < k && par >= 4; i++) h.shapes.push({ k: 'leaves', c: at(landing + rr(rng, -40, 30), rr(rng, -h.hw + 4, h.hw - 4)), rx: round1(rr(rng, 3.5, 5.5)), ry: round1(rr(rng, 2.5, 4)), rot: round1(rr(rng, 0, 3)) });
    if (chance(rng, 0.4)) pond(rr(rng, 0.35, 0.75) * h.len, chance(rng, 0.5) ? 1 : -1);
  } else if (venue === 'spooky') {
    if (chance(rng, 0.6)) pond(rr(rng, 0.35, 0.75) * h.len, side);
    if (par >= 4) for (let i = 0, k = ri(rng, 1, 2); i < k; i++) h.shapes.push({ k: 'rock', icon: '🎃', c: at(landing + rr(rng, -30, 40), rr(rng, -h.hw, h.hw)), r: 2.6 });
  } else if (venue === 'highland') {
    if (par >= 4) for (let i = 0, k = ri(rng, 1, 2); i < k; i++) h.shapes.push({ k: 'rock', c: at(landing + rr(rng, -25, 45), rr(rng, -h.hw - 4, h.hw + 4)), r: round1(rr(rng, 2.8, 3.8)) });
  } else if (venue === 'volcanic') {
    if (par >= 4) for (let i = 0, k = ri(rng, 1, 2); i < k; i++) {
      const s = landing + rr(rng, -35, 45);
      h.shapes.push({ k: 'lava', c: at(s, (chance(rng, 0.5) ? 1 : -1) * rr(rng, 4, h.hw + 6)), rx: round1(rr(rng, 7, 12)), ry: round1(rr(rng, 4.5, 7)), rot: round1(tanAng(s) + rr(rng, -0.5, 0.5)) });
    }
    if (par === 3 && chance(rng, 0.5)) h.shapes.push({ k: 'lava', c: at(h.len * 0.55, rr(rng, -8, 8)), rx: 12, ry: 6, rot: round1(tanAng(h.len * 0.55) + 1.5) });
    for (let i = 0, k = par >= 4 ? ri(rng, 2, 3) : 0; i < k; i++) h.shapes.push({ k: 'rock', c: at(landing + rr(rng, -40, 60), rr(rng, -h.hw - 2, h.hw + 2)), r: round1(rr(rng, 2.5, 3.5)) });
  }
  // the venue's animal guards a patch of the landing zone on longer holes
  if (par >= 4 && chance(rng, 0.5)) {
    const s = landing + rr(rng, -15, 20), sd = chance(rng, 0.5) ? 1 : -1;
    const an = VENUES[venue].animal;
    const homeD = an.to === 'deep' ? h.hw + h.rough + h.deep / 2 : h.hw + h.rough / 2;
    h.animal = { ...an, c: at(s, rr(rng, -h.hw * 0.4, h.hw * 0.4)), rx: round1(rr(rng, 8, 11)), ry: round1(rr(rng, 5.5, 7.5)), rot: round1(tanAng(s)), home: at(s - 28, sd * homeD) };
  }
  // ---- obstacles any venue can have ----
  if (par >= 4 && o.budget() > 0 && chance(rng, 0.28)) { // the burn: a river cut across on the diagonal
    o.spend();
    const s = h.len * rr(rng, 0.42, 0.62), q = pointAt(h.line, s);
    const a = Math.atan2(q.t[1], q.t[0]) + Math.PI / 2 + (chance(rng, 0.5) ? 1 : -1) * rr(rng, 0.45, 0.8);
    const reach = 80;
    h.burn = { a: rp([q.p[0] - Math.cos(a) * reach, q.p[1] - Math.sin(a) * reach]), b: rp([q.p[0] + Math.cos(a) * reach, q.p[1] + Math.sin(a) * reach]), w: 7 };
    if (chance(rng, 0.5)) { const ba = Math.atan2(q.t[1], q.t[0]); h.bridge = { a: rp([q.p[0] - Math.cos(ba) * 8, q.p[1] - Math.sin(ba) * 8]), b: rp([q.p[0] + Math.cos(ba) * 8, q.p[1] + Math.sin(ba) * 8]), w: 4.5 }; }
  }
  if (o.budget() > 0 && chance(rng, par === 3 ? 0.2 : 0.35)) { // the gust: a moving band of fast air
    o.spend();
    const s = h.len * rr(rng, 0.35, 0.7);
    h.gust = { s1: Math.round(s), s2: Math.round(s + rr(rng, 25, 40)), top: Math.round(rr(rng, 18, 24)), speed: Math.round(rr(rng, 34, 48)), period: round1(rr(rng, 3.2, 5)), phase: round1(rr(rng, 0, 6.28)) };
  }
  if (par >= 4 && o.budget() > 0 && chance(rng, 0.12)) { // the portal: a satellite green that comes out by the pin
    o.spend();
    const s = h.len * rr(rng, 0.45, 0.6), sd = chance(rng, 0.5) ? 1 : -1;
    const c = at(s, sd * (h.hw + h.rough + 4));
    const ea = rr(rng, 0, Math.PI * 2);
    h.portal = { c, r: 5.5, water: 12.5, exit: rp([h.pin[0] + Math.cos(ea) * 2.2, h.pin[1] + Math.sin(ea) * 2.2]) };
  }
  if (o.budget() > 0 && chance(rng, 0.12)) { // the arm: a red bar sweeping in front of the green
    o.spend();
    h.arm = { c: at(h.len - h.green.r - 16, 0), len: Math.round(rr(rng, 16, 22)), w: round1(rr(rng, 0.8, 1.3)) * (chance(rng, 0.5) ? 1 : -1), phase: round1(rr(rng, 0, 6.28)) };
  }
  if (par >= 4 && chance(rng, 0.45)) { // the cart path, beside the fairway
    const sd = chance(rng, 0.5) ? 1 : -1, dd = sd * (h.hw + 4.5);
    const ps = [];
    for (let s = 15; s <= h.len - h.green.r - 12; s += 20) ps.push(at(s, dd));
    if (ps.length >= 2) h.path = { pts: ps, w: 3.2 };
  }
  return finish(h);
}
function finish(h) {
  h.yardsToPin = Math.round(dist(h.tee, h.pin));
  return h;
}

// ---------- surfaces ----------
// What the ground is at a point: tee, fairway, rough, deep, bunker, leaves, path, bridge, green, sat
// (the portal's satellite green), water, lava, trees (out: the ball drops into the deep rough).
function surfaceAt(h, p) {
  if (h.portal && dist(h.portal.c, p) <= h.portal.r) return 'sat';
  if (dist(h.green.c, p) <= h.green.r) return 'green';
  if (h.island && dist(h.green.c, p) <= h.island.r) return 'rough';
  if (h.bridge && inCapsule(h.bridge, p)) return 'bridge';
  for (const s of h.shapes) if (s.k === 'lava' && inEllipse(s, p)) return 'lava';
  if (h.burn && inCapsule(h.burn, p)) return 'water';
  for (const s of h.shapes) if (s.k === 'water' && inEllipse(s, p)) return 'water';
  if (h.portal && dist(h.portal.c, p) <= h.portal.water) return 'water';
  if (h.island && dist(h.green.c, p) <= h.island.water) return 'water';
  if (h.drop && dist(h.drop, p) <= 4) return 'fairway';
  if (h.crossing) {
    if (dist(h.tee, p) <= 5) return 'tee';
    for (const is of h.islands) { const d = dist(is.c, p); if (d <= is.r) return d > is.r - 3 ? 'rough' : 'fairway'; }
    return 'water';
  }
  if (dist(h.tee, p) <= 5) return 'tee';
  for (const s of h.shapes) if ((s.k === 'bunker' || s.k === 'leaves') && inEllipse(s, p)) return s.k;
  if (h.path && inPath(h.path, p) >= 0) return 'path';
  const q = project(h.line, p);
  if (q.s < -14 || q.s > h.len + 26) return edgeAt(h, q.d);
  const ad = Math.abs(q.d);
  if (ad <= h.hw && q.s >= h.fwStart) return 'fairway';
  if (ad <= h.hw + h.rough) return 'rough';
  if (ad <= h.hw + h.rough + h.deep) return 'deep';
  return edgeAt(h, q.d);
}
function edgeAt(h, d) {
  const e = h.edges[d > 0 ? 1 : 0];
  return e === 'sea' ? 'water' : e === 'dunes' ? 'deep' : 'trees';
}
const isWet = (s) => s === 'water' || s === 'lava';
const playable = (s) => !isWet(s) && s !== 'trees';

// ---------- time-based hazards ----------
const armAngle = (arm, t) => arm.phase + arm.w * t;
const armEnd = (arm, t) => { const a = armAngle(arm, t); return [arm.c[0] + Math.cos(a) * arm.len, arm.c[1] + Math.sin(a) * arm.len]; };
const gustPush = (g, t) => g.speed * Math.sin((2 * Math.PI * t) / g.period + g.phase); // + = to the right of the hole

// ---------- the shot ----------
// strike from where the meter stopped (0..1.15): distance factor and quality
function strike(p) {
  p = Math.max(0.05, Math.min(METER.MAX, Number(p) || 0));
  if (p <= METER.PURE) return { p, f: p / METER.PURE, q: p >= METER.SOLID ? 'solid' : 'controlled' };
  if (p <= 1) return { p, f: 1 + (0.08 * (p - METER.PURE)) / (1 - METER.PURE), q: 'pure' };
  return { p, f: 1.08 + (p - 1) / METER.PURE / 3, q: 'over' };
}
// full-swing carry of a club from a lie (no wind): the aim preview uses it
function carryOf(club, lie, p = 1) {
  const c = CLUB[club] || CLUBS[0], L = LIES[lie] || LIES.fairway;
  let carry = c.carry * strike(p).f * L.d;
  if (L.cap) carry = Math.min(carry, L.cap);
  return carry;
}
// the club for a distance: the shortest one that carries it with a solid swing, else the longest
function clubFor(distance, lie) {
  for (let i = CLUBS.length - 1; i >= 0; i--) if (carryOf(CLUBS[i].id, lie, 0.97) + CLUBS[i].roll * 0.6 >= distance) return CLUBS[i].id;
  return CLUBS[0].id;
}

// Simulate one shot. ball: { x, y, lie, from? } shot: { aim (radians, world), club, p }
// t0: game clock (seconds) when the club meets the ball, for the gust and the arm. rng: deterministic.
// Returns { frames: [[x, y, h, t]], end, lie, penalty, holed, putts, events, carry }.
function simulateShot(h, ball, shot, t0, rng) {
  const club = CLUB[shot.club] || CLUBS[0];
  const lie = LIES[ball.lie] ? ball.lie : 'fairway';
  const L = LIES[lie];
  const st = strike(shot.p);
  const dir = [Math.sin(shot.aim), Math.cos(shot.aim)], right = [dir[1], -dir[0]];
  const wv = [Math.sin(h.wind.dir) * h.wind.mph, Math.cos(h.wind.dir) * h.wind.mph]; // wind blows toward dir
  const along = wv[0] * dir[0] + wv[1] * dir[1], cross = wv[0] * right[0] + wv[1] * right[1];
  let carry = club.carry * st.f * L.d;
  if (L.cap) carry = Math.min(carry, L.cap);
  carry *= 1 + 0.004 * along;
  const sigma = club.spread * club.carry * 0.03 * L.sp * (st.q === 'pure' ? 0.6 : st.q === 'over' ? 1.25 : 1) * Math.min(1, 0.35 + st.f * 0.65);
  const noise = rng ? gauss(rng) * sigma : 0; // rng null: the expected shot (computer players plan with it)
  const windDrift = 0.003 * carry * cross;
  const curve = st.q === 'over' ? ((rng ? rng() : 1) < 0.5 ? -1 : 1) * ((st.p - 1) / 0.15) * 0.08 * carry : 0;
  const apex = club.apex * Math.min(1.05, 0.45 + 0.55 * st.f) * (lie === 'bunker' || lie === 'leaves' ? 1.15 : 1);
  const T = 0.9 + carry / 115;
  const start = [ball.x, ball.y];
  const frames = [];
  const events = [];
  // ---- flight ----
  let gv = 0, gx = 0; // the gust's sideways speed and push so far
  const steps = Math.max(10, Math.ceil(T * 40));
  let pos = start, hgt = 0;
  for (let i = 1; i <= steps; i++) {
    const u = i / steps, dt = T / steps, t = t0 + u * T;
    const latBase = noise * u + windDrift * u * u + curve * u * u;
    const base = [start[0] + dir[0] * carry * u + right[0] * latBase, start[1] + dir[1] * carry * u + right[1] * latBase];
    hgt = 4 * apex * u * (1 - u);
    if (h.gust) {
      const q = project(h.line, base);
      const inside = q.s >= h.gust.s1 && q.s <= h.gust.s2 && hgt < h.gust.top;
      if (inside) { gv += (gustPush(h.gust, t) - gv) * Math.min(1, 4 * dt); if (!events.includes('gust')) events.push('gust'); }
      else gv -= gv * Math.min(1, 1.5 * dt);
      const n = q.tan ? [q.tan[1], -q.tan[0]] : right;
      gx += gv * dt;
      pos = [base[0] + n[0] * gx, base[1] + n[1] * gx];
    } else pos = base;
    if (i % 2 === 0 || i === steps) frames.push([round1(pos[0]), round1(pos[1]), round1(hgt), round1(t - t0)]);
  }
  const landT = T;
  let heading = [pos[0] - frames[Math.max(0, frames.length - 3)][0], pos[1] - frames[Math.max(0, frames.length - 3)][1]];
  { const l = Math.hypot(heading[0], heading[1]) || 1; heading = [heading[0] / l, heading[1] / l]; }
  const res = { frames, events, carry: Math.round(dist(start, pos)), penalty: 0, holed: false, putts: 0, quality: st.q };
  // ---- landing ----
  const surf0 = surfaceAt(h, pos);
  if (surf0 === 'green' && dist(pos, h.pin) <= CUP * 0.8) return done(res, pos, 'green', { holed: true, ev: 'dunk' });
  if (isWet(surf0)) return penalty(h, res, ball, start, pos, surf0);
  if (surf0 === 'trees') return intoTrees(h, res, pos);
  // ---- roll ----
  const strikeRoll = Math.max(0.3, Math.min(1.15, st.f));
  let energy = club.roll * strikeRoll * (1 + 0.008 * Math.max(0, along)) * (lie === 'bunker' || lie === 'leaves' ? 0.4 : 1);
  if (surf0 === 'green' || surf0 === 'sat') energy *= 0.55; // a high ball checks up a little on the green
  let t = landT, lastSafe = pos, kicked = 0;
  const ds = 0.4;
  for (let guard = 0; guard < 4000 && energy > 0; guard++) {
    const surf = surfaceAt(h, pos);
    const m = ROLL[surf] ?? 1;
    // kick boulders, basalt rocks and jack-o'-lanterns stop a rolling ball and send it on up the hole
    const rock = kicked < 2 && h.shapes.find((s) => s.k === 'rock' && dist(s.c, pos) <= s.r + 0.3);
    if (rock) {
      kicked++;
      const q = project(h.line, pos);
      const hd = q.tan || heading;
      pos = [rock.c[0] + hd[0] * (rock.r + 0.6), rock.c[1] + hd[1] * (rock.r + 0.6)];
      heading = hd; energy = 26;
      if (!events.includes('kick')) events.push('kick');
      continue;
    }
    // the sweeping arm flings the ball clear along its arc
    if (h.arm) {
      const e = armEnd(h.arm, t0 + t);
      if (segDist(h.arm.c, e, pos) <= 1.3) {
        const a = armAngle(h.arm, t0 + t), sg = Math.sign(h.arm.w);
        heading = [-Math.sin(a) * sg, Math.cos(a) * sg];
        energy = 30; t += 0.05;
        pos = [pos[0] + heading[0] * 2, pos[1] + heading[1] * 2];
        if (!events.includes('arm')) events.push('arm');
        continue;
      }
    }
    // the crowned cart path funnels the ball along it
    if (surf === 'path' && h.path) {
      const i = inPath(h.path, pos);
      if (i >= 0) {
        const a = h.path.pts[i], b = h.path.pts[i + 1], l = dist(a, b);
        let tg = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
        if (tg[0] * heading[0] + tg[1] * heading[1] < 0) tg = [-tg[0], -tg[1]];
        heading = [heading[0] * 0.8 + tg[0] * 0.2, heading[1] * 0.8 + tg[1] * 0.2];
      }
    }
    // high ground on one side: the ball drifts down the slope
    if (h.slope) {
      const q = project(h.line, pos);
      const n = q.tan ? [q.tan[1], -q.tan[0]] : right;
      heading = [heading[0] + n[0] * h.slope.side * h.slope.k * 0.08, heading[1] + n[1] * h.slope.side * h.slope.k * 0.08];
    }
    const hl = Math.hypot(heading[0], heading[1]) || 1; heading = [heading[0] / hl, heading[1] / hl];
    const next = [pos[0] + heading[0] * ds, pos[1] + heading[1] * ds];
    const ns = surfaceAt(h, next);
    if (isWet(ns)) { pos = next; frames.push([round1(pos[0]), round1(pos[1]), 0, round1(t)]); return penalty(h, res, ball, start, lastSafe, ns, true); }
    if (ns === 'trees') break; // stops at the tree line
    pos = next;
    if (playable(ns)) lastSafe = pos;
    energy -= ds / Math.max(0.03, m);
    const speed = Math.max(2.5, Math.sqrt(Math.max(0, energy)) * 5.5);
    t += ds / speed;
    if (ns === 'green' && dist(pos, h.pin) <= CUP && energy < 7) { frames.push([round1(h.pin[0]), round1(h.pin[1]), 0, round1(t)]); return done(res, h.pin, 'green', { holed: true, ev: 'holed' }); }
    if (guard % 3 === 0) frames.push([round1(pos[0]), round1(pos[1]), 0, round1(t)]);
  }
  frames.push([round1(pos[0]), round1(pos[1]), 0, round1(t)]);
  let rest = surfaceAt(h, pos);
  // a ball at rest in the satellite green drops into the portal and comes out beside the pin
  if (rest === 'sat') {
    events.push('portal');
    pos = h.portal.exit; rest = 'green';
    frames.push([round1(pos[0]), round1(pos[1]), 0, round1(t + 0.6)]);
  }
  // the venue's animal carries a ball that stops in its patch off to the rough
  if (h.animal && !['green', 'sat'].includes(rest) && inEllipse(h.animal, pos)) {
    events.push('animal');
    pos = h.animal.home; rest = surfaceAt(h, pos);
    frames.push([round1(pos[0]), round1(pos[1]), 0, round1(t + 1)]);
  }
  return done(res, pos, rest);
}

function done(res, pos, lie, x = {}) {
  res.end = [round1(pos[0]), round1(pos[1])];
  res.lie = lie;
  if (x.holed) { res.holed = true; res.events.push(x.ev); }
  return res;
}
function intoTrees(h, res, pos) {
  // the ball drops straight down at the tree line, into the deep rough
  const q = project(h.line, pos);
  const s = Math.max(-10, Math.min(h.len + 20, q.s));
  const lim = h.hw + h.rough + h.deep - 1.5;
  const at = pointAt(h.line, s);
  let p = off(at.p, at.n, Math.sign(q.d || 1) * Math.min(Math.abs(q.d), lim));
  if (!playable(surfaceAt(h, p))) p = at.p;
  res.events.push('trees');
  res.frames.push([round1(p[0]), round1(p[1]), 0, round1(res.frames[res.frames.length - 1][3] + 0.5)]);
  return done(res, p, surfaceAt(h, p));
}
// water or lava: one penalty stroke and a drop on playable ground
function penalty(h, res, ball, start, pos, kind, rolledIn = false) {
  res.penalty = 1;
  res.events.push(kind === 'lava' ? 'lava' : 'water');
  let p;
  if (h.crossing) p = [ball.x, ball.y];                                    // replay from the island you played from
  else if (h.island && dist(h.green.c, pos) <= h.island.water + 1) p = h.drop; // the island green's drop zone
  else if (rolledIn) p = pos;                                              // where it rolled in
  else { // back along the line of flight to the first playable ground
    p = [ball.x, ball.y];
    const d = dist(start, pos);
    for (let k = d; k >= 0; k -= 2) {
      const q = [start[0] + ((pos[0] - start[0]) * k) / d, start[1] + ((pos[1] - start[1]) * k) / d];
      if (playable(surfaceAt(h, q)) && surfaceAt(h, q) !== 'sat') { p = q; break; }
    }
  }
  let lie = surfaceAt(h, p);
  if (!playable(lie) || lie === 'sat') { p = [ball.x, ball.y]; lie = ball.lie; }
  res.frames.push([round1(p[0]), round1(p[1]), 0, round1(res.frames[res.frames.length - 1][3] + 0.8)]);
  return done(res, p, lie);
}

// on the green: putts from the rings
// A computer golfer: tries a spread of clubs, strengths and lines with the expected (no-miss) shot and
// picks the one that finishes best. skill 0..1 sets how well it then times the meter.
function planShot(h, ball, t0) {
  const here = [ball.x, ball.y];
  const toPin = Math.atan2(h.pin[0] - ball.x, h.pin[1] - ball.y);
  const dPin = dist(here, h.pin);
  let best = null;
  const score = (r) => {
    if (r.holed) return -100;
    const d = dist(r.end, h.pin);
    if (r.lie === 'green') return (puttsFor(h, r.end) - 1) * 6 + d * 0.05;
    const lieCost = { fairway: 0, tee: 0, path: 2, bridge: 2, rough: 8, deep: 18, bunker: 16, leaves: 14 }[r.lie] ?? 10;
    return 4 + d * 0.11 + lieCost + r.penalty * 40;
  };
  const clubs = CLUBS.filter((c) => carryOf(c.id, ball.lie) * 0.3 <= dPin + 30);
  for (const c of clubs.length ? clubs : [CLUBS[CLUBS.length - 1]]) {
    for (const p of [0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.88, 0.97]) {
      for (const da of [-0.35, -0.2, -0.1, -0.04, 0, 0.04, 0.1, 0.2, 0.35]) {
        const shot = { aim: toPin + da, club: c.id, p };
        const r = simulateShot(h, ball, shot, t0, null);
        const sc = score(r);
        if (!best || sc < best.sc) best = { sc, shot };
      }
    }
  }
  return best.shot;
}

function puttsFor(h, pos) {
  const d = dist(pos, h.pin);
  return d <= h.rings.gold ? 1 : d <= h.rings.pale ? 2 : 3;
}

module.exports = {
  CLUBS, CLUB, LIES, ROLL, METER, RINGS, VENUES, VENUE_IDS, CUP,
  rngFor, generateCourse, buildHole, surfaceAt, simulateShot, strike, carryOf, clubFor, puttsFor, planShot, project, pointAt,
  armAngle, armEnd, gustPush, dist,
};
