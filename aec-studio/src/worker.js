let reader=null,cache=null,rawYcl=null;
function synth(w,h,n){const a=new Uint8Array(w*h*3/2);a.fill(128);for(let y=0;y<h;y++)for(let x=0;x<w;x++)a[y*w+x]=(x>=n*3% (w-32)&&x<n*3%(w-32)+32&&y>h/3&&y<h/3+32?220:35+Math.floor(150*x/w));return a}
async function open(blob){reader=null;cache=null;rawYcl=null;const magic=YCLBridge.magic(new Uint8Array(await blob.slice(0,4).arrayBuffer()));if(magic.startsWith('YCL')){if(blob.size>YCLBridge.LIMIT)throw Error('YCL file exceeds segment cap');rawYcl=YCLBridge.parse(new Uint8Array(await blob.arrayBuffer()));return {header:YCLBridge.header(rawYcl)}}reader=await AEC.AecReader.open(AEC.blobSource(blob));return {header:{...reader.h,codec:reader.video.some(e=>e.mode===1)?'YCL segment / AEC1.1':'AECV1'}}}
async function getFrame(frame,trace){
 if(rawYcl)return YCLBridge.seek(rawYcl,frame);
 if(!reader||!reader.h.hasVideo)throw Error('No video track');
 if(!Number.isSafeInteger(frame))throw Error('Invalid frame index');
 const start=performance.now(),i=reader.findGop(frame),w=reader.h.cropW,h=reader.h.cropH,target=frame-reader.video[i].firstFrame;
 if(reader.video[i].mode===1){if(!cache||cache.i!==i||!cache.ycl){cache=null;const f=YCLBridge.parse(await reader.readYclSegment(i));if(f.w!==w||f.h!==h||f.n!==reader.video[i].frameCount||f.fps*reader.h.fpsDen!==reader.h.fpsNum)throw Error('YCL segment metadata mismatch');cache={i,ycl:f};}const r=YCLBridge.seek(cache.ycl,target);r.frame=frame;r.video.segment=i;r.video.gopStart+=reader.video[i].firstFrame;return r;}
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
self.onmessage=async({data:m})=>{try{let result,transfer=[];
 if(m.cmd==='yclEncode'||m.cmd==='yclWrap'){
 let a,encode=null;
 if(m.cmd==='yclWrap'){if(!m.blob||m.blob.size>YCLBridge.LIMIT)throw Error('YCL input cap');a=new Uint8Array(await m.blob.arrayBuffer());}
 else {const w=m.w,h=m.h,n=m.n,q=m.q,g=m.gop,fps=m.fps;YCL.kgParams(w,h,n,q,g,fps);if(w*h*n>2*1024*1024)throw Error('Studio YCL encoding cap: 2M luma samples per job');let frames;
 if(m.blob){if(m.blob.size!==w*h*n*3)throw Error('RGB24 input size mismatch');const v=new Uint8Array(await m.blob.arrayBuffer());frames=Array.from({length:n},(_,i)=>v.subarray(i*w*h*3,(i+1)*w*h*3));}
 else frames=Array.from({length:n},(_,i)=>{let y=frame(w,h,i,m.kind||'pan'),l=w*h;return YCL.clRender([y.subarray(0,l),y.subarray(l,l+l/4),y.subarray(l+l/4)],w,h,1)});
 const r=YCLBridge.encode(frames,w,h,q,g,fps,m.profile,name=>self.postMessage({id:m.id,progress:{stage:name}}));a=r.a;encode={codec:'YCL',...r.header,stages:r.stages,metric:r.metric};}
 const f=YCLBridge.parse(a);for(let k=0;k<f.entries.length;k++)YCL.tgGroup(f,k);const wr=new AEC.AecWriter({cropW:f.w,cropH:f.h,fpsNum:f.fps,fpsDen:1,gopMax:f.n,videoQp:YCLBridge.header(f).videoQp});wr.addYclSegment(a,f.n);const blob=new Blob(wr.finish().parts);result={...(await open(blob)),blob,encode};
 }else if(m.cmd==='demo'){
 const w=m.w??160,h=m.h??96,n=30,g=10,qp=m.qp??20,kind=m.kind??'original';
 if(![160,320,640,1280].includes(w)||h!==({160:96,320:180,640:360,1280:720}[w])||!Number.isInteger(qp)||qp<0||qp>51)throw Error('Invalid demo configuration');
 const enc=new AEC.VideoEncoder({width:w,height:h,qp,gopMax:g,searchRange:4});const wr=new AEC.AecWriter({cropW:w,cropH:h,fpsNum:15,fpsDen:1,gopMax:g,videoQp:qp});let packets=[];const [pw,ph]=AEC.padDims(w,h),src=new AEC.Frame(pw,ph),t=performance.now(),frames=[];
 for(let j=0;j<n;j++){const tick=performance.now(),r=enc.encode(AEC.Frame.fromI420(kind==='original'?synth(w,h,j):frame(w,h,j,kind),w,h,pw,ph,src),false);if(r.type===0&&packets.length){wr.addVideoGop(packets);packets=[]}packets.push(r.data);frames.push({frame:j,key:r.type===0,bytes:r.data.length,ms:performance.now()-tick});}
 if(packets.length)wr.addVideoGop(packets);const blob=new Blob(wr.finish().parts);result={...(await open(blob)),blob,encode:{kind,w,h,qp,ms:performance.now()-t,frames,stats:enc.stats,fastPaths:enc.fastPaths}};
 }else if(m.cmd==='open'){result=await open(m.blob)}else if(m.cmd==='frame'){result=await getFrame(m.frame,m.trace!==false);transfer=[result.buffer]}else throw Error('Unknown operation');self.postMessage({id:m.id,result},transfer)}catch(e){self.postMessage({id:m.id,error:String(e.message||e),code:e.code,stack:e.stack})}};
