// Studio adapter. Reference format and RGB rendering are kept intact.
const YCLBridge=(()=>{
 const ref=typeof module!=='undefined'?require('./ycl_reference'):YCL;
 const LIMIT=64*1024*1024,magic=a=>String.fromCharCode(...a.subarray(0,4));
 function parse(a){if(!['YCL9','YCLA','YCLB','YCLC'].includes(magic(a)))throw Error('Unsupported YCL magic');if(a.length>LIMIT)throw Error('YCL segment exceeds 64 MiB');return ref.tgParse(a)}
 function header(f){return {hasVideo:true,hasAudio:false,cropW:f.w,cropH:f.h,videoFrames:f.n,fpsNum:f.fps,fpsDen:1,gopMax:f.max,codec:magic(f.a),videoIndexCount:f.entries.length,videoQp:new DataView(f.a.buffer,f.a.byteOffset,f.a.byteLength).getUint32(28,true)}}
 // Copy planes before transfer: the cached reconstruction must never be detached.
 function output(p,w,h,planes){if(!planes)return {buffer:ref.clRender(p,w,h,1).buffer,layout:'rgb24'};const n=w*h;if(p[0].length!==n||p[1].length!==n/4||p[2].length!==n/4)throw Error('YCL plane dimensions');const out=new Uint8Array(n*3/2);out.set(p[0]);out.set(p[1],n);out.set(p[2],n+n/4);return {buffer:out.buffer,layout:'ycl420'}}
 function seek(f,i,planes=false){if(!Number.isInteger(i)||i<0||i>=f.n)throw Error('YCL seek range');const k=f.entries.findIndex(e=>i>=e.start&&i<e.start+e.n),e=f.entries[k],t=performance.now(),r=ref.tgGroup(f,k,i-e.start);return {w:f.w,h:f.h,...output(r.planes,f.w,f.h,planes),frame:i,video:{codec:magic(f.a),gop:k,gopStart:e.start,gopFrames:e.n,gopMode:f.a[e.o],gopBytes:e.len,key:i===e.start,decodedFrames:r.count,cacheHit:false,seekMs:performance.now()-t}}}
 function playbackCache(limit=16*1024*1024){let last=null;return {clear(){last=null},seek(f,i,planes=false){if(!Number.isInteger(i)||i<0||i>=f.n)throw Error('YCL seek range');const k=f.entries.findIndex(e=>i>=e.start&&i<e.start+e.n),e=f.entries[k],t=performance.now();if(f.w*f.h*3*e.n>limit){last=null;return seek(f,i,planes)}const hit=last?.f===f&&last.k===k;if(!hit){last=null;const decoded=ref.tgGroup(f,k);if(decoded.length!==e.n)throw Error('YCL cache frame count');last={f,k,planes:decoded,bytes:decoded.reduce((n,p)=>n+p.reduce((m,a)=>m+a.byteLength,0),0)};if(last.bytes>limit){last=null;return seek(f,i,planes)}}return {w:f.w,h:f.h,...output(last.planes[i-e.start],f.w,f.h,planes),frame:i,video:{codec:magic(f.a),gop:k,gopStart:e.start,gopFrames:e.n,gopMode:f.a[e.o],gopBytes:e.len,key:i===e.start,decodedFrames:hit?0:e.n,cacheHit:hit,cacheBytes:last.bytes,seekMs:performance.now()-t}}}}}
 function encode(frames,w,h,q,gop,fps,profile='eco',progress=()=>{}){
  ref.kgParams(w,h,frames.length,q,gop,fps);if(!['eco','balanced','high'].includes(profile))throw Error('YCL profile');
  if(frames.some(a=>a.length!==w*h*3))throw Error('RGB24 frame length');
  const stages=[];let a;const step=(name,fn)=>{progress(name);let t=performance.now(),r=fn();a=r.a;stages.push({name,magic:magic(a),bytes:a.length,ms:performance.now()-t,modes:r.modes??null,stats:r.stats??null});return r};
  const base=step('YCL8 / math, layers, transforms',()=>ref.otEncode(frames,w,h,q,gop,profile==='eco'?1:profile==='balanced'?2:3,false,fps,true));
  step('YCL9 / coefficient entropy',()=>ref.shRepack(a));step('YCLA / dictionary',()=>ref.miRepack(a));
  if(profile!=='eco')step('YCLB / multireference',()=>ref.ndEncode(frames,a,profile==='balanced'?2:4,q,false));
  const geo=step('YCLC / geometry',()=>ref.tgEncode(a,frames,profile));
  const f=parse(a),decoded=ref.tgDecode(a).frames;if(decoded.length!==f.n||geo.expected.length!==f.n||!decoded.every((v,i)=>ref.u11eq(v,geo.expected[i])))throw Error('YCL encoder reconstruction parity');
  return {a,header:header(f),stages,metric:ref.rpMetric(frames,decoded)};
 }
 return {parse,header,seek,playbackCache,encode,magic,LIMIT};
})();
if(typeof module!=='undefined')module.exports=YCLBridge;
