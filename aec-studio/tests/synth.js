'use strict';
// Deterministic synthetic test content.
module.exports.frameI420 = function (w, h, n, opt) {
  opt = opt || {};
  const y = new Uint8Array(w * h), cw = w >> 1, ch = h >> 1, u = new Uint8Array(cw * ch), v = new Uint8Array(cw * ch);
  let seed = 777 + n * 31; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const bx = Math.floor((n * 3) % (w - 24)), by = Math.floor(8 + 10 * Math.sin(n / 5) + h / 3);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let val = 60 + 100 * (i / w) + 40 * Math.sin((i + n * 2) / 11) * Math.cos(j / 9) + (opt.noise === 0 ? 0 : (rnd() - 0.5) * 6);
    if (i >= bx && i < bx + 24 && j >= by && j < by + 24) val = 220 - ((i + j) & 15) * 4;
    y[j * w + i] = Math.max(0, Math.min(255, Math.round(val)));
  }
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { u[j * cw + i] = 110 + Math.round(30 * Math.sin((i + n) / 13)); v[j * cw + i] = 140 + Math.round(30 * Math.cos((j + n) / 17)); }
  const out = new Uint8Array(w * h + 2 * cw * ch); out.set(y, 0); out.set(u, w * h); out.set(v, w * h + cw * ch);
  return out;
};
module.exports.psnr = function (a, b) {
  let se = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; se += d * d; }
  return se === 0 ? 99 : 10 * Math.log10(255 * 255 / (se / a.length));
};
