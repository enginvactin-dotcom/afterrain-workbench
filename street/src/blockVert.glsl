in vec4 tint;
in vec2 effect;
flat out vec4 finish;
flat out vec2 recipe;
flat out vec3 span;
centroid out vec3 world,blockNormal,relative,localEye;
centroid out vec2 st;
void main(){
    mat3 transform=mat3(instanceMatrix);
    span=vec3(length(transform[0]),length(transform[1]),length(transform[2]));
    mat3 orient=mat3(transform[0]/span.x,transform[1]/span.y,transform[2]/span.z);
    vec3 local=position;
    // Broader, lower park crowns. Remap the whole woody structure along
    // with the leaves so every branch remains attached to the trunk.
    if(tint.w==25.&&effect.x<0.){
        float h=clamp(local.y+.5,0.,1.);
        float age=.734+.206*sin(effect.x*3.357);
        local.y-=h*(1.-h)*age;
        local.xz+=h*h*vec2(.073*sin(effect.x),.079*cos(effect.x*1.64));
    }
    vec4 p=instanceMatrix*vec4(local,1.);
    world=p.xyz;
    blockNormal=orient*normal;
    relative=position;
    localEye=transpose(orient)*(cameraPosition-world);
    st=uv;finish=tint;recipe=effect;
    gl_Position=projectionMatrix*viewMatrix*p;
}
