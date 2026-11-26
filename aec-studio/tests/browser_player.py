from pathlib import Path
import sys,json,time
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required']);page=b.new_page(viewport={'width':1280,'height':720});errors=[];remote=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 if '--in-memory' in sys.argv: page.set_content((root/'index.html').read_text(),timeout=90000)
 else: page.goto((root/'index.html').as_uri(),timeout=90000)
 def wait(expr,timeout=30000):page.wait_for_function(expr,timeout=timeout)
 def snap():return page.evaluate('player.report()')
 page.click('#tab-samples');page.select_option('#sample','sync');page.select_option('#song','arcade');page.click('#sampleGenerate');wait('!busy && clip?.videoFrames===72',90000)
 page.click('#play');wait("player.report().mode==='playing'");wait('frame>=12');page.click('#play');wait("player.report().mode==='paused'");f=page.evaluate('frame');page.wait_for_timeout(300);assert page.evaluate('frame')==f;assert snap()['audioNodes']==0
 page.click('#next');wait(f'frame==={f+1}');page.click('#prev');wait(f'frame==={f}');page.evaluate("player.seekTo(2.25,false)");wait('frame===54 && player.report().position===2.25');page.click('#play');wait("player.report().mode==='playing'");assert snap()['clock']=='AudioContext';page.click('#mute');assert page.locator('#mute').get_attribute('aria-pressed')=='true';page.locator('#volume').evaluate("e=>{e.value=.3;e.dispatchEvent(new Event('input'))}");page.click('#mute');wait("player.report().mode==='ended'");assert page.evaluate('frame')==71;assert snap()['audioNodes']==0;print('AV play pause seek mute EOF',json.dumps(snap()))
 page.click('#play');wait("player.report().mode==='playing'");page.evaluate("player.seekTo(1.25,true);player.seekTo(2.5,true);player.seekTo(.5,true)");wait("player.report().mode==='playing' && frame>=12 && frame<40");page.click('#stop');wait('frame===0 && player.report().mode==="paused"');assert snap()['audioNodes']==0
 # Real pointer drag, not synthetic change. Drag while playing and ensure final thumb seek resumes.
 page.click('#play');wait("player.report().mode==='playing'");box=page.locator('#timeline').bounding_box();x=box['x'];y=box['y']+box['height']/2;w=box['width'];page.mouse.move(x+w*.12,y);page.mouse.down();page.mouse.move(x+w*.70,y,steps=8);page.mouse.up();wait("player.report().mode==='playing' && player.report().position>1.8");assert snap()['position']<3;page.click('#stop');wait('frame===0 && player.report().mode==="paused"');page.locator('#timeline').focus();page.keyboard.press('End');wait('frame===71');page.keyboard.press('ArrowLeft');wait('frame===70');page.keyboard.press('Home');wait('frame===0');print('Pointer scrub and keyboard PASS')
 page.click('#full');wait("document.fullscreenElement?.id==='player'");page.mouse.move(640,100);page.wait_for_timeout(2500);assert not page.locator('#player').evaluate("e=>e.classList.contains('transport-visible')");page.mouse.move(640,710);wait("document.querySelector('#player').classList.contains('transport-visible')");page.keyboard.press('f');wait('!document.fullscreenElement');print('Rapid seek stop fullscreen PASS')
 page.select_option('#sample','quick');page.click('#sampleGenerate');wait('!busy && clip?.videoFrames===12');page.click('#play');wait("player.report().mode==='ended'");assert page.evaluate('frame')==11;print('Silent EOF',json.dumps(snap()))
 page.set_input_files('#file',str(root/'tests/fixtures/ycl/football_eco.yclc'));wait('!busy && clip?.codec==="YCLC"');page.click('#play');wait("player.report().mode==='ended'",60000);assert page.evaluate('frame===clip.videoFrames-1');print('Raw YCL EOF',json.dumps(snap()))
 assert not errors,errors;assert not remote,remote;print('Browser player PASS (zero HTTP)');b.close()
