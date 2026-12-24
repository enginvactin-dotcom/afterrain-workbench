// 模型适配层。只读 glTF / GLB / OBJ / FBX，Blender 文件先由 export_blender.py 转成 GLB。
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

async function load(url, ext) {
  if (ext === '.obj') {
    const {OBJLoader} = await import('three/addons/loaders/OBJLoader.js');
    const {MTLLoader} = await import('three/addons/loaders/MTLLoader.js');
    const loader = new OBJLoader();
    const text = await (await fetch(url)).text();
    const lib = /^mtllib\s+(.+)$/m.exec(text);
    if (lib) loader.setMaterials(await new MTLLoader().loadAsync(new URL(lib[1].trim(),url).href));
    return {scene:loader.parse(text), animations:[]};
  }
  if (ext === '.fbx') {
    const {FBXLoader} = await import('three/addons/loaders/FBXLoader.js');
    const scene = await new FBXLoader().loadAsync(url);
    return {scene, animations:scene.animations};
  }
  const {MeshoptDecoder} = await import('three/addons/libs/meshopt_decoder.module.js');
  const {DRACOLoader} = await import('three/addons/loaders/DRACOLoader.js');
  const draco = new DRACOLoader().setDecoderPath('/three/examples/jsm/libs/draco/gltf/');
  try {
    return await new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  } finally {
    draco.dispose();
  }
}

// 按动画轨道查找会移动的节点。父级动画会影响整个子树，找不到目标时保守地重画。
function animatedSet(root, clip, turn) {
  const nodes = new Set();
  const tag = obj => obj.traverse(n=>nodes.add(n));
  if (turn) tag(root);
  for (const track of clip?.tracks || []) {
    const binding = T.PropertyBinding.parseTrackName(track.name);
    const target = T.PropertyBinding.findNode(root,binding.nodeName);
    tag(target || root);
  }
  return nodes;
}

function filmCamera(box, aspect, options) {
  const camera = new T.PerspectiveCamera(31, aspect, .015, 140);
  const center = box.getCenter(new T.Vector3());
  const size=box.getSize(new T.Vector3());
  const az = T.MathUtils.degToRad(options.yaw ?? (size.z>3*size.x ? -62 : size.x>3*size.z ? -28 : -48));
  const el = T.MathUtils.degToRad(options.elevation ?? (options.look==='rain' ? 8 : 14));
  const away = new T.Vector3(Math.sin(az)*Math.cos(el), Math.sin(el), Math.cos(az)*Math.cos(el));
  const right = new T.Vector3().crossVectors(camera.up,away).normalize();
  const up = new T.Vector3().crossVectors(away,right);
  const tangent = Math.tan(T.MathUtils.degToRad(camera.fov/2));
  // 投影包围盒的八个角，在水平和垂直方向都留边。
  let distance = 0;
  const points=[];
  for (const y of [box.min.y,box.max.y]) {
    if (options.turntable) {
      for(let i=0;i<48;i++) {
        const a=Math.PI*i/24;
        points.push(new T.Vector3(box.max.x*Math.sin(a),y,box.max.z*Math.cos(a)));
      }
    } else {
      for (const x of [box.min.x,box.max.x]) for (const z of [box.min.z,box.max.z])
        points.push(new T.Vector3(x,y,z));
    }
  }
  for(const point of points) {
    const p=point.clone().sub(center);
    const needed = Math.max(Math.abs(p.dot(right))/(aspect*.85),Math.abs(p.dot(up))/.81);
    distance = Math.max(distance, p.dot(away)+needed/tangent);
  }
  camera.position.copy(center).addScaledVector(away,distance);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  const projected=new T.Box3().setFromPoints(points.map(p=>p.project(camera)));
  camera.filmOffset=(projected.min.x+projected.max.x)*.5*tangent*aspect*camera.getFilmWidth();
  return camera;
}

