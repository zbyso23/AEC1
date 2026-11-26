// Optional synchronous, single-threaded, offline WASM SIMD. One private bounded heap per worker.
(function(g){'use strict';
 const CAP=32*1024*1024, align=n=>Math.ceil(n/16)*16;
 const api={current:null,create,withSession,selfTest:null};
 function create(requested='wasm',bytes){
  const stats={requested,active:'cpu',fallback:null,initMs:0,heapBytes:0,heapGrows:0,uploadBytes:0,downloadBytes:0,sadCalls:0,sseCalls:0,forwardCalls:0,inverseCalls:0,applyCalls:0,preparedFrames:0};
  const start=performance.now();let ex=null,base=0,prepared=null;
  function fail(e){stats.active='cpu';stats.fallback=String(e?.message||e);prepared=null;ex=null;}
  try{const bin=bytes||Uint8Array.from(atob(AEC_SIMD_B64),c=>c.charCodeAt(0));if(!WebAssembly.validate(bin))throw Error('WASM SIMD validation failed');const mod=new WebAssembly.Module(bin);if(WebAssembly.Module.imports(mod).length)throw Error('Unexpected WASM imports');ex=new WebAssembly.Instance(mod,{}).exports;base=align(Number(ex.__heap_base.value));stats.active='wasm-simd';stats.heapBytes=ex.memory.buffer.byteLength;}catch(e){fail(e);}stats.initMs=performance.now()-start;
  function reserve(n){const need=base+n;if(!Number.isSafeInteger(need)||need>CAP)throw Error('SIMD heap cap');if(need>ex.memory.buffer.byteLength){ex.memory.grow(Math.ceil((need-ex.memory.buffer.byteLength)/65536));stats.heapGrows++;stats.heapBytes=ex.memory.buffer.byteLength;}return ex.memory.buffer;}
  function attempt(fn){if(!ex)return null;try{return fn();}catch(e){fail(e);return null;}}
  function upload(buf,off,a){new Uint8Array(buf,off,a.byteLength).set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength));stats.uploadBytes+=a.byteLength;}
  function dims(w,h,q){return Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w*h<=921600&&Number.isInteger(q)&&q>=1&&q<=128;}
  return {stats,
   prepare(a,b,w,h){prepared=null;if(!ex||a.length!==w*h||b.length!==w*h||w*h>921600)return false;return attempt(()=>{const second=base+align(a.length),buf=reserve(align(a.length)+b.length);upload(buf,base,a);upload(buf,second,b);prepared={w,h,second};stats.preparedFrames++;return true;})===true;},
   sad(x,y,sx,sy,limit){if(!prepared||!ex)return null;const {w,h,second}=prepared;if(x<0||y<0||sx<0||sy<0||x+16>w||sx+16>w||y+16>h||sy+16>h)return null;return attempt(()=>{stats.sadCalls++;return ex.sad16(base+y*w+x,second+sy*w+sx,w,Number.isFinite(limit)?Math.max(0,Math.min(65536,Math.ceil(limit))):65536);});},
   sse(a,b){if(!(a instanceof Uint8Array)||!(b instanceof Uint8Array)||a.length!==b.length||a.length>921600||a.length<256)return null;return attempt(()=>{prepared=null;const second=base+align(a.length),buf=reserve(align(a.length)+b.length);upload(buf,base,a);upload(buf,second,b);stats.sseCalls++;return Number(ex.sse(base,second,a.length));});},
   forward(a,w,h,q){if(!dims(w,h,q)||!(a instanceof Uint8Array)||a.length!==w*h||a.length<64)return null;return attempt(()=>{prepared=null;const n=Math.ceil(w/4)*Math.ceil(h/4)*16,second=base+align(a.length),buf=reserve(align(a.length)+n*4);upload(buf,base,a);ex.ycl_forward(base,second,w,h,q);stats.forwardCalls++;stats.downloadBytes+=n*4;return new Int32Array(buf,second,n).slice();});},
   inverse(a,w,h,q){if(!dims(w,h,q)||!(a instanceof Int32Array)||a.length!==Math.ceil(w/4)*Math.ceil(h/4)*16||w*h<64)return null;return attempt(()=>{prepared=null;const second=base+align(a.byteLength),buf=reserve(align(a.byteLength)+w*h);upload(buf,base,a);ex.ycl_inverse(base,second,w,h,q);stats.inverseCalls++;stats.downloadBytes+=w*h;return new Uint8Array(buf,second,w*h).slice();});},
   apply(pred,a,w,h,q){if(!dims(w,h,q)||!(pred instanceof Uint8Array)||pred.length!==w*h||!(a instanceof Int32Array)||a.length!==Math.ceil(w/4)*Math.ceil(h/4)*16||w*h<64)return null;return attempt(()=>{prepared=null;const second=base+align(pred.length),third=second+align(a.byteLength),buf=reserve(third-base+w*h);upload(buf,base,pred);upload(buf,second,a);const tiles=ex.ycl_apply(base,second,third,w,h,q);stats.applyCalls++;stats.downloadBytes+=w*h;return {out:new Uint8Array(buf,third,w*h).slice(),tiles};});},
   clear(){prepared=null;},close(){prepared=null;ex=null;},report(){return {...stats};}
  };
 }
 async function withSession(requested,fn){if(requested!=='wasm')return fn(null);const old=api.current,s=create();api.current=s;try{return await fn(s);}finally{api.current=old;s.close();}}
 g.AECSimd=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
