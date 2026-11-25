import pathlib as P, json, subprocess as S, csv, tempfile, hashlib, sys
root=P.Path(__file__).resolve().parent; exe=root/sys.argv[1]; corp=root/'corpus'; rows=[];cols='name,period,segment,method,coefficients,bytes,cal_us,p50_us,p95_us,size_selected,eco_selected,kind,position_mode'.split(',')
def groups(d,raw):
 if d['branch']=='AEV5 + xvcoeff':
  step=d['frame_coefficients']*2;return [raw[i:i+step] for i in range(0,len(raw),step)]
 r=[];off=start=elapsed=0
 for g in d['geometry']:
  off+=g['N']*g['blocks']*d['channels']*2;elapsed+=g['len']
  if elapsed>=.25*d['rate']:r.append(raw[start:off]);start=off;elapsed=0
 if start<off:r.append(raw[start:off])
 assert off==len(raw);return r
with tempfile.TemporaryDirectory() as tmp:
 tmp=P.Path(tmp); inp=tmp/'in'
 for d in json.loads((corp/'manifest.json').read_text())['datasets']:
  if d.get('duplicate_of'):continue
  raw=(corp/'data'/(d['name']+'.i16le')).read_bytes();assert hashlib.sha256(raw).hexdigest()==d['sha256'];video=d['branch']=='AEV5 + xvcoeff';layout=2 if video else 1;width=48 if video else 256
  for period,gs in [('full',[raw]),('short',groups(d,raw))]:
   for j,g in enumerate(gs):
    inp.write_bytes(g); out=S.check_output([str(exe),'bench',str(inp),str(layout),str(width),f'{d["name"]},{period},{j}'],text=True);rows.extend(csv.reader(out.splitlines()))
  print(d['name'],'PASS',flush=True)
  with (root/(exe.name+'.csv')).open('w',newline='') as f:w=csv.writer(f);w.writerow(cols);w.writerows(rows)
print('PASS',len(rows),'candidate rows')
