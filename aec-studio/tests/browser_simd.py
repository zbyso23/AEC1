from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(viewport={'width':1280,'height':720});errors=[];remote=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 if '--file' in sys.argv:page.goto((root/'index.html').as_uri(),timeout=20000);assert page.evaluate('location.protocol')=='file:'
 else:page.set_content((root/'index.html').read_text(),timeout=60000)
 print('Protocol',page.evaluate('location.protocol'),'secure',page.evaluate('isSecureContext'),'isolated',page.evaluate('crossOriginIsolated'),flush=True)
 page.click('#tab-tools');page.click('#simdSelfTest');page.wait_for_function('window.simdReport()?.selfTest!==null',timeout=90000);report=page.evaluate('window.simdReport().selfTest');print('SIMD selftest',json.dumps(report),flush=True);assert report['ok'],report;assert report['sadCalls']>0 and report['inverseCalls']>0
 page.click('#tab-media');page.select_option('#mediaEngine','AECV1');page.set_input_files('#mediaFile',str(root/'tests/fixtures/media/h264_aac.mp4'))
 def encode(backend,workers):
  page.select_option('#computeBackend',backend);page.select_option('#swarmWorkers',workers);page.click('#mediaImport');page.wait_for_function('lastMedia?.operation==="import" && !busy',timeout=180000);assert page.evaluate('lastMedia.ok'),page.evaluate('lastMedia');return page.evaluate('async()=>({bytes:Array.from(new Uint8Array(await blob.arrayBuffer())),simd:lastEncode.simd})')
 ref=encode('cpu','1');print('CPU baseline bytes',len(ref['bytes']),flush=True)
 for workers in ['1','2']:
  result=encode('wasm',workers);assert result['bytes']==ref['bytes'];assert result['simd'] and result['simd'][0]['active']=='wasm-simd';print('Exact AEC bytes',workers,'workers',json.dumps(result['simd']),flush=True)
 page.click('#play');page.wait_for_function('player.report().mode==="ended"',timeout=30000)
 page.set_input_files('#file',str(root/'tests/fixtures/ycl/football_eco.yclc'));page.wait_for_function('!busy && clip?.codec?.startsWith("YCL")',timeout=30000);page.select_option('#simdDecode','wasm');page.click('#next');page.wait_for_function('!busy && lastFrame?.video?.simd?.active==="wasm-simd"',timeout=30000);print('YCL decode report',page.evaluate('lastFrame.video.simd'),flush=True);page.click('#play');page.wait_for_function('player.report().mode==="ended"',timeout=30000)
 assert not errors,errors;assert not remote,remote;print('PASS actual SIMD, serial & SWARM import, AEC and YCL playback; no page errors or HTTP requests',flush=True);b.close()
