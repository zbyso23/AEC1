'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=n=>fs.readFileSync(path.join(__dirname,'../src',n),'utf8');
const w=new Function('self',src('media-worker.js')+'\nreturn {CAP,WAVE_CAP,plan};')({});
assert.equal(w.CAP,3*1024**3);assert.equal(w.WAVE_CAP,512*1024**2);
const info={format:{duration:'30'},streams:[{codec_type:'video',width:1280,height:720,index:0,duration:'30',field_order:'progressive',pix_fmt:'yuv420p'},{codec_type:'audio',channels:2,index:1,duration:'30'}]};
const opts={fps:60,maxW:1280,engine:'AECV1'};
for (const seconds of [4,10,19]) { const p=w.plan(info,{...opts,range:{start:0,end:seconds}}); assert.equal(p.range.frames,seconds*60); }
assert.throws(()=>w.plan(info,{...opts,range:{start:0,end:20}}),/3 GiB/);
assert.throws(()=>w.plan(info,{...opts,range:{start:0,end:31}}),/30 s/);
assert.equal(w.plan(info,{...opts,fps:30}).w,1280);
console.log('PASS 3 GiB numeric limit; 720p60 19s accepted / 20s rejected; 720p30 30s accepted');
const codec=new Function(src('media-codec.js')+'\nreturn MediaCodec;')();
(async()=>{await assert.rejects(codec.decode({hasVideo:true,cropW:1280,cropH:720,videoFrames:1166,hasAudio:false},()=>{throw Error('must not allocate')},()=>{},()=>{}),/3 GiB/);
for(const n of ['media-ui.js','clip-ranges.js','webcodecs.js','media-codec.js','media-worker.js']) assert(src(n).includes('3*1024*1024*1024'),n);
assert(src('app.js').includes('mediaBudgetMiB:3072'));assert(src('shell.html').includes('3 GiB'));console.log('PASS over-budget export rejected before allocation, GUI and DEBUG agree');})().catch(e=>{console.error(e);process.exitCode=1});
