in vec4 seed;
uniform float seconds, rain;
uniform vec3 anchor;
uniform vec2 resolution;
uniform sampler2D roof,newRoof;
uniform vec3 anchorRight;
out vec2 vUv;
out float vAlpha;
out vec3 vTint;
void main(){
    // This volume is stationary around each station. Translating the eye
    // changes the parallax of the drops, even when time is paused.
    float height=max(21.4,anchor.y+13.);
    float cycle=seconds*(.353+seed.w*.127)*21.4/height+seed.z;
    float age=fract(cycle);
    float along=seed.y*(61.+seed.y*33.);
    float span=23.+min(along*.49,27.);
    vec3 head=anchor+anchorRight*((seed.x-.5)*span)+vec3(anchorRight.z,0.,-anchorRight.x)*along;
    head.y=(1.-age)*height;
    float gust=.158*sin(.91*seconds+along*.221);
    head.x+=age*1.77+gust+.117*sin(.83*seconds+seed.x*11.31);
    head.z+=age*.794;
    vec3 p=head+vec3(-.097-.019*seed.x,1.,-.041)*(.126+seed.w*.153)*uv.y;
    vec2 a=vec2(p.x/40.+.5,-p.z/160.);
    float top=textureLod(newRoof,(p.xz+vec2(126.,158.))/252.,0.).r*63.75;
    if(all(greaterThan(a,vec2(0.)))&&all(lessThan(a,vec2(1.))))top=max(top,textureLod(roof,a,0.).r*31.875);
    vec4 eye=viewMatrix*vec4(p,1.);
    float d=-eye.z;
    float radius=clamp(.915+21./max(3.,d),1.19,4.91);
    vUv=uv;
    float gold=smoothstep(2.6,12.,p.y);
    vTint=mix(vec3(.506,.604,.696),vec3(1.348,1.184,1.091),gold);
    float mask=smoothstep(seed.w*.85,seed.w*.85+.15,rain);
    float distanceFade=smoothstep(2.7,7.8,d)*(1.-smoothstep(36.,92.,d));
    vAlpha=mask*min(1.,rain*5.)*distanceFade*(.079+.177*seed.z);
    vAlpha*=smoothstep(top+.015,top+.129,p.y)*smoothstep(.0,.021,age);
    if(d<1.6 || vAlpha<.001)vAlpha=0.;
    gl_Position=projectionMatrix*eye;
    gl_Position.x+=position.x*radius*2./resolution.x*gl_Position.w;
}
