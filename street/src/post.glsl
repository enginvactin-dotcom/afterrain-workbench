in vec2 vUv;
uniform vec4 coachVelocity[8];
out vec4 pixel;
uniform sampler2D frame, bloom;
uniform vec2 pixelSize,lens;
uniform vec3 eyeNow;
uniform mat4 pastVP,screenToWorld;
uniform vec2 shutter;
uniform vec3 sunUV;
uniform float moisture;
uniform float strength, ss, screenFocal;
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 halo(vec2 p,float lod){
    vec2 stepSize=vec2(.806,.722)*exp2(lod)*pixelSize*2.;
    vec3 a=textureLod(bloom,p,lod).rgb*.248;
    a+=textureLod(bloom,p+vec2(.297,.885)*stepSize,lod).rgb*.188;
    a+=textureLod(bloom,p-vec2(.297,.885)*stepSize,lod).rgb*.188;
    a+=textureLod(bloom,p+vec2(.943,-.227)*stepSize,lod).rgb*.188;
    a+=textureLod(bloom,p-vec2(.943,-.227)*stepSize,lod).rgb*.188;
    return a;
}
// Same halide roll-off as Afterrain/source/print.frag, scene linear to display.
vec3 printFilm(vec3 c){
    c=max(c,vec3(.000014))*.889*vec3(1.027,1.015,.945);
    float w=smoothstep(-5.,-.44,log2(luma(c)));
    c*=mix(vec3(.726,1.014,1.211),vec3(1.039,.987,.941),w);
    vec3 scatter=mix(vec3(luma(c)),c,.74);
    vec3 u=pow(scatter/vec3(.363,.366,.367),vec3(1.247));
    vec3 film=pow(u/(1.+u),vec3(.691));
    float a=luma(film);
    float sat=1.151*(.971+.176*smoothstep(.06,.341,a)-.29*smoothstep(.604,1.,a));
    vec3 r=mix(vec3(a),film,sat);
    r+=vec3(.013,.039,.057)*(1.-smoothstep(.014,.336,a));
    return r*vec3(1.018,.999,.972);
}
// Pair opposite depth samples so a tilted flat surface cancels. Use the
// current image's reciprocal depth. No animated dither or history buffer.
float ridgePair(vec2 uv,vec2 stepUV,float z,float reach){
    vec2 z1=abs(vec2(textureLod(frame,uv-stepUV,0.).a,textureLod(frame,uv+stepUV,0.).a));
    vec2 dz=(z1-z)/(z*max(z1,vec2(.0001)));
    vec2 slope=dz*inversesqrt(dz*dz+reach*reach);
    vec2 keep=1.-smoothstep(vec2(.226+reach),vec2(.574+2.*reach),abs(dz));
    return clamp((slope.x*keep.x+slope.y*keep.y)-.175,0.,1.45);
}
float grounding(vec2 uv,float z){
    if(z<.03125||ss<1.1)return 1.;
    float px=clamp(z*.116*screenFocal,2.1,12.);
    float scale=px/max(.0001,z*screenFocal);
    vec2 r=pixelSize*px;
    float w=ridgePair(uv,r*vec2(.955,.321),z,scale)
           +ridgePair(uv,r*vec2(-.321,.955),z,scale)
           +ridgePair(uv,r*vec2(.556,-.201),z,.589*scale)
           +ridgePair(uv,r*vec2(.201,.556),z,.589*scale);
    return 1.-min(.245,.086*w)*smoothstep(.03125,.073,z);
}
void main(){
    float ar=pixelSize.x/pixelSize.y;
    vec2 axis=vUv-.5;
    vec2 rad=axis*vec2(1.,ar)/max(1.,ar);
    float r=dot(rad,rad);
    vec2 u=.5+axis*(.9984-.0042*r);
    vec2 e=pixelSize/ss;
    vec4 source=texture(frame,u);
    vec3 c0=source.rgb;
    float coc=clamp(lens.y*abs(1.-lens.x*abs(source.a))-.184,0.,3.25);
    vec2 st=vec2(.316,.246)*e+pixelSize*coc*vec2(.354,.323);
    vec3 c1=(texture(frame,u+st).rgb+texture(frame,u-st).rgb+
             texture(frame,u+vec2(-st.x,st.y)).rgb+texture(frame,u+vec2(st.x,-st.y)).rgb)*.25;
    vec3 c=mix(c0,c1,.64+.22*smoothstep(.15,1.3,coc));
    if(coc>.45){
        vec2 p1=pixelSize*coc*vec2(.726,.129);
        vec2 p2=pixelSize*coc*vec2(-.129,.726);
        vec3 ring=.25*(textureLod(frame,u+p1,0.).rgb+textureLod(frame,u-p1,0.).rgb+
                       textureLod(frame,u+p2,0.).rgb+textureLod(frame,u-p2,0.).rgb);
        c=mix(c,ring,.48*smoothstep(.45,1.42,coc));
    }
    float k=smoothstep(.005,.047,luma(c))*(1.-smoothstep(.41,1.21,luma(c)));
    c+=clamp(c0-c1,-.041,.041)*k*.12*(1.-smoothstep(.42,1.28,coc));
    // A short, current-frame shutter along projected track velocity. Sample
    // only the moving layer, never a stationary mast or an earlier frame.
    if(source.a<-.004 && shutter.y>0.){
        vec4 ray=screenToWorld*vec4(2.*u-1.,0.,1.);
        vec3 p=eyeNow+(ray.xyz-eyeNow*ray.w)/(-source.a);
        // The closest car centreline picks the correct track even round
        // the curve, where the projected velocity is no longer axial.
        float best=1.e7;
        vec3 speed=vec3(0.);
        for(int j=0;j<8;j++){
            vec4 tr=coachVelocity[j];
            vec2 delta=p.xz-tr.xy;
            float along=abs(dot(delta,tr.zw))*(j<4?1./11.84:1./13.62);
            float cap=max(0.,along-8.82);
            float d=dot(delta,delta)-along*along+cap*cap;
            if(d<best){best=d;speed=vec3(tr.z,0.,tr.w);}
        }
        vec4 prev=pastVP*vec4(p-shutter.x*speed,1.);
        vec2 motion=(u-.5-.5*prev.xy/max(.5,prev.w))*shutter.y;
        float magnitude=length(motion/pixelSize);
        motion*=min(1.,21./max(1.,magnitude));
        vec3 sum=c;
        float weight=1.;
        for(int j=1;j<=6;j++){
            vec2 offset=motion*(float(j)/13.);
            vec4 a=textureLod(frame,u+offset,0.),b=textureLod(frame,u-offset,0.);
            vec2 valid=1.-smoothstep(vec2(.054),vec2(.175),abs(vec2(a.a,b.a)/source.a-1.));
            valid*=1.-.017*float(j*j);
            sum+=valid.x*a.rgb+valid.y*b.rgb;
            weight+=valid.x+valid.y;
        }
        c=mix(c,sum/weight,.96*smoothstep(.004,.012,-source.a));
    }
    c*=grounding(u,abs(source.a));
    float mag=log2(1./pixelSize.x/1920.);
    vec3 nearGlow=halo(u,max(0.,.43+mag));
    vec3 mid=halo(u,max(0.,1.99+mag));
    vec3 wide=halo(u,max(0.,3.76+mag));
    vec3 fog=halo(u,max(0.,5.27+mag));
    vec3 longGlow=halo(u,max(0.,6.61+mag));
    vec3 haze=vec3(1.048,.879,.81)*(.027*nearGlow+.037*mid+.041*wide+.029*fog+.012*longGlow);
    vec3 bleed=vec3(.023,.007,.001)*max(vec3(0.),mid-.31*c);
    c=c*.932+.747*(haze+bleed)*strength;
    // Coverage comes from this frame's energy above the lamp range.
    // No CPU readback, temporal averaging, exposure adaptation or animated grain.
    vec2 sun=sunUV.xy;
    if(all(greaterThan(sun,vec2(0.))) && all(lessThan(sun,vec2(1.)))){
        float rho=sunUV.z;
        vec2 size=vec2(rho,rho/ar);
        float lod=max(0.,log2(max(1.,rho/pixelSize.x)) - 2.65);
        float energy=0.;
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
            energy+=textureLod(bloom,sun+size*vec2(i,j)*.502,lod).a;
        }
        energy=clamp(energy/8.1,0.,1.);
        float d=length((vUv-sun)*vec2(1.,ar));
        float flame=(.103*exp(-d*9.7)+.335*exp(-d*24.)+.829*exp(-d*47.));
        c+=.867*energy*vec3(1.,.573,.263)*flame*(1.-.66*moisture);
    }
    c*=max(.44,1.-.692*r-.309*r*r);
    pixel=vec4(clamp(printFilm(c),0.,1.),1.);
}
