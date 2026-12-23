// 雨后单体展示的远景。只对自动相机启用，使用独立的三维几何和镜面视角。
import * as T from 'three';

export function cityLights() {
  let seed=1840;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const parts=[];
  function box(angle,distance,y,w,h,d,tint,power=1,side=0) {
    const x=Math.sin(angle)*distance+Math.cos(angle)*side;
    const z=Math.cos(angle)*distance-Math.sin(angle)*side;
    const matrix=new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(w,h,d)).setPosition(x,y,z);
    parts.push([matrix,new T.Color(tint).multiplyScalar(power)]);
  }
  for(let ring=0;ring<2;ring++) {
    const n=ring?62:87, r=ring?21:34;
    for(let j=0;j<n;j++) {
      const angle=2*Math.PI*(j+.36*random())/n;
      const h=ring ? .65+1.1*random() : 1.6+random()**2*4.8;
      const width=1.1+random()*1.85;
      const tint=ring?0x263342:0x6b6066;
      box(angle,r,h/2,width,h,1.5,tint,.5+.43*random());
      box(angle,r,h+.13,width*.42,.26,.68,tint);
      if(random()>.65) box(angle,r,h+.51,.03,1.02,.03,tint);
      for (let row=.34;row<h-.14;row+=.41)
        for(let col=-width*.44;col<width*.41;col+=.34) {
          if(random()<.71) continue;
          const color=random()>.26 ? 0xffb36b : 0x8fc3ec;
          box(angle,r-.772,row,.183,.139,.033,color,.18+random()*1.35,col);
        }
    }
  }
  for(let j=0;j<23;j++) {
    const a=j*Math.PI*2/23, h=1.88+random()*.82;
    box(a,15,h/2,.043,h,.044,0x191f2a);
    box(a,15,h,.49,.05,.06,0x191f2a,1,.22);
    box(a,15,h-.055,.25,.085,.11,0xffb56a,6,.38);
  }
  const geometry=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),parts.length);
  parts.forEach(([mat,color],i)=>{geometry.setMatrixAt(i,mat);geometry.setColorAt(i,color);});
  const scene=new T.Scene();
  scene.add(geometry);
  return scene;
}
