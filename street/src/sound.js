import {bytes} from './assets.js';
import {clamp,mod} from './time.js';
import {lead,departure} from './route.js';
import {Score} from './music.js';

const filenames=['city','drops','distance','road','rain','near','far'];
const trains=['near','far'];
const curve=(param,target,now,tau=.12)=>param.setTargetAtTime(target,now,tau);
const get=k=>{try{return localStorage.getItem(k)}catch{return null}};
function save(k,value){try{localStorage.setItem(k,value)}catch{}}
const clock=x=>Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0');

class Channel {
  constructor(id,name,key,label,initial){
    this.id=id;this.key=key;this.label=label;
    this.pref='afterrain.'+name+'.v1';
    this.volumeKey='afterrain.'+name+'Volume.v1';
    this.lastKey='afterrain.'+name+'Recall.v1';
    const load=(pref,min)=>{
      const raw=get(pref),n=Number(raw);
      return raw!==null&&raw!==''&&Number.isInteger(n)&&n>=min&&n<=100?n:initial;
    };
    this.level=load(this.volumeKey,0);
    this.last=this.level||load(this.lastKey,1);
    this.pending=null;
    this.wanted=get(this.pref)==='on'&&this.level>0;
    this.active=false;
    this.buttons=[...document.querySelectorAll('[data-switch="'+id+'"]')];
    this.slider=document.getElementById(id+'Volume');
    this.output=document.getElementById(id+'Level');
    this.status();
  }
  get amplitude(){
    return this.id==='audio'?.79*(this.level/80)**1.06:(this.level/100)**1.30;
  }
  setGain(enabled,tau=.021){
    if(!this.gain)return;
    const p=this.gain.gain,t=this.gain.context.currentTime;
    p.cancelScheduledValues(t);
    curve(p,enabled?this.amplitude:0,t,tau);
  }
  recall(){
    if(this.level>0){
      this.last=this.level;
      save(this.lastKey,String(this.last));
    }
  }
  status(){
    const on=this.active||!!this.pending;
    const label=(this.pending?'取消加载':on?'关闭':'开启')+this.label;
    const icon=this.id==='audio'?(on?'speaker':'mute'):'notes';
    for(const b of this.buttons){
      b.querySelector('use').setAttribute('href','#'+icon);
      b.setAttribute('aria-label',label);
      b.setAttribute('aria-pressed',String(on));
      b.toggleAttribute('data-loading',!!this.pending);
      if(b.id===this.id)b.dataset.hint=label+'  '+this.key+'　·　音量 '+this.level+'%';
    }
    this.slider.value=String(this.level);
    const percent=this.level+'%';
    this.output.textContent=percent;
    this.slider.setAttribute('aria-valuetext',percent);
    this.slider.style.setProperty('--level',percent);
  }
}

