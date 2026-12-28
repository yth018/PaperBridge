const paths = require('./paths.cjs');
if(process.env.NO_WASM)global.atob=undefined;
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const {QR,jsQR,Relay:R,Optic}=vm.runInThisContext(fs.readFileSync(paths.source('lib.js'),'utf8')+';({QR,jsQR,Relay,Optic})');
(async()=>{
assert.equal(jsQR.pbEngine.wasm,!process.env.NO_WASM)
for(const size of [320,600,920,800,1200,1400,1600]){
 const src=await R.prepare('测.xlsx',require('crypto').randomBytes(86000),size,{compress:false,fountain:true});
 for(let i=0;i<96;i++){
  const buf=src.packet(i%src.count,Math.floor(i/8));
  const q=QR.create([{data:buf,mode:'byte'}],{errorCorrectionLevel:[800,1200,1400,1600].includes(size)?'L':'M',maskPattern:i%8}).modules;
  const read=()=>assert.deepEqual(Buffer.from(jsQR.readGrid(q.data,q.size).bytes),Buffer.from(buf));
  const count=jsQR.pbEngine.fast;
  read();assert.equal(jsQR.pbEngine.fast,count+1);
  const normal=jsQR.pbEngine.normal;
  for(let j=0;j<4;j++)q.data[(q.size-2-j)*q.size-1]^=1;
  read();assert.equal(jsQR.pbEngine.normal,normal+1);
 }
}
if(!process.env.NO_WASM){assert.equal(jsQR.pbEngine.repaired,672);assert(jsQR.pbEngine.ecc)}console.log(jsQR.pbEngine)
})()
