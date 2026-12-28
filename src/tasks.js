// Keep a small index in the page. Only replay a task's packets when selected.
// A transaction covers both the new frames and the matching index update.
function createTaskStore(onChange, onError) {
  'use strict';
  const records=new Map(), ttl=24*60*60*1000;
  const key=m=>[m.id,m.version,m.len,m.size,Number(!!m.fountain)].join('-');
  const range=(k,start=0,end=Number.MAX_SAFE_INTEGER)=>IDBKeyRange.bound([k,start],[k,end]);
  const stores=['jobs','frames'];
  let db=null, failed=false, lastWrite=Promise.resolve(true);
  function fail() {
    if(failed)return;
    failed=true;
    for(const row of records.values())if(row.disk&&row.log){
      row.disk=false;row.stale=true;
    }
    onError('本机缓存不可用。新进度仅保留在本页，请导出进度。');
  }
  function write(change, committed) {
    if(!db)return;
    // All writes cover both stores and are serialized by IndexedDB. The UI
    // can wait for the last transaction without delaying every camera frame.
    lastWrite=new Promise(resolve=>{
      let tx;
      try {
        tx=db.transaction(stores,'readwrite');
        tx.onabort=()=>{
          fail();onError('缓存写入或清理失败，旧记录可能仍在本机。请导出进度，检查浏览器存储。');
          resolve(false);
        };
        tx.oncomplete=()=>{committed?.();resolve(true);};
        change(tx.objectStore('jobs'),tx.objectStore('frames'));
      }catch{
        try{tx?.abort();}catch{}
        fail();resolve(false);
      }
    });
  }
  function erase(k) {
    write((jobs,frames)=>{jobs.delete(k);frames.delete(range(k));});
  }
  function remove(k) {
    const row=records.get(k);
    if(!row)return;
    if(row.disk||row.stale)erase(k);
    records.delete(k);onChange();
  }
  function clear() {
    write((jobs,frames)=>{jobs.clear();frames.clear();});
    records.clear();onChange();
  }
  function expire(active) {
    const now=Date.now();
    for(const [k,r] of records) {
      if(Number.isFinite(r.time)&&now-r.time<ttl&&r.time<=now+ttl)continue;
      if(!active||k!==key(active.m))remove(k);
      else if(r.disk)save(active,null,false); // expire on disk even if the page is still open
    }
  }
  async function open() {
    try {
      db=await new Promise((resolve,reject)=>{
        const req=indexedDB.open('paperbridge-tasks-v22',1);
        let closed=false;
        const cancel=()=>{closed=true;clearTimeout(timeout);reject(Error());};
        const timeout=setTimeout(cancel,5000);
        req.onblocked=req.onerror=cancel;
        req.onupgradeneeded=()=>{for(const name of stores)req.result.createObjectStore(name);};
        req.onsuccess=()=>{clearTimeout(timeout);if(closed)req.result.close();else resolve(req.result);};
      });
      db.onversionchange=()=>{db.close();db=null;fail();};
      const rows=await new Promise((resolve,reject)=>{
        const req=db.transaction('jobs').objectStore('jobs').getAll();
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(Error());
      });
      for(const r of rows)records.set(r.key,{...r,disk:true});
      expire();onChange();
    }catch{fail();}
  }
  function save(box, previousCount, persist, resultName='') {
    const complete=!!resultName;
    const {m,have,log}=box, k=key(m), old=records.get(k);
    const disk=!!(db&&!failed&&persist&&!complete);
    const info={key:k,id:m.id,version:m.version,size:m.size,len:m.len,fountain:!!m.fountain,
      n:m.n,have,time:Date.now(),bytes:have*log.stride,complete};
    const row={...info,log,disk};
    if(old?.stale)row.stale=true;
    if(complete){
      if(m.version<3)row.filename=resultName; // in-memory only, never reveal a locked name
      row.downloaded=!!old?.downloaded;
    }
    records.set(k,row);
    if(disk) {
      const append=old?.disk && previousCount===old.have;
      write((jobs,store)=>{
        if(!append && old?.disk)store.delete(range(k));
        jobs.put(info,k);
        // Keys are offsets in packets. Persist a screen or a block in one
        // record, never a tiny view carrying an entire backing store.
        let start=append?old.have:0;
        for(const part of log.parts(start)){
          store.put(part.byteLength===part.buffer.byteLength?part:part.slice(),[k,start]);
          start+=part.byteLength/log.stride;
        }
      },()=>{
        // Do not release the in-memory fallback for a more recent or failed write.
        if(!failed && records.get(k)===row)delete row.log;
      });
    } else if(old?.disk&&!failed)erase(k);
    if(!old || old.complete!==complete || old.disk!==disk)onChange();
  }
  async function load(k) {
    const row=records.get(k);
    if(!row)throw Error('这份任务已清理。');
    if(!Number.isInteger(row.have)||row.have<=0||row.have>Relay.packetLimit)throw Error('缓存记录大小异常。');
    let box=row.log?Relay.replay(row.log):null;
    // Bound each read by the packet positions, independent of how many
    // screens or imported blocks make up this task.
    if(!box)for(let start=0;start<row.have;start+=1024){
      const blocks=await new Promise((resolve,reject)=>{
        const req=db.transaction('frames').objectStore('frames').getAll(range(k,start,start+1023));
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(Error());
      });
      if(records.get(k)!==row)throw Error('缓存记录已变更，请重新选择。');
      for(const block of blocks)box=Relay.readBackup(block,box);
    }
    if(!box || key(box.m)!==k || row.have!==box.have || records.get(k)!==row)throw Error('缓存记录不完整或已变更，请重新选择或导入备份。');
    return box;
  }
  function downloaded(m){
    const r=records.get(key(m));if(r?.complete)r.downloaded=true;
  }
  function list() {return Array.from(records.values()).sort((a,b)=>b.time-a.time);}
  return {open,save,load,clear,expire,key,remove,list,downloaded,has:k=>records.has(k),
    available:()=>!!db&&!failed,settled:()=>lastWrite};
}
