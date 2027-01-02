// The arena that Cornhole is played in: the lane, the board, the bags, the lights, the LED boards and the crowd.
// Pictures only. The host works out every throw (games/cornhole-physics.js); nothing here changes where a bag goes.
// Units are inches: x across, y down the lane (the board is at y 324 to 372), z up. Loaded with three.js when a game opens.
// Everything is drawn here in code: there are no picture files.
const PINK = '#ff4f8b', BLUE = '#38b6ff', GOLD = '#ffd23f', LILAC = '#b28bff';
// the two sides: red bags with a sun, blue bags with a diamond, so that the shape tells them apart as well as the colour
const SIDE = [
  { cloth: '#f0354f', dark: '#8a1228', light: '#ffe0e6', neon: '#ff5d7a', led: '#ff6b84' },
  { cloth: '#1787e0', dark: '#0a3f78', light: '#dff3ff', neon: '#4fc3ff', led: '#4cc9f0' },
];
const LED = { gold: GOLD, white: '#ffffff', 0: SIDE[0].led, 1: SIDE[1].led };
export const LOOK = { background: '#150b33', exposure: 1.08 };

// T: three.js. B: the board's sizes, from the host. calm: this person's device asks for less movement
export default function arena(T, B, { calm = false } = {}) {
  const TAU = Math.PI * 2, group = new T.Group(), trash = [], moving = [];
  const slope = Math.atan2(B.ZB - B.ZF, B.L), len = Math.hypot(B.L, B.ZB - B.ZF);
  let seed = 42; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), rr = (a, b) => a + rnd() * (b - a); // (the same arena every time)
  const keep = (x) => (trash.push(x), x);
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
  function tex(c, { sharp = 8, repeat, plain } = {}) { // plain: numbers rather than colours
    const t = keep(new T.CanvasTexture(c)); if (!plain) t.colorSpace = T.SRGBColorSpace; t.anisotropy = sharp;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); } return t;
  }
  const mesh = (geo, mat, x = 0, y = 0, z = 0, parent = group) => { const m = new T.Mesh(keep(geo), mat); m.position.set(x, y, z); parent.add(m); return m; };
  const flat = (w, h, mat, x, y, z) => mesh(new T.PlaneGeometry(w, h), mat, x, y, z);                                                                     // lies on the floor
  const stand = (w, h, mat, x, y, z) => { const m = mesh(new T.PlaneGeometry(w, h), mat, x, y, z + h / 2); m.rotation.x = Math.PI / 2; return m; };    // stands up, facing the thrower
  const light = (o) => keep(new T.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false, blending: T.AdditiveBlending, ...o })); // something that glows
  const roundGlow = tex(canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.18, 'rgba(255,255,255,.62)'); r.addColorStop(.5, 'rgba(255,255,255,.16)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));

  // ---------- light: one big spot on the board, pink from the left, blue from the right ----------
  // the spot is part of each surface's colour: bright round the board, falling to a dark violet at the sides
  function lit(mat) {
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n{ float k = clamp((104.0 - distance(vAt.xy, vec2(0.0, 346.0))) / 68.0, 0.0, 1.0); diffuseColor.rgb *= mix(vec3(0.197, 0.18, 0.36), vec3(1.0), k * sqrt(k)); }');
    };
    mat.customProgramCacheKey = () => 'spot'; return keep(mat);
  }
  const cloth = (o) => lit(new T.MeshStandardMaterial({ roughness: .95, ...o }));
  group.add(new T.HemisphereLight('#c7bbff', '#4a3390', 1.3));
  const lamp = (color, power, x, y, z) => { const d = new T.DirectionalLight(color, power); d.position.set(x, y, z); d.target.position.set(0, 348, 0); group.add(d, d.target); return d; };
  lamp(PINK, 1.9, -240, 560, 70); lamp(BLUE, 1.9, 240, 560, 70);
  const key = lamp('#fff4e2', 3, -69, 239, 257), sh = key.shadow;
  key.castShadow = true; sh.mapSize.set(1024, 1024); Object.assign(sh.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 120, far: 480 }); sh.bias = -0.0006; sh.normalBias = .25;

  // ---------- the floor and the lane, with a pink and a blue neon line along it ----------
  const WALL = 452; // where the LED boards stand
  const speckle = canvas(512, 512, (g) => { g.fillStyle = '#c9c4e6'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 22000; i++) { const k = 150 + rnd() * 100; g.fillStyle = `rgba(${k},${k - 8},${k + 5},.5)`; g.fillRect(rr(0, 512), rr(0, 512), 1.6, 1.6); } });
  flat(3200, 3200, cloth({ color: '#5b48b8', map: tex(speckle, { repeat: [44, 44] }) }), 0, 1400, 0).receiveShadow = true;
  const LANE = [44, 564], laneY = WALL - 2 - LANE[1] / 2, laneArt = canvas(352, 1128, (g, w, h) => {
    for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? '#5a49d6' : '#4f3ec4'; g.fillRect(0, i * h / 14, w, h / 14 + 1); }
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 3; g.strokeRect(w * .2, -20, w * .6, h * .47); g.beginPath(); g.moveTo(0, h * .47 - 20); g.lineTo(w, h * .47 - 20); g.stroke();
    for (let i = 0; i < 15000; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '0,0,0'},${rnd() * .07})`; g.fillRect(rr(0, w), rr(0, h), 1.4, 3); }
  });
  flat(...LANE, cloth({ map: tex(laneArt) }), 0, laneY, .05).receiveShadow = true;
  const across = tex(canvas(64, 4, (g) => { const r = g.createLinearGradient(0, 0, 64, 0); r.addColorStop(0, '#000'); r.addColorStop(.5, '#fff'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, 64, 4); }));
  for (const [x, c] of [[-22.4, PINK], [22.4, BLUE]]) { flat(.8, LANE[1], keep(new T.MeshBasicMaterial({ color: c, toneMapped: false })), x, laneY, .1); flat(9, LANE[1], light({ color: c, opacity: .34, map: across }), x, laneY, .12).renderOrder = 2; }

  // ---------- the LED boards: say([[text, colour], …]) puts words on them, and the floor shines them back ----------
  const SIGN = [2048, 128], sign = canvas(...SIGN, () => {}), signTex = tex(sign), sg = sign.getContext('2d'); signTex.wrapS = T.RepeatWrapping; signTex.repeat.x = 2;
  let said = '';
  function write(parts) {
    const [w, h] = SIGN; sg.fillStyle = '#12092e'; sg.fillRect(0, 0, w, h); sg.textBaseline = 'middle'; sg.textAlign = 'left';
    const size = (px) => { sg.font = `700 ${px}px Fredoka, system-ui`; return parts.reduce((a, [t]) => a + sg.measureText(t).width, 0); }, room = w - parts.length * 96;
    let wide = size(92); if (wide > room) wide = size(Math.floor(92 * room / wide)); // long names: smaller letters
    const gap = (w - wide) / parts.length; let x = gap / 2;
    for (const [t, c] of parts) { sg.fillStyle = LED[c] || LED.white; sg.fillText(t, x, 68); x += sg.measureText(t).width; sg.fillStyle = '#6a5bc0'; sg.fillRect(x + gap / 2 - 10, 54, 20, 20); x += gap; }
    sg.fillStyle = 'rgba(8,4,26,.55)'; for (let i = 0; i < w; i += 8) sg.fillRect(i, 0, 2, h); for (let i = 0; i < h; i += 8) sg.fillRect(0, i, w, 2); // the gaps between the lamps
    signTex.needsUpdate = true;
  }
  function say(parts) {
    const now = JSON.stringify(parts); if (now === said) return; said = now; write(parts);
    // the first time a letter is needed its font may still have to load (Arabic names have their own)
    const text = parts.map((p) => p[0]).join(' '); if (document.fonts && !document.fonts.check('700 92px Fredoka', text)) document.fonts.load('700 92px Fredoka', text).then(() => { if (said === now) write(parts); }, () => {});
  }
  const signMat = keep(new T.MeshBasicMaterial({ map: signTex, toneMapped: false })), dark = keep(new T.MeshBasicMaterial({ color: '#0b0620' }));
  stand(524, 16.4, signMat, 0, WALL, 3); mesh(new T.BoxGeometry(526, 3, 19), dark, 0, WALL + 2.2, 11.5); // (on feet: a bag that slides off the back goes under them)
  const shine = flat(524, 30, light({ map: signTex, opacity: .2 }), 0, WALL - 16, .2); shine.scale.y = -1; shine.renderOrder = 2;
  let bright = 1, wanted = 1; // the boards turn down while somebody is aiming, so that the aiming box in front of them is easy to read
  moving.push((t, dt) => { if (!calm) signTex.offset.x = (t * .018) % 1; bright += (wanted - bright) * Math.min(1, dt * 4); signMat.color.setScalar(bright); shine.material.opacity = .2 * bright; });

  // ---------- the crowd in the dark, and their phones ----------
  let cheer = 0; // 1 when a bag goes in, then it dies down: the lights flash and everybody jumps
  const people = canvas(900, 130, (g, w, h) => { // small, so that it's soft, as if out of focus. (u = one inch)
    const u = w / 620, r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#7547dd'); r.addColorStop(.5, '#4a289f'); r.addColorStop(1, '#1d0f4a'); g.fillStyle = r; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let row = 0; row < 7; row++) for (let x = rr(-8, 0); x < 628; x += rr(9.5, 13)) { // from the back row, in the haze, to the front row, in the dark
      const k = row / 6, z = (13 + row * 11 + rr(-2.6, 2.6)) * u, q = (3.1 + k * .9) * rr(.9, 1.1) * u, at = (x + rr(-1, 1)) * u, left = x < 310, near = Math.min(1, Math.abs(x / 620 - .5) * 2.4 + .35), rim = (l, a) => { g.strokeStyle = `hsla(${(left ? 322 : 205) + rr(-10, 10)}, 95%, ${l}%, ${a * near})`; g.lineWidth = q * .3; g.beginPath(); };
      g.fillStyle = g.strokeStyle = `hsl(${256 + rr(-6, 10)}, ${50 - k * 6}%, ${31 - k * 21 + rr(-2, 2)}%)`; g.lineWidth = q * .62;
      const arms = rnd(); for (const s of [-1, 1]) if (arms > .84 || (arms > .74 && s > 0)) { g.beginPath(); g.moveTo(at + s * q * 1.5, z + q * 2.2); g.lineTo(at + s * q * 1.9, z - q * .4); g.lineTo(at + s * q * rr(1.1, 1.9), z - q * rr(1.9, 3)); g.stroke(); }
      g.beginPath(); g.ellipse(at, z + q * 3.4, q * 2.05, q * 2.2, 0, 0, TAU); g.fill(); g.fillRect(at - q * 2.05, z + q * 3.4, q * 4.1, h); g.beginPath(); g.ellipse(at, z, q * .92, q * 1.12, 0, 0, TAU); g.fill();
      rim(74, .75 - k * .35); g.ellipse(at, z, q * .86, q * 1.05, 0, left ? 3 : -1.9, left ? 5 : .14); g.stroke(); rim(70, .34 - k * .2); g.ellipse(at, z + q * 3.4, q * 2, q * 2.1, 0, left ? 3.5 : -1.1, left ? 4.25 : -.35); g.stroke(); // pink light from the left, blue from the right
    }
  });
  const crowd = stand(620, 90, keep(new T.MeshBasicMaterial({ map: tex(people) })), 0, 530, 0);
  const phones = 46, dots = keep(new T.BufferGeometry()), dotAt = new Float32Array(phones * 3), dotCol = new Float32Array(phones * 3), dot = Array.from({ length: phones }, (_, i) => ({ c: new T.Color(['#ffd9a0', '#ffffff', '#ff8fb8', '#9fd8ff'][i % 4]), p: rr(0, 9), f: rr(.6, 2.4) }));
  for (let i = 0; i < phones; i++) dotAt.set([rr(-130, 130), 522, rr(24, 64)], i * 3);
  dots.setAttribute('position', new T.BufferAttribute(dotAt, 3)); dots.setAttribute('color', new T.BufferAttribute(dotCol, 3));
  const glints = new T.Points(dots, keep(new T.PointsMaterial({ size: 8, map: roundGlow, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }))); glints.frustumCulled = false; group.add(glints);
  moving.push((t, dt, cam) => {
    glints.material.size = 8 / Math.tan(cam.fov * Math.PI / 360); // (three.js sizes points as if every lens were the same)
    for (let i = 0; i < phones; i++) { const d = dot[i], a = calm ? .3 : Math.min(1, Math.max(0, .55 * Math.sin(t * d.f + d.p)) + .06 + cheer * .7 * Math.abs(Math.sin(t * 9 + d.p))); dotCol[i * 3] = d.c.r * a; dotCol[i * 3 + 1] = d.c.g * a; dotCol[i * 3 + 2] = d.c.b * a; } dots.attributes.color.needsUpdate = true;
    crowd.position.z = 45 + (calm ? 0 : Math.abs(Math.sin(t * 8.5)) * Math.min(1, cheer * 1.6) * 1.8);
  });

  // ---------- beams from above, and pools of light wandering over the floor beside the lane ----------
  const cone = tex(canvas(128, 256, (g) => { const d = g.createImageData(128, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) { const v = y / 255, e = Math.max(0, 1 - Math.abs(x - 64) / (6 + v * 50)); d.data.set([255, 255, 255, 255 * e * e * (1 - v) ** .8], (y * 128 + x) * 4); } g.putImageData(d, 0, 0); }));
  const extras = [], beams = [[LILAC, -46, .32], ['#ff6fa6', -18, .12], ['#6fd0ff', 20, -.14], [LILAC, 48, -.34]].map(([c, x, a]) => { const q = new T.Group(); q.position.set(x, 500, 110); const m = mesh(new T.PlaneGeometry(64, 150), light({ map: cone, color: c, opacity: .6 }), 0, 0, -72, q); m.rotation.x = Math.PI / 2; m.renderOrder = 3; group.add(q); extras.push(q); return [q, a, m.material]; });
  const pools = [[PINK, -74, 392, 0], [BLUE, 78, 372, 2.1], [LILAC, -62, 306, 4.2], ['#6fd0ff', 66, 300, 5.5]].map(([c, x, y, p]) => { const m = flat(62, 62, light({ map: roundGlow, color: c, opacity: .3 }), x, y, .14); m.renderOrder = 2; extras.push(m); return [m, x, y, p]; });
  moving.push((t) => {
    if (calm) t = 0;
    beams.forEach(([q, a, m], i) => { q.rotation.y = a + Math.sin(t * .5 + i * 1.7) * .13; m.opacity = .62 + cheer * .5; });
    pools.forEach(([m, x, y, p]) => { m.position.x = x + Math.sin(t * .31 + p) * 17; m.position.y = y + Math.sin(t * .23 + p * 2) * 24; m.material.opacity = .28 + cheer * .3; });
  });

  // ---------- the board: the same size, slope and hole as in the host's physics ----------
  const w2 = B.W / 2, holeAt = ((B.HOLE_Y - B.Y0) / B.L) * len;
  const deckArt = canvas(768, 1536, () => {});
  function paint() {
    const g = deckArt.getContext('2d'), W = 768, H = 1536, u = W / 24; seed = 7; // (u = one inch)
    g.fillStyle = '#37226f'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 420; i++) { const x = rr(0, W), d = rr(-14, 14); g.strokeStyle = `rgba(${rnd() > .45 ? '12,4,40' : '150,120,230'},${rr(.05, .2)})`; g.lineWidth = rr(.8, 3.4); g.beginPath(); g.moveTo(x, rr(-H * .3, H * .7)); g.bezierCurveTo(x + d, H * .3, x - d, H * .6, x + d * .5, rr(H * .5, H * 1.3)); g.stroke(); } // the grain of the wood
    const stripe = (y, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, y * u); g.lineTo(W / 2, (y - 9) * u); g.lineTo(W, y * u); g.lineTo(W, (y + 2.4) * u); g.lineTo(W / 2, (y - 6.6) * u); g.lineTo(0, (y + 2.4) * u); g.closePath(); g.fill(); };
    stripe(30, PINK); stripe(34, GOLD); stripe(38, BLUE); g.strokeStyle = GOLD; g.lineWidth = .5 * u; g.strokeRect(.7 * u, .7 * u, W - 1.4 * u, H - 1.4 * u);
    for (const [r, c] of [[5.1, GOLD], [4.5, '#2a1c55'], [3.7, GOLD]]) { g.fillStyle = c; g.beginPath(); g.arc(W / 2, H - holeAt / len * H, r * u, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.95)'; g.font = `700 ${2.1 * u}px Fredoka, system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GAME NIGHT', W / 2, 44.6 * u);
    for (let i = 0; i < 90; i++) { const x = rr(0, W), y = rr(0, H); g.strokeStyle = `rgba(255,255,255,${rr(0, .1)})`; g.lineWidth = rr(1, 2.4); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rr(-20, 20), y + rr(30, 160)); g.stroke(); } // scuffs
  }
  paint(); const deckTex = tex(deckArt, { sharp: 16 }); if (document.fonts && !document.fonts.check('700 60px Fredoka')) document.fonts.load('700 60px Fredoka').then(() => { paint(); deckTex.needsUpdate = true; }, () => {});
  const wood = (o) => lit(new T.MeshStandardMaterial({ roughness: .32, ...o })), frame = wood({ color: '#4a3a86' });
  const tilt = new T.Group(); tilt.rotation.x = slope; tilt.position.set(0, B.Y0, B.ZF); group.add(tilt);
  {
    const s = new T.Shape(), R = .9; s.moveTo(-w2 + R, 0); s.lineTo(w2 - R, 0); s.quadraticCurveTo(w2, 0, w2, R); s.lineTo(w2, len - R); s.quadraticCurveTo(w2, len, w2 - R, len); s.lineTo(-w2 + R, len); s.quadraticCurveTo(-w2, len, -w2, len - R); s.lineTo(-w2, R); s.quadraticCurveTo(-w2, 0, -w2 + R, 0);
    const hole = new T.Path(); hole.absarc(0, holeAt, B.HOLE_R, 0, TAU, true); s.holes.push(hole);
    const geo = new T.ExtrudeGeometry(s, { depth: .75, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 2, curveSegments: 48 }), uv = geo.attributes.uv, p = geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + w2) / B.W, p.getY(i) / len);
    const deck = mesh(geo, [wood({ map: deckTex }), frame], 0, 0, -.75, tilt); deck.castShadow = deck.receiveShadow = true;
    // under it: a front board, two rails that follow the slope, and legs at the back, open like a real one
    const rail = new T.Shape(); rail.moveTo(B.Y0 + .3, 0); rail.lineTo(B.Y0 + .3, B.ZF - .8); rail.lineTo(B.Y1 - .3, B.ZB - .85); rail.lineTo(B.Y1 - .3, B.ZB - 4.3); rail.lineTo(B.Y0 + 3, 0);
    for (const k of [-1, 1]) { const m = mesh(new T.ExtrudeGeometry(rail, { depth: 1.1, bevelEnabled: false }), frame, k > 0 ? w2 - 1.35 : -w2 + .25, 0, 0); m.rotation.set(Math.PI / 2, Math.PI / 2, 0); m.castShadow = m.receiveShadow = true; const l = mesh(new T.BoxGeometry(1.1, 2.6, 10), frame, k * (w2 - 2), B.Y1 - 4.5, 5); l.rotation.x = .1; l.castShadow = true; }
    mesh(new T.BoxGeometry(B.W - .5, .9, B.ZF - .85), frame, 0, B.Y0 + .55, (B.ZF - .85) / 2).castShadow = true; mesh(new T.BoxGeometry(B.W - .6, .9, 3.3), frame, 0, B.Y1 - .8, B.ZB - 2.5).castShadow = true;
    // the hole: a dark shaft you can look down, and a ring of light round it
    const down = tex(canvas(4, 64, (g) => { const r = g.createLinearGradient(0, 0, 0, 64); r.addColorStop(0, GOLD); r.addColorStop(.12, '#2a170a'); r.addColorStop(.5, '#0a0503'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, 4, 64); }));
    mesh(new T.CylinderGeometry(B.HOLE_R, B.HOLE_R, 11, 40, 1, true), keep(new T.MeshBasicMaterial({ side: T.BackSide, map: down })), 0, holeAt, -5.58, tilt).rotation.x = Math.PI / 2;
    mesh(new T.CircleGeometry(7, 32), keep(new T.MeshBasicMaterial({ color: '#050302' })), 0, B.HOLE_Y + 1, .1);
    mesh(new T.RingGeometry(B.HOLE_R + .05, B.HOLE_R + .7, 56), keep(new T.MeshBasicMaterial({ color: GOLD, toneMapped: false })), 0, holeAt, .1, tilt);
    const halo = mesh(new T.PlaneGeometry(17, 17), light({ map: roundGlow, color: GOLD, opacity: .8 }), 0, holeAt, .14, tilt); halo.renderOrder = 4; moving.push((t) => { halo.material.opacity = calm ? .7 : .66 + .2 * Math.sin(t * 2.4); });
    // soft shade where it stands
    const shade = tex(canvas(64, 64, (g) => { const d = g.createImageData(64, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const q = Math.hypot(Math.max(0, Math.abs(x - 31.5) - 16), Math.max(0, Math.abs(y - 31.5) - 16)) / 14, k = Math.max(0, 1 - q); d.data[(y * 64 + x) * 4 + 3] = 255 * k * k * (3 - 2 * k); } g.putImageData(d, 0, 0); }));
    flat(40, 68, keep(new T.MeshBasicMaterial({ color: '#0a0420', map: shade, transparent: true, opacity: .7, depthWrite: false })), 0, (B.Y0 + B.Y1) / 2 - 1, .16).renderOrder = 1;
  }

  // ---------- the bags: cloth with a sewn edge and a badge ----------
  const art = SIDE.map((c, by) => canvas(256, 256, (g, n) => {
    g.fillStyle = c.cloth; g.fillRect(0, 0, n, n); for (let i = 0; i < n; i += 2) { g.fillStyle = `rgba(0,0,0,${.03 + rnd() * .05})`; g.fillRect(0, i, n, 1); g.fillStyle = `rgba(255,255,255,${.02 + rnd() * .05})`; g.fillRect(i, 0, 1, n); }
    const r = g.createRadialGradient(n / 2, n / 2, n * .2, n / 2, n / 2, n * .72); r.addColorStop(0, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(0,0,0,.34)'); g.fillStyle = r; g.fillRect(0, 0, n, n);
    g.strokeStyle = c.dark; g.lineWidth = n * .05; g.strokeRect(n * .025, n * .025, n * .95, n * .95); g.strokeStyle = c.light; g.lineWidth = n * .014; g.setLineDash([n * .042, n * .026]); g.strokeRect(n * .085, n * .085, n * .83, n * .83); g.setLineDash([]);
    g.translate(n / 2, n / 2); const diamond = (k, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(0, -n * k); g.lineTo(n * k, 0); g.lineTo(0, n * k); g.lineTo(-n * k, 0); g.closePath(); g.fill(); };
    if (by) { diamond(.235, '#fff'); diamond(.15, c.cloth); diamond(.085, '#fff'); } else { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, k = i % 2 ? n * .135 : n * .215; g.lineTo(Math.cos(a) * k, Math.sin(a) * k); } g.closePath(); g.fill(); }
  }));
  const weave = tex(canvas(128, 128, (g) => { for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const k = (x + y) % 2 ? 150 + rnd() * 40 : 84 + rnd() * 40; g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(x * 2, y * 2, 2, 2); } }), { plain: true, repeat: [2, 2] });
  const bags = art.map((c) => { const map = tex(c); return lit(new T.MeshStandardMaterial({ map, bumpMap: weave, bumpScale: 1.6, roughness: .88, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .17, side: T.DoubleSide })); });

  // ---------- what flies about: confetti and sparks, the trail behind a bag, rings of light ----------
  const N = 210, bits = new T.InstancedMesh(keep(new T.PlaneGeometry(1, 1)), keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false })), N); bits.frustumCulled = false; bits.renderOrder = 6; group.add(bits);
  const bit = Array.from({ length: N }, () => ({ life: 0, max: 0 })), M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(); let next = 0, rain = 0, rainCol = [];
  for (let i = 0; i < N; i++) { bits.setMatrixAt(i, M.makeScale(0, 0, 0)); bits.setColorAt(i, C.set('#fff')); }
  const throwBits = (n, make) => { for (let i = 0; i < n; i++) { const q = bit[next = (next + 1) % N]; Object.assign(q, { g: 0, drag: 0, size: 1, long: 1, grow: 0, spin: 0, a: rnd() * 6, face: true }, make(i)); q.max = q.life; bits.setColorAt(next, C.set(q.color)); } bits.instanceColor.needsUpdate = true; };
  const TRAIL = 18, tg = keep(new T.BufferGeometry()), tp = new Float32Array(TRAIL * 6), tc = new Float32Array(TRAIL * 8), ix = []; for (let i = 0; i < TRAIL - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  tg.setAttribute('position', new T.BufferAttribute(tp, 3)); tg.setAttribute('color', new T.BufferAttribute(tc, 4)); tg.setAttribute('uv', new T.BufferAttribute(new Float32Array(Array.from({ length: TRAIL * 4 }, (_, i) => [0, .5, 1, .5][i % 4])), 2)); tg.setIndex(ix);
  const trail = new T.Mesh(tg, light({ vertexColors: true, side: T.DoubleSide, map: across })); trail.frustumCulled = false; trail.renderOrder = 5; trail.visible = false; group.add(trail); let path = [], glow = 0;
  const rings = [0, 1, 2].map(() => { const m = mesh(new T.RingGeometry(.9, 1, 64), light({ opacity: 0, side: T.DoubleSide })); m.renderOrder = 5; m.visible = false; return m; });
  const ring = (at, tilted, r0, r1, color, wait = 0, secs = .7) => { const m = rings.find((x) => !x.visible) || rings[0]; m.visible = true; m.position.copy(at); m.position.z += .4; m.rotation.x = tilted ? slope : 0; m.material.color.set(color); m.material.opacity = 0; m.userData = { r0, r1, t: -wait, secs }; };

  return {
    group, say, bag: (by) => bags[by], art: (by) => art[by], quiet(on) { wanted = on ? .42 : 1; },

    // one picture further on. t: seconds, dt: since the last one
    update(t, dt, cam) {
      cheer = Math.max(0, cheer - dt * .7); for (const f of moving) f(t, dt, cam);
      if (rain > 0) { rain -= dt; throwBits(Math.min(8, Math.ceil(dt * 70)), (i) => ({ x: rr(-34, 34), y: rr(300, 436), z: rr(58, 76), vx: rr(-8, 8), vy: rr(-8, 8), vz: rr(-16, -4), g: 26, drag: .8, size: rr(.7, 1.5), long: 1.7, life: rr(2, 3.4), face: false, spin: rr(-9, 9), color: rainCol[i % rainCol.length] })); }
      let any = false;
      for (let i = 0; i < N; i++) {
        const q = bit[i]; if (q.life <= 0) { if (q.max) { q.max = 0; any = true; bits.setMatrixAt(i, M.makeScale(0, 0, 0)); } continue; }
        any = true; q.life -= dt; const k = Math.exp(-q.drag * dt); q.vx *= k; q.vy *= k; q.vz = q.vz * k - q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.z < .2) { q.z = .2; q.vz *= -.2; q.vx *= .6; q.vy *= .6; q.spin *= .8; }
        const f = Math.max(0, q.life / q.max), s = q.size * (1 + q.grow * (1 - f)) * (f < .3 ? f / .3 : 1); q.a += q.spin * dt; if (q.face) Q.copy(cam.quaternion); else Q.setFromEuler(E.set(q.a, q.a * .7, q.a * 1.3)); bits.setMatrixAt(i, M.compose(V.set(q.x, q.y, q.z), Q, S.set(s, s * q.long, s)));
      }
      if (any) bits.instanceMatrix.needsUpdate = true;
      for (const m of rings) if (m.visible) { const u = m.userData; u.t += dt; const k = Math.min(1, Math.max(0, u.t / u.secs)); m.scale.setScalar(u.r0 + (u.r1 - u.r0) * (1 - (1 - k) ** 3)); m.material.opacity = u.t < 0 ? 0 : (1 - k) ** 1.4; if (k >= 1) m.visible = false; }
      if (trail.visible) for (let i = 0; i < TRAIL; i++) { // a ribbon that always faces the camera; it fades out close to it, or it would cover the lane
        const h = path[Math.min(path.length - 1, i)], n = path[Math.min(path.length - 1, i + 1)], far = Math.hypot(cam.position.x - h[0], cam.position.y - h[1], cam.position.z - h[2]), a = (1 - i / (TRAIL - 1)) ** 1.5 * (path.length > 2 ? glow : 0) * Math.min(1, Math.max(0, (far - 70) / 130));
        V.set(h[0] - n[0], h[1] - n[1], h[2] - n[2]).cross(S.set(cam.position.x - h[0], cam.position.y - h[1], cam.position.z - h[2])); V.multiplyScalar(4 * (1 - i / TRAIL) / (V.length() || 1)); tp.set([h[0] + V.x, h[1] + V.y, h[2] + V.z, h[0] - V.x, h[1] - V.y, h[2] - V.z], i * 6); tc.set([C.copy(trail.userData.color).r, C.g, C.b, a, C.r, C.g, C.b, a], i * 8);
        tg.attributes.position.needsUpdate = tg.attributes.color.needsUpdate = true;
      }
    },

    // the thrown bag is at c; and it has landed
    fly(c, by) { trail.visible = true; glow = .95; trail.userData.color = trail.userData.color || new T.Color(); trail.userData.color.set(SIDE[by].neon); path.unshift(c.slice()); if (path.length > TRAIL) path.pop(); },
    flown(dt) { if (trail.visible && (glow -= dt * 3) < .03) { trail.visible = false; path = []; } },
    start() { path = []; },

    // the thrown bag touches the 'board' or the 'floor', or a bag drops in the 'hole'. by: whose bag
    land(kind, at, by) {
      if (calm) return; const { x, y, z } = at;
      if (kind === 'hole') {
        cheer = 1; ring(at, true, 3, 13, GOLD); ring(at, true, 3, 19, SIDE[by].neon, .12, .8);
        throwBits(80, (i) => ({ x: x + rr(-2, 2), y: y + rr(-2, 2), z: z + 1, vx: rr(-46, 46), vy: rr(-48, 22), vz: rr(60, 140), g: 130, drag: 1.1, size: rr(.6, 1.4), long: 1.7, life: rr(1.2, 2.4), face: false, spin: rr(-14, 14), color: [GOLD, SIDE[by].neon, '#ffffff', LILAC, SIDE[by].neon][i % 5] }));
      } else if (kind === 'board') {
        ring(at, true, 2, 8, SIDE[by].neon, 0, .5); throwBits(12, () => ({ x, y, z: z + .5, vx: rr(-40, 40), vy: rr(-36, 30), vz: rr(6, 30), g: 90, size: rr(.25, .6), long: 2.4, life: rr(.25, .5), color: SIDE[by].light }));
      } else throwBits(14, () => ({ x: x + rr(-3, 3), y: y + rr(-3, 3), z: .5, vx: rr(-24, 24), vy: rr(-20, 24), vz: rr(8, 30), g: 60, drag: 2, size: rr(.8, 2), grow: 1.5, life: rr(.3, .7), color: '#6d5bb5' }));
    },
    win(by) { if (calm) return; cheer = 2.4; rain = 4; rainCol = [GOLD, SIDE[by].neon, '#ffffff', SIDE[by].neon, LILAC]; }, // it rains confetti in the winner's colour
    extras(on) { for (const x of extras) x.visible = on; }, // the beams and the pools of light: a device that can't keep up goes without
    dispose() { for (const x of trash) x.dispose(); bits.dispose(); key.dispose(); },
  };
}
