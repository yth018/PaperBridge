// Same input, fragments and progress for both builds. Inspect backing stores
// reachable from the inbox only. This is not a browser process / peak RSS test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {join} = require('node:path');
const {app} = require('./runtime.cjs');

function retainedBytes(root) {
  const seen = new Set(), buffers = new Set();
  function visit(v) {
    if (!v || typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    if (ArrayBuffer.isView(v)) return buffers.add(v.buffer);
    if (Object.prototype.toString.call(v)==='[object ArrayBuffer]') return buffers.add(v);
    if (typeof v.forEach === 'function') return v.forEach(visit);
    for (const item of Object.values(v)) visit(item);
  }
  visit(root);
  return [...buffers].reduce((sum,b) => sum+b.byteLength,0);
}
async function measure(version, data) {
  const page = await app(true,{version});
  const {Relay} = page;
  const source = await Relay.prepare('内存对照.zip',data,1600,{compress:false,fountain:true});
  const box = new Relay.Inbox(Relay.parse(source.packet(0)).m);
  const rows = [];
  for (const percent of [1,50,95,100]) {
    while (box.have < Math.ceil(source.n*percent/100)) {
      const packet = Relay.parse(source.packet(box.have));
      assert.match(box.add(packet),/^(new|complete)$/);
    }
    rows.push({percent,frames:box.have,bytes:retainedBytes(box)});
  }
  const out = await box.result();
  assert.equal(Buffer.compare(out.data,data),0);
  return {version,id:source.id,rows};
}
(async()=>{
  const data = new Uint8Array(10*1024*1024);
  for(let i=0;i<data.length;i++)data[i]=(i*13+(i>>9))&255;
  const before = await measure('2.1',data), after = await measure('2.2',data);
  assert.equal(before.id,after.id);
  console.table(before.rows.map(({percent,frames,bytes},i)=>{
    const current = after.rows[i];
    assert.equal(frames,current.frames);
    assert(current.bytes < bytes*.65);
    return {percent,frames,'2.1 bytes':bytes,'2.2 bytes':current.bytes};
  }));
  if(process.env.PB_WORK)fs.writeFileSync(join(process.env.PB_WORK,'memory.json'),JSON.stringify([before,after],null,2)+'\n');
})().catch(error=>{console.error(error); process.exitCode=1});
