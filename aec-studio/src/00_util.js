// AEC Studio – 00_util: namespace, typed errors, CRC32, byte reader/writer.
var AEC = globalThis.AEC || (globalThis.AEC = {});
(function (AEC) {
  'use strict';

  class AecError extends Error {
    constructor(code, message) {
      super(message || code);
      this.name = 'AecError';
      this.code = code;
    }
  }

  // ---- CRC32 (IEEE 802.3, poly 0xEDB88320) ----
  const CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    CRC_TABLE[n] = c >>> 0;
  }
  function crc32(bytes, start, end, seed) {
    start = start | 0;
    end = end === undefined ? bytes.length : end;
    let c = (seed === undefined ? 0xFFFFFFFF : (~seed) >>> 0);
    for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (~c) >>> 0;
  }

  // ---- growable byte writer (little endian) ----
  class ByteWriter {
    constructor(cap) {
      this.buf = new Uint8Array(cap || 256);
      this.len = 0;
    }
    _need(n) {
      if (this.len + n <= this.buf.length) return;
      let cap = this.buf.length * 2;
      while (cap < this.len + n) cap *= 2;
      const nb = new Uint8Array(cap);
      nb.set(this.buf.subarray(0, this.len));
      this.buf = nb;
    }
    u8(v) { this._need(1); this.buf[this.len++] = v & 0xFF; }
    u16(v) { this._need(2); this.buf[this.len++] = v & 0xFF; this.buf[this.len++] = (v >>> 8) & 0xFF; }
    u32(v) {
      this._need(4);
      this.buf[this.len++] = v & 0xFF; this.buf[this.len++] = (v >>> 8) & 0xFF;
      this.buf[this.len++] = (v >>> 16) & 0xFF; this.buf[this.len++] = (v >>> 24) & 0xFF;
    }
    u64(v) {
      if (!Number.isSafeInteger(v) || v < 0) throw new AecError('E_RANGE', 'u64 out of range');
      this.u32(v % 4294967296);
      this.u32(Math.floor(v / 4294967296));
    }
    bytes(b) { this._need(b.length); this.buf.set(b, this.len); this.len += b.length; }
    result() { return this.buf.slice(0, this.len); }
  }

  // ---- bounds-checked reader (little endian) ----
  class ByteReader {
    constructor(bytes, start, end) {
      this.b = bytes;
      this.p = start === undefined ? 0 : start;
      this.end = end === undefined ? bytes.length : end;
      if (!Number.isSafeInteger(this.p)||!Number.isSafeInteger(this.end)||this.p<0||this.end<this.p||this.end>bytes.length) throw new AecError('E_RANGE','invalid reader bounds');
    }
    _chk(n) {
      if (!Number.isSafeInteger(n)||n<0||n>this.end-this.p) throw new AecError('E_TRUNC', 'unexpected end of data');
    }
    u8() { this._chk(1); return this.b[this.p++]; }
    u16() { this._chk(2); const v = this.b[this.p] | (this.b[this.p + 1] << 8); this.p += 2; return v; }
    u32() {
      this._chk(4);
      const b = this.b, p = this.p;
      this.p += 4;
      return ((b[p]) | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0;
    }
    u64() {
      const lo = this.u32(), hi = this.u32();
      const v = hi * 4294967296 + lo;
      if (!Number.isSafeInteger(v)) throw new AecError('E_RANGE', 'u64 exceeds 2^53');
      return v;
    }
    bytes(n) { this._chk(n); const r = this.b.subarray(this.p, this.p + n); this.p += n; return r; }
  }

  AEC.AecError = AecError;
  AEC.crc32 = crc32;
  AEC.ByteWriter = ByteWriter;
  AEC.ByteReader = ByteReader;
  // time base shared by all tracks (ticks per second)
  AEC.TIMEBASE = 240000;
})(AEC);
