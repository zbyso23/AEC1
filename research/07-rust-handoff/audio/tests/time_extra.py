from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess,struct,json,os,tempfile
root=Path(__file__).resolve().parents[1];p=next(root.glob('Autoencoder_2_11_1*.html'));exe=root/'native/time_machine';f=root/'fixtures/time_fixture.atm1'
subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=size=128x96:rate=24','-t','1.2','-c:v','libvpx','-b:v','200k','/tmp/tm_local.webm'],check=True)
subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','0.8','/tmp/tm_local.wav'],check=True)
def run(*args,ok=True):
 r=subprocess.run([str(exe),*map(str,args)],capture_output=True,text=True);assert (r.returncode==0)==ok,(args,r.stderr);return r.stdout.strip()
print(run('info',f),run('verify',f),flush=True)
with sync_playwright() as pw,tempfile.TemporaryDirectory() as d:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required']);pg=b.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_content(p.read_text(),wait_until='load');pg.evaluate('a=>tmOpen(Uint8Array.from(a))',list(f.read_bytes()));o=Path(d)/'output';
 for j in [12,0,7,3,11,4,2,9,1,6,8,5,10]:
  s=j*4000+31;run('frame',f,s,o);ref=pg.evaluate('s=>{let l=tmLocate(tmActive,s);return Array.from(tmVideo(tmActive,tmPacket(tmActive,l.index),l.local))}',s);assert o.read_bytes()==bytes(ref)
 for j in [0,3,6,9,12]:
  s=j*4000;run('audio',f,s,o);ref=pg.evaluate('s=>Array.from(u11restore(tmPacket(tmActive,tmLocate(tmActive,s).index).audio))',s);assert o.read_bytes()==bytes(ref)
 a=bytearray(f.read_bytes());off=struct.unpack_from('<I',a,56)[0];a[off+5]^=1;bad=Path(d)/'bad';bad.write_bytes(a);run('frame',bad,0,o,ok=False);run('frame',bad,48000,o);print('native: 13 pixel-exact frames, 5 byte-exact audio transports, corrupt checkpoint rejected and later checkpoint readable',flush=True)
 bench=pg.evaluate('''async()=>{let rows=[];for(let step of [3,6,12]){let m=tmMeta(160,96,12,8,2,36,step),ch=[0,1].map(c=>Float32Array.from({length:144000},(_,i)=>{let t=i/48000;return .22*Math.sin(2*Math.PI*(220*t+15*t*t)+c*.2)+.13*Math.sin(2*Math.PI*660*t)*Math.exp(-15*(t%.5))})),a=await tmEncode(m,i=>btiScene('cartoon',160,96,i*.13),ch),p=tmParse(a),times=[];for(let j=0;j<36;j++){let l=tmLocate(p,((j*17)%36)*4000),t=performance.now(),z=tmPacket(p,l.index);tmVideo(p,z,l.local);tmAudio(p,z);times.push(performance.now()-t)}times.sort((a,b)=>a-b);rows.push({step,bytes:a.length,checkpoints:p.count,index:48+24*p.count,p50:times[18],p95:times[34]})}return rows}''');print('BENCH',json.dumps(bench),flush=True);(root/'time_bench.json').write_text(json.dumps(bench,indent=2));
 pg.locator('#tmVideo').set_input_files('/tmp/tm_local.webm');pg.locator('#tmAudio').set_input_files('/tmp/tm_local.wav');pg.locator('#tmImport').click();pg.wait_for_function("!el('tmImport').disabled && el('tmStatus').textContent.startsWith('ATM1')",timeout=90000);print('import',pg.locator('#tmStatus').inner_text(),flush=True);assert pg.evaluate('tmActive.nc===1&&tmActive.n>=12');pg.locator('#tmCheck').click();assert 'Verified' in pg.locator('#tmStatus').inner_text();assert not errors,errors;b.close()
