;(()=>{
'use strict';
const $=id=>document.getElementById(id);
const store=PaperPreferences.create(), settings=store.state;
let ui, importedTask=false, cameraPending=false, pendingFile=null, played=false;
const icons={
 spark:'M10 3l2.5 6.5L19 12l-6.5 2.5L10 21l-2.5-6.5L1 12l6.5-2.5L10 3zM19 2v6m-3-3h6m-3 12v5m-2.5-2.5h5',
 text:'M5 7V4h14v3M12 4v16m-4 0h8',
 table:'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11',
 clipboard:'M8 5H5v16h14V5h-3M8 3h8v4H8zM9 12h6m-6 4h4',
 plus:'M12 5v14M5 12h14', right:'m9 6 6 6-6 6', x:'m6 6 12 12M18 6 6 18',
 tick:'m4 12 5 5L20 6', check:'m4 12 5 5L20 6',
 gear:'M9.5 3 10 1.8h4l.5 2.3 2.5 1.4 2.2-.6 2 3.5-1.6 1.7v3.8l1.6 1.7-2 3.5-2.2-.6-2.5 1.4-.5 2.3h-4l-.5-2.3L7 18.5l-2.2.6-2-3.5 1.6-1.7v-3.8L2.8 8.4l2-3.5 2.2.6 2.5-1.4z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
 tools:'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
 history:'M3 4v6h6M3 10a9 9 0 1 1 1 7 M12 7v5l3 2',
 bookmark:'M5 5q0-2 2-2h10q2 0 2 2v16l-7-4.5L5 21z',
 compress:'M3 3l7 7m0-5v5H5m16 11-7-7m5 0h-5v5m0-15h6v6M4 14v6h6',
 lock:'M5 10h14q1 0 1 1v9q0 1-1 1H5q-1 0-1-1v-9q0-1 1-1M7 10V7a5 5 0 0 1 10 0v3m-5 4v3',
 next:'m6 5 10 7-10 7z M19 5v14', prev:'m18 5-10 7 10 7zM5 5v14',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
 image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 18l5-5 3 3 5-6 5 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
 share:'M12 15V2m-4 4 4-4 4 4M8 9H4v12h16V9h-4',
 shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5z M8 12l3 3 5-6',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2.3Q12 12.5 12 14M12 17v.2',
 up:'M12 16V3m-5 5 5-5 5 5M4 14v5q0 2 2 2h12q2 0 2-2v-5',
 scan:'M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3M4 12h16',
 folder:'M3 18V5q0-2 2-2h5l3 3h6q2 0 2 2v2M3 19l3-9h16l-3 10H4Z',
 settings:'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 full:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
 camera:'M3 7h4l2-3h6l2 3h4q1 0 1 2v10q0 1-2 1H4q-2 0-2-1V9q0-2 1-2 M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0'
};
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[e.dataset.i]+'"/></svg>');
const say=(s='')=>{$('msg').textContent=s;$('msg').hidden=!s};
const show=(id,yes)=>$(id).hidden=!yes;
const bytes=n=>n>=1048576?(n/1048576).toFixed(2)+' MiB':n>=1024?(n/1024).toFixed(1)+' KB':n+' B';
let round=0,speed=10,size=1600,src=null,frame=0,timer=null,reading=false,fname='',fsize=0;
const txController=PaperTuning.sender(),rxController=PaperTuning.receiver();
let tunedSpeed=0;
const pace=()=>tunedSpeed||speed;
function tuneLabel(){
 $('txAutoStatus').textContent=settings.options.txAuto?
   (tunedSpeed?'已调至 '+tunedSpeed+' 屏/秒 · 上限 '+speed:'按本机负载调整，上限 '+speed+' 屏/秒'):'固定 '+speed+' 屏/秒';
}
function resetPace(){
 tunedSpeed=0;txController.reset();tuneLabel();show('matchNote',false)
}
let receivedFile=null;
let box=null,stream=null,request=0,scanTimer,session=0,download='',finishing=false,loading=false,seen=0;
let wake=null,wakeSeq=0;
function releaseScreen(){
 wakeSeq++;
 if(wake){wake.release().catch(()=>{});wake=null}
 ui?.wake('');
}
async function keepScreen(){
 if(!settings.options.awake || document.hidden || wake)return;
 if(!navigator.wakeLock?.request){ui.wake('需手动保持亮屏');return}
 const stamp=++wakeSeq;
 try{
  const w=await navigator.wakeLock.request('screen');
  if(stamp!==wakeSeq||document.hidden){await w.release();return}
  wake=w;
  ui.wake('已保持亮屏');
  w.addEventListener('release',()=>{if(wake===w){wake=null;ui.wake('亮屏已解除')}})
 }catch{if(stamp===wakeSeq)ui.wake('需手动保持亮屏')}
}
function mode(receive){
 if(loading && reading!==receive)return;
 reading=receive;say();
 if(receive){pause();releaseEncoder();discardPending();batches.reset();clips.reset();$('pass').value=$('confirmPass').value=''}
 else {if(stream||cameraPending)stop();$('secret').value=''}
 if(!receive&&src&&!streamOut&&timer===null){prepareQueue();bufferStatus()}
 show('start',!receive&&!src);show('play',!receive&&src);show('read',receive);
 $('send').setAttribute('aria-pressed',!receive);$('receive').setAttribute('aria-pressed',receive);
 ui.renderMode();
 if(!receive&&src)fitColour();
}
$('send').onclick=()=>{if(reading)mode(false)};
$('receive').onclick=()=>{if(!reading)mode(true)};
const dense=n=>n===800||n===1200||n===1400||n===1600;
function options(){
 for(const [id,v] of [['speed',speed],['density',size]])for(const b of $(id).children){
  const value=Number(b.dataset.v);
  if(id==='density'){
   b.hidden=(value===1600&&planes===2)||(value===1400&&planes===1&&size!==1400);
   b.disabled=b.hidden
  }
  b.setAttribute('aria-pressed',value===v);
  b.onclick=()=>{if(loading||b.hidden||src)return;if(id==='speed')speed=+b.dataset.v;else size=+b.dataset.v;options();rememberSend()}
 }
 $('densityNote').textContent=size===1400?'两端请用 1.9.4 或更新版。每秒 10 屏时，四码双层上限为 109.38 KB/s。识别不稳时改用 1200。':dense(size)?(size===1600?'高密度小格，适合全屏和稳定支架。漏扫多时退回 1200。':'高速档 · 单码纠错较少。漏扫偏多时改用上排。'):'上排为常规档，下排为高速档。数值为每码字节数。';
 $('fpsText').textContent=speed+' 屏/秒';$('densityText').textContent=size+' 字节/张';$('rate').value=speed
}
// Interleave a block of up to four groups, so a missed display is spread across groups.
function makePlan(count,fountain=false){
 const order=new Uint32Array(count),inverse=new Uint32Array(count);let j=0;
 if(fountain){for(let i=0;i<count;i++)order[i]=inverse[i]=i;return {order,inverse}}
 for(let start=0;start<count;start+=60)
  for(let i=0;i<15;i++)for(let g=0;g<4;g++){
   const index=start+15*g+i;
   if(index<count){order[j]=index;inverse[index]=j++}
  }
 return {order,inverse}
}
let lanes=4,txPlan=null,planes=1;
function applySettings(side){
 if(side==='receive'){
  for(const id of ['quality','engine','acquire'])$(id).value=settings.receive[id];
  $('rxAuto').checked=settings.options.rxAuto;
  preferred=settings.device;
  return;
 }
 const v=settings.send;
 speed=v.speed;size=v.size;planes=v.planes;
 $('txAuto').checked=settings.options.txAuto;resetPace();
 $('cadence').value=$('setupCadence').value=v.cadence;
 for(const id of ['lock','fountain','autoFull'])$(id).checked=v[id];
 $('zip').checked=v.zip&&!$('zip').disabled;
 $('pass').value=$('confirmPass').value='';
 if(!v.lock)discardPending();
 show('keys',v.lock);
 layout(v.lanes);options();
}
function rememberSend(){
 const v=settings.send;
 v.speed=speed;v.lanes=lanes;v.cadence=$('cadence').value;
 $('setupCadence').value=v.cadence;
 // Restoring a task must not change how the next file will be packed.
 if(!importedTask && !(size===1400&&planes===1)){
  v.size=size;v.planes=planes;v.fountain=$('fountain').checked;
 }
 if(!$('zip').disabled)v.zip=$('zip').checked;
 v.lock=$('lock').checked;v.autoFull=$('autoFull').checked;
 ui.renderSettings();ui.save()
}
function rememberReceive(){
 for(const id of ['quality','engine','acquire'])settings.receive[id]=$(id).value;
 settings.device=preferred;
 ui.renderSettings();ui.save()
}
const stride=()=>lanes*planes;
function payload(start,j,r){
 const at=start+j*planes;
 const raw=i=>lanes===4?txPlan.order[i]:i;
 let first=raw(at),extra=planes===2&&at+1<src.count?raw(at+1):-1;
 // Swap layer assignment on successive screens to spread one-channel losses.
 if(extra>=0&&((r+j+Math.floor(start/stride()))&1))[first,extra]=[extra,first];
 return {raw:first,extra}
}
function currentPacket(){return lanes===4?txPlan.order[frame]:frame}
function address(raw){return Math.floor((lanes===4?txPlan.inverse[raw]:raw)/stride())*stride()}
function layout(value){
 const raw=src?currentPacket():0;
 lanes=value===4?4:1;
 $('single').setAttribute('aria-pressed',lanes===1);
 $('four').setAttribute('aria-pressed',lanes===4);
 $('view').value=lanes;show('cadenceRow',lanes===4);
 $('layoutHint').textContent='每屏最多 '+stride()+' 个分片';
 $('mono').setAttribute('aria-pressed',planes===1);$('fourColor').setAttribute('aria-pressed',planes===2);
 $('spectrum').value=planes===2?'dual':'mono';
 $('colorNote').textContent=planes===2?'4K 选 1400 或 1200，1080p 选 920。先静止测试，确认手机能读全 8 片。':'1600 仅用于黑白发送。其他密度可在播放时切换编码。';
 if(src){frame=address(raw);estimate();draw();fitColour()}
}
$('single').onclick=()=>{layout(1);rememberSend()};
$('four').onclick=()=>{layout(4);rememberSend()};
$('view').onchange=e=>{layout(+e.target.value);rememberSend()};
function opticalMode(dual){
 if(loading)return;
 if(src&&src.size===1600){$('spectrum').value='mono';return}
 if(!src&&dual&&size===1600)size=1400;
 if(!src&&!dual&&size===1400)size=1600;
 planes=dual?2:1;options();
 layout(lanes);rememberSend()
}
$('mono').onclick=()=>opticalMode(false);
$('fourColor').onclick=()=>opticalMode(true);
$('spectrum').onchange=e=>opticalMode(e.target.value==='dual');
function preset(dual){
 if(loading||src)return;
 size=dual?1400:1600;speed=10;planes=dual?2:1;
 $('fountain').checked=true;$('cadence').value='auto';layout(4);options();rememberSend()
}
$('quick').onclick=()=>preset(false);
$('colorTrial').onclick=()=>preset(true);
// Calibrate with synthetic bytes. No file, password, or camera access is needed.
let encodeSample=null;
function recommended(){
 const side=Math.floor(Math.min(window.innerWidth,window.innerHeight)*(window.devicePixelRatio||1));
 const suggestion=PaperTuning.setup({side,camera:+$('targetLens').value,cores:navigator.hardwareConcurrency||4,ms:encodeSample});
 $('suggestedParams').textContent=(suggestion.planes===2?'四色':'黑白')+(suggestion.lanes===4?'四码':'单码')+
   ' · '+suggestion.size+' B · '+suggestion.speed+' 屏/秒';
 $('suggestedReason').textContent=suggestion.why;
 $('suggestedMetrics').textContent='窗口短边约 '+side+' px · 样例编码 '+encodeSample.toFixed(1)+' ms/码';
 return suggestion
}
$('recommend').onclick=()=>{
 if(loading||src||reading)return;
 $('enableTune').checked=settings.options.txAuto;
 $('tuneDialog').showModal();
 const sample=Uint8Array.from({length:1649},(_,i)=>(i*193+(i>>5))&255);
 const times=[];
 for(let i=0;i<6;i++){
  const t=timestamp();
  QR.create([{data:sample,mode:'byte'}],{maskPattern:i,errorCorrectionLevel:'L'});
  if(i)times.push(timestamp()-t);
 }
 encodeSample=times.sort((a,b)=>a-b)[2];recommended()
};
$('targetLens').onchange=recommended;
$('applySuggested').onclick=()=>{
 if(loading||src||reading||encodeSample===null)return;
 const v=recommended();
 size=v.size;planes=v.planes;speed=v.speed;
 $('cadence').value='auto';
 settings.options.txAuto=$('txAuto').checked=$('enableTune').checked;
 resetPace();layout(v.lanes);options();rememberSend();$('tuneDialog').close()
};
for(const [id,choice] of Object.entries(PaperTuning.choices)){
 const option=document.createElement('option');
 option.value=id;option.textContent=choice.title+' · '+choice.speed+' 屏/秒';
 $('matchAdvice').appendChild(option)
}
$('matchAdvice').onchange=()=>{
 const choice=PaperTuning.choices[$('matchAdvice').value];$('matchAdvice').value='';
 if(!choice||!src||reading)return;
 speed=choice.speed;planes=choice.planes||planes;
 resetPace();layout(choice.lanes||lanes);options();rememberSend();
 $('matchNote').textContent='已选「'+choice.title+'」，任务和接收进度不变。';
 show('matchNote',true)
};
$('txAuto').onchange=()=>{
 settings.options.txAuto=$('txAuto').checked;ui.save();resetPace();
 if(src){due=0;clearRate();estimate();bufferStatus()}
};
function estimate(){
 const pages=Math.ceil(src.count/stride());
 $('seek').max=pages;
 $('screenHint').textContent=lanes===4?({auto:'按浏览器帧率调整每次更新的格数。',pair:'每次同时更新两格。',sync:'每次同时更新四格。',stagger:'每次只更新一格，10 屏/秒需至少 40 帧/秒。'}[$('cadence').value]||'请保留所有定位色块。'):'单码模式可随时切回四码。';
 $('layerRate').textContent=src.size===1600?'1600 字节 · 仅黑白，切换四色需更换任务':planes===2?'每格 2 片 · '+src.size+' 字节/层':'每格 1 片 · '+src.size+' 字节/片';
 const expected=pace()*stride()*src.size*(src.fountain?1:.8)/1024;
 $('estimate').textContent=(tunedSpeed?'自动调至 '+pace()+' 屏/秒 · ':'')+'每轮约 '+clock(pages/pace())+' · 目标 '+expected.toFixed(2)+' KB/s（长文件理想值）'
}
// Generate RGBA module maps at one pixel per QR module. Static colour corners
// stay on the display canvas, independent of the number of cached frames.
// Workers own only the packet(s) for their current tile. Never clone a whole
// task, rehash it or retain the source file in every encoder.
function tileJob(raw,r,quad,extra=-1){
 return {size:src.size,version:src.version,raw,r,quad,extra,
  first:src.packet(raw,r),second:extra>=0?src.packet(extra,r):null}
}
function encodeTile({size,version,raw,r,quad,extra,first,second}){
 const clock=()=>globalThis.performance?.now?.()??Date.now(),started=clock();
 const level=[800,1200,1400,1600].includes(size)?'L':'M';
 const opts={errorCorrectionLevel:level};
 if(quad||version>1||r)opts.maskPattern=(raw+r)%8;
 const q=QR.create([{data:first,mode:'byte'}],opts).modules;
 const n=q.size,a=new Uint8ClampedArray(n*n*4),p=new Uint32Array(a.buffer);
 p.fill(0xffffffff);
 if(extra>=0){
  opts.maskPattern=(extra+r+2)%8;
  const b=QR.create([{data:second,mode:'byte'}],opts).modules;
  if(b.size!==n)throw Error('两层尺寸不一致');
  for(let i=0;i<p.length;i++){
   if(q.data[i])a[i*4+1]=0;
   if(b.data[i])a[i*4]=a[i*4+2]=0
  }
 }else for(let i=0;i<p.length;i++)if(q.data[i])a[i*4]=a[i*4+1]=a[i*4+2]=0;
 return {n,a,ms:clock()-started}
}
function sendWorker(){
 self.onmessage=e=>{
  try{
   const tile=encodeTile(e.data);
   self.postMessage(tile,[tile.a.buffer])
  }catch{self.postMessage({failed:true})}
 };
 self.postMessage({ready:true})
}
const senderCode=(()=>{
 const s=document.currentScript?.textContent||'';
 const a=s.indexOf('const QR=(()=>{'),b=s.indexOf(';(function webpackUniversalModuleDefinition(');
 if(a<0||b<=a)return '';
 return s.slice(a,b)+'\n'+encodeTile.toString()+'\n;('+sendWorker.toString()+')();'
})();
let streamOut=null,activeSheet=null;
// WebKit can defer drawImage until the source canvas has already been reused.
// Give each visible slot its own small, reusable module surface.
const surfaces=Array.from({length:4},()=>({canvas:document.createElement('canvas'),ctx:null}));
function toTile(t){
 if(typeof ImageData==='function')try{t.image=new ImageData(t.a,t.n,t.n)}catch{}
 return t
}
function releaseEncoder(){
 const z=streamOut;
 streamOut=null;activeSheet=null;
 if(!z)return;
 clearTimeout(z.pending);
 for(const slot of z.jobs){clearTimeout(slot.guard);slot.worker.terminate()}
 if(z.url)URL.revokeObjectURL(z.url);
 z.pages.length=0;z.todo.length=0
}
function capacity(){return Math.min(24,Math.max(3,Math.ceil(pace()*1.5)))}
function reserve(z){
 while(z.pages.length<capacity()){
  z.head+=stride();
  if(z.head>=src.count){z.head=0;z.r=(z.r+1)%src.rounds}
  const start=z.head,r=z.r,len=Math.min(lanes,Math.ceil((src.count-start)/planes));
  const page={start,r,left:len,tiles:Array(lanes).fill(null)};
  z.pages.push(page);
  for(let j=0;j<len;j++){
   const place=lanes===4?(j+r+Math.floor(start/stride()))%4:0;
   z.todo.push({...payload(start,j,r),r,place,page})
  }
 }
}
function readyPages(){
 let n=0;
 if(streamOut)for(const p of streamOut.pages){if(p.left)break;n++}
 return n
}
function finishTile(z,work,t){
 if(streamOut!==z)return;
 work.page.tiles[work.place]=toTile(t);work.page.left--;
 z.totalMs+=t.ms;z.done++;
 if(timer===null&&!work.page.left)bufferStatus()
}
function localPump(z){
 if(z.pending!==null||!z.todo.length||z!==streamOut)return;
 z.pending=setTimeout(()=>{
  z.pending=null;if(streamOut!==z)return;
  const work=z.todo.shift();
  if(!work)return;
  try{finishTile(z,work,encodeTile(tileJob(work.raw,work.r,lanes===4,work.extra)));localPump(z)}
  catch{releaseEncoder();bufferStatus()}
 },0)
}
function useLocal(z){
 if(z!==streamOut)return;
 for(const slot of z.jobs){
  clearTimeout(slot.guard);slot.worker.terminate();
  if(slot.job)z.todo.unshift(slot.job)
 }
 z.jobs=[];if(z.url)URL.revokeObjectURL(z.url);z.url='';
 localPump(z);bufferStatus()
}
function pump(z){
 if(z!==streamOut)return;
 if(!z.jobs.length){localPump(z);return}
 for(const slot of z.jobs){
  if(!slot.ready||slot.job||!z.todo.length)continue;
  const job=slot.job=z.todo.shift();
  slot.guard=setTimeout(()=>useLocal(z),3500);
  try{
   const tile=tileJob(job.raw,job.r,lanes===4,job.extra);
   slot.worker.postMessage(tile,tile.second?[tile.first.buffer,tile.second.buffer]:[tile.first.buffer])
  }
  catch{useLocal(z);return}
 }
}
function prepareQueue(){
 releaseEncoder();
 if(!src||!senderCode||reading||document.hidden||typeof performance==='undefined'||typeof window.setTimeout!=='function')return;
 const z=streamOut={jobs:[],pages:[],todo:[],pending:null,head:frame,r:round,url:'',totalMs:0,done:0,markCount:0,markMs:0};
 reserve(z);
 if(typeof Worker!=='function'||!senderCode){useLocal(z);return}
 try{
  z.url=URL.createObjectURL(new Blob([senderCode],{type:'text/javascript'}));
  const threads=navigator.hardwareConcurrency<=2?1:2;
  for(let i=0;i<threads;i++){
   const worker=new Worker(z.url),slot={worker,ready:false,job:null};
   z.jobs.push(slot);
   slot.guard=setTimeout(()=>useLocal(z),5000);
   worker.onerror=e=>{e.preventDefault?.();if(z.jobs.includes(slot))useLocal(z)};
   worker.onmessageerror=()=>{if(z.jobs.includes(slot))useLocal(z)};
   worker.onmessage=({data})=>{
    if(streamOut!==z||!z.jobs.includes(slot))return;
    clearTimeout(slot.guard);
    if(data.failed){useLocal(z);return}
    if(data.ready)slot.ready=true;
    else{
     const job=slot.job;
     if(!job||!data.a||data.a.length!==data.n*data.n*4){useLocal(z);return}
     finishTile(z,job,data);slot.job=null
    }
    pump(z)
   };
  }
  bufferStatus()
 }catch{useLocal(z)}
}
function takePage(){
 if(!streamOut){nextPage();activeSheet=null;return true}
 const z=streamOut,page=z.pages[0];
 if(!page||page.left)return false;
 activeSheet=z.pages.shift();
 frame=page.start;round=page.r;reserve(z);pump(z);
 return true
}
function bufferStatus(){
 const z=streamOut,n=readyPages();
 const text=z?(z.jobs.length?'后台编码 × '+z.jobs.length:'本机分时编码')+' · 缓存 '+n+' 屏 / '+(n/pace()).toFixed(1)+' 秒':'即时编码';
 $('txBuffer').textContent=text;
 if(timer===null)$('txCost').textContent=z&&z.done?'平均编码 '+(z.totalMs/z.done).toFixed(1)+' ms/格':''
}
let phase=0,due=0,metrics=null;
const timestamp=()=>typeof performance==='undefined'?Date.now():performance.now();
function clearRate(){
 txController.reset();
 metrics=null;$('realRate').textContent='';$('txCost').textContent='';$('txHint').textContent=planes===2&&lanes===4?'先全屏静止 3 秒，观察手机的主层、副层和双层读全率。':''
}
function sampleRate(now,amount,drawMs,wait){
 if(!metrics&&!amount&&!wait)return;
 if(!metrics){metrics={at:now,frames:0,tiles:0,paints:0,ms:0,wait:0,max:0};return}
 const m=metrics;
 m.frames++;m.tiles+=amount;m.ms+=drawMs;m.wait+=Number(wait);m.max=Math.max(m.max,amount);
 if(amount)m.paints++;
 const elapsed=now-m.at;
 if(elapsed<1600)return;
 const actual=1000*m.tiles/(elapsed*lanes),fps=1000*m.frames/elapsed;
 const z=streamOut,cost=m.ms/Math.max(1,m.paints);
 const encoding=z&&z.done?((z.done>z.markCount)?(z.totalMs-z.markMs)/(z.done-z.markCount):z.totalMs/z.done):0;
 if(z){z.markCount=z.done;z.markMs=z.totalMs}
 $('realRate').textContent='实际更新 '+actual.toFixed(1)+' 屏/秒 · 浏览器 '+fps.toFixed(1)+' 帧/秒';
 bufferStatus();
 $('txCost').textContent=(z&&z.done?'编码 '+encoding.toFixed(1)+' ms/格 · ':'')+'绘制 '+cost.toFixed(1)+' ms/次 · 最多 '+m.max+' 格/次';
 const method=$('cadence').value;
 $('txHint').textContent=m.wait?'等候编码 '+m.wait+' 帧。若持续出现，请降低一档速度。':
   actual>=pace()*.94?'播放已达标，请以手机全程平均速度为准。':
   lanes===4&&(method==='stagger'||method==='pair')?'建议切换「自适应错峰」，保留当前进度。':
   '刷新未达标，可试整屏同步或降低一档速度。';
 if(settings.options.txAuto){
  const rate=txController.step({now,rate:pace(),ceiling:speed,actual,wait:m.wait,frames:m.frames,ready:!z||readyPages()>=2});
  if(rate!==pace()){
   tunedSpeed=rate===speed?0:rate;due=0;
   tuneLabel();estimate();bufferStatus();
   $('txHint').textContent='自动调速已更新至 '+rate+' 屏/秒。';
  }
 }
 metrics={at:now,frames:0,tiles:0,paints:0,ms:0,wait:0,max:0}
}
function groupSize(){
 if(lanes===1)return 1;
 return $('cadence').value==='sync'?4:$('cadence').value==='pair'?2:1
}
const tileSizes={320:77,600:97,800:97,920:117,1200:117,1400:125,1600:137};
function geometry(n){
 const tight=n===125,pad=tight?9:12,edge=tight?3:4,half=tight?3:3.5;
 const side=n+2*pad,pitch=side+(tight?2:4);
 return {pad,edge,half,side,pitch,units:lanes===4?side+pitch:side}
}
function fitColour(){
 const c=$('code');
 if(!c.style||!c.getBoundingClientRect)return;
 c.style.width='';
 if(!src||planes!==2||reading)return;
 const dpr=window.devicePixelRatio||1,full=c.getBoundingClientRect().width*dpr;
 const {units}=geometry(tileSizes[src.size]);
 const step=Math.floor((full+.01)/units);
 if(step>=3&&step*units>=full*.82)c.style.width=(step*units/dpr)+'px'
}
window.addEventListener('resize',fitColour);
document.addEventListener('fullscreenchange',fitColour);
function plot(ctx,t,unit,x,y,place){
 const n=t.n,pad=n===125?9:12;
 if(t.image&&ctx.drawImage){
  try{
   const slot=surfaces[place],scratch=slot.canvas;
   if(scratch.width!==n||scratch.height!==n)scratch.width=scratch.height=n;
   if(!slot.ctx)slot.ctx=scratch.getContext('2d',{alpha:false});
   slot.ctx.putImageData(t.image,0,0);
   ctx.imageSmoothingEnabled=false;
   ctx.drawImage(scratch,x+pad*unit,y+pad*unit,n*unit,n*unit);
   return
  }catch{t.image=null}
 }
 const colors=['#000','#00ff00','#ff00ff','white'];
 const cell=i=>(t.a[i*4+1]?1:0)+(t.a[i*4]?2:0);
 ctx.fillStyle='white';ctx.fillRect(x+pad*unit,y+pad*unit,n*unit,n*unit);
 for(let r=0;r<n;r++)for(let s=0;s<n;s++){
  const shade=cell(r*n+s);if(shade===3)continue;
  let a=s;while(s+1<n&&cell(r*n+s+1)===shade)s++;
  ctx.fillStyle=colors[shade];
  ctx.fillRect(x+(a+pad)*unit,y+(r+pad)*unit,(s-a+1)*unit,unit)
 }
}
let marked=0,coloured=0;
function paint(only=-1){
 const c=$('code'),ctx=c.getContext('2d'),n=tileSizes[src.size];
 const unit=lanes===4?((window.innerHeight||1080)*(window.devicePixelRatio||1)<=1160?4:6):8;
 const {pad,edge,half,side,pitch,units}=geometry(n),dim=units*unit;
 const amount=Math.min(lanes,Math.ceil((src.count-frame)/planes)),offset=(round+Math.floor(frame/stride()))%4;
 // Never change backing size in the middle of a staggered screen.
 if(only===-1){
  if(c.width!==dim||c.height!==dim)c.width=c.height=dim;
  ctx.fillStyle='white';ctx.fillRect(0,0,dim,dim);marked=coloured=0
 }
 const u=c.width/units;
 for(let place=0;place<lanes;place++){
  if(only!==-1&&only!==place)continue;
  const j=lanes===4?(place-offset+4)%4:0;
  const x=(place%2)*pitch*u,y=(place>>1)*pitch*u,bit=1<<place;
  if(j>=amount){
   if(marked&bit){ctx.fillStyle='white';ctx.fillRect(x,y,side*u,side*u);marked&=~bit;coloured&=~bit}
   continue
  }
  let tile=activeSheet?.tiles[place];
  if(!tile){
   const {raw,extra}=payload(frame,j,round);
   tile=toTile(encodeTile(tileJob(raw,round,lanes===4,extra)))
  }
  if(!(marked&bit)){
   const far=side-edge;
   for(const [a,b,color] of [[edge,edge,'#ff321e'],[far,edge,'#1650ff'],[edge,far,'#1650ff'],[far,far,'#1650ff']]){
    ctx.fillStyle=color;ctx.fillRect(x+(a-half)*u,y+(b-half)*u,2*half*u,2*half*u)
   }
   marked|=bit
  }
  const doubled=planes===2&&frame+2*j+1<src.count;
  if(doubled!==!!(coloured&bit)){
    for(let k=0;k<4;k++){
     ctx.fillStyle=doubled?['#000','#00ff00','#ff00ff','white'][k]:'white';
     for(const ty of [pad-9,n+pad+4])ctx.fillRect(x+(pad+n/2-16+8*k)*u,y+ty*u,8*u,5*u)
    }
   if(doubled)coloured|=bit;else coloured&=~bit
  }
  plot(ctx,tile,u,x,y,place)
 }
 if(only>0)return;
 const page=Math.floor(frame/stride())+1;
 if(src.fountain){
  $('pos').textContent=round?'喷泉补码':'原始分片';
  $('turn').textContent=round?'第 '+(round+1)+' 轮 · 自动补齐':'首轮发送 · 随后自动补码'
 }else{
  const groups=[];
  for(let j=0;j<Math.min(stride(),src.count-frame);j++)groups.push(Math.floor((lanes===4?txPlan.order[frame+j]:frame+j)/15)+1);
  const first=Math.min(...groups),last=Math.max(...groups);
  $('turn').textContent=round?'第 '+(round+1)+' 轮 · 发送新补码':'首轮发送';
  $('pos').textContent='第 '+first+(last===first?'':'–'+last)+' / '+src.groups+' 组'
 }
 $('seek').value=page;$('num').textContent=page+' / '+Math.ceil(src.count/stride())+' 屏'
}
function draw(){
 clearRate();phase=0;due=0;releaseEncoder();paint();prepareQueue();bufferStatus()
}
function pause(){
 if(timer!==null){releaseScreen();cancelAnimationFrame(timer);$('txHint').textContent='已暂停，继续播放后将重新统计。'}
 timer=null;due=0;
 if(phase&&src){phase=0;paint()}
 const paused=!!(frame||round||played);
 $('toggle').textContent=paused?'继续播放':'开始播放';
 ui?.playing(false,paused)
}
function nextPage(){
 frame+=stride();
 if(frame>=src.count){frame=0;round=(round+1)%src.rounds}
}
function advance(){nextPage();draw()}
function tick(now){
 if(timer===null)return;
 const group=groupSize(),interval=1000*group/(pace()*lanes);
 if(!due)due=now+1000/pace();
 let changed=0,wait=false,elapsed=0;
 if(now>=due-.5){
  const auto=lanes===4&&$('cadence').value==='auto';
  // Drain only due cells in display order, never overwrite a cell twice in a frame.
  const pending=auto?Math.min(4,1+Math.floor((now+.5-due)/interval)):group;
  const start=timestamp();
  while(changed<pending){
   if(!phase&&!takePage()){wait=true;break}
   paint(phase);phase=(phase+1)%lanes;changed++
  }
  elapsed=timestamp()-start;
  if(wait)due=now+interval;
  else{
   due+=interval*changed/group;
   if(due<=now-.5)due=now+interval
  }
 }
 sampleRate(now,changed,elapsed,wait);
 timer=requestAnimationFrame(tick)
}
function run(){
 pause();played=true;clearRate();keepScreen();
 if(!streamOut)prepareQueue();
 $('txHint').textContent='正在统计刷新速度…';bufferStatus();$('toggle').textContent='暂停播放';timer=requestAnimationFrame(tick);ui.playing(true)
}
$('setupCadence').onchange=()=>{$('cadence').value=$('setupCadence').value;rememberSend()};
$('cadence').onchange=()=>{
 rememberSend();
 if(!src)return;
 if(phase){phase=0;paint()}
 due=0;clearRate();estimate();bufferStatus()
};
function step(direction){
 if(!src||reading)return;
 pause();
 const pages=Math.ceil(src.count/stride());
 frame=((frame/stride()+direction+pages)%pages)*stride();
 draw()
}
$('seek').oninput=e=>{const to=(+e.target.value-1)*stride();pause();frame=to;draw()};
$('rate').onchange=e=>{
 speed=Math.max(1,Math.min(10,Number(e.target.value)||10));resetPace();options();estimate();rememberSend();
 if(streamOut){reserve(streamOut);pump(streamOut)}
 if(timer!==null)run();else{clearRate();bufferStatus()}
};
$('repair').onclick=()=>{if(!src?.fountain)return;frame=0;round=round>=src.rounds-1?1:round+1;draw();run()};
$('restart').onclick=()=>{frame=round=0;draw();run()};
$('jump').onclick=()=>{let g=+$('group').value;if(!Number.isInteger(g)||g<1||g>src.groups){$('group').reportValidity();$('group').focus();return}frame=address((g-1)*15);round=(round+1)%16;draw();run()};
$('change').onclick=()=>{
 ui.leaveFocus();pause();releaseEncoder();
 src=txPlan=null;played=false;frame=round=0;fname='';fsize=0;importedTask=false;
 for(const slot of surfaces)slot.canvas.width=1;
 $('code').width=1;
 for(const id of ['filename','details','packed'])$(id).textContent='';
 applySettings('send');ui.renderSettings();mode(false);window.scrollTo?.(0,0)
};
function saveObject(blob,name){
 const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
function label(m){return (m.fountain?'喷泉':'分组')+' · '+m.size+' B · '+(m.version>=3?'已加密':'未加密')+' · '+m.id.slice(0,8).toUpperCase()}
function discardPending(){
 pendingFile=null;
 $('pendingName').textContent=$('keyError').textContent='';
 show('queued',false);
}
function waitForPassword(file,message,id){
 pendingFile=file;
 $('pendingName').textContent=file.name+' · '+bytes(file.size);
 $('keyError').textContent=message;
 show('queued',true);say();
 $(id).focus();
}
$('prepare').onclick=()=>pick(pendingFile);
$('discard').onclick=()=>{discardPending();$('pass').value=$('confirmPass').value=''};
$('confirmPass').onkeydown=e=>{
 if(e.key==='Enter'&&!e.isComposing&&pendingFile&&!loading)pick(pendingFile)
};
$('lock').onchange=()=>{
 show('keys',$('lock').checked);
 if(!$('lock').checked){discardPending();$('pass').value=$('confirmPass').value=''}
 else $('pass').focus();
 rememberSend()
};
for(const id of ['fountain','zip','autoFull'])$(id).onchange=rememberSend;
if(!globalThis.CompressionStream){$('zip').checked=false;$('zip').disabled=true;$('zipHint').textContent='本浏览器不支持'}
$('openTask').onclick=()=>$('taskFile').click();
$('taskFile').onchange=e=>{
 const file=e.target.files[0];e.target.value='';
 if(!file)return;
 if(!/\.pbs$/i.test(file.name))return say('请选择纸桥保存的 .pbs 发送任务。');
 return pick(file)
};
$('taskSave').onclick=()=>{
 pause();
 if(src.version<3&&!confirm('未加密的发送任务包含原文件，请妥善保管。继续保存？'))return;
 saveObject(src.taskBlob(currentPacket(),round),'纸桥-'+src.id.slice(0,8)+'.pbs')
};
async function pick(file){
 if(!file||loading||src||reading)return;
 const imported=/\.pbs$/i.test(file.name),wantFountain=$('fountain').checked;
 const pass=$('lock').checked?$('pass').value:'';
 discardPending();
 try{
  if(!imported&&!file.batch)Relay.checkName(file.name);
  if(file.size>(imported?Relay.taskLimit:Relay.limit)||!file.size)throw Error('请选择非空且不超过 '+Relay.limitLabel+' 的文件。');
 }catch(error){say(error.message);return}
 if(!imported&&$('lock').checked){
  if(pass.trim().length<8)return waitForPassword(file,'请输入至少 8 个字符的密码。','pass');
  if(pass!==$('confirmPass').value)return waitForPassword(file,'两次密码不同，请重新确认。','confirmPass')
 }
 say();loading=true;ui.busy(true);
 if(file.size>10*1048576){
  $('prepareState').textContent='正在本机处理 '+bytes(file.size)+' 的大文件。请保持页面打开，收发两端请使用 2.2。';
  show('prepareState',true)
 }
 const compress=$('zip').checked,count=file.batch?.length;
 try{
  if(count){
   $('batchSend').textContent='正在打包并校验…';
   file=await PaperZip.pack(file.batch,compress)
  }
  if(imported){
   const data=new Uint8Array(await file.arrayBuffer());
   importedTask=true;
   const loaded=await Relay.fromTask(data);if(loaded.src.size===1600||loaded.src.size===1400){
    planes=loaded.src.size===1400?2:1;layout(lanes)
   }src=loaded.src;round=loaded.round;size=src.size;$('fountain').checked=!!src.fountain;options();frame=loaded.index;fname='已恢复的发送任务';fsize=src.len;
  }else{
   fname=file.name;fsize=file.size;
   src=await Relay.prepare(fname,file,size,{pass,compress,fountain:wantFountain});frame=round=0
  }
  $('spectrum').disabled=src.size===1600;resetPace();
  txPlan=makePlan(src.count,src.fountain);frame=address(frame);show('groupRow',!src.fountain);show('repairRow',src.fountain);$('pass').value=$('confirmPass').value='';pause();$('filename').textContent=fname;
  $('details').textContent=bytes(fsize)+' · '+label(src);
  $('packed').textContent=count?count+' 份文件 · ZIP · 逐份 SHA-256 校验':
    Relay.isArchive(fname)?'压缩包原样传输 · 接收端请用 2.2':src.version%2===0?'已压缩 · 传输量 '+bytes(src.len)+(src.rawLen?' · 节省 '+Math.floor(100*(1-(src.len-(src.version>=3?44:0))/src.rawLen))+'%':''):'按原始大小传输';
  $('taskTip').textContent=src.version>=3?'关闭前请保存发送任务。重新选择原文件会生成不同的加密任务。':'可随时调速。若要关闭页面，请先保存发送任务。';
  if(src.len>10*1048576||fsize>10*1048576)$('taskTip').textContent='大文件请用 2.2 接收，建议先保存任务。'+$('taskTip').textContent;
  $('group').max=src.groups;$('group').value=1+Math.floor(currentPacket()/15);$('seek').max=src.count;draw();estimate();batches.reset();clips.reset();mode(reading);window.scrollTo?.(0,0)
 }catch(e){
  releaseEncoder();src=txPlan=null;
  if(importedTask){importedTask=false;applySettings('send')}
  say(e.message)
 }finally{loading=false;ui.busy(false);show('prepareState',false);if(batches.editing()&&count)$('batchSend').textContent='打包并生成文件码'}
}
$('sample').onclick=()=>{
 ui.startSample();
 const rows=['序号,品名,数量,备注'];
 for(let i=1;i<=120;i++)rows.push([i,['笔记本','文件夹','铅笔'][i%3],i%11+1,'纸桥试传'].join(','));
 return pick(new File(['\uFEFF'+rows.join('\r\n')],'纸桥试传.csv',{type:'text/csv'}))
};
$('trial').onclick=()=>trial(3);
$('longTrial').onclick=()=>trial(15);
$('bigTrial').onclick=()=>trial(195);
function trial(repeats){
 if(loading||src)return;
 ui.startSample();
 let seed=151408;const chars='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',chunk=new Uint8Array(40000),lines=['序号,模拟文本'];
 for(let i=0;i<repeats;i++){
  for(let t=0;t<chunk.length;t++){seed=(1664525*seed+1013904223)>>>0;chunk[t]=seed>>>24}
  for(let j=0;j<1000;j++){
   let str='';for(let t=0;t<40;t++)str+=chars[chunk[j*40+t]%62];
   lines.push((lines.length)+',T'+str)
  }
 }
 return pick(new File([lines.join('\n')],repeats===3?'纸桥测速.csv':repeats===195?'纸桥大文件测速.csv':'纸桥长测.csv',{type:'text/csv'}))
};
const batches=createBatches({pick,say,bytes,discardPending,saveObject});
const clips=PaperClips.create({pick,say,bytes,discardPending,saveObject,
 available:()=>!reading&&!loading&&!src&&!batches.editing(),
 stageFiles:files=>batches.choose(files,true)});
const qualityMeter=PaperQuality.create();
const video=$('video'),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
function stop(){
 if(qualityMeter.quick())$('probe').checked=false;
 qualityMeter.reset();
 resetSampling();
 cameraPending=false;
 dropWorkers();resetReader();pauseAudit();reportAudit();Optic.reset();$('engine').disabled=$('acquire').disabled=$('quality').disabled=false;
 if(stream){releaseScreen();lastIndex=null;samples=[];if(!finishing){$('bps').textContent='—';$('eta').textContent='—'}}
 request++;clearTimeout(scanTimer);if(vf!==null){video.cancelVideoFrameCallback?.(vf);vf=null}if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;
 show('signal',false);$('lens').classList.remove('live');$('camera').textContent='开启摄像头';$('camera').disabled=false;show('cams',false);
 if(!finishing)ui.receive(box?'paused':'idle');
 if(receivedFile){$('lensTitle').textContent='接收完成';$('lensHint').textContent='可以停止发送端播放了';return}
 $('lensTitle').textContent=box?'扫码已暂停':'准备扫码';$('lensHint').textContent='将整屏二维码和所有色块放入取景框'
}
let ready=false,batch=null,matchFirst=false,matching=null;
function importing(active){
 for(const id of ['camera','photos','quickCheck','importProgress','manageTasks','newReception','clear'])$(id).disabled=active;
 $('persist').disabled=active||!jobs.available();
 $('read').setAttribute('aria-busy',String(active));
}
const note=s=>$('cacheState').textContent=s;
const jobs=createTaskStore(updateTasks,message=>{
 $('persist').checked=false;$('persist').disabled=true;note(message);
 $('taskWarning').textContent=message;show('taskWarning',true);
});
function cacheNote(){
 if(jobs.available())note($('persist').checked?'本机进度保留 24 小时。未加密的分片可还原。':'无痕接收中。关闭页面前请导出需要的进度。');
}
function updateTasks(){
 const count=jobs.list().length;
 $('taskCount').textContent='接收任务'+(count?' · '+count:'');
 show('newReception',!!box&&!receivedFile);
}
function flushBatch(){
 const saved=batch;batch=null;
 if(saved&&box&&box.have>saved.before)jobs.save(box,saved.before,$('persist').checked)
}
async function restoreCache(){
 try{
  await jobs.open();
  cacheNote();
  if(!$('persist').checked)return;
  const last=jobs.list()[0];
  if(!last)return;
  box=await jobs.load(last.key);
  progress();note('已恢复最近的任务。扫码可匹配其他进度。');
  $('receiveLabel').textContent='继续接收';ui.receive('paused');updateTasks();
  if(box.have===box.m.n)await finish();
 }catch{note('最近的记录无法恢复，请在接收任务中选择其他记录或导入备份。')}
 finally{
  ready=true;
  for(const id of ['camera','photos','importProgress','persist','clear','manageTasks','quickCheck'])$(id).disabled=(id==='persist'&&!jobs.available());
 }
}
$('persist').onchange=()=>{
 if(!$('persist').checked && jobs.list().some(r=>r.disk)){
  if(!confirm('开启无痕接收会清空本机保存的所有未完成进度。当前任务仍可在本页继续，其他未完成任务请先导出。确定清空并关闭自动保存？')){
   $('persist').checked=true;return;
  }
  for(const r of jobs.list())if(r.disk)jobs.remove(r.key);
 }
 settings.options.persist=$('persist').checked;ui.save();
 if(box&&!receivedFile)jobs.save(box,null,$('persist').checked);
 cacheNote();
};
function exportBox(inbox){
 if(!inbox)return;
 if(inbox.m.version<3&&!confirm('进度包含未加密的文件分片，请妥善保管。确定导出？'))return;
 saveObject(inbox.log.blob(),'纸桥进度-'+inbox.m.id.slice(0,8)+'.pbr')
}
$('exportProgress').onclick=()=>{stop();exportBox(box)};
$('importProgress').onclick=()=>{stop();$('backup').click()};
$('backup').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 stop();importing(true);
 const token=session;
 $('importLabel').textContent='正在导入…';
 try{
  const restored=await Relay.readProgress(f);
  if(token!==session||receivedFile)return;
  const k=jobs.key(restored.m);
  const target=box&&jobs.key(box.m)===k?box:jobs.has(k)?await jobs.load(k):restored;
  if(token!==session||receivedFile)return;
  const before=target===restored?0:target.have;
  if(target!==restored)Relay.replay(restored.log,target);
  if(target!==box){clearReception(false);importing(true)}
  box=target;
  jobs.save(box,before,$('persist').checked);
  if($('persist').checked)$('importLabel').textContent='保存进度中…';
  await jobs.settled();
  if(box!==target)return;
  say();resetStats();progress();ui.receive('paused');updateTasks();
  if(box.have===box.m.n)await finish()
 }catch(err){say(err.message)}
 finally{$('importLabel').textContent='导入进度';importing(false)}
};
function renderTasks(){
 const list=$('taskList'), rows=jobs.list();
 list.textContent='';
 const used=disk=>rows.reduce((n,r)=>n+(r.disk===disk?r.bytes:0),0);
 $('taskUsage').textContent=rows.length+' 份任务 · 本机分片 '+bytes(used(true))+' · 仅本页 '+bytes(used(false));
 $('clearTasks').disabled=!rows.length;
 show('taskError',false);
 if(!rows.length)list.textContent='暂无接收记录。';
 for(const r of rows){
  const active=box&&jobs.key(box.m)===r.key;
  const item=document.createElement('article'), title=document.createElement('strong');
  const status=r.complete?(r.downloaded?'已发起下载':'已还原'):r.have===r.n?'待还原':'未完成';
  title.textContent=(active?'当前 · ':'')+r.id.slice(0,8).toUpperCase()+' · '+status+' · '+Math.floor(100*r.have/r.n)+'%';
  const detail=document.createElement('small');
  detail.textContent=(r.version>=3?'加密':'未加密')+' · '+(r.fountain?'喷泉':'分组')+' '+r.size+' B · '+r.have+'/'+r.n+' 片 · '+bytes(r.bytes);
  const when=document.createElement('small');
  when.textContent=(r.disk?'本机缓存':'仅本页')+' · '+new Date(r.time).toLocaleString();
  const actions=document.createElement('div');actions.className='row';
  function action(text,run,danger=false){
   const b=document.createElement('button');b.textContent=text;b.className=danger?'danger plain':'link';
   b.onclick=async()=>{
    if($('taskDialog').hasAttribute('aria-busy'))return;
    const token=session;
    $('taskDialog').setAttribute('aria-busy','true');
    try{await run(token)}catch(e){$('taskError').textContent=e.message;show('taskError',true)}
    finally{$('taskDialog').removeAttribute('aria-busy')}
   };
   actions.append(b);
  }
  action(r.have===r.n?'查看':'继续接收',async token=>{
   if(!active){
    const target=await jobs.load(r.key);
    if(token!==session||!$('taskDialog').open)return;
    clearReception(false);box=target;progress();updateTasks();ui.receive('paused');
   }
   $('taskDialog').close();
   if(!active&&box.have===box.m.n)await finish();
   else if(!finishing){
    $('camera').focus();$('lens').scrollIntoView?.({block:'nearest'});
   }
  });
  action('导出进度',async token=>{
   const target=active?box:await jobs.load(r.key);
   if(token===session&&$('taskDialog').open)exportBox(target)
  });
  action('清理',()=>{
   if(!confirm('确定清理这份任务？未导出的进度和未保存的文件将无法恢复。'))return;
   if(active)clearReception();else jobs.remove(r.key);
   renderTasks()
  },true);
  item.append(title);
  if(r.filename){
   const filename=document.createElement('span');filename.textContent=r.filename;item.append(filename)
  }
  item.append(detail,when,actions);list.append(item)
 }
}
$('manageTasks').onclick=()=>{
 if(stream||cameraPending)stop();
 jobs.expire(box);renderTasks();$('taskDialog').showModal()
};
$('newReception').onclick=()=>{clearReception(false);$('camera').focus()};
$('clearTasks').onclick=()=>{
 if($('taskDialog').hasAttribute('aria-busy')||!confirm('清空所有接收任务和本机分片？请先保存文件或导出进度。'))return;
 jobs.clear();clearReception(false);renderTasks()
};
setInterval(()=>{
 if(ready&&!$('taskDialog').open)jobs.expire(box);
},60000);
let samples=[],lastIndex=null,skips=[],lastTime=0,highest=-1;
function resetStats(){
 resetAudit();samples=[];lastIndex=null;skips=[];lastTime=0;highest=-1;rxPlan=null;firstRound=null;multipleRounds=false;resetWindow();
 for(const id of ['bps','eta','loss'])$(id).textContent='—'
}
function clock(s){s=Math.ceil(s);return s>=3600?Math.floor(s/3600)+'时'+Math.floor(s%3600/60)+'分':s>=60?Math.floor(s/60)+'分'+s%60+'秒':s+'秒'}
let countedFrames=0,auditStart=null,auditTotal=0,totalNew=0,trackedFrames=0,skipReads=0;
function pauseAudit(){
 if(auditStart!==null){auditTotal+=Math.max(0,performance.now()-auditStart);auditStart=null}
}
function resetAudit(){
 auditStart=null;auditTotal=totalNew=countedFrames=0;
 show('summaryLine',false);show('benchmark',false);$('benchmark').textContent=''
}
function reportAudit(){
 if(!totalNew||!box)return;
 const seconds=(auditTotal+(auditStart!==null?Math.max(0,performance.now()-auditStart):0))/1000;
 if(seconds<.25)return;
 const n=box.m.n,net=box.m.len*totalNew/n;
 const rate=(net/1024/seconds).toFixed(2)+' KB/s';
 $('benchmark').textContent=(totalNew===n?'全程':'本次扫码')+' '+seconds.toFixed(1)+' 秒 · 平均 '+rate+' · 新增 '+totalNew+' 片';
 if(box.have===n&&seconds>=1){
  $('benchmark').textContent+=' · '+(totalNew===n?'全程':'本次')+'检测 '+(countedFrames/seconds).toFixed(1)+' 帧/秒 · 有效新片 '+(totalNew/seconds).toFixed(1)+' 片/秒'
 }
 show('benchmark',true);
 if(box.have===n)$('bps').textContent=rate
}
function measureNew(){
 const now=performance.now();
 if(auditStart===null)auditStart=now;
 totalNew++;
 if(!samples.length)samples.push([Date.now(),box.have-1])
}
function updateRate(){
 reportAudit();
 if(!box||!samples.length)return;
 const now=Date.now();while(samples.length&&samples[0][0]<now-15000)samples.shift();
 const elapsed=samples.length?(now-samples[0][0])/1000:0;
 const rate=elapsed>=1?(box.have-samples[0][1])*(box.m.len/box.m.n)/elapsed:0;
 $('bps').textContent=rate?(rate/1024).toFixed(1)+' KB/s':'—';
 $('eta').textContent=box.have===box.m.n?'已收齐':rate?clock((box.m.n-box.have)*(box.m.len/box.m.n)/rate):'—'
}
let rxPlan=null,rxMode=0,prevMode=0,lossWindow=new Set(),cap=-1,base=0,measureAt=0,firstRound=null,multipleRounds=false;
function resetWindow(){
 lossWindow.clear();cap=-1;base=0;skips=[];measureAt=0;$('loss').textContent='—'
}
function observe(p){
 const now=Date.now(),index=p.m.fountain?p.slot:p.g*15+p.slot,count=box.m.count;
 if(!rxPlan||rxPlan.order.length!==count)rxPlan=makePlan(count,p.m.fountain);
 if(rxMode!==prevMode||now-lastTime>3000){resetWindow();prevMode=rxMode}
 const offset=rxMode===4?rxPlan.inverse[index]:index,period=count*p.m.rounds;
 let abs=p.round*count+offset;
 if(cap!==-1)abs+=Math.round((cap-abs)/period)*period;
 if(cap===-1||abs-cap>Math.max(64,count/2)||cap-abs>48){
  resetWindow();base=cap=abs;
 }
 cap=Math.max(abs,cap);base=Math.max(cap-119,Math.min(base,abs));
 lossWindow.add(abs);
 for(const i of lossWindow)if(i<base)lossWindow.delete(i);
 if(now-measureAt>=180){
  const span=cap-base+1;
  if(span>=8)$('loss').textContent=Math.round((1-lossWindow.size/span)*100)+'%';
  measureAt=now
 }
 highest=Math.max(highest,p.g);lastTime=now;
 if(!samples.length||now-samples[samples.length-1][0]>150){samples.push([now,box.have]);updateRate()}
}
function currentLoss(){return cap-base>=12?1-lossWindow.size/(cap-base+1):null}
function progress(){
 const n=box?box.m.n:1,h=box?box.have:0;
 $('progress').max=n;$('progress').value=h;$('pct').textContent=Math.floor(h/n*100)+'%';
 $('incoming').textContent=box?bytes(Math.floor(box.m.len*h/n))+' / '+bytes(box.m.len)+(box.m.version>=3?' · 已加密':' · 未加密'):'等待第一张二维码';
 $('packetInfo').textContent=box?label(box.m)+' · '+h+' / '+n+' 个分片':'';
 if(box)show('rxDiagnostic',true);
 $('exportProgress').disabled=!box;
 if(!box){$('gaps').textContent='可以从任意一张开始扫。漏扫时保持镜头稳定，等待自动补齐。';return}
 if(h===n){$('gaps').textContent='分片已收齐，正在校验。';return}
 if(box.m.fountain){
  $('gaps').textContent='还差 '+(n-h)+' 个有效分片。'+(multipleRounds||firstRound>0?'正在接收喷泉补码，请保持扫码。':'首轮后会自动补齐，保持扫码即可。');
  return
 }
 let gaps=[],next=0;
 for(let i=0;i<box.rows.length&&gaps.length<7;i++)if(box.rows[i]){
  if(!next)next=i+1;if(multipleRounds||i<(rxMode===4?Math.floor(highest/4)*4:highest))gaps.push(i+1)
 }
 $('gaps').textContent=gaps.length?'待补组号 '+gaps.slice(0,6).join('、')+(gaps.length>6?' 等':'')+'。可等下一轮或在发送端跳转。':highest<0?'从第 '+next+' 组继续，保持原来的发送任务和密度。':rxMode===4?'正接收第 '+(Math.floor(highest/4)*4+1)+'–'+Math.min(box.m.groups,Math.floor(highest/4)*4+4)+' 组，下一轮自动补齐。':'正在接收第 '+(highest+1)+' / '+box.m.groups+' 组，下一轮自动换码补齐。'
}
function accept(bytesIn){
 if(finishing||!bytesIn)return;
 const p=Relay.parse(bytesIn);if(!p){say('请对准纸桥发送端生成的二维码。');return}
 if(!box)box=new Relay.Inbox(p.m);
 const state=box.add(p);
 if(state==='other'){say('扫到了另一份任务。请暂停后重新扫码，或在「接收任务」中切换。');return}
 if(!$('msg').hidden)say();seen=Date.now();if(stream){qualityMeter.note(state==='duplicate',seen);if(state!=='duplicate')measureNew();observe(p)}
 if(firstRound===null)firstRound=p.round;else if(firstRound!==p.round)multipleRounds=true;
 if(state==='duplicate')return;
 if(!batch)jobs.save(box,box.have-1,$('persist').checked);
 if(!batch||state==='complete')progress();
 if(state==='complete')return finish()
}
async function finish(){
 flushBatch();finishing=true;const token=session;
 if(stream&&totalNew&&$('perf').textContent!=='—'){
  $('summaryLine').textContent=$('pixels').textContent+' · 末段 '+$('perf').textContent+' · '+engineLabel()+(sessionColour?' · 双层读全 '+Math.round(100*sessionBoth/sessionColour)+'%':'')+' · '+(box.m.fountain?'喷泉':'分组')+' '+box.m.size+' B';
  if(allTiming.frames)$('summaryLine').textContent+=' · '+(lastPath||'Canvas 原版')+(readFail?'（'+readFail+'）':'')+' · 平均 '+(allTiming.ms/allTiming.frames).toFixed(1)+' ms/帧 · '+timingLabel(allTiming)+(allTiming.ecc?' · 纠错读出 '+allTiming.repaired+' 次':'');
  show('summaryLine',true)
 }
 stop();ui.receive('check');show('engineRow',false);show('probeRow',false);show('qualityRow',false);show('acquireRow',false);show('photos',false);show('camera',false);
 $('eta').textContent='已收齐';$('lensTitle').textContent='已收齐';$('lensHint').textContent='可以暂停发送端播放';
 await jobs.settled();
 if(token!==session)return;
 if(box.m.version>=3){
  $('gaps').textContent='文件已加密，输入密码后可在本机还原。';show('unlock',true);$('badkey').textContent='';ui.receive('locked');return
 }
 await resolveFile('')
}
$('decrypt').onclick=()=>resolveFile($('secret').value);
$('secret').onkeydown=e=>{if(e.key==='Enter'&&!$('decrypt').disabled)$('decrypt').click()};
async function resolveFile(pass){
 if(!box||receivedFile||$('decrypt').disabled)return;
 const token=session;$('decrypt').disabled=true;$('badkey').textContent='';$('secret').value='';
 try{
  const out=await box.result(pass);if(token!==session)return;

  receivedFile=PaperZip.asFile(out.name,out.data);
  jobs.save(box,null,false,out.name);await jobs.settled();
  if(token!==session)return;
  download=URL.createObjectURL(receivedFile);show('unlock',false);show('resumeBox',false);updateTasks();say();
  show('nativeSave',batches.canShare([receivedFile]));
  batches.showZip(out.name,out.data);
  clips.result(out.name,out.data);
  $('save').href=download;$('save').download=out.name;show('save',true);show('photos',false);show('camera',false);
  $('incoming').textContent=out.name+' · '+bytes(out.data.length);$('gaps').textContent='SHA-256 校验通过。请确认文件来源后保存。';
  $('lensTitle').textContent='接收完成';$('lensHint').textContent='可以停止发送端播放了';
  $('receiveLabel').textContent='接收文件';ui.receive('ok');ui.notify();
 }catch(e){
  if(token===session){
   if(box.m.version>=3)$('badkey').textContent=e.message;
   else{$('gaps').textContent=e.message;ui.receive('failed')}
  }
 }
 finally{if(token===session)$('decrypt').disabled=false}
}
let vf=null,prevTime=-1,diagAt=0,attempts=0,cost=0,hits=0,locks=0,lastFallback=0,fastAt=0,lastSide=0;
function resetDiagnostics(){
 if(vf!==null){video.cancelVideoFrameCallback?.(vf);vf=null}
 Optic.reset();clearTiming();resetOptics();$('optics').textContent='';sessionColour=sessionBoth=colorSeen=colorPairs=lastColour=0;$('colourStats').textContent='';trackedFrames=skipReads=0;$('tracking').textContent='';lastMatrix=peak=rxMode=0;resetWindow();prevTime=-1;diagAt=Date.now();lastFallback=fastAt=lastSide=attempts=cost=hits=locks=0;
 $('pixels').textContent='';$('decoder').textContent='等待定位';$('perf').textContent='—';$('advice').textContent='让整屏码占取景框约八成，保留所有彩色方块。'
}
let probeSeq=0;
$('probe').onchange=()=>{
 qualityMeter.reset();ui.probe();probeSeq++;Optic.reset();resetSampling();resetTuning();clearTiming();
 if($('probe').checked){pauseAudit();reportAudit();samples=[];$('bps').textContent=$('eta').textContent='—'}
 if(stream){
  $('camera').textContent=$('probe').checked?'暂停测试':'暂停扫码';
  resetOptics();sessionColour=sessionBoth=colorSeen=colorPairs=lastColour=peak=0;
  attempts=cost=hits=locks=trackedFrames=skipReads=0;diagAt=Date.now();resetWindow();
  $('advice').textContent=$('probe').checked?'测试中，取消勾选后接收文件。':'已开始接收，现在可以播放。'
 }
};
function perfTotals(){return {frames:0,byteCount:0,inMS:0,outMS:0,extraMS:0,captureMS:0,locateMS:0,opticalMS:0,gridMS:0,rsMS:0,repaired:0,calReuse:0,ms:0,ecc:false}}
let allTiming=perfTotals(),recentTiming=perfTotals();
function timingLabel(p){
 if(!p.frames)return '';
 const avg=k=>(p[k]/p.frames).toFixed(1);
 return '图像 '+(p.byteCount/1048576/p.frames).toFixed(1)+' MiB/帧 · 取图 '+avg('captureMS')+' · 派发 '+avg('inMS')+' · 定位 '+avg('locateMS')+' · 分层与采样 '+avg('opticalMS')+' · QR '+avg('gridMS')+(p.ecc?'（含 WASM 纠错 '+avg('rsMS')+'）':'')+' · 回传 '+avg('outMS')+' · 其他 '+avg('extraMS')+' ms/帧'
}
function clearTiming(){
 allTiming=perfTotals();recentTiming=perfTotals();$('pathLabel').textContent=$('timings').textContent=''
}
let markPeak=0,spaced=0,pitchSum=0,layerG=0,layerM=0;
function resetOptics(){markPeak=spaced=pitchSum=layerG=layerM=0}
let lastMatrix=0,peak=0,colorSeen=0,colorPairs=0,lastColour=0,sessionColour=0,sessionBoth=0;
function resetSampling(){
 rxController.reset();
 show('liveAdvice',false);show('rxTuning',false);
 $('liveAdvice').textContent=$('rxTuning').textContent=''
}
function fallbackSampling(){
 if(!rxController.reduced())return false;
 rxController.reset(performance.now());captureEpoch++;unframe();Optic.reset();
 $('rxTuning').textContent='自动调优 · 取图失败，已恢复原采样尺寸。';show('rxTuning',true);
 return true
}
$('rxAuto').onchange=()=>{
 settings.options.rxAuto=$('rxAuto').checked;ui.save();resetSampling();resetReader();resetTuning();
 Optic.reset()
};
function adviseCamera(r,ms,fps,busy,loss,side){
 const advice=PaperTuning.scan(r,{fps,loss,short:side});
 show('liveAdvice',!!advice.id);
 $('liveAdvice').textContent=advice.id?advice.message:'';
 const enabled=settings.options.rxAuto&&$('engine').value==='auto'&&readChoice()==='auto';
 if(!enabled||side<960||side>=1440)return;
 const reduced=rxController.reduced();
 const status=rxController.step({now:performance.now(),ms,fps,busy,loss,read:r.low,locked:r.locked,side:r.side,
  valid:!!r.size&&r.count>=5&&r.mode===4&&r.expected===4&&!r.tilted&&!r.obstruction});
 if(status){$('rxTuning').textContent='自动调优 · '+status;show('rxTuning',true)}
 if(reduced!==rxController.reduced()){
  captureEpoch++;unframe();Optic.reset()
 }
}
function diagnostics(elapsed,got,fast,tracked,first){
 if(qualityMeter.frozen())return;
 const probe=$('probe').checked;
 const measured=probe?(first?Relay.parse(first)?.m:null):box?.m;
 qualityMeter.sample(tracked,elapsed,rxMode,Date.now(),measured?.size,measured?.count);
 for(const p of [allTiming,recentTiming]){
  p.frames++;p.ms+=elapsed;p.ecc=!!tracked.ecc;
  for(const k of ['byteCount','captureMS','inMS','outMS','extraMS','locateMS','opticalMS','gridMS','rsMS','repaired','calReuse'])p[k]+=tracked[k]||0
 }
 if(auditStart!==null&&!$('probe').checked)countedFrames++;
 attempts++;cost+=elapsed;if(tracked.tracked)trackedFrames++;skipReads+=tracked.reused;got+=tracked.reused;if(got)hits++;
 const now=Date.now();
 markPeak=Math.max(markPeak,tracked.found||0);
 spaced+=tracked.measured||0;pitchSum+=tracked.pitch||0;
 if(tracked.colour){
  lastColour=now;
  layerG+=tracked.primary;layerM+=tracked.secondary;
  colorSeen+=tracked.colour;colorPairs+=tracked.both;sessionColour+=tracked.colour;sessionBoth+=tracked.both
 }
 if(fast||tracked.reused)fastAt=now;
 if(tracked.locked){locks++;lastSide=tracked.side*(rxMode===4?2.12:1)}
 peak=Math.max(peak,got);
 const dt=now-diagAt;if(dt<1000)return;
 const fps=attempts*1000/dt,locked=locks/attempts>.45,multi=rxMode===4;
 const isColour=now-lastColour<1200&&lastColour>0;
 const both=colorSeen?colorPairs/colorSeen:0;
 const pitch=spaced?pitchSum/spaced:0;
 const rate=v=>Math.round(100*v/colorSeen)+'%';
 $('optics').textContent='定位最多 '+markPeak+' 格'+(pitch?' · '+pitch.toFixed(1)+' 像素/小格':'')+(spaced?' · 校色 '+colorSeen+'/'+spaced:'');
 $('colourStats').textContent=isColour&&colorSeen?'主层 '+rate(layerG)+' · 副层 '+rate(layerM)+' · 双层读全 '+rate(colorPairs):'';
 $('decoder').textContent=isColour?'四色 · 最多 '+peak+'/'+(multi?8:2)+' 片':multi?'四码 · 最多识别 '+peak+'/4':now-fastAt<1200?'单码 · 已定位':hits?'普通识别':locked?'已定位':'寻找色块';
 if($('probe').checked)$('decoder').textContent='仅测试 · '+$('decoder').textContent;
 const side=Math.min(video.videoWidth,video.videoHeight);
 const under=side>0&&side<900;
 $('pixels').textContent='相机 '+video.videoWidth+' × '+video.videoHeight+(actualFPS?' · '+Math.round(actualFPS)+' 帧/秒':'')+(tracked.roi<tracked.fullSpan?' · 局部 ':' · 解码 ')+(tracked.roi||canvas.width)+(tracked.crop!==tracked.roi?' → '+tracked.crop:'')+' px'+($('quality').value==='2160-30'&&side<2160?'（未达 4K）':'');
 const busy=busySkips/(busySkips+attempts);
 $('engineStats').textContent=engineLabel()+(busySkips?' · 忙时跳帧 '+busySkips:'');busySkips=0;
 $('tracking').textContent='区域追踪 '+Math.round(100*trackedFrames/attempts)+'% · 跳过重复 '+skipReads+' 次';
 $('pathLabel').textContent='取图方式 · '+(tracked.path||'Canvas 原版')+(readFail?'（'+readFail+'）':'');
 $('timings').textContent=timingLabel(recentTiming);recentTiming=perfTotals();
 $('perf').textContent='检测 '+fps.toFixed(1)+' 帧/秒 · '+Math.round(cost/attempts)+' ms/帧';
 trackedFrames=skipReads=0;
 const loss=currentLoss();
 $('advice').textContent=!locked&&now-fastAt>1300?
  hits?'请把整个画面都放到取景框中，方便快速定位。':'请让所有彩色方块完整入镜，尽量避免反光。':
  lastSide<.61?'请靠近一点，或在电脑上点全屏放大二维码。':
  lastSide>.95?'稍微后退，给画面四周留出边距。':
  isColour&&colorSeen&&both<.75?(pitch<3.3&&side<1600?'颜色采样偏少。调整到整幅占框近九成，或试 4K 优先。':
   layerG>colorSeen*.80&&layerM<colorSeen*.45?'副层偏弱。先暂停播放，检查对焦、屏幕反光和取景大小。':'请先静止测试。静止也读不全时，建议切回黑白。'):
  locked&&spaced&&!colorSeen&&!hits?'已定位，但没读到校色条。若正在传四色，请检查上下色条和对焦。':
  side>=1600&&fps<12?'高分辨率下处理较慢，可对比 1080p 档的有效速度。':
  under&&multi&&(!hits||(box&&box.m.size>320&&peak<=2))?'取景尺寸偏小。优先切换单码保留进度，下一次四码试传建议使用低密度。':
  !hits?'请保持手机平稳，镜头正对屏幕。若一直无法识别，试试单码。':
  multi&&peak<=2?'画面中只读到了部分码。放大播放区域，或在发送端切回单码。':
  fps<6?'手机处理较慢，建议先降至每秒 2 屏。':
  loss!==null&&loss>.22?'漏扫偏多，请先降低屏速。仍不稳定时切回单码。':
  multi&&loss!==null&&loss<.07&&fps>15?'识别稳定，保持当前距离。':
  multi?'请保持角度，比较有效速度和完成时间。':
  loss!==null&&loss<.05?'单码识别稳定，可以试试四码模式。':'保持对焦，观察有效速度。';
 if($('probe').checked){
  $('probeReading').textContent=$('decoder').textContent.replace('仅测试 · ','')+
    (isColour&&colorSeen?' · 双层读全 '+rate(colorPairs):'');
  if(colorSeen&&multi&&peak===8&&both>=.85)$('advice').textContent='能读全 8 片。结束测试后，再点发送端的开始播放。'
 }
 const report=qualityMeter.render(probe);
 if(!probe&&box)adviseCamera(report,cost/attempts,fps,busy,loss,side);
 resetOptics();colorSeen=colorPairs=0;attempts=cost=hits=locks=peak=0;diagAt=now
}
// Coordinates are relative to the square camera preview. Preserve native sampling
// and keep the same crop while all markers remain inside a small guard band.
let region=null,regionSeq=0,regionStable=0;
function unframe(){region=null;regionStable=0;regionSeq++}
function trackArea(s,shot){
 const {width,span,x,y,epoch}=shot;
 if(epoch!==regionSeq||span<1440||span!==Math.min(video.videoWidth,video.videoHeight)||$('quality').value!=='2160-30'||$('engine').value==='classic')return;
 const area=s.area;
 if(!area||s.found!==4||(!s.colour&&!s.reused)){
  if(region)unframe();else regionStable=0;
  return
 }
 const {l,t,r,b}=area;
 if(region){
  if(Math.min(l,t,width-r,width-b)<span*.012)unframe();
  return
 }
 if(++regionStable<2)return;
 const guard=(s.gridN===125||box?.m.size===1400)?.066:.08;
 const size=Math.ceil((Math.max(r-l,b-t)+span*guard)/16)*16;
 if(size>span*.96||size<span*.52)return;
 const clip=p=>Math.max(0,Math.min(span-size,Math.round((p-size/2)/2)*2));
 region={x:clip(x+(l+r)/2),y:clip(y+(t+b)/2),size,span};
 regionSeq++
}
let activeLimit=2,autoPool=false,tuneStart=0,tuneFrames=0,tunePackets=0,tuneBusy=0,reference=null,trialAt=0;
function resetTuning(){
 tuneStart=performance.now();tuneFrames=tunePackets=tuneBusy=0;reference=null;trialAt=0;
 if(autoPool)activeLimit=2
}
function tune(data){
 if(!settings.options.rxAuto||!autoPool||!pool[2]?.ready||(!data.stats.colour&&!data.stats.reused)||video.videoWidth<1440||video.videoHeight<1440)return;
 const now=performance.now();
 if(!tuneFrames)tuneStart=now;
 tuneFrames++;tunePackets+=data.out.length;
 const dt=now-tuneStart;
 if(dt<1800||tuneFrames<8)return;
 const rate=tuneFrames*1000/dt,packets=tunePackets*1000/dt;
 if(reference){
  // Discard a third worker when it adds latency without additional useful reads.
  const gain=rate>=reference.rate*1.06&&packets>=reference.packets*.95||packets>reference.packets*1.1&&rate>=reference.rate*.95;
  activeLimit=gain?3:2;reference=null;trialAt=now+12000
 }else if(now>=trialAt&&activeLimit===2&&tuneBusy>=tuneFrames*.12&&rate<26){
  reference={rate,packets};activeLimit=3
 }else if(activeLimit===3&&now>=trialAt){
  activeLimit=2;trialAt=now
 }
 tuneFrames=tunePackets=tuneBusy=0
}

// No camera data leaves this document and no queue of stale frames accumulates.
function backgroundReader(){
 let lastInput='';
 self.onmessage=({data:j})=>{
  const arrived=performance.timeOrigin+performance.now();
  const e=jsQR.pbEngine,before=e.fast,normal=e.normal;
  if(j.input!==lastInput){Optic.reset();lastInput=j.input}
  const pixels=new Uint8ClampedArray(j.buffer);
  let out=Optic.many(pixels,j.width,j.height,j.size,j.start,j.fmt);
  const fast=out.length;
  if(!fast&&!Optic.stats.reused&&!Optic.stats.colour&&j.tryOld){
   const old=jsQR(pixels,j.width,j.height,{inversionAttempts:'dontInvert'})?.binaryData;
   if(old)out=[old]
  }
  const done=performance.timeOrigin+performance.now();
  const spare=j.recycle?j.buffer:null;
  self.postMessage({seq:j.seq,out,fast,stats:Optic.stats,direct:e.fast-before,normal:e.normal-normal,wasm:e.wasm,arrived,done,spare},spare?[spare]:[])
 };
 self.postMessage({ready:true,wasm:jsQR.pbEngine.wasm})
}
const workerSource=(()=>{
 const s=document.currentScript?.textContent||'';
 const a=s.indexOf(';(function webpackUniversalModuleDefinition('),b=s.indexOf('const Relay=(()=>{');
 return a>=0&&b>a?s.slice(a,b)+'\n;('+backgroundReader.toString()+')();':''
})();
let pool=[],workerURL='',workerState='',dispatchId=0,readerSeq=0,fastCount=0,normalCount=0,busySkips=0;
function dropWorkers(){
 for(const slot of pool){clearTimeout(slot.guard);slot.release?.();slot.worker.terminate()}
 pool=[];if(workerURL)URL.revokeObjectURL(workerURL);workerURL=''
}
function engineLabel(){
 const busy=pool.slice(0,activeLimit).filter(s=>s.ready);
 const name=busy.length?(busy.every(s=>s.wasm)?'WASM':'JS')+' · '+busy.length+' 个后台线程':workerState;
 const total=fastCount+normalCount;
 return name+(total?' · 直接读取 '+Math.round(100*fastCount/total)+'%':'')
}
function bootWorkers(token){
 dropWorkers();dispatchId=readerSeq=fastCount=normalCount=busySkips=0;
 const compatible=$('engine').value==='classic';
 jsQR.pbEngine.off=compatible;
 workerState=compatible?'兼容模式':jsQR.pbEngine.wasm?'WASM · 单线程':'JS · 单线程';
 $('engineStats').textContent=engineLabel();
 if(compatible||!workerSource||typeof Worker!=='function')return;
 function failure(){
  if(request!==token||!workerURL)return;
  dropWorkers();unframe();Optic.reset();$('engineStats').textContent=engineLabel()
 }
 try{
  workerURL=URL.createObjectURL(new Blob([workerSource],{type:'text/javascript'}));
  const choice=$('engine').value;
  autoPool=(!choice||choice==='auto')&&$('quality').value==='2160-30'&&!(navigator.hardwareConcurrency<=2);
  const count=choice==='fixed3'||autoPool?3:choice==='fixed2'?2:navigator.hardwareConcurrency<=2?1:2;
  activeLimit=count;resetTuning();
  for(let i=0;i<count;i++){
   let worker;
   try{worker=new Worker(workerURL)}
   catch(err){if(i!==2)throw err;autoPool=false;activeLimit=2;break}
   const slot={worker,ready:false,busy:false,wasm:false};
   pool.push(slot);
   const failed=()=>{
    if(!pool.includes(slot))return;
    if(i===2){clearTimeout(slot.guard);slot.release?.();slot.worker.terminate();pool.pop();autoPool=false;activeLimit=2}
    else failure()
   };
   slot.failed=failed;slot.guard=setTimeout(failed,4000);
   worker.onerror=err=>{err.preventDefault?.();failed()};
   worker.onmessageerror=failed;
   worker.onmessage=async({data:d})=>{
    if(token!==request||!stream||finishing||!pool.includes(slot))return;
    clearTimeout(slot.guard);
    if(d.ready){
     slot.ready=true;slot.wasm=d.wasm;$('engineStats').textContent=engineLabel();return
    }
    if(slot.seq!==d.seq)return;
    slot.busy=false;slot.wasm=d.wasm;slot.spare=d.spare||null;
    if(slot.probeSeq!==probeSeq||slot.shot.gen!==captureEpoch)return;
    const gotAt=performance.now(),shot=slot.shot,clock=performance.timeOrigin+gotAt;
    const s=d.stats;
    s.path=shot.path;s.byteCount=shot.byteCount;s.captureMS=shot.captureMS;
    s.inMS=Math.max(0,d.arrived-shot.sent)||0;
    s.outMS=Math.max(0,clock-d.done)||0;
    s.extraMS=Math.max(0,gotAt-slot.start-s.captureMS-s.inMS-s.outMS-s.locateMS-s.opticalMS-s.gridMS);
    s.crop=shot.width;s.fullSpan=shot.span;s.roi=shot.size;
    try{
     fastCount+=d.direct;normalCount+=d.normal;
     // Late results are still valid packets, but never replace more recent tracking hints.
     if(d.seq>readerSeq){
      readerSeq=d.seq;
      const scale=shot.size/shot.width;
      if(s.area&&scale!==1)for(const k of ['l','t','r','b'])s.area[k]*=scale;
      trackArea(s,{...shot,width:shot.size});
      updateLayout(s,Date.now());assessShot(d,shot);lastPath=shot.path
     }
     s.side*=shot.size/shot.span;
     tune(d);
     diagnostics(gotAt-slot.start,d.out.length,d.fast,d.stats,d.out[0]);
     if(d.out.length&&!$('probe').checked)await acceptScreen(d.out)
    }catch{failure()}
   }
  }
 }catch{dropWorkers()}
}
function updateLayout(stats,now){
 if(stats.found>=2||stats.found===1&&stats.side<.48&&rxMode!==1){lastMatrix=now;rxMode=4}
 else if(stats.side>.51||now-lastMatrix>1800&&stats.found===1)rxMode=1
}
// Each channel pair retains 7 bits of green and 6 bits of magenta.
// Use the remaining 3 bits for marker direction and confidence.
function makeGPU(){
 const surface=document.createElement('canvas');
 surface.width=1080;surface.height=2160;
 const gl=surface.getContext('webgl2',{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:false,preserveDrawingBuffer:false});
 if(!gl||!gl.createShader)throw Error('WebGL2');
 const program=gl.createProgram();
 function attach(type,source){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('shader');
  gl.attachShader(program,shader);gl.deleteShader(shader)
 }
 attach(gl.VERTEX_SHADER,`#version 300 es
 void main(){
  vec2 p=gl_VertexID==0?vec2(-1.,-1.):gl_VertexID==1?vec2(3.,-1.):vec2(-1.,3.);
  gl_Position=vec4(p,0.,1.);
 }`);
 attach(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 uniform sampler2D camera;
 uniform vec4 uv;
 out vec4 result;
 vec2 encodePoint(vec2 pos){
  vec3 c=texture(camera,uv.xy+pos*uv.zw).rgb;
  float d=c.r-c.b;
  bool red=d>55.0/255.0 && c.r-c.g>35.0/255.0;
  bool blue=-d>50.0/255.0 && c.b-c.g>28.0/255.0;
  float strength=(red||blue)?clamp(floor(abs(d)*4.0+0.5),1.0,3.0):0.0;
  return vec2(floor(127.5*c.g+0.001)*2.0+(blue?1.0:0.0),
   floor(31.875*(c.r+c.b)+0.001)*4.0+strength)/255.0;
 }
 void main(){
  vec2 p=vec2(2.*gl_FragCoord.x-.5,gl_FragCoord.y);
  result=vec4(encodePoint(p),encodePoint(p+vec2(1.,0.)));
 }`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('link');
 gl.useProgram(program);gl.disable(gl.DITHER);gl.disable(gl.BLEND);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
 for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
 gl.uniform1i(gl.getUniformLocation(program,'camera'),0);
 const loc=gl.getUniformLocation(program,'uv');
 return (source,rect,n,bytes)=>{
  if(gl.isContextLost())throw Error('context');
  const w=source.videoWidth,h=source.videoHeight;
  gl.viewport(0,0,n/2,n);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
  gl.uniform4f(loc,rect.x/w,rect.y/h,rect.width/n/w,rect.height/n/h);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.readPixels(0,0,n/2,n,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('GPU')
 }
}
let trackedN=0,captureEpoch=0,readFail='',gpuReader=null,cameraBasis='',lastPath='',smaller=false,goodRun=0,weakRun=0,missed=0,slowRun=0,holdScale=0;
const readChoice=()=>$('acquire').value||'auto';
function resetReader(){
 captureEpoch++;trackedN=0;readFail='';cameraBasis='';lastPath='';
 smaller=false;goodRun=weakRun=missed=slowRun=holdScale=0;
 unframe()
}
function rejectReader(reason){
 if(readFail)return;
 readFail=reason;cameraBasis='';captureEpoch++;missed=slowRun=0;unframe()
}
function readingPlan(){
 const mode=readChoice(),span=Math.min(video.videoWidth,video.videoHeight);
 if($('quality').value!=='2160-30'||span<1440||span>2160||span%2||mode==='classic'||$('engine').value==='classic')return 'original';
 if(mode==='scaled'||readFail)return 'scaled';
 if(mode==='auto'||mode==='gpu')return 'gpu';
 if(typeof VideoFrame==='function')return 'frame';
 readFail='无直读接口';return 'scaled'
}
function bufferFor(slot,length){
 const b=slot.spare;slot.spare=null;
 return b?.byteLength===length?b:new ArrayBuffer(length)
}
function photoBox(w,h,span){
 const r=region?.span===span?region:null,size=r?.size||span;
 const x=r?.x||0,y=r?.y||0;
 return {x,y,span,size,epoch:regionSeq,rect:{x:(w-span)/2+x,y:(h-span)/2+y,width:size,height:size}}
}
function basis(key){
 if(cameraBasis&&cameraBasis!==key)unframe();
 cameraBasis=key
}
async function nativeShot(slot,start){
 const frame=new VideoFrame(video);
 let released=false;
 const release=()=>{if(released)return;released=true;if(slot.release===release)slot.release=null;frame.close()};
 slot.release=release;
 try{
  const a=frame.visibleRect,span=Math.min(video.videoWidth,video.videoHeight);
  if(!a||Math.min(a.width,a.height)!==span||frame.flip)throw Error('layout');
  // Work in coded coordinates. The red corner fixes orientation even in portrait.
  basis('raw/'+a.width+'/'+a.height+'/'+(frame.rotation||0));
  const shot=photoBox(a.width,a.height,span),n=shot.size,rect=shot.rect;
  rect.x+=a.x;rect.y+=a.y;
  if(((rect.x|rect.y|n)&1)||!Number.isInteger(rect.x)||!Number.isInteger(rect.y))throw Error('crop');
  const format=frame.format,raw=format==='NV12'||format==='I420';
  const rgb=['BGRA','BGRX','RGBA','RGBX'].includes(format);
  const opts=raw||rgb?{rect}:{rect,format:'RGBA'};
  const length=n*n*(raw?1.5:4);
  if(frame.allocationSize(opts)!==length)throw Error('allocation');
  const buffer=bufferFor(slot,length),pixels=new Uint8Array(buffer);
  const planes=await frame.copyTo(pixels,opts);
  const packed=raw?format==='NV12'?[[0,n],[n*n,n]]:[[0,n],[n*n,n/2],[n*n*1.25,n/2]]:[[0,n*4]];
  if(planes.length!==packed.length||!packed.every(([off,stride],i)=>planes[i].offset===off&&planes[i].stride===stride))throw Error('stride');
  const cs=frame.colorSpace||{},matrix=cs.matrix||'';
  const kind=raw?format:format==='BGRA'||format==='BGRX'?'BGRA':'RGBA';
  const fmt={kind,full:cs.fullRange===true,matrix:matrix.includes('2020')?'2020':/470bg|170m/.test(matrix)?'601':'709'};
  return {...shot,pixels,width:n,height:n,start,fmt,path:'直读 '+kind}
 }finally{release()}
}
function scaledShot(slot,start,mode){
 const w=video.videoWidth,h=video.videoHeight,span=Math.min(w,h);
 basis('standard/'+w+'/'+h);
 const shot=photoBox(w,h,span),{rect,size}=shot;
 // Keep more native colour samples at 1400 B and never downsample a weak grid.
 const high=box?.m.size===1400||(!box&&trackedN===125);
 const minSide=high?1664:1408,ratio=high?.90:.84;
 const n=smaller?Math.min(size,Math.max(minSide,Math.ceil(size*ratio/16)*16)):size;
 let pixels,path,fmt;
 if(mode==='gpu'){
  if(!gpuReader)gpuReader=makeGPU();
  pixels=new Uint8Array(bufferFor(slot,n*n*2));
  gpuReader(video,rect,n,pixels);fmt={kind:'GM'};path='GPU 双通道'
 }else{
  if(canvas.width!==n||canvas.height!==n)canvas.width=canvas.height=n;
  if(n===size)ctx.drawImage(video,rect.x,rect.y,size,size,0,0,n,n);
  else{ctx.imageSmoothingEnabled=true;ctx.drawImage(video,rect.x,rect.y,size,size,0,0,n,n)}
  pixels=ctx.getImageData(0,0,n,n).data;path='Canvas 自适应'
 }
 return {...shot,pixels,width:n,height:n,start,fmt,path}
}
function assessShot(d,shot){
 const s=d.stats;
 if(s.gridN&&d.out.length)trackedN=s.gridN;
 if(shot.type==='frame'||shot.type==='gpu'){
  missed=d.out.length||s.reused?0:missed+1;
  if(missed>=12&&(s.colour||s.found||lastSide>0))rejectReader('连续未读出');
  if(shot.type==='frame'&&readChoice()==='auto'){
   slowRun=shot.captureMS>72?slowRun+1:0;
   if(slowRun>=10)rejectReader('直读耗时高')
  }
 }
 if(!settings.options.rxAuto||shot.type!=='scaled'&&shot.type!=='gpu')return;
 const high=box?.m.size===1400||(!box&&trackedN===125);
 const ok=s.found===4&&s.colour>=2&&s.both>=(high?.85:.75)*s.colour&&s.pitch/Math.max(1,s.measured)>(high?5.4:4.9);
 if(!s.colour&&s.reused)return;
 if(!smaller){
  goodRun=ok?goodRun+1:0;
  if(goodRun>=8&&shot.width>=(high?1744:1664)&&performance.now()>holdScale){smaller=true;weakRun=0}
 }else{
  weakRun=s.found<4||!s.colour||s.both<s.colour*(high?.76:.65)?weakRun+1:0;
  if(weakRun>=3){smaller=false;goodRun=0;holdScale=performance.now()+5000}
 }
}
function pushFrame(){
 const slot=pool.find((s,i)=>i<activeLimit&&s.ready&&!s.busy);
 if(!slot){busySkips++;tuneBusy++;return}
 if(!video.videoWidth||!video.videoHeight)return;
 const start=performance.now(),seq=++dispatchId,epoch=captureEpoch,type=readingPlan();
 slot.busy=true;slot.start=start;slot.probeSeq=probeSeq;slot.seq=seq;
 const valid=()=>pool.includes(slot)&&slot.seq===seq&&slot.busy;
 function free(){clearTimeout(slot.guard);slot.busy=false}
 function deliver(shot){
  if(!valid())return;
  if(!shot||epoch!==captureEpoch||slot.probeSeq!==probeSeq){free();return}
  const {pixels,width,height,fmt}=shot,now=Date.now();
  const tryOld=!fmt&&width<=1200&&now-fastAt>700&&now-lastFallback>400;
  if(tryOld)lastFallback=now;
  const sent=performance.now();
  slot.shot={width,byteCount:pixels.byteLength,span:shot.span,size:shot.size||width,x:shot.x,y:shot.y,epoch:shot.epoch,captureMS:sent-start,
   type,path:shot.path||'Canvas 原版',sent:performance.timeOrigin+sent,gen:epoch};
  clearTimeout(slot.guard);
  slot.guard=setTimeout(()=>{if(valid())slot.failed()},1800);
  try{
   slot.worker.postMessage({buffer:pixels.buffer,width,height,start,seq,size:box?.m.size,tryOld,fmt,recycle:!!fmt,input:probeSeq+'/'+shot.epoch+'/'+(fmt?.kind||'canvas')},[pixels.buffer])
  }catch{free();slot.failed()}
 }
 function problem(){
  if(!valid())return;
  free();slot.release?.();
  if(epoch!==captureEpoch)return;
  if(type==='frame'||type==='gpu')rejectReader(type==='gpu'?'GPU 不可用':'直读不兼容');
  else if(!fallbackSampling())say('取图失败，请暂停后重新开启摄像头。')
 }
 try{
  if(type==='frame'){
   slot.guard=setTimeout(problem,900);
   nativeShot(slot,start).then(deliver,problem)
  }else if(type==='original')deliver(capture(video,video.videoWidth,video.videoHeight,true));
  else deliver(scaledShot(slot,start,type))
 }catch{problem()}
}

function capture(source,w,h,live){
 if(!w||!h)return;
 const start=performance.now(),span=live?Math.min(w,h):0;
 const rect=live&&region&&region.span===span?region:null;
 const sw=rect?rect.size:span||w,sh=rect?rect.size:span||h;
 const x=rect?rect.x:0,y=rect?rect.y:0;
 let limit=live?($('quality').value==='2160-30'?2160:rxMode===1?800:1200):2400;
 if(live&&rxController.reduced()&&span>=960&&span<1440)limit=Math.min(limit,Math.floor(span*.875/16)*16);
 const ratio=Math.min(1,limit/Math.max(sw,sh)),width=Math.round(sw*ratio),height=Math.round(sh*ratio);
 if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
 ctx.drawImage(source,rect?(w-span)/2+x:(w-sw)/2,rect?(h-span)/2+y:(h-sh)/2,sw,sh,0,0,width,height);
 const pixels=ctx.getImageData(0,0,width,height).data;
 return {pixels,width,height,start,span:rect?span:width,x,y,epoch:regionSeq,captureMS:performance.now()-start}
}
function decode(source,w,h,live){
 const shot=capture(source,w,h,live);if(!shot)return [];
 const {pixels,width,height,start}=shot;
 const e=jsQR.pbEngine,wasFast=e.fast,wasNormal=e.normal;
 const now=Date.now();
 let out=[];
 try{out=Optic.many(pixels,width,height,box?.m.size,live?start:undefined)}catch{Optic.reset()}
 const fast=out.length;
 if(live){fastCount+=e.fast-wasFast;normalCount+=e.normal-wasNormal;updateLayout(Optic.stats,now)}
 if(!fast&&!Optic.stats.reused&&(!live||(width<=1200&&!Optic.stats.colour&&now-fastAt>700&&now-lastFallback>(Optic.stats.found?900:300)))){
  lastFallback=now;const legacy=jsQR(pixels,width,height,{inversionAttempts:'dontInvert'})?.binaryData;
  if(legacy)out=[legacy]
 }
 if(live){
  trackArea(Optic.stats,shot);
  lastPath=Optic.stats.path='Canvas 原版';Optic.stats.byteCount=pixels.byteLength;Optic.stats.inMS=Optic.stats.outMS=0;Optic.stats.roi=width;
  Optic.stats.captureMS=shot.captureMS;
  Optic.stats.extraMS=Math.max(0,performance.now()-start-shot.captureMS-Optic.stats.locateMS-Optic.stats.opticalMS-Optic.stats.gridMS);Optic.stats.crop=width;Optic.stats.fullSpan=shot.span;
  if(shot.span>width)Optic.stats.side*=width/shot.span;
  diagnostics(performance.now()-start,out.length,fast,Optic.stats,out[0])
 }
 return out
}
// Match only once per camera start or screenshot import. A stray code in the
// middle of a running scan must never redirect its subsequent packets.
async function matchTask(list){
 for(const raw of list){
  const p=Relay.parse(raw);if(!p)continue;
  matchFirst=false;
  const k=jobs.key(p.m);
  if(box&&jobs.key(box.m)===k)return;
  const token=session,stamp=request;
  const target=jobs.has(k)?await jobs.load(k):null;
  if(token!==session||stamp!==request||finishing||$('probe').checked)return;
  if(box){resetStats();$('receiveLabel').textContent='接收文件'}
  box=target;progress();updateTasks();
  if(box&&box.have===box.m.n)await finish();
  return
 }
}
async function acceptScreen(list){
 if(!ready||finishing||!list.length||$('probe').checked)return;
 if(matchFirst||matching||(!box&&jobs.list().length)){
  const token=session,stamp=request;
  const pending=matching||(matching=matchTask(list));
  try{await pending}catch(e){matchFirst=true;say(e.message);return}
  finally{if(matching===pending)matching=null}
  if(token!==session||stamp!==request||finishing||$('probe').checked)return;
 }
 const pending=batch={before:box?.have||0};
 try{
  for(const raw of list){
   if(finishing)break;
   const done=accept(raw);if(done)await done
  }
 }finally{
  if(batch===pending){flushBatch();if((box?.have||0)>pending.before)progress()}
 }
}
async function scan(token,videoFrame=false){
 if(token!==request||!stream||finishing)return;
 try{
  if(!qualityMeter.frozen()&&video.readyState>=2&&(videoFrame||video.currentTime!==prevTime)){
   prevTime=video.currentTime;
   if(pool.some((s,i)=>i<activeLimit&&s.ready))pushFrame();else if(pool.length){busySkips++}
   else{const b=decode(video,video.videoWidth,video.videoHeight,true);if(b.length&&!$('probe').checked)await acceptScreen(b)}
  }
 }catch{if(!fallbackSampling())say('当前画面无法解码，请调整距离或切换相机。')}
 if(token!==request||!stream||finishing)return;
 if(video.requestVideoFrameCallback){
  vf=video.requestVideoFrameCallback(()=>{vf=null;scan(token,true)})
 }else scanTimer=setTimeout(()=>scan(token),17)
}
let preferred='',actualFPS=0;
async function startStream(device,token){
 const [short,fps]=($('quality').value||'1080-30').split('-').map(Number);
 const camera=device?{deviceId:{exact:device}}:{facingMode:{ideal:'environment'}};
 const ideal={width:{ideal:short===2160?3840:short===720?1280:1920},height:{ideal:short},frameRate:{ideal:fps}};
 const options=[{...camera,...ideal}];
 if(short===2160)options.push({...camera,width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30}});
 options.push(camera);
 if(device)options.push({facingMode:{ideal:'environment'},...ideal});
 let failure;
 for(const video of options){
  if(request!==token)return null;
  try{return await navigator.mediaDevices.getUserMedia({video,audio:false})}
  catch(e){
   if(!['OverconstrainedError','NotFoundError','AbortError','NotReadableError','TypeError'].includes(e.name))throw e;
   failure=e
  }
 }
 throw failure
}
async function openCamera(device=preferred,quick=false){
 if(finishing||!ready||!reading)return;stop();say();const token=request;cameraPending=true;ui.receive('starting');resetDiagnostics();$('engine').disabled=$('acquire').disabled=$('quality').disabled=$('camera').disabled=true;
 try{
  if(!globalThis.crypto?.subtle){stop();say('当前浏览器无法完成文件校验，请换用支持本地 SHA-256 的浏览器。');return}if(!navigator.mediaDevices?.getUserMedia){
   stop();say('当前窗口不支持摄像头。请在 Safari 或 Chrome 中直接打开本页，勿使用文件预览。');return
  }
  video.playsInline=true;video.muted=true;
  const s=await startStream(device,token);if(!s)return;
  if(token!==request){s.getTracks().forEach(t=>t.stop());return}
  stream=s;video.srcObject=s;await video.play();if(token!==request)return;
  const config=s.getVideoTracks()[0].getSettings?.()||{};
  preferred=config.deviceId||'';actualFPS=config.frameRate||0;
  cameraPending=false;matchFirst=true;if(preferred!==settings.device)rememberReceive();
  $('engine').disabled=$('acquire').disabled=$('quality').disabled=false;bootWorkers(token);
  if(quick){$('probe').checked=true;probeSeq++;qualityMeter.begin()}
  show('signal',true);$('lens').classList.add('live');$('camera').disabled=false;$('camera').textContent=quick?'取消检测':$('probe').checked?'暂停测试':'暂停扫码';seen=Date.now();ui.receive('live');keepScreen();scan(token);
  s.getVideoTracks()[0].onended=()=>{if(token===request){stop();say('摄像头已断开，重新开启可继续接收。')}};
  try{
   const list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');if(token!==request)return;
   $('cams').replaceChildren(...list.map((d,i)=>new Option(d.label||'摄像头 '+(i+1),d.deviceId)));
   $('cams').value=preferred;show('cams',list.length>1)
  }catch{}
 }catch(e){if(token===request){stop();say(e.name==='NotAllowedError'?'请在浏览器的网站设置中允许摄像头权限，然后重新点「开启摄像头」。':'无法打开摄像头。请关闭其他占用相机的应用，再用手机系统浏览器重试。也可以导入二维码截图。')}}
}
$('quickCheck').onclick=()=>openCamera(preferred,true);
$('quickAgain').onclick=()=>{if(stream&&qualityMeter.quick()){clearTimeout(scanTimer);resetDiagnostics();probeSeq++;qualityMeter.begin();$('camera').textContent='取消检测';$('probeReading').textContent='重新检测中…';scan(request)}};
$('camera').onclick=()=>stream?stop():openCamera();$('cams').onchange=e=>openCamera(e.target.value,qualityMeter.quick());
$('acquire').onchange=$('engine').onchange=$('quality').onchange=()=>{rememberReceive();if(stream)return openCamera(preferred,qualityMeter.quick())};
$('photos').onclick=()=>$('images').click();
$('images').onchange=async e=>{
 const files=Array.from(e.target.files);e.target.value='';if(!files.length)return;
 stop();say();matchFirst=true;const token=session;importing(true);let ok=0;
 for(let i=0;i<files.length;i++){
  if(token!==session||finishing)break;
  $('photos').textContent='识别中 '+(i+1)+' / '+files.length;
  const url=URL.createObjectURL(files[i]);
  try{const img=new Image();img.src=url;await img.decode();if(token!==session)break;
   const b=decode(img,img.width,img.height,false);if(b.length){ok++;await acceptScreen(b)}
  }catch{}finally{URL.revokeObjectURL(url)}
 }
 await jobs.settled();
 if(token===session){if(box&&!finishing)ui.receive('paused');$('photos').textContent='导入图片';importing(false);if(!ok)say('未读到清晰的文件码，请使用保留全部定位色块的完整截图。')}
};
$('nextReceive').onclick=()=>{
 if(!receivedFile)return;
 clearReception(false);
 return openCamera()
};
$('clear').onclick=()=>{
 if(box&&!confirm(receivedFile?'请先确认文件已保存。确定清空当前接收记录？':'清空后需要重新扫码，确认清空？'))return;
 clearReception()
};
function clearReception(remove=true){
 if(remove&&box)jobs.remove(jobs.key(box.m));
 matching=null;matchFirst=true;session++;show('engineRow',true);show('probeRow',true);$('probe').checked=false;show('qualityRow',true);show('acquireRow',true);resetStats();show('resumeBox',true);show('unlock',false);$('badkey').textContent='';$('secret').value='';$('decrypt').disabled=false;
 cacheNote();$('receiveLabel').textContent='接收文件';receivedFile=null;batches.closeZip();clips.clearResult();show('nativeSave',false);box=null;finishing=false;stop();say();if(download)URL.revokeObjectURL(download);download='';
 $('save').removeAttribute('href');$('save').removeAttribute('download');show('save',false);show('camera',true);show('photos',true);
 $('photos').textContent='导入图片';importing(false);progress();updateTasks();canvas.width=1;ui.receive('idle')
};
$('save').onclick=()=>{if(receivedFile)jobs.downloaded(box.m)};
$('nativeSave').onclick=()=>receivedFile&&batches.share([receivedFile]);
const mobile=/iPhone|iPad|Android/i.test(navigator.userAgent||'')||(/Macintosh/i.test(navigator.userAgent||'')&&navigator.maxTouchPoints>1)||!!window.matchMedia?.('(max-width:760px)').matches;
applySettings('send');
applySettings('receive');
$('persist').checked=settings.options.persist;
ui=createWorkspace(store,{
 info:()=>({reading,loading,hasTask:!!src,editing:batches.editing()||clips.editing(),draft:clips.editing(),running:timer!==null,live:!!stream}),
 apply:applySettings, fit:fitColour, pause, run, step, mode, chooseFiles:batches.choose, say, saveObject,
 wasm:jsQR.pbEngine.wasm,
 updateWake:()=>{if(!settings.options.awake)releaseScreen();else if(stream||timer!==null)keepScreen()}
});
ui.receive('idle');
mode(mobile);
if(!globalThis.crypto?.subtle)say('当前页面缺少本地校验功能。请使用新版浏览器，iPhone 请通过 HTML Local Library for Safari 打开。');
for(const id of ['camera','photos','importProgress','persist','clear','manageTasks','quickCheck'])$(id).disabled=true;
restoreCache();
setInterval(()=>{if(stream&&!finishing)updateRate()},1000);
window.addEventListener('pagehide',()=>{pause();releaseEncoder();stop()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();releaseEncoder();if(stream||cameraPending)stop()}else if(src&&!reading&&!streamOut){prepareQueue();bufferStatus()}});
})();
