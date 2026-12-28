const {browserTest,download,shot,engine} = require('./browser-helpers.cjs');
const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const pass='example-3841';
const doc={name:'体积与内容验证.xlsx',mimeType:'application/octet-stream',buffer:randomBytes(26300)};
const close = (page,id) => page.click('[data-close="'+id+'"]');
async function fit(page) {
  const size=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
  assert(size[0]<=size[1]+1,'Page overflow '+size);
}
async function readConfig(page){
  return page.evaluate(()=>JSON.parse(localStorage.getItem('paperbridge.preferences.v2')));
}
async function settings(pageFor){
  const p=await pageFor();
  assert(await p.isVisible('#start'));
  assert.equal(await p.getAttribute('#quick','aria-pressed'),'true');
  assert.equal(await p.getAttribute('#four','aria-pressed'),'true');
  await p.click('#colorTrial');
  await p.click('#pro');
  await p.click('#density [data-v="1200"]');
  await p.click('#speed [data-v="6"]');
  await p.selectOption('#setupCadence','pair');
  await p.uncheck('#zip');
  await p.check('#lock');
  await p.fill('#pass',pass);
  await p.fill('#confirmPass',pass);
  await p.check('#autoFull');
  await p.click('#sendProfiles');
  await p.fill('#profileName','日常 <b>测试</b>');
  await p.click('#createProfile');
  assert.equal(await p.locator('#profileList b').count(),0);
  const file=await download(p,'#exportProfiles');
  assert.equal(file.name,'纸桥常用配置.json');
  const saved=JSON.parse(file.buffer);
  assert.equal(saved.profiles.length,1);
  assert(!file.buffer.includes(pass));
  assert.equal(saved.profiles[0].values.cadence,'pair');
  assert.equal(saved.profiles[0].values.lock,true);
  await p.click('#profileList .danger');
  await p.setInputFiles('#configFile',file);
  await p.waitForSelector('#profileList .link');
  await p.setInputFiles('#configFile',file);
  await p.waitForFunction(()=>document.querySelector('#profileStatus').textContent.includes('跳过 1'));
  await p.setInputFiles('#configFile',{...file, buffer:Buffer.from('{"broken":true}')});
  await p.waitForSelector('#profileStatus.error');
  assert.equal(await p.locator('#profileList>.row').count(),1);
  await close(p,'profiles');
  await p.click('#quick');
  await p.click('#sendProfiles');
  await p.click('#profileList .link');
  await close(p,'profiles');
  assert.equal(await p.inputValue('#pass'),'');
  await p.click('#receive');
  await p.selectOption('#quality','2160-30');
  await p.selectOption('#engine','fixed2');
  await p.selectOption('#acquire','scaled');
  await p.click('#receiveProfiles');
  await p.fill('#profileName','4K 摄像头');
  await p.click('#createProfile');
  await close(p,'profiles');
  const current=await readConfig(p);
  assert.deepEqual(current.send,saved.profiles[0].values);
  assert.deepEqual(current.receive,{quality:'2160-30',engine:'fixed2',acquire:'scaled'});
  assert(!JSON.stringify(current).includes(pass));
  await p.reload();
  assert.equal(await p.getAttribute('#pro','aria-pressed'),'true');
  assert.equal(await p.getAttribute('#density [data-v="1200"]','aria-pressed'),'true');
  assert.equal(await p.inputValue('#pass'),'');
  assert(await p.isChecked('#autoFull'));
  assert.equal(await p.inputValue('#setupCadence'),'pair');
  await p.click('#receive');
  assert.equal(await p.inputValue('#quality'),'2160-30');
  await p.click('#camera');
  await p.waitForSelector('#msg');
  assert.match(await p.textContent('#msg'),/权限/);
  assert(await p.isEnabled('#camera'));
  await p.click('#settings');
  await p.uncheck('#remember');
  await close(p,'prefs');
  await p.reload();
  assert.equal(await p.getAttribute('#quick','aria-pressed'),'true');
  assert.equal(await p.inputValue('#quality'),'1080-30');
  assert.equal((await readConfig(p)).profiles.length,2);
  await p.close();
  console.log('profiles, saved preferences, unsupported camera, non-persistence of passwords OK');
}
async function controls(pageFor) {
  const p=await pageFor('2.2',1366,768,()=>{
    Object.defineProperty(document,'fullscreenEnabled',{value:false});
    window.holds=0;
    Object.defineProperty(navigator,'wakeLock',{value:{request:async()=>{
      window.holds++;
      return {addEventListener(){},async release(){window.holds--}};
    }}});
  });
  for(const width of [320,360,375,390,414,600,760,768,800,980,1024,1280,1440]){
    await p.setViewportSize({width,height:width<600?700:800});
    await fit(p);
    await p.click('#pro');
    await fit(p);
    await p.click('#simple');
    await p.click('#receive');
    await fit(p);
    await p.click('#send');
  }
  await p.setViewportSize({width:1366,height:768});
  await p.check('#lock');
  await p.setInputFiles('#file',doc);
  await p.waitForSelector('#queued');
  assert((await p.textContent('#pendingName')).includes(doc.name));
  await p.fill('#pass',pass);
  await p.fill('#confirmPass','mismatch');
  await p.click('#prepare');
  assert.match(await p.textContent('#keyError'),/不同/);
  assert(!(await p.isVisible('#play')));
  await p.fill('#confirmPass',pass);
  await p.press('#confirmPass','Enter');
  await p.waitForSelector('#play');
  assert.match(await p.textContent('#details'),/已加密/);
  assert.equal(await p.inputValue('#pass'),'');
  assert.equal(await p.textContent('#pendingName'),'');
  assert(!(JSON.stringify(await readConfig(p)).includes(doc.name)));
  await p.click('#change');
  await p.uncheck('#lock');
  await p.check('#autoFull');
  await p.setInputFiles('#file',{...doc,name:'不支持.exe'});
  await p.waitForSelector('#msg');
  await p.evaluate(()=>{
    const transfer=new DataTransfer();
    transfer.items.add(new File(['1'],'a.csv'));
    transfer.items.add(new File(['2'],'b.csv'));
    document.getElementById('drop').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
  });
  assert.equal(await p.locator('#batchList > div').count(),2);
  await p.click('#batchCancel');
  await p.evaluate(()=>{
    const transfer=new DataTransfer();
    transfer.items.add(new File([crypto.getRandomValues(new Uint8Array(53000))],'拖放测试.csv'));
    document.body.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
  });
  await p.waitForSelector('#play');
  assert.equal(await p.textContent('#filename'),'拖放测试.csv');
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.inputValue('#seek'),'2');
  await p.keyboard.press('ArrowLeft');
  assert.equal(await p.inputValue('#seek'),'1');
  await p.click('#toggle');
  await p.waitForSelector('#play.focus.running');
  assert.equal(await p.evaluate(()=>window.holds),1);
  await p.keyboard.press('Space');
  await p.waitForFunction(()=>!document.querySelector('#play.running'));
  assert.equal(await p.evaluate(()=>window.holds),0);
  for(const [width,height] of [[1440,900],[1024,768],[800,600],[844,390],[568,320],[375,667],[320,568]]){
    await p.setViewportSize({width,height});
    const bounds=await p.evaluate(()=>['code','toggle','full','prev','next'].map(id=>{
      const rect=document.getElementById(id).getBoundingClientRect();
      return [id,rect.x,rect.y,rect.right,rect.bottom];
    }));
    for(const [name,x,y,right,bottom] of bounds)assert(x>=-1&&y>=-1&&right<=width+1&&bottom<=height+1,name+' outside '+width+'×'+height+' '+[x,y,right,bottom]);
  }
  await p.keyboard.press('Escape');
  await p.waitForSelector('#play:not(.focus)');
  await p.keyboard.press('f');
  await p.waitForSelector('#play.focus');
  await p.click('#full');
  await p.click('#change');
  await p.click('#tools');
  await p.click('#sample');
  await p.waitForSelector('#play');
  assert.match(await p.textContent('#filename'),/试传/);
  await p.close();
  console.log('responsive geometry, drag/drop, fullscreen fallback, keyboard, wake lock lifecycle OK');
}

