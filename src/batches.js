function createBatches(actions) {
  'use strict';
  const {pick, say, bytes, discardPending, saveObject}=actions;
  const $=id=>document.getElementById(id);
  let selection=[], editing=false, generation=0;
  function button(title,action) {
    const b=document.createElement('button');
    b.textContent=title;b.className='link';b.onclick=action;
    return b;
  }
  function row(file) {
    const item=document.createElement('div'), name=document.createElement('span'), size=document.createElement('small');
    name.textContent=file.name;
    size.textContent=bytes(file.size);
    item.append(name,size);
    return item;
  }
  function render() {
    $('batchPanel').hidden=!editing;
    $('sourceModes').hidden=editing;
    $('drop').hidden=editing;
    $('openTask').hidden=editing;
    $('batchList').textContent='';
    if (!editing) return;
    const sum=selection.reduce((n,f)=>n+f.size,0);
    $('batchTotal').textContent=selection.length+' 份 · '+bytes(sum);
    $('batchSend').disabled=!selection.length;
    $('batchSend').textContent=selection.length===1?'生成文件码':'打包并生成文件码';
    $('batchHint').textContent=selection.length===1?'仅一份时保留原文件。可继续添加或拖入文件。':
      '在本机打包成 ZIP。原文件合计和生成的 ZIP 均需在 '+Relay.limitLabel+' 内。两端请使用 2.2。';
    selection.forEach((file,index)=>{
      const item=row(file);
      const remove=button('移除',()=>{
        discardPending();say();selection.splice(index,1);render();
      });
      remove.setAttribute('aria-label','移除 '+file.name);
      item.append(remove);$('batchList').append(item);
    });
  }
  function reset() {
    if (!editing) return;
    selection=[];editing=false;render();
  }
  function choose(files,review=false) {
    if (!files.length) return;
    if (!editing && !review && files.length===1) return pick(files[0]);
    const next=selection.concat(files);
    try {PaperZip.validate(next);}
    catch(e){say(e.message);return;}
    discardPending();say();
    selection=next;editing=true;render();
  }
  $('choose').onclick=()=>$('file').click();
  $('file').onchange=e=>{
    const files=Array.from(e.target.files);e.target.value='';
    return choose(files);
  };
  $('batchStart').onclick=()=>{discardPending();say();editing=true;render();$('file').click();};
  $('batchAdd').onclick=()=>$('file').click();
  $('batchCancel').onclick=()=>{discardPending();say();reset();};
  $('batchSend').onclick=()=>{
    if(!selection.length)return;
    if(selection.length===1)return pick(selection[0]);
    return pick({name:'批量发送 '+selection.length+' 份文件',size:PaperZip.validate(selection),batch:selection.slice()});
  };
  function closeZip() {
    generation++;
    $('zipPanel').hidden=$('members').hidden=$('shareMembers').hidden=true;
    $('members').textContent=$('zipStatus').textContent='';
    $('unpack').onclick=$('shareMembers').onclick=null;
    $('saveLabel').textContent='保存文件';
  }
  function canShare(files) {
    try {return !!navigator.share && !!navigator.canShare?.({files});}catch{return false;}
  }
  async function share(files) {
    try {await navigator.share({files});}
    catch(e){if(e.name!=='AbortError')say('当前系统无法分享，请先保存文件。');}
  }
  function showZip(name,data) {
    closeZip();
    if (!/\.zip$/i.test(name))return;
    const token=generation, batch=PaperZip.isBatch(data);
    $('saveLabel').textContent='保存完整 ZIP';
    $('zipPanel').hidden=false;
    $('unpack').hidden=false;
    const extract=async()=>{
      $('unpack').hidden=true;
      $('zipStatus').textContent='正在本机解包并逐份校验…';
      try{
        const files=await PaperZip.unpack(data);
        if(token!==generation)return;
        const list=$('members');
        list.textContent='';
        for (const file of files) {
          const item=row(file);
          const save=button('保存',()=>saveObject(file,file.name));
          save.setAttribute('aria-label','保存 '+file.name);
          item.append(save);
          if(canShare([file]))item.append(button('分享',()=>share([file])));
          list.append(item);
        }
        list.hidden=false;
        $('zipStatus').textContent=files.length+' 份文件 · 逐份 '+(batch?'SHA-256':'CRC32')+' 校验通过';
        $('shareMembers').hidden=!canShare(files);
        $('shareMembers').onclick=()=>share(files);
      }catch(e){
        if(token!==generation)return;
        $('zipStatus').textContent='无法在此展开。'+e.message+' 可保存完整 ZIP。';
      }finally{
        if(token===generation)$('unpack').onclick=null;
      }
    };
    $('unpack').onclick=extract;
    if(batch)void extract();
  }
  return {choose,reset,showZip,closeZip,canShare,share,editing:()=>editing};
}
