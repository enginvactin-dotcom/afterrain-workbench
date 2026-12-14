'use strict';
// One approved six-second preview. Imports are read as local Blob URLs.
const sources=Object.create(null);
let vertical=false,loading=false,magnify=false;
const sampleURL='example/reflection.mp4';
const samplePair=()=>player.length===2&&player.every(m=>m.source.example);
const adjacent=()=>player.length===2&&player[0].source.type==='video'&&player[0].source===player[1].source;
function registerExample(){
  if(sources.preview?.local)return;
  sources.preview={id:'preview',title:'停车倒影 · 跳变示例',example:true,type:'video',file:sampleURL,frames:144}
}
const decoders=()=>player.filter(m=>m.source.type==='video');

const stage=$('screen'),cv=$('image'),brush=cv.getContext('2d',{alpha:false});
const A=$('sourceA'),B=$('sourceB'),items=[A,B],range=$('time'),input=$('frame');
const stamp=(f,fps=24)=>String(Math.floor(f/fps/60)).padStart(2,'0')+':'+(Math.floor(f/fps*100+1e-6)%6000/100).toFixed(2).padStart(5,'0');
const num=n=>String(n).padStart(3,'0');
const finite=x=>Number.isFinite(x);
const raf=fn=>requestAnimationFrame(fn);
const ctx2=()=>{const temp=document.createElement('canvas');return temp.getContext('2d',{alpha:false})};
const notes=[];
let player=[],lo=0,hi=0,frame=0,fps=24,bias=0,mode='wipe',solo=-1,cut=.5,zoom=1,pan=[0,0];
let serial=0,seekID=0,runner=0,playing=false,startWanted=false,ready=false,loop=true,muted=true,speed=1,drawn=false,drag=null;
let localCount=0,pendingFiles=[null,null];
const isOpen=()=>$('main').classList.contains('blank')===false;
const isLocal=s=>!!s?.local;
const videoCount=()=>player.filter(m=>m.source.type==='video').length;
const countFrames=(v,hz)=>Math.max(1,Math.round(v.duration*hz));
function offside(m){
  if(adjacent())return m.n||m.source.frames<2?0:-1;
  return m.n?bias:0
}
function timeFor(m,i){return m.source.type==='image'?0:i+offside(m)}
const timelineSeconds=()=>stamp(adjacent()?frame:frame-lo,fps);
function showWait(flag){$('loading').hidden=!flag}
function fault(message){
  stop();showWait(false);
  $('trouble').hidden=false;$('trouble').textContent=message;
}
function setTransport(active){
  $('play').innerHTML=svg(active?'pause':'play');
  $('play').setAttribute('aria-label',active?'暂停':'播放');
}
function resetView(){
  zoom=1;pan=[0,0];
  $('fit').textContent='1×';stage.dataset.zoom='false'
}
function scaleView(level,origin){
  if(!ready)return;
  const z=clamp(Math.round(level*100)/100,1,8);
  if(origin){
    const rect=stage.getBoundingClientRect();
    const x=(origin.clientX-rect.left)/rect.width;
    const i=((mode==='side'&&solo<0)?(x*2)%1:x)-.5,j=(origin.clientY-rect.top)/rect.height-.5;
    pan=[i-(i-pan[0])*z/zoom,j-(j-pan[1])*z/zoom]
  }
  zoom=z;
  stage.dataset.zoom=String(zoom>1);
  $('fit').textContent=Number(zoom.toFixed(1))+'×';
  restrict();paint();
}
function restrict(){const lim=(zoom-1)/2;pan=pan.map(x=>clamp(x,-lim,lim))}
function setCut(f){
  cut=clamp(f,0,1);
  $('divider').style.left=vertical?'0':(100*cut)+'%';
  $('divider').style.top=vertical?(100*cut)+'%':'0';
  $('divider').setAttribute('aria-valuenow',String(Math.round(cut*100)));
  paint()
}
function setMode(next,only=-1){
  if(next==='region'&&mode!=='region'){resetView();magnify=false}
  mode=next;solo=only;
  stage.dataset.mode=mode==='region'?'region':solo<0?mode:'single';
  $('opacityBox').hidden=solo>=0||mode!=='blend';$('divider').hidden=solo>=0||mode!=='wipe';
  all('.modes button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode&&(solo<0||mode==='region'))));
  ['soloA','soloB'].forEach((id,k)=>$(id).setAttribute('aria-pressed',String(solo===k||(mode==='region'&&solo===-1&&k===1))));
  updateTip();analysis();paint()
}
function focusArea(enable,only=-1){
  if(!ready)return;
  resetView();magnify=enable;setCut(.5);
  setMode(enable?'wipe':'region',only)
}
function updateTip(){
  if(!isOpen())return;
  const hint=mode==='region'?'拖出检测框，拖动框内可移动，拖角点可调整大小。':
    solo>=0?'点击同一标签恢复对照。':
    mode==='diff'?'显示差异放大 3 倍。读数来自原画面。':
    mode==='blend'?'调整滑块，改变叠加比例。':
    mode==='side'?'两边同步缩放。按 R 返回框选。':'拖动中线看两侧，按 R 返回框选。';
  oneTip(hint)
}
function oneTip(t){$('tip').lastElementChild.textContent=t}
function surface(video){
  const a=ctx2(),w=video.videoWidth,h=video.videoHeight;
  const scale=Math.min(1,2560/Math.max(w,h));
  a.canvas.width=Math.max(2,Math.round(w*scale));a.canvas.height=Math.max(2,Math.round(h*scale));
  a.imageSmoothingQuality='high';return a
}
function grab(m){
  const c=m.pool.pop()||surface(m.el);
  c.drawImage(m.el,0,0,c.canvas.width,c.canvas.height);return c;
}
function release(m,c){if(c&&m.pool.length<3)m.pool.push(c)}
function changeHeld(m,c){if(m.held!==c)release(m,m.held);m.held=c}
function sourceRect(m){
  if(m.source.type==='video'&&!playing&&!startWanted&&(magnify||zoom>1)&&
     !m.el.seeking&&m.el.readyState>=2&&Math.abs(m.el.currentTime*fps-timeFor(m,frame))<.5){
    return [m.el,0,0,m.el.videoWidth,m.el.videoHeight]
  }
  const im=m.source.type==='image'?m.el:m.held?.canvas;
  if(!im)return null;
  return [im,0,0,im.naturalWidth||im.width,im.naturalHeight||im.height]
}
function paint(){
  if(!drawn||player.length!==2)return;
  const src=player.map(sourceRect);
  if(src.some(v=>!v))return;
  inspection.overlay(src[solo===0?0:1]);
  if(magnify)for(let k=0;k<2;k++)src[k]=inspection.crop(src[k]);
  const w=cv.width,h=cv.height;
  const draw=(k,x,width)=>{
    const [im,l,t,sw,sh]=src[k],s=Math.min(width/sw,h/sh);
    const dw=sw*s*zoom,dh=sh*s*zoom;
    brush.drawImage(im,l,t,sw,sh,x+(width-dw)/2+pan[0]*width,(h-dh)/2+pan[1]*h,dw,dh);
  };
  const clip=(x,width,action)=>{brush.save();brush.beginPath();brush.rect(x,0,width,h);brush.clip();action();brush.restore()};
  brush.globalCompositeOperation='source-over';brush.globalAlpha=1;
  brush.fillStyle='#080b0c';brush.fillRect(0,0,w,h);
  if(mode==='region'){draw(solo===0?0:1,0,w);return}
  if(solo>=0){draw(solo,0,w);return}
  if(mode==='side'){
    clip(0,w*.5,()=>draw(0,0,w*.5));clip(w*.5,w*.5,()=>draw(1,w*.5,w*.5));
    brush.fillStyle='#667572';brush.fillRect(w/2-1,0,2,h);return;
  }
  if(mode==='wipe'){
    if(vertical){
      const d=Math.round(h*cut);
      for(let i=0;i<2;i++){
        brush.save();brush.beginPath();brush.rect(0,i?d:0,w,i?h-d:d);brush.clip();draw(i,0,w);brush.restore();
      }
      return
    }
    const d=Math.round(w*cut);
    clip(0,d,()=>draw(0,0,w));clip(d,w-d,()=>draw(1,0,w));return
  }
  draw(0,0,w);
  brush.save();
  if(mode==='blend')brush.globalAlpha=Number($('opacity').value)/100;
  else brush.globalCompositeOperation='difference';
  draw(1,0,w);brush.restore()
}
function resize(){
  const rect=stage.getBoundingClientRect(),ratio=Math.min(window.devicePixelRatio||1.0,2,2560/rect.width);
  const w=Math.round(rect.width*ratio),h=Math.round(rect.height*ratio);
  if(w<1||h<1)return;
  if(w!==cv.width||h!==cv.height){cv.width=w;cv.height=h;brush.imageSmoothingQuality='high';paint()}
}
new ResizeObserver(resize).observe(stage);
function position(k){
  frame=clamp(Math.round(k),lo,hi);
  range.value=frame;
  range.style.setProperty('--pos',Math.max(0,(frame-lo)/(hi-lo||1)*100)+'%');
  if(document.activeElement!==input||playing)input.value=frame;
  $('elapsed').textContent=videoCount()?timelineSeconds():'00:00.00';
  $('duration').textContent=videoCount()?' / '+stamp(hi-(adjacent()?0:lo)+1,fps):'';
  range.setAttribute('aria-valuetext','第 '+frame+' 帧');
  all('#events button').forEach(b=>b.classList.toggle('current',Number(b.dataset.f)===frame));
}
function tracks(){
  const ticks=$('ticks');
  ticks.replaceChildren();
  for(const n of notes){
    if(n.a!==A.value||n.b!==B.value||n.bias!==bias||n.fps!==fps||hi===lo||n.frame<lo||n.frame>hi)continue;
    const b=create('b','marked');
    b.style.left=((n.frame-lo)/(hi-lo)*100)+'%';ticks.append(b)
  }
}
function interval(){
  const count=videoCount();
  const times=player.filter(m=>m.source.type==='video').map(m=>[-offside(m),m.source.frames-1-offside(m)]);
  lo=times.length?Math.max(...times.map(x=>x[0])):0;
  hi=times.length?Math.min(...times.map(x=>x[1])):0;
  if(hi<lo)return false;
  for(const c of [input,range]){c.min=lo;c.max=hi;c.disabled=hi===lo}
  for(const c of [$('play'),$('prev'),$('next'),$('repeat'),$('rate')])c.disabled=hi===lo;
  const paired=samplePair(),audio=player.filter(m=>m.source.type==='video'&&!m.source.example);
  $('sound').disabled=!audio.length;$('audioTrack').closest('.settingline').hidden=audio.length!==2||adjacent();
  $('bias').value=bias;$('bias').closest('.settingline').hidden=count!==2||adjacent();
  $('adjust').hidden=!count||paired;
  if(!count||paired){$('sync').hidden=true;$('adjust').setAttribute('aria-expanded','false')}
  $('range').textContent=paired?'6 秒 · 24 fps · 无声':adjacent()?((hi+1)+' 帧 · '+fps+' fps'):count?(lo+'–'+hi+' 帧 · '+fps+' fps'):'静态图片 · 等比显示';
  $('fpsRow').hidden=!count;
  $('sync').querySelector('p').textContent=adjacent()?'按视频实际帧率定位。A 为前一帧，B 为当前帧。':count===2?'正值让 B 读取更晚的画面。时间轴自动裁到双方重叠的时段。':'图片保持静止，视频按时间轴播放。选择视频的实际帧率来逐帧查看。';
  tracks();return true
}
function loadImage(url){
  const img=new Image();
  return new Promise((resolve,reject)=>{
    img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('无法打开图片，请确认文件可用。'));img.src=url;
  })
}
function listen(v,what,ms=13000){
  return new Promise((resolve,reject)=>{
    let timer;
    function finish(err){
      clearTimeout(timer);v.removeEventListener(what,on);v.removeEventListener('error',failed);
      if(err)reject(err);else resolve()
    }
    const on=()=>finish(),failed=()=>finish(new Error('视频无法读取。请先解压整个文件夹，或换用浏览器支持的 MP4 / WebM。'));
    if(v.error)return failed();
    v.addEventListener(what,on,{once:true});v.addEventListener('error',failed,{once:true});
    timer=setTimeout(()=>finish(new Error('读入视频超时。请重新选择素材，或确认文件已完整下载。')),ms)
  })
}
function make(source,n){
  const m={source,n,pool:[],queue:new Map(),held:null,el:null,task:0,latest:-Infinity};
  if(source.type==='video'){
    const v=document.createElement('video');v.playsInline=true;v.preload='auto';v.muted=true;
    v.disablePictureInPicture=true;v.setAttribute('aria-hidden','true');
    $('feeds').append(v);m.el=v;
  }
  return m;
}
async function loadMedia(m){
  const s=m.source;
  if(s.type==='image'){m.el=s.canvas||await loadImage(s.file);return}
  const v=m.el;v.src=s.file;
  if(v.readyState<2)await listen(v,'loadeddata');
  if(!finite(v.duration)||!v.videoWidth)throw Error('当前视频没有可用画面或时长。');
  s.frames=countFrames(v,fps);
}
function destroy(){
  for(const m of decoders()){
    const v=m.el;v.pause();v.removeAttribute('src');v.load();v.remove()
  }
  player=[];ready=false;drawn=false;inspection.clear();
}
function syncSound(){
  const selected=adjacent()?1:$('audioTrack').value==='A'?0:1;
  const active=player[selected]?.source.type==='video'&&!player[selected]?.source.example?selected:1-selected;
  for(const m of decoders())m.el.muted=muted||m.source.example||m.n!==active;
  $('sound').innerHTML=svg(muted||$('sound').disabled?'mute':'sound');
  $('sound').setAttribute('aria-pressed',String(!muted&&!$('sound').disabled));
}
function stop(){
  const was=playing||startWanted;
  playing=startWanted=false;runner++;
  for(const m of decoders()){
    m.el.pause();
    if(m.task){
      if(m.el.cancelVideoFrameCallback)m.el.cancelVideoFrameCallback(m.task);
      else cancelAnimationFrame(m.task);
      m.task=0
    }
    m.queue.forEach(c=>release(m,c));m.queue.clear()
  }
  setTransport(false);
  if(was)inspection.pause();
  return was
}
async function moveVideo(m,i){
  const v=m.el;
  const t=clamp((timeFor(m,i)+.05)/fps,0,Math.max(0,v.duration-.001));
  if(Math.abs(v.currentTime-t)>.00025||v.seeking){
    v.currentTime=t;
    if(v.seeking)await listen(v,'seeked')
  }
  if(v.readyState<2)await listen(v,'loadeddata');
}
async function seekTo(k){
  if(!ready)return false;
  $('trouble').hidden=true;
  stop();
  const ticket=++seekID;
  const i=clamp(Math.round(k),lo,hi);
  position(i);
  const videos=decoders();
  try{
    await Promise.all(videos.map(m=>moveVideo(m,i)));
    if(ticket!==seekID||!ready)return false;
    for(const m of videos)changeHeld(m,grab(m));
    drawn=true;paint();inspection.read();showWait(false);return true
  }catch(err){if(ticket===seekID)fault(err.message);return false}
}
function requestSeek(i){
  if(!ready)return;
  if(frame!==i||playing)void seekTo(i)
}
function step(n){if(!ready)return;void seekTo(lo+((frame+n-lo)%(hi-lo+1)+(hi-lo+1))%(hi-lo+1))}
function syncPlayback(ticket){
  const movies=decoders();
  const head=movies[0];
  for(const m of movies)m.latest=-Infinity;
  let last=frame,stall=performance.now(),advancing=false;
  const alive=()=>ticket===runner&&playing;
  async function end(){
    if(!alive()||advancing)return;
    advancing=true;const again=loop;stop();
    if(again)await begin(lo);else await seekTo(hi);
  }
  // Render on the same time grid. Hold the last presentation frame for a
  // slower clip when two sources have different native rates.
  function accept(){
    if(!alive())return;
    const pts=Math.min(...movies.map(m=>m.latest));
    const ix=Math.min(hi,Math.floor(pts+.025));
    if(ix<=last)return;
    const picks=movies.map(m=>[...m.queue.keys()].reverse().find(t=>t<=ix+.05));
    if(picks.some((t,k)=>t===undefined&&!movies[k].held))return;
    // Avoid labelling an old frame as the previous frame after a dropped decoder callback.
    if(adjacent()&&(picks.some(t=>t===undefined||t<ix-.95)||Math.abs(picks[0]-picks[1])>.4))return;
    movies.forEach((m,k)=>{
      const stamp=picks[k];
      if(stamp===undefined)return;
      changeHeld(m,m.queue.get(stamp));m.queue.delete(stamp);
      for(const [id,c] of m.queue)if(id<=stamp){release(m,c);m.queue.delete(id)}
    });
    stall=performance.now();last=ix;
    position(ix);paint();inspection.read()
  }
  function receive(m,seconds){
    if(!alive())return;
    const t=seconds*fps-offside(m);
    if(m.el.readyState>=2&&!m.el.seeking&&t>m.latest){
      m.latest=t;
      m.queue.set(t,grab(m));
      if(m.queue.size>5){const j=m.queue.keys().next().value;release(m,m.queue.get(j));m.queue.delete(j)}
      accept()
    }
    if(alive())watch(m)
  }
  function watch(m){
    const v=m.el;
    m.task=v.requestVideoFrameCallback?v.requestVideoFrameCallback((t,meta)=>receive(m,meta.mediaTime)):
      raf(()=>receive(m,Math.floor(v.currentTime*fps)/fps))
  }
  function supervise(){
    if(!alive())return;
    let now=head.el.currentTime-offside(head)/fps;
    if(movies.some(m=>m.el.ended)||now>=(hi+1)/fps-.001)return void end();
    for(const m of movies.slice(1)){
      const diff=m.el.currentTime-offside(m)/fps-now;
      if(Math.abs(diff)>.065&&!m.el.seeking&&m.el.readyState>=2){
        m.el.currentTime=clamp(now+offside(m)/fps,0,m.el.duration-.001);
        m.queue.forEach(c=>release(m,c));m.queue.clear();m.latest=-Infinity;
      }else{
        const factor=Math.abs(diff)>.009?clamp(1-.95*diff,.955,1.045):1;
        if(Math.abs(m.el.playbackRate-speed*factor)>.006)m.el.playbackRate=speed*factor
      }
    }
    if(performance.now()-stall>Math.max(650,220/speed)&&head.el.readyState>=2){
      const next=clamp(Math.floor(now*fps),lo,hi);
      if(next>last){
        stall=performance.now();stop();void begin(next);return
      }
    }
    raf(supervise)
  }
  for(const m of movies)watch(m);
  raf(supervise);
}
async function begin(at){
  if(!ready||hi<=lo)return;
  const future=seekTo(at);startWanted=true;setTransport(true);
  if(!(await future)||!startWanted)return;
  startWanted=false;playing=true;setTransport(true);
  const ticket=++runner;
  syncSound();
  try{
    const videos=decoders();
    for(const m of videos)m.el.playbackRate=speed;
    inspection.play();
    syncPlayback(ticket);
    await Promise.all(videos.map(m=>m.el.play()));
  }catch(err){
    if(ticket===runner){stop();notifyUser('无法播放，请检查解码支持，或先静音再播放。')}
  }
}
function toggle(){if(playing||startWanted){stop();void seekTo(frame)}else void begin(frame===hi?lo:frame)}


