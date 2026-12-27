// Semua suara dibuat langsung dengan WebAudio (tanpa file audio, jadi ringan)
window.Sound = (() => {
  let ctx, master, noiseBuf, ambNodes = [], timer = null, on = true;
  function init() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = on ? 1 : 0; master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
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
  function stopAmbient() {
    clearInterval(timer); timer = null;
    ambNodes.forEach(n => { try { n.stop(); } catch (e) {} }); ambNodes = [];
  }
  function ambient(theme) {
    if (!ctx) return;
    stopAmbient();
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = 'lowpass';
    f.frequency.value = [700, 240, 350, 500, 900, 180][theme]; g.gain.value = [.035, .09, .1, .05, .045, .12][theme];
    s.connect(f); f.connect(g); g.connect(master); s.start(); ambNodes.push(s);
    const scales = [[262, 294, 330, 392, 440, 523], [220, 262, 294, 330, 392, 440], [196, 233, 262, 294, 349, 392], [220, 233, 277, 294, 330, 415], [330, 370, 440, 494, 554, 659], [147, 175, 196, 220, 233, 294]];
    let step = 0;
    timer = setInterval(() => {
      if (document.hidden) return;
      const sc = scales[theme];
      if (step % 8 === 0) tone(sc[(step / 8) % 3] / 2, 3, 'sine', .07);
      if (Math.random() < .45) tone(sc[Math.random() * sc.length | 0], 1.2, 'triangle', .03);
      if (theme === 0 && Math.random() < .15) [0, .09, .18].forEach(d => tone(2600 + Math.random() * 900, .07, 'sine', .025, d));
      if (theme === 2 && Math.random() < .3) tone(300 + Math.random() * 300, .12, 'sine', .05, 0, 900);
      step++;
    }, 420);
  }
  return {
    init, sfx, ambient, stopAmbient,
    get on() { return on; },
    toggle() { on = !on; if (master) master.gain.value = on ? 1 : 0; return on; },
  };
})();
