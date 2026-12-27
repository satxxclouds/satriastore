// Bintang, rekor, toko, dan tutorial
window.Progress = (() => {
  const $ = id => document.getElementById(id);
  const isBoss = level => level % 3 === 0;
  const par = (level, need) => need * 8 + 30 + (isBoss(level) ? 45 : 0);
  const starText = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  // rapikan simpanan (termasuk simpanan versi lama)
  function prepare(save) {
    const num = (v, max = 1e9) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
    save.coins = num(save.coins);
    save.rec = save.rec && typeof save.rec === 'object' ? save.rec : {};
    const u = save.up || {}; save.up = { hp: num(u.hp, 2), radar: num(u.radar, 2), skill: num(u.skill, 2) };
    save.trails = Array.isArray(save.trails) ? save.trails : [];
    save.trail = save.trails.includes(save.trail) ? save.trail : '';
    save.tut = save.tut ? 1 : 0;
  }
  // hitung bintang, simpan rekor, dan beri hadiah koin
  function finish(save, level, need, got, seconds, hits) {
    const limit = par(level, need), noHit = hits === 0, fast = seconds <= limit;
    const stars = 1 + noHit + fast, old = save.rec[level];
    const best = !old || seconds < old.t;
    save.rec[level] = { s: Math.max(stars, old ? old.s : 0), t: best ? Math.round(seconds) : old.t };
    const reward = got + stars * 3; save.coins += reward;
    return { stars, noHit, fast, limit, reward, best: best && !!old, time: seconds };
  }

  const UPGRADES = [
    { id: 'hp', name: 'Hati tambahan', desc: '+1 nyawa maksimal', price: [60, 140] },
    { id: 'radar', name: 'Radar cepat', desc: 'Cooldown radar -1 menit', price: [50, 110] },
    { id: 'skill', name: 'Skill cepat', desc: 'Cooldown skill -20%', price: [60, 130] },
  ];
  const TRAILS = [
    { id: 'emas', name: 'Jejak Emas', color: 0xffd34d, price: 40 },
    { id: 'api', name: 'Jejak Api', color: 0xff5a2a, price: 70 },
    { id: 'es', name: 'Jejak Es', color: 0x7fe3ff, price: 70 },
  ];

  function buildShop(save, onChange, say) {
    $('shopCoins').textContent = save.coins;
    const list = $('shopList'); list.innerHTML = '';
    const row = (name, desc, label, off, fn) => {
      const d = document.createElement('div');
      d.innerHTML = `<span><b>${name}</b><small>${desc}</small></span><button></button>`;
      const b = d.lastChild; b.textContent = label; b.disabled = off; b.onclick = fn; list.append(d);
    };
    const pay = price => {
      if (save.coins < price) { say(`Koin kurang · ${price - save.coins}`); return false; }
      save.coins -= price; return true;
    };
    const done = () => { onChange(); buildShop(save, onChange, say); };
    for (const u of UPGRADES) {
      const n = save.up[u.id], max = n >= u.price.length;
      row(u.name, `${u.desc} (${n}/${u.price.length})`, max ? 'Penuh' : `${u.price[n]} koin`, max, () => { if (pay(u.price[n])) { save.up[u.id]++; done(); } });
    }
    for (const t of TRAILS) {
      const own = save.trails.includes(t.id), on = save.trail === t.id;
      row(t.name, 'Efek saat berjalan', on ? 'Lepas' : own ? 'Pakai' : `${t.price} koin`, false, () => {
        if (on) save.trail = '';
        else if (own) save.trail = t.id;
        else if (pay(t.price)) { save.trails.push(t.id); save.trail = t.id; }
        else return;
        done();
      });
    }
  }

  // ---------- tutorial level 1 ----------
  function tutorial(touch, onDone) {
    const STEPS = [
      ['move', touch ? 'Geser analog di kiri untuk berjalan.' : 'Berjalan dengan WASD atau tombol panah.'],
      ['slash', touch ? 'Tekan TEBAS. Semak dan peti bisa dihancurkan.' : 'Tekan Spasi untuk menebas semak dan peti.'],
      ['skill', touch ? 'Tekan SKILL untuk kemampuan khusus karaktermu.' : 'Tekan F untuk kemampuan khusus karaktermu.'],
      ['coin', 'Cari satu koin. Cek di balik pohon, di semak, dan di peti.'],
      ['end', touch ? 'Kalau bingung, tombol RADAR menunjukkan koin terdekat.' : 'Kalau bingung, tekan E untuk radar koin.'],
    ];
    let i = 0, moved = 0, open = true;
    const show = () => {
      $('tutStep').textContent = `${i + 1}/${STEPS.length}`; $('tutText').textContent = STEPS[i][1];
      $('tutSkip').textContent = STEPS[i][0] === 'end' ? 'Mengerti' : 'Lewati';
      $('tut').classList.remove('hidden');
    };
    const hide = () => { open = false; $('tut').classList.add('hidden'); };
    const next = () => { if (++i >= STEPS.length) { hide(); onDone(); } else show(); };
    $('tutSkip').onclick = () => { hide(); onDone(); };
    const done = new Set(); show();
    return {
      // langkah yang sudah dilakukan lebih awal tetap dihitung
      event(name, amount = 1) {
        if (!open) return;
        if (name === 'move') { moved += amount; if (moved > 5) done.add('move'); } else done.add(name);
        while (open && done.has(STEPS[i][0])) next();
      },
      hide,
    };
  }
  return { prepare, finish, buildShop, tutorial, isBoss, par, starText, clock, TRAILS };
})();
