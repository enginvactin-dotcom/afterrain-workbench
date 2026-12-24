import * as T from 'three';
import {extraModels} from './traffic.js';

// ?shaders=source reads editable GLSL. Normal visits still use the packed assets.
const sourceShaders = new URLSearchParams(location.search).get('shaders') === 'source';
export async function bytes(path) {
  if (window.__readLocal && !(sourceShaders && path.endsWith('.glsl'))) return window.__readLocal(path);
  const r = await fetch('./' + path);
  if (!r.ok) throw new Error(path + ' · ' + r.status);
  return r.arrayBuffer();
}
const text = async path => new TextDecoder().decode(await bytes(path));
const json = async path => JSON.parse(await text(path));
export const gunzip = async buf => new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

async function bitmap(file) {
  const raw = await bytes('assets/tex/' + file);
  return createImageBitmap(new Blob([raw]), {premultiplyAlpha:'none', colorSpaceConversion:'none', imageOrientation:'none'});
}
async function texture(file, srgb=false, repeat=true, aniso=1) {
  const img=await bitmap(file);
  const tex=new T.Texture(img);
  tex.name=file;
  tex.flipY=false;
  tex.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;
  tex.anisotropy=aniso;
  if (repeat) tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.needsUpdate=true;
  return tex;
}
// Non-colour data: the roof field is one byte and the asphalt uses only
// the two independent wear channels. Keep their exact bytes in R8/RG8
// rather than expanding 6.5 M texels into full RGBA and unused mip levels.
async function field(file,channels) {
  const img=await bitmap(file),w=img.width,h=img.height;
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(img,0,0);img.close();
  const src=ctx.getImageData(0,0,w,h).data,body=new Uint8Array(w*h*channels);
  let j=0;
  for(let i=0;i<src.length;i+=4){
    body[j++]=src[i];if(channels===2)body[j++]=src[i+1];
  }
  c.width=c.height=0;
  const t=new T.DataTexture(body,w,h,channels===1?T.RedFormat:T.RGFormat);
  t.name=file;t.magFilter=T.LinearFilter;
  if(channels===2){
    t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;
    t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;
  }else t.minFilter=T.LinearFilter;
  t.needsUpdate=true;return t;
}
async function layers(name, count, repeat=true,srgb=true) {
  const tiles=await Promise.all(Array.from({length:count},(_,i)=>bitmap(name+i+'.webp')));
  const {width:w,height:h}=tiles[0];
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  const ctx=c.getContext('2d',{willReadFrequently:true});
  const pixels=new Uint8Array(w*h*4*count);
  for(let i=0;i<count;i++){
    const tile=tiles[i];
    ctx.drawImage(tile,0,0);
    pixels.set(ctx.getImageData(0,0,w,h).data, i*w*h*4);
    tile.close();
  }
  const tex=new T.DataArrayTexture(pixels,w,h,count);
  tex.name=name;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.magFilter=T.LinearFilter;
  tex.generateMipmaps=true;
  tex.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;
  tex.anisotropy=4;
  if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.needsUpdate=true;
  return tex;
}
export function dataTexture(data,w,h) {
  const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType);
  tex.minFilter=tex.magFilter=T.NearestFilter;
  tex.generateMipmaps=false;
  tex.needsUpdate=true;
  return tex;
}

