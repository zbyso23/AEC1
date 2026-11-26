from pathlib import Path
import json,sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(accept_downloads=True,viewport={'width':1280,'height':720});errors=[];remote=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 if '--in-memory' in sys.argv:page.set_content((root/'index.html').read_text(),timeout=60000)
 else:page.goto((root/'index.html').as_uri(),timeout=60000)
 page.set_input_files('#mediaFile',str(root/'tests/fixtures/media/h264_aac.mp4'));page.click('#mediaImport');page.wait_for_function("lastMedia?.operation==='import' && !busy",timeout=180000);assert page.evaluate('lastMedia.ok'),page.evaluate('lastMedia');assert page.evaluate('clip.videoFrames')==12
 with page.expect_download(timeout=180000) as d:page.click('#mediaExport')
 assert page.evaluate('lastMedia.ok && lastMedia.verifiedDecode');d.value.save_as(str(root/'docs/P07_LOGS/browser_roundtrip.mp4'))
 page.locator('#full').click();page.wait_for_function("document.fullscreenElement?.id==='player'",timeout=10000);page.mouse.move(640,100);page.wait_for_timeout(2500);assert not page.locator('#player').evaluate("e=>e.classList.contains('transport-visible')")
 page.mouse.move(640,710);page.wait_for_function("document.querySelector('#player').classList.contains('transport-visible')");page.mouse.move(640,100);page.wait_for_timeout(2500);assert not page.locator('#player').evaluate("e=>e.classList.contains('transport-visible')")
 page.keyboard.press('f');page.wait_for_function('!document.fullscreenElement');assert page.locator('#transport').evaluate('e=>!e.inert');assert not errors,errors;assert not remote,remote;print('Browser media + fullscreen PASS',page.evaluate('report().media.bytes'));b.close()
