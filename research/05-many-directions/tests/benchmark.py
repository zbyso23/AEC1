from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,sys,json,csv,hashlib
import numpy as np
from skimage.metrics import structural_similarity
r=Path(__file__).resolve().parents[1]; b64=lambda a:base64.b64encode(a).decode(); un=base64.b64decode
names=sys.argv[1:] or ['pan','overlay','translate','cuts','photo_pan','photo_cut','fade','repeat','multi_mosaic']
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=b.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.set_content((r/'lab.html').read_text(),wait_until='load')
 if 'multi_mosaic' in names and not (r/'sources/multi_mosaic.rgb').exists():
  res=pg.evaluate('''()=>{let w=96,h=64,n=19,seed=1234567;let rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>24},refs=Array.from({length:4},()=>Uint8Array.from({length:w*h},()=>32+Math.floor(rng()/16)*12));let src=Array.from({length:n},(_,i)=>{let out=new Uint8Array(w*h*3),a=[0,6,12,18].indexOf(i);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let j=y*w+x,k=(x>>4)+6*(y>>4),z;if(a>=0)z=refs[a][j];else{let m=(k*7+i*11)%7;z=m<4?refs[m][j]:m===4?(refs[0][j]+refs[1][j]+1)>>1:m===5?(2*refs[0][j]+refs[1][j]+refs[2][j]+2)>>2:(refs[0][j]+refs[1][j]+refs[2][j]+refs[3][j]+2)>>2}out.fill(z,j*3,j*3+3)}return out});let e=otEncode(src,w,h,32,n,1,false,30,false),s=shRepack(e.a),v=miRepack(s.a,true);return {source:Array.from(xcat(src)),baseline:Array.from(v.a)}}''')
  (r/'sources/multi_mosaic.rgb').write_bytes(bytes(res['source']));a=bytes(res['baseline']);(r/'baseline'/('multi_mosaic_16.'+('ycla' if a[3]==65 else 'ycl9'))).write_bytes(a)
 rows=[]; totals={'parity':0,'seek':0,'malformed':0}
 for name in names:
  a=next((r/'baseline').glob(name+'_16.ycl*'));src=(r/'sources'/f'{name}.rgb').read_bytes();old=a.read_bytes()
  res=pg.evaluate('''([a,s])=>{let un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),enc=a=>btoa(Array.from(a,v=>String.fromCharCode(v)).join('')),f=miParse(un(a)),src=un(s),n=f.w*f.h*3,frames=Array.from({length:f.n},(_,i)=>src.subarray(i*n,(i+1)*n)),old=miDecode(f.a),raw=f=>enc(xcat(f)),med=v=>v.sort((a,b)=>a-b)[2],time=(a,fn)=>{let ts=[];for(let j=0;j<5;j++){let t=performance.now();fn(a);ts.push(performance.now()-t)}return med(ts)},results=[],parity=0,seek=0,bad=0;let oldms=time(f.a,miDecode);for(let l of [1,2,3,4]){let e=ndEncode(frames,f.a,l,32,true),d=ndDecode(e.a),selected=e.a.length<f.a.length; if(!d.frames.every((v,i)=>u11eq(v,e.expected[i])))throw Error('parity');parity+=f.n;for(let i=0;i<f.n;i++){if(!u11eq(ndSeek(d,i).rgb,d.frames[i]))throw Error('seek');seek++}for(let k of [0,12,36,e.a.length-1,-1]){let v=k<0?e.a.slice(0,-1):e.a.slice();if(k>=0)v[k]^=1;let ok=false;try{ndDecode(v)}catch(err){ok=true}if(!ok)throw Error('corruption accepted');bad++}let row={level:l,bytes:e.a.length,selected,modes:e.modes,enc:e.enc,ms:time(e.a,ndDecode),rgb:raw(d.frames),stream:enc(e.a),metric:rpMetric(frames,d.frames)};results.push(row)}let best=results.filter(r=>r.selected).sort((a,b)=>a.bytes-b.bytes)[0];return {w:f.w,h:f.h,n:f.n,oldms,oldRGB:raw(old.frames),oldMetric:rpMetric(frames,old.frames),results,parity,seek,bad,best:best?.level??0}}''',[b64(old),b64(src)])
  def metrics(data):
   x=np.frombuffer(src,np.uint8).reshape(res['n'],res['h'],res['w'],3);y=np.frombuffer(data,np.uint8).reshape(x.shape);mse=np.mean((x.astype(float)-y)**2);return {'psnr':float(10*np.log10(65025/mse)) if mse else 99.,'ssim':float(np.mean([structural_similarity(u,v,channel_axis=2,data_range=255) for u,v in zip(x,y)]))}
  old_metric={**res['oldMetric'],**metrics(un(res.pop('oldRGB')))};summary={'scene':name,'level':0,'bytes':len(old),'selected':True,'ms':res['oldms'],**old_metric};rows.append(summary)
  for x in res['results']:
   data=un(x.pop('stream'));metric={**x.pop('metric'),**metrics(un(x.pop('rgb')))};x.update(scene=name,**metric);rows.append(x);(r/'fixtures'/f'{name}_level{x["level"]}.{ "yclb" if data[3]==66 else "ycla" if data[3]==65 else "ycl9"}').write_bytes(data)
   print(name,x['level'],x['bytes'],round(x['psnr'],3),round(x['ssim'],5),x['selected'],[m.get('stats') for m in x['modes']],flush=True)
  totals['parity']+=res['parity'];totals['seek']+=res['seek'];totals['malformed']+=res['bad'];print('baseline',name,len(old),round(old_metric['psnr'],3),round(old_metric['ssim'],5),'best',res['best'],flush=True)
  (r/'results'/('benchmark_'+('_'.join(names))+'.json')).write_text(json.dumps({'rows':rows,'totals':totals},indent=2))
 assert not errs,errs
 b.close()
