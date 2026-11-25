from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess, tempfile,struct,os,sys
root=Path(__file__).resolve().parents[1]; exe=root/'native/union'; html=next(root.glob('Autoencoder_2_11*.html'))
def run(cmd,a,b,ok=True):
 p=subprocess.run([str(exe),cmd,str(a),str(b)],capture_output=True,text=True);assert (p.returncode==0)==ok,p.stderr
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 t=Path(tmp); browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']); page=browser.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(html.read_text(),wait_until='load')
 for p in sorted((root/'fixtures').glob('*.bti1')):
  a=p.read_bytes(); q=t/'x.aun1'; q.write_bytes(bytes(page.evaluate('v=>Array.from(u11file(Uint8Array.from(v)).a)',list(a))));r=t/'r.aun1';o=t/'o.bti1';u=t/'u.aun1';run('repack',q,r);run('restore',r,o);assert o.read_bytes()==a;run('portable',r,u);assert page.evaluate('([a,b])=>u11eq(u11restore(Uint8Array.from(a)),Uint8Array.from(b))',[list(u.read_bytes()),list(a)])
  bad=t/'bad';bad.write_bytes(q.read_bytes()[:-1]);run('restore',bad,o,False)
  page.locator('#u11bti').set_input_files(str(p));page.wait_for_function("document.querySelector('#u11status').textContent.includes('bitově shodný')");page.locator('#u11load').set_input_files([]);page.locator('#u11load').set_input_files(str(u));page.wait_for_function("document.querySelector('#u11status').textContent.includes('CRC OK')")
 z=list(range(-32768,32768)); q=t/'full.eca';q.write_bytes(bytes(page.evaluate('z=>Array.from(u11encode(Int32Array.from(z),"huf"))',z)));assert q.read_bytes()[5]==4;out=t/'out';run('coeff-decode',q,out);assert out.read_bytes()==struct.pack('<'+'h'*len(z),*z);assert page.evaluate('([b,z])=>u11eq(u11decode(Uint8Array.from(b)),z)',[list(q.read_bytes()),z]);assert not errors,errors;browser.close()
 print('PASS final HTML: two fixtures, browser UI, native repack/restore/portable, forced HUF full INT16')