function analysis(){
  $('viewBadge').hidden=mode!=='diff'||solo>=0;
  $('viewBadge').textContent='显示差异 × 3';
  $('direction').hidden=!ready||mode!=='wipe'||solo>=0;
  $('regionView').innerHTML=svg(magnify?'small':'mid')+'<span>'+(magnify?'看全景':'看选区')+'</span>';
  $('regionView').setAttribute('aria-pressed',String(magnify));
  $('expandArea').innerHTML=svg(magnify?'small':'full')+(magnify?'看全景':'放大对照');
  $('region').hidden=!ready||mode!=='region';
}
function orient(flag){
  vertical=flag;stage.classList.toggle('vertical',vertical);
  $('divider').setAttribute('aria-orientation',vertical?'vertical':'horizontal');
  $('divider').setAttribute('aria-label',vertical?'上下分界线':'左右分界线');
  $('direction').innerHTML=svg('rotate')+(vertical?'改为左右滑动':'改为上下滑动');
  setCut(cut)
}
$('direction').onclick=()=>orient(!vertical);
function options(a,b){
  items.forEach((el,i)=>{
    el.replaceChildren();
    if(a&&b){
      for(const s of Object.values(sources))el.add(new Option(s.title,s.id));
      el.value=i?b:a
    }else el.add(new Option(pendingFiles[i]?.name||'点击选择素材',''));
    el.add(new Option('打开其他文件…','+'))
  })
}
function state(open){
  $('main').classList.toggle('blank',!open);
  $('clear').hidden=!open;$('howto').hidden=open;
  for(const el of all('.bar button,.controls button,#rate,#time,#frame,#swap,#notesOpen'))el.disabled=!open;
  $('monitor').hidden=$('scopeTools').hidden=!open;
  $('matches').hidden=$('trend').hidden=true;
  $('inspectTitle').textContent=open?'选区细节':'怎样检测';
  $('empty').hidden=open;
  $('direction').hidden=$('region').hidden=true;
  $('slotB').hidden=false;
  if(open)return;
  $('title').textContent='检测素材';$('sample').setAttribute('aria-pressed','false');
  $('range').textContent='等候打开素材';$('adjust').hidden=$('sync').hidden=true;
  $('events').replaceChildren();$('ticks').replaceChildren();
  $('elapsed').textContent='00:00.00';$('duration').textContent='';
  input.value=range.value=0;range.style.setProperty('--pos','0%');
  $('swap').hidden=true;$('slotA').querySelector('b').textContent='A';
  oneTip('只在本机读取。清空或关闭页面即可释放素材。');
  emptyFields()
}
function describe(){
  const demo=samplePair(),one=adjacent();
  $('title').textContent=one?'单片检测':'双片对照';
  $('sample').setAttribute('aria-pressed',String(demo));
  $('slotA').querySelector('b').textContent=one?'▶':'A';
  $('slotB').hidden=$('swap').hidden=one;
  $('monitor').hidden=$('scopeTools').hidden=false;
  $('trend').hidden=!videoCount()||hi<=lo;
  $('matches').hidden=false;
  $('hint').hidden=false;
  $('hint').textContent=one?'A 是前一帧，B 是当前帧。移动选框可对照附近的路面或墙面。':
    bias?'B 偏移 '+bias+' 帧。用“同步”调整。':'按相同画幅比例取样。两份素材构图不同时，先核对选区。';
  player.forEach((m,i)=>{
    const label=i?'B':'A',s=m.source;
    $('solo'+label).querySelector('span').textContent=one?(i?'当前帧':'前一帧'):s.title;
    $('slot'+label).title=s.title;
  });
  $('meanLabelA').textContent=one?'前一帧':'A 均值';
  $('meanLabelB').textContent=one?'当前帧':'B 均值';
  $('meanDiffLabel').textContent=one?'亮度变化':'B − A';
  updateTip();analysis()
}
function showSync(open){
  $('sync').hidden=!open;
  $('adjust').setAttribute('aria-expanded',String(open))
}
async function configure(a,b,at,opt={}){
  if(!sources[a]||!sources[b])return;
  cancelExample();
  const priorArea=opt.keep?inspection.save():null;
  stop();++seekID;const id=++serial;
  destroy();state(true);showWait(true);$('trouble').hidden=true;
  options(a,b);
  const pair=[sources[a],sources[b]],paired=pair.every(s=>s.example);
  if(paired)$('fps').value='24';
  fps=Number($('fps').value);
  bias=paired||pair.some(s=>s.type==='image')?0:(opt.offset||0);
  const one=a===b&&pair[0].type==='video';
  const previous=priorArea;
  if(!opt.keep){
    magnify=false;resetView();cut=.5;orient(false);speed=1;$('rate').value='1';
    $('opacity').value=50;setMode(one?'region':'wipe');showSync(false);
  }
  player=[make(pair[0],0),make(pair[1],1)];
  try{
    await Promise.all(player.map(loadMedia));
    if(id!==serial)return;
    if(!interval()){
      bias=0;
      if(!interval())throw Error('没有可比较的共同时间。');
      notifyUser('所设偏移超出范围，已对齐片头。')
    }
    ready=true;syncSound();describe();inspection.setup(opt.area||previous);
    if(!opt.keep&&videoCount()&&!paired)showSync(true);
    await seekTo(clamp(at??lo,lo,hi));
    if(id===serial){input.value=frame;inspection.initial()}
  }catch(err){
    if(id!==serial)return;
    if(pair.some(s=>s.example)){
      stop();destroy();state(false);showWait(false);
      notifyUser('未读到演示片段，可直接打开自己的素材。')
    }else fault(err.message)
  }
}
let sampleJob=null;
function cancelExample(){
  if(!sampleJob)return;
  const old=sampleJob;sampleJob=null;old.abort();
  $('sampleProgress').hidden=true;$('sample').disabled=false
}
$('sampleStop').onclick=cancelExample;
// The hosted sample has one fixed, anonymous GET. Its Blob is shared by both
// preview decoders and the scanner. No user-supplied path can reach this request.
async function downloadExample(signal){
  const response=await fetch(sampleURL,{method:'GET',mode:'same-origin',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal});
  if(!response.ok)throw Error('HTTP '+response.status);
  const size=5031031,bytes=new Uint8Array(size);
  const update=n=>{
    if(signal.aborted)return;
    $('sampleMeter').value=n/size;
    $('samplePercent').textContent=Math.floor(n*100/size)+'%'
  };
  let count=0;
  if(response.body?.getReader){
    const stream=response.body.getReader();
    while(true){
      const chunk=await stream.read();
      if(chunk.done)break;
      if(count+chunk.value.byteLength>size)throw Error('Size');
      bytes.set(chunk.value,count);count+=chunk.value.byteLength;update(count)
    }
  }else{
    const raw=await response.arrayBuffer();bytes.set(new Uint8Array(raw));count=raw.byteLength;update(count)
  }
  if(signal.aborted||count!==size)throw Error('Incomplete');
  const sha=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(sha),v=>v.toString(16).padStart(2,'0')).join('')!=='7ae39b6a5b418a888290b789095827e333347d2c66e2ce7a8c4d5d44a7837af9')throw Error('Digest');
  return new Blob([bytes],{type:'video/mp4'})
}
async function showSample(){
  if(loading||sampleJob)return;
  if(playing||startWanted)toggle();
  const hosted=location.protocol==='https:'&&location.host==='enginvactin-dotcom.github.io'&&
    new URL(sampleURL,location.href).pathname==='/afterrain-workbench/example/reflection.mp4';
  if(hosted&&!sources.preview?.local){
    const job=sampleJob=new AbortController();
    $('sampleMeter').value=0;$('samplePercent').textContent='0%';
    $('sampleProgress').hidden=false;$('sample').disabled=true;
    const timer=setTimeout(()=>job.abort(),120000);
    try{
      const data=await downloadExample(job.signal);
      if(sampleJob!==job||job.signal.aborted)return;
      registerExample();sources.preview={...sources.preview,file:URL.createObjectURL(data),local:true}
    }catch{
      if(sampleJob===job)notifyUser('示例未加载完成，可重试“跳变示例”或选择本地素材。');
      return
    }finally{
      clearTimeout(timer);if(sampleJob===job)cancelExample()
    }
  }
  registerExample();pendingFiles=[null,null];muted=true;
  void configure('preview','preview',51)
}
$('sample').onclick=showSample;
window.addEventListener('pagehide',cancelExample);
function applyBias(n){
  if(!ready||videoCount()!==2||adjacent())return;
  const target=Math.round(Number(n)),save=[lo,hi,bias];
  if(!Number.isSafeInteger(target)){$('bias').value=bias;return}
  bias=target;
  if(!interval()){
    [lo,hi,bias]=save;$('bias').value=bias;
    notifyUser('这个偏移没有重叠画面，请选更小的帧数。');return
  }
  const state=inspection.save();describe();inspection.setup(state);void seekTo(frame)
}
items.forEach((el,i)=>el.onchange=()=>{
  if(el.value==='+'){
    el.value=player[i]?.source.id||'';
    if(!isOpen())$('drop'+(i?'B':'A')).click();
    else pick([],i);
    return
  }
  if(!player.length)return;
  if(adjacent()&&i===0&&sources[el.value]?.type==='video')void configure(el.value,el.value,frame);
  else void configure(A.value,B.value,frame)
});
$('swap').onclick=()=>{
  if(!ready||adjacent())return;
  const current=frame+bias;
  $('audioTrack').value=$('audioTrack').value==='A'?'B':'A';
  void configure(B.value,A.value,current,{keep:true,offset:-bias});
};
$('biasUp').onclick=()=>applyBias(bias+1);
$('biasDown').onclick=()=>applyBias(bias-1);
$('bias').onchange=()=>applyBias($('bias').value);
$('resetBias').onclick=()=>applyBias(0);
$('fps').onchange=()=>{
  const ratio=Number($('fps').value)/fps;
  void configure(A.value,B.value,Math.round(frame*ratio),{keep:true,offset:Math.round(bias*ratio)})
};
$('audioTrack').onchange=syncSound;
$('adjust').onclick=()=>{
  $('sync').hidden=!$('sync').hidden;
  $('adjust').setAttribute('aria-expanded',String(!$('sync').hidden))
};
$('regionView').onclick=$('expandArea').onclick=()=>focusArea(!magnify);
$('lensA').onclick=()=>focusArea(true,0);
$('lensB').onclick=()=>focusArea(true,1);
$('fit').onclick=()=>{resetView();setCut(.5)};
$('zoomIn').onclick=()=>scaleView(zoom*1.5);
$('zoomOut').onclick=()=>scaleView(zoom/1.5);
$('opacity').oninput=paint;
$('play').onclick=toggle;
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('repeat').onclick=()=>{loop=!loop;$('repeat').setAttribute('aria-pressed',String(loop))};
$('sound').onclick=()=>{muted=!muted;syncSound()};
$('rate').onchange=()=>{speed=Number($('rate').value);if(playing)player.forEach(m=>{if(m.source.type==='video')m.el.playbackRate=speed})};
all('.modes button').forEach(b=>b.onclick=()=>{setMode(b.dataset.mode);analysis()});
['soloA','soloB'].forEach((id,k)=>$(id).onclick=()=>{setMode(mode,solo===k?-1:k);analysis()});
range.oninput=()=>requestSeek(+range.value);
input.onchange=()=>{const n=input.value===''?frame:clamp(Math.round(+input.value),lo,hi);input.value=n;void seekTo(n)};
input.onfocus=()=>{if(playing)toggle();input.select()};
input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
$('rail').addEventListener('pointerdown',e=>{
  if(e.target===range||!ready||lo===hi)return;
  const r=range.getBoundingClientRect();requestSeek(lo+clamp((e.clientX-r.left)/r.width,0,1)*(hi-lo))
});
function dragTo(e){
  if(!drag||drag.pointer!==e.pointerId)return;
  const r=stage.getBoundingClientRect();
  if(drag.type==='wipe')setCut(vertical?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width);
  else{
    pan=[drag.x+(e.clientX-drag.cx)/r.width*(mode==='side'&&solo<0?2:1),drag.y+(e.clientY-drag.cy)/r.height];
    restrict();paint()
  }
}
stage.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary||e.target.closest('button,label,input')||!ready)return;
  if(mode==='region')return;
  const wipe=mode==='wipe'&&solo<0&&(zoom===1||e.target.closest('#divider'));
  if(!wipe&&zoom<=1)return;
  e.preventDefault();stage.setPointerCapture(e.pointerId);
  drag={pointer:e.pointerId,type:wipe?'wipe':'pan',x:pan[0],y:pan[1],cx:e.clientX,cy:e.clientY};
  dragTo(e)
});
stage.addEventListener('pointermove',dragTo);
stage.addEventListener('lostpointercapture',()=>drag=null);
stage.addEventListener('wheel',e=>{if(!ready||(!e.ctrlKey&&!e.altKey))return;e.preventDefault();scaleView(zoom*(e.deltaY<0?1.2:1/1.2),e)},{passive:false});
$('divider').onkeydown=e=>{
  const opts={ArrowRight:cut+.025,ArrowLeft:cut-.025,ArrowDown:cut+.025,ArrowUp:cut-.025,Home:0,End:1};
  if(Object.hasOwn(opts,e.key)){e.preventDefault();e.stopPropagation();setCut(opts[e.key])}
};
stage.ondblclick=e=>{if(!ready||e.target.closest('button,input,label'))return;if(magnify)focusArea(false);else{resetView();setCut(.5)}};
function isFull(){return document.fullscreenElement||$('deck').classList.contains('expanded')}
function updateFull(){$('full').innerHTML=svg(isFull()?'small':'full');$('full').setAttribute('aria-label',isFull()?'退出全屏':'全屏');resize()}
$('full').onclick=async()=>{
  const d=$('deck');
  if(document.fullscreenElement)await document.exitFullscreen();
  else if(d.classList.contains('expanded'))d.classList.remove('expanded');
  else{try{await d.requestFullscreen()}catch{d.classList.add('expanded')}}
  updateFull()
};
document.addEventListener('fullscreenchange',updateFull);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)toggle()});

