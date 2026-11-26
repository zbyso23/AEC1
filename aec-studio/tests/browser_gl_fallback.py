from pathlib import Path
import json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-gpu','--disable-webgl','--autoplay-policy=no-user-gesture-required']);page=b.new_page(viewport={'width':1280,'height':720});errors=[];remote=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 page.set_content((root/'index.html').read_text(),timeout=90000);page.wait_for_function('!!window.studioUI')
 page.select_option('#previewBackend','gl');page.set_input_files('#file',str(root/'tests/fixtures/ycl/football_eco.yclc'));page.wait_for_function('!busy && clip?.codec==="YCLC"');assert page.evaluate('previewRenderer.report().active')=='cpu';assert page.evaluate('previewRenderer.report().reason');assert page.locator('#canvas').is_visible();assert not page.locator('#glCanvas').is_visible()
 page.click('#play');page.wait_for_function('player.report().mode==="ended"',timeout=30000);assert page.evaluate('frame===clip.videoFrames-1');print('CPU fallback YCL EOF',json.dumps(page.evaluate('previewRenderer.report()')),flush=True)
 page.click('#tab-tools');page.click('#glSelfTest');assert page.evaluate('previewRenderer.report().selfTest.ok===false');page.click('#tab-lab');page.click('#demo');page.wait_for_function('!busy && clip?.codec==="AECV1"',timeout=30000);page.select_option('#overlay','mode');assert page.evaluate('previewRenderer.report().active')=='cpu';page.click('#cancel');assert page.evaluate('lastFrame===null');assert not errors,errors;assert not remote,remote;print('Fallback selftest, overlay, reset, zero HTTP PASS',flush=True);b.close()
