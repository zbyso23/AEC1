// P12 renderer selection. Overlay always uses the CPU reference surface.
const previewRenderer=(()=>{
 const c=$('canvas'),gc=$('glCanvas'),sel=$('previewBackend'),info=$('renderInfo');let selfTest=null,gpu=null,attempted=false,reason='',active='cpu',last=null,stats={cpuFrames:0,glFrames:0,uploadedBytes:0,textureAllocations:0,cpuMs:0,glSubmitMs:0,fallbacks:0,contextLosses:0,planarFrames:0};
 function show(which){active=which;c.hidden=which==='gl';gc.hidden=which!=='gl';const t=which==='gl'?'WebGL2 · '+(last?.layout||'I420'):'CPU reference'+(reason?' · '+reason:'');if(info.textContent!==t)info.textContent=t;}
 function ensure(){if(gpu)return true;if(attempted)return false;attempted=true;try{gpu=GLPreview.create(gc);diagnostics.record('preview.gl.ready',gpu.info);return true;}catch(e){reason=e.message;diagnostics.record('preview.gl.unavailable',{reason});return false;}}
 function wantsPlanes(){if(sel.value==='hybrid'&&window.hybridAuto?.renderer(clip?.cropW*clip?.cropH)!=='gl')return false;if(sel.value==='cpu'||$('overlay').value!=='none'||!ensure())return false;if(sel.value==='auto'&&/swiftshader|llvmpipe|software|softpipe/i.test(gpu.info.renderer)){reason='software GL';return false;}return true;}
 function cpu(r){const t=performance.now();if(c.width!==r.w)c.width=r.w;if(c.height!==r.h)c.height=r.h;const ctx=c.getContext('2d'),scratch=pool.take(r.w*r.h*4);try{const im=new ImageData(new Uint8ClampedArray(scratch),r.w,r.h);GLPreview.cpu(r,im.data);ctx.putImageData(im,0,0);drawOverlay(ctx,r);}finally{pool.release(scratch);}stats.cpuFrames++;stats.cpuMs+=performance.now()-t;show('cpu');}
 function draw(r){last=r;if(r.layout==='ycl420')stats.planarFrames++;if(wantsPlanes()){const t=performance.now();try{const s=gpu.render(r);stats.glFrames++;stats.uploadedBytes+=s.bytes;stats.textureAllocations+=+s.realloc;stats.glSubmitMs+=performance.now()-t;reason='';show('gl');return;}catch(e){reason=e.message;stats.fallbacks++;diagnostics.record('preview.gl.fallback',{reason});gpu?.destroy();gpu=null;attempted=true;}}cpu(r);}
 function clear(){last=null;c.getContext('2d').clearRect(0,0,c.width,c.height);if(gpu&&!gpu.gl.isContextLost()){gpu.gl.clearColor(0,0,0,1);gpu.gl.clear(gpu.gl.COLOR_BUFFER_BIT);}show('cpu');}
 sel.onchange=()=>{reason='';if(sel.value!=='cpu'&&!gpu)attempted=false;if(last)draw(last);else show('cpu');};
 gc.addEventListener('webglcontextlost',e=>{e.preventDefault();stats.contextLosses++;reason='GL context lost';gpu=null;attempted=true;diagnostics.record('preview.gl.lost',{});if(last)cpu(last);else show('cpu');});
 gc.addEventListener('webglcontextrestored',()=>{gpu=null;attempted=false;reason='';diagnostics.record('preview.gl.restored',{});if(last)draw(last);});
 $('glSelfTest').onclick=()=>{if(busy||window.aecPlayer?.report().rafActive){$('glTestInfo').textContent='Pause playback and stop encoding before testing.';return;}try{selfTest=GLPreview.selfTest();}catch(e){selfTest={ok:false,error:e.message};} $('glTestInfo').textContent=JSON.stringify(selfTest,null,2);diagnostics.record('preview.gl.selftest',selfTest);};
 window.addEventListener('pagehide',()=>gpu?.destroy());
 return {draw,clear,wantsPlanes,report:()=>({requested:sel.value,active,reason,gl:gpu?.info||null,...stats,selfTest,normalReadbackBytes:0,glTiming:'CPU submission only, not GPU completion'})};
})();
window.previewRenderer=previewRenderer;
