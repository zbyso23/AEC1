from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page(accept_downloads=True); errors=[]; remote=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.on('request',lambda r: remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
 html=Path(__file__).resolve().parents[1]/'index.html'
 if '--in-memory' in sys.argv: page.set_content(html.read_text(),timeout=60000)
 else: page.goto(html.as_uri(),timeout=60000)
 page.click('#tab-lab');page.click('#demo');page.wait_for_function("document.querySelector('#position').textContent.includes('Frame 1/30')")
 page.click('#next');page.wait_for_function("document.querySelector('#position').textContent.includes('Frame 2/30')")
 import json
 v=json.loads(page.locator('#videoInfo').inner_text());assert v['cacheHit'] and v['decodedFrames']==1 and v['inspection']['counts'];page.select_option('#overlay','mode');page.select_option('#overlay','mv');page.select_option('#overlay','residual');page.select_option('#overlay','none')
 page.click('#prev');page.wait_for_function("document.querySelector('#position').textContent.includes('Frame 1/30')");v=json.loads(page.locator('#videoInfo').inner_text());assert not v['cacheHit'] and v['decodedFrames']==1
 page.locator('#timeline').evaluate("e=>{e.value=29;e.dispatchEvent(new Event('change'))}");page.wait_for_function("document.querySelector('#position').textContent.includes('Frame 30/30')")
 with page.expect_download() as d: page.click('#save')
 f=Path(d.value.path());page.set_input_files('#file',str(f));page.wait_for_function("document.querySelector('#position').textContent.includes('Frame 1/30')")
 page.click('#tab-tools');page.click('#probe');page.wait_for_function("document.querySelector('#diag').textContent.includes('protocol')");print(page.locator('#diag').inner_text())
 page.click('#tab-debug');page.click('#refreshDebug');report=page.locator('#debug').inner_text();import json
 report=json.loads(report);assert report['probe']['tests']['transferableWorker']['ok'];assert report['probe']['tests']['wasmSIMD']['ok'];assert report['pool']['reused']>0;assert report['worker']['completed']>=5
 with page.expect_download() as debug: page.click('#exportDebug')
 assert json.loads(Path(debug.value.path()).read_text())['build']=='P09'
 page.click('#cancel');page.click('#tab-lab');page.click('#demo');page.wait_for_function("document.querySelector('#position').textContent.includes('Frame 1/30')")
 # Compare cached forward/backward/random seek with fresh decode of the exact same clip.
 result=page.evaluate('''async()=>{const b=blob;const golden=[];for(const i of [0,1,2,7,9,10,19,20,29]){await rpc('open',{blob:b});const r=await rpc('frame',{frame:i,trace:false});golden[i]=new Uint8Array(r.buffer);}await rpc('open',{blob:b});let hits=0,decoded=0;for(const i of [0,1,2,7,9,9,10,19,20,29,2,7,0,1]){const r=await rpc('frame',{frame:i,trace:true}),a=new Uint8Array(r.buffer),g=golden[i];if(a.length!==g.length||a.some((v,j)=>v!==g[j]))throw Error('seek parity '+i);hits+=+r.video.cacheHit;decoded+=r.video.decodedFrames;}return {hits,decoded};}''');assert result['hits']>=7;print('Random seek parity PASS',result)
 page.click('#tab-lab');page.select_option('#resolution','640');page.select_option('#scene','crowd');page.click('#tab-lab');page.click('#demo');page.wait_for_function("document.querySelector('#status').textContent==='Idle' && document.querySelector('#position').textContent.includes('Frame 1/30')",timeout=45000)
 report=page.evaluate('report()');assert report['encode']['w']==640 and report['encode']['kind']=='crowd';print('360p crowd browser encode ms',report['encode']['ms'])
 page.click('#tab-tools');page.click('#ffmpeg');page.wait_for_function("document.querySelector('#status').textContent.startsWith('FFmpeg test')",timeout=90000);print(page.locator('#status').inner_text(),page.locator('#log').inner_text()[:500]);assert page.locator('#status').inner_text()=='FFmpeg test passed'
 assert not errors,errors;assert not remote,remote;print('Browser smoke PASS: generate, seek, save, reopen, FFmpeg, no HTTP requests')
 b.close()
