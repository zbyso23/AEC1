import argparse,csv,hashlib,json,subprocess,tempfile,time,statistics,ctypes
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('exe',type=Path);p.add_argument('--lib',type=Path);p.add_argument('--out',type=Path,default=Path('r5_baseline.csv'));a=p.parse_args();root=Path(__file__).resolve().parent;exe=a.exe.resolve();m=json.loads((root/'manifest.json').read_text());rows=[];lib=ctypes.CDLL(str(a.lib.resolve())) if a.lib else None
if lib:
 lib.ecs5_decode_into.argtypes=[ctypes.c_void_p,ctypes.c_size_t,ctypes.c_void_p,ctypes.c_size_t];lib.ecs5_decode_into.restype=ctypes.c_int
with tempfile.TemporaryDirectory() as tmp:
 dst=Path(tmp)/'out.eca';decoded=Path(tmp)/'out.i16le'
 for d in m['datasets']:
  if d.get('duplicate_of'):continue
  path=root/'data'/(d['name']+'.i16le');raw=path.read_bytes();assert hashlib.sha256(raw).hexdigest()==d['sha256']; hint='audio256' if d['branch']!='AEV5 + xvcoeff' else 'generic'
  for policy in ['fast','balanced','size']:
   for chunk in [16384,65536]:
    subprocess.run([str(exe),'encode',policy,hint,str(path),str(dst),str(chunk)],check=True);enc=dst.read_bytes();subprocess.run([str(exe),'decode',str(dst),str(decoded)],check=True);assert decoded.read_bytes()==raw;med=''
    if lib:
     buf=ctypes.create_string_buffer(len(raw));ts=[]
     for i in range(10):
      t=time.perf_counter_ns();assert lib.ecs5_decode_into(enc,len(enc),buf,d['count'])==0;ts.append((time.perf_counter_ns()-t)/1e6)
     assert buf.raw==raw;med=round(statistics.median(ts),6)
    rows.append(dict(name=d['name'],policy=policy,chunk=chunk,layout=hint,count=d['count'],zero_pct=round(100*d['zeros']/d['count'],4),huf_bytes=d['huf_bytes'],ecs_bytes=len(enc),decode_median_ms=med,roundtrip='OK'))
  print(d['name'],min(r['ecs_bytes'] for r in rows if r['name']==d['name']),d['huf_bytes'],flush=True)
with a.out.open('w',newline='') as f:w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
