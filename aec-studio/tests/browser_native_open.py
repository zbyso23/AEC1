from pathlib import Path
from playwright.sync_api import sync_playwright
import sys, json, base64, tempfile
root=Path(__file__).resolve().parents[1]
fixture=root/'tests/fixtures/player/audio_tail.aec'
with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(viewport={'width':1280,'height':720},accept_downloads=True);errors=[];remote=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 if '--in-memory' in sys.argv:page.set_content((root/'index.html').read_text(),timeout=90000)
 else:page.goto((root/'index.html').as_uri(),timeout=90000)
 def wait(s, timeout=30000):page.wait_for_function(s,timeout=timeout)
 def opened():wait('!busy && clip?.hasVideo && clip?.hasAudio');assert page.locator('#player').is_visible() and not page.locator('#sourcePanel').is_visible();assert not page.locator('#play').is_disabled();assert not page.locator('#openError').is_visible()
 page.set_input_files('#file',str(fixture));opened();print('PASS actual AEC file picker',flush=True)
 page.locator('#file').focus();page.keyboard.press('f');wait("document.fullscreenElement?.id==='player'");page.click('#play');wait("player.report().mode==='playing'");wait('player.report().position>.08');page.mouse.move(640,100);page.wait_for_timeout(2500);assert not page.locator('#player').evaluate("e=>e.classList.contains('transport-visible')");page.mouse.move(640,710);wait("$('player').classList.contains('transport-visible')");page.keyboard.press('f');wait('!document.fullscreenElement');print('PASS F after file picker, fullscreen play and transport',flush=True)
 # Save an actual loaded file to disk, reopen same filename and compare bytes.
 with page.expect_download() as dl:page.click('#save')
 dest=Path(tmp)/dl.value.suggested_filename;dl.value.save_as(dest);assert dest.suffix=='.aec' and dest.read_bytes()==fixture.read_bytes()
 page.set_input_files('#file',str(dest));opened();page.set_input_files('#file',str(dest));opened();print('PASS saved file reopen and same file reselect',flush=True)
 # AEC via media input, from source preview and drag/drop.
 page.set_input_files('#mediaFile',str(root/'tests/fixtures/media/h264_aac.mp4'));wait("studioUI.sourceActive()");page.set_input_files('#mediaFile',str(dest));opened();print('PASS AEC through media picker',flush=True)
 page.set_input_files('#mediaFile',str(root/'tests/fixtures/media/h264_aac.mp4'));wait('studioUI.sourceActive()');data=base64.b64encode(fixture.read_bytes()).decode();page.evaluate("""s=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],'test.aec'));$('sourceVideo').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));}""",data);opened();print('PASS drop onto active source preview',flush=True)
 # Open button in fullscreen must offer real file chooser (not synthetic direct RPC).
 page.click('#full');wait("document.fullscreenElement?.id==='player'");page.mouse.move(640,710)
 with page.expect_file_chooser() as chooser:page.click('#openNative')
 chooser.value.set_files(str(dest));opened();print('PASS fullscreen Open AEC picker',flush=True)
 if page.evaluate('!!document.fullscreenElement'):page.keyboard.press('f');wait('!document.fullscreenElement')
 # Invalid file must show a visible error, clear stale media, then recover.
 page.set_input_files('#file',{'name':'bad.aec','mimeType':'application/octet-stream','buffer':b'bad'});wait("!busy && !clip && !$('openError').hidden");assert 'bad.aec' in page.locator('#openError').inner_text();assert page.locator('#play').is_disabled();page.set_input_files('#file',str(dest));opened();print('PASS visible invalid-file error and recovery',flush=True)
 page.click('#play');wait("player.report().mode==='playing'");assert page.evaluate('player.report().clock')=='AudioContext';assert not errors,errors;assert not remote,remote;print('PASS native audio playback, zero HTTP, zero page errors',flush=True);page.screenshot(path=str(root/'docs/P11C_LOGS/native_open.png'));b.close()
