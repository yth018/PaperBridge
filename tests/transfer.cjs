const assert=require('node:assert/strict'),{resolveObjectURL}=require('node:buffer');
const {app,canvasPixels}=require('./runtime.cjs');
const {Worker}=require('node:worker_threads');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let workers=0,closed=0,rev=0,rxSeq=0,outOfOrder=0;
class Bridge{
 constructor(url){
  workers++;
  const blob=resolveObjectURL(url);
  this.init=blob.text().then(code=>{
   if(this.closed)return;
   const head="const {parentPort}=require('node:worker_threads');globalThis.self=globalThis;globalThis.exports=undefined;globalThis.module=undefined;globalThis.postMessage=d=>parentPort.postMessage(d);parentPort.on('message',data=>self.onmessage({data}));";
   this.w=new Worker(head+'require("node:vm").runInThisContext('+JSON.stringify(code)+')',{eval:true});
   this.w.on('message',data=>{
    const emit=()=>{if(data.seq){if(data.seq<rxSeq)outOfOrder++;rxSeq=data.seq} this.onmessage({data})};
    if(data.seq&&data.seq%4===1)setTimeout(emit,15);else emit()
   });
   this.w.on('error',err=>{console.error(err);this.onerror(err)})
  })
 }
 terminate(){closed++;this.closed=true;this.w?.terminate()}
 postMessage(job,transfer){this.init.then(()=>{if(!this.closed)this.w.postMessage(job,transfer)})}
}
async function until(fn){
 for(let i=0;i<1200&&!fn();i++)await sleep(2);
 assert(fn(),'timeout')
}

