from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,sys,json
r=Path(__file__).resolve().parents[1]; b64=lambda a:base64.b64encode(a).decode()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=b.new_page();pg.on('pageerror',lambda e: print('ERR',e,flush=True));pg.set_content((r/'lab.html').read_text(),wait_until='load')
 name=sys.argv[1] if len(sys.argv)>1 else 'pan'; level=int(sys.argv[2]) if len(sys.argv)>2 else 2
 a=next((r/'baseline').glob(name+'_16.ycl*'));src=(r/'sources'/f'{name}.rgb').read_bytes()
 x=pg.evaluate('''([a,s,level])=>{let un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),f=miParse(un(a)),src=un(s),n=f.w*f.h*3,frames=Array.from({length:f.n},(_,i)=>src.subarray(i*n,(i+1)*n)),e=ndEncode(frames,f.a,level,16,true),d=ndDecode(e.a);if(!d.frames.every((v,i)=>u11eq(v,e.expected[i])))throw Error('parity');return {old:f.a.length,bytes:e.a.length,modes:e.modes,enc:e.enc,metric:rpMetric(frames,d.frames),oldMetric:rpMetric(frames,miDecode(f.a).frames)}}''',[b64(a.read_bytes()),b64(src),level]);print(json.dumps(x,indent=2),flush=True);b.close()
