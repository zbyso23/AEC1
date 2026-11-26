from pathlib import Path
import base64, json, hashlib
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[1]
fixtures=sorted((R/'tests/fixtures/ycl').glob('*'))
rows=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page();page.set_content((R/'reference/lab.html').read_text(),timeout=60000)
 for f in fixtures:
  r=page.evaluate('''s=>{const a=Uint8Array.from(atob(s),c=>c.charCodeAt(0)),d=tgDecode(a);let n=d.w*d.h*3,out=new Uint8Array(n*d.n);d.frames.forEach((v,i)=>out.set(v,n*i));let parts=[];for(let i=0;i<out.length;i+=16384)parts.push(String.fromCharCode(...out.subarray(i,i+16384)));return btoa(parts.join(''))}''',base64.b64encode(f.read_bytes()).decode())
  rows.append({'name':f.name,'hash':hashlib.sha256(base64.b64decode(r)).hexdigest()});print(f.name,rows[-1]['hash'],flush=True)
 b.close()
(R/'docs/P04H_ORIGINAL_HASHES.json').write_text(json.dumps(rows,indent=2))
