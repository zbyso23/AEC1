from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,subprocess,json,struct,os,statistics,re
root=Path(__file__).resolve().parents[1]; html=next(root.glob('Autoencoder_2_11_2A_TheSleepingPixels*.html')); native=root/'native'; fixtures=root/'fixtures'; report=[]
def call(exe,*args): return subprocess.check_output([str(native/exe),*map(str,args)],text=True).strip()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']); pg=b.new_page(); errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_content(html.read_text(),wait_until='load')
 for name,w,h,n,nc in [('static',320,180,12,2),('cartoon',320,180,12,2),('shift',320,180,12,0),('dense',640,360,6,2)]:
  print('case',name,flush=True)
  d=pg.evaluate('''async ([name,w,h,n,nc])=>{let m=tmMeta(w,h,30,8,nc,n,6),ch=Array.from({length:nc},(_,c)=>Float32Array.from({length:n*m.spf},(_,i)=>.2*Math.sin(2*Math.PI*(220+c*110)*i/48000)));let base=btiScene('landscape',w,h,0);let get=i=>{if(name==='static')return base;if(name==='cartoon')return btiScene('cartoon',w,h,i*.13);if(name==='dense')return btiScene('landscape',w,h,i*.13);let a=new Uint8Array(base.length);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let sx=(x+i*4)%w;for(let c=0;c<3;c++)a[(y*w+x)*3+c]=base[(y*w+sx)*3+c]}return a};let a=await tmEncode(m,get,ch),f=tmParse(a),r=await slConvert(f),g=tmParse(r.a),checked=0;for(let i=0;i<f.count;i++){let p=tmPacket(f,i),q=tmPacket(g,i);if(!u11eq(p.audio,q.audio))throw Error('audio');for(let j=0;j<p.video.length;j++){if(!u11eq(tmVideo(f,p,j),tmVideo(g,q,j)))throw Error('parity '+j);checked++}if(!u11eq(tmVideo(f,p,0),tmVideo(g,q,0)))throw Error('backseek')}let b64=a=>btoa(Array.from({length:Math.ceil(a.length/16384)},(_,i)=>String.fromCharCode(...a.subarray(i*16384,(i+1)*16384))).join(''));return {old:b64(a),new:b64(r.a),stats:r.stats,tiles:r.tiles,total:r.total,checked}}''',[name,w,h,n,nc]); a=fixtures/(name+'.atm1'); z=fixtures/(name+'.atm2');a.write_bytes(base64.b64decode(d.pop('old')));z.write_bytes(base64.b64decode(d.pop('new'))); out1=fixtures/'tmp1';out2=fixtures/'tmp2'
  for i in range(n):
   call('celeron','frame',a,i*1600,out1);call('sleeping','frame',z,i*1600,out2);assert out1.read_bytes()==out2.read_bytes(),(name,i)
  for i in range(0,n,6) if nc else []:
   call('celeron','pcm',a,i*1600,out1);call('sleeping','pcm',z,i*1600,out2);assert out1.read_bytes()==out2.read_bytes()
  d.update(case=name,old_bytes=a.stat().st_size,new_bytes=z.stat().st_size,native_frames=n); runs=[]
  for rep in range(3):
   row={}
   for exe,p in ([('celeron',a),('sleeping',z)] if rep%2==0 else [('sleeping',z),('celeron',a)]):
    s=call(exe,'run',p,15 if name=='dense' else 40);row[exe]=s
   runs.append(row)
  d['runs']=runs;report.append(d);print(json.dumps(d),flush=True)
  if name=='cartoon':
   bad=bytearray(z.read_bytes());off=struct.unpack_from('<I',bad,56)[0];bad[off+5]^=1; bp=fixtures/'bad.atm2';bp.write_bytes(bad);assert subprocess.run([str(native/'sleeping'),'frame',str(bp),'0',str(out1)],capture_output=True).returncode!=0;call('sleeping','frame',bp,9600,out1);bp.write_bytes(bad[:-1]);assert subprocess.run([str(native/'sleeping'),'verify',str(bp)],capture_output=True).returncode!=0;bp.unlink();print('corruption & independent checkpoint PASS',flush=True)
  if name not in ('cartoon','shift'):a.unlink();z.unlink()
  out1.unlink();out2.unlink()
  (root/'tests'/'sleep_report.json').write_text(json.dumps(report,indent=2))
 # UI conversion and player import
 pg.evaluate('''async()=>{let m=tmMeta(64,48,12,8,0,6,6);tmOpen(await tmEncode(m,i=>btiScene('cartoon',64,48,0),[]));}''');pg.locator('#slRun').click();pg.wait_for_function("!document.getElementById('slPlay').disabled");pg.locator('#slPlay').click();assert pg.evaluate('tmActive.atm2');pg.locator('#tmCheck').click();assert 'Verified 6 frames' in pg.locator('#tmStatus').inner_text();assert not errors,errors;print('UI PASS',flush=True);b.close()
