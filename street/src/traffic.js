// World units are metres. d increases from the street camera towards the sun.
// Only the lights keep a 24 s period. A wave owns a deterministic reservation
// in each lane, including the approach and the whole exit beyond the junction.
// The same clock value is valid on a moving camera, after a pause or on a seek.
const period=24;
// Twenty additional placements use the same packed bodies and textures.
// Each has an independent pose, stop lamp circuit and spatial audio source.
export const extraModels=[8,12,17,14,5,16,2,7,18,3,9,4,15,11,13,19,6,10,17,8];
export const fleetSize=20+extraModels.length;
const wrap=(x,n)=>(x%n+n)%n;
const unit=x=>Math.min(1,Math.max(0,x));
const ramp=x=>unit(x)**2*(3-2*unit(x));
function dice(seed,cycle,channel){
  let x=seed^Math.imul(cycle+1024,0x9e3779b9)^Math.imul(channel+733,0x85ebca6b);
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/4294967296;
}
function cabAt(seed,index){
  const block=Math.floor(index/5);
  return index===block*5+(block===0?0:Math.floor(2*dice(seed,block,41)));
}
// The five columns are the probabilities for levels 1 to 5. A higher
// setting admits a superset of the same trips. It never changes a speed,
// a stop, or a vehicle that is already passing the camera.
export const trafficNames=['静街','稀疏','舒缓','日常','繁忙','晚高峰'];
export const normalTraffic=3;
export const trafficKey='afterrain.traffic.v1';
const admission={
  north:[.36,.74,.929,.981,1],
  south:[.402,.724,.914,.975,1],
  across:[.247,.496,.834,.934,1],
  second:[0,0,.624,.799,1],
  paired:[0,0,.442,.697,1],
  far:[.392,.807,.932,.974,1],
  distant:[.14,.612,.783,.876,1]
};
function minLevel(type,value){
  return 1+admission[type].findIndex(p=>value<p);
}
function plan(seed,index){
  const r=k=>dice(seed,index,k);
  const cab=cabAt(seed,index),after=cabAt(seed,index-1);
  const sign=r(19)<.5?1:-1;
  const late=after&&sign===1;
  const north=cab||index===-1?1:minLevel('north',r(0));
  const south=index===-1?6:index===0?1:minLevel('south',r(1));
  const across=index===0?1:minLevel('across',r(2));
  const offset=index===0?0:r(5)*1.155;
  // Keep space for two or three followers, including the second stop.
  // No extra vehicle may enter the junction on amber to fill a quota.
  const nv=cab?8.63:8.63+1.87*r(6),sv=10.36+.873*r(13);
  const nStop=r(8)<.63,na=-2.34+7.74*r(9),nd=8.17+1.08*r(10);
  const pass=9.85+2.02*r(11);
  const pull=.686+.169*r(30),rolling=1.397+.391*r(32);
  // Split the interval into four possible crossings. Leave the approach
  // clear when the previous cab has merged from the opposite direction.
  let bTime=-4.647+.958*r(20),bPair=3.68+.952*r(29);
  let bThird=-2.14+1.067*r(43),bFourth=.722+1.243*r(44);
  if(index===0)[bTime,bPair,bThird,bFourth]=[4.04,-.416,-3.846,1.803];
  else if(late)bTime=1.18+3.38*r(20);
  else{
    if(r(33)<.493)[bTime,bPair]=[bPair,bTime];
    if(r(47)<.457)[bTime,bThird]=[bThird,bTime];
    if(r(48)<.453)[bPair,bFourth]=[bFourth,bPair];
  }
  const pace=n=>7.692+1.468*dice(seed,n,21);
  // Do not catch a cab that has just merged into the same western lane.
  const bv=after&&sign<0?Math.min(pace(index),pace(index-1)+.321):pace(index);
  const fTime=index===-1?22.92:15.16+7.78*r(23);
  const fExtra=15.01+7.9*r(24);
  const q={index,cab,offset,nLane:-1.875-.219*r(7),sLane:1.82+.316*r(14),
    sSpeed:sv,sStop:r(15)<.59,sArrival:-4.34+4.93*r(16),sDepart:1.98+.935*r(17),
    sPass:4.45+1.416*r(18),
    bSign:sign,bTime,bPair,bThird,bFourth,bSpeed:bv,bLane:.19*r(27)-.095,
    fSign:r(22)<.5?1:-1,fTime,fExtra,fRate:10.774+.84*r(25),fRateB:8.31+2.42*r(26)};
  const initial=26.14+1.37*r(12);
  const stopPlan=(at,leave,wait,line,atSpeed,clear)=>{
    const cross=wait?leave+2.41+(32.83-line)/nv:atSpeed;
    const distant=100.13-(23.36-line);
    return {at,leave,wait,line,cross,distant,
      arrive:cross+(distant-32.83)/nv+1.78,clear,v:nv};
  };
  // A release delay is measured from the start of the preceding car,
  // whereas a rolling headway is measured at the centre of the crossing.
  q.out=[stopPlan(na,nd,nStop,23.36,pass,initial)];
  for(let j=1;j<4;j++){
    const line=23.36-6.55*j;
    q.out.push(cab?stopPlan(5.18+offset+1.42*(j-1),10.18+offset+pull*(j-1),true,line,0,initial+1.34+pull*(j-1)):
      stopPlan(na+1.426*j,nd+pull*j,nStop,line,pass+rolling*j,initial+pull*j));
  }
  const sDelay=.652+.14*r(49),sCruise=1.322+.302*r(50);
  q.into=[];
  for(let j=0;j<3;j++){
    const opening=index===0,v=opening?9.34:sv,wait=opening||q.sStop;
    const line=(opening?-41.457:-116.16)-j*6.55;
    const at=(opening?3.42:q.sArrival)+j*1.43,leave=(opening?9:q.sDepart)+sDelay*j;
    const pass=q.sPass+sCruise*j;
    const cross=wait?leave+2.41+(-32.83-line)/v:pass+(107.58-32.83)/v;
    q.into.push({v,wait,line,at,leave,pass,cross});
  }
  // Only uncommitted trips respond to a slider change. Downstream queue
  // positions are owned by their predecessors, even during a rapid scrub.
  const admission=(level,at)=>({level,at:at+index*period});
  const extra=k=>r(k)<.45?4:5;
  let level=north;
  for(const [j,p] of q.out.entries()){
    const commit=p.wait?p.at-1.78-(p.line+56)/nv:p.cross-(32.83+56)/nv;
    if(j){
      const gate=j===1?(index===0?3:minLevel('second',r(28))):j===2?extra(34):5;
      level=Math.max(level,gate);
      const atFar=p.clear+2.41+(107.58-p.distant)/nv;
      if(p.cross>16.11||atFar>35.09||j===3&&r(35)<.145)level=6;
    }
    p.entry=admission(level,cab&&!j?offset-12.48:commit);
  }
  level=south;
  for(const [j,p] of q.into.entries()){
    if(j)level=Math.max(level,j===1?(r(36)<.793?4:5):5);
    if(p.cross>16.11||j===2&&index!==0&&r(37)<.086)level=6;
    p.entry=admission(level,index===0?-18:p.wait?p.at-1.78-(167+p.line)/sv:p.pass-60/sv);
  }
  q.b=admission(across,bTime-88/bv);
  const paired=late?6:Math.max(across,minLevel('paired',r(31)));
  q.b2=admission(paired,bPair-88/bv);
  q.b3=admission(Math.max(paired,extra(38)),bThird-88/bv);
  q.b4=admission(late||r(39)<.259?6:5,bFourth-88/bv);
  q.f=admission(index===-1||index===0?1:minLevel('far',r(3)),fTime-83/q.fRate);
  q.f2=admission(cab?minLevel('distant',r(4)):6,fExtra-83/q.fRateB);
  return q;
}

