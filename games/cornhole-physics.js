'use strict';
// 3D cornhole physics in inches, using position-based dynamics (PBD).
//   x = left/right, y = down the lane (foul line at y = 0), z = up.
// Regulation dimensions: 24" x 48" board, front edge 27 ft from the foul line, top surface 4" high
// at the front and 12" at the back, 6" hole centred 9" from the top edge. Bags are 6" x 6" x 1.5".
// Each bag is a soft 4x4 grid of particles held together by stretch/shear/bend constraints, so a
// bag can drape over the lip, hang off an edge, sit on top of another bag, and be shoved in.

const G = 386.09; // in/s^2
const B = { W: 24, L: 48, Y0: 324, Y1: 372, ZF: 4, ZB: 12, HOLE_Y: 363, HOLE_R: 3 };
const BAG = { N: 4, R: 0.75, SP: 1.5 };
const PER = BAG.N * BAG.N;
const SLOPE = (B.ZB - B.ZF) / B.L;
const NL = Math.hypot(SLOPE, 1);
const NT = [0, -SLOPE / NL, 1 / NL]; // board top normal

const SIM = {
  DT: 1 / 600,
  ITERS: 3,
  MU_BOARD: 0.5,
  MU_RIM: 0.12,      // the hole's edge is rounded and slick
  MU_GROUND: 0.9,
  MU_BAG: 0.75,
  THUD: 0.62,         // a hard landing squashes the bag and kills this share of its sliding speed
  THUD_MIN: 60,       // in/s of impact before the thud kicks in
  SLEEP_V: 0.5,       // in/s of whole-bag motion
  SLEEP_JITTER: 4,    // in/s of any single particle
  SLEEP_T: 0.5,
  MAX_T: 6,
  SETTLE_AFTER: 1.0,  // once the thrown bag is resolved, give the rest this long, then settle everything
  INTERNAL: 0.98,
  MARGIN: 0.05,      // inches: a particle this close to a surface counts as resting on it     // share of internal (shape) velocity kept per step
  FPS: 30,
};

const surf = (y) => B.ZF + ((y - B.Y0) / B.L) * (B.ZB - B.ZF);
const inFoot = (x, y) => Math.abs(x) <= B.W / 2 && y >= B.Y0 && y <= B.Y1;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const SHEAR_K = 0.05, BEND_K = 0.004; // low bend = floppy bag that folds into the hole
// constraint template for one bag: [a, b, rest, stiffness]
const TEMPLATE = (() => {
  const out = [];
  const N = BAG.N, S = BAG.SP, idx = (i, j) => j * N + i;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      if (i + 1 < N) out.push([idx(i, j), idx(i + 1, j), S, 1]);
      if (j + 1 < N) out.push([idx(i, j), idx(i, j + 1), S, 1]);
      if (i + 1 < N && j + 1 < N) {
        out.push([idx(i, j), idx(i + 1, j + 1), S * Math.SQRT2, SHEAR_K]);
        out.push([idx(i + 1, j), idx(i, j + 1), S * Math.SQRT2, SHEAR_K]);
      }
      if (i + 2 < N) out.push([idx(i, j), idx(i + 2, j), 2 * S, BEND_K]);
      if (j + 2 < N) out.push([idx(i, j), idx(i, j + 2), 2 * S, BEND_K]);
    }
  }
  return out;
})();

class World {
  constructor() {
    this.bags = [];
    this.pos = new Float64Array(0);
  }

  // Rebuild typed arrays from a plain list of bags: { id, by, st, pts: [x,y,z,...] (16 pts) }
  static fromBags(list) {
    const w = new World();
    const n = list.length * PER;
    w.pos = new Float64Array(n * 3);
    w.prev = new Float64Array(n * 3);
    w.vel = new Float64Array(n * 3);
    w.envC = new Float64Array(n * 3);
    w.envMu = new Float64Array(n);
    w.envN = new Float64Array(n * 3);
    w.bags = list.map((b, k) => {
      for (let i = 0; i < PER * 3; i++) w.pos[k * PER * 3 + i] = b.pts[i];
      return { id: b.id, by: b.by, st: b.st, base: k * PER, awake: false, still: 0, first: b.first || null, touchedBoard: !!b.touchedBoard };
    });
    return w;
  }

