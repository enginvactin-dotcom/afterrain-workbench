'use strict';

// Measurement and review share a normalized rectangle (left, top, right, bottom).
// A canvas used for measurement never reads back UI, grade overlays or comparison modes.
function createInspector(){
  const region=$('region'),plot=$('plot'),graph=plot.getContext('2d');
  const lenses=['cropA','cropB'].map(id=>$(id).getContext('2d',{alpha:false}));
  const sampled=document.createElement('canvas').getContext('2d',{willReadFrequently:true,alpha:false});
  const accents=['#a8d7ce','#ffc486'],hot='#ff947b';
  const data=new Map(),stills=[null,null];
  let box=[.28,.31,.72,.69],placement=null,gesture=null,pendingDraw=0;
  let run=0,progress=null,auto=0,blocked=false,lastRead=null,series='level',session=-1;
  let center=0,hover=null,lastPaint=0,lastRank='',lastStep=null,plotDrag=false;
  const value=x=>Number.isFinite(x)?x.toFixed(2):'—';
  const signed=x=>Number.isFinite(x)?(x>0?'+':'')+x.toFixed(2):'—';
  const limit=x=>clamp(x,0,1);
  const sampleBoxes=[[541,438],[446,438],[453,148]].map(([x,y])=>[x/960,y/540,(x+87)/960,(y+60)/540]);
  const initialBox=()=>samplePair()?sampleBoxes[0].slice():[.28,.31,.72,.69];
  const makeVideo=()=>document.createElement('video');
  const label=(n,f)=>player[n].source.type==='image'?'静帧':'F '+num(timeFor(player[n],f));
  const snapshot=m=>{
    if(m.source.type==='image')return [m.el,0,0,m.el.naturalWidth||m.el.width,m.el.naturalHeight||m.el.height];
    if(!playing&&!m.el.seeking&&m.el.readyState>=2)return [m.el,0,0,m.el.videoWidth,m.el.videoHeight];
    const c=m.held?.canvas;
    return c?[c,0,0,c.width,c.height]:null
  };
  function crop([image,x,y,w,h]){
    const l=clamp(Math.floor(box[0]*w+1e-6),0,w-1),t=clamp(Math.floor(box[1]*h+1e-6),0,h-1);
    const r=clamp(Math.ceil(box[2]*w-1e-6),l+1,w),b=clamp(Math.ceil(box[3]*h-1e-6),t+1,h);
    return [image,x+l,y+t,r-l,b-t]
  }
  function overlay(src){
    region.hidden=mode!=='region'||!ready;
    if(region.hidden||!src)return;
    const W=stage.clientWidth,H=stage.clientHeight;
    const scale=Math.min(W/src[3],H/src[4])*zoom;
    const w=scale*src[3],h=scale*src[4];
    const x=(W-w)/2+pan[0]*W,y=(H-h)/2+pan[1]*H;
    placement=[x,y,w,h];
    const left=x+box[0]*w,top=y+box[1]*h,rw=(box[2]-box[0])*w,rh=(box[3]-box[1])*h;
    Object.assign(region.style,{left:left+'px',top:top+'px',width:rw+'px',height:rh+'px'});
    region.classList.toggle('tiny',Math.min(rw,rh)<47);
    region.classList.toggle('edge',top<28);
    region.classList.toggle('end',left+100>W);
    region.classList.toggle('whole',box[0]+box[1]===0&&box[2]+box[3]===2);
  }
  function coords(e){
    const b=stage.getBoundingClientRect(),[x,y,w,h]=placement;
    return [(e.clientX-b.left-x)/w,(e.clientY-b.top-y)/h]
  }
  function moveBox(e){
    if(!gesture||gesture.id!==e.pointerId||!placement)return;
    const [x,y]=coords(e),[a,b,c,d]=gesture.base,[u,v]=gesture.start;
    const [,,w,h]=placement,mx=Math.min(.2,5/w),my=Math.min(.2,5/h);
    if(gesture.type==='move'){
      const dx=clamp(x-u,-a,1-c),dy=clamp(y-v,-b,1-d);
      box=[a+dx,b+dy,c+dx,d+dy].map(limit)
    }else if(gesture.type==='draw'){
      const xx=limit(x),yy=limit(y);
      if(Math.abs(xx-u)<mx||Math.abs(yy-v)<my)return;
      box=[Math.min(u,xx),Math.min(v,yy),Math.max(u,xx),Math.max(v,yy)]
    }else{
      const west=gesture.type.includes('w'),north=gesture.type.includes('n');
      box=[west?clamp(x,0,c-mx):a,north?clamp(y,0,d-my):b,west?c:clamp(x,a+mx,1),north?d:clamp(y,b+my,1)]
    }
    if(!gesture.changed){gesture.changed=true;cancelScan()}
    if(!pendingDraw)pendingDraw=raf(()=>{
      pendingDraw=0;if(gesture)refreshArea(false)
    })
  }
  function finishBox(e){
    if(!gesture||e.pointerId!==gesture.id)return;
    if(e.type==='pointerup')moveBox(e);
    const g=gesture;gesture=null;
    if(pendingDraw)cancelAnimationFrame(pendingDraw);pendingDraw=0;
    if(g.changed)refreshArea(true)
  }
  stage.addEventListener('pointerdown',e=>{
    if(!ready||!drawn||mode!=='region'||!e.isPrimary||e.button!==0||!placement||
       e.target.closest('button,label,input,#divider'))return;
    const p=coords(e);
    if(p.some(x=>x<0||x>1))return;
    e.preventDefault();
    const type=e.target.dataset.anchor||(e.target.closest('#region')&&!region.classList.contains('whole')&&!e.shiftKey?'move':'draw');
    gesture={start:p,id:e.pointerId,base:box.slice(),type,changed:false};
    stage.setPointerCapture(e.pointerId)
  });
  stage.addEventListener('pointermove',moveBox);
  for(const name of ['pointerup','lostpointercapture','pointercancel'])stage.addEventListener(name,finishBox);
  region.onkeydown=e=>{
    const keys={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(!Object.hasOwn(keys,e.key)&&!['+','=','-'].includes(e.key))return;
    e.stopPropagation();e.preventDefault();
    const [dx,dy]=keys[e.key]||[0,0],scale=dx||dy?1:e.key==='-'?.88:1.13;
    const [a,b,c,d]=box,s=snapshot(player[solo===0?0:1]);
    const w=clamp((c-a)*scale,.01,1),h=clamp((d-b)*scale,.01,1),k=e.shiftKey?10:1;
    const x=clamp((a+c-w)/2+dx*k/s[3],0,1-w),y=clamp((b+d-h)/2+dy*k/s[4],0,1-h);
    box=[x,y,x+w,y+h];refreshArea(true)
  };
  function refreshArea(done){
    cancelScan();data.clear();stills.fill(null);lastRank='';lastStep=null;lastRead=null;
    updateHint();
    center=frame;paint();read();
    if(done)scheduleScan()
  }
  function updateHint(){
    const demo=samplePair();$('sampleAreas').hidden=!demo;
    if(!demo)return;
    const selected=sampleBoxes.findIndex(b=>box.every((v,i)=>Math.abs(v-b[i])<1e-6));
    all('[data-preset]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.preset===selected)));
    $('hint').textContent=[
      '看第 51 帧。车还停着，两道倒影一起变暗。',
      '同一时刻，这块路面变化很小。可切回倒影复查。',
      '观察车窗和车身掠过。物体运动也会造成较大的像素差。'
    ][selected]||'已更换检测区域。点击候选帧复查运动与遮挡。'
  }
  for(const b of all('[data-preset]'))b.onclick=()=>{
    if(samplePair())chooseArea(sampleBoxes[+b.dataset.preset].slice())
  };
  function chooseArea(b){
    if(!ready)return;
    box=b;focusArea(false);resetView();refreshArea(true)
  }
  $('areaReset').onclick=()=>chooseArea(initialBox());
  $('areaAll').onclick=()=>chooseArea([0,0,1,1]);
  function preview(g,src){
    const w=g.canvas.width,h=g.canvas.height,k=Math.min(w/src[3],h/src[4]),dw=src[3]*k,dh=src[4]*k;
    g.fillStyle='#070b0e';g.fillRect(0,0,w,h);
    g.imageSmoothingEnabled=k<3;g.imageSmoothingQuality='high';
    g.drawImage(...src,(w-dw)/2,(h-dh)/2,dw,dh)
  }
  function sampleGrid(m){
    const el=m.el,src=crop([el,0,0,el.videoWidth||el.naturalWidth||el.width,el.videoHeight||el.naturalHeight||el.height]);
    const k=Math.min(1,240/Math.max(src[3],src[4]));
    return [Math.max(1,Math.round(src[3]*k)),Math.max(1,Math.round(src[4]*k))]
  }
  function measure(src,grid){
    const [w,h]=grid;
    if(sampled.canvas.width!==w||sampled.canvas.height!==h){
      sampled.canvas.width=w;sampled.canvas.height=h;sampled.imageSmoothingQuality='high'
    }
    sampled.fillStyle='#080b0c';sampled.fillRect(0,0,w,h);
    sampled.drawImage(...src,0,0,w,h);
    const pixels=sampled.getImageData(0,0,w,h).data;
    const a=new Float32Array(w*h);
    let mean=0;
    for(let p=0,i=0;i<a.length;p+=4,i++){
      const light=.2126*pixels[p]+.7152*pixels[p+1]+.0722*pixels[p+2];
      a[i]=light;mean+=light
    }
    return {mean:mean/a.length,a}
  }
  // Reuse one decode and resample per still until the source or selection changes.
  // Repeated browser resampling of a JPEG can introduce tiny false changes.
  function sampleOne(m,src,grid){
    if(m.source.type!=='image')return measure(src,grid);
    return stills[m.n]??=measure(src,grid)
  }
  function pair(k,a,b,scanned){
    let d=0;
    for(let i=0;i<a.a.length;i++)d+=Math.abs(b.a[i]-a.a[i]);
    return {f:k,a:a.mean,b:b.mean,delta:b.mean-a.mean,mad:d/a.a.length,scanned}
  }
  function numbers(row){
    $('meanA').textContent=value(row?.a);$('meanB').textContent=value(row?.b);
    $('meanDiff').textContent=signed(row?.delta);
    $('meanDiff').style.color=!row?'':row.delta<-.005?hot:row.delta>.005?'var(--a)':'var(--text)';
    $('pixelDiff').textContent=value(row?.mad);
    $('liveFlag').textContent=blocked?'待读取':playing?'实时测量':'当前读数';
    $('liveFlag').classList.toggle('now',playing&&!blocked)
  }
  function remember(row){
    const old=data.get(row.f);
    if(!old?.scanned||row.scanned)data.set(row.f,row);
    if(!progress&&data.size>200000)data.delete(data.keys().next().value)
  }
  function lockReadback(){
    blocked=true;cancelScan();$('permit').hidden=false;
    $('scan').disabled=true;$('meterCSV').disabled=true;$('windowLength').disabled=true;
    $('scanState').textContent='等待选择本地文件';
    $('events').replaceChildren();$('ranking').textContent='';numbers(null)
  }
  function read(){
    if(!ready||!drawn||player.length!==2||session!==serial)return;
    const src=player.map(snapshot);if(src.some(x=>!x))return;
    const crops=src.map(crop);
    crops.forEach((s,i)=>{
      preview(lenses[i],s);
      const id=i?'B':'A',tag=label(i,frame);
      $('lensTitle'+id).textContent=tag;
      if(adjacent())$('solo'+id).querySelector('span').textContent=(i?'当前帧 · ':'前一帧 · ')+tag
    });
    const v=player[1].el,b=crop([v,0,0,v.videoWidth||v.naturalWidth||v.width,v.videoHeight||v.naturalHeight||v.height]);
    $('areaSize').textContent='x '+b[1]+'  y '+b[2]+'  ·  '+b[3]+' × '+b[4];
    $('rectTag').textContent=b[3]+' × '+b[4];
    if(blocked)return;
    try{
      const grid=sampleGrid(player[1]);
      const row=pair(frame,sampleOne(player[0],crops[0],grid),sampleOne(player[1],crops[1],grid),false);
      remember(row);lastRead=row;numbers(row);
      if(!progress&&lastStep!==null&&Math.abs(frame-lastStep)>1)center=frame;
      if(!progress){
        const [a,z]=bounds();if(frame<a||frame>z)center=frame
      }
      lastStep=frame;draw(true)
    }catch(e){if(e.name==='SecurityError')lockReadback();else throw e}
  }
  function bounds(){
    if(progress)return [progress.a,progress.z];
    const n=Math.min(hi-lo+1,Number($('windowLength').value)||hi-lo+1);
    const a=clamp(center-Math.floor(n/2),lo,hi-n+1);
    return [a,a+n-1]
  }
  function cancelScan(){
    clearTimeout(auto);run++;progress=null;
    $('scan').innerHTML=svg('graph')+'逐帧扫描';$('scan').classList.remove('scanning')
  }
  function scheduleScan(){
    clearTimeout(auto);
    if(!ready||blocked||!videoCount()||hi===lo||playing||startWanted||gesture)return;
    // For the short built-in example and small windows we can fill missing
    // frames in the background. Long clips are always scanned on explicit input.
    const [a,z]=bounds();
    if(samplePair()||z-a<48){
      const id=run;
      auto=setTimeout(()=>{if(run===id&&!progress&&!playing&&!startWanted&&ready)void scan()},220)
    }
  }
  async function worker(source,n,machines){
    if(source.type==='image')return {source,n,el:player[n].el};
    const el=makeVideo(),m={source,n,el};
    machines.push(el);el.preload='auto';el.muted=true;el.playsInline=true;el.src=source.file;
    if(el.readyState<2)await listen(el,'loadeddata',25000);
    return m
  }
  function direct(m){
    const el=m.el;
    return crop([el,0,0,el.videoWidth||el.naturalWidth||el.width,el.videoHeight||el.naturalHeight||el.height])
  }
  async function scan(){
    if(!ready||hi===lo||blocked||!videoCount())return;
    if(progress){cancelScan();draw(true);return}
    if(playing||startWanted)toggle();
    clearTimeout(auto);
    center=frame;
    const ticket=++run,[a,z]=bounds(),single=adjacent(),grid=sampleGrid(player[1]),machines=[];
    const ok=()=>run===ticket&&session===serial&&ready;
    progress={a,z,done:0};$('scan').textContent='停止扫描';$('scan').classList.add('scanning');
    draw(true);
    try{
      const jobs=single?[await worker(player[1].source,1,machines)]:
        await Promise.all(player.map(m=>worker(m.source,m.n,machines)));
      if(!ok())return;
      let prev;
      const begin=single?a-1:Math.max(lo,a-1);
      for(let k=begin;k<=z;k++){
        if(!ok())return;
        await Promise.all(jobs.filter(m=>m.source.type==='video').map(m=>moveVideo(m,k)));
        if(!ok())return;
        if(single){
          const cur=measure(direct(jobs[0]),grid);
          if(prev)remember(pair(k,prev,cur,true));
          prev=cur
        }else{
          const scores=jobs.map(m=>sampleOne(m,direct(m),grid));
          remember(pair(k,scores[0],scores[1],true))
        }
        progress.done=Math.max(0,k-a+1);
        if(performance.now()-lastPaint>100)draw(true)
      }
      if(ok()){
        progress=null;cancelScan();draw(true)
      }
    }catch(e){
      if(ok()){
        if(e.name==='SecurityError')lockReadback();
        else{cancelScan();draw(true);notifyUser('扫描中断，已保留先前读数。请检查解码和可用内存。')}
      }
    }finally{
      for(const v of machines){v.pause();v.removeAttribute('src');v.load()}
    }
  }
  function stepValue(row,key){
    if(adjacent())return row.delta;
    const prev=data.get(row.f-1);return prev?row[key]-prev[key]:null
  }
  function seriesValues(row){
    if(series==='mad')return [row.mad];
    if(series==='step')return adjacent()?[row.delta]:[stepValue(row,'a'),stepValue(row,'b')];
    return adjacent()?[row.b]:[row.a,row.b]
  }
  function score(row){
    if(series==='mad')return {v:row.mad,n:'差'};
    if(adjacent())return {v:row.delta,n:'Δ'};
    const a=stepValue(row,'a'),b=stepValue(row,'b');
    if(a===null||b===null)return null;
    return Math.abs(a)>Math.abs(b)?{v:a,n:'A'}:{v:b,n:'B'}
  }
  function rank(rows){
    const best=[];
    for(const row of rows){
      const s=score(row);
      if(!s||Math.abs(s.v)<.005)continue;
      const item={...s,f:row.f};
      const i=best.findIndex(b=>Math.abs(b.v)<Math.abs(item.v));
      if(i>=0)best.splice(i,0,item);else if(best.length<3)best.push(item);
      if(best.length>3)best.pop()
    }
    const key=JSON.stringify(best)+series;
    if(lastRank!==key){
      lastRank=key;
      const events=$('events');events.replaceChildren();
      $('ranking').textContent=series==='mad'?'按像素差':'按变化绝对值';
      if(!best.length)events.append(create('p','quiet',rows.length>1?'尚未检出明显数值变化':'播放或扫描，寻找变化较大的帧。'));
      for(const p of best){
        const b=create('button');b.dataset.f=p.f;
        b.title='定位第 '+p.f+' 帧';
        const v=create('span','mono',p.n+'  '+(series==='mad'?value(p.v):signed(p.v)));
        if(p.v<0)v.style.color=hot;
        b.append(create('small','','F '+num(p.f)),v);
        b.insertAdjacentHTML('beforeend',svg('right'));
        b.onclick=()=>void seekTo(p.f);events.append(b)
      }
    }
    for(const b of all('#events button'))b.classList.toggle('current',+b.dataset.f===frame);
  }
  function segment(a,z){
    const rows=[];
    if(z-a<data.size*1.6+350){
      for(let i=a;i<=z;i++){const r=data.get(i);if(r)rows.push(r)}
    }else{
      for(const r of data.values())if(r.f>=a&&r.f<=z)rows.push(r);
      rows.sort((a,b)=>a.f-b.f)
    }
    return rows
  }
  const pad={left:46,right:13,top:10,bottom:21};
  function draw(force=false){
    if(!ready||!drawn||blocked||$('trend').hidden||!plot.clientWidth)return;
    const now=performance.now();
    if(!force&&now-lastPaint<65)return;
    lastPaint=now;
    const [a,z]=bounds(),rows=segment(a,z),single=adjacent(),dual=!single&&series!=='mad';
    const width=plot.clientWidth,height=plot.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
    if(plot.width!==Math.round(width*dpr)||plot.height!==Math.round(height*dpr)){
      plot.width=Math.round(width*dpr);plot.height=Math.round(height*dpr)
    }
    graph.setTransform(dpr,0,0,dpr,0,0);
    graph.clearRect(0,0,width,height);
    const left=pad.left,right=width-pad.right,top=pad.top,end=height-pad.bottom;
    const x=i=>left+(i-a)*(right-left)/(z-a||1);
    let low=Infinity,high=-Infinity;
    const cols=rows.map(row=>{
      const points=seriesValues(row);
      for(const p of points)if(p!==null){low=Math.min(low,p);high=Math.max(high,p)}
      return [row.f,points]
    });
    if(single&&series==='level'&&rows.length&&rows[0].f===a) {
      low=Math.min(low,rows[0].a);high=Math.max(high,rows[0].a)
    }
    if(!Number.isFinite(low)){low=0;high=1}
    if(series==='step'){
      high=Math.max(.5,Math.abs(low),Math.abs(high))*1.12;low=-high
    }else if(series==='mad'){low=0;high=Math.max(.5,high)*1.12}
    else{const margin=Math.max(.45,(high-low)*.13);low=Math.max(0,low-margin);high=Math.min(255,high+margin)}
    const y=v=>top+(high-v)*(end-top)/(high-low||1);
    graph.font='11px ui-monospace,Consolas,monospace';graph.textBaseline='middle';
    graph.lineWidth=1;graph.textAlign='right';
    for(const v of [low,(high+low)*.5,high]){
      graph.fillStyle='#96a7a8';graph.fillText(v.toFixed(1),left-8,y(v));
      graph.fillStyle=Math.abs(v)<1e-6?'#475a5f':'#2b373c';graph.fillRect(left,Math.round(y(v)),right-left,1)
    }
    const steps=width>520?6:3;
    graph.textAlign='center';graph.fillStyle='#92a0a3';
    for(let i=0;i<=steps;i++){
      const t=Math.round(a+(z-a)*i/steps);
      if(i>0&&t===Math.round(a+(z-a)*(i-1)/steps))continue;
      graph.textAlign=i===0?'left':i===steps?'right':'center';
      graph.fillText('F '+num(t),x(t),height-8)
    }
    // Each gap remains empty. No curve is interpolated through missing frames.
    const plotColor=k=>dual?accents[k]:series==='mad'?accents[0]:accents[1];
    for(let k=0;k<(dual?2:1);k++){
      let prev=-Infinity,points=[];
      graph.beginPath();graph.strokeStyle=plotColor(k);graph.lineWidth=1.7;graph.lineJoin='round';
      for(const [f,p] of cols){
        const v=p[k];if(v==null)continue;
        if(prev===f-1)graph.lineTo(x(f),y(v));else{graph.moveTo(x(f),y(v));points.push([x(f),y(v)])}
        prev=f
      }
      graph.stroke();
      graph.fillStyle=plotColor(k);
      for(const [xx,yy] of points){graph.beginPath();graph.arc(xx,yy,1.8,0,Math.PI*2);graph.fill()}
    }
    if(frame>=a&&frame<=z){
      const at=x(frame);
      graph.fillStyle='#cedbdc88';graph.fillRect(at-.6,top-3,1.2,end-top+6);
      if(data.has(frame)){
        seriesValues(data.get(frame)).forEach((v,k)=>{
          if(v==null)return;
          graph.fillStyle=plotColor(k);graph.strokeStyle='#141b1e';graph.lineWidth=1.8;
          graph.beginPath();graph.arc(at,y(v),4.4,0,Math.PI*2);graph.fill();graph.stroke()
        })
      }
    }
    if(hover!==null&&hover>=a&&hover<=z){
      graph.fillStyle='#b1c0c066';graph.fillRect(x(hover),top,1,end-top)
    }
    plot.setAttribute('aria-valuemin',a);plot.setAttribute('aria-valuemax',z);plot.setAttribute('aria-valuenow',clamp(frame,a,z));
    $('graphLegend').textContent=series==='mad'?'A 与 B 对应像素的亮度差':single?(series==='level'?'当前帧 · 平均亮度':'当前帧 − 前一帧'):(series==='step'?'A / B 各自相对上一帧的变化':'A / B 区域平均亮度');
    $('graphLegend').classList.toggle('two',dual);
    $('scanState').textContent=progress?'扫描中 '+progress.done+' / '+(z-a+1):rows.length+' / '+(z-a+1)+(single?' 对':' 帧')+(rows.length===z-a+1?' · 可点击回看':' · 空缺可扫描');
    $('meterCSV').disabled=rows.length===0;
    rank(rows)
  }
  function inspectPoint(e){
    if(!ready||blocked)return;
    const [a,z]=bounds(),r=plot.getBoundingClientRect(),w=r.width-pad.left-pad.right;
    const frac=limit((e.clientX-r.left-pad.left)/w);
    const i=Math.round(a+frac*(z-a));
    hover=i;
    const row=data.get(i),hint=$('readPoint');
    hint.textContent='F '+num(i)+'　'+(row?seriesValues(row).map(t=>series==='step'?signed(t):value(t)).join(' / '):'未测量');
    hint.hidden=false;
    hint.style.left=clamp(pad.left+frac*w-hint.offsetWidth/2,0,r.width-hint.offsetWidth)+'px';
    if(plotDrag&&frame!==i)void seekTo(i);else draw()
  }
  function exitPlot(){plotDrag=false;hover=null;$('readPoint').hidden=true;draw(true)}
  plot.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    if(playing||startWanted)toggle();
    plot.setPointerCapture(e.pointerId);plotDrag=true;inspectPoint(e)
  };
  plot.onpointermove=inspectPoint;
  plot.onpointerleave=()=>{if(!plotDrag)exitPlot()};
  plot.onlostpointercapture=exitPlot;
  plot.onkeydown=e=>{
    const [a,z]=bounds(),v={ArrowLeft:frame-1,ArrowRight:frame+1,Home:a,End:z};
    if(Object.hasOwn(v,e.key)){e.preventDefault();e.stopPropagation();void seekTo(clamp(v[e.key],a,z))}
  };
  function selectSeries(s){
    series=s;
    for(const b of all('[data-series]'))b.setAttribute('aria-pressed',String(b.dataset.series===s));
    lastRank='';draw(true)
  }
  for(const b of all('[data-series]'))b.onclick=()=>selectSeries(b.dataset.series);
  $('windowLength').onchange=()=>{
    cancelScan();center=frame;draw(true);scheduleScan()
  };
  $('scan').onclick=()=>void scan();
  $('meterCSV').onclick=()=>{
    const [a,z]=bounds(),batch=segment(a,z);
    if(!batch.length)return;
    const lines=['frame_A,frame_B,seconds,fps,left,top,right,bottom,brightness_A,brightness_B,B_minus_A,pixel_MAD,step_A,step_B,scanned'];
    const fmt=x=>Number.isFinite(x)?x.toFixed(5):'';
    for(const d of batch)lines.push([
      ...player.map(m=>m.source.type==='image'?'':timeFor(m,d.f)),
      ((d.f-(adjacent()?0:lo))/fps).toFixed(6),fps,...box.map(v=>v.toFixed(7)),
      ...[d.a,d.b,d.delta,d.mad,adjacent()?null:stepValue(d,'a'),stepValue(d,'b')].map(fmt),Number(d.scanned)
    ].join(','));
    saveFile(new Blob([lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),'brightness.csv')
  };
  function clear(){
    cancelScan();
    if(pendingDraw)cancelAnimationFrame(pendingDraw);
    pendingDraw=0;session=-1;gesture=null;placement=null;lastRead=null;lastStep=null;
    data.clear();stills.fill(null);hover=null;lastRank='';blocked=false;$('permit').hidden=true;
    $('events').replaceChildren();$('readPoint').hidden=true;
    for(const g of lenses)g.canvas.width=g.canvas.width;
    sampled.canvas.width=1;graph.clearRect(0,0,plot.width,plot.height);
    $('ranking').textContent='';$('scanState').textContent='';numbers(null)
  }
  function setup(area){
    clear();session=serial;
    box=area?.length===4?area.slice():initialBox();
    $('windowLength').disabled=$('scan').disabled=false;
    $('meterCSV').disabled=true;
    $('windowLength').value=samplePair()?'0':hi-lo<144?'0':'144';
    center=lo;
    selectSeries('level');
    $('matches').hidden=false;
    $('matches').querySelector('.sidehead').hidden=hi===lo;
    updateHint();
    if(hi===lo)$('events').replaceChildren()
  }
  function initial(){
    center=frame;
    if(!blocked){draw(true);scheduleScan()}
  }
  new ResizeObserver(()=>{if(session===serial)draw(true)}).observe(plot);
  window.addEventListener('pagehide',cancelScan);
  return {overlay,crop,clear,setup,initial,read,
    save:()=>box.slice(),
    play(){if(progress||auto)cancelScan();center=frame;draw(true)},
    pause(){if(!blocked)numbers(lastRead)},
    status:()=>!blocked&&lastRead&&lastRead.f===frame?'A '+value(lastRead.a)+'，B '+value(lastRead.b)+'，B − A '+signed(lastRead.delta)+'，像素平均差 '+value(lastRead.mad):'无读数'
  }
}
