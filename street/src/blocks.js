import * as T from 'three';

// A local street frame: x runs across the street, d along it, h is height.
// Positive heading turns towards the left, the same convention as the cameras.
export const PI=Math.PI;
export function randomStream(seed){
  return ()=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  };
}
const cy=new T.Vector3(0,1,0);
const shade=new Map();
const mat=new T.Matrix4();
const form=new T.Quaternion();
const span=new T.Vector3();
const start=new T.Vector3();
const finish=new T.Vector3();
const coord=new T.Vector3();
const direction=new T.Vector3();
const bound=new T.Vector3();

// Reuse the full twig, branch and leaf geometry of the original Zelkova
// by Hinode. The adjacent hedge in the same spatial batch stays in place.
// st.x carries the Blender shade number and st.y the baked leaf occlusion.
function avenuePlant(data,shrub=false){
  // The hydrangea planter from the other corner forms a second template.
  const key=shrub?'cell-flora-14':'cell-flora-36';
  const {g}=data.trees.find(({q})=>q.key===key);
  const {position:p,label,direction:n,irradiance:light}=g.attributes;
  const ib=g.index.array,points=[],normal=[],uv=[],faces=[],ids=new Map();
  const vertex=i=>{
    if(ids.has(i))return ids.get(i);
    const j=points.length/3;
    if(shrub)points.push((p.getX(i)-4.602)/.941,(p.getY(i)-.796)/1.339,(p.getZ(i)+20.319)/.942);
    else points.push((p.getX(i)+5.718)/3.41,(p.getY(i)-.104)/4.425-.5,(p.getZ(i)+44.342)/3.41);
    normal.push(n.getX(i),n.getY(i),n.getZ(i));
    uv.push(label.getX(i),light.getW(i));
    ids.set(i,j);return j;
  };
  for(let i=0;i<ib.length;i+=3){
    const id=label.getX(ib[i]);
    if(shrub){
      if(p.getZ(ib[i])< -21.083||p.getY(ib[i])<.085||p.getX(ib[i])>5.18)continue;
    }else if(id!==431&&(id<413||id>428||p.getY(ib[i])<1.5))continue;
    const a=vertex(ib[i]),b=vertex(ib[i+1]),c=vertex(ib[i+2]);
    faces.push(a,b,c);
    // This geometry uses the double-sided foliage shader. Store each face once.
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(faces);
  geo.computeBoundingBox();
  if(!faces.length||!new T.Box3(new T.Vector3(-.5,-.501,-.5),new T.Vector3(.5,.501,.5)).containsBox(geo.boundingBox)){
    throw Error('原场景植被的分区或位置已变化，请核对 trees.glb / '+key);
  }
  return geo;
}

class Blocks {
  constructor(){
    this.custom=[];this.tiles=new Map();this.stats={buildings:0,parts:0,vegetation:0,wireMetres:0};
    this.top=new Uint8Array(1024*1024);
    this.patterns=new Map([
      ['block',new T.BoxGeometry(1,1,1)],
      ['pole',new T.CylinderGeometry(.5,.5,1,10)],
      ['canopy',new T.IcosahedronGeometry(.5,0)]
    ]);
  }
  emit(kind,center,rotation,size,color,material,detail,ambient){
    const zone=Math.hypot(center.x,center.z+32.);
    const width=zone<79?36:zone<159?78:147;
    const foliage=kind==='flowers'||kind==='zelkova';
    const key=foliage?kind:kind+':'+width+':'+Math.round(center.x/width)+':'+Math.round((center.z+32)/width);
    if(!this.tiles.has(key))this.tiles.set(key,{kind,key,bounds:new T.Box3(),rows:[],tint:[],effect:[]});
    const t=this.tiles.get(key);
    mat.compose(center,rotation,size);
    t.rows.push(...mat.elements);
    if(!shade.has(color))shade.set(color,new T.Color(color));
    const rgb=shade.get(color);
    t.tint.push(rgb.r,rgb.g,rgb.b,material);
    t.effect.push(detail,ambient);
    const m=mat.elements;
    for(let i=0;i<3;i++){
      const radius=.501*(Math.abs(m[i])+Math.abs(m[i+4])+Math.abs(m[i+8]));
      bound.setComponent(i,radius);
    }
    if(foliage){
      // The conservative box includes the broad, bent crowns in the park.
      const pad=detail<0?.41:.01;
      (t.plants??=[]).push(new T.Box3().setFromCenterAndSize(center,coord.copy(bound).multiplyScalar(2)).expandByScalar(pad));
      bound.addScalar(pad);
    }
    t.bounds.expandByPoint(coord.copy(center).sub(bound));
    t.bounds.expandByPoint(coord.copy(center).add(bound));
    this.stats.parts++;
  }
  roof(c,w,d,height,co,si){
    // Rasterise the actual rotated footprints once, including the viaduct.
    // The original high-resolution shelter map is retained as a second layer.
    const step=1024/252,x=(c.x+126)*step,z=(c.z+158)*step;
    const halfX=w*.5*step,halfZ=d*.5*step;
    const r=Math.hypot(halfX,halfZ);
    const y=Math.min(255,Math.round(height*4));
    for(let j=Math.max(0,Math.floor(z-r));j<=Math.min(1023,z+r);j++){
      for(let i=Math.max(0,Math.floor(x-r));i<=Math.min(1023,x+r);i++){
        const dx=i+.5-x,dz=j+.5-z;
        if(Math.abs(dx*co-dz*si)>halfX||Math.abs(dx*si+dz*co)>halfZ)continue;
        const n=j*1024+i;
        if(y>this.top[n])this.top[n]=y;
      }
    }
  }
  finish(scene,material,data,leaves){
    const tree=avenuePlant(data),flowers=avenuePlant(data,true);
    this.patterns.set('zelkova',tree);
    this.patterns.set('flowers',flowers);
    this.stats.hydrangeaTriangles=flowers.index.count/3;
    this.stats.treeTemplateTriangles=tree.index.count/3;
    const parts=[];
    for(const t of this.tiles.values()){
      const template=this.patterns.get(t.kind);
      const g=new T.BufferGeometry();
      g.setIndex(template.index);
      for(const [key,attr] of Object.entries(template.attributes))g.setAttribute(key,attr);
      g.setAttribute('tint',new T.InstancedBufferAttribute(new Float32Array(t.tint),4));
      g.setAttribute('effect',new T.InstancedBufferAttribute(new Float32Array(t.effect),2));
      const inst=new T.InstancedMesh(g,t.plants?leaves:material,t.effect.length/2);
      inst.instanceMatrix.array.set(t.rows);
      inst.name='桜川 / '+t.key;
      inst.matrixAutoUpdate=false;inst.frustumCulled=false;
      inst.userData={bounds:t.bounds,kind:t.kind};
      if(t.plants){
        inst.userData.selection={
          boxes:t.plants,ids:new Int16Array(t.plants.length).fill(-1),
          rows:new Float32Array(t.rows),tint:new Float32Array(t.tint),effect:new Float32Array(t.effect)
        };
      }
      inst.boundingBox=t.bounds;
      inst.boundingSphere=t.bounds.getBoundingSphere(new T.Sphere());
      scene.add(inst);parts.push(inst);
    }
    for(const {g,kind} of this.custom){
      g.computeBoundingBox();g.computeBoundingSphere();
      const mesh=new T.InstancedMesh(g,material,1);
      mesh.setMatrixAt(0,new T.Matrix4());
      mesh.matrixAutoUpdate=false;mesh.frustumCulled=false;
      mesh.userData={bounds:g.boundingBox,kind};
      mesh.name='桜川 / '+kind;
      mesh.boundingBox=g.boundingBox;mesh.boundingSphere=g.boundingSphere;
      scene.add(mesh);parts.push(mesh);
    }
    const tex=new T.DataTexture(this.top,1024,1024,T.RedFormat,T.UnsignedByteType);
    tex.name='追加街区と架道橋の高さ';
    tex.needsUpdate=true;
    this.stats.batches=parts.length;
    this.stats.wireMetres=Math.round(this.stats.wireMetres);
    return {parts,roof:tex,stats:this.stats};
  }
}
export class Frame {
  constructor(site=new Blocks(),x=0,d=0,angle=0){
    this.site=site;this.x=x;this.d=d;this.a=angle;
    this.c=Math.cos(angle);this.s=Math.sin(angle);
    this.rot=new T.Quaternion().setFromAxisAngle(cy,angle);
  }
  at(x,d,angle=0){
    return new Frame(this.site,this.x+this.c*x-this.s*d,this.d+this.s*x+this.c*d,this.a+angle);
  }
  locate(x,d,h,point){
    return point.set(this.x+this.c*x-this.s*d,h,-this.d-this.c*d-this.s*x);
  }
  // h is the centre. A roof tag gives ground rain and falling drops the
  // same shelter, also when the station is facing away from the sunset.
  box(x,d,h,w,l,b,color,material=13,detail=0,ambient=1,roof=false,tilt=0){
    this.locate(x,d,h,start);
    let rotation=this.rot;
    if(tilt){
      form.setFromAxisAngle(direction.set(1,0,0),tilt).premultiply(this.rot);
      rotation=form;
    }
    this.site.emit('block',start,rotation,span.set(w,b,l),color,material,detail,ambient);
    if(roof)this.site.roof(start,w,l,h+b*.5,this.c,this.s);
  }
  pole(x,d,h,r,b,color,material=13,detail=0,ambient=1){
    this.locate(x,d,h,start);
    this.site.emit('pole',start,this.rot,span.set(r*2,b,r*2),color,material,detail,ambient);
  }
  rod(a,b,r,color,material=13,detail=0,ambient=1){
    this.locate(...a,start);this.locate(...b,finish);
    direction.copy(finish).sub(start);
    const length=direction.length();
    if(length<.0001)return;
    start.lerp(finish,.5);
    form.setFromUnitVectors(cy,direction.normalize());
    this.site.emit('block',start,form,span.set(r*2,length,r*2),color,material,detail,ambient);
  }
  wire(a,b,sag=.61,r=.013,pieces=10,col=0x252727){
    let prev=a;
    for(let j=1;j<=pieces;j++){
      const f=j/pieces;
      const v=a.map((u,k)=>u+(b[k]-u)*f);
      v[2]-=4*f*(1-f)*sag;
      this.rod(prev,v,r,col,19);
      prev=v;
    }
    this.site.stats.wireMetres+=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  }
  hydrangea(x,d,h,scale,angle,col){
    this.locate(x,d,h+.666*scale,start);
    form.setFromAxisAngle(cy,angle).premultiply(this.rot);
    this.site.emit('flowers',start,form,span.set(.941,1.339,.942).multiplyScalar(scale),col,27,angle,1);
    this.site.stats.planters=(this.site.stats.planters||0)+1;
  }
  zelkova(x,d,h,width,angle,col){
    this.locate(x,d,h*.5+.103,start);
    form.setFromAxisAngle(cy,angle).premultiply(this.rot);
    this.site.emit('zelkova',start,form,span.set(width,h,width),col,25,angle,1);
    this.site.stats.planted=(this.site.stats.planted||0)+1;
  }
  clump(x,d,h,w,l,b,col,angle,seed){
    this.locate(x,d,h,start);
    form.setFromAxisAngle(cy,angle).premultiply(this.rot);
    this.site.emit('canopy',start,form,span.set(w,b,l),col,24,seed,1);
  }
}
