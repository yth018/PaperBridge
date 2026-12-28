const {browserTest,download,shot,engine}=require('./browser-helpers.cjs');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const file=(name,buffer)=>({name,buffer,mimeType:'application/octet-stream'});
const pass='batch-example';
const files=[file('月报.xlsx',randomBytes(17032)),file('说明.txt',Buffer.from('批量保存测试\n'.repeat(124))),file('归档.7z',randomBytes(5912))];
const zip=file('会议资料.ZIP',execFileSync('python3',['-c',[
  'import io,sys,zipfile,os',
  'b=io.BytesIO()',
  'with zipfile.ZipFile(b,"w",8) as z:z.writestr("目录/纪要.txt",os.urandom(19500))',
  'sys.stdout.buffer.write(b.getvalue())'].join('\n')]));
const fit=async p=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
async function screens(p){
  await p.waitForSelector('#play');
  const n=Number(await p.getAttribute('#seek','max')),images=[];
  for(let i=1;i<=n;i++){
    const base=await p.evaluate(index=>{
      const seek=document.getElementById('seek');seek.value=index;
      seek.dispatchEvent(new Event('input',{bubbles:true}));
      return document.getElementById('code').toDataURL().split(',')[1];
    },i);
    images.push({...file('screen-'+i+'.png',Buffer.from(base,'base64')),mimeType:'image/png'});
  }
  return images;
}
async function openDb(page,expire=false){
  return page.evaluate(async expired=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('paperbridge-tasks-v22');
    req.onerror=()=>reject(Error('cannot open DB'));
    req.onsuccess=()=>{
      const db=req.result,tx=db.transaction(['jobs','frames'],expired?'readwrite':'readonly');
      const jobs=tx.objectStore('jobs'), rows=jobs.getAll(), count=tx.objectStore('frames').count();
      rows.onsuccess=()=>{
        if(expired)for(const row of rows.result)jobs.put({...row,time:Date.now()-86401000},row.key);
      };
      tx.oncomplete=()=>{db.close();resolve({jobs:rows.result,frames:count.result})};
      tx.onabort=()=>reject(Error('aborted'));
    };
  }),expire);
}
async function images(page,list){
  await page.setInputFiles('#images',list);
  await page.waitForFunction(()=>!document.querySelector('#photos').disabled);
}
async function reload(page){
  await page.reload();
  await page.waitForFunction(()=>!document.querySelector('#manageTasks').disabled);
}
const checkFile=(out,source)=>{assert.equal(out.name,source.name);assert(out.buffer.equals(source.buffer));};
async function many(pageFor){
  const tx=await pageFor('2.2',1440,900);
  await shot(tx,'send');
  await tx.check('#lock');
  await tx.setInputFiles('#file',[files[0],files[1]]);
  await tx.setInputFiles('#file',files[0]);
  assert.match(await tx.textContent('#msg'),/重复/);
  await tx.setInputFiles('#file',file('bad.exe',Buffer.from('1')));
  assert.equal(await tx.locator('#batchList > div').count(),2);
  await tx.click('#batchList > div:last-child button');
  await tx.setInputFiles('#file',files.slice(1));
  assert.equal(await tx.locator('#batchList > div').count(),3);
  await shot(tx,'batch');
  for(const width of [320,390,760,1440]){
    await tx.setViewportSize({width,height:900});await fit(tx);
  }
  await tx.click('#batchSend');
  await tx.waitForSelector('#queued');
  await tx.fill('#pass',pass);await tx.fill('#confirmPass',pass);
  await tx.click('#prepare');
  const a=await screens(tx);
  assert(a.length>2);
  assert.match(await tx.textContent('#packed'),/3 份文件/);
  const pbs=await download(tx,'#taskSave');
  assert(!pbs.buffer.includes('月报.xlsx'));
  await tx.click('#change');
  await tx.setInputFiles('#taskFile',pbs);
  const recovered=await screens(tx);
  assert.equal(recovered.length,a.length);
  await tx.click('#change');
  await tx.uncheck('#lock');
  await tx.setInputFiles('#file',zip);
  const b=await screens(tx);
  assert.match(await tx.textContent('#packed'),/原样/);
  await tx.click('#change');
  await tx.setInputFiles('#file',file('照片.RAR',Buffer.alloc(1200,67)));
  const c=await screens(tx);
  await tx.close();
  const p=await pageFor('2.2',390,844,()=>{
    window.shared=[];
    Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
    Object.defineProperty(navigator,'share',{value:async({files})=>{window.shared.push(files.map(f=>f.name))},configurable:true});
  });
  await shot(p,'receive');
  assert(await p.isChecked('#persist'));
  await images(p,a[0]);
  const pctA=await p.textContent('#pct');
  assert.notEqual(pctA,'0%');
  const progress=await download(p,'#exportProgress');
  await p.click('#newReception');
  assert.equal(await p.textContent('#pct'),'0%');
  await images(p,b[0]);
  const pctB=await p.textContent('#pct');
  assert.equal((await openDb(p)).jobs.length,2);
  await reload(p);
  assert.equal(await p.textContent('#pct'),pctB);
  await p.click('#manageTasks');
  assert.equal(await p.locator('#taskList article').count(),2);
  assert(!(await p.textContent('#taskList')).includes('月报'));
  await shot(p,'tasks');
  await p.click('#taskList article:last-child button:first-child');
  await p.waitForSelector('#taskDialog',{state:'hidden'});
  assert.equal(await p.textContent('#pct'),pctA);
  await images(p,b.slice(1)); // auto-match B while A is selected
  await p.waitForSelector('#save');
  checkFile(await download(p,'#save'),zip);
  await p.click('#unpack');
  await p.waitForSelector('#members button');
  assert.match(await p.textContent('#zipStatus'),/CRC32/);
  assert.equal((await openDb(p)).jobs.length,1);
  await p.click('#manageTasks');
  assert.match(await p.textContent('#taskList'),/已发起下载/);
  await p.click('#taskList article:last-child button:first-child');
  await p.waitForSelector('#taskDialog',{state:'hidden'});
  assert.equal(await p.textContent('#pct'),pctA);
  await p.setInputFiles('#backup',progress);
  await p.waitForFunction(()=>!document.getElementById('importProgress').disabled);
  assert.equal(await p.textContent('#msg'),'');
  await images(p,recovered.slice(1));
  await p.waitForSelector('#unlock');
  await reload(p);
  await p.waitForSelector('#unlock');
  assert(!(await p.textContent('#incoming')).includes(files[0].name));
  await p.fill('#secret','wrong');await p.click('#decrypt');
  await p.waitForFunction(()=>document.getElementById('badkey').textContent.length);
  assert(!(await p.isVisible('#members')));
  await p.fill('#secret',pass);await p.click('#decrypt');
  await p.waitForSelector('#members button');
  assert.equal(await p.locator('#members > div').count(),files.length);
  assert.match(await p.textContent('#zipStatus'),/SHA-256/);
  await fit(p);await shot(p,'unpack');
  for(let i=0;i<files.length;i++)checkFile(await download(p,'#members > div:nth-child('+(i+1)+') button'),files[i]);
  const zipped=await download(p,'#save');
  assert(zipped.buffer.includes('月报.xlsx'));
  await p.click('#shareMembers');
  await p.click('#members > div:first-child button:last-child');
  assert.deepEqual(await p.evaluate(()=>window.shared),[files.map(f=>f.name),[files[0].name]]);
  assert.deepEqual(await openDb(p),{jobs:[],frames:0});
  await p.click('#clear');
  await images(p,c);
  checkFile(await download(p,'#save'),file('照片.RAR',Buffer.alloc(1200,67)));
  await p.click('#clear');
  await images(p,b[0]);await images(p,a[0]);
  await p.click('#manageTasks');
  await p.click('#taskList article:last-child .danger');
  assert.equal((await openDb(p)).jobs.length,1);
  await p.click('#clearTasks');
  assert.equal(await p.locator('#taskList article').count(),0);
  await p.click('[data-close="taskDialog"]');
  assert.deepEqual(await openDb(p),{jobs:[],frames:0});
  await images(p,b[0]);
  await openDb(p,true);await reload(p);
  assert.deepEqual(await openDb(p),{jobs:[],frames:0});
  assert.equal(await p.textContent('#pct'),'0%');
  await p.uncheck('#persist');
  await images(p,a[0]);await images(p,b[0]);
  assert.match(await p.textContent('#taskCount'),/2/);
  assert.deepEqual(await openDb(p),{jobs:[],frames:0});
  await reload(p);
  assert.equal(await p.textContent('#pct'),'0%');
  assert(!(await p.isChecked('#persist')));
  await p.close();
  console.log('Batch, encrypted .pbs/.pbr, restored two jobs, IDB cleanup, expiry, private mode, ZIP/RAR bytes, simulated share OK');
}
async function quick(pageFor){
  const tx=await pageFor();
  await tx.click('#colorTrial');
  const single=file('检测.7z',randomBytes(10800));
  await tx.setInputFiles('#file',single);
  const [image]=await screens(tx);
  await tx.close();
  const p=await pageFor('2.2',390,844);
  const direct=process.env.PB_DIRECT_FRAMES==='1'||(engine==='webkit'&&process.platform==='linux');
  await p.evaluate(async ({base,direct})=>{
    const source=new Image();source.src='data:image/png;base64,'+base;await source.decode();
    const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;
    const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
    ctx.fillStyle='#fff';ctx.fillRect(0,0,1920,1080);
    window.blank=false;
    const draw=()=>{if(window.blank)ctx.fillRect(0,0,1920,1080);else ctx.drawImage(source,528,108,864,864)};
    draw();
    window.setBlank=async value=>{
      window.blank=value;
      draw();
      const video=document.getElementById('video');
      // Drain frames already queued in the native video pipeline before probing.
      for(let i=0;i<4;i++)await new Promise(resolve=>video.requestVideoFrameCallback(resolve));
    };
    // Linux Playwright WebKit can return an active captureStream with no
    // frames even in a standalone video element. Feed the same canvas pixels
    // at 30 Hz there. No decoder, timing, quality or storage results are mocked.
    if(direct){
      const video=document.getElementById('video');
      Object.defineProperties(video,{
        videoWidth:{value:canvas.width},videoHeight:{value:canvas.height},
        readyState:{value:4},play:{value:async()=>{}},
        requestVideoFrameCallback:{value:fn=>setTimeout(()=>{draw();fn(performance.now())},1000/30)},
        cancelVideoFrameCallback:{value:id=>clearTimeout(id)}
      });
      const original=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(input,...args){
        return original.call(this,input===video?canvas:input,...args);
      };
    }
    Object.defineProperty(navigator,'mediaDevices',{value:{
      enumerateDevices:async()=>[],
      getUserMedia:async()=>{
        const stream=canvas.captureStream(30);
        if(!direct){
          const timer=setInterval(()=>{if(stream.active)draw();else clearInterval(timer)},1000/30);
        }
        return stream;
      }
    }});
  },{base:image.buffer.toString('base64'),direct});
  console.log('Quick scan source:',direct?'direct canvas frames':'native canvas stream');
  await p.click('#quickCheck');
  await p.waitForSelector('#quickResult',{timeout:15000});
  await fit(p);await shot(p,'quick');
  assert.equal(await p.textContent('#pct'),'0%');
  assert.equal((await openDb(p)).frames,0);
  assert.match(await p.textContent('#quickStats'),/四码定位 .*四色双层读全/);
  assert.match(await p.textContent('#quickAdvice'),/1400 B/);
  for(let i=0;i<4;i++)assert.match(await p.textContent('#tile'+i),/100%/);
  await p.evaluate(()=>window.setBlank(true));
  await p.click('#quickAgain');
  await p.waitForSelector('#quickResult');
  assert.match(await p.textContent('#quickStats'),/未定位/);
  assert.equal(await p.textContent('#pct'),'0%');
  await p.evaluate(()=>window.setBlank(false));
  await p.click('#endProbe');
  await p.waitForSelector('#save');
  checkFile(await download(p,'#save'),single);
  await p.close();
  console.log('Quick scan: synthetic 1080p frames, dual layers, 0 packets in probe, blank retry and live receive OK');
}
browserTest(async pageFor=>{
  if(!process.env.ONLY||process.env.ONLY==='many')await many(pageFor);
  if(!process.env.ONLY||process.env.ONLY==='quick')await quick(pageFor);
}).catch(e=>{console.error(e);process.exitCode=1});
