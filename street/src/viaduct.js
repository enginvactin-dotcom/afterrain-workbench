import * as T from 'three';
import {station,centreDistance,direction,midway,C,S} from './route.js';

// Cross-section sweeps share exact edges between samples. These are ordinary
// indexed triangles, including the rail web, polished running face and foot.
class Beams {
  constructor(site,side){
    this.site=site;this.side=side;
    this.pos=[];this.norm=[];this.tint=[];this.uv=[];this.params=[];this.idx=[];
  }
  loft(start,end,profile,col,mat,ao=1){
    const c=new T.Color(col);
    const path=[];
    for(let s=start;s<end;s+=s>111?13:1.14)path.push(s);
    path.push(end);
    if(this.side<0)path.reverse();
    for(let k=0;k<profile.length;k++){
      const [v,h]=profile[k],[w,b]=profile[(k+1)%profile.length];
      const dh=b-h,dv=w-v,r=Math.hypot(dh,dv);
      if(r<.00001)continue;
      const first=this.pos.length/3;
      for(let j=0;j<path.length;j++){
        const s=this.side*path[j];
        for(const p of [0,1]){
          const q=station(s,p?w:v);
          this.pos.push(q.x,p?b:h,-q.d);
          this.norm.push(Math.sin(q.angle)*dh/r,dv/r,Math.cos(q.angle)*dh/r);
          this.tint.push(c.r,c.g,c.b,mat);
          this.params.push(0,ao);this.uv.push((path[j]-start)/(end-start),p);
        }
        const i=first+j*2;
        if(j)this.idx.push(i-2,i,i+1,i-2,i+1,i-1);
      }
    }
    this.site.stats.parts++;
  }
  beam(a,b,v,h,width,height,col,mat=13,ao=1){
    const x=v-.5*width,y=v+.5*width,z=h-.5*height,t=h+.5*height;
    this.loft(a,b,[[x,t],[y,t],[y,z],[x,z]],col,mat,ao);
  }
  finish(){
    const g=new T.BufferGeometry();
    for(const [k,vals,n] of [['position',this.pos,3],['normal',this.norm,3],['uv',this.uv,2],
                            ['tint',this.tint,4],['effect',this.params,2]]){
      g.setAttribute(k,new T.Float32BufferAttribute(vals,n));
    }
    g.setIndex(this.idx);
    this.site.custom.push({g,kind:'双線 / '+this.side});
  }
}
const end=211.4;
const steel=0x4e5d5b, dark=0x333d3d, oxide=0x665449, lamp=0xffdfac;
const spanAt=(root,s,v=midway,turn=0)=>{
  const q=station(s,v);
  return root.at(q.x,q.d,q.angle+turn);
};
function buildTrack(root,side) {
  const deck=new Beams(root.site,side);
  for(const lane of [0,4.61]){
    // The base of the original bridge reaches 37.5 m. The running rail
    // ends at 21.5 m on the near track and 35 m on the other.
    deck.beam(37.49,end,lane,5.075,4.59,1.109,steel,4,.83);
    deck.beam(37.49,end,lane,5.67,4.59,.087,0x4e4c44,0,.77);
    deck.beam(37.49,end,lane,4.48,4.62,.127,dark,4,.74);
    for(const sign of [-1,1]){
      const v=lane+sign*.534,start=lane?35:21.5;
      deck.beam(start,end,v,5.889,.167,.041,oxide,4);
      deck.beam(start,end,v,5.943,.061,.152,0x736251,4);
      deck.loft(start,end,[[v-.034,6.045],[v+.034,6.045],[v+.046,6.036],
        [v+.046,5.999],[v+.031,5.991],[v-.031,5.991],[v-.046,5.999],[v-.046,6.036]],0xb5b4a7,29);
      deck.beam(30.57,end,lane+1.338*sign,5.806,.043,.173,0x504a40,4);
      deck.beam(30.57,end,lane+1.697*sign,5.814,.216,.167,0x6a685f,0);
      deck.beam(37.43,end,lane+2.268*sign,4.66,.179,.36,steel,4);
    }
    for(let i=-350;i<=350;i++){
      const m=i*.602-.000033+(lane?-.301:.301);
      if(m*side<=30.54||m*side>end-1.5)continue;
      const s=centreDistance(m,lane),f=spanAt(root,s,lane);
      f.box(0,0,5.791,.219,2.47,.158,i%5===0?0x756c60:0x686456,0,0,.792);
      if(Math.abs(m)<87)for(const k of [-1,1]){
        f.box(0,k*.534,5.876,.187,.404,.028,0x43413c,13,0,.68);
        if(Math.abs(m)<61)for(const e of [-1,1])f.box(0,k*.534+e*.113,5.915,.086,.067,.054,0x776558,13);
      }
    }
  }
  for(const s of [-1,1]){
    const v=s>0?6.801:-2.044;
    deck.beam(28.91,end,v,6.391,.062,.052,0x616359,4);
    deck.beam(28.91,end,v,6.167,.034,.021,0x434d48);
    deck.beam(28.98,end,v+.112*s,5.83,.225,.212,0x59635f,7);
    const edge=midway+s*4.779;
    deck.beam(28.91,end,edge,6.625,.081,.085,0x697272,4);
    deck.beam(28.91,end,edge,6.172,.05,.062,0x535958,13);
    deck.beam(28.91,end,edge,5.808,.187,.272,0x777973,0);
    deck.beam(37.48,end,edge,5.48,.21,.147,steel,4);
    deck.beam(37.48,end,edge,4.696,.129,.085,0x88867d,13);
    for(let m=29.41;m<143;m+=1.793){
      const f=spanAt(root,m*side,edge);
      f.box(0,0,6.148,.075,.092,.994,0x555c58,13);
      if(m>37.59){
        f.box(0,-s*.199,5.071,.121,.367,1.207,steel,4);
        f.box(0,-s*.109,5.506,.267,.27,.16,dark);
      }
    }
  }
  for(let m=37.52;m<end;m+=1.92){
    const q=station(side*m);
    root.site.roof({x:q.x,z:-q.d},2.161,9.54,5.713,Math.cos(q.angle),Math.sin(q.angle));
  }
  deck.finish();
}

