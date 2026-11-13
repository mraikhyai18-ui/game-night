'use strict';
// Authoritative table-tennis physics. Pure logic, no I/O, so it can be unit-tested.
// World: table seen from above. x runs along the table length (side 0 at x=0, side 1 at x=L),
// y runs across the width. Ball passing your end line = point to your opponent.

const C = {
  L: 1000,            // table length
  W: 560,             // table width
  BALL_R: 9,
  PAD_R: 34,
  ZONE: 300,          // how far from your end line your paddle may travel
  PAD_MAX_SPEED: 4000,
  SERVE_SPEED: 480,
  SPEED_UP: 1.045,    // rally speed multiplier per hit
  MAX_SPEED: 1500,
  SMASH_BONUS: 0.3,   // extra speed for a fast forward swing
  MIN_VX_RATIO: 0.38, // stops near-vertical shots that bounce wall-to-wall forever
  SPIN_K: 0.0011,
  SPIN_MAX: 1.0,
  SPIN_DECAY: 1.2,
  WIN: 11,
  POINT_PAUSE: 1.0,
  AUTO_SERVE: 5,
  SUBSTEPS: 4,
  HIT_COOLDOWN: 0.15,
};

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dirOf = (side) => (side === 0 ? 1 : -1);

function makePad(side) {
  const x = side === 0 ? 60 : C.L - 60;
  return { x, y: C.W / 2, tx: x, ty: C.W / 2, vx: 0, vy: 0, cd: 0 };
}

class Match {
  constructor(opts = {}) {
    this.rng = opts.rng || Math.random;
    this.firstServer = 0;
    this.pads = [makePad(0), makePad(1)];
    this.ball = { x: 0, y: 0, vx: 0, vy: 0, spin: 0 };
    this.events = [];
    this.stop();
  }

  // Back to the lobby state (fewer than two players).
  stop() {
    this.score = [0, 0];
    this.server = this.firstServer;
    this.state = 'waiting';
    this.winner = -1;
    this.timer = 0;
    this.lastHit = -1;
    this.lastPoint = -1;
    this.rally = 0;
    this.speed = C.SERVE_SPEED;
    this.holdBall();
  }

  start() {
    this.stop();
    this.state = 'serve';
    this.events.push('start');
  }

  rematch() {
    if (this.state !== 'over') return false;
    this.firstServer = 1 - this.firstServer;
    this.start();
    return true;
  }

  zone(side) {
    return side === 0
      ? { x0: 10, x1: C.ZONE }
      : { x0: C.L - C.ZONE, x1: C.L - 10 };
  }

  setInput(side, x, y) {
    if (side !== 0 && side !== 1) return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const z = this.zone(side);
    const p = this.pads[side];
    p.tx = clamp(x, z.x0, z.x1);
    p.ty = clamp(y, 0, C.W);
  }

  holdBall() {
    const p = this.pads[this.server];
    const b = this.ball;
    b.x = p.x + dirOf(this.server) * (C.PAD_R + C.BALL_R + 4);
    b.y = clamp(p.y, C.BALL_R, C.W - C.BALL_R);
    b.vx = 0; b.vy = 0; b.spin = 0;
  }

  serve(side) {
    if (this.state !== 'serve' || side !== this.server) return false;
    const p = this.pads[side];
    const b = this.ball;
    const ang = clamp(p.vy / 2000, -0.5, 0.5) + (this.rng() - 0.5) * 0.3;
    this.speed = C.SERVE_SPEED;
    b.vx = dirOf(side) * Math.cos(ang) * this.speed;
    b.vy = Math.sin(ang) * this.speed;
    b.spin = 0;
    this.lastHit = side;
    this.rally = 0;
    this.state = 'play';
    this.timer = 0;
    p.cd = C.HIT_COOLDOWN;
    this.events.push('serve');
    return true;
  }

  movePads(h) {
    for (const p of this.pads) {
      const dx = p.tx - p.x, dy = p.ty - p.y;
      const d = Math.hypot(dx, dy);
      const maxStep = C.PAD_MAX_SPEED * h;
      const k = d > maxStep ? maxStep / d : 1;
      const mx = dx * k, my = dy * k;
      p.x += mx; p.y += my;
      // smoothed velocity so a single jittery frame doesn't create a monster smash
      p.vx = p.vx * 0.6 + (mx / h) * 0.4;
      p.vy = p.vy * 0.6 + (my / h) * 0.4;
      if (p.cd > 0) p.cd -= h;
    }
  }

