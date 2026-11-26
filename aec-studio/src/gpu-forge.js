// P13: integer WebGPU motion-cost prepass for AECV1. No format changes.
// One workgroup computes one candidate SAD per macroblock. The CPU retains
// the existing search order, early-rejection semantics, predictors and entropy coding.
const GPUForge=(()=>{
 const WGSL=`
struct Params { w:u32, h:u32, mbw:u32, radius:u32 }
@group(0) @binding(0) var<storage,read> src:array<u32>;
@group(0) @binding(1) var<storage,read> referencePixels:array<u32>;
@group(0) @binding(2) var<storage,read_write> dst:array<u32>;
@group(0) @binding(3) var<uniform> p:Params;
var<workgroup> sums:array<u32,64>;
fn getSrc(i:u32)->i32 { return i32((src[i/4u] >> ((i%4u)*8u)) & 255u); }
fn getRef(i:u32)->i32 { return i32((referencePixels[i/4u] >> ((i%4u)*8u)) & 255u); }
@compute @workgroup_size(64)
fn sad(@builtin(workgroup_id) g:vec3<u32>, @builtin(local_invocation_index) lid:u32) {
 let side=2u*p.radius+1u;
 let dx=i32(g.x%side)-i32(p.radius); let dy=i32(g.x/side)-i32(p.radius);
 let x0=(g.y%p.mbw)*16u; let y0=(g.y/p.mbw)*16u;
 var s=0u;
 for(var k=lid;k<256u;k+=64u){
  let x=x0+k%16u; let y=y0+k/16u;
  let rx=u32(clamp(i32(x)+dx,0,i32(p.w)-1)); let ry=u32(clamp(i32(y)+dy,0,i32(p.h)-1));
  s+=u32(abs(getSrc(y*p.w+x)-getRef(ry*p.w+rx)));
 }
 sums[lid]=s; workgroupBarrier();
 for(var stride=32u;stride>0u;stride/=2u){
  if(lid<stride){sums[lid]+=sums[lid+stride];} workgroupBarrier();
 }
 if(lid==0u){dst[g.y*side*side+g.x]=sums[0];}
}`;
 const MAX=16*1024*1024;
 function shape(w,h,r){if(!Number.isInteger(w)||!Number.isInteger(h)||w<16||h<16||w%16||h%16||w*h>921600||!Number.isInteger(r)||r<1||r>8)throw Error('Forge shape unsupported');const blocks=w*h/256,candidates=(2*r+1)**2,bytes=blocks*candidates*4;if(bytes>MAX)throw Error('Forge SAD table budget');return {blocks,candidates,bytes};}
 function cpuTable(src,ref,w,h,r){const {blocks,candidates}=shape(w,h,r);if(src.length!==w*h||ref.length!==w*h)throw Error('Forge plane size');const out=new Uint32Array(blocks*candidates),side=2*r+1;for(let mb=0;mb<blocks;mb++){const x0=mb%(w/16)*16,y0=Math.floor(mb/(w/16))*16;for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){let s=0;for(let y=0;y<16;y++){const row=(y0+y)*w,rr=Math.max(0,Math.min(h-1,y0+y+dy))*w;for(let x=0;x<16;x++)s+=Math.abs(src[row+x0+x]-ref[rr+Math.max(0,Math.min(w-1,x0+x+dx))]);}out[mb*candidates+(dy+r)*side+dx+r]=s;}}return out;}
 async function create(){const setupStart=performance.now();if(!globalThis.navigator?.gpu)throw Error('WebGPU unavailable in worker');const adapter=await navigator.gpu.requestAdapter({powerPreference:'low-power'});if(!adapter)throw Error('No WebGPU adapter');const device=await adapter.requestDevice();let buffers=null,lost=null;const stats={calls:0,uploadBytes:0,readbackBytes:0,allocationSets:0,wallMs:0,uploadSubmitMs:0,waitReadbackMs:0,adapter:{vendor:adapter.info?.vendor||'',architecture:adapter.info?.architecture||'',description:adapter.info?.description||'',isFallbackAdapter:adapter.info?.isFallbackAdapter??adapter.isFallbackAdapter??null}};device.lost.then(v=>{lost=v.message||v.reason||'device lost'});let pipeline;
 try{const module=device.createShaderModule({code:WGSL});const messages=await module.getCompilationInfo();const errors=messages.messages.filter(x=>x.type==='error');if(errors.length)throw Error(errors.map(x=>x.message).join('; '));pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'sad'}});}catch(e){device.destroy();throw e;}
 function release(){if(buffers)for(const b of buffers.items)b.destroy();buffers=null;}
 async function table(src,ref,w,h,r){if(lost)throw Error('WebGPU device lost: '+lost);const {blocks,candidates,bytes}=shape(w,h,r);if(src.length!==w*h||ref.length!==w*h)throw Error('Forge plane size');const lim=device.limits;if(blocks>lim.maxComputeWorkgroupsPerDimension||candidates>lim.maxComputeWorkgroupsPerDimension||Math.max(bytes,w*h)>lim.maxStorageBufferBindingSize||Math.max(bytes,w*h)>lim.maxBufferSize)throw Error('WebGPU device limits');const start=performance.now();device.pushErrorScope('out-of-memory');device.pushErrorScope('validation');let result,err;
 try{const key=[w,h,r].join(':');if(buffers?.key!==key){release();const items=[];try{const b=(size,usage)=>{const x=device.createBuffer({size,usage});items.push(x);return x;};const U=GPUBufferUsage,s=b(w*h,U.STORAGE|U.COPY_DST),f=b(w*h,U.STORAGE|U.COPY_DST),o=b(bytes,U.STORAGE|U.COPY_SRC),p=b(16,U.UNIFORM|U.COPY_DST),st=b(bytes,U.MAP_READ|U.COPY_DST);const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[s,f,o,p].map((buffer,binding)=>({binding,resource:{buffer}}))});buffers={key,items,s,f,o,p,st,group};stats.allocationSets++;}catch(e){for(const x of items)x.destroy();throw e;}}
 const {s,f,o,p,st,group}=buffers;device.queue.writeBuffer(s,0,src);device.queue.writeBuffer(f,0,ref);device.queue.writeBuffer(p,0,new Uint32Array([w,h,w/16,r]));const enc=device.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(candidates,blocks);pass.end();enc.copyBufferToBuffer(o,0,st,0,bytes);device.queue.submit([enc.finish()]);const submitted=performance.now();stats.uploadSubmitMs+=submitted-start;await st.mapAsync(GPUMapMode.READ);try{result=new Uint32Array(st.getMappedRange()).slice();}finally{st.unmap();}stats.waitReadbackMs+=performance.now()-submitted;stats.calls++;stats.uploadBytes+=w*h*2+16;stats.readbackBytes+=bytes;stats.wallMs+=performance.now()-start;
 }catch(e){err=e;}finally{const v=await device.popErrorScope(),o=await device.popErrorScope();if(v||o)err=err||Error((v||o).message);}if(err)throw err;if(result?.length!==blocks*candidates||result.some(x=>x>65280))throw Error('Invalid GPU SAD result');if(lost)throw Error('WebGPU device lost: '+lost);return result;}
 stats.setupMs=performance.now()-setupStart;return {table,stats,close(){release();device.destroy();}};}
 function planes(w,h,seed){const a=new Uint8Array(w*h),b=new Uint8Array(w*h);let x=seed>>>0;for(let i=0;i<a.length;i++){x=(Math.imul(x,1664525)+1013904223)>>>0;a[i]=x>>>24;x=(Math.imul(x,1664525)+1013904223)>>>0;b[i]=x>>>24;}return [a,b];}
 async function verify(g,w=32,h=32,r=4){const [a,b]=planes(w,h,371),t=performance.now(),want=cpuTable(a,b,w,h,r),cpuMs=performance.now()-t;const q=performance.now(),got=await g.table(a,b,w,h,r),gpuMs=performance.now()-q;if(got.length!==want.length||got.some((v,i)=>v!==want[i]))throw Error('Forge SAD parity failed');return {w,h,r,candidates:got.length,cpuMs,gpuMs};}
 async function encoderParity(g,w,h){const n=8,opts={width:w,height:h,qp:20,gopMax:6,searchRange:4},[pw,ph]=AEC.padDims(w,h),frames=[];for(let k=0;k<n;k++){const a=new Uint8Array(w*h*3/2);a.fill(128);for(let y=0;y<h;y++)for(let x=0;x<w;x++)a[y*w+x]=((x+k*3>>3)^(y>>3))%2?220:30;frames.push(AEC.Frame.fromI420(a,w,h,pw,ph));}const cpu=new AEC.VideoEncoder(opts),gpu=new AEC.VideoEncoder(opts),packets=[];let t=performance.now();for(const f of frames){const r=cpu.encode(f,false);packets.push({data:r.data,y:r.recon.y.slice(),u:r.recon.u.slice(),v:r.recon.v.slice()});}const cpuMs=performance.now()-t;let gpuFrames=0;t=performance.now();for(let i=0;i<frames.length;i++){const f=frames[i];if(gpu.hasRef&&gpu.gopPos<gpu.gopMax){gpu.motionCosts=await g.table(f.y,gpu.ref.y,pw,ph,gpu.searchRange);gpuFrames++;}let r;try{r=gpu.encode(f,false);}finally{gpu.motionCosts=null;}const a=packets[i];for(const [x,y] of [[a.data,r.data],[a.y,r.recon.y],[a.u,r.recon.u],[a.v,r.recon.v]])if(x.length!==y.length||x.some((v,j)=>v!==y[j]))throw Error('Forge complete encoder parity failed at frame '+i);}return {w,h,n,gpuFrames,cpuMs,gpuMs:performance.now()-t,bytes:packets.reduce((s,p)=>s+p.data.length,0),exact:true};}
 async function selfTest(){let g;try{g=await create();const cases=[],encoder=[];for(const [w,h,r] of [[16,16,2],[32,48,4],[64,32,4],[320,192,4]])cases.push(await verify(g,w,h,r));for(const [w,h] of [[64,48],[160,96],[320,192]])encoder.push(await encoderParity(g,w,h));return {ok:true,cases,encoder,stats:g.stats,note:'Full SAD table timing is not adaptive encoder speed. Encoder timing includes submission/readback, single runs, GPU setup separately.'};}catch(e){return {ok:false,error:e.message,stats:g?.stats||null};}finally{g?.close();}}
 // Lazy per-video-job initialization. Only the experimental opt-in backend uses GPU.
 async function session(requested,engine,progress=()=>{}){const stats={requested:requested||'cpu',engine,active:'cpu',gpuFrames:0,cpuFrames:0,fallback:null};let g=null;if(requested==='webgpu'){if(engine!=='AECV1')stats.fallback='YCL GPU motion not integrated';else try{if(typeof navigator==='undefined')throw Error('WebGPU unavailable');g=await create();await verify(g);stats.active='webgpu';stats.gpu=g.stats;progress('GPU Forge parity passed');}catch(e){g?.close();g=null;stats.fallback=e.message;progress('GPU Forge fallback: '+e.message);}}return {stats,async encode(enc,src){if(g&&enc.hasRef&&enc.gopPos<enc.gopMax){try{enc.motionCosts=await g.table(src.y,enc.ref.y,enc.pw,enc.ph,enc.searchRange);stats.gpuFrames++;}catch(e){stats.fallback=e.message;stats.active='cpu';g.close();g=null;progress('GPU Forge fallback: '+e.message);}}if(!enc.motionCosts)stats.cpuFrames++;try{return enc.encode(src,false);}finally{enc.motionCosts=null;}},close(){g?.close();g=null;}};}
 return {WGSL,shape,cpuTable,create,verify,encoderParity,selfTest,session};
})();
if(typeof module!=='undefined')module.exports=GPUForge;
