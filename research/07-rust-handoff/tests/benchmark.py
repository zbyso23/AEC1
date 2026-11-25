from pathlib import Path
import sys,json,base64,time
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[1]; B=Path(sys.argv[1]) if len(sys.argv)>1 else R/'inputs'
names=sys.argv[2:] or ['fade','pan','repeat','photo_pan','cuts','overlay','translate','photo_cut','football','crowd_mono','crowd_color','multi_mosaic','earth_clip']
enc=lambda b:base64.b64encode(b).decode()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=b.new_page();pg.set_default_timeout(0);errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.set_content((R/'lab.html').read_text(),wait_until='load')
 for name in names:
  path=next((B/'fixtures').glob(name+'_16.ycl*'),None)
  if name=='earth_clip':path=B/'fixtures/earth_repack_q32.ycl9'
  if not path:continue
  src=(B/'sources'/f'{name}.rgb').read_bytes()
  for profile in ['eco','balanced']:
   if name=='earth_clip' and profile=='balanced':continue
   t=time.monotonic()
   x=pg.evaluate('''([a,s,profile])=>{let un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),v=un(a),f=ndParse(v),src=un(s),n=f.w*f.h*3,frames=Array.from({length:f.n},(_,i)=>src.subarray(i*n,(i+1)*n)),e=tgEncode(v,frames,profile),d=tgDecode(e.a),old=ndDecode(v);if(!d.frames.every((v,i)=>u11eq(v,e.expected[i])))throw Error('parity');let seek=0;for(let i of [...new Set([0,Math.floor(f.n/2),f.n-1])]){if(!u11eq(tgSeek(d,i).rgb,d.frames[i]))throw Error('seek');seek++}function bench(fn){let t=[];for(let i=0;i<6;i++){let a=performance.now();fn();if(i)t.push(performance.now()-a)}return t.sort((a,b)=>a-b)[2]}return {old:v.length,bytes:e.a.length,profile,stats:e.stats,fallback:!!e.fallback,trialBytes:e.trialBytes??null,enc:e.enc,metric:rpMetric(frames,d.frames),oldMetric:rpMetric(frames,old.frames),parity:f.n,exactOld:d.frames.filter((v,i)=>u11eq(v,old.frames[i])).length,seek,oldms:bench(()=>ndDecode(v)),newms:bench(()=>tgDecode(e.a)),stream:btoa(Array.from(e.a,x=>String.fromCharCode(x)).join(''))}}''',[enc(path.read_bytes()),enc(src),profile]);
   stream=base64.b64decode(x.pop('stream'));x['scene']=name;x['magic']=stream[:4].decode();(R/'results'/f'{name}_{profile}.json').write_text(json.dumps(x,indent=2));(R/'fixtures'/f'{name}_{profile}.{x["magic"].lower()}').write_bytes(stream);print(name,profile,x['old'],x['bytes'],x['magic'],round(time.monotonic()-t,2),flush=True)
 assert not errs,errs;b.close()
