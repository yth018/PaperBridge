const paths = require('./paths.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {randomBytes}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {app,canvasPixels}=require('./runtime.cjs');
const {Relay:R,PaperZip:Z,PaperQuality:Q}=vm.runInThisContext(['lib.js','archives.js','quality.js'].map(f=>fs.readFileSync(paths.source(f),'utf8')).join('\n')+';({Relay,PaperZip,PaperQuality})');
const asBytes=async file=>new Uint8Array(await file.arrayBuffer());
async function archives(){
  const legacy=await app(true,{version:'2.0'});
  const markup=fs.readFileSync(paths.page('2.2'),'utf8');
  const accept=markup.match(/id="file" multiple accept="([^"]+)"/)[1].split(',');
  for(const ext of ['zip','rar','7z','tar','gz','tgz','bz2','tbz2','xz','txz','zst','tzst','tar.gz']){
    assert(accept.includes('.'+ext.split('.').pop()));
    const name='资料.'+ext.toUpperCase(), bytes=new Uint8Array(9536).fill(85);
    const src=await R.prepare(name,bytes,320,{fountain:true});
    assert.equal(src.version,1);
    const loaded=(await R.fromTask(src.task(3))).src;
    const inbox=R.readBackup(Buffer.concat([loaded.packet(0),loaded.packet(1)]));
    for(let i=loaded.count-1;i>=2;i--)inbox.add(R.parse(loaded.packet(i)));
    const out=await inbox.result();
    assert.equal(out.name,name);assert.deepEqual(out.data,bytes);
    if(ext==='zip')await assert.rejects(legacy.Relay.replay(inbox.frames).result(),/文档/);
  }
  for(const name of ['bad.zip.exe','a/资料.zip','..\\b.rar','x\u202e.txt','0.zip\0','bad.exe'])assert.throws(()=>R.checkName(name));
  const limit=R.limit;
  await assert.rejects(R.prepare('空.zip',new Uint8Array(),320));
  await assert.rejects(R.prepare('超大.7z',new Uint8Array(limit+1),320));
  const max=await R.prepare('边界.ZIP',new Uint8Array(limit),1600,{fountain:true});
  assert.equal(max.version,1);
  const received=R.replay(Array.from({length:max.count},(_,i)=>max.packet(i)));
  assert.deepEqual((await received.result()).data,new Uint8Array(limit));
  const files=[new File(['批次'.repeat(1200)],'统计.txt'), new File([randomBytes(10870)],'汇总.xlsx'),new File(['z'.repeat(3300)],'备份.RAR')];
  const raw=await asBytes(await Z.pack(files));
  assert(Z.isBatch(raw));assert(raw.length<Z.validate(files));
  assert.deepEqual(await asBytes(await Z.pack(files)),raw);
  const names=JSON.stringify(files.map(f=>f.name));
  const data=execFileSync('python3',['-c',[
    'import sys,zipfile,io,json',
    'z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))',
    'assert z.testzip() is None and z.namelist()==json.loads(sys.argv[1])',
    'assert z.infolist()[0].compress_type==8 and z.infolist()[2].compress_type==0',
    'sys.stdout.buffer.write(z.read(z.namelist()[1]))'
  ].join('\n'),names],{input:raw});
  assert(data.equals(Buffer.from(await asBytes(files[1]))));
  for(const compress of [true,false]){
    const zip=await Z.pack(files,compress);
    const src=await R.prepare(zip.name,await asBytes(zip),600,{pass:'example-only',fountain:compress});
    assert.equal(src.version,3);
    const inbox=R.replay(Array.from({length:src.count},(_,i)=>src.packet(i)));
    await assert.rejects(inbox.result('incorrect'));
    const unpacked=await Z.unpack((await inbox.result('example-only')).data);
    assert.equal(unpacked.length,files.length);
    for(const [i,file] of unpacked.entries()){
      assert.equal(file.name,files[i].name);
      assert.deepEqual(await asBytes(file),await asBytes(files[i]));
    }
  }
  const normal=await asBytes(await Z.pack(files,false));
  const {CompressionStream,DecompressionStream}=globalThis;
  try{
    globalThis.CompressionStream=globalThis.DecompressionStream=undefined;
    const storeOnly=await asBytes(await Z.pack(files));
    assert.deepEqual(storeOnly,normal);
    assert.equal((await Z.unpack(storeOnly)).length,3);
    await assert.rejects(Z.unpack(raw),/不支持/);
  }finally{Object.assign(globalThis,{CompressionStream,DecompressionStream})}
  const bad=normal.slice();bad[48]^=1;
  await assert.rejects(Z.unpack(bad),/校验/);
  const wrong=Buffer.from(normal);wrong[wrong.indexOf('PB21')+6]^=1;
  await assert.rejects(Z.unpack(wrong),/校验/);
  await assert.rejects(Z.unpack(raw.slice(0,-17)));
  assert.throws(()=>Z.validate([files[0],files[0]]),/重复/);
  assert.throws(()=>Z.validate([files[0],new File(['x'],'a.bat')]));
  assert.throws(()=>Z.validate([new File([],'空.csv')]));
  assert.throws(()=>Z.validate(Array(101).fill(files[0])));
  await assert.rejects(Z.pack([new File([new Uint8Array(limit)],'a.zip'),files[0]]),/64 MiB/);
  await assert.rejects(Z.pack([new File([new Uint8Array(limit-1)],'a.zip'),new File(['1'],'b.txt')],false),/目录/);
  const external=(name,n=100)=>new Uint8Array(execFileSync('python3',['-c',[
    'import sys,zipfile,io',
    'b=io.BytesIO()',
    'with zipfile.ZipFile(b,"w",8) as z:z.writestr(sys.argv[1],b"x"*int(sys.argv[2]))',
    'sys.stdout.buffer.write(b.getvalue())'].join('\n'),name,String(n)]));
  const plain=external('目录/文档.txt');
  assert(!Z.isBatch(plain));assert.equal((await Z.unpack(plain))[0].name,'文档.txt');
  for(const name of ['../文档.txt','/绝对路径.txt','C:/敏感.txt','脚本.exe','a\\b.txt'])await assert.rejects(Z.unpack(external(name)));
  await assert.rejects(Z.unpack(external('a.csv',limit+1)),/64 MiB/);
  const locked=Buffer.from(plain);
  locked[locked.indexOf(Buffer.from([0x50,0x4b,1,2]))+8]|=1;
  await assert.rejects(Z.unpack(locked),/加密/);
  console.log('Archive allowlist, limit, unmodified payload, encrypted batch, ZIP32 interop, CRC/SHA and path/size checks OK');
}
async function tasks(){
  const db=new Map(),prefs=new Map();
  const bytes=randomBytes(9217),doc='相同文件.csv';
  const create=(n,fountain)=>R.prepare(doc,bytes,n,{compress:false,fountain});
  const variants=await Promise.all([create(600,true),create(600,false),create(1600,true)]);
  assert.equal(new Set(variants.map(a=>a.id)).size,1);
  const page=await app(true,{db,prefs});
  for(const [i,item] of variants.entries()){
    await page.acceptScreen(Array.from({length:i+1},(_,j)=>item.packet(j)));
    assert.equal(page.box().have,i+1);
    page.e.newReception.click();
  }
  assert.match(page.e.taskCount.textContent,/3/);
  const next=await app(true,{db,prefs});
  for(const [i,item] of variants.entries()){
    next.e.newReception.click();
    await next.acceptScreen([item.packet(i+1)]);
    assert.equal(next.box().have,i+2);
    assert.equal(next.box().m.size,item.size);
    assert.equal(!!next.box().m.fountain,!!item.fountain);
  }
  next.e.clear.click();
  assert.match(next.e.taskCount.textContent,/2/);
  next.e.persist.checked=false;
  next.e.persist.onchange();
  assert.equal(db.size,0);
  await next.acceptScreen([variants[0].packet(0)]);
  assert.equal(db.size,0);
  const privatePage=await app(true,{db,prefs});
  assert.equal(privatePage.box(),null);
  assert.equal(privatePage.e.persist.checked,false);
  console.log('Same digest with different fragment sizes and repair modes, reload, isolated clear and private reset OK');
}
async function quality(){
  const tx=await app(false),rx=await app(true);
  const {c,pixels}=canvasPixels(tx);
  tx.e.colorTrial.click();await tx.pick(new File([randomBytes(25000)],'四码.7z'));
  const list=rx.Optic.many(pixels(),c.width,c.height,1400,1);
  assert.equal(list.length,8);
  const good=structuredClone(rx.Optic.stats);
  assert.equal(good.tiles.length,4);
  const frame=pixels().slice();
  for(let y=c.height/2;y<c.height;y++)frame.fill(255,4*(y*c.width+c.width/2),4*c.width*(y+1));
  rx.Optic.reset();assert.equal(rx.Optic.many(frame,c.width,c.height,1400,90).length,6);
  const obstructed=structuredClone(rx.Optic.stats);
  function report(input,ms=21,duplicate=false){
    const meter=Q.meter();
    for(let i=0;i<20;i++){
      meter.sample({...input,side:.38},ms,4,i*100,1400);
      meter.note(duplicate,i*100);
    }
    return meter.report(2000);
  }
  assert.deepEqual(report(good).rates,[1,1,1,1]);
  assert(report(good).good);
  assert.match(report(obstructed).hint,/右下/);
  const short=Q.meter();
  for(let i=0;i<10;i++)short.sample({...obstructed,side:.38},13,4,i*100,1400,6);
  assert(short.report(1000,true).good,'A deliberately empty tile should not trigger an obstruction warning');
  assert.deepEqual(report(obstructed).rates,[1,1,1,0]);
  assert.match(report({...good,tiles:good.tiles.map(t=>({...t,skew:.25}))}).hint,/平行/);
  assert.match(report({...good,secondary:0,both:0}).hint,/副层/);
  assert.match(report(good,100).hint,/耗时/);
  assert.match(report(good,22,true).hint,/重复/);
  const meter=Q.meter();
  for(let i=0;i<12;i++)meter.sample({...good,side:.16},10,4,20*i,1400);
  assert.match(meter.report(240).hint,/偏小/);
  assert.equal(meter.report(4000).count,0);
  console.log('Actual 8/8 and masked lower-right 6/8, rolling quality, geometry, duplicate and timing hints OK');
}
(async()=>{await archives();await tasks();await quality()})().catch(e=>{console.error(e);process.exitCode=1});
