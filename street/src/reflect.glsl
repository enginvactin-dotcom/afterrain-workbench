// Opaque architecture and plants seen through the rough pavement lobe.
// Keep the actual silhouettes, light maps, lamp circuits and textures. A
// second glossy bounce smaller than the road filter is integrated here.
centroid in vec3 vWorld,vNormal;
centroid in vec2 vUv;
centroid in vec4 vLight;
centroid in float vSun;
flat in int vId;
flat in vec4 base,metal,lamp;
uniform sampler2DArray detail,leaf;
uniform sampler2D lettering;
out vec4 pixel;
void main(){
    if(vWorld.y<.005)discard;
    vec3 dir=cameraPosition-vWorld;
    float distanceEye=length(dir);
    vec3 eye=dir/max(distanceEye,.001);
    vec3 n=normalize(vNormal);
    if(dot(eye,n)<0.)n=-n;
    int tx=int(metal.w+.5);
    vec3 albedo=base.rgb,emit=lamp.rgb*lamp.w;
    float occlusion=sat(vLight.a);
    vec3 access=clamp(vLight.rgb,0.,1.);
    vec3 light=access*access/.28+vec3(.036,.03,.026)*(.29+.71*occlusion);
    float sun=sat(vSun)*(1.-.9*moisture);
    #ifdef LEAVES
    if(tx>=10){
        vec4 texel=texture(leaf,vec3(vUv,float(tx-10)));
        if(texel.a<.31)discard;
        albedo*=texel.rgb;
    }
    if((vId>=119&&vId<=126)||(vId>=413&&vId<=428)||tx>=10){
        light+=vec3(.051,.083,.052)*(.48+abs(dot(n,SUN)));
        sun*=.82;
    }
    #else
    if(tx>=1&&tx<=3){
        vec3 ink=texture(detail,vec3(vUv,float(tx-1))).rgb;
        albedo=ink;emit*=ink;
    }else if(tx>=20){
        int slot=tx-20;
        if(slot<48){
            vec2 uv=slot>=20?vec2(vUv.y,1.-vUv.x):vUv;
            vec2 tile=vec2(float(slot%4),float(slot/4));
            albedo=texture(lettering,(tile+mix(vec2(.012,.024),vec2(.988,.976),uv))/vec2(4.,16.)).rgb;
            emit=albedo*mix(vec3(.81,.714,.625),lamp.rgb,.51)*1.748;
        }else{
            vec2 tile=vec2(float((slot-48)%4),float((slot-48)/4));
            emit=texture(detail,vec3((tile+.973*vUv+.014)/vec2(4.,3.),2.)).rgb*(.572+1.177*lamp.rgb);
        }
    }
    if(vId==363&&abs(vWorld.x-6.35)<.148&&vWorld.z< -35.56&&vWorld.z> -41.48){
        float h=(2.215-vWorld.y)/1.636;
        emit*=vec3(.34,.291,.234)*(.426+.674*exp(-7.84*square(h-.307)));
        albedo*=.51;
    }
    if(vId==15||vId==16)emit*=.749;
    if(vId==2||(vId>=42&&vId<=44)||(vId>=131&&vId<=133))emit*=.658;
    float white=exp(-length((vWorld-vec3(-6.21,2.39,-35.16))*vec3(.549,.76,.863)));
    float amber=exp(-length((vWorld-vec3(6.33,2.21,-34.71))*vec3(.48,.56,.71)));
    emit+=white*vec3(.86,.914,.825)*(.177+albedo)*.49;
    emit+=amber*vec3(1.,.358,.089)*(.051+albedo)*.94;
    #endif
    vec3 fill=vec3(1.62338,.9696,.453)*sun*sat(dot(n,SUN));
    float edge=pow5(1.-sat(dot(eye,n)));
    vec3 bounce=(.037+edge*.213)*occlusion*vec3(.12,.142,.175);
    vec3 color=albedo*(1.-.743*metal.x)*(weather(light)+fill+.023)+bounce+emit;
    pixel=vec4(air(color,-eye,distanceEye),1.);
}