export async function loadShot(options) {
  const data = await load(new URL(options.url, location.href).href,options.ext);
  const root = data.scene;
  const clips = data.animations.filter(a=>a.duration>0 && a.tracks.length);
  const clip = clips[options.clip];
  if (!clip && options.clip) throw Error('不存在该动画编号，片段数 '+clips.length);
  if (clip && options.ext==='.fbx') {
    // FBX 常携带源工程的绝对起始时间。所有通道一起移动，保留相互时差。
    const start=clip.tracks.reduce((t,track)=>Math.min(t,track.times[0]),Infinity);
    if (Number.isFinite(start) && start>0) {
      for(const track of clip.tracks) track.shift(-start);
      clip.resetDuration();
    }
  }
  const mixer = new T.AnimationMixer(root);
  const action = clip && mixer.clipAction(clip);
  if (action) {
    action.setLoop(T.LoopOnce, 1);
    action.clampWhenFinished = true;
  }
  const fps = options.fps;
  const duration = options.seconds ?? (clip ? clip.duration : 6);
  const turn = options.turntable;
  const frames = (!turn && !clip) ? 1 : options.frames ?? Math.max(2,Math.round(fps*duration));
  const animated = animatedSet(root,clip,turn);
  const cameras = [], meshes = [];
  let changing = 0;
  root.traverseVisible(obj=>{
    if (obj.isCamera) cameras.push(obj);
    if (obj.isLight) obj.visible=false;
    if (!obj.isMesh && !obj.isLine && !obj.isPoints) return;
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    const glass = materials.some(m=>m.transparent || m.transmission>0);
    const dynamic = animated.has(obj) || (clip && obj.isSkinnedMesh) || glass;
    obj.layers.set(dynamic ? 1 : 0);
    if (dynamic) changing++;
    if (obj.isMesh) meshes.push(obj);
  });
  if (!meshes.length) throw Error('模型中没有可见的三角网格');
  function seek(t) {
    if (action) {
      action.reset().play();
      mixer.setTime(Math.min(t,clip.duration));
    }
    root.updateMatrixWorld(true);
  }
  // 使用整段动画的抽样包围盒。固定一次归一化，播放中不重新居中。
  const bounds = new T.Box3();
  const samples = clip ? 16 : 0;
  for (let k=0;k<=samples;k++) {
    seek(clip ? clip.duration*k/samples : 0);
    for (const obj of meshes) {
      if (obj.isSkinnedMesh || obj.isInstancedMesh) obj.computeBoundingBox();
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      bounds.union((obj.boundingBox || obj.geometry.boundingBox).clone().applyMatrix4(obj.matrixWorld));
    }
  }
  seek(0);
  const size = bounds.getSize(new T.Vector3());
  const scale = 4/Math.max(size.x,size.y,size.z);
  if (!Number.isFinite(scale) || scale<=0) throw Error('模型包围盒为空或坐标无效');
  const pivot = new T.Group(), normalized = new T.Group(), scene = new T.Scene();
  const center = bounds.getCenter(new T.Vector3());
  normalized.scale.setScalar(scale);
  normalized.position.set(-center.x,-bounds.min.y,-center.z).multiplyScalar(scale);
  normalized.add(root);
  pivot.add(normalized);
  scene.add(pivot);
  scene.updateMatrixWorld(true);
  bounds.applyMatrix4(normalized.matrixWorld);
  if (turn) {
    const radius = Math.hypot(size.x,size.z)*scale/2;
    bounds.min.x=bounds.min.z=-radius;
    bounds.max.x=bounds.max.z=radius;
  }
  let lens = !options.autoCamera && !turn && (cameras.find(c=>c.name===options.camera) || cameras[0]);
  if (lens?.isPerspectiveCamera && !options.shift && lens.aspect && lens.aspect!==1)
    options.height=Math.max(2,2*Math.round(options.width/lens.aspect/2));
  let camera = lens ? lens.clone(false) : filmCamera(bounds,options.width/options.height,options);
  if (!camera.isPerspectiveCamera && !camera.isOrthographicCamera) throw Error('需要透视或正交相机');
  if (lens) {
    // FBXLoader 把摄影机的裁剪面除以 1000，但网格和位置仍为原单位。
    // 统一长度尺度，避免远处的平面在重建法线时出现深度条纹。
    const clipUnits=scale*(options.ext==='.fbx'?1000:1);
    camera.near = Math.max(.0001,lens.near*clipUnits);
    camera.far = Math.max(160, (Number.isFinite(lens.far)?lens.far:100)*clipUnits);
    if (camera.isOrthographicCamera) {
      for(const p of ['left','right','top','bottom']) camera[p]*=scale;
    }
    camera.scale.setScalar(1);
    camera.matrixAutoUpdate=true;
  }
  camera.aspect = options.width/options.height;
  camera.updateProjectionMatrix();
  if (lens && options.shift) {
    const [sx,sy]=options.shift;
    const offset=camera.isPerspectiveCamera ? 8 : 12;
    const factor=camera.isPerspectiveCamera ? 2 : -2;
    camera.projectionMatrix.elements[offset]+=factor*sx*Math.max(1,1/camera.aspect);
    camera.projectionMatrix.elements[offset+1]+=factor*sy*Math.max(1,camera.aspect);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  const fbxRotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-Math.PI/2);
  let fixFBX=options.ext==='.fbx';
  function pose(frame) {
    pivot.rotation.y=turn ? frame/frames*2*Math.PI : 0;
    seek(frame/fps);
    scene.updateMatrixWorld(true);
    if (lens) {
      lens.getWorldPosition(camera.position);
      lens.getWorldQuaternion(camera.quaternion);
      if (fixFBX) camera.quaternion.multiply(fbxRotation);
    }
    camera.updateMatrixWorld();
  }
  pose(0);
  const shot={scene,camera,bounds,pose,frames,fps,hasMotion:!!clip || turn,
    selectView(hasSubject) {
      // 先试文件的镜头。FBX 导出器的坐标约定不一致，必要时再试未校正的朝向。
      if (lens && !hasSubject()) {
        fixFBX=false;
        if (options.ext!=='.fbx' || !hasSubject()) {
          lens=null;
          camera=filmCamera(bounds,options.width/options.height,options);
          shot.camera=camera;
          shot.meta.camera='auto';
          shot.meta.fallback='原摄影机没有拍到模型，已自动取景';
        }
      }
      if (!lens && !hasSubject()) throw Error('预览中没有可见模型，请检查网格、尺度或视角');
      pose(0);
      // 记录原场景的原点和三个单位轴端点，供跨渲染器的镜头校验使用。
      if (lens && options.ext==='.glb') {
        shot.meta.axisPixels=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(p=>{
          const ndc=new T.Vector3(...p).applyMatrix4(normalized.matrixWorld).project(camera);
          return [(1+ndc.x)*options.width/2,(1-ndc.y)*options.height/2];
        });
      }
    },
    meta:{fps,frames,meshes:meshes.length,dynamic:changing,scale,
      camera:lens ? lens.name || 'model' : 'auto',animation:clip?.name|| (turn?'turntable':'still'),
      clips:clips.map(c=>c.name),width:options.width,height:options.height}};
  return shot;
}
