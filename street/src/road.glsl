centroid in vec3 vWorld;
centroid in vec2 vUv;
flat in int vId;
flat in vec4 base;
uniform sampler2D pools,dye,street,mirror;
uniform highp sampler2D cars,lamps;
uniform mat4 mirrorVP;
uniform float mirrorWidth;
uniform vec2 mirrorScale;
uniform int lampCount,carCount;
uniform vec4 rings[9],shopPos[10],shopLight[10];
out vec4 pixel;

vec2 ring(vec2 delta,float age,float strength,float speed,float radius) {
    float r=length(delta);
    float m=r-speed*age;
    float decay=smoothstep(.005,.054,age)*(1.-smoothstep(.09,.97,age));
    float shape=1.-smoothstep(radius*.085,radius,abs(m));
    float phase=m*(11.2/radius);
    return delta/max(r,.001)*(cos(phase)*shape*decay*strength);
}
vec2 shower(vec2 meters,float size,float seed){
    vec2 p=meters*size+seed;
    vec2 cell=floor(p),uv=fract(p);
    vec2 result=vec2(0.);
    for(int i=0;i<4;i++){
        vec2 d=vec2(i&1,i>>1)-step(uv,vec2(.5));
        float start=hash21(cell+d);
        float clock=seconds*1.33+start*7.;
        float t=fract(clock);
        vec2 h=cell+d+floor(clock)*.133;
        vec2 drop=vec2(hash21(h+.74),hash21(h+61.5))*.66+.17;
        float gain=smoothstep(.0,.26,wave-start*.76);
        result+=ring(uv-d-drop,t,gain,.44,.127);
    }
    return result;
}
float beamVisibility(vec3 p,vec3 aim,uvec2 blockers){
    vec3 segment=aim-p;
    float visible=1.;
    while(occupied(blockers)){
        int j=nextCar(blockers);
        vec4 c=texelFetch(cars,ivec2(0,j),0);
        vec4 extent=texelFetch(cars,ivec2(1,j),0);
        if(extent.z<.5)continue;
        mat2 basis=mat2(c.w,c.z,-c.z,c.w);
        vec2 start=(basis*(p.xz-c.xy))/extent.yx;
        vec2 dir=(basis*segment.xz)/extent.yx;
        float u=clamp(-dot(start,dir)/max(1.e-5,dot(dir,dir)),0.,1.);
        float y=u*segment.y;
        float mask=smoothstep(.035,.27,y)*(1.-smoothstep(1.22,1.71,y));
        visible*=1.-.994*mask*(1.-smoothstep(.86,1.21,length(start+u*dir)));
    }
    return visible;
}
vec3 imageOf(vec3 p,vec2 slope,float rough,float water){
    vec4 q=mirrorVP*vec4(p.x,0.,p.z,1.);
    vec2 uv=q.xy/q.w*.5+.5;
    vec3 toEye=normalize(cameraPosition-p);
    float angle=max(.063,toEye.y);
    vec3 eyeSlope=mat3(viewMatrix)*vec3(slope.x,0.,-slope.y);
    vec2 s=clamp(vec2(eyeSlope.x,-eyeSlope.z),vec2(-.065),vec2(.065));
    uv+=mirrorScale*vec2(s.x*(.074+.94*angle),s.y*.53);
    float level=clamp(log2(max(1.,mirrorWidth*mirrorScale.x*(.00068+.0029*rough))),0.,4.75);
    vec2 y=vec2(0.,mirrorScale.y*(.0041+.016*rough));
    vec2 x=vec2(mirrorScale.x*(.00095+.0041*rough),0.);
    vec3 r=textureLod(mirror,uv,level).rgb*.224;
    r+=.18*(textureLod(mirror,uv+y,level+.33).rgb+textureLod(mirror,uv-y,level+.33).rgb);
    r+=.10*(textureLod(mirror,uv+y*2.76,level+.95).rgb+textureLod(mirror,uv-y*2.76,level+.95).rgb);
    r+=.108*(textureLod(mirror,uv+x,level+.61).rgb+textureLod(mirror,uv-x,level+.61).rgb);
    // Anisotropic footprint of the rough base coat at a grazing incidence.
    // Farther taps see the sky, the lit storefronts, or an actual passing train.
    vec3 scatter=vec3(0.);
    for(int i=0;i<9;i++){
        float u=(float(i)+.5)/9.;
        float pitch=.186*u*u+.003;
        vec2 loc=uv+vec2(0.,mirrorScale.y*pitch);
        float lod=level+1.1+u*1.77;
        scatter+=min(vec3(6.),textureLod(mirror,loc,lod).rgb)*(.16-.098*u);
    }
    return min(vec3(6.),mix(r,scatter,.26+.24*rough));
}
void main(){
    vec3 p=vWorld;
    vec2 streetPos=vec2(p.x,-p.z);
    vec3 eye=cameraPosition-p;
    float distanceEye=length(eye);
    eye/=distanceEye;
    vec2 uv=(streetPos-vec2(-6.,6.))/vec2(12.,48.);
    vec2 samp=vec2(uv.x,1.-abs(mod(uv.y,2.)-1.));
    vec4 film=texture(pools,samp);
    vec3 fines=texture(dye,samp).rgb;
    vec2 footprint=fwidth(streetPos);
    float visibleRain=1.-smoothstep(.075,.36,max(footprint.x,footprint.y));
    vec2 slope=(film.gb-.5)/2.7;
    vec3 patina=texture(grain,streetPos*vec2(.088,.377)).rgb;
    float yard=smoothstep(4.51,7.,abs(p.x))*smoothstep(4.055,5.939,abs(streetPos.y-32.99))
        *smoothstep(4.38,6.91,abs(streetPos.y-107.58));
    float pond=sat(film.r+wave*(.38-.267*film.r))*(1.-.884*yard);
    float shelter=1.-smoothstep(.25,1.5,canopyHeight(p));
    vec2 ripple=vec2(0.);
    for(int i=0;i<9;i++){
        vec4 h=rings[i];
        ripple+=ring(streetPos-h.xy,h.z,h.w,.272,.069);
    }
    if(wave>.0001 && visibleRain>.002 && shelter>.01 && yard<.998){
        ripple+=wave*shelter*(1.-yard)*(shower(streetPos,2.27,36.92)+.68*shower(streetPos,3.87,3.78));
    }
    slope+=ripple*.079*visibleRain*(.38+.62*pond);
    float pondBody=smoothstep(.076,.895,pond);
    slope=(slope*(.74-.29*pondBody)+(patina.gb-.5)*vec2(.015,.023)*(.88-pondBody*.42));
    vec2 gritUV=streetPos*vec2(.534,.589);
    vec3 pebble=texture(relief,vec3(gritUV,8.)).rgb;
    float grit=texture(wall,vec3(gritUV,8.)).r;
    float wetAggregate=(.34+.66*(1.-pond))*(1.-smoothstep(.041,.293,min(footprint.x,footprint.y)));
    slope+=(pebble.rg-.5)*.059*wetAggregate;
    float sideWeight=smoothstep(8.7,18.,abs(p.x));
    float t=abs(p.x);
    float crossMix=1.-smoothstep(4.1,9.5,abs(streetPos.y-32.99));
    float lane=mix(streetPos.x,streetPos.y-32.99,crossMix*sideWeight);
    float polish=1.-smoothstep(.043,.261,abs(abs(abs(lane)+.089*sin(streetPos.y*.169)-1.947)-.721));
    float worn=1.-smoothstep(.403,.501,abs(vUv.x-.5));
    float rough=clamp(1.-pond+.44*(film.a-.4)+.079*polish+.274*(pebble.b-.891)*wetAggregate,.062,1.);
    vec3 albedo=square(fines.r)*vec3(.344,.327,.346);
    albedo*=1.+wetAggregate*clamp((grit-.042)*6.52,-.36,.61);
    // The four roads share the film surface, with distinct drainage, wear
    // and lighting on the newly accessible streets.
    float extra=max(sideWeight,1.-smoothstep(-1.,4.,streetPos.y));
    float nearJunction=1.-smoothstep(7.44,15.,abs(streetPos.y-33.));
    float rim=abs(lane);
    float boundary=mix(3.81,2.05+1.21*smoothstep(21.56,34.,t),crossMix*sideWeight);
    float edgeRun=1.-smoothstep(.03,.178,abs(rim-boundary+.237));
    float dirty=edgeRun*(.38+.62*fines.g);
    albedo*=1.-.431*dirty;
    rough=mix(rough,.67,dirty*.38);
    // Cast iron access cover with two annular seals, sockets and a worn
    // lozenge tread. Every dimension is in metres, including the AA width.
    vec2 rel=vec2(lane-.764,mod(mix(streetPos.y+12.7,t+8.9,sideWeight*crossMix),28.25)-14.125);
    float rr=length(rel);
    float aa=clamp(fwidth(rr)*.63,.0013,.24);
    float iron=(1.-smoothstep(.302-aa,.302+aa,rr))*(1.-smoothstep(.034,.105,aa));
    if(iron>.001){
        vec3 plate=texture(wall,vec3(rel/.578,7.)).rgb;
        vec3 bump=texture(relief,vec3(rel/.578,7.)).rgb;
        float joint=(1.-smoothstep(.002,.011+aa,abs(rr-.275)))+(1.-smoothstep(.002,.009+aa,abs(rr-.093)));
        float lock=1.-smoothstep(.009,.023+aa,length(vec2(abs(rel.x)-.218,rel.y)));
        vec3 metal=vec3(.052,.052,.05)+plate*vec3(.87,.94,.82);
        metal*=1.-.88*sat(lock+joint);
        albedo=mix(albedo,metal,iron);
        slope=mix(slope,(bump.xy-.5)*.203,iron);
        rough=mix(rough,.348+.193*bump.z,iron);
        pond=mix(pond,.243,iron);
    }
    vec4 lighting=texture(street,vec2(p.x/32.+.5,-p.z/179.2));
    vec3 direct=lighting.rgb*lighting.rgb/.48;
    vec3 sun=vec3(1.62338,.9696,.453)*lighting.a*(1.-.95*moisture);
    float middle=1.-smoothstep(.25,4.5,rim);
    float rail=abs(dot(p.xz+vec2(0.,55.6),vec2(.446198,.894934))+2.34);
    float bridge=smoothstep(4.68,7.03,rail);
    float avenueShade=.46+.54*bridge;
    vec3 blue=vec3(.164,.187,.241)*(.31+.69*middle);
    float warmPools=exp(-abs(mod(t+1.5,18.)-9.)*.553)*crossMix;
    direct=mix(direct,(blue+warmPools*vec3(.211,.153,.082))*avenueShade,extra);
    sun*=1.-extra;
    vec3 n=normalize(vec3(slope.x,1.,-slope.y));
    float left=1.,shadow=1.;
    ivec2 cell=lightBin(p.xz);
    uvec4 lo=uvec4(texelFetch(lamps,cell,0)),hi=uvec4(texelFetch(lamps,cell+ivec2(0,12),0));
    uvec2 nearby=uvec2(lo.x,hi.x),localCars=uvec2(lo.y,hi.y);
    while(occupied(nearby)){
        int i=nextCar(nearby);
        vec4 c=texelFetch(cars,ivec2(0,i),0);
        vec4 extent=texelFetch(cars,ivec2(1,i),0);
        vec2 dp=p.xz-c.xy;
        if(extent.z<.5||abs(dp.x)>4.5||abs(dp.y)>15.)continue;
        vec2 d=vec2(dot(dp,vec2(c.w,-c.z)),dot(dp,c.zw));
        vec2 delta=abs(d)-extent.yx;
        float dist=length(max(delta,0.))+min(max(delta.x,delta.y),0.);
        float ao=1.-smoothstep(-.39,.71,dist);
        left*=1.-.93*ao*extent.w;
        vec2 rel=dp+vec2(.14,-5.31);
        vec2 current=abs(vec2(dot(rel,vec2(c.w,-c.z)),dot(rel,c.zw)));
        vec2 range=extent.yx+vec2(abs(c.z),abs(c.w))*5.85;
        shadow*=mix(1.,smoothstep(-.29,.14,max(current.x-range.x,current.y-range.y)),extent.w);
    }
    vec3 puddle=imageOf(p,slope,rough,pond);
    // Keep the finer gold and violet response of the low sky in the
    // elongated reflection, even at grazing view angles.
    float horizon=smoothstep(.91,1.,eye.z);
    float corridor=exp(-19.*abs(eye.x+.026));
    vec3 sunset=vec3(.172,.082,.013)*horizon*corridor;
    puddle+=sunset*(1.-.91*moisture)*(.49+rough);
    float fres=.0214+.9786*pow5(1.-sat(dot(n,eye)));
    float opacity=(.122+.405*pondBody*pondBody+.474*pond)*(.21+.79*fres);
    opacity*=(1.057+.198*patina.r)*(1.-.767*yard);
    float gritExposure=1.166;
    #ifdef PAINT
    vec3 pigment=vId==100?vec3(.93,.325,.046):vec3(.725,.697,.563);
    float chip=sat(fines.g*.63+patina.r*.37-.088*polish-.101*(1.-worn));
    float intact=smoothstep(.282,.551,chip);
    albedo=mix(albedo,pigment,intact*(.57-.182*pond));
    opacity*=.575;
    gritExposure=.857;
    #endif
    #ifndef PAINT
    float back=1.-smoothstep(-.31,.02,streetPos.y);
    float branch=smoothstep(21.48,21.59,t)*crossMix;
    float edgeLine=boundary-mix(.359,.1,branch);
    float dash=1.-smoothstep(1.89,1.93,abs(mod(mix(streetPos.y,t,branch)+.89,9.)-4.5));
    float solid=1.-smoothstep(31.7,32.3,t);
    float ctr=(1.-smoothstep(.044,.072,rim))*dash*mix(1.,1.-solid,branch);
    float sideLine=1.-smoothstep(.044,.065,abs(rim-edgeLine));
    float marking=sat((ctr+sideLine)*max(branch,back));
    float white=marking*smoothstep(.295,.626,.67*fines.g+.33*patina.r-.072*polish);
    albedo=mix(albedo,vec3(.713,.667,.549),white*(.536-.209*pond));
    opacity*=1.-white*.37-.31*iron;
    #endif
    albedo*=mix(1.,.748+.346*patina.g, yard);
    direct+=vec3(.111,.12,.161);
    vec3 diffuse=albedo*gritExposure*(weather(direct)*left+sun*sat(dot(n,SUN))*shadow);
    vec3 beams=vec3(0.);
    // Finite-width specular responses from the corner store, the izakaya
    // and the two cool vending cabinets. Reflected directions in world space.
    if(p.z>-53. && abs(p.x)<8.7){
        vec3 r=reflect(-eye,n);
        vec2 ortho=normalize(vec2(r.z,-r.x));
        for(int i=0;i<10;i++){
            vec3 dir=shopPos[i].xyz-p;
            float d2=dot(dir,dir);
            if(d2>1587.||dot(dir,r)<.0)continue;
            float len=sqrt(d2);
            dir/=len;
            vec4 light=shopLight[i];
            float width=min(2.85,shopPos[i].w)*.278+.167+(.007+.014*rough)*len;
            float spread=(.48+len*(.037+.059*rough));
            float dx=dot(dir.xz,ortho)*len/width;
            float dy=(dir.y-r.y)*len/spread;
            float beam=exp(-.92*dx*dx-.67*dy*dy);
            float gain=i<3?1.14:i<6?1.58:i<8?2.96:.53;
            float tail=exp(-2.13*abs(dx)-.82*abs(dy));
            if(beam+tail>.0005 && i<8)gain*=beamVisibility(p,shopPos[i].xyz,uvec2(lo.w,hi.w));
            beams+=light.rgb*light.w*(.078+pondBody*pondBody)*(.32+fres)
                *(beam+.38*tail)*gain/(87.+d2);
        }
        beams*=left;
    }
    while(occupied(localCars)&&lampCount>0){
        int car=nextCar(localCars);
        ivec4 info=ivec4(texelFetch(lamps,ivec2(3,car),0));
        for(int i=info.x;i<info.x+info.y;i++){
            vec4 origin=texelFetch(lamps,ivec2(0,i),0);
            vec3 toward=p-origin.xyz;
            float l2=dot(toward,toward);
            if(l2>491.)continue;
            vec4 lens=texelFetch(lamps,ivec2(1,i),0);
            vec4 emitter=texelFetch(lamps,ivec2(2,i),0);
            vec3 dir=emitter.xyz;
            float l=sqrt(l2);
            toward/=l;
            float pointing=sat(dot(dir,toward));
            float front=smoothstep(7.,19.,origin.w);
            float cone=mix(pointing*pointing,pow(pointing,6.),front);
            vec3 local=lens.rgb*origin.w*cone*(1.-smoothstep(336.,491.,l2));
            if(origin.w*cone>.05 && l2>3.4 && p.z> -106.){
                if((info.z|info.w)!=0)local*=beamVisibility(p,origin.xyz,uvec2(info.zw));
            }
            diffuse+=albedo*local*(.128*max(-toward.y,0.)/(.65+l2));
            // Finite light images. Separate the component across the street from
            // the long, grazingly viewed lobe in the direction of the observer.
            vec3 reflected=reflect(toward,n);
            vec2 across=normalize(vec2(eye.z,-eye.x));
            float d=dot(reflected.xz-eye.xz,across);
            float w=(.063+l*(.005+.008*rough));
            float dx=(d*l)/w;
            float v=(reflected.y-eye.y)/(.042+rough*.068);
            float alpha=exp(-dx*dx*.65-v*v*.77);
            float trail=exp(-abs(dx)*.95-abs(v)*.69);
            float polishGain=.106+1.14*pondBody*pondBody;
            float strength=(alpha+.4*trail)*polishGain*(.24+fres);
            beams+=local*strength*mix(1.077,.135,front)/(1.+.034*l2);
        }
    }
    vec3 color=diffuse*(1.-opacity*.411)+puddle*opacity*(.31+.81*left)+beams;
    float edge=min(1.,length(ripple))*visibleRain;
    color+=vec3(.157,.182,.217)*edge*(.61+.39*pond)*(.37+.63*wave)*left;
    pixel=vec4(air(color,-eye,distanceEye),gl_FragCoord.w);
}
