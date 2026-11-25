import pathlib as P, subprocess as S, tempfile, json, os
r=P.Path(__file__).resolve().parent; corp=r/'corpus';checks=0
with tempfile.TemporaryDirectory() as t:
 t=P.Path(t);a=t/'a';b=t/'b';o=t/'out';f=t/'eco'
 for d in json.loads((corp/'manifest.json').read_text())['datasets']:
  if d.get('duplicate_of'):continue
  x=corp/'data'/(d['name']+'.i16le');video=d['branch']=='AEV5 + xvcoeff'; args=[str(2 if video else 1),str(48 if video else 256)]
  for exe,z in [('final_portable',a),('final_native',b)]: S.run([r/exe,'encode-size',x,z,*args],check=True,stdout=S.DEVNULL)
  assert a.read_bytes()==b.read_bytes();checks+=1
  for exe,z in [('final_portable',b),('final_native',a)]:
   S.run([r/exe,'decode',z,o],check=True);assert o.read_bytes()==x.read_bytes();checks+=1
  S.run([r/'final_portable','encode-eco',x,f,*args],check=True,stdout=S.DEVNULL);S.run([r/'final_native','decode',f,o],check=True);assert o.read_bytes()==x.read_bytes();checks+=1
  env=dict(os.environ,ECS_DISABLE_AE7='1',ECS_FINAL_DISABLE_SPLIT='1',ECS_FINAL_DISABLE_LAYOUT='1');S.run([r/'final_portable','encode-size',x,f,*args],check=True,stdout=S.DEVNULL,env=env);assert f.read_bytes()[5]<4;S.run([r/'final_native','decode',f,o],check=True);assert o.read_bytes()==x.read_bytes();checks+=1
 print('PASS',checks,'cross/ECO/quarantine checks')
