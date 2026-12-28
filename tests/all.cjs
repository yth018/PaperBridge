const assert=require('node:assert/strict'),{resolveObjectURL}=require('node:buffer');
const {app,canvasPixels}=require('./runtime.cjs');
(async()=>{
 const tx=await app(false),rx=await app(true);
 const {c,context,pixels}=canvasPixels(tx);


 tx.e.colorTrial.click();
 const get=()=>rx.Optic.many(pixels(),c.width,c.height);
 for(let sz of [320,600,800,920,1200,1400]){
  if(sz===1200||sz===800||sz===1400){tx.e.quick.click();tx.e.colorTrial.click()}
  tx.e.density.children.find(t=>t.dataset.v===sz).onclick();
  for(let fountain of [true,false]){
   tx.e.fountain.checked=fountain;tx.e.fountain.onchange();
   // Reproduces the old 320 B reader reporting slot 0 on BOTH colour planes
   // when the red/blue channels of the top-left tile were flattened.
   const crypto=require('node:crypto');
   const data=sz===320&&fountain?
     Buffer.concat(Array.from({length:172},(_,i)=>crypto.createHash('sha256').update('3/'+i).digest())).subarray(0,5460):
     crypto.randomBytes(sz*17+20);
   await tx.pick(new File([data],'测.xlsx'));const src=tx.source();
   assert.equal(src.size,sz);
   const seen=new Set();
   for(let start=0;start<src.count;start+=8){
    const list=get();assert.equal(list.length,Math.min(8,src.count-start));
    for(const b of list){
     const p=rx.Relay.parse(b);assert(p);
     const raw=fountain?p.slot:p.g*15+p.slot;
     assert(!seen.has(raw));seen.add(raw)
    }
    tx.advance()
   }
   assert.equal(seen.size,src.count);assert.equal(tx.view()[1],1);
   tx.frameAt(0,0);
   const copy=pixels().slice();
   const offQR=sz===1400?36:48;for(let y=offQR;y<offQR+4*({320:77,600:97,800:97,920:117,1200:117,1400:125,1600:137})[sz];y++)for(let x=offQR;x<c.width/2-offQR;x++){
    const off=(y*c.width+x)*4;pixels()[off]=pixels()[off+2]=124;
   }
   const part=get();
   assert.equal(part.length,7);
   assert.equal(rx.Optic.stats.both,3);
   assert.equal(rx.Optic.stats.tiles.filter(t=>t.read===1).length,1);
   await rx.acceptScreen(part);assert.equal(rx.box().have,7);
   pixels().set(copy);
   tx.e.spectrum.onchange({target:{value:'mono'}});assert.equal(get().length,4);
   tx.e.view.onchange({target:{value:'1'}});assert.equal(get().length,1);
   tx.e.spectrum.onchange({target:{value:'dual'}});assert.equal(get().length,2);
   tx.e.view.onchange({target:{value:'4'}});assert.equal(get().length,8);
   for(let i=0;i<8&&!rx.e.save.href;i++){
    tx.advance();await rx.acceptScreen(get());
   }
   assert.deepEqual(Buffer.from(await resolveObjectURL(rx.e.save.href).arrayBuffer()),data);
   tx.e.change.click();rx.e.clear.click();
   console.log('overlap, missing layer, mode switches, tail, byte equality',sz,fountain)
  }
 }
})()
