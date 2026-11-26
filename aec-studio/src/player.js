// P08: bounded direct AEC playback. Media clock is AudioContext time while audio exists.
// No FFmpeg, no polling when paused. All async results are generation-guarded.
const PlayerMath=(()=>{
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const fps=h=>h.hasVideo?h.fpsNum/h.fpsDen:1000;
 const duration=h=>Math.max(h.hasVideo?h.videoFrames/fps(h):0,h.hasAudio?h.audioSamples/h.sampleRate:0);
 const frameAt=(h,t)=>clamp(Math.floor(t*fps(h)+1e-7),0,h.videoFrames-1);
 const format=t=>{let m=Math.max(0,Math.floor(t*1000+1e-6));return [Math.floor(m/3600000),Math.floor(m/60000)%60,Math.floor(m/1000)%60].map(x=>String(x).padStart(2,'0')).join(':')+'.'+String(m%1000).padStart(3,'0')};
 const trim=(r,sample)=>{const offset=sample-r.firstSample;if(!Number.isSafeInteger(offset)||offset<0||offset>=r.sampleCount)throw Error('Audio checkpoint seek mismatch');return {offset,count:r.sampleCount-offset,end:r.firstSample+r.sampleCount}};
 return {clamp,fps,duration,frameAt,format,trim};
})();
if(typeof module!=='undefined')module.exports=PlayerMath;
