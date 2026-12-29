(() => {
  const T = THREE, A = window.ASSETS, { rnd, pick } = World;
  const $ = id => document.getElementById(id);
  const CW = 200, CH = 250;            // ukuran satu frame sprite
  const MAPS = ['Hutan', 'Kota', 'Dasar Laut', 'Gurun', 'Salju', 'Gunung Api'];
  const NMAP = MAPS.length, UNLOCK_ALL = location.search.includes('semua'); // ?semua = buka semua map untuk uji coba
  const CHARS = [
    { id: 'ksatria', name: 'Arka', hp: 5, speed: 6.2, range: 2.0, magnet: 1.0, desc: 'Seimbang. Cocok untuk pemula.' },
    { id: 'bayangan', name: 'Zeno', hp: 4, speed: 7.3, range: 1.8, magnet: 1.0, desc: 'Paling cepat, tapi nyawanya sedikit.' },
    { id: 'penyihir', name: 'Luna', hp: 4, speed: 5.8, range: 2.8, magnet: 1.1, desc: 'Jangkauan sihirnya paling jauh.' },
    { id: 'putih', name: 'Surya', hp: 5, speed: 6.0, range: 2.1, magnet: 2.6, desc: 'Menarik koin dari jarak jauh.' },
    { id: 'merah', name: 'Sakura', hp: 7, speed: 5.6, range: 2.2, magnet: 1.0, desc: 'Nyawa paling banyak, agak lambat.' },
  ];

  // ---------- simpanan ----------
  const save = { max: 1, char: 0, notif: 0, coins: 0, quality: matchMedia('(pointer:coarse)').matches ? 0 : 1 };
  try { Object.assign(save, JSON.parse(localStorage.getItem('koin-save') || '{}')); } catch (e) {}
  Progress.prepare(save);
  save.skin = save.skin || {};
  const persist = () => { try { localStorage.setItem('koin-save', JSON.stringify(save)); } catch (e) {} };

  // ---------- renderer ----------
  const renderer = new T.WebGLRenderer({ canvas: $('game'), antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.outputColorSpace = T.SRGBColorSpace;
  const camera = new T.PerspectiveCamera(42, 1, .5, 200);
  let zoom = 1, pixelScale = 1;
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, save.quality ? 2 : 1.25) * pixelScale);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  // ---------- aset gambar ----------
  const images = {};
  const load = (key, src) => new Promise(res => { const i = new Image(); i.onload = () => { images[key] = i; res(); }; i.src = src; });
  const ready = Promise.all([
    load('portal', A.portal), load('vortex', A.vortex), load('crystal', A.crystal),
    ...Object.entries(A.chars).map(([k, v]) => load(k, v)),
    ...Object.entries(A.faces).map(([k, v]) => load('face_' + k, v).then(() => { faceImg[k] = images['face_' + k]; })),
  ]);
  const faceImg = {};
  const texCache = {};
  const imgTex = k => texCache[k] || (texCache[k] = Object.assign(new T.Texture(images[k]), { colorSpace: T.SRGBColorSpace, needsUpdate: true }));

  // ---------- keadaan ----------
  let world = null, P = null, coins = [], buried = [], enemies = [], vortices = [], fx = [];
  let state = 'menu', level = 1, got = 0, need = 10, radar = { n: 3, cd: 0, t: 0, target: null }, timeLeft = 0;
  let boss = null, orbs = [], tut = null, shield = null, hits = 0, playT = 0, skillCd = 0, portalWait = 0, trailT = 0;
  let portal = null, enterT = 0, enterFrom = null, vel = { x: 0, z: 0 }, time = 0, toastT = 0, faceT = 0, hintT = 0, shake = 0, seen = null, mapBase = null;

  // ---------- pemain ----------
  const SWING = .34; // lama ayunan pedang (detik)
  const skinOpen = n => UNLOCK_ALL || save.max >= Skin.LIST[n].level;
  const skinOf = id => { const n = save.skin[id] | 0; return Skin.LIST[n] && skinOpen(n) ? n : 0; };
  function makePlayer(c) {
    const n = skinOf(c.id), model = Hero.create(c.id, Skin.atlas(images[c.id], c.id, n), n);
    const shadow = new T.Mesh(new T.CircleGeometry(.65, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: .35, depthWrite: false }));
    shadow.position.y = .07;
    const g = new T.Group(); g.add(model.root, shadow);
    const max = c.hp + save.up.hp;
    return { c, g, model, x: 0, z: 0, hp: max, max, shield: 0, swingT: 0, atkT: 0, atkCd: 0, dash: 0, dashCd: 0, inv: 0, dx: 0, dz: 1 };
  }
  function drawPlayer(moving, dt) {
    const p = P, root = p.model.root;
    p.swingT = Math.max(0, p.swingT - dt);
    const pace = Math.hypot(vel.x, vel.z) / p.c.speed;
    const step = p.model.pose(dt, time, moving, p.dash > 0, p.swingT > 0 ? 1 - p.swingT / SWING : -1, p.dx, p.dz, pace);
    if (step && state === 'play' && world.theme !== 2) burst(p.x - p.dx * .3, .15, p.z - p.dz * .3, 0xd8cdb4, 2);
    const float = world.theme === 2 ? .12 + Math.sin(time * 2) * .08 : 0;
    const lunge = p.swingT > 0 ? Math.sin(p.swingT / SWING * Math.PI) * .25 : 0;
    root.position.set(p.dx * lunge, .06 + float, p.dz * lunge);
    root.visible = !(p.inv > 0 && (time * 14 | 0) % 2);
    p.g.position.set(p.x, 0, p.z);
  }

  // ---------- koin ----------
  const coinMat = new T.MeshStandardMaterial({ color: 0xffc727, metalness: .85, roughness: .25, emissive: 0x7a4e00 });
  const coinGeo = new T.CylinderGeometry(.34, .34, .09, 24).rotateX(Math.PI / 2);
  const rimGeo = new T.TorusGeometry(.34, .045, 8, 28), gemGeo = new T.OctahedronGeometry(.13);
  const glowSprite = (color, s, opacity = .8) => { const sp = new T.Sprite(new T.SpriteMaterial({ map: World.glowTex(), color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(s); return sp; };
  function spawnCoin(x, z, popped) {
    const g = new T.Group();
    const gem = new T.Mesh(gemGeo, coinMat); gem.scale.z = .6;
    g.add(new T.Mesh(coinGeo, coinMat), new T.Mesh(rimGeo, coinMat), gem, glowSprite(0xffd25a, 1.1, .35));
    g.position.set(x, .6, z); world.scene.add(g);
    coins.push({ x, z, g, phase: rnd(0, 6), pop: popped ? .6 : 0 });
  }
  function collect(i) {
    const c = coins[i]; world.scene.remove(c.g); coins.splice(i, 1); got++;
    Sound.sfx.coin(); burst(c.x, .9, c.z, 0xffd25a, 14); coinFx(c.x, c.z); senseLv = 0; tut?.event('coin');
    setFace('senang', 1.2); updateHud();
    if (got === need) targetReached();
    else toast(got < need ? `Koin · sisa ${need - got}` : 'Koin · bonus', 'coin');
  }

  // ---------- efek ----------
  const debrisGeo = new T.TetrahedronGeometry(.14);
  function burst(x, y, z, color, n) {
    const mat = new T.MeshBasicMaterial({ color });
    for (let i = 0; i < n; i++) {
      const m = new T.Mesh(debrisGeo, mat); m.position.set(x, y, z); world.scene.add(m);
      fx.push({ m, vx: rnd(-3, 3), vy: rnd(2, 5), vz: rnd(-3, 3), life: rnd(.4, .8) });
    }
  }
  function slashArc() {
    const m = Hero.slashFx(P.c.range, P.model.color);
    m.position.set(P.x, 1.15, P.z); m.rotation.y = Math.atan2(-P.dz, P.dx); world.scene.add(m);
    fx.push({ m, life: .3, max: .3, arc: true });
    burst(P.x + P.dx * P.c.range * .8, .9, P.z + P.dz * P.c.range * .8, P.model.color, 5);
  }

  // ---------- aksi ----------
  const inArc = (x, z, extra) => {
    const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz);
    return d < P.c.range + extra && (d < .9 || (dx * P.dx + dz * P.dz) / d > .2);
  };
  function removeBreakable(b, quiet) {
    b.dead = true; world.scene.remove(b.mesh);
    if (b.col) world.colliders.splice(world.colliders.indexOf(b.col), 1);
    if (!quiet) burst(b.x, .5, b.z, b.debris, 12);
  }
  // kenai semua benda yang lolos uji "hit" (dipakai tebasan dan skill)
  function strike(hit) {
    for (const b of world.breakables) {
      if (b.dead || !hit(b.x, b.z, b.r * .7)) continue;
      removeBreakable(b); Sound.sfx.smash();
      if (b.coin) { spawnCoin(b.x, b.z, true); toast('Ada · koin!', 'coin'); setFace('kaget', 1); }
    }
    for (let i = buried.length - 1; i >= 0; i--) {
      const b = buried[i];
      if (!hit(b.x, b.z, .3)) continue;
      burst(b.x, .2, b.z, 0xb59a68, 16); spawnCoin(b.x, b.z, true); world.scene.remove(b.spark); buried.splice(i, 1); toast('Koin · terkubur!', 'coin');
    }
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (hit(e.x, e.z, .6)) { burst(e.x, .7, e.z, e.color, 18); world.scene.remove(e.g); enemies.splice(i, 1); Sound.sfx.smash(); }
    }
  }
  function attack() {
    if (state !== 'play' || P.atkCd > 0) return;
    P.atkCd = .38; P.atkT = .2; P.swingT = SWING; slashArc(); Sound.sfx.slash(); tut?.event('slash');
    strike(inArc);
    if (boss && inArc(boss.x, boss.z, boss.r)) hitBoss(1);
  }

  // ---------- skill ----------
  const SKILLS = {
    ksatria: { name: 'Perisai', cd: 20, desc: 'Kebal 5 detik' },
    bayangan: { name: 'Kilat', cd: 10, desc: 'Melesat sambil menebas' },
    penyihir: { name: 'Bola Sihir', cd: 12, desc: 'Tiga bola sihir jarak jauh' },
    putih: { name: 'Cahaya', cd: 30, desc: 'Menarik koin di sekitar' },
    merah: { name: 'Tarian Pedang', cd: 12, desc: 'Tebasan melingkar' },
  };
  const skillOf = () => SKILLS[CHARS[save.char].id];
  const skillMax = () => skillOf().cd * (1 - .2 * save.up.skill);
  function ringFx(x, z, radius, color, life = .45) {
    const m = new T.Mesh(new T.RingGeometry(.78, 1, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: T.DoubleSide }));
    m.position.set(x, .25, z); m.scale.setScalar(.1); world.scene.add(m); fx.push({ m, life, max: life, ring: radius });
  }
  function skill() {
    if (state !== 'play' || skillCd > 0) return;
    const id = P.c.id, color = P.model.color;
    skillCd = skillMax(); tut?.event('skill'); toast(`Skill · ${skillOf().name}`, 'info', 1.4);
    if (id === 'ksatria') {
      P.shield = 5; ringFx(P.x, P.z, 2.4, color); Sound.sfx.select();
    } else if (id === 'bayangan') {
      const ax = P.x, az = P.z;
      move(P.dx * 7, P.dz * 7); P.inv = Math.max(P.inv, .5); P.swingT = SWING; Sound.sfx.slash();
      const lx = P.x - ax, lz = P.z - az, len = lx * lx + lz * lz || 1;
      const near = (x, z) => { const q = Math.max(0, Math.min(1, ((x - ax) * lx + (z - az) * lz) / len)); return Math.hypot(x - ax - lx * q, z - az - lz * q); };
      strike((x, z, extra) => near(x, z) < 1.3 + extra);
      for (const c of coins) if (near(c.x, c.z) < 1.6) c.pull = true;
      for (let i = 0; i <= 6; i++) burst(ax + lx * i / 6, .8, az + lz * i / 6, color, 3);
      if (boss && near(boss.x, boss.z) < boss.r + .8) hitBoss(3);
    } else if (id === 'penyihir') {
      const a = Math.atan2(P.dz, P.dx);
      for (const off of [-.28, 0, .28]) {
        const g = new T.Group(); g.add(new T.Mesh(new T.SphereGeometry(.24, 10, 8), new T.MeshBasicMaterial({ color: 0xffffff })), glowSprite(color, 1.8, .95));
        g.position.set(P.x, 1.1, P.z); world.scene.add(g);
        orbs.push({ g, x: P.x, z: P.z, vx: Math.cos(a + off) * 16, vz: Math.sin(a + off) * 16, life: .75 });
      }
      P.swingT = SWING; Sound.sfx.radar();
    } else if (id === 'putih') {
      const within = r => (x, z) => Math.hypot(x - P.x, z - P.z) < r;
      const dug = within(8);
      for (let i = buried.length - 1; i >= 0; i--) {
        const b = buried[i];
        if (dug(b.x, b.z)) { spawnCoin(b.x, b.z, true); world.scene.remove(b.spark); buried.splice(i, 1); }
      }
      for (const b of world.breakables) if (!b.dead && b.coin && dug(b.x, b.z)) { removeBreakable(b); spawnCoin(b.x, b.z, true); }
      for (const c of coins) if (within(16)(c.x, c.z)) c.pull = true;
      ringFx(P.x, P.z, 12, color, .7); Sound.sfx.portal();
      if (boss && within(7)(boss.x, boss.z)) hitBoss(3);
    } else {
      const R = 4.2;
      strike((x, z, extra) => Math.hypot(x - P.x, z - P.z) < R + extra);
      ringFx(P.x, P.z, R, color); ringFx(P.x, P.z, R * .6, 0xffffff, .3);
      for (let i = 0; i < 4; i++) {
        const m = Hero.slashFx(R, color); m.position.set(P.x, 1.1, P.z); m.rotation.y = i * Math.PI / 2; world.scene.add(m); fx.push({ m, life: .34, max: .34, arc: true });
      }
      P.swingT = SWING; P.inv = Math.max(P.inv, .5); Sound.sfx.slash();
      if (boss && Math.hypot(boss.x - P.x, boss.z - P.z) < R + boss.r) hitBoss(3);
    }
  }
  function updateSkill(dt) {
    skillCd = Math.max(0, skillCd - dt);
    P.shield = Math.max(0, P.shield - dt);
    if (P.shield > 0) {
      if (!shield) {
        shield = new T.Mesh(new T.SphereGeometry(1.7, 24, 16), new T.MeshBasicMaterial({ color: P.model.color, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
        world.scene.add(shield);
      }
      shield.position.set(P.x, 1.35, P.z);
      shield.material.opacity = P.shield < 1 && (time * 10 | 0) % 2 ? .08 : .22 + Math.sin(time * 8) * .04;
      strike((x, z, extra) => Math.hypot(x - P.x, z - P.z) < .8 + extra);
    } else if (shield) { world.scene.remove(shield); shield.geometry.dispose(); shield.material.dispose(); shield = null; }
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i]; o.life -= dt; o.x += o.vx * dt; o.z += o.vz * dt; o.g.position.set(o.x, 1.1, o.z);
      strike((x, z, extra) => Math.hypot(x - o.x, z - o.z) < .8 + extra);
      if (boss && Math.hypot(boss.x - o.x, boss.z - o.z) < boss.r + .3) { hitBoss(1); o.life = 0; }
      if (o.life <= 0) { burst(o.x, 1.1, o.z, P.model.color, 6); world.scene.remove(o.g); orbs.splice(i, 1); }
    }
    // jejak kosmetik dari toko
    const trail = save.trail && Progress.TRAILS.find(t => t.id === save.trail);
    trailT -= dt;
    if (trail && trailT <= 0 && Math.hypot(vel.x, vel.z) > 1.5) {
      trailT = .06;
      const m = glowSprite(trail.color, rnd(.5, .9), .9); m.position.set(P.x + rnd(-.3, .3), rnd(.15, .7), P.z + rnd(-.3, .3)); world.scene.add(m);
      fx.push({ m, life: .55, max: .55, fade: true });
    }
  }

  // ---------- bos ----------
  function targetReached() {
    if (!Progress.isBoss(level)) { openPortal(); return; }
    const p = findSpot();
    clearAround(p, 3.2);
    boss = Boss.create(world.theme, level, p.x, p.z); world.scene.add(boss.g, boss.ring);
    if (timeLeft > 0) timeLeft += 60;
    $('bossName').textContent = boss.name; updateBossBar(); $('bossBar').classList.remove('hidden');
    shake = .6; Sound.sfx.hurt(); setFace('kaget', 2);
    toast('Penjaga · muncul!', 'danger', 3);
  }
  const updateBossBar = () => { $('bossFill').style.width = boss.hp / boss.max * 100 + '%'; };
  function hitBoss(n) {
    if (!boss) return;
    const before = boss.hp, dead = boss.damage(n);
    if (boss.hp === before) return;
    burst(boss.x, 2, boss.z, boss.color, 10); Sound.sfx.smash(); updateBossBar();
    if (!dead) return;
    const home = boss.home;
    for (let i = 0; i < 4; i++) burst(boss.x, 1 + i * .6, boss.z, boss.color, 18);
    removeBoss();
    openPortal(Math.hypot(home.x - P.x, home.z - P.z) > 5 ? home : null);
  }
  function removeBoss() {
    if (boss) {
      for (const o of [boss.g, boss.ring]) { world.scene.remove(o); o.traverse(c => { c.geometry?.dispose(); c.material?.dispose(); }); }
      boss = null;
    }
    $('bossBar').classList.add('hidden');
  }
  function updateBoss(dt) {
    if (!boss) return;
    boss.update(dt, time, {
      px: P.x, pz: P.z,
      solid: (x, z, r) => world.solidAt(x, z, r),
      hurt: (x, z) => hurt(x, z),
      slam: (x, z, radius) => {
        shake = .5; Sound.sfx.smash(); ringFx(x, z, radius + .8, 0xff8a5a);
        burst(x, .3, z, boss.color, 16);
        if (Math.hypot(P.x - x, P.z - z) < radius) hurt(x, z);
      },
    });
  }

  const RADAR_CD = 300; // cooldown radar: 5 menit
  const radarMax = () => RADAR_CD - save.up.radar * 60;
  const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function useRadar() {
    if (state !== 'play') return;
    if (radar.cd > 0) { toast(`Radar · ${clock(Math.ceil(radar.cd))}`, 'danger'); return; }
    let best = null, bd = 1e9;
    const all = portal ? [portal] : boss ? [boss] : [...coins, ...buried, ...world.breakables.filter(b => b.coin && !b.dead)];
    for (const c of all) { const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < bd) { bd = d; best = c; } }
    if (!best) return;
    radar.cd = radarMax(); radar.t = 2.8; radar.target = { x: best.x, z: best.z };
    Sound.sfx.radar(); setFace('serius', 2);
    toast(bd < 8 ? 'Koin · sangat dekat' : 'Ikuti · panah', 'near');
    updateHud();
  }
  function dash() { if (state === 'play' && P.dashCd <= 0) { P.dash = .22; P.dashCd = 1.1; } }
  function hurt(fromX, fromZ) {
    if (P.inv > 0 || P.shield > 0 || state !== 'play') return;
    hits++; P.hp--; P.inv = 1.6; shake = .35; Sound.sfx.hurt(); setFace('sakit', 1.4);
    $('tint').classList.add('hurt'); setTimeout(() => $('tint').classList.remove('hurt'), 280);
    const d = Math.hypot(P.x - fromX, P.z - fromZ) || 1;
    move((P.x - fromX) / d * 1.2, (P.z - fromZ) / d * 1.2);
    updateHud();
    if (P.hp <= 0) lose('Kamu pingsan!');
  }
  function move(dx, dz) {
    const steps = Math.ceil(Math.hypot(dx, dz) / .2) || 1;
    for (let i = 0; i < steps; i++) {
      if (!world.solidAt(P.x + dx / steps, P.z, .42)) P.x += dx / steps;
      if (!world.solidAt(P.x, P.z + dz / steps, .42)) P.z += dz / steps;
    }
  }

  // ---------- musuh ----------
  function makeEnemy(theme) {
    const g = new T.Group(); let color;
    const eye = new T.MeshBasicMaterial({ color: theme === 1 ? 0xff2a2a : theme === 5 ? 0xfff2a0 : 0x101018 });
    const addEyes = (y, z) => { for (const x of [-.17, .17]) { const e = new T.Mesh(new T.SphereGeometry(.08, 8, 6), eye); e.position.set(x, y, z); g.add(e); } };
    if (theme === 0) {        // slime hutan
      color = 0x7be03a;
      const b = new T.Mesh(new T.SphereGeometry(.6, 20, 14), new T.MeshStandardMaterial({ color, roughness: .15, metalness: .1, transparent: true, opacity: .85 }));
      b.scale.y = .75; b.position.y = .45; b.castShadow = true; g.add(b); addEyes(.6, .52);
    } else if (theme === 1) { // drone kota
      color = 0x8a93a5;
      const m = new T.MeshStandardMaterial({ color, metalness: .8, roughness: .3 });
      const b = new T.Mesh(new T.SphereGeometry(.45, 16, 12), m); b.position.y = 1; b.castShadow = true;
      const ring = new T.Mesh(new T.TorusGeometry(.7, .06, 8, 24).rotateX(Math.PI / 2), m); ring.position.y = 1;
      g.add(b, ring); addEyes(1.05, .42);
    } else if (theme === 3) { // kalajengking gurun
      color = 0xa8481f;
      const m = new T.MeshStandardMaterial({ color, roughness: .4, metalness: .2 });
      const part = (r, x, y, z, sy = .7) => { const b = new T.Mesh(new T.SphereGeometry(r, 12, 8), m); b.position.set(x, y, z); b.scale.y = sy; b.castShadow = true; g.add(b); };
      part(.45, 0, .35, 0); part(.3, 0, .38, .42);
      for (let i = 1; i <= 4; i++) part(.22 - i * .025, 0, .35 + i * i * .07, -.3 - i * .24 + i * i * .045, 1);
      for (const x of [-1, 1]) { part(.2, x * .55, .3, .65); for (let i = 0; i < 3; i++) { const l = new T.Mesh(new T.BoxGeometry(.55, .07, .09), m); l.position.set(x * .55, .22, -.3 + i * .28); l.rotation.z = -x * .45; g.add(l); } }
      addEyes(.52, .66);
    } else if (theme === 4) { // hantu salju
      color = 0xdff4ff;
      const m = new T.MeshStandardMaterial({ color, roughness: .6, emissive: 0x1b3550 });
      for (const [r, y] of [[.55, .5], [.4, 1.2]]) { const b = new T.Mesh(new T.IcosahedronGeometry(r, 1), m); b.position.y = y; b.castShadow = true; g.add(b); }
      for (const x of [-.25, .25]) { const h = new T.Mesh(new T.ConeGeometry(.1, .45, 6), new T.MeshStandardMaterial({ color: 0x6fc8ff, metalness: .4, roughness: .15 })); h.position.set(x, 1.65, 0); h.rotation.z = -x; g.add(h); }
      addEyes(1.25, .37);
    } else if (theme === 5) { // roh api
      color = 0xff5a14;
      const b = new T.Mesh(new T.IcosahedronGeometry(.5, 1), new T.MeshBasicMaterial({ color })); b.position.y = .8; g.add(b);
      for (let i = 0; i < 6; i++) { const f = new T.Mesh(new T.ConeGeometry(.17, .7, 6), new T.MeshBasicMaterial({ color: i % 2 ? 0xffb020 : 0xff3b10, transparent: true, opacity: .85 })); f.position.set(Math.cos(i) * .3, 1.25, Math.sin(i) * .3); g.add(f); }
      addEyes(.85, .48);
    } else {                  // ubur-ubur
      color = 0xff7ad9;
      const m = new T.MeshStandardMaterial({ color, emissive: 0x7a1f66, transparent: true, opacity: .72, roughness: .2, side: T.DoubleSide });
      const b = new T.Mesh(new T.SphereGeometry(.6, 20, 10, 0, 6.3, 0, 1.75), m); b.position.y = 1.05; g.add(b);
      for (let i = 0; i < 7; i++) { const t = new T.Mesh(new T.CylinderGeometry(.035, .01, .95, 5), m); t.position.set(Math.cos(i) * .35, .55, Math.sin(i) * .35); g.add(t); }
      addEyes(1.2, .55);
    }
    const p = world.freeSpot(.8, 3, 13); g.position.set(p.x, 0, p.z); world.scene.add(g);
    return { g, x: p.x, z: p.z, color, a: rnd(0, 6.3), t: 0, phase: rnd(0, 6) };
  }
  function updateEnemies(dt) {
    const speed = Math.min(2 + level * .22, 4.6), sight = Math.min(6 + level * .4, 11);
    for (const e of enemies) {
      const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz);
      let vx, vz;
      if (d < sight) { vx = dx / d * speed; vz = dz / d * speed; }
      else { e.t -= dt; if (e.t <= 0) { e.t = rnd(1, 3); e.a = rnd(0, 6.3); } vx = Math.cos(e.a) * speed * .45; vz = Math.sin(e.a) * speed * .45; }
      if (!world.solidAt(e.x + vx * dt, e.z, .45)) e.x += vx * dt; else e.t = 0;
      if (!world.solidAt(e.x, e.z + vz * dt, .45)) e.z += vz * dt; else e.t = 0;
      const hop = Math.abs(Math.sin(time * 5 + e.phase));
      e.g.position.set(e.x, world.theme === 0 ? hop * .25 : Math.sin(time * 3 + e.phase) * .18, e.z);
      if (world.theme === 0 || world.theme === 5) e.g.scale.set(1.1 - hop * .15, .9 + hop * .2, 1.1 - hop * .15);
      e.g.rotation.y = Math.atan2(vx, vz);
      if (d < .95) hurt(e.x, e.z);
    }
  }

  // ---------- level ----------
  function startLevel(n) {
    if (world) World.dispose(world);
    clearExtras(); backdrop = -1;
    level = n; const c = CHARS[save.char];
    world = World.build(level, save.quality);
    renderer.shadowMap.enabled = true;
    if (P) P.model.dispose(); P = makePlayer(c); world.scene.add(P.g);
    coins = []; buried = []; enemies = []; vortices = []; fx = []; portal = null;
    vel.x = vel.z = 0; $('flash').style.opacity = 0;
    got = 0; need = Math.min(10 + (level - 1) * 3, 40);
    radar = { cd: 0, t: 0, target: null };
    timeLeft = level >= 4 ? 80 + need * 11 : 0;
    world.computeReach();
    hideCoins(need + 2);
    const nEnemy = level === 1 ? 3 : Math.min(3 + level, 14);
    for (let i = 0; i < nEnemy; i++) enemies.push(makeEnemy(world.theme));
    if (world.theme === 2) {
      const vt = imgTex('vortex');
      for (let i = 0; i < Math.min(1 + (level / 3 | 0), 6); i++) {
        const p = world.freeSpot(2.4, 5, 10);
        const m = new T.Mesh(new T.PlaneGeometry(4.6, 3.6).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: vt, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
        const g = new T.Group(); g.add(m); g.position.set(p.x, .12, p.z); world.scene.add(g); vortices.push({ x: p.x, z: p.z, g });
      }
    }
    $('timer').textContent = '';
    makeMinimap(); updateHud(); setFace('biasa', 0); cameraSnap();
    $('menu').classList.add('hidden'); $('dialog').classList.add('hidden'); $('pause').classList.add('hidden'); resetJoy(); senseLv = 0; $('hud').classList.remove('hidden');
    Sound.ambient(world.theme);
    state = 'play';
    toast(Progress.isBoss(level) ? `Cari · ${need} koin, ada penjaga` : `Cari · ${need} koin`, 'info', 3);
    hits = 0; playT = 0; skillCd = 0; portalWait = 0;
    $('skillName').textContent = skillOf().name.split(' ')[0].toUpperCase();
    if (level === 1 && !save.tut) tut = Progress.tutorial(isTouch, () => { save.tut = 1; persist(); tut = null; });
  }
  function hideCoins(total) {
    const shuffle = a => a.sort(() => Math.random() - .5);
    const nBuried = Math.round(total * Math.min(.1 + level * .05, .4));
    const nBehind = Math.round(total * Math.max(.45 - level * .06, .15));
    // di balik benda besar; level tinggi memilih yang jauh dari titik awal
    const spots = shuffle(world.hideSpots.filter(s => !world.solidAt(s.x, s.z, .45) && world.reachable(s.x, s.z) && Math.hypot(s.x, s.z) > Math.min(6 + level * 2, 18)));
    let placed = 0;
    for (const s of spots) {
      if (placed >= nBehind) break;
      if (coins.some(c => Math.hypot(c.x - s.x, c.z - s.z) < 6)) continue;
      spawnCoin(s.x, s.z); placed++;
    }
    for (let i = 0; i < nBuried; i++) {
      const p = world.freeSpot(.7, 3, 8), spark = glowSprite(0xfff0a0, .7, 0);
      spark.position.set(p.x, .25, p.z); world.scene.add(spark); buried.push({ x: p.x, z: p.z, spark }); placed++;
    }
    for (const b of shuffle(world.breakables.filter(b => world.reachable(b.x, b.z)))) { if (placed >= total) break; b.coin = true; placed++; }
    while (placed < total) { // cadangan: jumlah koin selalu cukup
      const p = world.freeSpot(.7, 3, 8); spawnCoin(p.x, p.z); placed++;
    }
  }
  function findSpot() {
    // cari tempat lapang supaya gerbang tidak tertutup pohon atau gedung
    let p;
    for (let i = 0; i < 80; i++) {
      p = world.freeSpot(2.7, 6, 9);
      const dist = Math.hypot(p.x - P.x, p.z - P.z);
      if (dist > 8 && dist < 30 && [2.5, 4.5].every(d => !world.solidAt(p.x, p.z + d, 1.2))) break;
    }
    return p;
  }
  function clearAround(p, r) { // bersihkan benda di sekitar gerbang atau bos
    for (const b of world.breakables) if (!b.dead && Math.hypot(b.x - p.x, b.z - p.z) < r) removeBreakable(b, true);
  }
  // bersihkan semua sisa level sebelumnya
  function clearExtras() {
    removeBoss();
    for (const o of orbs) world?.scene.remove(o.g);
    orbs = [];
    if (shield) { world?.scene.remove(shield); shield.geometry.dispose(); shield.material.dispose(); shield = null; }
    tut?.hide(); tut = null;
  }
  function openPortal(at) {
    const p = at || findSpot();
    clearAround(p, 3.2); portalWait = .8;
    portal = Portal.create(p.x, p.z); world.scene.add(portal.g);
    for (const s of [-1.65, 1.65]) world.colliders.push({ x: p.x + s, z: p.z, r: .4 });
    shake = .5; Sound.sfx.portal(); setFace('kaget', 2);
    toast('Portal · terbuka!', 'portal', 3.5);
  }
  function enterPortal() {
    state = 'enter'; enterT = 0; enterFrom = { x: P.x, z: P.z };
    P.shield = 0; skillCd = 0; updateSkill(0); tut?.hide();
    P.inv = 0; Sound.sfx.warp(); $('arrow').style.display = 'none'; $('sense').style.display = 'none'; hideIsland();
    resetJoy();
  }
  // karakter melangkah ke tengah portal, lalu portal mengecil dan karakter ikut lenyap
  function updateEnter(dt) {
    const before = enterT; enterT += dt; time += dt; World.uTime.value = time;
    for (const u of world.updaters) u(time, dt);
    portal.update(time, dt);
    const m = Math.min(enterT / .5, 1), walkIn = m * m * (3 - 2 * m);
    P.x = enterFrom.x + (portal.x - enterFrom.x) * walkIn; P.z = enterFrom.z + (portal.z + .25 - enterFrom.z) * walkIn;
    drawPlayer(m < 1, dt);
    const k = Math.max(0, Math.min((enterT - .6) / .9, 1)), size = 1 - k * k * k;
    const swell = 1 + Math.sin(Math.min(1, k / .35) * Math.PI) * .07 * (k < .35), s = Math.max(size * swell, .001);
    P.model.warp(s); P.model.root.visible = true;
    P.g.position.y = (1 - size) * 2; P.g.scale.set(1, 1, 1);
    P.g.children[1].scale.setScalar(size); // bayangan
    portal.g.scale.setScalar(s); portal.g.position.set(portal.x, (1 - size) * 2, portal.z);
    portal.g.visible = size > .01;
    if (before < 1.5 && enterT >= 1.5) { burst(portal.x, 2, portal.z + .2, 0x8fe6ff, 16); ringFx(portal.x, portal.z, 4, 0x8fe6ff, .45); }
    updateFx(dt);
    camera.position.lerp(camPos.set(portal.x, 10, portal.z + 10), 1 - Math.exp(-2.5 * dt));
    camera.lookAt(portal.x, 1.6, portal.z);
    $('flash').style.opacity = Math.max(0, (enterT - 1.65) / .35);
    if (enterT >= 2.1) win();
  }
  function updateFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.life -= dt;
      if (f.arc) f.m.material.uniforms.p.value = Math.min(1, 1 - f.life / f.max);
      else if (f.ring) { const q = Math.min(1, 1 - f.life / f.max); f.m.scale.setScalar(.1 + f.ring * (1 - (1 - q) ** 3)); f.m.material.opacity = (1 - q) * .9; }
      else if (f.fade) { f.m.material.opacity = Math.max(0, f.life / f.max); f.m.position.y += dt * .6; }
      else { f.vy -= 12 * dt; f.m.position.x += f.vx * dt; f.m.position.y += f.vy * dt; f.m.position.z += f.vz * dt; f.m.rotation.x += dt * 8; }
      if (f.life <= 0) {
        world.scene.remove(f.m); fx.splice(i, 1);
        if (f.arc || f.ring) { f.m.geometry.dispose(); f.m.material.dispose(); } else if (f.fade) f.m.material.dispose();
      }
    }
  }
  function win() {
    state = 'over'; clearExtras(); hideIsland(); $('sense').style.display = 'none'; $('flash').style.opacity = 0; Sound.sfx.win(); Sound.stopAmbient();
    const fresh = level + 1 > save.max ? THEMES[level] : null;
    save.max = Math.max(save.max, level + 1);
    const r = Progress.finish(save, level, need, got, playT, hits); persist();
    const check = (ok, text) => `<li class="${ok ? 'ok' : ''}">${text}</li>`;
    dialog(portrait(), `Level ${level} selesai!`,
      `<span class="stars">${Progress.starText(r.stars)}</span>`
      + `<ul class="goals">${check(true, 'Selesai')}${check(r.noHit, 'Tanpa terluka')}${check(r.fast, `Di bawah ${Progress.clock(r.limit)}`)}</ul>`
      + `Waktu <b>${Progress.clock(r.time)}</b>${r.best ? ' (rekor baru)' : ''} · hadiah <b>${r.reward} koin</b>`
      + `<br>Berikutnya: <b>${MAPS[level % NMAP]}</b>` + (fresh ? `<br>Tema notifikasi baru: <b>${fresh.name}</b>` : ''),
      `Lanjut Level ${level + 1}`, () => startLevel(level + 1));
  }
  function lose(title) {
    state = 'over'; tut?.hide(); $('bossBar').classList.add('hidden'); hideIsland(); $('sense').style.display = 'none'; Sound.sfx.lose(); Sound.stopAmbient();
    dialog(portrait(), title, got >= need ? 'Penjaga portal masih terlalu kuat. Serang saat ia kelelahan.' : `Kamu baru menemukan ${got} dari ${need} koin.`, 'Coba lagi', () => startLevel(level));
  }
  function dialog(img, title, text, ok, fn, alt = true) {
    $('dlgImg').src = img; $('dlgTitle').textContent = title; $('dlgText').innerHTML = text;
    $('dlgOk').textContent = ok; $('dlgOk').onclick = () => { Sound.init(); fn(); };
    $('dlgAlt').classList.toggle('hidden', !alt); $('dialog').classList.remove('hidden');
  }
  function pause() {
    if (state !== 'play') return;
    state = 'pause'; resetJoy(); for (const k in keys) keys[k] = false;
    hideIsland(); $('sense').style.display = 'none'; senseLv = 0;
    hideIsland(); $('pLevel').textContent = `Level ${level} · ${MAPS[world.theme]}`;
    $('pFace').src = portrait();
    $('pCoin').textContent = `${got}/${need}`; $('pHp').textContent = `♥ ${P.hp}/${P.max}`; $('pRadar').textContent = radar.cd > 0 ? clock(Math.ceil(radar.cd)) : 'Siap';
    $('pTime').textContent = level >= 4 ? $('timer').textContent : '∞';
    $('pTip').textContent = pick(['Tebas semak, peti, batu, dan kerang. Koin suka ngumpet di situ.', 'Cek di balik benda besar, kamera tidak selalu melihatnya.', 'Kilauan kecil di tanah artinya ada koin terkubur.', 'Tulisan "Sangat dekat" berarti koin ada di sebelahmu.']);
    pauseLabels(); $('pause').classList.remove('hidden');
  }
  function resume() { if (state !== 'pause') return; $('themes').classList.add('hidden'); $('pause').classList.add('hidden'); state = 'play'; showLevel(); }
  function pauseLabels() {
    $('pSound').textContent = Sound.on ? 'Suara: Nyala' : 'Suara: Mati';
    $('pQuality').textContent = save.quality ? 'Grafik: HD' : 'Grafik: SD';
  }
  $('resumeBtn').onclick = () => { Sound.init(); resume(); };
  $('retryBtn').onclick = () => startLevel(level);
  $('pSound').onclick = () => { Sound.init(); Sound.toggle(); pauseLabels(); };
  $('pQuality').onclick = () => { save.quality = save.quality ? 0 : 1; persist(); pixelScale = 1; resize(); pauseLabels(); };
  $('quitBtn').onclick = () => toMenu();
  function toMenu() {
    state = 'menu'; clearExtras(); Sound.stopAmbient(); Sound.ambient(6); $('timer').textContent = ''; $('themes').classList.add('hidden');
    $('dialog').classList.add('hidden'); $('pause').classList.add('hidden'); hideIsland(); $('hud').classList.add('hidden'); $('menu').classList.remove('hidden'); $('flash').style.opacity = 0; selLevel = 0; backdrop = -1; buildMenu();
  }

  // ---------- UI ----------
  // bagian setelah tanda "·" diberi warna aksen tema
  function paint(el, msg) {
    const [head, ...tail] = msg.split(' · ');
    el.textContent = head;
    if (tail.length) { const em = document.createElement('em'); em.textContent = tail.join(' · '); el.append(' · ', em); }
  }
  // Satu kotak di atas: menampilkan level, lalu berganti teks saat ada notifikasi
  function island(msg, type, extra = '') {
    const t = $('toast');
    paint($('nMsg'), msg); t.dataset.type = type;
    t.className = `nt nt-${theme().id} on${extra}`;
  }
  function toast(msg, type = 'info', s = 2.2) {
    const m = $('nMsg'); island(msg, type);
    m.classList.remove('swap'); void m.offsetWidth; m.classList.add('swap'); toastT = s;
  }
  function showLevel() { toastT = 0; island(`Level ${level} · ${MAPS[world.theme]}`, 'info'); }
  function hideIsland() { toastT = 0; $('toast').classList.remove('on'); }
  // tema notifikasi: tema ke-n terbuka setelah mencapai level n
  const THEMES = [{ id: 'panah', name: 'Panah Biru' }, { id: 'daun', name: 'Daun Rimba' }, { id: 'kristal', name: 'Kristal Es' },
    { id: 'api', name: 'Api Ungu' }, { id: 'bara', name: 'Bara Merah' }, { id: 'mahkota', name: 'Mahkota Emas' }];
  const unlocked = i => UNLOCK_ALL || save.max >= i + 1;
  const theme = () => THEMES[unlocked(save.notif) && THEMES[save.notif] ? save.notif : 0];
  function buildThemes() {
    $('themeList').innerHTML = '';
    THEMES.forEach((t, i) => {
      const b = document.createElement('button'), open = unlocked(i), on = t === theme();
      b.innerHTML = `<span class="nt nt-${t.id}"><span>Level ${i + 1} · <em>${MAPS[i]}</em></span></span><b>${t.name}</b><small>${!open ? `Terbuka di level ${i + 1}` : on ? 'Dipakai' : 'Pilih'}</small>`;
      b.className = (on ? 'sel' : '') + (open ? '' : ' locked');
      b.onclick = () => {
        Sound.init();
        if (!open) { toast(`Selesaikan level ${i} dulu`, 'danger'); return; }
        save.notif = i; persist(); Sound.sfx.select(); buildThemes(); toast('Tema dipakai', 'coin');
      };
      $('themeList').append(b);
    });
  }
  const openThemes = () => { buildThemes(); $('themes').classList.remove('hidden'); };
  $('themeBtn').onclick = openThemes; $('pTheme').onclick = openThemes;
  $('themeClose').onclick = () => $('themes').classList.add('hidden');
  const toScreen = (x, y, z) => { arrowV.set(x, y, z).project(camera); return [(arrowV.x + 1) / 2 * innerWidth, (1 - arrowV.y) / 2 * innerHeight]; };
  // "+1" melayang lalu koin terbang ke penghitung
  function coinFx(x, z) {
    const [sx, sy] = toScreen(x, 1.2, z), r = document.querySelector('.coin-ic').getBoundingClientRect();
    const tx = r.left + r.width / 2, ty = r.top + r.height / 2;
    const add = (cls, text) => { const e = document.createElement('div'); e.className = cls; e.textContent = text; document.body.append(e); return e; };
    const plus = add('plus', '+1');
    plus.animate([{ transform: `translate(${sx}px,${sy}px) scale(.5)`, opacity: 0 }, { transform: `translate(${sx}px,${sy - 40}px) scale(1.3)`, opacity: 1, offset: .3 }, { transform: `translate(${sx}px,${sy - 80}px) scale(1)`, opacity: 0 }], { duration: 900, easing: 'ease-out', fill: 'forwards' }).onfinish = () => plus.remove();
    for (let i = 0; i < 1; i++) {
      const c = add('flycoin', '');
      c.animate([{ transform: `translate(${sx}px,${sy}px)` }, { transform: `translate(${sx + rnd(-70, 70)}px,${sy + rnd(-90, -20)}px) scale(1.2)`, offset: .35 }, { transform: `translate(${tx}px,${ty}px) scale(.7)` }],
        { duration: 650, delay: i * 70, easing: 'ease-in-out', fill: 'both' }).onfinish = () => {
        c.remove(); const el = document.querySelector('.coins'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
      };
    }
  }
  // gelembung di atas kepala saat dekat koin tersembunyi
  let senseLv = 0, senseSay = 0;
  function updateSense(dt) {
    let d = 1e9;
    if (!portal && !boss) for (const list of [coins, buried, world.breakables]) for (const c of list) if (list !== world.breakables || (c.coin && !c.dead)) d = Math.min(d, Math.hypot(c.x - P.x, c.z - P.z));
    const range = Math.max(6.5 - level * .35, 3.5), lv = d < range * .5 ? 2 : d < range ? 1 : 0;
    senseSay = Math.max(0, senseSay - dt);
    const el = $('sense');
    if (!lv) { el.style.display = 'none'; senseLv = 0; return; }
    if (lv !== senseLv) {
      el.firstElementChild.innerHTML = `<span>${lv === 2 ? 'Sangat dekat' : 'Ada koin'}</span>`;
      el.firstElementChild.className = `nt nt-${theme().id}`; el.firstElementChild.dataset.type = lv === 2 ? 'coin' : 'near';
      if (lv === 2 && !senseSay) { Sound.sfx.near(); setFace('kaget', 1.2); senseSay = 6; }
      senseLv = lv;
    }
    const [x, y] = toScreen(P.x, 3.9, P.z);
    el.style.display = 'block'; el.style.transform = `translate(${x}px,${y}px)`;
  }
  const portrait = () => A.faces[CHARS[save.char].id];
  function setFace(n, s) { $('face').src = portrait(); $('face').dataset.mood = n; faceT = s; }
  function updateHud() {
    $('hearts').innerHTML = Array.from({ length: P.max }, (_, i) => `<span class="${i < P.hp ? '' : 'off'}">♥</span>`).join('');
    $('coinText').textContent = `${got} / ${need}`;
    $('coinBar').firstElementChild.style.width = Math.min(got / need, 1) * 100 + '%';
  }
  function makeMinimap() {
    mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = 150;
    const g = mapBase.getContext('2d'), k = 150 / world.size, h = world.half;
    g.drawImage(world.groundCanvas, 0, 0, 150, 150);
    g.fillStyle = world.mapColor.block;
    for (const c of world.colliders) {
      if (c.r !== undefined) { g.beginPath(); g.arc((c.x + h) * k, (c.z + h) * k, Math.max(c.r * k, 1.2), 0, 6.3); g.fill(); }
      else g.fillRect((c.x - c.hw + h) * k, (c.z - c.hd + h) * k, c.hw * 2 * k, c.hd * 2 * k);
    }
    seen = document.createElement('canvas'); seen.width = seen.height = 150;
    const s = seen.getContext('2d'); s.fillStyle = 'rgba(4,8,18,.82)'; s.fillRect(0, 0, 150, 150);
  }
  function drawMinimap() {
    const g = $('minimap').getContext('2d'), k = 150 / world.size, h = world.half, px = (P.x + h) * k, pz = (P.z + h) * k;
    const s = seen.getContext('2d'); s.globalCompositeOperation = 'destination-out';
    s.beginPath(); s.arc(px, pz, 8 * k, 0, 6.3); s.fill(); s.globalCompositeOperation = 'source-over';
    g.drawImage(mapBase, 0, 0); g.drawImage(seen, 0, 0);
    if (portal) { g.fillStyle = '#5cd6ff'; g.beginPath(); g.arc((portal.x + h) * k, (portal.z + h) * k, 4 + Math.sin(time * 6), 0, 6.3); g.fill(); }
    if (boss) { g.fillStyle = '#ff4256'; g.beginPath(); g.arc((boss.x + h) * k, (boss.z + h) * k, 5, 0, 6.3); g.fill(); }
    g.fillStyle = '#fff'; g.strokeStyle = '#2f6bff'; g.lineWidth = 2; g.beginPath(); g.arc(px, pz, 3.5, 0, 6.3); g.fill(); g.stroke();
  }
  const arrowV = new T.Vector3();
  function updateArrow() {
    const t = portal || boss || (radar.t > 0 ? radar.target : null);
    if (!t || ((portal || boss) && Math.hypot(t.x - P.x, t.z - P.z) < 5)) { $('arrow').style.display = 'none'; return; }
    const a = Math.atan2(t.z - P.z, t.x - P.x);
    arrowV.set(P.x + Math.cos(a) * 2.8, .6, P.z + Math.sin(a) * 2.8).project(camera);
    const s = $('arrow').style; s.display = 'block'; s.color = portal ? '#7fe0ff' : boss ? '#ff6a78' : '#ffd25a';
    s.transform = `translate(${(arrowV.x + 1) / 2 * innerWidth - 17}px,${(1 - arrowV.y) / 2 * innerHeight - 22}px) rotate(${Math.atan2(Math.sin(a) * .8, Math.cos(a))}rad)`;
  }
  const svg = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>'),
    sound: svg('<path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6"/>'),
    mute: svg('<path d="M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6"/>'),
  };
  const ROLES = ['Ksatria Biru', 'Pemburu Bayangan', 'Penyihir Ungu', 'Paladin Cahaya', 'Penari Pedang'];
  let selLevel = 0, backdrop = -1;
  // map 3D bergerak sebagai latar lobi, mengikuti level yang dipilih
  function showBackdrop(n) {
    const theme = (n - 1) % NMAP;
    if (backdrop === theme) return;
    if (world) World.dispose(world);
    world = World.build(n, save.quality); backdrop = theme;
  }
  function updateMenu(dt) {
    time += dt; World.uTime.value = time;
    const a = time * .06, x = Math.sin(a) * 7, z = Math.cos(a * .7) * 5;
    world.focus.x = x; world.focus.z = z;
    for (const u of world.updaters) u(time, dt);
    camera.position.set(x + Math.sin(a * 1.7) * 5, 14, z + 15);
    camera.lookAt(x, 1, z);
    world.sun.position.set(x + 12, 22, z + 9); world.sun.target.position.set(x, 0, z);
  }
  function buildMenu() {
    const open = UNLOCK_ALL ? Math.max(save.max, NMAP) : save.max;
    selLevel = Math.min(selLevel || save.max, open);
    const c = CHARS[save.char];
    $('menu').dataset.hero = c.id;
    const shown = `${c.id}:${peek ?? skinOf(c.id)}`;
    if ($('menu').dataset.shown !== shown) {
      // gambar lama mengecil ke dalam cahaya, lalu yang baru muncul
      const first = !$('menu').dataset.shown, stage = $('stage');
      $('menu').dataset.shown = shown; viewHold = 0; clearTimeout(swapT);
      stage.classList.remove('swap'); if (!first) stage.classList.add('leave');
      swapT = setTimeout(() => {
        setView(0); stage.classList.remove('leave'); stage.classList.add('swap');
        swapT = setTimeout(() => stage.classList.remove('swap'), 600);
      }, first ? 0 : 240);
    }
    buildSkins(c);
    $('charName').textContent = $('bigName').textContent = c.name;
    $('charRole').textContent = ROLES[save.char];
    $('charDesc').textContent = c.desc;
    $('charSkill').innerHTML = `<b>${skillOf().name}</b> ${skillOf().desc}`;
    const stats = [['Nyawa', c.hp + save.up.hp, 9], ['Kecepatan', c.speed, 7.3], ['Jangkauan', c.range, 2.8], ['Magnet koin', c.magnet, 2.6]];
    $('stats').innerHTML = stats.map(([n, v, max]) => `<div><span>${n}</span><i><b style="width:${Math.round(v / max * 100)}%"></b></i><em>${v}</em></div>`).join('');

    $('chars').innerHTML = '';
    CHARS.forEach((h, i) => {
      const b = document.createElement('button'), cv = document.createElement('canvas'), sp = document.createElement('span');
      // potret wajah
      cv.width = cv.height = 176; cv.getContext('2d').drawImage(faceImg[h.id], 0, 0, 176, 176);
      sp.textContent = h.name; b.append(cv, sp); b.className = i === save.char ? 'sel' : '';
      b.onclick = () => { if (save.char === i) return; save.char = i; peek = null; persist(); Sound.init(); Sound.sfx.select(); buildMenu(); };
      $('chars').append(b);
    });

    $('levels').innerHTML = '';
    for (let i = 1; i <= Math.max(NMAP, open + 1); i++) {
      const b = document.createElement('button'), locked = i > open;
      b.innerHTML = `<img src="${A.thumbs[(i - 1) % NMAP]}" alt=""><span><small>Level ${i} · ${Math.min(10 + (i - 1) * 3, 40)} koin${Progress.isBoss(i) ? ' · bos' : ''}</small>${MAPS[(i - 1) % NMAP]}${save.rec[i] ? `<em>${Progress.starText(save.rec[i].s)} ${Progress.clock(save.rec[i].t)}</em>` : ''}</span>${locked ? `<u>${ICON.lock}</u>` : ''}`;
      b.className = (i === selLevel ? 'sel' : '') + (locked ? ' locked' : '');
      b.setAttribute('aria-disabled', locked);
      b.onclick = () => {
        Sound.init();
        if (locked) { toast(`Selesaikan level ${i - 1} dulu`, 'danger'); return; }
        selLevel = i; Sound.sfx.select(); buildMenu();
      };
      $('levels').append(b);
    }
    const sel = $('levels').children[selLevel - 1], list = $('levels');
    list.scrollTop = sel.offsetTop - (list.clientHeight - sel.offsetHeight) / 2;
    $('bestLevel').textContent = save.max; $('wallet').textContent = save.coins;
    $('playSub').textContent = `Level ${selLevel} · ${MAPS[(selLevel - 1) % NMAP]}`;
    $('qualityBtn').textContent = save.quality ? 'HD' : 'SD';
    $('soundBtn').innerHTML = Sound.on ? ICON.sound : ICON.mute;
    showBackdrop(selLevel);
  }
  // pose karakter di panggung: berganti sendiri, bisa dipilih
  const VIEWS = ['Depan', 'Samping', 'Belakang', 'Serang'];
  let view = 0, viewHold = 0, peek = null, swapT = 0, artToken = 0;
  function setView(n) {
    view = n;
    const c = CHARS[save.char], img = $('heroArt'), token = ++artToken;
    Skin.art(A.show[c.id][n], c.id, peek ?? skinOf(c.id), n).then(src => {
      if (token !== artToken) return;
      img.src = src; img.alt = `${c.name}, ${VIEWS[n]}`;
      img.classList.remove('turn'); void img.offsetWidth; img.classList.add('turn');
    });
    [...$('views').children].forEach((b, i) => b.classList.toggle('sel', i === n));
  }
  // skin bisa dilihat walau terkunci, tapi baru bisa dipakai setelah levelnya tercapai
  function buildSkins(c) {
    const box = $('skins'), seen = peek ?? skinOf(c.id); box.innerHTML = '';
    Skin.LIST.forEach((t, i) => {
      const b = document.createElement('button'), open = skinOpen(i);
      b.innerHTML = `<b>${t.name}</b><small>${!open ? `Level ${t.level}` : i === skinOf(c.id) ? 'Dipakai' : 'Pakai'}</small>`;
      b.className = (i === seen ? 'sel' : '') + (open ? '' : ' locked');
      b.style.setProperty('--skin', t.color ? Skin.css(t.color) : 'var(--aura)');
      b.onclick = () => {
        Sound.init(); Sound.sfx.select();
        if (open) { save.skin[c.id] = i; peek = null; persist(); }
        else { peek = i; toast(`Skin ${t.name} · terbuka di level ${t.level}`, 'info'); }
        buildMenu();
      };
      box.append(b);
    });
  }
  VIEWS.forEach((v, i) => {
    const b = document.createElement('button'); b.textContent = v;
    b.onclick = () => { Sound.init(); Sound.sfx.select(); setView(i); viewHold = 4; };
    $('views').append(b);
  });
  setInterval(() => {
    if (state !== 'menu' || !$('intro').classList.contains('hidden')) return;
    if (viewHold > 0) viewHold--; else setView((view + 1) % VIEWS.length);
  }, 1800);

  // ---------- animasi pembuka ----------
  let introStep = 0, introTimers = [];
  function buildIntro() {
    const cast = $('cast');
    CHARS.forEach((h, i) => {
      const d = document.createElement('div'); d.className = `runner r${i}`;
      d.innerHTML = '<i></i>'; d.firstChild.style.backgroundImage = `url(${A.chars[h.id]})`; cast.append(d);
    });
    const later = (ms, fn) => introTimers.push(setTimeout(fn, ms));
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) { finishIntro(); return; }
    later(2000, () => $('intro').classList.add('arrived'));
    later(2700, () => $('intro').classList.add('strike'));
    later(3200, finishIntro);
  }
  function finishIntro() {
    introTimers.forEach(clearTimeout); introStep = 1;
    $('intro').classList.add('arrived', 'ready'); $('intro').classList.remove('strike');
  }
  // ketukan pertama melompati animasi, ketukan berikutnya masuk ke lobi
  function tapIntro() {
    if ($('intro').classList.contains('hidden') || introStep === 2) return;
    Sound.init();
    if (!introStep) { finishIntro(); return; }
    introStep = 2; Sound.ambient(6); Sound.sfx.portal(); if (isTouch) goLandscape();
    $('intro').classList.add('out'); $('menu').classList.add('enter');
    setTimeout(() => $('intro').classList.add('hidden'), 650);
  }
  $('intro').onclick = tapIntro;
  const TIPS = ['Tebas semak dan peti, koin sering bersembunyi di dalamnya.', 'Lihat di balik gedung dan mobil. Awas kendaraan yang lewat!', 'Jauhi pusaran air, dan buka kerang untuk mencari koin.',
    'Pasir hisap membuatmu lambat. Cek di balik piramida.', 'Danau es sangat licin. Coba tebas boneka salju.', 'Jangan injak lava. Kristal ungu bisa menyimpan koin.'];
  const isTouch = matchMedia('(pointer:coarse)').matches;
  // HP: layar penuh lalu kunci mendatar (tidak semua browser mendukung, mis. Safari iPhone)
  async function goLandscape() {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      await screen.orientation.lock('landscape');
      return true;
    } catch (e) { return false; }
  }
  function play() {
    if (state !== 'menu' || !$('intro').classList.contains('hidden')) return;
    Sound.init(); if (isTouch) goLandscape();
    const theme = (selLevel - 1) % NMAP;
    $('splashImg').src = A.thumbs[theme]; $('splashMap').textContent = MAPS[theme];
    $('splashLv').textContent = `Level ${selLevel} · cari ${Math.min(10 + (selLevel - 1) * 3, 40)} koin`;
    $('splashTip').textContent = TIPS[theme];
    state = 'loading'; Sound.sfx.portal(); $('splash').classList.remove('hidden');
    setTimeout(() => {
      pixelScale = 1; resize(); startLevel(selLevel);
      $('splash').classList.add('hidden');
      if (portraitPhone.matches) pause();
    }, 1600);
  }
  const portraitPhone = matchMedia('(orientation:portrait) and (pointer:coarse)');
  portraitPhone.addEventListener('change', e => { if (e.matches) pause(); });
  $('rotateBtn').onclick = async () => {
    if (!await goLandscape()) $('rotateMsg').textContent = 'Browser ini tidak bisa memutar otomatis. Aktifkan putar layar di HP, lalu miringkan HP.';
  };
  // lingkaran rune di panggung karakter (senada dengan portal)
  (() => {
    const g = $('runes').getContext('2d');
    g.translate(256, 256); g.strokeStyle = '#fff'; g.fillStyle = '#fff';
    for (const [r, w] of [[244, 7], [222, 2], [164, 5], [70, 3]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 6.3); g.stroke(); }
    g.lineWidth = 4;
    for (let k = 0; k < 2; k++) { g.beginPath(); for (let i = 0; i <= 3; i++) { const a = i * 2.094 + k * 1.047; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 164, Math.sin(a) * 164); } g.stroke(); }
    g.font = 'bold 34px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 20; i++) { g.save(); g.rotate(i / 20 * 6.283); g.fillText('ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗ'[i], 0, -193); g.restore(); }
  })();
  $('playBtn').onclick = play;
  const say = msg => toast(msg, 'danger');
  $('shopBtn').onclick = () => { Sound.init(); Progress.buildShop(save, () => { persist(); Sound.sfx.coin(); buildMenu(); }, say); $('shop').classList.remove('hidden'); };
  $('shopClose').onclick = () => $('shop').classList.add('hidden');
  $('qualityBtn').onclick = () => { save.quality = save.quality ? 0 : 1; persist(); resize(); backdrop = -1; buildMenu(); toast(save.quality ? 'Grafik: HD' : 'Grafik: SD'); };
  $('soundBtn').onclick = () => { Sound.init(); Sound.toggle(); buildMenu(); };
  $('fullBtn').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); };
  $('helpBtn').onclick = () => $('help').classList.remove('hidden');
  $('helpClose').onclick = () => $('help').classList.add('hidden');
  $('dlgAlt').onclick = toMenu;
  // bunga api beterbangan di lobi
  $('embers').innerHTML = Array.from({ length: 30 }, () => `<i style="left:${rnd(0, 100)}%;animation-duration:${rnd(6, 14)}s;animation-delay:-${rnd(0, 14)}s;--s:${rnd(2, 6)}px"></i>`).join('');

  // ---------- kontrol: keyboard, mouse, sentuh, gamepad ----------
  const keys = {}, joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  addEventListener('keydown', e => {
    keys[e.code] = true;
    if (!$('intro').classList.contains('hidden')) { e.preventDefault(); if (!e.repeat) tapIntro(); return; }
    if (state === 'menu' && e.code === 'Enter' && !e.repeat && ['themes', 'shop', 'help'].every(id => $(id).classList.contains('hidden'))) { e.preventDefault(); play(); return; }
    if (state === 'pause' && (e.code === 'Escape' || e.code === 'KeyP')) { resume(); return; }
    if (state === 'play') {
      if (e.code === 'Space' || e.code === 'KeyJ') { e.preventDefault(); attack(); }
      if (e.code === 'KeyE' || e.code === 'KeyQ') useRadar();
      if ((e.code === 'KeyF' || e.code === 'KeyL') && !e.repeat) skill();
      if (e.code.startsWith('Shift') || e.code === 'KeyK') dash();
      if (e.code === 'Escape' || e.code === 'KeyP') pause();
    }
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  // sebagian HP menghentikan audio; sentuhan berikutnya menyalakannya lagi
  addEventListener('pointerdown', () => { if (!$('intro').classList.contains('hidden')) return; Sound.init(); });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('wheel', e => { zoom = T.MathUtils.clamp(zoom + e.deltaY * .001, .7, 1.4); }, { passive: true });
  const cv = $('game');
  cv.addEventListener('pointerdown', e => {
    if (state !== 'play') return;
    if (e.pointerType === 'mouse') { attack(); return; }
    showJoy();
    if (joy.id === null && e.clientX < innerWidth * .55) {
      // analog pindah ke titik sentuh, kembali ke tempatnya saat dilepas
      joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0;
      const s = $('joy').style; s.left = e.clientX + 'px'; s.top = e.clientY + 'px'; $('joy').classList.add('active');
    }
  });
  const showJoy = () => $('joy').classList.add('show');
  if (matchMedia('(pointer:coarse)').matches) showJoy();
  function resetJoy() {
    joy.id = null; joy.x = joy.y = 0;
    const j = $('joy'); j.classList.remove('active'); j.style.left = j.style.top = ''; $('knob').style.transform = '';
  }
  addEventListener('pointermove', e => {
    if (e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const d = Math.hypot(dx, dy), m = 46;
    if (d > m) { dx *= m / d; dy *= m / d; }
    joy.x = dx / m; joy.y = dy / m; $('knob').style.transform = `translate(${dx}px,${dy}px)`;
  });
  const endJoy = e => { if (e.pointerId === joy.id) resetJoy(); };
  addEventListener('pointerup', endJoy); addEventListener('pointercancel', endJoy);
  addEventListener('contextmenu', e => e.preventDefault());
  for (const [id, fn] of [['atkBtn', attack], ['radarBtn', useRadar], ['dashBtn', dash], ['skillBtn', skill], ['pauseBtn', pause]])
    $(id).addEventListener('pointerdown', e => { e.preventDefault(); fn(); });
  const padPrev = [];
  function readInput() {
    let x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    let z = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    x += joy.x; z += joy.y;
    const pad = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean);
    if (pad) {
      if (Math.hypot(pad.axes[0], pad.axes[1]) > .2) { x += pad.axes[0]; z += pad.axes[1]; }
      for (const [b, fn] of [[0, attack], [1, dash], [2, useRadar], [3, skill], [9, pause]]) { const on = pad.buttons[b]?.pressed; if (on && !padPrev[b]) fn(); padPrev[b] = on; }
    }
    const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
    return [x, z];
  }

  // ---------- kamera ----------
  const camPos = new T.Vector3();
  function cameraTarget() {
    const k = zoom * (camera.aspect < 1 ? 1.3 : 1);
    return camPos.set(P.x, 15.5 * k, P.z + 11.5 * k);
  }
  function cameraSnap() { camera.position.copy(cameraTarget()); camera.lookAt(P.x, .8, P.z); }

  // ---------- loop ----------
  function update(dt) {
    time += dt; World.uTime.value = time;
    for (const u of world.updaters) u(time, dt);
    let [ix, iz] = readInput();
    const moving = Math.hypot(ix, iz) > .12;
    if (moving) {
      const l = Math.hypot(ix, iz); P.dx = ix / l; P.dz = iz / l;
      tut?.event('move', P.c.speed * dt);
          }
    const boost = P.dash > 0 ? 2.4 : 1;
    const zone = world.zoneAt(P.x, P.z);
    const speed = P.c.speed * boost * (zone === 'sand' ? .45 : 1);
    let tx = moving ? ix * speed : 0, tz = moving ? iz * speed : 0;
    if (!moving && P.dash > 0) { tx = P.dx * speed; tz = P.dz * speed; }
    const grip = zone === 'ice' ? 1 - Math.exp(-2.2 * dt) : 1 - Math.exp(-16 * dt); // es: licin, ada sisa luncuran
    vel.x += (tx - vel.x) * grip; vel.z += (tz - vel.z) * grip;
    if (Math.hypot(vel.x, vel.z) > .05) move(vel.x * dt, vel.z * dt);
    if (zone === 'lava') hurt(P.x - P.dx, P.z - P.dz);
    world.focus.x = P.x; world.focus.z = P.z;
    playT += dt; portalWait = Math.max(0, portalWait - dt);
    for (const k of ['atkT', 'atkCd', 'dash', 'dashCd', 'inv']) P[k] = Math.max(0, P[k] - dt);
    drawPlayer(moving, dt);

    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i], d = Math.hypot(c.x - P.x, c.z - P.z);
      if (c.pop > 0) c.pop -= dt;
      else if (d < P.c.magnet || c.pull) {
        if (d < .9) { collect(i); continue; }
        const q = Math.min(1, dt * (c.pull ? 7 : 6)); c.x += (P.x - c.x) * q; c.z += (P.z - c.z) * q;
      }
      c.g.position.set(c.x, .6 + Math.sin(time * 3 + c.phase) * .08 + Math.max(0, c.pop) * 2.4, c.z);
      c.g.rotation.y = time * 2.5 + c.phase;
    }
    // koin terkubur: kilau samar hanya saat pemain cukup dekat
    const hintRange = Math.max(6 - level * .3, 3.2);
    for (const b of buried) {
      const d = Math.hypot(b.x - P.x, b.z - P.z);
      b.spark.material.opacity = d < hintRange ? Math.pow(Math.max(0, Math.sin(time * 3 + b.x)), 6) : 0;
    }
    hintT -= dt;
    if (hintT <= 0 && !faceT && buried.some(b => Math.hypot(b.x - P.x, b.z - P.z) < 2.2)) { setFace('bingung', 1.5); toast('Tanah · berkilau', 'near'); hintT = 8; }

    updateSkill(dt); updateEnemies(dt); updateBoss(dt);
    for (const v of vortices) {
      v.g.rotation.y -= dt * 1.8;
      const d = Math.hypot(v.x - P.x, v.z - P.z);
      if (d < 3.2 && d > .1) move((v.x - P.x) / d * 2.4 * dt, (v.z - P.z) / d * 2.4 * dt);
      if (d < .8) hurt(v.x, v.z);
    }
    for (const c of world.cars || []) if (Math.abs(c.position.x - P.x) < 1.5 && Math.abs(c.position.z - P.z) < .9) hurt(c.position.x, c.position.z);
    updateFx(dt);
    if (portal) { portal.update(time, dt); if (state === 'play' && portalWait <= 0 && Math.abs(portal.x - P.x) < 1.2 && Math.abs(portal.z - P.z) < 1) { enterPortal(); return; } }

    radar.t = Math.max(0, radar.t - dt); radar.cd = Math.max(0, radar.cd - dt);
    if (timeLeft > 0 && state === 'play') {
      timeLeft -= dt;
      if (timeLeft <= 0) { timeLeft = .0001; lose('Waktu habis!'); }
      $('timer').textContent = `${Math.floor(timeLeft / 60)}:${String(Math.floor(timeLeft % 60)).padStart(2, '0')}`;
      $('timer').style.color = timeLeft < 30 ? '#ff6a6a' : '';
    } else if (level < 4) $('timer').textContent = '';
    if (faceT > 0 && (faceT -= dt) <= 0) { faceT = 0; setFace('biasa', 0); }

    camera.position.lerp(cameraTarget(), 1 - Math.exp(-7 * dt));
    camera.lookAt(camera.position.x, .8, camera.position.z - (camPos.z - P.z));
    if (shake > 0) { shake -= dt; camera.position.x += rnd(-shake, shake) * .5; }
    world.sun.position.set(P.x + 12, 22, P.z + 9); world.sun.target.position.set(P.x, 0, P.z);
    updateArrow(); drawMinimap(); updateSense(dt);
    $('radarBtn').style.setProperty('--cd', radar.cd / radarMax());
    $('skillBtn').style.setProperty('--cd', skillCd / skillMax()); $('skillCount').textContent = skillCd > 0 ? Math.ceil(skillCd) : '';
    $('radarCount').textContent = radar.cd > 0 ? clock(Math.ceil(radar.cd)) : ''; $('dashBtn').style.setProperty('--cd', P.dashCd / 1.1);
  }

  let last = performance.now(), slow = 0, frames = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000, dt = Math.min(raw, .05); last = now;
    if (!world) return;
    if (toastT > 0 && (toastT -= dt) <= 0) { if (state === 'play') showLevel(); else hideIsland(); }
    if (state === 'menu' || state === 'loading') updateMenu(dt);
    else if (state === 'enter') updateEnter(dt);
    else if (state === 'play') {
      update(dt);
      // resolusi otomatis turun kalau perangkat kewalahan
      slow += raw; frames++;
      if (frames >= 90) { if (slow / frames > 1 / 40 && pixelScale > .8) { pixelScale -= .15; resize(); } slow = frames = 0; }
    }
    renderer.render(world.scene, camera);
  }

  ready.then(() => {
    buildMenu(); buildIntro();
    requestAnimationFrame(frame);
  });
  // untuk pengujian otomatis
  window.__game = { enterPortal, skill, hitBoss, save, get boss() { return boss; }, get state() { return state; }, get P() { return P; }, get world() { return world; }, get coins() { return coins; }, get buried() { return buried; }, get portal() { return portal; }, get got() { return got; }, get need() { return need; }, enemies: () => enemies, startLevel, attack, renderer };
})();