  toBags() {
    return this.bags.map((b) => ({
      id: b.id, by: b.by, st: b.st, first: b.first, touchedBoard: b.touchedBoard,
      pts: Array.from(this.pos.subarray(b.base * 3, (b.base + PER) * 3)),
    }));
  }

  centre(b) {
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < PER; i++) { const k = (b.base + i) * 3; x += this.pos[k]; y += this.pos[k + 1]; z += this.pos[k + 2]; }
    return [x / PER, y / PER, z / PER];
  }

  live(b) { return b.st === 'air' || b.st === 'board'; }

  bulkSpeed(b) {
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < PER; i++) { const k = (b.base + i) * 3; x += this.vel[k]; y += this.vel[k + 1]; z += this.vel[k + 2]; }
    return Math.hypot(x, y, z) / PER;
  }

  // ----- environment collisions for one particle -----
  collideEnv(p) {
    const R = BAG.R, k = p * 3, P = this.pos;
    let x = P[k], y = P[k + 1], z = P[k + 2];
    const ox = x, oy = y, oz = z;
    let mu = -1;
    const M = SIM.MARGIN;
    let nX = 0, nY = 0, nZ = 0;

    if (z < R + M) { if (z < R) z = R; mu = SIM.MU_GROUND; nX = 0; nY = 0; nZ = 1; }

    const dxh = x, dyh = y - B.HOLE_Y, dh = Math.hypot(dxh, dyh);
    const foot = inFoot(x, y);
    const zs = surf(clamp(y, B.Y0, B.Y1));

    if (foot && dh < B.HOLE_R) {
      // inside the hole's column: the rim edge and the inside wall
      if (z < zs + R && dh > 1e-6) {
        const ux = dxh / dh, uy = dyh / dh;
        if (z > zs - R) {
          const rx = ux * B.HOLE_R, ry = B.HOLE_Y + uy * B.HOLE_R, rz = surf(ry);
          let ex = x - rx, ey = y - ry, ez = z - rz;
          const ed = Math.hypot(ex, ey, ez);
          if (ed < R + M && ed > 1e-9) {
            if (ed < R) { const push = (R - ed) / ed; x += ex * push; y += ey * push; z += ez * push; }
            mu = SIM.MU_RIM; nX = ex / ed; nY = ey / ed; nZ = ez / ed;
          }
        }
        if (z <= zs) {
          const lim = B.HOLE_R - R;
          const d2 = Math.hypot(x, y - B.HOLE_Y);
          if (d2 > lim) { const s = lim / d2; nX = -x / d2; nY = -(y - B.HOLE_Y) / d2; nZ = 0; x *= s; y = B.HOLE_Y + (y - B.HOLE_Y) * s; mu = SIM.MU_RIM; }
        }
      }
    } else if (foot && z < zs + R + M && z > zs - 3) {
      // resting on (or sliding over) the sloped top
      const s = (z - zs) / NL;
      if (s < R + M) {
        if (s < R) { const push = R - s; x += NT[0] * push; y += NT[1] * push; z += NT[2] * push; }
        mu = SIM.MU_BOARD; nX = NT[0]; nY = NT[1]; nZ = NT[2];
      }
    } else if (foot && z <= zs - 3) {
      // somehow inside the box: leave through the nearest side
      const opts = [[x + B.W / 2, -1, 0], [B.W / 2 - x, 1, 0], [y - B.Y0, 0, -1], [B.Y1 - y, 0, 1]];
      opts.sort((a, b) => a[0] - b[0]);
      x += opts[0][1] * (opts[0][0] + R); y += opts[0][2] * (opts[0][0] + R); mu = SIM.MU_BOARD; nX = opts[0][1]; nY = opts[0][2]; nZ = 0;
    } else if (!foot) {
      // sides and front/back faces of the box
      const cy = clamp(y, B.Y0, B.Y1);
      const cx = clamp(x, -B.W / 2, B.W / 2);
      const cz = clamp(z, 0, surf(cy));
      let ex = x - cx, ey = y - cy, ez = z - cz;
      const ed = Math.hypot(ex, ey, ez);
      if (ed < R + M && ed > 1e-9) {
        if (ed < R) { const push = (R - ed) / ed; x += ex * push; y += ey * push; z += ez * push; }
        mu = SIM.MU_BOARD; nX = ex / ed; nY = ey / ed; nZ = ez / ed;
      }
    }

    if (mu >= 0) {
      this.envN[k] = nX; this.envN[k + 1] = nY; this.envN[k + 2] = nZ;
      P[k] = x; P[k + 1] = y; P[k + 2] = z;
      this.envC[k] += x - ox; this.envC[k + 1] += y - oy; this.envC[k + 2] += z - oz;
      this.envMu[p] = Math.max(this.envMu[p], mu);
      return mu === SIM.MU_GROUND && !foot ? 'ground' : 'board';
    }
    return null;
  }

  step(dt) {
    const P = this.pos, V = this.vel, Q = this.prev;
    const live = this.bags.filter((b) => this.live(b));
    const awake = live.filter((b) => b.awake);
    this.envC.fill(0);
    this.envMu.fill(0);
    this.envN.fill(0);

    for (const b of awake) {
      for (let i = 0; i < PER; i++) {
        const k = (b.base + i) * 3;
        V[k + 2] -= G * dt;
        Q[k] = P[k]; Q[k + 1] = P[k + 1]; Q[k + 2] = P[k + 2];
        P[k] += V[k] * dt; P[k + 1] += V[k + 1] * dt; P[k + 2] += V[k + 2] * dt;
      }
    }

    const pairMap = new Map();
    for (let it = 0; it < SIM.ITERS; it++) {
      for (const b of awake) {
        for (const [a, c, rest, stiff] of TEMPLATE) {
          const ka = (b.base + a) * 3, kc = (b.base + c) * 3;
          const dx = P[kc] - P[ka], dy = P[kc + 1] - P[ka + 1], dz = P[kc + 2] - P[ka + 2];
          const d = Math.hypot(dx, dy, dz);
          if (d < 1e-9) continue;
          const f = ((d - rest) / d) * 0.5 * stiff;
          P[ka] += dx * f; P[ka + 1] += dy * f; P[ka + 2] += dz * f;
          P[kc] -= dx * f; P[kc + 1] -= dy * f; P[kc + 2] -= dz * f;
        }
      }
      for (const b of awake) {
        for (let i = 0; i < PER; i++) {
          const hit = this.collideEnv(b.base + i);
          if (hit && !b.first) b.first = hit;
          if (hit === 'board') b.touchedBoard = true;
        }
      }
      // bag-on-bag contacts (bounding boxes first, then particle pairs)
      const box = new Map();
      for (const b of live) {
        let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
        for (let i = 0; i < PER; i++) {
          const k = (b.base + i) * 3;
          if (P[k] < x0) x0 = P[k]; if (P[k] > x1) x1 = P[k];
          if (P[k + 1] < y0) y0 = P[k + 1]; if (P[k + 1] > y1) y1 = P[k + 1];
          if (P[k + 2] < z0) z0 = P[k + 2]; if (P[k + 2] > z1) z1 = P[k + 2];
        }
        const m = 2 * BAG.R;
        box.set(b, [x0 - m, y0 - m, z0 - m, x1 + m, y1 + m, z1 + m]);
      }
      for (let x = 0; x < live.length; x++) {
        for (let y = x + 1; y < live.length; y++) {
          const A = live[x], Bb = live[y];
          if (!A.awake && !Bb.awake) continue;
          const ba = box.get(A), bb = box.get(Bb);
          if (ba[0] > bb[3] || bb[0] > ba[3] || ba[1] > bb[4] || bb[1] > ba[4] || ba[2] > bb[5] || bb[2] > ba[5]) continue;
          for (let i = 0; i < PER; i++) {
            const ka = (A.base + i) * 3;
            if (P[ka] < bb[0] || P[ka] > bb[3] || P[ka + 1] < bb[1] || P[ka + 1] > bb[4] || P[ka + 2] < bb[2] || P[ka + 2] > bb[5]) continue;
            for (let j = 0; j < PER; j++) {
              const kb = (Bb.base + j) * 3;
              const dx = P[kb] - P[ka], dy = P[kb + 1] - P[ka + 1], dz = P[kb + 2] - P[ka + 2];
              const d = Math.hypot(dx, dy, dz);
              const min = 2 * BAG.R;
              if (d >= min || d < 1e-9) continue;
              const pen = min - d;
              // landing on a bag that is on the board counts as landing on the board
              if (Bb.touchedBoard && !A.touchedBoard) { A.touchedBoard = true; if (!A.first) A.first = 'board'; }
              if (A.touchedBoard && !Bb.touchedBoard) { Bb.touchedBoard = true; if (!Bb.first) Bb.first = 'board'; }
              // a sleeping bag only wakes for a real hit; light resting contact treats it as solid
              const sleeper = !A.awake ? A : !Bb.awake ? Bb : null;
              if (sleeper) {
                const mover = sleeper === A ? kb : ka;
                const sp = Math.hypot(V[mover], V[mover + 1], V[mover + 2]);
                if (pen > 0.08 || sp > 8) {
                  sleeper.awake = true; sleeper.still = 0; awake.push(sleeper);
                  // it was at rest: its "previous" position is where it is now
                  for (let q = 0; q < PER; q++) { const kk = (sleeper.base + q) * 3; Q[kk] = P[kk]; Q[kk + 1] = P[kk + 1]; Q[kk + 2] = P[kk + 2]; V[kk] = V[kk + 1] = V[kk + 2] = 0; }
                }
              }
              const wa = !A.awake ? 0 : !Bb.awake ? 1 : 0.5;
              const fa = (pen / d) * wa, fb = (pen / d) * (1 - wa);
              P[ka] -= dx * fa; P[ka + 1] -= dy * fa; P[ka + 2] -= dz * fa;
              P[kb] += dx * fb; P[kb + 1] += dy * fb; P[kb + 2] += dz * fb;
              const key = ka * 100000 + kb, prevC = pairMap.get(key);
              if (!prevC) pairMap.set(key, [ka, kb, dx / d, dy / d, dz / d, pen]);
              else { prevC[2] = dx / d; prevC[3] = dy / d; prevC[4] = dz / d; prevC[5] += pen; }
            }
          }
        }
      }
    }

    const pairs = [...pairMap.values()];
    // Positional (Coulomb) friction against board/ground: cancel the sideways slip of this step,
    // fully if it is inside the static cone, partly otherwise. This is what lets a bag rest on a
    // 10 degree slope without creeping.
    for (const b of awake) {
      for (let i = 0; i < PER; i++) {
        const p = b.base + i, k = p * 3;
        const nx = this.envN[k], ny = this.envN[k + 1], nz = this.envN[k + 2];
        if (nx === 0 && ny === 0 && nz === 0) continue;
        // normal "force" this step: what we pushed out, or at least the particle's own weight
        const depth = Math.max(Math.hypot(this.envC[k], this.envC[k + 1], this.envC[k + 2]), G * dt * dt * Math.max(0, nz));
        const dx = P[k] - Q[k], dy = P[k + 1] - Q[k + 1], dz = P[k + 2] - Q[k + 2];
        const dn = dx * nx + dy * ny + dz * nz;
        const tx = dx - dn * nx, ty = dy - dn * ny, tz = dz - dn * nz;
        const tl = Math.hypot(tx, ty, tz);
        if (tl < 1e-12) continue;
        const mu = this.envMu[p];
        const f = tl < (mu + 0.15) * depth ? 1 : Math.min(1, (mu * depth) / tl);
        P[k] -= tx * f; P[k + 1] -= ty * f; P[k + 2] -= tz * f;
      }
    }
    // same Coulomb treatment between bags (fabric on fabric grips hard)
    for (const [ka, kb, nx, ny, nz, pen] of pairs) {
      const dx = (P[kb] - Q[kb]) - (P[ka] - Q[ka]), dy = (P[kb + 1] - Q[kb + 1]) - (P[ka + 1] - Q[ka + 1]), dz = (P[kb + 2] - Q[kb + 2]) - (P[ka + 2] - Q[ka + 2]);
      const dn = dx * nx + dy * ny + dz * nz;
      const tx = dx - dn * nx, ty = dy - dn * ny, tz = dz - dn * nz;
      const tl = Math.hypot(tx, ty, tz);
      if (tl < 1e-12) continue;
      const depth = Math.max(pen, G * dt * dt * Math.abs(nz));
      const f = (tl < (SIM.MU_BAG + 0.15) * depth ? 1 : Math.min(1, (SIM.MU_BAG * depth) / tl)) * 0.5;
      P[ka] += tx * f; P[ka + 1] += ty * f; P[ka + 2] += tz * f;
      P[kb] -= tx * f; P[kb + 1] -= ty * f; P[kb + 2] -= tz * f;
    }
    // velocities, plus the "thud": a hard landing squashes the filling and soaks up speed
    for (const b of awake) {
      for (let i = 0; i < PER; i++) {
        const k = (b.base + i) * 3;
        let vx = (P[k] - Q[k]) / dt, vy = (P[k + 1] - Q[k + 1]) / dt, vz = (P[k + 2] - Q[k + 2]) / dt;
        const cl = Math.hypot(this.envC[k], this.envC[k + 1], this.envC[k + 2]);
        if (cl > 1e-12) {
          const nx = this.envC[k] / cl, ny = this.envC[k + 1] / cl, nz = this.envC[k + 2] / cl;
          let vn = vx * nx + vy * ny + vz * nz;
          if (vn > 0) { vx -= vn * nx; vy -= vn * ny; vz -= vn * nz; vn = 0; }
          const dvn = cl / dt;
          if (dvn > SIM.THUD_MIN) {
            const keep = 1 - SIM.THUD * Math.min(1, dvn / 250);
            vx *= keep; vy *= keep; vz *= keep;
          }
        }
        V[k] = vx; V[k + 1] = vy; V[k + 2] = vz;
      }
      // the filling is lossy: damp each particle's motion relative to the bag as a whole
      let mx = 0, my = 0, mz = 0;
      for (let i = 0; i < PER; i++) { const k = (b.base + i) * 3; mx += V[k]; my += V[k + 1]; mz += V[k + 2]; }
      mx /= PER; my /= PER; mz /= PER;
      for (let i = 0; i < PER; i++) {
        const k = (b.base + i) * 3;
        V[k] = mx + (V[k] - mx) * SIM.INTERNAL; V[k + 1] = my + (V[k + 1] - my) * SIM.INTERNAL; V[k + 2] = mz + (V[k + 2] - mz) * SIM.INTERNAL;
      }
    }
    for (const [ka, kb, nx, ny, nz, pen] of pairs) {
      // bags don't bounce off each other: drop any separating speed the overlap fix created
      let rvx = V[kb] - V[ka], rvy = V[kb + 1] - V[ka + 1], rvz = V[kb + 2] - V[ka + 2];
      let rvn = rvx * nx + rvy * ny + rvz * nz;
      if (rvn > 0) {
        // a particle resting on the board/ground is backed by it, so it behaves as immovable here
        const sa = this.envN[ka] !== 0 || this.envN[ka + 1] !== 0 || this.envN[ka + 2] !== 0;
        const sb = this.envN[kb] !== 0 || this.envN[kb + 1] !== 0 || this.envN[kb + 2] !== 0;
        const wa = sa && !sb ? 0 : !sa && sb ? 1 : 0.5;
        const ca = rvn * wa, cb = rvn * (1 - wa);
        V[ka] += nx * ca; V[ka + 1] += ny * ca; V[ka + 2] += nz * ca;
        V[kb] -= nx * cb; V[kb + 1] -= ny * cb; V[kb + 2] -= nz * cb;
        rvx = V[kb] - V[ka]; rvy = V[kb + 1] - V[ka + 1]; rvz = V[kb + 2] - V[ka + 2];
        rvn = 0;
      }
      // and a hard hit squashes both: shared thud
      const dvn = pen / dt;
      if (dvn > SIM.THUD_MIN) {
        const keep = 1 - SIM.THUD * Math.min(1, dvn / 250);
        const mx = (V[ka] + V[kb]) / 2, my = (V[ka + 1] + V[kb + 1]) / 2, mz = (V[ka + 2] + V[kb + 2]) / 2;
        for (const k of [ka, kb]) { V[k] = mx + (V[k] - mx) * keep; V[k + 1] = my + (V[k + 1] - my) * keep; V[k + 2] = mz + (V[k + 2] - mz) * keep; }
      }
    }

    // hole, sleep
    for (const b of awake) {
      const [cx, cy, cz] = this.centre(b);
      if (Math.hypot(cx, cy - B.HOLE_Y) < B.HOLE_R && cz < surf(B.HOLE_Y) - 1.6) {
        b.st = 'hole'; b.awake = false;
        continue;
      }
      if (b.st === 'air' && b.first) b.st = 'board';
      let vmax = 0, bx = 0, by = 0, bz = 0;
      for (let i = 0; i < PER; i++) {
        const k = (b.base + i) * 3;
        vmax = Math.max(vmax, Math.hypot(V[k], V[k + 1], V[k + 2]));
        bx += V[k]; by += V[k + 1]; bz += V[k + 2];
      }
      const bulk = Math.hypot(bx, by, bz) / PER;
      if (bulk < SIM.SLEEP_V && vmax < SIM.SLEEP_JITTER && b.first) {
        b.still += dt;
        if (b.still > SIM.SLEEP_T) { b.awake = false; for (let i = 0; i < PER; i++) { const k = (b.base + i) * 3; V[k] = V[k + 1] = V[k + 2] = 0; } }
      } else b.still = 0;
    }
  }

  // Final ruling for each bag that is still in play. Bags that touched the ground (or hit the
  // ground before the board) don't count and are cleared off to the side, as in real play.
  rule(pile) {
    for (const b of this.bags) {
      if (b.st !== 'board' && b.st !== 'air') continue;
      let ground = false;
      for (let i = 0; i < PER; i++) {
        const k = (b.base + i) * 3;
        if (this.pos[k + 2] < BAG.R + 0.3 && !inFoot(this.pos[k], this.pos[k + 1])) ground = true;
      }
      if (b.first === 'ground' || !b.touchedBoard) b.st = 'foul';
      else if (ground) b.st = 'off';
      else b.st = 'board';
      if (b.st === 'foul' || b.st === 'off') this.moveToPile(b, pile.n++);
    }
  }

  moveToPile(b, n) {
    const side = n % 2 ? 1 : -1;
    const cx = side * (B.W / 2 + 8 + Math.floor(n / 2) * 1.2), cy = B.Y0 - 10 - Math.floor(n / 2) * 7;
    placeFlat(this.pos, b.base, cx, cy, BAG.R + 0.75 * Math.floor(n / 2) * 0, 0.4 * n);
  }
}

