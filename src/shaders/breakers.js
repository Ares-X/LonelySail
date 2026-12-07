import { NW, PREC, SURGE_WAVE } from './sky.js';
import { OCEAN_UNI } from './ocean.js';
import { BREAKER_LIMIT } from '../world/breaker-events.js';

const BREAKER_GEOMETRY = OCEAN_UNI + `
uniform mat4 uVP;
uniform vec2 uOceanCenter;
uniform float uAngularPitch;
uniform float uCrestSpeed;
uniform vec4 uCrest[${BREAKER_LIMIT}]; // material centre, half span, age
uniform vec4 uMotion[${BREAKER_LIMIT}]; // crest axis, strength, section seed

// Match the base mesh's wave selection and horizontal compression at the
// attachment. The small submerged foot also covers interpolation between
// ocean-grid vertices; the wave field and buoyancy remain single-valued.
vec3 breakerRoot(vec2 q,float age,float spacing) {
  vec3 p=vec3(q.x,0.,q.y);
  float swellLength=uW2[0].w;
  p.y+=shoreSwell(q,age,smoothstep(2.5*spacing,5.*spacing,swellLength),
    smoothstep(5.*spacing,10.*spacing,swellLength)).z;
  vec2 packet=vec2(0.);
  for(int i=0;i<${NW};i++){
    vec4 w=uW[i], b=uW2[i];
    if(i==${SURGE_WAVE} && w.w==0.)break;
    if(b.w<=2.5*spacing)continue;
    float phase=w.z*dot(w.xy,q)+b.z+sqrt(9.81*w.z)*age, s=sin(phase), c=cos(phase);
    float a=w.w*smoothstep(2.5*spacing,5.*spacing,b.w);
    float harmonic=smoothstep(5.*spacing,10.*spacing,b.w);
    if(inWindSet(i))packet+=a*harmonic*vec2(s,c);
    p.xz+=b.x*a*c*w.xy;
    p.y+=a*waveProfile(s,c,b.y*harmonic).x;
  }
  p.y+=boundSet(packet)+passageSwell(p.xz,age).x;
  return p;
}
vec2 crestSection(vec4 crest,vec4 motion,float s) {
  vec2 axis=motion.xy, tangent=vec2(axis.y,-axis.x);
  float meander=.58*sin(6.2831853*(s+motion.w))*sin(3.14159265*s);
  return crest.xy+tangent*((2.*s-1.)*crest.z)+axis*meander;
}
float crestPeelTime(float s,float seed) {
  float peel=mix(s,1.-s,step(.69,seed));
  return .20+.89*peel+.11*sin(12.*s+seed*6.2832);
}
float crestTaper(float s) {
  return smoothstep(0.,.13,s)*smoothstep(0.,.13,1.-s);
}
`;

const VS_BREAKER_LIP = PREC + BREAKER_GEOMETRY + `
layout(location=0) in vec2 aPatch;
out vec3 vWorld;
out vec2 vPatch;
out vec4 vEvent;
void main(){
  vec4 crest=uCrest[gl_InstanceID], motion=uMotion[gl_InstanceID];
  vec2 axis=motion.xy;
  float s=aPatch.x, v=aPatch.y, seed=motion.w;
  // The falling sheet leaves a narrow band of whitewater at the landing
  // position. It slows from phase speed to water transport.
  float age=crest.w-crestPeelTime(s,seed);
  float foam=smoothstep(.84,1.13,age), sinceLanding=max(0.,age-.94);
  vec2 q=crestSection(crest,motion,s)
        +axis*(foam*(.75+1.30*v)-uCrestSpeed*sinceLanding+.59*sinceLanding);
  vec2 rel=q-uOceanCenter;
  float range=length(rel);
  // All tiers use the same near rings out to 240 m; only their azimuthal interval changes.
  float radial=mix(.4,(.034/1.034)*range,smoothstep(26.,27.,range));
  float spacing=max(radial,uAngularPitch*range);
  vec3 root=breakerRoot(q,0.,spacing);
  root.y-=dot(rel,rel)*7.848e-8;
  // One side of the front rises while the earlier sections are already
  // folding down. Each release travels across the same anchored ridge.
  float life=smoothstep(0.,.42,age)*(1.-smoothstep(1.05,1.56,age));
  float waterline=smoothstep(.17,1.29,root.y);
  float crestLift=motion.z*life*crestTaper(s)*waterline;
  float fold=smoothstep(.25,.93,age);
  float angle=v*mix(2.03,3.78,fold);
  float height=(.60+.57*seed)*crestLift;
  float forward=height*(.59*(1.-cos(angle))+.45*v)+.20*height*v*v*fold;
  float lift=height*(.96*sin(angle)+.74*v);
  // Keep a sliver of the sheet submerged even between coarse base vertices.
  float submerge=mix(.32,.64,smoothstep(34.,118.,range));
  root.xz+=axis*forward*(1.-foam);
  root.y+=mix(lift-submerge,.045,foam);
  vPatch=aPatch; vWorld=root;
  float wash=motion.z*foam*crestTaper(s)*(1.-smoothstep(1.18,1.53,age));
  vEvent=vec4(crestLift*(1.-foam),age,seed,wash);
  gl_Position=uVP*vec4(root,1.);
}`;

