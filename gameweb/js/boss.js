// Bos penjaga portal: mengejar, lalu melompat ke posisi pemain (lingkaran merah = tempat mendarat)
window.Boss = (() => {
  const T = THREE;
  const KINDS = [
    { name: 'Penjaga Rimba', body: 0x4f7a32, trim: 0x8a6a3a, eye: 0xd8ff5a },
    { name: 'Penjaga Kota', body: 0x6d7789, trim: 0x2f3647, eye: 0xff3b3b },
    { name: 'Penjaga Laut', body: 0x1f8f9c, trim: 0xff7ab8, eye: 0xfff27a },
    { name: 'Penjaga Gurun', body: 0xb98a45, trim: 0x6e4a22, eye: 0x52f0ff },
    { name: 'Penjaga Salju', body: 0xcfe9f8, trim: 0x5aa6e0, eye: 0x2bd4ff },
    { name: 'Penjaga Api', body: 0x3a2624, trim: 0xff6a1a, eye: 0xffe14a },
  ];
  const RADIUS = 1.3, SLAM = 2.6, WINDUP = .9, LEAP = .55, TIRED = 1.8, CHASE = 2.3, RISE = 1.1;

  function model(k) {
    const g = new T.Group();
    const mat = c => new T.MeshStandardMaterial({ color: c, roughness: .75, flatShading: true });
    const body = mat(k.body), trim = mat(k.trim), eye = new T.MeshBasicMaterial({ color: k.eye });
    const add = (geo, m, x, y, z, parent = g) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
    add(new T.DodecahedronGeometry(1.05), body, 0, 1.55, 0);
    add(new T.DodecahedronGeometry(.62), body, 0, 2.75, .2);
    for (const s of [-1, 1]) {
      add(new T.ConeGeometry(.2, .8, 6), trim, s * .45, 3.35, .15).rotation.z = -s * .45;
      add(new T.SphereGeometry(.12, 8, 6), eye, s * .24, 2.83, .76);
      add(new T.DodecahedronGeometry(.48), trim, s * 1.12, 2.15, 0);
      add(new T.CylinderGeometry(.34, .42, .8, 7), body, s * .5, .4, 0);
    }
    const arms = [-1, 1].map(s => {
      const a = new T.Group(); a.position.set(s * 1.3, 2.05, 0); g.add(a);
      add(new T.CylinderGeometry(.22, .28, 1.2, 7), body, 0, -.55, 0, a);
      add(new T.DodecahedronGeometry(.45), trim, 0, -1.3, 0, a);
      return a;
    });
    add(new T.OctahedronGeometry(.34), eye, 0, 1.65, 1.02);
    return { g, arms, body };
  }

  function create(theme, level, x, z) {
    const k = KINDS[theme % KINDS.length], m = model(k);
    const ring = new T.Group();
    const disc = new T.Mesh(new T.CircleGeometry(SLAM, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xff2a3c, transparent: true, opacity: .22, depthWrite: false }));
    const edge = new T.Mesh(new T.RingGeometry(SLAM - .16, SLAM, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xff5a5a, transparent: true, opacity: .95, depthWrite: false }));
    ring.add(disc, edge); ring.visible = false;
    const max = 10 + level;
    const b = {
      name: k.name, color: k.trim, g: m.g, ring, x, z, home: { x, z }, r: RADIUS, hp: max, max, state: 'rise', t: 0, flash: 0, dead: false,
      get y() { return m.g.position.y; },
      // mengembalikan true kalau bos kalah
      damage(n) {
        if (b.dead || b.state === 'rise' || b.state === 'leap') return false;
        b.hp = Math.max(0, b.hp - (b.state === 'tired' ? n * 2 : n)); b.flash = .14;
        if (!b.hp) b.dead = true;
        return b.dead;
      },
      // api: { px, pz, solid(x,z,r), hurt(x,z), slam(x,z) }
      update(dt, time, api) {
        b.t += dt; b.flash = Math.max(0, b.flash - dt);
        const dx = api.px - b.x, dz = api.pz - b.z, d = Math.hypot(dx, dz) || 1;
        let y = 0, raise = 0;
        const go = s => { b.state = s; b.t = 0; };
        if (b.state === 'rise') {
          y = -3.5 * (1 - Math.min(1, b.t / RISE));
          if (b.t >= RISE) go('chase');
        } else if (b.state === 'chase') {
          const v = Math.min(2.4 + level * .08, 3.6);
          if (d > 1.7) {
            const nx = b.x + dx / d * v * dt, nz = b.z + dz / d * v * dt;
            if (!api.solid(nx, b.z, .8)) b.x = nx;
            if (!api.solid(b.x, nz, .8)) b.z = nz;
          }
          y = Math.abs(Math.sin(time * 6)) * .16;
          if (d < RADIUS + .5) api.hurt(b.x, b.z);
          if (b.t >= CHASE) { b.target = { x: api.px, z: api.pz }; b.from = { x: b.x, z: b.z }; ring.position.set(api.px, .1, api.pz); ring.visible = true; go('windup'); }
        } else if (b.state === 'windup') {
          raise = Math.min(1, b.t / WINDUP); y = -.25 * raise;
          disc.material.opacity = .14 + .3 * raise;
          if (b.t >= WINDUP) go('leap');
        } else if (b.state === 'leap') {
          const q = Math.min(1, b.t / LEAP);
          b.x = b.from.x + (b.target.x - b.from.x) * q; b.z = b.from.z + (b.target.z - b.from.z) * q;
          y = Math.sin(q * Math.PI) * 4.5; raise = 1;
          if (q >= 1) { ring.visible = false; go('tired'); api.slam(b.x, b.z, SLAM); }
        } else if (b.state === 'tired') {
          y = -.3;
          if (b.t >= TIRED) go('chase');
        }
        m.g.position.set(b.x, y, b.z);
        if (b.state !== 'leap') m.g.rotation.y = Math.atan2(dx, dz);
        m.arms.forEach((a, i) => { a.rotation.x = -2.7 * raise + (b.state === 'chase' ? Math.sin(time * 6 + i * Math.PI) * .5 : 0); });
        const s = b.flash > 0 ? 1.1 : 1; m.g.scale.set(s, b.state === 'tired' ? .9 : s, s);
        m.body.emissive.setHex(b.flash > 0 ? 0xaaaaaa : 0);
      },
    };
    b.update(0, 0, { px: x, pz: z + 3, solid: () => false, hurt() {}, slam() {} });
    return b;
  }
  return { create };
})();
