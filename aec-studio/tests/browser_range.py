from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(viewport={'width':1280,'height':720});errors=[];remote=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 if '--in-memory' in sys.argv:page.set_content((root/'index.html').read_text(),timeout=90000)
 else:page.goto((root/'index.html').as_uri(),timeout=90000)
 page.set_input_files('#mediaFile',str(root/'tests/fixtures/media/range_long.mp4'));page.click('#selectRange');page.wait_for_function('!!clipRanges.report().sourceWaveform',timeout=90000);assert page.evaluate('clipRanges.report().duration')>=33
 box=page.locator('#sourceWave').bounding_box();x,y,w=box['x'],box['y']+box['height']/2,box['width'];page.mouse.move(x+w*.25,y);page.mouse.down();page.mouse.move(x+w*.30,y,steps=7);page.mouse.up();assert page.evaluate('clipRanges.selection().end>clipRanges.selection().start');print('PASS actual pointer selection',page.evaluate('clipRanges.selection()'),flush=True)
 page.fill('#rangeIn','31.25');page.fill('#rangeOut','32.25');assert page.locator('#mediaImport').inner_text()=='Encode selected range → AEC';page.screenshot(path=str(root/'docs/P10B_LOGS/source_range.png'));page.click('#mediaImport');page.wait_for_function("lastMedia?.operation==='import' && !busy",timeout=180000);assert page.evaluate('lastMedia.ok'),page.evaluate('lastMedia');assert page.evaluate('clip.videoFrames===24 && clip.audioSamples===48000');page.wait_for_function('!!clipRanges.report().aecWaveform',timeout=90000);assert page.evaluate('clipRanges.report().aecWaveform.channels===1');page.screenshot(path=str(root/'docs/P10B_LOGS/aec_range.png'));page.click('#aecWave',position={'x':100,'y':20});page.wait_for_function('player.report().seekCount>0');assert not errors,errors;assert not remote,remote;print('PASS selected import, decoded waveform, waveform seek, offline',flush=True);b.close()
