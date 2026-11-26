// P14: freestanding integer SIMD kernels. No libc, imports, threads or host I/O.
#include <stdint.h>
#include <wasm_simd128.h>
static inline uint32_t sum4(v128_t v) {
 return (uint32_t)wasm_i32x4_extract_lane(v,0)+(uint32_t)wasm_i32x4_extract_lane(v,1)+(uint32_t)wasm_i32x4_extract_lane(v,2)+(uint32_t)wasm_i32x4_extract_lane(v,3);
}
uint32_t sad16(const uint8_t *a,const uint8_t *b,uint32_t stride,uint32_t limit){
 uint32_t sum=0;
 for(unsigned y=0;y<16;y++){
  v128_t x=wasm_v128_load(a+y*stride), z=wasm_v128_load(b+y*stride);
  v128_t d=wasm_i8x16_sub(wasm_u8x16_max(x,z),wasm_u8x16_min(x,z));
  sum+=sum4(wasm_u32x4_extadd_pairwise_u16x8(wasm_u16x8_extadd_pairwise_u8x16(d)));
  if(sum>=limit)break;
 }
 return sum;
}
uint64_t sse(const uint8_t *a,const uint8_t *b,uint32_t n){
 uint64_t sum=0;uint32_t i=0;
 while(n-i>=16){v128_t v=wasm_i32x4_splat(0);uint32_t stop=i+((n-i>16384)?16384:((n-i)&~15u));
  for(;i<stop;i+=16){v128_t x=wasm_v128_load(a+i),y=wasm_v128_load(b+i);
   v128_t d0=wasm_i16x8_sub(wasm_u16x8_extend_low_u8x16(x),wasm_u16x8_extend_low_u8x16(y));
   v128_t d1=wasm_i16x8_sub(wasm_u16x8_extend_high_u8x16(x),wasm_u16x8_extend_high_u8x16(y));
   v=wasm_i32x4_add(v,wasm_i32x4_dot_i16x8(d0,d0));v=wasm_i32x4_add(v,wasm_i32x4_dot_i16x8(d1,d1));
  }sum+=sum4(v);
 }
 for(;i<n;i++){int d=(int)a[i]-b[i];sum+=(unsigned)(d*d);}return sum;
}
// Natural order YCL WHT, distinct from AECV1 sequency order.
static inline v128_t hrow(v128_t a){
 v128_t b=wasm_i32x4_shuffle(a,a,1,0,3,2);
 v128_t p=wasm_i32x4_add(a,b), q=wasm_i32x4_sub(a,b);
 v128_t t=wasm_i32x4_shuffle(p,q,0,4,2,6);
 v128_t u=wasm_i32x4_shuffle(t,t,2,3,0,1);
 v128_t s=wasm_i32x4_add(t,u),d=wasm_i32x4_sub(t,u);
 return wasm_i32x4_shuffle(s,d,0,1,4,5);
}
static inline void h4(v128_t *a,v128_t *b,v128_t *c,v128_t *d){
 v128_t x=hrow(*a),y=hrow(*b),z=hrow(*c),w=hrow(*d);
 v128_t p=wasm_i32x4_add(x,y),q=wasm_i32x4_sub(x,y),r=wasm_i32x4_add(z,w),s=wasm_i32x4_sub(z,w);
 *a=wasm_i32x4_add(p,r);*b=wasm_i32x4_add(q,s);*c=wasm_i32x4_sub(p,r);*d=wasm_i32x4_sub(q,s);
}
static inline int floor_div(int a,int b){int q=a/b,r=a%b;return q-(r<0);}
void ycl_forward(const uint8_t *src,int32_t *dst,int w,int h,int q){
 for(int y=0;y<h;y+=4)for(int x=0;x<w;x+=4){int32_t block[16];
  for(int j=0;j<4;j++)for(int i=0;i<4;i++){int yy=y+j<h?y+j:h-1,xx=x+i<w?x+i:w-1;block[j*4+i]=src[yy*w+xx];}
  v128_t a=wasm_v128_load(block),b=wasm_v128_load(block+4),c=wasm_v128_load(block+8),d=wasm_v128_load(block+12);h4(&a,&b,&c,&d);
  wasm_v128_store(block,a);wasm_v128_store(block+4,b);wasm_v128_store(block+8,c);wasm_v128_store(block+12,d);
  for(int k=0;k<16;k++)*dst++=floor_div(2*block[k]+q,2*q);
 }
}
void ycl_inverse(const int32_t *src,uint8_t *dst,int w,int h,int q){
 const v128_t vq=wasm_i32x4_splat(q),zero=wasm_i32x4_splat(0),max=wasm_i32x4_splat(255),round=wasm_i32x4_splat(8),hi=wasm_i32x4_splat(4080);
 for(int y=0;y<h;y+=4)for(int x=0;x<w;x+=4){int32_t block[16];v128_t a=wasm_i32x4_mul(wasm_v128_load(src),vq),b=wasm_i32x4_mul(wasm_v128_load(src+4),vq),c=wasm_i32x4_mul(wasm_v128_load(src+8),vq),d=wasm_i32x4_mul(wasm_v128_load(src+12),vq);src+=16;h4(&a,&b,&c,&d);
  v128_t v[4]={a,b,c,d};for(int j=0;j<4;j++){v128_t t=wasm_i32x4_min(wasm_i32x4_max(v[j],zero),hi);t=wasm_i32x4_min(wasm_i32x4_shr(wasm_i32x4_add(t,round),4),max);wasm_v128_store(block+4*j,t);}
  for(int j=0;j<4&&y+j<h;j++)for(int i=0;i<4&&x+i<w;i++)dst[(y+j)*w+x+i]=(uint8_t)block[j*4+i];
 }
}
// YCL residual inverse WHT: predictor plus signed rounded residual, not intra clamp.
uint32_t ycl_apply(const uint8_t *pred,const int32_t *src,uint8_t *dst,int w,int h,int q){
 const v128_t vq=wasm_i32x4_splat(q),mask=wasm_i32x4_splat(15),eight=wasm_i32x4_splat(8),one=wasm_i32x4_splat(1);uint32_t tiles=0;
 for(int y=0;y<h;y+=4)for(int x=0;x<w;x+=4){int32_t block[16];v128_t a=wasm_i32x4_mul(wasm_v128_load(src),vq),b=wasm_i32x4_mul(wasm_v128_load(src+4),vq),c=wasm_i32x4_mul(wasm_v128_load(src+8),vq),d=wasm_i32x4_mul(wasm_v128_load(src+12),vq);src+=16;
  if(!wasm_v128_any_true(wasm_v128_or(wasm_v128_or(a,b),wasm_v128_or(c,d)))){for(int j=0;j<4&&y+j<h;j++)for(int i=0;i<4&&x+i<w;i++){int k=(y+j)*w+x+i;dst[k]=pred[k];}continue;}
  tiles++;h4(&a,&b,&c,&d);v128_t v[4]={a,b,c,d};for(int j=0;j<4;j++){v128_t t=v[j];t=wasm_i32x4_add(wasm_i32x4_shr(t,4),wasm_v128_and(wasm_i32x4_ge(wasm_v128_and(t,mask),eight),one));wasm_v128_store(block+4*j,t);}
  for(int j=0;j<4&&y+j<h;j++)for(int i=0;i<4&&x+i<w;i++){int k=(y+j)*w+x+i,v=(int)pred[k]+block[j*4+i];dst[k]=v<0?0:v>255?255:v;}
 }return tiles;
}
