'use strict';
const assert = require('assert');
const AEC = require('./load')(); const S = require('./synth');

function buildFile(nFrames, gop, withAudio, withVideo) {
  const w = 96, h = 64, [pw, ph] = AEC.padDims(w, h);
  const wr = new AEC.AecWriter({ cropW: withVideo ? w : 0, cropH: withVideo ? h : 0, fpsNum: 30000, fpsDen: 1001, gopMax: gop, videoQp: 24, sampleRate: withAudio ? 48000 : 0, channels: 2, audioQuality: 60 });
  const frames = [];
  if (withVideo) {
    const enc = new AEC.VideoEncoder({ width: w, height: h, qp: 24, gopMax: gop, searchRange: 8 });
    let cur = [];
    for (let n = 0; n < nFrames; n++) {
      const r = enc.encode(AEC.Frame.fromI420(S.frameI420(w, h, n), w, h, pw, ph), false);
      frames.push(r.recon.clone());
      if (r.type === 0 && cur.length) { wr.addVideoGop(cur); cur = []; }
      cur.push(r.data);
    }
    if (cur.length) wr.addVideoGop(cur);
  }
  let pcm = null;
  if (withAudio) {
    const n = Math.floor(48000 * nFrames * 1001 / 30000), a = new Float32Array(n), b = new Float32Array(n);
    for (let i = 0; i < n; i++) { a[i] = 0.3 * Math.sin(i * 0.03); b[i] = 0.2 * Math.sin(i * 0.05); }
    pcm = [a, b];
    const enc = new AEC.AudioEncoder({ sampleRate: 48000, channels: 2, quality: 60 });
    enc.push(pcm); for (const s of enc.finish()) wr.addAudioSegment(s);
  }
  const f = wr.finish();
  return { file: Buffer.concat(f.parts.map(p => Buffer.from(p))), frames, pcm };
}

(async () => {
  const { file, frames } = buildFile(40, 10, true, true);
  const rd = await AEC.AecReader.open(AEC.bufferSource(new Uint8Array(file)));
  assert.strictEqual(rd.h.videoFrames, 40); assert.strictEqual(rd.video.length, 4); assert(rd.audio.length >= 1);
  assert.strictEqual(rd.h.cropW, 96); assert.strictEqual(rd.h.codedH, 64);
  assert.strictEqual(AEC.frameToTicks(rd.h, 30), 30 * 8008);   // exact NTSC ticks
  assert.strictEqual(rd.findGop(0), 0); assert.strictEqual(rd.findGop(9), 0); assert.strictEqual(rd.findGop(10), 1); assert.strictEqual(rd.findGop(39), 3);
  assert.throws(() => rd.findGop(40), e => e.code === 'E_RANGE');
  assert.strictEqual(rd.findSegment(0), 0); assert.strictEqual(rd.findSegment(rd.h.audioSamples - 1), rd.audio.length - 1);
  const v = await rd.verify(); assert.strictEqual(v.gops, 4);
  // decode GOP 2 straight from container, compare with encoder reconstruction
  const dec = new AEC.VideoDecoder(96, 64), pk = await rd.readGop(2);
  pk.forEach((p, i) => { const f = dec.decode(p); assert.deepStrictEqual(Buffer.from(f.y), Buffer.from(frames[20 + i].y)); });
  // audio decode through container, length exact
  const ad = new AEC.AudioDecoder(2); let total = 0;
  for (let i = 0; i < rd.audio.length; i++) { const o = ad.decodeSegment(await rd.readAudioSegment(i), rd.audio[i].sampleCount); total += o[0].length; }
  assert.strictEqual(total, rd.h.audioSamples);
  // duration = max(video, audio)
  assert(Math.abs(rd.duration - 40 * 1001 / 30000) < 0.03);

  // video-only and audio-only
  const vo = buildFile(12, 6, false, true).file; const r1 = await AEC.AecReader.open(AEC.bufferSource(new Uint8Array(vo))); assert(!r1.h.hasAudio && r1.audio.length === 0);
  const ao = buildFile(12, 6, true, false).file; const r2 = await AEC.AecReader.open(AEC.bufferSource(new Uint8Array(ao))); assert(!r2.h.hasVideo && r2.video.length === 0);

  // --- negative tests: every corruption yields a typed AecError
  const expectErr = async (buf, code) => { try { await AEC.AecReader.open(AEC.bufferSource(new Uint8Array(buf))).then(r => r.verify()); assert.fail('should have failed: ' + code); } catch (e) { assert.strictEqual(e.name, 'AecError', 'untyped ' + e.stack); if (code) assert.strictEqual(e.code, code); } };
  await expectErr(file.subarray(0, 100), 'E_TRUNC');
  await expectErr(file.subarray(0, file.length - 10), 'E_TRUNC');
  { const b = Buffer.from(file); b[0] = 0x58; await expectErr(b, 'E_MAGIC'); }
  { const b = Buffer.from(file); b[20] ^= 1; await expectErr(b, 'E_HEADER_CRC'); }
  { const b = Buffer.from(file); b[rd.video[1].offset + 20] ^= 0x10; await expectErr(b, 'E_CHUNK_CRC'); }
  { const b = Buffer.from(file); b[rd.h.videoIndexOffset + 3] ^= 1; await expectErr(b, 'E_INDEX_CRC'); }
  // fuzz: flip random bytes anywhere; must never throw an untyped error or hang
  let seed = 31337; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); let typed = 0, ok = 0;
  for (let t = 0; t < 400; t++) {
    const b = Buffer.from(file); for (let k = 0; k < 1 + (t % 3); k++) b[(rnd() * b.length) | 0] ^= 1 << ((rnd() * 8) | 0);
    try { const r = await AEC.AecReader.open(AEC.bufferSource(new Uint8Array(b))); await r.verify(); ok++; } catch (e) { assert.strictEqual(e.name, 'AecError', e.stack); typed++; }
  }
  console.log(`  container fuzz: ${typed} typed errors, ${ok} clean (flip hit unused bytes)`);
  console.log('t04_container OK');
})().catch(e => { console.error(e); process.exit(1); });
