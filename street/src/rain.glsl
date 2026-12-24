in vec2 vUv;
in float vAlpha;
in vec3 vTint;
out vec4 pixel;
void main(){
    float k=smoothstep(0.,.25,vUv.y)*(1.-smoothstep(.22,1.,vUv.y));
    k*=1.-smoothstep(.0,.49,abs(vUv.x-.5));
    pixel=vec4(vTint,vAlpha*k);
}
