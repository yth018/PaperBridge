const assert=require('node:assert/strict'),{resolveObjectURL}=require('node:buffer');
const {app,canvasPixels}=require('./runtime.cjs');
(async()=>{
 const tx=await app(false,{grouped:true}),rx=await app(true);
 const {c,context,pixels}=canvasPixels(tx);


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
 await tx.e.trial.click();const src=tx.source();
 const tally=new Set();
 async function read(){
  const list=rx.Optic.many(pixels(),c.width,c.height,600,time);
  for(const packet of list){
   const p=rx.Relay.parse(packet);tally.add(p.g*15+p.slot);
  }
  await rx.acceptScreen(list);
  return list.length
 }
 tx.e.toggle.click();settime(0);assert.equal(await read(),4);
 settime(35);assert.equal(await read(),0);assert.equal(rx.Optic.stats.reused,4);
 rx.e.quality.value='720-60';await rx.e.quality.onchange();
 assert.equal(stopped,1);assert.equal(shots.length,3);assert.equal(shots[1].height.ideal,720);assert.equal(shots[1].frameRate.ideal,60);assert.equal(shots[2].deviceId.exact,'test');assert.equal(rx.box().have,4);
 console.log('camera fallback with partial data, preferred device OK');
 settime(300);
 for(let j=0;j<212;j++){
   if(j)settime(1000/12);
   assert.equal(tx.phase(),(j+1)%4);
   if(j<10){
    let snap=pixels().slice();
    settime(30);assert.equal(Buffer.compare(Buffer.from(snap),Buffer.from(pixels())),0);
    time-=30
   }
   await read();
 }
 assert.equal(tally.size,216);
 assert(rx.e.save.href);
 assert(rx.e.benchmark.textContent.includes('全程'));
 console.log('stagger 216/216 unique,',rx.e.benchmark.textContent);
 assert.equal(rx.e.save.download,'纸桥测速.csv');
 const out=await resolveObjectURL(rx.e.save.href).arrayBuffer();
 assert.equal(Buffer.compare(Buffer.from(out),Buffer.from((await (await srcOut()).data))),0);
 async function srcOut(){
  const inbox=new rx.Relay.Inbox(rx.Relay.parse(src.packet(0)).m);
  for(let raw=0;raw<src.count;raw++)inbox.add(rx.Relay.parse(src.packet(raw)));
  return inbox.result('')
 }
 settime(85);assert.equal(tx.view()[1],1);
 tx.e.toggle.click();assert.equal(tx.phase(),0);
 rx.e.clear.click();assert(rx.e.benchmark.hidden);rx.Optic.reset();
 const check=()=>rx.Optic.many(pixels(),c.width,c.height,600,time).map(p=>rx.Relay.parse(p));
 assert(check().every(p=>p.round===1));
 tx.e.cadence.value='sync';tx.e.cadence.onchange();
 tx.e.toggle.click();settime(0);settime(335);assert.equal(check().length,4);
 const pos=tx.view()[0];settime(1500);assert.equal(tx.view()[0],pos+4);assert.equal(check().length,4);
 tx.e.cadence.value='stagger';tx.e.cadence.onchange();settime(0);settime(340);
 tx.layout(1);settime(0);assert.equal(check().length,1);tx.layout(4);settime(0);assert.equal(check().length,4);
 console.log('pause, rollover, sync mode, simulated stall, single / matrix switch OK');
 tx.e.toggle.click();tx.e.change.click();
 tx.e.zip.checked=false; for(let n of [37600,38200,38800,39400]){
   await tx.pick(new File([Buffer.alloc(n).map((_,i)=>i%250)],'尾屏.csv'));
   const obj=tx.source();tx.frameAt(4*(Math.ceil(obj.count/4)-1),0);const remain=(obj.count-1)%4+1;rx.Optic.reset();
   assert.equal(check().length,remain);
   tx.e.toggle.click();settime(0);settime(340);for(let i=1;i<4;i++)settime(85);
   assert.equal(check().length,4);
   tx.e.toggle.click();tx.e.change.click()
 }
 console.log('partial last page to first page OK')
})()
