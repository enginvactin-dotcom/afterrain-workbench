'use strict';
// Narrow glTF reader for the bundled, independently hashed, static meshes only.
const records=window.AFTER_MODELS;
const canvas=$('model'),stage=$('screen'),divider=$('divider');
const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'low-power'});
let active=records[0],resource=null,geometry=[],pipeline=null,token=0;
let yaw=0,pitch=.24,distance=1,panX=0,panY=0,zoom=1,target=[0,0,0];
let size=[1,1,1],offset=.42,look=0,grid=false,dirty=false,shadowDirty=true,shadowSize=1536;
const gestures=new Map(),norm=v=>{const d=Math.hypot(...v);return v.map(x=>x/d)};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add=(a,b,s=1)=>a.map((t,k)=>t+s*b[k]);
const bytes=n=>(n>=1048576?(n/1048576).toFixed(2)+' MiB':Math.round(n/1024)+' KiB');
const tan=Math.tan(17*Math.PI/180);
const vec=(theta,phi)=>[Math.sin(theta)*Math.cos(phi),Math.sin(phi),Math.cos(theta)*Math.cos(phi)];
const pretty=n=>n.toLocaleString('zh-CN');
const vs=`#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
uniform vec3 origin,eye,rightV,upV,forwardV,light,centre;
uniform float unit;
uniform vec2 lens;
uniform bool depthPass;
out vec3 pos,nor,shadowUV;
void main(){
  pos=(aPos+origin)*unit;
  nor=aNorm;
  vec3 u=normalize(cross(vec3(0,1,0),light));
  vec3 v=cross(light,u);
  vec3 q=pos-centre;
  vec3 s=vec3(dot(q,u),dot(q,v),-dot(q,light))*1.18;
  shadowUV=s*.5+.5;
  if(depthPass){gl_Position=vec4(s,1.);return;}
  vec3 p=pos-eye;
  float z=dot(p,forwardV),n=.0015,f=65.;
  gl_Position=vec4(dot(p,rightV)*lens.x,dot(p,upV)*lens.y,((f+n)*z-2.*n*f)/(f-n),z);
}`;
const fs=`#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 pos,nor,shadowUV;
uniform sampler2DShadow shadowMap;
uniform vec3 eye,light,centre,extent,glow;
uniform vec4 paint;
uniform float cut,width,metal,rough,texel,worldScale;
uniform int style;
uniform bool plane,isGrid;
out vec4 outColor;

float visibility(float nl){
  vec3 t=shadowUV;
  if(any(lessThan(t,vec3(.002)))||any(greaterThan(t,vec3(.998))))return 1.;
  float d=texel*(.43+1.05*(1.-nl));
  t.z-=d;
  float s=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)
    s+=texture(shadowMap,t+vec3(vec2(float(x),float(y))*texel*1.3,0.));
  return s/9.;
}
vec3 displayColor(vec3 c){
  c=max(c,vec3(0.));
  return pow(clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.),vec3(1./2.2));
}
float gridline(vec2 p){
  vec2 xy=abs(fract(p-.5)-.5)/max(fwidth(p),vec2(.00001));
  return 1.-min(1.,min(xy.x,xy.y));
}
float panel(vec3 r,vec3 d,vec3 axis,float w,float h,float blur){
  vec3 mid=normalize(d),a=normalize(cross(axis,mid)),b=cross(mid,a);
  float b0=dot(r,mid);
  vec2 p=abs(vec2(dot(r,a),dot(r,b)))/max(b0,.001);
  return smoothstep(.15,.6,b0)*(1.-smoothstep(w,w+blur,p.x))*(1.-smoothstep(h,h+blur,p.y));
}
vec3 studio(vec3 r,float k){
  vec3 y=vec3(0.,1.,0.);
  vec3 ambient=mix(vec3(.055,.073,.093),vec3(.49,.59,.7),smoothstep(-.23,.85,r.y));
  float nearStrip=panel(r,vec3(.5,.97,-.1),y,.96,.085,k);
  float rim=panel(r,vec3(-.9,.3,.24),y,.11,.86,k);
  float soft=panel(r,vec3(.3,.5,.8),y,.5,.24,k);
  return ambient+(nearStrip*vec3(1.9,2.15,2.4)+rim*vec3(1.5,1.25,1.0)+soft*vec3(1.1,1.3,1.45))/(1.+7.*k);
}
void main(){
  vec3 V=normalize(eye-pos);
  if(plane){
    vec2 q=pos.xz;
    float radius=length(q);
    float visible=visibility(1.);
    vec2 radial=q/(extent.xz*.74+vec2(.04));
    float occlusion=exp(-dot(radial,radial)*2.);
    float f=exp(-radius*.79);
    vec3 base=mix(vec3(.073,.095,.106),vec3(.287,.339,.36),f);
    float minor=gridline(q*worldScale);
    float major=gridline(q*worldScale*.2);
    if(isGrid)base+=vec3(.054,.08,.085)*(minor+.82*major)*f;
    base*=1.-.36*occlusion;
    base*=.69+.31*visible;
    outColor=vec4(base,1.);
    return;
  }
  vec3 N=normalize(nor);
  if(style==3){outColor=vec4(N*.5+.5,1.);return;}
  if(dot(N,V)<0.)N=-N;
  bool clay=style==1||(style==0&&gl_FragCoord.x<width*cut);
  vec3 base=clay?vec3(.63,.623,.59):paint.rgb;
  float r=clay?.59:clamp(rough,.095,.95);
  float m=clay?0.:metal;
  vec3 F0=mix(vec3(.04),base,m);
  float nv=max(0.,dot(N,V)),nl=max(0.,dot(N,light));
  float shadow=visibility(nl);
  vec3 H=normalize(V+light);
  float nh=max(0.,dot(N,H));
  vec3 F=F0+(1.-F0)*pow(1.-nv,5.);
  vec3 sky=mix(vec3(.075,.089,.11),vec3(.36,.42,.48),N.y*.5+.5);
  vec3 key=vec3(1.24,1.125,.95)*nl*shadow;
  float occ=.66+.34*smoothstep(0.,.18,pos.y);
  vec3 R=reflect(-V,N);
  vec3 env=studio(R,r*r*.85+.014);
  float a=pow(r,4.);
  float den=nh*nh*(a-1.)+1.;
  float peak=a/(3.14159265*den*den);
  vec3 direct=vec3(1.1,.98,.85)*shadow*nl*F0*min(8.,peak*.42);
  vec3 diffuse=base*(1.-m*.83)*(sky+key+vec3(.11,.155,.185)*max(0.,dot(N,normalize(vec3(.21,.1,-.92)))));
  vec3 c=(diffuse+F*env*(1.-r*.47)+direct)*occ;
  if(!clay)c+=glow*.76;
  float alpha=paint.a;
  if(alpha<.995){
    c+=env*mix(.07,.31,1.-nv);
    alpha=mix(alpha,.9,pow(1.-nv,3.));
  }
  outColor=vec4(displayColor(c*.95),alpha);
}`;
const depthFS=`#version 300 es
precision highp float;
void main(){}`;

