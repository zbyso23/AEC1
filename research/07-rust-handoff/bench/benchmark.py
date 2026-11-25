from pathlib import Path
import sys,json,base64,subprocess
import numpy as np
from skimage.metrics import structural_similarity
from concurrent.futures import ThreadPoolExecutor
R=Path(__file__).resolve().parent
D={s:(96,64,30) for s in ['fade','pan','repeat','photo_pan','cuts','overlay','translate','photo_cut']}
D.update({s:(128,96,19) for s in ['football','crowd_mono','crowd_color','crowd']});D['multi_mosaic']=(96,64,19);D['earth_clip']=(320,180,30)
b64=lambda x:base64.b64encode(x).decode(); un=base64.b64decode

def metric(src,out,w,h,n):
 a=np.frombuffer(src,np.uint8).reshape(n,h,w,3); b=np.frombuffer(out,np.uint8).reshape(a.shape); mse=np.mean((a.astype(float)-b)**2);return {'psnr':float(10*np.log10(65025/mse)) if mse else 99.,'ssim':float(np.mean([structural_similarity(x,y,channel_axis=2,data_range=255) for x,y in zip(a,b)]))}
def ff(args,src):return subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-threads','1','-filter_threads','1',*args],input=src,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True).stdout
def mpeg(name):
 w,h,n=D[name];src=(R/'sources'/f'{name}.rgb').read_bytes();rows=[]
 for bf in [0,2]:
  for q in [1,2,3,4,6,8,12,16,24,31]:
   stream=ff(['-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h}','-r','30','-i','pipe:0','-vf','scale=out_color_matrix=bt601:out_range=tv','-c:v','mpeg1video','-pix_fmt','yuv420p','-g',str(n),'-bf',str(bf),'-q:v',str(q),'-threads','1','-f','mpeg1video','pipe:1'],src)
   out=ff(['-f','mpegvideo','-i','pipe:0','-vf','scale=in_color_matrix=bt601:in_range=tv','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],stream)
   rows.append({'scene':name,'codec':f'MPEG1 BF{bf}','q':q,'bytes':len(stream),**metric(src,out,w,h,n)})
 (R/'results'/f'mpeg_{name}.json').write_text(json.dumps(rows,indent=2));print('mpeg',name,flush=True)

def aec(names,sweep=False):
 from playwright.sync_api import sync_playwright
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=b.new_page();pg.set_default_timeout(0);errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.set_content((R/'lab.html').read_text(),wait_until='load')
  for name in names:
   w,h,n=D[name];src=(R/'sources'/f'{name}.rgb').read_bytes();rows=[]
   pg.evaluate('''([s,w,h,n])=>{let a=Uint8Array.from(atob(s),c=>c.charCodeAt(0));window.src=Array.from({length:n},(_,i)=>a.subarray(i*w*h*3,(i+1)*w*h*3))}''',[b64(src),w,h,n]);
   if sweep:
    jobs=[(q,None,0) for q in [16,64] if not (R/'results'/f'aec_{name}_q{q}.json').exists()];
    if name=='earth_clip':jobs.insert(0,(32,None,0))
   else:
    jobs=[(32,x,0) for x in (R/'fixtures').glob(name+'_16.ycl*')];jobs += [(32,x,int(x.stem.split('level')[-1])) for x in sorted((R/'fixtures').glob(name+'_level*.ycl*'))];
   for q,path,level in jobs:
    res=pg.evaluate('''([s,w,h,n,q])=>{let enc=a=>btoa(Array.from(a,x=>String.fromCharCode(x)).join('')),a,parity=null,enc_ms=null;if(s){a=Uint8Array.from(atob(s),c=>c.charCodeAt(0));}else{let t=performance.now(),e=otEncode(src,w,h,q,n,1,true,30,true),s=shRepack(e.a),v=miRepack(s.a,true);a=v.a;enc_ms=performance.now()-t;let d=ndDecode(a);if(!d.frames.every((x,i)=>u11eq(x,e.reconstructed[i])))throw Error('repack parity');parity=n;}let d=ndDecode(a);if(d.frames.length!==n)throw Error('count');let seek=0;for(let i of [...new Set([0,Math.floor(n/2),n-1])]){if(!u11eq(ndSeek(d,i).rgb,d.frames[i]))throw Error('seek');seek++}let ts=[];for(let i=0;i<6;i++){let t=performance.now();ndDecode(a);if(i)ts.push(performance.now()-t)}return {stream:enc(a),rgb:enc(xcat(d.frames)),seek,parity,enc_ms,decode_ms:ts.sort((a,b)=>a-b)[2],magic:String.fromCharCode(...a.slice(0,4))}}''',[b64(path.read_bytes()) if path else None,w,h,n,q]);
    stream=un(res.pop('stream'));out=un(res.pop('rgb'));row={'scene':name,'codec':'AEC','q':q,'level':level,'bytes':len(stream),**metric(src,out,w,h,n),**res,'file':path.name if path else f'{name}_q{q}.{res["magic"].lower()}'};rows.append(row)
    if not path:(R/'fixtures'/row['file']).write_bytes(stream);(R/'results'/f'aec_{name}_q{q}.json').write_text(json.dumps([row],indent=2))
    print(name,q,level,row['bytes'],round(row['psnr'],3),round(row['ssim'],5),flush=True)
   if not sweep:(R/'results'/f'aec_{name}_fixtures.json').write_text(json.dumps(rows,indent=2))
  assert not errs,errs;b.close()
if __name__=='__main__':
 mode=sys.argv[1];names=sys.argv[2:] or list(D)
 if mode=='mpeg':
  with ThreadPoolExecutor(max_workers=2) as e:list(e.map(mpeg,names))
 else:aec(names,mode=='sweep')
