// AEC Studio – 30_audio: AECA1 audio codec (MDCT 1024, sine window, M/S, band scalefactors,
// context-adaptive range coding). Segments are independently decodable (K blocks + 1 overlap frame).
(function (AEC) {
  'use strict';
  const { AecError, EncIO, DecIO, newProbs } = AEC;

  const N = 1024;                    // hop size / number of MDCT lines
  const EDGES = Int32Array.from([0, 4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 448, 512, 640, 768, 896, 1024]);
  const NB = EDGES.length - 1;       // 28 bands
  const SF_MIN = -16, SF_MAX = 100;
  const SEG_BLOCKS = 32;
  const SQRT1_2 = Math.SQRT1_2;

  // ---------- fast DCT-IV via N/2-point complex FFT ----------
  function makeDct4(n) {
    const m = n >> 1, c = new Float64Array(m), s = new Float64Array(m);
    for (let i = 0; i < m; i++) { const a = -Math.PI * (4 * i + 0.5) / (4 * n); c[i] = Math.cos(a); s[i] = Math.sin(a); }
    const rev = new Uint32Array(m); let lg = 0; while ((1 << lg) < m) lg++;
    for (let i = 0; i < m; i++) { let r = 0; for (let b = 0; b < lg; b++) if (i & (1 << b)) r |= 1 << (lg - 1 - b); rev[i] = r; }
    const wr = new Float64Array(m >> 1), wi = new Float64Array(m >> 1);
    for (let i = 0; i < (m >> 1); i++) { wr[i] = Math.cos(-2 * Math.PI * i / m); wi[i] = Math.sin(-2 * Math.PI * i / m); }
    const re = new Float64Array(m), im = new Float64Array(m);
    return function dct4(x, out) {     // x,out: Float64Array(n); out may not alias x
      for (let i = 0; i < m; i++) {
        const a = x[2 * i], b = x[n - 1 - 2 * i], j = rev[i];
        re[j] = a * c[i] - b * s[i]; im[j] = a * s[i] + b * c[i];
      }
      for (let len = 2; len <= m; len <<= 1) {
        const half = len >> 1, step = m / len;
        for (let i = 0; i < m; i += len) for (let k = 0; k < half; k++) {
          const w_r = wr[k * step], w_i = wi[k * step], p = i + k, q = p + half;
          const tr = re[q] * w_r - im[q] * w_i, ti = re[q] * w_i + im[q] * w_r;
          re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
        }
      }
      for (let k = 0; k < m; k++) {
        const yr = re[k] * c[k] - im[k] * s[k], yi = re[k] * s[k] + im[k] * c[k];
        out[2 * k] = yr; out[n - 1 - 2 * k] = -yi;
      }
    };
  }

  const DCT4 = makeDct4(N);
  const WINDOW = new Float64Array(2 * N);
  for (let i = 0; i < 2 * N; i++) WINDOW[i] = Math.sin(Math.PI * (i + 0.5) / (2 * N));
  const SCALE = Math.sqrt(2 / N);
  const _fold = new Float64Array(N), _tmp = new Float64Array(N);

  // z: Float64Array(2N) already windowed -> X: Float64Array(N)  (orthonormal-scaled MDCT)
  function mdct(z, X) {
    const h = N >> 1;
    for (let n = 0; n < h; n++) {
      _fold[n] = -z[N + h - 1 - n] - z[N + h + n];     // -c_r - d
      _fold[h + n] = z[n] - z[N - 1 - n];              //  a - b_r
    }
    DCT4(_fold, X);
    for (let k = 0; k < N; k++) X[k] *= SCALE;
  }
  // X: Float64Array(N) -> y: Float64Array(2N) (unwindowed time-aliased output, orthonormal scaling)
  function imdct(X, y) {
    DCT4(X, _tmp);
    const h = N >> 1;
    for (let n = 0; n < h; n++) {
      const u = _tmp[n], v = _tmp[h + n];
      y[n] = v * SCALE; y[N - 1 - n] = -v * SCALE;
      y[N + h - 1 - n] = -u * SCALE; y[N + h + n] = -u * SCALE;
    }
  }

  // ---------- context layout ----------
  let _o = 0; const alloc = (n) => { const r = _o; _o += n; return r; };
  const A_MS = alloc(1), A_LAST = alloc(2 * 16), A_ZB = alloc(2 * 2), A_SF0 = alloc(2 * 16), A_SF = alloc(2 * 16);
  const A_Z = alloc(2 * 2 * 10), A_M = alloc(2 * 10 * 6), A_ESC = alloc(2 * 16);
  const A_TOTAL = _o;
  const CTXMAP = Uint8Array.from([0, 1, 2, 3, 4, 5, 5, 6, 6, 7, 7, 7, 8, 8, 8, 8]);   // t>=16 -> 9
  function zig(s) { return s > 0 ? 2 * s - 1 : -2 * s; }
  function unzig(u) { return (u & 1) ? (u + 1) >> 1 : -(u >> 1); }

  class AudioState {
    constructor(channels) {
      this.ch = channels; this.P = newProbs(A_TOTAL);
      this.prevQ = []; this.prevSf0 = [];
      for (let c = 0; c < channels; c++) { this.prevQ.push(new Int16Array(N + 2)); this.prevSf0.push(40); }
    }
    reset() { this.P.fill(1024); for (let c = 0; c < this.ch; c++) { this.prevQ[c].fill(0); this.prevSf0[c] = 40; } }
  }

  // Symmetric frame syntax. fr = { ms, q:[Int16Array(N)...], sf:[Int8Array(NB)...], last:[n...] }.
  function codeFrame(io, st, fr) {
    const P = st.P, enc = io.enc, ch = st.ch;
    if (ch === 2) fr.ms = io.bit(P, A_MS, enc ? fr.ms : 0);
    for (let c = 0; c < ch; c++) {
      const q = fr.q[c], sf = fr.sf[c], cc = c > 0 ? 1 : 0, pq = st.prevQ[c];
      const last = io.uint(P, A_LAST + cc * 16, enc ? fr.last[c] : 0);
      if (last > NB) throw new AecError('E_CORRUPT', 'band count out of range');
      fr.last[c] = last;
      let prevSf = st.prevSf0[c], prevZero = 0, firstSf = true;
      if (!enc) q.fill(0);
      for (let b = 0; b < last; b++) {
        const lo = EDGES[b], hi = EDGES[b + 1];
        let zero = 0;
        if (enc) { zero = 1; for (let k = lo; k < hi; k++) if (q[k] !== 0) { zero = 0; break; } }
        zero = io.bit(P, A_ZB + cc * 2 + prevZero, zero);
        prevZero = zero;
        if (zero) { sf[b] = 0; continue; }
        let d = enc ? sf[b] - prevSf : 0;
        d = unzig(io.uint(P, (firstSf ? A_SF0 : A_SF) + cc * 16, enc ? zig(d) : 0));
        const v = prevSf + d;
        if (v < SF_MIN || v > SF_MAX) throw new AecError('E_CORRUPT', 'scalefactor out of range');
        sf[b] = v; prevSf = v;
        if (firstSf) { st.prevSf0[c] = v; firstSf = false; }
        for (let k = lo; k < hi; k++) {
          const a1 = k > 0 ? abs16(q[k - 1]) : 0, a2 = k > 1 ? abs16(q[k - 2]) : 0;
          const t = 2 * a1 + a2 + pq[k] + 2 * pq[k + 1] + pq[k + 2];   // pq is offset by +1
          const ci = t < 16 ? CTXMAP[t] : 9;
          const zc = A_Z + (cc * 2 + (k < 64 ? 0 : 1)) * 10 + ci;
          const val = enc ? q[k] : 0, am = enc ? abs16(val) : 0;
          if (!io.bit(P, zc, am !== 0 ? 1 : 0)) { if (!enc) q[k] = 0; continue; }
          let mag = 1;
          const mb = A_M + (cc * 10 + ci) * 6;
          for (let i = 0; i < 6; i++) {
            if (!io.bit(P, mb + i, enc ? (am > mag ? 1 : 0) : 0)) break;
            mag++;
          }
          if (mag === 7) mag += io.uint(P, A_ESC + cc * 16, enc ? am - 7 : 0);
          if (mag > 32767) throw new AecError('E_CORRUPT', 'level out of range');
          const neg = io.direct(1, enc ? (val < 0 ? 1 : 0) : 0);
          if (!enc) q[k] = neg ? -mag : mag;
        }
      }
      // remember |q| of this frame for the next frame's context (offset by +1)
      for (let k = 0; k < N; k++) pq[k + 1] = Math.min(32, abs16(q[k]));
    }
  }
  function abs16(v) { return v < 0 ? -v : v; }
  function sfStep(sf) { return Math.pow(2, sf / 4); }

  // ============================== ENCODER ==============================
  class AudioEncoder {
    // opts: sampleRate, channels (1|2), quality 0..100, segBlocks
    constructor(opts) {
      this.sampleRate = opts.sampleRate; this.ch = opts.channels;
      if (this.ch < 1 || this.ch > 2) throw new AecError('E_CHANNELS', 'only mono/stereo supported');
      this.segBlocks = opts.segBlocks || SEG_BLOCKS;
      this.setQuality(opts.quality === undefined ? 60 : opts.quality);
      this.buf = []; for (let c = 0; c < this.ch; c++) this.buf.push(new Float32Array(0));
      this.pushed = 0;               // total samples per channel pushed
      this.nextFrame = 0;            // next MDCT frame index to analyse
      this.qframes = [];             // quantised frames not yet fully emitted (index base = this.qBase)
      this.qBase = 0;
      this.segIndex = 0;
      this.segments = [];
      this.state = new AudioState(this.ch);
      this.totalBytes = 0;
      this.msFrames = 0;
    }
    setQuality(q) {
      this.quality = q;
      this.snrLF = 2 + 0.12 * q; this.snrHF = this.snrLF - 6;
      this.tAbs = 60 * Math.pow(2, -q / 20);
    }
    // planar Float32Array per channel, samples in [-1,1]
    push(chs) {
      for (let c = 0; c < this.ch; c++) {
        const add = chs[c], old = this.buf[c], nb = new Float32Array(old.length + add.length);
        nb.set(old); nb.set(add, old.length); this.buf[c] = nb;
      }
      this.pushed += chs[0].length;
      this._analyse(false);
    }
    finish() {
      this._analyse(true);
      return this.segments.splice(0);
    }
    takeSegments() { return this.segments.splice(0); }
    // buf[c] holds samples starting at absolute index this.bufStart (frames drop consumed audio)
    _analyse(final) {
      const bufStart = (this.bufStart || 0);
      let blocks = Math.ceil(this.pushed / N), lastFrame;
      lastFrame = final ? blocks : Math.floor(this.pushed / N) - 1;   // frame f needs samples up to (f+1)N
      const z = new Float64Array(2 * N), X = [new Float64Array(N), new Float64Array(N)];
      let startAbs = bufStart;
      while (this.nextFrame <= lastFrame) {
        const f = this.nextFrame, s0 = (f - 1) * N;
        for (let c = 0; c < this.ch; c++) {
          const b = this.buf[c];
          for (let i = 0; i < 2 * N; i++) {
            const idx = s0 + i - startAbs;
            const v = (s0 + i >= 0 && idx >= 0 && idx < b.length && s0 + i < this.pushed) ? b[idx] * 32768 : 0;
            z[i] = v * WINDOW[i];
          }
          mdct(z, X[c]);
        }
        this.qframes.push(this._quantFrame(X));
        this.nextFrame++;
        this._emitSegments(final, blocks);
      }
      // drop consumed samples (keep from frame nextFrame-1 start)
      const keepFrom = Math.max(0, (this.nextFrame - 1) * N - N);
      if (keepFrom > startAbs) {
        const drop = keepFrom - startAbs;
        for (let c = 0; c < this.ch; c++) this.buf[c] = this.buf[c].slice(Math.min(drop, this.buf[c].length));
        this.bufStart = keepFrom;
      }
    }
    _quantFrame(X) {
      const ch = this.ch, fr = { ms: 0, q: [], sf: [], last: [] };
      let spec = [X[0], X[1]];
      if (ch === 2) {
        const M = new Float64Array(N), S = new Float64Array(N);
        for (let k = 0; k < N; k++) { M[k] = (X[0][k] + X[1][k]) * SQRT1_2; S[k] = (X[0][k] - X[1][k]) * SQRT1_2; }
        let cLR = 0, cMS = 0;
        for (let b = 0; b < NB; b++) {
          cLR += bandBits(X[0], b) + bandBits(X[1], b); cMS += bandBits(M, b) + bandBits(S, b);
        }
        if (cMS < cLR * 0.97) { fr.ms = 1; spec = [M, S]; this.msFrames++; }
      }
      for (let c = 0; c < ch; c++) {
        const q = new Int16Array(N), sf = new Int8Array(NB), x = spec[c];
        let last = 0;
        for (let b = 0; b < NB; b++) {
          const lo = EDGES[b], hi = EDGES[b + 1];
          let e = 0; for (let k = lo; k < hi; k++) e += x[k] * x[k];
          e /= (hi - lo);
          const fpos = (lo + hi) / 2 / N;
          const snr = this.snrLF + (this.snrHF - this.snrLF) * fpos;
          const noise = Math.max(this.tAbs * this.tAbs, e * Math.pow(10, -snr / 10));
          if (e < noise * 0.5) continue;                                    // inaudible / below target: zero band
          let s = Math.round(4 * Math.log2(Math.sqrt(12 * noise)));
          s = Math.max(SF_MIN, Math.min(SF_MAX, s));
          const step = sfStep(s); let nz = 0;
          for (let k = lo; k < hi; k++) {
            const a = Math.abs(x[k]) / step; let l = Math.floor(a + 0.40);
            if (l > 32767) l = 32767;
            if (l) { q[k] = x[k] < 0 ? -l : l; nz++; }
          }
          if (nz) { sf[b] = s; last = b + 1; }
        }
        fr.q.push(q); fr.sf.push(sf); fr.last.push(last);
      }
      return fr;
    }
    _emitSegments(final, blocks) {
      const K = this.segBlocks;
      for (;;) {
        const s = this.segIndex, f0 = s * K;
        const totalBlocks = final ? blocks : Infinity;
        const blocksInSeg = Math.min(K, totalBlocks - f0);
        if (blocksInSeg <= 0) return;
        const needFrames = blocksInSeg + 1;
        const have = this.qBase + this.qframes.length - f0;
        if (!final && blocksInSeg !== K) return;
        if (have < needFrames) return;
        // encode frames f0 .. f0+blocksInSeg
        const st = this.state; st.reset();
        const sizes = [], parts = [];
        for (let i = 0; i < needFrames; i++) {
          const fr = this.qframes[f0 + i - this.qBase];
          const io = new EncIO(); codeFrame(io, st, fr);
          const bytes = io.finish(); sizes.push(bytes.length); parts.push(bytes);
        }
        let total = 2 + 2 * needFrames; for (const p of parts) total += p.length;
        const out = new Uint8Array(total), dv = new DataView(out.buffer);
        dv.setUint16(0, needFrames, true); let o = 2;
        for (const sz of sizes) { if (sz > 65535) throw new AecError('E_RANGE', 'audio frame too large'); dv.setUint16(o, sz, true); o += 2; }
        for (const p of parts) { out.set(p, o); o += p.length; }
        const firstSample = f0 * N, sampleCount = Math.min(blocksInSeg * N, this.pushed - firstSample);
        this.segments.push({ data: out, firstSample, sampleCount });
        this.totalBytes += out.length;
        this.segIndex++;
        // drop frames no longer needed (keep last frame of this segment = first of next)
        const dropTo = (f0 + blocksInSeg);
        const drop = dropTo - this.qBase;
        if (drop > 0) { this.qframes.splice(0, drop); this.qBase += drop; }
        if (blocksInSeg < K) return;
      }
    }
  }
  function bandBits(x, b) {
    let e = 0; const lo = EDGES[b], hi = EDGES[b + 1];
    for (let k = lo; k < hi; k++) e += x[k] * x[k];
    return (hi - lo) * Math.log2(1 + e / (hi - lo) / 16);
  }

  // ============================== DECODER ==============================
  class AudioDecoder {
    constructor(channels) {
      if (channels < 1 || channels > 2) throw new AecError('E_CHANNELS', 'bad channel count');
      this.ch = channels; this.state = new AudioState(channels);
    }
    // Returns planar Float32Array[] of `sampleCount` samples (values in [-1,1], not clipped).
    decodeSegment(data, sampleCount) {
      if (data.length < 2) throw new AecError('E_TRUNC', 'audio segment too short');
      const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
      const nf = dv.getUint16(0, true);
      if (nf < 2 || nf > 4096 || 2 + 2 * nf > data.length) throw new AecError('E_CORRUPT', 'bad audio frame count');
      if (!Number.isSafeInteger(sampleCount)||sampleCount > (nf - 1) * N || sampleCount <= (nf - 2)*N) throw new AecError('E_CORRUPT', 'sample count mismatch');
      const sizes = []; let o = 2 + 2 * nf, sum = 0;
      for (let i = 0; i < nf; i++) { const s = dv.getUint16(2 + 2 * i, true); if(s<5)throw new AecError('E_CORRUPT','audio packet too short'); sizes.push(s); sum += s; }
      if (o + sum !== data.length) throw new AecError('E_TRUNC', 'audio segment truncated');
      const st = this.state; st.reset();
      const ch = this.ch, out = []; for (let c = 0; c < ch; c++) out.push(new Float32Array((nf - 1) * N));
      const fr = { ms: 0, q: [], sf: [], last: [] };
      for (let c = 0; c < ch; c++) { fr.q.push(new Int16Array(N)); fr.sf.push(new Int8Array(NB)); fr.last.push(0); }
      const X = [new Float64Array(N), new Float64Array(N)], y = new Float64Array(2 * N);
      const tail = []; for (let c = 0; c < ch; c++) tail.push(new Float64Array(N));
      for (let i = 0; i < nf; i++) {
        const io = new DecIO(data, o, o + sizes[i]); o += sizes[i];
        codeFrame(io, st, fr);
        for (let c = 0; c < ch; c++) {
          const x = X[c], q = fr.q[c], sf = fr.sf[c]; x.fill(0);
          for (let b = 0; b < fr.last[c]; b++) {
            let any = false; const lo = EDGES[b], hi = EDGES[b + 1];
            for (let k = lo; k < hi; k++) if (q[k]) { any = true; break; }
            if (!any) continue;
            const step = sfStep(sf[b]);
            for (let k = lo; k < hi; k++) x[k] = q[k] * step;
          }
        }
        if (ch === 2 && fr.ms) for (let k = 0; k < N; k++) { const m = X[0][k], s = X[1][k]; X[0][k] = (m + s) * SQRT1_2; X[1][k] = (m - s) * SQRT1_2; }
        for (let c = 0; c < ch; c++) {
          imdct(X[c], y);
          if (i > 0) { const dst = out[c], base = (i - 1) * N; for (let n = 0; n < N; n++) dst[base + n] = (tail[c][n] + y[n] * WINDOW[n]) / 32768; }
          for (let n = 0; n < N; n++) tail[c][n] = y[N + n] * WINDOW[N + n];
        }
      }
      return out.map(a => a.subarray(0, sampleCount));
    }
  }

  AEC.AudioEncoder = AudioEncoder; AEC.AudioDecoder = AudioDecoder; AEC.AUDIO_N = N;
  AEC.audioInternals = { mdct, imdct, WINDOW, N, NB, EDGES };
})(AEC);
