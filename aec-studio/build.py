#!/usr/bin/env python3
from pathlib import Path
import json,base64,re
root=Path(__file__).resolve().parent
core='\n'.join((root/'src'/n).read_text() for n in ['00_util.js','10_rc.js','20_video.js','30_audio.js','40_container.js'])
def js(s): return json.dumps(s,ensure_ascii=True).replace('<','\\u003c')
simd='const AEC_SIMD_B64='+js(base64.b64encode((root/'wasm/simd.wasm').read_bytes()).decode())+';\n'+(root/'src/simd.js').read_text()
assets={'worker':simd+'\n'+core+'\n'+(root/'src/ycl_reference.js').read_text()+'\n'+(root/'src/ycl_bridge.js').read_text()+'\n'+(root/'src/video_corpus.js').read_text()+'\n'+(root/'src/orc_reference.js').read_text()+'\n'+(root/'src/tracker.js').read_text()+'\n'+(root/'src/samples.js').read_text()+'\n'+(root/'src/gpu-forge.js').read_text()+'\n'+(root/'src/media-codec.js').read_text()+'\n'+(root/'src/simd-test.js').read_text()+'\n'+(root/'src/worker.js').read_text(),'ffmpeg':(root/'vendor/ffmpeg-core.js').read_text()+'\n'+(root/'src/webcodecs.js').read_text()+'\n'+(root/'src/media-worker.js').read_text()}
html=(root/'src/shell.html').read_text()
html=html.replace('<!--CSS-->',(root/'src/style.css').read_text()).replace('<!--ASSETS-->', 'const ASSETS='+js(assets)+';').replace('<!--APP-->', '\n'.join((root/'src'/n).read_text() for n in ['reactive.js','infra.js','probe.js','tracker.js','gl-preview.js','app.js','preview-ui.js','media-codec.js','swarm.js','media-ui.js','fullscreen.js','player.js','player-ui.js','studio-ui.js','clip-ranges.js','forge-ui.js','simd-ui.js']))
html=html.replace('<!--WASM-->',base64.b64encode((root/'vendor/ffmpeg-core.wasm').read_bytes()).decode())
(root/'index.html').write_text(html);print('index.html',len(html),'characters')
