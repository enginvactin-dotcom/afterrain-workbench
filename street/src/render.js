import * as T from 'three';
import {district} from './neighborhood.js';
import {plateAtlas} from './plates.js';
import { Animation } from './time.js';
import {prepareSubset,selectSubset,viewBit,visibleCar,prepareMotion,chooseMotion,preparePlants} from './visibility.js';

const v = value => ({value});
const screenVertex=`out vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,1.,1.);}`;
function surface(vertexShader,fragmentShader,uniforms,options={}){
  return new T.ShaderMaterial({glslVersion:T.GLSL3,vertexShader,fragmentShader,uniforms,
    side:T.DoubleSide,toneMapped:false,...options});
}
// Colour still uses conventional alpha. In HDR the extra channel stores
// reciprocal depth, so a rain filament or a pane must leave it untouched.
const glaze={transparent:true,depthWrite:false,blending:T.CustomBlending,
  blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
  blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor};
const flip=new T.Matrix4().makeScale(1,-1,1);
const sphere=new T.Sphere();
const vp=new T.Matrix4(), frustum=new T.Frustum();

// Adjacent visible runs are coalesced into a single indexed call. The
// original buffer and depth order are shared by the eye and the mirror.
function cullCells(mesh,volume){
  const g=mesh.geometry;
  const cells=mesh.subranges,groups=g.groups;
  let count=0,start=0,length=0;
  for(const cell of cells){
    if(!cell.count)continue;
    if(volume.intersectsBox(cell.bounds)){
      if(!length){
        if(count===groups.length)g.addGroup(start,cell.count,0);
        else {groups[count].start=start;groups[count].count=cell.count}
        count++;
      }else groups[count-1].count+=cell.count;
      length+=cell.count;
    }else length=0;
    start+=cell.count;
  }
  groups.length=count;
  return count>0;
}

// Keep only plants contributing to the current camera, tested separately
// for the direct view and its wider reflected cone. Reuse the packed vertex
// buffers, copying instance data only if the visible subset actually changes.
function cullPlants(mesh,volume){
  const {boxes,ids,rows,tint,effect}=mesh.userData.selection;
  let n=0,changed=false;
  const attrs=mesh.geometry.attributes,mat=mesh.instanceMatrix;
  for(let i=0;i<boxes.length;i++){
    if(!volume.intersectsBox(boxes[i]))continue;
    if(ids[n]!==i){
      mat.array.set(rows.subarray(i*16,i*16+16),n*16);
      attrs.tint.array.set(tint.subarray(i*4,i*4+4),n*4);
      attrs.effect.array.set(effect.subarray(i*2,i*2+2),n*2);
      changed=true;ids[n]=i;
    }
    n++;
  }
  if(changed)mat.needsUpdate=attrs.tint.needsUpdate=attrs.effect.needsUpdate=true;
  mesh.count=n;
  return n>0;
}

