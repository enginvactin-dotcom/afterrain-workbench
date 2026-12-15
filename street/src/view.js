import * as T from 'three';
import {clamp} from './time.js';

export const stations=['街口','桥下','转角','高架','回望','灯巷','店前','屋顶','线旁','东街'];
export const keys=['street','west','corner','rail','return','lantern','hinode','roof','lineside','east'];
const radians=Math.PI/180;
const ranges=[
  // yaw, pitch up/down, lateral, fore/aft, wide and tele as fractions of the actual lens
  [17,12,9,.63,1.32,.591,1.88],
  [11,5,5,.91,.76,.645,1.57],
  [19,11,9,1.22,1.28,.776,1.85],
  [14,7.1,9,1.11,1.21,.665,1.83],
  [22,8.7,11,1.42,1.74,.673,2.04],
  [24,14,12,1.01,.82,.741,2.16],
  [25,13,11,.804,.518,.695,2.09],
  [24,13,13,1.62,1.67,.759,1.87],
  [19,10,9,1.08,.85,.819,2.17],
  [23,13,11,.609,2.34,.702,2.08]
];
// The first four gates are loaded unaltered from the .blend and lenses.py.
// Additional gates use the same 36 mm sensor and Blender world convention.
const gates=[
  [-.64,54.73,3.124,-177.39,1.24,41.42,23.6,5.62],
  [-3.975,28.215,1.758,-62.21,3.618,30.65,11.67,5.26],
  [4.314,27.67,1.788,59.84,3.53,31.12,13.3,5.67],
  [3.672,70.96,19.22,164.33,-25.7,31.24,23.11,6.15],
  [-3.63,45.69,11.86,-28.58,-9.97,30.58,14.66,6.06],
  [-.023,2.02,1.79,-179.5,7.5,32.14,21.9,5.54]
];
const sun=new T.Vector3(.028,.1228,-1).normalize();
const tmp=new T.Vector3(), offset=new T.Quaternion();
const blank=()=>({x:0,z:0,yaw:0,pitch:0,zoom:1});

export class View {
  constructor(stage){
    this.stage=stage;
    gates.forEach(([x,d,h,yaw,pitch,lens,focus,fstop],j)=>{
      const name=stations[4+j];
      stage.cameras[keys[4+j]]={name,lens,focus,fstop,position:[x,d,h],
        rotation:[(90+pitch)*radians,0,yaw*radians],shift:[0,0]};
    });
    this.camera=new T.PerspectiveCamera(30,16/9,.45,510);
    this.sunUV=new T.Vector3();
    this.base=new T.Quaternion();
    this.center=new T.Vector3();
    this.right=new T.Vector3();
    this.forward=new T.Vector3();
    this.focuses=keys.map(blank);
    this.index=0;
    this.aspect=16/9;
    this.pendingKeys=new Set();
    this.activate(0);
  }
  get lens(){return this.ref.lens*this.current.zoom}
  get ref(){return this.stage.cameras[keys[this.index]]}
  get goal(){return this.focuses[this.index]}
  get bounds(){return ranges[this.index]}
  activate(i) {
    this.index=i;
    const {position:p,rotation:r}=this.ref;
    this.base.setFromEuler(new T.Euler(...r,'ZYX')).premultiply(offset.setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI*.5));
    this.center.set(p[0],p[2],-p[1]);
    this.right.set(1,0,0).applyQuaternion(this.base);
    this.right.y=0;this.right.normalize();
    this.forward.set(this.right.z,0,-this.right.x);
    this.current={...this.goal};
    this.update(0,true);
  }
  reset(snap=false){
    Object.assign(this.goal,blank());
    if(snap)this.update(0,true);
  }
  orient(dx,dy) {
    const speed=40*(60.9/this.lens);
    this.goal.yaw+=dx*speed;
    this.goal.pitch+=dy*speed;
    this.limit();
  }
  pan(dx,dz) {
    this.goal.x+=dx;this.goal.z+=dz;this.limit();
  }
  zoom(k){this.goal.zoom*=k;this.limit()}
  limit() {
    const a=this.goal,[yaw,up,down,x,z,wide,long]=this.bounds;
    a.x=clamp(a.x,-x,x);a.z=clamp(a.z,-z,z);
    // The rooftop extends farther to the right over the planted footpath.
    a.yaw=clamp(a.yaw,this.index===7?-49:-yaw,yaw);a.pitch=clamp(a.pitch,-down,up);
    a.zoom=clamp(a.zoom,wide,long);
  }
  update(dt,snap=false) {
    const key=(a,b)=>+(this.pendingKeys.has(a)||this.pendingKeys.has(b));
    const dx=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft');
    const dz=key('KeyW','ArrowUp')-key('KeyS','ArrowDown');
    const delta=Math.min(.075,dt);
    if(dx||dz)this.pan(dx*delta*.823,dz*delta*.88);
    let moved=false;
    for(const k in this.current){
      const diff=this.goal[k]-this.current[k];
      if(diff!==0){
        moved=true;
        this.current[k]+=(snap||Math.abs(diff)<1.e-5?1:1-Math.exp(-delta*13.5))*diff;
      }
    }
    const c=this.camera,a=this.current,ref=this.ref;
    c.position.copy(this.center).addScaledVector(this.right,a.x).addScaledVector(this.forward,a.z);
    // Ease the last part of a dolly near the live traffic lanes. Keep the
    // near plane and the largest service van on opposite sides of the curb.
    const safe=(dir,limit)=>{
      const over=c.position.x*dir-limit;
      if(over>-.14)c.position.x=dir*(limit-.14*Math.exp(-1.-over/.14));
      c.near=.252;
    };
    c.near=this.index===2?.218:.45;
    if(this.index===0)safe(1,1.343);
    if(this.index===5)safe(1,-3.618);
    if(this.index===6)safe(-1,-3.689);
    if(this.index===9)safe(-1,.367);
    c.quaternion.copy(this.base);
    c.rotateOnWorldAxis(tmp.set(0,1,0),a.yaw*radians);
    c.rotateX(a.pitch*radians);
    c.updateMatrixWorld(true);
    // Keep a 36 x 20.25 mm imaging gate at 16:9. Expand the shorter dimension
    // only a little on mobile, and crop the rest around the optical centre.
    const ar=this.aspect;
    const w=Math.min(this.index===2?1:1.16,Math.pow(ar*9/16,.26));
    const v=Math.min(.747,w/ar);
    const h=v*ar;
    const width=Math.min(h,1.16);
    const height=width/ar;
    const size=c.near*this.stage.sensor/this.lens;
    const sx=ref.shift[0]*Math.min(1,Math.pow(width,.49));
    const sy=ref.shift[1]*Math.min(1,height/.5625);
    c.aspect=ar;
    c.fov=2*Math.atan(height*18/this.lens)/radians;
    c.projectionMatrix.makePerspective(size*(sx-width*.5),size*(sx+width*.5),
      size*(sy+height*.5),size*(sy-height*.5),c.near,c.far);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.sunUV.copy(sun).add(c.position).project(c);
    this.sunUV.set(.5+.5*this.sunUV.x,.5+.5*this.sunUV.y,.0035*c.projectionMatrix.elements[0]);
    if(sun.dot(tmp.set(0,0,-1).applyQuaternion(c.quaternion))<.08)this.sunUV.set(-4,-4,.001);
    return moved;
  }
}
