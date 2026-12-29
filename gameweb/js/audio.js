// Semua suara dibuat langsung dengan WebAudio (tanpa file audio, jadi ringan)
window.Sound = (() => {
  let ctx, master, music, noiseBuf, ambNodes = [], timer = null, on = true, playing = null;
  function init() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      // kompresor: suara bisa dibuat keras tanpa pecah
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 6; comp.attack.value = .004; comp.release.value = .2;
      comp.connect(ctx.destination);
      master = ctx.createGain(); master.gain.value = on ? 1.5 : 0; master.connect(comp);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume();
  }
  function tone(f, dur, type = 'sine', vol = 0.15, delay = 0, to) {
    if (!ctx) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur);
  }
  function noise(dur, freq, vol) {
    if (!ctx) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur);
  }
  const sfx = {
    coin() { tone(988, .1, 'square', .07); tone(1319, .35, 'square', .07, .08); },
    slash() { noise(.18, 2400, .25); },
    smash() { noise(.25, 500, .5); tone(120, .15, 'triangle', .2); },
    hurt() { tone(220, .3, 'sawtooth', .18, 0, 70); },
    radar() { tone(600, .5, 'sine', .14, 0, 1800); tone(600, .5, 'sine', .08, .2, 1800); },
    warp() { tone(180, 1.5, 'sawtooth', .07, 0, 1400); tone(360, 1.5, 'sine', .12, 0, 2400); noise(1.4, 900, .2); },
    near() { tone(880, .12, 'sine', .1); tone(1175, .18, 'sine', .1, .1); },
    select() { tone(660, .09, 'triangle', .1); tone(990, .14, 'triangle', .08, .06); },
    portal() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .5, 'triangle', .12, i * .11)); },
    win() { [523, 523, 659, 784, 1047].forEach((f, i) => tone(f, .35, 'square', .08, i * .13)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, .5, 'triangle', .14, i * .2)); },
  };
  // ---------- musik: melodi, bas, iringan, dan ketukan untuk tiap map ----------
  // angka = urutan nada di tangga nada (null = diam), 16 ketukan per baris
  const _ = null;
  const SONGS = [
    { // hutan: ceria
      bpm: 108, root: 262, scale: [0, 2, 4, 7, 9], chords: [0, -3, 3, 4], wave: 'triangle', drum: 1,
      tune: [[4, _, 5, 4, 2, _, 4, _, 5, _, 7, 5, 4, _, _, _], [3, _, 4, 3, 2, _, 0, _, 2, _, 4, 3, 2, _, _, _]] },
    { // kota: lincah
      bpm: 120, root: 220, scale: [0, 3, 5, 7, 10], chords: [0, 0, 3, -2], wave: 'square', drum: 2,
      tune: [[5, _, 5, 7, _, 5, 4, _, 3, _, 4, 5, _, 3, _, _], [7, _, 7, 8, _, 7, 5, _, 4, _, 3, 4, _, 5, _, _]] },
    { // dasar laut: tenang mengalun
      bpm: 84, root: 233, scale: [0, 2, 4, 7, 9], chords: [0, 3, -3, 4], wave: 'sine', drum: 0,
      tune: [[2, _, _, 4, _, _, 5, _, 7, _, _, 5, _, 4, _, _], [3, _, _, 5, _, _, 4, _, 2, _, _, 1, _, 0, _, _]] },
    { // gurun
      bpm: 100, root: 220, scale: [0, 1, 4, 5, 7, 8, 10], chords: [0, 1, 0, -2], wave: 'triangle', drum: 2,
      tune: [[7, _, 8, 7, 6, _, 4, _, 5, 6, 5, _, 4, _, _, _], [4, _, 5, 4, 2, _, 1, _, 2, 4, 2, _, 0, _, _, _]] },
    { // salju: berkilau
      bpm: 96, root: 330, scale: [0, 2, 4, 7, 9], chords: [0, 4, -3, 3], wave: 'sine', drum: 1,
      tune: [[7, _, 4, _, 5, _, 4, _, 2, _, 4, _, 5, _, _, _], [8, _, 7, _, 5, _, 4, _, 5, _, 2, _, 0, _, _, _]] },
    { // gunung api: tegang
      bpm: 126, root: 196, scale: [0, 2, 3, 5, 7, 8, 10], chords: [0, -2, -3, -1], wave: 'square', drum: 2,
      tune: [[7, 7, _, 7, 9, _, 7, _, 6, _, 4, _, 6, _, _, _], [7, 7, _, 7, 9, _, 10, _, 9, _, 7, _, 6, _, _, _]] },
    { // lobi
      bpm: 104, root: 262, scale: [0, 2, 4, 5, 7, 9, 11], chords: [0, 4, -2, 3], wave: 'triangle', drum: 1,
      tune: [[4, _, _, 4, 5, _, 7, _, 8, _, 7, _, 4, _, _, _], [5, _, _, 5, 4, _, 2, _, 3, _, 4, _, 2, _, _, _]] },
  ];
  const freq = (song, degree, octave = 0) => {
    const n = song.scale.length, o = Math.floor(degree / n);
    return song.root * 2 ** (octave + o + song.scale[degree - o * n] / 12);
  };
  function voice(t, f, dur, type, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g); g.connect(music); o.start(t); o.stop(t + dur + .02);
  }
  function drum(t, kick, vol) {
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + (kick ? .16 : .045));
    g.connect(music);
    if (kick) { const o = ctx.createOscillator(); o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(55, t + .14); o.connect(g); o.start(t); o.stop(t + .17); return; }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 6000;
    s.connect(f); f.connect(g); s.start(t, Math.random()); s.stop(t + .05);
  }
  function playStep(song, step, t, len) {
    const i = step % 16, bar = Math.floor(step / 16), chord = song.chords[bar % 4];
    const note = song.tune[bar % 2][i], soft = song.wave === 'square' ? .5 : 1;
    if (note !== null) {
      voice(t, freq(song, note), len * 2.6, song.wave, .17 * soft);
      voice(t, freq(song, note, 1), len * 1.6, 'sine', .045);
    }
    if (i % 4 === 0) voice(t, freq(song, chord, -1), len * 3.6, 'triangle', .2);
    if (i % 2 === 1) voice(t, freq(song, chord + [2, 4, 7, 4][(i >> 1) % 4]), len * 1.4, 'triangle', .055);
    if (song.drum) {
      if (i % (song.drum === 2 ? 4 : 8) === 0) drum(t, true, .3);
      if (i % (song.drum === 2 ? 2 : 4) === 2 % (song.drum === 2 ? 2 : 4)) drum(t, false, .06);
    }
  }
  function stopAmbient() {
    clearInterval(timer); timer = null; playing = null;
    ambNodes.forEach(n => { try { n.stop(); } catch (e) {} }); ambNodes = [];
    if (music) { // nada yang sudah dijadwalkan ikut diredam
      const old = music; music = null;
      old.gain.setTargetAtTime(0, ctx.currentTime, .04); setTimeout(() => old.disconnect(), 400);
    }
  }
  // theme 0..5 = map, 6 = lobi
  function ambient(theme) {
    if (!ctx || playing === theme) return;
    stopAmbient(); playing = theme;
    music = ctx.createGain(); music.gain.value = .85; music.connect(master);
    if (theme < 6) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; s.loop = true; f.type = 'lowpass';
      f.frequency.value = [700, 240, 350, 500, 900, 180][theme]; g.gain.value = [.035, .07, .08, .045, .04, .09][theme];
      s.connect(f); f.connect(g); g.connect(music); s.start(); ambNodes.push(s);
    }
    const song = SONGS[theme], len = 60 / song.bpm / 2;
    let step = 0, next = ctx.currentTime + .08;
    timer = setInterval(() => {
      if (document.hidden || ctx.state !== 'running') return;
      if (next < ctx.currentTime) next = ctx.currentTime + .05;
      while (next < ctx.currentTime + .25) { playStep(song, step, next, len); next += len; step++; }
      // suara alam
      if (theme === 0 && Math.random() < .02) [0, .09, .18].forEach(d => tone(2600 + Math.random() * 900, .07, 'sine', .03, d));
      if (theme === 2 && Math.random() < .03) tone(300 + Math.random() * 300, .12, 'sine', .06, 0, 900);
    }, 60);
  }
  return {
    init, sfx, ambient, stopAmbient,
    get on() { return on; },
    toggle() { on = !on; if (master) master.gain.value = on ? 1.5 : 0; return on; },
  };
})();
