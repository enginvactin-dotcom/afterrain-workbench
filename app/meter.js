'use strict';
// Region measurements use a separate, readback-enabled canvas. Only manually
// selected local files can enter this path. No frame or file name is exported.
(()=>{
  const dialog=$('meter'),preview=$('meterPreview'),plot=$('meterPlot');
  const g=preview.getContext('2d'),graph=plot.getContext('2d');
  const readout=document.createElement('canvas').getContext('2d',{willReadFrequently:true,alpha:false});
  let rect=[.39,.36,.61,.64],start=null,run=0,busy=false,rows=[],cursor=0;
  let reference=1,restore=0,saved='',session=0,point=null,dirty=false;
  const field=$('meterHint'),btn=$('meterStart');
  const bound=v=>clamp(v,0,1);
  const colors=['#a8d7ce','#ffc486'];
  function bounds(){
    const n=Math.min(hi-lo+1,+$('meterCount').value);
    const loScan=clamp(restore-Math.floor(n/2),lo,hi-n+1);
    return [loScan,n]
  }
  function describeRect(){
    const [a,n]=bounds();
    const [l,t,r,b]=rect;
    field.textContent='F '+a+'–'+(a+n-1)+'　·　选区 '+((r-l)*100).toFixed(1)+'% × '+((b-t)*100).toFixed(1)+'%'
  }
  function showRect(){
    const src=sourceRect(player[reference]);
    if(!src)return;
    const [img,sx,sy,sw,sh]=src,scale=Math.min(1,980/sw,560/sh);
    const w=preview.width=Math.max(2,Math.round(sw*scale)),h=preview.height=Math.max(2,Math.round(sh*scale));
    g.fillStyle='#111719';g.fillRect(0,0,w,h);g.drawImage(img,sx,sy,sw,sh,0,0,w,h);
    const [l,t,r,b]=rect,box=[l*w,t*h,(r-l)*w,(b-t)*h];
    g.fillStyle='rgba(8,13,15,.44)';g.beginPath();g.rect(0,0,w,h);g.rect(...box);g.fill('evenodd');
    g.strokeStyle=colors[reference];g.lineWidth=Math.max(1,w/370);g.strokeRect(...box);
    if(!busy)describeRect()
  }
  function invalidate(){
    rows=[];cursor=0;$('meterResult').hidden=true;describeRect()
  }
  function lock(flag){
    busy=flag;btn.textContent=busy?'停止':'测量';
    for(const id of ['meterCount','meterRef','meterFull'])$(id).disabled=flag;
    preview.style.cursor=flag?'wait':'crosshair'
  }
  function xy(e){
    const r=preview.getBoundingClientRect();
    return [bound((e.clientX-r.left)/r.width),bound((e.clientY-r.top)/r.height)]
  }
  function box(e){
    if(!start||busy||!preview.hasPointerCapture(e.pointerId))return;
    const [x,y]=xy(e),[u,v]=start;
    if(Math.abs(u-x)<.002||Math.abs(v-y)<.002)return;
    rect=[Math.min(u,x),Math.min(v,y),Math.max(u,x),Math.max(v,y)];
    invalidate();showRect()
  }
  preview.onpointerdown=e=>{
    if(e.button!==0||busy||!e.isPrimary)return;
    start=xy(e);preview.setPointerCapture(e.pointerId)
  };
  preview.onpointermove=box;preview.onpointerup=box;
  preview.onlostpointercapture=()=>start=null;
  preview.onkeydown=e=>{
    if(busy)return;
    const dir={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(!Object.hasOwn(dir,e.key)&&!['+','=','-'].includes(e.key))return;
    e.preventDefault();
    const [x,y]=dir[e.key]||[0,0],k=x||y?1:e.key==='-'?.86:1.16;
    const [l,t,r,b]=rect,w=clamp((r-l)*k,.01,1),h=clamp((b-t)*k,.01,1);
    const a=clamp((l+r-w)/2+x*.015,0,1-w),c=clamp((t+b-h)/2+y*.015,0,1-h);
    rect=[a,c,a+w,c+h];invalidate();showRect()
  };
  $('meterFull').onclick=()=>{rect=[0,0,1,1];invalidate();showRect()};
  $('meterRef').onchange=()=>{reference=+$('meterRef').value;showRect()};
  $('meterCount').onchange=invalidate;
  function average(m){
    const v=m.el,w=v.videoWidth||v.naturalWidth||v.width,h=v.videoHeight||v.naturalHeight||v.height;
    const [l,t,r,b]=rect;
    const sx=clamp(Math.floor(l*w),0,w-1),sy=clamp(Math.floor(t*h),0,h-1);
    const sw=Math.max(1,Math.ceil(w*r)-sx),sh=Math.max(1,Math.ceil(h*b)-sy);
    const scale=Math.min(1,240/Math.max(sw,sh));
    const cw=readout.canvas.width=Math.max(1,Math.round(sw*scale)),ch=readout.canvas.height=Math.max(1,Math.round(sh*scale));
    readout.imageSmoothingQuality='high';
    readout.fillStyle='#080b0c';readout.fillRect(0,0,cw,ch);
    readout.drawImage(v,sx,sy,sw,sh,0,0,cw,ch);
    const pix=readout.getImageData(0,0,cw,ch).data;
    let sum=0;
    for(let j=0;j<pix.length;j+=4)sum+=pix[j]*.2126+pix[j+1]*.7152+pix[j+2]*.0722;
    return sum/(cw*ch)
  }
  function showStep(index){
    if(!rows.length)return;
    cursor=clamp(Math.round(index),0,rows.length-1);
    const step=rows[cursor],max=Math.max(.25,...rows.flatMap(r=>r.delta.map(Math.abs)));
    const w=plot.width,h=plot.height;
    const x=i=>84+(w-108)*(i/(rows.length-1)),y=a=>h*.5-a/max*(h*.5-24);
    graph.clearRect(0,0,w,h);
    graph.font='19px monospace';graph.textBaseline='middle';
    for(const v of [-max,0,max]){
      graph.fillStyle='#9ba9ab';graph.fillText(v.toFixed(1),6,y(v));
      graph.fillStyle=v?'#293538':'#47585a';graph.fillRect(84,y(v),w-108,2)
    }
    for(let k=0;k<2;k++){
      graph.strokeStyle=colors[k];graph.lineWidth=3;graph.beginPath();
      rows.forEach((v,i)=>graph.lineTo(x(i),y(v.delta[k])));
      graph.stroke();
      const d=step.delta[k];
      $('meter'+(k?'B':'A')).textContent=(k?'B':'A')+' '+step.values[k].toFixed(2)+'　Δ '+(cursor?(d>0?'+':'')+d.toFixed(2):'—')
    }
    graph.fillStyle='#f2efe788';graph.fillRect(x(cursor)-1,0,2,h);
    for(let k=0;k<2;k++){
      graph.fillStyle=colors[k];graph.beginPath();graph.arc(x(cursor),y(step.delta[k]),6,0,Math.PI*2);graph.fill()
    }
    $('meterAt').textContent='第 '+step.f+' 帧';
    plot.setAttribute('aria-valuemin',String(rows[0].f));plot.setAttribute('aria-valuemax',String(rows.at(-1).f));
    plot.setAttribute('aria-valuenow',String(step.f))
  }
  function readCursor(e){
    const r=plot.getBoundingClientRect(),pixel=(e.clientX-r.left)/r.width*plot.width;
    showStep((pixel-84)/(plot.width-108)*(rows.length-1))
  }
  plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);readCursor(e)};
  plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))readCursor(e)};
  plot.onkeydown=e=>{
    const v={ArrowLeft:cursor-1,ArrowRight:cursor+1,Home:0,End:rows.length-1};
    if(Object.hasOwn(v,e.key)){e.preventDefault();showStep(v[e.key])}
  };
  function cancel(){
    run++;lock(false);invalidate();
    if(dirty&&serial===session)void seekTo(restore);
    dirty=false
  }
  async function scan(){
    if(busy){cancel();return}
    if(!dialog.open||!ready||serial!==session||player.some(m=>m.source.example))return;
    const [a,n]=bounds(),ticket=++run;
    const ok=()=>ticket===run&&dialog.open&&serial===session;
    lock(true);invalidate();
    let results=[],peak=0,max=0;
    try{
      for(let j=0;j<n;j++){
        const f=a+j;dirty=true;
        field.textContent='正在读取 '+(j+1)+' / '+n+' 帧';
        await Promise.all(decoders().map(m=>moveVideo(m,f)));
        if(!ok())return;
        const values=player.map(average),delta=values.map((v,k)=>j?v-results[j-1].values[k]:0);
        const d=Math.max(...delta.map(Math.abs));
        if(d>max){max=d;peak=j}
        results.push({f,values,delta})
      }
      await Promise.all(decoders().map(m=>moveVideo(m,restore)));
      if(!ok())return;
      dirty=false;rows=results;
      field.textContent='F '+a+'–'+(a+n-1)+'　最大变化 '+max.toFixed(2)+(max>=.005?' · F '+results[peak].f:'');
      $('meterResult').hidden=false;showStep(peak);
    }catch(e){
      if(ok()){
        field.textContent=e.name==='SecurityError'?'浏览器限制了像素读取，请用“打开文件”重新选取。':'无法读取选区，请检查视频解码或缩小取样窗口。';
        if(dirty){dirty=false;void seekTo(restore)}
      }
    }finally{if(ok())lock(false)}
  }
  btn.onclick=()=>void scan();
  $('meterGo').onclick=()=>{if(rows[cursor]){point=rows[cursor].f;dialog.close()}};
  $('meterCSV').onclick=()=>{
    const table=['frame_A,frame_B,relative_s,fps,left,top,right,bottom,mean_A,mean_B,delta_A,delta_B'];
    for(const [i,row] of rows.entries())table.push([
      ...player.map(m=>m.source.type==='image'?'':timeFor(m,row.f)),((row.f-lo)/fps).toFixed(6),fps,
      ...rect.map(v=>v.toFixed(6)),...row.values.map(v=>v.toFixed(5)),...row.delta.map(v=>i?v.toFixed(5):'')
    ].join(','));
    saveFile(new Blob([table.join('\r\n')],{type:'text/csv;charset=utf-8'}),'brightness.csv')
  };
  dialog.addEventListener('close',()=>{
    run++;lock(false);
    if((dirty||point!==null)&&session===serial)void seekTo(point??restore);
    point=null;dirty=false;start=null;rows=[];
    preview.width=1;readout.canvas.width=1;graph.clearRect(0,0,plot.width,plot.height)
  });
  $('measure').onclick=async()=>{
    if(!ready||hi===lo||player.some(m=>m.source.example)||oneDialog())return;
    session=serial;restore=frame;
    if(!(await seekTo(restore))||serial!==session||oneDialog())return;
    const key=player.map(m=>m.source.id).join('/');
    if(key!==saved){rect=[.39,.36,.61,.64];saved=key;reference=1}
    $('meterRef').value=String(reference);lock(false);invalidate();
    dialog.showModal();showRect()
  }
})();
