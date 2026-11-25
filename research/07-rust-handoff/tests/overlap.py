from pathlib import Path
import json,base64,sys
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[1]; B=Path(sys.argv[1]) if len(sys.argv)>1 else R/'inputs'; enc=lambda b:base64.b64encode(b).decode();rows=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=b.new_page();pg.set_content((R/'lab.html').read_text(),wait_until='load');pg.add_script_tag(content=(R/'overlap.js').read_text())
 for name in ['pan','overlay','football','crowd_mono','crowd_color']:
  a=next((B/'fixtures').glob(name+'_16.ycl*')).read_bytes();s=(B/'sources'/f'{name}.rgb').read_bytes()
  v=pg.evaluate('''([a,s])=>{let un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),f=ndParse(un(a)),src=un(s),w=f.w,h=f.h,n=w*h*3,frames=ndDecode(f.a).frames,rows=[0,2,4].map(m=>({margin:m,bytes:0,predSSE:0,recSSE:0,n:0}));for(let i of [1,4,7,10,13,16]){if(i>=f.n)continue;let target=clPlanes(src.subarray(i*n,(i+1)*n),w,h,1)[0],prev=clPlanes(frames[i-1],w,h,1)[0],vs=[];for(let y=0;y<h;y+=16)for(let x=0;x<w;x+=16)vs.push(ndSearch(target,prev,w,h,x,y,Math.min(16,w-x),Math.min(16,h-y),2,0));for(let r of rows){let pred=tgOverlap(prev,w,h,vs,16,r.margin),q=hpResidual(target,pred,w,h,32,0,0);r.predSSE+=hpSSE(target,pred);r.recSSE+=hpSSE(target,q.out);r.bytes+=ndPack(q.z).length;r.n+=target.length}}return rows}''',[enc(a),enc(s)]);rows.append({'scene':name,'modes':v});print(name,v,flush=True)
 b.close()
(R/'results'/'overlap.json').write_text(json.dumps(rows,indent=2))
