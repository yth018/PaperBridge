const paths = require('./paths.cjs');
// Token-level DOM fixture for the existing optical and worker tests. Browser tests
// separately exercise the actual markup, user events, layout and storage.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {resolveObjectURL} = require('node:buffer');

async function app(mobile, {version='2.2', grouped=false, Worker, db=new Map(), prefs=new Map()}={}) {
  const html = fs.readFileSync(paths.page(version),'utf8');
  const code = html.split('<script>')[1].split('</script>')[0];
  const ids = Array.from(html.matchAll(/ id="([^"]+)"/g),m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const m of code.matchAll(/\$\('([a-zA-Z]+)'\)/g))assert(ids.includes(m[1]),m[1]);
  const req = val => {const q={result:val};queueMicrotask(()=>q.onsuccess());return q};
  const indexedDB = {open(){return req({
    close(){},transaction(){
      if(['2.1','2.2'].includes(version)){
        const tx={objectStore:name=>{
          const key=k=>name+':'+JSON.stringify(k);
          const keys=range=>[...db.keys()].filter(k=>k.startsWith(name+':')&&(!range||(JSON.parse(k.slice(name.length+1))[0]===range.prefix&&JSON.parse(k.slice(name.length+1))[1]>=range.from&&JSON.parse(k.slice(name.length+1))[1]<=range.to)));
          return {put:(v,k)=>db.set(key(k),v),clear:()=>keys().forEach(k=>db.delete(k)),
            delete:k=>k?.prefix?keys(k).forEach(i=>db.delete(i)):db.delete(key(k)),
            getAll:range=>req(keys(range).map(k=>db.get(k)))};
        }};
        queueMicrotask(()=>tx.oncomplete?.());return tx;
      }
      return {objectStore:()=>({
      put:(val,k)=>db.set(k,val),clear:()=>db.clear(),
      getAll:()=>req([...db].sort((a,b)=>a[0]-b[0]).map(v=>v[1]))
    })}}
  })}};
  let download;
  const imageCanvas={fillRect(){},putImageData(v){this.img=v}};
  function stub(){
    const classes=new Set();
    return {
      children:[],value:'',textContent:'',dataset:{},
      click(){if(this.href)download=resolveObjectURL(this.href);else if(!this.disabled)return this.onclick?.()},
      remove(){},addEventListener(){},focus(){},appendChild(){},close(){this.open=false},showModal(){this.open=true},
      classList:{add:v=>classes.add(v),remove:v=>classes.delete(v),toggle:(v,on)=>on?classes.add(v):classes.delete(v)},
      setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},getContext(){return imageCanvas}
    };
  }
  const els=Object.fromEntries(ids.map(i=>[i,stub()]));
  for(const m of html.matchAll(/<[^<>]* id="([^"]+)"[^<>]*>/g)){
    const e=els[m[1]];
    e.hidden=/\shidden\b/.test(m[0]);
    e.disabled=/\sdisabled\b/.test(m[0]);
    e.checked=/\schecked\b/.test(m[0]);
  }
  for(const key of ['speed','density']){
    const markup=html.split('id="'+key+'"')[1].split('</div>')[0];
    els[key].children=Array.from(markup.matchAll(/data-v="(\d+)"/g),m=>({...stub(),dataset:{v:Number(m[1])}}));
  }
  els.cadence.value='auto';els.engine.value='auto';els.quality.value='1080-30';els.acquire.value='auto';
  const sandbox={
    atob, Worker, requestAnimationFrame:()=>1,cancelAnimationFrame(){},performance,
    Uint8Array,Uint8ClampedArray,Math,File,CompressionStream,DecompressionStream,
    matchMedia:()=>({matches:mobile}),indexedDB,IDBKeyRange:{bound:([prefix,from],[,to])=>({prefix,from,to})},localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)},
    navigator:{canShare:()=>true,share:async()=>{},mediaDevices:{getUserMedia:async()=>{throw Object.assign(Error(),{name:'NotAllowedError'})}}},
    Blob,URL,TextDecoder,TextEncoder,setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){},
    crypto:globalThis.crypto,confirm:()=>true,console,
    document:{currentScript:Worker ? {textContent:code} : null,body:stub(),querySelector:q=>q==='.top p'?stub():null,
      getElementById:id=>els[id],createElement:stub,querySelectorAll:()=>[],addEventListener(){}},
    addEventListener(){}
  };
  if(Worker)sandbox.ImageData=class ImageData{constructor(data,width,height){Object.assign(this,{data,width,height})}};
  sandbox.window=sandbox;
  const cut=code.lastIndexOf('})();');
  const probes=`
    globalThis.test={readyPages,releaseEncoder,z:()=>streamOut,applyFallback:()=>useLocal(streamOut),
      sourceText:()=>senderCode,capacity,pool:()=>pool,pushFrame,engineLabel,tick,phase:()=>phase,
      openCamera,stop,mode,startStream,decode,pick,accept,Optic,layout,makePlan,advance,acceptScreen,currentPacket,Relay,
      view:()=>[frame,round,lanes],frameAt:(i,r)=>{round=r;frame=i;draw()},source:()=>src,box:()=>box,ready:()=>ready};`;
  vm.runInNewContext(code.slice(0,cut)+probes+code.slice(cut),sandbox);
  await new Promise(resolve=>setImmediate(resolve));
  assert(sandbox.test.ready());
  if(grouped && !mobile){
    els.density.children.find(b=>b.dataset.v===600).click();
    els.speed.children.find(b=>b.dataset.v===3).click();
    els.fountain.checked=false;
    els.fountain.onchange?.();
  }
  return {db,prefs,imageCanvas,sandbox,e:els,get:()=>download,...sandbox.test};
}

function canvasPixels(tx){
  const c=tx.e.code;
  let pixels;
  const colors={'white':[255,255,255],'#000':[0,0,0],'#ff00ff':[255,0,255],'#00ff00':[0,255,0],'#ff321e':[255,50,30],'#1650ff':[22,80,255]};
  const context={fillRect(x,y,b,h){
    if(!pixels||pixels.length!==4*c.width*c.height)pixels=new Uint8ClampedArray(4*c.width*c.height);
    const v=colors[this.fillStyle];
    for(let j=y;j<y+h;j++)for(let i=x;i<x+b;i++){let at=4*(c.width*j+i);pixels[at]=v[0];pixels[at+1]=v[1];pixels[at+2]=v[2];pixels[at+3]=255}
  }};
  c.getContext=()=>context;
  return {c,context,pixels:()=>pixels};
}
module.exports={app,canvasPixels};
