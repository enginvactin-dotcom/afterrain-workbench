import * as T from 'three';
import {dataTexture} from './assets.js';
import {Flow} from './traffic.js';
import {carriage,bogieOffset,stepLength,speed,lead,departure,railTime} from './route.js';
export const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
export const mod=(x,n)=>((x%n)+n)%n;
const approach=(x,y,d)=>x<y?Math.min(y,x+d):Math.max(y,x-d);
const ease=x=>x*x*(3-2*x);
export const runningTime=departure;

export class Timeline {
  constructor(){
    this.seconds=0;
    this.auto=true;
    this.paused=false;
    this.wet=false;
    this.shower=0;
    this.surface=0;
    this.mist=0;
    this.weatherTime=0;
    this.nextId=0;
    this.meetAt=null;
    this.services=[null,null];
    this.dispatch(0,true,0);
  }
  get phase(){return mod(this.seconds,24)}
  get rain(){return ease(this.shower)}
  get ripples(){return ease(this.surface)}
  dispatch(i,auto=true,age=-lead){
    if((i!==0 && i!==1)||this.services[i])return false;
    this.services[i]={id:++this.nextId,age,auto};
    return true;
  }
  requestMeeting(){
    if(this.meetAt!==null){this.meetAt=null;return 'cancelled'}
    if(this.services.some(s=>s?.together))return 'running';
    this.auto=false;
    const wait=Math.max(0,...this.services.map((s,i)=>s?runningTime[i]-s.age:0));
    this.meetAt=this.seconds+wait;
    if(wait>0)return 'waiting';
    this.startMeeting();
    return 'sent';
  }
  startMeeting(){
    // Both clocks start at the instant the last occupied line clears.
    const age=this.seconds-this.meetAt-lead;
    this.meetAt=null;
    for(let i=0;i<2;i++){
      if(age<runningTime[i]&&this.dispatch(i,false,Math.max(-lead,age)))this.services[i].together=true;
    }
  }
  advance(dt) {
    if(this.paused || !Number.isFinite(dt) || dt<=0)return;
    const t=this.seconds;
    this.seconds+=dt;
    this.weatherTime+=dt;
    const target=Number(this.wet);
    this.shower=approach(this.shower,target,dt/(target?3.4:1.95));
    this.surface=approach(this.surface,target,dt/(target?4.5:8.1));
    this.mist=approach(this.mist,target,dt/(target?6.5:11));
    for (let i=0;i<2;i++) {
      let s=this.services[i];
      if(s){
        s.age+=dt;
        if(s.age>=runningTime[i]-1e-9)this.services[i]=null;
      }
      if(!this.auto)continue;
      const offset=i*12.31-lead;
      const launch=Math.floor((this.seconds-offset)/24)*24+offset;
      if(launch>t && launch<=this.seconds && this.seconds-launch<lead+runningTime[i])this.dispatch(i,true,this.seconds-launch-lead);
    }
    if(this.meetAt!==null&&this.seconds>=this.meetAt&&!this.services.some(Boolean))this.startMeeting();
  }
}

