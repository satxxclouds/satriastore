// Pembuatan 3 map (hutan, kota, dasar laut). Semua tekstur dibuat lewat kode.
window.World = (() => {
  const T = THREE;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.random() * a.length | 0];
  const uTime = { value: 0 };

  // ---------- tekstur ----------
  function canvas(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h); return c;
  }
  function tex(c, repeat) {
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat); }
    return t;
  }
  function speckle(g, w, h, colors, n, min, max, alpha = 1) {
    g.globalAlpha = alpha;
    for (let i = 0; i < n; i++) {
      g.fillStyle = pick(colors); g.beginPath();
      g.ellipse(Math.random() * w, Math.random() * h, rnd(min, max), rnd(min, max) * .6, rnd(0, 3.14), 0, 6.3); g.fill();
    }
    g.globalAlpha = 1;
  }
  const cache = {};
  const texture = (key, make) => cache[key] || (cache[key] = make());
  const barkTex = () => texture('bark', () => tex(canvas(128, 128, (g, w, h) => {
    g.fillStyle = '#6b4a30'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = pick(['#4a3020', '#83603f', '#3a2517', '#73533a']); g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 4), rnd(8, 30)); }
  })));
  const leafTex = () => texture('leaf', () => tex(canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#a9bd8a'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#e4f5b4', '#8fb060', '#c6de92', '#62803f', '#f4ffd0'], 1100, 3, 9);
  }), 2));
  const rockTex = () => texture('rock', () => tex(canvas(128, 128, (g, w, h) => {
    g.fillStyle = '#9a9a92'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#6f7068', '#b8b7ad', '#85867c', '#c9c5b5', '#5d6650'], 700, 1, 6);
  })));
  const woodTex = () => texture('wood', () => tex(canvas(128, 128, (g, w, h) => {
    g.fillStyle = '#a9763f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { g.fillStyle = pick(['#8a5c2c', '#bd8a4e', '#96672f']); g.fillRect(rnd(-20, w), rnd(0, h), rnd(15, 60), rnd(1, 2)); }
    g.strokeStyle = '#5c3a17'; g.lineWidth = 10; g.strokeRect(4, 4, w - 8, h - 8);
    g.lineWidth = 7; g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.stroke();
  })));
  const grassBladeTex = () => texture('blade', () => tex(canvas(128, 128, (g, w, h) => {
    for (let i = 0; i < 34; i++) {
      const x = rnd(20, 108); g.fillStyle = pick(['#5f8f30', '#7fae3e', '#4d7a28', '#9cc250']);
      g.beginPath(); g.moveTo(x - 4, h); g.quadraticCurveTo(x, h * .5, x + rnd(-22, 22), rnd(6, 60)); g.lineTo(x + 4, h); g.fill();
    }
  })));
  const glowTex = () => texture('glow', () => tex(canvas(64, 64, g => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  })));

  // ---------- material & geometri ----------
  const std = (o) => new T.MeshStandardMaterial(Object.assign({ roughness: .9, metalness: 0 }, o));
  // Goyangan angin / arus laut di GPU (sangat ringan)
  function sway(mat, amount, speed) {
    mat.onBeforeCompile = s => {
      s.uniforms.uTime = uTime;
      s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
        float ph = 0.0;
        #ifdef USE_INSTANCING
          ph = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .5;
        #endif
        transformed.x += sin(uTime * ${speed.toFixed(2)} + ph + position.y) * ${amount.toFixed(2)} * position.y;`);
    };
    mat.customProgramCacheKey = () => 'sway' + amount + speed;
    return mat;
  }
  function merge(parts) { // gabungkan beberapa geometri jadi satu (1 draw call)
    const pos = [], nor = [], uv = [];
    for (const p of parts) {
      const g = p.index ? p.toNonIndexed() : p;
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    return out;
  }
  function lumpy(geo, amt) {
    const p = geo.attributes.position, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 1 + Math.sin(v.x * 7.1 + v.y * 3.3) * Math.cos(v.z * 6.2 - v.y * 4.7) * amt;
      p.setXYZ(i, v.x * k, v.y * k, v.z * k);
    }
    geo.computeVertexNormals(); return geo;
  }
  const at = (g, x, y, z) => { g.translate(x, y, z); return g; };
  const blob = (r, x, y, z) => at(lumpy(new T.IcosahedronGeometry(r, 2), .16), x, y, z);

  function instanced(scene, geo, mat, list, shadow = true) {
    if (!list.length) return;
    const m = new T.InstancedMesh(geo, mat, list.length), o = new T.Object3D(), col = new T.Color();
    list.forEach((it, i) => {
      o.position.set(it.x, it.y || 0, it.z); o.rotation.set(it.rx || 0, it.ry ?? rnd(0, 6.3), it.rz || 0);
      o.scale.set(it.sx || it.s || 1, it.sy || it.s || 1, it.sz || it.s || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      if (it.c !== undefined) m.setColorAt(i, col.set(it.c));
    });
    m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m;
  }
  function mesh(geo, mat, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
  }
  function points(scene, n, half, y0, y1, color, size, additive = true) {
    const g = new T.BufferGeometry(), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([rnd(-half, half), rnd(y0, y1), rnd(-half, half)], i * 3);
    g.setAttribute('position', new T.BufferAttribute(a, 3));
    const p = new T.Points(g, new T.PointsMaterial({ map: glowTex(), color, size, transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending }));
    p.frustumCulled = false; scene.add(p); return p;
  }

  // ---------- kerangka level ----------
  function base(level, theme) {
    const size = Math.min(56 + level * 4, 96), half = size / 2;
    return {
      theme, size, half, scene: new T.Scene(),
      colliders: [],       // {x,z,r} lingkaran atau {x,z,hw,hd} kotak
      zones: [],           // medan khusus: lava, es, pasir hisap
      focus: { x: 0, z: 0 },
      zoneAt(x, z) { const h = this.zones.find(o => (x - o.x) ** 2 + (z - o.z) ** 2 < o.r * o.r); return h && h.type; },
      breakables: [],      // benda yang bisa ditebas (tempat koin bersembunyi)
      hideSpots: [],       // titik tersembunyi di balik benda besar
      updaters: [],
      solidAt(x, z, r) {
        if (Math.abs(x) > half - 1 || Math.abs(z) > half - 1) return true;
        for (const c of this.colliders) {
          if (c.r !== undefined) { if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + r) ** 2) return true; }
          else if (Math.abs(x - c.x) < c.hw + r && Math.abs(z - c.z) < c.hd + r) return true;
        }
        return false;
      },
      // Titik yang bisa dicapai pemain dari awal (benda yang bisa ditebas dianggap bisa dilewati)
      computeReach() {
        const cell = .5, n = Math.ceil(size / cell), seen = new Uint8Array(n * n), soft = new Set(this.breakables.map(b => b.col));
        const hard = this.colliders.filter(c => !soft.has(c)), all = this.colliders;
        this.colliders = hard;
        const id = v => Math.min(n - 1, Math.max(0, Math.floor((v + half) / cell)));
        const stack = [[id(0), id(0)]]; seen[id(0) * n + id(0)] = 1;
        while (stack.length) {
          const [i, j] = stack.pop();
          for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
            if (a < 0 || b < 0 || a >= n || b >= n || seen[a * n + b]) continue;
            if (this.solidAt((a + .5) * cell - half, (b + .5) * cell - half, .44)) continue;
            seen[a * n + b] = 1; stack.push([a, b]);
          }
        }
        this.colliders = all;
        this.reachable = (x, z) => !!seen[id(x) * n + id(z)];
      },
      reachable: () => true,
      freeSpot(r = .8, margin = 3, avoid = 7) {
        for (let i = 0; i < 400; i++) {
          const x = rnd(-half + margin, half - margin), z = rnd(-half + margin, half - margin);
          if (Math.hypot(x, z) > avoid && !this.zones.some(o => Math.hypot(o.x - x, o.z - z) < o.r + r) && !this.solidAt(x, z, r) && this.reachable(x, z) && !this.breakables.some(b => Math.hypot(b.x - x, b.z - z) < b.r + r)) return { x, z };
        }
        return { x: rnd(-4, 4), z: rnd(-4, 4) };
      },
    };
  }
  function lights(w, sky, ground, hemi, sunColor, sunInt, quality) {
    w.scene.add(new T.HemisphereLight(sky, ground, hemi));
    const sun = new T.DirectionalLight(sunColor, sunInt);
    sun.position.set(12, 22, 9); sun.castShadow = true;
    sun.shadow.mapSize.setScalar(quality ? 2048 : 1024);
    Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 70 });
    sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
    w.scene.add(sun, sun.target); w.sun = sun;
  }
  function ground(w, c) {
    const g = mesh(new T.PlaneGeometry(w.size, w.size), std({ map: tex(c), roughness: 1 }));
    g.rotation.x = -Math.PI / 2; g.castShadow = false; w.scene.add(g); w.groundCanvas = c;
  }
  function outer(w, color) {
    const g = new T.Mesh(new T.PlaneGeometry(w.size * 4, w.size * 4), std({ color }));
    g.rotation.x = -Math.PI / 2; g.position.y = -.05; w.scene.add(g);
  }

  function addBreakable(w, kind, x, z) {
    const g = new T.Group(); g.position.set(x, 0, z);
    let r = .75, solid = false, debris = 0x88aa44;
    if (kind === 'bush') {
      const m = texture('bushM', () => std({ map: leafTex(), color: 0x6f9c38 }));
      g.add(mesh(texture('bushG', () => merge([blob(.55, 0, .42, 0), blob(.42, .45, .3, .12), blob(.4, -.42, .3, -.05), blob(.38, 0, .28, .4)])), m));
    } else if (kind === 'crate') {
      g.add(mesh(new T.BoxGeometry(1, 1, 1), texture('crateM', () => std({ map: woodTex() })), 0, .5, 0));
      g.rotation.y = rnd(-.4, .4); solid = true; debris = 0xb98548; r = .65;
    } else if (kind === 'barrel') {
      g.add(mesh(new T.CylinderGeometry(.45, .45, 1.1, 14), texture('barrelM', () => std({ map: woodTex(), color: 0xc09070 })), 0, .55, 0));
      for (const y of [.25, .85]) g.add(mesh(new T.TorusGeometry(.46, .045, 6, 18).rotateX(Math.PI / 2), texture('hoopM', () => std({ color: 0x3b3b40, metalness: .7, roughness: .4 })), 0, y, 0));
      solid = true; debris = 0x8a5a34; r = .6;
    } else if (kind === 'trash') {
      const m = texture('trashM', () => std({ color: 0x3f6b52, metalness: .5, roughness: .45 }));
      g.add(mesh(new T.CylinderGeometry(.48, .4, 1, 12), m, 0, .5, 0), mesh(new T.CylinderGeometry(.54, .54, .12, 12), m, 0, 1.05, 0));
      solid = true; debris = 0x6b9a80; r = .6;
    } else if (kind === 'rock') {
      const m = mesh(texture('brockG', () => lumpy(new T.DodecahedronGeometry(.62, 1), .2)), texture('brockM', () => std({ map: rockTex() })), 0, .32, 0);
      m.scale.y = .72; m.rotation.y = rnd(0, 6); g.add(m); solid = true; debris = 0x999990; r = .65;
    } else if (kind === 'pot') {
      const m = texture('potM', () => std({ color: 0xb9622f, roughness: .7 }));
      g.add(mesh(texture('potG', () => new T.LatheGeometry([[0, 0], [.3, 0], [.52, .35], [.46, .7], [.22, .9], [.3, 1.05]].map(p => new T.Vector2(...p)), 14)), m, 0, 0, 0));
      m.side = T.DoubleSide; solid = true; debris = 0xc9713b; r = .6;
    } else if (kind === 'cactus') {
      const m = texture('cacM', () => std({ color: 0x4f8a3c, roughness: .75, flatShading: true }));
      g.add(mesh(texture('cacG', () => merge([at(new T.CapsuleGeometry(.24, .9, 4, 9), 0, .68, 0), at(new T.CapsuleGeometry(.13, .35, 3, 8), .38, .85, 0), at(new T.CapsuleGeometry(.13, .28, 3, 8), -.36, .65, 0),
        at(new T.CylinderGeometry(.1, .1, .3, 8).rotateZ(Math.PI / 2), .22, .64, 0), at(new T.CylinderGeometry(.1, .1, .3, 8).rotateZ(Math.PI / 2), -.2, .46, 0)])), m));
      solid = true; debris = 0x5fa048; r = .6;
    } else if (kind === 'snowman') {
      const m = texture('snowM', () => std({ color: 0xf4f9ff, roughness: .8 }));
      g.add(mesh(new T.SphereGeometry(.48, 16, 12), m, 0, .42, 0), mesh(new T.SphereGeometry(.32, 14, 10), m, 0, 1.08, 0),
        mesh(new T.ConeGeometry(.07, .35, 8).rotateX(Math.PI / 2), texture('noseM', () => std({ color: 0xff8a1f })), 0, 1.08, .42));
      for (const x of [-.11, .11]) g.add(mesh(new T.SphereGeometry(.045, 6, 6), texture('coalM', () => std({ color: 0x111118 })), x, 1.18, .28));
      solid = true; debris = 0xffffff; r = .6;
    } else if (kind === 'iceblock' || kind === 'crystal') {
      const ice = kind === 'iceblock';
      const m = texture(kind + 'M', () => std(ice ? { color: 0x9fdcff, roughness: .08, metalness: .3, transparent: true, opacity: .8, flatShading: true } : { color: 0xb03cff, emissive: 0x4a0a80, roughness: .15, metalness: .4, flatShading: true }));
      g.add(mesh(texture(kind + 'G', () => merge([[0, 0, .34, 1.3, 0], [.34, .1, .22, .85, -.35], [-.3, -.08, .24, .95, .3]].map(([x, z, rr, hh, tilt]) =>
        at(new T.ConeGeometry(rr, hh, 6).rotateZ(tilt), x, hh / 2 - .03, z)))), m));
      solid = true; debris = ice ? 0xbfe8ff : 0xc46cff; r = .65;
    } else if (kind === 'clam') {
      const m = texture('clamM', () => std({ color: 0xd9b6c9, roughness: .45, metalness: .15, side: T.DoubleSide }));
      const half = texture('clamG', () => new T.SphereGeometry(.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2));
      const top = mesh(half, m, 0, .22, 0), bot = mesh(half, m, 0, .22, 0);
      top.scale.y = .5; bot.scale.y = -.35; top.rotation.x = -.18; g.add(top, bot); debris = 0xf0cfe0;
    }
    w.scene.add(g);
    const b = { kind, x, z, r, mesh: g, debris, coin: false, dead: false };
    if (solid) { b.col = { x, z, r: r * .85 }; w.colliders.push(b.col); }
    w.breakables.push(b); return b;
  }
  function scatterBreakables(w, kinds, count) {
    for (let i = 0; i < count; i++) { const p = w.freeSpot(1.1, 3, 4); addBreakable(w, pick(kinds), p.x, p.z); }
  }

  // ========== MAP 1: HUTAN ==========
  function forest(level, q) {
    const w = base(level, 0), h = w.half, S = w.size;
    w.scene.background = new T.Color(0x8fb7a5); w.scene.fog = new T.Fog(0x8fb7a5, 30, 62);
    lights(w, 0xd8ecff, 0x3d4a22, 1.5, 0xffe6b8, 2.6, q);
    const paths = canvas(1024, 1024, (g, cw) => {
      g.fillStyle = '#4f7a2c'; g.fillRect(0, 0, cw, cw);
      speckle(g, cw, cw, ['#3f6a22', '#5b8532', '#557f2c', '#6c9138'], 5200, 3, 18, .35);
      g.lineCap = 'round';
      for (let p = 0; p < 4; p++) {
        const pts = [[rnd(0, cw), 0], [rnd(200, 800), rnd(200, 800)], [rnd(200, 800), rnd(200, 800)], [rnd(0, cw), cw]];
        if (p % 2) pts.forEach(a => a.reverse());
        for (const [lw, col, al] of [[62, '#7d7038', .45], [42, '#8d6e45', .85], [22, '#a3855a', .7]]) {
          g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(...pts[0]); g.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]); g.stroke();
        }
        g.globalAlpha = 1;
      }
      speckle(g, cw, cw, ['#2f5519', '#8fb548', '#6a5030', '#b59a68', '#a4c456'], 14000, .8, 2.6, .65);
    });
    ground(w, paths); outer(w, 0x2f4d1f);

    // kolam
    for (let i = 0; i < 2; i++) {
      const p = w.freeSpot(5, 6, 10), r = rnd(2.6, 3.6);
      const water = mesh(new T.CircleGeometry(r, 32).rotateX(-Math.PI / 2), std({ color: 0x1f6f78, roughness: .08, metalness: .6, transparent: true, opacity: .88 }), p.x, .06, p.z);
      water.castShadow = false; w.scene.add(water); w.colliders.push({ x: p.x, z: p.z, r: r - .2 });
      w.updaters.push(t => { water.position.y = .06 + Math.sin(t * 1.3) * .015; });
      const rim = []; for (let a = 0; a < 6.28; a += .28) rim.push({ x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, y: .05, s: rnd(.25, .5), sy: .22 });
      instanced(w.scene, new T.DodecahedronGeometry(1, 0), std({ map: rockTex() }), rim);
    }
    // pohon
    const trunks = [], crowns = [], pines = [], ptr = [];
    const nTree = Math.round(S * S / 62);
    for (let i = 0; i < nTree; i++) {
      const p = w.freeSpot(1.7, 1.5, 5), s = rnd(.85, 1.3);
      if (Math.random() < .6) { trunks.push({ ...p, s }); crowns.push({ ...p, s, c: pick([0x6e9f34, 0x548a2c, 0x8aae38, 0x3f7a35]) }); }
      else { ptr.push({ ...p, s }); pines.push({ ...p, s, c: pick([0x2f6a3a, 0x3d7a42, 0x27563a]) }); }
      w.colliders.push({ x: p.x, z: p.z, r: .5 * s });
      w.hideSpots.push({ x: p.x + rnd(-.4, .4), z: p.z - 1.3 * s });
    }
    for (let v = -h; v <= h; v += 2.3) for (const [x, z] of [[v, -h], [v, h], [-h, v], [h, v]]) {
      const p = { x: x + rnd(-.6, .6), z: z + rnd(-.6, .6) }, s = rnd(1.1, 1.6);
      ptr.push({ ...p, s }); pines.push({ ...p, s, c: pick([0x24503a, 0x2c5c34]) });
    }
    const bark = std({ map: barkTex() });
    const trunkG = merge([at(new T.CylinderGeometry(.22, .4, 2.6, 9), 0, 1.3, 0), at(new T.CylinderGeometry(.08, .13, 1.1, 6).rotateZ(.8), -.45, 1.9, 0), at(new T.CylinderGeometry(.14, .55, .35, 7), 0, .17, 0)]);
    instanced(w.scene, trunkG, bark, trunks); instanced(w.scene, trunkG, bark, ptr);
    instanced(w.scene, merge([blob(1.25, 0, 3.3, 0), blob(.85, .95, 2.85, .2), blob(.85, -.9, 2.9, -.2), blob(.8, .1, 2.8, .9), blob(.75, 0, 4.15, -.15)]), sway(std({ map: leafTex() }), .012, 1.3), crowns);
    instanced(w.scene, merge([at(new T.ConeGeometry(1.45, 1.8, 11), 0, 2.2, 0), at(new T.ConeGeometry(1.15, 1.6, 11), 0, 3.1, 0), at(new T.ConeGeometry(.8, 1.4, 11), 0, 3.95, 0)]), sway(std({ map: leafTex() }), .01, 1.1), pines);
    // rumput, bunga, jamur, batu, kayu tumbang
    const tufts = [], flowers = [], shrooms = [], stems = [];
    for (let i = 0; i < S * S * (q ? .55 : .25); i++) tufts.push({ x: rnd(-h, h), z: rnd(-h, h), s: rnd(.6, 1.2) });
    for (let i = 0; i < S * 5; i++) flowers.push({ x: rnd(-h, h), z: rnd(-h, h), y: .18, s: rnd(.7, 1.3), c: pick([0xffffff, 0xffd84a, 0xff7aa8, 0x9db4ff]) });
    for (let i = 0; i < 50; i++) { const p = w.freeSpot(.4, 3, 3), s = rnd(.7, 1.4); shrooms.push({ ...p, y: .24 * s, s }); stems.push({ ...p, y: .12 * s, s }); }
    const blade = merge([at(new T.PlaneGeometry(.8, .7), 0, .33, 0), at(new T.PlaneGeometry(.8, .7).rotateY(Math.PI / 2), 0, .33, 0)]);
    instanced(w.scene, blade, sway(std({ map: grassBladeTex(), alphaTest: .45, side: T.DoubleSide }), .14, 2), tufts, false);
    instanced(w.scene, new T.IcosahedronGeometry(.08, 0), std({ roughness: .6 }), flowers, false);
    instanced(w.scene, new T.SphereGeometry(.2, 10, 6, 0, 6.3, 0, 1.6), std({ color: 0xc0392b }), shrooms);
    instanced(w.scene, new T.CylinderGeometry(.06, .08, .26, 6), std({ color: 0xeadfc8 }), stems, false);
    for (let i = 0; i < S / 6; i++) {
      const p = w.freeSpot(2, 4, 7), s = rnd(1, 1.7);
      const rock = mesh(lumpy(new T.DodecahedronGeometry(1, 1), .2), std({ map: rockTex() }), p.x, .5 * s, p.z); rock.scale.set(s, s * .95, s * .8);
      w.scene.add(rock); w.colliders.push({ x: p.x, z: p.z, r: s * .9 }); w.hideSpots.push({ x: p.x, z: p.z - s * 1.35 });
    }
    for (let i = 0; i < 6; i++) {
      const p = w.freeSpot(2, 4, 7);
      w.scene.add(mesh(new T.CylinderGeometry(.4, .45, 3.2, 10).rotateZ(Math.PI / 2), bark, p.x, .4, p.z));
      w.colliders.push({ x: p.x, z: p.z, hw: 1.6, hd: .4 }); w.hideSpots.push({ x: p.x + rnd(-1, 1), z: p.z - 1 });
    }
    scatterBreakables(w, ['bush', 'bush', 'bush', 'crate', 'rock'], 34 + level * 6);
    const fly = points(w.scene, 130, h, .5, 3.5, 0xffee88, .28);
    w.updaters.push(t => { fly.position.set(Math.sin(t * .4) * 1.2, Math.sin(t * .9) * .35, Math.cos(t * .3) * 1.2); });
    w.mapColor = { block: '#1d3a14' };
    return w;
  }

  // ========== MAP 2: KOTA ==========
  function city(level, q) {
    const w = base(level, 1), h = w.half, S = w.size;
    w.scene.background = new T.Color(0x8a7f9c); w.scene.fog = new T.Fog(0x8a7f9c, 32, 68);
    lights(w, 0xc6d0ff, 0x4a3a34, 1.45, 0xffc58a, 2.7, q);
    const n = 3 + (level > 4 ? 1 : 0), cell = S / n;
    const roadAt = []; for (let i = 0; i <= n; i++) roadAt.push(-h + i * cell);
    const k = 1024 / S, px = v => (v + h) * k;
    ground(w, canvas(1024, 1024, (g, cw) => {
      g.fillStyle = '#8d8a85'; g.fillRect(0, 0, cw, cw);
      g.strokeStyle = '#6f6c68'; g.lineWidth = 1;
      for (let i = 0; i < cw; i += k * 1.2) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, cw); g.moveTo(0, i); g.lineTo(cw, i); g.stroke(); }
      for (const r of roadAt) { g.fillStyle = '#c9c4ba'; g.fillRect(px(r - 3.3), 0, 6.6 * k, cw); g.fillRect(0, px(r - 3.3), cw, 6.6 * k); }
      for (const r of roadAt) { g.fillStyle = '#34363c'; g.fillRect(px(r - 3), 0, 6 * k, cw); g.fillRect(0, px(r - 3), cw, 6 * k); }
      speckle(g, cw, cw, ['#000', '#fff', '#555'], 9000, .6, 2.2, .16);
      g.strokeStyle = '#e8c34a'; g.lineWidth = 3; g.setLineDash([k, k]);
      for (const r of roadAt) { g.beginPath(); g.moveTo(px(r), 0); g.lineTo(px(r), cw); g.moveTo(0, px(r)); g.lineTo(cw, px(r)); g.stroke(); }
      g.setLineDash([]); g.fillStyle = '#e9e7df';
      for (const a of roadAt) for (const b of roadAt) for (let i = -2.5; i < 2.6; i += .9) {
        g.fillRect(px(a + i), px(b + 3.6), .45 * k, 1.5 * k); g.fillRect(px(b + 3.6), px(a + i), 1.5 * k, .45 * k);
      }
    })); outer(w, 0x3a3a42);

    const facade = (wall) => {
      const lit = [];
      const c = canvas(128, 128, g => {
        g.fillStyle = wall; g.fillRect(0, 0, 128, 128);
        speckle(g, 128, 128, ['#000', '#fff'], 500, .5, 1.6, .14);
        for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
          const on = Math.random() < .3; if (on) lit.push([x, y]);
          g.fillStyle = '#2a2d36'; g.fillRect(x * 42 + 8, y * 42 + 7, 28, 30);
          g.fillStyle = on ? '#ffd98a' : '#5d7896'; g.fillRect(x * 42 + 11, y * 42 + 10, 22, 24);
          g.fillStyle = '#2a2d36'; g.fillRect(x * 42 + 21, y * 42 + 10, 2, 24);
        }
      });
      const e = canvas(128, 128, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#c89040'; lit.forEach(([x, y]) => g.fillRect(x * 42 + 11, y * 42 + 10, 22, 24)); });
      return std({ map: tex(c), emissiveMap: tex(e), emissive: 0xffffff, emissiveIntensity: .7, roughness: .75 });
    };
    const mats = ['#a4533f', '#b8a98c', '#6d7f96', '#d1c4aa', '#7b5a6e', '#5f8078'].map(facade);
    const roof = std({ color: 0x4b4a52 }), metal = std({ color: 0xaab0b8, metalness: .6, roughness: .4 });
    const awnings = [0xc0392b, 0x2e86c1, 0x27ae60, 0xd68910].map(c => std({ color: c }));
    const box = (bw, bh, bd) => {
      const g = new T.BoxGeometry(bw, bh, bd), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) { const f = i / 4 | 0; uv.setXY(i, uv.getX(i) * ((f < 2 ? bd : bw) / 4), uv.getY(i) * (bh / 4)); }
      return g;
    };
    mats.forEach(m => { for (const t of [m.map, m.emissiveMap]) t.wrapS = t.wrapT = T.RepeatWrapping; });
    const trees = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const cx = -h + (i + .5) * cell, cz = -h + (j + .5) * cell, inner = cell - 9;
      const isStart = Math.abs(cx) < cell * .6 && Math.abs(cz) < cell * .6;
      if (isStart || (i + j) % 4 === 3) { // taman / plaza
        for (let t = 0; t < 7; t++) {
          const x = cx + rnd(-inner / 2, inner / 2), z = cz + rnd(-inner / 2, inner / 2);
          if (Math.hypot(x, z) < 4 || w.solidAt(x, z, 1)) continue;
          trees.push({ x, z, s: rnd(.8, 1.05) }); w.colliders.push({ x, z, r: .4 }); w.hideSpots.push({ x, z: z - 1.2 });
        }
        continue;
      }
      // 4 gedung per blok dengan gang sempit di antaranya
      const gap = 1.9, bw = (inner - gap) / 2;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = cx + sx * (gap + bw) / 2, z = cz + sz * (gap + bw) / 2, bh = rnd(2.8, sz > 0 ? 4.2 : 6.5);
        const m = pick(mats);
        w.scene.add(mesh(box(bw, bh, bw), [m, m, roof, roof, m, m], x, bh / 2, z));
        w.scene.add(mesh(new T.BoxGeometry(bw + .25, .25, bw + .25), roof, x, bh + .05, z));
        w.scene.add(mesh(new T.BoxGeometry(1.1, .6, .9), metal, x + rnd(-1, 1) * bw / 4, bh + .45, z + rnd(-1, 1) * bw / 4));
        w.scene.add(mesh(new T.BoxGeometry(bw * .7, .12, .8), pick(awnings), x, 2, z + bw / 2 + .35));
        w.colliders.push({ x, z, hw: bw / 2, hd: bw / 2 });
        w.hideSpots.push({ x: x + rnd(-bw / 3, bw / 3), z: z - bw / 2 - .7 });
      }
      w.hideSpots.push({ x: cx, z: cz });
    }
    const trunkG = at(new T.CylinderGeometry(.14, .2, 1.8, 8), 0, .9, 0);
    instanced(w.scene, trunkG, std({ map: barkTex() }), trees);
    instanced(w.scene, merge([blob(.85, 0, 2.3, 0), blob(.6, .5, 2.05, .2), blob(.6, -.45, 2.15, -.2)]), sway(std({ map: leafTex(), color: 0x5f9440 }), .012, 1.3), trees);
    // lampu jalan
    const poles = [], bulbs = [];
    for (const r of roadAt) for (let z = -h + 5; z < h - 3; z += 9) {
      const x = r + 3.6; if (x > h - 1 || roadAt.some(a => Math.abs(a - z) < 4)) continue;
      poles.push({ x, z, ry: 0 }); bulbs.push({ x: x - .5, z, y: 3.3, ry: 0 }); w.colliders.push({ x, z, r: .15 });
    }
    instanced(w.scene, merge([at(new T.CylinderGeometry(.07, .12, 3.5, 8), 0, 1.75, 0), at(new T.BoxGeometry(.65, .08, .08), -.28, 3.5, 0)]), std({ color: 0x25272e, metalness: .7, roughness: .4 }), poles);
    instanced(w.scene, new T.SphereGeometry(.2, 10, 8), new T.MeshBasicMaterial({ color: 0xffe2a0 }), bulbs, false);
    // mobil parkir & bergerak
    const glass = std({ color: 0x1c2733, metalness: .8, roughness: .12 }), tire = std({ color: 0x111111 });
    const wheelG = new T.CylinderGeometry(.34, .34, .25, 12).rotateX(Math.PI / 2);
    const car = () => {
      const g = new T.Group(), paint = std({ color: pick([0xc0392b, 0x1f618d, 0xecf0f1, 0xf1c40f, 0x2d2d34, 0x117a65]), metalness: .55, roughness: .28 });
      g.add(mesh(new T.BoxGeometry(2.6, .55, 1.3), paint, 0, .6, 0), mesh(new T.BoxGeometry(1.4, .5, 1.2), glass, -.15, 1.12, 0), mesh(new T.BoxGeometry(1.1, .08, 1.22), paint, -.15, 1.4, 0));
      for (const x of [-.85, .85]) for (const z of [-.66, .66]) g.add(mesh(wheelG, tire, x, .34, z));
      const lamp = new T.MeshBasicMaterial({ color: 0xfff2c0 });
      for (const z of [-.4, .4]) g.add(mesh(new T.BoxGeometry(.06, .14, .26), lamp, 1.32, .65, z));
      return g;
    };
    for (let i = 0; i < 9; i++) {
      for (let t = 0; t < 30; t++) {
        const r = pick(roadAt), z = rnd(-h + 4, h - 4), x = r + pick([-2, 2]);
        if (Math.abs(x) > h - 2 || Math.hypot(x, z) < 6 || w.solidAt(x, z, 1.5) || roadAt.some(a => Math.abs(a - z) < 4.5)) continue;
        const c = car(); c.position.set(x, 0, z); c.rotation.y = Math.PI / 2; w.scene.add(c);
        w.colliders.push({ x, z, hw: .66, hd: 1.3 }); w.hideSpots.push({ x: x + (x < r ? -1.2 : 1.2), z }); break;
      }
    }
    w.cars = [];
    const moving = level < 3 ? 1 : Math.min(level - 1, 6);
    for (let i = 0; i < moving; i++) {
      const r = roadAt[1 + i % (n - 1)], dir = i % 2 ? 1 : -1, c = car(), speed = 5 + level * .35;
      c.rotation.y = dir > 0 ? 0 : Math.PI; c.position.set(rnd(-h, h), 0, r + dir * 1.4); w.scene.add(c); w.cars.push(c);
      w.updaters.push((t, dt) => { c.position.x += dir * speed * dt; if (c.position.x * dir > h + 8) c.position.x = -dir * (h + 8); });
    }
    // pagar batas
    const fence = std({ color: 0x55565f });
    for (const s of [-1, 1]) w.scene.add(mesh(new T.BoxGeometry(S, 1.2, .6), fence, 0, .6, s * h), mesh(new T.BoxGeometry(.6, 1.2, S), fence, s * h, .6, 0));
    scatterBreakables(w, ['crate', 'barrel', 'trash', 'trash', 'bush'], 34 + level * 6);
    w.mapColor = { block: '#23242c' };
    return w;
  }

  // ========== MAP 3: DASAR LAUT ==========
  function sea(level, q) {
    const w = base(level, 2), h = w.half, S = w.size;
    w.scene.background = new T.Color(0x0b4668); w.scene.fog = new T.Fog(0x0b4668, 24, 52);
    lights(w, 0x8fe4ff, 0x14364a, 1.7, 0xbfefff, 2.1, q);
    ground(w, canvas(1024, 1024, (g, cw) => {
      g.fillStyle = '#a8966e'; g.fillRect(0, 0, cw, cw);
      speckle(g, cw, cw, ['#98895f', '#c9bb92', '#7f8a6a', '#a89870'], 1800, 8, 40, .4);
      for (let y = 0; y < cw; y += 17) {
        g.strokeStyle = 'rgba(90,75,50,.22)'; g.lineWidth = 5; g.beginPath();
        for (let x = 0; x <= cw; x += 16) g.lineTo(x, y + Math.sin(x * .03 + y) * 6 + Math.sin(x * .011 + y * .4) * 9);
        g.stroke();
      }
      speckle(g, cw, cw, ['#efe3c2', '#6e6248', '#fff', '#d8a890'], 8000, .8, 3, .7);
    })); outer(w, 0x6b6a58);
    // caustic: pola cahaya air yang bergerak
    const caus = tex(canvas(256, 256, g => {
      g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
      const img = g.getImageData(0, 0, 256, 256), d = img.data, f = Math.PI * 2 / 256;
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        const a = Math.sin(3 * f * x + 2 * Math.sin(2 * f * y)), b = Math.sin(3 * f * y + 2 * Math.sin(3 * f * x)), c = Math.sin(2 * f * (x + y) + Math.sin(4 * f * x));
        const v = Math.pow(1 - Math.abs(a + b + c) / 3, 7) * 255, i = (y * 256 + x) * 4;
        d[i] = v * .5; d[i + 1] = v * .9; d[i + 2] = v;
      }
      g.putImageData(img, 0, 0);
    }), S / 11);
    const light = new T.Mesh(new T.PlaneGeometry(S, S).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: caus, transparent: true, opacity: .11, blending: T.AdditiveBlending, depthWrite: false }));
    light.position.y = .04; w.scene.add(light);
    w.updaters.push(t => caus.offset.set(t * .025, Math.sin(t * .3) * .08));

    const corals = [], brains = [], kelp = [], tubes = [], rocks = [];
    const nObs = Math.round(S * S / 110);
    for (let i = 0; i < nObs; i++) {
      const p = w.freeSpot(1.8, 2, 5), s = rnd(.9, 1.8);
      rocks.push({ ...p, y: .5 * s, sx: s, sy: s * rnd(.8, 1.6), sz: s * .85, ry: rnd(-.5, .5) });
      w.colliders.push({ x: p.x, z: p.z, r: s * .9 }); w.hideSpots.push({ x: p.x, z: p.z - s * 1.3 });
    }
    for (let v = -h; v <= h; v += 2.4) for (const [x, z] of [[v, -h], [v, h], [-h, v], [h, v]]) rocks.push({ x: x + rnd(-.5, .5), z: z + rnd(-.5, .5), y: .7, s: rnd(1.3, 2.1) });
    instanced(w.scene, lumpy(new T.DodecahedronGeometry(1, 1), .22), std({ map: rockTex(), color: 0x8aa0a0 }), rocks);
    for (let i = 0; i < S * 2.2; i++) {
      const p = w.freeSpot(.6, 2, 3);
      corals.push({ ...p, s: rnd(.5, 1.3), c: pick([0xff5d73, 0xff9f43, 0xb56cff, 0xffd166, 0x2ee6c5, 0xff77c8]) });
    }
    for (let i = 0; i < S; i++) { const p = w.freeSpot(.6, 2, 3); brains.push({ ...p, y: .15, s: rnd(.3, .75), c: pick([0x9fbf5a, 0xd98a6a, 0x7a9fd1, 0xc9b25a]) }); }
    for (let i = 0; i < S * .5; i++) { const p = w.freeSpot(.6, 2, 4); tubes.push({ ...p, s: rnd(.6, 1.3), c: pick([0xe84393, 0x6c5ce7, 0xfdcb6e]) }); }
    for (let i = 0; i < S / 2.2; i++) {
      const p = w.freeSpot(.8, 2, 5);
      for (let k = 0; k < 7; k++) kelp.push({ x: p.x + rnd(-.9, .9), z: p.z + rnd(-.9, .9), s: rnd(.6, 1.25), c: pick([0x3f8f45, 0x63a83a, 0x2f7f5a]) });
      w.hideSpots.push({ x: p.x, z: p.z - .2 });
    }
    const branch = (x, y, z, len, rz, rx) => at(new T.CylinderGeometry(.045, .1, len, 6).translate(0, len / 2, 0).rotateZ(rz).rotateX(rx), x, y, z);
    instanced(w.scene, merge([branch(0, 0, 0, 1, 0, 0), branch(0, .35, 0, .65, .8, .2), branch(0, .5, 0, .55, -.75, -.25), branch(0, .2, 0, .6, -.3, .85), branch(0, .65, 0, .4, .35, -.8), blob(.09, 0, 1, 0)]),
      std({ roughness: .55, emissive: 0x220a10 }), corals);
    instanced(w.scene, lumpy(new T.IcosahedronGeometry(1, 3), .12), std({ map: rockTex() }), brains);
    instanced(w.scene, merge([0, 1, 2, 3].map(i => at(new T.CylinderGeometry(.14, .1, .5 + i * .22, 10, 1, true), Math.cos(i * 1.7) * .22, .25 + i * .11, Math.sin(i * 1.7) * .22))), std({ side: T.DoubleSide, roughness: .5 }), tubes);
    const leaf = new T.PlaneGeometry(.32, 2.8, 1, 8).translate(0, 1.4, 0), lp = leaf.attributes.position;
    for (let i = 0; i < lp.count; i++) { const y = lp.getY(i); lp.setX(i, lp.getX(i) * (1 - y / 3.6) + Math.sin(y * 3.5) * .12); }
    instanced(w.scene, leaf, sway(std({ side: T.DoubleSide, roughness: .6, emissive: 0x06180a }), .17, 1.4), kelp, false);
    // bangkai kapal & pilar reruntuhan
    const wood = std({ map: woodTex(), color: 0x7a6a58 });
    const sp = w.freeSpot(5, 8, 11), ship = new T.Group(); ship.position.set(sp.x, 0, sp.z);
    ship.add(mesh(new T.BoxGeometry(7, 1.5, 2.6), wood, 0, .6, 0), mesh(new T.ConeGeometry(1.5, 2.4, 4).rotateZ(-Math.PI / 2), wood, 4.6, .6, 0), mesh(new T.BoxGeometry(2, 1.4, 2.4), wood, -2.3, 1.9, 0),
      mesh(new T.CylinderGeometry(.14, .2, 4.5, 8).rotateZ(.35), wood, .4, 3, 0), mesh(new T.CylinderGeometry(.08, .08, 2.6, 6).rotateX(Math.PI / 2), wood, -.2, 4, 0));
    w.scene.add(ship); w.colliders.push({ x: sp.x + .6, z: sp.z, hw: 4.4, hd: 1.4 });
    for (const dx of [-2, 0, 2]) w.hideSpots.push({ x: sp.x + dx, z: sp.z - 2.1 });
    const marble = std({ map: rockTex(), color: 0xbfd8d0 });
    for (let i = 0; i < 12; i++) {
      const p = w.freeSpot(1.2, 4, 6), ch = rnd(1.2, 4);
      w.scene.add(mesh(new T.CylinderGeometry(.48, .55, ch, 12), marble, p.x, ch / 2, p.z), mesh(new T.BoxGeometry(1.4, .3, 1.4), marble, p.x, .15, p.z));
      w.colliders.push({ x: p.x, z: p.z, r: .6 }); w.hideSpots.push({ x: p.x, z: p.z - 1.1 });
    }
    // ikan
    const fishG = merge([new T.SphereGeometry(.28, 10, 8).scale(1.6, .75, .45), new T.ConeGeometry(.2, .35, 4).rotateZ(-Math.PI / 2).scale(1, 1, .2).translate(-.55, 0, 0)]);
    for (let s = 0; s < 6; s++) {
      const list = [], col = pick([0xffb020, 0x4fd0ff, 0xff6b6b, 0xe8f4ff]);
      for (let i = 0; i < 12; i++) list.push({ x: rnd(-2, 2), y: rnd(-.6, .6), z: rnd(-2, 2), ry: 0, s: rnd(.6, 1), c: col });
      const m = instanced(w.scene, fishG, std({ roughness: .35, metalness: .3 }), list, false);
      const cx = rnd(-h / 2, h / 2), cz = rnd(-h / 2, h / 2), R = rnd(5, 14), sp2 = rnd(.12, .3) * pick([-1, 1]), y = rnd(3.5, 5.5);
      w.updaters.push(t => { const a = t * sp2 + s; m.position.set(cx + Math.cos(a) * R, y, cz + Math.sin(a) * R); m.rotation.y = -a - Math.sign(sp2) * Math.PI / 2; });
    }
    const bub = points(w.scene, 260, h, 0, 9, 0xbdeeff, .22);
    w.updaters.push((t, dt) => { const a = bub.geometry.attributes.position; for (let i = 0; i < a.count; i++) { let y = a.getY(i) + dt * (.6 + (i % 5) * .2); if (y > 9) y = 0; a.setY(i, y); } a.needsUpdate = true; });
    scatterBreakables(w, ['clam', 'clam', 'rock', 'barrel', 'crate'], 34 + level * 6);
    w.mapColor = { block: '#1c4a55' };
    return w;
  }

  // ---------- bantuan untuk map alam terbuka ----------
  function paint(base1, blobs, grain) {
    return canvas(1024, 1024, (g, cw) => {
      g.fillStyle = base1; g.fillRect(0, 0, cw, cw);
      speckle(g, cw, cw, blobs, 2600, 8, 36, .35);
      speckle(g, cw, cw, grain, 12000, .8, 2.8, .65);
    });
  }
  function zoneDisc(w, type, r, mat, far = 9) {
    const p = w.freeSpot(r + 1, 5, far);
    const m = mesh(new T.CircleGeometry(r, 40).rotateX(-Math.PI / 2), mat, p.x, .06, p.z); m.castShadow = false; w.scene.add(m);
    w.zones.push({ x: p.x, z: p.z, r: r - .3, type }); return p;
  }
  function ring(w, p, r, geo, mat, y = .08) {
    const list = []; for (let a = 0; a < 6.28; a += .33) list.push({ x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, y, s: rnd(.22, .48), sy: .2 });
    instanced(w.scene, geo, mat, list);
  }
  function border(w, geo, mat, step, s0, s1, y = 0) {
    const h = w.half, list = [];
    for (let v = -h; v <= h; v += step) for (const [x, z] of [[v, -h], [v, h], [-h, v], [h, v]]) list.push({ x: x + rnd(-.6, .6), z: z + rnd(-.6, .6), y, s: rnd(s0, s1) });
    instanced(w.scene, geo, mat, list);
  }
  function weather(w, n, color, size, speed, drift, additive) { // salju / abu / debu di sekitar pemain
    const p = points(w.scene, n, 22, 0, 12, color, size, additive), a = p.geometry.attributes.position;
    w.updaters.push((t, dt) => {
      p.position.set(w.focus.x, 0, w.focus.z);
      for (let i = 0; i < n; i++) {
        let x = a.getX(i) + drift * dt + Math.sin(t + i) * dt * .5, y = a.getY(i) + speed * dt * (1 + (i % 4) * .3);
        if (y < 0) y += 12; if (y > 12) y -= 12; if (x > 22) x -= 44;
        a.setX(i, x); a.setY(i, y);
      }
      a.needsUpdate = true;
    });
  }

  // ========== MAP 4: GURUN ==========
  function desert(level, q) {
    const w = base(level, 3), h = w.half, S = w.size;
    w.scene.background = new T.Color(0xe8c493); w.scene.fog = new T.Fog(0xe8c493, 34, 70);
    lights(w, 0xfff0d0, 0x8a5a30, 1.25, 0xffdda0, 2.7, q);
    ground(w, paint('#cfa265', ['#bd8c50', '#dcb477', '#c6965a'], ['#f0d39c', '#9a7040', '#e6c288'])); outer(w, 0xb98d55);
    // pasir hisap (memperlambat)
    const qs = std({ color: 0x8a6436, roughness: 1 });
    for (let i = 0; i < 3 + Math.min(level >> 1, 5); i++) {
      const p = zoneDisc(w, 'sand', rnd(2.2, 3.2), qs), R = w.zones[w.zones.length - 1].r;
      for (const k of [.35, .65, .95]) { const t = mesh(new T.TorusGeometry(R * k, .05, 5, 40).rotateX(Math.PI / 2), std({ color: 0x6b4a24 }), p.x, .08, p.z); w.scene.add(t); }
    }
    // oasis
    const o = w.freeSpot(5, 8, 10);
    w.scene.add(mesh(new T.CircleGeometry(3, 36).rotateX(-Math.PI / 2), std({ color: 0x178a9a, roughness: .06, metalness: .55 }), o.x, .07, o.z));
    w.colliders.push({ x: o.x, z: o.z, r: 2.8 });
    const rock = std({ map: rockTex(), color: 0xd0a070 });
    ring(w, o, 3.1, new T.DodecahedronGeometry(1, 0), rock);
    // pohon palem
    const palms = [];
    for (let a = 0; a < 6.28; a += 1.05) palms.push({ x: o.x + Math.cos(a) * 4, z: o.z + Math.sin(a) * 4, s: rnd(.8, 1.1) });
    for (let i = 0; i < S / 4; i++) { const p = w.freeSpot(1.5, 3, 6); palms.push({ ...p, s: rnd(.85, 1.2) }); }
    palms.forEach(p => { w.colliders.push({ x: p.x, z: p.z, r: .35 }); w.hideSpots.push({ x: p.x, z: p.z - 1.1 }); });
    instanced(w.scene, merge([0, 1, 2, 3, 4].map(i => at(new T.CylinderGeometry(.17 - i * .012, .24 - i * .012, .75, 8), i * i * .025, .35 + i * .68, 0))), std({ map: barkTex(), color: 0xd0a878 }), palms);
    const fronds = [];
    for (let i = 0; i < 7; i++) {
      const f = new T.PlaneGeometry(2.1, .6, 6, 1).translate(1.05, 0, 0).rotateX(-Math.PI / 2), fp = f.attributes.position;
      for (let k = 0; k < fp.count; k++) { const x = fp.getX(k); fp.setY(k, x * .55 - x * x * .36); fp.setZ(k, fp.getZ(k) * (1 - x / 2.3)); }
      f.computeVertexNormals(); fronds.push(f.rotateY(i * .9).translate(.4, 3.55, 0));
    }
    instanced(w.scene, merge(fronds), sway(std({ color: 0x4f8f34, side: T.DoubleSide }), .012, 1.5), palms);
    // piramida, batu karang, pilar
    const brick = std({ map: rockTex(), color: 0xe0b472, flatShading: true });
    for (let i = 0; i < 2 + (S > 70 ? 1 : 0); i++) {
      const p = w.freeSpot(5.5, 8, 12), b = rnd(6, 8);
      for (let k = 0; k < 5; k++) { const sz = b * (1 - k / 5.5); w.scene.add(mesh(new T.BoxGeometry(sz, .8, sz), brick, p.x, .4 + k * .8, p.z)); }
      w.colliders.push({ x: p.x, z: p.z, hw: b / 2, hd: b / 2 });
      for (const dx of [-2, 0, 2]) w.hideSpots.push({ x: p.x + dx, z: p.z - b / 2 - .7 });
    }
    for (let i = 0; i < S / 3; i++) {
      const p = w.freeSpot(1.8, 3, 6), s = rnd(.8, 1.8);
      const m = mesh(lumpy(new T.DodecahedronGeometry(s, 1), .22), rock, p.x, s * .6, p.z); m.rotation.y = rnd(0, 6); w.scene.add(m);
      w.colliders.push({ x: p.x, z: p.z, r: s * .9 }); w.hideSpots.push({ x: p.x, z: p.z - s * 1.35 });
    }
    for (let i = 0; i < 10; i++) {
      const p = w.freeSpot(1.2, 4, 6), ch = rnd(1, 3.5);
      w.scene.add(mesh(new T.CylinderGeometry(.45, .55, ch, 10), brick, p.x, ch / 2, p.z));
      w.colliders.push({ x: p.x, z: p.z, r: .55 }); w.hideSpots.push({ x: p.x, z: p.z - 1.1 });
    }
    border(w, lumpy(new T.DodecahedronGeometry(1, 1), .25), rock, 2.3, 1.2, 2.2, .6);
    const dry = [], bones = [];
    for (let i = 0; i < S * S * .05; i++) dry.push({ x: rnd(-h, h), z: rnd(-h, h), s: rnd(.4, .8), c: 0xd8b060 });
    instanced(w.scene, merge([at(new T.PlaneGeometry(.8, .7), 0, .33, 0), at(new T.PlaneGeometry(.8, .7).rotateY(Math.PI / 2), 0, .33, 0)]), sway(std({ map: grassBladeTex(), alphaTest: .45, side: T.DoubleSide }), .1, 2), dry, false);
    for (let i = 0; i < S / 2; i++) bones.push({ x: rnd(-h, h), z: rnd(-h, h), y: .06, rz: Math.PI / 2, s: rnd(.5, 1) });
    instanced(w.scene, new T.CapsuleGeometry(.07, .7, 3, 6), std({ color: 0xf1e6cc }), bones);
    scatterBreakables(w, ['pot', 'pot', 'cactus', 'crate', 'rock'], 34 + level * 6);
    weather(w, q ? 350 : 180, 0xf0d8a8, .14, -.4, 5, false);
    w.mapColor = { block: '#7a5530' };
    return w;
  }

  // ========== MAP 5: SALJU ==========
  function snow(level, q) {
    const w = base(level, 4), h = w.half, S = w.size;
    w.scene.background = new T.Color(0x9fb6d8); w.scene.fog = new T.Fog(0x9fb6d8, 30, 64);
    lights(w, 0xcfe2ff, 0x56688a, 1.2, 0xfff0e0, 1.9, q);
    ground(w, paint('#dbe6f2', ['#c6d6ea', '#eef4fb', '#d0deee'], ['#ffffff', '#a9bcd6', '#f8fbff'])); outer(w, 0xc3d3e8);
    // danau es (licin)
    const ice = std({ color: 0x7cc4ea, roughness: .05, metalness: .55 });
    const snowRock = std({ map: rockTex(), color: 0xe8f0ff });
    for (let i = 0; i < 4; i++) { const r = rnd(3.2, 5), p = zoneDisc(w, 'ice', r, ice); ring(w, p, r, new T.DodecahedronGeometry(1, 0), snowRock, .02); }
    // cemara bersalju
    const trees = [];
    for (let i = 0; i < S * S / 75; i++) {
      const p = w.freeSpot(1.7, 1.5, 5), s = rnd(.8, 1.35);
      trees.push({ ...p, s }); w.colliders.push({ x: p.x, z: p.z, r: .5 * s }); w.hideSpots.push({ x: p.x, z: p.z - 1.3 * s });
    }
    for (let v = -h; v <= h; v += 2.3) for (const [x, z] of [[v, -h], [v, h], [-h, v], [h, v]]) trees.push({ x: x + rnd(-.6, .6), z: z + rnd(-.6, .6), s: rnd(1.1, 1.6) });
    const cones = (list) => merge(list.map(([r, hh, y]) => at(new T.ConeGeometry(r, hh, 11), 0, y, 0)));
    instanced(w.scene, at(new T.CylinderGeometry(.22, .34, 1.6, 8), 0, .8, 0), std({ map: barkTex() }), trees);
    instanced(w.scene, cones([[1.45, 1.6, 2.0], [1.15, 1.5, 2.9], [.8, 1.3, 3.75]]), std({ map: leafTex(), color: 0x3d7468 }), trees);
    instanced(w.scene, cones([[1.02, .85, 2.45], [.82, .8, 3.32], [.6, .9, 4.02]]), std({ color: 0xf4f9ff }), trees);
    // gundukan salju, kabin, batu
    const drifts = [];
    for (let i = 0; i < S * 1.6; i++) drifts.push({ x: rnd(-h, h), z: rnd(-h, h), sx: rnd(.5, 1.3), sy: rnd(.08, .2), sz: rnd(.4, 1) });
    instanced(w.scene, new T.SphereGeometry(1, 10, 6), std({ color: 0xeef5ff }), drifts, false);
    const wood = std({ map: woodTex(), color: 0xa07858 }), roofM = std({ color: 0xf2f8ff }), lamp = new T.MeshBasicMaterial({ color: 0xffc860 });
    for (let i = 0; i < 4; i++) {
      const p = w.freeSpot(3.8, 6, 10);
      w.scene.add(mesh(new T.BoxGeometry(4, 2.2, 3.2), wood, p.x, 1.1, p.z), mesh(new T.ConeGeometry(3.2, 1.9, 4).rotateY(Math.PI / 4).scale(1.05, 1, .85), roofM, p.x, 3.1, p.z),
        mesh(new T.BoxGeometry(.5, 1.2, .5), wood, p.x + 1.1, 3.4, p.z - .4));
      for (const dx of [-1.1, 1.1]) w.scene.add(mesh(new T.BoxGeometry(.7, .7, .08), lamp, p.x + dx, 1.25, p.z + 1.62));
      w.colliders.push({ x: p.x, z: p.z, hw: 2, hd: 1.6 });
      for (const dx of [-1.3, 1.3]) w.hideSpots.push({ x: p.x + dx, z: p.z - 2.4 });
    }
    for (let i = 0; i < S / 5; i++) {
      const p = w.freeSpot(1.6, 3, 7), s = rnd(.8, 1.5);
      w.scene.add(mesh(lumpy(new T.DodecahedronGeometry(s, 1), .2), snowRock, p.x, s * .55, p.z));
      w.colliders.push({ x: p.x, z: p.z, r: s * .9 }); w.hideSpots.push({ x: p.x, z: p.z - s * 1.35 });
    }
    scatterBreakables(w, ['snowman', 'iceblock', 'crate', 'rock', 'snowman'], 34 + level * 6);
    weather(w, q ? 900 : 450, 0xffffff, .2, -1.6, .8, false);
    w.mapColor = { block: '#4d6a8a' };
    return w;
  }

  // ========== MAP 6: GUNUNG API ==========
  function volcano(level, q) {
    const w = base(level, 5), h = w.half, S = w.size;
    w.scene.background = new T.Color(0x2a1418); w.scene.fog = new T.Fog(0x2a1418, 30, 62);
    lights(w, 0xc8a0b8, 0x7a2a10, 1.9, 0xffa070, 2.4, q);
    ground(w, canvas(1024, 1024, (g, cw) => {
      g.fillStyle = '#453a40'; g.fillRect(0, 0, cw, cw);
      speckle(g, cw, cw, ['#352c34', '#574850', '#4c3834'], 2600, 8, 34, .45);
      for (let i = 0; i < 130; i++) { // retakan membara
        let x = rnd(0, cw), y = rnd(0, cw); const pts = [[x, y]];
        for (let k = 0; k < 5; k++) { x += rnd(-22, 22); y += rnd(-22, 22); pts.push([x, y]); }
        for (const [lw, c] of [[5, 'rgba(190,50,10,.35)'], [1.6, '#e8661c']]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); pts.forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](...p)); g.stroke(); }
      }
      speckle(g, cw, cw, ['#6a5a60', '#251e24', '#80665c'], 10000, .8, 2.6, .7);
    })); outer(w, 0x2b2228);
    const lavaTex = tex(canvas(256, 256, (g, a, b) => {
      g.fillStyle = '#e8480c'; g.fillRect(0, 0, a, b);
      speckle(g, a, b, ['#ffb320', '#ff7a10', '#ffd850'], 260, 5, 20, .8);
      speckle(g, a, b, ['#8a1c06', '#551004'], 130, 4, 16, .85);
    }), 1);
    const lava = new T.MeshBasicMaterial({ map: lavaTex });
    w.updaters.push(t => lavaTex.offset.set(Math.sin(t * .25) * .2, t * .04));
    const dark = std({ map: rockTex(), color: 0x6a5560, flatShading: true });
    for (let i = 0; i < 6 + Math.min(level >> 1, 8); i++) { const r = rnd(1.8, 3.4), p = zoneDisc(w, 'lava', r, lava); ring(w, p, r, new T.DodecahedronGeometry(1, 0), dark); }
    // kawah besar
    for (let i = 0; i < 3; i++) {
      const p = w.freeSpot(4.5, 7, 12), r = rnd(2.8, 3.8);
      w.scene.add(mesh(lumpy(new T.CylinderGeometry(r * .4, r, 3.2, 14, 3, true), .07), std({ map: rockTex(), color: 0x6a4a48, side: T.DoubleSide, flatShading: true }), p.x, 1.6, p.z));
      w.scene.add(mesh(new T.CircleGeometry(r * .5, 20).rotateX(-Math.PI / 2), lava, p.x, 2.9, p.z));
      w.colliders.push({ x: p.x, z: p.z, r: r * .95 });
      for (const dx of [-1.4, 1.4]) w.hideSpots.push({ x: p.x + dx, z: p.z - r - .5 });
    }
    for (let i = 0; i < S * S / 130; i++) {
      const p = w.freeSpot(1.6, 2, 5), s = rnd(.8, 1.6), ch = rnd(1.8, 3.8);
      const m = mesh(lumpy(new T.ConeGeometry(s, ch, 7, 3), .14), dark, p.x, ch / 2, p.z); m.rotation.y = rnd(0, 6); w.scene.add(m);
      w.colliders.push({ x: p.x, z: p.z, r: s * .75 }); w.hideSpots.push({ x: p.x, z: p.z - s * 1.2 });
    }
    border(w, lumpy(new T.DodecahedronGeometry(1, 1), .3), dark, 2.3, 1.3, 2.4, .7);
    const dead = [];
    for (let i = 0; i < S / 3; i++) { const p = w.freeSpot(1, 2, 4); dead.push({ ...p, s: rnd(.8, 1.3) }); w.colliders.push({ x: p.x, z: p.z, r: .3 }); w.hideSpots.push({ x: p.x, z: p.z - .9 }); }
    const br = (y, len, rz, rx) => at(new T.CylinderGeometry(.04, .1, len, 6).translate(0, len / 2, 0).rotateZ(rz).rotateX(rx), 0, y, 0);
    instanced(w.scene, merge([at(new T.CylinderGeometry(.11, .24, 2.2, 7), 0, 1.1, 0), br(1.4, 1.1, .9, .2), br(1.8, .9, -.8, -.3), br(2.1, .8, .2, .7)]), std({ color: 0x2a1c1c }), dead);
    scatterBreakables(w, ['crystal', 'crystal', 'rock', 'barrel', 'pot'], 34 + level * 6);
    weather(w, q ? 420 : 220, 0xff7a28, .17, 1.1, .6, true);
    w.mapColor = { block: '#120a10' };
    return w;
  }

  function build(level, quality) {
    const themes = [forest, city, sea, desert, snow, volcano];
    return themes[(level - 1) % themes.length](level, quality);
  }
  // Bebaskan memori GPU saat ganti level
  function dispose(w) {
    w.scene.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); }
      if (o.isInstancedMesh) o.dispose();
    });
    if (w.sun) w.sun.dispose();
  }
  return { build, dispose, uTime, tex, canvas, glowTex, rnd, pick };
})();
