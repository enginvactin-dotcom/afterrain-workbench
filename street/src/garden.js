import * as T from 'three';
import {randomStream,PI} from './blocks.js';
import {direction} from './route.js';

const metal=0x404947, rim=0x888477, path=0xa99d87;
const low=-41.07,high=-11.52,back=15.48,front=7.26;
const walk=x=>10.93+.862*Math.sin(.354*(x+31.5))+.382*Math.sin(.592*(x+28.67));
const verge=x=>.873+.13*Math.cos(.399*(x+21.49));
const benches=[[-30.41,13.232,-.635],[-19.991,12.54,-.744]];
const trees=[
  [-39.355,13.95,6.61,5.15],[-36.842,8.69,4.79,4.32],[-32.871,13.93,4.59,3.875],
  [-26.56,14.06,6.333,5.658],[-24.723,8.444,4.365,4.465],
  [-17.52,14.238,5.621,4.419],[-13.436,8.71,4.16,4.352]
];
const lamps=[[-37.912,12.154],[-29.376,14.073],[-21.342,11.66],[-13.612,13.49]];

// A compact, linear, world-space light field for the planting strip. Its first
// two channels hold ground contact and lamp spill. The third holds canopy shade.
// It contains no colour image, view, or screen-space information.
function groundLight(){
  const w=512,h=256,a=new Uint8Array(w*h*4);
  const dot=(x,y,rx,ry,field,strength,angle=0)=>{
    const cx=(x+46)*w/40,cy=(y-3)*h/20;
    const r=2.37*Math.max(rx,ry)*w/40,c=Math.cos(angle),s=Math.sin(angle);
    for(let j=Math.max(0,Math.floor(cy-r));j<Math.min(h,cy+r);j++)
      for(let i=Math.max(0,Math.floor(cx-r));i<Math.min(w,cx+r);i++){
        const dx=(i+.5-cx)*40/w,dy=(j+.5-cy)*20/h;
        const b=(dx*c+dy*s)/rx,d=(dy*c-dx*s)/ry;
        const idx=4*(i+j*w)+field;
        a[idx]=Math.min(255,a[idx]+Math.round(strength*255*Math.exp(-b*b-d*d)));
      }
  };
  for(const [x,y,,k] of trees){
    dot(x,y,.395,.385,0,.613);dot(x,y,.849,.714,0,.288);
    dot(x+.22,y,k*.46,k*.514,2,.58);
  }
  for(const [x,y] of lamps){
    dot(x,y,2.937,2.77,1,.445);dot(x,y,1.256,1.411,1,.617);
    dot(x,y,.225,.217,0,.83);
  }
  for(const [x,y,a] of benches){
    dot(x,y,1.224,.429,0,.884,a);
    for(const k of [-1,1])dot(x+.771*k*Math.cos(a),y+.771*k*Math.sin(a),.227,.342,0,.62,a);
  }
  for(let x=low;x<high;x+=.29){
    for(const s of [-1,1])dot(x,walk(x)+s*(verge(x)+.112),.32,.192,0,.159);
    dot(x,back-.184,.341,.482,0,.282);dot(x,front,.336,.783,0,.364);
  }
  const tex=new T.DataTexture(a,w,h,T.RGBAFormat,T.UnsignedByteType);
  tex.name='欅の下 / 地表照度';tex.magFilter=tex.minFilter=T.LinearFilter;
  tex.needsUpdate=true;return tex;
}

