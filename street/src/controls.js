import {stations} from './view.js';
import {grades} from './render.js';
import {clamp,runningTime} from './time.js';
import {lead} from './route.js';
import {trafficNames,trafficKey} from './traffic.js';
import {Ambience} from './sound.js';

const $=s=>document.querySelector(s);
const all=s=>[...document.querySelectorAll(s)];
const setIcon=(el,key)=>el.querySelector('use')?.setAttribute('href','#'+key);
const press=(el,b)=>el.setAttribute('aria-pressed',String(b));
function button(el,key,title,hotkey,caption){
  setIcon(el,key);el.setAttribute('aria-label',title);el.dataset.hint=title+'  '+hotkey;
  if(caption)el.querySelector('span').textContent=caption;
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const arrows=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight'];

export class Controls {
  constructor(world,t,wake,changeGrade,changeRate){
    this.world=world;this.t=t;this.view=world.view;
    this.wake=wake;
    this.switchRequest=0;
    this.toast=(message,hold=1460)=>{
      const el=$('#toast');
      el.textContent=message;el.classList.add('visible');
      clearTimeout(this.expire);this.expire=setTimeout(()=>el.classList.remove('visible'),hold);
    };
    this.sound=new Ambience(world.d,t,world,this.toast);
    this.mixer=$('#mixer');
    this.mixButton=$('#mixOpen');
    this.cameraButtons=all('[data-view]');
    this.menu=$('#viewlist');this.picker=$('#pickCam');
    this.picker.onclick=()=>this.pick(!this.menu.classList.contains('open'));
    $('#prevCam').onclick=()=>this.step(-1);
    $('#nextCam').onclick=()=>this.step(1);
    window.addEventListener('resize',()=>this.pick(false));
    this.lines=[$('#near'),$('#far')];
    this.focal=$('#focal');
    this.panel=$('#panel');
    this.canvas=$('canvas');
    this.pointers=new Map();
    this.cameraButtons.forEach((e,i)=>e.onclick=()=>this.select(i));
    this.mixButton.onclick=()=>this.mix(this.mixer.hidden);
    $('#toggle').onclick=()=>this.pause();
    $('#resetView').onclick=()=>this.reset();
    $('#weather').onclick=()=>this.weather();
    $('#mode').onclick=()=>this.mode();
    $('#meeting').onclick=()=>this.meeting();
    this.slider=$('#density');
    this.flow=world.anim.flow;
    this.slider.addEventListener('input',()=>this.density(+this.slider.value));
    $('#lessCars').onclick=()=>this.density(this.flow.density-1);
    $('#moreCars').onclick=()=>this.density(this.flow.density+1);
    this.indicateDensity();
    this.lines.forEach((el,i)=>el.onclick=()=>this.launch(i));
    $('#collapse').onclick=$('#reveal').onclick=()=>this.collapse();
    $('#settings').onclick=()=>this.settings(this.panel.hidden);
    $('#dismiss').onclick=()=>this.settings(false);
    $('#full').onclick=()=>this.fullscreen();
    document.addEventListener('fullscreenchange',()=>this.fullState());
    if(!document.fullscreenEnabled)$('#full').hidden=true;
    all('[data-grade]').forEach(el=>el.onclick=()=>{
      const x=Number(el.dataset.grade);
      changeGrade(x);this.wake();
    });
    window.addEventListener('pointerdown',e=>{
      if(this.menu.classList.contains('open')&&!e.target.closest('.finder,.views'))this.pick(false);
      if(!this.mixer.hidden&&!e.target.closest('#mixer,#mixbar'))this.mix(false);
      if(!this.panel.hidden && !e.target.closest('#panel,#settings'))this.settings(false);
    },true);
    window.addEventListener('focusin',e=>{
      if(!this.mixer.hidden&&!e.target.closest('#mixer,#mixbar'))this.mix(false);
    });
    window.addEventListener('keydown',e=>this.key(e));
    window.addEventListener('keyup',e=>this.view.pendingKeys.delete(e.code));
    window.addEventListener('blur',()=>this.interrupt());
    window.addEventListener('pointermove',()=>this.fadePointer(),{passive:true});
    all('[data-rate]').forEach(el=>el.onclick=()=>{
      changeRate(+el.dataset.rate);this.wake();
    });
    this.installGesture();
    this.updateButtons();
    this.tick();
  }
  interrupt(){
    this.view.pendingKeys.clear();this.pointers.clear();this.lastTap=null;
  }
  key(e) {
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.code==='Escape'){
      if(!this.mixer.hidden){this.mix(false);this.mixButton.focus({preventScroll:true})}
      else if(this.menu.classList.contains('open')){this.pick(false);this.picker.focus()}
      else if(!this.panel.hidden)this.settings(false);
      else if(document.body.classList.contains('hidden-ui'))this.collapse(false);
      return;
    }
    if(e.target.matches?.('input[type=range]')&&(/^(Arrow|Page)/.test(e.code)||['Home','End'].includes(e.code)))return;
    if(e.code==='Enter'&&e.target.matches('button'))return;
    if(e.code==='Tab'&&document.body.classList.contains('hidden-ui'))this.collapse(false);
    if(e.code==='Space' && e.target.matches('button:focus-visible') && this.keyboardFocus){
      return;
    }
    if(e.code==='Tab'){this.keyboardFocus=true;return}
    if(arrows.includes(e.code)){
      e.preventDefault();
      this.view.pendingKeys.add(e.code);this.wake();return;
    }
    if(e.repeat && !['Equal','Minus','NumpadAdd','NumpadSubtract'].includes(e.code)){
      if(e.code==='Space')e.preventDefault();
      return;
    }
    const numeric=e.code.match(/^(?:Digit|Numpad)([1-9])$/);
    if(numeric){e.preventDefault();this.select(Number(numeric[1])-1);return}
    const fn={
      Space:()=>this.pause(),KeyR:()=>this.weather(),KeyJ:()=>this.launch(0),KeyK:()=>this.launch(1),
      KeyT:()=>this.mode(),KeyB:()=>this.meeting(),KeyM:()=>this.sound.toggle(),KeyH:()=>this.collapse(),KeyF:()=>this.fullscreen(),
      KeyN:()=>this.sound.toggle(this.sound.bgm),KeyV:()=>this.mix(this.mixer.hidden,true),
      KeyE:()=>this.select(9),BracketLeft:()=>this.step(-1),BracketRight:()=>this.step(1),
      Comma:()=>this.density(this.flow.density-1),Period:()=>this.density(this.flow.density+1),
      Digit0:()=>this.reset(),Numpad0:()=>this.reset(),Home:()=>this.reset(),
      Equal:()=>this.view.zoom(1.065),Minus:()=>this.view.zoom(1/1.065),
      NumpadAdd:()=>this.view.zoom(1.065),NumpadSubtract:()=>this.view.zoom(1/1.065),
      Slash:()=>this.settings(this.panel.hidden)
    }[e.code];
    if(fn){e.preventDefault();fn();this.wake()}
  }
  installGesture(){
    const canvas=this.canvas,p=this.pointers;
    const point=e=>({x:e.clientX,y:e.clientY});
    const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const spread=()=>{
      const [a,b]=p.values();
      return {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,r:Math.max(16,dist(a,b))};
    };
    document.addEventListener('pointerdown',()=>{this.keyboardFocus=false});
    canvas.addEventListener('pointerdown',e=>{
      if(e.button!==0 || p.size>1)return;
      this.settings(false);
      canvas.setPointerCapture(e.pointerId);
      p.set(e.pointerId,point(e));
      this.down=p.size===1?{...point(e),time:performance.now()}:null;
      if(p.size>1)this.lastTap=null;
    });
    canvas.addEventListener('pointermove',e=>{
      const old=p.get(e.pointerId);if(!old)return;
      const now=point(e),prev=p.size===2?spread():null;
      p.set(e.pointerId,now);
      const scale=Math.max(335,Math.min(innerWidth,innerHeight*1.59));
      if(prev){
        const curr=spread();
        this.view.zoom(curr.r/prev.r);
        this.view.pan((prev.x-curr.x)/scale*2.32,(prev.y-curr.y)/scale*2.32);
      }else{
        this.view.orient((now.x-old.x)/scale,(now.y-old.y)/scale);
      }
      this.wake();
    });
    canvas.addEventListener('pointerup',e=>{
      p.delete(e.pointerId);
      const now=performance.now();
      if(this.down && now-this.down.time<285 && dist(this.down,point(e))<=8){
        if(this.lastTap&&now-this.lastTap.time<365 && dist(this.lastTap,point(e))<31){
          this.reset();this.lastTap=null;
        }else{
          this.lastTap={...point(e),time:now};
          if(document.body.classList.contains('hidden-ui'))this.collapse(false);
        }
      }
      this.down=null;
    });
    canvas.addEventListener('pointercancel',()=>this.interrupt());
    canvas.addEventListener('lostpointercapture',e=>p.delete(e.pointerId));
    canvas.addEventListener('dblclick',e=>{e.preventDefault();this.reset()});
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();
      const dy=clamp(e.deltaY*(e.deltaMode===1?20:e.deltaMode===2?160:1),-260,260);
      this.view.zoom(Math.exp(-dy*(e.ctrlKey?.005:.00113)));this.wake();
    },{passive:false});
  }
  step(dir){
    this.select((this.view.index+dir+stations.length)%stations.length);
  }
  pick(open){
    if(open){this.mix(false);this.settings(false);$('#toast').classList.remove('visible')}
    this.menu.classList.toggle('open',open);
    this.picker.setAttribute('aria-expanded',String(open));
  }
  density(next){
    this.flow.setDensity(next,this.t.seconds);
    try{localStorage.setItem(trafficKey,String(this.flow.density))}catch{}
    this.indicateDensity();
    if(this.panel.hidden)this.toast('车流密度  ·  '+trafficNames[this.flow.density],1080);
    this.wake();
  }
  indicateDensity(){
    const q=this.flow.density,name=trafficNames[q];
    this.slider.value=String(q);
    this.slider.style.setProperty('--level',100*q/(trafficNames.length-1)+'%');
    this.slider.setAttribute('aria-valuetext',name);
    $('#densityName').textContent=name;
    $('#lessCars').setAttribute('aria-disabled',String(!q));
    $('#moreCars').setAttribute('aria-disabled',String(q===trafficNames.length-1));
    $('#trafficNote').firstChild.nodeValue=q?'逐步调整后续来车':'在途车辆驶离后静街';
  }
  async select(i,instant=false,pose=null) {
    const restore=this.menu.classList.contains('open');
    this.pick(false);
    if(restore)this.picker.focus({preventScroll:true});
    const curtain=$('#curtain');
    const token=++this.switchRequest;
    const wait=async (a,b,ms)=>{
      if(instant||reduced)return;
      curtain.getAnimations().forEach(x=>x.cancel());
      const ani=curtain.animate([{opacity:a},{opacity:b}],{duration:ms,fill:'forwards',easing:'ease-in-out'});
      await ani.finished.catch(()=>{});
    };
    this.interrupt();this.mix(false);this.settings(false);
    if(i!==this.view.index||pose) await wait(0,1,113);
    if(token!==this.switchRequest)return;
    if(pose)Object.assign(this.view.focuses[i],pose);
    this.view.activate(i);
    this.updateButtons();this.wake();
    if(!instant)await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(token!==this.switchRequest)return;
    if(curtain.getAnimations().length)await wait(1,0,175);
    if(token===this.switchRequest)curtain.getAnimations().forEach(x=>x.cancel());
  }
  pause(){
    this.t.paused=!this.t.paused;
    this.sound.sync();this.updateButtons();this.wake();
  }
  reset(){
    this.view.reset(reduced);this.wake();
    this.toast(stations[this.view.index]+'  ·  '+this.view.ref.lens.toFixed(1).replace(/\.0$/,'')+' mm',960);
  }
  weather(){
    this.t.wet=!this.t.wet;
    if(this.t.paused)this.toast('恢复运行后，天气将逐渐变化');
    this.updateButtons();this.wake();
  }
  meeting(){
    this.settings(false);
    const result=this.t.requestMeeting();
    this.toast({
      waiting:'会车待发 · 两轨空闲后同时出发',
      sent:this.t.paused?'双轨就绪 · 继续运行后出发':'两列车已同时发车',
      cancelled:'会车已取消 · 保持手动发车',
      running:'会车列车正在运行'
    }[result],1810);
    this.updateButtons();this.wake();
  }
  mode(){
    this.t.meetAt=null;
    this.t.auto=!this.t.auto;
    this.toast(this.t.auto?'自动运行 · 按原片时刻发车':this.t.services.some(Boolean)?'手动发车 · 在途列车将继续驶离':'手动发车 · 选择近轨或远轨');
    this.updateButtons();this.wake();
  }
  launch(i){
    const name=i?'远轨':'近轨';
    if(!this.t.dispatch(i,false)){
      this.toast(name+'列车正在运行',990);return;
    }
    this.t.auto=false;
    const cancel=this.t.meetAt!==null;
    this.t.meetAt=null;
    this.toast(name+(this.t.paused?'已就绪 · 继续运行后出发':'已发车')+(cancel?' · 会车已取消':''),1480);
    this.sound.update(true);this.updateButtons();this.wake();
  }
  updateButtons(){
    const t=this.t,p=t.paused,r=t.wet;
    button($('#toggle'),p?'play':'pause',p?'继续':'暂停','空格');
    button($('#weather'),r?'rain':'sun',r?'停雨':'开始下雨','R',r?'下雨':'雨停');
    press($('#weather'),r);
    this.refreshService();
    this.cameraButtons.forEach((el,i)=>press(el,i===this.view.index));
    const index=this.view.index;
    this.picker.querySelector('span').textContent=stations[index];
    this.picker.querySelector('small').textContent=String(index+1).padStart(2,'0');
    this.picker.setAttribute('aria-label',stations[index]+'，选择机位');
    const mirror=[4,7,9].includes(index);
    this.lines.forEach((e,i)=>{
      const left=mirror?i===1:i===0;
      e.querySelector('b').textContent=left?'←':'→';
      e.dataset.to=left?'left':'right';
    });
    this.tick(true);
  }
  refreshService(){
    const t=this.t,mode=$('#mode'),both=$('#meeting'),auto=t.auto;
    const queued=this.queued=t.meetAt!==null;
    const busy=this.inMeeting=t.services.some(x=>x?.together);
    button(mode,auto?'loop':'hand',auto?'切换手动发车':queued?'取消会车并开启自动运行':'开启自动运行',
      'T',auto?'自动':queued?'待发':'手动');
    mode.toggleAttribute('data-wait',queued);
    press(mode,auto);press(both,queued);
    both.querySelector('span').textContent=queued?'取消会车':busy?'双轨已发车':'双轨会车';
    if(busy)both.setAttribute('aria-disabled','true');else both.removeAttribute('aria-disabled');
  }
  tick(force=false){
    if(this.queued!==(this.t.meetAt!==null)||this.inMeeting!==this.t.services.some(x=>x?.together))this.refreshService();
    const label=this.view.lens.toFixed(1).replace(/\.0$/,'')+' mm';
    if(this.focal.textContent!==label)this.focal.textContent=label;
    for(let i=0;i<2;i++){
      const s=this.t.services[i],el=this.lines[i];
      const state=!s?'发车':this.t.paused?(s.age> -lead+.001?'暂停':'就绪'):
        s.age<0?'驶近':s.age>runningTime[i]-5.15?'驶远':'在途';
      if(force||el.dataset.state!==state){
        el.dataset.state=state;
        if(s)el.setAttribute('aria-disabled','true');
        else el.removeAttribute('aria-disabled');
        el.querySelector('small').textContent=state;
        el.dataset.hint=(i?'远轨':'近轨')+state+'  '+(i?'K':'J');
        el.setAttribute('aria-label',(i?'远轨':'近轨')+state+(el.dataset.to==='left'?'，由右向左':'，由左向右'));
      }
      if(s){
        const progress=String(Math.min(1,.04+(s.age+lead)/(runningTime[i]+lead)*.96).toFixed(2));
        if(el.style.getPropertyValue('--progress')!==progress)el.style.setProperty('--progress',progress);
      }
    }
    this.sound.update();
  }
  fadePointer(){
    const body=document.body.classList;
    if(!body.contains('hidden-ui'))return;
    body.remove('quiet');clearTimeout(this.fadeTimer);
    this.fadeTimer=setTimeout(()=>body.add('quiet'),1770);
  }
  collapse(next=!document.body.classList.contains('hidden-ui')){
    this.pick(false);
    this.mix(false);
    this.settings(false);
    document.body.classList.toggle('hidden-ui',next);
    clearTimeout(this.fadeTimer);
    document.body.classList.remove('quiet');
    if(next){
      this.fadePointer();
      $('#toast').classList.remove('visible');this.canvas.focus({preventScroll:true});
    }
  }
  mix(show,keyboard=false){
    if(show){
      this.interrupt();this.collapse(false);
    }
    this.mixer.hidden=!show;
    this.mixButton.setAttribute('aria-expanded',String(show));
    if(show){
      this.sound.time();
      if(keyboard)$('#audioVolume').focus({preventScroll:true});
    }else if(keyboard)this.mixButton.focus({preventScroll:true});
  }
  settings(show){
    if(show)this.collapse(false);
    this.panel.hidden=!show;
    $('#settings').setAttribute('aria-expanded',String(show));
  }
  indicateRate(rate){
    all('[data-rate]').forEach(el=>press(el,+el.dataset.rate===rate));
  }
  quality(mode){
    all('[data-grade]').forEach(el=>press(el,+el.dataset.grade===mode));
    const w=this.world;
    $('#gradeNote').textContent=(mode===-1?'当前使用'+grades[w.grade]+'画质':grades[w.grade]+'画质')+'　'+w.width+' × '+w.height;
  }
  async fullscreen(){
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen({navigationUI:'hide'})}
    catch{this.toast('当前窗口不支持全屏')}
  }
  fullState(){
    const b=!!document.fullscreenElement;
    button($('#full'),b?'contract':'expand',b?'退出全屏':'进入全屏','F');
  }
}
