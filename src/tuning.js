// The optical channel is one-way. Each controller uses local observations only.
// A receiver can suggest a named playback adjustment without changing the stream.
const PaperTuning=(()=>{
  'use strict';
  const speeds=[1,2,3,4,5,6,8,10];
  const choices={
    fast:{title:'流畅',speed:10},
    normal:{title:'平衡',speed:8},
    steady:{title:'稳速',speed:6},
    slow:{title:'慢速',speed:4},
    mono:{title:'黑白稳读',speed:4,planes:1},
    single:{title:'单码稳读',speed:3,planes:1,lanes:1}
  };
  function setup({side,camera,cores,ms}){
    let lanes=4,planes=1,size=1600,speed=10,why='黑白四码适合先做基准试传。';
    if(side<560){
      lanes=1;size=600;speed=5;why='显示区域较小，单码能放大每个小格。';
    }else if(camera===720||side<740){
      size=600;speed=6;why='可用像素有限，低密度有助于保持识别。';
    }else if(camera===2160&&side>=950&&cores>2&&ms<=12){
      planes=2;size=1400;why='屏幕和编码余量适合试用四色，请先确认手机能读全 8 片。';
    }else if(side<960||camera===1080){
      size=920;speed=8;why='优先保留纠错余量，适合 1080p 和中等尺寸的画面。';
    }
    // Leave time for layout, painting, and other activity on this device.
    const budget=Math.floor(620*Math.min(2,Math.max(1,cores-1))/(Math.max(1,ms)*lanes*planes));
    const cap=cores<=2?Math.min(6,budget):budget;
    if(cap<speed){
      speed=speeds.filter(v=>v<=cap).pop()||1;
      why+=' 按本机编码耗时预留了绘制时间。';
    }
    return {lanes,planes,size,speed,why};
  }
  function scan(r,{loss=null,fps=0,short=0}={}){
    if(!r.size||r.count<5||!r.mode||!r.high||r.tilted||r.side<.56||r.side>.97||r.obstruction)
      return {id:'',message:'请对准纸桥的完整首屏重新检测。'};
    let id;
    if(r.colour>=4&&r.both<.65)id='mono';
    else if(r.locked<.6||r.low<.5||r.ms>165||fps&&fps<6)id='single';
    else if(loss>.22||r.ms>95||r.low<.72||fps&&fps<10)id='slow';
    else if(loss>.10||r.ms>70||r.low<.85||fps&&fps<14)id='steady';
    else if(r.ms>45||r.low<.95||fps&&fps<20)id='normal';
    else id='fast';
    const choice=choices[id];
    const optical=id==='single'?'黑白单码':id==='mono'?(r.mode===4?'黑白四码':'黑白单码'):r.optical;
    let message='发送端选「'+choice.title+'」 · '+optical+' · '+r.size+' B · '+choice.speed+' 屏/秒';
    if(short>=1440&&r.ms>85)message+='。接收端可试 1080p。';
    else if(id==='mono'&&short&&short<1440)message+='。保留四色时可先试 4K。';
    return {id,message};
  }
  function sender(){
    let bad=0,good=0,retry=0;
    function reset(){bad=good=retry=0;}
    function step({now,rate,ceiling,actual,wait,frames,ready}){
      const slow=actual<rate*.87||wait>Math.max(2,frames*.08);
      const stable=actual>=rate*.96&&!wait&&ready;
      bad=slow?bad+1:0;
      good=stable?good+1:0;
      const index=speeds.indexOf(rate);
      if(bad>=2&&index>0){
        bad=good=0;retry=now+10000;
        return speeds[index-1];
      }
      if(good>=4&&now>=retry&&rate<ceiling){
        good=bad=0;retry=now+6500;
        return Math.min(ceiling,speeds[index+1]);
      }
      return rate;
    }
    return {reset,step};
  }
  // Trial a slightly smaller camera sample only when the full-resolution
  // baseline is readable but expensive. Roll back on lost quality or no gain.
  function receiver(){
    let state='native',runs=0,baseline=null,hold=0;
    function reset(now=0){state='native';runs=0;hold=now?now+15000:0;baseline=null;}
    function step({now,ms,fps,busy,loss,read,locked,side,valid}){
      const reliable=valid&&read>=.88&&locked>=.85&&side>=.62&&side<=.95;
      if(state==='native'){
        const heavy=ms>=70||busy>.28&&fps<23;
        runs=now>=hold&&reliable&&heavy&&(loss===null||loss<.15)?runs+1:0;
        if(runs>=2){
          state='trial';baseline={ms,fps,loss};runs=0;
          return '正在试用较小画面，观察识别率。';
        }
      }else{
        const worse=!valid||read<.78||locked<.72||side<.57||side>.97||
          (loss!==null&&loss>(baseline.loss??0)+.12);
        const evaluated=state==='trial'&&++runs>=3;
        const useful=fps>=baseline.fps*1.05||ms<=baseline.ms*.85&&fps>=baseline.fps*.95;
        if(worse||evaluated&&!useful){
          state='native';hold=now+15000;runs=0;
          return worse?'识别变弱，已恢复原采样尺寸。':'没有提速，已恢复原采样尺寸。';
        }
        if(evaluated){state='reduced';return '已减小解码画面，保留相机分辨率。';}
      }
      return '';
    }
    return {reset,step,reduced:()=>state!=='native'};
  }
  return {choices,setup,scan,sender,receiver};
})();
