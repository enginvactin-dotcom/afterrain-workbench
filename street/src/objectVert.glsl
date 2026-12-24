in vec4 direction;
in vec4 irradiance;
in vec2 label;
#ifdef INSTANCED
in float actorIndex;
#endif
uniform highp sampler2D rig, surfaces;
centroid out vec3 vWorld,vNormal,vLocal;
centroid out vec2 vUv;
centroid out vec4 vLight;
centroid out float vSun;
flat out int vId;
#if defined(TRAIN) || defined(ROAD_CAR)
flat out vec2 vHeading;
#endif
flat out vec4 base, metal, lamp;
flat out float tileSize;
void main(){
    vec3 p=position,n=direction.xyz;
    #ifdef RIGGED
    #ifdef INSTANCED
    int a=int(actorIndex+.5);
    #else
    int a=int(label.y+.5);
    #endif
    mat4 h=mat4(texelFetch(rig,ivec2(0,a),0),texelFetch(rig,ivec2(1,a),0),
                texelFetch(rig,ivec2(2,a),0),texelFetch(rig,ivec2(3,a),0));
    p=(h*vec4(p,1.)).xyz;
    n=mat3(h)*n;
    #if defined(TRAIN) || defined(ROAD_CAR)
    vHeading=normalize(h[0].xz);
    #endif
    #endif
    vId=int(label.x+.5);
    base=texelFetch(surfaces,ivec2(0,vId),0);
    lamp=texelFetch(surfaces,ivec2(1,vId),0);
    metal=texelFetch(surfaces,ivec2(2,vId),0);
    vec2 tile=texelFetch(surfaces,ivec2(3,vId),0).xy;
    tileSize=tile.x;
    #ifdef ROAD_CAR
    vId=int(tile.y+.5); // physical filament type, independent of the dimmer
    #endif
    vLocal=position;
    vWorld=p;vNormal=n;vUv=uv;
    vLight=irradiance;vSun=direction.w;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    #ifdef PAINT
    gl_Position.z-=.0000012*gl_Position.w;
    #endif
}
