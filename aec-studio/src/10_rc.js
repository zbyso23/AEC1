// AEC Studio – 10_rc: adaptive binary range coder (LZMA style, 11-bit probs) + symmetric IO.
(function (AEC) {
  'use strict';
  const { AecError } = AEC;
  const TOP = 0x1000000;       // 2^24
  const PROB_INIT = 1024;      // 0.5 in 11-bit
  const MAX_PREFIX = 24;       // max unary prefix length for uint()

  class RangeEncoder {
    constructor() {
      this.low = 0; this.range = 0xFFFFFFFF; this.cache = 0; this.cacheSize = 1;
      this.out = new Uint8Array(1024); this.n = 0;
    }
    _put(b) {
      if (this.n >= this.out.length) { const nb = new Uint8Array(this.out.length * 2); nb.set(this.out); this.out = nb; }
      this.out[this.n++] = b;
    }
    _shiftLow() {
      if (this.low < 0xFF000000 || this.low >= 0x100000000) {
        const carry = this.low >= 0x100000000 ? 1 : 0;
        let t = this.cache;
        do { this._put((t + carry) & 0xFF); t = 0xFF; } while (--this.cacheSize !== 0);
        this.cache = Math.floor(this.low / 0x1000000) & 0xFF;
      }
      this.cacheSize++;
      this.low = (this.low % 0x1000000) * 256;
    }
    encodeBit(probs, i, bit) {
      const p = probs[i];
      const bound = (this.range >>> 11) * p;
      if (bit === 0) { this.range = bound; probs[i] = p + ((2048 - p) >> 5); }
      else { this.low += bound; this.range = (this.range - bound) >>> 0; probs[i] = p - (p >> 5); }
      while (this.range < TOP) { this.range = (this.range * 256) >>> 0; this._shiftLow(); }
    }
    encodeDirect(value, nbits) {
      for (let k = nbits - 1; k >= 0; k--) {
        this.range = this.range >>> 1;
        if ((value >>> k) & 1) this.low += this.range;
        while (this.range < TOP) { this.range = (this.range * 256) >>> 0; this._shiftLow(); }
      }
    }
    finish() {
      for (let i = 0; i < 5; i++) this._shiftLow();
      return this.out.slice(0, this.n);
    }
  }

  class RangeDecoder {
    constructor(bytes, start, end) {
      this.b = bytes; this.p = start | 0; this.end = end === undefined ? bytes.length : end;
      this.range = 0xFFFFFFFF; this.code = 0; this.over = 0;
      if (this.end - this.p < 5) throw new AecError('E_TRUNC', 'range coder stream too short');
      if (this.b[this.p] !== 0) throw new AecError('E_CORRUPT', 'bad range coder preamble');
      this.p++;
      for (let i = 0; i < 4; i++) this.code = ((this.code * 256) + this.b[this.p++]) >>> 0;
    }
    _next() {
      if (this.p < this.end) return this.b[this.p++];
      if (++this.over > 8) throw new AecError('E_TRUNC', 'range coder overrun');
      return 0;
    }
    decodeBit(probs, i) {
      const p = probs[i];
      const bound = (this.range >>> 11) * p;
      let bit;
      if (this.code < bound) { this.range = bound; probs[i] = p + ((2048 - p) >> 5); bit = 0; }
      else { this.code = (this.code - bound) >>> 0; this.range = (this.range - bound) >>> 0; probs[i] = p - (p >> 5); bit = 1; }
      while (this.range < TOP) { this.range = (this.range * 256) >>> 0; this.code = ((this.code * 256) + this._next()) >>> 0; }
      return bit;
    }
    decodeDirect(nbits) {
      let v = 0;
      for (let k = 0; k < nbits; k++) {
        this.range = this.range >>> 1;
        let b = 0;
        if (this.code >= this.range) { this.code = (this.code - this.range) >>> 0; b = 1; }
        v = ((v << 1) | b) >>> 0;
        while (this.range < TOP) { this.range = (this.range * 256) >>> 0; this.code = ((this.code * 256) + this._next()) >>> 0; }
      }
      return v;
    }
  }

  // Symmetric IO: the same syntax function drives both encoding and decoding.
  // bit(): encoder codes `b` and returns it; decoder ignores `b` and returns the decoded bit.
  class EncIO {
    constructor() { this.rc = new RangeEncoder(); this.enc = true; }
    bit(p, i, b) { this.rc.encodeBit(p, i, b); return b; }
    direct(n, v) { this.rc.encodeDirect(v, n); return v; }
    // adaptive Elias-gamma for v >= 0 (contexts p[base .. base+15])
    uint(p, base, v) {
      const x = v + 1;
      const nb = 31 - Math.clz32(x);
      for (let i = 0; i < nb; i++) this.rc.encodeBit(p, base + (i < 15 ? i : 15), 1);
      this.rc.encodeBit(p, base + (nb < 15 ? nb : 15), 0);
      if (nb) this.rc.encodeDirect(x - (1 << nb), nb);
      return v;
    }
    finish() { return this.rc.finish(); }
  }
  class DecIO {
    constructor(bytes, start, end) { this.rc = new RangeDecoder(bytes, start, end); this.enc = false; }
    bit(p, i) { return this.rc.decodeBit(p, i); }
    direct(n) { return this.rc.decodeDirect(n); }
    uint(p, base) {
      let nb = 0;
      while (this.rc.decodeBit(p, base + (nb < 15 ? nb : 15)) === 1) {
        if (++nb > MAX_PREFIX) throw new AecError('E_CORRUPT', 'uint prefix too long');
      }
      return nb ? ((1 << nb) + this.rc.decodeDirect(nb)) - 1 : 0;
    }
  }

  function newProbs(n) { const a = new Uint16Array(n); a.fill(PROB_INIT); return a; }

  AEC.RangeEncoder = RangeEncoder; AEC.RangeDecoder = RangeDecoder;
  AEC.EncIO = EncIO; AEC.DecIO = DecIO; AEC.newProbs = newProbs;
})(AEC);
