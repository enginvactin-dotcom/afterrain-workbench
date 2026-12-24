uniform sampler2DArray wall,relief;
// Metric projections use the major face. A texture's green channel is a GL
// tangent-space Y; image row 0 is stored at v=0 in this renderer.
vec2 wallUV(vec3 p,vec3 an){
    return an.y>.68?p.xz:vec2(an.z>an.x?p.x:-p.z,-p.y);
}
vec3 surfaceSlope(vec3 axis,vec2 gradient){
    return axis.y>.68?vec3(gradient.x,0.,-gradient.y):
           axis.z>axis.x?vec3(gradient,0.):vec3(0.,gradient.y,-gradient.x);
}
vec3 tiltNormal(vec3 n,vec3 delta){
    return normalize(n+delta-n*dot(n,delta));
}
float lineWear(float x,float radius){
    float d=abs(fract(x+.5)-.5);
    float aa=clamp(fwidth(x)*.58,.001,.48);
    return (1.-smoothstep(radius-aa,radius+aa,d))*(1.-smoothstep(.11,.63,aa));
}
float mortar(vec2 p,vec2 radius){
    return max(lineWear(p.x,radius.x),lineWear(p.y,radius.y));
}
// Small broken convex beads on glass and varnish. Their centres stay in
// object space even through a turn. The micro lobe vanishes below a pixel.
vec3 beads(vec2 p,float wet){
    vec2 cell=p*vec2(30.,26.),id=floor(cell);
    float aa=max(fwidth(cell).x,fwidth(cell).y);
    float cover=1.-smoothstep(.168,.624,aa);
    vec2 seed=vec2(hash21(id+8.31),hash21(id.yx-.921));
    vec2 dist=fract(cell)-.5-(seed-.5)*.673;
    dist.y*=.93-.34*seed.y;
    float radius=.025+.102*seed.y;
    float edge=1.-smoothstep(radius-.02,radius+.013+aa*.21,length(dist));
    float drop=edge*cover*smoothstep(.636-.42*wet,.902-.36*wet,seed.x);
    return vec3(dist*vec2(1.,-1.)/max(.045,radius),1.)*drop;
}
// Weathered concrete, folded shutter, moss, panels, aged enamel, brick,
// timber, treadplate and asphalt all use paired colour and relief maps.
void masonry(int layer,vec2 uv,vec3 axis,float strength,inout vec3 n,
             out vec3 pigment,out float finish){
    vec3 tile=vec3(uv,float(layer));
    pigment=texture(wall,tile).rgb;
    vec3 rm=texture(relief,tile).rgb;
    finish=rm.z;
    vec2 grad=rm.xy*2.-1.;
    vec2 footprint=fwidth(uv);
    float fall=1.-smoothstep(.041,.23,max(footprint.x,footprint.y));
    n=tiltNormal(n,surfaceSlope(axis,grad)*(strength*fall));
}