function placeFlat(P, base, cx, cy, cz, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw), N = BAG.N;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const lx = (i - (N - 1) / 2) * BAG.SP, ly = (j - (N - 1) / 2) * BAG.SP;
      const k = (base + j * N + i) * 3;
      P[k] = cx + lx * c - ly * s; P[k + 1] = cy + lx * s + ly * c; P[k + 2] = cz;
    }
  }
}

// Throw parameters -> initial velocity. The player picks two things:
//   power p (0..1): release speed, 250..560 in/s (about 14..32 mph)
//   height h (0..1): release angle, 12..60 degrees. Low and flat skids along the board and can shove
//   other bags; high and steep drops nearly straight down and sticks where it lands.
// Same power at a different height lands somewhere else, just like a real throw.
const HEIGHT = { MIN: 12 * Math.PI / 180, MAX: 60 * Math.PI / 180 };
const SPEED = { MIN: 250, MAX: 560 };
const RELEASE = { y: 6, z: 30 };
const AIM_MAX = 0.06;
const NOISE = { SPEED: 0.0045, AIM: 0.0035 }; // a human never throws exactly the same twice
// the old two-button throws, kept for old clients and tests: what height they correspond to
const STYLE = { slide: 24 * Math.PI / 180, lob: 50 * Math.PI / 180 };
const heightOf = (h) => (typeof h === 'string' ? (STYLE[h] ? (STYLE[h] - HEIGHT.MIN) / (HEIGHT.MAX - HEIGHT.MIN) : 0.4) : clamp(Number.isFinite(h) ? h : 0.4, 0, 1));
const angleOf = (h) => HEIGHT.MIN + heightOf(h) * (HEIGHT.MAX - HEIGHT.MIN);
const speedOf = (p) => SPEED.MIN + clamp(p, 0, 1) * (SPEED.MAX - SPEED.MIN);

