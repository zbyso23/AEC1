'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict'),crypto=require('crypto'),os=require('os');
const root=path.join(__dirname,'..');
function load(dir){let code=fs.readFileSync(path.join(root,dir,'ycl_reference.js'),'utf8').replace('return {otEncode,shRepack','return {xhad,clTransform,hpPredict,hpSearch,otEncode,shRepack');let m={exports:{}};new Function('module',code)(m);return m.exports;}
const ref=load('reference/p09_baseline'),fast=load('src');
let seed=0x12345678;function rand(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>0;}const bytes=n=>Uint8Array.from({length:n},()=>rand()&255),eq=(a,b)=>assert.deepEqual(a,b);let motion=0,transform=0,color=0,search=0;
for(const [w,h] of [[4,4],[6,10],[34,18],[64,36]]){const a=bytes(w*h),b=bytes(w*h),rgb=bytes(w*h*3);for(const mode of [0,1,2]){const p=ref.clPlanes(rgb,w,h,mode);eq(fast.clPlanes(rgb,w,h,mode),p);eq(fast.clRender(p,w,h,mode),ref.clRender(p,w,h,mode));color++;}for(const den of [4,8])for(const f of [0,1])for(let dx=-17;dx<=17;dx+=3)for(let dy=-17;dy<=17;dy+=3){eq(fast.hpPredict(a,w,h,dx,dy,den,f),ref.hpPredict(a,w,h,dx,dy,den,f));motion++;}for(let p=0;p<4;p++){eq(fast.hpSearch(a,b,w,h,p),ref.hpSearch(a,b,w,h,p));search++;}for(const q of [1,7,32,128]){eq(fast.clTransform(a,w,h,q),ref.clTransform(a,w,h,q));transform++;}}
for(let i=0;i<1000;i++){const a=Int32Array.from({length:16},()=>((rand()&65535)-32768));eq(fast.xhad(a),ref.xhad(a));transform++;}
let fixtures=0,frames=0;for(const name of fs.readdirSync(path.join(root,'tests/fixtures/ycl'))){const a=new Uint8Array(fs.readFileSync(path.join(root,'tests/fixtures/ycl',name)));const r=ref.tgDecode(a),t=fast.tgDecode(a);eq(t.frames,r.frames);frames+=r.frames.length;fixtures++;}
console.log(JSON.stringify({motion,transform,color,search,fixtures,frames,status:'PASS'}));
