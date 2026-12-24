in vec2 vUv;
uniform mat4 screenToWorld;
uniform sampler2D cloud;
uniform vec2 cloudShift;
out vec4 pixel;

// Coordinates on a shallow, curved stratum over the district, in kilometres.
// The positive root is continuous through every compass direction. Neither
// a cube edge nor a finite UV rectangle intersects the camera frustum.
vec2 stratum(vec3 d,float altitude){
    float height=altitude-cameraPosition.y*.001;
    float b=390.*max(-.012,d.y);
    float k=height*(780.+height);
    return cameraPosition.xz*.001+d.xz*(k/(b+sqrt(b*b+k)));
}
vec3 airlight(vec3 d,float sunward){
    float el=max(0.,d.y);
    float facing=pow(max(sunward,0.),3.);
    float horizon=exp(-4.4*el);
    vec3 base=mix(vec3(.071,.146,.297),vec3(.443,.292,.288),horizon);
    base+=vec3(.629,.205,.075)*exp(-square((el-.071)/.115));
    base+=vec3(.158,.029,.058)*exp(-square((el-.177)/.112));
    base+=vec3(1.431,.421,.066)*exp(-square((el-.087)/.11))*facing;
    base+=vec3(.128,.121,.149)*exp(-square((el-.243)/.136))*facing;
    return base;
}
void main(){
    vec4 world=screenToWorld*vec4(vUv*2.-1.,.5,1.);
    vec3 ray=normalize(world.xyz/world.w-cameraPosition);
    float theta=distance(ray,SUN);
    float facing=dot(ray,SUN);
    float warm=smoothstep(.44,.986,facing);
    float h=max(0.,ray.y);
    float lower=smoothstep(.003,.139,h);
    vec3 sky=airlight(ray,facing);
    // The low layer can drift while rain falls. The three texture channels
    // contain periodic scalar noise only, and are sampled in world space.
    vec2 broad=stratum(ray,1.81)*.061+cloudShift;
    vec2 high=stratum(ray,5.35)*.019+vec2(.211,.918);
    // At grazing incidence the cloud base can cover a dozen noise texels in
    // one output pixel. Integrate its narrow detail over the ray footprint.
    vec2 film=vec2(length(dFdx(broad)),length(dFdy(broad)))*float(textureSize(cloud,0).x);
    float narrow=smoothstep(.36,3.28,max(film.x,film.y));
    float filterWidth=.145+1.117*narrow;
    vec3 cum=texture(cloud,broad,filterWidth).rgb;
    vec3 eros=texture(cloud,broad*2.72+vec2(.635,.164),filterWidth).rgb;
    vec3 cir=texture(cloud,high,filterWidth*.615).rgb;
    vec3 pinch=texture(cloud,high*4.69+vec2(.731,.249)).rgb;
    float wisps=smoothstep(.216,.82,.79*cir.g+.28*cir.r+.12*(pinch.b-.5));
    vec3 whites=vec3(1.583,.821,.523)*(.288+.712*warm);
    whites*=1.-.62*smoothstep(.14,.51,h);
    whites+=vec3(.13,.177,.281);
    vec3 dusk=mix(sky,whites,.58*wisps*lower);
    float base=.77*cum.r+.24*cum.b+.17*(eros.b-.5)+.127*(eros.r-.5);
    float fine=texture(cloud,broad*8.19,filterWidth).b-.5;
    float density=base+.062*fine+.078*(cir.g-.5);
    float mass=smoothstep(.445,.694,density);
    float area=smoothstep(.393-.035*narrow,.553+.035*narrow,density)*lower*(1.-.163*narrow);
    vec2 stepSun=SUN.xz*.0067;
    vec3 a=texture(cloud,broad+stepSun,filterWidth).rgb;
    vec3 b=texture(cloud,broad+3.8*stepSun,filterWidth).rgb;
    float optical=.77*a.r+.24*a.b+.14*(b.r-.5)+.10*(eros.g-.5);
    float edge=clamp(.54+(density-optical)*2.24,0.,1.);
    float silver=1.-smoothstep(.019,.174,abs(density-.475));
    float scattering=smoothstep(.14,.57,h);
    float light=.087+.493*edge+.279*silver;
    vec3 shade=mix(vec3(.139,.157,.204),vec3(.429,.263,.261),warm);
    shade=mix(shade,vec3(.115,.137,.204),scattering*.74);
    vec3 bright=mix(vec3(.51,.324,.314),vec3(1.394,.574,.267),warm);
    bright=mix(bright,vec3(.386,.295,.343),scattering);
    vec3 volume=shade+(bright*light+vec3(.14,.169,.212))*(1.016-.746*mass);
    volume+=vec3(.75,.342,.191)*silver*edge*warm;
    volume*=1.+.29*(eros.b-.5)+.214*fine;
    float breakLight=1.-smoothstep(.358,.61,eros.r+.117*fine);
    volume*=mix(1.,.32+.32*edge+(1.-mass)*.48,warm);
    volume+=vec3(.44,.142,.054)*warm*breakLight*silver;
    dusk=mix(dusk,volume,area*.94);
    float bank=warm*(1.-smoothstep(.262,.436,h));
    dusk*=mix(vec3(1.),vec3(.734,.575,.681),bank);
    dusk+=vec3(.039,.054,.154)*bank*smoothstep(.174,.24,h);
    float sunset=exp(-theta*17.8);
    dusk+=vec3(.276,.074,.025)*exp(-theta*7.);
    dusk+=vec3(2.39,.943,.245)*sunset*(1.-area*mass*.64);
    dusk+=vec3(5.71,2.41,.88)*exp(-theta*67.);
    dusk+=vec3(11.88,6.478,3.153)*exp(-theta*335.);
    if(moisture>.0001){
        vec2 p=stratum(ray,.61)*.088+vec2(-.000189,.000095)*seconds;
        float veil=texture(cloud,p).b*.61+texture(cloud,p*.39).r*.39;
        vec3 rainLight=mix(vec3(.076,.118,.176),vec3(.371,.351,.364),exp(-h*5.));
        dusk=mix(dusk,dusk*(.49-.261*veil)+rainLight*(.53+.58*veil),.913*moisture);
    }
    float belt=(1.-smoothstep(.003,.067,h))*(1.-smoothstep(.29,.95,facing));
    dusk=mix(dusk,mix(vec3(.178,.208,.28),vec3(.163,.186,.237),moisture),.883*belt);
    float width=max(.00039,.57*fwidth(theta));
    float disk=1.-smoothstep(.007-width,.007+width,theta);
    dusk+=disk*vec3(125.,93.,46.)*mix(1.,.084,moisture);
    if(pass==1) dusk=min(dusk,vec3(33.,25.,14.));
    if(pass==2)dusk=mix(vec3(.023,.028,.036),dusk,smoothstep(-.025,.034,ray.y));
    pixel=vec4(dusk,0.);
}
