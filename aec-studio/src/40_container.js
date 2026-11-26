// AEC Studio – 40_container: AEC1 container writer/reader (see AEC1_FORMAT.md).
(function (AEC) {
  'use strict';
  const { AecError, ByteWriter, ByteReader, crc32, TIMEBASE } = AEC;
  const HEADER_LEN = 128, ENTRY_LEN = 32, MAGIC = [0x41, 0x45, 0x43, 0x31];   // "AEC1"
  const LIM = { maxDim: 8192, maxChunk: 256 * 1024 * 1024, maxIndex: 250000, maxEntries: 250000, maxGopFrames: 4096, maxAudioSegSamples: 1 << 20 };

  function uint(n, max=Number.MAX_SAFE_INTEGER) { return Number.isSafeInteger(n) && n>=0 && n<=max; }
  function requireThat(ok, code, message) { if (!ok) throw new AecError(code,message); }
  function ratio(n, mul, den) {
    requireThat(uint(n)&&uint(mul)&&uint(den)&&den>0,'E_RANGE','invalid time ratio');
    const v=BigInt(n)*BigInt(mul)/BigInt(den);
    requireThat(v<=BigInt(Number.MAX_SAFE_INTEGER),'E_RANGE','time exceeds safe integer');return Number(v);
  }
  function frameToTicks(h, n) { return ratio(n,h.fpsDen*TIMEBASE,h.fpsNum); }
  // Inverse of floor-quantized frame start, including fractional-tick frame rates.
  function ticksToFrame(h, t) {
    requireThat(uint(t)&&uint(h.fpsNum)&&h.fpsNum>0&&uint(h.fpsDen)&&h.fpsDen>0,'E_RANGE','invalid time');
    const v=((BigInt(t)+1n)*BigInt(h.fpsNum)-1n)/(BigInt(h.fpsDen)*BigInt(TIMEBASE));
    requireThat(v<=BigInt(Number.MAX_SAFE_INTEGER),'E_RANGE','frame exceeds safe integer');return Number(v);
  }
  function duration(h) {return Math.max(h.hasVideo?frameToTicks(h,h.videoFrames):0,h.hasAudio?ratio(h.audioSamples,TIMEBASE,h.sampleRate):0);}
  function readBounds(size,off,len) {requireThat(uint(size)&&uint(off)&&uint(len)&&off<=size&&len<=size-off,'E_TRUNC','read past end');}
  async function exactRead(src,off,len) {readBounds(src.size,off,len);const b=await src.read(off,len);requireThat(b instanceof Uint8Array&&b.length===len,'E_TRUNC','short or invalid read');return b;}
  function packetCheck(q,first) {requireThat(q instanceof Uint8Array&&q.length>=7,'E_CORRUPT','video packet too short');requireThat(q[0]<=1&&q[1]<=51&&q[2]===0&&(!first||q[0]===0),'E_CORRUPT','invalid video packet header or missing GOP anchor');}


  // ---------------- sources ----------------
  function bufferSource(u8) {
    return { size: u8.length, read: async (off, len) => { readBounds(u8.length,off,len); return u8.subarray(off, off + len); } };
  }
  function blobSource(blob) {
    return { size: blob.size, read: async (off, len) => { readBounds(blob.size,off,len); return new Uint8Array(await blob.slice(off, off + len).arrayBuffer()); } };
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
      if(this.hasVideo)requireThat(uint(p.cropW,LIM.maxDim)&&uint(p.cropH,LIM.maxDim)&&p.cropW>=2&&p.cropH>=2&&!(p.cropW&1)&&!(p.cropH&1)&&uint(p.fpsNum,1e7)&&uint(p.fpsDen,1e7)&&p.fpsNum<=p.fpsDen*TIMEBASE,'E_ARG','invalid video parameters');
      if(this.hasAudio)requireThat(uint(p.sampleRate,192000)&&p.sampleRate>=8000&&[1,2].includes(p.channels)&&[1,2].includes(p.audioCodec||1)&&((p.audioCodec||1)!==2||[24000,48000].includes(p.sampleRate)),'E_ARG','invalid audio parameters');
      requireThat(uint(this.p.gopMax,LIM.maxGopFrames)&&uint(this.p.videoQp,255)&&uint(this.p.audioQuality,255)&&uint(this.p.profile,255)&&uint(this.p.colorMatrix,255)&&uint(this.p.colorRange,255),'E_ARG','invalid header parameters');
      this.parts = []; this.pos = HEADER_LEN;
      this.vIndex = []; this.aIndex = [];
      this.frames = 0; this.samples = 0;
    }
    addVideoGop(packets) {
      if (!this.hasVideo || !Array.isArray(packets) || !packets.length || packets.length > LIM.maxGopFrames) throw new AecError('E_ARG', 'bad GOP size');
      let size = 2 + 4 * packets.length; for (let i=0;i<packets.length;i++){const q=packets[i];packetCheck(q,i===0);size+=q.length;}
      this._reserve(size,packets.length,0);
      const w = new ByteWriter(size); w.u16(packets.length); for (const q of packets) w.u32(q.length); for (const q of packets) w.bytes(q);
      const chunk = w.result();
      this.vIndex.push({ offset: this.pos, size: chunk.length, firstFrame: this.frames, frameCount: packets.length, crc: crc32(chunk), mode: 0 });
      this.parts.push(chunk); this.pos += chunk.length; this.frames += packets.length;
    }
    // P04 extension: one bounded, independently decodable complete YCL9/A/B/C segment.
    addYclSegment(data, count) {
      if (!this.hasVideo || !Number.isInteger(count) || count<1 || count>300 || !(data instanceof Uint8Array) || data.length<40 || data.length>64*1024*1024) throw new AecError('E_ARG','bad YCL segment');
      this._reserve(data.length,count,0);
      this.vIndex.push({offset:this.pos,size:data.length,firstFrame:this.frames,frameCount:count,crc:crc32(data),mode:1});
      this.parts.push(data);this.pos+=data.length;this.frames+=count;
    }
    // seg: {data, firstSample, sampleCount}; must be contiguous
    addAudioSegment(seg) {
      if (!this.hasAudio||!seg||seg.firstSample !== this.samples||!uint(seg.sampleCount,LIM.maxAudioSegSamples)||!seg.sampleCount||!(seg.data instanceof Uint8Array)||seg.data.length<4) throw new AecError('E_ARG', 'invalid or noncontiguous audio segment');
      if(this.p.audioCodec===2)requireThat(seg.sampleCount<=this.p.sampleRate*6&&seg.data.length>=37&&seg.data.length<=64*1024*1024,'E_ARG','ORC3 segment bounds');
      this._reserve(seg.data.length,0,seg.sampleCount);
      this.aIndex.push({ offset: this.pos, size: seg.data.length, firstSample: seg.firstSample, sampleCount: seg.sampleCount, crc: crc32(seg.data), mode: this.p.audioCodec===2?1:0 });
      this.parts.push(seg.data); this.pos += seg.data.length; this.samples += seg.sampleCount;
    }
    _reserve(size,frames,samples) {
      requireThat(uint(size,LIM.maxChunk)&&uint(this.pos+size)&&uint(this.frames+frames,0xffffffff)&&uint(this.samples+samples)&&this.vIndex.length+this.aIndex.length<LIM.maxEntries,'E_LIMIT','writer limit');
    }
    // Returns {parts:[Uint8Array...], size}
    finish() {
      const p = this.p;
      requireThat((!this.hasVideo||this.frames>0)&&(!this.hasAudio||this.samples>0),'E_ARG','empty declared track');
      const vw = new ByteWriter(this.vIndex.length * ENTRY_LEN + 4);
      for (const e of this.vIndex) { vw.u64(e.offset); vw.u32(e.size); vw.u32(e.firstFrame); vw.u32(e.frameCount); vw.u32(e.crc); vw.u32(e.mode); vw.u32(0); }
      let vb = vw.result(); { const w = new ByteWriter(vb.length + 4); w.bytes(vb); w.u32(crc32(vb)); vb = w.result(); }
      const aw = new ByteWriter(this.aIndex.length * ENTRY_LEN + 4);
      for (const e of this.aIndex) { aw.u64(e.offset); aw.u32(e.size); aw.u64(e.firstSample); aw.u32(e.sampleCount); aw.u32(e.crc); aw.u32(e.mode); }
      let ab = aw.result(); { const w = new ByteWriter(ab.length + 4); w.bytes(ab); w.u32(crc32(ab)); ab = w.result(); }
      const vOff = this.pos, aOff = vOff + vb.length, total = aOff + ab.length;
      const dur = Math.max(this.hasVideo ? frameToTicks({ fpsNum: p.fpsNum || 1, fpsDen: p.fpsDen || 1 }, this.frames) : 0,
        this.hasAudio ? ratio(this.samples,TIMEBASE,p.sampleRate) : 0);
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
      if (!src || !uint(src.size) || src.size < HEADER_LEN) throw new AecError('E_TRUNC', 'file shorter than AEC1 header');
      const hb = await exactRead(src,0,HEADER_LEN);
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
      h.videoQp = r.u8(); h.audioQuality = r.u8(); requireThat(r.u16()===0,'E_HEADER','reserved field nonzero');
      h.audioSamples = r.u64(); h.durationTicks = r.u64(); h.timebase = r.u32();
      h.videoIndexCount = r.u32(); h.audioIndexCount = r.u32(); requireThat(r.u32()===0,'E_HEADER','reserved field nonzero');
      h.videoIndexOffset = r.u64(); h.audioIndexOffset = r.u64(); h.fileSize = r.u64(); requireThat(r.u32()===0,'E_HEADER','reserved field nonzero');
      requireThat(h.hasVideo||h.hasAudio,'E_FLAGS','no tracks');
      if (h.timebase !== TIMEBASE) throw new AecError('E_HEADER', 'unsupported timebase');
      if (h.fileSize !== src.size) throw new AecError('E_TRUNC', 'file size ' + src.size + ' != header ' + h.fileSize);
      if (h.hasVideo) {
        if (h.cropW < 2 || h.cropH < 2 || h.cropW > LIM.maxDim || h.cropH > LIM.maxDim || (h.cropW & 1) || (h.cropH & 1)) throw new AecError('E_DIM', 'bad video dimensions');
        if (h.codedW !== ((h.cropW + 15) & ~15) || h.codedH !== ((h.cropH + 15) & ~15)) throw new AecError('E_DIM', 'coded size mismatch');
        if (!h.fpsNum || !h.fpsDen || h.fpsNum > 1e7 || h.fpsDen > 1e7 || h.fpsNum > h.fpsDen*TIMEBASE) throw new AecError('E_HEADER', 'bad frame rate');
        if (h.gopMax > LIM.maxGopFrames) throw new AecError('E_HEADER','GOP limit');
        if (h.chroma !== 1) throw new AecError('E_UNSUPPORTED', 'only 4:2:0 supported');
      }
      if (h.hasAudio) {
        if (h.channels < 1 || h.channels > 2) throw new AecError('E_CHANNELS', 'bad channel count');
        if (h.sampleRate < 8000 || h.sampleRate > 192000) throw new AecError('E_HEADER', 'bad sample rate');
        if (!(h.audioCodec===1&&h.audioBlock===1024) && !(h.verMinor===2&&h.audioCodec===2&&h.audioBlock===0&&[24000,48000].includes(h.sampleRate))) throw new AecError('E_UNSUPPORTED', 'unknown audio codec');
      }
      if (h.videoIndexCount > LIM.maxIndex || h.audioIndexCount > LIM.maxIndex || h.videoIndexCount+h.audioIndexCount>LIM.maxEntries) throw new AecError('E_INDEX', 'index too large');
      if (!h.hasVideo && h.videoIndexCount) throw new AecError('E_INDEX', 'video index without video track');
      if (!h.hasAudio && h.audioIndexCount) throw new AecError('E_INDEX', 'audio index without audio track');
      requireThat(h.hasVideo ? h.videoIndexCount>0&&h.videoFrames>0 : h.videoFrames===0,'E_INDEX','empty or undeclared video track');
      requireThat(h.hasAudio ? h.audioIndexCount>0&&h.audioSamples>0 : h.audioSamples===0,'E_INDEX','empty or undeclared audio track');
      requireThat(h.durationTicks===duration(h),'E_HEADER','duration does not match track totals');
      const vLen = h.videoIndexCount * ENTRY_LEN + 4, aLen = h.audioIndexCount * ENTRY_LEN + 4;
      if (h.videoIndexOffset < HEADER_LEN || h.videoIndexOffset > h.fileSize || vLen > h.fileSize-h.videoIndexOffset || h.audioIndexOffset !== h.videoIndexOffset + vLen || aLen !== h.fileSize-h.audioIndexOffset) throw new AecError('E_INDEX', 'index placement invalid');
      const a = new AecReader(src, h);
      a.video = await a._readIndex(h.videoIndexOffset, h.videoIndexCount, 'v');
      a.audio = await a._readIndex(h.audioIndexOffset, h.audioIndexCount, 'a');
      a._validate();
      return a;
    }
    constructor(src, h) { this.src = src; this.h = h; this.video = []; this.audio = []; }
    async _readIndex(off, count, kind) {
      const raw = await exactRead(this.src,off,count * ENTRY_LEN + 4);
      const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
      if (crc32(raw, 0, count * ENTRY_LEN) !== dv.getUint32(count * ENTRY_LEN, true)) throw new AecError('E_INDEX_CRC', (kind === 'v' ? 'video' : 'audio') + ' index CRC mismatch');
      const r = new ByteReader(raw, 0, count * ENTRY_LEN), out = [];
      for (let i = 0; i < count; i++) {
        if (kind === 'v') { out.push({ offset: r.u64(), size: r.u32(), firstFrame: r.u32(), frameCount: r.u32(), crc: r.u32(), mode: r.u32() }); requireThat(r.u32()===0,'E_INDEX','reserved video index field nonzero'); }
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
        if (e.size > LIM.maxChunk || e.size < (e.mode===0?2+11*e.frameCount:40)) throw new AecError('E_INDEX', 'video chunk size invalid');
        next += e.frameCount; requireThat(uint(next,0xffffffff),'E_INDEX','frame count overflow'); chunks.push(e);
      }
      if (next !== h.videoFrames) throw new AecError('E_INDEX', 'video frame count mismatch');
      let ns = 0;
      for (const e of this.audio) {
        if (e.mode !== (h.audioCodec===2?1:0)) throw new AecError('E_UNSUPPORTED', 'unknown audio chunk mode');
        if(e.mode===1&&(e.sampleCount>h.sampleRate*6||e.size>64*1024*1024||e.size<37))throw new AecError('E_INDEX','ORC3 segment bounds');
        if (e.firstSample !== ns || e.sampleCount < 1 || e.sampleCount > LIM.maxAudioSegSamples) throw new AecError('E_INDEX', 'audio index not contiguous');
        if (e.size > LIM.maxChunk || e.size < 4) throw new AecError('E_INDEX', 'audio chunk size invalid');
        ns += e.sampleCount; requireThat(uint(ns),'E_INDEX','sample count overflow'); chunks.push(e);
      }
      if (ns !== h.audioSamples) throw new AecError('E_INDEX', 'audio sample count mismatch');
      chunks.sort((x, y) => x.offset - y.offset);
      for (const c of chunks) {
        if (c.offset !== pos) throw new AecError('E_INDEX', 'chunks overlap or leave a gap');
        requireThat(c.offset<=h.videoIndexOffset&&c.size<=h.videoIndexOffset-c.offset,'E_INDEX','chunk outside data area');
        pos = c.offset + c.size;
        if (pos > h.videoIndexOffset) throw new AecError('E_INDEX', 'chunk beyond data area');
      }
      requireThat(pos===h.videoIndexOffset,'E_INDEX','unindexed bytes before index');
    }
    get fps() { return this.h.fpsNum / this.h.fpsDen; }
    get duration() { return this.h.durationTicks / TIMEBASE; }
    frameTime(n) { return frameToTicks(this.h, n) / TIMEBASE; }
    findGop(frame) {
      if (!uint(frame) || frame >= this.h.videoFrames) throw new AecError('E_RANGE', 'frame out of range');
      let lo = 0, hi = this.video.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.video[mid].firstFrame <= frame) lo = mid; else hi = mid - 1; }
      return lo;
    }
    findSegment(sample) {
      if (!uint(sample) || sample >= this.h.audioSamples) throw new AecError('E_RANGE', 'sample out of range');
      let lo = 0, hi = this.audio.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.audio[mid].firstSample <= sample) lo = mid; else hi = mid - 1; }
      return lo;
    }
    async _readChunk(e) {
      const b = await exactRead(this.src,e.offset,e.size);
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
      return sizes.map((s,i) => {const q=r.bytes(s);packetCheck(q,i===0);return q;});
    }
    async readYclSegment(i) {const e=this.video[i];if(!e||e.mode!==1)throw new AecError('E_RANGE','not a YCL segment');return this._readChunk(e);}
    async readAudioSegment(i) { const e = this.audio[i]; if (!e) throw new AecError('E_RANGE', 'no such segment'); return this._readChunk(e); }
    // Verify every chunk CRC; returns {gops, segments, bytes}
    async verify(onProgress) {
      let bytes = 0, n = 0; const total = this.video.length + this.audio.length;
      for (let i=0;i<this.video.length;i++) {const e=this.video[i]; if(e.mode===0)await this.readGop(i);else await this._readChunk(e); bytes += e.size; if (onProgress) onProgress(++n / total); }
      for (const e of this.audio) { await this._readChunk(e); bytes += e.size; if (onProgress) onProgress(++n / total); }
      return { gops: this.video.length, segments: this.audio.length, bytes };
    }
  }

  AEC.AecWriter = AecWriter; AEC.AecReader = AecReader; AEC.bufferSource = bufferSource; AEC.blobSource = blobSource;
  AEC.frameToTicks = frameToTicks; AEC.ticksToFrame = ticksToFrame; AEC.AEC1_LIMITS = LIM;
})(AEC);
