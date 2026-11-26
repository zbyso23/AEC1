'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert'),crypto=require('crypto'),vm=require('vm');
const root=path.join(__dirname,'..'),dir=path.join(__dirname,'fixtures','ycl');
const Y=require('../src/ycl_reference'),B=require('../src/ycl_bridge'),AEC=require('./load')();
const sha=a=>crypto.createHash('sha256').update(Buffer.from(a)).digest('hex');
(async()=>{let rows=[],frames=0,bad=0;for(const name of fs.readdirSync(dir).sort()){
 const a=new Uint8Array(fs.readFileSync(path.join(dir,name))),f=B.parse(a),t=performance.now(),d=Y.tgDecode(a),ms=performance.now()-t,hash=crypto.createHash('sha256');
 for(let i=0;i<f.n;i++){hash.update(d.frames[i]);frames++}for(const i of Array.from({length:f.n},(_,i)=>i)){let r=B.seek(f,i);assert.deepStrictEqual(Buffer.from(r.buffer),Buffer.from(d.frames[i]),name+' frame '+i)}
 for(const at of [0,8,32,36,f.entries[0].o+1,a.length-1]){let b=a.slice();b[at]^=255;assert.throws(()=>B.parse(b) && Y.tgDecode(b),name+' offset '+at);bad++}
 const wr=new AEC.AecWriter({cropW:f.w,cropH:f.h,fpsNum:f.fps,fpsDen:1,gopMax:f.n});wr.addYclSegment(a,f.n);const raw=new Uint8Array(Buffer.concat(wr.finish().parts.map(p=>Buffer.from(p))));const rd=await AEC.AecReader.open(AEC.bufferSource(raw));assert.equal(rd.h.verMinor,1);assert.equal(rd.video[0].mode,1);assert.equal(sha(await rd.readYclSegment(0)),sha(a));assert.equal((await rd.verify()).gops,1);
 console.error(name, f.n, Math.round(ms));rows.push({name,magic:B.magic(a),w:f.w,h:f.h,n:f.n,bytes:a.length,ms,hash:hash.digest('hex'),gopModes:f.entries.map(e=>f.a[e.o])});
 }
 const synthetic=Array.from({length:6},(_,i)=>Uint8Array.from({length:48*32*3},(_,j)=>(j+i*10)%256));let enc=[];for(const profile of ['eco','balanced','high']){const e=B.encode(synthetic,48,32,32,3,24,profile),d=Y.tgDecode(e.a);assert.equal(d.n,6);enc.push({profile,bytes:e.a.length,magic:B.magic(e.a),stages:e.stages.map(({name,bytes,ms})=>({name,bytes,ms})),metric:e.metric,hash:sha(e.a)})}
 console.log(JSON.stringify({fixtures:rows.length,frames,bad,rows,enc},null,2));console.log('t07_ycl OK');
})().catch(e=>{console.error(e);process.exit(1)});