async function png(p,i){
  const src=await p.evaluate(n=>{
    const seek=document.getElementById('seek');
    seek.value=n;
    seek.dispatchEvent(new Event('input',{bubbles:true}));
    return document.getElementById('code').toDataURL('image/png');
  },i);
  return {name:'page-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(src.split(',')[1],'base64')};
}

async function roundtrip(pageFor,oldSender){
  const tx=await pageFor(oldSender?'1.9.4':'2.2');
  const rx=await pageFor(oldSender?'2.2':'1.9.4',390,844,()=>{
    window.buzzes=[];
    Object.defineProperty(navigator,'vibrate',{value:t=>{window.buzzes.push(t);return true}});
  });
  assert(await rx.isVisible('#read'));
  // The unmodified 1.9.4 sender sometimes reuses a tile while WebKit still
  // needs it. Exercise its single-code path here, plus the full 2.2 matrix.
  const legacyWebKit = engine==='webkit' && oldSender;
  const pages=legacyWebKit ? 10 : 3;
  const firstPct=legacyWebKit ? '10%' : '42%';
  await tx.click('#colorTrial');
  if(legacyWebKit)await tx.click('#single');
  await tx.uncheck('#zip');
  await tx.check('#lock');
  await tx.fill('#pass',pass);
  await tx.fill('#confirmPass',pass);
  await tx.setInputFiles('#file',doc);
  await tx.waitForSelector('#play');
  assert.equal(await tx.inputValue('#pass'),'');
  assert.equal(await tx.getAttribute('#seek','max'),String(pages));
  const images=[];
  for(let i=1;i<=pages;i++)images.push(await png(tx,i));
  if(!oldSender){
    for(const i of [3,1,3,2,2,3,3]){
      assert((await png(tx,i)).buffer.equals(images[i-1].buffer),'matrix tile changed on redraw');
    }
  }
  const task=await download(tx,'#taskSave');
  assert.match(task.name,/\.pbs$/);
  assert(!task.buffer.includes(doc.buffer));
  let reference=images[pages-1];
  const restoreSingle=engine==='webkit';
  if(restoreSingle && !oldSender){
    await tx.click('#playOptions summary');
    await tx.selectOption('#view','1');
    reference=await png(tx,9);
  }
  await tx.close();
  const tx2=await pageFor(oldSender?'2.2':'1.9.4');
  if(restoreSingle) {
    if(oldSender)await tx2.click('#pro');
    await tx2.click('#single');
  }
  await tx2.setInputFiles('#taskFile',task);
  await tx2.waitForSelector('#play');
  const resumedPage=restoreSingle&&!oldSender ? 9 : pages;
  assert.equal(await tx2.inputValue('#seek'),String(resumedPage));
  assert.equal(await tx2.inputValue('#spectrum'),'dual');
  const restored=await png(tx2,resumedPage);
  // PNG encoders can include differing metadata. Compare the rendered channel
  // values, then actually decode the restored last frame on the receiving page.
  const difference=await tx2.evaluate(async base64=>{
    const source=document.getElementById('code');
    const canvas=document.createElement('canvas');
    canvas.width=source.width;canvas.height=source.height;
    const image=new Image();
    image.src='data:image/png;base64,'+base64;
    await image.decode();
    const ctx=canvas.getContext('2d');
    ctx.drawImage(image,0,0);
    const a=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    const b=source.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    let max=0,count=0;
    for(let i=0;i<a.length;++i)if(a[i]!==b[i]){max=Math.max(max,Math.abs(a[i]-b[i]));count++}
    return {max,count};
  },reference.buffer.toString('base64'));
  console.log('restored screen',difference);
  assert.equal(difference.max,0);
  if(restoreSingle&&!oldSender)images.splice(-1,1,restored,await png(tx2,10));
  else images[pages-1]=restored;
  await tx2.close();
  await rx.bringToFront();
  await rx.setInputFiles('#images',images[0]);
  await rx.waitForFunction(()=>!document.getElementById('photos').disabled);

  await rx.waitForFunction(pct=>document.getElementById('pct').textContent===pct,firstPct);
  const progress=await download(rx,'#exportProgress');
  assert.match(progress.name,/\.pbr$/);
  const auto=await rx.isChecked('#persist');
  if(auto) {
    await rx.reload();
    await rx.waitForFunction(pct=>document.getElementById('pct').textContent===pct,firstPct);
  }
  await rx.close();
  const rx2=await pageFor(oldSender?'1.9.4':'2.2',390,844,()=>{
    window.buzzes=[];
    Object.defineProperty(navigator,'vibrate',{value:t=>{window.buzzes.push(t);return true}});
  });
  await rx2.setInputFiles('#backup',progress);
  await rx2.waitForFunction(pct=>document.getElementById('pct').textContent===pct,firstPct);
  await rx2.setInputFiles('#images',images.slice(1));
  await rx2.waitForSelector('#unlock');
  assert.equal(await rx2.textContent('#pct'),'100%');
  assert(!(await rx2.isVisible('#save')));
  assert(!(await rx2.textContent('#incoming')).includes(doc.name));
  await rx2.fill('#secret','incorrect');
  await rx2.click('#decrypt');
  await rx2.waitForFunction(()=>document.getElementById('badkey').textContent.length>0);
  assert(!(await rx2.isVisible('#save')));
  assert.equal(await rx2.evaluate(()=>window.buzzes.length),0);
  await rx2.fill('#secret',pass);
  await rx2.click('#decrypt');
  await rx2.waitForSelector('#save');
  assert.match(await rx2.textContent('#gaps'),/SHA-256/);
  if(!oldSender){
    assert.equal(await rx2.evaluate(()=>window.buzzes.length),1);
    await shot(rx2,'result');
  }
  const out=await download(rx2,'#save');
  assert.equal(out.name,doc.name);
  assert(out.buffer.equals(doc.buffer),'restored file bytes differ');
  await rx2.click('#clear');
  assert.equal(await rx2.textContent('#pct'),'0%');
  assert(!(await rx2.isVisible('#save')));
  assert.equal(await rx2.getAttribute('#save','href'),null);
  assert(await rx2.isVisible('#camera'));
  await rx2.close();
  console.log(oldSender?'1.9.4 → 2.2':'2.2 → 1.9.4','task and progress roundtrip, auto cache:',auto,'password retry and original bytes OK');
}

async function fallback(pageFor){
  const p=await pageFor('2.2',390,844,()=>{
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('disabled','SecurityError')}});
    Object.defineProperty(window,'indexedDB',{value:undefined});
    Object.defineProperty(window,'CompressionStream',{value:undefined});
    Object.defineProperty(navigator,'vibrate',{value:undefined});
    Object.defineProperty(navigator,'wakeLock',{value:undefined});
  });
  assert(await p.isVisible('#storageWarning'));
  assert(!(await p.isChecked('#persist')));
  assert(!(await p.isEnabled('#persist')));
  assert(await p.isEnabled('#camera'));
  await p.click('#settings');
  for(const id of ['awake','vibrate'])assert(!(await p.isEnabled('#'+id)));
  await close(p,'prefs');
  await p.click('#send');
  await p.click('#colorTrial');
  assert(!(await p.isEnabled('#zip')));
  assert(!(await p.isChecked('#zip')));
  await p.setInputFiles('#file',doc);
  await p.waitForSelector('#play');
  assert.match(await p.textContent('#packed'),/原始/);
  await p.close();
  console.log('blocked storage, no vibration/wake/compression OK');
}

browserTest(async pageFor=>{
  const only = process.env.ONLY;
  if(!only||only==='settings')await settings(pageFor);
  if(!only||only==='controls')await controls(pageFor);
  if(!only||only==='transfer'){
    await roundtrip(pageFor,true);
    await roundtrip(pageFor,false);
  }
  if(!only||only==='fallback')await fallback(pageFor);
}).catch(e=>{console.error(e);process.exitCode=1});
