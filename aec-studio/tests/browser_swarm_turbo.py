from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(viewport={'width':1280,'height':720});errors=[];remote=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 # Synthetic secure origin with locally intercepted response; no network transmission.
 if '--secure-local' in sys.argv:
  page.route('https://aec-test.invalid/**',lambda r:r.fulfill(status=200,content_type='text/html',body=(root/'index.html').read_text()) if r.request.is_navigation_request() else r.abort());page.goto('https://aec-test.invalid/',timeout=90000)
 else:page.set_content((root/'index.html').read_text(),timeout=90000)
 page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 page.set_input_files('#mediaFile',str(root/'tests/fixtures/media/h264_aac.mp4'));page.select_option('#swarmWorkers','4');page.select_option('#mediaImportBackend','auto');page.click('#mediaImport');page.wait_for_function("lastMedia?.operation==='import' && !busy",timeout=180000);assert page.evaluate('lastMedia.ok'),page.evaluate('lastMedia');s=page.evaluate('lastSwarm');assert s['state']=='done' and s['peakActive']>=2,s;print('PASS browser swarm',s,'import',page.evaluate('lastMedia.backend'),page.evaluate('lastMedia.fallback'),flush=True)
 page.select_option('#mediaBackend','auto');page.click('#mediaExport');page.wait_for_function("lastMedia?.operation==='export' && !busy",timeout=180000);m=page.evaluate('lastMedia');assert m['ok'],m;assert m['verifiedDecode'];print('PASS actual AUTO export backend:',m['backend'],'fallback:',m['fallback'],'turbo:',m['turbo'],flush=True)
 if m['backend']=='ffmpeg':
  page.select_option('#mediaBackend','webcodecs');page.click('#mediaExport');page.wait_for_function("!busy && lastMedia?.operation==='export' && !lastMedia.ok",timeout=180000);print('PASS explicit WebCodecs rejects unsupported backend:',page.evaluate('lastMedia.message'),flush=True)
 assert not errors,errors;assert not remote,remote;print('PASS zero external HTTP requests, no page errors',flush=True);b.close()
