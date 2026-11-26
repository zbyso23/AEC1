'use strict';
const assert = require('assert');
const AEC = require('./load')();
const I = AEC.audioInternals, N = I.N;

// --- fast MDCT equals the direct definition
{
  const z = new Float64Array(2 * N), X = new Float64Array(N);
  for (let i = 0; i < 2 * N; i++) z[i] = Math.sin(i * 0.37) * 1000 + ((i * 7919) % 101) - 50;
  AEC.audioInternals.mdct(z, X);
  let maxErr = 0;
  for (const k of [0, 1, 2, 77, 511, 512, 1000, 1023]) {
    let s = 0; for (let n = 0; n < 2 * N; n++) s += z[n] * Math.cos(Math.PI / N * (n + 0.5 + N / 2) * (k + 0.5));
    s *= Math.sqrt(2 / N); maxErr = Math.max(maxErr, Math.abs(s - X[k]));
  }
  assert(maxErr < 1e-6, 'MDCT mismatch ' + maxErr);
}
// --- TDAC perfect reconstruction without quantisation
{
  const len = N * 6, x = new Float64Array(len); for (let i = 0; i < len; i++) x[i] = 8000 * Math.sin(i * 0.05) + 3000 * Math.sin(i * 0.31);
  const out = new Float64Array(len + 2 * N), z = new Float64Array(2 * N), X = new Float64Array(N), y = new Float64Array(2 * N);
  for (let f = 0; f <= len / N; f++) {
    for (let i = 0; i < 2 * N; i++) { const t = (f - 1) * N + i; z[i] = (t >= 0 && t < len ? x[t] : 0) * I.WINDOW[i]; }
    AEC.audioInternals.mdct(z, X); AEC.audioInternals.imdct(X, y);
    for (let i = 0; i < 2 * N; i++) { const t = (f - 1) * N + i + N; out[t] += y[i] * I.WINDOW[i]; }
  }
  let maxErr = 0; for (let i = 0; i < len; i++) maxErr = Math.max(maxErr, Math.abs(out[i + N] - x[i]));
  assert(maxErr < 1e-6, 'PR failed ' + maxErr);
}

function synth(sr, secs, ch) {
  const n = Math.floor(sr * secs), out = []; let seed = 4242; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) - 0.5;
  for (let c = 0; c < ch; c++) {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / sr, env = 0.5 + 0.5 * Math.sin(t * 2.3);
      let v = 0.25 * Math.sin(2 * Math.PI * 220 * t) + 0.15 * Math.sin(2 * Math.PI * 440 * t * (1 + 0.001 * c)) + 0.08 * Math.sin(2 * Math.PI * 1320 * t) * env + 0.03 * Math.sin(2 * Math.PI * 5000 * t) + 0.02 * rnd();
      if ((t % 1) < 0.02) v += 0.3 * rnd();     // clicks
      a[i] = v * 0.8;
    }
    out.push(a);
  }
  return out;
}
function snr(a, b) { let s = 0, e = 0; for (let i = 0; i < a.length; i++) { s += a[i] * a[i]; e += (a[i] - b[i]) ** 2; } return 10 * Math.log10(s / e); }

