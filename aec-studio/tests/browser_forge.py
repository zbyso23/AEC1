from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(viewport={'width':1280,'height':720});errors=[];remote=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 if '--file' in sys.argv:page.goto((root/'index.html').as_uri(),timeout=90000)
 else:page.set_content((root/'index.html').read_text(),timeout=90000)
 page.click('#tab-tools');page.click('#forgeSelfTest');page.wait_for_function('window.forgeReport()?.selfTest!==null',timeout=90000);report=page.evaluate('window.forgeReport().selfTest');print('Forge selftest',json.dumps(report),flush=True)
 if report['ok']:assert all(x['exact'] for x in report['encoder']) and len(report['cases'])==4
 page.click('#tab-media');page.select_option('#mediaEngine','AECV1');page.set_input_files('#mediaFile',str(root/'tests/fixtures/media/h264_aac.mp4'))
 def encode(backend,workers):
  page.select_option('#computeBackend',backend);page.select_option('#swarmWorkers',workers);page.click('#mediaImport');page.wait_for_function('lastMedia?.operation==="import" && !busy',timeout=180000);assert page.evaluate('lastMedia.ok'),page.evaluate('lastMedia');return page.evaluate('async()=>({bytes:Array.from(new Uint8Array(await blob.arrayBuffer())),forge:lastEncode.forge})')
 ref=encode('cpu','1');print('CPU baseline bytes',len(ref['bytes']),flush=True)
 for workers in ['1','2']:
  result=encode('webgpu',workers);assert result['bytes']==ref['bytes'];assert result['forge'] and result['forge'][0]['requested']=='webgpu';print('Exact AEC bytes',workers,'workers',json.dumps(result['forge']),flush=True)
 page.click('#play');page.wait_for_function('player.report().mode==="ended"',timeout=30000);assert not errors,errors;assert not remote,remote;print('PASS player, no page errors or HTTP requests',flush=True);b.close()