function seat(f){
  const wood=[0x97512a,0x945132,0xbb6a39,0xaf5f32,0xb8693b,0x914927];
  f.box(0,-.092,.147,2.671,1.526,.047,0x756f63,0);
  for(let j=-2;j<=2;j++)f.box(j*.525,-.109,.177,.507,1.459,.03,path,32,0,.864);
  for(let s of [-1,1]){
    f.box(s*.767,0,.239,.201,.639,.103,0x686356,0);
    f.box(s*.767,-.014,.555,.093,.598,.076,metal,4);
    f.rod([s*.767,.183,.231],[s*.767,.167,.553],.043,metal,4);
    f.rod([s*.767,-.24,.231],[s*.767,-.189,.553],.043,metal,4);
    f.rod([s*.767,.193,.535],[s*.767,.344,1.115],.035,metal,4);
    f.rod([s*.837,-.171,.574],[s*.837,-.18,.81],.027,metal,4);
    f.box(s*.837,.031,.818,.079,.491,.047,metal,4);
    f.box(s*.837,.032,.844,.085,.479,.029,0x945332,6);
  }
  for(let j=0;j<5;j++)f.box(0,-.236+.097*j,.617,2.021,.086,.056,wood[j],6,0,1.24);
  for(let j=0;j<3;j++){
    const z=.219+.033*j,h=.801+.127*j;
    f.box(0,z,h,2.021,.054,.111,wood[5-j],6,0,1.32,false,-.25);
    for(const s of [-1,1])f.box(s*.766,z-.033,h,.018,.011,.019,0xaaa396,13);
  }
}
function lantern(f){
  f.pole(0,0,.203,.193,.346,0x827e6e,0);
  f.pole(0,0,.534,.118,.471,metal,4);
  f.pole(0,0,1.763,.058,2.212,metal,4);
  f.pole(0,0,2.84,.104,.162,metal,4);
  f.pole(0,0,2.928,.214,.064,metal,13);
  f.pole(0,0,3.063,.194,.22,0xffd894,16,4.361);
  f.pole(0,0,3.194,.268,.061,metal,4);
  f.pole(0,0,3.249,.181,.055,metal,4);
  for(const k of [-1,1]){
    f.box(k*.194,0,3.045,.021,.042,.247,metal);
    f.box(0,k*.194,3.045,.042,.021,.247,metal);
  }
}
function fence(f,l){
  const count=Math.ceil(l/1.57);
  for(let k=0;k<=count;k++){
    const x=l*k/count;
    f.box(x,0,.245,.18,.166,.208,rim,0);
    f.box(x,0,.583,.069,.066,.779,metal,4);
    f.box(x,0,.963,.084,.08,.085,0x817967,4);
  }
  for(const y of [.467,.899])f.box(l*.5,0,y,l,.044,.043,metal,13);
  for(let j=1;j<3*count;j++)if(j%3)f.box(l*j/(count*3),0,.681,.032,.03,.439,metal,4);
}
// A shared surface for the meandering paved path, its two kerbs and
// small upright blades. The geometry has depth and casts no floating cards.
function paths(f,r){
  const pos=[],col=[],idx=[],uv=[],normal=[],recipe=[],cache=new Map();
  let blades=0;
  const add=(x,y,h,rgb,mat,st,light=1)=>{
    if(!cache.has(rgb))cache.set(rgb,new T.Color(rgb));
    const c=cache.get(rgb);
    pos.push(f.x+f.c*x-f.s*y,h,-f.d-f.c*y-f.s*x);
    normal.push(0,1,0);uv.push(...st);
    col.push(c.r,c.g,c.b,mat);recipe.push(0,light);
  };
  for(const mode of [-1,0,1]){
    for(let j=0;j<=104;j++){
      const x=low+(high-low)*j/104;
      const k=walk(x),w=verge(x);
      const n=pos.length/3;
      for(let i=0;i<2;i++) {
        let y=k+(i*2-1)*w;
        if(mode)y=k+mode*w+.109*(i-(mode<0?1:0));
        add(x,y,mode?.169:.152,mode?rim:path,32,[i,j/104],mode?.877:1);
      }
      if(j)idx.push(n-2,n,n+1,n-2,n+1,n-1);
    }
  }
  const turf=(x1,x2,y1,y2,samples,main)=>{
    f.box((x1+x2)*.5,(y1+y2)*.5,.052,x2-x1,y2-y1,.16,0x829355,30,0,1,true);
    for(let i=0;i<samples;i++){
      const x=x1+.11+r()*(x2-x1-.22),y=y1+.11+r()*(y2-y1-.22);
      if(main){
        if(Math.abs(y-walk(x))<verge(x)+.172)continue;
        if(benches.some(([u,v])=>Math.abs(u-x)<1.51&&y>v-2.216&&y<v+1.35))continue;
        if(lamps.some(([u,v])=>Math.hypot(u-x,v-y)<.256))continue;
      }
      const hue=[0x72894e,0x799451,0x9aa151,0x566c3e,0x5d8041,0x647e47][Math.floor(r()*6)];
      const k=1+.26*Math.cos(.71*x+2.34*y)+.123*Math.sin(3.82*x+2.91*y);
      const scale=(.042+.091*r())*k;
      for(let j=0;j<4;j++){
        const a=r()*2*PI,s=Math.sin(a),c=Math.cos(a),w=scale*(.07+.166*r());
        const u=x+.47*scale*c,v=y+.47*scale*s;
        const n=pos.length/3;
        add(u+s*w,v-c*w,.129,hue,31,[0,0],k);
        add(u-s*w,v+c*w,.129,hue,31,[1,0],k);
        add(u+c*scale*.497,v+s*scale*.497,.132+scale*(.58+.538*r()),hue,31,[.5,1],k);
        idx.push(n,n+1,n+2,n+2,n+1,n);blades++;
      }
    }
  };
  turf(low,high,front,back,6114,true);
  // A smaller embankment across the line, visible between the roofs.
  turf(20.66,40.112,-7.776,-3.239,1738,false);
  const g=new T.BufferGeometry();
  for(const [attr,data,n] of [['position',pos,3],['normal',normal,3],['uv',uv,2],
                              ['tint',col,4],['effect',recipe,2]])
    g.setAttribute(attr,new T.Float32BufferAttribute(data,n));
  g.setIndex(idx);
  f.site.custom.push({g,kind:'高架わき / 芝と小径'});
  f.site.stats.grassBlades=blades;
}
export function garden(root){
  const f=root.at(0,55.6,direction),r=randomStream(1206);
  paths(f,r);
  // Stone perimeter. Leave gates at both ends of the footpath.
  for(const y of [front,back]){
    f.box((high+low)*.5,y,.112,high-low,.148,.222,0x9d9687,0);
    fence(f.at(low+.23,y),high-low-.46);
  }
  for(const x of [low,high]){
    const centre=walk(x);
    for(const [a,b] of [[front,centre-1.08],[centre+1.08,back]]){
      f.box(x,(a+b)*.5,.117,.153,b-a,.234,0x9a968c,0);
      fence(f.at(x,a+.163,PI/2),b-a-.326);
    }
    const s=x===low?-1:1;
    f.box(x+.306*s,centre,.052,.619,2.016,.161,path,32);
    f.box(x+.827*s,centre,.023,.489,2.001,.085,rim,0);
    for(const z of [centre-.771,centre+.771]){
      f.pole(x+s*.104,z,.435,.049,.61,metal,4);
      f.pole(x+s*.104,z,.745,.049,.07,0xffcd80,16,1.572);
    }
  }
  for(const [x,y,a] of benches){
    seat(f.at(x,y,a));
    const start=walk(x)+.72;
    f.box(x-.288,(y+start)*.5,.152,1.981,y-start,.043,path,32);
  }
  for(const [x,y] of lamps)lantern(f.at(x,y));
  for(const [x,y,h,w] of trees){
    f.zelkova(x,y,h,w,-.01-r()*2*PI,[0xf6e9cd,0xd2e1c9,0xe7daba][Math.floor(r()*3)]);
    f.pole(x,y,.127,.377,.039,0x5d4830,8);
    f.pole(x,y,.123,.464,.031,0x796954,6);
    if(h<5.7){
      for(const s of [-1,1])f.pole(x+s*.237,y,.568,.038,.892,0x795735,6);
      f.box(x,y+.125,.911,.598,.067,.061,0x534b39,6);
    }
  }
  // Original hydrangeas at the two entrances and either side of the seats.
  for(const [x,y] of [[-40.13,9.332],[-34.87,13.498],[-28.33,13.795],[-22.05,13.378],[-14.425,13.782]]){
    f.hydrangea(x,y,.127,.775+r()*.237,r()*2*PI,r()>.5?0xe884ba:0x5f76bc);
    for(let n=0;n<5;n++)f.clump(x+r()*1.44-.63,y+.43*r(),.329+.133*r(),.77,.563,.561,0x68824b,r(),r());
  }
  // Both gates open onto a real walkway. At the far end it passes under
  // the tracks, in the clear bay between bridge piers, to the side street.
  f.box(-42.058,5.011,.016,1.626,17.073,.052,0x9a9284,32,0,.721);
  f.box(-42.061,10.74,.046,1.66,3.359,.026,0x80796e,0);
  f.box(-10.514,13.031,.016,1.644,6.488,.052,0xa99f8c,32,0,.72);
  f.box(-19.33,16.387,.019,19.201,1.455,.055,0x968b7f,32,0,.77);
  // The street behind the fence is a narrow residential passage.
  for(const [start,end] of [[-28.563,-22.217],[-20.65,-11.498]]){
    f.box((start+end)*.5,17.421,.178,end-start,.634,.356,0x898176,0);
    f.box((start+end)*.5,17.421,.367,end-start-.164,.513,.043,0x504939,6);
    for(let x=start+.336;x<end-.233;x+=.334){
      for(let i=0;i<3;i++){
        const l=.436+.338*r();
        f.clump(x+.19*r(),17.293+.257*r(),.537+.287*r(),l,.617,.721,0x6e834c,r()*2*PI,r());
      }
    }
  }
  for(const x of [22.642,27.56,35.66,38.787])
    f.zelkova(x,-5.66,4.594+r()*1.58,3.412,r()*2*PI,0xe8f5c8);
  for(const d of [-7.771,-3.24]){
    f.box(30.386,d,.102,19.46,.158,.224,rim,0);
    fence(f.at(20.791,d),19.176);
  }
  Object.assign(f.site.stats,{parkMetres:+(high-low).toFixed(2),parkBenches:benches.length,parkTrees:trees.length,parkLights:lamps.length});
  return groundLight();
}
