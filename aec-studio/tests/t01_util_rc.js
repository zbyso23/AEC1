'use strict';
const assert = require('assert');
const AEC = require('./load')();
// CRC32 known vector
assert.strictEqual(AEC.crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
// byte writer/reader
const w = new AEC.ByteWriter(4); w.u8(7); w.u16(0xBEEF); w.u32(0xDEADBEEF); w.u64(2 ** 40 + 5);
const r = new AEC.ByteReader(w.result());
assert.strictEqual(r.u8(), 7); assert.strictEqual(r.u16(), 0xBEEF); assert.strictEqual(r.u32(), 0xDEADBEEF); assert.strictEqual(r.u64(), 2 ** 40 + 5);
assert.throws(() => r.u8(), e => e.code === 'E_TRUNC');
// range coder roundtrip with skewed contexts, direct bits and uints
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
for (const N of [1, 10, 1000, 200000]) {
  const ops = [];
  for (let i = 0; i < N; i++) {
    const k = rnd();
    if (k < 0.6) ops.push(['b', (rnd() * 8) | 0, rnd() < 0.1 ? 1 : 0]);
    else if (k < 0.8) ops.push(['d', 1 + ((rnd() * 20) | 0)]);
    else ops.push(['u', (rnd() * 3) | 0, Math.floor(Math.pow(rnd(), 4) * 5000)]);
  }
  for (const o of ops) if (o[0] === 'd') o.push(Math.floor(rnd() * Math.pow(2, o[1])));
  const enc = new AEC.EncIO(); let p = AEC.newProbs(64);
  for (const o of ops) { if (o[0] === 'b') enc.bit(p, o[1], o[2]); else if (o[0] === 'd') enc.direct(o[1], o[2]); else enc.uint(p, 16 + o[1] * 16, o[2]); }
  const bytes = enc.finish();
  const dec = new AEC.DecIO(bytes); p = AEC.newProbs(64);
  for (const o of ops) {
    if (o[0] === 'b') assert.strictEqual(dec.bit(p, o[1]), o[2]);
    else if (o[0] === 'd') assert.strictEqual(dec.direct(o[1]), o[2]);
    else assert.strictEqual(dec.uint(p, 16 + o[1] * 16), o[3] === undefined ? o[2] : o[2]);
  }
  if (N === 200000) console.log('  rc: 200k mixed symbols ->', bytes.length, 'bytes');
}
// truncated stream must throw a typed error, never hang/crash
const enc = new AEC.EncIO(), p = AEC.newProbs(8);
for (let i = 0; i < 5000; i++) enc.bit(p, i & 7, (i * 7 % 5) === 0 ? 1 : 0);
const full = enc.finish();
const cut = full.slice(0, 20); const d = new AEC.DecIO(cut); const q = AEC.newProbs(8);
assert.throws(() => { for (let i = 0; i < 5000; i++) d.bit(q, i & 7); }, e => e instanceof AEC.AecError || e.name === 'AecError');
assert.throws(() => new AEC.DecIO(new Uint8Array(3)), e => e.code === 'E_TRUNC');
console.log('t01_util_rc OK');
