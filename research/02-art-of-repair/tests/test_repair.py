from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,base64
root=Path(__file__).resolve().parent.parent;p=Path(sys.argv[1]) if len(sys.argv)>1 else root/'lab.html';results=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page();errs=[];page.on('pageerror',lambda e:errs.append(str(e)));page.set_content(p.read_text(),wait_until='load');print('loaded',errs,flush=True)
 for scene,n in [('pan',120),('cuts',120),('static',120),('fine',60),('cartoon',60),('noise',60)]:
  r=page.evaluate('''({scene,n})=>{let w=96,h=64,src=Array.from({length:n},(_,i)=>kgScene(scene,w,h,i,n)),rr=rpBench(src,w,h,120,1,false),checks=0,bad=0,seek=0,rows=[];for(let r of rr){let old=r.a[3]===51,parse=old?kgParse:rpParse,decode=old?kgDecode:rpDecode,get=old?kgSeek:rpSeek;let f=parse(r.a);checks+=n;for(let i of [0,Math.floor(n/3),Math.floor(2*n/3),n-1]){if(!u11eq(get(f,i).rgb,r.frames[i]))throw Error('seek');seek++}for(let a of [r.a.slice(0,-1),r.a.slice(),r.a.slice()]){if(a.length===r.a.length){if(bad%3===1)a[40]^=1;else a[a.length-1]^=1}try{decode(a);throw Error('accepted')}catch(e){if(e.message==='accepted')throw e;bad++}}let {a,frames,...rest}=r;rows.push({...rest,...(r.name==='Local + guard'&&['pan','cuts'].includes(scene)?{fixture:btoa(Array.from(a,v=>String.fromCharCode(v)).join(''))}:{})})}return {scene,n,checks,bad,seek,rows}}''',dict(scene=scene,n=n))
  for row in r['rows']:
   if 'fixture' in row:(root/'fixtures'/f'{scene}.ycl4').write_bytes(base64.b64decode(row.pop('fixture')))
  results.append(r);(root/'results.json').write_text(json.dumps(results,indent=2));print(json.dumps(r),flush=True)
 b.close()
