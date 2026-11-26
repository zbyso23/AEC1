'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');const A=require('./load')();
const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength), set=(b,o,n)=>dv(b).setUint32(o,n,true), set64=(b,o,n)=>dv(b).setBigUint64(o,BigInt(n),true);
const crc=(b,start,len)=>set(b,start+len,A.crc32(b,start,start+len));
const src=path.join(__dirname,'../src');let response;const self={postMessage:m=>{if(!m.progress)response=m}};
new Function('self',['00_util.js','10_rc.js','20_video.js','30_audio.js','40_container.js','ycl_reference.js','ycl_bridge.js','video_corpus.js','orc_reference.js','tracker.js','samples.js','worker.js'].map(f=>fs.readFileSync(path.join(src,f),'utf8')).join('\n'))(self);
async function rpc(cmd,extra={}){response=null;await self.onmessage({data:{id:1,cmd,...extra}});return response;}
async function ok(cmd,extra){const r=await rpc(cmd,extra);assert(!r.error,r.error);return r.result;}
(async()=>{
 const generated=await ok('sample',{sample:'sync',engine:'AECV1',song:'arcade',audioMode:'mdct'}),base=new Uint8Array(await generated.blob.arrayBuffer()),rd=await A.AecReader.open(A.bufferSource(base)),h=rd.h,vo=h.videoIndexOffset,ao=h.audioIndexOffset,vl=h.videoIndexCount*32,al=h.audioIndexCount*32;
 const changes=[['no tracks',12,0],['unknown flags',12,7],['empty video',44,0],['zero FPS',32,0],['overspeed FPS',32,1000000],['dimension',16,0],['unknown minor',4,0x00030001],['duration',72,1],['reserved',92,1],['huge index',84,4000000],['video count mismatch',44,h.videoFrames+1],['audio total mismatch',64,1],['bad sample rate',52,1],['bad channels',56,0],['bad size',112,0],['bad gop max',48,9000],['reserved end',120,1]];
 // header duration begins at 72; index counts at 84/88.
 let rejects=0;async function reject(label,b,verify=false){await assert.rejects(async()=>{const r=await A.AecReader.open(A.bufferSource(b));if(verify)await r.verify();},e=>e.name==='AecError',label);rejects++;}
 for(const [label,o,n] of changes){const b=base.slice();set(b,o,n);crc(b,0,124);await reject(label,b);}
 for(const [label,o,n] of [['overlap',vo+32,128],['gap',vo,129],['zero chunk',vo+8,0],['first frame',vo+12,1],['frame count',vo+16,0],['unknown mode',vo+24,9],['reserved index',vo+28,1]]){const b=base.slice();set(b,o,n);crc(b,vo,vl);await reject(label,b);}
 for(const [label,o,n] of [['audio offset',ao,128],['audio zero samples',ao+20,0],['audio mode',ao+28,0],['audio discontinuity',ao+12,1]]){const b=base.slice();set(b,o,n);crc(b,ao,al);await reject(label,b);}
 // attacker recomputes BOTH CRCs after changing packet table and anchor.
 for(const [label,mut] of [['GOP zero packet',b=>set(b,rd.video[0].offset+2,0)],['GOP P anchor',b=>{b[rd.video[0].offset+2+4*rd.video[0].frameCount]=1;}],['GOP QP',b=>{b[rd.video[0].offset+3+4*rd.video[0].frameCount]=255;}]]){const b=base.slice(),e=rd.video[0];mut(b);set(b,vo+20,A.crc32(b,e.offset,e.offset+e.size));crc(b,vo,vl);await reject(label,b,true);}
 for(const n of [NaN,Infinity,-1,0.5,Number.MAX_SAFE_INTEGER]){assert.throws(()=>rd.findGop(n),e=>e.code==='E_RANGE');assert.throws(()=>rd.findSegment(n),e=>e.code==='E_RANGE');}
 for(const [num,den] of [[30000,1001],[24000,1001],[60000,1001],[29,1],[9999999,10000000]]){for(const n of [0,1,2,12345,1000000000]){const x={fpsNum:num,fpsDen:den},t=A.frameToTicks(x,n);assert.equal(t,Number(BigInt(n)*BigInt(den)*240000n/BigInt(num)));assert.equal(A.ticksToFrame(x,t),n);}}
 await assert.rejects(()=>A.AecReader.open({size:base.length,read:async()=>base.subarray(0,10)}),e=>e.code==='E_TRUNC');
 let reads=0;const oversized=base.slice(0,128);set(oversized,84,4000000);crc(oversized,0,124);await assert.rejects(()=>A.AecReader.open({size:base.length,read:async()=>{reads++;return oversized;}}),e=>e.code==='E_INDEX');assert.equal(reads,1);
 assert.throws(()=>new A.AecWriter({cropW:2,cropH:2,fpsNum:24,fpsDen:1}).finish(),e=>e.code==='E_ARG');
 assert.throws(()=>new A.AecWriter({cropW:2,cropH:2,fpsNum:24,fpsDen:1}).addVideoGop([Uint8Array.of(1,0,0,0,0,0,0)]),e=>e.code==='E_CORRUPT');
 await ok('open',{blob:generated.blob});let v=await ok('verify',{deep:false});assert.equal(v.videoChunks,rd.video.length);assert.equal(v.framesDecoded,0);v=await ok('verify',{deep:true});assert.equal(v.framesDecoded,h.videoFrames);assert.equal(v.samplesDecoded,h.audioSamples);console.log('AECV1+ORC3 full decode',JSON.stringify(v));
 const ycl=fs.readFileSync(path.join(__dirname,'fixtures/ycl/forced_temporal.yclc'));await ok('open',{blob:new Blob([ycl])});v=await ok('verify',{deep:true});assert(v.framesDecoded>0);console.log('raw YCLC full decode',JSON.stringify(v));
 const wrapped=await ok('yclWrap',{blob:new Blob([ycl])});v=await ok('verify',{deep:true});assert.equal(v.framesDecoded,wrapped.header.videoFrames);console.log('wrapped YCLC full decode',JSON.stringify(v));
 // Compose real YCL + ORC3 from independent payloads, no recompression.
 const yh=wrapped.header,wr=new A.AecWriter({cropW:yh.cropW,cropH:yh.cropH,fpsNum:yh.fpsNum,fpsDen:yh.fpsDen,gopMax:yh.gopMax,sampleRate:h.sampleRate,channels:h.channels,audioCodec:2});wr.addYclSegment(new Uint8Array(ycl),yh.videoFrames);for(let i=0;i<rd.audio.length;i++)wr.addAudioSegment({...rd.audio[i],data:await rd.readAudioSegment(i)});const hybrid=new Blob(wr.finish().parts);await ok('open',{blob:hybrid});v=await ok('verify',{deep:true});assert.equal(v.framesDecoded,yh.videoFrames);assert.equal(v.samplesDecoded,h.audioSamples);console.log('YCLC+ORC3 hybrid full decode',JSON.stringify(v));
 // A structurally valid outer envelope with false ORC3 metadata passes open but must fail verify.
 const bad=base.slice(),e=rd.audio[0];set(bad,ao+20,e.sampleCount-1);set(bad,ao+32+12,rd.audio[1].firstSample-1);set(bad,ao+32+20,rd.audio[1].sampleCount+1);crc(bad,ao,al);await ok('open',{blob:new Blob([bad])});const err=await rpc('verify',{deep:false});assert.equal(err.code,'E_PAYLOAD');assert.match(err.error,/audio\[0\]/);
 console.log(`${rejects} recomputed-CRC structural/packet attacks rejected; 10 invalid seeks; 25 exact clock cases; short-read and early index rejection; full decode integration PASS`);
})().catch(e=>{console.error(e);process.exitCode=1});
