const paths = require('./paths.cjs');
// Controlled browser loopback: both frames are served from memory. No real device,
// camera permissions, network server or pre-recorded user file is involved.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const loopMiB=Number(process.env.LOOP_MIB||0);
assert(Number.isInteger(loopMiB)&&loopMiB>=0&&loopMiB<=64);
const samples = loopMiB?1:Number(process.env.PAIRS || 3);
const modes = loopMiB?['2.2']:(process.env.VERSIONS || '2.1,2.2').split(',');
const results = Object.fromEntries(modes.map(v=>[v,[]]));

async function measure(browser,version,run) {
  const page=await browser.newPage({viewport:{width:1810,height:900},offline:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const host='http://localhost/';
  const html=fs.readFileSync(paths.page(version));
  await page.route('**/*',route=>{
    const url=route.request().url();
    if(url===host)return route.fulfill({contentType:'text/html',body:
      '<style>body{display:flex;margin:0}iframe{border:0}</style><iframe src="/tx" width="1366" height="900"></iframe><iframe src="/rx" width="414" height="896"></iframe>'});
    if(url===host+'tx'||url===host+'rx')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    errors.push(url);
    return route.abort();
  });
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'mediaDevices',{value:{enumerateDevices:async()=>[],getUserMedia:async()=>{
      if(location.pathname!=='/rx')throw Error('Unexpected camera request');
      const src=parent.frames[0].document.getElementById('code');
      const feed=document.createElement('canvas');
      feed.width=1920;
      feed.height=1080;
      const ctx=feed.getContext('2d',{alpha:false});
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,1920,1080);
      ctx.imageSmoothingEnabled=false;
      const draw=()=>ctx.drawImage(src,528,108,864,864);
      draw();
      const stream=feed.captureStream(30);
      const timer=setInterval(()=>{
        if(!stream.active){clearInterval(timer);return}
        draw();
      },1000/30);
      return stream;
    }}});
    Object.defineProperty(navigator,'wakeLock',{value:undefined});
    Object.defineProperty(navigator,'vibrate',{value:undefined});
  });
  await page.goto(host);
  const tx=page.frames().find(f=>f.url()===host+'tx');
  const rx=page.frames().find(f=>f.url()===host+'rx');
  const current=version!=='1.9.4';
  await tx.click('#colorTrial');
  if(loopMiB){
    await tx.check('#lock');
    await tx.fill('#pass','generated-loopback');
    await tx.fill('#confirmPass','generated-loopback');
    await tx.evaluate(mib=>{
      const data=new Uint8Array(mib*1048576);
      for(let i=0;i<data.length;i++)data[i]=(i*37+(i>>>12))&255;
      const selection=new DataTransfer();
      selection.items.add(new File([data],'本地长测.7z'));
      const input=document.getElementById('file');input.files=selection.files;
      input.dispatchEvent(new Event('change'));
    },loopMiB);
  }else{
    if(current)await tx.click('#tools');
    await tx.click('#longTrial');
  }
  await tx.waitForFunction(()=>document.getElementById('txBuffer').textContent.includes('缓存 15 屏'));
  const id=await tx.textContent('#details');
  assert.match(id,/1400 B/);
  if(current)await rx.click('#tools');
  await rx.check('#probe');
  await rx.click('#camera');
  await rx.waitForFunction(()=>document.getElementById('decoder').textContent.includes('8/8'),null,{timeout:12000});
  assert.equal(await rx.textContent('#pct'),'0%');
  if(current && process.env.PB_WORK && run===0){
    await rx.locator('body').screenshot({path:path.join(process.env.PB_WORK,'scan-probe.png')});
  }
  await page.evaluate(()=>{
    const [tx,rx]=[frames[0].document,frames[1].document];
    if(rx.getElementById('endProbe'))rx.getElementById('endProbe').click();
    else rx.getElementById('probe').click();
    tx.getElementById('toggle').click();
  });
  if(current && process.env.PB_WORK && run===0){
    await rx.waitForFunction(()=>parseInt(document.getElementById('pct').textContent)>25);
    await page.screenshot({path:path.join(process.env.PB_WORK,'scan-active.png'),clip:{x:1366,y:0,width:414,height:896}});
  }
  if(loopMiB){
    const progress=setInterval(async()=>{
      try{
        console.log(await rx.textContent('#pct'),await rx.textContent('#bps'),await rx.textContent('#gaps'));
      }catch{}
    },30000);
    try{await rx.waitForSelector('#unlock:not([hidden])',{timeout:60000+loopMiB*35000});}
    finally{clearInterval(progress);}
    await tx.click('#toggle');
    await rx.fill('#secret','generated-loopback');await rx.click('#decrypt');
  }
  await rx.waitForSelector('#save:not([hidden])',{timeout:25000});
  if(!loopMiB)await tx.click('#toggle');
  const info=await rx.textContent('#benchmark'),summary=await rx.textContent('#summaryLine');
  const rate=+(info.match(/平均 ([\d.]+) KB\/s/)||[])[1];
  assert(rate>0);
  assert.match(await rx.textContent('#gaps'),/SHA-256/);
  assert.match(summary,/1920 × 1080/);
  assert.match(summary,/WASM/);
  assert.equal(await rx.getAttribute('#save','download'),loopMiB?'本地长测.7z':'纸桥长测.csv');
  if(loopMiB){
    const [file]=await Promise.all([page.waitForEvent('download'),rx.click('#save')]);
    const data=fs.readFileSync(await file.path());
    assert.equal(data.length,loopMiB*1048576);
    for(let i=0;i<data.length;i++)if(data[i]!==((i*37+(i>>>12))&255))throw Error('Unexpected byte at '+i);
    console.log('Full virtual camera playback, AES decrypt and byte equality OK',data.length);
  }
  assert.equal(await rx.textContent('#pct'),'100%');
  assert.deepEqual(errors,[]);
  const refresh=await tx.textContent('#realRate');
  console.log(version,run,id,refresh,info);
  if(run>0)results[version].push({id,rate,refresh,info,summary});
  await page.close();
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.PB_CHROMIUM,headless:true});
  try{
    console.log('Browser',browser.version(),'virtual camera 1920×1080 at 30fps, 864×864 QR, 1400 B × 8, 10 screens/s, round 0 warms up');
    for(let i=loopMiB?1:0;i<=samples;i++){
      for(const v of i%2?modes:[...modes].reverse())await measure(browser,v,i);
    }
    assert.equal(new Set(Object.values(results).flat().map(r=>r.id)).size,1);
    for(const [v,rows] of Object.entries(results)){
      const rates=rows.map(r=>r.rate).sort((a,b)=>a-b);
      const mid=Math.floor(rates.length/2);
      console.log(v,'KB/s',rates,'median',(rates[mid]+rates[rates.length-1-mid])/2);
    }
    if(process.env.PB_WORK)fs.writeFileSync(path.join(process.env.PB_WORK,loopMiB?'loop-'+loopMiB+'.json':'rates.json'),JSON.stringify(results,null,2)+'\n');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
