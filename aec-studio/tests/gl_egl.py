"""Optional Linux Mesa ES3 validation of the exact GLSL used by P12.
Not a WebGL/browser test, nor a physical GPU benchmark. Requires libEGL + numpy.
"""
import ctypes as C, os, re, json
from pathlib import Path
import numpy as np
os.environ.setdefault('EGL_PLATFORM','surfaceless');os.environ.setdefault('LIBGL_ALWAYS_SOFTWARE','1')
e=C.CDLL('libEGL.so.1'); P=C.c_void_p; I=C.c_int; U=C.c_uint; F=C.c_float; B=C.c_ubyte; S=C.c_char_p

def egl(n,r,*a):
 f=getattr(e,n);f.restype=r;f.argtypes=a;return f

def ints(*a):return (I*len(a))(*a)
d=egl('eglGetDisplay',P,P)(None);a=I();b=I();assert egl('eglInitialize',U,P,C.POINTER(I),C.POINTER(I))(d,C.byref(a),C.byref(b));assert egl('eglBindAPI',U,U)(0x30A0)
config=P();count=I();assert egl('eglChooseConfig',U,P,C.POINTER(I),C.POINTER(P),I,C.POINTER(I))(d,ints(0x3033,1,0x3040,0x40,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3038),C.byref(config),1,C.byref(count)) and count.value
surface=egl('eglCreatePbufferSurface',P,P,P,C.POINTER(I))(d,config,ints(0x3057,1280,0x3056,720,0x3038));ctx=egl('eglCreateContext',P,P,P,P,C.POINTER(I))(d,config,None,ints(0x3098,3,0x3038));assert surface and ctx and egl('eglMakeCurrent',U,P,P,P,P)(d,surface,surface,ctx)
proc=egl('eglGetProcAddress',P,S)
def gl(n,r,*a):
 addr=proc(('gl'+n).encode());assert addr,n;return C.CFUNCTYPE(r,*a)(addr)
getstr=gl('GetString',S,U);print('EGL renderer',getstr(0x1F01).decode(),getstr(0x1F02).decode(),flush=True)
create=gl('CreateShader',U,U);source=gl('ShaderSource',None,U,I,C.POINTER(S),P);compile=gl('CompileShader',None,U);getshader=gl('GetShaderiv',None,U,U,C.POINTER(I));shaderlog=gl('GetShaderInfoLog',None,U,I,P,P)
code=(Path(__file__).resolve().parents[1]/'src/gl-preview.js').read_text();program=gl('CreateProgram',U)()
for name,typ in [('VS',0x8B31),('FS',0x8B30)]:
 sh=create(typ);src=re.search(r'const '+name+r'=`(.*?)`;',code,re.S).group(1).encode();s=S(src);source(sh,1,C.byref(s),None);compile(sh);ok=I();getshader(sh,0x8B81,C.byref(ok));log=C.create_string_buffer(4096);shaderlog(sh,4096,None,log);assert ok.value,log.value;gl('AttachShader',None,U,U)(program,sh)
gl('LinkProgram',None,U)(program);ok=I();gl('GetProgramiv',None,U,U,C.POINTER(I))(program,0x8B82,C.byref(ok));log=C.create_string_buffer(4096);gl('GetProgramInfoLog',None,U,I,P,P)(program,4096,None,log);assert ok.value,log.value;gl('UseProgram',None,U)(program)
vao=U();gl('GenVertexArrays',None,I,C.POINTER(U))(1,C.byref(vao));gl('BindVertexArray',None,U)(vao);tex=(U*3)();gl('GenTextures',None,I,C.POINTER(U))(3,tex)
loc=gl('GetUniformLocation',I,U,S);uni=gl('Uniform1i',None,I,I);gl('PixelStorei',None,U,I)(0x0CF5,1);gl('Disable',None,U)(0x0BD0)
for i,n in enumerate([b'Y',b'U',b'V']):uni(loc(program,n),i)
active=gl('ActiveTexture',None,U);bind=gl('BindTexture',None,U,U);param=gl('TexParameteri',None,U,U,I);image=gl('TexImage2D',None,U,I,I,I,I,I,U,U,P);sub=gl('TexSubImage2D',None,U,I,I,I,I,I,U,U,P);read=gl('ReadPixels',None,I,I,I,I,U,U,P);draw=gl('DrawArrays',None,U,I,I);viewport=gl('Viewport',None,I,I,I,I);err=gl('GetError',U)
rng=np.random.default_rng(12345);results=[]
for mode in [0,1,2]:
 for w,h in [(2,2),(6,10),(160,96),(640,360),(1280,720)]:
  viewport(0,0,w,h);uni(loc(program,b'H'),h);uni(loc(program,b'mode'),mode)
  for repeat in [0,1]:
   if mode==2:
    rgb=rng.integers(0,256,(h,w,3),dtype=np.uint8);planes=[rgb,np.zeros((1,1),np.uint8),np.zeros((1,1),np.uint8)];expected=rgb
   else:
    planes=[rng.integers(0,256,(h,w),dtype=np.uint8),rng.integers(0,256,(h//2,w//2),dtype=np.uint8),rng.integers(0,256,(h//2,w//2),dtype=np.uint8)];y=planes[0].astype(np.int32);u=planes[1].repeat(2,0).repeat(2,1).astype(np.int32)-128;v=planes[2].repeat(2,0).repeat(2,1).astype(np.int32)-128
    if mode==1:expected=np.clip(np.stack([(y*256+128+359*v)>>8,(y*256+128-88*u-183*v)>>8,(y*256+128+454*u)>>8],-1),0,255).astype(np.uint8)
    else:expected=np.clip(np.rint(np.stack([y+1.402*v,y-.344136*u-.714136*v,y+1.772*u],-1)),0,255).astype(np.uint8)
   for i,plane in enumerate(planes):
    active(0x84C0+i);bind(0x0DE1,tex[i]);fmt,internal=(0x8D98,0x8D7D) if mode==2 and i==0 else (0x8D94,0x8232);hh,ww=plane.shape[:2]
    if repeat:sub(0x0DE1,0,0,0,ww,hh,fmt,0x1401,plane.ctypes.data)
    else:
     for k,value in [(0x2801,0x2600),(0x2800,0x2600),(0x2802,0x812F),(0x2803,0x812F)]:param(0x0DE1,k,value)
     image(0x0DE1,0,internal,ww,hh,0,fmt,0x1401,plane.ctypes.data)
   draw(4,0,3);out=np.empty((h,w,4),np.uint8);read(0,0,w,h,0x1908,0x1401,out.ctypes.data);assert err()==0
   diff=np.abs(out[::-1,:,:3].astype(np.int32)-expected.astype(np.int32));mx=int(diff.max());assert mx<=(1 if mode==0 else 0),(mode,w,h,mx);assert np.all(out[:,:,3]==255);results.append({'mode':mode,'w':w,'h':h,'pass':repeat,'max':mx,'diff':int(np.count_nonzero(diff))})
print(json.dumps({'status':'PASS','cases':len(results),'results':results}),flush=True)
