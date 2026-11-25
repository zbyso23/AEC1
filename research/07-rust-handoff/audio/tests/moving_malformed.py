from pathlib import Path
import struct,zlib,subprocess,tempfile
from playwright.sync_api import sync_playwright
p=Path(__file__).resolve().parents[1]; a=(p/'fixtures/local.atm3').read_bytes();u=lambda b,o:struct.unpack_from('<I',b,o)[0]
off=u(a,56);size=u(a,60);start=off+4+u(a,off);assert a[start+4]==4;mode=a[start+5];length=u(a,start+6);mp=start+10;assert mode==1;cases=[]
for label,pos,value in [('invalid opcode',start+4,5),('invalid map code',mp,52),('empty RLE run',mp+1,0),('invalid map mode',start+5,2)]:
 b=bytearray(a);b[pos]=value;struct.pack_into('<I',b,64,zlib.crc32(b[off:off+size]));count=u(b,36);struct.pack_into('<I',b,44,zlib.crc32(b[:44]+b[48:48+count*24]));cases.append((label,b))
with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
 br=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=br.new_page();pg.set_content(next(p.glob('Autoencoder_2_11_2A_1_2*.html')).read_text());import base64
 for label,b in cases:
  q=Path(d)/'bad.atm3';q.write_bytes(b)
  for exe in ['moving','moving_fast']:
   assert subprocess.run([str(p/'native'/exe),'frame',str(q),'1600',str(Path(d)/'out.rgb')],capture_output=True).returncode!=0,label
   assert subprocess.run([str(p/'native'/exe),'frame',str(q),'9600',str(Path(d)/'out.rgb')],capture_output=True).returncode==0,label
  assert pg.evaluate('''s=>{let a=Uint8Array.from(atob(s),c=>c.charCodeAt(0)),m=tmParse(a);try{tmVideo(m,tmPacket(m,0),1);return false}catch(e){tmVideo(m,tmPacket(m,1),0);return true}}''',base64.b64encode(b).decode()),label
  print(label, 'PASS JS + both C++ builds, next checkpoint intact')
 br.close()
