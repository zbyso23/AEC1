// AEC Studio – 20_video: AECV1 video codec (4x4 Walsh-Hadamard, intra DC/V/H, integer-pel MC,
// adaptive binary range coding). Integer-only decoder path; the encoder is closed-loop.
(function (AEC) {
  'use strict';
  const { AecError, EncIO, DecIO, newProbs } = AEC;

  const SCAN = Uint8Array.from([0, 1, 4, 8, 5, 2, 3, 6, 9, 12, 13, 10, 7, 11, 14, 15]);
  const WQ = Int32Array.from([16, 16, 18, 20, 16, 18, 20, 24, 18, 20, 24, 28, 20, 24, 28, 32]);
  // round(40 * 2^(qp/6)), qp 0..51 (hardcoded: decoder must not depend on Math.pow rounding)
  const STEPQ = Int32Array.from([40, 45, 50, 57, 63, 71, 80, 90, 101, 113, 127, 143, 160, 180, 202, 226, 254, 285, 320, 359, 403, 453, 508, 570, 640, 718, 806, 905, 1016, 1140, 1280, 1437, 1613, 1810, 2032, 2281, 2560, 2874, 3225, 3620, 4064, 4561, 5120, 5747, 6451, 7241, 8127, 9123, 10240, 11494, 12902, 14482]);
  const MAX_LEVEL = 2047;
  // P17: exact quantizer LUT, bounded by 16 signed 8-bit residuals in Walsh4.
  const QMAX=4080, QSTRIDE=QMAX+1, QWEIGHTS=[16,18,20,24,28,32];
  const QOFF=Int32Array.from(SCAN,pos=>QWEIGHTS.indexOf(WQ[pos])*QSTRIDE);
  function quantTable(qp,off){const a=new Uint16Array(QSTRIDE*QWEIGHTS.length),sq=STEPQ[qp];for(let j=0;j<QWEIGHTS.length;j++){const d=sq*QWEIGHTS[j]/256;for(let i=0;i<=QMAX;i++)a[j*QSTRIDE+i]=Math.min(MAX_LEVEL,Math.floor(i/d+off));}return a;}

  const MB_SKIP = 0, MB_INTER = 1, MB_INTRA = 2;

  // probability context layout
  const P_SKIP = 0, P_INTRAMB = 3, P_HASRES = 4, P_IMODE = 6, P_CBF = 10, P_SIG = 16, P_LAST = 46,
    P_GT1 = 76, P_MAG = 86, P_MVX = 182, P_MVY = 198, P_TOTAL = 214;

  class Frame {
    constructor(pw, ph) {
      this.pw = pw; this.ph = ph;
      this.y = new Uint8Array(pw * ph);
      this.u = new Uint8Array((pw >> 1) * (ph >> 1));
      this.v = new Uint8Array((pw >> 1) * (ph >> 1));
      this.planes = [this.y, this.u, this.v];
      this.strides = [pw, pw >> 1, pw >> 1];
    }
    clone() { const f = new Frame(this.pw, this.ph); f.y.set(this.y); f.u.set(this.u); f.v.set(this.v); return f; }
    // Build a padded frame from tight I420 data (w x h, w/h even) by edge replication.
    static fromI420(src, w, h, pw, ph, out) {
      const d=padDims(w,h); if(pw!==d[0]||ph!==d[1]||!src||src.length!==w*h*1.5||(out&&(out.pw!==pw||out.ph!==ph))) throw new AecError('E_DIM','invalid I420 input or padded frame');
      const f = out || new Frame(pw, ph);
      const cw = w >> 1, ch = h >> 1, pcw = pw >> 1, pch = ph >> 1;
      copyPad(src, 0, w, h, f.y, pw, ph);
      copyPad(src, w * h, cw, ch, f.u, pcw, pch);
      copyPad(src, w * h + cw * ch, cw, ch, f.v, pcw, pch);
      return f;
    }
    // Write cropped tight I420 into dst at offset (for export / display).
    toI420(w, h, dst, off) {
      off = off | 0;
      const cw = w >> 1, ch = h >> 1;
      for (let j = 0; j < h; j++) dst.set(this.y.subarray(j * this.pw, j * this.pw + w), off + j * w);
      off += w * h;
      const pcw = this.pw >> 1;
      for (let j = 0; j < ch; j++) dst.set(this.u.subarray(j * pcw, j * pcw + cw), off + j * cw);
      off += cw * ch;
      for (let j = 0; j < ch; j++) dst.set(this.v.subarray(j * pcw, j * pcw + cw), off + j * cw);
    }
  }
  function copyPad(src, so, w, h, dst, pw, ph) {
    for (let j = 0; j < ph; j++) {
      const sj = j < h ? j : h - 1;
      const sRow = so + sj * w, dRow = j * pw;
      for (let i = 0; i < w; i++) dst[dRow + i] = src[sRow + i];
      const last = src[sRow + w - 1];
      for (let i = w; i < pw; i++) dst[dRow + i] = last;
    }
  }
  function padDims(w, h) { if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w<2 || h<2 || w>8192 || h>8192 || (w&1) || (h&1)) throw new AecError('E_DIM','invalid I420 crop'); return [(w + 15) & ~15, (h + 15) & ~15]; }

  // ---- 4x4 Walsh transform (sequency order, symmetric => self-inverse up to /16) ----
  function walsh4(b) {
    for (let r = 0; r < 4; r++) {
      const o = r * 4, x0 = b[o], x1 = b[o + 1], x2 = b[o + 2], x3 = b[o + 3];
      const t0 = x0 + x3, t1 = x1 + x2, t2 = x1 - x2, t3 = x0 - x3;
      b[o] = t0 + t1; b[o + 1] = t3 + t2; b[o + 2] = t0 - t1; b[o + 3] = t3 - t2;
    }
    for (let c = 0; c < 4; c++) {
      const x0 = b[c], x1 = b[c + 4], x2 = b[c + 8], x3 = b[c + 12];
      const t0 = x0 + x3, t1 = x1 + x2, t2 = x1 - x2, t3 = x0 - x3;
      b[c] = t0 + t1; b[c + 4] = t3 + t2; b[c + 8] = t0 - t1; b[c + 12] = t3 - t2;
    }
  }

  function clamp8(v) { return v < 0 ? 0 : v > 255 ? 255 : v; }

  class VideoCore {
    constructor(pw, ph) {
      if ((pw & 15) || (ph & 15) || pw < 16 || ph < 16 || pw > 8192 || ph > 8192) throw new AecError('E_DIM', 'bad video dimensions ' + pw + 'x' + ph);
      this.pw = pw; this.ph = ph; this.mbw = pw >> 4; this.mbh = ph >> 4;
      this.cur = new Frame(pw, ph); this.ref = new Frame(pw, ph); this.hasRef = false;
      const nmb = this.mbw * this.mbh;
      this.mvx = new Int16Array(nmb); this.mvy = new Int16Array(nmb); this.mbType = new Uint8Array(nmb);
      this.cbf = [new Uint8Array((pw >> 2) * (ph >> 2)), new Uint8Array((pw >> 3) * (ph >> 3)), new Uint8Array((pw >> 3) * (ph >> 3))];
      this.cbw = [pw >> 2, pw >> 3, pw >> 3];
      this.P = newProbs(P_TOTAL);
      this.io = null;
      this.blk = new Int32Array(16);
      this.lv = new Int16Array(16);
      this.pred = new Int32Array(16);
      this.intraScratch = new Int32Array(16); this.mvScratch = new Int32Array(2);
      this.fastPaths = {dc:0,full:0};
      this.qp = 24;
    }
    inspectFrame() {
      const counts={skip:0,inter:0,intra:0};let nonzeroMv=0,maxMv=0;
      for(let i=0;i<this.mbType.length;i++){counts[['skip','inter','intra'][this.mbType[i]]]++;const x=this.mvx[i],y=this.mvy[i];if(x||y)nonzeroMv++;maxMv=Math.max(maxMv,Math.abs(x),Math.abs(y));}
      const codedBlocks=this.cbf.map(a=>a.reduce((n,v)=>n+v,0));
      return {mbw:this.mbw,mbh:this.mbh,qp:this.qp,counts,nonzeroMv,maxMv,codedBlocks,fastPaths:{...this.fastPaths},mode:Array.from(this.mbType),mvx:Array.from(this.mvx),mvy:Array.from(this.mvy),residual:Array.from(this.cbf[0])};
    }
    resetContexts() { this.P.fill(1024); }
    beginFrame() { this.mbType.fill(MB_SKIP); this.mvx.fill(0); this.mvy.fill(0); for (const c of this.cbf) c.fill(0); }

    // ---- prediction helpers (shared by encoder and decoder) ----
    predictMv(mbx, mby) {
      const mbw = this.mbw;
      const ia = mbx > 0 ? mby * mbw + mbx - 1 : -1;
      const ib = mby > 0 ? (mby - 1) * mbw + mbx : -1;
      let ic = (mby > 0 && mbx + 1 < mbw) ? (mby - 1) * mbw + mbx + 1 : -1;
      if (ic < 0 && mby > 0 && mbx > 0) ic = (mby - 1) * mbw + mbx - 1;
      const n = (ia >= 0) + (ib >= 0) + (ic >= 0);
      const out=this.mvScratch;
      if (n === 0) {out[0]=out[1]=0;return out;}
      const ax = ia >= 0 ? this.mvx[ia] : 0, ay = ia >= 0 ? this.mvy[ia] : 0;
      const bx = ib >= 0 ? this.mvx[ib] : 0, by = ib >= 0 ? this.mvy[ib] : 0;
      const cx = ic >= 0 ? this.mvx[ic] : 0, cy = ic >= 0 ? this.mvy[ic] : 0;
      if (n === 1) {out[0]=ia>=0?ax:ib>=0?bx:cx;out[1]=ia>=0?ay:ib>=0?by:cy;} else {out[0]=med3(ax,bx,cx);out[1]=med3(ay,by,cy);} return out;
    }

    // Copy MC prediction for the whole macroblock (luma integer-pel, chroma half-pel bilinear) into cur.
    interPredict(mbx, mby, mvx, mvy) {
      const ref = this.ref, cur = this.cur;
      mcLuma(ref.y, cur.y, this.pw, this.ph, mbx * 16, mby * 16, mvx, mvy);
      const cw = this.pw >> 1, chh = this.ph >> 1;
      mcChroma(ref.u, cur.u, cw, chh, mbx * 8, mby * 8, mvx, mvy);
      mcChroma(ref.v, cur.v, cw, chh, mbx * 8, mby * 8, mvx, mvy);
    }

    // Intra 4x4 prediction written into `plane` at (x,y). Unavailable edges read as 128.
    intraPredict(plane, stride, x, y, mode, out) {
      const hasT = y > 0, hasL = x > 0;
      const o = y * stride + x;
      if (mode === 1) {                      // vertical
        for (let i = 0; i < 4; i++) { const v = hasT ? plane[o - stride + i] : 128; out[i] = out[4 + i] = out[8 + i] = out[12 + i] = v; }
      } else if (mode === 2) {               // horizontal
        for (let j = 0; j < 4; j++) { const v = hasL ? plane[o + j * stride - 1] : 128; out[j * 4] = out[j * 4 + 1] = out[j * 4 + 2] = out[j * 4 + 3] = v; }
      } else {                               // DC
        let s = 0, v;
        if (hasT && hasL) {
          for (let i = 0; i < 4; i++) s += plane[o - stride + i] + plane[o + i * stride - 1];
          v = (s + 4) >> 3;
        } else if (hasT) { for (let i = 0; i < 4; i++) s += plane[o - stride + i]; v = (s + 2) >> 2; }
        else if (hasL) { for (let i = 0; i < 4; i++) s += plane[o + i * stride - 1]; v = (s + 2) >> 2; }
        else v = 128;
        out.fill(v);
      }
    }
    writePred(plane, stride, x, y, p) {
      const o = y * stride + x;
      for (let j = 0; j < 4; j++) { const r = o + j * stride; plane[r] = p[j * 4]; plane[r + 1] = p[j * 4 + 1]; plane[r + 2] = p[j * 4 + 2]; plane[r + 3] = p[j * 4 + 3]; }
    }

    // Dequantise + inverse transform + add to prediction already stored in plane.
    addResidual(plane, stride, x, y, lv, qp) {
      const b = this.blk;
      const sq = STEPQ[qp];
      let ac=0; for(let k=1;k<16;k++) ac |= lv[k];
      if(!ac){
        const l=lv[0],m=Math.abs(l),v=(m*sq*WQ[0]+128)>>8,delta=((l<0?-v:v)+8)>>4;
        this.fastPaths.dc++; if(delta) for(let j=0;j<4;j++){const r=(y+j)*stride+x;for(let i=0;i<4;i++)plane[r+i]=clamp8(plane[r+i]+delta);} return;
      }
      this.fastPaths.full++; b.fill(0);
      for (let k = 0; k < 16; k++) {
        const l = lv[k];
        if (l !== 0) {
          const pos = SCAN[k], m = l < 0 ? -l : l;
          const c = (m * sq * WQ[pos] + 128) >> 8;
          b[pos] = l < 0 ? -c : c;
        }
      }
      walsh4(b);
      const o = y * stride + x;
      for (let j = 0; j < 4; j++) {
        const r = o + j * stride;
        plane[r] = clamp8(plane[r] + ((b[j * 4] + 8) >> 4));
        plane[r + 1] = clamp8(plane[r + 1] + ((b[j * 4 + 1] + 8) >> 4));
        plane[r + 2] = clamp8(plane[r + 2] + ((b[j * 4 + 2] + 8) >> 4));
        plane[r + 3] = clamp8(plane[r + 3] + ((b[j * 4 + 3] + 8) >> 4));
      }
    }

    // ---- shared syntax ----
    // Codes one block's coefficient levels (scan order). Encoder passes levels; decoder gets them filled.
    codeCoefs(io, pt, lv) {
      const P = this.P, enc = io.enc;
      let last = -1;
      if (enc) { for (let k = 15; k >= 0; k--) if (lv[k] !== 0) { last = k; break; } }
      const sig = this._sig || (this._sig = new Uint8Array(16));
      let k = 0;
      sig.fill(0);
      for (; k < 15; k++) {
        const s = io.bit(P, P_SIG + pt * 15 + k, enc ? (lv[k] !== 0 ? 1 : 0) : 0);
        if (s) {
          sig[k] = 1;
          if (io.bit(P, P_LAST + pt * 15 + k, enc ? (k === last ? 1 : 0) : 0)) { last = k; break; }
        }
      }
      if (k === 15) { sig[15] = 1; last = 15; }
      let nGt1 = 0, nEq1 = 0;
      for (let i = last; i >= 0; i--) {
        if (!sig[i]) { if (!enc) lv[i] = 0; continue; }
        const a = enc ? (lv[i] < 0 ? -lv[i] : lv[i]) : 0;
        const c1 = nGt1 > 0 ? 0 : (nEq1 < 3 ? 1 + nEq1 : 4);
        let abs;
        if (io.bit(P, P_GT1 + pt * 5 + c1, enc ? (a > 1 ? 1 : 0) : 0)) {
          abs = 2 + io.uint(P, P_MAG + (pt * 3 + (nGt1 < 2 ? nGt1 : 2)) * 16, enc ? a - 2 : 0);
          nGt1++;
        } else { abs = 1; nEq1++; }
        if (abs > MAX_LEVEL) throw new AecError('E_CORRUPT', 'coefficient level out of range');
        const neg = io.direct(1, enc ? (lv[i] < 0 ? 1 : 0) : 0);
        if (!enc) lv[i] = neg ? -abs : abs;
      }
      if (!enc) for (let i = last + 1; i < 16; i++) lv[i] = 0;
    }
    cbfCtx(pi, bx, by) {
      const g = this.cbf[pi], w = this.cbw[pi];
      return (bx > 0 ? g[by * w + bx - 1] : 0) + (by > 0 ? g[(by - 1) * w + bx] : 0);
    }
    imodeCtxBase(pt) { return P_IMODE + pt * 2; }
  }

  function med3(a, b, c) { return a > b ? (b > c ? b : (a > c ? c : a)) : (a > c ? a : (b > c ? c : b)); }

  function mcLuma(ref, dst, pw, ph, x0, y0, mvx, mvy) {
    const sx = x0 + mvx, sy = y0 + mvy;
    if (sx >= 0 && sy >= 0 && sx + 16 <= pw && sy + 16 <= ph) {
      for (let j = 0; j < 16; j++) {
        const s = (sy + j) * pw + sx, d = (y0 + j) * pw + x0;
        for (let i = 0; i < 16; i++) dst[d + i] = ref[s + i];
      }
    } else {
      for (let j = 0; j < 16; j++) {
        let yy = sy + j; yy = yy < 0 ? 0 : yy >= ph ? ph - 1 : yy;
        const d = (y0 + j) * pw + x0;
        for (let i = 0; i < 16; i++) { let xx = sx + i; xx = xx < 0 ? 0 : xx >= pw ? pw - 1 : xx; dst[d + i] = ref[yy * pw + xx]; }
      }
    }
  }
  function mcChroma(ref, dst, cw, ch, x0, y0, mvx, mvy) {
    const ix = mvx >> 1, iy = mvy >> 1, fx = mvx & 1, fy = mvy & 1;
    const sx = x0 + ix, sy = y0 + iy;
    if(!fx&&!fy){
      if(sx>=0&&sy>=0&&sx+8<=cw&&sy+8<=ch){for(let j=0;j<8;j++){const s=(sy+j)*cw+sx,d=(y0+j)*cw+x0;for(let i=0;i<8;i++)dst[d+i]=ref[s+i];}}else{for(let j=0;j<8;j++){const s=clampI(sy+j,ch)*cw,d=(y0+j)*cw+x0;for(let i=0;i<8;i++)dst[d+i]=ref[s+clampI(sx+i,cw)];}}return;
    }
    const inside = sx >= 0 && sy >= 0 && sx + 9 <= cw && sy + 9 <= ch;
    for (let j = 0; j < 8; j++) {
      const d = (y0 + j) * cw + x0;
      for (let i = 0; i < 8; i++) {
        let a, b, c, e;
        if (inside) {
          const s = (sy + j) * cw + sx + i;
          a = ref[s]; b = ref[s + 1]; c = ref[s + cw]; e = ref[s + cw + 1];
        } else {
          const xa = clampI(sx + i, cw), xb = clampI(sx + i + 1, cw), ya = clampI(sy + j, ch), yb = clampI(sy + j + 1, ch);
          a = ref[ya * cw + xa]; b = ref[ya * cw + xb]; c = ref[yb * cw + xa]; e = ref[yb * cw + xb];
        }
        dst[d + i] = fx ? (fy ? (a + b + c + e + 2) >> 2 : (a + b + 1) >> 1) : (fy ? (a + c + 1) >> 1 : a);
      }
    }
  }
  function clampI(v, n) { return v < 0 ? 0 : v >= n ? n - 1 : v; }

  // ============================== DECODER ==============================
  class VideoDecoder extends VideoCore {
    constructor(width, height) {
      const d = padDims(width, height);
      super(d[0], d[1]);
      this.width = width; this.height = height; this.frameNo = -1;
    }
    // packet: u8 type (0=I,1=P), u8 qp, range-coder bytes. Returns the decoded Frame (valid until the 2nd next call).
    decode(packet) {
      if (!packet || packet.length < 7) throw new AecError('E_TRUNC', 'video packet too short');
      const type = packet[0], qp = packet[1];
      if (type > 1) throw new AecError('E_CORRUPT', 'bad frame type');
      if (qp > 51) throw new AecError('E_CORRUPT', 'bad qp');
      if (type === 1 && !this.hasRef) throw new AecError('E_NOREF', 'P frame without reference (seek to a GOP start)');
      if (type === 0) this.resetContexts();
      this.qp = qp;
      this.io = new DecIO(packet, 2, packet.length);
      this.beginFrame();
      const io = this.io;
      for (let my = 0; my < this.mbh; my++) for (let mx = 0; mx < this.mbw; mx++) this._decodeMB(io, mx, my, type === 0);
      // swap: finished frame becomes the reference
      const t = this.ref; this.ref = this.cur; this.cur = t; this.hasRef = true; this.frameNo++;
      return this.ref;
    }
    _decodeMB(io, mx, my, isI) {
      const idx = my * this.mbw + mx, P = this.P;
      if (!isI) {
        const cs = (mx > 0 && this.mbType[idx - 1] === MB_SKIP ? 1 : 0) + (my > 0 && this.mbType[idx - this.mbw] === MB_SKIP ? 1 : 0);
        if (io.bit(P, P_SKIP + cs, 0)) {
          const pm = this.predictMv(mx, my);
          this.mvx[idx] = pm[0]; this.mvy[idx] = pm[1]; this.mbType[idx] = MB_SKIP;
          this.interPredict(mx, my, pm[0], pm[1]);
          return;
        }
        if (!io.bit(P, P_INTRAMB, 0)) {
          const pm = this.predictMv(mx, my);
          const dx = unzig(io.uint(P, P_MVX, 0)), dy = unzig(io.uint(P, P_MVY, 0));
          const mvx = pm[0] + dx, mvy = pm[1] + dy;
          if (mvx < -1024 || mvx > 1024 || mvy < -1024 || mvy > 1024) throw new AecError('E_CORRUPT', 'motion vector out of range');
          this.mvx[idx] = mvx; this.mvy[idx] = mvy; this.mbType[idx] = MB_INTER;
          this.interPredict(mx, my, mvx, mvy);
          if (io.bit(P, P_HASRES, 0)) this._codeResidualBlocks(io, mx, my, null);
          return;
        }
      }
      this.mbType[idx] = MB_INTRA;
      this._codeIntraBlocks(io, mx, my, null);
    }
    _codeResidualBlocks(io, mx, my, lvAll) {      // inter: blocks hold prediction already in cur
      const cur = this.cur, lv = this.lv;
      for (let pi = 0; pi < 3; pi++) {
        const n = pi === 0 ? 4 : 2, stride = cur.strides[pi], plane = cur.planes[pi];
        const base = pi === 0 ? 4 : 2;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const bx = mx * n + i, by = my * n + j;
          const pt = pi === 0 ? 0 : 1;
          const f = io.bit(this.P, P_CBF + pt * 3 + this.cbfCtx(pi, bx, by), 0);
          if (f) {
            this.cbf[pi][by * this.cbw[pi] + bx] = 1;
            this.codeCoefs(io, pt, lv);
            this.addResidual(plane, stride, bx * 4, by * 4, lv, this.qp);
          }
        }
      }
    }
    _codeIntraBlocks(io, mx, my) {
      const cur = this.cur, lv = this.lv, pr = this.pred;
      for (let pi = 0; pi < 3; pi++) {
        const n = pi === 0 ? 4 : 2, stride = cur.strides[pi], plane = cur.planes[pi], pt = pi === 0 ? 0 : 1;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const bx = mx * n + i, by = my * n + j;
          const ib = this.imodeCtxBase(pt);
          let mode = 0;
          if (io.bit(this.P, ib, 0)) mode = io.bit(this.P, ib + 1, 0) ? 2 : 1;
          this.intraPredict(plane, stride, bx * 4, by * 4, mode, pr);
          this.writePred(plane, stride, bx * 4, by * 4, pr);
          if (io.bit(this.P, P_CBF + pt * 3 + this.cbfCtx(pi, bx, by), 0)) {
            this.cbf[pi][by * this.cbw[pi] + bx] = 1;
            this.codeCoefs(io, pt, lv);
            this.addResidual(plane, stride, bx * 4, by * 4, lv, this.qp);
          }
        }
      }
    }
  }
  function unzig(u) { return (u & 1) ? (u + 1) >> 1 : -(u >> 1); }
  function zig(s) { return s > 0 ? 2 * s - 1 : -2 * s; }

  // ============================== ENCODER ==============================
  class VideoEncoder extends VideoCore {
    // opts: width,height (crop), qp (0..51), gopMax, searchRange, profile
    constructor(opts) {
      const d = padDims(opts.width, opts.height);
      super(d[0], d[1]);
      this.width = opts.width; this.height = opts.height;
      this.baseQp = Math.max(0, Math.min(51, opts.qp | 0));
      this.gopMax = Math.max(1, opts.gopMax | 0 || 60);
      this.searchRange = Math.max(2, Math.min(64, opts.searchRange | 0 || 16));
      this.gopPos = 0; this.frames = 0;
      this.offIntra = 0.38; this.offInter = 0.26;
      this.stats = { bytes: 0, intraMB: 0, skipMB: 0, interMB: 0 };
      this.levels = []; for (let i = 0; i < 24; i++) this.levels.push(new Int16Array(16));
      this.src = null; this.quantCache=new Map(); this.fastQuant=opts.fastQuant!==false && this.pw*this.ph>=16384;
    }
    // src: Frame (padded). Returns {data, type, recon}
    encode(src, forceKey) {
      if(!src||src.pw!==this.pw||src.ph!==this.ph) throw new AecError('E_DIM','source frame dimensions mismatch');
      let key = !!forceKey || !this.hasRef || this.gopPos >= this.gopMax;
      const before=[this.stats.intraMB,this.stats.skipMB,this.stats.interMB];
      let res = this._encodeFrame(src, key);
      if (!key && res.intraFrac > 0.55) {          // scene cut: redo as keyframe
        this.stats.intraMB=before[0];this.stats.skipMB=before[1];this.stats.interMB=before[2];
        this.stats.sceneCuts=(this.stats.sceneCuts||0)+1;
        res = this._encodeFrame(src, true, res.probsBackup);
        key = true;
      }
      this.gopPos = key ? 1 : this.gopPos + 1; this.frames++;
      this.stats.bytes += res.data.length;
      return { data: res.data, type: key ? 0 : 1, recon: this.ref };
    }
    _encodeFrame(src, key, restore) {
      const backup = this.P.slice();
      if (restore) this.P.set(restore);
      if (key) this.resetContexts();
      const qp = key ? Math.max(0, this.baseQp - 2) : this.baseQp;
      this.qp = qp; this.src = src;
      if(this.fastQuant){const get=off=>{const key=qp+':'+off;let t=this.quantCache.get(key);if(!t){if(this.quantCache.size>=4)this.quantCache.clear();t=quantTable(qp,off);this.quantCache.set(key,t);}return t;};this.quantIntra=get(this.offIntra);this.quantInter=get(this.offInter);}

      const simd=globalThis.AECSimd?.current;this.simdMotion=!key&&simd?.prepare(src.y,this.ref.y,this.pw,this.ph)?simd:null;
      const io = new EncIO(); this.io = io;
      this.beginFrame();
      let intra = 0;
      for (let my = 0; my < this.mbh; my++) for (let mx = 0; mx < this.mbw; mx++) intra += this._encodeMB(io, mx, my, key) === MB_INTRA ? 1 : 0;
      const rc = io.finish();
      const data = new Uint8Array(rc.length + 2);
      data[0] = key ? 0 : 1; data[1] = qp; data.set(rc, 2);
      const t = this.ref; this.ref = this.cur; this.cur = t; this.hasRef = true;
      return { data, intraFrac: intra / (this.mbw * this.mbh), probsBackup: backup };
    }

    // Quantise a 4x4 source residual (src - pred); fills lv in scan order, returns nonzero count.
    _quantBlock(srcPlane, sStride, predPlane, pStride, x, y, lv, off) {
      const b = this.blk;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) b[j * 4 + i] = srcPlane[(y + j) * sStride + x + i] - predPlane[(y + j) * pStride + x + i];
      walsh4(b);
      return this._quantCoefs(b, lv, off);
    }
    _quantCoefs(b, lv, off) {
      const table=this.fastQuant?(off===this.offIntra?this.quantIntra:off===this.offInter?this.quantInter:null):null;
      if(table){let nz=0;for(let k=0;k<16;k++){const c=b[SCAN[k]],a=Math.abs(c),l=a<=QMAX?table[QOFF[k]+a]:Math.min(MAX_LEVEL,Math.floor(a/(STEPQ[this.qp]*WQ[SCAN[k]]/256)+off));if(l)nz++;lv[k]=c<0?-l:l;}return nz;}
      const sq = STEPQ[this.qp]; let nz = 0;
      for (let k = 0; k < 16; k++) {
        const pos = SCAN[k], c = b[pos], a = c < 0 ? -c : c;
        const d = sq * WQ[pos] / 256;
        let l = Math.floor(a / d + off);
        if (l > MAX_LEVEL) l = MAX_LEVEL;
        if (l) nz++;
        lv[k] = c < 0 ? -l : l;
      }
      return nz;
    }
    _sad16(mvx, mvy, x0, y0, limit) {
      const s = this.src.y, r = this.ref.y, pw = this.pw, ph = this.ph;
      if (this.motionCosts) { const R=this.searchRange, side=2*R+1; return this.motionCosts[((y0>>4)*this.mbw+(x0>>4))*side*side+(mvy+R)*side+mvx+R]; }
      const sx = x0 + mvx, sy = y0 + mvy;
      if(this.simdMotion){const v=this.simdMotion.sad(x0,y0,sx,sy,limit);if(v!==null)return v;}
      let sad = 0;
      if (sx >= 0 && sy >= 0 && sx + 16 <= pw && sy + 16 <= ph) {
        for (let j = 0; j < 16; j++) {
          const a = (y0 + j) * pw + x0, b = (sy + j) * pw + sx;
          for (let i = 0; i < 16; i++) { const d = s[a + i] - r[b + i]; sad += d < 0 ? -d : d; }
          if (sad >= limit) return sad;
        }
      } else {
        for (let j = 0; j < 16; j++) {
          const yy = clampI(sy + j, ph);
          for (let i = 0; i < 16; i++) { const d = s[(y0 + j) * pw + x0 + i] - r[yy * pw + clampI(sx + i, pw)]; sad += d < 0 ? -d : d; }
          if (sad >= limit) return sad;
        }
      }
      return sad;
    }
    _search(mx, my, pm) {
      const x0 = mx * 16, y0 = my * 16, R = this.searchRange, lam = 2 + this.qp / 3;
      const maxx = this.pw - 16 + 8, maxy = this.ph - 16 + 8;
      const ok = (vx, vy) => vx >= -R && vx <= R && vy >= -R && vy <= R && x0 + vx >= -8 && x0 + vx <= maxx && y0 + vy >= -8 && y0 + vy <= maxy;
      const cost = (vx, vy, lim) => this._sad16(vx, vy, x0, y0, lim) + lam * (Math.abs(vx - pm[0]) + Math.abs(vy - pm[1]));
      let bx = 0, by = 0, bc = cost(0, 0, 1e9);
      const cands = [pm, [this.mvx[my * this.mbw + mx - 1] || 0, 0]];
      for (const c of cands) { if (ok(c[0], c[1])) { const cc = cost(c[0], c[1], bc); if (cc < bc) { bc = cc; bx = c[0]; by = c[1]; } } }
      if (bc > 256) {
        for (let step = Math.max(1, R >> 1); step >= 1; step >>= 1) {
          for (let it = 0; it < 6; it++) {
            let nx = bx, ny = by, nc = bc;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              if (!dx && !dy) continue;
              const vx = bx + dx * step, vy = by + dy * step;
              if (!ok(vx, vy)) continue;
              const cc = cost(vx, vy, nc); if (cc < nc) { nc = cc; nx = vx; ny = vy; }
            }
            if (nc >= bc) break;
            bc = nc; bx = nx; by = ny;
          }
        }
      }
      return [bx, by, bc];
    }
    // quantise all 24 blocks of the MB against the prediction currently in `cur`; returns total nz
    _quantMB(mx, my) {
      const src = this.src, cur = this.cur; let total = 0, bi = 0;
      for (let pi = 0; pi < 3; pi++) {
        const n = pi === 0 ? 4 : 2;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++, bi++)
          total += this._quantBlock(src.planes[pi], src.strides[pi], cur.planes[pi], cur.strides[pi], (mx * n + i) * 4, (my * n + j) * 4, this.levels[bi], this.offInter);
      }
      return total;
    }
    _encodeMB(io, mx, my, isI) {
      const idx = my * this.mbw + mx, P = this.P;
      if (isI) { this.mbType[idx] = MB_INTRA; this._encIntra(io, mx, my); this.stats.intraMB++; return MB_INTRA; }
      const cs = (mx > 0 && this.mbType[idx - 1] === MB_SKIP ? 1 : 0) + (my > 0 && this.mbType[idx - this.mbw] === MB_SKIP ? 1 : 0);
      const pm = this.predictMv(mx, my);
      // 1) try skip: predicted MV, zero residual
      this.interPredict(mx, my, pm[0], pm[1]);
      let nz = this._quantMB(mx, my);
      let mvx = pm[0], mvy = pm[1];
      if (nz === 0) {
        io.bit(P, P_SKIP + cs, 1);
        this.mvx[idx] = mvx; this.mvy[idx] = mvy; this.mbType[idx] = MB_SKIP; this.stats.skipMB++;
        return MB_SKIP;
      }
      // 2) motion search
      const sr = this._search(mx, my, pm);
      const x0 = mx * 16, y0 = my * 16;
      // intra estimate: SAD against block mean (cheap proxy)
      let intraCost = this._intraEstimate(x0, y0);
      if (sr[2] > intraCost * 0.95 + 64 && this.qp > 0) {
        io.bit(P, P_SKIP + cs, 0); io.bit(P, P_INTRAMB, 1);
        this.mbType[idx] = MB_INTRA; this._encIntra(io, mx, my); this.stats.intraMB++; return MB_INTRA;
      }
      if (sr[0] !== pm[0] || sr[1] !== pm[1]) {
        mvx = sr[0]; mvy = sr[1];
        this.interPredict(mx, my, mvx, mvy);
        nz = this._quantMB(mx, my);
      }
      io.bit(P, P_SKIP + cs, 0); io.bit(P, P_INTRAMB, 0);
      io.uint(P, P_MVX, zig(mvx - pm[0])); io.uint(P, P_MVY, zig(mvy - pm[1]));
      this.mvx[idx] = mvx; this.mvy[idx] = mvy; this.mbType[idx] = MB_INTER; this.stats.interMB++;
      io.bit(P, P_HASRES, nz ? 1 : 0);
      if (nz) {
        const cur = this.cur; let bi = 0;
        for (let pi = 0; pi < 3; pi++) {
          const n = pi === 0 ? 4 : 2, pt = pi === 0 ? 0 : 1;
          for (let j = 0; j < n; j++) for (let i = 0; i < n; i++, bi++) {
            const bx = mx * n + i, by = my * n + j, lv = this.levels[bi];
            let any = 0; for (let k = 0; k < 16; k++) if (lv[k]) { any = 1; break; }
            io.bit(P, P_CBF + pt * 3 + this.cbfCtx(pi, bx, by), any);
            if (any) {
              this.cbf[pi][by * this.cbw[pi] + bx] = 1;
              this.codeCoefs(io, pt, lv);
              this.addResidual(cur.planes[pi], cur.strides[pi], bx * 4, by * 4, lv, this.qp);
            }
          }
        }
      }
      return MB_INTER;
    }
    _intraEstimate(x0, y0) {
      const s = this.src.y, pw = this.pw; let sum = 0;
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) sum += s[(y0 + j) * pw + x0 + i];
      const mean = (sum + 128) >> 8; let c = 0;
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const d = s[(y0 + j) * pw + x0 + i] - mean; c += d < 0 ? -d : d; }
      return c;
    }
    _encIntra(io, mx, my) {
      const src = this.src, cur = this.cur, pr = this.pred, tmp = this.intraScratch, P = this.P;
      const lv = this.lv;
      for (let pi = 0; pi < 3; pi++) {
        const n = pi === 0 ? 4 : 2, stride = cur.strides[pi], plane = cur.planes[pi], sp = src.planes[pi], pt = pi === 0 ? 0 : 1;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const bx = mx * n + i, by = my * n + j, x = bx * 4, y = by * 4;
          // choose best of DC/V/H by SAD against the source
          let bestM = 0, bestS = 1e9;
          for (let m = 0; m < 3; m++) {
            if (m === 1 && y === 0) continue; if (m === 2 && x === 0) continue;
            this.intraPredict(plane, stride, x, y, m, tmp);
            let s = 0;
            for (let q = 0; q < 16; q++) { const d = sp[(y + (q >> 2)) * stride + x + (q & 3)] - tmp[q]; s += d < 0 ? -d : d; }
            if (s < bestS) { bestS = s; bestM = m; }
          }
          const ib = this.imodeCtxBase(pt);
          if (bestM === 0) io.bit(P, ib, 0); else { io.bit(P, ib, 1); io.bit(P, ib + 1, bestM === 2 ? 1 : 0); }
          this.intraPredict(plane, stride, x, y, bestM, pr);
          this.writePred(plane, stride, x, y, pr);
          const nz = this._quantBlock(sp, stride, plane, stride, x, y, lv, this.offIntra);
          io.bit(P, P_CBF + pt * 3 + this.cbfCtx(pi, bx, by), nz ? 1 : 0);
          if (nz) {
            this.cbf[pi][by * this.cbw[pi] + bx] = 1;
            this.codeCoefs(io, pt, lv);
            this.addResidual(plane, stride, x, y, lv, this.qp);
          }
        }
      }
    }
  }

  AEC.Frame = Frame; AEC.padDims = padDims; AEC.VideoEncoder = VideoEncoder; AEC.VideoDecoder = VideoDecoder;
  AEC.videoInternals = { walsh4, STEPQ, WQ, SCAN };
})(AEC);
