import pathlib,subprocess,hashlib,csv,tempfile,sys
root=pathlib.Path(sys.argv[1]); data=pathlib.Path(sys.argv[2]); out=pathlib.Path(sys.argv[3]); seen=set(); rows=[]
with tempfile.TemporaryDirectory() as tmp:
 t=pathlib.Path(tmp); enc=t/'e.eca'; dec=t/'d.i16le'
 for p in sorted(data.glob('*.i16le')):
  raw=p.read_bytes(); sha=hashlib.sha256(raw).hexdigest()
  if sha in seen:continue
  seen.add(sha); results=[]
  for mode in ['coeff-basic','coeff-auto']:
   subprocess.run([root,mode,p,enc],check=True,capture_output=True);a=enc.read_bytes();subprocess.run([root,'coeff-decode',enc,dec],check=True,capture_output=True);assert dec.read_bytes()==raw;results.append((len(a),a[5]))
  rows.append((p.stem,len(raw)//2,*results[0],*results[1],sha));print(rows[-1][:-1],flush=True)
with out.open('w') as f:
 w=csv.writer(f);w.writerow(['name','coeff','basic_bytes','basic_kind','auto_bytes','auto_kind','sha256']);w.writerows(rows)
print('PASS',len(rows)*2,'native roundtrips',sum(r[2] for r in rows),sum(r[4] for r in rows),flush=True)