// A quadratic brake, dwell and restart. The position and its derivative
// agree with both cruise tangents. Acceleration does not depend on frame rate.
function stop(t,s,point,arrive,leave,v,brake=3.56,pull=4.82){
  const a=t-arrive,b=t-leave;
  s.brake=ramp((a+brake+.12)/.22)*(1-ramp((b+.18)/.24));
  if(a<=-brake){s.speed=v;return point+v*(a+brake/2)}
  if(a<0){s.speed=-a/brake*v;return point-a*a*v/(2*brake)}
  if(b<=0){s.speed=0;return point}
  if(b<pull){s.speed=b/pull*v;return point+b*b*v/(2*pull)}
  s.speed=v;return point+v*(b-pull/2);
}
function free(s,t,point,at,v){
  s.speed=v;s.brake=0;
  return point+(t-at)*v;
}
function set(s,x,d,yaw,travel,route,gate=1){
  if(gate<=0)return;
  s.x=x;s.d=d;s.yaw=yaw;s.travel=travel;s.route=route;
  s.visible=true;s.lightGate=gate;
}
// Quintic lateral transitions have zero curvature on either straight.
// Steering uses d(heading)/d(distance), independent of frame time or speed.
function offset(k){return k*k*k*(10+k*(-15+6*k))}
function slope(k){return 30*k*k*(1-k)*(1-k)}
function curve(k,width,shift,slope){
  return shift*60*k*(1-k)*(1-2*k)/(width*width*(1+slope*slope)**1.5);
}
function main(s,d,lane,sign){
  const k=unit((Math.abs(d)-5.9)/17.7);
  const shift=sign<0?2.774-lane:0;
  const x=lane+shift*(1-offset(k));
  const tangent=-Math.sign(d)*shift*slope(k)/17.7;
  const yaw=(sign>0?Math.PI:0)-Math.atan(tangent);
  s.curve=curve(k,17.7,shift*sign,tangent);
  set(s,x,d,yaw,sign*d,sign>0?'out':'in',ramp((d+252)/39)*ramp((328-d)/40));
}
function branch(s,x,sign,center,travel){
  // The original entrance is a single car wide for the first 15 metres.
  const k=unit((Math.abs(x)-15.65)/16.7);
  const shift=32.83+sign*1.36-center;
  const d=center+shift*offset(k);
  const tangent=Math.sign(x)*shift*slope(k)/16.7;
  const yaw=sign*Math.PI/2+Math.atan(tangent)+(s.i===0?Math.PI:0);
  s.curve=curve(k,16.7,shift*sign,tangent);
  set(s,x,d,yaw,travel,s.i===0?'turn':'lane',ramp((241-Math.abs(x))/32));
}
function back(s,t,sign,v){
  const x=t*v*sign;
  s.speed=v;
  set(s,x,107.58+sign*1.31,sign*Math.PI/2,x*sign,'far',ramp((212-Math.abs(x))/27));
}