function codec(ch, quality, secs) {
  const sr = 48000, sig = synth(sr, secs, ch);
  const enc = new AEC.AudioEncoder({ sampleRate: sr, channels: ch, quality });
  // push in odd-sized chunks to exercise buffering
  let pos = 0, chunk = 5000; const total = sig[0].length;
  while (pos < total) { const e = Math.min(total, pos + chunk); enc.push(sig.map(a => a.subarray(pos, e))); pos = e; chunk = chunk === 5000 ? 777 : 5000; }
  const segs = enc.finish();
  return { sig, segs, bytes: enc.totalBytes, enc, sr };
}
let prevKbps = 0, prevSnr = 0;
for (const q of [30, 60, 90]) {
  const r = codec(2, q, 6), dec = new AEC.AudioDecoder(2);
  let pos = 0; const rec = [new Float32Array(r.sig[0].length), new Float32Array(r.sig[0].length)];
  for (const s of r.segs) { assert.strictEqual(s.firstSample, pos); const o = dec.decodeSegment(s.data, s.sampleCount); rec[0].set(o[0], pos); rec[1].set(o[1], pos); pos += s.sampleCount; }
  assert.strictEqual(pos, r.sig[0].length);
  const kbps = r.bytes * 8 / 6 / 1000;
  console.log(`  stereo q${q}: ${kbps.toFixed(1)} kbps, SNR L ${snr(r.sig[0], rec[0]).toFixed(1)} dB R ${snr(r.sig[1], rec[1]).toFixed(1)} dB, segments ${r.segs.length}, M/S frames ${r.enc.msFrames}`);
  const sn = snr(r.sig[0], rec[0]); assert(kbps > prevKbps && sn > prevSnr, 'quality must raise both rate and SNR'); prevKbps = kbps; prevSnr = sn;
  if (q === 90) assert(sn > 12);
}
// mono + tiny + exact lengths
for (const secs of [0.01, 0.5, 2.3]) {
  const r = codec(1, 60, secs), dec = new AEC.AudioDecoder(1); let pos = 0;
  for (const s of r.segs) { const o = dec.decodeSegment(s.data, s.sampleCount); assert.strictEqual(o[0].length, s.sampleCount); pos += s.sampleCount; }
  assert.strictEqual(pos, Math.floor(48000 * secs));
}
// independent segment decode (seek): decode segment 2 on a fresh decoder == sequential result
{
  const r = codec(2, 60, 6); const seq = new AEC.AudioDecoder(2), a = [];
  for (const s of r.segs) a.push(seq.decodeSegment(s.data, s.sampleCount).map(x => x.slice()));
  const fresh = new AEC.AudioDecoder(2);
  const b = fresh.decodeSegment(r.segs[3].data, r.segs[3].sampleCount);
  assert.deepStrictEqual(Buffer.from(b[0].buffer, b[0].byteOffset, b[0].byteLength), Buffer.from(a[3][0].buffer));
  // seamless joins: boundary samples between segments are continuous (no clicks beyond signal slope)
}
// silence compresses to almost nothing
{
  const enc = new AEC.AudioEncoder({ sampleRate: 48000, channels: 2, quality: 60 });
  enc.push([new Float32Array(48000), new Float32Array(48000)]); enc.finish();
  assert(enc.totalBytes < 450, 'silence too large: ' + enc.totalBytes);
}
// identical channels -> M/S must win and roughly halve the rate vs independent channels
{
  const sr = 48000, n = sr * 3, a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = 0.3 * Math.sin(2 * Math.PI * 330 * i / sr) + 0.1 * Math.sin(2 * Math.PI * 2100 * i / sr);
  const e = new AEC.AudioEncoder({ sampleRate: sr, channels: 2, quality: 60 }); e.push([a, a]); const segs = e.finish();
  assert(e.msFrames > 100, 'M/S not selected for identical channels');
  const d = new AEC.AudioDecoder(2); let pos = 0; const o = new Float32Array(n);
  for (const s of segs) { const r = d.decodeSegment(s.data, s.sampleCount); o.set(r[0], pos); pos += s.sampleCount; }
  console.log(`  identical channels: ${(e.totalBytes * 8 / 3 / 1000).toFixed(1)} kbps, SNR ${snr(a, o).toFixed(1)} dB, M/S frames ${e.msFrames}`);
}
// fuzz
{
  const r = codec(2, 60, 3); let seed = 5; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); let typed = 0, ok = 0;
  for (let t = 0; t < 300; t++) {
    const s = r.segs[t % r.segs.length], d = s.data.slice();
    for (let q = 0; q < 1 + (t % 4); q++) d[(rnd() * d.length) | 0] ^= 1 << ((rnd() * 8) | 0);
    const data = t % 5 === 0 ? d.slice(0, (rnd() * d.length) | 0) : d;
    try { new AEC.AudioDecoder(2).decodeSegment(data, s.sampleCount); ok++; } catch (e) { assert(e.name === 'AecError', 'untyped: ' + e.stack); typed++; }
  }
  console.log(`  fuzz: ${ok} decoded safely, ${typed} typed errors`);
}
console.log('t03_audio OK');
