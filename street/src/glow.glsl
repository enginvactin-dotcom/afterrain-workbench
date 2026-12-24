in vec2 vUv;
out vec4 pixel;
uniform sampler2D frame;
uniform vec2 pixelSize;
void main(){
    vec3 c=max(texture(frame,vUv).rgb,vec3(0.));
    float l=dot(c,vec3(.222,.696,.082));
    float k=mix(.071,1.,smoothstep(.25,1.6,l));
    pixel=vec4(k*c/(1.+l*.028),clamp((c.r-10.5)/26.,0.,1.));
}
