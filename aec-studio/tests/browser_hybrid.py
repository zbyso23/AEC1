from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(viewport={'width':1280,'height':720});errors=[];remote=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 if '--file' in sys.argv:page.goto((root/'index.html').as_uri(),timeout=20000);assert page.evaluate('location.protocol')=='file:'
 else:page.set_content((root/'index.html').read_text(),timeout=60000)
 print('Protocol',page.evaluate('location.protocol'),'secure',page.evaluate('isSecureContext'),'isolated',page.evaluate('crossOriginIsolated'),flush=True)
 page.click('#tab-tools');page.click('#hybridApply');assert page.evaluate('hybridAuto.encode("AECV1",10000)')=='cpu'
 page.click('#hybridCalibrate');page.wait_for_function('!busy && ["complete","partial","error"].includes(hybridAuto.report().state)',timeout=180000)
 r=page.evaluate('hybridAuto.report()');print('CALIBRATION',json.dumps(r),flush=True);assert r['state'] in ('complete','partial'),r;assert any(x['backend']=='wasm' and x['exact'] for x in r['encode']),r;assert any(x['backend']=='wasm' and x['exact'] for x in r['decode']),r;assert len(r['workers'])>=2,r
 page.click('#hybridApply');page.click('#tab-media');page.select_option('#mediaEngine','AECV1');page.set_input_files('#mediaFile',str(root/'tests/fixtures/media/h264_aac.mp4'))
 page.click('#mediaImport');page.wait_for_function('lastMedia?.operation==="import" && !busy',timeout=180000);assert page.evaluate('lastMedia.ok'),page.evaluate('lastMedia');result=page.evaluate('async()=>Array.from(new Uint8Array(await blob.arrayBuffer()))');print('AUTO bytes',len(result),page.evaluate('hybridAuto.report().decisions'),flush=True)
 page.select_option('#computeBackend','cpu');page.select_option('#swarmWorkers','1');page.click('#mediaImport');page.wait_for_function('lastMedia?.operation==="import" && !busy',timeout=180000);assert page.evaluate('lastMedia.ok');assert result==page.evaluate('async()=>Array.from(new Uint8Array(await blob.arrayBuffer()))')
 page.set_input_files('#file',str(root/'tests/fixtures/ycl/football_eco.yclc'));page.wait_for_function('!busy && clip?.codec?.startsWith("YCL")',timeout=30000);page.click('#play');page.wait_for_function('player.report().mode==="ended"',timeout=30000)
 print('PLAYER',page.evaluate('player.report()'),flush=True);print('DECISIONS',page.evaluate('hybridAuto.report().decisions'),flush=True);assert not errors,errors;assert not remote,remote;print('PASS calibration, AUTO import exact vs CPU, YCL playback, no HTTP requests or page errors',flush=True);b.close()
