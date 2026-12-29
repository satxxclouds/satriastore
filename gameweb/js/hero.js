// Karakter sprite 4 arah: depan, samping (dicerminkan untuk kiri), belakang
window.Hero = (() => {
  const T = THREE, PI = Math.PI;
  const CW = 368, CH = 272, STAND = 236, FOOT = 8, COLS = 6, HEIGHT = 3.05;
  const COLOR = { ksatria: 0x55c8ff, bayangan: 0xff4d5e, penyihir: 0xb47bff, putih: 0xffd24d, merah: 0xff6fbf };

  function create(id, image, skin = 0) {
    const tier = Skin.LIST[skin] || Skin.LIST[0], color = tier.color || COLOR[id] || 0x6fd6ff;
    const tex = new T.Texture(image); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true;
    const sy = HEIGHT * CH / STAND, sx = sy * CW / CH;
    const mk = extra => {
      const s = new T.Sprite(new T.SpriteMaterial(Object.assign({ map: tex, alphaTest: .3, toneMapped: false, fog: false }, extra)));
      s.center.set(.5, FOOT / CH); s.scale.set(sx, sy, 1); return s;
    };
    const body = mk(), ghost = mk({ transparent: true, opacity: .68, depthFunc: T.GreaterDepth, depthWrite: false });
    ghost.renderOrder = 10;
    const root = new T.Group(); root.add(body, ghost);
    // skin yang terbuka lewat level punya lingkaran cahaya dan percikan
    let ring = null, sparks = null;
    if (skin) {
      const glow = o => Object.assign({ color, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }, o);
      ring = new T.Mesh(new T.RingGeometry(.72, .98, 6).rotateX(-PI / 2), new T.MeshBasicMaterial(glow({ opacity: .55, side: T.DoubleSide })));
      ring.position.y = .06; root.add(ring);
      const n = skin * 5, geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
      sparks = new T.Points(geo, new T.PointsMaterial(glow({ map: World.glowTex(), size: .26 })));
      sparks.frustumCulled = false; root.add(sparks);
    }

    let row = 0, flip = false, walk = 0, amp = 0, lean = 0, turn = 0;
    function frame(col) {
      tex.repeat.set((flip ? -1 : 1) / COLS, 1 / 3);
      tex.offset.set((col + (flip ? 1 : 0)) / COLS, 1 - (row + 1) / 3);
    }
    const ease = (dt, k) => 1 - Math.exp(-k * dt);
    // swing: 0..1 selama menebas (-1 = tidak); pace: kecepatan gerak dibanding normal. true = kaki menapak
    function pose(dt, time, moving, run, swing, dx, dz, pace = 1) {
      const oldRow = row, oldFlip = flip, oldStep = walk | 0;
      // baris: 0 depan, 1 samping, 2 belakang (gambar samping menghadap kanan)
      // ambang berbeda saat masuk/keluar pose samping, supaya tidak berkedip saat jalan serong
      if (Math.abs(dx) > Math.abs(dz) * (row === 1 ? .7 : 1)) { row = 1; flip = dx < 0; } else { row = dz >= 0 ? 0 : 2; flip = false; }
      if (row !== oldRow || flip !== oldFlip) turn = 1;
      turn *= Math.exp(-16 * dt);
      walk = moving ? walk + dt * 10.5 * Math.max(.6, Math.min(pace, 1.7)) : 0;
      amp += ((moving ? 1 : 0) - amp) * ease(dt, 11); // mulai dan berhenti tidak mendadak
      frame(swing >= 0 ? 5 : moving ? (walk | 0) % 4 + 1 : 0);
      const phase = walk / 4 * PI * 2, stride = Math.sin(phase) * amp;
      const lift = Math.abs(Math.sin(phase)) * amp, bob = lift * .16;
      // membal: memanjang di udara, memadat saat menapak; diam tetap bernapas
      let stretch = (lift - .55 * amp) * .09 + Math.sin(time * 2.6) * .018 * (1 - amp);
      let want = (row === 1 ? (flip ? 1 : -1) * (run ? .12 : .06) : 0) * amp;
      if (swing >= 0) {
        const s = Math.sin(Math.min(1, swing) * PI);
        want = (row === 1 ? (flip ? 1 : -1) * .24 : (dz < 0 ? .18 : -.18)) * s; stretch = s * .08;
      }
      lean += (want - lean) * ease(dt, 14);
      const tilt = lean + (row === 1 ? 0 : stride * .085);
      const w = sx * (1 - stretch * .8) * (1 - turn * .2), h = sy * (1 + stretch);
      for (const s of [body, ghost]) { s.material.rotation = tilt; s.scale.set(w, h, 1); s.position.set(row === 1 ? 0 : stride * .06, bob, 0); }
      if (ring) {
        ring.rotation.y = time * 1.4; ring.scale.setScalar(1 + Math.sin(time * 3) * .06);
        const p = sparks.geometry.attributes.position, n = p.count;
        for (let i = 0; i < n; i++) { const k = (i / n + time * .45) % 1, a = i * 2.4 + time; p.setXYZ(i, Math.cos(a) * .85, k * 2.3, Math.sin(a) * .5); }
        p.needsUpdate = true;
      }
      return moving && (walk | 0) !== oldStep && (walk | 0) % 2 === 0;
    }
    // ukuran 1..0 saat hilang bersama portal (tanpa berputar)
    function warp(size) {
      for (const s of [body, ghost]) { s.material.rotation = 0; s.scale.set(sx * size, sy * size, 1); s.position.set(0, 0, 0); }
      body.visible = ghost.visible = size > .01;
      if (ring) ring.visible = sparks.visible = false;
    }
    pose(0, 0, false, false, -1, 0, 1);
    return { root, pose, warp, color, dispose: () => { tex.dispose(); body.material.dispose(); ghost.material.dispose(); for (const o of [ring, sparks]) if (o) { o.geometry.dispose(); o.material.dispose(); } } };
  }

  // ---------- efek tebasan: bulan sabit yang menyapu ----------
  function slashFx(range, color) {
    const span = 2.9, mat = new T.ShaderMaterial({
      uniforms: { c: { value: new T.Color(color) }, p: { value: 0 }, r: { value: range }, span: { value: span } },
      transparent: true, depthWrite: false, side: T.DoubleSide,
      vertexShader: 'varying vec3 q;void main(){q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform vec3 c;uniform float p,r,span;varying vec3 q;void main(){
        float u=atan(-q.z,q.x)/span+.5, d=length(q.xz)/r;
        float head=min(1.,p*1.7), back=head-u; if(back<0.) discard;
        float tail=exp(-back*2.), thick=mix(.3,.9,clamp(back*1.4,0.,1.));
        float band=smoothstep(thick,1.,d)*(1.-smoothstep(.97,1.03,d));
        float a=min(1.,band*tail*1.5)*(1.-smoothstep(.6,1.,p))*smoothstep(0.,.07,u);
        vec3 col=mix(c,vec3(1.),smoothstep(.55,1.,band*tail*1.3));
        gl_FragColor=vec4(col,a);
        #include <colorspace_fragment>
      }`,
    });
    const geo = new T.RingGeometry(range * .35, range * 1.05, 48, 1, -span / 2, span).rotateX(-PI / 2);
    const m = new T.Mesh(geo, mat); m.renderOrder = 5; return m;
  }

  return { create, slashFx };
})();