function compile(kind,text){
  const shader=gl.createShader(kind);
  gl.shaderSource(shader,text);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  return shader
}
function link(text){
  const p=gl.createProgram(),vert=compile(gl.VERTEX_SHADER,vs),frag=compile(gl.FRAGMENT_SHADER,text);
  gl.attachShader(p,vert);gl.attachShader(p,frag);gl.linkProgram(p);
  gl.deleteShader(vert);gl.deleteShader(frag);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const keys={};
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
    const name=gl.getActiveUniform(p,i).name;
    keys[name]=gl.getUniformLocation(p,name)
  }
  return {program:p,...keys}
}
function initialize(){
  const main=link(fs),depth=link(depthFS),texture=gl.createTexture(),buffer=gl.createFramebuffer();
  shadowSize=Math.min(shadowSize,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,shadowSize,shadowSize,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,texture,0);
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('无法分配阴影缓冲区。');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  const floor=upload(new Float32Array([-42,0,42, 42,0,42, 42,0,-42, -42,0,-42]),
    new Float32Array([0,1,0,0,1,0,0,1,0,0,1,0]),new Uint16Array([0,1,2,0,2,3]),[0,0,0]);
  pipeline={main,depth,buffer,texture,floor};
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
}
function upload(pos,nor,idx,translation,material){
  const vao=gl.createVertexArray(),buffers=[];
  gl.bindVertexArray(vao);
  for(const [i,a] of [pos,nor,idx].entries()){
    const b=gl.createBuffer(),type=i===2?gl.ELEMENT_ARRAY_BUFFER:gl.ARRAY_BUFFER;
    buffers.push(b);gl.bindBuffer(type,b);gl.bufferData(type,a,gl.STATIC_DRAW);
    if(i!==2){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,0,0)}
  }
  gl.bindVertexArray(null);
  return {vao,buffers,translation,material,count:idx.length,type:idx instanceof Uint32Array?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT}
}
function free(list){
  for(const g of list){
    gl.deleteVertexArray(g.vao);
    for(const b of g.buffers)gl.deleteBuffer(b)
  }
}