function imported(file){
  const image=file.type.startsWith('image/')||/\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(file.name);
  const video=file.type.startsWith('video/')||/\.(mp4|m4v|webm|ogg|mov)$/i.test(file.name);
  if(!image&&!video)throw Error('请选择浏览器支持的图片或视频。');
  if(/\.svgz?$/i.test(file.name)||file.type==='image/svg+xml')throw Error('请选择 PNG、JPEG、AVIF 或 WebP 图片。');
  return {id:'user'+(++localCount),local:true,title:file.name,type:image?'image':'video',file:URL.createObjectURL(file),frames:1}
}
let importID=0,replaceSide=-1;
const looksVideo=f=>f&&(f.type.startsWith('video/')||/\.(webm|mp4|m4v|mov|ogg)$/i.test(f.name));
function isSinglePick(files){
  const picks=files.filter(Boolean);
  return replaceSide<0&&picks.length===1&&looksVideo(picks[0])
}
function selectedSide(i){
  return replaceSide>=0&&replaceSide!==i?sources[items[i].value]:null
}
function displayPicks(){
  const one=isSinglePick(pendingFiles);
  all('.pick span').forEach((s,i)=>{s.textContent=pendingFiles[i]?.name||selectedSide(i)?.title||(one?'可选 · 第二份素材':'尚未选择')});
  $('useFiles').textContent=one?'检查前后帧':'开始对比';
  $('useFiles').disabled=loading||!pendingFiles.some(Boolean)||(!one&&items.some((el,i)=>!pendingFiles[i]&&!selectedSide(i)));
}
function emptyFields(){
  if(isOpen())return;
  $('oneFile').hidden=!isSinglePick(pendingFiles);
  all('.drop-slot').forEach((label,i)=>{
    label.classList.toggle('selected',!!pendingFiles[i]);
    label.querySelector('strong').textContent=pendingFiles[i]?.name||(i?'选择右侧素材':'选择左侧素材');
    label.querySelector('small').textContent=pendingFiles[i]?'点击更换':'点击或拖入';
  });
  options()
}
async function commitFiles(files){
  if(loading)return;
  cancelExample();
  const news=[],ticket=++importID,dialog=$('importDialog');
  const modal=dialog.open;
  loading=true;displayPicks();
  $('pickStatus').textContent='正在检查文件能否解码…';
  if(!modal)showWait(true);
  try{
    const one=isSinglePick(files);
    const pair=files.map((file,i)=>{
      if(!file)return selectedSide(i);
      const importedFile=imported(file);
      news.push(importedFile);return importedFile
    });
    if(one)pair.fill(news[0]);
    if(pair.some(s=>!s))throw Error('请选择一段视频或两份素材。');
    for(const s of news){
      if(s.type==='image')await loadImage(s.file);
      else{
        const v=document.createElement('video');v.preload='auto';v.playsInline=true;v.muted=true;v.src=s.file;
        try{
          if(v.readyState<2)await listen(v,'loadeddata');
          if(!finite(v.duration)||!v.videoWidth)throw Error('此文件没有可播放的视频画面。')
        }finally{v.removeAttribute('src');v.load()}
      }
      if(ticket!==importID||modal&&!dialog.open)return
    }
    for(const s of news)sources[s.id]=s;
    if(modal)dialog.close();
    if(files.every(Boolean)||samplePair()||one)$('fps').value='24';
    pendingFiles=[null,null];$('audioTrack').value='B';
    replaceSide=-1;
    await configure(pair[0].id,pair[1].id,one?1:0)
  }catch(err){
    if(ticket!==importID)return;
    if(modal)$('pickStatus').textContent=err.message;
    else{showWait(false);notifyUser(err.message)}
  }finally{
    for(const s of news)if(!sources[s.id])URL.revokeObjectURL(s.file);
    if(ticket===importID){loading=false;displayPicks()}
  }
}
function pick(files=[],focus=-1){
  if(loading||oneDialog()||isFull())return;
  cancelExample();
  if(playing)toggle();
  replaceSide=adjacent()&&focus===0?-1:focus;
  if(isOpen()||files.some(Boolean))pendingFiles=[files[0]||null,files[1]||null];
  $('picks').replaceChildren();
  ['A','B'].forEach((side,i)=>{
    const l=create('label','pick'),input=create('input');input.type='file';
    input.accept='image/jpeg,image/png,image/webp,image/avif,image/bmp,video/*';
    input.setAttribute('aria-label','选择文件 '+side);
    input.onchange=()=>{if(input.files[0])pendingFiles[i]=input.files[0];displayPicks()};
    l.ondragover=e=>{e.preventDefault();e.stopPropagation();l.classList.add('hover')};
    l.ondragleave=()=>l.classList.remove('hover');
    l.ondrop=e=>{e.preventDefault();e.stopPropagation();l.classList.remove('hover');const f=e.dataTransfer.files;if(f.length>=2)pendingFiles=[f[0],f[1]];else if(f[0])pendingFiles[i]=f[0];displayPicks()};
    l.classList.toggle('want',focus===i);
    l.append(create('b','',side),create('span'),create('strong','','选择文件'),input);$('picks').append(l)
  });
  $('pickStatus').textContent='视频默认按 24 fps 定位，可在同步里校准。文件不会上传。';
  displayPicks();$('importDialog').showModal()
}
$('upload').onclick=()=>pick();
$('oneFile').onclick=()=>void commitFiles(pendingFiles.slice());
$('multiPick').onchange=e=>{
  const files=Array.from(e.target.files);e.target.value='';
  if(!files.length)return;
  replaceSide=-1;pendingFiles=[files[0],files[1]||null];displayPicks()
};
$('readSample').onchange=async e=>{
  const file=e.target.files[0],id=serial;e.target.value='';
  if(!file||loading)return;
  try{
    if(file.size===5031031&&globalThis.crypto?.subtle){
      const raw=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      const hex=Array.from(new Uint8Array(raw),b=>b.toString(16).padStart(2,'0')).join('');
      if(serial!==id)return;
      if(hex==='7ae39b6a5b418a888290b789095827e333347d2c66e2ce7a8c4d5d44a7837af9'){
        registerExample();
        sources.preview={...sources.preview,file:URL.createObjectURL(file),local:true};
        showSample();return
      }
    }
    if(serial===id){replaceSide=-1;void commitFiles([file,null])}
  }catch{notifyUser('读取失败，请用“打开文件”导入视频。')}
};
$('useFiles').onclick=()=>void commitFiles(pendingFiles.slice());
$('importDialog').addEventListener('close',()=>{
  if(!pendingFiles.some(Boolean))return;
  ++importID;loading=false;replaceSide=-1;
  if(isOpen())pendingFiles=[null,null];else emptyFields()
});
function initial(files){
  if(loading)return;
  cancelExample();
  replaceSide=-1;
  for(let i=0;i<2;i++)if(files[i])pendingFiles[i]=files[i];
  emptyFields();
  if(pendingFiles.every(Boolean))void commitFiles(pendingFiles.slice())
}
for(const [i,id] of ['dropA','dropB'].entries()){
  const input=$(id);
  input.onchange=()=>{
    if(input.files[0])initial(i?[null,input.files[0]]:[input.files[0],null]);
    input.value=''
  }
}
document.addEventListener('dragover',e=>{
  if(!e.dataTransfer?.types.includes('Files'))return;
  e.preventDefault();if(oneDialog()||isFull())return;
  if(isOpen())$('drop').hidden=false;
  else for(const el of all('.drop-slot'))el.classList.toggle('hover',el.contains(e.target))
});
function dragEnd(){$('drop').hidden=true;for(const el of all('.drop-slot'))el.classList.remove('hover')}
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)dragEnd()});
document.addEventListener('drop',e=>{
  e.preventDefault();dragEnd();
  if(oneDialog()||isFull()||!e.dataTransfer.files.length||loading)return;
  const f=[...e.dataTransfer.files].slice(0,2),r=stage.getBoundingClientRect();
  if(f.length===1){
    const slot=e.target.closest('.drop-slot,#slotA,#slotB');
    const useB=slot?(slot.id==='slotB'||!!slot.querySelector('#dropB')):
      !isOpen()&&pendingFiles.filter(Boolean).length===1?!!pendingFiles[0]:
      (isOpen()&&vertical&&mode==='wipe'?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width)>(isOpen()&&mode==='wipe'?cut:.5);
    if(useB)f.unshift(null);else f.push(null)
  }
  const slot=e.target.closest('#slotA,#slotB');
  if(isOpen()&&slot&&f.filter(Boolean).length===1)pick(f,slot.id==='slotA'?0:1);
  else if(f.filter(Boolean).length===1&&looksVideo(f.find(Boolean))&&(isOpen()||!pendingFiles.some(Boolean))){
    replaceSide=-1;void commitFiles(f)
  }else if(isOpen())pick(f);else initial(f)
});
function clearAll(){
  if(notes.length&&!confirm('清空后会移除素材和全部标记。未导出的标记会丢失。确定清空吗？'))return;
  cancelExample();importID++;serial++;seekID++;loading=false;stop();destroy();
  notes.length=0;listNotes();pendingFiles=[null,null];
  for(const [key,s] of Object.entries(sources)){if(isLocal(s))URL.revokeObjectURL(s.file);delete sources[key]}
  bias=0;frame=lo=hi=0;fps=24;muted=loop=true;speed=1;drag=null;magnify=false;replaceSide=-1;
  $('rate').value='1';$('fps').value='24';$('repeat').setAttribute('aria-pressed','true');
  $('trouble').hidden=true;showWait(false);$('comment').value='';
  for(const el of all('#soloA span,#soloB span'))el.textContent='';
  for(const id of ['slotA','slotB'])$(id).title='';
  $('picks').replaceChildren();$('noteNow').textContent='';
  cv.width=cv.width;resetView();setMode('wipe');orient(false);state(false);syncSound()
}
$('clear').onclick=clearAll;
function oneDialog(){return document.querySelector('dialog[open]')}
function currentLabel(){return adjacent()?sources[A.value].title:sources[A.value].title+'  /  '+sources[B.value].title}
function listNotes(){
  $('export').disabled=notes.length===0;
  $('noteCount').hidden=!notes.length;$('noteCount').textContent=String(notes.length);
  const box=$('noteList');box.replaceChildren();
  notes.forEach((v,i)=>{
    const item=create('div','note'),line=create('div','sidehead');
    const link=create('button','','F '+num(v.frame)+'　'+v.title),del=create('button','','移除');
    link.onclick=async()=>{
      $('notes').close();
      $('fps').value=String(v.fps);
      await configure(v.a,v.b,v.frame,{offset:v.bias,area:v.area});
      magnify=v.detail;setMode(v.mode,v.solo);
      orient(v.vertical);pan=v.pan.slice();scaleView(v.zoom);setCut(v.cut);$('opacity').value=v.mix;setMode(v.mode,v.solo);analysis();
      $('deck').scrollIntoView({block:'nearest'})
    };
    del.onclick=()=>{notes.splice(i,1);listNotes();tracks()};
    line.append(link,del);item.append(line,create('p','',v.text));box.append(item)
  })
}
function openNotes(){
  if(!ready)return;
  if(playing)toggle();
  $('noteNow').textContent='第 '+frame+' 帧　·　'+currentLabel();
  listNotes();$('notes').showModal();$('comment').focus()
}
$('addMark').onclick=openNotes;$('notesOpen').onclick=openNotes;
$('noteForm').onsubmit=e=>{
  e.preventDefault();
  const text=$('comment').value.trim()||'待复查';
  notes.push({a:A.value,b:B.value,frame,bias,fps,cut,vertical,mode,solo,zoom,pan:pan.slice(),mix:+$('opacity').value,
              area:inspection.save(),detail:magnify,readout:inspection.status(),one:adjacent(),
              title:currentLabel(),text,seconds:timelineSeconds(),frameA:timeFor(player[0],frame),frameB:timeFor(player[1],frame)});
  $('comment').value='';listNotes();tracks();$('notes').close();notifyUser('已标记第 '+frame+' 帧')
};
$('export').onclick=()=>{
  const lines=['# 对比审片记录','',new Date().toLocaleString('zh-CN')+'　·　'+notes.length+' 条标记',''];
  const safe=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/([\\*_#+\[\]\x60!])/g,'\\$1');
  for(const [j,n] of notes.entries()){
    const title=n.solo===0?'单看 A':n.solo===1?'单看 B':'对比';
    lines.push('## '+(j+1)+'　'+title+'　·　第 '+n.frame+' 帧','',
     '- A　'+safe(sources[n.a].title)+(sources[n.a].type==='image'?'，静帧':'，时间轴第 '+n.frameA+' 帧'),
     '- B　'+safe(sources[n.b].title)+(sources[n.b].type==='image'?'，静帧':'，时间轴第 '+n.frameB+' 帧'),
     '- 时间轴　'+n.seconds+'　'+n.fps+' fps　'+(n.one?'前后帧':'B 偏移 '+n.bias+' 帧'),
     '- 选区比例（左、上、右、下）　'+n.area.map(x=>(x*100).toFixed(3)+'%').join(' / '),
     '- 区域读数　'+n.readout,
     '- 查看方式　'+({region:'框选',wipe:'滑动',side:'并排',blend:'叠加',diff:'差异'})[n.mode]+(n.detail?'选区':'全景')+'，放大 '+n.zoom+' 倍'+(n.mode==='wipe'?'，'+(n.vertical?'上下':'左右')+'分界 '+Math.round(n.cut*100)+'%':''),
     '',safe(n.text).split('\n').map(v=>'> '+v).join('\n'),'')
  }
  saveFile(new Blob(['\ufeff',lines.join('\r\n')],{type:'text/markdown;charset=utf-8'}),'对比审片记录.md')
};
for(const [k,what] of [['Space','播放与暂停'],['← / →','上一帧 / 下一帧'],['Shift + ← / →','后退 / 前进 12 帧'],['1 / 2 / 3','单看 A、单看 B、恢复滑动'],['R / Z','框选区域 / 放大对照'],['X / B','互换素材 / 标记当前帧'],['M / L / F','声音 / 循环 / 全屏'],['Ctrl + 滚轮','以光标为中心缩放，双击画面复位']]){
  let r=create('div');r.append(create('span','',what),create('kbd','',k));$('keylist').append(r)
}
$('keys').onclick=()=>{if(playing)toggle();$('help').showModal()};
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||oneDialog()||e.isComposing||e.defaultPrevented)return;
  const key=e.key.toLowerCase();
  if(!ready&&key!=='?')return;
  if(e.target.matches('input:not([type=range]),textarea,select')&&!(e.target.tagName==='SELECT'&&key===' '))return;
  if(e.target.matches('input[type=range]')&&key.startsWith('arrow'))return;
  if(key==='r'){e.preventDefault();setMode('region');return}
  if(key==='z'){e.preventDefault();focusArea(!magnify);return}
  if(key===' '){e.preventDefault();toggle()}
  else if(key==='arrowright'||key==='arrowleft'){e.preventDefault();step((key==='arrowright'?1:-1)*(e.shiftKey?12:1))}
  else if(['1','2','3'].includes(key)){setMode('wipe',key==='3'?-1:Number(key)-1);analysis()}
  else if(key==='escape'&&magnify)focusArea(false)
  else if(key==='escape'&&$('deck').classList.contains('expanded'))$('full').click();
  else if(!e.repeat&&({b:'addMark',m:'sound',l:'repeat',x:'swap',f:'full','?':'keys'})[key])
    $(({b:'addMark',m:'sound',l:'repeat',x:'swap',f:'full','?':'keys'})[key]).click();
});
window.addEventListener('pagehide',e=>{
  stop();if(!e.persisted)for(const s of Object.values(sources))if(s.local)URL.revokeObjectURL(s.file)
});

