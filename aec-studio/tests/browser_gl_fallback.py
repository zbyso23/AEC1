from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required']);page=b.new_page(viewport={'width':1280,'height':720});errors=[];remote=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 # Deliberately disable WebGL2 to test the real fallback on all machines.
 page.add_init_script("""(()=>{const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return k==='webgl2'?null:orig.call(this,k,...a)}})()""")
 if '--in-memory' in sys.argv:
  page.evaluate("""()=>{const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return k==='webgl2'?null:orig.call(this,k,...a)}}""");page.set_content((root/'index.html').read_text(),timeout=90000)
 else:page.goto((root/'index.html').as_uri(),timeout=90000)
 def wait(s,t=30000):page.wait_for_function(s,timeout=t)
 page.set_input_files('#file',str(root/'tests/fixtures/player/gl_aecv1.aec'));wait('!busy && clip?.hasVideo');assert page.evaluate("glRenderer.report().active==='cpu' && glRenderer.report().reason==='WebGL2 unavailable'");assert page.locator('#canvas').is_visible();print('AECV1 CPU fallback',page.evaluate('glRenderer.report()'),flush=True)
 page.select_option('#renderBackend','cpu');assert page.evaluate("glRenderer.report().reason==='selected'");page.select_option('#overlay','mode');wait('!busy');page.select_option('#overlay','none');page.select_option('#renderBackend','auto');assert page.evaluate("glRenderer.report().active==='cpu'")
 page.click('#play');wait("player.report().mode==='playing'");wait('player.report().position>.08');assert page.evaluate("player.report().clock==='AudioContext'");page.evaluate('player.halt()');print('AECV1 audio playback PASS',flush=True)
 page.set_input_files('#file',str(root/'tests/fixtures/ycl/football_eco.yclc'));wait('!busy && clip?.codec==="YCLC"');r=page.evaluate('''async()=>{const r=await rpc('frame',{frame:0}),p=$('canvas').getContext('2d').getImageData(0,0,r.w,r.h).data,a=new Uint8Array(r.buffer);let max=0;for(let i=0;i<a.length/3;i++)for(let c=0;c<3;c++)max=Math.max(max,Math.abs(a[3*i+c]-p[4*i+c]));return {max,layout:lastFrame.layout,planeBytes:lastFrame.buffer.byteLength,rgbBytes:r.buffer.byteLength}}''');assert r['max']==0 and r['layout']=='ycl420' and r['planeBytes']*2==r['rgbBytes'],r;print('YCL fallback parity',r,flush=True)
 page.click('#play');wait("player.report().mode==='ended'",60000);assert page.evaluate('frame===clip.videoFrames-1');print('YCL EOF',page.evaluate('player.report()'),flush=True)
 page.set_input_files('#file',str(root/'tests/fixtures/player/audio_only.aec'));wait('!busy && clip?.hasAudio && !clip.hasVideo');assert page.evaluate("glRenderer.report().active==='cpu' && $('glCanvas').hidden");print('audio-only reset PASS',flush=True)
 assert not errors,errors;assert not remote,remote;print('GL fallback report',json.dumps(page.evaluate('glRenderer.report()')),flush=True);b.close()
