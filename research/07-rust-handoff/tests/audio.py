import sys,json,wave,time
from pathlib import Path
import numpy as np
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R));from lpc import encode,decode
rng=np.random.default_rng(20261125);n=16000;t=np.arange(n)/16000
# deterministic voiced signal, varying pitch and formant-like spectral envelope; not speech recording
phase=np.cumsum(2*np.pi*(115+22*np.sin(2*np.pi*2*t))/16000);env=(.25+.75*np.sin(2*np.pi*3*t)**2)
voiced=sum(np.sin(h*phase)/h*(.4+.6*np.exp(-((h*125-700)/350)**2)) for h in range(1,20))*env
cases={'voiced_synthetic':np.clip(11000*voiced,-32768,32767).astype(np.int16),'tone':(18000*np.sin(2*np.pi*440*t)).astype(np.int16),'noise':rng.integers(-32768,32768,n,dtype=np.int16),'silence':np.zeros(n,np.int16)}
for f in sys.argv[1:]:
 with wave.open(f) as w:
  assert w.getsampwidth()==2 and w.getnchannels()==1
  cases[Path(f).stem]=np.frombuffer(w.readframes(w.getnframes()),'<i2')
rows=[];bad=0
for name,x in cases.items():
 a,sa=encode(x,False);b,sb=encode(x,True);assert np.array_equal(decode(a),x) and np.array_equal(decode(b),x)
 ts=[]
 for i in range(4):
  t0=time.perf_counter();decode(b);ts.append((time.perf_counter()-t0)*1000)
 for p in [0,4,8,len(b)-1]:
  c=bytearray(b);c[p]^=255
  try:decode(bytes(c));raise AssertionError('accepted corruption')
  except ValueError:bad+=1
 rows.append(dict(name=name,samples=len(x),raw=x.nbytes,fixed=len(a),lpc=len(b),fixed_modes=sa,lpc_modes=sb,decode_ms=float(np.median(ts[1:]))));print(rows[-1])
 if name in ('voiced_synthetic','noise'):(R/'fixtures'/f'{name}.lpr1').write_bytes(b)
(R/'results'/'audio.json').write_text(json.dumps(dict(rows=rows,corruptions=bad),indent=2))
