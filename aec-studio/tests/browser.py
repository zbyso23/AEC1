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
 page.click('#demo');page.wait_for_function("document.querySelector('#position').textContent.includes('Frame 1/30')")
 page.click('#next');page.wait_for_function("document.querySelector('#position').textContent.includes('Frame 2/30')")
 page.locator('#timeline').evaluate("e=>{e.value=29;e.dispatchEvent(new Event('change'))}");page.wait_for_function("document.querySelector('#position').textContent.includes('Frame 30/30')")
 with page.expect_download() as d: page.click('#save')
 f=Path(d.value.path());page.set_input_files('#file',str(f));page.wait_for_function("document.querySelector('#position').textContent.includes('Frame 1/30')")
 page.click('#probe');page.wait_for_function("document.querySelector('#diag').textContent.includes('protocol')");print(page.locator('#diag').inner_text())
 page.click('#refreshDebug');report=page.locator('#debug').inner_text();import json
 report=json.loads(report);assert report['probe']['tests']['transferableWorker']['ok'];assert report['probe']['tests']['wasmSIMD']['ok'];assert report['pool']['reused']>0;assert report['worker']['completed']>=5
 with page.expect_download() as debug: page.click('#exportDebug')
 assert json.loads(Path(debug.value.path()).read_text())['build']=='P02-P03'
 page.click('#cancel');page.click('#demo');page.wait_for_function("document.querySelector('#position').textContent.includes('Frame 1/30')")
 page.click('#ffmpeg');page.wait_for_function("document.querySelector('#status').textContent.startsWith('FFmpeg test')",timeout=90000);print(page.locator('#status').inner_text(),page.locator('#log').inner_text()[:500]);assert page.locator('#status').inner_text()=='FFmpeg test passed'
 assert not errors,errors;assert not remote,remote;print('Browser smoke PASS: generate, seek, save, reopen, FFmpeg, no HTTP requests')
 b.close()
