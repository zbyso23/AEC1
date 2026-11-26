from pathlib import Path
import sys,json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required']+(['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] if '--software' in sys.argv else [])); page=b.new_page(viewport={'width':1280,'height':720}); errors=[];remote=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 page.add_script_tag(content=(root/'src/gl-preview.js').read_text())
 result=page.evaluate('''()=>{const c=document.createElement('canvas'),g=GLPreview.create(c);let seed=123,results=[];function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>24}for(const layout of ['ycl420','i420','rgb24'])for(const [w,h] of [[2,2],[6,10],[160,96],[640,360],[1280,720]]){const n=w*h,buffer=Uint8Array.from({length:n*(layout==='rgb24'?3:1.5)},rand).buffer,r={w,h,layout,buffer},cpu=GLPreview.cpu(r,new Uint8ClampedArray(n*4)),out=new Uint8Array(n*4);for(let j=0;j<2;j++){g.render(r);g.gl.readPixels(0,0,w,h,g.gl.RGBA,g.gl.UNSIGNED_BYTE,out);let max=0,diff=0;for(let y=0;y<h;y++)for(let x=0;x<w*4;x++){const d=Math.abs(out[(h-1-y)*w*4+x]-cpu[y*w*4+x]);max=Math.max(max,d);diff+=+(d!==0)}if(max>(layout==='i420'?1:0))throw Error(layout+' '+w+' max '+max);results.push({layout,w,h,max,diff});}}const info=g.info;g.destroy();return {info,results}}''')
 print('GL readback',json.dumps(result),flush=True)
 # New document avoids lexical redeclaration of GLPreview.
 page.goto('about:blank')
 if '--file' in sys.argv:page.goto((root/'index.html').as_uri(),timeout=90000)
 else:page.set_content((root/'index.html').read_text(),timeout=90000)
 page.wait_for_function('!!window.studioUI');page.click('#tab-video');page.select_option('#previewBackend','gl');page.set_input_files('#file',str(root/'tests/fixtures/ycl/football_eco.yclc'));page.wait_for_function('!busy && clip?.codec==="YCLC" && lastFrame?.layout==="ycl420"');assert page.evaluate('previewRenderer.report().active')=='gl';page.click('#play');page.wait_for_function('player.report().mode==="ended"',timeout=60000);assert page.evaluate('frame===clip.videoFrames-1');print('YCL GL playback',page.evaluate('previewRenderer.report()'),flush=True)
 page.click('#full');page.wait_for_function('document.fullscreenElement?.id==="player"');assert page.locator('#glCanvas').is_visible();page.keyboard.press('f');page.wait_for_function('!document.fullscreenElement');page.select_option('#previewBackend','cpu');assert page.locator('#canvas').is_visible();page.select_option('#previewBackend','gl');assert page.locator('#glCanvas').is_visible();
 page.evaluate("$('glCanvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
 page.wait_for_function('previewRenderer.report().active==="cpu" && previewRenderer.report().contextLosses===1');assert page.locator('#canvas').is_visible();page.evaluate("$('glCanvas').getContext('webgl2').getExtension('WEBGL_lose_context').restoreContext()")
 page.wait_for_function('previewRenderer.report().active==="gl"');print('GL context loss / restore PASS',flush=True)
 page.click('#tab-lab');page.click('#demo');page.wait_for_function('!busy && clip?.codec==="AECV1"',timeout=60000);page.select_option('#overlay','mode');page.wait_for_function('previewRenderer.report().active==="cpu"');page.select_option('#overlay','none');page.wait_for_function('previewRenderer.report().active==="gl"');page.click('#cancel');assert page.evaluate('previewRenderer.report().active')=='cpu';assert not errors,errors;assert not remote,remote;print('AECV1 overlay, reset and zero HTTP PASS',flush=True);b.close()
