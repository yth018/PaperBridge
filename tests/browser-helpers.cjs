const paths = require('./paths.cjs');
const {chromium, webkit} = require('playwright');
const {pathToFileURL} = require('node:url');
const {join} = require('node:path');
const {readFileSync} = require('node:fs');
const assert = require('node:assert/strict');

const engine = process.env.ENGINE || 'chromium';
const url = version => pathToFileURL(paths.page(version)).href;
async function browserTest(test) {
  const browser = await (engine === 'webkit' ? webkit : chromium).launch({
    headless:process.env.PB_HEADED !== '1',
    executablePath: engine === 'chromium' ? process.env.PB_CHROMIUM : undefined
  });
  const errors = [];
  async function pageFor(version='2.2', width=1366, height=768, init) {
    const page = await browser.newPage({viewport:{width,height}, isMobile:width<761, hasTouch:width<761,
      acceptDownloads:true, offline:engine==='chromium'});
    page.setDefaultTimeout(9000);
    page.on('pageerror', error => { errors.push(error.message); console.error(error.stack); });
    page.on('console', m => { if(m.type()==='error') errors.push(m.text().slice(0,180)); });
    page.on('dialog', d => d.accept());
    // Prevent any request for a physical camera, even if a test fails midway.
    await page.addInitScript(()=>{
      const fake = {enumerateDevices:async()=>[], getUserMedia:async()=>{throw new DOMException('denied','NotAllowedError')}};
      Object.defineProperty(navigator,'mediaDevices',{value:fake,configurable:true});
    });
    if(init)await page.addInitScript(init);
    // WebKit's offline emulation blocks file: too. Both engines reject any HTTP(S) request.
    await page.route(/^https?:/i,route=>{errors.push('unexpected network request');return route.abort()});
    await page.goto(url(version));
    await page.waitForFunction(()=>!document.getElementById('camera').disabled);
    return page;
  }
  try {
    await test(pageFor);
    assert.deepEqual(errors,[]);
    console.log(engine, browser.version(), 'PASS');
  } finally { await browser.close(); }
}
async function download(page,selector) {
  const [file] = await Promise.all([page.waitForEvent('download'),page.click(selector)]);
  assert.equal(await file.failure(),null);
  return {name:file.suggestedFilename(),buffer:readFileSync(await file.path()),mimeType:'application/octet-stream'};
}
const shot = async(page,name)=>{
  if(process.env.PB_WORK)await page.screenshot({path:join(process.env.PB_WORK,engine+'-'+name+'.png'),fullPage:true});
};
module.exports={browserTest,download,shot,engine,url};
