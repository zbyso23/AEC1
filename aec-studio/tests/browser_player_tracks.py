from pathlib import Path
import sys,json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(viewport={'width':1280,'height':720});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 if '--in-memory' in sys.argv:page.set_content((root/'index.html').read_text(),timeout=60000)
 else:page.goto((root/'index.html').as_uri(),timeout=60000)
 for name in ['audio_only','audio_tail','video_tail']:
  page.set_input_files('#file',str(root/'tests/fixtures/player'/f'{name}.aec'));page.wait_for_function('!busy && !!clip',timeout=20000);page.click('#play');page.wait_for_function("player.report().mode==='ended'",timeout=20000);r=page.evaluate('player.report()');assert r['audioNodes']==0 and not r['rafActive'];assert abs(r['position']-page.evaluate('PlayerMath.duration(clip)'))<1e-7;assert page.evaluate('!clip.hasVideo || frame===clip.videoFrames-1');assert r['audioSegments']>0;print(name,'PASS',json.dumps(r))
 assert not errors,errors;b.close()
