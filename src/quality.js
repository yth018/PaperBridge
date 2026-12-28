// Sliding observations of the *visible* squares, independent of the receive inbox.
// A tracked, unchanged tile is still readable. Duplicate packets are measured separately.
const PaperQuality=(()=>{
  'use strict';
  const corners=['左上','右上','左下','右下'];
  function meter(){
    let frames=[], packets=[], size=0, mode=0, total=0;
    function reset(){frames=[];packets=[];size=mode=total=0;}
    function note(duplicate,now){
      packets.push({duplicate,now});
      if(packets.length>500)packets.shift();
    }
    function sample(s,ms,layout,now,validSize,packetCount){
      if(layout && mode && mode!==layout)reset();
      if(layout)mode=layout;
      if(validSize)size=validSize;
      if(packetCount)total=packetCount;
      const tiles=s.tiles||[], reads=[0,0,0,0];
      let skew=0;
      // Use the centre of the observed matrix when all four squares are present.
      let x=.5,y=.5;
      if(tiles.length===4){
        x=tiles.reduce((n,t)=>n+t.x,0)/4;
        y=tiles.reduce((n,t)=>n+t.y,0)/4;
      }
      for(const t of tiles){
        const at=mode===4?Number(t.x>x)+2*Number(t.y>y):0;
        reads[at]=Math.max(reads[at],t.read/t.layers);
        skew=Math.max(skew,t.skew);
      }
      frames.push({now,ms,reads,skew,found:s.found,side:s.side*(mode===4?2.12:1),
        colour:s.colour,primary:s.primary,secondary:s.secondary,both:s.both});
      while(frames.length>180 || frames[0].now<now-3000)frames.shift();
    }
    function report(now,probe=false){
      frames=frames.filter(f=>f.now>=now-3200);
      packets=packets.filter(p=>p.now>=now-3000);
      const sum=k=>frames.reduce((n,f)=>n+(f[k]||0),0);
      const count=frames.length, n=count||1, lanes=mode===4?4:1;
      const rates=Array.from({length:lanes},(_,i)=>frames.reduce((a,f)=>a+f.reads[i],0)/n);
      // A one-screen file can deliberately leave some quadrants empty.
      const expected=total?Math.min(lanes,Math.ceil(total/(sum('colour')?2:1))):lanes;
      const high=Math.max(...rates),low=rates.slice().sort((a,b)=>b-a)[expected-1];
      const obstruction=expected===4&&high>=.7&&low<.55&&high-low>.35;
      const hits=frames.filter(f=>f.found>0), locked=frames.filter(f=>f.found>=expected).length/n;
      const side=sum('side')/(hits.length||1), tilted=hits.filter(f=>f.skew>.16).length>hits.length*.55;
      const ms=sum('ms')/n, colour=sum('colour'), both=colour?sum('both')/colour:0;
      const repeats=packets.length>=16 && packets.filter(p=>p.duplicate).length/packets.length>.75;
      const enough=count>=5;
      let hint='';
      if(!hits.length)hint='请让所有定位色块完整入镜，检查对焦和反光。';
      else if(!enough)hint='采样不足，请保持手机稳定后再检测。';
      else if(tilted)hint='画面倾斜明显，请让手机与屏幕保持平行。';
      else if(side<.56)hint='二维码占比偏小，请靠近屏幕或放大全屏。';
      else if(side>.97)hint='请稍微后退，给四周留出边距。';
      else if(obstruction)
        hint='请检查'+corners[rates.indexOf(low)]+'码位的反光或遮挡。首尾屏未填满时可忽略空位。';
      else if(colour>=4 && sum('primary')>.7*colour && sum('secondary')<.55*colour)
        hint='四色副层偏弱，请调整亮度、减少反光，或在发送端切换黑白。';
      else if(colour>=4&&both<.65)hint='双层读取不稳，请检查校色条和对焦，或尝试黑白模式。';
      else if(ms>85)hint='设备解码耗时较长，建议降低播放速度或尝试 1080p。';
      else if(!probe&&repeats)hint='重复分片偏多，请确认正在播放，或在发送端换一轮补码。';
      else if(high<.5||locked<.6)hint='定位或识别不稳定，请保持镜头平稳，必要时试用单码。';
      const good=enough&&low>=.85&&locked>=.8&&(!colour||both>=.8)&&ms<=85&&!hint;
      const optical=(colour?'四色':'黑白')+(lanes===4?'四码':'单码');
      const fps=count>1?(count-1)*1000/Math.max(1,frames[count-1].now-frames[0].now):0;
      return {count,mode,expected,rates,ms,locked,colour,both,hint,good,optical,size,
        low,high,obstruction,side,tilted,fps};
    }
    return {reset,sample,report,note};
  }
  function create(){
    const $=id=>document.getElementById(id);
    const data=meter(), percent=x=>Math.round(x*100)+'%';
    let timer=null,quick=false,frozen=false;
    function reset(){
      clearTimeout(timer);timer=null;
      quick=frozen=false;data.reset();
      $('qualityGrid').hidden=$('quickResult').hidden=true;
      $('probeText').textContent='只测识别，未接收分片';
      $('endProbe').textContent='结束测试';
      $('endProbe').classList.remove('primary');
      $('camera').classList.add('primary');
    }
    function render(probe){
      const r=data.report(Date.now(),probe);
      const grid=$('qualityGrid');
      grid.hidden=!r.mode||!r.count;
      grid.classList.toggle('one',r.mode===1);
      r.rates.forEach((rate,i)=>{
        const el=$('tile'+i);
        const empty=r.expected<4 && r.mode===4 && !rate;
        el.textContent=(r.mode===1?'单码':corners[i])+' '+(empty?'—':percent(rate));
        el.dataset.level=empty?'':rate>=.85?'good':rate>=.55?'fair':'weak';
      });
      if(r.hint)$('advice').textContent=r.hint;
      return r;
    }
    function begin(){
      reset(); quick=true;
      $('probeText').textContent='检测中 · 3 秒内不接收文件';
      $('endProbe').textContent='开始接收';
      $('endProbe').classList.add('primary');
      $('camera').classList.remove('primary');
      timer=setTimeout(()=>{
        frozen=true;
        const r=render(true), video=$('video');
        $('camera').textContent='关闭检测';
        $('probeText').textContent=r.good&&r.size?'检测完成 · 识别良好':'检测完成 · 建议调整';
        $('probeReading').textContent=video.videoWidth+' × '+video.videoHeight+' · '+r.count+' 帧'+
          (r.count?' · 平均 '+Math.round(r.ms)+' ms/帧':'');
        $('quickStats').textContent=(r.mode?(r.mode===4?(r.expected<4?r.expected+' 个有效码位':'四码'):'单码')+'定位 '+percent(r.locked):'未定位')+
          (r.colour?' · 四色双层读全 '+percent(r.both):' · 未检测到四色双层');
        $('quickAdvice').textContent=PaperTuning.scan(r,{fps:r.fps,short:Math.min(video.videoWidth,video.videoHeight)}).message;
        $('quickResult').hidden=false;
        $('advice').textContent=r.hint||'结果来自当前画面，实际速度以播放时为准。';
      },3000);
    }
    return {reset,begin,render,sample:data.sample,note:data.note,quick:()=>quick,frozen:()=>frozen};
  }
  return {meter,create};
})();
