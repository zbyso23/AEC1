from pathlib import Path
from playwright.sync_api import sync_playwright
import base64, subprocess, struct, zlib, json, os
root=Path(__file__).resolve().parents[1]; html=next(root.glob('Autoencoder_2_11_2A*.html')); exe=root/'native/sleeping'; temp=root/'fixtures'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']);pg=b.new_page();pg.set_content(html.read_text(),wait_until='load');r=pg.evaluate('''async()=>{let m=tmMeta(64,48,30,8,0,4,4),a=await tmEncode(m,i=>{let rng=randomSeed(100+i);return Uint8Array.from({length:m.w*m.h*3},()=>Math.floor(rng()*256))},[]),v=await slConvert(tmParse(a));let f=tmParse(a),g=tmParse(v.a),p=tmPacket(f,0),q=tmPacket(g,0);for(let j=0;j<m.n;j++)if(!u11eq(tmVideo(f,p,j),tmVideo(g,q,j)))throw Error('parity');return {old:a.length,new:v.a.length,modes:v.stats,bytes:Array.from(v.a)}}''');assert r['modes']==[4,0,0,0],r;f=temp/'negative.atm2';f.write_bytes(bytes(r.pop('bytes')));subprocess.run([str(exe),'verify',str(f)],check=True);f.unlink(); print(r); (root/'tests'/'sleep_negative.json').write_text(json.dumps(r));
 # adversarial valid CRC, invalid frame opcode and map count
 a=bytearray((temp/'cartoon.atm2').read_bytes());off=struct.unpack_from('<I',a,56)[0];ln=struct.unpack_from('<I',a,60)[0];count=struct.unpack_from('<I',a,36)[0];first=struct.unpack_from('<I',a,off)[0];p2=off+4+first+4;assert a[p2]==2
 def repaired(buf):
  struct.pack_into('<I',buf,64,zlib.crc32(buf[off:off+ln]));struct.pack_into('<I',buf,44,zlib.crc32(buf[:44]+buf[48:48+24*count]));return buf
 for tag,addr,val in [('first skip',off+4,1),('bad opcode',p2,9),('bad map mode',p2+1,3)]:
  d=a.copy();d[addr]=val;repaired(d);f=temp/'bad.atm2';f.write_bytes(d);assert subprocess.run([str(exe),'verify',str(f)],capture_output=True).returncode!=0; assert pg.evaluate('''a=>{try{let m=tmParse(Uint8Array.from(a)),p=tmPacket(m,0);tmVideo(m,p,1);return false}catch(e){return true}}''',list(d)),tag;f.unlink();print('reject',tag)
 b.close()
