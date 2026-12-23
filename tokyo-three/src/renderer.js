// 固定视角下，静态几何的颜色和深度只画一次。阴影与反射仍随动画更新。
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {FXAAShader} from 'three/addons/shaders/FXAAShader.js';
import {cityLights} from './horizon.js';

const uniform = value=>({value});
const fullscreen = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
async function shader(name) {
  const res=await fetch(new URL('../shaders/'+name,import.meta.url));
  if (!res.ok) throw Error('读取着色器失败 '+name);
  return res.text();
}

export async function createRenderer(canvas, shot, opts) {
  const [restoreCode,composition] = await Promise.all(['restore.frag','compose.frag'].map(shader));
  const {scene,pose,bounds}=shot;
  const gpu=new T.WebGLRenderer({canvas, antialias:false, alpha:false, preserveDrawingBuffer:true});
  gpu.setSize(opts.width,opts.height,false);
  gpu.setClearColor(0x000000,0);
  gpu.autoClear=false;
  gpu.info.autoReset=false;
  const gl=gpu.getContext();
  // 在加灯和构建远景之前，用纯白材质单独检查主体，避免背景亮度掩盖取景失败。
  const probe=new T.WebGLRenderTarget(224,126);
  const plain=new T.MeshBasicMaterial({side:T.DoubleSide});
  const mask=new Uint8Array(probe.width*probe.height*4);
  scene.overrideMaterial=plain;
  shot.selectView(()=>{
    const samples=[0,Math.floor(shot.frames/3),Math.floor(shot.frames/2),shot.frames-1];
    for(const i of new Set(samples)) {
      pose(i);
      shot.camera.layers.enableAll();
      gpu.setRenderTarget(probe);
      gpu.clear();
      gpu.render(scene,shot.camera);
      gpu.readRenderTargetPixels(probe,0,0,probe.width,probe.height,mask);
      let count=0;
      for(let k=0;k<mask.length;k+=4) if(mask[k]>100) count++;
      if(count>8) return true;
    }
    return false;
  });
  scene.overrideMaterial=null;
  gpu.setRenderTarget(null);
  probe.dispose();
  plain.dispose();
  const camera=shot.camera;
  const hdr=gpu.extensions.has('EXT_color_buffer_float')||gpu.extensions.has('EXT_color_buffer_half_float');
  const rain=opts.look==='rain';
  const center=bounds.getCenter(new T.Vector3());
  const lightDirection=new T.Vector3(-3.8,5,-2.3).normalize();
  const background=rain && !opts.noFloor && shot.meta.camera==='auto' ? cityLights() : null;
  const pmrem=new T.PMREMGenerator(gpu);
  const room=new RoomEnvironment();
  scene.environment=pmrem.fromScene(room,.035).texture;
  scene.environmentIntensity=rain ? .27 : .71;
  room.dispose();
  pmrem.dispose();
  // 环境反射、主光和轮廓光分开。投影从光源视角的几何深度计算。
  const key=new T.DirectionalLight(rain ? 0xffc38b : 0xfff0dc,rain ? 2.36 : 2.5);
  key.position.copy(lightDirection);
  const rim=new T.DirectionalLight(rain ? 0xffb478 : 0xc8e1ff,rain ? 2.62 : 1.52);
  rim.position.set(2.1,1.3,-1.35);
  const fill=new T.DirectionalLight(0xb3d8ff,rain?.34:.51);
  fill.position.set(-.25,1,3.5);
  for(const lamp of [key,rim,fill]) {lamp.layers.enableAll();scene.add(lamp);}

  function target(w,h,depth=true,floating=true) {
    const rt=new T.WebGLRenderTarget(w,h,{
      type:hdr && floating ? T.HalfFloatType : T.UnsignedByteType,depthBuffer:depth
    });
    if(depth) {
      rt.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);
      rt.depthTexture.minFilter=rt.depthTexture.magFilter=T.NearestFilter;
    }
    return rt;
  }
  const ss=opts.samples, w=opts.width*ss, h=opts.height*ss;
  const main=target(w,h), still=target(w,h);
  const reflection=target(opts.width,opts.height), stillMirror=target(opts.width,opts.height);
  const shadow=target(2048,2048,true,false), contact=target(768,768,true,false);
  const city=target(opts.width,opts.height), cityMirror=target(opts.width,opts.height);
  const mirror=camera.clone(false), eyeVP=new T.Matrix4(), mirrorVP=new T.Matrix4();
  const lightEye=new T.OrthographicCamera(-4.4,4.4,4.4,-4.4,.01,18);
  lightEye.position.copy(center).addScaledVector(lightDirection,9);
  lightEye.lookAt(center);
  const below=new T.OrthographicCamera(-3.8,3.8,3.8,-3.8,.01,7);
  below.position.set(0,-.02,0);
  below.up.set(0,0,-1);
  below.lookAt(0,1,0);
  function vp(cam) {
    cam.updateMatrixWorld();
    return new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
  }
  const depthOverride=new T.MeshDepthMaterial({side:T.DoubleSide});
  const screen=new T.Scene(), plane=new T.Mesh(new T.PlaneGeometry(2,2),null);
  const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  plane.frustumCulled=false;
  screen.add(plane);
  const restore=new T.ShaderMaterial({vertexShader:fullscreen,fragmentShader:restoreCode,
    uniforms:{colorMap:uniform(null), zMap:uniform(null)},depthTest:true,depthWrite:true,depthFunc:T.AlwaysDepth});
  const params={
    picture:uniform(main.texture),zMap:uniform(main.depthTexture),mirrorMap:uniform(reflection.texture),
    shadowMapTex:uniform(shadow.depthTexture),bottomMap:uniform(contact.depthTexture),
    lightVP:uniform(vp(lightEye)),bottomVP:uniform(vp(below)),mirrorVP:uniform(mirrorVP),
    invVP:uniform(new T.Matrix4()),eye:uniform(camera.position),lightDir:uniform(lightDirection),
    pixel:uniform(new T.Vector2(1/opts.width,1/opts.height)),clockTime:uniform(0),
    rain:uniform(rain),ground:uniform(!opts.noFloor),shadows:uniform(!opts.noShadows),
    cityMap:uniform(city.texture), cityMirrorMap:uniform(cityMirror.texture), urban:uniform(!!background),
    exposure:uniform(opts.exposure),vertical:uniform(camera.isOrthographicCamera===true)
  };
  const finish=new T.ShaderMaterial({vertexShader:fullscreen,fragmentShader:composition,
    uniforms:params,depthWrite:false,depthTest:false});
  // 先完成亮度压缩和 sRGB 转换，再用 FXAA 处理高光边缘，避免线性空间的高亮锯齿。
  const graded=target(opts.width,opts.height,false,false);
  const smooth=new T.ShaderMaterial({
    vertexShader:fullscreen,fragmentShader:FXAAShader.fragmentShader,
    uniforms:{tDiffuse:uniform(graded.texture),resolution:params.pixel},depthTest:false,depthWrite:false
  });
  function blit(material,output) {
    gpu.setRenderTarget(output);
    plane.material=material;
    gpu.render(screen,ortho);
  }
  function geometry(cam,rt,layer) {
    if(layer===null) cam.layers.enableAll();
    else cam.layers.set(layer);
    gpu.setRenderTarget(rt);
    gpu.clear();
    gpu.render(scene,cam);
  }
  function shadows() {
    // 从灯位看遮挡物，从地板下方向上看最近的表面。透明玻璃不参与实体投影。
    const hidden=[];
    scene.traverseVisible(obj=>{
      if (obj.material?.transparent && obj.material.opacity<.85) hidden.push(obj);
    });
    for(const obj of hidden) obj.visible=false;
    scene.overrideMaterial=depthOverride;
    geometry(lightEye,shadow,null);
    if (!opts.noFloor) geometry(below,contact,null);
    scene.overrideMaterial=null;
    for(const obj of hidden) obj.visible=true;
  }
  function view(cam,rt,background,cache) {
    if (!cache) {
      geometry(cam,rt,null);
      return;
    }
    restore.uniforms.colorMap.value=background.texture;
    restore.uniforms.zMap.value=background.depthTexture;
    blit(restore,rt);
    cam.layers.set(1);
    gpu.render(scene,cam);
  }
  let dirty=true, shadowDirty=true;
  function renderFrame(i,{cache=true}={}) {
    if (!Number.isInteger(i)||i<0||i>=shot.frames) throw RangeError('帧号超出范围');
    if (gl.isContextLost()) throw Error('WebGL 上下文丢失，请尝试 --samples 1');
    gpu.info.reset();
    pose(i);
    const current=vp(camera);
    if (!current.equals(eyeVP)) dirty=true;
    const useMirror=!opts.noFloor && camera.position.y>.001;
    if (dirty) {
      eyeVP.copy(current);
      params.invVP.value.copy(current).invert();
      mirror.copy(camera,false);
      mirror.position.y*=-1;
      const axis=camera.getWorldDirection(new T.Vector3());
      axis.y*=-1;
      mirror.up.set(0,1,0).applyQuaternion(camera.quaternion);
      mirror.up.y*=-1;
      mirror.lookAt(axis.add(mirror.position));
      mirrorVP.copy(vp(mirror));
    }
    params.ground.value=useMirror;
    params.clockTime.value=i/shot.fps;
    if (!opts.noShadows && (shot.hasMotion || shadowDirty || !cache)) {
      shadows();
      shadowDirty=false;
    }
    const rebuild=cache && dirty;
    if (background && (dirty || !cache)) {
      for (const [cam,rt] of [[camera,city],[mirror,cityMirror]]) {
        cam.layers.enableAll();
        gpu.setRenderTarget(rt);
        gpu.clear();
        gpu.render(background,cam);
      }
    }
    if (rebuild) {
      geometry(camera,still,0);
      if (useMirror) geometry(mirror,stillMirror,0);
      dirty=false;
    }
    if (useMirror) view(mirror,reflection,stillMirror,cache);
    view(camera,main,still,cache);
    blit(finish,graded);
    blit(smooth,null);
    if (gl.getError()!==gl.NO_ERROR) throw Error('WebGL 渲染失败，请检查控制台');
    const {calls,triangles}=gpu.info.render;
    return {i,calls,triangles,rebuild};
  }
  return {renderFrame, invalidate(){dirty=shadowDirty=true;}};
}
