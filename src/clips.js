// Clipboard data is a draft, never a preference. Only a user gesture can read,
// send or copy it. Existing TXT / TSV transfers use the same verified file path.
const PaperClips=(()=>{
  'use strict';
  const editLimit=4*1024*1024, cellLimit=100000;
  const utf8=new TextEncoder();
  const large='编辑区最多 4 MiB。更大的内容请保存为 TXT 或 TSV 后用「文件」发送。';

  // Excel's text/plain range is tab-delimited. A quoted cell can contain
  // embedded separators, doubled quotes and multiple lines. Do not trim cells.
  function table(text){
    const rows=[];
    let at=0,row=[],columns=0,cells=0,formula=false;
    if(!text)throw Error('请先粘贴表格区域。');
    while(true){
      let value;
      if(text[at]==='"'){
        const start=++at;
        for(;;){
          const end=text.indexOf('"',at);
          if(end<0)throw Error('单元格的引号未闭合。请重新复制区域，或改用纯文字。');
          at=end+1;
          if(text[at]==='"'){at++;continue;}
          if(at<text.length&&!/[\t\r\n]/.test(text[at]))throw Error('引号后缺少分隔符。请重新复制区域，或改用纯文字。');
          value=text.slice(start,end).replace(/""/g,'"');
          break;
        }
      }else{
        const start=at;
        while(at<text.length&&text[at]!=='\t'&&text[at]!=='\r'&&text[at]!=='\n')at++;
        value=text.slice(start,at);
      }
      if(++cells>cellLimit||row.length>=16384)throw Error('预览最多 10 万个单元格、16,384 列。请缩小区域，或直接发送文件。');
      if(/^\s*[=+@-]/.test(value)&&!/^[-+]\d+(\.\d+)?$/.test(value))formula=true;
      row.push(value);
      const sep=text[at++];
      if(sep==='\t')continue;
      columns=Math.max(columns,row.length);
      rows.push(row);row=[];
      if(sep==='\r'&&text[at]==='\n')at++;
      if(at>=text.length)break;
    }
    return {rows,columns,formula};
  }
  function column(index){
    let label='';
    for(let n=index+1;n;n=Math.floor((n-1)/26))label=String.fromCharCode(65+(n-1)%26)+label;
    return label;
  }
  function workbook(grid){
    const escape=value=>{
      if(value.length>32767||/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(value))
        throw Error('单元格过长或含 Excel 不支持的字符。请保存 TSV 原文件。');
      return value.replace(/_x[0-9a-fA-F]{4}_/g,v=>'_x005F_'+v.slice(1))
        .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\r/g,'&#13;');
    };
    const widths=[];
    const rows=grid.rows.map((row,i)=>{
      const cells=row.map((value,j)=>{
        const sample=value.slice(0,40).replace(/[^\x00-\x7f]/g,'xx');
        widths[j]=Math.max(widths[j]||10,Math.min(40,sample.length+3));
        return '<c r="'+column(j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+escape(value)+'</t></is></c>';
      });
      return '<row r="'+(i+1)+'">'+cells.join('')+'</row>';
    });
    const cols=widths.map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>');
    return PaperZip.sheet('<cols>'+cols.join('')+'</cols><sheetData>'+rows.join('')+'</sheetData>');
  }
  function describe(grid){
    return grid.rows.length+' 行 × '+grid.columns+' 列'+(grid.rows.length>6||grid.columns>6?' · 预览最多 6 行 6 列':'');
  }
  function preview(target,grid){
    target.textContent='';target.hidden=!grid;
    if(!grid)return;
    const sheet=document.createElement('table');
    sheet.setAttribute('aria-label','表格预览');
    const cols=Math.min(grid.columns,6);
    for(let i=-1;i<Math.min(grid.rows.length,6);i++){
      const tr=document.createElement('tr');
      for(let j=-1;j<cols;j++){
        const header=i<0||j<0;
        const td=document.createElement(header?'th':'td');
        const value=i<0?(j<0?'':column(j)):j<0?String(i+1):grid.rows[i][j]??'';
        td.textContent=value.length>90?value.slice(0,89)+'…':value;
        tr.append(td);
      }
      sheet.append(tr);
    }
    target.append(sheet);
  }
  function create({pick,bytes,say,discardPending,available,saveObject,stageFiles}){
    const $=id=>document.getElementById(id);
    const editor=$('clipDraft');
    let kind='file',original=null,revision=0,received=0;
    const draft=()=>original??editor.value;
    function refresh(){
      const text=draft(), sheet=kind==='table';
      let grid=null,error='';
      const n=text.length>editLimit?Infinity:utf8.encode(text).length;
      if(n>editLimit)error=large;
      else if(sheet&&n)try{grid=table(text);}catch(e){error=e.message;}
      preview($('clipPreview'),grid);
      $('clipHint').textContent=error;
      $('clipCount').textContent=error?'':(grid?describe(grid)+' · ':'')+bytes(n+(grid?3:0));
      $('clipSend').disabled=!n||!!error;
      $('clipClear').disabled=!text;
    }
    function changed(raw=null){
      revision++;original=raw;discardPending();say();refresh();
    }
    function select(next,focus=true){
      if(next!==kind){revision++;discardPending();say();}
      kind=next;
      for(const id of ['file','text','table'])$(id+'Mode').setAttribute('aria-pressed',String(id===kind));
      const file=kind==='file',sheet=kind==='table';
      $('clipPanel').hidden=file;
      $('drop').hidden=$('openTask').hidden=!file;
      if(file)return;
      $('clipLabel').textContent=sheet?'粘贴 Excel 或 WPS 区域':'输入或粘贴文字';
      editor.placeholder=sheet?'在表格中复制一块区域，在这里粘贴':'在这里输入文字，或按 ⌘V / Ctrl+V 粘贴';
      $('clipHelp').textContent=sheet?'按制表符分列。只传剪贴板文字，不保留原表样式和公式计算。':'按 UTF-8 文本传输，保留空格和换行。';
      $('clipSend').textContent=sheet?'生成表格码':'生成文字码';
      refresh();if(focus)editor.focus();
    }
    function reset(){
      revision++;original=null;editor.value='';select('file',false);
      $('clipHint').textContent=$('clipCount').textContent='';
      preview($('clipPreview'),null);
    }
    for(const id of ['file','text','table'])$(id+'Mode').onclick=()=>select(id);
    editor.oninput=()=>changed();
    $('clipClear').onclick=()=>{editor.value='';changed();editor.focus();};
    function fill(text,auto){
      if(!text){$('clipHint').textContent='剪贴板中没有可用的文字。';return;}
      if(text.length>editLimit||utf8.encode(text).length>editLimit){say(large);return;}
      if(auto)select(text.includes('\t')?'table':'text');
      // Browsers normalize textarea CRLF to LF. Keep the original until edited.
      editor.value=text;changed(text);editor.focus();
    }
    $('clipRead').onclick=async()=>{
      const token=++revision;
      try{
        const text=await navigator.clipboard.readText();
        if(token===revision&&available()&&kind!=='file')fill(text,false);
      }catch{
        if(token!==revision||!available())return;
        $('clipHint').textContent='未能读取剪贴板。请在输入框按 ⌘V / Ctrl+V，或长按粘贴。';
        editor.focus();
      }
    };
    document.addEventListener('paste',event=>{
      if(!available()||event.defaultPrevented||document.querySelector('dialog[open]'))return;
      const target=event.target;
      if(target!==editor&&target.closest?.('input,select,textarea,[contenteditable="true"]'))return;
      const clip=event.clipboardData;
      if(!clip)return;
      const text=clip.getData?.('text/plain')||'';
      // Some spreadsheet apps also place a picture of the range on the
      // clipboard. Prefer the cells to that image.
      if(kind==='file'&&clip.files?.length&&(!text||!text.includes('\t')&&!Array.from(clip.files).every(f=>/^image\//.test(f.type)))){
        event.preventDefault();stageFiles(Array.from(clip.files));return;
      }
      if(target===editor&&editor.value&&(editor.selectionStart!==0||editor.selectionEnd!==editor.value.length))return;
      if(!text)return;
      event.preventDefault();fill(text,kind==='file');
    });
    $('clipSend').onclick=()=>{
      if(!available()||kind==='file')return;
      refresh();if($('clipSend').disabled)return;
      const sheet=kind==='table';
      const file=PaperZip.asFile(sheet?'纸桥表格.tsv':'纸桥文字.txt',utf8.encode((sheet?'\uFEFF':'')+draft()));
      return pick(file);
    };
    function clearResult(){
      received++;
      $('clipResult').hidden=$('clipResultText').hidden=$('saveSheet').hidden=true;
      $('clipResultText').value=$('clipSummary').textContent=$('clipNotice').textContent='';
      $('copyResult').onclick=$('saveSheet').onclick=null;
      preview($('clipResultPreview'),null);
    }
    function result(name,data){
      clearResult();
      if(!/\.(txt|tsv)$/i.test(name))return;
      const sheet=/\.tsv$/i.test(name),token=received;
      const note=$('clipNotice'),textBox=$('clipResultText');
      $('clipResult').hidden=false;
      $('copyResult').hidden=true;
      $('clipSummary').textContent=sheet?'Excel 区域':'纯文字';
      let text,grid;
      if(data.length>editLimit+(sheet?3:0)){note.textContent='内容超过 4 MiB，请保存文件后查看。';return;}
      try{
        text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:!sheet}).decode(data);
        if(!text||text.includes('\0'))throw Error();
      }catch{note.textContent='无法预览这份文本，请保存原文件后查看。';return;}
      if(sheet){
        try{grid=table(text);}catch(e){note.textContent=e.message+' 可保存原文件。';return;}
        preview($('clipResultPreview'),grid);
        $('clipSummary').textContent=describe(grid);
        $('saveSheet').hidden=false;
        $('saveSheet').onclick=()=>{
          try{const file=workbook(grid);saveObject(file,file.name);}
          catch(e){note.textContent=e.message;}
        };
        note.textContent=grid.formula?'含可能被表格软件识别为公式的内容，建议另存为 Excel 文本单元格。':
          '长数字和前导零建议另存为 Excel，全部单元格按文字保存。';
      }else{
        textBox.hidden=false;textBox.value=text;
      }
      $('copyResult').hidden=false;
      $('copyResult').textContent=sheet?'复制表格':'复制文字';
      $('copyResult').onclick=async()=>{
        if(grid?.formula&&!confirm('复制的原文可能被表格软件作为公式执行。请确认来源可信，或取消后选择「另存为 Excel」。继续复制原文？'))return;
        try{
          await navigator.clipboard.writeText(text);
          if(token===received)note.textContent=sheet?'已复制，可粘贴到 Excel 或 WPS。':'已复制到剪贴板。';
        }catch{
          if(token!==received)return;
          textBox.value=text;textBox.hidden=false;textBox.focus();textBox.select();
          note.textContent='未能自动复制。已选中原文，请按 ⌘C / Ctrl+C 或长按复制。';
        }
      };
    }
    return {reset,result,clearResult,editing:()=>kind!=='file'};
  }
  return {table,workbook,create};
})();
