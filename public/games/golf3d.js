'use strict';
// Golf in 3D: the view from behind the ball. One scene per hole: the painted course (golf-paint.js) laid
// over shaped ground (banks, a raised tee and green, bunkers and water dug in), trees, the sky and
// distant hills. golf.js drives it every frame with where the ball is and where the player is aiming.
// World units are yards; the course's (x, y) maps to three.js (x, height, -y).
(function () {
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  const SKY = { pine: ['#4f93d6', '#bfe0f5', '#d6e7e6', '#fff3d1'], coastal: ['#3e93dc', '#d4ecfa', '#dcecf4', '#fff6dd'], highland: ['#5f8fc8', '#d7e4f0', '#d3dde6', '#fff2da'], volcanic: ['#2a1d27', '#c2683c', '#6a443a', '#ffb070'], spooky: ['#141638', '#5b3d7a', '#3a3258', '#d6d0ff'] };
  const SUN = { pine: '#ffe9c4', coastal: '#fff3d6', highland: '#ffeacc', volcanic: '#ffcfa3', spooky: '#c4ceff' };
  const BALL_R = 0.34;

  // the ground's shape for one hole
  function terrain(h) {
    const outer = h.hw + h.rough + h.deep, L = h.line;
    function project(p) {
      let best = null, acc = 0;
      for (let i = 0; i < L.length - 1; i++) {
        const a = L[i], b = L[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
        let u = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (len * len); u = Math.max(i === 0 ? -Infinity : 0, Math.min(i === L.length - 2 ? Infinity : 1, u));
        const cx = a[0] + dx * u, cy = a[1] + dy * u, dd = Math.hypot(p[0] - cx, p[1] - cy), sg = Math.sign(dx * (p[1] - a[1]) - dy * (p[0] - a[0])) || 1;
        if (!best || dd < best.dist) best = { dist: dd, s: acc + u * len, d: -sg * dd };
        acc += len;
      }
      return best;
    }
    const rolling = (x, y) => 1.7 * Math.sin(x * 0.021 + 0.7) * Math.cos(y * 0.017) + 1.0 * Math.sin(x * 0.053 + y * 0.037 + 1.3) + 0.55 * Math.sin(y * 0.081 - x * 0.019) + 0.25 * Math.sin(x * 0.19 + y * 0.13);
    const inEll = (s, p) => { const c = Math.cos(-s.rot), n = Math.sin(-s.rot), x = (p[0] - s.c[0]) * c - (p[1] - s.c[1]) * n, y = (p[0] - s.c[0]) * n + (p[1] - s.c[1]) * c; return (x * x) / (s.rx * s.rx) + (y * y) / (s.ry * s.ry); };
    const segD = (a, b, p) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy; const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)); return Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dy * u); };
    const teeH = rolling(h.tee[0], h.tee[1]) * 0.35 + 1.1;
    const greenH = rolling(h.green.c[0], h.green.c[1]) * 0.35 + 1.4;
    function landAt(x, y) { // the ground without water dug in
      const q = project([x, y]), ad = Math.abs(q.d), side = q.d > 0 ? 1 : 0, e = (h.edges || ['trees', 'trees'])[side];
      let z = rolling(x, y) * (0.35 + 0.65 * sm(outer - 6, outer + 30, ad));
      const t = sm(outer - 3, outer + 60, ad), wob = Math.sin(q.s * 0.031 + side * 2) * 0.5 + 0.5;
      if (h.crossing) z = -3.5;
      else if (e === 'sea') z += -5 * sm(outer + 1, outer + 24, ad);
      else if (e === 'rock') z += t * t * (38 + 18 * wob);
      else if (e === 'dunes') z += t * (6 + 5 * wob);
      else z += t * (11 + 9 * wob);
      if (!h.crossing) z += sm(-10, -70, q.s) * 10 + sm(h.len + 25, h.len + 90, q.s) * 12; // rises behind the tee and the green
      z = mix(z, teeH, sm(10, 5.5, Math.hypot(x - h.tee[0], y - h.tee[1])));
      z = mix(z, greenH, sm(h.green.r + 9, h.green.r + 1.5, Math.hypot(x - h.green.c[0], y - h.green.c[1])));
      if (h.crossing) for (const is of h.islands) { const di = Math.hypot(x - is.c[0], y - is.c[1]); z = Math.max(z, mix(-3.5, D(is.c, h.green.c) < 1 ? greenH : 1.0, sm(is.r + 9, is.r - 1, di))); }
      return z;
    }
    function heightAt(x, y) {
      let z = landAt(x, y);
      for (const s of h.shapes) {
        if (s.k === 'bunker' || s.k === 'leaves') { const k = inEll(s, [x, y]); if (k < 1.69) z -= (s.k === 'bunker' ? 1.1 : 0.2) * sm(1.69, 0.3, k); }
        else if (s.k === 'water' || s.k === 'lava') { const k = inEll(s, [x, y]); if (k < 1.56) z -= 1.6 * sm(1.56, 0.64, k); }
      }
      if (h.burn) z -= 1.6 * sm(h.burn.w / 2 + 2.5, h.burn.w / 2 - 0.5, segD(h.burn.a, h.burn.b, [x, y]));
      if (h.portal) { const d = Math.hypot(x - h.portal.c[0], y - h.portal.c[1]); z -= 1.6 * sm(h.portal.water + 1.5, h.portal.water - 1, d) * sm(h.portal.r - 0.5, h.portal.r + 1, d); }
      if (h.island) { const d = Math.hypot(x - h.green.c[0], y - h.green.c[1]); z -= 2.4 * sm(h.island.r, h.island.r + 2.5, d) * sm(h.island.water + 2, h.island.water - 1, d); }
      return z;
    }
    return { outer, project, landAt, heightAt, teeH, greenH };
  }

  function create(THREE, host, opts = {}) {
    const G = window.GolfPaint;
    let low = !!opts.low;
    const renderer = new THREE.WebGLRenderer({ antialias: !low, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false; // the shadows only change when the sun moves (balls use a blob)
    const el = renderer.domElement; el.className = 'gf-3d';
    host.appendChild(el);
    const W3 = (p, y = 0) => new THREE.Vector3(p[0], y, -p[1]);
    const m4 = new THREE.Matrix4(), col = new THREE.Color(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 4500);
    let W = 1, H = 1, S = null; // S: everything about the current hole
    const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), off: 0.2, init: false };
    let lastT = 0;

    function quality() {
      renderer.setPixelRatio(low ? 1 : Math.min(2, window.devicePixelRatio || 1));
      renderer.shadowMap.type = low ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
      renderer.setSize(W, H, false);
    }
    function resize(w, h) { W = Math.max(1, w); H = Math.max(1, h); camera.aspect = W / H; camera.updateProjectionMatrix(); quality(); }

    function disposeScene() {
      if (!S) return;
      S.scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of ms) { for (const k of ['map', 'alphaMap']) if (m[k]) m[k].dispose(); m.dispose(); }
      });
      for (const t of S.textures) t.dispose();
      S = null;
    }

    const emojiTex = new Map();
    function emojiSprite(ch, size) {
      if (window.__gfNoEmoji) return null;
      let t = emojiTex.get(ch);
      if (!t) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.font = '100px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, 64, 70); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; emojiTex.set(ch, t); }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
      sp.scale.set(size, size, 1);
      return sp;
    }

    // ---------- build a hole ----------
    function setHole(h) {
      disposeScene();
      const venue = h.venue || 'pine', P = G.PAL[venue] || G.PAL.pine, sky = SKY[venue] || SKY.pine;
      const T = terrain(h), { outer, landAt, heightAt, teeH, greenH } = T;
      const scene = new THREE.Scene(), textures = [];
      S = { h, T, scene, textures, venue, dyn: {} };
      renderer.toneMappingExposure = venue === 'spooky' ? 1.75 : venue === 'volcanic' ? 1.1 : 1.0;
      let seed = 11 + h.n * 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      // sky: a gradient with a glow where the sun is
      { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
        const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, sky[0]); g.addColorStop(0.62, sky[1]); g.addColorStop(1, sky[1]); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
        const s = x.createRadialGradient(60, 150, 2, 60, 150, 130); s.addColorStop(0, sky[3]); s.addColorStop(0.15, sky[3] + 'aa'); s.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = s; x.fillRect(0, 0, 256, 256);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t; textures.push(t); }
      scene.fog = new THREE.Fog(sky[2], 220, 1100);

      // the ground: the painted course on a shaped mesh, with fine grass detail up close
      const tex = G.bake(h, { ppy: 5, noTrees: true, margin: 300, maxSide: low ? 2048 : 4096, maxPx: low ? 3.5e6 : 9e6 });
      S.tex = tex;
      const gt = new THREE.CanvasTexture(tex.canvas); gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); textures.push(gt);
      const gw = tex.x1 - tex.x0, gh = tex.y1 - tex.y0, seg = low ? 3.6 : 2.2;
      const geo = new THREE.PlaneGeometry(gw, gh, Math.round(gw / seg), Math.round(gh / seg));
      { const pa = geo.attributes.position, cx = (tex.x0 + tex.x1) / 2, cy = (tex.y0 + tex.y1) / 2;
        for (let i = 0; i < pa.count; i++) pa.setZ(i, heightAt(cx + pa.getX(i), cy + pa.getY(i)));
        geo.computeVertexNormals(); }
      const detC = document.createElement('canvas'); detC.width = detC.height = 256;
      { const x = detC.getContext('2d'); x.fillStyle = '#9e9e9e'; x.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 9000; i++) { const v = 110 + rnd() * 110; x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = 1; const px = rnd() * 256, py = rnd() * 256; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rnd() - 0.5) * 2, py - 2 - rnd() * 4); x.stroke(); } }
      const detT = new THREE.CanvasTexture(detC); detT.wrapS = detT.wrapT = THREE.RepeatWrapping; detT.anisotropy = 8; textures.push(detT);
      const gmat = new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95, metalness: 0 });
      gmat.onBeforeCompile = (sh) => {
        sh.uniforms.detailMap = { value: detT }; sh.uniforms.detailRep = { value: new THREE.Vector2(gw / 5, gh / 5) };
        sh.fragmentShader = 'uniform sampler2D detailMap; uniform vec2 detailRep;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n vec3 dt = texture2D(detailMap, vMapUv * detailRep).rgb; diffuseColor.rgb *= mix(vec3(1.0), dt * 1.62, 0.55);');
      };
      const ground = new THREE.Mesh(geo, gmat);
      ground.rotation.x = -Math.PI / 2; ground.position.set((tex.x0 + tex.x1) / 2, 0, -(tex.y0 + tex.y1) / 2); ground.receiveShadow = true;
      scene.add(ground);

      // water: glossy surfaces sitting in the dug-out hollows
      const waterMat = new THREE.MeshStandardMaterial({ color: venue === 'spooky' ? '#24507a' : '#2f86c4', roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.82 });
      const flat = (shape, y, mat = waterMat) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(shape, 48), mat); m.rotation.x = -Math.PI / 2; m.position.y = y; scene.add(m); return m; };
      const ring2 = (c, r1, r2) => { const s = new THREE.Shape(); s.absarc(c[0], c[1], r2, 0, Math.PI * 2); const hl = new THREE.Path(); hl.absarc(c[0], c[1], r1, 0, Math.PI * 2, true); s.holes.push(hl); return s; };
      // shapes are drawn in (x, y); laying them flat (rotation.x = -90°) maps (x, y) to (x, 0, -y), like W3
      const ellShape = (s) => { const sh = new THREE.Shape(); sh.absellipse(s.c[0], s.c[1], s.rx, s.ry, 0, Math.PI * 2, false, s.rot); return sh; };
      const flip = (c) => c;
      for (const s of h.shapes) if (s.k === 'water') flat(ellShape(s), landAt(s.c[0], s.c[1]) - 0.5);
      if (h.portal) flat(ring2(flip(h.portal.c), h.portal.r, h.portal.water), landAt(h.portal.c[0], h.portal.c[1]) - 0.6);
      if (h.island) flat(ring2(flip(h.green.c), h.island.r, h.island.water), greenH - 1.2);
      if (h.burn) {
        const a = h.burn.a, b = h.burn.b, n = 60, pts = [], idx = [], L = D(a, b), nx = -(b[1] - a[1]) / L * h.burn.w / 2, ny = (b[0] - a[0]) / L * h.burn.w / 2;
        for (let i = 0; i <= n; i++) { const u = i / n, p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], y = landAt(p[0], p[1]) - 0.55; pts.push(p[0] + nx, y, -(p[1] + ny), p[0] - nx, y, -(p[1] - ny)); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
        const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); bg.setIndex(idx); bg.computeVertexNormals();
        scene.add(new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: '#2f86c4', roughness: 0.1, metalness: 0.35, transparent: true, opacity: 0.85, side: THREE.DoubleSide })));
      }
      if ((h.edges && h.edges.includes('sea')) || h.crossing) { const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: venue === 'spooky' ? '#16304d' : venue === 'volcanic' ? '#1a4a6e' : '#1f74b5', roughness: 0.12, metalness: 0.3 })); sea.rotation.x = -Math.PI / 2; sea.position.y = -2.4; scene.add(sea); }
      S.dyn.lava = [];
      for (const s of h.shapes) if (s.k === 'lava') {
        flat(ellShape(s), landAt(s.c[0], s.c[1]) - 0.7, new THREE.MeshBasicMaterial({ color: '#ff7a24', transparent: true, opacity: 0.55 }));
        const l = new THREE.PointLight('#ff6a20', 120, 45, 1.6); l.position.copy(W3(s.c, landAt(s.c[0], s.c[1]) + 3)); scene.add(l); S.dyn.lava.push({ l, k: s.c[0] });
      }

      // light: a lowish sun from the side throws long shadows across the slopes
      scene.add(new THREE.HemisphereLight(venue === 'spooky' ? '#8a82c8' : sky[1], venue === 'volcanic' ? '#2a1c18' : '#35512a', venue === 'spooky' ? 1.45 : 0.75));
      const sun = new THREE.DirectionalLight(SUN[venue] || SUN.pine, venue === 'spooky' ? 1.8 : 2.6);
      sun.castShadow = true; sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.5; sun.shadow.radius = 3;
      const shc = sun.shadow.camera; shc.left = -200; shc.right = 200; shc.top = 200; shc.bottom = -200; shc.near = 10; shc.far = 700; shc.updateProjectionMatrix();
      scene.add(sun); scene.add(sun.target); S.sun = sun;

      // trees on the banks, more rows further up
      const sides = []; (h.edges || []).forEach((e, i) => sides.push({ e, sg: i ? 1 : -1 }));
      const list = h.crossing ? [] : G.treeList(h, outer, sides).map((t) => ({ ...t, z: heightAt(t.p[0], t.p[1]) }));
      if (!h.crossing) for (const { e, sg } of sides) if (e === 'trees') for (let s = -60; s < h.len + 80; s += low ? 10 : 7) for (let row = 0; row < (low ? 2 : 4); row++) {
        const q = G.pointAt(h.line, s + rnd() * 6), dd = sg * (outer + 40 + row * 9 + rnd() * 6), p = [q.p[0] + q.n[0] * dd, q.p[1] + q.n[1] * dd];
        list.push({ p, r: 3.6 + rnd() * 2.6, h: 10 + rnd() * 10, rot: rnd() * 6.28, z: heightAt(p[0], p[1]) });
      }
      const pines = list.filter((t) => !t.rock && venue !== 'coastal'), rocks = list.filter((t) => t.rock);
      // every tree and bank rock keeps its instance slots, so ones between the camera and the ball can be hidden
      const rec = new Map(), slot = (t, mesh, i) => { let r = rec.get(t); if (!r) { r = { p: t.p, r: t.r * (t.rock ? 1.2 : 1), parts: [] }; rec.set(t, r); } const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); r.parts.push([mesh, i, m]); };
      if (pines.length) {
        const round = venue === 'pine' ? pines.filter((_, i) => i % 5 === 0) : [];
        const conifer = pines.filter((t) => !round.includes(t));
        const tiers = [[1.0, 0.32], [0.8, 0.55], [0.58, 0.76], [0.34, 0.93]];
        const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.5, 4, 6), new THREE.MeshStandardMaterial({ color: P.trunk, roughness: 1 }), pines.length);
        const coneG = new THREE.ConeGeometry(1, 1, low ? 7 : 9);
        const cones = tiers.map(() => new THREE.InstancedMesh(coneG, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true }), conifer.length));
        pines.forEach((t, i) => { m4.compose(W3(t.p, t.z + 1.8), Q.identity(), new THREE.Vector3(1, 1, 1)); trunk.setMatrixAt(i, m4); });
        conifer.forEach((t, i) => {
          const hgt = t.h * (venue === 'spooky' ? 1.2 : 1.05), r = t.r;
          tiers.forEach(([s, y], k) => {
            m4.compose(W3(t.p, t.z + 2.2 + hgt * y), Q.setFromAxisAngle(UP, t.rot + k), new THREE.Vector3(r * s, hgt * 0.42, r * s));
            cones[k].setMatrixAt(i, m4);
            col.set(P.tree[Math.min(3, k)]); col.offsetHSL((t.rot % 1) * 0.02 - 0.01, 0, (t.rot % 1) * 0.06 - 0.03); cones[k].setColorAt(i, col);
          });
        });
        for (const m of [trunk, ...cones]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }
        pines.forEach((t, i) => slot(t, trunk, i)); conifer.forEach((t, i) => cones.forEach((c) => slot(t, c, i)));
        if (round.length) { // broadleaf trees: clumps of rounded foliage
          const fol = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true }), round.length * 3);
          round.forEach((t, i) => { for (let k = 0; k < 3; k++) { const o = [[0, 0, 0], [1.4, -0.8, 0.6], [-1.2, -0.6, -0.8]][k]; m4.compose(new THREE.Vector3(t.p[0] + o[0], t.z + 6.5 + o[1] + t.h * 0.15, -t.p[1] + o[2]), Q.identity(), new THREE.Vector3(t.r * 0.9, t.r * 0.8, t.r * 0.9)); fol.setMatrixAt(i * 3 + k, m4); col.set(['#3f7d2c', '#4f8f35', '#5d9c3c'][k]); fol.setColorAt(i * 3 + k, col); } });
          fol.castShadow = fol.receiveShadow = true; scene.add(fol);
          round.forEach((t, i) => { for (let k = 0; k < 3; k++) slot(t, fol, i * 3 + k); });
        }
      }
      if (rocks.length) {
        const rm = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true }), rocks.length);
        rocks.forEach((t, i) => { m4.compose(W3(t.p, t.z + t.r * 0.2), Q.setFromEuler(new THREE.Euler(t.rot, t.rot * 2, t.rot * 0.5)), new THREE.Vector3(t.r * 1.2, t.r * 0.9, t.r)); rm.setMatrixAt(i, m4); col.set((P.rock || ['#333', '#555'])[i % 2]); rm.setColorAt(i, col); });
        rm.castShadow = rm.receiveShadow = true; scene.add(rm);
        rocks.forEach((t, i) => slot(t, rm, i));
      }
      S.trees = [...rec.values()]; S.hidden = new Set();
      // rocks and pumpkins in play
      for (const s of h.shapes) if (s.k === 'rock') {
        const pumpkin = !!s.icon;
        const m = new THREE.Mesh(pumpkin ? new THREE.SphereGeometry(s.r * 0.7, 14, 10) : new THREE.DodecahedronGeometry(s.r, 0), new THREE.MeshStandardMaterial({ color: pumpkin ? '#ff8a1f' : venue === 'volcanic' ? '#1c1c20' : '#8b8d93', flatShading: !pumpkin, roughness: pumpkin ? 0.6 : 0.9, emissive: pumpkin ? '#5a2000' : '#000000' }));
        m.position.copy(W3(s.c, heightAt(s.c[0], s.c[1]) + (pumpkin ? s.r * 0.5 : s.r * 0.4))); m.scale.y = pumpkin ? 0.75 : 0.8; m.castShadow = true; m.receiveShadow = true; scene.add(m);
        if (pumpkin) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.7, 6), new THREE.MeshStandardMaterial({ color: '#3d5a1e' })); st.position.copy(m.position); st.position.y += s.r * 0.55; scene.add(st); }
      }

      // grass clumps near the ball (placed again whenever the ball comes to rest somewhere new)
      { const parts = [];
        for (let b = 0; b < 6; b++) { const g = new THREE.ConeGeometry(0.035, 0.5 + hash(b, 3) * 0.25, 3).toNonIndexed(); const a = b / 6 * Math.PI * 2;
          g.translate(0, 0.3, 0); g.rotateZ(Math.cos(a) * 0.45); g.rotateX(Math.sin(a) * 0.45); g.translate(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08); parts.push(g.attributes.position.array); g.dispose(); }
        const len = parts.reduce((s, a) => s + a.length, 0), pos = new Float32Array(len); let o = 0; for (const a of parts) { pos.set(a, o); o += a.length; }
        const clump = new THREE.BufferGeometry(); clump.setAttribute('position', new THREE.BufferAttribute(pos, 3)); clump.computeVertexNormals();
        const N = low ? 700 : 2600, tuft = new THREE.InstancedMesh(clump, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, side: THREE.DoubleSide }), N);
        tuft.count = 0; tuft.receiveShadow = true; tuft.frustumCulled = false; scene.add(tuft); S.tuft = tuft; S.tuftN = N; }

      // the horizon: layers of hills fading into haze, mountains, clouds
      const centre = G.pointAt(h.line, h.len / 2).p, hazeC = new THREE.Color(sky[2]);
      const hillBase = new THREE.Color(venue === 'volcanic' ? '#2a2326' : venue === 'coastal' ? '#c9b98a' : venue === 'spooky' ? '#1c2034' : '#3f6b45');
      if (venue !== 'coastal') for (let layer = 0; layer < 3; layer++) {
        const R = 900 + layer * 450, n = 26 + layer * 6, cc = hillBase.clone().lerp(hazeC, 0.35 + layer * 0.22), hg = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), hm = new THREE.MeshBasicMaterial({ color: cc, fog: false });
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + layer, hh = (venue === 'highland' ? 160 : 70) * (0.6 + rnd() * 0.8) * (1 + layer * 0.5), rr = 220 + rnd() * 180;
          const m = new THREE.Mesh(hg, hm); m.scale.set(rr, hh, rr * 0.7); m.position.set(centre[0] + Math.cos(a) * R, -2, -(centre[1] + Math.sin(a) * R)); scene.add(m);
        }
      }
      const far = G.pointAt(h.line, h.len + 300).p;
      if (venue === 'highland' || venue === 'pine') for (let k = 0; k < 7; k++) {
        const hgt = 260 + (k % 3) * 90, r = 230 + k * 20, at = W3([far[0] - 700 + k * 230, far[1] + 900 + (k % 2) * 200], hgt / 2 - 10);
        const m = new THREE.Mesh(new THREE.ConeGeometry(r, hgt, 7), new THREE.MeshBasicMaterial({ color: new THREE.Color('#5d7a8c').lerp(hazeC, 0.45), fog: false })); m.position.copy(at); m.rotation.y = k; scene.add(m);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.31, hgt * 0.3, 7), new THREE.MeshBasicMaterial({ color: '#eef3f8', fog: false, polygonOffset: true, polygonOffsetFactor: -2 })); cap.position.copy(at); cap.position.y += hgt * 0.35; cap.rotation.y = k; scene.add(cap);
      }
      if (venue === 'volcanic') {
        const vp = [far[0] - 380, far[1] + 900];
        const vm = new THREE.Mesh(new THREE.CylinderGeometry(60, 420, 380, 18, 1, true), new THREE.MeshBasicMaterial({ color: '#3a2a2a', fog: false })); vm.position.copy(W3(vp, 185)); scene.add(vm);
        const glow = new THREE.Mesh(new THREE.CircleGeometry(60, 24), new THREE.MeshBasicMaterial({ color: '#ff8a3a', fog: false })); glow.rotation.x = -Math.PI / 2; glow.position.copy(W3(vp, 376)); scene.add(glow);
        for (let i = 0; i < 9; i++) { const puff = new THREE.Mesh(new THREE.SphereGeometry(60 + i * 12, 12, 8), new THREE.MeshBasicMaterial({ color: '#5a4a4c', transparent: true, opacity: 0.5 - i * 0.045, fog: false })); puff.position.copy(W3([vp[0] + i * 40, vp[1] + i * 30], 420 + i * 70)); scene.add(puff); }
      }
      if (venue === 'spooky') {
        const moon = new THREE.Mesh(new THREE.SphereGeometry(60, 24, 16), new THREE.MeshBasicMaterial({ color: '#f6f0cf', fog: false })); moon.position.copy(W3([far[0] + 500, far[1] + 900], 420)); scene.add(moon);
        const side = h.decorSide || 1, mp = G.pointAt(h.line, Math.min(h.len * 0.45, 230)), mpos = [mp.p[0] + mp.n[0] * side * (outer + 26), mp.p[1] + mp.n[1] * side * (outer + 26)], mz = heightAt(mpos[0], mpos[1]);
        const house = new THREE.Group(), stone = new THREE.MeshStandardMaterial({ color: '#4a4258', roughness: 1 });
        const body = new THREE.Mesh(new THREE.BoxGeometry(22, 14, 14), stone); body.position.y = 7; house.add(body);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(16, 10, 4), new THREE.MeshStandardMaterial({ color: '#211b2b', flatShading: true })); roof.position.y = 19; roof.rotation.y = Math.PI / 4; house.add(roof);
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 26, 8), stone); tower.position.set(9, 13, 0); house.add(tower);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(4.5, 10, 8), new THREE.MeshStandardMaterial({ color: '#1b1622' })); spire.position.set(9, 31, 0); house.add(spire);
        for (let i = 0; i < 6; i++) { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3), new THREE.MeshBasicMaterial({ color: i % 3 ? '#ffcf5a' : '#ff9e3a' })); w.position.set(-8 + (i % 3) * 6, 5 + Math.floor(i / 3) * 6, 7.05); house.add(w); }
        house.position.copy(W3(mpos, mz)); house.lookAt(W3(mp.p, mz)); house.traverse((o) => { o.castShadow = true; o.receiveShadow = true; }); scene.add(house);
        const glow = new THREE.PointLight('#ffb347', 500, 90, 1.5); glow.position.copy(W3(mpos, mz + 8)); scene.add(glow);
        // gravestones along the other side
        const stoneM = new THREE.MeshStandardMaterial({ color: '#6f6a7c', roughness: 1 });
        for (let k = 0; k < 6; k++) { const q = G.pointAt(h.line, h.len * (0.15 + k * 0.13)), dd = -side * (outer + 5 + hash(k, 3) * 8), p = [q.p[0] + q.n[0] * dd, q.p[1] + q.n[1] * dd]; const g = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.4), stoneM); g.position.copy(W3(p, heightAt(p[0], p[1]) + 1)); g.rotation.set(0.1 * (hash(k, 1) - 0.5), hash(k, 2) * 3, 0.15 * (hash(k, 4) - 0.5)); g.castShadow = true; scene.add(g); }
        S.dyn.bats = [0, 1, 2].map((k) => { const b = emojiSprite('🦇', 3); if (b) scene.add(b); return b; }).filter(Boolean);
      }
      { const cc = document.createElement('canvas'); cc.width = cc.height = 128; const x = cc.getContext('2d');
        for (let i = 0; i < 14; i++) { const g = x.createRadialGradient(30 + rnd() * 68, 40 + rnd() * 48, 2, 64, 64, 34 + rnd() * 22); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
        const ct = new THREE.CanvasTexture(cc); textures.push(ct);
        const tint = venue === 'volcanic' ? '#8a6a66' : venue === 'spooky' ? '#4a4068' : '#ffffff';
        for (let i = 0; i < (low ? 8 : 16); i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, color: tint, transparent: true, opacity: 0.85, fog: false, depthWrite: false })); const a = rnd() * 6.28, R = 700 + rnd() * 900; sp.position.set(centre[0] + Math.cos(a) * R, 220 + rnd() * 260, -(centre[1] + Math.sin(a) * R)); sp.scale.set(420 + rnd() * 300, 160 + rnd() * 90, 1); scene.add(sp); } }

      // the tee box: a raised, mown pad with markers
      { const ta = Math.atan2(h.line[1][0] - h.line[0][0], h.line[1][1] - h.line[0][1]), pad = new THREE.Group();
        for (let k = 0; k < 5; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(11, 0.5, 1.6), new THREE.MeshStandardMaterial({ color: k % 2 ? P.fair : P.fair2, roughness: 0.95 })); st.position.set(0, 0, (k - 2) * 1.6); st.receiveShadow = true; pad.add(st); }
        for (const x of [-4, 4]) { const mk = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshStandardMaterial({ color: venue === 'spooky' ? '#ff8a2a' : '#ffffff' })); mk.position.set(x, 0.55, -2.6); mk.castShadow = true; pad.add(mk); }
        pad.position.copy(W3(h.tee, teeH - 0.05)); pad.rotation.y = -ta; scene.add(pad); }

      // the flag and the putting rings
      const pz = heightAt(h.pin[0], h.pin[1]);
      { const pin = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 7, 8), new THREE.MeshStandardMaterial({ color: '#f5f5f5' })); pole.position.y = 3.5; pole.castShadow = true; pin.add(pole);
        const fgeo = new THREE.PlaneGeometry(2.8, 1.8, 8, 1);
        const flag = new THREE.Mesh(fgeo, new THREE.MeshStandardMaterial({ color: '#e53935', side: THREE.DoubleSide })); flag.position.set(1.4, 6.1, 0); flag.castShadow = true; pin.add(flag);
        pin.position.copy(W3(h.pin, pz)); pin.rotation.y = -(h.wind.dir) + Math.PI / 2; scene.add(pin); S.dyn.flag = fgeo; }
      const ring = (c, r, color, w, o, y) => { const m = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.01, r - w), r, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.copy(W3(c, y)); scene.add(m); return m; };
      ring(h.pin, h.rings.pale, '#ffffff', 0.18, 0.9, pz + 0.06); ring(h.pin, h.rings.gold, '#ffd23f', 0.25, 0.95, pz + 0.07); ring(h.pin, h.rings.gold, '#ffd23f', h.rings.gold, 0.2, pz + 0.05);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.35, 20), new THREE.MeshBasicMaterial({ color: '#111' })); hole.rotation.x = -Math.PI / 2; hole.position.copy(W3(h.pin, pz + 0.08)); scene.add(hole);
      if (h.portal) {
        const tor = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.35, 10, 40), new THREE.MeshStandardMaterial({ color: '#19c1b3', emissive: '#0f8f84', emissiveIntensity: 1.2 })); tor.rotation.x = -Math.PI / 2; tor.position.copy(W3(h.portal.c, heightAt(h.portal.c[0], h.portal.c[1]) + 0.3)); scene.add(tor); S.dyn.portal = tor;
        ring(h.portal.exit, 1.4, '#a855f7', 0.4, 0.95, heightAt(h.portal.exit[0], h.portal.exit[1]) + 0.08);
      }
      // the animal on its patch
      if (h.animal) {
        const az = heightAt(h.animal.c[0], h.animal.c[1]);
        const sp = emojiSprite(h.animal.icon, 4);
        if (sp) { sp.position.copy(W3(h.animal.c, az + 2.2)); scene.add(sp); S.dyn.animal = { o: sp, y: az + 2.2 }; }
        else { const m = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), new THREE.MeshStandardMaterial({ color: '#7a5230' })); m.position.copy(W3(h.animal.c, az + 0.9)); scene.add(m); S.dyn.animal = { o: m, y: az + 0.9 }; }
      }
      // the sweeping arm
      if (h.arm) {
        const g = new THREE.Group(), az = heightAt(h.arm.c[0], h.arm.c[1]);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 3.2, 12), new THREE.MeshStandardMaterial({ color: '#3b0a0e' })); post.position.y = 1.6; g.add(post);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#6a4a00' })); cap.position.y = 3.3; g.add(cap);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(h.arm.len, 1.1, 1.3), new THREE.MeshStandardMaterial({ color: '#e5383b' })); bar.position.set(h.arm.len / 2, 1.4, 0); g.add(bar);
        g.position.copy(W3(h.arm.c, az)); scene.add(g); S.dyn.arm = g;
        ring(h.arm.c, h.arm.len, '#ff5050', 0.25, 0.4, az + 0.1);
      }
      // the gust: streaks of moving air across the band
      if (h.gust) {
        const n = 26, st = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.09, 0.09), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false }), n);
        st.frustumCulled = false; scene.add(st);
        S.dyn.gust = { st, n, seeds: Array.from({ length: n }, (_, k) => ({ s: h.gust.s1 + hash(k, 9) * (h.gust.s2 - h.gust.s1), base: (hash(k, 4) - 0.5) * 2, y: 1.5 + hash(k, 7) * Math.min(14, h.gust.top - 2) })) };
      }

      // the balls (mine and up to 7 others), their blob shadows, and the aim preview
      const ballG = new THREE.SphereGeometry(BALL_R, 20, 14), blobG = new THREE.CircleGeometry(0.75, 18);
      const mkBall = (c) => { const m = new THREE.Mesh(ballG, new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, emissive: c, emissiveIntensity: 0.45 })); const s = new THREE.Mesh(blobG, new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false })); s.rotation.x = -Math.PI / 2; scene.add(m, s); return { m, s }; };
      S.ball = mkBall('#ffffff');
      S.others = [];
      S.mkBall = mkBall;
      const dotN = 22;
      S.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 }), dotN); S.dots.frustumCulled = false; scene.add(S.dots); S.dotN = dotN;
      S.land = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false })); S.land.rotation.x = -Math.PI / 2; scene.add(S.land);
      // the target, when it's short of a full swing: an orange disc and a little marker post
      S.tgt = new THREE.Group();
      { const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: '#ff8a3d', transparent: true, opacity: 0.85, depthWrite: false })); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.2; S.tgt.add(disc); S.tgtDisc = disc;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 6), new THREE.MeshBasicMaterial({ color: '#ff8a3d' })); post.position.y = 1.2; S.tgt.add(post); S.tgtPost = post; }
      scene.add(S.tgt);
      S.aimKey = ''; S.restKey = '';
      // a mini-map, oriented tee at the bottom and pin at the top
      buildMini();
      cam.init = false;
      return S;
    }

    // ---------- the mini-map ----------
    function buildMini() {
      const h = S.h, tex = S.tex, w = 148, hh = 300;
      const rot = Math.atan2(h.pin[0] - h.tee[0], h.pin[1] - h.tee[1]);
      // everything from the tee to the pin plus a margin fits the height
      const span = D(h.tee, h.pin) + 50, ms = (hh - 30) / span;
      const base = document.createElement('canvas'); base.width = w; base.height = hh;
      const x = base.getContext('2d');
      x.fillStyle = (G.PAL[S.venue] || G.PAL.pine).ground; x.fillRect(0, 0, w, hh);
      x.save(); x.translate(w / 2, hh - 18); x.rotate(-rot); x.scale(ms, -ms); x.translate(-h.tee[0], -h.tee[1]);
      x.translate(tex.x0, tex.y1); x.scale(1, -1); x.drawImage(tex.canvas, 0, 0, tex.x1 - tex.x0, tex.y1 - tex.y0); x.restore(); // texture row 0 is the far (y1) edge
      // the world <-> mini-map transform
      const c = Math.cos(rot), s = Math.sin(rot);
      const toMini = (p) => { const dx = (p[0] - h.tee[0]) * ms, dy = (p[1] - h.tee[1]) * ms; return [w / 2 + dx * c - dy * s, hh - 18 - (dx * s + dy * c)]; };
      const fromMini = (mx, my) => { const X = mx - w / 2, Y = (hh - 18) - my; const dx = X * c + Y * s, dy = -X * s + Y * c; return [h.tee[0] + dx / ms, h.tee[1] + dy / ms]; };
      S.mini = { base, toMini, fromMini, w, h: hh };
    }
    function drawMini(canvas, st) {
      if (!S || !S.mini) return;
      const M = S.mini;
      if (canvas.width !== M.w) { canvas.width = M.w; canvas.height = M.h; }
      const x = canvas.getContext('2d');
      x.drawImage(M.base, 0, 0);
      const dot = (p, r, fill, stroke) => { const q = M.toMini(p); x.beginPath(); x.arc(q[0], q[1], r, 0, 7); x.fillStyle = fill; x.fill(); if (stroke) { x.lineWidth = 1.5; x.strokeStyle = stroke; x.stroke(); } };
      if (st.trail && st.trail.length > 1) { x.setLineDash([3, 3]); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1.5; x.beginPath(); st.trail.forEach((p, i) => { const q = M.toMini(p); i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); }); x.stroke(); x.setLineDash([]); }
      if (st.land) { const a = M.toMini(st.rest), b = M.toMini(st.land); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 2; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); dot(st.land, 4, 'rgba(255,255,255,.25)', '#fff'); }
      if (st.target) dot(st.target, 3.5, '#ff8a3d', '#fff');
      dot(S.h.pin, 3, '#e53935', '#fff');
      for (const o of st.others || []) dot(o.p, 3.5, o.color, '#000');
      dot(st.ball, 4, '#fff', '#000');
    }

    // ---------- per-frame ----------
    function placeTufts(rest, dir) {
      const h = S.h, T = S.T, tuft = S.tuft, right = [dir[1], -dir[0]];
      let seed = Math.round(rest[0] * 31 + rest[1] * 17) & 0x7fffffff || 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      let n = 0;
      for (let i = 0; i < S.tuftN * 4 && n < S.tuftN; i++) {
        const f = rnd() * 170, sx = (rnd() - 0.5) * (40 + f * 1.2), p = [rest[0] + dir[0] * (f - 12) + right[0] * sx, rest[1] + dir[1] * (f - 12) + right[1] * sx];
        const q = T.project(p), ad = Math.abs(q.d);
        if (h.crossing || ad < h.hw + 2 || ad > T.outer + 30) continue;
        if (D(p, h.tee) < 9 || D(p, h.green.c) < h.green.r + 3) continue;
        const deep = ad > h.hw + h.rough;
        if (!deep && rnd() < 0.75) continue;
        const s = deep ? 0.9 + rnd() * 0.7 : 0.55 + rnd() * 0.3;
        m4.compose(W3(p, T.heightAt(p[0], p[1]) - 0.05), Q.setFromEuler(new THREE.Euler(0, rnd() * 6, 0)), new THREE.Vector3(s, s, s));
        tuft.setMatrixAt(n, m4); col.set((G.PAL[S.venue] || G.PAL.pine).rough); col.offsetHSL(0, 0.04, deep ? 0.02 + (rnd() - 0.5) * 0.06 : 0.05 + (rnd() - 0.5) * 0.05); tuft.setColorAt(n, col); n++;
      }
      tuft.count = n; tuft.instanceMatrix.needsUpdate = true; if (tuft.instanceColor) tuft.instanceColor.needsUpdate = true;
    }
    // sun to the left and a little ahead of the shot: lit faces toward us, shadows falling across
    function placeSun(rest, dir) {
      const right = [dir[1], -dir[0]], sc = [rest[0] + dir[0] * 120, rest[1] + dir[1] * 120];
      S.sun.position.copy(W3([sc[0] - right[0] * 170 + dir[0] * 90, sc[1] - right[1] * 170 + dir[1] * 90], 120)); S.sun.target.position.copy(W3(sc, 0));
      S.sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true;
    }

    // st: { t, rest:[x,y] (where the ball sits), ball:[x,y], z (height in the air), flying, flightDir:[dx,dy],
    //       aim:[x,y] | null, land:[x,y] | null, apex, others:[{p, z, color}] }
    function render(st) {
      if (!S) return false;
      const h = S.h, T = S.T, now = performance.now() / 1000, dt = Math.min(0.3, lastT ? now - lastT : 0.016); lastT = now;
      const aimPt = st.aim || h.pin;
      let dir = [aimPt[0] - st.rest[0], aimPt[1] - st.rest[1]]; { const l = Math.hypot(dir[0], dir[1]) || 1; dir = [dir[0] / l, dir[1] / l]; }
      // where the ball rests: grass and sun around it (only when it moves somewhere new)
      const rk = `${Math.round(st.rest[0])},${Math.round(st.rest[1])}`;
      if (rk !== S.restKey) { S.restKey = rk; const pd = [h.pin[0] - st.rest[0], h.pin[1] - st.rest[1]], l = Math.hypot(pd[0], pd[1]) || 1; placeTufts(st.rest, [pd[0] / l, pd[1] / l]); placeSun(st.rest, [pd[0] / l, pd[1] / l]); }
      // my ball
      const bz = T.heightAt(st.ball[0], st.ball[1]);
      S.ball.m.position.copy(W3(st.ball, bz + BALL_R + (st.z || 0) + (st.onTee ? 0.2 : 0)));
      S.ball.s.position.copy(W3(st.ball, bz + 0.04)); S.ball.s.scale.setScalar(1 + (st.z || 0) / 30); S.ball.s.material.opacity = 0.3 / (1 + (st.z || 0) / 15);
      // other players' balls
      const others = st.others || [];
      while (S.others.length < others.length) S.others.push(S.mkBall('#ffffff'));
      S.others.forEach((o, i) => {
        const d = others[i]; o.m.visible = o.s.visible = !!d; if (!d) return;
        o.m.material.color.set(d.color); o.m.material.emissive.set(d.color); const z = T.heightAt(d.p[0], d.p[1]);
        o.m.position.copy(W3(d.p, z + BALL_R + (d.z || 0))); o.s.position.copy(W3(d.p, z + 0.04));
      });
      // aim preview: a dotted arc to where a full swing lands, and a ring there
      const showAim = !st.flying && !!st.land;
      S.dots.visible = S.land.visible = showAim;
      S.tgt.visible = showAim && !!st.target;
      if (S.tgt.visible) { const tz = T.heightAt(st.target[0], st.target[1]), r = Math.max(1, Math.min(4, D(st.rest, st.target) * 0.03)); S.tgt.position.copy(W3(st.target, tz)); S.tgtDisc.scale.setScalar(r); S.tgtPost.scale.set(r, r, r); }
      if (showAim) {
        const key = `${st.rest}|${st.land}|${st.apex}`;
        if (key !== S.aimKey) {
          S.aimKey = key;
          const b0 = T.heightAt(st.rest[0], st.rest[1]), lz = T.heightAt(st.land[0], st.land[1]), carry = D(st.rest, st.land), apex = Math.max(3, Math.min(st.apex || 30, carry * 0.25));
          for (let i = 0; i < S.dotN; i++) { const u = (i + 1) / (S.dotN + 1), p = [st.rest[0] + (st.land[0] - st.rest[0]) * u, st.rest[1] + (st.land[1] - st.rest[1]) * u]; m4.makeTranslation(p[0], mix(b0, lz, u) + 4 * apex * u * (1 - u) + 0.5, -p[1]); m4.scale(new THREE.Vector3(1, 1, 1).multiplyScalar(0.6 + carry / 400)); S.dots.setMatrixAt(i, m4); }
          S.dots.instanceMatrix.needsUpdate = true;
          const r = Math.max(2, Math.min(7, carry * 0.022));
          S.land.scale.setScalar(r); S.land.position.copy(W3(st.land, lz + 0.25));
        }
      }
      // moving things
      const t = st.t;
      if (S.dyn.arm) S.dyn.arm.rotation.y = h.arm.phase + h.arm.w * t;
      if (S.dyn.portal) S.dyn.portal.rotation.z = t * 1.5;
      for (const L of S.dyn.lava || []) L.l.intensity = 120 * (0.75 + 0.25 * Math.sin(t * 2.4 + L.k));
      if (S.dyn.animal) S.dyn.animal.o.position.y = S.dyn.animal.y + Math.abs(Math.sin(t * 3)) * 0.4;
      if (S.dyn.flag) { const fp = S.dyn.flag.attributes.position; for (let i = 0; i < fp.count; i++) { const x = fp.getX(i); fp.setZ(i, Math.sin(x * 1.8 - t * 6) * 0.3 * (x + 1.4) / 2.8); } fp.needsUpdate = true; }
      if (S.dyn.bats) S.dyn.bats.forEach((b, k) => { const p = G.pointAt(h.line, Math.max(0, h.len * (0.3 + k * 0.25) + Math.sin(t * 0.8 + k) * 20)).p; b.position.copy(W3([p[0] + Math.cos(t * 0.6 + k * 2) * 25, p[1]], T.landAt(p[0], p[1]) + 14 + Math.sin(t * 2 + k) * 2)); });
      if (S.dyn.gust) {
        const g = S.dyn.gust, push = h.gust.speed * Math.sin((2 * Math.PI * t) / h.gust.period + h.gust.phase), wdt = T.outer + 30;
        g.st.material.opacity = 0.25 + 0.6 * Math.abs(push) / h.gust.speed;
        g.seeds.forEach((sd, k) => {
          const dd = ((sd.base * wdt + push * t * 0.6 + 1000 * wdt) % (2 * wdt)) - wdt, q = G.pointAt(h.line, sd.s), p = [q.p[0] + q.n[0] * dd, q.p[1] + q.n[1] * dd];
          const len = 3 + Math.abs(push) * 0.12, ang = Math.atan2(q.n[1], q.n[0]);
          m4.compose(W3(p, T.landAt(p[0], p[1]) + sd.y), Q.setFromAxisAngle(UP, ang), new THREE.Vector3(len, 1, 1)); g.st.setMatrixAt(k, m4);
        });
        g.st.instanceMatrix.needsUpdate = true;
      }
      // the camera: behind the ball looking down the line; chasing it while it flies
      let wantPos, wantLook, off;
      if (st.flying) {
        const fd = st.flightDir || dir, bp = S.ball.m.position;
        const cb = [st.ball[0] - fd[0] * 16, st.ball[1] - fd[1] * 16];
        wantPos = new THREE.Vector3(cb[0], sightHeight(cb, st.ball, bp.y, Math.max(bp.y + 5, T.heightAt(cb[0], cb[1]) + 4) + (st.z || 0) * 0.15), -cb[1]);
        // look between the ball and where it's going to come down, so both stay in view (an island over water, a green)
        if (st.flightEnd) { const le = W3(st.flightEnd, T.heightAt(st.flightEnd[0], st.flightEnd[1])); wantLook = bp.clone().lerp(le, D(st.ball, st.flightEnd) > 25 ? 0.45 : 0.2); }
        else wantLook = new THREE.Vector3(bp.x + fd[0] * 30, bp.y - (st.z || 0) * 0.4, bp.z - fd[1] * 30);
        off = 0.08;
      } else {
        const d = D(st.rest, aimPt), near = d < 70, back = near ? 10 : 16, up = near ? 4.2 : 6.4 + Math.min(d, 280) * 0.006;
        const cp = [st.rest[0] - dir[0] * back, st.rest[1] - dir[1] * back], rz = T.heightAt(st.rest[0], st.rest[1]);
        wantPos = W3(cp, sightHeight(cp, st.rest, rz + 0.8, Math.max(rz, T.heightAt(cp[0], cp[1]) + 1.5) + up));
        const reach = Math.min(d, st.land ? D(st.rest, st.land) : d), la = [st.rest[0] + dir[0] * reach * 0.62, st.rest[1] + dir[1] * reach * 0.62];
        wantLook = W3(la, T.heightAt(la[0], la[1]));
        off = 0.21;
      }
      const k = cam.init ? 1 - Math.exp(-dt * (st.flying ? 5 : 4)) : 1;
      cam.pos.lerp(wantPos, k); cam.look.lerp(wantLook, k); cam.off += (off - cam.off) * k; cam.init = true;
      camera.position.copy(cam.pos); camera.lookAt(cam.look);
      clearView([cam.pos.x, -cam.pos.z], st.flying ? st.ball : st.rest);
      camera.setViewOffset(W, H, 0, H * cam.off, W, H);
      renderer.render(S.scene, camera);
      return cam.pos.distanceToSquared(wantPos) > 0.003 || cam.look.distanceToSquared(wantLook) > 0.003; // still settling
    }
    // the camera height that sees the target point over any bank in between
    function sightHeight(c, b, bY, y) {
      for (let i = 1; i < 10; i++) { const u = i / 10, g = S.T.heightAt(c[0] + (b[0] - c[0]) * u, c[1] + (b[1] - c[1]) * u) + 0.9; y = Math.max(y, (g - bY * u) / (1 - u)); }
      return y;
    }
    // hide trees and bank rocks the camera is inside or that stand between it and the ball
    const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
    function clearView(c, b) {
      if (!S.trees) return;
      // the ball flies over trees (they only matter where it lands), so clear the view a little past it too
      const bl = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1, e = [b[0] + (b[0] - c[0]) / bl * 25, b[1] + (b[1] - c[1]) / bl * 25];
      const dx = e[0] - c[0], dy = e[1] - c[1], l2 = dx * dx + dy * dy || 1, dirty = new Set();
      for (const t of S.trees) {
        const u = Math.max(0, Math.min(1, ((t.p[0] - c[0]) * dx + (t.p[1] - c[1]) * dy) / l2)), d = Math.hypot(t.p[0] - c[0] - dx * u, t.p[1] - c[1] - dy * u);
        const hide = d < t.r + 2.5 || Math.hypot(t.p[0] - c[0], t.p[1] - c[1]) < t.r + 9, was = S.hidden.has(t);
        if (hide === was) continue;
        if (hide) S.hidden.add(t); else S.hidden.delete(t);
        for (const [mesh, i, m] of t.parts) { mesh.setMatrixAt(i, hide ? ZERO : m); dirty.add(mesh); }
      }
      for (const m of dirty) m.instanceMatrix.needsUpdate = true;
      if (dirty.size) renderer.shadowMap.needsUpdate = true;
    }
    // which way the camera looks, as an angle like the course's (0 = up the y axis)
    function viewRot() { const v = new THREE.Vector3(); camera.getWorldDirection(v); return Math.atan2(v.x, -v.z); }
    // screen position of a course point
    function project(p, lift = 0) { if (!S) return null; const v = W3(p, S.T.heightAt(p[0], p[1]) + lift).project(camera); if (v.z > 1) return null; return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }
    // the course point under a screen position: march along the ray until it goes under the ground
    function pick(sx, sy) {
      if (!S) return null;
      const ndc = new THREE.Vector2((sx / W) * 2 - 1, -(sy / H) * 2 + 1), rc = new THREE.Raycaster(); rc.setFromCamera(ndc, camera);
      const o = rc.ray.origin, d = rc.ray.direction, T = S.T;
      let prev = 0;
      for (let s = 0.5; s < 900; s += s < 60 ? 0.5 : 2) {
        const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s;
        if (y <= T.heightAt(x, -z)) { let a = prev, b = s; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (o.y + d.y * m <= T.heightAt(o.x + d.x * m, -(o.z + d.z * m))) b = m; else a = m; } return [o.x + d.x * b, -(o.z + d.z * b)]; }
        prev = s;
      }
      return null;
    }
    // test hook: draw a frame and count the distinct colours in it (the drawing buffer is only readable right after a render)
    function colours() {
      if (!S) return 0;
      renderer.render(S.scene, camera);
      const gl = renderer.getContext(), w = gl.drawingBufferWidth, hh = gl.drawingBufferHeight, px = new Uint8Array(w * hh * 4);
      gl.readPixels(0, 0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const set = new Set(); for (let i = 0; i < px.length; i += 4 * 97) set.add((px[i] >> 4) * 256 + (px[i + 1] >> 4) * 16 + (px[i + 2] >> 4));
      return set.size;
    }
    // test hook: where the ball and a course point land on screen
    function screenOf(v3) { const v = v3.clone().project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H, v.z]; }
    function setLow(v) { if (low === !!v) return false; low = !!v; quality(); if (S) setHole(S.h); return true; }
    function dispose() { disposeScene(); for (const t of emojiTex.values()) t.dispose(); renderer.dispose(); el.remove(); }
    return { el, colours, ballOnScreen: () => (S ? screenOf(S.ball.m.position) : null), setHole, render, resize, pick, project, viewRot, drawMini, miniOf: (p) => (S && S.mini ? S.mini.toMini(p) : null), miniBase: () => (S && S.mini ? S.mini.base : null), miniFromXY: (x, y) => (S && S.mini ? S.mini.fromMini(x, y) : null), setLow, isLow: () => low, dispose, heightAt: (x, y) => (S ? S.T.heightAt(x, y) : 0) };
  }
  window.Golf3D = { create, terrain };
})();
