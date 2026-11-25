from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,json
r=Path(__file__).resolve().parents[1]; b64=lambda a:base64.b64encode(a).decode()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=b.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.set_content((r/'lab.html').read_text(),wait_until='load')
 a=(r/'baseline/multi_mosaic_16.ycl9').read_bytes();src=(r/'sources/multi_mosaic.rgb').read_bytes()
 v=pg.evaluate('''([a,s])=>{let un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),f=miParse(un(a)),src=un(s),n=f.w*f.h*3,frames=Array.from({length:f.n},(_,i)=>src.subarray(i*n,(i+1)*n)),out={};for(let profile of ['eco','balanced','high']){let e=ndAuto(frames,f.a,profile,32),d=ndDecode(e.a);if(!d.frames.every((v,i)=>u11eq(v,e.expected[i])))throw Error('profile parity');out[profile]={bytes:e.a.length,level:e.level,attempts:e.attempts,parity:f.n};}return out}''',[b64(a),b64(src)]);assert not errs,errs;(r/'results/profiles.json').write_text(json.dumps(v,indent=2));print(v);b.close()
