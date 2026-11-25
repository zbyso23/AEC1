from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from playwright.sync_api import sync_playwright
import base64,sys
r=Path(__file__).resolve().parents[1]; w,h,n=128,96,19; S=3
rng=np.random.default_rng(82631)
x=np.arange((w+48)*S);k=(7*((x//(24*S))%2))[None,:]+rng.integers(-5,6,(h*S,(w+48)*S));field=Image.fromarray(np.stack([46+k,123+k,48+k],-1).astype('uint8'));d=ImageDraw.Draw(field)
for x in [8,88,168]:d.line((x*S,9*S,x*S,89*S),fill=(224,230,213),width=2*S)
d.rectangle((8*S,9*S,168*S,89*S),outline=(224,230,213),width=S);d.ellipse((72*S,33*S,104*S,65*S),outline=(224,230,213),width=S)
pav=Image.new('RGB',((w+48)*S,h*S),(113,112,107));d=ImageDraw.Draw(pav)
for y in range(0,h,10):
 d.line((0,y*S,(w+48)*S,y*S),fill=(87,86,83),width=S)
 for x in range((y//10)%2*8,w+48,16):d.line((x*S,y*S,x*S,(y+10)*S),fill=(87,86,83),width=S)
def box(x,y,a,b):return tuple(round(z*S) for z in (x-a,y-b,x+a,y+b))
def gen(name):
 football=name=='football';rr=np.random.default_rng(2395 if football else 8695);people=[(rr.uniform(8,168),rr.uniform(12,84),rr.uniform(-1.65,1.65),rr.uniform(-.7,.7),((205,42,39) if i%2 else (35,70,190)) if football else tuple(map(int,rr.integers(45,220,3))),rr.uniform(0,6.28)) for i in range(22 if football else 78)];out=[]
 for t in range(n):
  im=(field if football else pav).copy();d=ImageDraw.Draw(im);positions=[]
  for x,y,vx,vy,col,phase in people:
   x+=vx*t+1.4*np.sin(t*.35+phase);y+=vy*t+.7*np.cos(t*.5+phase);positions.append((y,x,(55,55,55) if name=="crowd_mono" else col,phase))
  for y,x,col,phase in sorted(positions):
   solid=name in ("crowd_mono","crowd_color");limb=col if solid else (42,43,48);head=col if solid else (183,140,102)
   stride=1.6*np.sin(t*.8+phase);d.ellipse(box(x+1,y+2,3.5,1.5),fill=(32,82,36) if football else (77,77,74))
   for s in [-1,1]:d.line((round((x+s)*S),round(y*S),round((x+s*stride)*S),round((y+5)*S)),fill=limb,width=S if football else 2*S)
   d.rounded_rectangle(box(x,y-1,2 if football else 2.8,3.2),radius=S,fill=col);d.ellipse(box(x,y-4,1.3 if football else 1.7,1.3 if football else 1.7),fill=head);d.line((round((x-2)*S),round((y-1)*S),round((x-3-stride*.4)*S),round((y+2)*S)),fill=col,width=S)
  if football:d.ellipse(box(18+5*t,46+9*np.sin(t*.22),1.25,1.25),fill=(245,245,235))
  cam=round((t*1.15 if football else t*.35)*S);im=im.crop((cam,0,cam+w*S,h*S)).resize((w,h),Image.Resampling.LANCZOS);out.append(np.asarray(im).tobytes())
 return b''.join(out)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=b.new_page();pg.set_content((r/'lab.html').read_text(),wait_until='load')
 for name in sys.argv[1:] or ['football','crowd']:
  src=gen(name);(r/'sources'/f'{name}.rgb').write_bytes(src);print('encoding baseline',name,flush=True)
  res=pg.evaluate('''([s,w,h,n])=>{let a=Uint8Array.from(atob(s),c=>c.charCodeAt(0)),frames=Array.from({length:n},(_,i)=>a.subarray(i*w*h*3,(i+1)*w*h*3));let e=otEncode(frames,w,h,32,n,1,false,30,false),v=miRepack(shRepack(e.a).a,true);return Array.from(v.a)}''',[base64.b64encode(src).decode(),w,h,n]);a=bytes(res);(r/'baseline'/f'{name}_16.{"ycla" if a[3]==65 else "ycl9"}').write_bytes(a);print(name,len(a),flush=True)
 b.close()
