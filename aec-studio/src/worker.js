let reader=null,cache=null,rawYcl=null,decodeSimd=null;const yclPlayback=YCLBridge.playbackCache();
function synth(w,h,n){const a=new Uint8Array(w*h*3/2);a.fill(128);for(let y=0;y<h;y++)for(let x=0;x<w;x++)a[y*w+x]=(x>=n*3% (w-32)&&x<n*3%(w-32)+32&&y>h/3&&y<h/3+32?220:35+Math.floor(150*x/w));return a}
async function open(blob){yclPlayback.clear();reader=null;cache=null;rawYcl=null;const magic=YCLBridge.magic(new Uint8Array(await blob.slice(0,4).arrayBuffer()));if(magic.startsWith('YCL')){if(blob.size>YCLBridge.LIMIT)throw Error('YCL file exceeds segment cap');rawYcl=YCLBridge.parse(new Uint8Array(await blob.arrayBuffer()));return {header:YCLBridge.header(rawYcl)}}reader=await AEC.AecReader.open(AEC.blobSource(blob));return {header:{...reader.h,codec:reader.video.some(e=>e.mode===1)?'YCL segment / AEC1.'+reader.h.verMinor:'AECV1'}}}
async function getFrame(frame,trace,playback=false,planar=false){
 if(rawYcl)return playback?yclPlayback.seek(rawYcl,frame,planar):YCLBridge.seek(rawYcl,frame,planar);
 if(!reader||!reader.h.hasVideo)throw Error('No video track');
 if(!Number.isSafeInteger(frame))throw Error('Invalid frame index');
 const start=performance.now(),i=reader.findGop(frame),w=reader.h.cropW,h=reader.h.cropH,target=frame-reader.video[i].firstFrame;
 if(reader.video[i].mode===1){if(!cache||cache.i!==i||!cache.ycl){cache=null;const f=YCLBridge.parse(await reader.readYclSegment(i));if(f.w!==w||f.h!==h||f.n!==reader.video[i].frameCount||f.fps*reader.h.fpsDen!==reader.h.fpsNum)throw Error('YCL segment metadata mismatch');cache={i,ycl:f};}const r=playback?yclPlayback.seek(cache.ycl,target,planar):YCLBridge.seek(cache.ycl,target,planar);r.frame=frame;r.video.segment=i;r.video.gopStart+=reader.video[i].firstFrame;return r;}
 if(w*h*4>32*1024*1024)throw Error('Preview exceeds current 32 MiB RGBA budget');
 const reuse=cache&&cache.i===i&&cache.pos<=target;let decoded=0;
 try{
 if(!reuse)cache={i,pos:-1,packets:await reader.readGop(i),dec:new AEC.VideoDecoder(w,h),f:null};
 while(cache.pos<target){cache.f=cache.dec.decode(cache.packets[cache.pos+1]);cache.pos++;decoded++;}
 const out=new Uint8Array(w*h*3/2);cache.f.toI420(w,h,out,0);
 const inspection=trace?cache.dec.inspectFrame():null;
 return {w,h,buffer:out.buffer,frame,video:{gop:i,key:cache.packets[target][0]===0,qp:cache.packets[target][1],packetBytes:cache.packets[target].length,decodedFrames:decoded,cacheHit:!!reuse,seekMs:performance.now()-start,inspection}};
 }catch(e){cache=null;throw e;}
}
// Fortress verification streams one indexed segment at a time. Full decode is
// deliberately distinct from CRC/structure verification; no playback/cache mutation.
async function fortress(deep, progress){
 const start=performance.now(),result={level:deep?'decode':'structure',videoChunks:0,audioChunks:0,framesDecoded:0,samplesDecoded:0,bytes:0};
 let done=0,total=rawYcl?rawYcl.entries.length:(reader?reader.video.length+reader.audio.length:0);
 if(!total)throw new AEC.AecError('E_STATE','No open clip');
 const tick=(track,index)=>{done++;if(done===total||done%16===0||done===1)progress({stage:`Fortress ${track} ${done}/${total}`,track,index,done,total});};
 const checked=async(track,index,fn)=>{try{return await fn();}catch(e){throw new AEC.AecError(e.code||'E_PAYLOAD',`${track}[${index}]: ${e.message||e}`);}};
 if(rawYcl){result.bytes=rawYcl.a.length;for(let i=0;i<total;i++){await checked('YCL',i,()=>{const e=rawYcl.entries[i],g=rawYcl.a.subarray(e.o,e.o+e.len);if(AEC.crc32(g)!==e.crc)throw new AEC.AecError('E_CHUNK_CRC','inner GOP CRC');if(deep){const frames=YCL.tgGroup(rawYcl,i);if(frames.length!==e.n)throw Error('frame count');result.framesDecoded+=frames.length;}});result.videoChunks++;tick('YCL',i);}}
 else {
  const h=reader.h;
  for(let i=0;i<reader.video.length;i++){const e=reader.video[i];await checked('video',i,async()=>{
   if(e.mode===1){const f=YCLBridge.parse(await reader.readYclSegment(i));if(f.w!==h.cropW||f.h!==h.cropH||f.n!==e.frameCount||f.fps*h.fpsDen!==h.fpsNum)throw Error('YCL segment metadata mismatch');for(let k=0;k<f.entries.length;k++){const q=f.entries[k];if(AEC.crc32(f.a.subarray(q.o,q.o+q.len))!==q.crc)throw Error('YCL GOP CRC');if(deep){const frames=YCL.tgGroup(f,k);if(frames.length!==q.n)throw Error('YCL frame count');result.framesDecoded+=frames.length;}}}
   else {const pk=await reader.readGop(i);if(deep){if(h.cropW*h.cropH*4>32*1024*1024)throw new AEC.AecError('E_LIMIT','decode verification exceeds current frame budget');const dec=new AEC.VideoDecoder(h.cropW,h.cropH);for(const p of pk){dec.decode(p);result.framesDecoded++;}}}
  });result.bytes+=e.size;result.videoChunks++;tick('video',i);}
  for(let i=0;i<reader.audio.length;i++){const e=reader.audio[i];await checked('audio',i,async()=>{const a=await reader.readAudioSegment(i);let pcm;if(e.mode===1){const c=ORC.o293parse(a);if(!c.baseOnly||c.n!==e.sampleCount||c.nc!==h.channels||c.rate!==h.sampleRate)throw Error('ORC3 segment metadata mismatch');if(deep)pcm=ORC.o293decode(c);}else if(deep)pcm=new AEC.AudioDecoder(h.channels).decodeSegment(a,e.sampleCount);else {const d=new DataView(a.buffer,a.byteOffset,a.byteLength),n=d.getUint16(0,true);if(n!==Math.ceil(e.sampleCount/1024)+1||2+2*n>a.length)throw Error('audio frame table');let end=2+2*n;for(let j=0;j<n;j++){const z=d.getUint16(2+2*j,true);if(z<5||end+z>a.length||a[end]!==0)throw Error('audio packet table');end+=z;}if(end!==a.length)throw Error('audio trailing bytes');}if(deep){if(pcm.length!==h.channels||pcm.some(c=>c.length!==e.sampleCount||!c.every(Number.isFinite)))throw Error('invalid PCM');result.samplesDecoded+=e.sampleCount;}});result.bytes+=e.size;result.audioChunks++;tick('audio',i);}
 }
 return {...result,ms:performance.now()-start};
}
async function getAudioSegment(sample){ if(!reader?.h.hasAudio)throw Error('No audio track');const h=reader.h,i=reader.findSegment(sample),e=reader.audio[i],a=await reader.readAudioSegment(i);let pcm,opcodes=[];const t=performance.now();if(e.mode===1){const c=ORC.o293parse(a);if(!c.baseOnly||c.n!==e.sampleCount||c.nc!==h.channels||c.rate!==h.sampleRate)throw Error('ORC3 segment metadata mismatch');pcm=ORC.o293decode(c);opcodes=c.rs.map(r=>r.id);}else pcm=new AEC.AudioDecoder(h.channels).decodeSegment(a,e.sampleCount);const inter=new Float32Array(e.sampleCount*h.channels);for(let j=0;j<e.sampleCount;j++)for(let c=0;c<h.channels;c++)inter[j*h.channels+c]=pcm[c][j];return {buffer:inter.buffer,firstSample:e.firstSample,sampleCount:e.sampleCount,rate:h.sampleRate,channels:h.channels,index:i,opcodes,bytes:a.length,ms:performance.now()-t};}
self.onmessage=async({data:m})=>{try{let result,transfer=[];
 if(m.cmd==='waveform'){if(!reader?.h.hasAudio)throw Error('No audio track');const h=reader.h,bins=1024,duration=Math.max(h.audioSamples/h.sampleRate,h.hasVideo?h.videoFrames*h.fpsDen/h.fpsNum:0),peaks=new Float32Array(bins*h.channels*2);for(let j=0;j<reader.audio.length;j++){const e=reader.audio[j],r=await getAudioSegment(e.firstSample),pcm=new Float32Array(r.buffer);for(let i=0;i<r.sampleCount;i++){const b=Math.min(bins-1,Math.floor((r.firstSample+i)/h.sampleRate/duration*bins));for(let c=0;c<h.channels;c++){const k=(c*bins+b)*2,x=pcm[i*h.channels+c];if(!Number.isFinite(x))throw Error('Nonfinite waveform PCM');peaks[k]=Math.min(peaks[k],x);peaks[k+1]=Math.max(peaks[k+1],x)}}if(j%32===0)self.postMessage({id:m.id,progress:{stage:`Waveform ${j+1}/${reader.audio.length}`}});}result={duration,bins,channels:h.channels,rate:h.sampleRate,peaks:peaks.buffer};transfer=[peaks.buffer];}
 else if(m.cmd==='hybridEncode'){result=await HybridBench.compareEncode(m.engine,m.backend,m.w,m.h);}
 else if(m.cmd==='hybridDecode'){result=await HybridBench.decode();}
 else if(m.cmd==='simdTest'){result=await AECSimd.selfTest();}
 else if(m.cmd==='forgeTest'){result=await GPUForge.selfTest();}
 else if(m.cmd==='swarmPart'){const t=performance.now();result=m.kind==='audio'?MediaCodec.audioPart(m):await MediaCodec.videoPart(m);result.ms=performance.now()-t;transfer=result.data?[result.data.buffer]:[...new Set(result.groups.flat().map(x=>x.buffer))];}
 else if(m.cmd==='swarmFinish'){const r=MediaCodec.assemble(m.meta,m.parts,m.ms);result={...(await open(r.blob)),...r};}
 else if(m.cmd==='mediaEncode'){const r=await MediaCodec.encode(m,stage=>self.postMessage({id:m.id,progress:{stage}}));result={...(await open(r.blob)),...r};}
 else if(m.cmd==='mediaDecode'){if(!reader)throw Error('Open an AEC container before MP4 export');result=await MediaCodec.decode(reader.h,i=>getFrame(i,false),getAudioSegment,stage=>self.postMessage({id:m.id,progress:{stage}}));transfer=[result.video,...(result.audio?[result.audio]:[])];}
 else if(m.cmd==='verify'){result=await fortress(m.deep===true,p=>self.postMessage({id:m.id,progress:p}));}
 else if(m.cmd==='yclEncode'||m.cmd==='yclWrap'){
 let a,encode=null;
 if(m.cmd==='yclWrap'){if(!m.blob||m.blob.size>YCLBridge.LIMIT)throw Error('YCL input cap');a=new Uint8Array(await m.blob.arrayBuffer());}
 else {const w=m.w,h=m.h,n=m.n,q=m.q,g=m.gop,fps=m.fps;YCL.kgParams(w,h,n,q,g,fps);if(w*h*n>2*1024*1024)throw Error('Studio YCL encoding cap: 2M luma samples per job');let frames;
 if(m.blob){if(m.blob.size!==w*h*n*3)throw Error('RGB24 input size mismatch');const v=new Uint8Array(await m.blob.arrayBuffer());frames=Array.from({length:n},(_,i)=>v.subarray(i*w*h*3,(i+1)*w*h*3));}
 else frames=Array.from({length:n},(_,i)=>{let y=frame(w,h,i,m.kind||'pan'),l=w*h;return YCL.clRender([y.subarray(0,l),y.subarray(l,l+l/4),y.subarray(l+l/4)],w,h,1)});
 const r=YCLBridge.encode(frames,w,h,q,g,fps,m.profile,name=>self.postMessage({id:m.id,progress:{stage:name}}));a=r.a;encode={codec:'YCL',...r.header,stages:r.stages,metric:r.metric};}
 const f=YCLBridge.parse(a);for(let k=0;k<f.entries.length;k++)YCL.tgGroup(f,k);const wr=new AEC.AecWriter({cropW:f.w,cropH:f.h,fpsNum:f.fps,fpsDen:1,gopMax:f.n,videoQp:YCLBridge.header(f).videoQp});wr.addYclSegment(a,f.n);const blob=new Blob(wr.finish().parts);result={...(await open(blob)),blob,encode};
 }else if(m.cmd==='sample'){
 const p=Samples.config(m.sample);p.song=m.song||'sync';if(p.song!=='sync')Tracker.row(p.song,0);const g=p.fps,qp=20,t=performance.now(),wr=new AEC.AecWriter({cropW:p.w,cropH:p.h,fpsNum:p.fps,fpsDen:1,gopMax:g,videoQp:qp,...(p.channels?{sampleRate:48000,channels:p.channels,audioCodec:2}:{})});
 const audio=[],engine=m.engine||'AECV1';if(!['AECV1','YCL'].includes(engine))throw Error('Sample engine');
 const enc=new AEC.VideoEncoder({width:p.w,height:p.h,qp,gopMax:g,searchRange:4}),[pw,ph]=AEC.padDims(p.w,p.h),src=new AEC.Frame(pw,ph);let packets=[];
 if(engine==='YCL'){
 if(![12,24,30].includes(p.fps))throw Error('Reference YCL supports only 12/24/30 FPS; choose AECV1 for this sample');
 const step=Math.max(1,Math.min(g,Math.floor(2*1024*1024/(p.w*p.h))));for(let i=0;i<p.n;i+=step){self.postMessage({id:m.id,progress:{stage:`Sample video ${i}/${p.n}`}});let frames=Array.from({length:Math.min(step,p.n-i)},(_,k)=>{const a=Samples.video(p,i+k,frame),l=p.w*p.h;return YCL.clRender([a.subarray(0,l),a.subarray(l,l+l/4),a.subarray(l+l/4)],p.w,p.h,1)});const r=YCLBridge.encode(frames,p.w,p.h,32,frames.length,p.fps,'eco');wr.addYclSegment(r.a,frames.length);}}
 else {for(let i=0;i<p.n;i++){if(i%g===0)self.postMessage({id:m.id,progress:{stage:`Sample video ${i}/${p.n}`}});const r=enc.encode(AEC.Frame.fromI420(Samples.video(p,i,frame),p.w,p.h,pw,ph,src),false);if(r.type===0&&packets.length){wr.addVideoGop(packets);packets=[]}packets.push(r.data);}if(packets.length)wr.addVideoGop(packets);}
 if(p.channels)for(let i=0;i<p.seconds;i++){self.postMessage({id:m.id,progress:{stage:`Sample audio ${i}/${p.seconds}`}});const start=performance.now(),r=Samples.encodeAudio(Samples.audio(p,i*48000,48000),m.audioMode||'mdct',ORC);wr.addAudioSegment({data:r.data,firstSample:i*48000,sampleCount:48000});audio.push({...r.metrics,ms:performance.now()-start});}
 const blob=new Blob(wr.finish().parts);result={...(await open(blob)),blob,encode:{sample:p,engine,audioMode:m.audioMode,bytes:blob.size,ms:performance.now()-t,audio}};
 }else if(m.cmd==='trackerPreview'){const ch=Tracker.render(m.song,0,48000*4,2),inter=new Float32Array(48000*8);for(let i=0;i<ch[0].length;i++){inter[i*2]=ch[0][i];inter[i*2+1]=ch[1][i];}result={buffer:inter.buffer,channels:2,rate:48000,sampleCount:ch[0].length};transfer=[inter.buffer];
 }else if(m.cmd==='audioSegment'){
 result=await getAudioSegment(m.sample);transfer=[result.buffer];
 }else if(m.cmd==='demo'){
 const w=m.w??160,h=m.h??96,n=30,g=10,qp=m.qp??20,kind=m.kind??'original';
 if(![160,320,640,1280].includes(w)||h!==({160:96,320:180,640:360,1280:720}[w])||!Number.isInteger(qp)||qp<0||qp>51)throw Error('Invalid demo configuration');
 const enc=new AEC.VideoEncoder({width:w,height:h,qp,gopMax:g,searchRange:4});const wr=new AEC.AecWriter({cropW:w,cropH:h,fpsNum:15,fpsDen:1,gopMax:g,videoQp:qp});let packets=[];const [pw,ph]=AEC.padDims(w,h),src=new AEC.Frame(pw,ph),t=performance.now(),frames=[];
 for(let j=0;j<n;j++){const tick=performance.now(),r=enc.encode(AEC.Frame.fromI420(kind==='original'?synth(w,h,j):frame(w,h,j,kind),w,h,pw,ph,src),false);if(r.type===0&&packets.length){wr.addVideoGop(packets);packets=[]}packets.push(r.data);frames.push({frame:j,key:r.type===0,bytes:r.data.length,ms:performance.now()-tick});}
 if(packets.length)wr.addVideoGop(packets);const blob=new Blob(wr.finish().parts);result={...(await open(blob)),blob,encode:{kind,w,h,qp,ms:performance.now()-t,frames,stats:enc.stats,fastPaths:enc.fastPaths}};
 }else if(m.cmd==='open'){result=await open(m.blob)}else if(m.cmd==='frame'){const old=globalThis.AECSimd?.current;try{if(m.simd&&globalThis.AECSimd){decodeSimd ||= AECSimd.create();AECSimd.current=decodeSimd;}result=await getFrame(m.frame,m.trace!==false,m.playback===true,m.planar===true);if(m.simd&&decodeSimd)result.video.simd=decodeSimd.report();}finally{if(globalThis.AECSimd)AECSimd.current=old||null;}transfer=[result.buffer]}else throw Error('Unknown operation');self.postMessage({id:m.id,result},transfer)}catch(e){self.postMessage({id:m.id,error:String(e.message||e),code:e.code,stack:e.stack})}};
