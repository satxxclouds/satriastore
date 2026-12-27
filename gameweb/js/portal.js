// Gerbang portal 3D: lingkaran sihir, lengkungan batu, pusaran, pilar cahaya, partikel
window.Portal = (() => {
  const T = THREE;
  const add = (o) => Object.assign({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false }, o);
  const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';

  function runeCircle() {
    return World.tex(World.canvas(512, 512, g => {
      g.translate(256, 256); g.strokeStyle = '#8fe6ff'; g.fillStyle = '#cdf5ff'; g.shadowColor = '#1e8cff'; g.shadowBlur = 16;
      for (const [r, w] of [[244, 8], [222, 3], [164, 5], [70, 3]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 6.3); g.stroke(); }
      g.lineWidth = 4;
      for (let k = 0; k < 2; k++) { g.beginPath(); for (let i = 0; i <= 3; i++) { const a = i * 2.094 + k * 1.047; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 164, Math.sin(a) * 164); } g.stroke(); }
      g.font = 'bold 34px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗ';
      for (let i = 0; i < 20; i++) { g.save(); g.rotate(i / 20 * 6.283); g.fillText(runes[i], 0, -193); g.restore(); }
    }));
  }

  function create(x, z) {
    const root = new T.Group(); root.position.set(x, 0, z);
    const uTime = { value: 0 }, uOpen = { value: 0 };

    // alas gelap supaya cahaya tetap terlihat di tanah terang (salju, pasir)
    const flat = (r, mat, y) => { const m = new T.Mesh(new T.CircleGeometry(r, 48).rotateX(-Math.PI / 2), mat); m.position.y = y; root.add(m); return m; };
    flat(2.7, new T.MeshBasicMaterial({ color: 0x06143a, transparent: true, opacity: .6, depthWrite: false }), .09);
    const circle = runeCircle();
    const c1 = flat(2.7, new T.MeshBasicMaterial(add({ map: circle })), .11);
    const c2 = flat(1.5, new T.MeshBasicMaterial(add({ map: circle, opacity: .7 })), .13);

    // lengkungan batu
    const gate = new T.Group(); root.add(gate);
    const stone = new T.MeshStandardMaterial({ color: 0x6d7388, roughness: .85, flatShading: true });
    const gem = new T.MeshBasicMaterial({ color: 0x8ff0ff, fog: false });
    const block = (w, h, d, px, py, rz = 0, mat = stone) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(px, py, 0); m.rotation.z = rz; m.castShadow = m.receiveShadow = true; gate.add(m); return m; };
    for (const s of [-1, 1]) {
      block(.9, .4, 1, s * 1.65, .2); block(.55, 1.7, .6, s * 1.65, 1.2); block(.75, .25, .8, s * 1.65, 2.15);
      block(.14, .5, .08, s * 1.65, 1.25, 0, gem).position.z = .32;
    }
    for (let i = 0; i <= 8; i++) {
      const a = i / 8 * Math.PI;
      block(.5, .72, .62, Math.cos(a) * 1.65, 2.3 + Math.sin(a) * 1.65, a);
    }
    const key = new T.Mesh(new T.OctahedronGeometry(.34), gem); key.position.set(0, 4.45, 0); gate.add(key);

    // pusaran energi di dalam gerbang
    const shape = new T.Shape();
    shape.moveTo(-1.4, 0); shape.lineTo(1.4, 0); shape.lineTo(1.4, 2.3); shape.absarc(0, 2.3, 1.4, 0, Math.PI, false); shape.lineTo(-1.4, 0);
    const swirl = new T.Mesh(new T.ShapeGeometry(shape, 32), new T.ShaderMaterial({
      uniforms: { uTime, uOpen }, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uTime, uOpen; varying vec2 p;
        void main(){
          vec2 q = (p - vec2(0.0, 1.85)) / vec2(1.4, 1.85);
          float r = length(q), a = atan(q.y, q.x);
          float s1 = sin(a * 3.0 + r * 11.0 - uTime * 4.0), s2 = sin(a * 5.0 - r * 17.0 - uTime * 2.5);
          float band = smoothstep(0.1, 1.0, s1 * 0.6 + s2 * 0.4);
          vec3 col = mix(vec3(0.01, 0.03, 0.22), vec3(0.05, 0.4, 1.0), band);
          col += vec3(0.7, 0.95, 1.0) * (pow(max(0.0, 1.0 - r), 3.0) * 1.3 + smoothstep(0.8, 1.15, r) * 0.6);
          gl_FragColor = vec4(col, 0.96 * uOpen);
        }`, transparent: true, side: T.DoubleSide,
    }));
    gate.add(swirl);

    // pilar cahaya
    const beam = new T.Mesh(new T.CylinderGeometry(2.3, 2.5, 9, 32, 1, true), new T.ShaderMaterial(add({
      uniforms: { uTime, uOpen }, vertexShader: VERT,
      fragmentShader: `uniform float uTime, uOpen; varying vec2 vUv;
        void main(){
          float streak = 0.55 + 0.45 * sin(vUv.x * 100.0 + sin(vUv.x * 37.0) * 3.0 + uTime);
          float a = pow(1.0 - vUv.y, 2.2) * streak * 0.34 * uOpen;
          gl_FragColor = vec4(0.25, 0.65, 1.0, a);
        }`,
    })));
    beam.position.y = 4.5; root.add(beam);

    // partikel berputar naik
    const N = 90, pos = new Float32Array(N * 3), pg = new T.BufferGeometry();
    pg.setAttribute('position', new T.BufferAttribute(pos, 3));
    const sparks = new T.Points(pg, new T.PointsMaterial(add({ map: World.glowTex(), color: 0x9fe8ff, size: .36 })));
    sparks.frustumCulled = false; root.add(sparks);

    // gelombang kejut saat portal terbuka
    const wave = new T.Mesh(new T.RingGeometry(.85, 1, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial(add({ color: 0x8fe6ff })));
    wave.position.y = .2; root.add(wave);

    let age = 0;
    function update(t, dt) {
      age += dt; uTime.value = t;
      const k = Math.min(age / 1.2, 1), ease = 1 - (1 - k) ** 3;
      uOpen.value = ease;
      gate.position.y = (ease - 1) * 4.6;          // gerbang muncul dari tanah
      c1.rotation.y = t * .5; c2.rotation.y = -t * 1.1;
      c1.scale.setScalar(ease || .01); c2.scale.setScalar((ease || .01) * (1 + Math.sin(t * 3) * .05));
      key.rotation.y = t * 2; key.position.y = 4.45 + Math.sin(t * 2) * .1;
      for (let i = 0; i < N; i++) {
        const h = (i / N + t * .22) % 1, a = i * 2.4 + t * 1.6, r = 2.4 * (1 - h * .6) * ease;
        pos.set([Math.cos(a) * r, h * 4.5, Math.sin(a) * r * .7], i * 3);
      }
      pg.attributes.position.needsUpdate = true;
      const w = Math.min(age / .9, 1); wave.scale.setScalar(1 + w * 9); wave.material.opacity = 1 - w;
    }
    update(0, 0);
    return { x, z, g: root, update };
  }
  return { create };
})();
