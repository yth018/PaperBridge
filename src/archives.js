// Standard ZIP32, UTF-8 names. No filesystem access, recursion or active content.
const PaperZip = (() => {
  'use strict';
  const utf8 = new TextEncoder(), decode = new TextDecoder('utf-8', {fatal:true});
  // The ZIP comment and PB21 extra field identify the existing batch format.
  const tag = utf8.encode('PaperBridge/2.1');
  const maximum = 100;
  const view = a => new DataView(a.buffer, a.byteOffset, a.byteLength);
  const equal = (a,b) => a.length===b.length && a.every((v,i)=>v===b[i]);
  const mime = {
    xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xls:'application/vnd.ms-excel',
    docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',doc:'application/msword',
    pdf:'application/pdf',txt:'text/plain',csv:'text/csv',tsv:'text/tab-separated-values',ods:'application/vnd.oasis.opendocument.spreadsheet',
    odt:'application/vnd.oasis.opendocument.text',zip:'application/zip',rar:'application/vnd.rar',
    '7z':'application/x-7z-compressed',tar:'application/x-tar',gz:'application/gzip',tgz:'application/gzip',
    bz2:'application/x-bzip2',tbz2:'application/x-bzip2',xz:'application/x-xz',txz:'application/x-xz',
    zst:'application/zstd',tzst:'application/zstd'
  };
  const asFile = (name,data) => new File([data],name,{type:mime[name.split('.').pop().toLowerCase()]||'application/octet-stream'});
  function checkName(name, seen) {
    Relay.checkName(name);
    if (/[:*?"<>|]/.test(name) || utf8.encode(name).length>255) throw Error('请缩短文件名并移除特殊符号。');
    const key=name.normalize('NFC').toLowerCase();
    if (seen.has(key)) throw Error('文件名重复，请先重命名再添加。');
    seen.add(key);
  }
  function validate(files) {
    if (!files.length || files.length>maximum) throw Error('每批可选择 1 至 '+maximum+' 份文件。');
    const seen=new Set();
    let total=0;
    for (const f of files) {
      try {
        checkName(f.name,seen);
        if (!f.size) throw Error('不能发送空文件。');
      } catch (e) { throw Error(f.name+' · '+e.message); }
      total+=f.size;
    }
    if (total>Relay.limit) throw Error('所选文件总大小超过 '+Relay.limitLabel+'，请分批发送。');
    return total;
  }
  async function transform(data, unzip, bound) {
    const Stream=unzip?globalThis.DecompressionStream:globalThis.CompressionStream;
    let codec;
    try { codec=new Stream('deflate-raw'); }
    catch { throw Error('此浏览器不支持 ZIP 解压。'); }
    const input=data instanceof Blob?data:new Blob([data]);
    const reader=input.stream().pipeThrough(codec).getReader();
    const chunks=[];
    let n=0;
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      if ((n+=value.length)>bound) {
        await reader.cancel();
        throw Error('ZIP 条目长度超出限制。');
      }
      chunks.push(value);
    }
    const out=new Uint8Array(n);
    let pos=0;
    for(const chunk of chunks){out.set(chunk,pos);pos+=chunk.length;}
    return out;
  }
  // Internal ZIP32 writer. Only pack() takes user file names. The XLSX export
  // supplies a fixed set of package parts and no formulas or external links.
  function writer() {
    const body=[], directory=[];
    let offset=0, dirSize=0, count=0;
    function add(path,raw,content=raw,compressed=null,digest=null) {
      const name=utf8.encode(path), size=compressed?.length??raw.length;
      const local=new Uint8Array(30), l=view(local);
      l.setUint32(0,0x04034b50,true); l.setUint16(4,20,true);
      l.setUint16(6,0x800,true); l.setUint16(8,compressed?8:0,true);
      l.setUint16(12,33,true); // deterministic DOS date, 1980-01-01
      l.setUint32(14,Relay.crc(raw),true); l.setUint32(18,size,true);
      l.setUint32(22,raw.length,true); l.setUint16(26,name.length,true);
      const central=new Uint8Array(46), c=view(central);
      c.setUint32(0,0x02014b50,true); c.setUint16(4,20,true);
      central.set(local.subarray(4),6); c.setUint32(42,offset,true);
      const extra=new Uint8Array(digest?40:0);
      if(digest){
        extra.set([0x50,0x42,36,0,80,66,50,49]);
        extra.set(digest,8);
        c.setUint16(30,extra.length,true);
      }
      body.push(local,name,compressed?new Blob([compressed]):content);
      directory.push(central,name,extra);
      offset+=local.length+name.length+size;
      dirSize+=central.length+name.length+extra.length;
      count++;
    }
    function finish(name,type,comment=new Uint8Array()){
      const end=new Uint8Array(22), e=view(end);
      e.setUint32(0,0x06054b50,true); e.setUint16(8,count,true); e.setUint16(10,count,true);
      e.setUint32(12,dirSize,true); e.setUint32(16,offset,true); e.setUint16(20,comment.length,true);
      return new File([...body,...directory,end,comment],name,{type});
    }
    return {add,finish};
  }
  async function pack(files, compress=true) {
    validate(files);
    const output=writer();
    for (const file of files) {
      const raw=new Uint8Array(await file.arrayBuffer());
      if (raw.length!==file.size) throw Error('文件已变化，请重新选择。');
      let compressed=null;
      if (compress && !Relay.isArchive(file.name) && globalThis.CompressionStream) {
        try {
          compressed=await transform(file,false,raw.length-1);
        } catch { /* STORE also works on browsers without raw DEFLATE. */ }
      }
      output.add(file.name,raw,file,compressed,await Relay.hash(raw));
    }
    const zip=output.finish('纸桥批量-'+files.length+'份.zip',mime.zip,tag);
    if (zip.size>Relay.limit) throw Error('加入 ZIP 目录后超过 '+Relay.limitLabel+'，请减少文件或开启自动压缩。');
    return zip;
  }
  function sheet(xml){
    const output=writer();
    const add=(name,text)=>output.add(name,utf8.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+text));
    const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const pkg='http://schemas.openxmlformats.org/package/2006/';
    const type='application/vnd.openxmlformats-officedocument.spreadsheetml.';
    add('[Content_Types].xml','<Types xmlns="'+pkg+'content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
      '<Default Extension="xml" ContentType="application/xml"/>'+
      '<Override PartName="/xl/workbook.xml" ContentType="'+type+'sheet.main+xml"/>'+
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+type+'worksheet+xml"/></Types>');
    const link=(kind,target)=>'<Relationships xmlns="'+pkg+'relationships"><Relationship Id="rId1" Type="'+rel+'/'+kind+'" Target="'+target+'"/></Relationships>';
    add('_rels/.rels',link('officeDocument','xl/workbook.xml'));
    add('xl/workbook.xml','<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="纸桥" sheetId="1" r:id="rId1"/></sheets></workbook>');
    add('xl/_rels/workbook.xml.rels',link('worksheet','worksheets/sheet1.xml'));
    add('xl/worksheets/sheet1.xml','<worksheet xmlns="'+main+'">'+xml+'</worksheet>');
    return output.finish('纸桥表格.xlsx',mime.xlsx);
  }
  const isBatch = a => a.length>=22+tag.length && equal(a.subarray(-tag.length),tag)
    && view(a).getUint32(a.length-22-tag.length,true)===0x06054b50;
  function valid(ok) { if (!ok) throw Error('ZIP 结构无效或文件已损坏。'); }
  function entries(a) {
    if (a.length>Relay.limit) throw Error('ZIP 超过 '+Relay.limitLabel+'。');
    const v=view(a), u16=i=>v.getUint16(i,true), u32=i=>v.getUint32(i,true);
    let end=a.length-22;
    const lower=Math.max(0,end-65535);
    while (end>=lower && (u32(end)!==0x06054b50 || end+22+u16(end+20)!==a.length)) end--;
    valid(end>=lower);
    const count=u16(end+10), start=u32(end+16);
    if (u32(end+4)||count!==u16(end+8)||count===65535) throw Error('不支持分卷或 ZIP64 解包。');
    if (!count || count>maximum) throw Error('仅可展开含 1 至 '+maximum+' 个条目的 ZIP。');
    valid(start+u32(end+12)===end);
    const seen=new Set(), items=[], spans=[], batch=isBatch(a);
    let pos=start,total=0;
    for(let i=0;i<count;i++){
      valid(pos+46<=end && u32(pos)===0x02014b50 && !u16(pos+34));
      const flags=u16(pos+8), method=u16(pos+10), crc=u32(pos+16), size=u32(pos+20), len=u32(pos+24);
      const nameLen=u16(pos+28), extraLen=u16(pos+30), local=u32(pos+42), attr=u32(pos+38);
      const nameEnd=pos+46+nameLen, extraEnd=nameEnd+extraLen, next=extraEnd+u16(pos+32);
      valid(next<=end && nameLen>0 && nameLen<=1024 && local+30<=start && u32(local)===0x04034b50);
      if (flags & 0x2041) throw Error('加密 ZIP 请保存后使用解压软件打开。');
      if (method!==0 && method!==8) throw Error('仅支持存储或 Deflate 格式的 ZIP。');
      if ((attr>>>28)===10) throw Error('不展开含符号链接的 ZIP。');
      const rawName=a.subarray(pos+46,nameEnd);
      const offset=local+30+nameLen+u16(local+28);
      valid(u16(local+6)===flags && u16(local+8)===method && u16(local+26)===nameLen &&
        equal(a.subarray(local+30,local+30+nameLen),rawName) && offset+size<=start);
      if (!(flags&8)) valid(u32(local+14)===crc && u32(local+18)===size && u32(local+22)===len);
      spans.push([local,offset+size]);
      let path;
      try {path=decode.decode(rawName);} catch {throw Error('文件名不是 UTF-8 编码。');}
      const parts=path.split('/'), name=parts.pop();
      if (/[\\:\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(path) ||
          parts.some(p=>!p||p==='.'||p==='..')) throw Error('ZIP 中含不安全的路径。');
      if ((total+=len)>Relay.limit) throw Error('解包总大小超过 '+Relay.limitLabel+'。');
      // Finder may add resource forks and directory metadata. Keep them in
      // the original archive, but do not present them as extra documents.
      if (!batch && (parts[0]==='__MACOSX'||name==='.DS_Store')) {pos=next;continue;}
      if (name) {
        checkName(name,seen); // flatten safe relative paths, never overwrite a duplicate
        let digest;
        for (let j=nameEnd;j<extraEnd;) {
          valid(j+4<=extraEnd);
          const n=u16(j+2);
          valid(j+4+n<=extraEnd);
          if (u16(j)===0x4250 && n===36 && u32(j+4)===0x31324250) digest=a.subarray(j+8,j+40);
          j+=4+n;
        }
        if (batch) valid(digest && !parts.length);
        items.push({name,method,crc,len,digest,data:a.subarray(offset,offset+size)});
      } else valid(!len && !batch);
      pos=next;
    }
    spans.sort((a,b)=>a[0]-b[0]);
    valid(pos===end && items.length && spans.every(([l],i)=>!i||spans[i-1][1]<=l));
    return items;
  }
  async function unpack(a) {
    const files=[];
    for(const item of entries(a)){
      const {name,data,method,len,crc,digest}=item;
      const raw=method===8?await transform(data,true,len):data;
      if(raw.length!==len || Relay.crc(raw)!==crc || (digest && !equal(await Relay.hash(raw),digest))){
        throw Error(name+' 校验失败。');
      }
      files.push(asFile(name,raw));
    }
    return files;
  }
  return {validate,pack,unpack,isBatch,asFile,sheet};
})();