(async()=>{
 const tx=await app(false,{Worker:Bridge,version:process.env.TX||'2.2'});
 const rx=await app(true,{Worker:Bridge,version:process.env.RX||'2.2'});
 const {c,context,pixels}=canvasPixels(tx);

 let drawCount=0;
 context.drawImage=(canvas,x,y,w,h)=>{
   const {data,width:n}=tx.imageCanvas.img;
   drawCount++;
   const dest=new Uint32Array(pixels().buffer),p=new Uint32Array(data.buffer),u=w/n;
   assert(Number.isInteger(u));assert.equal(context.imageSmoothingEnabled,false);
   for(let i=0;i<n;i++){
    const line=(y+i*u)*c.width+x;
    for(let j=0;j<n;j++)dest.fill(p[i*n+j],line+j*u,line+(j+1)*u);
    for(let dy=1;dy<u;dy++)dest.copyWithin(line+dy*c.width,line,line+w);
   }
 };

 let time=0;
 const settime=(dt)=>{time+=dt;tx.tick(time)};
 const shots=[];
 let stopped=0;
 rx.sandbox.navigator.mediaDevices.getUserMedia=async opts=>{
   shots.push(opts.video);
   if(opts.video.frameRate?.ideal===60)throw Object.assign(Error(),{name:'OverconstrainedError'});
   return {getTracks:()=>[{stop:()=>stopped++}],getVideoTracks:()=>[{getSettings:()=>({deviceId:'test',frameRate:30})}]};
 };
 rx.sandbox.performance={now:()=>time};
 rx.e.video.play=async()=>{};
 await rx.openCamera();
 assert.equal(shots.length,1);
 assert.equal(shots[0].height.ideal,1080);
 assert.equal(shots[0].frameRate.ideal,30);
 if(process.env.LOCAL){tx.sandbox.Worker=undefined;tx.sandbox.setTimeout=setTimeout;tx.sandbox.clearTimeout=clearTimeout}
 const dual=!process.env.MONO;(dual?tx.e.colorTrial:tx.e.quick).click();assert(tx.e.fountain.checked);assert.equal(tx.e.rate.value,10);assert.equal(tx.e.cadence.value,'auto');
 const size=Number(process.env.SIZE||1200);
 if(true)tx.e.density.children.find(b=>b.dataset.v===size).onclick();
 await (process.env.LONG?tx.e.longTrial:tx.e.trial).click();const src=tx.source();
 console.log('transfer',src.size,src.n,src.groups,src.len);
 assert.equal(src.size,size);assert(src.fountain);assert.equal(tx.e.repairRow.hidden,false);
 assert(tx.e.groupRow.hidden);
 assert.match(tx.e.estimate.textContent,new RegExp((size*(dual?80:40)/1024).toFixed(2)));


 await until(()=>tx.readyPages()===tx.capacity());console.log(tx.e.txBuffer.textContent,tx.e.txCost.textContent);
 assert.equal(tx.z().jobs.length,process.env.LOCAL?0:2);
 let side=1080;
 const sampled=new Set();
 rx.e.video.videoWidth=1920;rx.e.video.videoHeight=1080;
 rx.sandbox.Date={now:()=>time+9999999999999};
 rx.imageCanvas.drawImage=(video,x,y,w,h,dx,dy,W,H)=>{
   assert.equal(x,420);assert.equal(y,0);assert.equal(w,1080);assert.equal(h,1080);
   assert.equal(W,H);
   assert(W===1080 || (W===944 && rx.e.rxAuto?.checked),'unexpected camera sampling width '+W);
   sampled.add(W);side=W;
 };
 rx.imageCanvas.getImageData=(x0,y0,width,height)=>{
   assert.equal(width,side);assert.equal(height,side);
   const view=new Uint8ClampedArray(4*side*side);
   const src=new Uint32Array(pixels().buffer),dst=new Uint32Array(view.buffer);
   dst.fill(0xffffffff);
   const margin=Math.round(100*side/1080),span=side-2*margin;
   for(let y=margin;y<side-margin;y++)for(let x=margin;x<side-margin;x++)
     dst[y*side+x]=src[Math.floor((y-margin)*c.width/span)*c.width+Math.floor((x-margin)*c.width/span)];
   return {data:view}
 };

 if(process.env.FAIL){tx.sandbox.setTimeout=setTimeout;tx.sandbox.clearTimeout=clearTimeout;tx.applyFallback()}
 const ready=()=>rx.pool().length===2&&rx.pool().every(z=>z.ready);
 await until(ready);
 assert.match(rx.engineLabel(),/WASM/);
 rx.pushFrame();rx.stop();await sleep(60);assert(!rx.box());
 await rx.openCamera();await until(ready);
 rx.e.engine.value='classic';await rx.e.engine.onchange();assert.equal(rx.pool().length,0);assert.equal(rx.engineLabel(),'兼容模式');
 rx.e.engine.value='auto';await rx.e.engine.onchange();await until(ready);
 tx.e.rate.onchange({target:{value:process.env.RATE||10}});
 tx.e.toggle.click();
 for(let i=0;i<3000&&!rx.e.save.href;i++){
   if(tx.readyPages()<2)await until(()=>tx.readyPages()>=2);
   settime(1000/Number(process.env.FPS||30));
   if(process.env.SWITCH&&(i===12||i===33)){
     const last=tx.view()[0],have=rx.box().have;
     tx.e.spectrum.onchange({target:{value:i===12?'mono':'dual'}});
     assert.equal(rx.box().have,have);
     assert(Math.abs(tx.view()[0]-last)<8);
     await until(()=>tx.readyPages()>=2)
   }
   if(i%30>=23)continue;
   if(!rx.pool().some(x=>!x.busy))await until(()=>rx.e.save.href||rx.pool().some(x=>!x.busy));
   if(rx.e.save.href)break;
   rx.pushFrame();
 }
 await until(()=>rx.e.save.href);
 console.log('worker pipeline',workers,closed,outOfOrder,drawCount,[...sampled],tx.e.realRate.textContent,tx.e.txBuffer.textContent,tx.e.txCost.textContent);
 assert(sampled.has(1080));
 assert(drawCount>=src.n/(dual?2:1));
 tx.e.change.click();
 assert(outOfOrder>0);assert.equal(workers,closed);assert.equal(rx.pool().length,0);
 assert.match(rx.e.summaryLine.textContent,/WASM/);
 assert.equal(rx.e.save.download,process.env.LONG?'纸桥长测.csv':'纸桥测速.csv');assert(rx.box().frames.some(f=>rx.Relay.parse(f).round>0));
 assert.equal(rx.box().have,src.n);assert.equal(rx.db.size,0);
 assert.match(rx.e.summaryLine.textContent,/喷泉/);
 console.log('used repair symbols',rx.box().frames.filter(f=>rx.Relay.parse(f).round>0).length);
 assert(rx.e.summaryLine.textContent.includes("1920"));assert(!rx.e.summaryLine.hidden);
 console.log(rx.e.benchmark.textContent,rx.e.summaryLine.textContent,rx.e.tracking.textContent,rx.e.gaps.textContent);
 assert(rx.e.gaps.textContent.includes('SHA-256'))
})().catch(e=>{console.error(e);process.exit(1)})
