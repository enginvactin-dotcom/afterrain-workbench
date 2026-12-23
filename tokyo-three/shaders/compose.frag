// 在线性空间合成。阴影、贴地遮蔽和镜面都由当前帧的三维几何产生。
varying vec2 vUv;
uniform sampler2D picture, zMap, mirrorMap, shadowMapTex, bottomMap;
uniform sampler2D cityMap, cityMirrorMap;
uniform mat4 invVP, lightVP, bottomVP, mirrorVP;
uniform vec3 eye, lightDir;
uniform vec2 pixel;
uniform bool rain, ground, shadows, vertical, urban;
uniform float clockTime, exposure;

float hash(vec2 pos) {
  vec3 p=fract(pos.xyx*vec3(.1031,.11369,.13787));
  p+=dot(p,p.yzx+19.19);
  return fract((p.x+p.y)*p.z);
}
float noise(vec2 p) {
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
vec2 disk(int j, float count) {
  float f=float(j)+.5, a=f*2.399963;
  return vec2(cos(a),sin(a))*sqrt(f/count);
}
vec3 pointAt(vec2 uv, float depth) {
  vec4 h=invVP*vec4(uv*2.-1.,depth*2.-1.,1.);
  return h.xyz/h.w;
}
vec3 projectPoint(mat4 vp, vec3 p) {
  vec4 q=vp*vec4(p,1.);
  return q.xyz/q.w*.5+.5;
}

// 从光源深度图先估计遮挡物距离，再决定半影宽度。
float visibility(vec3 p, vec3 normal, bool floorPixel) {
  if (!shadows) return 1.;
  vec3 q=projectPoint(lightVP,p+normal*.003);
  if (max(abs(q.x-.5),abs(q.y-.5))>.499 || q.z>1.) return 1.;
  float z=q.z-.00017;
  float gap=0., weight=0.;
  for (int i=0;i<10;i++) {
    float dz=z-texture2D(shadowMapTex,q.xy+disk(i,10.)*.006).r;
    if(dz>0.) {gap+=dz;weight+=1.;}
  }
  float r=.00072 + min(.018,gap/max(weight,1.)*(floorPixel?.19:.055));
  float lit=0.;
  for(int i=0;i<24;i++) {
    vec2 offset=r*disk(i,24.);
    lit+=smoothstep(-.00008,.00008,texture2D(shadowMapTex,q.xy+offset).r-z);
  }
  return lit/24.;
}

// 从地面下方获取物体下表面高度。贴地越近，局部遮蔽越窄、越深。
float contact(vec3 p) {
  if (!shadows) return 1.;
  vec2 uv=projectPoint(bottomVP,p).xy;
  if(max(abs(uv.x-.5),abs(uv.y-.5))>.488) return 1.;
  float s=0.;
  for(int j=0;j<20;j++) {
    vec2 d=disk(j,20.);
    float y=texture2D(bottomMap,uv+d*.017).r*6.99-.01;
    s+=exp(-max(y,0.)*6.2)*1.63+exp(-max(y,0.)*1.5)*.43;
  }
  return exp(-s/20.);
}

// 屏幕空间局部遮蔽只查看邻近几何，抑制轮廓外的黑边。
float localAO(vec3 p,vec3 normal) {
  if(!shadows) return 1.;
  float occlusion=0.;
  float radius=vertical ? 13. : clamp(84./max(.01,distance(eye,p)),4.,28.);
  for(int j=0;j<16;j++) {
    vec2 uv=vUv+disk(j,16.)*pixel*radius;
    float z=texture2D(zMap,uv).r;
    vec3 delta=pointAt(uv,z)-p;
    float d=length(delta);
    float c=dot(normal,delta)/max(.000001,d);
    occlusion+=max(c-.16,0.)*(1.-smoothstep(.02,.23,d));
  }
  return max(.44,1.-occlusion*.118);
}

vec3 ambient(vec3 ray) {
  float y=max(0.,ray.y);
  if (!rain) return mix(vec3(.34,.365,.39),vec3(.068,.09,.123),smoothstep(-.06,.38,y));
  vec2 skyPos=ray.xz*10.+y*vec2(6.,31.);
  float cloud=noise(skyPos)*.56+noise(2.17*skyPos)*.26+noise(skyPos*4.8)*.18;
  float glow=exp(-length(ray-normalize(vec3(.95,.067,-.50)))*6.3);
  vec3 sky=mix(vec3(.59,.264,.161),vec3(.028,.050,.106),smoothstep(-.07,.22,y+cloud*.06));
  return sky*(.53+cloud*.68)+glow*vec3(1.52,.69,.24);
}
vec3 distant(sampler2D image,vec2 uv,vec3 ray,float radius) {
  vec3 sky=ambient(ray);
  if (!urban) return sky;
  vec4 light=vec4(0.);
  for(int j=0;j<27;j++) light+=texture2D(image,uv+disk(j,27.)*pixel*radius);
  light/=27.;
  return light.rgb+sky*(1.-light.a*.915);
}
vec2 ripples(vec2 p) {
  float phase=fract(hash(floor(p))+clockTime*.50);
  vec2 d=fract(p)-.5;
  float dist=length(d)-.41*phase;
  return d*sin(dist*131.)*exp(-abs(dist)*39.)*(1.-phase);
}
vec3 pavement(vec3 p,vec3 ray) {
  vec2 q=p.xz;
  float dist=length(q);
  float vis=visibility(p,vec3(0,1,0),true);
  float grounding=contact(p);
  float speckle=noise(q*118.)-.5;
  float var1=noise(q*2.1)*.52+noise(q*vec2(5.9,3.76))*.29+noise(q*18.)*.19;
  float water=rain ? smoothstep(.425,.77,var1) : 0.;
  float grazing=pow(1.-abs(ray.y),4.);
  vec3 base=rain ? vec3(.035,.047,.071) : vec3(.142,.167,.21);
  base*=rain ? (.74+.35*var1+.79*speckle) : (.98+.038*speckle);
  float lightPool=exp(-dot(q,q)*.13);
  base*=.55+.77*lightPool;
  base+=vec3(.97,.55,.26)*exp(-length(q-vec2(1.,-2.6))*.82)*(rain?.21:.057);
  base*=mix(vec3(.29,.34,.43),vec3(1.),vis);
  vec2 uv=projectPoint(mirrorVP,p).xy;
  vec2 bumps=vec2(noise(q*vec2(38.,59.)),noise(q*vec2(25.,81.)))-.5;
  if (rain) uv+=(bumps*vec2(.004,.027)*(1.-.8*water)+.049*ripples(q*3.8)*water)
    *(1.-smoothstep(2.,10.,dist));
  float blur=rain ? mix(.032,.002,water) : .043;
  vec4 reflected=vec4(0.);
  for(int i=0;i<15;i++) {
    vec2 sampleUV=uv+disk(i,15.)*blur*vec2(.26,1.);
    reflected+=texture2D(mirrorMap,clamp(sampleUV,.0001,.9999));
  }
  reflected/=15.;
  float edge=1.-smoothstep(.48,.50,max(abs(uv.x-.5),abs(uv.y-.5)));
  vec3 envio=distant(cityMirrorMap,uv,vec3(ray.x,-ray.y,ray.z),5.);
  vec3 reflectColor=mix(envio,reflected.rgb+envio*(1.-reflected.a),edge);
  float intensity=rain ? .079+.38*water+.24*grazing : .043+.12*grazing;
  vec3 c=mix(base,reflectColor,intensity);
  c*=grounding;
  if (rain) c+=vec3(.36,.185,.078)*water*lightPool*.11*vis;
  if (urban) {
    // 远端街面逐渐失焦，与楼脚相接。只在像素被远景几何覆盖时使用其颜色。
    vec4 farCity=vec4(0.);
    for(int j=0;j<27;j++) farCity+=texture2D(cityMap,vUv+disk(j,27.)*pixel*5.5);
    farCity/=27.;
    vec3 end=mix(c,envio*.32+vec3(.026,.033,.047),smoothstep(1.,22.,dist));
    end=mix(end,ambient(ray),smoothstep(27.,70.,dist));
    return end*(1.-farCity.a)+farCity.rgb+ambient(ray)*farCity.a*.085;
  }
  return mix(c,ambient(ray),smoothstep(5.,24.,dist));
}

void main(){
  vec3 origin=vertical ? pointAt(vUv,0.) : eye;
  vec3 ray=normalize(pointAt(vUv,.8)-origin);
  float z=texture2D(zMap,vUv).r;
  vec3 p=pointAt(vUv,z);
  vec3 n=cross(dFdx(p),dFdy(p));
  n=length(n)>.000000001 ? normalize(n) : -ray;
  if (dot(ray,n)>0.) n=-n;
  vec4 rgba=texture2D(picture,vUv);
  vec3 c=rgba.rgb;
  if (z<1.) {
    float shade=visibility(p,n,false);
    float key=max(dot(n,lightDir),0.);
    c*=mix(.8-.41*key,1.,shade)*localAO(p,n);
  }
  if (rgba.a<.9999 || z>=1.) {
    vec3 back=distant(cityMap,vUv,ray,5.5);
    if(ground && ray.y<-.0001) back=pavement(origin+ray*(-origin.y/ray.y),ray);
    c+=back*(1.-rgba.a);
  }
  vec3 halo=vec3(0.);
  for(int k=0;k<12;k++) {
    vec2 delta=disk(k,12.)*pixel*(float(k)+2.);
    halo+=max(texture2D(picture,vUv+delta).rgb-1.08,0.);
  }
  c+=.016*halo;
  c*=exposure*(1.075-.58*dot(vUv-.5,vUv-.5));
  c=max(c,0.);
  c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
  gl_FragColor=sRGBTransferOETF(vec4(c,1.));
}