export class Ambience {
  constructor(d,t,world,toast) {
    this.meta=d.audio;
    this.t=t;this.world=world;
    this.ctx=null;
    this.toast=toast;
    this.env=new Channel('audio','ambience','M','环境声',80);
    this.bgm=new Channel('bgm','bgm','N','背景音乐',80);
    this.score=new Score(d.music,e=>this.failure(this.bgm,e));
    this.playing=false;
    this.voices=new Map();
    this.hidden=false;
    this.mixer=document.getElementById('mixer');
    this.counter=document.getElementById('songTime');
    document.getElementById('songTitle').textContent=d.music.title;
    document.getElementById('songDuration').textContent=clock(d.music.total);
    for(const ch of [this.env,this.bgm]){
      for(const button of ch.buttons)button.onclick=()=>this.toggle(ch);
      ch.slider.addEventListener('input',()=>this.volume(ch,+ch.slider.value));
      ch.slider.addEventListener('change',()=>ch.recall());
    }
    // A deliberate first press on M/N or a channel button means "just
    // this one". Restore the previous mix on ordinary scene gestures.
    const prime=e=>{
      if(!e.isTrusted||e.ctrlKey||e.metaKey||e.altKey||e.code==='Escape')return;
      document.removeEventListener('pointerdown',prime,true);
      document.removeEventListener('keydown',prime,true);
      const direct=e.target.closest?.('[data-switch],.mixRow input')||e.code==='KeyM'||e.code==='KeyN';
      for(const ch of [this.env,this.bgm]){
        if(direct&&ch.wanted){ch.wanted=false;save(ch.pref,'off')}
        else if(ch.wanted&&!ch.active&&!ch.pending)this.enable(ch);
      }
    };
    document.addEventListener('pointerdown',prime,{capture:true});
    document.addEventListener('keydown',prime,{capture:true});
  }
  get active(){return this.env.active}
  get pending(){return this.env.pending}
  get wanted(){return this.env.wanted}
  time(){
    if(this.mixer.hidden)return;
    const value=clock(this.score.position);
    if(this.counter.textContent!==value)this.counter.textContent=value;
  }
  context(){
    return new AudioContext({latencyHint:'interactive',sampleRate:48000});
  }
  prepare(){
    // Bring up the device while the shaders link. No audio is decoded or
    // submitted before a gesture; the device stays suspended when idle.
    if(this.ctx||this.prepared)return;
    try{
      const ctx=this.prepared=this.context();
      ctx.suspend().catch(()=>{
        if(this.prepared===ctx){
          this.prepared=null;
          ctx.close().catch(()=>{});
        }
      });
    }catch{
      // Engines that require a gesture at construction use the lazy path.
    }
  }
  device(){
    if(this.ctx)return this.ctx;
    const ready=this.prepared;this.prepared=null;
    const ctx=this.ctx=ready&&ready.state!=='closed'?ready:this.context();
    // Completely independent linear paths below the peak guard. Only
    // occasional peaks in the sum see the soft knee above -2 dBFS.
    const ceiling=this.master=ctx.createWaveShaper();
    ceiling.curve=Float32Array.from({length:8193},(_,i)=>{
      const x=i/4096-1,a=Math.abs(x);
      return a<=.79?x:Math.sign(x)*(.79+.154*Math.tanh((a-.79)/.154));
    });
    ceiling.connect(ctx.destination);
    for(const ch of [this.env,this.bgm]){
      ch.gain=ctx.createGain();ch.gain.gain.value=0;ch.gain.connect(ceiling);
    }
    return ctx;
  }
  async setupEnvironment(ctx){
    const buffers=await Promise.all(filenames.map(async key=>
      ctx.decodeAudioData(await bytes('assets/audio/'+key+'.ogg'))));
    const lim=ctx.createDynamicsCompressor();
    lim.threshold.value=-6;lim.knee.value=5;lim.ratio.value=6;lim.attack.value=.004;lim.release.value=.22;
    const hp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=26;
    hp.connect(lim);lim.connect(this.env.gain);
    this.buses={};
    filenames.forEach((k,i)=>{
      const buffer=buffers[i];
      const gain=ctx.createGain(),pan=ctx.createStereoPanner(),tone=ctx.createBiquadFilter();
      gain.gain.value=0;
      tone.type='lowpass';tone.frequency.value=17400;tone.Q.value=-2;
      gain.connect(pan).connect(tone).connect(hp);
      this.buses[k]={buffer,gain,pan,tone};
    });
    this.initMotors();
  }
  initMotors(){
    const ctx=this.ctx,b=this.buses.road;
    this.parts=[0,1].map(channel=>{
      const clip=ctx.createBuffer(1,b.buffer.length,b.buffer.sampleRate);
      clip.copyToChannel(b.buffer.getChannelData(channel),0);
      return clip;
    });
    const wall=ctx.createDelay(.22),echo=ctx.createGain(),cut=ctx.createBiquadFilter();
    wall.delayTime.value=.081;echo.gain.value=.144;
    cut.type='lowpass';cut.frequency.value=3620;
    wall.connect(cut).connect(echo).connect(b.gain);
    this.wall=wall;
    this.engines=new Map();
  }
  motor(i,now){
    const ctx=this.ctx,m=this.meta.road,pan=ctx.createStereoPanner(),filter=ctx.createBiquadFilter();
    filter.type='lowpass';filter.frequency.value=6000;filter.Q.value=-2;
    filter.connect(pan).connect(this.buses.road.gain);pan.connect(this.wall);
    const sources=this.parts.map((part,j)=>{
      const src=ctx.createBufferSource(),gain=ctx.createGain();
      src.buffer=part;src.loop=true;src.loopStart=m.pad;src.loopEnd=m.pad+m.duration;
      src.connect(gain).connect(filter);gain.gain.value=0;
      src.start(now,m.pad+mod(this.t.seconds+i*7.414+j*5.43,m.duration));
      return {src,gain};
    });
    const obj={pan,filter,sources,prev:null};
    this.engines.set(i,obj);
    return obj;
  }
  stopMotor(i,e,now){
    let ended=0;
    for(const {src,gain} of e.sources){
      curve(gain.gain,0,now,.015);src.stop(now+.083);
      src.onended=()=>{
        src.disconnect();gain.disconnect();
        if(++ended===e.sources.length){e.filter.disconnect();e.pan.disconnect()}
      };
    }
    this.engines.delete(i);
  }
  traffic(t,view,anim,now){
    const listener=view.camera.position,c=view.camera.matrixWorld.elements;
    for(const car of anim.fleet){
      const {i,center,axis,visible,speed}=car;
      const dx=center.x-listener.x,dz=center.z-listener.z;
      const d=Math.hypot(dx,dz,.78-listener.y,2);
      let e=this.engines.get(i);
      if(!visible||d>99){
        if(e)this.stopMotor(i,e,now);
        continue;
      }
      if(!e&&d>88)continue;
      if(!e)e=this.motor(i,now);
      const [{src:engine,gain:idle},{src:tyre,gain:tread}]=e.sources;
      const off=Math.max(0,Math.abs(center.x)-7);
      const turn=Math.min(1,off*.081)*clamp((Math.abs(listener.z-center.z)-2)/15);
      const away=clamp((dx*c[8]+dz*c[10])/d);
      const dot=(axis.x*dx+axis.z*dz)/d;
      const doppler=343/(343+(i===0?-1:1)*speed*dot);
      const pan=(dx*c[0]+dz*c[2])/d;
      const rolling=clamp(speed/9.5);
      const level=car.lightGate*clamp((96-d)/40)*Math.pow(23/Math.max(9,d),.795)*(1-.56*turn-.116*away);
      const push=clamp((speed-(e.prev??speed))*3);
      const water=.947+.097*Math.sin(.941*center.x+1.917*center.z)+.16*t.rain;
      const pitch=(i===0?.74:car.short?.652:.799)+.043*(i%4);
      curve(engine.playbackRate,(pitch+.692*rolling+.157*push)*doppler,now,.185);
      curve(tyre.playbackRate,(.646+.54*rolling)*doppler,now,.115);
      curve(idle.gain,level*(.154+.283*rolling+.092*push),now,.081);
      curve(tread.gain,level*(.418*rolling+.093*clamp(speed/2))*water,now,.055);
      curve(e.filter.frequency,Math.max(1200,(13700-119*d)*(1-.48*turn-.22*away)),now,.093);
      curve(e.pan.pan,clamp(pan*.886,-.88,.88),now,.041);
      e.prev=speed;
    }
  }
  async enable(ch=this.env){
    if(ch.pending||ch.active)return;
    if(!ch.level){
      ch.level=ch.last;
      save(ch.volumeKey,String(ch.level));
    }
    ch.wanted=true;
    clearTimeout(this.suspendId);this.suspendId=0;
    let job;
    try{
      const ctx=this.device();
      // Resume in the input task, before the first asynchronous decode.
      const start=ctx.resume();
      const ready=ch===this.env
        ?(this.environmentReady??=this.setupEnvironment(ctx).catch(e=>{this.environmentReady=null;throw e}))
        :this.score.prepare(ctx);
      job=ch.pending=Promise.all([start,ready]);
      ch.status();
      await job;
      if(ch.pending!==job)return;
      job=ch.pending=null;
      ch.active=true;
      save(ch.pref,'on');
      this.sync();
      ch.status();
    }catch(e){
      if(!job||job===ch.pending)this.failure(ch,e);
    }
  }
  failure(ch,e){
    console.warn(ch.label,e.message);
    this.off(ch);
    this.toast(ch.label+'未能启动，请再点一次');
  }
  off(ch){
    ch.active=ch.wanted=false;
    ch.pending=null;
    save(ch.pref,'off');
    this.sync();ch.status();
  }
  toggle(ch=this.env){
    if(!ch.active&&!ch.pending)return this.enable(ch);
    this.off(ch);
  }
  volume(ch,value){
    ch.level=clamp(Math.round(value),0,100);
    save(ch.volumeKey,String(ch.level));
    if(!ch.level){this.off(ch);return}
    if(!ch.active&&!ch.pending)this.enable(ch);
    else if(ch.active)ch.setGain(ch===this.env?this.playing:this.score.playing);
    ch.status();
  }
  sync(){
    if(!this.ctx)return;
    const ctx=this.ctx,now=ctx.currentTime;
    const live=!this.t.paused&&!document.hidden&&!this.hidden&&!this.lost;
    const env=live&&this.active,music=live&&this.bgm.active;
    if(env||music||this.pending||this.bgm.pending){
      clearTimeout(this.suspendId);this.suspendId=0;
      if((env||music)&&ctx.state==='suspended')ctx.resume().catch(()=>{});
    }
    if(env!==this.playing){
      this.playing=env;
      if(env){
        this.startLoops();
        this.update(true);
        this.env.setGain(true,.062);
      }else{
        this.env.setGain(false,.011);
        for(const [i,e] of this.engines)this.stopMotor(i,e,now);
        for(const [id,a] of this.voices){
          a.src.stop(now+.065);
          this.voices.delete(id);
        }
      }
    }
    if(music&&!this.score.playing){
      this.bgm.setGain(true,.034);
      this.score.start(this.bgm.gain);
    }else if(!music&&!this.bgm.pending){
      if(this.score.playing)this.bgm.setGain(false,.017);
      this.score.stop(!this.bgm.active);
    }
    this.time();
    if(!env&&!music&&!this.pending&&!this.bgm.pending&&!this.suspendId&&ctx.state!=='suspended'){
      this.suspendId=setTimeout(()=>{
        this.suspendId=0;
        if(!this.playing&&!this.score.playing&&!this.pending&&!this.bgm.pending&&this.ctx===ctx)
          ctx.suspend().catch(()=>{});
      },134);
    }
  }
  voice(key,age,token){
    const ctx=this.ctx,m=this.meta[key],b=this.buses[key];
    const source=ctx.createBufferSource(),level=ctx.createGain();
    source.buffer=b.buffer;
    if(m.loop){source.loop=true;source.loopStart=m.pad;source.loopEnd=m.pad+m.duration}
    const now=ctx.currentTime,at=now+.007;
    level.gain.value=.0001;curve(level.gain,1,at,.019);
    source.connect(level).connect(b.gain);
    source.start(at,Math.min(m.duration-.0001,age)+m.pad);
    const obj={key,src:source,level,begin:at-age,absolute:this.t.seconds-age};
    this.voices.set(token,obj);
    source.onended=()=>{if(this.voices.get(token)===obj)this.voices.delete(token);level.disconnect();source.disconnect()};
  }
  // Retain the original passage at its recorded time. Extend only its quiet
  // tails, using the same rolling sound filtered by the intervening buildings.
  passage(i,s){
    const {ctx}=this,key=trains[i],b=this.buses[key],now=ctx.currentTime;
    if(s.age>=0&&s.age<this.meta[key].duration&&!this.voices.has(s.id))
      this.voice(key,s.age,s.id);
    const tail=s.age>2.2;
    const from=tail?(i?8.82:9.93):-lead,to=tail?departure[i]:1.8;
    const token=(tail?'exit':'enter')+s.id;
    if(s.age<from||s.age>=to||this.voices.has(token))return;
    const src=ctx.createBufferSource(),level=ctx.createGain(),low=ctx.createBiquadFilter();
    low.type='lowpass';low.frequency.value=tail?1370:1840;low.Q.value=-3;
    src.buffer=b.buffer;
    src.connect(low).connect(level).connect(b.gain);
    const at=now+.007,peak=tail?from+2.18:to-1.94;
    const end=at+to-s.age;
    const fraction=clamp((s.age-from)/(peak-from))*clamp((to-s.age)/(to-peak));
    level.gain.value=0;
    level.gain.linearRampToValueAtTime(.147*fraction,Math.min(end,at+.048));
    if(s.age+.048<peak)level.gain.linearRampToValueAtTime(.147,at+peak-s.age);
    level.gain.linearRampToValueAtTime(0,end);
    src.start(at,1.93+s.age-from,to-s.age);
    const obj={key,src,level};
    this.voices.set(token,obj);
    src.onended=()=>{
      if(this.voices.get(token)===obj)this.voices.delete(token);
      level.disconnect();low.disconnect();src.disconnect();
    };
  }
  startLoops(){
    this.zero=this.ctx.currentTime-this.t.seconds;
    for(const k of filenames){
      if(k==='road'||!this.meta[k].loop)continue;
      const old=this.voices.get(k);
      if(old){
        const now=this.ctx.currentTime;
        curve(old.level.gain,0,now,.015);old.src.stop(now+.083);
      }
      this.voice(k,this.t.phase,k);
    }
  }
  update(force=false){
    this.time();
    if(!this.playing)return;
    const t=this.t,view=this.world.view,anim=this.world.anim;
    const now=this.ctx.currentTime;
    if(Math.abs(now-this.zero-t.seconds)>.105){
      // Crossfade both the original stem and its quiet extensions back to
      // the scene clock after a long interruption of the presentation.
      for(const [id,a] of this.voices){
        if(this.meta[a.key].loop)continue;
        a.level.gain.cancelScheduledValues(now);
        curve(a.level.gain,0,now,.015);
        a.src.stop(now+.083);this.voices.delete(id);
      }
      this.startLoops();
    }
    for(let i=0;i<2;i++){
      const s=t.services[i];
      if(s)this.passage(i,s);
    }
    if(!force&&now-(this.last||0)<.045)return;
    this.last=now;

    const listener=view.camera.position;
    const west=view.index===1||view.index===4,rail=[3,7,8].includes(view.index),corner=[2,5,6].includes(view.index);
    const {x,yaw}=view.current;
    const turn=yaw*.012-x*.037;
    function mix(b,g,p,cut){
      curve(b.gain.gain,g,now,.12);
      curve(b.pan.pan,clamp(p,-.79,.79),now,.084);
      curve(b.tone.frequency,cut,now,.159);
    }
    mix(this.buses.city,west?.82:rail?.76:.94,.48*turn,west?7400:15700);
    mix(this.buses.drops,west?.59:rail?.35:corner?.96:1.02,.67*turn,west?5200:17350);
    mix(this.buses.distance,west?2.85:rail?1.24:1,.71*turn,west?15100:9700);
    this.traffic(t,view,anim,now);
    mix(this.buses.road,west?.77:rail?.74:corner?1.03:1,0,west?4850:14350);
    const under=west?.61:1;
    mix(this.buses.rain,under*(.943*t.rain+.086*t.ripples),turn*.23,west?5860:14800);
    for(let i=0;i<2;i++){
      const s=t.services[i];
      let spread=0;
      if(s){
        const {x:px,z:pz}=anim.focusRail[i];
        const c=view.camera.matrixWorld.elements;
        spread=Math.tanh(((px-listener.x)*c[0]+(pz-listener.z)*c[2])*(rail?.061:west?.049:.031));
      }
      const g=rail?1.3:west?1.22:corner?1.086:1;
      const both=t.services.every(q=>q&&q.age>0&&q.age<11.25);
      mix(this.buses[trains[i]],g*(both?.815:1),turn*.45+spread*(rail?.235:west?.173:.069),west?7870:rail?16800:13950);
    }
  }
  snapshot(){
    return {active:this.active,playing:this.playing,state:this.ctx?.state,volume:this.env.level,
      music:{active:this.bgm.active,playing:this.score.playing,volume:this.bgm.level,at:this.score.position,
        buffers:this.score.buffers.size,queued:this.score.nodes.size},
      voices:[...new Set([...this.voices.values()].map(v=>v.key).concat(this.engines?.size?['road']:[]))],motors:this.engines?.size??0,samples:this.active?Object.fromEntries(filenames.map(k=>[k,this.buses[k].buffer.length])):{}};
  }
}
