from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1];html=next(root.glob('Autoencoder_2_11_2*.html'));fixture=root/'fixtures/time_fixture.atm1'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']);pg=b.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_content(html.read_text(),wait_until='load');pg.evaluate('(a)=>tmOpen(Uint8Array.from(a))',list(fixture.read_bytes()));pg.locator('#celReps').select_option('1');pg.locator('#celRun').click();pg.wait_for_function("!el('celRun').disabled",timeout=30000);print(pg.locator('#celStatus').inner_text());assert 'RGB parity 13/13' in pg.locator('#celStatus').inner_text();assert pg.locator('#celTable tbody tr').count()==4;assert not errors,errors;b.close()
