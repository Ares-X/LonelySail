import { PREC } from './sky.js';

const VS_BREATH = PREC + `
uniform mat4 uVP;
uniform vec3 uOrigin; uniform vec2 uCourse,uWind;
uniform float uAge,uFocal;
out float vAlpha,vPhase;
float hash(float k){return fract(sin(k*39.337+4.16)*3748.31);}
void main(){
  float id=float(gl_VertexID), phase=hash(id+.63), side=mod(id,2.)*2.-1.;
  float pair=floor(id*.5), birth=(pair+.42*hash(pair+.2))*1.62/72.;
  float t=clamp(uAge-birth,0.,3.9), pressure=1.-smoothstep(.62,1.64,birth);
  float rise=1.-exp(-1.75*t), roll=smoothstep(.18,1.55,t), spread=t*(.46+.17*t);
  vec2 crosswind=vec2(uCourse.y,-uCourse.x);
  // Paired nostrils feed a low, broad fan as the whale still travels through the sea.
  vec3 p=uOrigin;
  p.xz+=uCourse*(2.2*birth+.45*rise+side*(.065+.72*t)+(hash(id+8.)-.5)*spread);
  p.xz+=crosswind*((phase-.5)*spread*2.+side*(.10+.65*t));
  p.xz+=uWind*(.045*t+.095*t*t);
  p.y+=(2.35+1.95*pressure+.72*hash(id+3.))*rise+.23*t-.13*t*t;
  p.y+=.19*roll*sin(2.4*t+phase*6.28);
  vec4 clip=uVP*vec4(p,1.);
  gl_Position=clip;
  float diameter=.25+(.55+.61*phase)*t+(.31+.20*phase)*roll*t;
  gl_PointSize=clamp(diameter*uFocal/max(.3,clip.w),1.,90.);
  vAlpha=smoothstep(0.,.04,uAge-birth)*(1.-smoothstep(.60,3.25,t))
       *(.163+.066*phase)*(.61+.39*pressure);
  vPhase=phase*6.283+t*.77;
}`;
const FS_BREATH = PREC + `
in float vAlpha,vPhase; uniform vec3 uTint; out vec4 o;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float radial=dot(p,p);
  float curl=sin(5.2*p.y+vPhase+1.1*sin(5.*p.x-vPhase));
  float eddy=.76+.24*curl*sin(6.5*p.x+.7*vPhase);
  float a=vAlpha*exp(-2.1*radial)*eddy*(1.-smoothstep(.50,1.,radial));
  o=vec4(uTint*a,a);
}`;

export { FS_BREATH, VS_BREATH };
