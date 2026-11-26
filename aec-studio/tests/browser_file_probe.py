from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page();page.goto((root/'index.html').as_uri(),timeout=20000);page.wait_for_function('!!window.studioUI',timeout=20000);assert page.evaluate('location.protocol')=='file:';page.click('#tab-samples');page.select_option('#sample','quick');page.click('#sampleGenerate');page.wait_for_function('!busy && clip?.videoFrames===12',timeout=30000);print('Direct file:// + Blob Worker PASS');b.close()