// Braced portals, insulators, feeder, suspended messenger and contact wire.
// The existing high-detail catenary ends at different stations on each side.
function overhead(root,side){
  const first=side<0?46.79:56.48;
  const span=20.624;
  const cable=(a,b,v,h,sag,thick,pieces)=>{
    let prev;
    for(let j=0;j<=pieces;j++){
      const t=j/pieces,p=station(side*(a+(b-a)*t),v);
      const q=[p.x,p.d,h-sag*4*t*(1-t)];
      if(prev)root.rod(prev,q,thick,0x33373a,19);
      prev=q;
    }
    root.site.stats.wireMetres+=b-a;
  };
  for(let j=0;j<=7;j++){
    const m=first+j*span;
    const f=spanAt(root,side*m);
    const fine=m<104;
    for(const k of [-1,1]){
      const x=k*4.848;
      f.box(0,x,9.31,.204,.218,6.871,steel,4);
      f.box(0,x,6.259,.364,.466,1.098,0x686763,0);
      f.box(0,x,12.286,.367,.381,.596,0x4b5656,4);
      if(fine){
        f.box(0,x,7.01,.208,.228,.113,0xd4b574,4);
        f.rod([0,x,11.553],[0,x-.98*k,12.239],.043,steel,13);
        f.box(.049,x+.182*k,7.721,.323,.24,.399,dark,4);
        f.box(-side*.168,x+.183*k,7.743,.113,.19,.244,0xffcf89,16,j%2===0?1.66:.26);
      }
      const lane=2.305*k;
      f.box(0,lane,11.936,.057,.065,.544,steel,13);
      if(fine)for(let i=0;i<5;i++)f.pole(0,lane,11.865+i*.067,.096,.037,0xdfd5b8,13);
      f.rod([0,x,11.445],[0,lane,11.08],.046,steel);
      f.rod([0,x,10.364],[0,x-k*1.57,11.222],.037,steel);
    }
    for(let h of [12.199,12.786])f.box(0,0,h,.191,10.274,.114,steel,4);
    if(fine)for(let i=0;i<16;i++){
      f.rod([0,(i-8)*.614,i%2?12.74:12.212],[0,(i-7)*.614,i%2?12.212:12.74],.035,steel,4);
    }
    if(j<2){
      const plate=f.at(-side*.112,0,-side*Math.PI/2);
      plate.box(0,-.027,12.469,1.763,.089,.465,dark);
      plate.box(0,-.083,12.47,1.614,.023,.366,0xe2d7c3,12,43,.684);
    }
    if(j===0&&side<0){
      for(const lane of [0,4.61]){
        cable(36.0,m,lane,11.041,0,.015,3);
        cable(26.14,m,lane,11.962,.213,.013,8);
      }
    }
    if(j===7)break;
    for(const lane of [0,4.61]){
      cable(m,m+span,lane,11.041,0,.016,fine?5:1);
      cable(m,m+span,lane,11.839,.274,.014,fine?8:3);
      if(fine)for(let k=1;k<5;k++){
        const a=spanAt(root,side*(m+k*span/5),lane),len=.75-1.096*(k/5)*(1-k/5);
        a.box(0,0,11.04+len*.5,.021,.021,len,0x424142,19);
      }
    }
  }
  // The nearer approach mast on the west side is part of the Blender mesh.
  const f=spanAt(root,side*(side<0?34.471:30.911));
  for(let k of [-1,1]){
    const x=k*4.787;
    f.box(0,x,7.299,.089,.098,3.034,steel,4);
    for(const h of [7.927,8.461]){
      f.box(0,x,h,.389,.398,.499,dark,4);
      f.box(-side*.213,x,h,.062,.186,.175,h>8?0xff4a12:0x283432,16,h>8?3.5:.237);
    }
    for(let j=0;j<4;j++)f.box(0,x,6.382+j*.21,.098,.102,.098,0xcf9b51,4);
    f.box(.32,x-.179*k,6.434,.461,.33,.893,0x777a73,0);
  }
}
function piers(root,side){
  for(const span of [21.76,35.8,49.71,64.2,78.62,94.87,111.4,127.9,144.4,160.9,177.4,193.9,209.1]){
    if(side<0&&(span===49.71||span===64.2))continue;
    const f=spanAt(root,side*span);
    f.box(0,0,4.037,1.741,10.074,.713,0x75776c,0,0,.81);
    const single=side<0&&span>75;
    for(let y of single?[-1.1]:[-2.378,2.305]){
      f.box(0,y,1.827,single?2.09:1.332,single?2.984:1.562,3.822,0x888274,2,0,.90);
      f.box(0,y,.426,single?2.36:1.534,single?3.103:1.773,.86,dark,0);
      if(!single&&span<70)for(let k=0;k<3;k++)f.box(0,y,1.101+.229*k,1.36,1.575,.115,0xb99a47,4);
    }
    if(span<99){
      f.box(.014,.077,3.65,1.142,.281,.124,0x606263,4);
      f.box(.014,.077,3.587,1.095,.217,.054,lamp,16,3.53);
    }
  }
}
export function viaduct(root){
  for(const side of [-1,1]){
    buildTrack(root,side);
    overhead(root,side);
    piers(root,side);
  }
  Object.assign(root.site.stats,{viaductMetres:2*end,railGauge:1.068,curveRadius:144,sleeperPitch:.602});
}

// The last suspended lengths were modelled as a straight continuation in
// Blender. Set them over the new curve while leaving the central span alone.
export function alignWires(data){
  for(const {q,g} of data.avenue){
    if(q.group!=='built'||q.dynamic||q.bounds[1][0]<24)continue;
    const {position:p,label}=g.attributes;
    let changed=false;
    for(let i=0;i<p.count;i++){
      const tag=label.getX(i);
      if((tag!==192&&tag!==209)||p.getY(i)<10.1)continue;
      const x=p.getX(i),d=-p.getZ(i)-55.6;
      const u=C*x+S*d,v=C*d-S*x;
      if(u<=35||u>56.6||Math.abs(v-midway)>5.27)continue;
      const to=station(u,v);
      p.setXYZ(i,to.x,p.getY(i),-to.d);changed=true;
    }
    if(changed){
      g.computeBoundingBox();
      for(const a of data.ranges[q.key]||[]){
        if(a[5]<10*256||a[4]<23*256)continue;
        a[1]-=512;a[3]-=512;a[4]+=512;a[6]+=512;
      }
    }
  }
}
