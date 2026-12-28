// The welcome card is a real PaperBridge transfer, not a URL or a web service.
const assert = require('node:assert/strict');
const {readFileSync, writeFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {browserTest, download} = require('./browser-helpers.cjs');

const sample = resolve(__dirname, '../docs/assets/hello.png');
const message = '你好，纸桥！\nHello, PaperBridge!';

async function makeSample(pageFor) {
  const tx = await pageFor();
  await tx.click('#pro');
  await tx.click('#single');
  await tx.click('#density [data-v="320"]');
  await tx.click('#textMode');
  await tx.fill('#clipDraft', message);
  await tx.click('#clipSend');
  await tx.waitForSelector('#play');
  const image = await tx.locator('#code').evaluate(c => c.toDataURL().split(',')[1]);
  await tx.close();
  return Buffer.from(image, 'base64');
}

browserTest(async pageFor => {
  const refresh = process.argv.includes('--generate');
  const data = refresh ? await makeSample(pageFor) : readFileSync(sample);
  const rx = await pageFor('2.2', 390, 844);
  await rx.click('#receive');
  await rx.setInputFiles('#images', {name:'hello.png', mimeType:'image/png', buffer:data});
  await rx.waitForSelector('#copyResult');
  assert.equal(await rx.inputValue('#clipResultText'), message);
  const file = await download(rx, '#save');
  assert.equal(file.name, '纸桥文字.txt');
  assert.deepEqual(file.buffer, Buffer.from(message));
  await rx.close();
  if (refresh) writeFileSync(sample, data);
  console.log('README sample recovered offline and downloaded byte-for-byte.');
}).catch(error => { console.error(error); process.exitCode = 1; });