// Each row is one rigid local-to-world transform. The driver, wheels, springs,
// passengers, lamp dimmers and steering were sampled from the evaluated .blend.
const va=new T.Vector3(), vb=new T.Vector3(),qa=new T.Quaternion(),qb=new T.Quaternion(), sc=new T.Vector3();
const up=new T.Vector3(0,1,0),rollAxis=new T.Vector3(1,0,0);
const v3=(buf,idx,v)=>v.fromArray(buf,idx);
export class Animation {
  constructor(d) {
    const {stage, surfaces, motion}=d;
    this.stage=stage;this.d=d;this.motion=motion;
    this.count=stage.nodes.length;
    if(stage.frames*stage.stride!==motion.length)throw Error('动作数据不完整');
    this.actors=Array.from({length:this.count+24+(d.vehicles.length-stage.cars.length)*5},()=>new T.Matrix4());
    this.rows=new Float32Array(this.actors.length*16);
    this.rig=dataTexture(this.rows,4,this.actors.length);
    this.separateChassis();
    this.mat=new Float32Array(surfaces.length*16);
    for (const m of surfaces) {
      this.mat.set([...m.c,m.rough,...m.e,m.strength,m.metal,m.coat,m.opacity,m.tex,m.meters,m.original??m.id,0,0],m.id*16);
    }
    this.materials=dataTexture(this.mat,4,surfaces.length);
    this.strength=new Float32Array(stage.lights.length);
    // Four lamps per slot plus one indicator. Each bin is split into
    // two banks of twenty exact integer bits per highp float component.
    const size=d.vehicles.length;
    this.grid=(size*4+1)*16;
    this.lampData=new Float32Array(this.grid+8*48*48);
    this.lamps=dataTexture(this.lampData,4,this.lampData.length/16);
    this.carData=new Float32Array(8*size);
    this.cars=dataTexture(this.carData,2,size);
    this.rings=d.drips.points.map(p=>new T.Vector4(p[0],p[1],1,p[3]));
    this.fleet=d.vehicles.map(item=>({...item,center:new T.Vector3(),axis:new T.Vector3(),visible:false}));
    this.flow=new Flow(d.seed,d.density);
    this.carFrame={};
    this.listener=new T.Vector3();
    this.onRoad=new Uint8Array(this.count);
    this.rear=[128,129,130,409].map(id=>[id,this.count*10+stage.dimmers.indexOf(id)]);
    for(const item of this.fleet){
      const {i,model,source}=item;
      let frame=0;
      while(frame<stage.frames-1&&motion[stage.stride*frame+source*10+1]<0)frame++;
      item.base=this.refPose(item,i===0?18:i===1?9:frame/24);
      if(!i)item.after=this.refPose(item,15);
      const tyres=item.base.slice(-4);
      item.wheelbase=Math.abs(tyres[0].p.z-tyres[1].p.z);
      item.heading=new T.Quaternion();item.roll=new T.Quaternion();
      item.short=item.base[0].s.z<.97;
      item.cool=[2,9,16,19].includes(model);
      this.onRoad.fill(1,source,source+item.base.length);
    }
    this.train=new Float32Array(4);
    this.frame=[{}, {}, {}];
    this.head=[new T.Vector3(),new T.Vector3()];
    this.last=-1;
  }
  // The Blender underframe contains several cars addressed by one master
  // actor. Assign its components to a rigid coach and two swivelling bogies
  // per vehicle. Keep every connected component on one transform.
  separateChassis(){
    const {stage}=this;
    this.carForBone=new Int16Array(this.count).fill(-1);
    this.coaches=Array.from({length:8},(_,index)=>({
      index,car:index%4,rail:index>>2,a:{},b:{},x:0,d:0,angle:0,
      rigid:this.count+3*index,motion:new T.Matrix4(),
      velocity:new T.Vector4(),center:new T.Vector3()
    }));
    this.velocities=this.coaches.map(c=>c.velocity);
    this.baseInv=[new T.Matrix4(),new T.Matrix4()];
    this.focusRail=[new T.Vector3(),new T.Vector3()];
    for(let j=0;j<2;j++){
      let id=j*4-1;
      for(let n=stage.trains[j]+1;n<this.count&&stage.nodes[n].channel===j+1;n++){
        if(!stage.nodes[n].instance)id++;
        this.carForBone[n]=id;
      }
      if(id!==j*4+3)throw Error('车厢与悬架的层级不一致');
    }
    for(const {q,g} of this.d.rail){
      if(q.group!=='trains')continue;
      const c=this.coaches[4*q.rail+q.car],root=stage.trains[c.rail];
      const {label,position:p}=g.attributes,idx=g.index.array;
      const group=new Int32Array(p.count);
      for(let j=0;j<group.length;j++)group[j]=j;
      const find=i=>{
        while(group[i]!==i){group[i]=group[group[i]];i=group[i]}
        return i;
      };
      for(let j=0;j<idx.length;j+=3){
        if(label.getY(idx[j])!==root)continue;
        const a=find(idx[j]);group[find(idx[j+1])]=a;group[find(idx[j+2])]=a;
      }
      const extents=new Map();
      for(let i=0;i<p.count;i++){
        if(label.getY(i)!==root)continue;
        const j=find(i),x=p.getX(i)-stepLength*c.car,y=p.getY(i);
        const e=extents.get(j)||[100,-100,-100];
        e[0]=Math.min(e[0],x);e[1]=Math.max(e[1],x);e[2]=Math.max(e[2],y);extents.set(j,e);
      }
      for(let i=0;i<p.count;i++){
        if(label.getY(i)!==root)continue;
        const [x,y,h]=extents.get(find(i));
        const axle=h<.998?(y< -4.46?1:x>4.46?2:0):0;
        label.setY(i,c.rigid+axle);
      }
    }
  }
  // Compose the local articulation from the moving part of the clip with
  // each coach chord. Beyond the recorded take there is no underground reset.
  onRails(t){
    const {stage,actors,rows}=this;
    const place=(mat,point,angle,offset)=>{
      mat.makeRotationY(angle);
      mat.setPosition(point.x-Math.cos(angle)*offset,6.045,-point.d+Math.sin(angle)*offset);
    };
    for(let j=0;j<2;j++){
      const first=stage.trains[j],active=t.services[j];
      if(!active){
        for(let k=0;k<4;k++)this.coaches[4*j+k].velocity.set(1000,1000,0,0);
        continue;
      }
      const inv=this.baseInv[j].copy(actors[first]).invert();
      for(let k=0;k<4;k++){
        const c=this.coaches[4*j+k];
        carriage(j,k,this.train[j],c);
        const along=k*stepLength;
        const a=c.rigid;
        place(actors[a],c,c.angle,along);
        place(actors[a+1],c.a,c.a.angle+j*Math.PI,along-bogieOffset);
        place(actors[a+2],c.b,c.b.angle+j*Math.PI,along+bogieOffset);
        for(let n=a;n<a+3;n++)actors[n].toArray(rows,n*16);
        c.center.set(c.x,8,-c.d);
        c.motion.multiplyMatrices(actors[a],inv);
        c.velocity.set(c.x,-c.d,-Math.cos(c.angle)*speed[j],Math.sin(c.angle)*speed[j]);
      }
      for(let n=first+1;n<this.count&&this.carForBone[n]>=0;n++){
        const coach=this.coaches[this.carForBone[n]];
        actors[n].premultiply(coach.motion).toArray(rows,n*16);
      }
      const leadCar=this.coaches[4*j];
      actors[first].copy(actors[leadCar.rigid]).toArray(rows,first*16);
      this.focusRail[j].copy(this.coaches[4*j+1].center).lerp(this.coaches[4*j+2].center,.5);
    }
  }
  sample(sec,slot) {
    const f=mod(sec,24)*24, a=Math.floor(f)%576, v=this.stage.stride;
    slot.a=a*v;slot.b=((a+1)%576)*v;slot.f=f-Math.floor(f);
  }
  refPose(item,second){
    const {motion:m,stage}=this;
    const rot=new T.Quaternion(),origin=new T.Vector3(),pose=[];
    for(let j=0;j<(item.i===0?6:5);j++){
      const a=stage.stride*Math.round(second*24)+(item.source+j)*10;
      const p=new T.Vector3().fromArray(m,a),q=new T.Quaternion().fromArray(m,a+3).normalize();
      if(!j){origin.copy(p);rot.copy(q).invert()}
      const part={p:p.sub(origin).applyQuaternion(rot),q:q.premultiply(rot),s:new T.Vector3().fromArray(m,a+7)};
      if(j>=(item.i===0?2:1)){
        // A feeder car can FIRST appear halfway round a corner. Extract
        // only the spin around its axle, never the steering of that frame.
        // Undo the elliptical scale produced by decomposing parent stretch.
        const a=part.q;
        a.set(a.x,0,0,a.w).normalize();
        part.front=part.p.z*(item.i?-1:1)<0;
        part.s.set(pose[0].s.x,1,1);
      }
      pose.push(part);
    }
    return pose;
  }
  setVehicle(item){
    const {motion:m,stage}=this;
    const {i:k,actor,visible,clip}=item;
    if(visible&&clip!==null){
      const slot=this.carFrame;
      this.sample(clip,slot);
      for(let j=actor;j<actor+item.base.length;j++){
        const a=slot.a+10*j,b=slot.b+10*j;
        va.fromArray(m,a).lerp(vb.fromArray(m,b),slot.f);
        qa.fromArray(m,a+3).slerp(qb.fromArray(m,b+3),slot.f).normalize();
        sc.fromArray(m,a+7).lerp(vb.fromArray(m,b+7),slot.f);
        this.actors[j].compose(va,qa,sc).toArray(this.rows,16*j);
      }
      const a=slot.a+10*actor,b=slot.b+10*actor;
      item.speed=Math.hypot(m[b]-m[a],m[b+2]-m[a+2])*24;
    }else{
      const pose=k===0&&item.x< -3?item.after:item.base;
      const yaw=visible?item.yaw:0;
      const turn=item.heading.setFromAxisAngle(up,yaw);
      const wheel=item.roll.setFromAxisAngle(rollAxis,item.travel*(k===0?-1:1)/.32);
      const at=item.center.set(visible?item.x:0,visible?.002:-1000,visible?-item.d:0);
      for(let j=0;j<pose.length;j++){
        const part=pose[j];
        va.copy(part.p).applyQuaternion(turn).add(at);
        qa.copy(turn);
        if(part.front&&item.curve){
          // Ackermann steering. The cab's forward axis is local -Z.
          // The outside front wheel follows a slightly wider circle.
          const radius=1-part.p.x*item.curve*(k?1:-1);
          const steer=Math.atan2(item.wheelbase*item.curve,radius);
          qa.multiply(qb.setFromAxisAngle(up,steer));
        }
        qa.multiply(part.q);
        if(j>=pose.length-4)qa.multiply(wheel);
        this.actors[actor+j].compose(va,qa,part.s).toArray(this.rows,16*(actor+j));
      }
    }
    const mat=this.actors[actor];
    item.center.setFromMatrixPosition(mat);
    item.axis.setFromMatrixColumn(mat,2).normalize();
  }
  lights(item){
    const {i,brake:b,clip}=item;
    const m=this.mat;
    if(i===0){
      const slot=this.carFrame;
      this.sample(clip??14.9,slot);
      const f=slot.f;
      for(const [id,offset] of this.rear){
        m[id*16+7]=this.motion[slot.a+offset]*(1-f)+this.motion[slot.b+offset]*f;
      }
      item.flash=item.turn?m[409*16+7]/12.5:0;
      m[409*16+7]=Math.max(.04,item.flash*12.5);
    }else{
      const [a,c,d,e]=item.rear;
      if(item.model<=3){
        m[a]=1.56+10.12*b;m[c]=.027+8.85*b;
      }else{
        m[a]=.018+9.*b;m[c]=.011+10.71*b;
        m[d]=1.66+14.61*b;m[e]=.87+10.48*b;
      }
    }
  }
  // A compact visible list serves both the car shadows and beam blockers.
  // Point/spot data use the original local headlamp positions and colours.
  lightTable(){
    const buf=this.carData,table=this.lampData;
    const grid=this.grid;
    table.fill(0,grid);
    let n=0,k=0;
    for(const item of this.fleet){
      if(!item.visible)continue;
      const {i,center:p,axis:d,lightGate:g}=item;
      const owner=k/8;
      buf[k++]=p.x;buf[k++]=p.z;buf[k++]=d.x;buf[k++]=d.z;
      buf[k++]=i===0?2.4:item.short?2.04:2.2;buf[k++]=.87;buf[k++]=1;buf[k++]=g;
      const first=n;
      const metadata=owner*16+12;
      table[metadata]=first;table[metadata+1]=0;
      const dist=this.listener.distanceTo(p);
      const power=g*(1-ease(clamp((dist-83)/46)));
      if(power<.001)continue;
      const a=this.actors[i===0?item.actor+1:item.actor];
      const emit=(x,y,z,red,green,blue,energy,radius,dx,dy,dz)=>{
        if(energy<.001)return;
        const h=n++*16,b=this.lampData;
        va.set(x,y,z).applyMatrix4(a);vb.set(dx,dy,dz).transformDirection(a);
        b[h]=va.x;b[h+1]=va.y;b[h+2]=va.z;b[h+3]=energy*power;
        b[h+4]=red;b[h+5]=green;b[h+6]=blue;b[h+7]=radius;
        b[h+8]=vb.x;b[h+9]=vb.y;b[h+10]=vb.z;b[h+11]=owner;
      };
      const ref=this.stage.lights[i===0?35:item.short?(item.cool?44:47):40];
      for(const sign of [-1,1]){
        const gain=i===0?88:item.short?(item.cool?47:42):35;
        emit(ref.p[0]*sign,ref.p[1],ref.p[2],ref.rgb[0],ref.rgb[1],ref.rgb[2],
          gain,ref.size[0],sign*Math.abs(ref.dir[0]),ref.dir[1],ref.dir[2]);
        emit(.59*sign,.729,i===0?2.44:item.short?-2.03:-2.245,1,.021,.003,
          i===0?.58+3.788*item.brake:.48+2.88*item.brake,.24,0,-.27,i===0?.96:-.96);
      }
      if(i===0&&item.flash>.003)emit(-.69,.78,2.43,1,.27,0,4*item.flash,.13,-.22,-.4,.89);
      table[metadata+1]=n-first;
    }
    this.carCount=k/8;this.lampCount=n;
    // Conservative influence volumes in metres. The first channel lists
    // contact shadows, the second road lighting, the third body reflections.
    // A 20-bit mask is exact in highp. Include the lamp offsets and the
    // radius of the largest car, so no edge moves as the camera crosses a cell.
    for(let id=0;id<this.carCount;id++){
      const bit=1<<(id%20),bank=id>=20?48:0,meta=id*16+12,lit=table[meta+1]>0;
      const x=buf[id*8],z=buf[id*8+1];
      const i=Math.floor(x/16)+24,j=Math.floor(z/16)+24,r=3;
      for(let iz=j-r;iz<=j+r;iz++){
        const dz=Math.max(0,Math.abs((iz-23.5)*16-z)-8);
        for(let ix=i-r;ix<=i+r;ix++){
          const dx=Math.max(0,Math.abs((ix-23.5)*16-x)-8);
          const at=grid+4*(iz*96+bank+ix),d2=dx*dx+dz*dz;
          if(dx<4.61&&dz<15.14)table[at]+=bit;
          // A shop beam is shorter than 40 m. Add the longest corner
          // radius of a car to include every possible occluder.
          if(d2<44*44)table[at+3]+=bit;
          if(!lit)continue;
          if(d2<26*26)table[at+1]+=bit;
          if(d2<38*38)table[at+2]+=bit;
        }
      }
      let block=0,high=0;
      if(lit)for(let j=0;j<this.carCount;j++){
        if(j===id)continue;
        const dx=buf[j*8]-x,dz=buf[j*8+1]-z;
        if(dx*dx+dz*dz<30*30){
          if(j<20)block|=1<<j;
          else high|=1<<(j-20);
        }
      }
      table[meta+2]=block;table[meta+3]=high;
    }
    buf.fill(0,k);
    this.cars.needsUpdate=this.lamps.needsUpdate=true;
  }
  apply(t){
    const {stage,motion:m,frame}=this;
    const f=t.phase;
    this.sample(f,frame[0]);
    this.flow.sample(t.seconds,this.fleet);
    for(let j=0;j<2;j++){
      const s=t.services[j];
      this.sample(clamp(s?.age??0,-.35,j?11.63:12.18)+j*12.31,frame[j+1]);
      this.train[j]=s?railTime(j,s.age):500;
      this.train[j+2]=s?1:0;
    }
    for(let i=0;i<this.count;i++){
      if(this.onRoad[i])continue;
      const c=stage.nodes[i].channel;
      const slot=frame[c];
      const a=slot.a+10*i,b=slot.b+10*i;
      const mat=this.actors[i];
      if(c&&!t.services[c-1]){
        mat.makeTranslation(0,-1000,0);
      }else{
        const p=v3(m,a,va),q=v3(m,b,vb);
        // Never interpolate through a discontinuous hidden handoff.
        const k=p.distanceToSquared(q)>6.25?Number(slot.f>=.5):slot.f;
        p.lerp(q,k);
        qa.fromArray(m,a+3).slerp(qb.fromArray(m,b+3),k).normalize();
        sc.fromArray(m,a+7).lerp(vb.fromArray(m,b+7),k);
        mat.compose(p,qa,sc);
      }
      mat.toArray(this.rows,i*16);
    }
    this.onRails(t);
    this.rig.needsUpdate=true;
    for(let i=0;i<2;i++)this.head[i].setFromMatrixPosition(this.actors[stage.trains[i]]);
    let z=this.count*10;
    const sample=()=>{let j=z++,q=frame[0];return m[q.a+j]*(1-q.f)+m[q.b+j]*q.f};
    for(const id of stage.dimmers)this.mat[16*id+7]=sample();
    for(let i=0;i<stage.lights.length;i++)this.strength[i]=sample();
    for(let i=0;i<this.rings.length;i++){
      const hits=this.d.drips.times[i];
      let age=24;
      for(const v of hits)age=Math.min(age,mod(f-v,24));
      this.rings[i].z=Math.min(2,age);
    }
    for(const item of this.fleet){
      if(!item.visible)continue;
      this.setVehicle(item);this.lights(item);
    }
    this.materials.needsUpdate=true;
    this.lightTable();
    this.last=t.seconds;
  }
}
