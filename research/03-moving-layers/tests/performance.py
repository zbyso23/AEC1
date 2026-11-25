from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,json
r=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=b.new_page();pg.set_content((r/'lab.html').read_text(),wait_until='load');rows=[]
 for name,old,new in [('overlay','baseline/overlay_q32.ycl6','fixtures/overlay_16.ycl7'),('opposed','fixtures/opposed_baseline.ycl6','fixtures/opposed_16.ycl7'),('photo_cut','baseline/photo_cut_q32.ycl6','fixtures/photo_cut_16.ycl7')]:
  v=pg.evaluate('''([a,b])=>{let d=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),x=d(a),y=d(b),a0=[],a1=[];for(let i=0;i<3;i++){prDecode(x);lyDecode(y)}for(let i=0;i<7;i++){for(let [buf,fn,list] of (i%2?[[y,lyDecode,a1],[x,prDecode,a0]]:[[x,prDecode,a0],[y,lyDecode,a1]])){let t=performance.now();for(let j=0;j<4;j++)fn(buf);list.push((performance.now()-t)/4)}}let med=a=>a.slice().sort((a,b)=>a-b)[3];return {old:med(a0),new:med(a1),oldRuns:a0,newRuns:a1}}''',[base64.b64encode((r/old).read_bytes()).decode(),base64.b64encode((r/new).read_bytes()).decode()]);v['scene']=name;rows.append(v);print(v,flush=True)
 (r/'results/performance.json').write_text(json.dumps(rows,indent=2));b.close()
