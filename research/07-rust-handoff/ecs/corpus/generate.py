from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json,struct,hashlib
html=Path(sys.argv[1]); root=Path(__file__).resolve().parent; data=root/'data';data.mkdir(exist_ok=True); entries=[]
def save(r):
 for v in r:
  name=v.pop('name'); q=v.pop('q'); h=v.pop('h'); assert all(-32768<=x<=32767 for x in q)
  raw=struct.pack('<%dh'%len(q),*q); hp=bytes(h); (data/(name+'.i16le')).write_bytes(raw);(data/(name+'.huf')).write_bytes(hp)
  entries.append(dict(name=name,**v,count=len(q),zeros=q.count(0),raw_bytes=len(raw),huf_bytes=len(hp),sha256=hashlib.sha256(raw).hexdigest(),huf_sha256=hashlib.sha256(hp).hexdigest()))
  print(name,len(q),q.count(0),len(hp),flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);p=b.new_page();p.set_content(html.read_text());p.evaluate('''()=>{window.ecsExport=(name,m,meta)=>['main','extra'].map(layer=>{let h=m[layer],q=cUnpack(e7decode(h),m.nz);return {name:name+'_'+layer,q:Array.from(q),h:Array.from(h),layer,...meta,geometry:m.segs.map(s=>({N:s.N,len:s.len,blocks:s.blocks})),rate:m.rate,channels:m.nc}})}''')
 for k in ['music','transient','tone','burst','masktest']:
  save(p.evaluate('''kind=>{let c=p291prepare(p291source(kind,48000,1),48000,'long'),m=p291parse(p291encode(c,.1,2,'temporal').a);return ecsExport('mdct_'+kind,m,{source:kind,branch:'AP91',period_blocks:4,required_main:true})}''',k))
 for k in ['pure','harm','chirp','music','transient']:
  save(p.evaluate('''kind=>{let ch=s292source(kind,48000,1),b=s292bench(ch,48000,0,4,.1),rows=[];for(let [i,label] of [[1,'program'],[2,'auto']]){let f=s292parse(b.rows[i].a);for(let [j,r] of f.records.entries()){if(r.type===0)continue;rows.push(...ecsExport('asp_'+kind+'_'+label+'_'+j,r.m,{source:kind,branch:'ASP2',period_blocks:4,record_type:r.type,required_main:r.type===2,segment_samples:r.len}))}}return rows}''',k))
 for k in ['static','fade','sprite']:
  save(p.evaluate('''async kind=>{let o={...v5opts(),w:48,h:48,quality5:32,group5:4,gop5:24},n=8,model=structuredClone(bases),base=v3synthetic(o,0,n,'static'),frames=Array.from({length:n},(_,i)=>v5source(o,i,n,kind,base,null)),v=await v5build(frames,o,model),out=[];for(let layer of [1,2]){let z=[];for(let i=0;i<n;i++){let a=v.display[i],s=frames[i],q=xvcoeff(s,a,48,48,4);if(layer===2)q=xvcoeff(s,xvapply(a,cPack(q),48,48,4),48,48,1);z.push(...q)}let h=e7encode(cPack(z)).a,back=cUnpack(e7decode(h),z.length);if(!back.every((v,i)=>v===z[i]))throw Error('roundtrip');out.push({name:'video_'+kind+'_layer'+layer,q:z,h:Array.from(h),layer,branch:'AEV5 + xvcoeff',source:kind,width:48,height:48,frames:n,frame_coefficients:6912,layout:'frame / tile row / tile col / RGB channel / 16 Hadamard coefficients',quant_step:layer===1?4:1})}return out}''',k))
 b.close()
seen={}
for d in entries:
 key=d['sha256'];d['duplicate_of']=seen.get(key);seen.setdefault(key,d['name'])
(root/'manifest.json').write_text(json.dumps({'source_html':html.name,'source_sha256':hashlib.sha256(html.read_bytes()).hexdigest(),'format':'signed int16 little endian, no header','huf':'AEC e7encode(cPack(q)) except AP91 original main/extra blocks','datasets':entries},indent=2))
