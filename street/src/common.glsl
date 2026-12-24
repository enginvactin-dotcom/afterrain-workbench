precision highp float;
precision highp int;
precision highp sampler2DArray;
const float PI=3.14159265359;
const vec3 SUN=normalize(vec3(.028,.1228,-1.));
uniform float rain, moisture, wave, seconds;
uniform int pass;
uniform vec4 trains;
uniform sampler2D env, grain, roof;
// Road lights use 16 m spatial bins. Vertex and material textures remain
// independent. Consume set bits from the least significant one first to
// preserve the summation order as a vehicle drives through cells.
ivec2 lightBin(vec2 xz){
    ivec2 p=clamp(ivec2(floor(xz/16.))+24,ivec2(0),ivec2(47));
    return ivec2(p.x&3,161+24*p.y+(p.x>>2));
}
int popCar(inout uint mask){
    uint bit=mask&(0u-mask);
    mask^=bit;
    return int(log2(float(bit))+.5);
}
int nextCar(inout uvec2 mask){
    if(mask.x!=0u)return popCar(mask.x);
    return 20+popCar(mask.y);
}
bool occupied(uvec2 mask){return (mask.x|mask.y)!=0u;}
float sat(float a){return clamp(a,0.,1.);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float square(float x){return x*x;}
float pow5(float x){float t=x*x;return t*t*x;}
float hash21(vec2 a){
    vec3 p=fract(vec3(a.xyx)*vec3(.1031,.103,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
}
vec3 weather(vec3 light){
    return light*mix(vec3(1.),vec3(.64,.743,.897),moisture);
}
vec3 air(vec3 c,vec3 ray,float d){
    float theta=distance(ray,SUN);
    float tau=max(d-22.,0.)*.000291+max(d-47.,0.)*.00479;
    float fog=1.-exp(-.784*tau-moisture*(.0034*max(d-8.,0.)+.0038*max(d-49.,0.)));
    float rear=1.-smoothstep(.09,.86,-ray.z);
    fog=1.-(1.-fog)*exp(-.000072*square(max(0.,d-126.)));
    vec3 tint=mix(vec3(.209,.251,.274),vec3(.481,.421,.376),smoothstep(.028,.119,ray.y));
    tint=mix(tint,mix(vec3(.167,.209,.269),vec3(.532,.39,.374),smoothstep(.03,.169,ray.y)),rear);
    tint+=exp(-theta*15.6)*vec3(.561,.214,.068)+exp(-theta*39.)*vec3(.995,.419,.117);
    tint=mix(tint,vec3(.16,.194,.25)+.21*tint,.70*moisture);
    return mix(c,tint,sat(fog));
}
vec3 environment(vec3 r,float level){
    vec2 coord=vec2(.5-atan(-r.z,r.x)*.15915494,.5-asin(clamp(r.y,-1.,1.))*.31830989);
    vec3 a=textureLod(env,coord,level).rgb;
    return a*a*8.;
}
uniform sampler2D newRoof;
float canopyHeight(vec3 p){
    vec2 a=vec2(p.x/40.+.5,-p.z/160.);
    float h=0.;
    if(all(greaterThan(a,vec2(0.)))&&all(lessThan(a,vec2(1.))))h=textureLod(roof,a,0.).r*31.875;
    return max(h,textureLod(newRoof,(p.xz+vec2(126.,158.))/252.,0.).r*63.75);
}
float cover(vec3 p){
    return 1.-smoothstep(p.y+.12,p.y+.31,canopyHeight(p));
}
float box01(float x,float low,float high,float edge){
    return smoothstep(low-edge,low+edge,x)*(1.-smoothstep(high-edge,high+edge,x));
}
