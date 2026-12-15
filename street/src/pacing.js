// Keep the display cadence independent of the railway clock. Averages
// alone can hide repeated 35–45 ms intervals, especially on a busy GPU.
// Give startup and allocation outliers a small, bounded contribution.
export class Pacing {
  constructor(mobile){
    this.ceiling=mobile?1:2;
    this.grade=mobile?0:2;
    this.recover=16;
    this.reset();
  }
  reset(){
    this.skip=.75;
    this.slow=this.fast=this.n=this.time=this.late=this.thirty=0;
  }
  sample(delta,limit=60){
    if(delta<=0||!Number.isFinite(delta))return false;
    if(this.skip>0){this.skip-=Math.min(.10,delta);return false}
    this.n++;
    this.time+=Math.min(delta,.080);
    if(delta>(limit===30?.046:.0315))this.late++;
    if(Math.abs(delta-1/30)<.0008)this.thirty++;
    if(this.time<1.20)return false;
    const seconds=this.time,hz=this.n/seconds;
    const capped=this.thirty>.94*this.n;
    const taxed=!capped&&(hz<(limit===30?26:this.grade===2?41:34)||this.late>this.n*.22);
    this.slow=taxed?this.slow+1:0;
    this.fast=hz>54&&this.late<.04*this.n?this.fast+seconds:0;
    this.n=this.time=this.late=this.thirty=0;
    if(this.grade>0&&this.slow>=2){
      this.grade--;
      this.reset();
      // A repeated failed promotion is expensive. Back off until the
      // machine has sustained a substantially longer run of fast frames.
      this.recover=Math.min(122,this.recover*1.75);
      return true;
    }
    if(this.grade<this.ceiling&&this.fast>=this.recover){
      this.grade++;
      this.reset();
      return true;
    }
    return false;
  }
}

// Schedule against display timestamps, not the previous GPU completion.
// Keep fractional remainders for 90/120/144 Hz displays. A late frame
// never causes a burst of catch-up draws or a second simulation step.
export class FrameLimit {
  constructor(rate=60){this.set(rate)}
  set(rate){
    this.rate=rate===30?30:60;
    this.period=1000/this.rate;this.next=null;
  }
  due(now){
    if(this.next!==null&&now+.64<this.next)return false;
    if(this.next===null||now-this.next>=this.period-.64)this.next=now;
    this.next+=this.period;
    return true;
  }
}
