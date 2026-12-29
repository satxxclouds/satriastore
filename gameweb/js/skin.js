// Skin karakter: warna pakaian diganti (kulit tidak ikut), skin tinggi diberi cahaya tepi
window.Skin = (() => {
  const LIST = [
    { name: 'Asli', level: 1 },
    { name: 'Zamrud', level: 4, hue: 150, color: 0x3dffa6 },
    { name: 'Bara', level: 7, hue: 12, color: 0xff7a2e, glow: 9 },
    { name: 'Legenda', level: 10, hue: 46, color: 0xffd24d, glow: 16 },
  ];
  // warna asli pakaian tiap karakter [dari, sampai] dalam derajat, dan kepekatan minimal
  const RANGE = { ksatria: [170, 250, .3, 100], bayangan: [335, 12, .45, 80], penyihir: [228, 305, .25, 115], putih: [32, 62, .5, 0], merah: [265, 322, .25, 0] };
  const cache = new Map();
  const css = c => '#' + c.toString(16).padStart(6, '0');

  function paint(img, id, n) {
    const skin = LIST[n];
    if (!skin || !skin.hue && skin.hue !== 0) return img;
    const cv = document.createElement('canvas'); cv.width = img.naturalWidth || img.width; cv.height = img.naturalHeight || img.height;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, cv.width, cv.height), d = data.data, [from, to, minS, minV] = RANGE[id];
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = d[i], gr = d[i + 1], b = d[i + 2], max = Math.max(r, gr, b), min = Math.min(r, gr, b), c = max - min;
      if (c < 24 || max < minV || c / max < minS) continue;
      let h = max === r ? ((gr - b) / c + 6) % 6 : max === gr ? (b - r) / c + 2 : (r - gr) / c + 4; h *= 60;
      if (!(from <= to ? h >= from && h <= to : h >= from || h <= to)) continue;
      // putar warna, terang dan pekatnya tetap
      const f = k => { const a = (k + skin.hue / 60) % 6; return max - c * Math.max(0, Math.min(a, 4 - a, 1)); };
      d[i] = f(5); d[i + 1] = f(3); d[i + 2] = f(1);
    }
    g.putImageData(data, 0, 0);
    if (!skin.glow) return cv;
    const out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height;
    const o = out.getContext('2d'); o.shadowColor = css(skin.color); o.shadowBlur = skin.glow; o.drawImage(cv, 0, 0); o.drawImage(cv, 0, 0);
    return out;
  }
  // tekstur dalam game
  function atlas(img, id, n) {
    const k = `a:${id}:${n}`;
    if (!cache.has(k)) cache.set(k, paint(img, id, n));
    return cache.get(k);
  }
  // gambar panggung lobi (data URL)
  function art(src, id, n, view) {
    if (!n) return Promise.resolve(src);
    const k = `s:${id}:${n}:${view}`;
    if (!cache.has(k)) cache.set(k, new Promise((res, rej) => { const i = new Image(); i.onload = () => res(paint(i, id, n).toDataURL()); i.onerror = rej; i.src = src; }));
    return cache.get(k);
  }
  return { LIST, atlas, art, css };
})();
