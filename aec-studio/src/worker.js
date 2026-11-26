let reader=null,cache=null;
function synth(w,h,n){const a=new Uint8Array(w*h*3/2);a.fill(128);for(let y=0;y<h;y++)for(let x=0;x<w;x++)a[y*w+x]=(x>=n*3% (w-32)&&x<n*3%(w-32)+32&&y>h/3&&y<h/3+32?220:35+Math.floor(150*x/w));return a}
async function open(blob){reader=null;cache=null;reader=await AEC.AecReader.open(AEC.blobSource(blob));return {header:reader.h}}
async function getFrame(frame,trace){
 if(!reader||!reader.h.hasVideo)throw Error('No video track');
 if(!Number.isSafeInteger(frame))throw Error('Invalid frame index');
 const start=performance.now(),i=reader.findGop(frame),w=reader.h.cropW,h=reader.h.cropH,target=frame-reader.video[i].firstFrame;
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
 if(m.cmd==='demo'){
 const w=m.w??160,h=m.h??96,n=30,g=10,qp=m.qp??20,kind=m.kind??'original';
 if(![160,320,640,1280].includes(w)||h!==({160:96,320:180,640:360,1280:720}[w])||!Number.isInteger(qp)||qp<0||qp>51)throw Error('Invalid demo configuration');
 const enc=new AEC.VideoEncoder({width:w,height:h,qp,gopMax:g,searchRange:4});const wr=new AEC.AecWriter({cropW:w,cropH:h,fpsNum:15,fpsDen:1,gopMax:g,videoQp:qp});let packets=[];const [pw,ph]=AEC.padDims(w,h),src=new AEC.Frame(pw,ph),t=performance.now(),frames=[];
 for(let j=0;j<n;j++){const tick=performance.now(),r=enc.encode(AEC.Frame.fromI420(kind==='original'?synth(w,h,j):frame(w,h,j,kind),w,h,pw,ph,src),false);if(r.type===0&&packets.length){wr.addVideoGop(packets);packets=[]}packets.push(r.data);frames.push({frame:j,key:r.type===0,bytes:r.data.length,ms:performance.now()-tick});}
 if(packets.length)wr.addVideoGop(packets);const blob=new Blob(wr.finish().parts);result={...(await open(blob)),blob,encode:{kind,w,h,qp,ms:performance.now()-t,frames,stats:enc.stats,fastPaths:enc.fastPaths}};
 }else if(m.cmd==='open'){result=await open(m.blob)}else if(m.cmd==='frame'){result=await getFrame(m.frame,m.trace!==false);transfer=[result.buffer]}else throw Error('Unknown operation');self.postMessage({id:m.id,result},transfer)}catch(e){self.postMessage({id:m.id,error:String(e.message||e),code:e.code,stack:e.stack})}};
