from pathlib import Path
import json,sys
from playwright.sync_api import sync_playwright
html=Path(__file__).resolve().parents[1]/'index.html'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=b.new_page();errors=[];remote=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('http:','https:')) else None)
    if '--in-memory' in sys.argv:page.set_content(html.read_text(),timeout=60000)
    else:page.goto(html.as_uri(),timeout=60000)
    page.click('#tab-samples');page.click('#sampleGenerate');page.wait_for_function("document.querySelector('#status').textContent==='Idle' && document.querySelector('#position').textContent.includes('Frame 1/72')",timeout=60000)
    page.click('#tab-tools')
    for id,level in [('verifyStructure','structure'),('verifyDecode','decode')]:
        page.click('#'+id);page.wait_for_function("document.querySelector('#fortressInfo').textContent.includes('\"ok\": true')",timeout=60000)
        r=json.loads(page.locator('#fortressInfo').inner_text());assert r['level']==level and r['videoChunks']==3 and r['audioChunks']==3,r
        if level=='decode':assert r['framesDecoded']==72 and r['samplesDecoded']==144000,r
        print(level,r,flush=True)
    page.click('#tab-debug');page.click('#refreshDebug');r=json.loads(page.locator('#debug').inner_text());assert r['build']=='P09' and r['fortress']['ok'];assert not errors,errors;assert not remote,remote
    print('Fortress browser PASS',flush=True);b.close()
