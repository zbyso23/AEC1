// Native AEE7-compatible research baseline. Full signed INT16 extension.
namespace ae7 {
struct Canon {
 array<B,256> len{}; array<uint32_t,256> codes{}; array<uint16_t,1024> lut{};
 array<unsigned,25> first{},count{},start{}; array<B,256> symbols{};
 void build(){
#ifdef AEC_FAST_CANON
 unsigned total=0;for(auto l:len){need(l<=24);if(l)++count[l];}unsigned c=0;for(unsigned l=1;l<=24;++l){c=(c+count[l-1])*2;first[l]=c;start[l]=total;need(c+count[l]<=(1u<<l));total+=count[l];}need(total==0||(total==1?count[1]==1:c+count[24]==(1u<<24)));auto pos=start;for(unsigned s=0;s<256;++s){unsigned l=len[s];if(!l)continue;unsigned i=pos[l]++,v=first[l]+i-start[l];codes[s]=v;symbols[i]=s;if(l<=10)fill_n(lut.begin()+(v<<(10-l)),1u<<(10-l),uint16_t((l<<8)|s));}
#else
unsigned total=0;for(auto l:len){need(l<=24);if(l)++count[l];}unsigned c=0;for(unsigned l=1;l<=24;++l){c=(c+count[l-1])*2;first[l]=c;start[l]=total;need(c+count[l]<=(1u<<l));for(unsigned s=0;s<256;++s)if(len[s]==l){unsigned v=c+total-start[l];codes[s]=v;symbols[total++]=s;if(l<=10)fill_n(lut.begin()+(v<<(10-l)),1u<<(10-l),uint16_t((l<<8)|s));}}need(total==0||(total==1?count[1]==1:c+count[24]==(1u<<24)));
#endif
 }
 static Canon fromhist(const Hist&h){Canon b;struct N{int a,b,s;};array<N,511> nodes{};using Q=pair<uint32_t,int>;priority_queue<Q,vector<Q>,greater<Q>> q;for(int s=0;s<256;s++)if(h[s]){nodes[s]={-1,-1,s};q.emplace(h[s],s);}int id=256;if(q.size()==1)b.len[q.top().second]=1;else if(!q.empty()){while(q.size()>1){auto [a,x]=q.top();q.pop();auto [z,y]=q.top();q.pop();nodes[id]={x,y,-1};q.emplace(a+z,id++);}auto walk=[&](auto&&self,int i,int d)->void{auto n=nodes[i];if(n.s>=0)b.len[n.s]=d;else{self(self,n.a,d+1);self(self,n.b,d+1);}};walk(walk,q.top().second,0);}b.build();return b;}
 void table(vector<B>&o)const{unsigned n=count_if(len.begin(),len.end(),[](B x){return x!=0;});o.push_back(n);o.push_back(n>>8);for(int s=0;s<256;s++)if(len[s]){o.push_back(s);o.push_back(len[s]);}}
 static Canon read(Bytes p,size_t&i){need(i<=p.size()&&p.size()-i>=2);unsigned n=p[i]|unsigned(p[i+1])<<8;i+=2;need(n<=256&&p.size()-i>=2*n);Canon b;int prev=-1;for(unsigned j=0;j<n;j++){int s=p[i++];B l=p[i++];need(s>prev&&l&&l<=24);b.len[s]=l;prev=s;}b.build();return b;}
 B get(R&r,size_t&left)const{auto e=lut[r.peek(10)];if(e){unsigned l=e>>8;need(l<=left);r.drop(l);left-=l;return B(e);}unsigned v=0;for(unsigned l=1;l<=24;l++){need(left);--left;v=v*2+r.get(1);if(v>=first[l]&&v-first[l]<count[l])return symbols[start[l]+v-first[l]];}throw Err{ECS6_CORRUPT};}
};
static void var(vector<B>&o,uint32_t n){while(n>=128){o.push_back(B(n)|128);n>>=7;}o.push_back(n);}
static vector<B> pack(span<const int16_t>x){vector<B>o;o.reserve(x.size());for(size_t i=0;i<x.size();){int v=x[i++];if(v) var(o,v>0?2*v-1:-2*v);else{size_t a=i-1;while(i<x.size()&&!x[i])++i;o.push_back(0);var(o,i-a);}}return o;}
static vector<B> huff(Bytes p,bool ctx){array<Hist,2> h{};unsigned k=0;for(B v:p){++h[k][v];k=ctx&&v;}array<Canon,2>b;vector<B>o;for(unsigned j=0;j<1u+ctx;j++){b[j]=Canon::fromhist(h[j]);b[j].table(o);}W w;size_t bits=0;k=0;for(B v:p){unsigned l=b[k].len[v];w.put(b[k].codes[v],l);bits+=l;k=ctx&&v;}put32(o,bits);auto z=w.finish();o.insert(o.end(),z.begin(),z.end());return o;}
static vector<B> encode(span<const int16_t>x,int policy=2,size_t block=65536){auto p=pack(x);vector<B>o={'A','E','E','7'};put32(o,p.size());put32(o,crc(p)^0xffffffffu);for(size_t i=0;i<p.size();i+=block){auto s=Bytes(p).subspan(i,min(block,p.size()-i));vector<B>best(s.begin(),s.end());B m=0;for(int k=1;k<=policy;k++){auto z=huff(s,k==2);if(z.size()<best.size()){best=move(z);m=k;}}o.push_back(m);put32(o,best.size());o.insert(o.end(),best.begin(),best.end());}return o;}
struct Parts{size_t packed=0,headers=12,models=0,payload=0;};
// Decode the packed byte sequence directly into the caller's transactional scratch buffer.
static Parts decode(Bytes p,Out out,size_t block=65536){need(p.size()>=12&&p[0]=='A'&&p[1]=='E'&&p[2]=='E'&&p[3]=='7');size_t n=u32(p,4);need(n<=3*out.size());uint32_t target=u32(p,8),c=0xffffffffu,acc=0;unsigned shift=0;bool run=false;size_t at=0,i=12;Parts stat;stat.packed=n;
 auto byte=[&](B v){c=crc(Bytes(&v,1),c);need(shift<=14);acc|=uint32_t(v&127)<<shift;if(v&128){shift+=7;need(shift<=14);return;}need(!shift||(v&127));uint32_t a=acc;acc=shift=0;if(run){need(a&&a<=out.size()-at);fill_n(out.begin()+at,a,0);at+=a;run=false;}else if(!a)run=true;else{need(a<=65536&&at<out.size());out[at++]=a&1?int((a+1)/2):-int(a/2);}};
 for(size_t off=0;off<n;off+=block){size_t len=min(block,n-off);need(i<p.size());unsigned m=p[i++];size_t z=u32(p,i);i+=4;need(m<=2&&z&&z<=len&&z<=p.size()-i);auto s=p.subspan(i,z);i+=z;stat.headers+=5;if(!m){need(z==len);stat.payload+=z;for(B v:s)byte(v);}else{size_t j=0;array<Canon,2>b;b[0]=Canon::read(s,j);if(m==2)b[1]=Canon::read(s,j);stat.models+=j;size_t bits=u32(s,j);j+=4;stat.headers+=4;need(bits<=24*len&&(bits+7)/8==s.size()-j);stat.payload+=s.size()-j;if(bits%8)need(!(s.back()&((1u<<(8-bits%8))-1)));R r(s.subspan(j));size_t left=bits;unsigned k=0;for(size_t q=0;q<len;q++){B v=b[k].get(r,left);byte(v);k=m==2&&v;}need(!left);}}
 need(i==p.size()&&at==out.size()&&!run&&!shift&&(c^0xffffffffu)==target);return stat;}
}