// Procedural stills keep the comparison tool usable without the optional movie.
function pattern(mono){
  const g=ctx2(),v=g.canvas;v.width=1280;v.height=720;
  const palette=['#edece1','#f1ce62','#58c4c5','#87b988','#b78fbe','#d26b5d','#547bc1','#1c272d'];
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
  for(let j=0;j<palette.length;j++){
    const tone=Math.round(235-j*29);
    rect(j*160,0,160,720,mono?'rgb('+[tone,tone,tone]+')':palette[j])
  }
  rect(0,504,1280,216,'#20292f');
  for(let i=0;i<16;i++){
    const u=15+i*15;
    rect(i*80,504,80,92,'rgb('+[u,u,u]+')')
  }
  g.strokeStyle='rgba(255,255,255,.45)';g.lineWidth=1;
  for(let x=0;x<1280;x+=40)rect(x,0,1,504,'#ffffff29');
  for(let y=0;y<504;y+=40)rect(0,y,1280,1,'#ffffff29');
  g.beginPath();g.arc(640,280,198,0,Math.PI*2);g.fillStyle='#14232b';g.fill();
  g.strokeStyle='#fbfaf5';g.lineWidth=4;g.stroke();
  g.save();g.translate(640,280);
  for(let i=0;i<72;i++){
    rect(0,-186,1,i%3?11:22,'#f0ece0');
    g.rotate(Math.PI/36)
  }
  for(let j=0;j<6;j++){
    const period=2+j*2;
    for(let i=0;i<42;i+=period)rect(-134+j*46+i,-50,period/2,100,'#f6f5ee')
  }
  g.restore();g.fillStyle='#d8dedc';g.font='24px monospace';g.textAlign='center';
  g.fillText('16 : 9     /     1280 × 720',640,662);
  return v
}
$('example').onclick=()=>{
  if(loading)return;
  sources.mono={id:'mono',type:'image',canvas:pattern(true),title:'测试图 · 灰阶',frames:1};
  sources.bars={id:'bars',type:'image',canvas:pattern(false),title:'测试图 · 彩条',frames:1};
  pendingFiles=[null,null];void configure('mono','bars',0)
};
$('instructions').onclick=()=>$('keys').click();
const inspection=createInspector();
state(false);resize();
if(location.hash!=='#blank')showSample();
