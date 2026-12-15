// Signed station lengths in metres. U is the axis of the Blender bridge,
// V is across the bridge. World (x,d,h) becomes (x,h,-d) in Three.js.
export const direction=Math.atan2(.446198,.894934);
export const C=Math.cos(direction),S=Math.sin(direction),midway=2.305;
export const stepLength=18.375, bogieOffset=6.7;
export const speed=[11.84,13.62],lead=5.6,departure=[18,16.1];
export const nose=35.41,half=9.15;
const tangent=35, radius=144, transition=8;
const arc=direction*radius+transition, end=tangent+arc;
const ds=.0625, N=Math.ceil(end/ds)+2;
const span=new Float64Array(N),bend=new Float64Array(N);
function integral(t){
  if(t<=0)return 0;
  if(t>=arc)return direction;
  if(t<transition)return t*t/(2*transition*radius);
  if(t>arc-transition)return direction-(arc-t)**2/(2*transition*radius);
  return (t-.5*transition)/radius;
}
// Clothoid run-in and run-out. Integrate the centreline once. Both tracks,
// their sleepers, sides of the deck and overhead wires use this same curve.
for(let n=1;n<N;n++){
  const t=integral((n-.5)*ds-tangent);
  span[n]=span[n-1]+ds*Math.cos(t);
  bend[n]=bend[n-1]+ds*Math.sin(t);
}
export function station(s,v=midway,out={}){
  const a=Math.abs(s),dir=s<0?-1:1;
  const t=integral(a-tangent),o=v-midway;
  const f=Math.min(a/ds,N-1.00000001),n=Math.floor(f),k=f-n;
  const extra=Math.max(0,a-(N-1)*ds);
  const ct=Math.cos(t),st=Math.sin(t);
  out.u=dir*(span[n]+k*(span[n+1]-span[n])+extra*ct)+o*st;
  out.v=midway-dir*(bend[n]+k*(bend[n+1]-bend[n])+extra*st)+o*ct;
  out.x=C*out.u-S*out.v;
  out.d=55.6+S*out.u+C*out.v;
  out.angle=direction-t;
  return out;
}
// The inside and outside wheelsets travel different lengths. Invert the
// offset curve's arclength before placing the wheelsets at their true gauges.
export function centreDistance(m,lane){
  let s=m;
  for(let n=0;n<4;n++)s=m-(lane-midway)*integral(Math.abs(s)-tangent);
  return s;
}
export function lanePoint(m,lane,out={}){
  return station(centreDistance(m,lane),lane,out);
}
export const railTime=(j,age)=>nose-speed[j]*age;
export function carriage(j,car,front,out){
  const sign=j?-1:1,lane=j*4.61;
  const s=front+half+car*stepLength;
  const a=lanePoint(sign*(s-bogieOffset),lane,out.a);
  const b=lanePoint(sign*(s+bogieOffset),lane,out.b);
  out.x=.5*(a.x+b.x);out.d=.5*(a.d+b.d);
  out.angle=Math.atan2(b.d-a.d,b.x-a.x);
  return out;
}
