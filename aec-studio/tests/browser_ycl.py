from pathlib import Path
import json,sys
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(accept_downloads=True);errs=[];remote=[]
 page.on('pageerror',lambda e:errs.append(str(e)));page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 if '--in-memory' in sys.argv:page.set_content((R/'index.html').read_text(),timeout=60000)
 else:page.goto((R/'index.html').as_uri(),timeout=60000)
 for name in ['fade_eco.yclc','multi_mosaic_level4.yclb','cuts_16.ycla','football_16.ycl9','forced_temporal.yclc']:
  page.set_input_files('#file',str(R/'tests/fixtures/ycl'/name));page.wait_for_function("document.querySelector('#status').textContent==='Idle' && document.querySelector('#position').textContent.startsWith('Frame 1/')")
  h=page.evaluate('clip'); assert h['codec']==name[-4:].upper(),(name,h)
  page.locator('#timeline').evaluate("e=>{e.value=e.max;e.dispatchEvent(new Event('change'))}");page.wait_for_function(f"document.querySelector('#position').textContent.includes('Frame {h['videoFrames']}/{h['videoFrames']}')")
  v=page.evaluate('lastFrame.video');assert v['codec']==h['codec'];print('open/seek',name,v['gopMode'],flush=True)
 page.click('#tab-lab');page.click('#yclWrap');page.wait_for_function("clip?.codec==='YCL segment / AEC1.1' && document.querySelector('#status').textContent==='Idle'");assert page.evaluate('lastFrame.layout')=='rgb24'
 with page.expect_download() as dl:page.click('#save')
 saved=Path(dl.value.path());assert saved.read_bytes()[:4]==b'AEC1';page.set_input_files('#file',str(saved));page.wait_for_function("clip?.codec==='YCL segment / AEC1.1' && document.querySelector('#status').textContent==='Idle'")
 page.fill('#yclW','48');page.fill('#yclH','32');page.fill('#yclN','5');page.fill('#yclG','3');page.click('#yclEncode');page.wait_for_function("document.querySelector('#status').textContent==='Idle' && lastEncode?.codec?.startsWith('YCL')",timeout=90000)
 r=page.evaluate('report()');assert len(r['encode']['stages'])==4;print('synthetic encode',r['encode']['stages'][-1]['magic'],flush=True)
 page.click('#demo');page.wait_for_function("clip?.codec==='AECV1' && document.querySelector('#status').textContent==='Idle'");assert page.evaluate('lastFrame.video.inspection.counts')
 assert not errs,errs;assert not remote,remote;print('browser YCL and AECV1 integration PASS',flush=True);b.close()
