from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,json,sys,hashlib
import numpy as np
from skimage.metrics import structural_similarity
r=Path(__file__).resolve().parent.parent
b64=lambda a:base64.b64encode(a).decode();un=base64.b64decode
rows=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=b.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.set_content((r/'lab.html').read_text(),wait_until='load');pg.set_default_timeout(0)
 for name in sys.argv[1:] or ['overlay','pan','translate','cuts','photo_pan','fade','repeat','photo_cut']:
  src=(r/'sources'/f'{name}.rgb').read_bytes(); w,h,n=96,64,30
  for bs in [16,8]:
   q=32; old=(r/'baseline'/f'{name}_q{q}.ycl6').read_bytes()
   res=pg.evaluate('''([s,w,h,n,q,old,bs])=>{let a=Uint8Array.from(atob(s),c=>c.charCodeAt(0)),src=Array.from({length:n},(_,i)=>a.slice(i*w*h*3,(i+1)*w*h*3)),e=lyEncode(src,w,h,q,n,bs===16?1:2,true,30,true,Uint8Array.from(atob(old),c=>c.charCodeAt(0)),bs),t=performance.now(),d=lyDecode(e.a),dec=performance.now()-t;if(!d.frames.every((x,i)=>u11eq(x,e.reconstructed[i])))throw Error('parity');let seeks=0;for(let i=0;i<n;i+=3){if(!u11eq(lySeek(d,i).rgb,d.frames[i]))throw Error('seek');seeks++}let enc=a=>btoa(Array.from(a,v=>String.fromCharCode(v)).join('')),raw=f=>btoa(f.map(x=>Array.from(x,v=>String.fromCharCode(v)).join('')).join(''));return {stream:enc(e.a),oldStream:enc(e.old),rgb:raw(d.frames),oldRGB:raw(e.oldFrames),modes:e.modes,tele:e.tele,enc:e.enc,dec,old:rpMetric(src,e.oldFrames),new:rpMetric(src,d.frames),parity:n,seeks}}''',[b64(src),w,h,n,q,b64(old),bs]);
   def metric(data):
    a=np.frombuffer(src,np.uint8).reshape(n,h,w,3);b=np.frombuffer(data,np.uint8).reshape(a.shape);mse=np.mean((a.astype(float)-b)**2);return {'psnr':float(10*np.log10(65025/mse)) if mse else 99.,'ssim':float(np.mean([structural_similarity(x,y,channel_axis=2,data_range=255) for x,y in zip(a,b)]))}
   stream=un(res.pop('stream'));old=un(res.pop('oldStream'));res['old'].update(metric(un(res.pop('oldRGB'))));res['new'].update(metric(un(res.pop('rgb'))));res['old']['bytes']=len(old);res['new']['bytes']=len(stream);res.update(scene=name,q=q,bs=bs,sha256=hashlib.sha256(src).hexdigest());rows.append(res);(r/'fixtures'/f'{name}_{bs}.ycl7').write_bytes(stream);(r/'results/results.json').write_text(json.dumps(rows,indent=2));print(name,bs,len(old),len(stream),res['old']['psnr'],res['new']['psnr'],res['modes'],flush=True)
 assert not errs,errs
 b.close()