const FS_BREAKER_LIP = PREC + `
in vec3 vWorld;
in vec2 vPatch;
in vec4 vEvent;
uniform vec3 uCamPos,uWaterCol,uSSSCol,uSkyCol,uFogCol,uSunDir,uSunCol;
uniform float uFogDen;
out vec4 o;
float flake(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.1137,.0927));
  a+=dot(a,a.yzx+19.19);
  return fract((a.x+a.y)*a.z);
}
float fracture(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(flake(i),flake(i+vec2(1,0)),f.x),mix(flake(i+vec2(0,1)),flake(i+1.),f.x),f.y);
}
void main(){
  float s=vPatch.x, v=vPatch.y, age=vEvent.y, seed=vEvent.z;
  vec2 fibres=vec2(s*49.+seed*91.,v*4.-age*.82);
  float coarse=fracture(fibres*vec2(.27,1.5));
  float threads=fracture(fibres+vec2(coarse*5.,0.));
  float edge=v-(.88+.13*coarse);
  float shatter=smoothstep(.52,1.31,age);
  float gaps=smoothstep(.22,.56,threads+(.44-v)*.95-.15*shatter);
  // The lower, thicker body transmits the colour of the sea. Tears form only in the thin rim.
  float skin=(1.-smoothstep(-.09,.045,edge))*mix(1.,gaps,smoothstep(.42,.88,v));
  float white=smoothstep(.45,.88,v+.19*threads)*smoothstep(.13,.64,age);
  float wash=vEvent.w*smoothstep(.30,.74,threads)
             *smoothstep(0.,.24,v)*smoothstep(0.,.36,1.-v);
  float body=smoothstep(.025,.42,vEvent.x);
  float alpha=body*skin*mix(.95,.65,smoothstep(.35,.85,v))+.49*wash;
  white=max(white,smoothstep(0.,.21,wash));
  vec3 normal=normalize(cross(dFdx(vWorld),dFdy(vWorld))+vec3(0.,1e-9,0.));
  if(alpha<.007)discard;
  vec3 view=normalize(uCamPos-vWorld);
  normal*=sign(dot(normal,view));
  float glancing=1.-clamp(dot(normal,view),0.,1.);
  float transmitted=pow(max(0.,dot(-normal,uSunDir))*.78+.15,2.);
  vec3 water=mix(uWaterCol*.86,uSSSCol*(.51+transmitted*.84),.36+.31*v);
  vec3 wet=mix(water,uSkyCol*.68,.15+.23*glancing*glancing);
  vec3 froth=uSkyCol*1.5+uFogCol*.50+uSunCol*(.12+.24*max(0.,dot(normal,uSunDir)));
  vec3 color=mix(wet,froth,white*(.35+.62*threads));
  color=mix(color,uFogCol,1.-exp(-length(uCamPos-vWorld)*uFogDen));
  o=vec4(color*alpha,alpha);
}`;

// A few fingers let go of the same local crest. The origin uses the phase
// at that finger's release, so spray does not travel at crest phase speed.
const VS_BREAKER_SPRAY = PREC + BREAKER_GEOMETRY + `
uniform float uFocal,uAspect,uDropStride;
uniform vec2 uWind;
flat out vec4 vSpray;
flat out vec4 vJet;
float dropletRandom(float a){return fract(sin(a*22.489+3.87)*17943.216);}
void main(){
  vec4 crest=uCrest[gl_InstanceID], motion=uMotion[gl_InstanceID];
  float id=float(gl_VertexID)*uDropStride, family=floor(id/4.);
  float seed=motion.w*227.+family*4.92+id*.193;
  float r=dropletRandom(seed), q=dropletRandom(seed+14.2);
  float s=clamp((family+.35+.32*r)/8.,.01,.99);
  float age=crest.w-crestPeelTime(s,motion.w)-(.48+.17*q);
  vSpray=vec4(0.);vJet=vec4(0.);gl_PointSize=1.;
  if(age<0. || age>1.14 || motion.z<.02){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec2 axis=motion.xy, tangent=vec2(axis.y,-axis.x);
  vec2 release=crestSection(crest,motion,s)-axis*(uCrestSpeed*age);
  // A fixed material footprint keeps the release height stable when the eye moves.
  vec3 source=breakerRoot(release,age,1.);
  float lift=motion.z*smoothstep(.17,1.29,source.y)*crestTaper(s);
  float fade=smoothstep(0.,.11,age)*(1.-smoothstep(.66,1.14,age));
  float opacity=lift*fade*(.18+.41*r);
  if(opacity<.008){gl_Position=vec4(2.,2.,2.,1.);return;}
  bool drop=mod(id,4.)<3.;
  vec2 velocity=axis*(1.9+2.9*r)+tangent*(q-.5)*2.2;
  float drag=drop?.11:.27;
  float pull=age-(1.-exp(-age*3.))/3.;
  vec2 travelled=velocity*age+uWind*drag*pull;
  vec2 xz=source.xz+axis*.93*lift+travelled;
  float up=.8+1.35*r, gravity=drop?8.5:3.2;
  float y=source.y+.74*lift+up*age-.5*gravity*age*age;
  gl_Position=uVP*vec4(xz.x,y,xz.y,1.);
  float diameter=drop?(.026+.057*q):(.27+.62*age)*(.7+.5*r);
  float pixel=uFocal*diameter/max(.2,gl_Position.w);
  gl_PointSize=clamp(pixel,drop?1.2:2.,drop?10.:40.);
  opacity*=smoothstep(3.,12.,gl_Position.w);
  if(drop)opacity*=min(1.,pixel*pixel/1.44);
  vec2 flow=velocity+uWind*drag*(1.-exp(-age*3.));
  vec4 dir=uVP*vec4(flow.x,up-gravity*age,flow.y,0.);
  vec2 projected=(dir.xy-gl_Position.xy*dir.w/max(.2,gl_Position.w))*vec2(uAspect,1.);
  vJet=vec4(normalize(projected+vec2(.0001)),r*31.,q);
  vSpray=vec4(opacity,age,q,drop?1.:0.);
}`;

export { FS_BREAKER_LIP, VS_BREAKER_LIP, VS_BREAKER_SPRAY };
