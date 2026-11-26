// Deterministic offline A/V corpus. Frame flash and audio pulse share the same timeline.
const Samples=(()=>{
 const presets={quick:{w:160,h:96,fps:12,seconds:1,kind:'static',channels:0},sync:{w:160,h:96,fps:24,seconds:3,kind:'pan',channels:1},stereo:{w:160,h:96,fps:30,seconds:5,kind:'chroma',channels:2},motion:{w:320,h:180,fps:60,seconds:3,kind:'crowd',channels:2},long:{w:160,h:96,fps:15,seconds:20,kind:'pan',channels:1},film:{w:320,h:180,fps:24,seconds:5,kind:'cut',channels:2}};
 function config(id){if(!Object.hasOwn(presets,id))throw Error('Unknown sample');return {...presets[id],id,n:presets[id].fps*presets[id].seconds};}
 function video(p,i,source){const a=source(p.w,p.h,i,p.kind);const phase=i%p.fps;for(let y=0;y<12;y++)for(let x=0;x<24;x++)a[y*p.w+x]=phase<Math.max(1,Math.round(p.fps*.08))?235:16; // A/V marker
 // 12-bit frame counter across bottom, deterministic and visible without fonts.
 for(let b=0;b<12;b++)for(let y=p.h-8;y<p.h;y++)for(let x=b*8;x<b*8+6;x++)a[y*p.w+x]=(i>>b)&1?235:16;
 return a;}
 function audio(p,first,count){if(p.song&&p.song!=='sync')return Tracker.render(p.song,first,count,p.channels).map(a=>a.map((v,i)=>{const u=((first+i)%48000)/48000;return v*.8+(u<.08?.22*Math.sin(2*Math.PI*1000*u)*Math.sin(Math.PI*u/.08)**2:0)}));return Array.from({length:p.channels},(_,c)=>Float32Array.from({length:count},(_,i)=>{const k=first+i,t=k/48000,u=(k%48000)/48000;return .11*Math.sin(2*Math.PI*(c?660:220)*t)+ (u<.08?.35*Math.sin(2*Math.PI*1000*u)*Math.sin(Math.PI*u/.08)**2:0); }));}
 function encodeAudio(ch,mode,ref){const n=ch[0].length;let data,details=null;if(mode==='auto'){const r=ref.o293bench(ch,48000,0,3,.1);data=r.rows[2].b;details=r.details;}else if(mode==='mdct'){const r=ref.o293split(ref.s292mdct(ch,48000,.1).a);data=ref.o293file([ref.o293rec(0,n,ref.O293EMPTY,r.b,ref.O293EMPTY)],48000,n,ch.length,true);}else throw Error('Unknown audio mode');const parsed=ref.o293parse(data),decoded=ref.o293decode(parsed);return {data,metrics:{samples:n,bytes:data.length,opcodes:parsed.rs.map(r=>r.id),sse:ref.s292err(ch,decoded),details}};}
 return {presets,config,video,audio,encodeAudio};
})();
if(typeof module!=='undefined')module.exports=Samples;
