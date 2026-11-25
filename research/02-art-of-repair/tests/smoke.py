from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=b.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.set_content((root/'lab.html').read_text(),wait_until='load')
 r=pg.evaluate('''()=>{let w=18,h=14,q=16,src=new Uint8Array(w*h).fill(200),pred=src.slice();for(let y=0;y<4;y++)for(let x=0;x<4;x++)pred[y*w+x]=(x+y)%2?0:255;let m=rpMixed(src,pred,w,h,q,0,0,1),count=Math.ceil(w/4)*Math.ceil(h/4);if(!m)throw Error('mixed missing');let r=xreader(m.a),map=r.take(Math.ceil(count/8)),z=slReadChunks(r,count*16);r.end();if(!u11eq(rpApply(pred,z,map,w,h,q).out,m.out))throw Error('mixed parity');let ww=32,hh=24,n=15,frames=Array.from({length:n},(_,i)=>kgScene('cuts',ww,hh,i,n)),e=rpEncode(frames,ww,hh,16,15,true,1,4,2,true,30,2),f=rpParse(e.a),d=rpDecode(e.a);if(!d.frames.every((v,i)=>u11eq(v,e.reconstructed[i])))throw Error('guide parity');let a=e.a.slice();a[f.entries[0].o+3]^=1;let k=f.keys[1];if(!u11eq(rpSeek(rpParse(a),k).rgb,d.frames[k]))throw Error('independent GOP');return {mixed:m.local,guide:n,independent:true,keys:e.keys}}''');print(r,flush=True)
 pg.fill('#rpN','9');pg.fill('#rpMax','9');pg.click('#rpRun');pg.wait_for_function("!document.getElementById('rpRun').disabled",timeout=120000);print(pg.locator('#rpStatus').inner_text(),errs,flush=True);assert not errs and 'ERROR' not in pg.locator('#rpStatus').inner_text();pg.select_option('#rpChoice','2');
 with pg.expect_download() as dl:pg.click('#rpSave')
 dl.value.save_as(root/'fixtures'/'ui_export.ycl4');pg.set_input_files('#rpOpen',str(root/'fixtures'/'ui_export.ycl4'));pg.wait_for_function("document.getElementById('rpStatus').textContent.startsWith('Imported')");print('UI export/import OK',flush=True);b.close()
