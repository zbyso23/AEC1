from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,json
r=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=b.new_page();pg.set_content((r/'lab.html').read_text(),wait_until='load');rows=[]
 for f in sorted((r/'sources').glob('*.rgb')):
  rows.extend(pg.evaluate('''([name,s])=>{let w=96,h=64,src=Uint8Array.from(atob(s),c=>c.charCodeAt(0)),a=clPlanes(src.subarray(0,w*h*3),w,h,1)[0],b=clPlanes(src.subarray(w*h*3),w,h,1)[0],rows=[];for(let [kind,x,p] of [['INTRA',a,new Uint8Array(w*h).fill(128)],['RESIDUAL',b,a]])for(let q of [4,6,8,12,16,24,32,48,64,96])for(let alpha of [0,1,2]){let z=new Int32Array(w*h),t=new Int32Array(64),v=new Int32Array(64),u=new Int32Array(64),at=0,sse=0;for(let y=0;y<h;y+=8)for(let j=0;j<w;j+=8,at+=64){for(let k=0;k<64;k++){let i=(y+(k>>3))*w+j+(k&7);u[k]=x[i]-p[i]}otDct(u,v,t,false);for(let k=0;k<64;k++){let step=Math.max(1,otRound(q*(16+alpha*((k&7)+(k>>3))),16));z[at+k]=otRound(v[k]*4,step);u[k]=otRound(z[at+k]*step,4)}otDct(u,v,t,true);for(let k=0;k<64;k++){let i=(y+(k>>3))*w+j+(k&7);sse+=(x[i]-clClip(p[i]+v[k]))**2}}let c=shCompact({old:slChunks(z),b:8,opts:shOptions(z,8,'all')},null,'all');rows.push({name,kind,q,alpha,bytes:c.b.length,psnr:sse?10*Math.log10(65025*w*h/sse):99})}return rows}''',[f.stem,base64.b64encode(f.read_bytes()).decode()]))
 (r/'results/matrices.json').write_text(json.dumps(rows,indent=2));b.close()
for name in sorted(set(x['name'] for x in rows)):
 for kind in ['INTRA','RESIDUAL']:
  group=[x for x in rows if x['name']==name and x['kind']==kind];base=next(x for x in group if x['alpha']==0 and x['q']==32);alts=[x for x in group if x['alpha'] and x['psnr']>=base['psnr']];best=min(alts,key=lambda x:x['bytes']) if alts else None;print(name,kind,base,best)
