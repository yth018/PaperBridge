const assert=require('node:assert/strict'),{resolveObjectURL}=require('node:buffer');
const {app,canvasPixels}=require('./runtime.cjs');
(async()=>{
 const tx=await app(false),rx=await app(true);
 const {c,context,pixels}=canvasPixels(tx);



 const b=x=>tx.e.density.children.find(v=>v.dataset.v===x);

 tx.e.colorTrial.click();assert.equal(tx.e.spectrum.value,'dual');assert(b(1600).hidden);assert(!b(1400).hidden);
 b(1600).onclick();assert(tx.e.densityText.textContent.includes('1400'));
 tx.e.quick.click();assert(!b(1600).hidden);assert(b(1400).hidden);
 tx.e.fourColor.click();assert.equal(b(1400)['aria-pressed'],true);assert(b(1600).hidden);
 const old=await tx.Relay.prepare('old.csv',require('crypto').randomBytes(256000),1600,{fountain:true});
 await tx.pick(new File([old.task(20,0)],'old.pbs'));
 assert.equal(tx.source().size,1600);assert(tx.e.spectrum.disabled);assert.equal(tx.e.spectrum.value,'mono');
 tx.e.spectrum.onchange({target:{value:'dual'}});assert.equal(tx.e.spectrum.value,'mono');
 assert.equal(rx.Optic.many(pixels(),c.width,c.height).length,4);tx.e.change.click();
 tx.e.colorTrial.click();await tx.e.bigTrial.click();assert(!tx.e.spectrum.disabled);assert.equal(tx.source().size,1400);assert.equal(c.width,1152);
 const pairs=rx.Optic.many(pixels(),c.width,c.height);assert.equal(pairs.length,8);
 console.log('large sample',tx.source().len,tx.e.estimate.textContent);
 const task=tx.source().task(48,1);tx.e.change.click();tx.e.quick.click();
 await tx.pick(new File([task],'test.pbs'));
 assert.equal(tx.e.spectrum.value,'dual');assert.equal(tx.source().size,1400);
 assert.equal(rx.Optic.many(pixels(),c.width,c.height).length,8);
 console.log('1600 isolation, 1400 preset and task resume OK')
})()
