'use strict';
const assert = require('assert');
const AEC = require('./load')();
const S = require('./synth');
const T = AEC.videoInternals;

// --- transform: inverse(forward(x)) = 16*x exactly
{
  const b = new Int32Array(16), o = new Int32Array(16);
  for (let t = 0; t < 200; t++) { for (let i = 0; i < 16; i++) o[i] = b[i] = ((t * 37 + i * 91) % 511) - 255; T.walsh4(b); T.walsh4(b); for (let i = 0; i < 16; i++) assert.strictEqual(b[i], 16 * o[i]); }
}

function run(w, h, qp, nFrames, gop, opts) {
  opts = opts || {};
  const enc = new AEC.VideoEncoder({ width: w, height: h, qp, gopMax: gop, searchRange: 16 });
  const dec = new AEC.VideoDecoder(w, h);
  const [pw, ph] = AEC.padDims(w, h);
  let total = 0, psnrSum = 0, packets = [], recons = [], srcs = [];
  for (let n = 0; n < nFrames; n++) {
    const src = S.frameI420(w, h, n, opts); srcs.push(src);
    const f = AEC.Frame.fromI420(src, w, h, pw, ph);
    const r = enc.encode(f, false);
    packets.push(r.data); total += r.data.length;
    const rc = r.recon.clone(); recons.push(rc);
    const df = dec.decode(r.data);
    // closed loop: decoder output must equal encoder reconstruction bit-exactly
    assert.deepStrictEqual(Buffer.from(df.y), Buffer.from(rc.y), 'Y mismatch frame ' + n);
    assert.deepStrictEqual(Buffer.from(df.u), Buffer.from(rc.u), 'U mismatch frame ' + n);
    assert.deepStrictEqual(Buffer.from(df.v), Buffer.from(rc.v), 'V mismatch frame ' + n);
    const out = new Uint8Array(src.length); df.toI420(w, h, out, 0);
    psnrSum += S.psnr(src, out);
  }
  return { total, psnr: psnrSum / nFrames, packets, recons, enc, srcs, w, h };
}

for (const qp of [8, 20, 32, 44]) {
  const r = run(176, 112, qp, 24, 12);
  console.log(`  qp ${String(qp).padStart(2)}: ${(r.total / 24).toFixed(0).padStart(6)} B/frame  PSNR ${r.psnr.toFixed(2)} dB  mb(intra/skip/inter)=${r.enc.stats.intraMB}/${r.enc.stats.skipMB}/${r.enc.stats.interMB}`);
  if (qp === 8) assert(r.psnr > 38, 'low qp should be high quality');
  if (qp === 32) assert(r.psnr > 27);
}
// odd / non multiple-of-16 dimensions (even crop)
{ const r = run(170, 98, 24, 10, 5); assert(r.psnr > 30); }
// static content -> almost all skip, tiny P frames
{
  const w = 128, h = 96, [pw, ph] = AEC.padDims(w, h);
  const enc = new AEC.VideoEncoder({ width: w, height: h, qp: 26, gopMax: 100, searchRange: 8 });
  const src = S.frameI420(w, h, 0, { noise: 0 }); const f = AEC.Frame.fromI420(src, w, h, pw, ph);
  const first = enc.encode(f, false); const second = enc.encode(f, false); const third = enc.encode(f, false);
  assert.strictEqual(first.type, 0); assert.strictEqual(second.type, 1);
  console.log(`  static: I=${first.data.length} B, P=${second.data.length} B, P2=${third.data.length} B`);
  assert(second.data.length < 40 && third.data.length < 40);
}
// GOP independence: decoding a later GOP alone gives identical frames
{
  const r = run(176, 112, 24, 30, 10);
  const dec = new AEC.VideoDecoder(176, 112);
  for (let n = 20; n < 30; n++) { const df = dec.decode(r.packets[n]); assert.deepStrictEqual(Buffer.from(df.y), Buffer.from(r.recons[n].y), 'GOP seek mismatch ' + n); }
  assert.throws(() => new AEC.VideoDecoder(176, 112).decode(r.packets[5]), e => e.code === 'E_NOREF');
}
// robustness: random corruption never produces anything but typed AecError
{
  const r = run(64, 48, 24, 6, 6);
  let seed = 99; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  let errs = 0, oks = 0;
  for (let t = 0; t < 300; t++) {
    const dec = new AEC.VideoDecoder(64, 48);
    try {
      for (let n = 0; n < r.packets.length; n++) {
        let p = r.packets[n].slice();
        if (n === (t % r.packets.length) || t % 3 === 0) { const k = 1 + ((rnd() * 4) | 0); for (let q = 0; q < k; q++) p[(rnd() * p.length) | 0] ^= 1 << ((rnd() * 8) | 0); if (t % 7 === 0) p = p.slice(0, Math.max(1, (rnd() * p.length) | 0)); }
        dec.decode(p);
      }
      oks++;
    } catch (e) { assert(e.name === 'AecError', 'untyped error: ' + e.stack); errs++; }
  }
  console.log(`  fuzz: ${oks} decoded (garbage but safe), ${errs} typed errors, 0 crashes`);
}
console.log('t02_video OK');
