from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,json
r=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=b.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.set_content((r/'lab.html').read_text(),wait_until='load');pg.set_default_timeout(0)
 res=pg.evaluate('''()=>{let w=96,h=64,n=24,seed=12345,a=Uint8Array.from({length:w*h},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return 48+(seed>>>25)}),src=Array.from({length:n},(_,i)=>{let out=new Uint8Array(w*h*3);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let xx=Math.max(0,Math.min(w-1,x+(y<h/2?i:-i))),v=a[y*w+xx];out.fill(v,(y*w+x)*3,(y*w+x)*3+3)}return out}),old=prEncode(src,w,h,32,24,1,false,30,false),rows=[];for(let bs of [16,8]){let e=lyEncode(src,w,h,32,24,bs===16?1:2,false,30,false,old.a,bs),d=lyDecode(e.a);if(!d.frames.every((x,i)=>u11eq(x,e.reconstructed[i])))throw Error('parity');for(let i=0;i<n;i++)if(!u11eq(lySeek(d,i).rgb,d.frames[i]))throw Error('seek');let enc=a=>btoa(Array.from(a,v=>String.fromCharCode(v)).join(''));rows.push({bs,old:old.a.length,bytes:e.a.length,modes:e.modes,tele:e.tele,oldMetric:rpMetric(src,e.oldFrames),metric:rpMetric(src,d.frames),stream:enc(e.a),oldStream:enc(old.a),parity:n,seeks:n})}return rows}''')
 for x in res:
  (r/'fixtures'/f"opposed_{x['bs']}.ycl7").write_bytes(base64.b64decode(x.pop('stream')));(r/'fixtures'/'opposed_baseline.ycl6').write_bytes(base64.b64decode(x.pop('oldStream')))
 (r/'results/targeted.json').write_text(json.dumps(res,indent=2));print(json.dumps(res,indent=2));assert not errs,errs;b.close()
