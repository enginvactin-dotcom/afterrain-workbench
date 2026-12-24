flat in vec4 finish;
flat in vec2 recipe;
flat in vec3 span;
centroid in vec3 world,blockNormal,relative,localEye;
centroid in vec2 st;
uniform sampler2D lettering,parkMap;
uniform vec4 coachVelocity[8];
uniform highp sampler2D surfaces;
uniform sampler2DArray detail;
out vec4 pixel;

vec3 panel(int index){
    vec2 uv=index>=20&&index<40?vec2(1.-st.y,1.-st.x):vec2(st.x,1.-st.y);
    vec2 k=vec2(float(index%4),float(index/4));
    return texture(lettering,(k+mix(vec2(.012,.024),vec2(.988,.976),uv))/vec2(4.,16.)).rgb;
}
vec3 room(float key,vec2 uv,vec2 ray){
    vec2 offset=vec2(mod(key,4.),floor(key/4.));
    vec2 page=vec2(uv.x,1.-uv.y);
    // The room extends beyond the opening. Use the refracted viewing
    // angle for the rear wall and separate it from the nearer reveal.
    vec2 slant=ray*inversesqrt(.894+dot(ray,ray));
    vec2 depth=page-.5+slant*vec2(-.373,.347);
    float wallEdge=max(abs(depth.x),abs(depth.y));
    vec2 lookup=clamp(.5+.682*(page-.5)+slant*vec2(-.184,.16),.013,.987);
    vec3 texel=texture(detail,vec3((offset+lookup)/vec2(4.,3.),2.)).rgb;
    vec2 trim=abs(uv-.5);
    float edge=smoothstep(.28,.495,max(trim.x,trim.y));
    float mullion=lineWear(uv.x*2.,.018);
    float reveal=smoothstep(.535,.857,wallEdge);
    return texel*(1.-.49*edge)*(1.-.643*reveal)*(1.-.69*mullion);
}
void main(){
    if(pass==1&&world.y<.009)discard;
    vec3 eye=cameraPosition-world;
    float dist=length(eye);
    eye/=dist;
    vec3 n=normalize(blockNormal);
    if(dot(n,eye)<0.)n=-n;
    vec3 axis=abs(n);
    vec2 plane=wallUV(world,axis);
    vec3 fleck=texture(grain,plane*.429).rgb;
    vec3 aged=texture(grain,plane*vec2(.191,.064)).rgb;
    float wear=smoothstep(.254,.743,aged.y*.58+aged.z*.42);
    float streak=smoothstep(.493,.748,texture(grain,plane*vec2(.816,.029)).g);
    float key=recipe.x,ao=recipe.y;
    int kind=int(finish.w+.5);
    vec3 albedo=finish.rgb;
    float rough=.548,polish=.0;
    vec3 emit=vec3(0.);
    float high=smoothstep(.18,16.,world.y);
    float sunExposure=smoothstep(9.9,18.7,world.y+1.6*aged.r);
    float foot=1.-smoothstep(.06,1.492,world.y);
    float gate=1.-smoothstep(60.,110.,dist);
    if(kind<=10){
        int layer=kind>=9?0:kind;
        vec2 size=vec2(2.16);
        float amount=.729;
        if(layer==1){size=vec2(1.74,1.521);amount=.619;}
        if(layer==3){size=vec2(2.8);amount=.321;}
        if(layer==5){size=vec2(1.188,.813);amount=1.234;}
        if(layer==6)size=vec2(1.56,.836);
        if(layer==7)size=vec2(.67);
        vec3 pigment;float finishR;
        masonry(layer,plane/size,axis,amount,n,pigment,finishR);
        float value=lum(pigment);
        vec3 reliefColor=mix(pigment,vec3(value),.36);
        if(layer==4){
            float rust=smoothstep(.055,.145,pigment.r-pigment.g*.67);
            albedo=mix(albedo*(.79+3.*value),vec3(.189,.081,.023),rust);
            rough=.354+.197*rust+.279*(finishR-.52);
            polish=.24;
        }else if(layer==6){
            float slot=lineWear(plane.y/.151,.017);
            albedo*=.451+3.64*value-.246*slot;
            rough=.319+.31*(finishR-.52);polish=.174;
        }else if(layer==5){
            albedo*=.175+2.47*reliefColor;
            rough=.516+.377*(finishR-.48);
        }else if(layer==1||layer==3){
            albedo*=.381+2.163*reliefColor;
            rough=.383+.298*(finishR-.49);polish=layer==1?.32:.062;
        }else if(layer==7){
            albedo*=.623+5.64*reliefColor;rough=.32;polish=.35;
        }else{
            albedo*=.452+4.771*reliefColor;
            rough=.572+.319*(finishR-.554);
        }
        if((kind==9&&axis.y<.67)||(kind==10&&axis.y>.68)){
            vec2 grid=plane/(kind==9?vec2(.205,.092):vec2(.492,.492));
            float seam=mortar(grid,vec2(.012,.018));
            float variation=mix(.5,hash21(floor(grid)),1.-smoothstep(.21,.85,length(fwidth(grid))));
            albedo*=.872+.227*variation-.392*seam;
            rough=kind==9?.493:.317+seam*.259;polish=.201;
        }
        vec2 w=abs(relative.xy);
        float top=smoothstep(.436,.501,w.y);
        ao*=1.-.144*top;
        albedo*=1.-.137*wear-.163*streak-.234*foot;
        if(kind==10&&world.y<.32)albedo*=1.-.267*aged.g;
    }else if(kind==11){
        vec2 ray=localEye.xy/max(.33,abs(localEye.z));
        vec3 inside=room(mod(abs(key),12.),st,ray);
        float go=key<0.?.117:world.y<2.65?2.07:1.751;
        vec3 tint=vec3(1.,.801,.669);
        emit=inside*go*tint+.013*vec3(.36,.415,.51);
        albedo=vec3(.056,.089,.129);
        albedo*=.639+.327*fleck.r;
        rough=.196+.063*streak;
        float streaks=texture(grain,plane*vec2(.63,.037)).g;
        emit*=.795+.364*streaks;
        float drape=1.-smoothstep(.301,.853,st.y);
        if(world.y<2.65){
            emit+=vec3(.029,.013,.003)*drape*streaks;
            emit*=1.-.53*lineWear(st.y-.182,.013);
        }
        polish=.756;
    }else if(kind==12){
        vec3 ink=panel(int(key+.49));
        float edge=1.-smoothstep(.46,.51,max(abs(st.x-.5),abs(st.y-.5)));
        if(abs(relative.z)>.492){
            albedo=ink*(.875+.091*fleck.g-.152*streak);
            emit=ink*finish.rgb*(.533+1.68*edge)*ao*(.88+.114*fleck.g-.052*streak);
        }
        rough=.281;polish=.116;
    }else if(kind==13||kind==19){
        // Chipped enamel, cable jackets and galv. cover bands.
        albedo*=.812+.21*fleck.b-.11*streak;
        rough=.318+.152*aged.g;polish=kind==19?.02:.186;
        if(kind==19)sunExposure*=.13;
    }else if(kind==14){
        float rib=lineWear(plane.x*5.83,.096);
        float lip=lineWear(plane.y*3.81,.069);
        albedo*=.83+.22*aged.g-.31*rib-.27*lip;
        n=tiltNormal(n,vec3(.079*rib,0.,-.113*lip));
        rough=.34;polish=.181;
    }else if(kind==15){
        // Standard storey height, with the bays centred on each real
        // facade. Four different plans share a single instanced draw.
        float type=mod(floor(key),4.);
        bool front=abs(relative.z)>.499;
        float breadth=front?span.x:span.z;
        float roomWidth=type<.5?2.163:type<1.5?3.618:type<2.5?2.865:1.816;
        float bays=max(1.,floor(.52+breadth/roomWidth));
        vec2 grid=vec2(((front?relative.x:relative.z)+.5)*bays,(world.y-.121)/3.057);
        vec2 cell=floor(grid),uv=fract(grid);
        vec2 aa=clamp(.53*fwidth(grid),vec2(.003),vec2(.122));
        float id=hash21(cell+key*14.903);
        float blind=hash21(cell*7.41+key*.123);
        float filled=type<.5?.78:type<1.5?.828:.853;
        float on=smoothstep(filled,filled+.025,id);
        float patio=type>1.5&&type<2.5?1.:0.;
        float ribbon=type>2.5?1.:0.;
        float residential=type>.5&&type<1.5?1.:0.;
        float narrow=mod(cell.x,3.)<.5?residential:0.;
        vec2 lo=vec2(.152-.133*ribbon+.129*narrow,.306-.175*patio+.117*narrow);
        vec2 hi=vec2(1.-lo.x,.822+.062*ribbon-.049*narrow);
        vec2 shape=smoothstep(lo-aa,lo+aa,uv)*(1.-smoothstep(hi-aa,hi+aa,uv));
        float glass=shape.x*shape.y*(1.-smoothstep(.26,.67,axis.y));
        float lintel=lineWear(grid.y-.86,.016);
        float lip=lineWear(grid.y-.085,.031);
        float bay=lineWear(grid.x,.019);
        float plinth=box01(uv.y,.033,.243,aa.y)*patio;
        float ledge=lineWear(grid.y-.24,.022)*patio;
        float falloff=smoothstep(.72,.965,uv.y);
        float stain=streak*smoothstep(.295,.44,abs(uv.x-.5))*(1.-smoothstep(.21,.618,uv.y));
        float variation=hash21(vec2(cell.x,key));
        vec2 inset=clamp((uv-lo)/(hi-lo),0.,1.);
        float trim=1.-smoothstep(.408,.484,max(abs(inset.x-.5),abs(inset.y-.5)));
        float mullion=1.-.65*lineWear(grid.x-.5,.017);
        float topSash=1.-.41*lineWear(grid.y-.67,.011);
        float fold=1.-.657*smoothstep(.332+.453*blind,.376+.453*blind,uv.y);
        float fabric=.728+.327*aged.g-.112*lineWear(grid.x*5.,.112);
        vec3 lights=mix(vec3(1.,.587,.311),vec3(.587,.706,.803),smoothstep(.545,.661,blind));
        float light=mullion*topSash*fold*fabric*(.42+.58*trim);
        emit=glass*lights*light*on*(.132+.412*abs(blind-.534));
        albedo*=.712+.285*aged.g+.104*variation-.188*stain-.177*lintel-.206*falloff-.168*bay;
        if(ribbon>.5)albedo=mix(albedo,vec3(.108,.112,.115),.479);
        albedo*=1.+.31*lip+.42*ledge-.216*plinth;
        float sheen=.629+.46*blind-.391*falloff;
        albedo=mix(albedo,vec3(.054,.073,.105)*sheen*light,glass);
        polish=.521*glass;rough=mix(.664,.218,glass);
        sunExposure*=1.-.641*glass;
        ao*=.93-.219*falloff-.113*bay+.064*lip;
    }else if(kind==16){
        emit=albedo*key*(.873+.191*fleck.r);
        albedo*=.48;polish=.165;rough=.26;
    }else if(kind==17||kind==18){
        vec2 poster=vec2(mod(key,3.),floor(key/3.));
        vec2 uv=vec2(st.x,1.-st.y);
        if(kind==18)uv=(poster+mix(vec2(.016),vec2(.984),uv))/vec2(3.,2.);
        vec3 goods=texture(detail,vec3(uv,kind==18?1.:0.)).rgb;
        albedo=goods;
        emit=goods*(kind==17?1.843:.547)*ao;
        polish=.387;rough=.148;
    }else if(kind==20){
        float grille=lineWear(plane.y*17.,.284);
        albedo*=.337+.543*grille+.162*aged.g;
        polish=.193;
    }else if(kind==21){
        // Light heads share the imported controllers, also from behind.
        float time=mod(seconds,24.);
        bool lit=key<.5?time<7.77||time>=18.12:key<1.5?time>=16.21&&time<18.12:
                 key<2.5?time>=7.77&&time<16.21:key<3.5?time>=6.13&&time<19.12:time<6.13||time>=19.12;
        float core=1.-smoothstep(.02,.483,length(st-.5));
        emit=albedo*(lit?6.531:.024)*(.173+.827*core);
        albedo*=.169;
    }else if(kind==29){
        // Polished running surface, with a darker web and a soft sky lobe.
        float crown=smoothstep(.47,.992,axis.y);
        albedo*=mix(.236,.913,crown)*(.858+.256*fleck.r);
        rough=.153+.161*(1.-crown)+.086*aged.b;
        polish=.426+.461*crown;
    }else if(kind==30||kind==31){
        vec2 q=world.xz;
        vec3 thatch=texture(grain,q*vec2(1.237,1.714)).rgb;
        vec3 tuft=texture(grain,q*.087).rgb;
        float mixGreen=smoothstep(.284,.671,.649*tuft.y+.351*aged.r);
        albedo*=mix(vec3(.671,.817,.602),vec3(.981,1.058,.91),mixGreen);
        albedo*=.317+.727*fleck.g+.631*thatch.g;
        albedo*=1.-.189*moisture;
        n=normalize(vec3((thatch.r-.5)*.63,.933,(thatch.b-.5)*.67));
        if(kind==31){
            albedo*=vec3(1.267,1.32,1.09)*(.467+1.143*st.y);
            n=normalize(n+vec3(st.x-.5,.0,st.y-.456));
        }
        rough=.854;polish=.016;
    }else if(kind==32){
        vec2 q=vec2(.894934*world.x-.446198*(world.z+55.6),
                   -.446198*world.x-.894934*(world.z+55.6));
        vec2 grid=q/vec2(.481,.276);grid.x+=.5*mod(floor(grid.y),2.);
        float seam=mortar(grid,vec2(.017,.023));
        float variant=mix(hash21(floor(grid)),.5,smoothstep(.43,.85,length(fwidth(grid))));
        albedo*=.523+.213*variant+.268*fleck.r-.361*seam-.154*wave;
        n=tiltNormal(n,vec3(.066*seam,.0,.087*seam));
        rough=.561-.057*wave;polish=.083+.086*wave;
    }else if(kind==28){
        vec3 timber;float finishR;
        masonry(6,plane/vec2(1.174,.646),axis,.835,n,timber,finishR);
        float fade=.123+.424*exp(-7.88*square(st.y-.481));
        albedo*=.437+6.91*timber;
        emit=albedo*vec3(.793,.488,.214)*fade;
        polish=.134;rough=.396;
    }else if(kind==27){
        int mat=int(st.x+.5);
        vec3 source=texelFetch(surfaces,ivec2(0,mat),0).rgb;
        if(mat==80||mat==431){
            albedo=source*(.86+.49*fleck.g);
            albedo*=1.-.18*lineWear(world.y*13.8,.091);
            rough=.417;
        }else if((mat>=119&&mat<=126)||mat==223||mat==241){
            albedo=source*(.935+.226*fleck.g);
            polish=.19;rough=.347;
        }else{
            float c=.147+.782*lum(source);
            vec3 rose=mix(finish.rgb,vec3(1.,.461,.717),step(finish.g,finish.r)*.59);
            albedo=mix(source,rose*c,step(finish.g,finish.r)*.855);
            emit=albedo*(.206+.17*st.y);
        }
        ao=.48+.552*st.y;
    }else if(kind==25){
        // A real branch and leaf mesh from the avenue. The instanced
        // trees share its pigments but receive light from the new street.
        int mat=int(st.x+.5);
        vec3 source=texelFetch(surfaces,ivec2(0,mat),0).rgb;
        float skylight=smoothstep(.21,.493,relative.y);
        float thin=abs(dot(SUN,n));
        if(mat==431){
            albedo=source*(.45+.76*fleck.g+.337*streak);
            albedo*=.717+.231*st.y;
            rough=.712;
        }else{
            albedo*=source*(.691+.47*fleck.g);
            ao=.34+.43*st.y+.41*skylight;
            albedo*=1.052+.725*thin;
            emit+=source*vec3(.067,.059,.023)*thin*(.33+skylight);
            polish=.084+.116*wave;rough=.34;
        }
    }else if(kind==26){
        float radius=length((st-.5)*span.xz);
        float ring=lineWear(radius*13.,.142);
        float ribs=mortar(plane*vec2(13.,8.),vec2(.084,.143));
        albedo*=.248+.556*max(ring,ribs)+.211*fleck.b;
        polish=.385;rough=.328;
    }else if(kind==24){
        vec3 tuft=texture(grain,world.xy*.235+world.z*.176).rgb;
        float cut=.34+.22*(1.-abs(dot(eye,n)));
        if(tuft.g<cut)discard;
        albedo*=.47+.77*tuft.b;
        n=normalize(n+vec3(tuft.r-.5,.4,tuft.g-.5));
        sunExposure*=.724;
    }
    float up=.5+.5*n.y;
    vec3 shade=vec3(.068,.084,.123)+vec3(.209,.253,.339)*up*up;
    float streetLamp=exp(-.574*abs(world.y-3.1));
    float angle=max(0.,dot(n,normalize(vec3(-.238,.32,.584))));
    shade*=.672+.42*high;
    shade+=vec3(.049,.038,.035)*angle+vec3(.101,.053,.024)*streetLamp;
    shade*=.772+.228*ao;
    // Warm under-canopy spill on the opposite side of Sakuragawa.
    if(world.z>0.&&abs(world.x)<8.2&&world.y<4.417){
        float side=abs(abs(world.x)-5.56);
        float under=1.-smoothstep(2.25,4.417,world.y);
        float fade=smoothstep(.0,2.,world.z)*(1.-smoothstep(41.,67.,world.z));
        float pools=.39+.57*square(sin(world.z*.733+.64));
        vec3 spill=mix(vec3(.275,.19,.127),vec3(.219,.244,.255),smoothstep(22.,25.,world.z));
        shade+=spill*under*fade*pools*exp(-side*1.416);
        if(kind==27)shade+=vec3(.543,.474,.387)*(.32+up);
    }
    if(world.y<7.38&&world.x< -10.2&&world.x> -49.&&world.z< -40.&&world.z> -68.){
        vec2 p=vec2(.894934*world.x-.446198*(world.z+55.6),
                    -.446198*world.x-.894934*(world.z+55.6));
        vec2 uv=(p+vec2(46.,-3.))/vec2(40.,20.);
        vec3 light=texture(parkMap,uv).rgb;
        float close=1.-smoothstep(.141,.521,world.y);
        float ground=1.-smoothstep(.19,4.1,world.y);
        float dapple=1.-.63*light.b*ground*(.597+fleck.b);
        ao*=dapple*(1.-.863*close*light.r);
        float flood=light.g*(.397+.603*up)*(1.-smoothstep(2.48,5.62,world.y));
        shade+=vec3(1.071,.587,.219)*flood;
        if(kind==25){
            shade+=vec3(.188,.214,.193)*(.71+up);
            albedo=mix(albedo,vec3(lum(albedo)),.137);
        }
        if(kind==27)shade+=vec3(.242,.264,.277);
    }
    if(world.y>5.57&&world.y<6.29&&trains.z+trains.w>.001){
        float shadow=0.;
        for(int i=0;i<8;i++){
            vec4 c=coachVelocity[i];
            vec2 delta=world.xz-c.xy;
            vec2 axis=c.zw*inversesqrt(max(1.,dot(c.zw,c.zw)));
            float along=clamp(dot(axis,delta),-8.14,8.14);
            shadow=max(shadow,1.-smoothstep(.947,2.212,length(delta-axis*along)));
        }
        ao*=1.-.817*shadow;
    }
    float cloud=1.-.906*moisture;
    float nl=max(0.,dot(SUN,n));
    vec3 sun=vec3(1.63,.829,.33)*sunExposure*nl*cloud;
    vec3 color=albedo*(weather(shade)+sun)*ao+emit;
    if(polish>.01){
        vec3 ray=reflect(-eye,n);
        float fres=.049+.68*pow5(1.-max(0.,dot(n,eye)));
        float v=.081+.79*smoothstep(-.04,.411,ray.y);
        vec3 image=environment(ray,1.+5.*rough)*v;
        image+=vec3(.242,.186,.151)*exp(-16.*abs(ray.y-.075));
        color+=weather(image)*polish*fres*(1.-.51*rough)*ao;
    }
    if(pass!=2)color=air(color,-eye,dist);
    pixel=vec4(color,gl_FragCoord.w);
}
