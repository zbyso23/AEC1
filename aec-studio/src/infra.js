// Bounded RPC lane. One active job per worker; ownership of transferable data is explicit.
class Diagnostics {
 constructor(limit=500){this.limit=limit;this.events=[];this.counts={};this.level='trace';this.seq=0;this.dropped=0;this.started=performance.now()}
 record(type,detail={}){this.counts[type]=(this.counts[type]||0)+1;if(this.level==='off'&&!/error|fail/i.test(type))return;if(this.level==='stats'&&!/error|fail|probe|cancel/i.test(type))return;this.events.push({seq:++this.seq,ms:Math.round((performance.now()-this.started)*100)/100,type,detail});if(this.events.length>this.limit){this.events.shift();this.dropped++}}
 snapshot(){return {level:this.level,counts:{...this.counts},dropped:this.dropped,events:this.events.slice()}}
}
function blobWorker(source){const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));try{return new Worker(url)}finally{URL.revokeObjectURL(url)}}
class WorkerLane {
 constructor(factory,diag,{limit=8,timeout=30000}={}){this.factory=factory;this.diag=diag;this.limit=limit;this.timeout=timeout;this.queue=[];this.active=null;this.seq=0;this.closed=false;this.stats={completed:0,failed:0,cancelled:0,bytesIn:0,bytesOut:0,peakQueue:0};this.spawn()}
 spawn(){this.worker=this.factory();const w=this.worker;w.onmessage=({data:m})=>{if(w!==this.worker||!this.active||m.id!==this.active.id)return;const a=this.active;if(m.progress){this.diag.record('worker.progress',{id:a.id,cmd:a.cmd,...m.progress});this.onProgress?.(m.progress);return}this.stats.bytesOut+=m.result?.buffer?.byteLength||0;this.finish(m.error?Object.assign(Error(m.error),{code:m.code,workerStack:m.stack}):null,m.result)};w.onerror=e=>{if(w===this.worker)this.reset(Error(e.message||'Worker error'))};w.onmessageerror=()=>{if(w===this.worker)this.reset(Error('Worker message error'))}}
 call(cmd,extra={},transfer=[]){if(this.closed)return Promise.reject(Error('Lane closed'));if(this.queue.length+(this.active?1:0)>=this.limit)return Promise.reject(Error('Queue full'));return new Promise((resolve,reject)=>{this.queue.push({id:++this.seq,cmd,extra,transfer,resolve,reject,queued:performance.now()});this.stats.peakQueue=Math.max(this.stats.peakQueue,this.queue.length);this.pump()})}
 pump(){if(this.closed||this.active||!this.queue.length)return;const a=this.active=this.queue.shift();a.start=performance.now();a.timer=setTimeout(()=>this.reset(Error('Worker timeout: '+a.cmd)),this.timeout);this.diag.record('worker.start',{id:a.id,cmd:a.cmd,waitMs:a.start-a.queued});try{const bytes=a.transfer.reduce((n,b)=>n+(b.byteLength||0),0);this.worker.postMessage({id:a.id,cmd:a.cmd,...a.extra},a.transfer);this.stats.bytesIn+=bytes}catch(e){this.finish(e)}}
 finish(error,result){const a=this.active;if(!a)return;clearTimeout(a.timer);this.active=null;this.stats[error?'failed':'completed']++;this.diag.record(error?'worker.error':'worker.done',{id:a.id,cmd:a.cmd,ms:performance.now()-a.start,error:error?.message,code:error?.code,stack:error?.workerStack||error?.stack});error?a.reject(error):a.resolve(result);this.pump()}
 reset(error=Error('Cancelled'),restart=true){this.worker?.terminate();if(this.active){clearTimeout(this.active.timer);this.active.reject(error);this.active=null;this.stats.cancelled++}for(const a of this.queue){a.reject(error);this.stats.cancelled++}this.queue=[];this.diag.record('worker.cancel',{error:error.message});if(restart&&!this.closed){try{this.spawn()}catch(e){this.closed=true;this.diag.record('worker.error',{error:String(e)})}}}
 close(){this.closed=true;this.reset(Error('Lane closed'),false)}
 snapshot(){return {...this.stats,queued:this.queue.length,active:this.active?.cmd||null,limit:this.limit,closed:this.closed}}
}
class BufferPool {
 constructor(limit=32*1024*1024){this.limit=limit;this.free=new Map();this.held=0;this.stats={allocated:0,reused:0,discarded:0}}
 take(size){if(!Number.isSafeInteger(size)||size<=0||size>this.limit)throw Error('Invalid buffer size');const list=this.free.get(size);if(list?.length){this.held-=size;this.stats.reused++;const b=list.pop();if(!list.length)this.free.delete(size);return b}this.stats.allocated++;return new ArrayBuffer(size)}
 release(b){if(!(b instanceof ArrayBuffer)||!b.byteLength||this.held+b.byteLength>this.limit){this.stats.discarded++;return false}const size=b.byteLength,list=this.free.get(size)||[];if(list.includes(b))throw Error('Duplicate buffer release');list.push(b);this.free.set(size,list);this.held+=size;return true}
 snapshot(){return {...this.stats,retainedBytes:this.held,limit:this.limit}}
}
if(typeof module!=='undefined')module.exports={Diagnostics,WorkerLane,BufferPool};
