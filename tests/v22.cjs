const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const {join}=require('node:path');
const paths=require('./paths.cjs');
const {app}=require('./runtime.cjs');
const {PaperClips:C,PaperTuning:T,PaperPreferences:P}=vm.runInThisContext(
  ['lib.js','archives.js','clips.js','tuning.js','preferences.js'].map(f=>fs.readFileSync(paths.source(f),'utf8')).join('\n')+
  ';({PaperClips,PaperTuning,PaperPreferences})');

async function spreadsheet(){
  const text='编号\t长号码\t说明\t内容\t空列\r\n00123\t1234567890123456789\t"第一行\n第二行\t含制表符"\t=1+1\t\r\n'+
    '00002\t+demo\t"他说""你好"""\t<em>内容 & "引号"</em>\t 尾部空格 \r\n';
  const grid=C.table(text);
  assert.deepEqual(grid.rows,[['编号','长号码','说明','内容','空列'],
    ['00123','1234567890123456789','第一行\n第二行\t含制表符','=1+1',''],
    ['00002','+demo','他说"你好"','<em>内容 & "引号"</em>',' 尾部空格 ']]);
  assert.equal(grid.columns,5);assert(grid.formula);
  assert.deepEqual(C.table('a\t\t').rows,[['a','','']]);
  assert.deepEqual(C.table('a\n\nb\n\n').rows,[['a'],[''],['b'],['']]);
  assert.deepEqual(C.table('a\rb\r').rows,[['a'],['b']]);
  assert.deepEqual(C.table('""\t"a"""\n').rows,[['','a"']]);
  assert.equal(C.table('-123.45\t+16').formula,false);
  for(const v of ['\t=1+1',' @a','-cmd','+1+2','"=2"'])assert(C.table(v).formula);
  for(const v of ['a\t"b','"x"x','', '\t'.repeat(16384),'a\n'.repeat(100001)])assert.throws(()=>C.table(v));
  for(const v of ['a\0','a'.repeat(32768)])assert.throws(()=>C.workbook(C.table(v)),/过长/);
  const file=C.workbook(grid);
  const data=Buffer.from(await file.arrayBuffer());
  if(process.env.PB_WORK)fs.writeFileSync(join(process.env.PB_WORK,'range.xlsx'),data);
  execFileSync('python3',['-c',[
    'import io, sys, json, zipfile, xml.etree.ElementTree as ET',
    'z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))',
    'assert z.testzip() is None and len(z.namelist())==5',
    'for name in z.namelist(): ET.fromstring(z.read(name))',
    'sheet=ET.fromstring(z.read("xl/worksheets/sheet1.xml"))',
    'assert not sheet.findall(".//{*}f")',
    'assert all(c.get("t")=="inlineStr" for c in sheet.findall(".//{*}c"))',
    'rows=[[c.find("{*}is/{*}t").text or "" for c in r] for r in sheet.find("{*}sheetData")]',
    'assert rows==json.loads(sys.argv[1]), rows'
  ].join('\n'),JSON.stringify(grid.rows)],{input:data});
  console.log('Excel TSV quoting, empty cells, Unicode, formula-like text and exact inline XLSX cell values OK');
}
function tuning(){
  const config={side:1200,camera:2160,cores:8,ms:3};
  assert.equal(T.setup(config).size,1400);
  assert.equal(T.setup({...config,camera:0}).size,1600);
  assert.equal(T.setup({...config,camera:720}).size,600);
  assert.equal(T.setup({...config,camera:1080}).size,920);
  assert.equal(T.setup({...config,side:450}).lanes,1);
  assert(T.setup({...config,cores:2,ms:50}).speed<=3);
  for(const side of [320,640,800,1080,2000])for(const camera of [0,720,1080,2160])
    P.validated('send',{...P.defaults('send'),...T.setup({...config,side,camera})});
  const report={size:1400,count:60,mode:4,high:1,low:1,locked:1,side:.8,colour:8,both:1,ms:20,optical:'四色四码'};
  assert.equal(T.scan(report).id,'fast');
  for(const patch of [{size:0},{count:0},{side:.3},{high:0},{tilted:true},{obstruction:true}])
    assert.equal(T.scan({...report,...patch}).id,'');
  assert.equal(T.scan({...report,both:.45}).id,'mono');
  assert.equal(T.scan({...report,low:.25}).id,'single');
  assert.equal(T.scan(report,{loss:.33}).id,'slow');
  assert.equal(T.scan(report,{fps:12}).id,'steady');
  assert.equal(T.scan(report,{fps:17}).id,'normal');
  assert.match(T.scan({...report,ms:110},{short:2160}).message,/1080p/);
  const tx=T.sender();
  let now=0,rate=10;
  const step=(actual,wait=0,ceiling=10)=>rate=tx.step({now:now+=1700,rate,ceiling,actual,wait,frames:100,ready:true});
  assert.equal(step(5),10);assert.equal(step(10),10);
  assert.equal(step(5),10);assert.equal(step(5),8);
  for(let n=0;n<5;n++)assert.equal(step(8),8);
  assert.equal(step(8),10);
  assert.equal(step(10,15),10);assert.equal(step(10,15),8);
  for(let n=0;n<15;n++)assert.equal(step(8,0,8),8);
  for(let n=0;n<30;n++)step(0);
  assert.equal(rate,1);
  const rx=T.receiver();
  const check=(patch={})=>rx.step({now:now+=1050,read:1,ms:85,fps:13,busy:.4,loss:.01,locked:1,side:.8,valid:true,...patch});
  check();check({valid:false});check();
  assert(!rx.reduced());assert.match(check(),/试用/);assert(rx.reduced());
  assert.match(check({read:.5}),/恢复/);assert(!rx.reduced());
  for(let i=0;i<12;i++)check();
  assert(!rx.reduced());
  rx.reset();check();check();check();check();
  assert.match(check(),/没有提速/);assert(!rx.reduced());
  rx.reset();check();check();check({fps:19});check({fps:19});
  assert.match(check({fps:19}),/已减小/);assert(rx.reduced());
  assert.match(check({loss:.25}),/恢复/);
  console.log('Recommendations, overload hysteresis, bounded speed recovery, camera trial gain / rollback / cooldown OK');
}
async function appTest(){
  const prefs=new Map(),v21=await app(false,{version:'2.1',prefs});
  v21.e.colorTrial.click();
  v21.e.lock.checked=true;v21.e.lock.onchange();
  const tx=await app(false,{prefs});
  assert.equal(tx.e.spectrum.value,'dual');assert(tx.e.lock.checked);
  assert(tx.e.txAuto.checked&&tx.e.rxAuto.checked);
  tx.e.pass.value=tx.e.confirmPass.value='test-only';
  await tx.pick(new File([new Uint8Array(1024*1024)],'test.zip'));
  const source=tx.source();assert(source);
  assert.equal(source.size,1400);assert.equal(source.version,3);
  tx.frameAt(32,0);
  const before=tx.currentPacket();
  tx.e.matchAdvice.value='single';tx.e.matchAdvice.onchange();
  assert.equal(tx.currentPacket(),before);
  assert.equal(tx.e.spectrum.value,'mono');assert.equal(tx.e.rate.value,3);
  assert.equal(tx.source(),source);assert.equal(tx.source().size,1400);
  tx.e.rate.onchange({target:{value:10}});
  tx.e.toggle.click();
  let t=0;
  for(let n=0;n<18;n++)tx.tick(t+=300);
  assert.match(tx.e.txAutoStatus.textContent,/已调至/);
  assert.equal(tx.e.rate.value,10);
  const persisted=()=>JSON.parse(prefs.get('paperbridge.preferences.v2'));
  assert.equal(persisted().send.speed,10);
  tx.e.txAuto.checked=false;tx.e.txAuto.onchange();
  for(let n=0;n<18;n++)tx.tick(t+=300);
  assert.match(tx.e.txAutoStatus.textContent,/固定 10/);
  assert.equal(persisted().options.txAuto,false);
  assert(!JSON.stringify(persisted()).includes('test-only'));
  console.log('2.1 preference migration, on-screen adjustment, original task identity and manual speed override OK');
}
(async()=>{await spreadsheet();tuning();await appTest();})().catch(e=>{console.error(e);process.exitCode=1});
