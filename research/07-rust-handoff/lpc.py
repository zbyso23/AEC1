"""LPR1 isolated lossless PCM16 predictor experiment. Not an ATM/ORC instruction."""
import struct,zlib,math
import numpy as np
BLOCK=1024; MAX_N=48_000*60

def pred(x,i,c):
    return (sum(int(x[i-j-1])*int(v) for j,v in enumerate(c))+2048)//4096

def residual(x,c):
    return [int(x[i])-pred(x,i,c) for i in range(len(c),len(x))]

def fold(v):return 2*v if v>=0 else -2*v-1

def fit(x,n):
    a=np.column_stack([x[n-j-1:len(x)-j-1] for j in range(n)]).astype(float)
    b=x[n:].astype(float)
    c=np.linalg.lstsq(a,b,rcond=1e-5)[0]
    return [int(v) for v in np.clip(np.rint(c*4096),-32768,32767)]

def rice_pack(vs,k):
    bits=sum((v>>k)+1+k for v in vs);b=bytearray((bits+7)//8);p=0
    for v in vs:
        p+=v>>k;b[p>>3]|=1<<(7-(p&7));p+=1
        for j in range(k-1,-1,-1):
            if v>>j&1:b[p>>3]|=1<<(7-(p&7))
            p+=1
    return struct.pack('<I',bits)+b

def rice_read(b,n,k):
    if len(b)<4:raise ValueError('Rice header')
    bits,=struct.unpack_from('<I',b);a=b[4:];p=0
    if bits>n*(65536+17) or len(a)!=(bits+7)//8 or bits%8 and a[-1]&((1<<(8-bits%8))-1):raise ValueError('Rice bounds')
    def bit():
        nonlocal p
        if p>=bits:raise ValueError('Rice truncated')
        r=a[p>>3]>>(7-(p&7))&1;p+=1;return r
    z=[]
    for _ in range(n):
        q=0
        while not bit():
            q+=1
            if q>65536:raise ValueError('Rice unary cap')
        v=q<<k
        for j in range(k-1,-1,-1):v|=bit()<<j
        z.append(v//2 if not v&1 else -(v//2)-1)
    if p!=bits:raise ValueError('Rice trailing')
    return z

def encode(x,lpc=True):
    x=np.asarray(x,dtype='<i2');n=len(x)
    if not 0<n<=MAX_N:raise ValueError('PCM size')
    parts=[b'LPR1'+struct.pack('<I',n)];stats={}
    for off in range(0,n,BLOCK):
        a=x[off:off+BLOCK];best=b'\xff'+a.tobytes();tag='RAW'
        candidates=[('RICE0',[]),('D1',[4096]),('D2',[8192,-4096])]
        if lpc:
            for order in [4,8,12]:
                if len(a)>2*order:candidates.append(('LPC'+str(order),fit(a,order)))
        for name,c in candidates:
            if len(c)>=len(a):continue
            z=list(map(fold,residual(a,c)));k,bits=min(((k,sum((v>>k)+1+k for v in z)) for k in range(16)),key=lambda a:a[1]);size=2+4*len(c)+4+(bits+7)//8
            if size>=len(best) or any(v>>k>65536 for v in z):continue
            best=bytes([len(c),k])+struct.pack('<'+'h'*len(c),*c)+a[:len(c)].tobytes()+rice_pack(z,k);tag=name
        parts.append(struct.pack('<II',len(best),zlib.crc32(best))+best);stats[tag]=stats.get(tag,0)+1
    return b''.join(parts),stats

def decode(b):
    if len(b)<8 or b[:4]!=b'LPR1':raise ValueError('magic')
    n,=struct.unpack_from('<I',b,4);p=8;out=[]
    if not 0<n<=MAX_N:raise ValueError('size')
    while len(out)<n:
        m=min(BLOCK,n-len(out))
        if p+8>len(b):raise ValueError('block header')
        length,crc=struct.unpack_from('<II',b,p);p+=8
        if not 1<=length<=1+2*m or p+length>len(b):raise ValueError('block length')
        v=b[p:p+length];p+=length
        if zlib.crc32(v)!=crc:raise ValueError('CRC')
        if v[0]==255:
            if length!=1+2*m:raise ValueError('raw length')
            a=list(struct.unpack('<'+'h'*m,v[1:]))
        else:
            o=v[0]
            if o not in (0,1,2,4,8,12) or o>=m or length<6+4*o or v[1]>15:raise ValueError('predictor')
            c=struct.unpack_from('<'+'h'*o,v,2);a=list(struct.unpack_from('<'+'h'*o,v,2+2*o));z=rice_read(v[2+4*o:],m-o,v[1])
            for r in z:
                s=pred(a,len(a),c)+r
                if not -32768<=s<=32767:raise ValueError('PCM overflow')
                a.append(s)
        out.extend(a)
    if p!=len(b):raise ValueError('trailing')
    return np.asarray(out,dtype='<i2')
