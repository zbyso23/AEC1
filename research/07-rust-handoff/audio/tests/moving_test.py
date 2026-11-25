from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,subprocess,json,struct,os,statistics,re,csv
root=Path(__file__).resolve().parents[1]; html=next(root.glob('Autoencoder_2_11_2A_1_2*.html')); native=root/'native'; fixtures=root/'fixtures'; report=[]
def call(exe,*args):return subprocess.check_output([str(native/exe),*map(str,args)],text=True).strip()
def pct(s):return float(re.search(r'single_core_realtime_pct=([0-9.]+)',s)[1])
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']);pg=b.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_content(html.read_text(),wait_until='load')
 for name,w,h,n,nc in [('cartoon',320,180,12,2),('shift',320,180,12,0),('local',320,180,12,0),('dense',640,360,6,2),('noise',64,48,4,0)]:
  print('case',name,flush=True)
  d=pg.evaluate('''async ([name,w,h,n,nc])=>{let m=tmMeta(w,h,30,8,nc,n,6),ch=Array.from({length:nc},(_,c)=>Float32Array.from({length:n*m.spf},(_,i)=>.2*Math.sin(2*Math.PI*(220+c*110)*i/48000)));let base=btiScene('landscape',w,h,0);let get=i=>{if(name==='cartoon')return btiScene('cartoon',w,h,i*.13);if(name==='dense')return btiScene('landscape',w,h,i*.13);if(name==='noise'){let s=(12345+i*6789)>>>0;return Uint8Array.from({length:w*h*3},()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s>>>24})}let a=new Uint8Array(base.length);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let sx=(x+(name==='local'&&y>=h/2?-i*4:i*4)+w*2)%w;for(let c=0;c<3;c++)a[(y*w+x)*3+c]=Math.max(0,Math.min(255,base[(y*w+sx)*3+c]+(name==='local'?i*2:0)))}return a};let a=await tmEncode(m,get,ch),f=tmParse(a),r=await slConvert(f),plain=await mvConvert(f,false),v=await mvConvert(f,true),g=tmParse(v.a),checked=0;for(let i=0;i<f.count;i++){let p=tmPacket(f,i),q=tmPacket(g,i);if(!u11eq(p.audio,q.audio))throw Error('audio');for(let j=0;j<p.video.length;j++){if(!u11eq(tmVideo(f,p,j),tmVideo(g,q,j)))throw Error('parity '+j);checked++}if(!u11eq(tmVideo(f,p,0),tmVideo(g,q,0)))throw Error('backseek')}let b64=a=>btoa(Array.from({length:Math.ceil(a.length/16384)},(_,i)=>String.fromCharCode(...a.subarray(i*16384,(i+1)*16384))).join(''));return {old:b64(a),atm2:b64(r.a),new:b64(v.a),stats:v.stats,tiles:v.tiles,total:v.total,moved:v.moved,resid:v.resid,checked,plain_bytes:plain.a.length}}''',[name,w,h,n,nc]); a=fixtures/(name+'.atm1');z=fixtures/(name+'.atm2');v=fixtures/(name+'.atm3');a.write_bytes(base64.b64decode(d.pop('old')));z.write_bytes(base64.b64decode(d.pop('atm2')));v.write_bytes(base64.b64decode(d.pop('new')));o1=fixtures/'tmp1';o2=fixtures/'tmp2';checks=0;pcm=0
  for i in range(n):
   call('celeron','frame',a,i*1600,o1)
   for exe in ('moving','moving_fast'):
    call(exe,'frame',v,i*1600,o2);assert o1.read_bytes()==o2.read_bytes(),(name,i,exe);checks+=1
  for i in range(0,n,6) if nc else []:
   call('celeron','pcm',a,i*1600,o1)
   for exe in ('moving','moving_fast'):
    call(exe,'pcm',v,i*1600,o2);assert o1.read_bytes()==o2.read_bytes();pcm+=1
  d.update(case=name,atm1_bytes=a.stat().st_size,atm2_bytes=z.stat().st_size,atm3_bytes=v.stat().st_size,native_checks=checks,pcm_checks=pcm);runs=[]
  for rep in range(5):
   row={};order=[('sleeping',z),('moving',v),('moving_fast',v)];order=order[rep%3:]+order[:rep%3]
   for exe,p in order:row[exe]=call(exe,'run',p,20 if name=='dense' else 50)
   runs.append(row)
  d['runs']=runs;d['median_cpu_pct']={e:statistics.median(pct(r[e]) for r in runs) for e in ('sleeping','moving','moving_fast')};report.append(d);print(json.dumps({k:v for k,v in d.items() if k!='runs'}),flush=True)
  if name=='local':
   bad=bytearray(v.read_bytes());off=struct.unpack_from('<I',bad,56)[0];bad[off+5]^=1;bp=fixtures/'bad.atm3';bp.write_bytes(bad);assert subprocess.run([str(native/'moving_fast'),'frame',str(bp),'0',str(o1)],capture_output=True).returncode!=0;call('moving_fast','frame',bp,9600,o1);bp.write_bytes(bad[:-1]);assert subprocess.run([str(native/'moving_fast'),'verify',str(bp)],capture_output=True).returncode!=0;bp.unlink();print('CRC, independent checkpoint, truncate PASS',flush=True)
  if name not in ('cartoon','shift','local'):a.unlink();z.unlink();v.unlink()
  o1.unlink();o2.unlink();(root/'tests'/'moving_report.json').write_text(json.dumps(report,indent=2))
 pg.evaluate('''async()=>{let m=tmMeta(64,48,12,8,0,6,6);tmOpen(await tmEncode(m,i=>btiScene('cartoon',64,48,i*.13),[]));}''');pg.locator('#mvRun').click();pg.wait_for_function("!document.getElementById('mvPlay').disabled",timeout=30000);pg.locator('#mvPlay').click();assert pg.evaluate('tmActive.atm3');pg.locator('#tmCheck').click();assert 'Verified 6 frames' in pg.locator('#tmStatus').inner_text();assert not errors,errors;print('UI PASS',flush=True);b.close()