  collide(side) {
    const p = this.pads[side];
    const b = this.ball;
    if (p.cd > 0) return;
    const dx = b.x - p.x, dy = b.y - p.y;
    const dist = Math.hypot(dx, dy);
    const minD = C.PAD_R + C.BALL_R;
    if (dist >= minD) return;
    const dir = dirOf(side);
    // only react if the ball is coming at this player or moving into the paddle
    const nx = dist > 1e-6 ? dx / dist : dir;
    const ny = dist > 1e-6 ? dy / dist : 0;
    const rel = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
    if (rel >= 0 && b.vx * dir >= 0) return;

    // reflect off the paddle surface, then add some of the paddle's motion
    const dot = b.vx * nx + b.vy * ny;
    let ox = b.vx, oy = b.vy;
    if (dot < 0) { ox -= 2 * dot * nx; oy -= 2 * dot * ny; }
    ox += p.vx * 0.35; oy += p.vy * 0.35;

    let len = Math.hypot(ox, oy) || 1;
    let ux = ox / len, uy = oy / len;
    if (ux * dir < 0) ux = -ux;
    if (ux * dir < C.MIN_VX_RATIO) {
      ux = dir * C.MIN_VX_RATIO;
      const sgn = uy === 0 ? (this.rng() < 0.5 ? -1 : 1) : Math.sign(uy);
      uy = sgn * Math.sqrt(1 - C.MIN_VX_RATIO * C.MIN_VX_RATIO);
    }

    this.speed = Math.min(C.MAX_SPEED, this.speed * C.SPEED_UP);
    const padSpeed = Math.hypot(p.vx, p.vy);
    const forward = padSpeed > 1 ? Math.max(0, (p.vx * dir) / padSpeed) : 0;
    const bonus = 1 + C.SMASH_BONUS * Math.min(1, padSpeed / 2500) * forward;
    const sp = Math.min(C.MAX_SPEED, this.speed * bonus);
    b.vx = ux * sp;
    b.vy = uy * sp;

    // sideways paddle motion at contact puts curve on the ball
    const vt = p.vx * -ny + p.vy * nx;
    b.spin = clamp(-vt * C.SPIN_K, -C.SPIN_MAX, C.SPIN_MAX);

    b.x = p.x + nx * (minD + 0.5);
    b.y = clamp(p.y + ny * (minD + 0.5), C.BALL_R, C.W - C.BALL_R);
    p.cd = C.HIT_COOLDOWN;
    this.lastHit = side;
    this.rally++;
    this.events.push('hit');
  }

  pointTo(side) {
    this.score[side]++;
    this.lastPoint = side;
    this.events.push('score');
    const [a, b] = this.score;
    if ((a >= C.WIN || b >= C.WIN) && Math.abs(a - b) >= 2) {
      this.state = 'over';
      this.winner = a > b ? 0 : 1;
      this.events.push('over');
    } else {
      this.state = 'point';
    }
    this.timer = 0;
    const total = a + b;
    // serve switches every 2 points; every point once both reach 10
    this.server = total < 2 * (C.WIN - 1)
      ? (this.firstServer + Math.floor(total / 2)) % 2
      : (this.firstServer + total) % 2;
    const ball = this.ball;
    ball.vx = 0; ball.vy = 0; ball.spin = 0;
  }

  stepBall(h) {
    const b = this.ball;
    const R = C.BALL_R;
    // Magnus-style curve: rotate the velocity by spin
    if (b.spin) {
      // exact rotation so curve never changes speed
      const a = b.spin * h, cs = Math.cos(a), sn = Math.sin(a);
      const vx = b.vx * cs - b.vy * sn, vy = b.vx * sn + b.vy * cs;
      b.vx = vx; b.vy = vy;
      b.spin *= Math.exp(-C.SPIN_DECAY * h);
      // keep the ball travelling toward the side it was hit to
      const sp = Math.hypot(b.vx, b.vy) || 1;
      const dir = dirOf(this.lastHit);
      if (b.vx * dir < 0.3 * sp) {
        const ux = 0.3 * dir;
        const uy = Math.sign(b.vy || 1) * Math.sqrt(1 - 0.09);
        b.vx = ux * sp; b.vy = uy * sp;
      }
    }
    b.x += b.vx * h;
    b.y += b.vy * h;
    if (b.y < R) { b.y = 2 * R - b.y; b.vy = Math.abs(b.vy); b.spin *= -0.5; this.events.push('wall'); }
    if (b.y > C.W - R) { b.y = 2 * (C.W - R) - b.y; b.vy = -Math.abs(b.vy); b.spin *= -0.5; this.events.push('wall'); }
    this.collide(0);
    this.collide(1);
    if (b.x < -2 * R) { this.pointTo(1); return false; }
    if (b.x > C.L + 2 * R) { this.pointTo(0); return false; }
    return true;
  }

  step(dt) {
    dt = clamp(dt, 0, 0.1);
    const n = C.SUBSTEPS;
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.movePads(h);
      if (this.state === 'play') {
        if (!this.stepBall(h)) break;
      }
    }
    switch (this.state) {
      case 'serve':
        this.holdBall();
        this.timer += dt;
        if (this.timer >= C.AUTO_SERVE) this.serve(this.server);
        break;
      case 'point':
        this.timer += dt;
        if (this.timer >= C.POINT_PAUSE) { this.state = 'serve'; this.timer = 0; this.holdBall(); }
        break;
      case 'waiting':
      case 'over':
        this.holdBall();
        break;
    }
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  snapshot() {
    const r = (v) => Math.round(v * 10) / 10;
    const b = this.ball;
    return {
      st: this.state,
      b: [r(b.x), r(b.y), r(b.vx), r(b.vy)],
      p: this.pads.map((p) => [r(p.x), r(p.y)]),
      sc: this.score.slice(),
      srv: this.server,
      w: this.winner,
      lp: this.lastPoint,
      ra: this.rally,
      tm: this.state === 'serve' ? Math.max(0, Math.ceil(C.AUTO_SERVE - this.timer)) : 0,
    };
  }
}

module.exports = { Match, C, clamp };