const SETS=[
  {name:'节能',width:1280,aa:2,ss:1,mirror:.396,drops:21000,shadow:512},
  {name:'均衡',width:1728,aa:4,ss:1,mirror:.54,drops:34000,shadow:768},
  {name:'精细',width:1920,aa:4,ss:1.32,mirror:.706,drops:49000,shadow:1024},
  {name:'影院',width:2560,aa:8,ss:1.50,mirror:1.,drops:64000,shadow:1536}
];
export const grades=SETS.map(s=>s.name);
const setTexture=(obj,name,tex)=>{obj[name].value=tex};
export class District {
  constructor(renderer,d,view,grade=2) {
    const r=this.r=renderer;
    this.d=d;
    this.view=view;
    this.grade=grade;
    r.info.autoReset=false;
    r.setPixelRatio(1);
    r.setClearColor(0x14171f,1);
    r.autoClear=true;
    r.sortObjects=true;
    this.hdr=r.extensions.has('EXT_color_buffer_float');
    this.type=this.hdr?T.HalfFloatType:T.UnsignedByteType;
    const anim=this.anim=new Animation(d);
    const screenToWorld=new T.Matrix4();
    const windField=d.cloud;
    // Actual EEVEE/Cycles area lights have no emissive shape in the mirror.
    // Retain their locations and energy for a finite specular footprint on the road.
    const shop=[9,10,12,20,21,22,23,24,49,50].map(i=>d.stage.lights[i]);
    const uniforms=this.u={
      rig:v(anim.rig),vehicleGate:v(1),surfaces:v(anim.materials),cars:v(anim.cars),carCount:v(0),lamps:v(anim.lamps),lampCount:v(0),
      rings:v(anim.rings),trains:v(anim.train),coachVelocity:v(anim.velocities),rain:v(0),wave:v(0),moisture:v(0),seconds:v(0),
      shopPos:v(shop.map(l=>new T.Vector4(...l.p,l.size[0]))),
      shopLight:v(shop.map(l=>new T.Vector4(...l.rgb,l.energy))),
      resolution:v(new T.Vector2()),pixelSize:v(new T.Vector2()),anchor:v(view.center),anchorRight:v(view.right),newRoof:v(null),
      lens:v(new T.Vector2()),eyeNow:v(new T.Vector3()),pastVP:v(new T.Matrix4()),shutter:v(new T.Vector2()),
      pass:v(0),screenToWorld:v(screenToWorld),sunUV:v(view.sunUV),strength:v(1.),
      cloud:v(windField),cloudShift:v(new T.Vector2(.464,.6025)),
      mirror:v(null),mirrorVP:v(new T.Matrix4()),mirrorWidth:v(1024),mirrorScale:v(new T.Vector2()),ss:v(1),screenFocal:v(980),
      frame:v(null),bloom:v(null),sunVP:v(new T.Matrix4()),occluders:v(null),
      blockProbe:v(null),probeOrigin:v(new T.Vector3(0,2.45,-30)),useProbe:v(0)
    };
    for(const name of ['detail','wall','leaf','grain','relief','env','street','pools','dye','roof'])uniforms[name]=v(d[name]);
    const scene=this.world=new T.Scene();
    uniforms.lettering=v(plateAtlas());
    const cityShader=surface(d.blockVert,d.common+d.patina+d.block,uniforms,{side:T.FrontSide});
    cityShader.name='桜川 / 傍の街';
    const leaves=surface(d.blockVert,d.common+d.patina+d.block,uniforms);
    leaves.name='桜川 / 植栽';
    this.city=district(scene,cityShader,d,leaves);
    uniforms.newRoof.value=this.city.roof;
    uniforms.parkMap=v(this.city.park);
    const lib=new Map(),motionCache=new Map();
    for(const part of this.city.parts){
      part.renderOrder=1;
      if(part.userData.selection)preparePlants(part);
    }
    this.meshes=d.geo.map(({g,q})=>{
      const road=q.group==='road';
      const defs={};
      if(q.dynamic)defs.RIGGED=1;
      if(q.instances.length)defs.INSTANCED=1;
      if(q.glass)defs.GLASS=1;
      if(q.paint)defs.PAINT=1;
      const type={motors:'ROAD_CAR',trains:'TRAIN',passengers:'PASSENGER',flora:'LEAVES',rain:'DROP',road:'GROUND'}[q.group];
      if(type)defs[type]=1;
      const key=Object.keys(defs).join('.');
      if(!lib.has(key)){
        const mat=surface(d.objectVert,d.common+d.patina+(road?d.road:d.object),uniforms,
         {...(q.glass?glaze:{}),forceSinglePass:true,defines:defs});
        mat.name=key||'District';
        lib.set(key,mat);
      }
      const obj=new T.Mesh(g,lib.get(key));
      if(q.group==='motors'){
        // Beyond the last buildings, fade the whole car through the same
        // opacity envelope as its lamps, shadow and road reflection.
        const fade=surface(d.objectVert,d.common+d.patina+d.object,{...uniforms,vehicleGate:v(1)},
          {...glaze,depthWrite:!q.glass,forceSinglePass:true,defines:defs});
        fade.name=key+' / distance';
        obj.vehicle={car:anim.fleet[q.slot],solid:obj.material,fade};
      }
      if(d.ranges[q.key]){
        obj.material=[obj.material];
        obj.subranges=d.ranges[q.key].map(([count,x,y,z,a,b,c])=>({
          count,bounds:new T.Box3(new T.Vector3(x/256,y/256,z/256),new T.Vector3(a/256,b/256,c/256))
        }));
      }
      if(!q.glass&&(q.group==='built'||q.group==='flora')){
        const k='reflection.'+key;
        if(!lib.has(k)){
          const mat=surface(d.objectVert,d.common+d.reflect,uniforms,{defines:defs});
          mat.name=k;lib.set(k,mat);
        }
        obj.faces=[obj.material,obj.subranges?[lib.get(k)]:lib.get(k)];
      }
      obj.name=q.key;
      obj.userData=q;
      if(q.group==='built'||q.group==='flora')prepareSubset(d,obj);
      if(q.group==='trains'||q.group==='motors')prepareMotion(d,obj,motionCache);
      obj.matrixAutoUpdate=false;
      obj.frustumCulled=false;
      obj.renderOrder=road?(q.paint?4:3):q.glass?2:0;
      if(q.dynamic && !q.instances.length && (q.group==='built'||q.group==='flora')){
        q.attachments=[...new Set(g.attributes.label.array.filter((x,i)=>i%2===1))];
      }
      scene.add(obj);
      return obj;
    });
    this.screen=new T.PlaneGeometry(2,2);
    const sky=this.sky=new T.Mesh(this.screen,surface(screenVertex,d.common+d.sky,uniforms,{depthWrite:false}));
    sky.frustumCulled=false;sky.renderOrder=9;
    scene.add(sky);
    this.makeRain(d);
    this.shadowMat=surface(d.objectVert,d.shadow,uniforms,{defines:{RIGGED:1},colorWrite:false});
    this.mirCam=new T.PerspectiveCamera();
    this.mirCam.matrixAutoUpdate=false;
    this.mirCam.matrixWorldAutoUpdate=false;
    const light=this.solar=new T.OrthographicCamera(-28,28,6,-6,.2,155);
    const pt=new T.Vector3(0,8.4,-56.);
    light.position.set(.028,.1228,-1).normalize().multiplyScalar(72).add(pt);
    light.lookAt(pt);light.updateMatrixWorld(true);
    this.u.sunVP.value.multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse);
    this.glow=new T.Mesh(this.screen,surface(screenVertex,d.glow,uniforms,{depthTest:false,depthWrite:false}));
    this.post=new T.Mesh(this.screen,surface(screenVertex,d.post,uniforms,{depthTest:false,depthWrite:false}));
    this.glow.frustumCulled=this.post.frustumCulled=false;
    this.ortho=new T.OrthographicCamera(-1,1,1,-1,0,2);
    this.id=0;this.width=0;this.height=0;
    this.cullSolid=true;this.reduceLeaves=true;this.reduceTraffic=true;this.reduceCity=true;
    this.probes=[];
    this.previousTime=null;
    this.previousMatrix=new T.Matrix4();
  }
  makeRain(d) {
    const g=new T.InstancedBufferGeometry();
    const drop=new T.PlaneGeometry(1,1);
    g.setAttribute('position',drop.attributes.position);
    g.setAttribute('uv',drop.attributes.uv);g.setIndex(drop.index);
    const a=new Float32Array(64000*4);
    let s=184037;
    for(let i=0;i<a.length;i++){s=(Math.imul(s,1664525)+1013904223)>>>0;a[i]=s/4294967296}
    g.setAttribute('seed',new T.InstancedBufferAttribute(a,4));
    const rain=surface(d.rainVert,d.rain,this.u,{...glaze,forceSinglePass:true});
    this.drops=new T.Mesh(g,rain);
    this.drops.renderOrder=22;
    this.drops.frustumCulled=false;
    this.world.add(this.drops);
  }
  get quality(){return SETS[this.grade]}
  resize(width,height,dpr=1,grade=this.grade){
    const changed=this.grade!==grade;
    this.grade=grade;
    const q=this.quality;
    this.view.aspect=width/height;
    this.view.update(0);
    const scale=Math.min(Math.max(1,dpr),Math.sqrt(q.width*q.width*.5625/(width*height)),2.0);
    const w=Math.max(4,Math.round(width*scale/2)*2);
    const h=Math.max(4,Math.round(height*scale/2)*2);
    if(w===this.width && h===this.height && !changed)return;
    this.width=w;this.height=h;this.r.setSize(w,h,false);
    const sw=2*Math.round(w*q.ss/2),sh=2*Math.round(h*q.ss/2);
    this.u.ss.value=q.ss;
    this.u.resolution.value.set(sw,sh);
    this.u.pixelSize.value.set(1/w,1/h);
    for(const rt of [this.frame,this.mirror,this.bloom,this.shade])rt?.dispose();
    const target=(w,h,spec)=>new T.WebGLRenderTarget(Math.ceil(w),Math.ceil(h),{type:this.type,...spec});
    const mipmap={generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter};
    // Reciprocal depth travels in frame.a. The separate multisample
    // depth buffer is never sampled. Resolve just the HDR colour.
    this.frame=target(sw,sh,{resolveDepthBuffer:false,storeMultisampledDepthBuffer:false,samples:Math.min(this.r.capabilities.maxSamples,q.aa)});
    this.mirror=target(w*q.mirror,h*q.mirror,mipmap);
    this.bloom=target(w*.5,h*.5,{depthBuffer:false,...mipmap});
    // Only depth is sampled. Keep a minimal colour attachment for Three's
    // framebuffer path and mask all colour writes in this pass.
    this.shade=target(q.shadow,q.shadow/2,{format:T.RedFormat,type:T.UnsignedByteType,
         depthTexture:new T.DepthTexture(q.shadow,q.shadow/2,T.UnsignedIntType)});
    this.u.mirrorWidth.value=this.mirror.width;
    this.drops.geometry.instanceCount=q.drops;
    setTexture(this.u,'mirror',this.mirror.texture);
    setTexture(this.u,'frame',this.frame.texture);
    setTexture(this.u,'bloom',this.bloom.texture);
    setTexture(this.u,'occluders',this.shade.depthTexture);
    this.lastShade=-1;
  }
  setupCamera(camera,pass){
    camera.updateMatrixWorld(true);
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    this.u.screenToWorld.value.copy(vp).invert();
    this.u.pass.value=pass;
    frustum.setFromProjectionMatrix(vp);
    const anim=this.anim;
    const bit=this.cullSolid?viewBit(this.d,this.view,camera,pass):0;
    const drops=pass===0 && this.u.rain.value>.0001;
    this.drops.visible=drops;
    this.sky.visible=pass!==3;
    for(const part of this.city.parts){
      if(part.foliage)part.geometry=part.foliage[+(this.reduceCity&&this.grade<3&&(pass===1||this.grade<2||this.view.index===7))];
      part.visible=pass!==3&&frustum.intersectsBox(part.userData.bounds)
        &&(!part.userData.selection||cullPlants(part,frustum));
    }
    for(const mesh of this.meshes){
      const q=mesh.userData,g=mesh.geometry;
      let show=true;
      if(pass===3&&q.group!=='trains')show=false;
      else if(pass===2 && (q.group!=='built'&&q.group!=='flora'))show=false;
      else if(pass>0 && (q.group==='road'||q.group==='rain'))show=false;
      else if(pass===3&&q.glass)show=false;
      else if(q.instances.length) {
        if(pass!==0 && q.group==='passengers')show=false;
        else{
          let n=0;
          const attr=g.attributes.actorIndex;
          for(const j of q.instances){
            sphere.copy(g.boundingSphere).applyMatrix4(anim.actors[j]);
            if(frustum.intersectsSphere(sphere))attr.array[n++]=j;
          }
          g.instanceCount=n;attr.needsUpdate=true;show=n>0;
        }
      }else if(q.group==='trains'){
        show=anim.train[2+q.rail]>.5;
        if(show){
          sphere.center.copy(anim.coaches[4*q.rail+q.car].center);sphere.radius=10.16;
          show=frustum.intersectsSphere(sphere);
        }
      }else if(q.group==='motors'){
        const {car,solid,fade}=mesh.vehicle;
        fade.uniforms.vehicleGate.value=car.lightGate;
        mesh.material=car.lightGate===1?solid:fade;
        sphere.center.copy(car.center);sphere.center.y+=1;sphere.radius=2.95;
        show=car.visible&&frustum.intersectsSphere(sphere)&&visibleCar(this.d,car,bit);
        // A packed GLB bound is in body coordinates. Submit opaque cars
        // in actual near-to-far order so the queue hides its own overdraw.
        if(show&&!mesh.material.transparent)
          mesh.renderOrder=car.center.distanceToSquared(anim.listener)*.000001;
      }else if(mesh.subset){
        show=(q.dynamic||frustum.intersectsBox(mesh.subset.full.boundingBox))&&
          selectSubset(mesh,bit,pass,this.reduceLeaves?this.grade:3,this.view.center)&&
          (!mesh.subranges||cullCells(mesh,frustum));
      }else if(mesh.subranges){
        show=(q.dynamic||frustum.intersectsBox(g.boundingBox))&&cullCells(mesh,frustum);
      }else if(q.attachments){
        show=false;
        for(const j of q.attachments){
          sphere.copy(g.boundingSphere).applyMatrix4(anim.actors[j]);
          if(frustum.intersectsSphere(sphere)){show=true;break}
        }
      }else if (!q.dynamic) {
        show=frustum.intersectsBox(g.boundingBox);
      }
      if(show&&mesh.motionLevels)chooseMotion(mesh,pass,this.reduceTraffic?this.grade:3,camera,sphere.center);
      if(mesh.faces)mesh.material=mesh.faces[+(pass===1&&this.grade<3)];
      mesh.visible=show;
    }
  }
  captureProbe(y,z,size) {
    const rt=new T.WebGLCubeRenderTarget(size,{type:this.type,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
    const cam=new T.CubeCamera(.18,390,rt);
    cam.position.set(0,y,z);
    cam.updateMatrixWorld(true);
    const old=this.world.onBeforeRender;
    this.u.useProbe.value=0;
    this.u.blockProbe.value=null;
    this.world.onBeforeRender=(_r,_s,camera)=>this.setupCamera(camera,2);
    cam.update(this.r,this.world);
    this.world.onBeforeRender=old;
    this.probes.push({rt,origin:cam.position});
  }
  releaseDevice(){
    // Dispose while the old context is *lost*, before three.js replaces
    // its property caches. Old targets must never be deleted on a new GL.
    for(const rt of [this.frame,this.mirror,this.bloom,this.shade,...this.probes.map(p=>p.rt)])rt?.dispose();
    this.probes.length=0;
    this.frame=this.mirror=this.bloom=this.shade=null;
    this.u.blockProbe.value=null;
    this.u.useProbe.value=0;
    this.width=this.height=0;
    this.lastShade=-1;
    for(const part of this.city.parts)part.dispose();
    const objects=[...this.city.parts,...this.meshes,this.drops,this.glow,this.post,this.sky];
    const geometries=new Set(objects.map(o=>o.geometry));
    for(const mesh of this.meshes)if(mesh.subset){
      geometries.add(mesh.subset.full);
      for(const bank of mesh.subset.banks)if(bank?.geometry)geometries.add(bank.geometry);
      if(mesh.subset.reduced)geometries.add(mesh.subset.reduced.full);
    }
    for(const part of this.city.parts)if(part.foliage)for(const geom of part.foliage)geometries.add(geom);
    for(const mesh of this.meshes)if(mesh.motionLevels)for(const geom of mesh.motionLevels)geometries.add(geom);
    for(const g of geometries)g.dispose();
    const materials=new Set([...objects.map(o=>o.material).flat(),this.shadowMat]);
    for(const obj of this.meshes)if(obj.vehicle){
      materials.add(obj.vehicle.fade);
      materials.add(obj.vehicle.solid);
    }
    for(const obj of this.meshes)if(obj.faces)for(const m of obj.faces.flat())materials.add(m);
    for(const mat of materials)mat.dispose();
    for(const {value} of Object.values(this.u)){
      if(value?.isTexture&&!value.isRenderTargetTexture&&!value.isDepthTexture){
        value.dispose();value.needsUpdate=true;
      }
    }
  }
  async prepare(){
    // Link material variants together instead of waiting in the first draw
    // of each shader. The offscreen targets use linear output. Only the
    // final print pass is compiled against the browser drawing buffer.
    const r=this.r,c=this.view.camera;
    const extra=new Set([this.shadowMat]);
    for(const obj of this.meshes){
      if(obj.vehicle)extra.add(obj.vehicle.fade);
      if(obj.faces)extra.add(obj.subranges?obj.faces[1][0]:obj.faces[1]);
    }
    const mask=new T.Mesh(this.meshes[0].geometry,[...extra]);
    r.setRenderTarget(this.frame);
    const main=r.compileAsync(this.world,c);
    const mirror=r.compileAsync(mask,c,this.world);
    const glow=r.compileAsync(this.glow,this.ortho,this.world);
    r.setRenderTarget(null);
    const post=r.compileAsync(this.post,this.ortho,this.world);
    await Promise.all([main,mirror,glow,post]);
  }
  start(t){
    this.anim.apply(t);
    this.u.rain.value=this.u.wave.value=this.u.moisture.value=this.u.seconds.value=0;
    this.u.lampCount.value=0;
    this.captureProbe(2.45,-30,192);
    this.captureProbe(8.3,-55.6,128);
    this.u.useProbe.value=1.;
  }
  render(t) {
    const r=this.r,u=this.u,cam=this.view.camera;
    r.info.reset();
    this.id++;
    const moved=!this.anim.listener.equals(this.view.center);
    if(moved)this.anim.listener.copy(this.view.center);
    if(t.seconds!==this.anim.last || this.id===1)this.anim.apply(t);
    else if(moved)this.anim.lightTable();
    u.carCount.value=this.anim.carCount;
    u.rain.value=t.rain;u.moisture.value=t.mist;u.wave.value=t.ripples;
    u.seconds.value=t.weatherTime;
    u.lampCount.value=this.anim.lampCount;
    const ref=this.view.ref,f=this.view.lens,proj=cam.projectionMatrix.elements;
    const useLens=this.hdr&&this.grade>0;
    // Thin lens, in output pixels. The physical focus distance is per station.
    const aperture=f/ref.fstop;
    const circle=aperture/(1000*ref.focus-f)*proj[0]*this.width*.25;
    u.screenFocal.value=.5*proj[0]*this.width;
    u.lens.value.set(ref.focus,useLens?circle:0);
    // Keep transforms only. No past colour or depth sample is ever reused.
    const since=this.previousTime===null?0:t.seconds-this.previousTime;
    const continuous=this.previousStation===this.view.index&&since>.0005&&since<.075;
    const dt=continuous?since:1/60;
    u.eyeNow.value.copy(cam.position);
    if(continuous)u.pastVP.value.copy(this.previousMatrix);
    this.previousMatrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    if(!continuous)u.pastVP.value.copy(this.previousMatrix);
    u.shutter.value.set(dt,this.hdr&&!t.paused?Math.min(1/88,dt*.493)/dt:0);
    this.previousStation=this.view.index;this.previousTime=t.seconds;
    const probe=this.probes[[1,3,4,7,8].includes(this.view.index)?1:0];
    u.blockProbe.value=probe.rt.texture;
    u.probeOrigin.value.copy(probe.origin);
    if((t.services[0]||t.services[1]) && this.lastShade!==t.seconds){
      this.setupCamera(this.solar,3);
      this.world.overrideMaterial=this.shadowMat;
      r.setRenderTarget(this.shade);
      r.render(this.world,this.solar);
      this.world.overrideMaterial=null;this.lastShade=t.seconds;
    }
    const mirror=this.mirCam;
    mirror.matrixWorld.multiplyMatrices(flip,cam.matrixWorld).multiply(flip);
    mirror.matrixWorldInverse.copy(mirror.matrixWorld).invert();
    mirror.projectionMatrix.copy(cam.projectionMatrix);
    // Include sky and facades ABOVE the visible reflected cone for the wet
    // asphalt's rough lobe, instead of clipping reflection rays at the screen.
    const pe=mirror.projectionMatrix.elements;
    pe[0]/=1.30;pe[8]/=1.30;
    const tilt=Math.asin(cam.matrixWorld.elements[9]);
    const bottom=-.024-Math.max(-.25,Math.min(.50,tilt));
    const top=Math.max(.32,(1.-pe[9])/pe[5]+.246);
    pe[5]=2/(top-bottom);pe[9]=(top+bottom)/(top-bottom);
    u.mirrorScale.value.set(.5*pe[0],.5*pe[5]);
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    u.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    // A wider or downward-tilted rail camera may see the road under the bridge.
    // Test the two bottom rays against the top of the markings instead
    // of guessing from a station name. Skip only when the whole ground
    // plane is beyond the clipping volume, for any lens and aspect.
    const basis=cam.matrixWorld.elements;
    const slope=basis[5]*(proj[9]-1)/proj[5]-basis[9]+
      (basis[1]*proj[8]-Math.abs(basis[1]))/proj[0];
    if(cam.position.y+slope*cam.far<.10){
      this.setupCamera(mirror,1);
      r.setRenderTarget(this.mirror);
      r.render(this.world,mirror);
    }
    this.setupCamera(cam,0);
    r.setRenderTarget(this.frame);
    r.render(this.world,cam);
    r.setRenderTarget(this.bloom);
    r.render(this.glow,this.ortho);
    r.setRenderTarget(null);
    r.render(this.post,this.ortho);
    this.last={triangles:r.info.render.triangles,calls:r.info.render.calls,w:this.width,h:this.height};
  }
}