// Reader for the four local GLBs. Retain the packed attributes and shared
// buffer directly instead of expanding them to floating point in JS.
function parseLayer(buf) {
  const view=new DataView(buf);
  const u=i=>view.getUint32(i,true);
  if(u(0)!==0x46546c67 || u(4)!==2 || u(8)!==buf.byteLength || u(16)!==0x4e4f534a)throw Error('GLB 校验失败');
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,u(12))));
  const start=28+u(12);
  const types={5120:Int8Array,5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
  function get(id) {
    const a=doc.accessors[id], b=doc.bufferViews[a.bufferView], Type=types[a.componentType];
    return new T.BufferAttribute(new Type(buf,start+b.byteOffset,b.byteLength/Type.BYTES_PER_ELEMENT),
      a.type==='SCALAR'?1:Number(a.type[3]),!!a.normalized);
  }
  return doc.nodes.map(({mesh,extras:q})=>{
    const item=doc.meshes[mesh].primitives[0], attr=item.attributes;
    const g=q.instances.length?new T.InstancedBufferGeometry():new T.BufferGeometry();
    g.setAttribute('position',get(attr.POSITION));
    g.setAttribute('direction',get(attr._DIRECTION));
    g.setAttribute('uv',get(attr.TEXCOORD_0));
    g.setAttribute('label',get(attr._LABEL));
    g.setAttribute('irradiance',get(attr._LIGHT));
    g.setIndex(get(item.indices));
    if (q.instances.length) {
      const list=new T.InstancedBufferAttribute(new Float32Array(q.instances),1);
      list.setUsage(T.DynamicDrawUsage);
      g.setAttribute('actorIndex',list);
      g.instanceCount=q.instances.length;
    }
    if(q.group==='road'&&!q.paint){
      const pos=g.attributes.position;
      for(let i=0;i<pos.count;i++){
        pos.setX(i,Math.sign(pos.getX(i))*546);
        pos.setZ(i,Math.sign(pos.getZ(i))*546);
      }
      q.bounds=[[-546,0,-546],[546,0,546]];
    }
    g.boundingBox=new T.Box3(new T.Vector3(...q.bounds[0]),new T.Vector3(...q.bounds[1]));
    g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
    g.boundingSphere.radius+=.02;
    return {g,q};
  });
}
// A few of the feeder sedans had no headlight assemblies in the distant
// film pass. Borrow the detailed Ochre mesh of exactly the same wheelbase.
// Share its packed buffers, changing only the driver and paint/dimmer indices.
function completeFleet(d){
  const {stage,surfaces}=d;
  for(const {q} of d.traffic)q.sourceKey=q.key;
  const body=i=>d.traffic.find(({q})=>q.root===stage.cars[i]&&!q.glass);
  const paint=m=>m>=30&&m<=37||m>=382&&m<=389;
  const detail=body(7),template=detail.g.attributes.label;
  for(const k of [4,6,10,11,13]){
    const car=body(k),target=car.g.attributes.label;
    let color=383,blink=0;
    for(let j=0;j<target.count;j++){
      const id=target.getX(j);
      if(paint(id))color=id;
      if(id>=390&&id<=405)blink=id;
    }
    const labels=template.clone(),g=new T.BufferGeometry();
    for(let j=0;j<labels.count;j++){
      const id=labels.getX(j);
      const own=(id>=45&&id<=76||id>=134&&id<=149||id>=156&&id<=171||id>=390&&id<=405);
      labels.setXY(j,paint(id)?color:own?id+blink-402:id,labels.getY(j)+stage.cars[k]-stage.cars[7]);
    }
    for(const [name,a] of Object.entries(detail.g.attributes))g.setAttribute(name,name==='label'?labels:a);
    g.setIndex(detail.g.index);
    g.boundingSphere=detail.g.boundingSphere.clone();g.boundingBox=detail.g.boundingBox.clone();
    car.g=g;
    car.q.sourceKey=detail.q.key;
  }
  // The film added a large, single-sided amber block for each scripted
  // turn. Straight-through vehicles retain their physical lens assemblies.
  for(let k=1;k<stage.cars.length;k++){
    const g=body(k).g;
    const keep=g.index.array.filter(j=>{
      const id=g.attributes.label.getX(j);
      return id<390||id>408;
    });
    g.setIndex(new T.BufferAttribute(keep,1));
  }
  // Separate the originally shared running lights so the three local cars
  // can brake independently at either stop line.
  for(let k=1;k<=3;k++){
    const attr=body(k).g.attributes.label;
    const base=surfaces.length;
    for(const id of [127,355])surfaces.push({...surfaces[id],id:surfaces.length});
    for(let j=0;j<attr.count;j++){
      const id=attr.getX(j);
      if(id===127||id===355)attr.setX(j,base+Number(id===355));
    }
  }
}
// The front was out of shot in the film. The eye looking back from under
// the viaduct now sees the same physical plate and raised TAXI type as on
// the rear. Attach the copy, grille and chromework to the original body bone.
function cabFront(d){
  const root=d.stage.cars[0];
  const {g}=d.traffic.find(({q})=>q.root===root&&!q.glass);
  const {position:p,direction,uv,label}=g.attributes;
  // The chassis has a separate sprung transform immediately below the root.
  const bone=root+1,original=g.index.array,indices=[],count=p.count;
  const extra={position:[],direction:[],uv:[],label:[],irradiance:[]};
  const vertex=(x,y,z,nx,ny,nz,id,u,v)=>{
    const i=count+extra.position.length/3;
    extra.position.push(x,y,z);extra.label.push(id,bone);
    extra.uv.push(Math.round(u*65535),Math.round(v*65535));
    extra.direction.push(Math.round(nx*127),Math.round(ny*127),Math.round(nz*127),0);
    extra.irradiance.push(68,73,79,208);
    return i;
  };
  const memo=new Map();
  function twin(i){
    if(memo.has(i))return memo.get(i);
    const id=label.getX(i),plate=id===174||id===342;
    const j=vertex(-p.getX(i),p.getY(i)-(plate?.252:0),(plate?.062:.392)-p.getZ(i),
      -direction.getX(i),direction.getY(i),-direction.getZ(i),id,uv.getX(i),uv.getY(i));
    memo.set(i,j);return j;
  }
  for(let j=0;j<original.length;j+=3){
    const i=original[j],id=label.getX(i);
    if(label.getY(i)!==bone||!((id===174||id===342)&&p.getZ(i)>2.415||
                             (id===207||id===339)&&p.getY(i)>1.6))continue;
    indices.push(twin(i),twin(original[j+1]),twin(original[j+2]));
  }
  const box=new T.BoxGeometry(),badge=new T.TorusGeometry(.044,.005,6,20);
  function add(x,y,z,w,h,depth,id,shape=box){
    const {position:a,normal:b,uv:c}=shape.attributes;
    const first=count+extra.position.length/3;
    for(let i=0;i<a.count;i++)vertex(x+w*a.getX(i),y+h*a.getY(i),z+depth*a.getZ(i),
      b.getX(i),b.getY(i),b.getZ(i),id,c.getX(i),c.getY(i));
    for(let i of shape.index.array)indices.push(first+i);
  }
  add(0,.435,-2.339,.364,.194,.032,176);
  add(0,.72,-2.236,.599,.223,.126,176);
  for(let j=-2;j<=2;j++)add(0,.721+.038*j,-2.307,.574,.012,.018,286);
  for(const x of [-.281,0,.281])add(x,.721,-2.314,.015,.191,.027,259);
  for(let s of [-1,1]){
    add(s*.533,.736,-2.232,.487,.188,.131,210);
    add(s*.536,.821,-2.296,.469,.012,.021,286);
    add(s*.514,.522,-2.302,.603,.022,.029,259);
    add(s*.48,.351,-2.345,.501,.025,.017,210);
  }
  add(0,.729,-2.339,1,1,1,286,badge);
  for(const name of Object.keys(extra)){
    const prev=g.attributes[name],off=prev.array.length;
    const joined=new prev.array.constructor(off+extra[name].length);
    joined.set(prev.array);joined.set(extra[name],off);
    g.setAttribute(name,new T.BufferAttribute(joined,prev.itemSize,prev.normalized));
  }
  const ids=new (g.attributes.position.count>65535?Uint32Array:Uint16Array)(original.length+indices.length);
  ids.set(original);ids.set(indices,original.length);
  g.setIndex(new T.BufferAttribute(ids,1));
  g.computeBoundingBox();g.computeBoundingSphere();
  if(memo.size<1800)throw Error('请核对出租车牌照和顶灯的车身绑定。');
  d.frontTrim={triangles:indices.length/3,copiedVertices:memo.size};
}
// The far shops in the film have many flat, unprinted lamp boxes. Find the
// original coplanar quad faces that are now visible at long focal lengths,
// then fit a local sign, interior or product UV. No building is flattened.
function fitSigns(d){
  // The fascia was originally placed *behind* the four wooden battens.
  // Oblique cameras lost the last kana. Bring the original raised lettering
  // up to the surface of its new timber mount. Expand its culling bounds.
  for(const {q,g} of d.avenue){
    if(q.group!=='built'||q.dynamic||q.glass||q.bounds[0][2]>-35.17||q.bounds[1][2]<-35.21)continue;
    const {label,position:p}=g.attributes;
    let changed=false;
    for(let j=0;j<p.count;j++){
      if(label.getX(j)!==344||Math.abs(p.getZ(j)+35.186)>.014||Math.abs(p.getX(j)-8.67)>1.833||Math.abs(p.getY(j)-3.034)>.21)continue;
      p.setZ(j,p.getZ(j)+.152);changed=true;
    }
    if(changed){
      g.boundingBox.max.z+=.154;g.boundingSphere.radius+=.154;
      for(const item of d.ranges[q.key]||[])item[6]+=40;
    }
  }
  const types=new Set([312,320,323,337,338,346,352,353]);
  const remap=new Map(),ink=new Map();
  // Preserve the extruded type on original projecting signs. In the GLB
  // the lettering and its light box may be in different spatial batches.
  for(const {q,g} of d.avenue){
    if(q.group!=='built'||q.dynamic||q.bounds[0][2]>-56)continue;
    const {label,position:p}=g.attributes;
    for(let j=0;j<p.count;j++){
      if(label.getX(j)!==205)continue;
      const z=p.getZ(j);
      if(z> -56.||z< -244.||p.getY(j)>6.25||Math.abs(p.getX(j))>12)continue;
      const k=Math.floor(z*4);
      if(!ink.has(k))ink.set(k,[]);
      ink.get(k).push(p.getX(j),p.getY(j),z);
    }
  }
  function lettered(x,y,z,w,h){
    let hits=0;
    for(let k=Math.floor((z-.061)*4);k<=Math.floor((z+.061)*4);k++){
      const g=ink.get(k);
      if(!g)continue;
      for(let j=0;j<g.length;j+=3){
        if(Math.abs(g[j+2]-z)<.061&&Math.abs(g[j]-x)<.46*w&&Math.abs(g[j+1]-y)<.478*h&&++hits>15)return true;
      }
    }
    return false;
  }
  let panels=0;
  for(const {q,g} of d.avenue){
    if(q.group!=='built'||q.dynamic||q.glass||q.bounds[0][2]>-56)continue;
    const ind=g.index.array;
    const {label,position:p,uv}=g.attributes;
    for(let a=0;a<ind.length-5;a+=3){
      const A=ind[a],B=ind[a+1],C=ind[a+2],D=ind[a+5];
      const id=label.getX(A);
      if(!types.has(id)||p.getZ(A)>-56.||p.getY(A)>6.25||p.getZ(A)<-244)continue;
      if(ind[a+3]!==A||ind[a+4]!==C||label.getX(D)!==id)continue;
      const x=p.getX(A),y=p.getY(A),z=p.getZ(A);
      const ux=p.getX(C)-x,uy=p.getY(C)-y,uz=p.getZ(C)-z;
      const width=Math.hypot(ux,uz),height=Math.abs(uy);
      if(height<.255||width<.316||width>9||height>4.01)continue;
      if(Math.abs(uz)<.04&&lettered(x+ux*.5,y+uy*.5,z,width,height))continue;
      const aspect=width/height,off=Math.abs(Math.round(z*1.074+x*.539));
      const kind=aspect>2.2?off%16:aspect<.582?20+off%16:48+off%12;
      const key=id*100+kind;
      if(!remap.has(key)){
        const n=d.surfaces.length;remap.set(key,n);
        d.surfaces.push({...d.surfaces[id],id:n,tex:20+kind});
      }
      const axis=Math.abs(ux)>Math.abs(uz);
      const norm=g.attributes.direction;
      const flip=axis?norm.getZ(A)*ux<0:norm.getX(A)*uz>0;
      for(const j of [A,B,C,D]){
        const u=axis?(p.getX(j)-x)/ux:(p.getZ(j)-z)/uz;
        const v=(p.getY(j)-y)/uy;
        label.setX(j,remap.get(key));
        uv.setXY(j,flip?1-u:u,uy>0?1-v:v);
      }
      panels++;a+=3;
    }
  }
  d.signFaces=panels;
}
// A traffic slot is distinct from a source model. Keep Blender's original
// animation indices intact and share the geometry, including the index
// buffer. Only the two 16-bit labels (rig and lamp) vary per placement.
function placeTraffic(d){
  const {stage,surfaces,traffic}=d;
  const originals=stage.cars.length;
  const models=[...stage.cars.keys(),...extraModels];
  d.vehicles=models.map((model,i)=>{
    const source=stage.cars[model],copy=i>=originals;
    const actor=copy?stage.nodes.length+24+5*(i-originals):source;
    const links=new Map();
    let rear=[];
    if(model>0&&model<=3)rear=[433+2*(model-1),434+2*(model-1)];
    if(model>=4){
      const tag=stage.nodes[source].name.split(' / ').pop();
      const dimmer=surfaces.findIndex(m=>m.name==='Turn repeater / '+tag);
      if(dimmer<390||dimmer>405)throw Error('车辆材质缺失 '+tag);
      rear=[45,61,134,156].map(base=>base+dimmer-390);
    }
    if(copy){
      for(const id of rear){
        links.set(id,surfaces.length);
        surfaces.push({...surfaces[id],id:surfaces.length,original:id});
      }
    }
    for(const part of traffic){
      if(part.q.root!==source)continue;
      if(!copy){part.q.slot=i;continue}
      const basis=part.g,g=new T.BufferGeometry();
      const a=basis.attributes.label.clone();
      for(let k=0;k<a.count;k++){
        const id=a.getX(k);
        a.setXY(k,links.get(id)??id,a.getY(k)+actor-source);
      }
      for(const [name,attr] of Object.entries(basis.attributes))g.setAttribute(name,name==='label'?a:attr);
      g.setIndex(basis.index);
      g.boundingSphere=basis.boundingSphere;g.boundingBox=basis.boundingBox;
      traffic.push({g,q:{...part.q,slot:i,root:actor,key:part.q.key+' / '+i}});
    }
    return {actor,source,i,model,rear:rear.map(id=>(links.get(id)??id)*16+7)};
  });
}
export async function load(progress) {
  let completed=0;
  const parts=[
    ...['stage','surfaces','drips','audio','music','clouds','ranges','occlusion'].map(k=>[k,json('assets/'+k+'.json')]),
    ['indexLayout',json('assets/detail.json')],
    ['indexPool',bytes('assets/detail.bin.gz').then(gunzip)],
    ['visibility',bytes('assets/occlusion.bin.gz').then(gunzip).then(a=>new Uint32Array(a))],
    ['motion',bytes('assets/motion.bin.gz').then(gunzip).then(a=>new Float32Array(a))],
    ...['avenue','trees','traffic','rail'].map(k=>[k,bytes('assets/mesh/'+k+'.glb').then(parseLayer)]),
    ['detail',layers('detail',3,false)],['wall',layers('wall',9)],['leaf',layers('leaf',3,false)],
    ['relief',layers('relief',9,true,false)],
    ['grain',texture('grain.png')],['cloud',texture('clouds.webp',false,true,4)],
    ['env',texture('dome.png',false,false)],['roof',field('roof.png',1)],
    ['street',texture('street.png',false,false,4)],
    ['pools',texture('pools.png',false,true,8)],['dye',field('aggregate.png',2)],
    ...['common','sky','patina','blockVert','block','objectVert','object','reflect','road','post','rainVert','rain','glow','shadow'].map(k=>[k,text('src/'+k+'.glsl')])
  ];
  const d=Object.fromEntries(await Promise.all(parts.map(async ([k,p])=>{
    const a=await p;
    progress(++completed/parts.length*.82);
    return [k,a];
  })));
  completeFleet(d);
  cabFront(d);
  fitSigns(d);
  placeTraffic(d);
  d.geo=[...d.avenue,...d.trees,...d.traffic,...d.rail];
  d.env.wrapS=T.RepeatWrapping;
  return d;
}
