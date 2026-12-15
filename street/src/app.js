import * as T from 'three';
import {load} from './assets.js';
import {Timeline} from './time.js';
import {trafficKey,trafficNames} from './traffic.js';
import {View} from './view.js';
import {District} from './render.js';
import {Controls} from './controls.js';
import {Pacing,FrameLimit} from './pacing.js';

const canvas=document.querySelector('canvas');
const root=document.documentElement;
const query=new URLSearchParams(location.search);
const review=query.has('review');
const still=review&&query.get('review')!=='live';
const gradeKey='afterrain.quality.v1',rateKey='afterrain.rate.v1';
const frame=()=>new Promise(done=>requestAnimationFrame(done));
function progress(x,label){
  root.style.setProperty('--progress',String(x));
  if(label)document.querySelector('#loadText').textContent=label;
}
function failure(error){
  const message=error instanceof Error?error.message:String(error);
  window.failure=message;
  console.error(error.stack||message);
  root.dataset.phase='error';
  document.querySelector('#loadText').textContent=message+'\n请在已启用硬件加速的 Chrome 或 Edge 中重新打开。';
}
async function boot(){
  const start=performance.now();
  if(!window.__readLocal&&location.protocol==='file:'){
    location.replace('./out/Afterrain.html'+location.search);return;
  }
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
  if(!gl)throw Error('当前窗口无法创建 WebGL 2 上下文。');
  const r=new T.WebGLRenderer({canvas,context:gl,powerPreference:'high-performance',alpha:false,antialias:false});
  const gpu=review?((ext)=>ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'WebGL 2')(gl.getExtension('WEBGL_debug_renderer_info')):null;
  const mobile=matchMedia('(pointer:coarse)').matches;
  let mode=-1;
  try{const q=localStorage.getItem(gradeKey);if(['-1','0','1','2','3'].includes(q))mode=+q}catch{}
  const pacing=new Pacing(mobile),limitRate=new FrameLimit();
  try{if(localStorage.getItem(rateKey)==='30')limitRate.set(30)}catch{}
  const d=await load(progress);
  try{
    const value=localStorage.getItem(trafficKey);
    if(value!==null&&trafficNames[+value])d.density=+value;
  }catch{}
  d.seed=query.has('seed')?(Number(query.get('seed'))>>>0):
    (review?184037:crypto.getRandomValues(new Uint32Array(1))[0]);
  const timeline=new Timeline(),view=new View(d.stage);
  const world=new District(r,d,view,mode<0?pacing.grade:mode);
  const settings={mode,rate:limitRate.rate};
  let controls,raf=0,last=0,drawAt=0,dirty=true,hidden=document.hidden,lost=false;
  let backgroundTimer=0,unfocused=false,paintTime=0,previousStep=0;

  const metrics={time:0,renders:0,frames:[],hiddenTransitions:0,swaps:0};
  function resize(){
    world.resize(innerWidth,innerHeight,devicePixelRatio,mode<0?pacing.grade:mode);
    controls?.quality(mode);
    dirty=true;
  }
  let wasPaused=false;
  function wake(){
    if(wasPaused!==timeline.paused){
      wasPaused=timeline.paused;
      last=drawAt=0;
    }
    dirty=true;
    if(!hidden&&!lost&&!raf&&!still)raf=requestAnimationFrame(tick);
  }
  function changeGrade(x){
    mode=x;settings.mode=mode;
    try{localStorage.setItem(gradeKey,String(mode))}catch{}
    pacing.reset();
    resize();wake();
  }
  function changeRate(value){
    limitRate.set(value);
    settings.rate=limitRate.rate;controls.indicateRate(settings.rate);
    pacing.reset();
    try{localStorage.setItem(rateKey,String(settings.rate))}catch{}
  }
  function tick(now){
    raf=0;
    if(hidden||lost)return;
    if(unfocused&&last&&now-last>340){
      setBackground(true);return;
    }
    const elapsed=last?Math.max(0,(now-last)*.001):0;
    const changed=dirty;
    // Mouse events and wheel input only change the target pose. The entire
    // scene including moving trains is presented on one display cadence.
    // The first frame after play/pause draws immediately. While paused,
    // camera movement still respects the cap on high-refresh monitors.
    if(!drawAt)limitRate.next=null;
    if(!limitRate.due(now)){
      raf=requestAnimationFrame(tick);return;
    }
    last=now;
    const was=timeline.seconds;
    // Do not jump several metres on recovery from a long compositor stall.
    // Ordinary frames keep their true wall-clock delta on every device.
    const stalled=previousStep>0&&elapsed>.25&&elapsed>previousStep*5;
    const step=stalled?.05:elapsed;
    previousStep=elapsed;
    timeline.advance(step);
    const moved=view.update(step);
    dirty=false;
    if(changed||moved||was!==timeline.seconds){
      // Allocating the new canvas clears its contents. Always make the
      // change BEFORE drawing, so no blank image reaches the compositor.
      if(mode<0&&!timeline.paused&&pacing.sample(elapsed,settings.rate)){
        metrics.swaps++;
        resize();
      }
      controls.tick();
      world.render(timeline);
      metrics.time=timeline.seconds;metrics.renders++;
      if(review&&drawAt&&metrics.frames.length<36000)metrics.frames.push([now,now-drawAt,timeline.phase,view.index,timeline.rain,world.grade,world.last.triangles,r.info.programs.length,performance.now()-now]);
      drawAt=now;paintTime=performance.now();
    }
    if(!timeline.paused||moved||view.pendingKeys.size||dirty)raf=requestAnimationFrame(tick);
  }
  progress(.86,'正在布置街道');
  await frame();
  resize();
  controls=new Controls(world,timeline,wake,changeGrade,changeRate);
  controls.indicateRate(settings.rate);
  controls.quality(mode);
  progress(.88,'正在预热光影');
  const linking=world.prepare();
  if(!still)controls.sound.prepare();
  await linking;
  progress(.934,'正在准备街灯和倒影');
  await frame();
  world.start(timeline);
  world.render(timeline);
  progress(.96,'正在对焦');
  await frame();
  // Compile variants only visible from alternate positions before the first cut.
  if(!still){
    // Compile the occupied train and the first transient crossing outside
    // the presentation clock. At t=0 both consists are beyond the frustum.
    const warm=new Timeline();
    warm.advance(.31);
    world.render(warm);
    warm.advance(3.89);warm.dispatch(1,false,3.24);
    warm.shower=warm.surface=.5;
    for(const i of [3,1,2,4,5,7,8,9]){view.activate(i);world.render(warm)}
    view.activate(0);
    world.render(timeline);
  }
  // Wait for the initial texture uploads, cubemaps and cold shader variants
  // behind the loading curtain. The simulation clock has not started yet.
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  gl.flush();
  const limit=performance.now()+2000;
  do{await frame()}while(fence&&gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED&&performance.now()<limit);
  if(fence)gl.deleteSync(fence);
  if(!still){
    // A fully opaque curtain lets Chromium skip the first real composites.
    // Warm up the antialiased moving batches and translucent HUD together.
    root.dataset.phase='focusing';
    // Warm at presentation cadence. A fast panel can otherwise queue
    // dozens of identical cold composites before the first visible train.
    const early=performance.now(),warmRate=new FrameLimit(settings.rate);
    let previous=early,stableSince=early;
    while(performance.now()-early<1150){
      const now=await frame();
      if(!warmRate.due(now))continue;
      if(now-previous>50)stableSince=now;
      if(now-early>=335&&now-stableSince>=145)break;
      previous=now;
      world.anim.last=-1;
      world.render(timeline);
    }
  }
  function setBackground(next){
    hidden=next;metrics.parked=next;
    controls.interrupt();
    controls.sound.hidden=hidden;
    controls.sound.sync();
    if(next){
      metrics.hiddenTransitions++;
      cancelAnimationFrame(raf);raf=0;
    }else{
      last=drawAt=0;wake();
    }
  }
  function foreground(){
    clearTimeout(backgroundTimer);unfocused=false;
    setBackground(document.hidden);
  }
  document.addEventListener('visibilitychange',foreground);
  // Some embedded or headless windows throttle rAF to 1 Hz while still
  // reporting "visible". Do not stop a normally updating second monitor.
  window.addEventListener('blur',()=>{
    unfocused=true;clearTimeout(backgroundTimer);
    backgroundTimer=setTimeout(()=>{
      if(unfocused&&!hidden&&!timeline.paused&&performance.now()-paintTime>249)setBackground(true);
    },335);
  });
  window.addEventListener('focus',()=>{
    clearTimeout(backgroundTimer);unfocused=false;
    if(!document.hidden&&(hidden||performance.now()-paintTime>250))foreground();
  });
  window.addEventListener('pagehide',()=>setBackground(true));
  hidden=document.hidden;metrics.parked=hidden;
  document.addEventListener('fullscreenchange',()=>{resize();wake()});
  window.addEventListener('resize',()=>{resize();wake()});
  window.addEventListener('pageshow',foreground);
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();lost=true;
    cancelAnimationFrame(raf);raf=0;
    root.dataset.phase='loading';
    progress(.82,'正在恢复图形设备');
    controls.interrupt();
    controls.sound.lost=true;controls.sound.sync();
    world.releaseDevice();
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    try{
      resize();
      world.start(new Timeline());
      world.anim.last=-1;
      world.render(timeline);
      controls.sound.lost=false;
      lost=false;root.dataset.phase='ready';foreground();
    }catch(err){failure(err)}
  });
  const elapsed=performance.now()-start;
  if(review){
    window.review={t:timeline,d,view,world,gpu,resize,controls,settings,metrics,wake,elapsed,
      shot(i,at,weather=0,bounds=null,opts={}){
        const state=new Timeline();
        for(let j=0;j<Math.floor(at);j++)state.advance(1);
        state.advance(at-Math.floor(at));
        Object.assign(timeline,state);
        if(opts.tracks){
          timeline.auto=false;
          timeline.services=opts.tracks.map((age,k)=>age===null?null:{age,id:10+k,auto:false});
        }
        timeline.shower=timeline.surface=timeline.mist=weather;
        timeline.wet=weather>0;
        view.activate(i);view.reset(true);
        if(bounds)Object.assign(view.goal,bounds);
        view.limit();view.update(0,true);
        controls.updateButtons();
        world.anim.last=-1;world.lastShade=-1;world.previousTime=null;world.render(timeline);
        if(!opts.noImage)return canvas.toDataURL('image/png').split(',')[1];
      }};
    console.log('ready',Math.round(elapsed)+'ms',gpu,JSON.stringify(world.last));
  }
  progress(1,'桜川一丁目');
  root.dataset.phase='ready';
  wake();
}
boot().catch(failure);
