centroid in vec3 vWorld,vNormal,vLocal;
centroid in vec2 vUv;
centroid in vec4 vLight;
centroid in float vSun;
flat in int vId;
flat in vec4 base, metal, lamp;
flat in float tileSize;
uniform sampler2DArray detail,leaf;
#if defined(TRAIN) || defined(ROAD_CAR)
flat in vec2 vHeading;
#endif
uniform highp samplerCube blockProbe;
uniform mat4 sunVP;
uniform sampler2D occluders;
uniform sampler2D lettering;
uniform highp sampler2D lamps;
uniform int lampCount;
uniform vec3 probeOrigin;
uniform float useProbe,vehicleGate;
out vec4 pixel;
float railShade(vec3 p) {
    if(trains.z+trains.w<.5)return 1.;
    vec4 q=sunVP*vec4(p,1.);
    vec3 uv=q.xyz*.5+.5;
    if(any(lessThan(uv,vec3(0.)))||any(greaterThan(uv,vec3(1.))))return 1.;
    float sum=0.;
    for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){
        float z=textureLod(occluders,uv.xy+vec2(float(j)*.001,float(k)*.003),0.).r;
        sum+=step(uv.z-.00045,z);
    }
    return sum/9.;
}
vec3 reflected(vec3 eye,vec3 n,float rough){
    vec3 r=reflect(-eye,n);
    vec3 sky=environment(r,1.+rough*5.);
    vec3 envColor=sky*(.074+.89*smoothstep(.02,.87,r.y));
    if(pass==2||useProbe<.5)return envColor;
    // Box-projected, scene-generated radiance probe for glazing and enamel.
    // Re-projecting the ray keeps the storefront on its proper side as cars turn.
    vec3 hor=vWorld-probeOrigin;
    hor=clamp(hor,vec3(-5.71,-2.2,-14.),vec3(5.71,10.,14.));
    vec3 bounds=vec3(6.,11.,15.5);
    if(r.y<0.)bounds.y=2.45;
    vec3 wallHit=(sign(r)*bounds-hor)/(r+vec3(.00001));
    vec3 probeRay=hor+r*max(.05,min(wallHit.x,min(wallHit.y,wallHit.z)));
    vec3 local=textureLod(blockProbe,probeRay,clamp(rough*6.5,0.,6.)).rgb;
    float weight=1.-smoothstep(9.,47.,abs(vWorld.z-probeOrigin.z));
    vec3 soft=local/(1.+lum(local)*.58);
    return mix(envColor,soft,.78*weight);
}
float bulb(float x,float z,vec2 span){
    vec2 f=vec2(x,z)/span;
    return exp(-1.24*dot(f,f));
}
vec3 filament(int id,vec3 local){
    float x=abs(local.x),z=local.y;
    float light,heat=0.;
    if(id==130){
        float f=x-.651,v=z-.746;
        float spot=2.42*bulb(f+.071,v,vec2(.021,.019));
        light=.043+spot+1.11*bulb(f+.071,v,vec2(.061,.037))+.84*bulb(f-.062,v,vec2(.057,.034));
        heat=.617*smoothstep(.24,2.36,spot);
    }else if(id==128){
        light=.033+.91*bulb(x-.67,z-.651,vec2(.091,.021))+.627*bulb(x-.493,z-.651,vec2(.069,.016));
        heat=.078*light;
    }else if(id==129){
        light=.087+.872*bulb(x-.066,z-1.092,vec2(.075,.019));
        heat=.072*light;
    }else{
        light=.068+.908*bulb(x-.709,z-.754,vec2(.061,.056))+.436*bulb(x-.545,z-.754,vec2(.041,.037));
        heat=.094*light;
    }
    float ribs=.73+.134*sin(503.*x)*(1.-smoothstep(.002,.011,fwidth(x)))+.156*sin(814.*z)*(1.-smoothstep(.001,.008,fwidth(z)));
    return mix(vec3(1.,.012,.002),vec3(1.,.25,.048),heat)*light*ribs;
}
void main(){
    if(pass==1 && vWorld.y<.005)discard;
    vec3 dir=cameraPosition-vWorld;
    float distanceEye=length(dir);
    vec3 eye=dir/max(distanceEye,.001);
    vec3 n=normalize(vNormal);
    if(dot(eye,n)<0.)n=-n;
    float nv=sat(dot(n,eye));
    int id=vId;
    int tx=int(metal.w+.5);
    vec3 albedo=base.rgb,emit=lamp.rgb*lamp.w;
    float rough=base.a,metalness=metal.x,coat=metal.y,alpha=1.;
    // MSAA pixels covering a corner of a subpixel bead used to extrapolate
    // irradiance from far outside its triangle. Always shade covered samples.
    float ao=sat(vLight.a);
    vec3 access=clamp(vLight.rgb,0.,1.);
    vec3 illumination=access*access/.28;
    illumination+=vec3(.029,.025,.021)*(.31+.69*ao);
    float sunLight=sat(vSun);
    vec3 axis=abs(n);
    vec3 coord=vWorld;
    #if defined(TRAIN) || defined(ROAD_CAR)
    coord=vLocal;
    mat2 basis=mat2(vHeading,vec2(-vHeading.y,vHeading.x));
    axis.xz=abs(transpose(basis)*n.xz);
    #endif
    vec2 plane=wallUV(coord,axis);
    vec3 dirt=texture(grain,plane*vec2(.233,.059)).rgb;
    vec3 fleck=texture(grain,plane*.525).rgb;
    #ifdef LEAVES
    if(tx>=10){
        vec4 texel=texture(leaf,vec3(vUv,float(tx-10)));
        if(texel.a<.31)discard;
        albedo*=texel.rgb;
    }
    if((id>=119&&id<=126)||(id>=413&&id<=428)||tx>=10){
        float trans=abs(dot(n,SUN));
        albedo*=mix(.77,1.18,dirt.z);
        illumination+=vec3(.051,.083,.052)*(.48+trans);
        sunLight*=.82;
        rough=.44;
    }else if(tx==8){
        albedo*=.45+texture(wall,vec3(plane*.57,4.)).rgb;
    }
    #elif defined(PASSENGER)
    albedo=vLight.rgb*vLight.rgb;
    vec3 fill=mix(vec3(.162,.127,.109),vec3(.294,.215,.15),n.y*.5+.5);
    illumination=fill;
    emit=vec3(.006,.004,.004);
    rough=.73;sunLight=.035;
    #else
    if(tx>=1&&tx<=3){
        vec3 artwork=textureGrad(detail,vec3(vUv,float(tx-1)),dFdx(vUv)*.61,dFdy(vUv)*.61).rgb;
        albedo=artwork;emit*=artwork;
    }else if(tx>=4 && tx<10){
        int layer=id==80?6:tx-4;
        vec2 size=vec2(tileSize);
        float amount=.79;
        if(id==80){size=vec2(1.64,1.03);amount=1.14;}
        if(id==150){size=vec2(1.12,.811);amount=1.35;}
        if(id==110){size=vec2(1.86,2.41);amount=1.18;}
        if(id==118){size=vec2(1.31,1.68);amount=.86;}
        if(id==154){size=vec2(1.74,1.68);amount=.61;}
        if(layer==3){amount=.37;size*=.66;}
        if(id==95||id==96){layer=0;size=vec2(1.69,2.47);}
        if(layer==4)size*=.73;
        vec3 pigment;float finish;
        vec2 uv=plane/size;
        masonry(layer,uv,axis,amount,n,pigment,finish);
        float wear=smoothstep(.24,.79,dirt.g*.54+dirt.b*.46);
        float drip=texture(grain,plane*vec2(.846,.051)).r;
        float run=smoothstep(.51,.76,drip+.112*(fleck.r-.5));
        float soil=(.54+.46*wear)*(1.-smoothstep(.021,.6+.59*drip,vWorld.y));
        if(id==80){
            float line=lineWear(plane.y/.153,.011);
            float fibre=texture(wall,vec3(uv*vec2(.718,2.09),6.)).r;
            float timber=clamp(.41+3.21*pigment.r+fibre*1.107,.46,1.74);
            albedo=vec3(.205,.074,.033)*timber*(1.-.23*line-.27*run);
            albedo*=vec3(1.,.82+.324*wear,.83+.38*wear);
            rough=.321+.38*(finish-.47)+.13*wear-.084*run;
            coat=.138+.057*drip;
        }else if(layer==4){
            float rust=smoothstep(.052,.131,pigment.r-pigment.g*.67)*(.43+.57*dirt.r);
            albedo*=.81+2.45*lum(pigment);
            albedo=mix(albedo,vec3(.209,.077,.022),rust*.78);
            albedo*=1.-.18*run-.145*wear;
            rough+=.51*(finish-.53)+.19*rust-.053*run;
            metalness*=1.-.87*rust;
            coat+=.081;
            if(id==97){
                albedo*=.89+.196*fleck.r;
                albedo=mix(albedo,vec3(.203,.166,.111),.23*run);
            }
        }else if(id==150){
            albedo=mix(albedo*vec3(.89,.85,.79),pigment*vec3(.72,.413,.242),.834);
            albedo*=.68+.29*ao-.17*run;
            rough=.618+.434*(finish-.652);
        }else if(id==154){
            albedo*=.38+2.18*pigment;
            albedo*=.89+.157*dirt.b-.21*run;
            rough=.3+.381*(finish-.4)+.123*run;
            metalness=.253;
        }else{
            // Neutral aggregate preserves the paint tint. Restrict green
            // weathering to damp feet and water-retaining areas.
            float aggregate=lum(pigment);
            if(layer==2){
                albedo*=.325+3.34*aggregate;
                albedo=mix(albedo,pigment*1.33,soil*.44);
            }else if(layer==3){
                albedo*=vec3(.263)+mix(pigment,vec3(aggregate),.35)*1.627;
            }else{
                albedo*=.272+2.473*mix(pigment,vec3(aggregate),.43);
            }
            albedo*=1.-.257*wear-.284*square(1.-ao);
            albedo*=mix(vec3(.99,.985,.98),vec3(.63,.574,.479),run*.646);
            rough+=.438*(finish-.91)+.071*(dirt.b-.5);
            if(id==95){
                vec2 grid=plane/vec2(.163,.083);
                float joint=mortar(grid,vec2(.014,.022));
                albedo*=.893+.247*hash21(floor(grid));
                albedo*=1.-joint*.323;
                rough=.466+joint*.281;
                coat=.073;
            }
            if(id==110||id==411){
                albedo*=.91+.12*fleck.r-.11*run;
                albedo=mix(albedo,vec3(.052,.052,.039),soil*.59);
                rough-=.181*run;
            }
        }
        albedo*=1.-.265*soil;
        rough-=.104*soil;
        n=tiltNormal(n,surfaceSlope(axis,fleck.xz-.5)*(.034+.063*rough));
    }
    #if !defined(ROAD_CAR)&&!defined(TRAIN)&&!defined(DROP)
    if(tx>=20){
        int slot=tx-20;
        if(slot<48){
            vec2 uv=slot>=20?vec2(vUv.y,1.-vUv.x):vUv;
            vec2 tile=vec2(float(slot%4),float(slot/4));
            vec3 signInk=texture(lettering,(tile+mix(vec2(.012,.024),vec2(.988,.976),uv))/vec2(4.,16.)).rgb;
            albedo=signInk;
            emit=signInk*mix(vec3(.81,.714,.625),lamp.rgb,.51)*(1.53+.42*fleck.b);
            rough=.327;coat=.109;
        }else{
            vec2 tile=vec2(float((slot-48)%4),float((slot-48)/4));
            vec3 inner=texture(detail,vec3((tile+.973*vUv+.014)/vec2(4.,3.),2.)).rgb;
            float grid=max(lineWear(vUv.x*2.,.029),lineWear(vUv.y,.031));
            emit=inner*(.391+.802*lamp.rgb)*1.653*(1.-.81*grid);
            albedo=vec3(.069,.084,.107);
            rough=.219;coat=.213;
        }
    }
    if(id==15||id==16){
        emit*=.61+.29*dirt.g;
        rough=.259;coat=.117;
    }
    if(id==22||id==23||id==25||id==26||id==27||id==28){
        float diffuser=.759+.247*fleck.y;
        albedo*=.213;
        emit*=diffuser;
        metalness=.064;rough=.282;
    }
    if(vWorld.y>4.41&&vWorld.y<6.643){
        vec2 bridge=vWorld.xz+vec2(0.,55.6);
        float lane=-dot(bridge,vec2(.446198,.894934));
        float along=dot(bridge,vec2(.894934,-.446198));
        if(abs(lane-2.305)<5.61&&abs(along)<36.74){
            float gap=min(abs(lane),abs(lane-4.61));
            float front=abs(lane)<2.305?trains.x:trains.y;
            float pos=abs(lane)<2.305?along:-along;
            float trainShade=box01(pos,front,front+73.51,.846)*(1.-smoothstep(1.35,2.119,gap));
            illumination*=1.-.772*trainShade;
            sunLight*=1.-.88*trainShade;
            if(id==410&&vWorld.y>5.698&&n.y>.13){
                float wood=texture(wall,vec3(vec2(lane*.45,along*1.733),6.)).g;
                albedo=vec3(.134,.115,.091)*(.317+4.41*wood)*(.748+.39*fleck.r);
                rough=.499+.193*dirt.y;
            }
            if(id==21&&axis.y>.711&&vWorld.y>5.61){
                vec2 uv=vec2(along,lane)*vec2(.97,1.413);
                float chips=texture(wall,vec3(uv,8.)).r;
                vec2 grains=texture(relief,vec3(uv,8.)).xy-.5;
                float centre=1.-smoothstep(1.311,1.576,gap);
                n=tiltNormal(n,vec3(grains.x,0.,grains.y)*centre*1.916);
                float footing=.65+6.39*chips-.21*lineWear((along+.301)/.602,.218);
                albedo=mix(albedo,vec3(.115,.106,.092)*footing,centre);
                rough=.39+centre*.23;metalness*=1.-centre*.873;
            }
            if(id==259&&vWorld.y>5.938&&vWorld.y<6.061){
                float strip=.671+.439*fleck.g;
                albedo*=vec3(.789,.723,.68)*strip;
                rough=.208+.115*dirt.r;metalness=.786;
                if(n.y>.86)illumination+=vec3(.238,.183,.132)*strip;
            }
        }
    }
    #endif
    #if !defined(ROAD_CAR) && !defined(TRAIN)
    if(vWorld.x< -4.87&&vWorld.x> -7.672&&vWorld.z< -34.71&&vWorld.z> -37.21&&vWorld.y<1.988
       &&(id==331||id==172||id==343||id==194)){
        float heel=1.-smoothstep(.138,.457,vWorld.y);
        float trails=smoothstep(.434,.729,texture(grain,plane*vec2(3.19,.163)).r);
        float marks=smoothstep(.712,.817,fleck.g);
        albedo*=.903+.153*fleck.r-.146*trails-.229*heel-.111*marks;
        albedo=mix(albedo,vec3(.117,.099,.071),.251*heel*trails);
        illumination*=1.051-.279*heel;
        n=tiltNormal(n,surfaceSlope(axis,fleck.xy-.5)*.079);
        rough=.413+.128*trails+.167*heel;
        coat=.087;
    }
    #endif
    if(id==118 && n.y>.65){
        vec2 tile=vec2(abs(vWorld.x)-3.854,-vWorld.z+.31);
        bool stone=tile.x<.245;
        vec2 grid=tile/(stone?vec2(.245,.987):vec2(.493,.493));
        float grout=mortar(grid,vec2(.0071,.0076));
        float inset=mortar(grid,vec2(.017,.018));
        float side=hash21(floor(grid));
        albedo*=.913+.191*side-.586*grout+.083*inset;
        rough=clamp(.264+.215*fleck.x+.193*grout-.048*wave,.185,.61);
        if(stone)albedo*=1.404;
        coat=.105+.031*wave;
        float edge=1.-smoothstep(.001,.073,abs(tile.x-.245));
        illumination*=1.-.154*edge;
    }
    if(id==363&&abs(vWorld.x-6.35)<.148&&vWorld.z< -35.56&&vWorld.z> -41.48){
        // Oiled paper behind the izakaya lattice. A sill, the shadows
        // of crockery and several pendants are visible through the paper.
        vec2 uv=vec2((-vWorld.z-35.79)/1.798,(2.215-vWorld.y)/1.636);
        vec2 bay=vec2(fract(uv.x),clamp(uv.y,0.,1.));
        vec2 sheet=vec2(.5)+.711*(bay-.5)+vec2(-eye.z,eye.y)*.116;
        vec2 idx=vec2(uv.x>1.&&uv.x<2.?2.:3.,uv.x>1.&&uv.x<2.?2.:0.);
        vec3 interior=textureLod(detail,vec3((idx+sheet)/vec2(4.,3.),2.),2.).rgb;
        float wrapLight=.405+.595*exp(-7.84*square(uv.y-.307));
        float sash=max(lineWear(uv.y*4.,.022),lineWear(uv.x*2.,.026));
        float edge=1.-.394*smoothstep(.33,.496,abs(uv.y-.5));
        emit*=(.274+.814*sqrt(interior))*edge*(1.-.57*sash);
        emit*=wrapLight*(.926+.149*fleck.g)*(1.-.42*lineWear(uv.x,.034));
        albedo*=.317+.311*fleck.r;
    }
    if(id==181||id==283){
        if(vWorld.y>1.7&&vWorld.y<2.37&&abs(vWorld.z+34.78)<.12){
            float u=(vWorld.x-6.962)/.437;
            float fold=sin(u*PI*2.+.22*sin(vWorld.y*9.4));
            float hem=lineWear(u,.036);
            float weave=.5+.5*sin(vWorld.y*713.)*sin(vWorld.x*564.);
            n=tiltNormal(n,vec3(.214*fold+.04*sin(u*22.3),.018*fold,0.));
            albedo*=.923+.149*fold-.147*hem+.052*(weave-.5)*(1.-smoothstep(.003,.01,fwidth(plane.x)));
            illumination*=.69+.44*(vWorld.y-1.71)+.197*fleck.g;
            rough=.743;
        }
    }
    if(id==329&&abs(abs(vWorld.x)-4.59)<.15 && abs(vWorld.z+30.54)<.13){
        float h=abs(vWorld.y-1.124);
        float x=axis.z>axis.x?abs(abs(vWorld.x)-4.589):abs(vWorld.z+30.531);
        float face=box01(h,0.,.142,.003)*box01(x,-1.,.069,.002);
        float lip=max(smoothstep(.15,.165,h),smoothstep(.071,.087,x));
        float screws=bulb(x-.057,h-.132,vec2(.0067));
        albedo*=.73+.33*dirt.g-.279*lip;
        albedo=mix(albedo,vec3(.04,.038,.027),screws);
        float vent=box01(h,.05,.089,.002)*box01(x,-1.,.029,.002)*lineWear(h*100.,.161);
        albedo*=1.-.81*vent;
        rough=.327+.185*fleck.g;coat=.213;
        illumination+=vec3(.161,.167,.203)*(.67+.33*face);
    }
    if(id==118){
        // Keep the small bevel at each ramp visible. The original broad
        // interpolated occlusion beneath a tactile strip looked like an air gap.
        float x=abs(vWorld.x);
        float ramp=box01(x,4.12,5.38,.15)*max(box01(-vWorld.z,26.66,30.05,.15),box01(-vWorld.z,35.43,37.86,.15));
        float touch=abs(x-4.805);
        float c=smoothstep(.001,.058,abs(touch-.235));
        illumination+=vec3(.129,.116,.097)*ramp*(.32+.68*c);
        albedo*=.864+.281*fleck.x;
    }
    if(id==306){
        // Cast warning studs in metres. Filter the repeating relief in the
        // distance so the rows remain steady when the observer moves.
        vec2 xy=vec2(abs(vWorld.x)-4.805,-vWorld.z);
        float end=xy.y>32.?36.67:28.35;
        if(abs(xy.x)<.236 && abs(xy.y-end)<1.196 && n.y>.8){
            vec2 grid=vec2(xy.x/.06714,(xy.y-end)/.053);
            vec2 local=fract(grid+.5)-.5;
            float radius=length(local);
            float detail=1.-smoothstep(.23,1.43,max(fwidth(grid).x,fwidth(grid).y));
            float stud=1.-smoothstep(.153,.275,radius);
            n=normalize(n+vec3(local.x*sign(vWorld.x),0.,-local.y)*stud*2.28*detail);
            albedo*=.894+.136*stud+.22*(fleck.y-.5);
            illumination*=1.+detail*(.21*stud-.306*exp(-102.*square(radius-.238)));
            rough-=.109*stud*detail;
        }
        albedo*=.79+.364*dirt.b;
    }
    if(id==99||id==98){
        float stripe=texture(grain,plane*vec2(.61,.027)).z;
        emit*=.365+.789*stripe;
        emit*=.968+.28*(fleck.y-.5);
        albedo*=.72+.29*stripe;
    }
    if(id>=102&&id<=109){
        float fibre=sin(vLocal.y*245.)*(1.-smoothstep(.01,.025,fwidth(vLocal.y)));
        float falloff=1.-smoothstep(.01,.302,abs(vLocal.y));
        float horizontal=1.-smoothstep(.05,.26,abs(vLocal.x));
        emit*=.63+1.59*falloff*horizontal+.14*fibre+.19*dirt.g;
        emit.g+=.148*falloff*horizontal;
        emit.b+=.042*falloff*horizontal;
    }
    if(id==2||(id>=42&&id<=44)||(id>=131&&id<=133)){
        float ribs=sin(vWorld.y*820.)*(1.-smoothstep(.001,.009,fwidth(vWorld.y)));
        float radial=0.;
        if((id==2||id==42||id==131)&&vWorld.z> -36.){
            vec2 origin=vec2(id==2?-2.503:id==42?-2.901:-2.105,4.413);
            radial=length(vWorld.xy-origin)/.149;
        }else if(id==43||id==44||id==132||id==133){
            radial=length(vWorld.yz-vec2(id<100?2.406:2.788,-30.5))/.124;
        }
        float core=1.-smoothstep(.09,1.,radial);
        emit*=.247+.478*core+.101*ribs;
        if(id==131)emit+=lamp.w*core*vec3(.19,.048,.021);
        albedo+=vec3(.037,.035,.021);
        illumination+=vec3(.38,.38,.29);
    }
    if(id==9||id==412||id==0||id==1){
        albedo*=.91-.48*smoothstep(.42,.72,dirt.g);
        rough+=.23*fleck.r;
    }
    #ifdef ROAD_CAR
    vec3 cavityLight=illumination;
    ao=.229+.771*ao;
    float up=n.y*.5+.5;
    float cavity=smoothstep(.0,.62,vWorld.y);
    float under=1.-box01(-vWorld.z-.49*vWorld.x,52.,62.8,2.);
    float broad=.37+.63*under;
    vec3 fill=vec3(.103,.112,.130)+vec3(.47,.512,.596)*pow(up,2.4);
    illumination=(fill*.61+cavityLight*.79+vec3(.064,.057,.05))*broad*(.38+.62*cavity);
    illumination*=.61+.39*ao;
    float crossStreet=box01(-vWorld.z,28.,37.,3.);
    illumination+=vec3(.231,.141,.073)*crossStreet*(n.x*.5+.5)*smoothstep(-4.,4.,vWorld.x);
    illumination+=vec3(.087,.101,.111)*crossStreet*(1.-smoothstep(-4.,4.,vWorld.x));
    sunLight=.49*under*smoothstep(.28,.95,vWorld.y)*ao;
    vec3 bounced=vec3(0.);
    ivec2 cell=lightBin(vWorld.xz);
    uvec2 lit=uvec2(texelFetch(lamps,cell,0).z,texelFetch(lamps,cell+ivec2(0,12),0).z);
    while(occupied(lit)&&lampCount>0){
        int car=nextCar(lit);
        ivec2 info=ivec2(texelFetch(lamps,ivec2(3,car),0).xy);
        for(int i=info.x;i<info.x+info.y;i++){
            vec4 lightPos=texelFetch(lamps,ivec2(0,i),0);
            vec3 delta=vWorld-lightPos.xyz;
            float d2=dot(delta,delta);
            if(d2>.03 && d2<1120.){
                vec3 beamDir=texelFetch(lamps,ivec2(2,i),0).xyz;
                vec3 inc=normalize(delta);
                float f=max(0.,dot(inc,beamDir));
                float bright=lightPos.w*pow(f,5.)*max(0.,-dot(n,inc));
                float energy=mix(.129,1.39,smoothstep(9.,72.,d2))*(1.-smoothstep(520.,1120.,d2));
                bounced+=texelFetch(lamps,ivec2(1,i),0).rgb*(energy*bright/(.68+d2));
            }
        }
    }
    illumination+=bounced;
    if(id==151){
        albedo+=vec3(.067,.049,.041)*(.32+fleck.x*1.93);
        rough=.43+.22*dirt.y;
        illumination+=vec3(.113,.075,.051);
    }
    // Roof and textile occlusion inside the cabin. Keep the high stop bar clear.
    bool cabin=(id>=314&&id<=316)||id==237||id==246||id==261||id==279||id==243||id==193;
    if(cabin){
        illumination*=.265+.13*ao;
        sunLight*=.052;
    }
    if(id==262){albedo*=.43;rough=.28;sunLight*=.22;}
    if((id>=382&&id<=389)||(id>=30&&id<=37)){
        float roadDust=smoothstep(.18,.88,1.-vWorld.y)*smoothstep(.3,.76,dirt.g);
        float wax=texture(grain,plane*vec2(.834,.673)).r;
        float flakes=texture(grain,plane*3.67).b-.5;
        albedo=mix(albedo,vec3(.076,.066,.059),roadDust*.21);
        albedo*=1.+.095*flakes+.09*(wax-.5);
        rough+=roadDust*.185+.063*(wax-.5)+.044*flakes;
        coat*=.83+.17*wax;
        float low=smoothstep(.02,.36,vWorld.y);
        illumination*=.414+.586*low;
    }
    // Optical centres and the ribbed outer lenses on the 4 original car
    // families. All coordinates are in each headlight's own moving frame.
    if(id==368 && vLocal.z< -2.2 || id==333 || id==347||id==348){
        float x=abs(vLocal.x);
        float mid=id==368?.535:.595;
        float y=vLocal.y-(id==368?.739:.718);
        vec2 r=vec2(x-mid,y);
        float beam=bulb(r.x+.064,r.y,vec2(.047,.041));
        float side=bulb(r.x-.085,r.y,vec2(.048,.037));
        float bars=lineWear(x*95.,.118)+.831*lineWear(y*144.,.141);
        float amount=.137+3.1*beam+1.64*side+.551*bulb(r.x,r.y,vec2(.187,.055));
        if(id==368)amount=.042+3.22*beam+1.594*side+.229*bulb(r.x,r.y,vec2(.187,.061));
        emit*=amount*(1.-.298*bars);
        if(id==333)emit*=1.76;
        if(id==347)emit*=.428;
        albedo*=.325+.484*amount;
        rough=.193+.052*bars;coat=.24;
    }
    if(id>=372&&id<=379){
        vec2 off=vec2(abs(vLocal.x),vLocal.y)-(id<376?vec2(.504,.718):vec2(.662,.734));
        float r=length(off);
        float edge=1.-smoothstep(.021,.064,r);
        float flutes=.51*lineWear(off.x*99.,.216)+.51*lineWear(off.y*134.,.145);
        emit*=mix(.236,1.124,edge)*(.995-.53*flutes);
        if(id>375)emit*=.73;
        albedo*=.43+.57*edge;
        coat=.22;rough=.199;
    }
    if(id==175||id==178||id==187){
        // Axle-local rings and recessed shoulders on the rubber sidewall.
        float r=length(vLocal.yz);
        if(r<.335&&abs(vLocal.x)<.211){
            float shoulder=box01(r,.237,.309,.011);
            float ribs=lineWear(r*151.,.138);
            albedo*=.586+.288*fleck.r+shoulder*(.31+.44*ribs);
            rough=.424+.161*fleck.b+.117*ribs;
            albedo+=vec3(.009,.009,.008)*shoulder;
            illumination+=vec3(.067,.073,.081);
        }
    }
    if((id>=127&&id<=130)||(id>=134&&id<=149))emit=lamp.w*filament(id,vLocal);
    if(id>=134&&id<=149){
        float lit=smoothstep(4.,16.,lamp.w);
        emit=mix(emit,vec3(1.,.028,.006)*lamp.w*(.308+.138*lit),.87);
    }
    if(id>=156&&id<=171)emit*=.419;
    if(id>=433 && id<=438 && (id-433)%2==0)emit=lamp.w*filament(127,vLocal);
    float gate=1.-max(smoothstep(205.,241.,abs(vWorld.x)),max(smoothstep(276.,324.,-vWorld.z),smoothstep(198.,248.,vWorld.z)));
    emit*=gate;
    #endif
    #ifdef TRAIN
    vec3 local=vLocal;
    illumination=vec3(.036,.037,.046)+vec3(.287,.299,.373)*pow(.5+.5*n.y,1.8);
    illumination+=max(.0,vWorld.y-6.7)*vec3(.029,.027,.022);
    illumination+=vLight.rgb*vLight.rgb*2.16;
    illumination+=vec3(.087,.061,.04)*smoothstep(6.92,9.41,vWorld.y);
    float inside=(1.-smoothstep(1.23,1.441,abs(local.z)))*box01(vWorld.y,7.,9.39,.15);
    illumination=mix(illumination,vec3(.37,.30,.21),.45*inside);
    if(id==313||id==173||id==250||id==359)illumination*=.922;
    if(id==367||id==310||id==371)emit*=1.25;
    ao=.29+.71*ao;
    if(id==10||id==11||id==12||id==39){
        float brushed=texture(grain,vec2(local.x*.02,local.y*1.15)).y;
        albedo*=.593+.223*brushed;
        float streak=texture(grain,vec2(local.x*.75,local.y*.054)).b;
        float acid=smoothstep(.48,.78,streak)*smoothstep(.12,.85,dirt.r);
        float rim=1.-smoothstep(7.08,7.66,vWorld.y);
        albedo*=1.-.163*acid-.201*rim+.15*(fleck.r-.5);
        rough=.223+.158*brushed+.097*acid+.061*rim;
        vec3 brushSlope=surfaceSlope(axis,vec2(.016*(fleck.r-.5),.068*(brushed-.5)));
        brushSlope.xz=basis*brushSlope.xz;
        n=tiltNormal(n,brushSlope);
    }
    // Two pairs of inset cooling fans per car. Dimensions come from the
    // four circular 1.2326 m grilles on the source mesh.
    float coach=mod(local.x+.01+9.1875,18.375)-9.1875;
    vec2 cooling=vec2(abs(abs(coach)-4.74)-.771,local.z);
    float rotor=length(cooling);
    if(id==259&&local.y>4.082&&rotor<.634){
        float phase=atan(cooling.y,cooling.x)/6.2831853;
        float fin=smoothstep(.36,.61,sin((phase+.214*rotor)*37.699));
        float radial=lineWear(phase*13.,.043);
        float grid=max(radial,lineWear(rotor*19.67,.093));
        float hub=1.-smoothstep(.095,.113,rotor);
        float rim=smoothstep(.563,.579,rotor);
        float struts=max(hub,max(grid,rim));
        albedo=mix(vec3(.032,.038,.043)*(.72+.493*fin),vec3(.254,.258,.249),struts);
        albedo*=.85+.256*fleck.g;
        illumination+=vec3(.25,.213,.152)*struts;
        metalness=.289+.496*struts;
        rough=.381+.116*dirt.r;
        ao*=.455+.529*struts;
    }else if(local.y>3.496&&axis.y>.57){
        float strip=lineWear((local.z+.12)*4.89,.052);
        float hatch=lineWear((coach+.451)*.824,.0058);
        float rainMark=smoothstep(.511,.763,dirt.g+.124*(fleck.b-.5));
        albedo*=.847+.184*fleck.b-.231*rainMark-.216*hatch-.126*strip;
        illumination+=vec3(.196,.149,.118)*axis.y;
        rough+=.081*rainMark;
    }
    if((id==10||id==39)&&axis.z>.786){
        float cap=box01(abs(local.z),1.29,1.552,.05);
        float pitch=lineWear((coach-.272)*.648,.0047);
        float slab=lineWear((local.y-.038)*1.541,.007);
        float studs=lineWear((local.y+.026)*6.1,.063)*lineWear((coach+.083)*.648,.012);
        albedo*=1.-cap*(.213*pitch+.109*slab-.383*studs);
    }
    sunLight=(1.-.85*inside)*(1.-smoothstep(27.54,30.5,abs(dot(vWorld.xz+vec2(0.,55.6),vec2(.894934,-.446198)))));
    #endif
    #ifdef DROP
    illumination=vec3(.588,.749,.923);sunLight=.2;
    #endif
    #endif
    if(pass==0 && sunLight>.005){
        #ifndef TRAIN
        sunLight*=railShade(vWorld);
        #endif
    }
    #if defined(TRAIN) || defined(ROAD_CAR)
    bool lacquer=(id>=382&&id<=389)||(id>=30&&id<=37);
    bool glazing=id==3||id==4||id==116||id==117;
    if(pass==0&&(glazing||lacquer)&&distanceEye<27.){
        vec3 bead=beads(plane,wave);
        float edge=1.-smoothstep(13.,27.,distanceEye);
        float stalk=texture(grain,plane*vec2(3.08,.286)).g;
        float residue=smoothstep(.57,.84,stalk)*(.71+.29*dirt.x);
        vec3 dv=surfaceSlope(axis,bead.xy);
        dv.xz=basis*dv.xz;
        n=tiltNormal(n,dv*edge*(glazing?.34:.192));
        rough+=edge*(.082*residue-.041*bead.z);
        emit+=vec3(.094,.104,.137)*edge*(.115*residue+bead.z*(.33+max(0.,bead.y)));
    }
    #endif
    nv=sat(dot(eye,n));
    float fresnel=pow5(1.-nv);
    rough=clamp(rough-.076*wave,.075,.98);
    #if defined(ROAD_CAR) || defined(TRAIN)
    vec3 dx=dFdx(n),dy=dFdy(n);
    float variance=min(.19,.075*(dot(dx,dx)+dot(dy,dy)));
    rough=sqrt(rough*rough+variance);
    #endif
    float nl=sat(dot(n,SUN));
    vec3 sun=vec3(1.62338,.9696,.453)*sunLight*(1.-.9*moisture);
    vec3 diff=albedo*(1.-metalness)*(weather(illumination)+sun*nl);
    vec3 refl=vec3(0.);
    #ifndef PASSENGER
    if(metalness>.04||coat>.02||rough<.46){
        vec3 r=reflected(eye,n,rough);
        vec3 f0=mix(vec3(.0365),albedo,metalness);
        vec3 f=f0+(1.-f0)*fresnel*(1.-rough);
        float shade=ao*(.35+.65*ao);
        #ifdef TRAIN
        shade*=.624;
        #endif
        #ifdef ROAD_CAR
        shade*=1.04;
        r=mix(mix(vec3(lum(r)),r,.73),vec3(.157,.151,.158),.19);
        r*=.65+.59*smoothstep(.507,1.28,vWorld.y);
        vec3 ray=reflect(-eye,n);
        float low=exp(-8.2*abs(ray.y-.07));
        float broadBand=pow(sat(-ray.z),9.)*low;
        float litSide=box01(-vWorld.z,15.,47.,12.);
        float strip=exp(-30.*abs(ray.y+.047));
        float lateral=abs(ray.x);
        float horizon=exp(-43.*abs(ray.y-.028-.022*fleck.r));
        r+=litSide*vec3(.519,.353,.251)*broadBand*(.17+.90*strip+.62*horizon);
        r+=litSide*vec3(.88,.83,.68)*strip*lateral*.79;
        r+=litSide*vec3(.608,.529,.486)*horizon*smoothstep(.52,.85,vWorld.y)*lateral;
        r+=vec3(.126,.154,.194)*smoothstep(.35,.92,ray.y);
        r+=vec3(.165,.147,.129)*low*ao;
        if(id==382||id==3){
            float satin=.49+.51*smoothstep(.45,.82,ray.y);
            r=mix(r,r*vec3(.505,.563,.675)*satin+.042,.79);
            r+=vec3(.461,.369,.252)*horizon*litSide;
        }
        if(id==384)r+=vec3(.395,.278,.186)*low;
        if(id==286||id==259||id==249)r+=.09+.135*low;
        if(id==286)r+=.32*strip;
        r+=bounced/(1.+lum(bounced)*.8);
        #endif
        refl+=r*f*(1.-.54*rough)*shade;
        if(coat>.04)refl+=r*coat*(.053+.536*fresnel)*shade;
        #ifdef TRAIN
        vec3 ray=reflect(-eye,n);
        float band=exp(-5.69*abs(ray.y-.061));
        float specBand=exp(-15.9*abs(ray.y-.12));
        vec3 strip=vec3(.179,.154,.118)*band+vec3(.091,.104,.147)*specBand;
        refl+=strip*(f0+.083)*shade;
        #endif
        vec3 halfRay=normalize(eye+SUN);
        float h=sat(dot(n,halfRay));
        float rr=max(.032,rough*rough);
        float spec=rr*rr/max(.00004,square((rr*rr-1.)*h*h+1.));
        refl+=sun*min(.94,spec*.206)*nl*f;
    }
    #endif
    #ifdef GLASS
    alpha=sat(metal.z+fresnel*.36);
    float streak=texture(grain,plane*vec2(1.019,.13)).b;
    alpha=clamp(alpha+(streak-.5)*(.066+.14*wave),.04,.94);
    refl*=mix(.59,.98,streak);
    if(id==3 || id==4){
        float slope=smoothstep(.17,.79,n.y);
        vec3 tint=vec3(.039,.055,.093);
        refl*=.69;
        refl+=tint*(.14+.319*slope+.049*dirt.b);
        alpha=min(.94,alpha+(id==3?.325:.386));
        diff*=.682;
    }
    if(id==116||id==117){
        alpha=.529+fresnel*.23;
        refl+=vec3(.075,.063,.049);
    }
    #endif
    #ifdef ROAD_CAR
    if(id==262)refl*=.21;
    #endif
    vec3 color=diff+weather(refl)+emit;
    #if !defined(ROAD_CAR) && !defined(TRAIN) && !defined(PASSENGER)
    float white=exp(-length((vWorld-vec3(-6.21,2.39,-35.16))*vec3(.549,.76,.863)));
    float amber=exp(-length((vWorld-vec3(6.33,2.21,-34.71))*vec3(.48,.56,.71)));
    color+=white*vec3(.86,.914,.825)*(.177+albedo)*.49;
    color+=amber*vec3(1.,.358,.089)*(.051+albedo)*.94;
    color+=min(albedo,vec3(.54))*(.007+.031*ao);
    #endif
    if(pass!=2)color=air(color,-eye,distanceEye);
    #ifndef GLASS
    // The sign tags the moving train. Static foreground wires have positive
    // reciprocal depth even when the train fills the whole background.
    alpha=gl_FragCoord.w;
    #if defined(TRAIN) || defined(PASSENGER)
    alpha=-alpha;
    #endif
    #endif
    #ifdef ROAD_CAR
      #ifdef GLASS
        alpha*=vehicleGate;
      #else
        if(vehicleGate<1.)alpha=vehicleGate;
      #endif
    #endif
    pixel=vec4(max(vec3(0.),color),alpha);
}