function parse(buffer){
  const header=new DataView(buffer),u=i=>header.getUint32(i,true);
  const n=u(12),begin=28+n;
  if(u(0)!==0x46546c67||u(4)!==2||u(8)!==buffer.byteLength||u(16)!==0x4e4f534a||u(begin-4)!==0x004e4942)throw Error('GLB 格式不符。');
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,n)));
  const view=i=>{
    const a=doc.accessors[i],v=doc.bufferViews[a.bufferView];
    const ctor=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
    if(!ctor||v.buffer!==0||v.byteStride)throw Error('不支持该模型数据布局。');
    return new ctor(buffer,begin+v.byteOffset,a.count*(a.type==='VEC3'?3:1))
  };
  const list=[];
  try{
    for(const node of doc.nodes){
      if(node.mesh==null)continue;
      for(const p of doc.meshes[node.mesh].primitives){
        const mat=doc.materials[p.material],m=mat.pbrMetallicRoughness;
        const material={base:m.baseColorFactor,metal:m.metallicFactor,rough:m.roughnessFactor,glow:mat.emissiveFactor||[0,0,0],glass:mat.alphaMode==='BLEND'};
        list.push(upload(view(p.attributes.POSITION),view(p.attributes.NORMAL),view(p.indices),node.translation,material))
      }
    }
    return list.sort((a,b)=>Number(a.material.glass)-Number(b.material.glass))
  }catch(e){free(list);throw e}
}
function basis(){
  const back=vec(yaw,pitch),right=[Math.cos(yaw),0,-Math.sin(yaw)],up=vec(yaw,pitch+Math.PI/2);
  return {back,up,right}
}
function fitView(){
  const {back,up,right}=basis(),aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
  distance=.15;
  for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
    const p=[x*size[0],y*size[1],z*size[2]];
    const extra=Math.max(Math.abs(dot(p,up)),Math.abs(dot(p,right))/aspect)*1.20/tan;
    distance=Math.max(distance,dot(p,back)+extra)
  }
}
function resetView(view='start'){
  yaw=({front:0,side:Math.PI/2,top:0})[view]??active.angle;
  pitch=({front:.016,side:.016,top:Math.PI/2-.001})[view]??(size[1]>.65?.12:.235);
  panX=panY=0;fitView();setScale(1);
  for(const b of all('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===view))
}
function setScale(level){
  zoom=clamp(level,.5,8);$('fit').textContent=+zoom.toFixed(1)+'×';redraw()
}
function setCut(x){
  offset=clamp(x,0,1);
  divider.style.left=(offset*100)+'%';
  divider.setAttribute('aria-valuenow',String(Math.round(100*offset)));redraw()
}
function shade(k){
  look=k;
  for(const b of all('[data-shade]'))b.setAttribute('aria-pressed',String(+b.dataset.shade===k));
  $('divider').hidden=$('soloA').hidden=$('soloB').hidden=k!==0||!geometry.length;
  redraw()
}
function drawMesh(P,g){
  gl.uniform3fv(P.origin,g.translation);
  if(g.material&&P.paint){
    const m=g.material;
    gl.uniform4fv(P.paint,m.base);gl.uniform1f(P.metal,m.metal);
    gl.uniform1f(P.rough,m.rough);gl.uniform3fv(P.glow,m.glow)
  }
  gl.bindVertexArray(g.vao);gl.drawElements(gl.TRIANGLES,g.count,g.type,0)
}
function render(){
  dirty=false;
  if(!pipeline||!geometry.length||gl.isContextLost())return;
  const {main:P,depth:D,buffer,texture,floor}=pipeline;
  const rect=stage.getBoundingClientRect();
  const scale=Math.min(devicePixelRatio||1,2,2560/Math.max(rect.width,rect.height));
  const w=Math.round(rect.width*scale),h=Math.round(rect.height*scale);
  if(Math.min(w,h)<1)return;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const light=norm(vec(active.angle-.91,.95)),unit=1/Math.max(...active.dimensions);
  function setup(program,isDepth){
    gl.useProgram(program.program);
    gl.uniform1i(program.depthPass,+isDepth);gl.uniform1f(program.unit,unit);
    gl.uniform3fv(program.light,light);gl.uniform3fv(program.centre,target)
  }
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthMask(true);
  if(shadowDirty){
    gl.bindTexture(gl.TEXTURE_2D,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);gl.viewport(0,0,shadowSize,shadowSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);setup(D,true);
    gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.25,1.5);
    for(const g of geometry)if(!g.material.glass)drawMesh(D,g);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);shadowDirty=false
  }
  gl.viewport(0,0,w,h);gl.clearColor(.073,.095,.106,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  setup(P,false);
  const {back,up,right}=basis(),centre=add(add(target,right,panX),up,panY);
  const eye=add(centre,back,distance);
  gl.uniform3fv(P.eye,eye);gl.uniform3fv(P.rightV,right);gl.uniform3fv(P.upV,up);
  gl.uniform3fv(P.forwardV,back.map(t=>-t));gl.uniform2f(P.lens,zoom*h/(tan*w),zoom/tan);
  gl.uniform1i(P.style,look);gl.uniform1f(P.cut,offset);gl.uniform1f(P.width,w);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.uniform1i(P.shadowMap,0);gl.uniform1f(P.texel,1/shadowSize);
  gl.uniform3fv(P.extent,size);gl.uniform1i(P.isGrid,+grid);
  gl.uniform1f(P.worldScale,1/unit);
  gl.uniform1i(P.plane,1);gl.uniform1f(P.unit,1);drawMesh(P,floor);
  gl.uniform1i(P.plane,0);gl.uniform1f(P.unit,unit);
  for(const g of geometry)if(!g.material.glass||look===3)drawMesh(P,g);
  if(look!==3){
    gl.enable(gl.BLEND);gl.depthMask(false);
    for(const g of geometry)if(g.material.glass)drawMesh(P,g);
    gl.disable(gl.BLEND);gl.depthMask(true)
  }
  gl.bindVertexArray(null)
}
function redraw(){if(!dirty){dirty=true;requestAnimationFrame(render)}}
function info(m){
  $('modelName').textContent=m.name;$('modelAbout').textContent=m.about;
  $('modelSize').textContent=bytes(m.bytes);
  $('download').href=m.file;$('download').download=m.id+'.glb';
  const facts=$('modelFacts');facts.replaceChildren();
  for(const [label,value] of [['尺寸 XYZ / m',m.dimensions.map(v=>Number(v.toFixed(2))).join(' × ')],['三角面',pretty(m.triangles)],['分件 / 材质',m.parts+' / '+m.materials]]){
    const row=create('p');row.append(create('span','',label),create('span','mono',value));facts.append(row)
  }
  for(const el of all('[data-model]'))el.setAttribute('aria-pressed',String(el.dataset.model===m.id));
  $('total').textContent=String(1+records.indexOf(m)).padStart(2,'0')+' / '+String(records.length).padStart(2,'0')
}
async function unpack(m){
  const data=window.AFTER_PACKED[m.id];
  const archive=Uint8Array.from(atob(data),ch=>ch.charCodeAt(0));
  const stream=new Blob([archive]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw=await new Response(stream).arrayBuffer();
  if(raw.byteLength!==m.bytes)throw Error('模型长度不匹配。');
  if(globalThis.crypto?.subtle){
    const h=new Uint8Array(await crypto.subtle.digest('SHA-256',raw));
    const hex=Array.from(h,x=>x.toString(16).padStart(2,'0')).join('');
    if(hex!==m.sha256)throw Error('模型校验未通过。')
  }
  return raw
}
function fail(text){
  $('trouble').hidden=false;$('trouble').textContent=text;$('loading').hidden=true;
  $('divider').hidden=$('soloA').hidden=$('soloB').hidden=true;
  canvas.style.visibility='hidden'
}
async function choose(record){
  const ticket=++token;active=record;resource=null;info(record);
  $('trouble').hidden=true;$('loading').hidden=false;
  canvas.style.visibility='hidden';
  if(!gl)return fail('当前浏览器没有启用 WebGL 2。仍可下载右侧所选模型。');
  if(!window.DecompressionStream)return fail('此浏览器无法解压预览，可直接使用下载按钮或 models 文件夹。');
  try{
    const raw=await unpack(record);
    if(ticket!==token)return;
    if(!pipeline)initialize();
    const next=parse(raw);
    free(geometry);geometry=next;resource=raw;
    const long=Math.max(...record.dimensions);
    size=record.dimensions.map(v=>v/long);
    target=[0,size[1]*.5,0];shadowDirty=true;gestures.clear();
    $('loading').hidden=true;canvas.style.visibility='visible';
    resetView();shade(look);render()
  }catch(e){
    if(ticket===token){console.error(e);fail('无法预览。仍可从右上角下载 GLB。')}
  }
}

// Controls are event-driven. The renderer is idle when the view is still.
function rotate(x,y){
  yaw+=x;pitch=clamp(pitch+y,.01,Math.PI*.5-.001);
  for(const b of all('[data-view]'))b.setAttribute('aria-pressed','false');
  fitView();redraw()
}
function slide(e){
  const r=stage.getBoundingClientRect();setCut((e.clientX-r.left)/r.width)
}
divider.onpointerdown=e=>{if(e.button===0){e.preventDefault();divider.setPointerCapture(e.pointerId);slide(e)}};
divider.onpointermove=e=>{if(divider.hasPointerCapture(e.pointerId))slide(e)};
divider.onkeydown=e=>{
  const next={ArrowLeft:offset-.025,ArrowRight:offset+.025,Home:0,End:1};
  if(e.key in next){e.preventDefault();setCut(next[e.key])}
};
canvas.onpointerdown=e=>{
  if(e.button!==0||!resource)return;
  canvas.setPointerCapture(e.pointerId);
  gestures.set(e.pointerId,[e.clientX,e.clientY])
};
canvas.onlostpointercapture=e=>gestures.delete(e.pointerId);
canvas.onpointermove=e=>{
  const old=gestures.get(e.pointerId);
  if(!old)return;
  const [x,y]=[e.clientX,e.clientY],dx=x-old[0],dy=y-old[1];
  gestures.set(e.pointerId,[x,y]);
  if(gestures.size===2){
    const [u,v]=Array.from(gestures).find(a=>a[0]!==e.pointerId)[1];
    const previous=Math.hypot(u-old[0],v-old[1]);
    if(previous>5)setScale(zoom*Math.hypot(u-x,v-y)/previous)
  }else if(e.shiftKey){
    const s=2*tan*distance/(zoom*stage.clientHeight);
    panX=clamp(panX-dx*s,-1.5,1.5);panY=clamp(panY+dy*s,-1.5,1.5);redraw()
  }else rotate(-dx*.009,dy*.008)
};
canvas.onwheel=e=>{
  e.preventDefault();setScale(zoom*Math.exp(-clamp(e.deltaY,-220,220)*.0015))
};
canvas.ondblclick=()=>{resetView();setCut(.42)};
canvas.onkeydown=e=>{
  const actions={Home:()=>resetView(),ArrowLeft:()=>rotate(-.1,0),ArrowRight:()=>rotate(.1,0),ArrowUp:()=>rotate(0,.07),ArrowDown:()=>rotate(0,-.07),'+':()=>setScale(zoom*1.15),'-':()=>setScale(zoom/1.15)};
  if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key]()}
};
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();token++;pipeline=null;geometry=[];fail('显卡上下文已暂停，等待恢复…')});
canvas.addEventListener('webglcontextrestored',()=>void choose(active));
for(const [i,m] of records.entries()){
  const b=create('button');b.dataset.model=m.id;
  b.append(create('span','mono',String(i+1).padStart(2,'0')),create('span','',m.name));
  b.insertAdjacentHTML('beforeend',svg('right'));b.onclick=()=>void choose(m);$('shelf').append(b)
}
for(const b of all('[data-view]'))b.onclick=()=>resetView(b.dataset.view);
for(const b of all('[data-shade]'))b.onclick=()=>shade(+b.dataset.shade);
$('fit').onclick=()=>{panX=panY=0;setScale(1)};
$('zoomIn').onclick=()=>setScale(zoom*1.25);
$('zoomOut').onclick=()=>setScale(zoom/1.25);
$('home').onclick=()=>{resetView();setCut(.42)};
$('grid').onclick=()=>{grid=!grid;$('grid').setAttribute('aria-pressed',String(grid));redraw()};
$('download').onclick=e=>{
  if(!resource)return;
  e.preventDefault();saveFile(new Blob([resource],{type:'model/gltf-binary'}),active.id+'.glb')
};
function updateFull(){
  const expanded=!!document.fullscreenElement||$('deck').classList.contains('expanded');
  $('full').innerHTML=svg(expanded?'small':'full');$('full').setAttribute('aria-label',expanded?'退出全屏':'全屏');redraw()
}
$('full').onclick=async()=>{
  const deck=$('deck');
  if(document.fullscreenElement)await document.exitFullscreen();
  else if(deck.classList.contains('expanded'))deck.classList.remove('expanded');
  else{try{await deck.requestFullscreen()}catch{deck.classList.add('expanded')}}
  updateFull()
};
document.addEventListener('fullscreenchange',updateFull);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('deck').classList.contains('expanded'))$('full').click()});
$('modelKeys').onclick=$('modelHelp').onclick=()=>$('help').showModal();
new ResizeObserver(()=>{fitView();redraw()}).observe(stage);
setCut(offset);shade(look);void choose(records.find(m=>'#'+m.id===location.hash)||records[0]);
