// Real browser file controls, workers, downloads and IndexedDB. Feed generated
// .pbr blocks to the receiver, plus the actual first/last screens as PNGs.
const {browserTest,download,engine}=require('./browser-helpers.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {source}=require('./paths.cjs');
const R=vm.runInThisContext(fs.readFileSync(source('lib.js'),'utf8')+';Relay');
const MiB=1048576,size=Number(process.env.MIB||16)*MiB;
assert(size>=16*MiB&&size<=R.limit);
const pass='synthetic-only',dir=fs.mkdtempSync(join(tmpdir(),'paperbridge-test-'));
function write(name,buffer){
  const path=join(dir,name);fs.writeFileSync(path,buffer);return path;
}
function frames(src,start,end,filename){
  const stride=src.size+49;
  const data=Buffer.alloc((end-start)*stride);
  for(let i=start;i<end;i++)data.set(src.packet(i),(i-start)*stride);
  return write(filename,data);
}
async function screen(tx,last){
  const png=await tx.evaluate(end=>{
    const seek=document.getElementById('seek');
    if(end){seek.value=seek.max;seek.dispatchEvent(new Event('input'));}
    return document.querySelector('#code').toDataURL().split(',')[1];
  },last);
  return {name:last?'last.png':'first.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')};
}
async function importFile(page,selector,item){
  await page.setInputFiles(selector,item);
  await page.waitForFunction(()=>!document.querySelector('#importProgress').disabled);
  assert.equal(await page.innerText('#msg'),'');
}
async function test(pageFor){
  const data=Buffer.alloc(size);
  for(let i=0;i<size;i++)data[i]=(i*193+(i>>8))&255;
  const name='大文件测试.7z',path=write(name,data);
  const tx=await pageFor('2.2',1366,850,()=>{
    window.sentBytes={count:0,max:0,task:false};
    const send=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(job,...opts){
      const stats=window.sentBytes;
      if(job.task)stats.task=true;
      if(job.first){
        stats.count++;
        stats.max=Math.max(stats.max,job.first.buffer.byteLength+(job.second?.buffer.byteLength||0));
      }
      return send.call(this,job,...opts);
    };
  });
  tx.setDefaultTimeout(60000);
  await tx.check('#lock');await tx.fill('#pass',pass);await tx.fill('#confirmPass',pass);
  await tx.setInputFiles('#file',path);
  await tx.waitForFunction(()=>document.getElementById('txBuffer').textContent.includes('缓存 15 屏'));
  const id=await tx.textContent('#details');
  const stats=await tx.evaluate(()=>sentBytes);
  assert(!stats.task&&stats.count>0&&stats.max===1649,JSON.stringify(stats));
  const first=await screen(tx,false);
  const task=await download(tx,'#taskSave');
  assert(task.buffer.length>size);assert(!task.buffer.includes(name));
  const {src}=await R.fromTask(new Uint8Array(task.buffer));
  assert.equal(src.version,3);
  await tx.click('#change');
  await tx.setInputFiles('#taskFile',write(task.name,task.buffer));
  await tx.waitForSelector('#play');
  assert((await tx.textContent('#details')).includes(src.id.slice(0,8).toUpperCase()));
  const last=await screen(tx,true);
  await tx.close();
  const rx=await pageFor('2.2',390,844,()=>{
    const original=IDBDatabase.prototype.transaction;
    window.pendingWrites=0;
    IDBDatabase.prototype.transaction=function(...args){
      const tx=original.apply(this,args);
      if(args[1]==='readwrite'){
        window.pendingWrites++;
        tx.addEventListener('complete',()=>window.pendingWrites--);
      }
      return tx;
    };
  });rx.setDefaultTimeout(60000);
  await importFile(rx,'#images',first);
  assert.match(await rx.textContent('#packetInfo'),/ · 4 \/ /);
  const split=Math.ceil(src.n*.875),part=frames(src,0,split,'first.pbr');
  assert(fs.statSync(part).size>13*MiB);
  await importFile(rx,'#backup',part);
  assert.equal(await rx.textContent('#pct'),Math.floor(100*split/src.n)+'%');
  assert(await rx.isChecked('#persist'));
  assert.equal(await rx.evaluate(()=>window.pendingWrites),0,'import released before IndexedDB commit');
  await rx.reload();
  await rx.waitForFunction(()=>!document.querySelector('#camera').disabled);
  assert.equal(await rx.textContent('#pct'),Math.floor(100*split/src.n)+'%');
  const exported=await download(rx,'#exportProgress');
  const saved=R.readBackup(exported.buffer);
  assert.equal(saved.have,split);assert.equal(saved.m.id,src.id);
  const finalStart=Math.floor((src.n-1)/4)*4;
  const tail=frames(src,split-1,finalStart,'tail.pbr'); // one overlap
  await importFile(rx,'#backup',tail);
  assert.equal(await rx.textContent('#pct'),'99%');
  await importFile(rx,'#images',last);
  await rx.waitForSelector('#unlock');
  assert(!await rx.isVisible('#save'));
  await rx.fill('#secret',pass);await rx.click('#decrypt');
  await rx.waitForSelector('#save');
  const savedFile=await download(rx,'#save');
  assert.equal(savedFile.name,name);assert(savedFile.buffer.equals(data));
  assert.match(await rx.textContent('#gaps'),/SHA-256/);
  assert.equal(await rx.textContent('#pct'),'100%');
  await rx.reload();await rx.waitForFunction(()=>!document.querySelector('#camera').disabled);
  assert.equal(await rx.textContent('#pct'),'0%');
  assert.equal(await rx.textContent('#taskCount'),'接收任务');
  await rx.close();
  console.log(engine,id,stats,'first/last QR, encrypted .pbs, >13 MiB .pbr merge & export, IDB reload/cleanup and original bytes OK');
}
browserTest(test).catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
