from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(viewport={'width':1280,'height':720});errors=[];remote=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 page.set_content((root/'index.html').read_text(),timeout=60000)
 page.click('#tab-media');page.set_input_files('#mediaFile',str(root/'tests/fixtures/media/h264_aac.mp4'));
 for engine in ('AECV1','YCL'):
  page.select_option('#mediaEngine',engine)
  for mode in ('1','max'):
   if mode=='max':
    page.click('#maxEncodePreset');assert page.input_value('#computeBackend')=='hybrid';assert page.input_value('#swarmWorkers')=='max'
   else:page.select_option('#computeBackend','cpu');page.select_option('#swarmWorkers','1')
   page.click('#mediaImport');page.wait_for_function("lastMedia?.operation==='import' && !busy",timeout=180000);assert page.evaluate('lastMedia.ok'),page.evaluate('lastMedia');data=page.evaluate('async()=>Array.from(new Uint8Array(await blob.arrayBuffer()))');stats=page.evaluate('lastSwarm');print(engine,mode,len(data),json.dumps(stats),flush=True)
   if mode=='1':ref=data
   else:assert ref==data;assert stats['strategy']=='max';assert stats['peakSliceBytes']<=64*1024*1024
 assert not errors,errors;assert not remote,remote;print('PASS browser MAX import, bitwise container parity, no HTTP or page errors',flush=True);b.close()
