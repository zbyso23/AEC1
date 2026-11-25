from pathlib import Path
import re
root=Path(__file__).parent
base=(root/'baseline'/'base.html').read_text()
kg=(root/'baseline'/'key.js').read_text()
enc=next(l for l in kg.splitlines() if l.startswith('function kgEncode'))
enc=enc.replace('kgEncode(', 'rpEncode(').replace('fps=30){','fps=30,policy=2){').replace('stats={tiles:0,skips:0,interp:0}', 'stats={tiles:0,skips:0,interp:0,local:0},prev=null,repairs=0').replace('best=null;for(let v of hpSearch(ps[0],ref[0],w,h,profile))','best=null;let vs=hpSearch(ps[0],ref[0],w,h,profile);for(let v of vs)')
old="if(cut||costly||refresh){key=true;reason=cut?'cut':refresh?'quality':'cost'}"
new="""if(cut){key=true;reason='cut'}else if(refresh||costly||(policy===2&&i-last>=4&&!rpGuard(ps,best,intra,prev,ref))){let lim=2*dI+.5*ps.reduce((s,p)=>s+p.length,0),D=e=>ps.reduce((s,p,c)=>s+hpSSE(p,e.planes[c]),0),alts=[best];for(let v of vs)for(let [t,s] of [[2,2],[1,1],[0,0]]){alts.push(hpFrame(ps,ref,w,h,qy,qc,t,s,v,intras,profile));if(policy>=2)for(let weight of [1,4])alts.push(rpFrame(ps,ref,w,h,qy,qc,t,s,v,intras,profile,true,weight))}let ok=alts.filter(e=>D(e)<=lim&&e.b.length<intra.b.length&&(policy!==2||rpGuard(ps,e,intra,prev,ref)));if(ok.length){ok.sort((a,b)=>a.b.length-b.b.length||D(a)-D(b));if(policy===1)ok.sort((a,b)=>a.cost-b.cost);best=ok[0];repairs++}else{key=true;reason=refresh?'quality':costly?'cost':'guard'}}"""
assert old in enc
enc=enc.replace(old,new).replace('ref=best.planes;','ref=best.planes;prev=ps;').replace('stats[k]+=best.stats[k]','stats[k]+=best.stats[k]||0').replace("xmagic('YCL3')","xmagic('YCL4')").replace('return {a,keys,reasons,reconstructed,stats}', 'return {a,keys,reasons,reconstructed,stats,repairs}')
# policy 3 = ablation, local repair without extra color/temporal guard; policy 1 reproduces previous experiment.
parse=next(l for l in kg.splitlines() if l.startswith('function kgParse')).replace('kgParse(','rpParse(').replace("xcheck(r,'YCL3')","xcheck(r,'YCL4')")
pkt=next(l for l in kg.splitlines() if l.startswith('function kgPacket')).replace('kgPacket(','rpPacket(').replace('![0,2,3].includes(op)','![0,2,3,4].includes(op)').replace('let u=xreader(a),z=slReadChunks(u,N);u.end();','let u=xreader(a),map=op===4?u.take(Math.ceil(N/128)):null;if(map){let count=N/16,rem=count%8;if(rem&&(map[map.length-1]>>rem))throw Error("YCL4 map padding");let ones=0;for(let i=0;i<count;i++)ones+=(map[i>>3]>>(i&7))&1;if(!ones||ones===count)throw Error("YCL4 map modes")}let z=slReadChunks(u,N);u.end();').replace('let d=hpApply(hpPredict(ref[c],pw,ph,dx,dy,c?8:4,filter&&!c),z,pw,ph,qq);','let pred=hpPredict(ref[c],pw,ph,dx,dy,c?8:4,filter&&!c),d=map?rpApply(pred,z,map,pw,ph,qq):hpApply(pred,z,pw,ph,qq);')
seek=next(l for l in kg.splitlines() if l.startswith('function kgSeek')).replace('kgSeek','rpSeek').replace('kgPacket','rpPacket')
dec=next(l for l in kg.splitlines() if l.startswith('function kgDecode')).replace('kgDecode','rpDecode').replace('kgParse','rpParse').replace('kgPacket','rpPacket')
# optimize mixed reconstruction: avoid computing residual for intra twice, later native port.
js=(root/'repair.js').read_text().split('// GENERATED')[0]+'\n// GENERATED from YCL3\n'+'\n'.join([enc,parse,pkt,seek,dec])+'\n'+(root/'ui.js').read_text()
(root/'repair.js').write_text(js)
panel=(root/'panel.html').read_text()
html=base.replace('</script>\n</html>', '</script>\n'+panel+'\n<script>\n'+js+'\n</script>\n</html>')
assert len(html)>len(base) and html.count('id="rpRun"')==1
(root/'lab.html').write_text(html)
