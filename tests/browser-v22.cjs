const {browserTest,download,shot}=require('./browser-helpers.cjs');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');

const plain='  会议纪要\r\n一、甲乙 🚲\r\n\t保留空格  \r\n<em>只作文字</em>\r\n';
const table='编号\t长号码\t备注\t数量\r\n00123\t1234567890123456789\t"第一行\n第二行"\t2\r\n00003\t0987654321098765432\t"双引号""与制表符\t"\t\r\n00004\t<em>文字</em>\t=1+1\t4\r\n';
const pass='local-draft-pass';
function stub(){
  window.clipTest={text:'',reads:0,writes:[],blocked:false};
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
    readText:async()=>{const c=window.clipTest;c.reads++;if(c.blocked)throw Error('denied');return c.text;},
    writeText:async t=>{const c=window.clipTest;if(c.blocked)throw Error('denied');c.writes.push(t);}
  }});
}
const fit=async(p,widths)=>{
  for(const width of widths){
    await p.setViewportSize({width,height:width<760?800:900});
    const dims=await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
    assert(dims[1]<=dims[0]+1,'overflow '+dims);
  }
};
async function paste(p,selector,text){
  await p.evaluate(([selector,text])=>{
    const event=new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(event,'clipboardData',{value:{files:[],getData:type=>type==='text/plain'?text:''}});
    document.querySelector(selector).dispatchEvent(event);
  },[selector,text]);
}
async function screen(p){
  await p.waitForSelector('#play');
  const image=await p.evaluate(()=>document.getElementById('code').toDataURL().split(',')[1]);
  return {name:'clip.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')};
}
async function get(p,image){
  await p.setInputFiles('#images',image);
  await p.waitForFunction(()=>!document.querySelector('#photos').disabled);
}
async function send(pageFor){
  const p=await pageFor('2.2',1440,900,stub);
  assert.equal(await p.evaluate(()=>clipTest.reads),0);
  await p.click('#textMode');
  assert(await p.isDisabled('#clipSend'));
  await p.evaluate(()=>clipTest.blocked=true);
  await p.click('#clipRead');
  await p.waitForSelector('#clipHint');
  assert.match(await p.textContent('#clipHint'),/长按粘贴/);
  await p.evaluate(t=>{clipTest.text=t;clipTest.blocked=false;},plain);
  await p.click('#clipRead');
  await p.waitForFunction(()=>document.getElementById('clipDraft').value.length>0);
  assert.equal(await p.getAttribute('#textMode','aria-pressed'),'true');
  await shot(p,'text');
  assert(!(await p.isVisible('#play')));
  await p.click('#clipSend');
  const a=await screen(p);
  assert.equal(await p.textContent('#filename'),'纸桥文字.txt');
  assert.equal(await p.inputValue('#clipDraft'),'');
  await p.click('#change');
  await paste(p,'body',table);
  await p.waitForSelector('#clipPreview table');
  assert.equal(await p.getAttribute('#tableMode','aria-pressed'),'true');
  assert.match(await p.textContent('#clipCount'),/4 行 × 4 列/);
  assert.equal(await p.locator('#clipPreview em').count(),0);
  assert.equal(await p.locator('#clipPreview tr:nth-child(3) td').first().textContent(),'00123');
  await shot(p,'table');
  await fit(p,[320,360,390,768,1024,1366]);
  await p.check('#lock');
  await p.click('#clipSend');await p.waitForSelector('#queued');
  await p.fill('#clipDraft','重新编辑');
  assert(!await p.isVisible('#queued'));
  await p.click('#clipClear');await paste(p,'#clipDraft',table);
  await p.fill('#pass',pass);await p.fill('#confirmPass',pass);
  await paste(p,'#pass','unrelated');
  assert.equal(await p.inputValue('#pass'),pass);
  assert.match(await p.textContent('#clipCount'),/4 行 × 4 列/);
  await p.click('#clipSend');const b=await screen(p);
  const pbs=await download(p,'#taskSave');
  assert(!pbs.buffer.includes('00123')&&!pbs.buffer.includes('纸桥表格'));
  assert.equal(await p.inputValue('#clipDraft'),'');
  const config=await p.evaluate(()=>JSON.stringify(localStorage));
  for(const token of [pass,'00123','甲乙','会议纪要'])assert(!config.includes(token));
  await p.click('#change');await p.uncheck('#lock');
  await p.click('#textMode');await p.fill('#clipDraft','临时草稿');
  await p.click('#receive');await p.click('#send');
  assert.equal(await p.inputValue('#clipDraft'),'');
  await p.click('#tableMode');await p.fill('#clipDraft','a\t"broken');
  assert(await p.isDisabled('#clipSend'));
  await p.click('#textMode');assert(await p.isEnabled('#clipSend'));
  await p.evaluate(()=>{
    const edit=document.getElementById('clipDraft');
    edit.value='汉'.repeat(1500000);edit.dispatchEvent(new Event('input'));
  });
  assert(await p.isDisabled('#clipSend'));assert.match(await p.textContent('#clipHint'),/4 MiB/);
  await p.click('#clipClear');await p.click('#fileMode');
  await p.evaluate(()=>{
    const event=new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(event,'clipboardData',{value:{files:[new File(['a'],'粘贴文件.txt')]}});
    document.body.dispatchEvent(event);
  });
  assert.equal(await p.locator('#batchList > div').count(),1);
  assert(!await p.isVisible('#play'));
  await p.close();
  return {a,b};
}
async function receive(pageFor,{a,b}){
  const p=await pageFor('2.2',390,844,stub);
  await get(p,a);await p.waitForSelector('#copyResult');
  assert.equal(await p.textContent('#clipSummary'),'纯文字');
  assert.equal(await p.evaluate(()=>clipTest.writes.length),0);
  await p.click('#copyResult');
  assert.deepEqual(await p.evaluate(()=>clipTest.writes),[plain]);
  const txt=await download(p,'#save');assert(txt.buffer.equals(Buffer.from(plain)));
  await p.evaluate(()=>clipTest.blocked=true);
  await p.click('#copyResult');
  assert.match(await p.textContent('#clipNotice'),/已选中原文/);
  assert(await p.evaluate(()=>{const t=document.getElementById('clipResultText');return t.selectionEnd===t.value.length&&t.selectionStart===0;}));
  await p.click('#clear');
  assert.equal(await p.inputValue('#clipResultText'),'');
  await get(p,b);await p.waitForSelector('#unlock');
  assert.equal(await p.textContent('#clipResultPreview'),'');
  assert(!await p.isVisible('#copyResult'));
  await p.fill('#secret','wrong-password');await p.click('#decrypt');
  await p.waitForSelector('#badkey:not(:empty)');
  assert(!await p.isVisible('#clipResult'));
  await p.fill('#secret',pass);await p.click('#decrypt');await p.waitForSelector('#saveSheet');
  assert.equal(await p.locator('#clipResultPreview em').count(),0);
  assert.match(await p.textContent('#clipSummary'),/4 行 × 4 列/);
  assert.match(await p.textContent('#clipNotice'),/公式/);
  await shot(p,'table-received');
  await fit(p,[320,360,390,760,960]);
  const tsv=await download(p,'#save');assert(tsv.buffer.equals(Buffer.from('\uFEFF'+table)));
  const xlsx=await download(p,'#saveSheet');
  assert.equal(xlsx.name,'纸桥表格.xlsx');
  execFileSync('python3',['-c',[
    'import io, sys, zipfile, xml.etree.ElementTree as ET',
    'z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))',
    'sheet=ET.fromstring(z.read("xl/worksheets/sheet1.xml"))',
    'c={v.get("r"):v.find("{*}is/{*}t").text for v in sheet.findall(".//{*}c")}',
    'assert c["A2"]=="00123" and c["B2"]=="1234567890123456789" and c["C4"]=="=1+1"',
    'assert not sheet.findall(".//{*}f")'
  ].join('\n')],{input:xlsx.buffer});
  await p.evaluate(()=>clipTest.blocked=false);await p.click('#copyResult');
  assert.deepEqual(await p.evaluate(()=>clipTest.writes),[plain,table]);
  await p.click('#clear');assert.equal(await p.textContent('#clipResultPreview'),'');
  await p.close();
  console.log('Clipboard gestures and denials, encrypted range, screenshot scan, copy and TXT/TSV/XLSX downloads OK');
}
async function suggest(pageFor){
  const p=await pageFor('2.2',1500,1070);
  await p.check('#lock');await p.fill('#pass',pass);await p.fill('#confirmPass',pass);
  await p.click('#pro');await p.uncheck('#fountain');await p.uncheck('#zip');
  await p.click('#recommend');await p.selectOption('#targetLens','1080');
  assert.match(await p.textContent('#suggestedParams'),/920 B/);
  assert.match(await p.textContent('#suggestedMetrics'),/ms\/码/);
  await shot(p,'recommend');
  await p.uncheck('#enableTune');await p.click('#applySuggested');
  assert.equal(await p.inputValue('#pass'),pass);
  assert.equal(await p.inputValue('#confirmPass'),pass);
  assert(!await p.isChecked('#fountain'));assert(!await p.isChecked('#zip'));
  assert.equal(await p.getAttribute('#density [data-v="920"]','aria-pressed'),'true');
  await p.setInputFiles('#file',{name:'参数.pdf',mimeType:'application/pdf',buffer:Buffer.alloc(45678,42)});
  await p.waitForSelector('#play');
  assert(!await p.isChecked('#txAuto'));
  const info=await p.textContent('#details');assert.match(info,/分组 · 920 B · 已加密/);
  await p.selectOption('#matchAdvice','single');
  assert.equal(await p.inputValue('#view'),'1');assert.equal(await p.inputValue('#rate'),'3');
  assert.equal(await p.textContent('#details'),info);
  await p.check('#txAuto');
  assert.match(await p.textContent('#txAutoStatus'),/上限 3/);
  await p.click('#change');await p.click('#receive');
  await p.uncheck('#rxAuto');
  await p.reload();await p.click('#receive');
  assert(!await p.isChecked('#rxAuto'));
  await p.close();
  console.log('Calibration, single-click recommendation, untouched passphrase, manual match, task identity and switches OK');
}
async function diskFailure(pageFor){
  const tx=await pageFor();
  await tx.setInputFiles('#file',{name:'临时.7z',mimeType:'application/octet-stream',buffer:Buffer.alloc(65536,70)});
  const image=await screen(tx);await tx.close();
  const rx=await pageFor('2.2',390,844,()=>{
    const original=IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction=function(...args){
      const tx=original.apply(this,args);
      if(args[1]==='readwrite')queueMicrotask(()=>tx.abort());
      return tx;
    };
  });
  await get(rx,image);
  assert(!await rx.isChecked('#persist'));
  assert(await rx.isDisabled('#persist'));
  assert.match(await rx.textContent('#cacheState'),/失败/);
  assert((await download(rx,'#exportProgress')).buffer.length>0);
  await rx.click('#manageTasks');
  assert.match(await rx.textContent('#taskList'),/仅本页/);
  await rx.close();
  console.log('Aborted IndexedDB write visibly falls back to this tab and exports valid progress');
}
browserTest(async pageFor=>{
  if(!process.env.ONLY||process.env.ONLY==='clip')await receive(pageFor,await send(pageFor));
  if(!process.env.ONLY||process.env.ONLY==='suggest')await suggest(pageFor);
  if(!process.env.ONLY||process.env.ONLY==='disk')await diskFailure(pageFor);
}).catch(e=>{console.error(e);process.exitCode=1});
