out vec4 pixel;
void main(){
    pixel=vec4(vec3(gl_FragCoord.z),1.);
}