function outbound(a,t,p,lane,gate){
  if(!gate||t<=-37||t>=64)return;
  let d;
  if(t>=p.arrive-3.56)d=stop(t,a,p.distant,p.arrive,p.clear,p.v);
  else if(p.wait)d=stop(t,a,p.line,p.at,p.leave,p.v);
  else d=free(a,t,32.83,p.cross,p.v);
  main(a,d,lane,1);
  if(a.visible)a.lightGate*=gate;
}
function crossing(a,q,t,at,gate){
  const dx=(t-at)*q.bSpeed;
  if(!gate||Math.abs(dx)>=241)return;
  a.speed=q.bSpeed;
  branch(a,dx*q.bSign,q.bSign,32.89+q.bLane,dx);
  if(a.visible)a.lightGate*=gate;
}

export class Flow {
  constructor(seed=184037,density=normalTraffic){
    this.seed=seed>>>0;
    this.current=NaN;
    this.slots=[];
    this.initial=density;
    this.density=density;
    this.changes=[];
    // Cycle each lane only after the entire previous trip has left the map.
    const pool=[2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19];
    for(let j=pool.length-1;j>0;j--){
      const k=Math.floor(dice(this.seed,j,61)*(j+1));
      [pool[j],pool[k]]=[pool[k],pool[j]];
    }
    this.n=pool.slice(0,4);this.n2=pool.slice(4,8);
    this.s=[1,...pool.slice(8,10)];
    this.b=pool.slice(10,13);this.b2=pool.slice(13,16);
    this.f=pool.slice(16,18);
    this.out=[this.n,this.n2,[20,21,22,23],[24,25,26,27]];
    this.into=[this.s,[28,29,30],[31,32,33]];
    this.b3=[34,35,36];this.b4=[37,38,39];
  }
  setDensity(value,seconds=0){
    if(!Number.isFinite(value))return;
    const level=Math.max(0,Math.min(trafficNames.length-1,Math.round(value)));
    if(this.density===level)return;
    this.density=level;
    while(this.changes.length&&this.changes[0].at<seconds-102)
      this.initial=this.changes.shift().level;
    if(this.changes.at(-1)?.at===seconds)this.changes.pop();
    this.changes.push({at:seconds,level});
  }
  weight(slot,t){
    let target=+(this.initial>=slot.level),start=target,at=-Infinity;
    for(const c of this.changes){
      if(c.at>t||c.at>slot.at)break;
      const next=+(c.level>=slot.level);
      if(next===target)continue;
      // Continue a partially completed fade when scrubbing the slider.
      start+=(target-start)*ramp((c.at-at)/2.41);
      at=c.at;target=next;
    }
    return start+(target-start)*ramp((t-at)/2.41);
  }
  sample(seconds,fleet){
    const phase=Math.floor(seconds/period);
    if(phase!==this.current){
      this.current=phase;
      this.slots=Array.from({length:7},(_,j)=>plan(this.seed,phase+j-3));
    }
    for(const s of fleet){
      s.route='';s.speed=0;s.brake=0;s.travel=0;
      s.lightGate=0;s.visible=false;s.clip=null;s.turn=0;s.curve=0;
    }
    for(const q of this.slots){
      const n=q.index,t=seconds-n*period;
      const north=this.weight(q.out[0].entry,seconds);
      if(q.cab&&north&&t>=-36&&t<=52){
        const a=fleet[0],u=t-q.offset;
        if(u>=-6&&u<=15){
          // Use the six original Blender transforms (springs, body and axles).
          a.clip=u;a.visible=true;a.route='turn';a.lightGate=1;
          a.brake=ramp((u+4.81)/.33)*(1-ramp((u-7.83)/.15));
          a.turn=u>5.13&&u<13.97?1:0;
        }else if(u< -6){
          const dx=(u+6)*8.63,d=dx-3.1079;
          if(d> -252){
            a.speed=8.63;
            set(a,-2.042,d,.009*ramp((d+13)*.1),dx,'turn',ramp((d+252)/39));
          }
        }else{
          const b=u-15,k=Math.min(b,3.05),acc=(q.bSpeed-5.295)/3.05;
          const dx=5.295*b+acc*k*(b-k*.5);
          if(dx<229){
            a.speed=5.295+acc*k;
            branch(a,-12.24723-dx,-1,32.844,dx);
          }
        }
        if(a.visible)a.lightGate*=north;
      }else if(!q.cab){
        outbound(fleet[this.n[wrap(n,4)]],t,q.out[0],q.nLane,north);
      }
      for(let j=1;j<4;j++){
        const path=q.out[j],slots=this.out[j];
        outbound(fleet[slots[wrap(n,4)]],t,path,q.nLane,this.weight(path.entry,seconds));
      }
      if(t> -28&&t<47)for(let j=0;j<3;j++){
        const p=q.into[j],south=this.weight(p.entry,seconds);
        if(!south)continue;
        const a=fleet[this.into[j][wrap(n,3)]];
        if(n===0&&!j&&t<=9){
          a.visible=true;a.route='in';a.lightGate=1;
          a.clip=Math.max(0,t);a.brake=ramp((t+.15)/.34)*(1-ramp((t-8.82)/.18));
        }else{
          const z=p.wait?stop(t,a,p.line,p.at,p.leave,p.v):free(a,t,-107.58,p.pass,p.v);
          main(a,-z,n===0?2.112:q.sLane,-1);
          if(n===0&&!j)a.travel-=p.line; // keep the roll phase at the clip exit
        }
        if(a.visible)a.lightGate*=south;
      }
      crossing(fleet[this.b[wrap(n,3)]],q,t,q.bTime,this.weight(q.b,seconds));
      crossing(fleet[this.b2[wrap(n,3)]],q,t,q.bPair,this.weight(q.b2,seconds));
      crossing(fleet[this.b3[wrap(n,3)]],q,t,q.bThird,this.weight(q.b3,seconds));
      crossing(fleet[this.b4[wrap(n,3)]],q,t,q.bFourth,this.weight(q.b4,seconds));
      const f=this.weight(q.f,seconds);
      if(f&&Math.abs(t-q.fTime)*q.fRate<212){
        const a=fleet[this.f[wrap(n,2)]];
        back(a,t-q.fTime,q.fSign,q.fRate);a.lightGate*=f;
      }
      const other=this.weight(q.f2,seconds);
      if(other&&Math.abs(t-q.fExtra)*q.fRateB<212){
        const a=fleet[this.n[wrap(n,4)]];
        back(a,t-q.fExtra,-q.fSign,q.fRateB);a.lightGate*=other;
      }
    }
    return fleet;
  }
}
