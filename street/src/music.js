import {bytes} from './assets.js';

// Each cue is a window on the same continuous stereo master. Two adjoining
// cues share the samples in their handles, so the overlap is linear. Web
// Audio's clock, never the animation loop, drives both cue starts and fades.
export class Score {
  constructor(meta,failed){
    this.info=meta;this.failed=failed;
    this.buffers=new Map();
    this.nodes=new Set();
    this.epoch=0;this.cursor=0;
    this.playing=false;
  }
  get position(){
    if(!this.playing)return this.cursor;
    return Math.max(this.cursor,this.ctx.currentTime-this.origin)%this.info.total;
  }
  get index(){return Math.floor(this.position/this.info.cue)}
  read(i){
    const file=this.info.files[i];
    if(!this.buffers.has(i)){
      const job=bytes('assets/audio/'+file.file).then(buf=>this.ctx.decodeAudioData(buf)).then(sound=>{
        if(sound.numberOfChannels!==2||Math.abs(sound.duration-file.samples/this.info.rate)>.001)
          throw Error(file.file+' 的音频长度异常');
        return sound;
      });
      this.buffers.set(i,job);
    }
    return this.buffers.get(i);
  }
  prepare(ctx){
    this.ctx=ctx;
    const i=this.index;
    if(this.info.cue-this.position%this.info.cue<=.056)
      return this.read((i+1)%this.info.files.length);
    const prefetch=this.info.cue-this.position%this.info.cue<1.2;
    return prefetch?Promise.all([this.read(i),this.read((i+1)%this.info.files.length)]):this.read(i);
  }
  async arm(i,when,skip,join,epoch){
    const {cue,pad,blend,files}=this.info;
    try{
      const buffer=await this.read(i);
      if(this.epoch!==epoch)return;
      const ctx=this.ctx,end=when+cue-skip;
      // If the main thread was stalled for longer than a complete cue,
      // recover on the audio clock. Never replay material that has passed.
      const begin=Math.max(ctx.currentTime+.004,when);
      if(begin>=end){
        this.stop(false);
        this.start(this.bus);
        return;
      }
      const source=ctx.createBufferSource(),gain=ctx.createGain();
      source.buffer=buffer;
      const volume=gain.gain,rise=.055;
      if(join&&begin<when+blend){
        volume.setValueAtTime((begin-when)/blend,begin);
        volume.linearRampToValueAtTime(1,when+blend);
      }else{
        // On resume, even a one-sample tail must respect the attack rate.
        // The incoming cue completes the fade over the shared audio.
        volume.setValueAtTime(0,begin);
        if(end-begin<=rise)volume.linearRampToValueAtTime((end-begin)/rise,end);
        else volume.linearRampToValueAtTime(1,begin+rise);
      }
      if(end-begin>rise)volume.setValueAtTime(1,end);
      volume.linearRampToValueAtTime(0,end+blend);
      source.connect(gain).connect(this.bus);
      const node={source,gain,i,begin,end};
      this.nodes.add(node);
      source.onended=()=>{
        source.disconnect();gain.disconnect();
        if(epoch!==this.epoch)return;
        this.nodes.delete(node);
        this.buffers.delete(i);
        // At the end of A, B is playing. Decode and schedule C ~24s early.
        this.arm((i+2)%files.length,end+cue,0,true,epoch);
      };
      source.start(begin,pad+skip+begin-when,end+blend-begin);
    }catch(err){
      if(epoch===this.epoch)this.failed(err);
    }
  }
  start(bus){
    if(this.playing)return;
    this.bus=bus;
    const epoch=++this.epoch;
    const {cue,files}=this.info;
    let i=this.index,skip=this.cursor%cue;
    // The next cue includes 260 ms of the preceding phrase. Use its lead-in
    // when resuming within a single attack, including the final sample.
    if(cue-skip<=.056){i=(i+1)%files.length;skip-=cue}
    const next=(i+1)%files.length;
    for(const key of this.buffers.keys())if(key!==i&&key!==next)this.buffers.delete(key);
    const when=this.ctx.currentTime+.023;
    this.origin=when-this.cursor;
    this.playing=true;
    this.arm(i,when,skip,false,epoch);
    this.arm(next,when+cue-skip,0,true,epoch);
  }
  stop(release){
    if(this.playing){
      this.cursor=this.position;
      this.playing=false;
      this.epoch++;
      const now=this.ctx.currentTime;
      for(const {source,gain,begin} of this.nodes){
        const level=gain.gain;
        if(begin>now)gain.disconnect();
        else{
          if(level.cancelAndHoldAtTime)level.cancelAndHoldAtTime(now);
          else level.cancelScheduledValues(now);
          level.setTargetAtTime(0,now,.012);
        }
        source.stop(now+.082);
      }
      this.nodes.clear();
    }
    if(release)this.buffers.clear();
  }
}
