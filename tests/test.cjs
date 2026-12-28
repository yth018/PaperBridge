const assert=require('node:assert/strict'),{resolveObjectURL}=require('node:buffer');
const {app,canvasPixels}=require('./runtime.cjs');
(async()=>{
 const tx=await app(false,{grouped:true}),rx=await app(true);
 const {c,context,pixels}=canvasPixels(tx);

 for(let len=4;len<500;len++){
  const plan=tx.makePlan(len);
  assert.equal(new Set(plan.order).size,len);
  for(let i=0;i<len;i++)assert.equal(plan.order[plan.inverse[i]],i)
 }
 const file=new File([require('crypto').randomBytes(37600)],'模拟.xlsx');
 await tx.pick(file);
 const src=tx.source();
 console.log('packets=',src.count);
 let total=0;
 for(let start=0;start<src.count;start+=4){
  const list=rx.Optic.many(pixels(),c.width,c.height);
  const expected=Array.from(tx.makePlan(src.count).order.slice(start,start+4));
  const got=list.map(raw=>{const p=rx.Relay.parse(raw);return p.g*15+p.slot});
  assert.deepEqual(Array.from(got).sort(),expected.sort());
  if(start===0){
   const tmp=pixels().slice();for(let y=0;y<c.height/2;y++)tmp.fill(255,4*y*c.width,4*(y*c.width+c.width/2));
   const part=rx.Optic.many(tmp,c.width,c.height);
   assert.equal(part.length,3);await rx.acceptScreen(part);assert.equal(rx.box().have,3);
   console.log('partial scan accepted',rx.box().have);
  }
  if(start!==8)await rx.acceptScreen(list);
  total+=list.length;tx.advance()
 }
 assert.equal(tx.view()[1],1);assert.equal(total,src.count);
 assert.equal(Buffer.compare(Buffer.from(await resolveObjectURL(rx.e.save.href).arrayBuffer()),Buffer.from(await file.arrayBuffer())),0);
 console.log('rendered file verified after dropping a whole screen');
 rx.e.clear.click();
 for(let i=0;i<4;i++) {
  const list=rx.Optic.many(pixels(),c.width,c.height);assert.equal(list.length,4);
  await rx.acceptScreen(list);tx.advance()
 }
 const existing=rx.box().have;tx.layout(1);assert.equal(rx.Optic.many(pixels(),c.width,c.height).length,1);assert.equal(rx.box().have,existing);
 for(let i=0;i<src.count;i++){
  const list=rx.Optic.many(pixels(),c.width,c.height);assert.equal(list.length,1);await rx.acceptScreen(list);if(rx.e.save.href)break;tx.advance()
 }
 assert.equal(Buffer.compare(Buffer.from(await resolveObjectURL(rx.e.save.href).arrayBuffer()),Buffer.from(await file.arrayBuffer())),0);
 console.log('matrix to single during reception, byte equality OK');
 tx.e.change.click();tx.layout(4);await tx.e.trial.click();const a=tx.source();tx.e.change.click();tx.layout(1);await tx.e.trial.click();assert.equal(tx.source().id,a.id);console.log('same test file',a.len,a.count)
})()