// where a noise-free throw comes down to bag height (8"), measured from the foul line, in inches
function landingDistance(p, h) {
  const th = angleOf(h), v = speedOf(p), vz = v * Math.sin(th), vh = v * Math.cos(th);
  const t = (vz + Math.sqrt(vz * vz + 2 * G * (RELEASE.z - 8))) / G;
  return RELEASE.y + vh * t;
}
// the power that lands a throw at distance D for a given height (for tests and computer players)
function powerFor(D, h) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (landingDistance(m, h) < D) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

function launch(p, aim, h, rng) {
  const hh = heightOf(h), th = angleOf(hh);
  const v = speedOf(p) * (1 + (rng() - 0.5) * 2 * NOISE.SPEED);
  const a = clamp(aim, -AIM_MAX, AIM_MAX) + (rng() - 0.5) * 2 * NOISE.AIM;
  const vh = v * Math.cos(th);
  const spin = 7 - 2 * hh; // flat throws spin a little more
  return { vx: vh * Math.sin(a), vy: vh * Math.cos(a), vz: v * Math.sin(th), yaw: a, spin: spin * (rng() < 0.5 ? -1 : 1) };
}

// Simulate one throw against the bags already out. Pure: returns new bag list + playback frames.
function simulateThrow(bags, bag, p, aim, h, rng, pile = { n: 0 }) {
  const w = World.fromBags([...bags, { ...bag, st: 'air', pts: new Array(PER * 3).fill(0) }]);
  const nb = w.bags[w.bags.length - 1];
  const L = launch(p, aim, h, rng);
  placeFlat(w.pos, nb.base, 0, RELEASE.y, RELEASE.z, L.yaw);
  nb.awake = true;
  for (let i = 0; i < PER; i++) {
    const k = (nb.base + i) * 3;
    const rx = w.pos[k], ry = w.pos[k + 1] - RELEASE.y;
    w.vel[k] = L.vx - L.spin * ry; w.vel[k + 1] = L.vy + L.spin * rx; w.vel[k + 2] = L.vz;
  }
  const frames = [];
  const enc = (b) => [b.id, ...Array.from(w.pos.subarray(b.base * 3, (b.base + PER) * 3), (v) => Math.round(v * 10))];
  frames.push([enc(nb)]);
  const every = Math.round(1 / SIM.DT / SIM.FPS);
  let t = 0, step = 0, settleT = 0;
  const moved = new Set([nb.id]);
  while (t < SIM.MAX_T) {
    w.step(SIM.DT);
    t += SIM.DT; step++;
    for (const b of w.bags) if (b.awake) moved.add(b.id);
    if (step % every === 0) {
      frames.push(w.bags.filter((b) => moved.has(b.id)).map(enc));
      moved.clear();
      for (const b of w.bags) if (b.awake) moved.add(b.id);
    }
    if (!w.bags.some((b) => b.awake)) break;
    // the thrown bag has come to rest (or dropped in): anything still twitching is just
    // jostling against its neighbours, so give it a moment and then call the board settled
    if (!nb.awake || nb.st === 'hole') {
      settleT = (settleT || 0) + SIM.DT;
      const slow = w.bags.every((b) => !b.awake || w.bulkSpeed(b) < 3);
      if (settleT > SIM.SETTLE_AFTER && slow) { for (const b of w.bags) b.awake = false; break; }
    }
  }
  w.rule(pile);
  // last frame: everyone's final resting place (includes bags swept to the pile)
  frames.push(w.bags.map(enc));
  const out = w.toBags();
  return { bags: out, frames, result: out[out.length - 1].st, t, steps: step };
}

function inningPoints(bags) {
  const pts = [0, 0], holes = [0, 0], board = [0, 0];
  for (const b of bags) {
    if (b.st === 'hole') { pts[b.by] += 3; holes[b.by]++; }
    else if (b.st === 'board') { pts[b.by] += 1; board[b.by]++; }
  }
  return { pts, holes, board };
}

module.exports = { B, BAG, SIM, PER, G, World, simulateThrow, inningPoints, placeFlat, surf, inFoot, launch, landingDistance, powerFor, heightOf, angleOf, speedOf, AIM_MAX, STYLE, HEIGHT, SPEED, RELEASE };
