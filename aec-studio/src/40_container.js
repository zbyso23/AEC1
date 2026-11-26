// AEC Studio – 40_container: AEC1 container writer/reader (see AEC1_FORMAT.md).
(function (AEC) {
  'use strict';
  const { AecError, ByteWriter, ByteReader, crc32, TIMEBASE } = AEC;
  const HEADER_LEN = 128, ENTRY_LEN = 32, MAGIC = [0x41, 0x45, 0x43, 0x31];   // "AEC1"
  const LIM = { maxDim: 8192, maxChunk: 256 * 1024 * 1024, maxIndex: 4000000, maxGopFrames: 4096, maxAudioSegSamples: 1 << 20 };

  function frameToTicks(h, n) { return Math.floor(n * h.fpsDen * TIMEBASE / h.fpsNum); }
  function ticksToFrame(h, t) { return Math.floor(t * h.fpsNum / (h.fpsDen * TIMEBASE)); }

  // ---------------- sources ----------------
  function bufferSource(u8) {
    return { size: u8.length, read: async (off, len) => { if (off < 0 || len < 0 || off + len > u8.length) throw new AecError('E_TRUNC', 'read past end'); return u8.subarray(off, off + len); } };
  }
  function blobSource(blob) {
    return { size: blob.size, read: async (off, len) => { if (off < 0 || len < 0 || off + len > blob.size) throw new AecError('E_TRUNC', 'read past end'); return new Uint8Array(await blob.slice(off, off + len).arrayBuffer()); } };
  }

  // ---------------- writer ----------------
  class AecWriter {
    // p: {cropW,cropH,fpsNum,fpsDen,gopMax,colorMatrix,colorRange,profile,videoQp, sampleRate,channels,audioQuality}
    // (omit cropW/cropH for audio-only, sampleRate for video-only)
    constructor(p) {
      this.p = Object.assign({ colorMatrix: 1, colorRange: 0, profile: 0, videoQp: 0, audioQuality: 0, gopMax: 0 }, p);
      this.hasVideo = !!p.cropW; this.hasAudio = !!p.sampleRate;
      if (!this.hasVideo && !this.hasAudio) throw new AecError('E_ARG', 'no tracks');
      if (this.hasVideo && (!(p.fpsNum > 0) || !(p.fpsDen > 0))) throw new AecError('E_ARG', 'bad fps');
      this.parts = []; this.pos = HEADER_LEN;
      this.vIndex = []; this.aIndex = [];
      this.frames = 0; this.samples = 0;
    }
    addVideoGop(packets) {
      if (!packets.length || packets.length > LIM.maxGopFrames) throw new AecError('E_ARG', 'bad GOP size');
      let size = 2 + 4 * packets.length; for (const q of packets) size += q.length;
      const w = new ByteWriter(size); w.u16(packets.length); for (const q of packets) w.u32(q.length); for (const q of packets) w.bytes(q);
      const chunk = w.result();
      this.vIndex.push({ offset: this.pos, size: chunk.length, firstFrame: this.frames, frameCount: packets.length, crc: crc32(chunk), mode: 0 });
      this.parts.push(chunk); this.pos += chunk.length; this.frames += packets.length;
    }
    // P04 extension: one bounded, independently decodable complete YCL9/A/B/C segment.
    addYclSegment(data, count) {
      if (!this.hasVideo || !Number.isInteger(count) || count<1 || count>300 || data.length<40 || data.length>64*1024*1024) throw new AecError('E_ARG','bad YCL segment');
      this.vIndex.push({offset:this.pos,size:data.length,firstFrame:this.frames,frameCount:count,crc:crc32(data),mode:1});
      this.parts.push(data);this.pos+=data.length;this.frames+=count;
    }
    // seg: {data, firstSample, sampleCount}; must be contiguous
    addAudioSegment(seg) {
      if (seg.firstSample !== this.samples) throw new AecError('E_ARG', 'audio segments must be contiguous');
      this.aIndex.push({ offset: this.pos, size: seg.data.length, firstSample: seg.firstSample, sampleCount: seg.sampleCount, crc: crc32(seg.data), mode: this.p.audioCodec===2?1:0 });
      this.parts.push(seg.data); this.pos += seg.data.length; this.samples += seg.sampleCount;
    }
    // Returns {parts:[Uint8Array...], size}
    finish() {
      const p = this.p;
      const vw = new ByteWriter(this.vIndex.length * ENTRY_LEN + 4);
      for (const e of this.vIndex) { vw.u64(e.offset); vw.u32(e.size); vw.u32(e.firstFrame); vw.u32(e.frameCount); vw.u32(e.crc); vw.u32(e.mode); vw.u32(0); }
      let vb = vw.result(); { const w = new ByteWriter(vb.length + 4); w.bytes(vb); w.u32(crc32(vb)); vb = w.result(); }
      const aw = new ByteWriter(this.aIndex.length * ENTRY_LEN + 4);
      for (const e of this.aIndex) { aw.u64(e.offset); aw.u32(e.size); aw.u64(e.firstSample); aw.u32(e.sampleCount); aw.u32(e.crc); aw.u32(e.mode); }
      let ab = aw.result(); { const w = new ByteWriter(ab.length + 4); w.bytes(ab); w.u32(crc32(ab)); ab = w.result(); }
      const vOff = this.pos, aOff = vOff + vb.length, total = aOff + ab.length;
      const dur = Math.max(this.hasVideo ? frameToTicks({ fpsNum: p.fpsNum || 1, fpsDen: p.fpsDen || 1 }, this.frames) : 0,
        this.hasAudio ? Math.floor(this.samples * TIMEBASE / p.sampleRate) : 0);
      const h = new ByteWriter(HEADER_LEN);
      h.bytes(Uint8Array.from(MAGIC)); h.u16(1); h.u16(p.audioCodec===2?2:this.vIndex.some(e=>e.mode===1)?1:0); h.u32(HEADER_LEN);
      h.u32((this.hasVideo ? 1 : 0) | (this.hasAudio ? 2 : 0));
      const cw = p.cropW || 0, ch = p.cropH || 0;
      h.u32(cw); h.u32(ch); h.u32((cw + 15) & ~15); h.u32((ch + 15) & ~15);
      h.u32(p.fpsNum || 0); h.u32(p.fpsDen || 0);
      h.u8(p.colorMatrix); h.u8(p.colorRange); h.u8(1); h.u8(p.profile);
      h.u32(this.frames); h.u32(p.gopMax || 0);
      h.u32(p.sampleRate || 0); h.u8(p.channels || 0); h.u8(this.hasAudio ? (p.audioCodec||1) : 0); h.u16(this.hasAudio && p.audioCodec!==2 ? 1024 : 0);
      h.u8(p.videoQp); h.u8(p.audioQuality); h.u16(0);
      h.u64(this.samples); h.u64(dur); h.u32(TIMEBASE);
      h.u32(this.vIndex.length); h.u32(this.aIndex.length); h.u32(0);
      h.u64(vOff); h.u64(aOff); h.u64(total); h.u32(0);
      const hb = h.result(); if (hb.length !== HEADER_LEN - 4) throw new AecError('E_INTERNAL', 'header layout');
      const out = new Uint8Array(HEADER_LEN); out.set(hb); new DataView(out.buffer).setUint32(HEADER_LEN - 4, crc32(hb), true);
      return { parts: [out, ...this.parts, vb, ab], size: total };
    }
  }

  // ---------------- reader ----------------
  class AecReader {
    static async open(src) {
      if (src.size < HEADER_LEN) throw new AecError('E_TRUNC', 'file shorter than AEC1 header');
      const hb = await src.read(0, HEADER_LEN);
      for (let i = 0; i < 4; i++) if (hb[i] !== MAGIC[i]) throw new AecError('E_MAGIC', 'not an AEC1 file');
      const crcStored = new DataView(hb.buffer, hb.byteOffset, hb.byteLength).getUint32(HEADER_LEN - 4, true);
      if (crc32(hb, 0, HEADER_LEN - 4) !== crcStored) throw new AecError('E_HEADER_CRC', 'header CRC mismatch');
      const r = new ByteReader(hb, 4);
      const h = {};
      h.verMajor = r.u16(); h.verMinor = r.u16(); h.headerLen = r.u32(); h.flags = r.u32();
      if (h.verMinor>2) throw new AecError('E_VERSION','unsupported AEC1 minor version');
      if (h.verMajor !== 1) throw new AecError('E_VERSION', 'unsupported AEC1 major version ' + h.verMajor);
      if (h.headerLen !== HEADER_LEN) throw new AecError('E_HEADER', 'unexpected header length');
      if (h.flags & ~3) throw new AecError('E_FLAGS', 'unknown mandatory flags');
      h.hasVideo = !!(h.flags & 1); h.hasAudio = !!(h.flags & 2);
      h.cropW = r.u32(); h.cropH = r.u32(); h.codedW = r.u32(); h.codedH = r.u32(); h.fpsNum = r.u32(); h.fpsDen = r.u32();
      h.colorMatrix = r.u8(); h.colorRange = r.u8(); h.chroma = r.u8(); h.profile = r.u8();
      h.videoFrames = r.u32(); h.gopMax = r.u32();
      h.sampleRate = r.u32(); h.channels = r.u8(); h.audioCodec = r.u8(); h.audioBlock = r.u16();
      h.videoQp = r.u8(); h.audioQuality = r.u8(); r.u16();
      h.audioSamples = r.u64(); h.durationTicks = r.u64(); h.timebase = r.u32();
      h.videoIndexCount = r.u32(); h.audioIndexCount = r.u32(); r.u32();
      h.videoIndexOffset = r.u64(); h.audioIndexOffset = r.u64(); h.fileSize = r.u64();
      if (h.timebase !== TIMEBASE) throw new AecError('E_HEADER', 'unsupported timebase');
      if (h.fileSize !== src.size) throw new AecError('E_TRUNC', 'file size ' + src.size + ' != header ' + h.fileSize);
      if (h.hasVideo) {
        if (h.cropW < 2 || h.cropH < 2 || h.cropW > LIM.maxDim || h.cropH > LIM.maxDim || (h.cropW & 1) || (h.cropH & 1)) throw new AecError('E_DIM', 'bad video dimensions');
        if (h.codedW !== ((h.cropW + 15) & ~15) || h.codedH !== ((h.cropH + 15) & ~15)) throw new AecError('E_DIM', 'coded size mismatch');
        if (!h.fpsNum || !h.fpsDen || h.fpsNum > 1e7 || h.fpsDen > 1e7) throw new AecError('E_HEADER', 'bad frame rate');
        if (h.chroma !== 1) throw new AecError('E_UNSUPPORTED', 'only 4:2:0 supported');
      }
      if (h.hasAudio) {
        if (h.channels < 1 || h.channels > 2) throw new AecError('E_CHANNELS', 'bad channel count');
        if (h.sampleRate < 8000 || h.sampleRate > 192000) throw new AecError('E_HEADER', 'bad sample rate');
        if (!(h.audioCodec===1&&h.audioBlock===1024) && !(h.verMinor===2&&h.audioCodec===2&&h.audioBlock===0&&[24000,48000].includes(h.sampleRate))) throw new AecError('E_UNSUPPORTED', 'unknown audio codec');
      }
      if (h.videoIndexCount > LIM.maxIndex || h.audioIndexCount > LIM.maxIndex) throw new AecError('E_INDEX', 'index too large');
      if (!h.hasVideo && h.videoIndexCount) throw new AecError('E_INDEX', 'video index without video track');
      if (!h.hasAudio && h.audioIndexCount) throw new AecError('E_INDEX', 'audio index without audio track');
      const vLen = h.videoIndexCount * ENTRY_LEN + 4, aLen = h.audioIndexCount * ENTRY_LEN + 4;
      if (h.videoIndexOffset < HEADER_LEN || h.audioIndexOffset !== h.videoIndexOffset + vLen || h.audioIndexOffset + aLen !== h.fileSize) throw new AecError('E_INDEX', 'index placement invalid');
      const a = new AecReader(src, h);
      a.video = await a._readIndex(h.videoIndexOffset, h.videoIndexCount, 'v');
      a.audio = await a._readIndex(h.audioIndexOffset, h.audioIndexCount, 'a');
      a._validate();
      return a;
    }
    constructor(src, h) { this.src = src; this.h = h; this.video = []; this.audio = []; }
    async _readIndex(off, count, kind) {
      const raw = await this.src.read(off, count * ENTRY_LEN + 4);
      const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
      if (crc32(raw, 0, count * ENTRY_LEN) !== dv.getUint32(count * ENTRY_LEN, true)) throw new AecError('E_INDEX_CRC', (kind === 'v' ? 'video' : 'audio') + ' index CRC mismatch');
      const r = new ByteReader(raw, 0, count * ENTRY_LEN), out = [];
      for (let i = 0; i < count; i++) {
        if (kind === 'v') { out.push({ offset: r.u64(), size: r.u32(), firstFrame: r.u32(), frameCount: r.u32(), crc: r.u32(), mode: r.u32() }); r.u32(); }
        else { out.push({ offset: r.u64(), size: r.u32(), firstSample: r.u64(), sampleCount: r.u32(), crc: r.u32(), mode: r.u32() }); }
      }
      return out;
    }
    _validate() {
      const h = this.h; let pos = HEADER_LEN, next = 0;
      const chunks = [];
      for (const e of this.video) {
        if (e.mode !== 0 && !(e.mode===1&&h.verMinor>=1)) throw new AecError('E_UNSUPPORTED', 'unknown video chunk mode ' + e.mode);
        if(e.mode===1&&(e.frameCount>300||e.size>64*1024*1024||e.size<40))throw new AecError('E_INDEX','YCL segment bounds');
        if (e.firstFrame !== next || e.frameCount < 1 || e.frameCount > LIM.maxGopFrames) throw new AecError('E_INDEX', 'video index not contiguous');
        if (e.size > LIM.maxChunk || e.size < 2 + 4 * e.frameCount) throw new AecError('E_INDEX', 'video chunk size invalid');
        next += e.frameCount; chunks.push(e);
      }
      if (next !== h.videoFrames) throw new AecError('E_INDEX', 'video frame count mismatch');
      let ns = 0;
      for (const e of this.audio) {
        if (e.mode !== (h.audioCodec===2?1:0)) throw new AecError('E_UNSUPPORTED', 'unknown audio chunk mode');
        if(e.mode===1&&(e.sampleCount>h.sampleRate*6||e.size>64*1024*1024||e.size<37))throw new AecError('E_INDEX','ORC3 segment bounds');
        if (e.firstSample !== ns || e.sampleCount < 1 || e.sampleCount > LIM.maxAudioSegSamples) throw new AecError('E_INDEX', 'audio index not contiguous');
        if (e.size > LIM.maxChunk || e.size < 4) throw new AecError('E_INDEX', 'audio chunk size invalid');
        ns += e.sampleCount; chunks.push(e);
      }
      if (ns !== h.audioSamples) throw new AecError('E_INDEX', 'audio sample count mismatch');
      chunks.sort((x, y) => x.offset - y.offset);
      for (const c of chunks) {
        if (c.offset < pos) throw new AecError('E_INDEX', 'chunks overlap or precede data area');
        pos = c.offset + c.size;
        if (pos > h.videoIndexOffset) throw new AecError('E_INDEX', 'chunk beyond data area');
      }
    }
    get fps() { return this.h.fpsNum / this.h.fpsDen; }
    get duration() { return this.h.durationTicks / TIMEBASE; }
    frameTime(n) { return frameToTicks(this.h, n) / TIMEBASE; }
    findGop(frame) {
      if (frame < 0 || frame >= this.h.videoFrames) throw new AecError('E_RANGE', 'frame out of range');
      let lo = 0, hi = this.video.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.video[mid].firstFrame <= frame) lo = mid; else hi = mid - 1; }
      return lo;
    }
    findSegment(sample) {
      if (sample < 0 || sample >= this.h.audioSamples) throw new AecError('E_RANGE', 'sample out of range');
      let lo = 0, hi = this.audio.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.audio[mid].firstSample <= sample) lo = mid; else hi = mid - 1; }
      return lo;
    }
    async _readChunk(e) {
      const b = await this.src.read(e.offset, e.size);
      if (b.length !== e.size) throw new AecError('E_TRUNC', 'short read');
      if (crc32(b) !== e.crc) throw new AecError('E_CHUNK_CRC', 'chunk CRC mismatch at offset ' + e.offset);
      return b;
    }
    // -> array of packets (Uint8Array views) of the GOP
    async readGop(i) {
      const e = this.video[i]; if (!e) throw new AecError('E_RANGE', 'no such GOP');
      if(e.mode!==0)throw new AecError('E_UNSUPPORTED','not an AECV1 GOP');
      const b = await this._readChunk(e), r = new ByteReader(b);
      const n = r.u16(); if (n !== e.frameCount) throw new AecError('E_CORRUPT', 'GOP frame count mismatch');
      const sizes = []; let sum = 0; for (let k = 0; k < n; k++) { const s = r.u32(); sizes.push(s); sum += s; }
      if (r.p + sum !== b.length) throw new AecError('E_CORRUPT', 'GOP size table mismatch');
      return sizes.map(s => r.bytes(s));
    }
    async readYclSegment(i) {const e=this.video[i];if(!e||e.mode!==1)throw new AecError('E_RANGE','not a YCL segment');return this._readChunk(e);}
    async readAudioSegment(i) { const e = this.audio[i]; if (!e) throw new AecError('E_RANGE', 'no such segment'); return this._readChunk(e); }
    // Verify every chunk CRC; returns {gops, segments, bytes}
    async verify(onProgress) {
      let bytes = 0, n = 0; const total = this.video.length + this.audio.length;
      for (const e of this.video) { await this._readChunk(e); bytes += e.size; if (onProgress) onProgress(++n / total); }
      for (const e of this.audio) { await this._readChunk(e); bytes += e.size; if (onProgress) onProgress(++n / total); }
      return { gops: this.video.length, segments: this.audio.length, bytes };
    }
  }

  AEC.AecWriter = AecWriter; AEC.AecReader = AecReader; AEC.bufferSource = bufferSource; AEC.blobSource = blobSource;
  AEC.frameToTicks = frameToTicks; AEC.ticksToFrame = ticksToFrame; AEC.AEC1_LIMITS = LIM;
})(AEC);
