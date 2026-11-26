"""Independent GLSL ES 3.0 execution through Mesa EGL (not a browser or hardware benchmark)."""
import ctypes as C, os, re, json
from pathlib import Path
import numpy as np
os.environ.setdefault('EGL_PLATFORM','surfaceless');os.environ.setdefault('LIBGL_ALWAYS_SOFTWARE','1')
e=C.CDLL('libEGL.so.1'); P=C.c_void_p; I=C.c_int; U=C.c_uint; S=C.c_char_p
def bind(name,ret,*args):
 f=getattr(e,name);f.restype=ret;f.argtypes=args;return f
getdisplay=bind('eglGetDisplay',P,P);init=bind('eglInitialize',U,P,C.POINTER(I),C.POINTER(I));api=bind('eglBindAPI',U,U);choose=bind('eglChooseConfig',U,P,C.POINTER(I),C.POINTER(P),I,C.POINTER(I));surface=bind('eglCreatePbufferSurface',P,P,P,C.POINTER(I));context=bind('eglCreateContext',P,P,P,P,C.POINTER(I));current=bind('eglMakeCurrent',U,P,P,P,P);proc=bind('eglGetProcAddress',P,S)
def arr(*v):return (I*len(v))(*v)
d=getdisplay(None);ma=I();mi=I();assert init(d,C.byref(ma),C.byref(mi)), 'EGL init';assert api(0x30A0);cfg=P();num=I();assert choose(d,arr(0x3033,1,0x3040,0x40,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3038),C.byref(cfg),1,C.byref(num)) and num.value
surf=surface(d,cfg,arr(0x3057,1280,0x3056,720,0x3038));ctx=context(d,cfg,None,arr(0x3098,3,0x3038));assert surf and ctx and current(d,surf,surf,ctx),'ES3 context'
def gl(name,ret,*args):
 f=proc(name.encode());assert f,name;return C.CFUNCTYPE(ret,*args)(f)
string=gl('glGetString',S,U);print('renderer',string(0x1F01).decode(),'version',string(0x1F02).decode(),flush=True)
create=gl('glCreateShader',U,U);source=gl('glShaderSource',None,U,I,C.POINTER(S),C.POINTER(I));compile=gl('glCompileShader',None,U);get=gl('glGetShaderiv',None,U,U,C.POINTER(I));info=gl('glGetShaderInfoLog',None,U,I,C.POINTER(I),P)
text=(Path(__file__).resolve().parents[1]/'src/gl-renderer.js').read_text();sh=[]
for kind,name in [(0x8B31,'vertex'),(0x8B30,'fragment')]:
 src=re.search(r'const '+name+r'=`(.*?)`;',text,re.S).group(1).encode();s=create(kind);p=S(src);source(s,1,C.byref(p),None);compile(s);ok=I();get(s,0x8B81,C.byref(ok));msg=C.create_string_buffer(4096);info(s,len(msg),None,msg);assert ok.value,msg.value;sh.append(s)
program=gl('glCreateProgram',U)();attach=gl('glAttachShader',None,U,U)
for s in sh:attach(program,s)
gl('glLinkProgram',None,U)(program);ok=I();gl('glGetProgramiv',None,U,U,C.POINTER(I))(program,0x8B82,C.byref(ok));msg=C.create_string_buffer(4096);gl('glGetProgramInfoLog',None,U,I,C.POINTER(I),P)(program,len(msg),None,msg);assert ok.value,msg.value;gl('glUseProgram',None,U)(program)
vao=U();gl('glGenVertexArrays',None,I,C.POINTER(U))(1,C.byref(vao));gl('glBindVertexArray',None,U)(vao);gl('glDisable',None,U)(0x0BD0);gl('glPixelStorei',None,U,I)(0x0CF5,1)
loc=gl('glGetUniformLocation',I,U,S);uni=gl('glUniform1i',None,I,I);tex=(U*3)();gl('glGenTextures',None,I,C.POINTER(U))(3,tex);active=gl('glActiveTexture',None,U);bindtex=gl('glBindTexture',None,U,U);param=gl('glTexParameteri',None,U,U,I);image=gl('glTexImage2D',None,U,I,I,I,I,I,U,U,P);sub=gl('glTexSubImage2D',None,U,I,I,I,I,I,U,U,P);viewport=gl('glViewport',None,I,I,I,I);draw=gl('glDrawArrays',None,U,I,I);read=gl('glReadPixels',None,I,I,I,I,U,U,P);err=gl('glGetError',U)
rng=np.random.default_rng(42);rows=[]
for w,h in [(18,10),(320,180),(1280,720)]:
 viewport(0,0,w,h);uni(loc(program,b'height'),h);planes=[]
 for i in range(3):
  tw,th=(w,h) if i==0 else (w//2,h//2);a=rng.integers(0,256,(th,tw),dtype=np.uint8);planes.append(a);active(0x84C0+i);bindtex(0x0DE1,tex[i]);param(0x0DE1,0x2801,0x2600);param(0x0DE1,0x2800,0x2600);param(0x0DE1,0x2802,0x812F);param(0x0DE1,0x2803,0x812F);uni(loc(program,[b'yTex',b'uTex',b'vTex'][i]),i);image(0x0DE1,0,0x8232,tw,th,0,0x8D94,0x1401,None);sub(0x0DE1,0,0,0,tw,th,0x8D94,0x1401,a.ctypes.data)
 y=planes[0].astype(np.int32);u,v=[a.astype(np.int32).repeat(2,0).repeat(2,1)-128 for a in planes[1:]]
 for k in (0,1):
  uni(loc(program,b'kind'),k);draw(4,0,3);buf=np.empty((h,w,4),dtype=np.uint8);read(0,0,w,h,0x1908,0x1401,buf.ctypes.data);assert err()==0;assert np.all(buf[:,:,3]==255)
  if k:ref=np.stack([(y*256+128+359*v)>>8,(y*256+128-88*u-183*v)>>8,(y*256+128+454*u)>>8],axis=-1)
  else:ref=np.stack([np.rint(y+1.402*v),np.rint(y-.344136*u-.714136*v),np.rint(y+1.772*u)],axis=-1)
  delta=np.abs(buf[::-1,:,:3].astype(np.int32)-np.clip(ref,0,255).astype(np.int32));r={'w':w,'h':h,'codec':'YCL' if k else 'AECV1','maxError':int(delta.max()),'differentChannels':int(np.count_nonzero(delta))};assert r['maxError']<=(0 if k else 1),r;rows.append(r)
print(json.dumps(rows,indent=2));print('ES3 shader parity PASS')
