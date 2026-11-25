from benchmark import R,D
import csv,json,hashlib,subprocess,platform
p=R/'results';rows=[]
for f in sorted(p.glob('mpeg_*.json'))+sorted(p.glob('aec_*.json')):rows+=json.load(open(f))
keys=sorted(set().union(*(x.keys() for x in rows)))
with (p/'all_points.csv').open('w') as f:
 w=csv.DictWriter(f,fieldnames=keys);w.writeheader();w.writerows(rows)
comp=[]
for a in [x for x in rows if x['codec']=='AEC']:
 m=[x for x in rows if x['scene']==a['scene'] and x['codec'].startswith('MPEG')];hits=[x for x in m if x['psnr']>=a['psnr'] and x['ssim']>=a['ssim']];top=max(m,key=lambda x:(x['psnr'],x['ssim']));z=min(hits,key=lambda x:x['bytes'],default=top);cheap=[x for x in m if x['bytes']<=a['bytes']];c=max(cheap,key=lambda x:x['psnr'],default=None);comp.append(dict(scene=a['scene'],q=a['q'],level=a['level'],aec_bytes=a['bytes'],aec_psnr=a['psnr'],aec_ssim=a['ssim'],mpeg_bytes=z['bytes'],mpeg_psnr=z['psnr'],mpeg_ssim=z['ssim'],mpeg_codec=z['codec'],mpeg_q=z['q'],matched=bool(hits),aec_above_both_max=a['psnr']>max(x['psnr'] for x in m) and a['ssim']>max(x['ssim'] for x in m),mpeg_under_budget_bytes=c and c['bytes'],mpeg_under_budget_psnr=c and c['psnr'],mpeg_under_budget_ssim=c and c['ssim'],file=a['file']))
with (p/'comparisons.csv').open('w') as f:
 w=csv.DictWriter(f,fieldnames=list(comp[0]));w.writeheader();w.writerows(comp)
(p/'input_sha256.json').write_text(json.dumps({f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in sorted((R/'sources').glob('*.rgb'))},indent=2))
(p/'environment.json').write_text(json.dumps({'platform':platform.platform(),'ffmpeg':subprocess.check_output(['ffmpeg','-version'],text=True).splitlines()[0],'chromium':subprocess.check_output(['chromium','--version'],text=True).strip(),'dimensions':D,'fps':30},indent=2))
print('points',len(rows),'MPEG',sum(x['codec'].startswith('MPEG') for x in rows),'AEC',len(comp),'seek',sum(x.get('seek',0) for x in rows),'new parity',sum(x.get('parity') or 0 for x in rows))
for x in comp:
 if x['level']==0 and x['q']!=32:print(x['scene'],x['q'],x['aec_bytes'],round(x['aec_psnr'],3),x['mpeg_bytes'],x['matched'],x['aec_above_both_max'])
