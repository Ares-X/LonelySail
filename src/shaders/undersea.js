import { PREC } from './sky.js';
import { TRENCH } from './ocean.js';

/* ---------- The fault is traced directly from either side of the surface. ---------- */
const FS_UNDERSEA = PREC + TRENCH + `
in vec2 vUv;
uniform mat4 uInvVP,uVP; uniform vec3 uEye,uCamPos; uniform float uT,uDay,uElderWeather;
out vec4 o;
void main(){
  vec4 ray=uInvVP*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(ray.xyz/ray.w);
  float visibility,travel;
  o=vec4(trenchRadiance(uEye,d,uT,uDay,uElderWeather,visibility,travel),1.);
  vec4 clip=uVP*vec4(uCamPos+d*travel,1.);
  gl_FragDepth=clamp(.5+.5*clip.z/clip.w,0.,1.);
}`;
// Only the far faces of this world-space box launch rays. The box never
// contributes colour or depth. Both eyes (direct and reflected) trace the same field.
const VEIL_SPACE = `
uniform mat4 uVP;
uniform vec3 uAnchor,uLocalEye;
uniform vec2 uTurn;
uniform float uScale;
const vec3 veilMin=vec3(-1.75,-.22,-1.3),veilMax=vec3(1.75,1.48,1.3);
vec3 veilWorld(vec3 p){
  return uAnchor+uScale*vec3(uTurn.x*p.x+uTurn.y*p.z,p.y,uTurn.x*p.z-uTurn.y*p.x);
}
`;
const VS_VEIL = PREC + VEIL_SPACE + `
uniform float uBake;
out vec3 vBound;
void main(){
  // The sleeper samples its distance field with one triangle over the whole target.
  if(uBake>0.){vBound=vec3(0.); gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.); return;}
  const vec2 corners[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1));
  vec2 a=corners[gl_VertexID%6];
  int f=gl_VertexID/6; vec3 p;
  if(f==0) p=vec3(1,a); else if(f==1) p=vec3(-1,-a.x,a.y);
  else if(f==2) p=vec3(a.y,1,a.x); else if(f==3) p=vec3(a.y,-1,-a.x);
  else if(f==4) p=vec3(a,1); else p=vec3(-a.x,a.y,-1);
  vBound=mix(veilMin,veilMax,.5+.5*p);
  gl_Position=uVP*vec4(veilWorld(vBound),1.);
}`;
const VEIL_AIR = `
in vec3 vBound; out vec4 o;
uniform float uT,uWeather,uRain,uFlash,uFogDen,uPassFade,uFogReach;
uniform vec2 uDrift;
uniform vec3 uMist;
float veilHash(vec3 p){
  p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float veilNoise(vec3 p){
  vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  vec4 v=mix(vec4(veilHash(i),veilHash(i+vec3(0,1,0)),veilHash(i+vec3(0,0,1)),veilHash(i+vec3(0,1,1))),
             vec4(veilHash(i+vec3(1,0,0)),veilHash(i+vec3(1,1,0)),veilHash(i+vec3(1,0,1)),veilHash(i+1.)),f.x);
  return mix(mix(v.x,v.y,f.y),mix(v.z,v.w,f.y),f.z);
}
vec2 veilInterval(vec3 ro,vec3 dir,vec3 lo,vec3 hi){
  vec3 safeDir=mix(vec3(.00001),dir,greaterThan(abs(dir),vec3(.00001)));
  vec3 a=(lo-ro)/safeDir,b=(hi-ro)/safeDir;
  vec3 near=min(a,b),far=max(a,b);
  return vec2(max(0.,max(near.x,max(near.y,near.z))),min(far.x,min(far.y,far.z)));
}
float curtain(vec3 p){
  // Veils move across the anatomy in metres, including through the negative
  // spaces between the spars and tendrils. Rain shears the banks nearly vertical.
  vec3 q=p*mix(vec3(1.8,4.7,1.7),vec3(3.8,1.6,2.8),uRain);
  q.xz-=uDrift*uT*.047;
  q.x+=p.y*uRain*.87;
  return .70*veilNoise(q)+.30*veilNoise(2.19*q+vec3(5.,uT*.019,1.));
}
`;
const DAGON_MEDIUM = VEIL_AIR + `
// Backlit rain and spindrift fill the actual path from the observer to
// the skin. Through the crook that path continues to the far side of the reef.
vec2 napeMist(vec3 ro,vec3 rd,float start,float end){
  float stride=(end-start)/8., transmittance=1., litDrops=0.;
  for(int j=0;j<8;j++){
    vec3 p=ro+rd*(start+(float(j)+.5)*stride);
    float rim=1.-smoothstep(.72,1.,length(vec2(p.x/1.74,(p.z+.16)/.93)));
    vec2 uv=p.xz*vec2(3.4,2.6)-uDrift*uT*.062;
    float bank=veilNoise(vec3(uv.x+.53*p.y,1.34*p.y+uT*.018,uv.y));
    float sprayTop=.074+.109*bank+.030*sin(3.2*p.x-2.4*p.z+uT*.18);
    float height=(p.y-sprayTop)/(.073+.048*bank);
    float spray=exp(-height*height);
    float lane=p.x-.41*p.z+.29*p.y+.29*sin(2.7*p.z+uT*.11);
    float rain=veilNoise(vec3(4.9*lane-uT*.074,1.49*p.y,2.6*p.z+2.4*bank));
    float ceiling=1.-smoothstep(.30,1.06,p.y);
    // Diffuse skylight penetrates the trailing lobe of the squall. Its finite
    // depth puts the distant fin in front of the brightest part of the bank.
    vec3 back=(p-vec3(.32,.138,-.83))/vec3(.74,.235,.39);
    float window=exp(-dot(back,back))*smoothstep(-.024,.085,p.y);
    float extinction=rim*(spray*(.20+1.36*bank)+ceiling*(.053+1.17*smoothstep(.28,.74,rain)));
    float drop=1.-exp(-stride*(.48*extinction+2.18*window)*uRain*uWeather*uPassFade);
    litDrops+=transmittance*drop*window;
    transmittance*=1.-drop;
  }
  return vec2(1.-transmittance,litDrops);
}
void main(){
  vec3 ro=uLocalEye, dir=normalize(vBound-ro);
  vec2 span=veilInterval(ro,dir,vec3(-1.73,-.18,-1.02),vec3(1.73,1.18,.67));
  if(span.y<=span.x) discard;
  float t=span.x, d=.1;
  for(int j=0;j<62;j++){
    if(t>span.y) break;
    d=contactDistance(ro+dir*t,uT);
    if(d<.0018) break;
    t+=clamp(d*.77,.0017,.24);
  }
  bool hit=t<=span.y && d<.0018;
  vec2 spray=napeMist(ro,dir,span.x,hit?t:span.y);
  if(!hit && spray.x<.003) discard;
  vec3 at=ro+dir*(hit?t:span.y);
  float fog=curtain(at), low=1.-smoothstep(.015,.265,at.y);
  float dist=length(at-ro)*uScale;
  float aerial=exp(-max(0.,dist-65.)*uFogDen*.44);
  float weight=(.998-.024*fog)*(.996-.22*low)*mix(.89,1.,aerial)*uWeather*uPassFade;
  weight*=.986+.014*sin(uT*.16+.42*at.x);
  float form=hit?weight:0.;
  vec3 lit=uMist;
  if(hit){
    const float e=.003;
    vec2 h=vec2(e,-e);
    vec3 n=normalize(h.xyy*contactDistance(at+h.xyy,uT)+h.yyx*contactDistance(at+h.yyx,uT)
      +h.yxy*contactDistance(at+h.yxy,uT)+h.xxx*contactDistance(at+h.xxx,uT));
    float g=veilNoise(at*8.5), h2=veilNoise(at*25.+vec3(0.,0.,4.));
    float diffuse=max(dot(n,normalize(vec3(-.35,.79,-.4))),0.);
    float rim=pow(1.-abs(dot(n,-dir)),2.35)*smoothstep(.1,.82,n.y);
    float folds=.055*max(0.,sin((at.y+.112*at.x*at.x+.11*at.z)*71.+g*4.))*diffuse;
    lit=(uMist+vec3(.035,.044,.048))*(.059+.115*diffuse+folds+.026*h2)+(.055+.17*uFlash)*rim;
    float wetFace=.5+.5*dot(n,normalize(vec3(-.42,.52,.75)));
    float run=veilNoise(vec3(18.*at.x+2.7*g,4.*at.y,12.*at.z));
    lit+=(uMist+.075)*(.035+.089*wetFace)*smoothstep(.34,.71,run)*(.28+.72*diffuse);
    float fin=smoothstep(.47,.61,-at.z-.13*at.x);
    lit=mix(lit,uMist,.075+.09*fog+.13*low)*mix(1.,.74,fin);
  }
  vec3 airlight=uMist*vec3(.96,1.01,1.025)+vec3(.16,.18,.21)*uFlash;
  vec3 scattered=airlight*spray.x+(uMist*.77+vec3(.171,.182,.168))*spray.y;
  o=vec4(lit*form*(1.-spray.x)+scattered,form+(1.-form)*spray.x);
  vec4 clip=uVP*vec4(veilWorld(at),1.);
  // Ramp optical range continuously while the bank materialises, so the
  // subsequent depth-aware sea mist stops at the back when it is solid.
  float solidDepth=smoothstep(.72,.98,uWeather*uPassFade);
  gl_FragDepth=hit?mix(1.,clamp(.5+.5*clip.z/clip.w,0.,1.),solidDepth):1.;
}
`;
const SLEEPER_MEDIUM = VEIL_AIR + `
// Every solid part lies in this box. The raised wrist extends above the skull
// when the pinion straightens.
const vec3 coreMin=vec3(-1.49,-.075,-.80),coreMax=vec3(1.54,1.30,.88);
// Each frame samples the distance field on a lattice half a cell wider than the
// box: 72 slices of 128x64 cells, nine to a row. Alpha holds -.06 to .5.
uniform float uBake;
uniform sampler2D uField;
const vec3 fieldCells=vec3(128.,64.,72.),fieldMin=coreMin-.015,fieldSpan=coreMax-coreMin+.03;
float contactDistance(vec3 p,float t);
float fieldSample(vec3 p){
  vec3 cell=clamp((p-fieldMin)/fieldSpan*fieldCells-.5,vec3(0.),fieldCells-1.);
  float slice=floor(cell.z),next=min(slice+1.,fieldCells.z-1.);
  vec2 texel=cell.xy+.5,scale=1./(fieldCells.xy*vec2(9.,8.));
  float near=texture(uField,(vec2(mod(slice,9.),floor(slice/9.))*fieldCells.xy+texel)*scale).a;
  float far=texture(uField,(vec2(mod(next,9.),floor(next/9.))*fieldCells.xy+texel)*scale).a;
  return mix(near,far,cell.z-slice)*.56-.06;
}
// x = opacity; y = source radiance relative to uMist; z = extinction-weighted ray distance.
vec3 sleeperSpindrift(vec3 ro,vec3 rd,float start,float end,vec2 wind,float time,float nearReef) {
  vec2 span=veilInterval(ro,rd,vec3(-1.38,-.009,-1.02),vec3(1.46,.139,1.05));
  float a=max(start,span.x), b=min(end,span.y);
  if(b<=a) return vec3(0.);
  vec3 sum=vec3(0.);
  for(int j=0;j<6;j++) {
    float k=float(j), angle=1.0472*k+.23*sin(k*3.2+.4);
    vec2 radial=vec2(cos(angle),sin(angle)), tangent=vec2(-radial.y,radial.x);
    float swell=.5+.5*sin(time*.37+k*2.67);
    vec2 foot=vec2(.075,-.02)+radial*vec2(.85,.59)+wind*(.015+.044*swell);
    float height=.026+.023*swell+.008*sin(k*1.7);
    // A wind shear bends high spray inland without moving the place the swell breaks.
    vec2 o=ro.xz-foot-wind*(ro.y-height)*1.46, d=rd.xz-wind*rd.y*1.46;
    vec3 axes=vec3(.45+.09*sin(k*3.1),height+.013,.17+.048*swell);
    vec3 q=vec3(dot(o,tangent),ro.y-height,dot(o,radial))/axes;
    vec3 v=vec3(dot(d,tangent),rd.y,dot(d,radial))/axes;
    float vv=dot(v,v), t=-dot(q,v)/vv;
    vec3 nearest=q+t*v;
    float chord=1.-dot(nearest,nearest);
    if(chord<=0.) continue;
    float halfSpan=sqrt(chord/vv), lo=max(a,t-halfSpan), hi=min(b,t+halfSpan);
    if(hi<=lo) continue;
    float mid=.5*(lo+hi), len=hi-lo;
    vec3 p=ro+rd*mid, m=q+mid*v;
    // Integral of the parabolic extinction profile over the clipped chord.
    float depth=len*max(0.,1.-dot(m,m)-vv*len*len/12.);
    vec3 cell=vec3(dot(p.xz,tangent)*9.-time*.18, p.y*24.-time*.09,
                   dot(p.xz,radial)*12.-time*.13+k*6.);
    float curl=veilNoise(cell);
    float torn=veilNoise(cell*2.17+vec3(.85*curl,-1.6*curl,k));
    float spray=smoothstep(.19,.74,.66*curl+.34*torn);
    float crest=(1.-smoothstep(.07,.34,abs(m.y-.50+.32*m.x+.72*(curl-.5))))
               *smoothstep(.40,.76,torn);
    float dm=depth*(.18+.82*spray+.46*crest)*(.82+.35*swell);
    float silver=.71+.37*smoothstep(-.48,.74,m.y)+.40*crest;
    if(nearReef>.001){
      // When a swell breaks, the crest blows into a brief fan of drops. The
      // foot stays at the reef while the finest droplets outrun the foam.
      float burst=smoothstep(.28,.87,swell);
      vec2 plume=vec2(dot(p.xz-foot,tangent),p.y+.016*sin(14.*p.x-3.1*k));
      vec3 shred=vec3(plume.x*52.-time*.24,(plume.y-.51*plume.x)*86.-time*.37,
                     dot(p.xz-foot,radial)*36.+k);
      float wisps=veilNoise(shred+vec3(1.4*curl,1.8*torn,-1.6*curl));
      float droplets=veilNoise(2.4*shred+vec3(wisps*2.,k,2.4*torn));
      float sprayTip=smoothstep(.38,.79,.55*wisps+.45*droplets)
                    *smoothstep(-.4,.60,m.y+1.15*(curl-.5));
      // A breaker has a narrow jet at its foot, and a broader fan where
      // the wind tears it apart. The finest drops catch light high in the fan.
      float heightInFan=clamp(p.y/(2.*height+.013),0.,1.);
      float along=dot(p.xz-foot,tangent)-(.22+.18*curl)*p.y;
      float fanWidth=.042+.094*heightInFan;
      float spread=(along+.026*(wisps-.5))/fanWidth;
      float jet=exp(-2.2*spread*spread)*(1.-smoothstep(.62,.98,heightInFan+.20*(.5-wisps)));
      float grains=veilNoise(shred*4.7+vec3(3.1*droplets,-1.3*torn,k));
      float atomized=smoothstep(.43,.74,.48*droplets+.52*grains);
      dm+=nearReef*depth*burst*jet*(2.6+4.2*wisps);
      silver+=nearReef*burst*jet*(1.9+7.8*atomized)*(.51+.78*heightInFan);
      dm*=1.+nearReef*burst*.90*sprayTip;
      silver+=nearReef*burst*sprayTip*1.2*crest;
    }
    sum+=dm*vec3(1.,silver,mid);
  }
  if(sum.x<=.0001) return vec3(0.);
  return vec3(1.-exp(-2.1*sum.x),sum.yz/sum.x);
}

uniform vec3 uOverhead;
uniform vec4 uReefAir; // offset in reef units, then cos and sin of body yaw relative to the reef
vec2 reefAxes(vec2 v){
  return vec2(uReefAir.z*v.x+uReefAir.w*v.y,uReefAir.z*v.y-uReefAir.w*v.x);
}
float saltMist(vec3 p) {
  // Salt fog travels over the stationary reef while the body passes through.
  p.xz=reefAxes(p.xz)+uReefAir.xy;
  float shear=p.y-.32*p.x+.08*p.z-.052*sin(2.7*p.x+3.2*p.z);
  vec3 q=vec3(p.x*3.43+p.z*.61, shear*7.7, p.z*3.74);
  q.xz-=reefAxes(uDrift)*uT*.056; q.y-=uT*.027+.71*sin(p.z*2.57+.8*p.x);
  float roll=veilNoise(q*.52+vec3(4.6,-.81,2.49));
  q+=vec3(.94,1.69,-.71)*roll;
  float core=veilNoise(q);
  float skin=veilNoise(q*2.39+vec3(core*1.54,-roll*1.89,uT*.018));
  float fray=veilNoise(q*6.13+vec3(-skin*2.,core*1.7,roll));
  return .51*core+.31*skin+.18*fray;
}
// Wind shear turns the tops of the billows over their slower bases. The
// projected thickness, transmitted light and underside shade share one field.
vec2 sleeperRoll(vec3 p,float field,float time){
  float down=p.x+.13*p.z;
  vec3 flow=vec3(3.65*down-.033*time,4.1*p.z+.023*time,5.8*(p.y-.18*down)-.042*time);
  float eddy=veilNoise(flow+vec3(2.6,5.1,-2.3));
  float swing=.029*sin(3.4*down+.42*p.z-.042*time)+.22*(eddy-.5);
  float slope=p.y-.23*down+.11*down*down-swing-.21*(field-.50);
  float bow=.115*sin(3.1*down+.051*time)+.065*sin(7.7*down-.25*time);
  // Air follows the outer hanging arms, lifts around the near shoulder,
  // then loses height as it spills into the hollow on the far side.
  float lift=.082+.077*exp(-pow(abs((down+.58)/.22),2.))+.060*exp(-pow(abs((down+.11)/.23),2.));
  float shoulderLee=.084*exp(-pow(abs((down-.09)/.39),2.))-lift;
  vec2 upper=vec2((slope-.392+shoulderLee-.024*sin(3.*down+.04*time))/.106,
                  (p.z-.43-bow)/.32);
  vec2 lower=vec2((slope-.232+.025*cos(3.85*down))/.12,
                  (p.z-.64+.7*bow)/.37);
  // The shear tears the condensate into ribbons several metres thick. Its
  // transverse displacement is shared by the dense core and the sunlit lip.
  vec3 thread=vec3(12.*down+.61*p.z,29.*slope,9.2*p.z)
              +vec3(.86*eddy,1.9*field,-.8*eddy)-vec3(.104,.033,.070)*time;
  float fray=veilNoise(thread);
  float lint=veilNoise(thread*2.05+vec3(1.5*fray,-.84*eddy,1.42*field));
  float billow=.58*eddy+.31*fray+.11*lint;
  float top=max(0.,1.-dot(upper,upper)+1.64*(billow-.50));
  float low=max(0.,1.-dot(lower,lower)+1.05*(billow-.48));
  vec2 rayUp=upper+vec2(1.,-.18);
  vec2 rayLow=lower+vec2(.86,-.17);
  float shade=top*max(0.,1.-dot(rayUp,rayUp))+.65*low*max(0.,1.-dot(rayLow,rayLow));
  float diffuse=exp(-2.7*shade);
  float crown=smoothstep(-.26,1.1,upper.x+.44*(fray-.46));
  float rim=smoothstep(.13,.82,fray+.43*(lint-.49));
  float tuft=smoothstep(.22,.70,.57*field+.24*fray+.19*lint);
  float heel=exp(-pow(abs((p.z-.66+.13*p.x)/.44),2.))*(1.-smoothstep(.01,.31,p.y-.12*down+.115*(fray-.48)));
  // The forelimb shelters a strip of air from blown water
  // near the skin. Higher spray can still cross in front of the shoulder.
  vec3 foreLee=vec3((p.x-.045-.065*p.z)/.275,(p.y+.31*p.z-.685)/.24,(p.z-.57)/.52);
  float shelter=exp(-dot(foreLee,foreLee));
  float leeDepth=(down+.049)/.45;
  float hollow=exp(-leeDepth*leeDepth)*smoothstep(.25,.53,p.y+.13*max(0.,p.z-.22)+.24*(.52-field));
  float density=(3.5*top*top+3.8*low*low+3.3*heel)*(.078+1.23*tuft)*(1.-.94*hollow);
  // The low sun exposes the top of each roll while its undercut stays dark.
  float right=smoothstep(-.18,.74,down);
  float light=.20+.32*eddy+.21*tuft+(.29+.74*crown*rim+.21*right)*diffuse+.46*right;
  float western=exp(-pow(abs((down+.65)/.40),2.))*(1.-smoothstep(.29,.51,p.y));
  light+=.38*right*crown*diffuse*rim+.20*lint*diffuse*tuft+western*(.17+.52*rim)*(.25+.75*diffuse);
  // The high opening behind the scapula only illuminates air with a
  // clear path past the head. A broad source leaves a soft penumbra in
  // the descending spray; the tips of the lit eddies can cross it.
  vec3 shadowCoord=(p-vec3(-.34,.81,.12))/vec3(.31,.32,.42);
  vec3 skyRay=vec3(.35,.67,-.66)/vec3(.31,.32,.42);
  float toBrow=clamp(-dot(shadowCoord,skyRay)/dot(skyRay,skyRay),0.,.95);
  vec3 miss=shadowCoord+skyRay*toBrow;
  float penumbra=(1.-smoothstep(.57,1.58,dot(miss,miss)))*smoothstep(.03,.25,toBrow);
  light*=1.-.51*penumbra*(1.-.23*rim*crown);
  density*=(1.-.23*penumbra*(1.-tuft))*(1.-.50*shelter);
  light*=1.-.21*shelter;
  // At the seaward edge, spray crosses the opening below the pinion.
  // Light penetrates its blowing tops; the hollow beneath stays shaded.
  float access=smoothstep(-.27,.50,down+.17*(eddy-.5));
  float slit=exp(-4.8*(p.z-.45)*(p.z-.45));
  light+=access*slit*(.72+.28*tuft)*(.73+.36*diffuse);
  // A separate upwind break lets the low cloud tongue cross the outer arms.
  vec3 driftLip=vec3((down+.72)/.24,(p.z-.49)/.37,(p.y-.29-.22*(field-.5))/.18);
  float sunward=exp(-dot(driftLip,driftLip));
  light+=sunward*(.94+.53*tuft)*(.53+.47*diffuse);
  density+=sunward*tuft*(1.25+.80*rim);
  return vec2(density,light);
}

void main(){
  if(uBake>0.){
    vec2 tile=floor(gl_FragCoord.xy/fieldCells.xy);
    vec3 cell=vec3(gl_FragCoord.xy-tile*fieldCells.xy,tile.x+9.*tile.y+.5);
    o=vec4(0.,0.,0.,(contactDistance(fieldMin+cell/fieldCells*fieldSpan,uT)+.06)/.56);
    gl_FragDepth=0.;
    return;
  }
  vec3 ro=uLocalEye,dir=normalize(vBound-ro);
  vec2 air=veilInterval(ro,dir,veilMin,veilMax);
  if(air.y<=air.x) discard;
  vec2 core=veilInterval(ro,dir,coreMin,coreMax);
  float t=core.x;
  float footprint=clamp(t*.00039,.00083,.0025);
  bool hit=false;
  for(int i=0;i<96;i++){
    if(t>=core.y) break;
    vec3 at=ro+t*dir;
    // Between lattice samples the field can lie below their blend. Open air is
    // crossed on the samples; the field itself is evaluated only beside a surface.
    float sd=fieldSample(at)-.07;
    if(sd>.012){t+=min(sd*.84,.36);continue;}
    sd=contactDistance(at,uT);
    if(sd<footprint){hit=true;break;}
    t+=clamp(sd*.84,.002,.36);
  }
  // Integrate only the mist between the viewer and the first solid surface.
  float end=hit?t:air.y, stride=(end-air.x)/12.;
  float optical=0.,moment=0.,scatterLight=0.;
  float localBody=(1.-smoothstep(695.,900.,length(ro.xz)*uScale))*(1.-uFogReach);
  vec3 highMist=vec3(0.); // optical mass, incident light, first moment
  float bankThrough=1.,bankLight=0.,bankDepth=0.;
  for(int j=0;j<12;j++){
    float at=air.x+(float(j)+.5)*stride;
    vec3 p=ro+dir*at;
    float edge=1.-smoothstep(.58,1.,length(vec3(p.x/1.72,(p.y-.4)/1.07,p.z/1.28)));
    if(edge<.003) continue;
    float field=saltMist(p);
    float shear=p.y-.43*p.x+.09*p.z-.073*sin(3.8*p.z+2.2*p.x+uT*.030);
    float front=1.-smoothstep(.18,1.02,abs(p.z-.28+.09*sin(3.2*p.x)));
    float lift=shear-.25-.51*(field-.5);
    float shelf=exp(-lift*lift/.0083)*front;
    float wake=shear-.44+.062*sin(4.21*p.x-1.3*p.z)+.26*(field-.5);
    float trailing=exp(-wake*wake/.0038)*smoothstep(-.23,.48,p.x+.28*p.z);
    float fibres=veilNoise(vec3(7.3*p.x+.64*p.z-uT*.07,28.*shear+3.56*field,5.41*p.z));
    float torn=smoothstep(.25,.68,.63*field+.37*fibres);
    float crown=1.-smoothstep(.40,.89,p.y);
    float lower=1.-smoothstep(.02,.67,p.y+.26*(field-.51));
    float density=edge*(.017+.31*lower+(2.29*shelf+1.09*trailing)*crown)*torn;
    float dm=stride*density;
    float lee=exp(-((p.x-.04-.20*p.z)/.55)*((p.x-.04-.20*p.z)/.55)-((p.z+.17)/.66)*((p.z+.17)/.66));
    float lip=shelf*smoothstep(.36,.77,.66*field+.34*fibres);
    scatterLight+=dm*(.37+.64*fibres+.43*field-.32*lee+.94*lip);
    optical+=dm; moment+=dm*at;
    // The seawind lifts two rolls off the bank. Their cores travel along the
    // swell, while shallower wisps blow through the gaps on the near side.
    if(localBody>.001 && p.y<.85){
      vec2 roll=sleeperRoll(p,field,uT);
      float mass=stride*edge*localBody*roll.x;
      float through=exp(-mass);
      bankLight+=bankThrough*(1.-through)*roll.y;
      bankDepth+=bankThrough*(1.-through)*at;
      bankThrough*=through;
    }
    if(p.y>.54 && p.y<1.24){
      // Air crosses the brow at a different depth from the wisps that wrap the
      // back of the skull and the broken pinion. The rock clips each light path.
      float floatY=.039*sin(uT*.091+3.3*p.z)+.027*sin(4.8*p.x-uT*.073);
      float brow=p.y-.79-.19*p.x+.10*p.z-floatY;
      float crownLayer=p.y-.97-.14*p.x+.17*p.z-.081*sin(2.6*p.x+p.z)+floatY;
      float wingLayer=p.y-.67-.25*p.x+.095*p.z+.094*sin(3.1*p.x-2.6*p.z+uT*.032);
      float face=exp(-((p.x+.38)/.48)*((p.x+.38)/.48)-((p.z-.43)/.36)*((p.z-.43)/.36)
                     -((brow-.23*(field-.49))/.091)*((brow-.23*(field-.49))/.091));
      float crownHaze=exp(-((p.x+.06)/.62)*((p.x+.06)/.62)-((p.z-.16)/.48)*((p.z-.16)/.48)
                          -((crownLayer+.29*(field-.49))/.111)*((crownLayer+.29*(field-.49))/.111));
      float pinion=exp(-((p.x-.78)/.69)*((p.x-.78)/.69)-((p.z+.21)/.55)*((p.z+.21)/.55)
                       -((wingLayer-.31*(field-.49))/.108)*((wingLayer-.31*(field-.49))/.108));
      vec3 braid=vec3(8.1*p.x-uT*.084,19.*(p.y-.31*p.x+.083*p.z),6.7*p.z-uT*.053);
      float eddy=veilNoise(braid+vec3(field*1.8,-1.5*field,fibres*.9));
      float filigree=veilNoise(braid*2.41+vec3(2.*eddy,field,0.));
      float thread=smoothstep(.32,.68,.51*eddy+.31*field+.18*filigree);
      // The open lee beneath the brow stays in shadow. Behind the ear a
      // receding skein crosses the nape and scatters the cloud opening.
      float nearBrow=smoothstep(.17,.42,p.z)*(1.-smoothstep(-.21,-.04,p.x));
      float slip=p.y-.746-.12*p.x+.21*(p.z-.36)+.035*sin(3.*p.x-.039*uT);
      vec3 pocket=vec3((p.x+.055)/.177,(p.z-.39)/.32,
                       (slip-.20*(field-.5)-.035*(filigree-.5))/.097);
      float nape=exp(-dot(pocket,pocket));
      float amount=stride*edge*thread*(.97*face*(1.-.86*localBody*nearBrow)
         +1.61*crownHaze*(1.-.67*localBody*nearBrow)+1.53*pinion*(1.-.63*localBody*smoothstep(.64,.96,p.y)));
      // A window in front of the collar exposes the weighted shoulder and
      // cheeks; the higher skein still crosses behind the skull.
      float leeWindow=exp(-pow(abs((p.x+.08)/.32),2.))*smoothstep(.13,.35,p.z)
                         *(1.-smoothstep(.72,.89,p.y+.18*(field-.5)));
      amount*=1.-.69*localBody*leeWindow;
      float leeScud=stride*edge*localBody*nape*(.73+4.4*thread);
      highMist+=amount*vec3(1.,.69+.65*filigree+.39*eddy,at)
               +leeScud*vec3(1.,.30+.66*eddy+.39*filigree,at);
    }
  }
  float strength=uWeather*uPassFade*(1.-.68*uFogReach);
  float mist=(1.-exp(-optical*1.16))*strength*.77;
  float elevation=smoothstep(.015,.48,dir.y);
  vec3 vapour=mix(uMist*vec3(.51,.60,.61),uOverhead*vec3(.46,.57,.60),elevation*.89)+vec3(.17,.21,.25)*uFlash;
  float incident=scatterLight/max(.001,optical);
  vec3 airSource=vapour*mix(1.,incident,smoothstep(.001,.07,optical));
  vec3 rgb=airSource*mist; float alpha=mist;
  float depth=mist>.001?moment/max(optical,.00001):end;
  if(hit){
    vec3 p=ro+t*dir;
    float field=saltMist(p+vec3(.13,.08,.21));
    float sling=p.y-.29*p.x-.18*sin(p.z*3.7+p.x+uT*.027);
    float lift=(sling-.32-.37*(field-.5))/.15;
    float tongue=exp(-lift*lift);
    // The gaps climb and close slowly; dense spray hides the chest at sea level.
    float drift=.52+.28*sin(.088*uT+.67)+.20*sin(.157*uT-1.31);
    float band=p.y+.14*p.x+.16*(field-.52);
    float gap=smoothstep(.23,.74,.83*drift+.76*(.72-field));
    float above=smoothstep(-.08,.58,band);
    float clarify=clamp((.23+.77*gap)*(.14+.86*above)*(1.-.47*smoothstep(.49,.75,field))+.20*uFlash,0.,1.);
    float range=exp(-max(0.,t*uScale-260.)*uFogDen*mix(.22,.07,above));
    float opening=smoothstep(.44,.77,p.y+.11*p.x)*gap*(.72+.28*(1.-field));
    float transmission=exp(-optical*.83)*range*mix(clarify,1.,opening*.81)*(1.-.47*tongue);
    // The distant membrane and rear flank sit behind the near shoulder's cloud shadow.
    float behind=smoothstep(.05,.77,p.x)*(1.-smoothstep(-.10,.26,p.z));
    transmission*=1.-behind*(.42+.36*field)*(1.-.51*smoothstep(.65,1.05,p.y));
    float nearShoulder=smoothstep(-.12,.12,p.z)*(1.-smoothstep(.27,.52,abs(p.x-.13)));
    transmission=mix(transmission,max(transmission,.79*gap),nearShoulder*smoothstep(.32,.67,p.y)*.70);
    // Within the reef, a hit closes the ray. Extinction belongs to the air in
    // front of it; an unlit facet still occludes the sky behind the animal.
    float coverage=mix(strength*smoothstep(-.055,.21,band)*smoothstep(.025,.25,transmission),
                       uWeather*uPassFade,localBody);
    if(coverage>.002){
      // Estimate the signed-distance gradient only at the visible interface.
      vec2 h=vec2(.0024,-.0024);
      vec3 n=h.xyy*contactDistance(p+h.xyy,uT)+h.yyx*contactDistance(p+h.yyx,uT)
        +h.yxy*contactDistance(p+h.yxy,uT)+h.xxx*contactDistance(p+h.xxx,uT);
      float invGradient=clamp((4.*h.x*h.x)/max(length(n),.000001),.55,3.0);
      n=normalize(n+vec3(.000001));
      // Correct the interface before resolving relief. Changing the viewpoint
      // exposes the ridges at a different depth and under a different light.
      float incidence=max(.17,dot(n,-dir));
      coverage*=1.-uFogReach*(.10+.48*smoothstep(.32,1.12,p.x)+.18*(1.-smoothstep(.05,.65,incidence)));
      t+=clamp(contactDistance(p,uT)*invGradient/incidence,-.012,.028);
      vec3 base=ro+dir*t;
      float offset=firstMantleFold(base,dir,n,uT,invGradient,incidence);
      t+=offset;
      vec3 surface=ro+dir*t;
      float separation=contactDistance(surface,uT)*invGradient;
      p=surface-n*separation;
      float displacement;
      vec3 skin=sleeperSurface(p,n,-dir,uT,uFlash,displacement);
      // Correct the remaining subpixel residual inside this fold.
      float correction=mix(.0025,.012,smoothstep(.36,.62,incidence));
      t+=clamp((separation-displacement)/incidence,-correction,correction);
      float ambient=dot(uMist,vec3(.2126,.7152,.0722));
      skin*=clamp(ambient*2.65,.012,.74)+.77*uFlash;
      // The traced mist already ends at the skin. Composite its in-scattering
      // in front of the filled silhouette, including when the body is in shade.
      vec3 lit=mix(vapour*(.67+.18*field),skin,smoothstep(.035,.73,transmission));
      lit=mix(lit,uMist*vec3(.22,.24,.23)*(.89+.20*field),.66*uFogReach);
      if(localBody>.001){
        // The broad spray has already been integrated down to the first hit.
        // Probe the backlight from its optical centre; spray in the lee of the
        // brow, chest and arms receives less sky than a tongue blowing clear.
        if(optical>.012){
          vec3 fogPoint=ro+dir*(moment/optical);
          vec3 backlight=vec3(-.55,.64,-.54);
          float nearGap=contactDistance(fogPoint+.13*backlight,uT);
          float farGap=contactDistance(fogPoint+.36*backlight,uT);
          float exposure=smoothstep(-.055,.12,min(nearGap,farGap));
          rgb*=mix(1.,.42+.58*exposure,localBody);
        }
        lit=mix(lit,skin,localBody);
      }
      rgb+=(1.-mist)*coverage*lit; alpha+=(1.-mist)*coverage; depth=t;
    }
  }
  if(highMist.x>.0003){
    float cover=(1.-exp(-2.83*highMist.x))*strength*.76;
    vec3 scatter=mix(uMist*vec3(.55,.60,.60),uOverhead*vec3(.98,1.07,1.05),.18)
                *(highMist.y/highMist.x)+uFlash*vec3(.15,.19,.22);
    rgb=mix(rgb,scatter,cover);
    float combined=alpha*(1.-cover)+cover;
    depth=(depth*alpha*(1.-cover)+highMist.z/highMist.x*cover)/combined;
    alpha=combined;
  }
  float bankCover=(1.-bankThrough)*strength;
  if(bankCover>.001){
    vec3 source=mix(uMist*vec3(.67,.71,.71),uOverhead,.14)*(bankLight/(1.-bankThrough));
    // At the optically visible depth, wind combs the exposed cloud edge
    // into fine streamers. They advect with the cloud and cross the arms.
    vec3 cloudPoint=ro+dir*(bankDepth/(1.-bankThrough));
    float lift=cloudPoint.y-.43*cloudPoint.x+.07*cloudPoint.z;
    vec3 filament=vec3(49.*cloudPoint.x+9.8*cloudPoint.z,97.*lift,41.*cloudPoint.z)
                 -vec3(.23,-.045,.16)*uT;
    float curl=veilNoise(filament*.195);
    filament+=vec3(curl,3.9*curl-.71*sin(4.3*cloudPoint.x),-.7*curl);
    float fibre=veilNoise(filament);
    float droplets=veilNoise(filament*3.1+vec3(1.8*fibre,curl,1.6*fibre));
    float skin=smoothstep(.10,.53,bankCover)*(1.-smoothstep(.79,.99,bankCover));
    source*=1.+skin*(.45*(fibre-.5)+.24*(droplets-.5));
    rgb=mix(rgb,source+vec3(.12,.15,.16)*uFlash,bankCover);
    float combined=alpha*(1.-bankCover)+bankCover;
    depth=(depth*alpha*(1.-bankCover)+bankDepth*strength)/combined;
    alpha=combined;
  }
  vec3 spray=sleeperSpindrift(ro,dir,air.x,end,uDrift,uT,localBody);
  float sprayAlpha=spray.x*strength;
  if(sprayAlpha>.001){
    vec3 source=(uMist*vec3(.91,.96,1.04)+vec3(.13,.16,.19)*uFlash)*spray.y;
    rgb=mix(rgb,source,sprayAlpha);
    float combined=alpha*(1.-sprayAlpha)+sprayAlpha;
    depth=(depth*alpha*(1.-sprayAlpha)+spray.z*sprayAlpha)/combined;
    alpha=combined;
  }
  if(alpha<.002 || depth<=0.) discard;
  o=vec4(rgb,alpha);
  vec4 clip=uVP*vec4(veilWorld(ro+depth*dir),1.);
  gl_FragDepth=clamp(.5+.5*clip.z/clip.w,0.,1.);
}
`;
// The cheek looks ahead and out over the near side. CPU eye tracking and
// inverse skinning use the same joint, resting eye and unit sight axis.
const sleeperNeck=[-.075,.63,-.04], sleeperEye=[-.418,.651,.417], sleeperSight=[-.60,.80];
const FS_RLYEH = PREC + VEIL_SPACE + `
uniform vec2 uMantlePulse;
uniform vec4 uHeadJoint; // sin and (1 - cos) for pitch and yaw
uniform vec2 uWingFold;
uniform vec4 uArmStroke;   // proximal and distal contractions of the two leading arms
vec3 sleeperPose(vec3 p){
  // Inverse skinning keeps the silhouette, incised surface and reflection on
  // the same moving bones. The shoulder stays planted while the wrist unfolds.
  float wing=smoothstep(.10,.38,p.x)*(1.-smoothstep(-.22,-.08,p.z));
  float wrist=smoothstep(.72,1.06,p.y+.12*(p.x-.39));
  float web=smoothstep(.24,1.16,p.x);
  p.y-=wing*(.115*uWingFold.x*wrist+.080*uWingFold.y*web);
  p.x+=wing*(.116*uWingFold.x*wrist-.074*uWingFold.y*web);
  p.z-=wing*.129*uWingFold.y*(.35*wrist+.65*web);
  float pinion=smoothstep(.16,.46,p.x)*(1.-smoothstep(-.24,-.13,p.z));
  p.x-=max(0.,p.x-.24)*.22*pinion;
  p.y-=max(0.,p.y-.52)*.08*pinion;

  // The cranium turns around the collar. The cheek and the attached roots
  // follow together, and the weight falls away towards the grounded chest.
  const vec3 pivot=vec3(${sleeperNeck.join(',')});
  const vec2 sight=vec2(${sleeperSight.join(',')});
  vec3 neck=p-pivot;
  vec3 rest=neck;
  rest.xz+=vec2(-uHeadJoint.z*neck.z,uHeadJoint.z*neck.x)-uHeadJoint.w*neck.xz;
  float forward=dot(rest.xz,sight);
  rest.xz+=sight*(uHeadJoint.x*rest.y-uHeadJoint.y*forward);
  rest.y-=uHeadJoint.x*forward+uHeadJoint.y*rest.y+.025*uMantlePulse.x;
  float head=(1.-smoothstep(-.20,.18,pivot.x+rest.x))
    *smoothstep(.07,.52,p.y+.32*max(-p.x-.21,0.)) * smoothstep(-.33,-.08,p.z);
  p+=head*(rest-neck);
  // The buccal mantle fills first, then the tissue over the near scapula
  // gives. The unsupported tips trail the throat by part of a breath.
  float throat=1.-smoothstep(.12,1.,length((p-vec3(-.36,.54,.22))/vec3(.29,.31,.36)));
  float flank=1.-smoothstep(.18,1.,length((p-vec3(.09,.57,.10))/vec3(.44,.34,.37)));
  p.z-=.032*throat*uMantlePulse.x+.018*flank*uMantlePulse.y;
  p.y-=.009*throat*uMantlePulse.x+.006*flank*uMantlePulse.y;
  float loose=(1.-smoothstep(.12,.51,p.y))*(1.-smoothstep(-.36,-.20,p.x))*smoothstep(.06,.19,p.z);
  p.x-=.029*loose*(uMantlePulse.y-uMantlePulse.x);
  return p;
}
// The near eye, hanging arms and deltoid face +Z. +X runs toward the far pinion.
float slJoin(float a,float b,float k) {
  float h=max(k-abs(a-b),0.)/k;
  return min(a,b)-.25*k*h*h;
}
float slOval(vec3 p,vec3 r) {
  vec3 v=p/r;
  float k=length(v);
  return (k-1.)*max(k,.00002)/max(length(v/r),.0001);
}
float slBone(vec3 p,vec3 a,vec3 b,float ra,float rb) {
  vec3 v=b-a;
  float t=clamp(dot(p-a,v)/dot(v,v),0.,1.);
  return length(p-a-t*v)-mix(ra,rb,t);
}
vec3 slCurveOffset(vec3 p,vec3 a,vec3 b,vec3 c,vec3 e,out float t) {
  vec3 mid=(a+3.*(b+c)+e)*.125, l=mid-a, r=e-mid;
  float u=clamp(dot(p-a,l)/dot(l,l),0.,1.);
  float v=clamp(dot(p-mid,r)/dot(r,r),0.,1.);
  vec3 h=p-a-u*l, j=p-mid-v*r;
  t=dot(h,h)<dot(j,j)?u*.5:.5+v*.5;
  vec3 k1=3.*(b-a), k2=3.*(c-2.*b+a), k3=e-3.*c+3.*b-a;
  vec3 pos=a+t*(k1+t*(k2+t*k3)), vel=k1+t*(2.*k2+3.*t*k3);
  t=clamp(t-clamp(dot(pos-p,vel)/max(dot(vel,vel),.0004),-.22,.22),0.,1.);
  return p-(a+t*(k1+t*(k2+t*k3)));
}
float slCurve(vec3 p,vec3 a,vec3 b,vec3 c,vec3 e,float ra,float rb) {
  float t; vec3 v=slCurveOffset(p,a,b,c,e,t);
  return length(v)-mix(ra,rb,smoothstep(.04,1.,t));
}
// Both the distance query and the hit-point chart visit these same curves.
struct slArmSample { float distance; float arc; vec3 along; float ventral; vec3 radial; };
float slArmArc(vec3 u,vec3 v,vec3 w,float t) {
  // Integrate the cubic speed twice on [0,t] (two-point Gaussian quadrature).
  float a=t*.2113249,b=t*.7886751;
  return .5*t*(length(u+a*(v+a*w))+length(u+b*(v+b*w)));
}
float slFeeler(inout slArmSample best,vec3 p,vec3 a,vec3 b,vec3 c,vec3 e,
              float ra,float rb,float roll,float arcBase,bool chart) {
  vec3 u=3.*(b-a),dv=6.*(c-2.*b+a),ddv=3.*(e-3.*c+3.*b-a);
  float nextArc=chart ? arcBase+slArmArc(u,dv,ddv,1.) : 0.;
  vec3 lo=min(min(a,b),min(c,e)),hi=max(max(a,b),max(c,e));
  vec3 outside=max(lo-p,p-hi);
  if(max(max(outside.x,outside.y),outside.z)-1.6*max(ra,rb)>best.distance) return nextArc;
  float t;vec3 v=slCurveOffset(p,a,b,c,e,t);
  vec3 tangent=normalize(u+t*(dv+t*ddv));
  vec3 wide=normalize(cross(vec3(.05,0.,1.),tangent)),face=cross(tangent,wide);
  float turn=roll+.82*t+.66*t*t;
  float lateral=dot(v,wide)*cos(turn)+dot(v,face)*sin(turn);
  float deep=dot(v,face)*cos(turn)-dot(v,wide)*sin(turn);
  float contraction=sin(roll*1.7+6.2*t);
  float muscle=1.+4.*t*(1.-t)*(.10*contraction-.065);
  float r=mix(ra,rb,smoothstep(0.,1.,t))*muscle;
  float distal=(1.-smoothstep(.348,.470,p.y))*smoothstep(.24,.76,1.-rb/ra);
  float blade=distal*(4.*t*(1.-t));
  lateral*=1.-.13*blade;
  deep*=1.+.32*blade;
  r*=1.-.13*blade*(.55+.45*contraction);
  float axial=dot(v,tangent);
  // The outer lip is rounder than the compressed belly. A long cleft passes
  // diagonally between the primary muscular slips as the arm turns.
  float side=lateral/max(r,.001),belly=deep/max(r,.001);
  float fold=1.-smoothstep(.02,.53,abs(side+.20+.24*t));
  float press=smoothstep(-.24,.67,belly);
  float sd=length(vec3(lateral*.87,deep*(deep>0.?1.04:1.39),axial))-r+r*.21*fold*press;
  if(sd<best.distance){
    best.distance=sd;
    if(chart){
      best.arc=arcBase+slArmArc(u,dv,ddv,t);
      best.radial=v-tangent*axial;
      best.along=tangent;best.ventral=1.-smoothstep(-.63,.41,belly);
    }
  }
  return nextArc;
}
slArmSample slArms(vec3 p,bool chart,float limit) {
  slArmSample arm=slArmSample(limit,0.,vec3(0.,-1.,0.),0.,vec3(0.));
  float arc;
  // A contraction runs down each muscular shaft. Both cubics at a joint
  // share its displacement; a lagging tip can curl back while the root opens.
  vec3 foreJoint=vec3(.055,.014,.051)*uArmStroke.x;
  vec3 foreBend=vec3(.083,.069,.058)*uArmStroke.y;
  vec3 foreTip=foreBend+vec3(-.116,.077,-.038)*uArmStroke.x;
  arc=slFeeler(arm,p,vec3(-.436,.653,.350),vec3(-.409,.551,.426),
      vec3(-.429,.450,.468)+.66*foreJoint,vec3(-.429,.397,.451)+foreJoint,.037,.026,.36,0.,chart);
  arc=slFeeler(arm,p,vec3(-.429,.397,.451)+foreJoint,vec3(-.429,.302,.421)+1.34*foreJoint,
      vec3(-.394,.210,.427)+foreBend,vec3(-.458,.171,.358)+foreBend,.026,.012,1.84,arc,chart);
  slFeeler(arm,p,vec3(-.458,.171,.358)+foreBend,vec3(-.487,.153,.327)+foreBend,
      vec3(-.571,.163,.216)+foreTip,vec3(-.569,.123,.186)+foreTip,.012,.0011,3.32,arc,chart);

  vec3 cheekJoint=vec3(-.058,.024,.044)*uArmStroke.z;
  vec3 cheekBend=vec3(-.096,.072,.045)*uArmStroke.w;
  vec3 cheekTip=cheekBend+vec3(.046,.090,.057)*uArmStroke.z;
  arc=slFeeler(arm,p,vec3(-.494,.662,.307),vec3(-.483,.583,.353),
      vec3(-.527,.463,.426)+.64*cheekJoint,vec3(-.569,.424,.374)+cheekJoint,.04,.027,2.45,0.,chart);
  arc=slFeeler(arm,p,vec3(-.569,.424,.374)+cheekJoint,vec3(-.600,.395,.335)+1.36*cheekJoint,
      vec3(-.582,.313,.300)+cheekBend,vec3(-.636,.237,.246)+cheekBend,.027,.01,3.93,arc,chart);
  slFeeler(arm,p,vec3(-.636,.237,.246)+cheekBend,vec3(-.657,.208,.225)+cheekBend,
      vec3(-.705,.227,.182)+cheekTip,vec3(-.743,.167,.148)+cheekTip,.010,.0011,5.41,arc,chart);
  // Shorter cheek arm turned almost edge-on in front of the rear curtain.
  arc=slFeeler(arm,p,vec3(-.407,.656,.321),vec3(-.356,.574,.398),
      vec3(-.363,.519,.375),vec3(-.377,.434,.297),.029,.018,4.1,0.,chart);
  slFeeler(arm,p,vec3(-.377,.434,.297),vec3(-.387,.369,.237),
      vec3(-.424,.328,.197),vec3(-.395,.270,.145),.018,.0035,5.58,arc,chart);
  // The exposed outer filament falls in a hook, well behind the thick arm.
  arc=slFeeler(arm,p,vec3(-.520,.651,.246),vec3(-.530,.567,.242),
      vec3(-.639,.527,.278),vec3(-.680,.484,.288),.021,.012,2.8,0.,chart);
  arc=slFeeler(arm,p,vec3(-.680,.484,.288),vec3(-.700,.463,.293),
      vec3(-.711,.438,.285),vec3(-.717,.417,.274),.012,.0088,4.28,arc,chart);
  arc=slFeeler(arm,p,vec3(-.717,.417,.274),vec3(-.721,.401,.266),
      vec3(-.714,.396,.253),vec3(-.712,.386,.250),.0088,.0043,5.76,arc,chart);
  slFeeler(arm,p,vec3(-.712,.386,.250),vec3(-.711,.382,.249),
      vec3(-.710,.383,.248),vec3(-.708,.381,.241),.0043,.0008,7.24,arc,chart);
  // The rear skirt runs diagonally from the roots into the low spray.
  arc=slFeeler(arm,p,vec3(-.496,.677,.185),vec3(-.400,.459,.260),
      vec3(-.586,.345,.359),vec3(-.617,.229,.283),.032,.013,2.07,0.,chart);
  slFeeler(arm,p,vec3(-.617,.229,.283),vec3(-.625,.200,.264),
      vec3(-.695,.169,.228),vec3(-.711,.130,.172),.013,.0014,3.55,arc,chart);
  // The outer lip of the receding cheek turns behind the slender third arm.
  slFeeler(arm,p,vec3(-.404,.690,.236),vec3(-.268,.573,.344),
      vec3(-.256,.485,.208),vec3(-.377,.386,.149),.029,.004,4.72,0.,chart);
  // A lighter cord and two torn slips in the negative space below the snout.
  arc=slFeeler(arm,p,vec3(-.561,.609,.206),vec3(-.576,.526,.211),
      vec3(-.703,.398,.303),vec3(-.704,.335,.232),.016,.0076,1.12,0.,chart);
  slFeeler(arm,p,vec3(-.704,.335,.232),vec3(-.705,.299,.192),
      vec3(-.752,.295,.180),vec3(-.774,.244,.161),.0076,.001,2.60,arc,chart);
  slFeeler(arm,p,vec3(-.584,.535,.278),vec3(-.632,.503,.293),
      vec3(-.643,.458,.317),vec3(-.644,.449,.290),.0062,.0013,.87,0.,chart);
  slFeeler(arm,p,vec3(-.558,.460,.359),vec3(-.566,.436,.372),
      vec3(-.588,.398,.349),vec3(-.589,.386,.332),.0065,.0014,2.43,0.,chart);
  float looseBounds=max(p.y-.505,p.x+.500);
  if(looseBounds<arm.distance+.025){
    // A band behind the two near arms turns edge-on and divides in the low spray.
    arc=slFeeler(arm,p,vec3(-.639,.462,.244),vec3(-.667,.400,.154),
        vec3(-.788,.354,.120),vec3(-.810,.348,.145),.0113,.0082,1.87,0.,chart);
    slFeeler(arm,p,vec3(-.810,.348,.145),vec3(-.837,.340,.175),
        vec3(-.887,.272,.106),vec3(-.905,.254,.100),.0082,.00095,3.35,arc,chart);
    slFeeler(arm,p,vec3(-.721,.386,.155),vec3(-.747,.353,.177),
        vec3(-.779,.333,.179),vec3(-.792,.296,.144),.0046,.00085,3.7,0.,chart);
    // Torn marginal slips trail the outer hook and the darker face of the main shaft.
    slFeeler(arm,p,vec3(-.678,.491,.285),vec3(-.674,.474,.303),
        vec3(-.663,.468,.307),vec3(-.680,.465,.287),.0034,.0008,.91,0.,chart);
    slFeeler(arm,p,vec3(-.697,.454,.285),vec3(-.690,.444,.305),
        vec3(-.681,.435,.295),vec3(-.700,.437,.277),.0028,.00065,2.18,0.,chart);
    slFeeler(arm,p,vec3(-.532,.456,.389),vec3(-.515,.423,.417),
        vec3(-.542,.394,.396),vec3(-.532,.383,.375),.0044,.0008,1.31,0.,chart);
  }
  return arm;
}
float slShaftFrame(vec3 posedPoint,out float arc,out vec3 along,out float innerFace,out vec3 radial) {
  arc=0.;along=vec3(0.,-1.,0.);innerFace=0.;radial=vec3(0.);
  if(posedPoint.x<-.94 || posedPoint.x>-.17 || posedPoint.y>.72 ||
     posedPoint.y<-.04 || posedPoint.z<.015 || posedPoint.z>.69) return 0.;
  slArmSample arm=slArms(posedPoint,true,2.);
  arc=arm.arc;along=arm.along;innerFace=arm.ventral;radial=arm.radial;
  return (1.-smoothstep(.007,.037,abs(arm.distance)))*(1.-smoothstep(.608,.700,posedPoint.y));
}
vec3 slSkullAxes(vec3 p) {
  vec3 q=p-vec3(-.301,.781,.146);
  return vec3(dot(q,vec3(.822,.528,-.211)),dot(q,vec3(-.540,.842,0.)),
    dot(q,vec3(.177,.114,.977)));
}
vec3 slOrbit(vec3 p) {
  vec3 o=p-vec3(${sleeperEye.join(',')});
  return vec3(.947*o.x+.322*o.y,-.322*o.x+.947*o.y,o.z+.23*o.x-.10*o.y);
}
float slWingZ(vec2 p) {
  return -.254-.163*(p.x-.25)-.106*(p.y-.59)-.065*abs(p.x-.52);
}
// Signed distance inside a ripped, bent slit in the local membrane.
float slPinionRent(vec2 w,vec2 centre,vec2 extent,float lean){
  vec2 v=w-centre;
  float y=v.y/extent.y;
  float cap=extent.y-abs(v.y);
  if(cap<-.035) return cap;
  float x=(v.x+lean*v.y+extent.x*.32*y*y)/extent.x;
  float uneven=.065*sin(dot(w,vec2(162.,256.)))+.065*sin(dot(w,vec2(-229.,92.)));
  float right=.88-.42*abs(y)-1.10*max(y-.20,0.)-.96*max(-y-.42,0.)+uneven;
  float left=.76-.62*abs(y+.18)-1.37*max(-y-.37,0.)-.72*max(y-.38,0.)-.5*uneven;
  return min(min(right-x,x+left)*extent.x,cap);
}
// True separation from the five curved finger rays that support the distal web.
float slFingerGap(vec2 w){
  float across=w.x-.391, fall=1.103-w.y,bend=fall*fall;
  vec4 ray=across-fall*vec4(.293,.657,.96,1.61)+bend*vec4(-.032,.245,.44,.77);
  ray=abs(ray)*vec4(.96,.85,.72,.54);
  return min(min(ray.x,ray.y),min(min(ray.z,ray.w),abs(across-2.48*fall+.82*bend)*.38));
}
float slExposedDigit(vec3 p,vec2 arc,float end,float z){
  float drop=1.103-p.y, u=clamp((drop-.126)/(end-.126),0.,1.);
  float across=p.x-.391-drop*(arc.x+arc.y*drop);
  float pitch=arc.x+2.*arc.y*drop;
  float shoulder=across*inversesqrt(1.+pitch*pitch);
  float radius=mix(.0082,.00115,u*u);
  float axial=max(max(.126-drop,drop-end),0.);
  return length(vec3(shoulder,p.z-z,axial))-radius;
}
float slWingLigament(vec2 w,vec2 a,vec2 b,float sag,float radius){
  vec2 ab=b-a;
  float u=clamp(dot(w-a,ab)/dot(ab,ab),0.,1.);
  vec2 bowed=a+u*ab+vec2(.12,1.)*sag*(4.*u*(1.-u));
  return length(w-bowed)-radius*(.74+.26*abs(2.*u-1.));
}
float slHangingWeb(vec2 w,vec2 root,vec2 size,float rake){
  vec2 q=w-root;
  float u=clamp(-q.y/size.y,0.,1.);
  float curl=q.x-rake*u-.006*u*(1.-u);
  float width=size.x*(1.-u*(.73+.27*u))*(1.+.07*sin(13.*u));
  return max(abs(curl)-width,max(q.y,-q.y-size.y));
}
vec2 slPinionSheet(vec2 xy){
  float tip=smoothstep(.60,1.055,xy.y);
  xy.x+=.042*tip;
  xy.x-=.205*max(xy.x-.435,0.);
  xy.y-=.091*tip;
  xy.y+=.047*smoothstep(.465,.675,xy.x)+.030*smoothstep(.462,.534,xy.x)*(1.-smoothstep(.64,.846,xy.x));
  return xy;
}
float contactDistance(vec3 p,float time) {
  p=sleeperPose(p);
  // A prone thorax reaches past the receding wing. Each section cuts across the
  // animal's back: a deep shoulder blade rises behind the nearer load-bearing
  // ridge and both descend into a single broad flank as the back turns away.
  // Loaded bundles spread from the upper scapular blade. Their low
  // creases curve apart as the upper arm rotates forward beneath the mantle.
  float muscleZone=smoothstep(-.16,-.018,p.x)*(1.-smoothstep(.29,.49,p.x))
    *smoothstep(.025,.19,p.z)*smoothstep(.14,.34,p.y)*(1.-smoothstep(.69,.82,p.y));
  if(muscleZone>.0){
    float drop=.73-p.y;
    float stream=p.x+.19*drop+.47*drop*drop;
    float forward=(stream-.047+.025*drop)*33.,middle=(stream-.139-.13*drop)*29.;
    float aft=(stream-.242-.26*drop)*25.,crease=(stream-.089-.042*drop)*43.;
    float fascia=.049/(1.+forward*forward)+.043/(1.+middle*middle)
      +.030/(1.+aft*aft)-.013/(1.+crease*crease);
    p.z-=(fascia-.022)*muscleZone;
  }
  // Past the left summit the thorax settles down toward the distant pinion.
  // The shoulder blade, its connecting muscle and the arm descend together
  // so the surface stays closed through the broad concavity.
  float restY=p.y;
  float bend=(p.x-.137)*64.;
  float fall=.016*smoothstep(.021,.083,p.x)+.039*smoothstep(.072,.164,p.x)
    -.014*smoothstep(.178,.267,p.x)-.019*smoothstep(.270,.47,p.x)
    -.0033/(1.+bend*bend);
  p.y+=fall*smoothstep(.52,.744,p.y);
  float x=p.x+.09*p.z;
  // The thorax lies under the scapular blades. Its shallow saddle gives the
  // high, rearward crest and the lower, nearer arch separate silhouettes.
  float back=.654+.256*smoothstep(-.51,-.22,x);
  float neck=smoothstep(-.28,-.095,x)*(1.-smoothstep(.18,.42,x));
  back-=.062*neck+.035*smoothstep(-.20,-.025,x);
  back-=.071*smoothstep(.055,.37,x)+.203*smoothstep(.31,.85,x)+.123*smoothstep(.79,1.47,x);
  float zBack=-.109-.198*smoothstep(.08,1.10,x);
  float girth=.220+.119*smoothstep(-.22,.48,x);
  // Thick oblique fascia starts under the far scapula and fans into the
  // flank. Its lower course drops more steeply as it passes behind the arm.
  float sweep=p.y+.255*x+.09*max(x-.32,0.)+.046*sin(5.2*x);
  float roll=(sweep-.675)*11., skirt=(sweep-.463-.055*x)*8.;
  girth+=smoothstep(-.13,.38,x)*smoothstep(-.16,.015,p.z)*
    (.077/(1.+roll*roll)+.063/(1.+skirt*skirt));
  float span=.369+.165*smoothstep(-.49,-.003,x);
  vec2 section=vec2((p.y-back+span)/span,(p.z-zBack)/girth);
  float d=(length(section)-1.)*min(span,girth);
  d=-slJoin(-d,-max(-.50-x,x-1.44),.133);
  // Beneath the mouth the loose pectoral curtain recedes behind the hanging
  // feelers. Its long slope carries the body into the sea on the left.
  vec3 q=p-vec3(-.345,.232,-.024);
  q.x-=.27*q.y; q.z+=.26*q.y+.07;
  d=slJoin(d,slOval(q,vec3(.230,.470,.175)),.103);
  float nearShoulder=max(max(-.515-p.x,p.x-.630),max(p.y-.990,-p.z-.278));
  if(nearShoulder<d+.13){
    vec3 ridge=p;
    float along=p.x+.05*p.z;
    // The blade nearer the far wing rises first. It continues past the near
    // shoulder and turns away, so the sky lights the edge before the flank.
    float crown=(along-.064)/.128;
    float posterior=.883+.058*exp(-crown*crown)-.215*max(along-.115,0.);
    ridge.y=p.y-posterior+.092;
    ridge.z=p.z+.196+.19*along;
    float blade=(length(ridge.yz/vec2(.092,.126))-1.)*.090;
    blade=-slJoin(-blade,-max(-.217-along,along-.502),.072);
    d=slJoin(d,blade,.058);
    // The second scapular arch crosses the first in projection, with its
    // highest, broadest part farther aft and closer to the observer.
    crown=(along-.172)/.185;
    float middle=.798+.036*exp(-crown*crown)-.215*max(along-.210,0.);
    ridge.y=p.y-middle+.094;
    ridge.z=p.z+.015+.21*(along-.17);
    float mid=(length(ridge.yz/vec2(.094,.114))-1.)*.092;
    mid=-slJoin(-mid,-max(-.198-along,along-.564),.098);
    d=slJoin(d,mid,.063);
    // The deltoid cap is low and wide. It rolls toward the neck on the left
    // before turning over the broad, downward-pulled anterior arm.
    float turn=along+.018;
    float anterior=.757-.88*turn*turn-.25*max(turn-.055,0.)-1.45*pow(max(turn-.096,0.),2.);
    ridge.y=p.y-anterior+.152;
    ridge.z=p.z-.208+.23*turn;
    float cap=(length(ridge.yz/vec2(.152,.140))-1.)*.132;
    cap=-slJoin(-cap,-max(-.275-along,along-.377),.10);
    d=slJoin(d,cap,.097);
    // The anterior lip overhangs the upper arm. Its curved edge sees the sky
    // across the grain; underneath it, the humerus turns down into the water.
    ridge.y=p.y-anterior+.036;
    ridge.z=p.z-.243+.21*turn;
    float lip=(length(ridge.yz/vec2(.039,.060))-1.)*.039;
    lip=-slJoin(-lip,-max(-.245-along,along-.315),.071);
    d=slJoin(d,lip,.038);
    // A continuous sheet of trapezius carries the three ridges. Its upper
    // surface follows the space between them as the neck turns into the back.
    float seat=mix(posterior-.010,middle+.006,smoothstep(-.198,-.008,p.z));
    seat=mix(seat,anterior-.009,smoothstep(.006,.202,p.z));
    float saddle=(p.z-.042)/.128;
    float bridge=(along-.082)/.224;
    seat+=.052*exp(-saddle*saddle-bridge*bridge);
    vec3 deep=vec3(max(abs(along-.073)-.258,0.)/.202,(p.y-seat+.146)/.146,(p.z+.015)/.352);
    float trapezius=(length(deep)-1.)*.144;
    d=slJoin(d,trapezius,.037);
    float course=(.704-p.y)/.718;
    // A rounded turn through the top of the humerus keeps its cap tangent
    // to the loaded bundles beneath it as their centreline starts to bend.
    float u=slJoin(-slJoin(-course,0.,.18),1.,.14);
    float arch=4.*u*(1.-u),sag=.704-.718*u;
    vec2 front=mix(vec2(.066,.172),vec2(-.162,.181),u)+arch*vec2(.006,.100);
    vec3 v=vec3((p.x-front.x)*.89,p.y-sag,(p.z-front.y)*.91);
    float belly=length(v)-(mix(.041,.067,u)+.057*arch);
    vec2 outer=mix(vec2(.137,.153),vec2(.026,.167),u)+arch*vec2(.040,.105);
    v=vec3((p.x-outer.x)*.97,p.y-sag,(p.z-outer.y)*1.07);
    float lateral=length(v)-(mix(.042,.024,u)+.053*arch);
    vec2 tail=mix(vec2(.224,.113),vec2(.210,.089),u)+arch*vec2(.077,.095);
    v=vec3((p.x-tail.x)*.96,p.y-sag,(p.z-tail.y)*1.14);
    float rear=length(v)-(mix(.046,.023,u)+.051*arch);
    float muscle=slJoin(belly,lateral,.061);
    muscle=slJoin(muscle,rear,.079);
    d=slJoin(d,muscle,.091);
    // These swept sections use their shortest semi-axis for their distance
    // bound. Across the broad outer shoulder the residual is too conservative
    // for a grazing ray to traverse the two rounded caps in its allotted steps.
    float broad=smoothstep(-.19,-.075,p.x)*(1.-smoothstep(.21,.37,p.x))
      *smoothstep(.65,.76,p.y)*smoothstep(-.20,-.058,p.z);
    d+=broad*.59*min(max(d,0.),.029)*smoothstep(.0008,.0037,d);

  }
  p.y=restY;
  float nearHead=max(max(-.68-p.x,p.x-.093),max(.485-p.y,-.204-p.z));
  if(nearHead<d+.092){
    // The calvarium rises from a blunt nasal brow, turns over a broad
    // dorsal arc and shortens behind the parietal shelf.
    vec3 h=slSkullAxes(p-vec3(0.0173,0.0003,0.));
    vec2 section=h.xy;
    h.x=section.x-0.2931*section.y;
    h.y=section.y+0.2931*section.x-0.1355*section.x*section.x;
    h.y+=.138*abs(h.z+.048)+.093*max(-h.x,0.);
    h.z-=.064*h.x;
    // The pressure hood overhangs the maxilla on the nearer side. A single
    // folded rim thickens as it turns from the brow toward the throat.
    float browHeight=h.y+.15*h.x-.35*h.z*h.z;
    float mantleLip=(browHeight+.027)*21.;
    float undercut=(browHeight+.102)*28.;
    h.z-=(.052/(1.+mantleLip*mantleLip)-.018/(1.+undercut*undercut))
        *smoothstep(.035,.156,h.z)*(1.-smoothstep(.032,.25,h.x));
    // Three imbricated scutes split on different lines across the crown. The
    // forward edge hooks down beside the face; the back breaks above the nape.
    float seam=h.x-.48*h.z+.72*h.z*h.z;
    float s0=abs(seam+.178)*28., s1=abs(seam+.056)*27.,s2=abs(seam-.089)*22.;
    float crown=.018/(1.+s0*s0)+.022/(1.+s1*s1)+.018/(1.+s2*s2);
    h.y-=.43*crown*smoothstep(-.07,.07,h.y);
    h.z-=.48*crown*smoothstep(.05,.17,h.z);
    float course=h.y+.31*(h.z-.13)-.18*h.x+.63*h.x*h.x;
    float ridgeA=(course-.058)*56.,ridgeB=(course-.106-.069*h.x)*48.;
    float keel=.023/(1.+ridgeA*ridgeA)+.018/(1.+ridgeB*ridgeB);
    float shell=smoothstep(.043,.16,h.z)*(1.-smoothstep(.095,.28,h.x));
    h.z-=keel*shell;h.y-=.44*keel*shell;
    // The posterior shield narrows and dives into the nuchal shelf. The front
    // orbit and the bearing surface of the forward scutes retain their position.
    float fold=h.y-.18*h.x+.19*h.z+.75*h.x*h.x;
    float hem=(fold-.092)*30., browSeam=(fold-.038-.15*h.x)*36.;
    float hood=smoothstep(.007,.162,h.z)*(1.-smoothstep(.094,.29,h.x));
    h.z-=hood*(.031/(1.+hem*hem)-.012/(1.+browSeam*browSeam));
    h.y-=hood*.014/(1.+hem*hem);
    float heel=smoothstep(.080,.342,h.x);
    h.y+=0.0657*heel;
    h.x+=.414*max(h.x-.083,0.)+heel*(.040+.30*h.y);
    h.x-=0.0900*max(-h.x-.153,0.);
    h.z*=1.+.110*heel;
    float skull=slOval(h,vec3(0.3566,0.2196,.216));
    q=p-vec3(-.464,.636,.173);
    q.x-=.39*q.y; q.z+=.39*q.y;
    skull=slJoin(skull,slOval(q,vec3(.127,.104,.151)),.043);
    // The exposed side of the skull carries a smaller maxillary shield. A
    // raised upper rim overhangs a scooped, oblique orbit recessed into it.
    q=p-vec3(-.419,.681,.247);
    q.y-=.24*q.x; q.z+=.21*q.x;
    skull=slJoin(skull,slOval(q,vec3(.144,.086,.127)),.040);
    // The nasal flange turns under the cap and meets the outer row of arms.
    // The surface behind it withdraws, leaving an overhang rather than a bulb.
    float nose=-.557-p.x+.51*(.648-p.y)+1.8*(p.z-.286)*(p.z-.286);
    skull=-slJoin(-skull,-nose,.022);
    float faceRidge=slCurve(p,vec3(-.529,.649,.298),vec3(-.546,.750,.296),
        vec3(-.430,.913,.209),vec3(-.285,.990,.149),.017,.010);
    skull=slJoin(skull,faceRidge,.026);
    float brow=slCurve(p,vec3(-.533,.640,.319),vec3(-.537,.704,.363),
        vec3(-.450,.752,.383),vec3(-.370,.725,.347),.021,.019);
    skull=slJoin(skull,brow,.023);
    // The paranasal ridges widen toward the nose. They end above the
    // buccal web, leaving the rounded end of the brow visible in profile.
    skull=slJoin(skull,slCurve(p,vec3(-.521,.635,.361),vec3(-.522,.660,.391),
      vec3(-.501,.749,.361),vec3(-.463,.792,.323),.014,.006),.009);
    skull=slJoin(skull,slCurve(p,vec3(-.512,.644,.367),vec3(-.463,.631,.549),
      vec3(-.457,.769,.316),vec3(-.404,.773,.385),.017,.008),.012);
    skull=slJoin(skull,slCurve(p,vec3(-.478,.646,.409),vec3(-.483,.678,.448),
      vec3(-.381,.731,.445),vec3(-.375,.704,.420),.012,.006),.009);
    // The shallow eye lies under a heavy, slanting lid. The upper fold
    // disappears into the brow; the lower one runs into the malar pad.
    vec3 orbit=slOrbit(p);
    vec3 hollow=orbit-vec3(.002,-.001,.012);
    hollow.y-=.18*hollow.x-1.9*hollow.x*hollow.x;
    hollow.z+=.24*hollow.x+.18*hollow.y;
    skull=-slJoin(-skull,slOval(hollow,vec3(.046,.036,.060)),.014);
    vec3 globe=orbit-vec3(.003,-.005,-.015);
    globe.y-=.15*globe.x;globe.z+=.21*globe.x;
    skull=slJoin(skull,slOval(globe,vec3(.044,.032,.032)),.008);
    vec3 upper=orbit-vec3(-.009,.034,.011);
    upper.y-=.19*upper.x-2.7*upper.x*upper.x;
    upper.z+=.19*upper.x+.14*upper.y;
    float upperFold=slOval(upper,vec3(.067,.032,.025));
    float lidEdge=.015+.24*orbit.x-2.9*orbit.x*orbit.x-.15*(orbit.z-.024)-orbit.y;
    upperFold=-slJoin(-upperFold,-lidEdge,.016);
    skull=slJoin(skull,upperFold,.024);
    vec3 malar=orbit-vec3(.025,-.038,.005);
    malar.y-=.40*malar.x+3.2*malar.x*malar.x;
    malar.z+=.16*malar.x-.15*malar.y;
    skull=slJoin(skull,slOval(malar,vec3(.065,.028,.035)),.024);
    // Only the outside half of the lower fold turns up to meet the eye.
    // Behind it the cheek stays full and has no free, circular edge.
    vec3 ledge=orbit-vec3(.005,-.036,.020);
    ledge.y-=.18*ledge.x+6.6*ledge.x*ledge.x;
    ledge.z+=.17*ledge.x-.010*smoothstep(-.038,.022,ledge.x);
    skull=slJoin(skull,slOval(ledge,vec3(.044,.013,.021)),.014);
    float temple=slCurve(p,vec3(-.388,.698,.351),vec3(-.293,.780,.366),
      vec3(-.194,.858,.314),vec3(-.092,.896,.217),.035,.012);
    skull=slJoin(skull,temple,.021);
    d=slJoin(d,skull,.083);
  }

  float nearFace=max(max(-.95-p.x,p.x+.128),max(p.y-.775,-.011-p.z));
  if(nearFace<d+.075){
    // The buccal skirt recedes deeply between the two near arms. Only the
    // anterior cheek is full enough to conceal where the longest arm attaches.
    vec3 palate=p-vec3(-.421,.575,.176);
    palate.x-=.30*palate.y;palate.z+=.39*palate.y;
    float mouth=slOval(palate,vec3(.137,.122,.122));
    vec3 cheek=p-vec3(-.401,.596,.280);
    cheek.x-=.24*cheek.y;cheek.z+=.32*cheek.y-.13*cheek.x;
    mouth=slJoin(mouth,slOval(cheek,vec3(.092,.102,.062)),.052);
    vec3 farCheek=p-vec3(-.486,.624,.242);
    farCheek.x-=.49*farCheek.y;farCheek.z-=.21*farCheek.y;
    mouth=slJoin(mouth,slOval(farCheek,vec3(.077,.087,.065)),.035);
    // The continuous lower zygomatic fold bears the orbit. The nasal end
    // enters the first arm while its outer end returns beneath the cheek.
    float arcade=slCurve(p,vec3(-.491,.642,.366),vec3(-.456,.572,.452),
      vec3(-.380,.614,.440),vec3(-.382,.671,.378),.021,.014);
    mouth=slJoin(mouth,arcade,.023);
    mouth=slJoin(mouth,slCurve(p,vec3(-.487,.640,.361),vec3(-.477,.606,.379),
      vec3(-.493,.597,.342),vec3(-.504,.553,.363),.014,.008),.018);
    // Only curves within reach of the two smooth unions can change the surface.
    // The narrowest arm axis is .87 * .87, so enlarge the search bound by its reciprocal.
    float influence=min(mouth+.041,d+.100);
    slArmSample arms=slArms(p,false,min(2.,max(influence,1.323*influence)+.002));
    d=slJoin(d,slJoin(mouth,arms.distance,.041),.048);
    // Below the lid the near cheek turns back onto the eye. Form this
    // crease after the cheek has joined the skull, so the join cannot fill it.
    if(p.y>.575 && p.z>.36){
      vec3 slit=slOrbit(p)-vec3(.002,-.007,.049);
      slit.y-=.20*slit.x-3.2*slit.x*slit.x;
      slit.z+=.19*slit.x+.12*slit.y;
      float underLid=slOval(slit,vec3(.039,.020,.034));
      d=-slJoin(-d,underLid,.008);
    }
  }

  float nearWing=max(max(.13-p.x,p.x-1.292),max(.46-p.y,p.z+.154));
  if(nearWing<d+.069){
    vec2 w=p.xy;
    vec2 root=vec2(.224,.805), elbow=vec2(.438,.852);
    vec2 knuckle=vec2(.488,1.016), wrist=vec2(.391,1.103);
    float grip;
    vec2 margin=slCurveOffset(vec3(w,0.),vec3(root,0.),vec3(elbow,0.),
      vec3(knuckle,0.),vec3(wrist,0.),grip).xy;
    vec2 tangent=mix(mix(elbow-root,knuckle-elbow,grip),mix(knuckle-elbow,wrist-knuckle,grip),grip);
    float side=dot(margin,normalize(vec2(tangent.y,-tangent.x)));
    vec2 span=w-wrist;
    float tip=max(span.x,0.),drop=-span.y;
    float top=1.102-.263*tip-.539*tip*tip;
    // Wind pulls the leading finger out; the hanging fingers curve in under its load.
    float hem=.815+.067*smoothstep(.38,.462,w.x)-.032*smoothstep(.54,.737,w.x)
      -.047*smoothstep(.80,1.07,w.x);
    float bend=drop*drop;
    float rayA=(span.x-.293*drop-.032*bend)*74.;
    float rayB=(span.x-.657*drop+.245*bend)*90.;
    float rayC=(span.x-.96*drop+.44*bend)*68.;
    float rayD=(span.x-1.61*drop+.77*bend)*47.;
    float rayE=(span.x-2.48*drop+.82*bend)*37.;
    hem-=.026/(1.+rayA*rayA)+.091/(1.+rayB*rayB)+.072/(1.+rayC*rayC)
        +.090/(1.+rayD*rayD)+.059/(1.+rayE*rayE);
    float nick=(w.x-.585+.17*(w.y-.82))*147.,tat=(w.x-.651+.23*(w.y-.81))*122.;
    hem-=.032/(1.+nick*nick)+.024/(1.+tat*tat);
    hem+=.008*sin(144.*w.x+24.*w.y)+.0043*sin(349.*w.x-77.*w.y);
    float fray=smoothstep(.37,.436,w.x);
    float hemEdge=mix(.48,hem,fray)-w.y;
    // At three surviving bays, the heavier radial cables support an extra
    // drape of skin below the hem. The rents also pierce these remnants.
    if(w.y<.914 && w.y>.760 && w.x>.408 && w.x<.828){
      float drape=slHangingWeb(w,vec2(.451,.907),vec2(.045,.076),.016);
      drape=min(drape,slHangingWeb(w,vec2(.535,.897),vec2(.047,.092),.031));
      drape=min(drape,slHangingWeb(w,vec2(.651,.886),vec2(.053,.093),.041));
      drape=min(drape,slHangingWeb(w,vec2(.758,.879),vec2(.045,.070),.035));
      hemEdge=min(hemEdge,drape);
    }
    float edge=max(max(-side-.002,w.x-1.02),max(w.y-top,hemEdge));
    // Thin scraps between the hanging fingers open into the torn lower margin.
    if(w.y<hem+.107){
      edge=max(edge,slPinionRent(w,vec2(.422,.865),vec2(.017,.033),.48));
      edge=max(edge,slPinionRent(w,vec2(.462,.886),vec2(.022,.024),.59));
      edge=max(edge,slPinionRent(w,vec2(.504,.881),vec2(.015,.023),1.25));
      edge=max(edge,slPinionRent(w,vec2(.535,.839),vec2(.009,.032),.71));
      edge=max(edge,slPinionRent(w,vec2(.586,.865),vec2(.022,.026),1.15));
      edge=max(edge,slPinionRent(w,vec2(.648,.850),vec2(.012,.022),.64));
      edge=max(edge,slPinionRent(w,vec2(.694,.864),vec2(.022,.014),1.08));
      edge=max(edge,slPinionRent(w,vec2(.743,.823),vec2(.015,.025),1.49));
      edge=max(edge,slPinionRent(w,vec2(.802,.818),vec2(.021,.017),1.76));
      edge=max(edge,slPinionRent(w,vec2(.434,.885),vec2(.009,.016),.19));
      edge=max(edge,slPinionRent(w,vec2(.530,.880),vec2(.011,.018),.91));
      edge=max(edge,slPinionRent(w,vec2(.618,.865),vec2(.015,.023),1.26));
      edge=max(edge,slPinionRent(w,vec2(.770,.839),vec2(.009,.017),1.58));
      // These adjacent oblique splits leave only a marred thread of skin
      // across their ends. The intact bases of the fingers stay load-bearing.
      vec2 slit=w+.0015*vec2(sin(239.*w.y-78.*w.x),sin(275.*w.x+61.*w.y));
      if(w.x>.430 && w.x<.630){
        edge=max(edge,slPinionRent(slit,vec2(.449,.889),vec2(.008,.013),.61));
        edge=max(edge,slPinionRent(slit,vec2(.476,.905),vec2(.010,.012),.36));
        edge=max(edge,slPinionRent(slit,vec2(.512,.890),vec2(.008,.010),1.08));
        edge=max(edge,slPinionRent(slit,vec2(.552,.885),vec2(.009,.011),1.15));
        edge=max(edge,slPinionRent(slit,vec2(.575,.855),vec2(.007,.009),.65));
        edge=max(edge,slPinionRent(slit,vec2(.605,.888),vec2(.010,.010),1.15));
      }
      // Several tears run across each bay. The skewed windows overlap
      // the edge of the hanging skin in places, leaving forked ligaments.
      vec2 knot=w+.0025*vec2(sin(210.*w.y+89.*w.x),sin(185.*w.x-69.*w.y));
      if(w.x<.537){
        edge=max(edge,slPinionRent(knot,vec2(.419,.875),vec2(.007,.012),-.26));
        edge=max(edge,slPinionRent(knot,vec2(.445,.909),vec2(.007,.010),.58));
        edge=max(edge,slPinionRent(knot,vec2(.463,.853),vec2(.016,.012),-.72));
        edge=max(edge,slPinionRent(knot,vec2(.489,.909),vec2(.011,.008),.75));
        edge=max(edge,slPinionRent(knot,vec2(.503,.856),vec2(.011,.011),-.37));
        edge=max(edge,slPinionRent(knot,vec2(.523,.844),vec2(.009,.010),.87));
      }else if(w.x<.683){
        edge=max(edge,slPinionRent(knot,vec2(.545,.865),vec2(.012,.008),-.48));
        edge=max(edge,slPinionRent(knot,vec2(.552,.828),vec2(.010,.010),.93));
        edge=max(edge,slPinionRent(knot,vec2(.573,.889),vec2(.008,.011),.84));
        edge=max(edge,slPinionRent(knot,vec2(.605,.842),vec2(.014,.011),.98));
        edge=max(edge,slPinionRent(knot,vec2(.634,.879),vec2(.008,.010),.64));
        edge=max(edge,slPinionRent(knot,vec2(.663,.832),vec2(.013,.012),1.24));
      }else{
        edge=max(edge,slPinionRent(knot,vec2(.686,.834),vec2(.012,.013),-.42));
        edge=max(edge,slPinionRent(knot,vec2(.716,.883),vec2(.016,.009),1.14));
        edge=max(edge,slPinionRent(knot,vec2(.738,.858),vec2(.011,.012),.72));
        edge=max(edge,slPinionRent(knot,vec2(.774,.870),vec2(.010,.009),1.07));
        edge=max(edge,slPinionRent(knot,vec2(.791,.840),vec2(.009,.010),1.32));
      }
    }
    vec2 cut=vec2(w.x-.544,w.y-top+.013-.10*(w.x-.544));
    edge=max(edge,.0075-length(cut*vec2(.35,2.8)));
    cut=vec2(w.x-.716,w.y-top+.022-.19*(w.x-.716));
    edge=max(edge,.009-length(cut*vec2(.38,2.3)));
    // The thick edge and membrane share their surface all along the bow. Short
    // ripped slits just inside it leave an occasional glimpse through the hide.
    float curls=.005*sin(24.*grip)*smoothstep(.2,.57,grip);
    vec2 z=vec2(side-.023-curls,(grip-.61)*.16);
    edge=max(edge,.0040-length(z*vec2(1.,.20)));
    z=vec2(side-.029-curls,(grip-.35)*.16);
    edge=max(edge,.0044-length(z*vec2(1.,.25)));
    float rootGap=min(min(abs(rayA)/74.,abs(rayB)/90.),min(abs(rayC)/75.,min(abs(rayD)/75.,abs(rayE)/76.)));
    float hanging=smoothstep(.090,.207,drop)*(1.-smoothstep(.39,.48,drop));
    float finger=mix(rootGap,slFingerGap(w),hanging);
    // Each panel bellies a different amount. The membrane runs continuously
    // over a finger, then falls away through the full width of the next bay.
    float angle=atan(span.x,max(.003,drop));
    vec2 bay=angle<.29?vec2(-.45,.29):(angle<.57?vec2(.29,.57):
        (angle<.77?vec2(.57,.77):(angle<1.01?vec2(.77,1.01):(angle<1.19?vec2(1.01,1.19):vec2(1.19,1.53)))));
    float along=clamp((angle-bay.x)/(bay.y-bay.x),0.,1.);
    float billow=along*(1.-along)*length(span)*(.33+.08*sin(bay.y*3.));
    float layer=slWingZ(slPinionSheet(w))-billow;
    float fingerWidth=.010-.005*smoothstep(.11,.35,drop);
    float bone=1.-smoothstep(.001,mix(.010,fingerWidth,hanging),finger);
    float curlBack=hanging*smoothstep(.011,.033,finger);
    float pull=sin(54.*drop+15.*tip+1.83*sin(15.*tip));
    layer+=hanging*.011*bone+.0036*curlBack*pull;
    float fingerBone=(.002+.005*(1.-smoothstep(.07,.43,drop+.27*tip)))*bone+.005*hanging*bone;
    float upperRim=(1.-smoothstep(.001,.021,abs(w.y-top)))*max(.003,.012-.014*tip);
    float wing=max(edge,abs(p.z-layer)-(.006+fingerBone+upperRim));
    if(w.y>.795 && w.y<.888 && w.x>.415 && w.x<.815){
      // Some cross fibres survive under a rent after the sheet on either side
      // has fallen away. Their ends run into a finger or an unbroken patch.
      float cord=slWingLigament(w,vec2(.435,.870),vec2(.475,.852),-.007,.0021);
      cord=min(cord,slWingLigament(w,vec2(.472,.855),vec2(.501,.870),-.005,.0018));
      cord=min(cord,slWingLigament(w,vec2(.547,.842),vec2(.617,.836),-.012,.0025));
      cord=min(cord,slWingLigament(w,vec2(.575,.829),vec2(.600,.852),-.004,.0018));
      cord=min(cord,slWingLigament(w,vec2(.655,.835),vec2(.694,.818),-.006,.0020));
      cord=min(cord,slWingLigament(w,vec2(.742,.840),vec2(.800,.826),-.008,.0019));
      float cordZ=mix(layer,slWingZ(slPinionSheet(w)),1.-smoothstep(.002,.019,finger));
      wing=min(wing,max(cord,abs(p.z-cordZ)-.0028));
    }
    if(drop>.109 && drop<.386 && tip>.045){
      // The hide is torn away from the last part of three fingers. The pale
      // sky can show on both sides of a tip even when it runs beyond the web.
      float baseZ=slWingZ(slPinionSheet(w));
      float curl=smoothstep(.225,.35,drop);
      float digit=slExposedDigit(p,vec2(.657,-.245),.345,baseZ+.005+.018*curl);
      digit=min(digit,slExposedDigit(p,vec2(.96,-.44),.350,baseZ-.003-.021*curl));
      digit=min(digit,slExposedDigit(p,vec2(1.61,-.77),.323,baseZ+.003+.014*curl));
      wing=slJoin(wing,digit,.0065);
    }
    float knuckleZ=slWingZ(slPinionSheet(wrist));
    float beam=length(vec2(length(margin),p.z-slWingZ(slPinionSheet(w))))-mix(.019,.010,grip);
    float spar=1.;
    if(w.x<.52 && w.y>1.035){
      // The keratin point curls back under its root. A shorter process rises
      // from the opposite face of the wrist, leaving the notch between them.
      vec3 hinge=vec3(wrist,knuckleZ);
      vec3 base=vec3(.382,1.115,knuckleZ);
      spar=slBone(p,hinge,base,.011,.007);
      spar=min(spar,slCurve(p,base,vec3(.377,1.120,knuckleZ-.001),
        vec3(.371,1.104,knuckleZ-.002),vec3(.373,1.096,knuckleZ),.0059,.0008));
      spar=min(spar,slCurve(p,base,vec3(.384,1.119,knuckleZ-.002),
        vec3(.389,1.129,knuckleZ-.004),vec3(.395,1.125,knuckleZ-.005),.0062,.0007));
      // The first two articulations rise out of the leading finger and taper
      // into the membrane. Their axes turn away from the viewer with the wing.
      vec3 first=p-vec3(.417,1.101,slWingZ(slPinionSheet(vec2(.417,1.101))));
      first.y+=.18*first.x;
      vec3 next=p-vec3(.455,1.084,slWingZ(slPinionSheet(vec2(.455,1.084))));
      next.y+=.25*next.x;
      wing=slJoin(wing,min(slOval(first,vec3(.018,.008,.016)),slOval(next,vec3(.016,.005,.012))),.007);
    }
    d=slJoin(d,min(wing,min(beam,spar)),.036);
  }
  return max(d,-p.y-.195);
}

float slHash(vec3 p) {
  p=fract(p*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float slGrain(vec3 p) {
  vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  vec4 lo=vec4(slHash(i),slHash(i+vec3(0,1,0)),slHash(i+vec3(0,0,1)),slHash(i+vec3(0,1,1)));
  vec4 hi=vec4(slHash(i+vec3(1,0,0)),slHash(i+vec3(1,1,0)),slHash(i+vec3(1,0,1)),slHash(i+1.));
  vec4 a=mix(lo,hi,f.x);
  return mix(mix(a.x,a.y,f.y),mix(a.z,a.w,f.y),f.z);
}
// Object-space ridge controls follow the skull, facial arms and shoulder around
// their surface. They store geometry only. Illumination is evaluated per view.
layout(std140) uniform MantleSegments { highp uvec4 foldSegments[1024]; };
layout(std140) uniform MantleGrid { highp uvec4 foldGrid[1024]; };
uint foldWord(int i){return foldGrid[i>>2][i&3];}
vec2 foldPair(uint v){return vec2(v&65535u,v>>16u)*(4./65535.)-2.;}
vec4 mantleRelief(vec3 p,vec3 n){
  ivec2 cell=ivec2(floor((p.xy-vec2(-1.1,-.1))*vec2(10.,18./1.26)));
  if(any(lessThan(cell,ivec2(0)))||any(greaterThanEqual(cell,ivec2(24,18))))return vec4(0.);
  uint header=foldWord(cell.x+cell.y*24);
  int first=int(header&65535u),count=int(header>>16u);
  vec3 gradient=vec3(0.); float sum=0.,height=0.;
  for(int j=0;j<count;j++){
    int i=j+first;
    uint packedId=foldWord(432+(i>>1));
    uint id=(packedId>>uint((i&1)*16))&65535u;
    uvec4 segment=foldSegments[int(id)];
    vec2 xy=foldPair(segment.x),zx=foldPair(segment.y),yz=foldPair(segment.z);
    vec3 a=vec3(xy,zx.x),axis=vec3(zx.y,yz)-a;
    float u=clamp(dot(p-a,axis)/max(.00000001,dot(axis,axis)),0.,1.);
    vec3 delta=p-a-axis*u;
    float width=float(segment.w&65535u)/65535.;
    float rise=.75+float(segment.w>>16u)*(.45/65535.);
    float inward=dot(delta,n);
    vec3 side=delta-n*inward;
    float radius2=dot(side,side)/(width*width);
    if(radius2>6.3 || abs(inward)>.016+width*1.4)continue;
    float bell=exp(-1.43*radius2)*rise*(1.-smoothstep(.009+width*.9,.016+width*1.4,abs(inward)));
    float bump=width*.78*bell;
    vec3 slope=-2.86*side/(width*width)*bump;
    height=max(height,bump);
    gradient+=slope*bell;sum+=bell;
  }
  return vec4(gradient/max(sum,.30),height);
}

// Value and object-space gradient. Stretching the noise along a muscle creates
// torn parallel fibres on the same tissue when the boat sails around it.
vec4 tissueNoise(vec3 p,vec3 axis,float across,float along) {
  vec3 q=p*across+axis*(dot(p,axis)*(along-across));
  vec3 i=floor(q),r=fract(q),f=r*r*(3.-2.*r),df=6.*r*(1.-r);
  vec4 a=vec4(slHash(i),slHash(i+vec3(0,1,0)),slHash(i+vec3(0,0,1)),slHash(i+vec3(0,1,1)));
  vec4 b=vec4(slHash(i+vec3(1,0,0)),slHash(i+vec3(1,1,0)),slHash(i+vec3(1,0,1)),slHash(i+1.));
  vec4 m=mix(a,b,f.x),dx=b-a;
  vec2 z=mix(m.xz,m.yw,f.y);
  vec3 g=df*vec3(mix(mix(dx.x,dx.y,f.y),mix(dx.z,dx.w,f.y),f.z),
    mix(m.y-m.x,m.w-m.z,f.z),z.y-z.x);
  return vec4(g*across+axis*(dot(g,axis)*(along-across)),mix(z.x,z.y,f.z));
}
vec3 tissueAxis(vec3 p){
  vec3 skull=normalize(vec3(.86,.43+.22*p.x,-.16));
  vec3 arm=normalize(vec3(.27+.28*sin(p.y*7.+p.z*3.),.90,-.22));
  vec3 shoulder=normalize(vec3(-.20+1.65*(p.x-.13),.81,.10+.55*(p.z-.17)));
  vec3 wing=normalize(vec3(p.x-.49,p.y-.99,-.13));
  float head=(1.-smoothstep(-.14,.03,p.x))*smoothstep(.58,.76,p.y);
  float face=1.-smoothstep(-.35,-.12,p.x);
  vec3 axis=normalize(mix(shoulder,arm,face));
  axis=normalize(mix(axis,skull,head));
  return normalize(mix(axis,wing,smoothstep(.28,.53,p.x)*smoothstep(.60,.82,p.y)));
}
// Signed, surface-attached folds fitted to the living mantle. Centres, axes and
// curvature are 3-D anatomy. No camera-space coordinate enters the query.
layout(std140) uniform SculptForms { highp uvec4 sculptForms[1024]; };
layout(std140) uniform SculptGrid { highp uvec4 sculptGrid[1024]; };
uint sculptWord(int i){ return sculptGrid[i>>2][i&3]; }
vec3 sculptOct(uint p) {
  vec2 q=vec2(p&255u,(p>>8u)&255u)*(2./255.)-1.;
  vec3 n=vec3(q,1.-abs(q.x)-abs(q.y));
  if(n.z<0.) n.xy=(1.-abs(n.yx))*sign(n.xy+vec2(.000001));
  return normalize(n);
}
vec4 mantleSculpt(vec3 p,vec3 surfaceNormal){
  ivec2 cell=ivec2(floor((p.xy-vec2(-1.1,-.1))*vec2(10.,18./1.26)));
  if(any(lessThan(cell,ivec2(0)))||any(greaterThanEqual(cell,ivec2(24,18))))return vec4(0.);
  uint head=sculptWord(cell.x+24*cell.y);
  int first=int(head&65535u), count=int(head>>16u);
  vec3 slope=vec3(0.);float height=0.;
  for(int j=0;j<count;j++){
    int i=first+j;
    uint link=sculptWord(432+(i>>1));
    uvec4 v=sculptForms[int((link>>uint((i&1)*16))&65535u)];
    vec3 centre=vec3(v.x&65535u,v.x>>16u,v.y&65535u)*(4./65535.)-2.;
    vec3 d=p-centre;
    float su=float(v.w&1023u)*(.17/1023.),sv=float((v.w>>10u)&1023u)*(.075/1023.);
    if(dot(d,d)>6.8*su*su+.0012) continue;
    vec3 n=sculptOct(v.y>>16u);
    float facing=dot(n,surfaceNormal),off=abs(dot(d,n));
    float thickness=.011+.30*su;
    if(facing<.26||off>thickness)continue;
    vec3 t=sculptOct(v.z&65535u);
    t=normalize(t-n*dot(t,n));
    vec3 b=cross(n,t);
    float x=dot(d,t)/su;
    if(abs(x)>2.45)continue;
    float bend=(float((v.z>>16u)&255u)/255.*2.-1.)*.80;
    float x2=x*x,denom=1.+.6*x2,offset=bend*x2/denom;
    float y=dot(d,b)/sv-offset;
    float q=x2+y*y;
    if(q>=5.8) continue;
    // Compact C1 support avoids seams between cells or at the ends of a fold.
    float k=1.-q/5.8,shape=k*k*k;
    float amplitude=(float(v.w>>20u)/4095.*2.-1.)*.043;
    float value=amplitude*smoothstep(.26,.74,facing)*(1.-smoothstep(.56*thickness,thickness,off));
    height+=value*shape;
    float bendDx=2.*bend*x/(denom*denom);
    vec3 gradient=(x-y*bendDx)*t/su+y*b/sv;
    slope+=(-6./5.8)*value*k*k*gradient;
  }
  return vec4(slope-surfaceNormal*dot(slope,surfaceNormal),height);
}

// Shadow rays stop after the forearm, brow or shoulder has blocked a cloud opening.
float hideLight(vec3 p,vec3 normal,vec3 light,float t){
  if(dot(normal,light)<-.17)return 0.;
  vec3 origin=p+normal*.009;
  float travel=.021,visible=1.;
  for(int i=0;i<6;i++){
    float clearance=contactDistance(origin+light*travel,t);
    visible=min(visible,5.6*clearance/travel);
    if(visible<.012 || travel>.56)break;
    travel+=clamp(clearance*.98,.024,.173);
  }
  return smoothstep(0.,.92,visible);
}
// Integrated microfacet response of an opening in the cloud deck. Its angular
// size softens the highlight, while the wet film brightens only when viewed at grazing incidence.
float wetReflection(vec3 n,vec3 v,vec3 l,float rough,float solidAngle){
  float nv=max(.018,dot(n,v)),nl=max(0.,dot(n,l));
  if(nl<.001)return 0.;
  vec3 h=normalize(l+v);
  float nh=max(dot(n,h),0.),vh=max(dot(v,h),0.);
  float a2=pow(rough,4.)+solidAngle*solidAngle;
  float denom=1.+nh*nh*(a2-1.);
  float D=a2/(3.14159*denom*denom);
  float smith=.5/(nl*sqrt(a2+(1.-a2)*nv*nv)+nv*sqrt(a2+(1.-a2)*nl*nl));
  float F=.025+.975*pow(1.-vh,5.);
  return nl*D*smith*F;
}
// Two sides of a compressed fold: a steep incision, then a round bank on the
// loaded side. Integrating this same profile gives both the height and slope.
vec2 hidePleat(float x,float width){
  float a=x/width,b=(x-1.32*width)/(1.4*width);
  float incision=exp(-a*a),bank=exp(-b*b);
  return vec2(.54*bank-incision,(2.*a*incision-.77*b*bank)/width);
}
// A sparse bed of flattened dermal papillae. A few develop a depressed
// centre. Four neighbouring tetrahedron vertices suffice for compact support.
vec4 hidePapilla(vec3 x,vec3 id){
  float seed=slHash(id+vec3(9.,37.,-17.));
  float support=.17+.23*seed;
  float bell=max(1.-dot(x,x)/support,0.);
  float b2=bell*bell,b3=b2*bell;
  float pore=.94*smoothstep(.68,.94,seed);
  float grown=smoothstep(.20,.67,seed);
  return grown*vec4((-2./support)*x*b2*(3.-5.*pore*b2),b3*(1.-pore*b2));
}
vec4 hideGrain(vec3 p,vec3 axis){
  vec3 q=92.*p-39.*axis*dot(p,axis);
  vec3 cell=floor(q+dot(q,vec3(1./3.)));
  vec3 x=q-cell+dot(cell,vec3(1./6.));
  vec3 a=step(x.yzx,x),b=1.-a;
  vec3 i=min(a,b.zxy),j=max(a,b.zxy);
  vec4 grit=hidePapilla(x,cell)+hidePapilla(x-i+1./6.,cell+i)
           +hidePapilla(x-j+1./3.,cell+j)+hidePapilla(x-.5,cell+1.);
  grit.xyz=92.*grit.xyz-39.*axis*dot(grit.xyz,axis);
  return grit;
}
// Water collects on exposed fascia. Project the cubic ridge through the
// local tangent plane so the film keeps its width as the surface turns.
float saltRidge(vec3 p,vec3 normal,vec3 a,vec3 b,vec3 c,vec3 d,float width){
  float u;
  vec3 q=slCurveOffset(p,a,b,c,d,u);
  float depth=dot(q,normal);
  vec3 sideways=q-normal*depth;
  float ends=smoothstep(.0,.085,u)*(1.-smoothstep(.89,1.,u));
  return exp(-dot(sideways,sideways)/(width*width))*ends*
    (1.-smoothstep(.014,.033,abs(depth)));
}
// Linear brine films spread across a fibre and remain sharp along its
// axis. Their highlight slides across the surface as the boat circles it.
float fibreReflection(vec3 n,vec3 v,vec3 light,vec3 strand,vec2 spread){
  vec3 h=normalize(light+v),t=strand-n*dot(strand,n);
  t*=inversesqrt(max(dot(t,t),.0001));
  vec2 slope=vec2(dot(h,t),dot(h,cross(n,t)))/spread;
  float nh=max(0.,dot(n,h)),denom=dot(slope,slope)+nh*nh;
  float fresnel=.024+.976*pow(1.-max(0.,dot(v,h)),5.);
  return fresnel*smoothstep(.0,.24,dot(n,light))/
   max(.035,12.566*spread.x*spread.y*denom*denom*max(.18,dot(n,v)));
}
// Long fibres move with each curved shaft. Sampling a circle in noise
// space joins both sides at the same angle without a texture seam.
vec4 shaftStrand(vec2 ring,float arc,float bands,float drift,float offset){
  vec3 q=vec3(ring*bands,arc*drift)+vec3(1.32,-3.7,.54)*offset;
  vec4 value=tissueNoise(q,vec3(0.,0.,1.),1.,1.);
  return vec4(dot(value.xy,vec2(-ring.y,ring.x))*bands,value.z*drift,0.,value.w);
}
// Distance to the nearest dividing crease and its orientation
// in the two tissue directions. Weak end walls let neighbouring folds merge.
vec3 slipCrease(vec2 q){
  vec2 cell=floor(q),f=fract(q),first=vec2(0.),second=vec2(0.);
  float a=8.,b=8.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 id=vec2(i,j);
    vec2 jitter=vec2(slHash(vec3(cell+id,.37)),slHash(vec3(cell+id,9.17)));
    vec2 delta=id+.13+.74*jitter-f;
    float dist=dot(delta,delta);
    if(dist<a){b=a;second=first;a=dist;first=delta;}
    else if(dist<b){b=dist;second=delta;}
  }
  vec2 span=first-second;
  float inv=inversesqrt(max(dot(span,span),.00001));
  return vec3(span*inv,.5*(b-a)*inv);
}
vec3 sleeperSurface(vec3 objectPoint,vec3 normal,vec3 viewDir,float t,float flash,out float reliefHeight){
  vec3 p=sleeperPose(objectPoint),g=normalize(normal),v=normalize(viewDir);
  vec3 axis=tissueAxis(p);
  float arc,ventral;
  vec3 alongArm,radial;
  float arm=slShaftFrame(p,arc,alongArm,ventral,radial);
  axis=normalize(mix(axis,dot(axis,alongArm)<0.?-alongArm:alongArm,arm));
  float wing=smoothstep(.22,.46,p.x)*smoothstep(.53,.78,p.y)*(1.-smoothstep(-.22,-.12,p.z));
  float mottling=slGrain(p*12.+vec3(2.1,-.4,4.3));
  vec3 samplePos=p-vec3(-.16,.60,.22);
  vec4 grain=tissueNoise(samplePos,axis,35.,9.);
  // The finer creases split and rejoin the longer folds. Their gradients
  // follow the warp as well as the original muscle direction.
  vec3 drift=vec3(.010,-.008,.012);
  vec4 branch=tissueNoise(samplePos+drift*(grain.w-.5),axis,72.,21.);
  branch.xyz+=grain.xyz*dot(branch.xyz,drift);
  vec4 pores=tissueNoise(samplePos,axis,183.,109.);
  vec4 papilla=hideGrain(samplePos+drift*(branch.w-.5),axis);
  papilla.xyz+=branch.xyz*dot(papilla.xyz,drift);
  float gritH=.0021*(.43+.57*smoothstep(.29,.67,grain.w))*(1.-.77*wing);
  float ridge=grain.w+.21*(branch.w-.5)-.45;
  vec2 broad=hidePleat(ridge,.104);
  vec2 fine=hidePleat(branch.w+.13*(pores.w-.5)-.50,.085);
  float broadH=mix(.0046,.0025,arm)*(1.-.55*wing);
  float fineH=.00122*(.65+.35*mottling);
  vec3 wrinkled=broadH*broad.y*(grain.xyz+.21*branch.xyz)
               +fineH*fine.y*(branch.xyz+.13*pores.xyz);
  vec4 cords=mantleRelief(p,g),pad=mantleSculpt(p,g);
  // A contracting shaft buckles on its inner arc and stretches on its
  // outside. Follow that shaft's centreline, even where two arms cross.
  float twist=31.*arc+1.35*grain.w;
  float phase=217.*arc+103.*arc*arc+2.4*sin(twist)+3.6*grain.w+3.1*branch.w;
  float furrow=exp(-3.9*(1.-cos(phase)));
  float rim=exp(-2.1*(1.-cos(phase-.93)));
  float compressed=arm*(.14+.86*ventral)*smoothstep(.23,.68,.64*grain.w+.36*branch.w);
  float ringH=.00235*compressed;
  vec3 phaseGrad=(217.+206.*arc+74.4*cos(twist))*alongArm
                 +(3.24*cos(twist)+3.6)*grain.xyz+3.1*branch.xyz;
  vec3 ringSlope=ringH*(3.9*furrow*sin(phase)-.86*rim*sin(phase-.93))*phaseGrad;
  // The skin stretched over the crest splits lengthwise. The banks fray
  // into shorter wrinkles where they pass behind the leading hood.
  float hood=(1.-smoothstep(-.17,.045,p.x))*smoothstep(.63,.78,p.y);
  float seamHeight=0.,seamLip=0.,crownInk=0.;
  float folded=(1.-smoothstep(-.11,.04,p.x))*smoothstep(.16,.32,p.z)*
    smoothstep(.46,.62,p.y)*(1.-.87*arm);
  folded*=smoothstep(.72,1.21,length(slOrbit(p).xy/vec2(.104,.073)));
  float crossCut=0.,crossBank=0.,wristPad=0.;
  vec3 creaseSlope=vec3(0.);
  vec3 seamSlope=vec3(0.);
  if(hood>.001){
    vec3 crownAxis=normalize(vec3(.82,.47+.19*p.x,-.32+.53*(p.y-.76)));
    vec4 strand=tissueNoise(samplePos+drift*(branch.w-.5),crownAxis,65.,8.);
    strand.xyz+=branch.xyz*dot(strand.xyz,drift);
    vec2 crease=hidePleat(strand.w+.22*grain.w-.62,.12);
    float rise=hood*(.0036+.0023*mottling);
    seamHeight=rise*crease.x;
    seamSlope=rise*crease.y*(strand.xyz+.22*grain.xyz);
    vec4 split=tissueNoise(samplePos+.009*strand.w*vec3(.4,-.7,.3),crownAxis,108.,11.);
    vec2 cut=hidePleat(split.w+.20*strand.w-.55,.118);
    seamSlope+=.00115*hood*cut.y*(split.xyz+.20*strand.xyz);
    crownInk=hood*clamp(-.72*crease.x-.36*cut.x,0.,1.);
    seamLip=hood*smoothstep(.18,.75,crease.y*.10)*smoothstep(.34,.72,split.w);
  }
  if(folded>.001){
    vec3 h=p-vec3(-.31,.73,.36);
    vec3 u=vec3(.86,.46,-.23),w=vec3(-.45,.84,.28);
    float x=dot(h,u),y=dot(h,w)+1.12*h.x*h.x-.72*h.x*h.z;
    w+=vec3(2.24*h.x-.72*h.z,0.,-.72*h.x);
    float sweep=31.*x+12.*y;
    float twist=48.*x-17.*y+.37*sin(sweep);
    vec2 q=vec2(17.*x+.37*sin(29.*y),62.*y+1.25*sin(sweep)+.36*sin(twist));
    vec3 gradX=17.*u+10.73*cos(29.*y)*w;
    vec3 gradY=62.*w+1.25*cos(sweep)*(31.*u+12.*w)+
      .36*cos(twist)*(48.*u-17.*w+.37*cos(sweep)*(31.*u+12.*w));
    vec3 split=slipCrease(q);
    float sd=split.z,wid=.075+.047*mottling;
    float trench=exp(-sd*sd/(wid*wid));
    float bevel=(sd-1.72*wid)/(1.26*wid);
    float bank=exp(-bevel*bevel);
    float extent=folded*(.31+.69*smoothstep(.60,.76,p.y))*(.16+.84*smoothstep(.10,.65,abs(split.y)))*
      (.32+.68*smoothstep(.23,.72,.58*grain.w+.42*branch.w));
    crossCut=extent*trench;crossBank=extent*bank;
    float slope=2.*sd/(wid*wid)*trench-.78*bevel/(1.26*wid)*bank;
    creaseSlope=.0011*extent*slope*(gradX*split.x+gradY*split.y);
    // Transverse wrinkles stop and fork at the walls of the longer folds.
    vec3 crossAxis=normalize(vec3(-.44,.78,.34));
    vec4 crossField=tissueNoise(h+.006*grain.w*vec3(.3,-.6,.5),crossAxis,43.,12.);
    vec2 wrinkle=hidePleat(crossField.w+.16*branch.w-.57,.115);
    float crossed=folded*smoothstep(.29,.71,grain.w)*(1.-smoothstep(.50,.78,branch.w))*
      (1.-smoothstep(.30,.64,split.z));
    creaseSlope+=.00118*crossed*wrinkle.y*(crossField.xyz+.16*branch.xyz);
    crossCut=clamp(crossCut-.54*crossed*min(wrinkle.x,0.),0.,1.);
    crossBank=max(crossBank,.76*crossed*smoothstep(.14,.78,wrinkle.y*.1));
  }
  // Wet patches retain the wide tissue folds but bridge the finest pores.
  vec3 large=.72*cords.xyz+.78*pad.xyz/(1.+.68*length(pad.xyz));
  large-=arm*.81*alongArm*dot(large,alongArm);
  large-=g*dot(g,large);
  float shaftInk=0.,shaftLip=0.;
  float scapula=smoothstep(-.18,.01,p.x)*(1.-smoothstep(.29,.49,p.x))*smoothstep(.015,.20,p.z);
  float fasciaInk=0.,fasciaLip=0.,soaked=0.,freckles=.5;
  vec3 strings=vec3(0.);
  if(arm>.001){
    vec3 right=normalize(cross(vec3(.05,0.,1.),alongArm)),front=cross(alongArm,right);
    float radius=max(length(radial),.008);
    vec2 ring=vec2(dot(radial,right),dot(radial,front))/radius;
    vec3 crossArm=cross(alongArm,radial/radius);
    float ramp=clamp((arc-.08)*5.,0.,1.);
    float crimp=ramp*ramp*(3.-2.*ramp);
    float wind=.19*sin(10.5*arc)+.33*arc+.12*crimp*sin(24.*arc+.76);
    ring=mat2(cos(wind),sin(wind),-sin(wind),cos(wind))*ring;
    vec4 bundle=shaftStrand(ring,arc,3.8,4.2,1.);
    vec4 thread=shaftStrand(ring,arc,8.8,9.2,2.);
    vec4 skinGrain=shaftStrand(ring,arc,22.,84.,4.);
    freckles=skinGrain.w;
    vec2 cord=hidePleat(bundle.w+.14*thread.w-.51,.14+.038*crimp);
    vec2 slit=hidePleat(thread.w+.19*bundle.w-.57,.11);
    float twistRate=2.*cos(10.5*arc)+.33+2.88*crimp*cos(24.*arc+.76)+
      3.6*ramp*(1.-ramp)*sin(24.*arc+.76);
    vec2 grade=.030*cord.y*(bundle.xy+.11*thread.xy)+.009*slit.y*(thread.xy+.19*bundle.xy);
    grade+=.0029*(skinGrain.w-.27)*skinGrain.xy*smoothstep(.011,.034,radius);
    strings=arm*(crossArm*grade.x+alongArm*(grade.y+grade.x*twistRate)*radius);
    // Short oblique compression lines end at the next longitudinal bundle.
    float flex=arm*(.30+.59*ventral)*smoothstep(.28,.68,bundle.w)*(1.-smoothstep(.35,.73,thread.w));
    float slack=172.*arc+3.7*ring.x+2.3*thread.w;
    float crease=exp(-2.9*(1.-cos(slack)));
    strings+=alongArm*(.00142*flex*2.9*crease*sin(slack)*172.);
    float drape=17.*arc+1.8*ring.y;
    float pressure=322.*arc+133.*arc*arc+4.5*ring.x+1.8*ring.y+2.3*thread.w+1.36*sin(drape);
    float roll=exp(-1.85*(1.-cos(pressure)));
    float shortFold=arm*smoothstep(.18,.70,bundle.w+.19*thread.w)*
      smoothstep(.09,.67,.46+.44*ring.y+.17*skinGrain.w);
    float foldId=floor(pressure/6.283185+.5);
    float end=slHash(vec3(foldId,12.3,7.7));
    float side=ring.x*cos(6.283185*end)+ring.y*sin(6.283185*end);
    shortFold*=(.20+.80*smoothstep(-.63,.65,side+.39*end))*(.55+.52*end);
    wristPad=shortFold*roll;
    strings+=alongArm*(.00148*shortFold*1.85*roll*sin(pressure)*(322.+266.*arc+23.12*cos(drape)));
    shaftInk=arm*clamp(-.76*cord.x-.31*slit.x,0.,1.)+.27*flex*crease;
    shaftLip=arm*smoothstep(.18,.75,cord.y*.12+.36*slit.y*.1);
  }
  if(scapula>.001){
    float drop=.72-p.y;
    vec3 chart=vec3(p.x+.27*drop+.61*drop*drop,p.z-.22*drop+.16*drop*drop,p.y);
    vec4 layers=tissueNoise(chart,vec3(0.,0.,1.),26.,5.8);
    vec2 contact=vec2((chart.x-.068)/.083,(p.y-.625)/.13);
    soaked=scapula*(1.-smoothstep(.19,1.57,length(contact)))*smoothstep(.18,.32,p.z);
    vec4 shreds=tissueNoise(chart+.003*layers.w*vec3(1.,-.6,.4),vec3(0.,0.,1.),118.,15.);
    vec2 rimFold=hidePleat(layers.w+.14*shreds.w-.54,.148);
    vec2 torn=hidePleat(shreds.w+.19*layers.w-.57,.123);
    vec3 grad=.0025*rimFold.y*(layers.xyz+.14*shreds.xyz)+.00076*torn.y*(shreds.xyz+.19*layers.xyz);
    strings+=scapula*vec3(grad.x,grad.z-grad.x*(.27+1.22*drop)+grad.y*(.22-.32*drop),grad.y);
    fasciaInk=scapula*clamp(-.83*rimFold.x-.25*torn.x,0.,1.);
    fasciaLip=scapula*smoothstep(.21,.82,rimFold.y*.125+.29*torn.y*.1);
  }
  large*=1.-.76*scapula;
  vec3 small=seamSlope+creaseSlope+wrinkled*(1.-.68*arm)*(1.-.47*scapula)+strings
            +ringSlope*(.16+.49*ventral)*smoothstep(.26,.72,grain.w)
            +gritH*papilla.xyz*(1.-.38*arm)+.00085*(pores.w-.15)*pores.xyz;
  small-=g*dot(g,small);
  float poreLOD=smoothstep(.04,.40,dot(g,v));
  float drop=.73-p.y,stripe=p.x+.29*drop+.62*drop*drop;
  vec3 bins=(stripe-vec3(.043+.03*drop,.162-.08*drop,.276-.11*drop))/vec3(.058,.056,.080);
  vec3 lobes=exp(-1.15*bins*bins);
  float muscle=clamp(dot(lobes,vec3(1.,.55,.39)),0.,1.);
  float gutter=scapula*(1.-muscle)*smoothstep(.26,.43,p.y);
  // The broad fascia rolls around each loaded belly; fine pores perturb that
  // continuous surface without making each individual fold a flat plate.
  float slope=dot(lobes,bins)/max(.14,lobes.x+lobes.y+lobes.z);
  vec3 dome=normalize(vec3(.88*slope+.08,1.78*(p.y-.58)-slope*(.28+1.14*drop),.83));
  float belly=scapula*smoothstep(.18,.53,g.z)*smoothstep(.24,.53,p.y)*(1.-smoothstep(.75,.82,p.y));
  vec3 macroNormal=normalize(mix(g,dome,.82*belly));
  vec3 n=normalize(macroNormal-large-small*mix(.45,.89,poreLOD));
  // Water drains along the larger creases; exposed pore walls break a
  // continuous highlight up into much smaller glints on the films between them.
  vec3 poreSlope=pores.xyz-g*dot(g,pores.xyz);
  vec3 filmN=normalize(macroNormal-large-small*mix(.32,.60,poreLOD)-.0028*poreSlope*poreLOD);
  reliefHeight=clamp(.66*cords.w+seamHeight+pad.w+broadH*broad.x+fineH*fine.x+ringH*(.41*rim-furrow)+gritH*papilla.w,-.025,.032);

  vec3 west=normalize(vec3(-.33,.67,-.67)),east=normalize(vec3(.11,.76,-.64));
  float left=hideLight(objectPoint,g,west,t),right=hideLight(objectPoint,g,east,t);
  float hollows=max(0.,.063-contactDistance(objectPoint+.079*g,t))*7.6
               +max(0.,.164-contactDistance(objectPoint+.210*g,t))*4.2;
  float cavity=exp(-2.45*hollows);
  float deep=smoothstep(.19,.88,-broad.x)*(.52+.48*smoothstep(.13,.85,-fine.x));
  float lip=smoothstep(.20,.82,broad.y*.07)*smoothstep(.27,.75,branch.w);
  vec3 orbit=slOrbit(p);
  vec2 eyeUV=orbit.xy-vec2(.003,-.005);
  eyeUV.y-=.19*eyeUV.x-2.9*eyeUV.x*eyeUV.x;
  float socket=(1.-smoothstep(.63,1.23,length(eyeUV/vec2(.045,.033))))*
    (1.-smoothstep(.010,.025,eyeUV.y))*smoothstep(.29,.36,p.z);
  // The pigmented dorsal mantle thickens over the skull. Softer tissue on
  // the hanging arms and the near scapula is thinner and transmits more skylight.
  vec3 headFrame=slSkullAxes(p);
  float dorsal=(1.-smoothstep(-.17,.07,p.x))*smoothstep(.60,.81,p.y);
  float cheek=smoothstep(.16,.33,p.z)*(1.-smoothstep(.54,.73,p.y))*(1.-smoothstep(-.34,-.15,p.x));
  float shoulder=smoothstep(-.19,.12,p.x)*(1.-smoothstep(.29,.58,p.x))*smoothstep(.02,.22,p.z);
  float flesh=max(cheek,shoulder);
  // The cheek wall beneath the supraorbital shelf sits in its penumbra.
  float underBrow=1.-smoothstep(.43,1.58,length((orbit.xy-vec2(-.026,-.014))/vec2(.061,.036)));
  underBrow*=smoothstep(.25,.35,p.z)*mix(1.,smoothstep(.49,.59,p.y),arm);
  float age=slGrain(vec3(headFrame.x*19.+grain.w,headFrame.y*31.,headFrame.z*23.)+vec3(4.,2.,5.));
  float stain=.48*mottling+.23*grain.w+.16*branch.w+.13*age;
  float pools=smoothstep(.36,.68,.38*stain+.29*pores.w+.38*grain.w+.16*lip-.11*deep);
  vec3 hide=mix(vec3(.022,.029,.026),vec3(.101,.118,.108),smoothstep(.25,.79,stain));
  hide*=mix(.76,1.19,pores.w)*(1.-.49*deep)*(1.-.42*pools)*(1.-.34*socket);
  hide*=(.96+.34*papilla.w)*(1.-.42*underBrow);
  hide*=mix(1.,.47+.17*age,dorsal);
  hide*=mix(vec3(1.),mix(vec3(1.20,1.26,1.23),vec3(1.62,1.70,1.68),arm),flesh);
  // Dark pigment persists inside compressed sets of folds. The high side
  // carries thicker, more opaque tissue than the recessed translucent wall.
  float innerFold=smoothstep(.22,.82,-fine.x)*(.29+.71*deep);
  hide*=mix(vec3(1.),vec3(.34,.42,.41),innerFold);
  float ringValley=.19*compressed*furrow;
  hide*=1.-.29*underBrow;
  hide*=(1.-.29*shaftInk)*(1.-.36*crownInk)*(1.-.23*ringValley);
  hide*=mix(vec3(1.),vec3(.93,.98,.97),shoulder)*(1.-.33*fasciaInk);
  float hemi=.25+.45*smoothstep(-.55,.91,n.y);
  float backA=max(0.,dot(n,west))*left,backB=max(0.,dot(n,east))*right;
  vec3 skim=normalize(vec3(-.60,.59,.53));
  float front=max(0.,dot(n,skim));
  // A break in the overhead cloud projects obliquely across the scapula.
  // Its footprint is fixed to the reef, so tissue moves through the light.
  vec3 cloud=normalize(vec3(-.09,.935,.34));
  vec2 ground=objectPoint.xz-objectPoint.y*cloud.xz/cloud.y;
  float aperture=1.-smoothstep(.42,1.64,length((ground-vec2(.107,.107))/vec2(.175,.115)));
  float cloudFill=aperture*cavity;
  float crestFill=max(dot(n,cloud),0.)*cloudFill;
  vec3 side=normalize(vec3(-.932,.30,.20));
  vec2 cut=objectPoint.yz-(objectPoint.x+.50)*side.yz/side.x;
  vec2 opening=vec2(.645,.352-.35*(cut.x-.645));
  float width=mix(.068,.049,smoothstep(.46,.65,cut.x));
  float windowLight=1.-smoothstep(.45,1.48,length((cut-opening)/vec2(.22,width)));
  float reveal=windowLight*cavity*(1.-.92*underBrow);
  if(reveal>.015) reveal*=hideLight(objectPoint,g,side,t);
  float crownShade=1.-.91*dorsal*smoothstep(.705,.875,p.y);
  float dampShade=(1.-.39*deep)*(1.-.22*ringValley);
  vec3 illumination=vec3(.86,.98,.97)*hemi*cavity*1.38
    +vec3(1.02,1.00,.92)*(backA*.83+backB*1.17)*crownShade
    +vec3(.87,.97,.97)*front*cavity*.66+vec3(.89,.96,.85)*crestFill*1.62
    +vec3(.94,.98,.96)*reveal*max(dot(n,side),0.)*mix(.70,8.5,smoothstep(.52,.696,p.y));
  // Diffuse transmission falls into shadow beneath the loaded folds.
  float backscatter=.12+.88*max(0.,dot(-g,west));
  vec3 scattered=vec3(.052,.064,.061)*flesh*backscatter*(.48+.52*age)*(.28+.72*cavity);
  vec3 leftSky=normalize(vec3(-.53,.83,-.17));
  vec3 shoulderSky=normalize(vec3(.77,.58,.23));
  // Wetness on the hood follows the rim and the two raised oblique banks.
  float crownSide=1.-smoothstep(.09,.48,dot(g,v));
  float cape=p.y-.62*(p.x+.39)+.23*(p.z-.35)+.009*(grain.w-.5);
  vec2 crownOffsets=(cape-vec2(.776+.046*(p.x+.42),.842-.086*(p.x+.36)))/vec2(.0068,.0062);
  vec2 crownBanks=exp(-crownOffsets*crownOffsets);
  float coating=clamp(.72*crownSide+.69*crownBanks.x+.55*crownBanks.y,0.,1.);
  coating*=.69+.31*smoothstep(.22,.69,branch.w);
  float cranial=hood*smoothstep(-.01,.54,-g.x)*coating;
  float crestEdge=0.,muscleEdge=0.;
  // Saltwater gathers on the two exposed scapular lips. The deep
  // interruption between them follows the change in surface depth.
  if(p.x>-.13 && p.x<.32 && p.y>.43 && p.y<.835 && p.z>.053){
    float w=.0022+.0019*grain.w;
    crestEdge=saltRidge(p,g,vec3(-.0695,.7224,.3252),vec3(-.0279,.7721,.2882),
      vec3(-.0062,.7700,.2404),vec3(.0321,.7709,.2271),w);
    crestEdge=max(crestEdge,saltRidge(p,g,vec3(.0390,.8155,.1040),vec3(.0826,.8027,.1088),
      vec3(.1341,.7990,.0684),vec3(.1771,.7704,.0775),.94*w));
    muscleEdge=saltRidge(p,g,vec3(0.043,0.671,0.341),vec3(0.024,0.641,0.402),
      vec3(-0.011,0.556,0.393),vec3(-0.051,0.498,0.373),1.04*w);
  }
  crestEdge*=.32+.68*smoothstep(-.059,.014,p.x);
  float exposed=scapula*muscle*smoothstep(.23,.69,g.z)*(.18+.48*cloudFill);
  float innerArm=arm*(.12+.88*ventral)*(1.-.89*underBrow);
  illumination+=vec3(.95,.98,.96)*((2.1*cranial+1.50*innerArm)*max(0.,dot(n,leftSky))+
     (1.75*exposed+1.64*soaked)*max(0.,dot(n,skim))*(1.-.45*fasciaInk))*cavity;
  hide*=(1.-.25*arm*(1.-ventral))*(1.-.22*scapula*(1.-soaked));
  hide*=1.-.76*gutter;
  hide*=1.-.53*hood*(1.-coating);
  float skyGap=exposed*soaked*(.05+.74*muscleEdge+.40*fasciaLip);
  if(skyGap>.018) skyGap*=hideLight(objectPoint,g,shoulderSky,t);
  vec3 skin=(hide*illumination+scattered)*dampShade;
  // Broken patches of brine catch the two openings in the real cloud deck.
  // The intervening rough hide scatters light over a much wider solid angle.
  float rough=mix(.56,.36,pools)+wing*.055;
  float sheen=wetReflection(filmN,v,west,rough,.15)*left*1.62
             +wetReflection(filmN,v,east,rough,.16)*right*2.55;
  sheen*=crownShade;
  sheen+=wetReflection(filmN,v,skim,rough+.022,.225)*cavity*.61;
  sheen+=wetReflection(filmN,v,cloud,rough*.93,.133)*cloudFill*(2.9+2.65*soaked);
  float streak=wetReflection(filmN,v,side,rough,.13)*reveal*9.0;
  streak+=wetReflection(filmN,v,skim,rough,.13)*shaftLip*cavity*(1.-underBrow)*16.;
  float runoff=smoothstep(.41,.66,.57*branch.w+.25*mottling+.18*pores.w+.09*papilla.w);
  float wetCover=mix(.085,1.08,pools)*(.71+.29*pores.w)*(1.-.57*deep);
  // Thin irregular films remain in the troughs; raised pads drain water.
  wetCover*=mix(.80+.34*lip,1.23,flesh)*(.81+.19*age);
  wetCover*=.13+1.28*runoff;
  // Brine beads on loaded fold banks and the outer rims of flexing shafts.
  float foldBank=max(lip*(1.-.76*arm),shaftLip);
  float bead=smoothstep(.12,.79,foldBank+.43*(1.-dot(filmN,g))+.18*runoff);
  wetCover*=mix(1.,.39+1.65*bead+.92*shaftLip*runoff,max(flesh,reveal));
  wetCover*=(1.-.64*underBrow)*(1.-.27*arm*(1.-ventral));
  wetCover+=.39*seamLip+.19*fasciaLip;
  wetCover+=.43*arm*(.18+.82*shaftLip)*smoothstep(.48,.76,freckles);
  float rearHide=smoothstep(-.1,.13,p.x)*smoothstep(.64,.74,p.y)*
    (1.-smoothstep(.11,.22,p.z))*(1.-wing);
  wetCover*=1.-rearHide*(.85-.37*crownSide);
  wetCover*=mix(1.,.045+.74*coating+.29*seamLip,hood);
  wetCover*=1.-.67*gutter;
  float filmBreak=smoothstep(.24,.76,.69*pores.w+.22*branch.w+.19*papilla.w);
  wetCover*=.24+1.22*filmBreak;
  float nv=max(0.,dot(filmN,v));
  float fresnel=.021+.979*pow(1.-nv,5.);
  vec3 reflected=reflect(-v,filmN);
  float sky=.065+.43*smoothstep(.08,.78,reflected.y);
  sheen=sheen/(1.+.76*sheen)+streak/(1.+.51*streak);
  wetCover*=1.-.53*scapula*(1.-soaked);
  skin+=vec3(1.,.990,.965)*(sheen+.30*fresnel*sky)*wetCover*(1.-.61*socket);
  // Overcast sky scatters across the exposed membrane under the upper lid.
  float eyeSky=.38+.62*smoothstep(-.55,.52,reflect(-v,g).y);
  skin=mix(skin,vec3(.026,.035,.032)*eyeSky,.70*socket);
  // The nasal fold reflects a strip of overcast sky above its buried corner.
  vec2 bank=orbit.xy-vec2(-.032,.019);
  bank.x-=.61*bank.y+5.2*bank.y*bank.y;
  float bankWet=(1.-smoothstep(.31,1.06,length(bank/vec2(.027,.049))))*
    smoothstep(.012,.044,orbit.z)*(1.-socket);
  float lidSky=.21+.79*max(dot(filmN,normalize(vec3(-.73,.59,.34))),0.);
  skin+=vec3(.17,.18,.17)*bankWet*lidSky*(.35+.65*runoff);
  // A thick upper lid continues the side of the forehead. Veiled skylight
  // reaches this swelling while the narrow opening beneath it stays in shade.
  vec2 lidPad=orbit.xy-vec2(.003,.031);
  lidPad.y-=.27*lidPad.x-2.6*lidPad.x*lidPad.x;
  float lidFlesh=(1.-smoothstep(.38,1.28,length(lidPad/vec2(.074,.033))))*
    smoothstep(.010,.035,orbit.z)*(1.-.95*socket);
  float grainDamp=.50+.50*smoothstep(.23,.77,.58*papilla.w+.42*pores.w);
  skin+=vec3(.068,.076,.069)*lidFlesh*(.53+.47*lidSky)*grainDamp;
  // The lower membrane edge emerges for a short stretch by the temporal
  // corner. A soaked fold breaks its reflection before it reaches the nose.
  float edgeCourse=orbit.y+.034-.20*orbit.x-6.4*orbit.x*orbit.x;
  float lowerTurn=(1.-smoothstep(.002,.012,abs(edgeCourse)))*
    smoothstep(-.028,.006,orbit.x)*(1.-smoothstep(.032,.054,orbit.x))*
    smoothstep(.017,.042,orbit.z);
  skin+=vec3(.042,.050,.046)*lowerTurn*(.12+.88*smoothstep(.35,.76,.43*pores.w+.57*branch.w))*(.38+.62*lidSky);
  vec3 tissueDirection=axis;
  float wristEnd=arm*smoothstep(.085,.27,arc);
  float grainLight=fibreReflection(filmN,v,leftSky,tissueDirection,mix(vec2(.13,.28),vec2(.185,.35),wristEnd));
  float forward=arm*(.42+.58*smoothstep(.25,.75,grain.w))*(1.-.75*underBrow);
  float flankLight=0.;
  if(skyGap>.005){
    vec4 grainlet=tissueNoise(samplePos,axis,356.,244.);
    vec3 micro=grainlet.xyz-filmN*dot(filmN,grainlet.xyz);
    vec3 wetNormal=normalize(filmN-.0011*micro);
    float drops=smoothstep(.48,.78,.52*grainlet.w+.26*pores.w+.22*branch.w+.15*fasciaLip);
    flankLight=fibreReflection(wetNormal,v,shoulderSky,axis,vec2(.115,.225))*drops;
  }
  float line=grainLight*(forward*(.30+.70*ventral)*(.36+.82*shaftLip)+cranial*(.34+.85*seamLip))*11.5;
  line+=flankLight*skyGap*(.08+1.95*fasciaLip)*29.;
  float droplets=.34+.91*smoothstep(.24,.76,.51*pores.w+.30*papilla.w+.30*branch.w);
  droplets*=mix(1.,.66+.74*smoothstep(.28,.75,freckles),arm);
  skin+=vec3(.97,.99,.98)*(line/(1.+.46*line))*droplets*cavity;
  float saltBreak=.22+.78*smoothstep(.25,.78,.56*branch.w+.26*pores.w+.18*mottling);
  vec3 overhead=normalize(vec3(.27,.86,-.39));
  float ridgeLight=.28+.72*max(dot(n,overhead),0.);
  float wetCrest=crestEdge*ridgeLight*(.50+.50*smoothstep(-.12,.70,reflected.y));
  if(wetCrest>.025) wetCrest*=.29+.71*hideLight(objectPoint,g,overhead,t);
  float muscleLight=.22+.78*max(dot(n,skim),0.);
  float beadBreak=smoothstep(.37,.70,.30*grain.w+.31*branch.w+.39*pores.w);
  float skyMirror=smoothstep(-.05,.82,dot(reflected,normalize(vec3(-.21,.84,-.38))));
  float sideMirror=smoothstep(.16,.86,dot(reflected,shoulderSky));
  skin+=vec3(.92,.98,.97)*cavity*(6.8*wetCrest*(.09+.91*beadBreak)*(.20+.80*skyMirror)+
    2.5*muscleEdge*muscleLight*(.04+.96*beadBreak)*(.08+.92*sideMirror));
  float shelter=cavity*(1.-.81*underBrow);
  // The leeward walls receive weak reflected sky. Their bevels remain
  // distinguishable in the shadow of the crown and buccal folds.
  float facing=max(0.,dot(n,normalize(vec3(-.58,.69,.44))));
  float facet=clamp(.4+.64*dot(n,normalize(vec3(-.45,.62,.64))),0.,1.);
  skin*=1.-.36*crossCut;
  float cheekRoll=(1.-smoothstep(-.31,-.16,p.x))*(1.-smoothstep(.73,.83,p.y));
  skin+=vec3(.86,.96,.92)*folded*cavity*((.009+(.060+.035*smoothstep(.685,.729,p.y))*cheekRoll)*facet*(1.-.56*crossCut)+
    .088*crossBank*(.23+.77*facing));
  vec3 acrossPad=normalize(mix(filmN,g,.76));
  float satin=fibreReflection(acrossPad,v,skim,axis,vec2(.21,.31))*24.;
  skin+=vec3(.91,.98,.95)*wristPad*shelter*
    (.070*(.29+.71*max(dot(n,skim),0.))+satin/(1.+.88*satin));
  skin*=1.-.30*arm*(.26+.74*smoothstep(.06,.21,arc))*(1.-.68*wristPad);
  float velvet=arm*shelter*(.41+.59*max(dot(n,skim),0.))*(1.-.56*shaftInk);
  skin+=vec3(.045,.055,.052)*velvet;
  skin+=vec3(.034,.043,.039)*hood*(1.-.67*crownInk)*max(.14,dot(n,leftSky));
  float wrap=clamp(.27+.73*dot(macroNormal,normalize(vec3(-.28,.64,.72))),0.,1.);
  skin+=vec3(.89,1.,.95)*.215*scapula*cavity*wrap*(.18+.82*muscle)*(1.-.44*fasciaInk);
  skin*=1.-.58*gutter;
  // Parallel slips leave the curved anterior section and stretch down the
  // humerus. Their recessed side darkens while the exposed side holds brine.
  float descent=.73-p.y,course=p.x+.19*descent+.47*descent*descent;
  float traction=scapula*smoothstep(.25,.334,p.z)*smoothstep(.26,.44,p.y)*
    (1.-smoothstep(.619,.695,p.y))*(1.-smoothstep(.073,.126,abs(course-.084)));
  if(traction>.002){
    float row=floor(course/.022);
    float fold=0.,wet=0.,slope=0.;
    for(int i=-1;i<=1;i++){
      float lane=row+float(i),seed=slHash(vec3(lane,2.17,-.89)),phi=6.283185*seed;
      float bend=.0051*sin(17.*descent+phi)+.0018*sin(39.*descent+2.63*phi);
      float across=(course-(lane+.21+.58*seed)*.022-bend)/(.0028*(.77+.53*seed));
      float tip=smoothstep(.04,.59,.34+.32*sin(36.*descent+1.83*phi)+.42*branch.w);
      float hollow=exp(-across*across),rim=across-1.55;
      float bead=exp(-.78*rim*rim);
      fold=max(fold,hollow*tip);
      wet=max(wet,bead*tip*(.42+.58*seed));
      slope+=tip*(1.10*across*hollow-.48*rim*bead);
    }
    float torn=slGrain(vec3(86.*course-27.*descent,133.*descent+48.*course,15.*p.z));
    float pieces=smoothstep(.30,.75,.42*torn+.26*branch.w+.32*pores.w);
    float anterior=(course-.066-.055*descent)/.043;
    float middle=(course-.135-.11*descent)/.032;
    float mass=exp(-anterior*anterior),secondary=exp(-middle*middle);
    float peak=(descent-.106)/.048;
    float loading=.18+.76*mass+.22*secondary+2.04*mass*exp(-peak*peak);
    vec3 across=vec3(1.,-.19-.94*descent,0.);
    vec3 dampNormal=normalize(filmN-.52*slope*(across-filmN*dot(across,filmN)));
    float outer=max(dot(dampNormal,skim),0.);
    float mirror=smoothstep(-.16,.72,dot(reflect(-v,dampNormal),shoulderSky));
    float spray=smoothstep(.33,.73,.48*pores.w+.22*papilla.w+.28*torn+.17*branch.w);
    skin*=1.-traction*(.26+.49*fold);
    skin+=vec3(.88,.95,.92)*traction*sqrt(cavity)*loading*wet*
       (.37*(.15+.85*outer)+1.36*mirror*(.09+.91*pieces)*(.21+1.42*spray))*(.19+.81*pieces);
  }
  skin*=1.-.40*scapula*smoothstep(.606,.678,p.y)*smoothstep(.25,.334,p.z);
  // The moist cheek rolls inward under the orbit. Its two narrow rims cut
  // the recessed wall, leaving the eyelids and the depths in shadow.
  float buccal=smoothstep(-.53,-.43,p.x)*(1.-smoothstep(-.24,-.13,p.x))
    *smoothstep(.24,.36,p.z)*(.30+.70*smoothstep(.53,.65,p.y))*(1.-socket);
  float oblique=p.y+.30*(p.x+.37)-1.22*(p.x+.36)*(p.x+.36)+.12*(p.z-.36);
  vec2 cheekOff=(oblique-vec2(.596,.642+.14*(p.x+.38)))/vec2(.006,.008);
  vec2 cheekRims=exp(-cheekOff*cheekOff);
  float cheekWet=buccal*dot(cheekRims,vec2(.59,.41))*(.24+.76*max(dot(n,skim),0.));
  skin+=vec3(.31,.36,.34)*1.45*cheekWet*saltBreak*cavity;
  float cheekShelf=buccal*smoothstep(.48,.58,p.y)*(1.-smoothstep(.65,.71,p.y));
  float bounce=fibreReflection(filmN,v,skim,axis,vec2(.24,.37));
  skin+=vec3(.79,.86,.83)*cheekShelf*(.22+.58*lip)*saltBreak*cavity*
        min(.30,3.0*bounce);
  if(wing>.001){
    vec2 sheet=slPinionSheet(p.xy),span=sheet-vec2(.457,1.001);
    float drop=-span.y,spread=span.x,radial=length(span);
    float ribs=min(abs(spread-.41*drop),min(abs(spread-.98*drop)*.80,abs(spread-1.83*drop)*.62));
    float angle=atan(span.y,span.x);
    float frond=angle*(26.+9.*radial)+.59*sin(13.*angle+radial*20.)+3.1*branch.w;
    float vein=1.-smoothstep(.018,.14,abs(sin(frond)));
    float web=smoothstep(.007,.030,ribs)*smoothstep(.018,.085,radial);
    float transmitted=exp(-1.8*(.52+.72*vein+.65*(1.-web)+.55*(mottling-.34)));
    float incidence=abs(dot(g,east));
    vec3 membrane=wing*web*transmitted*(.20+1.05*incidence)*vec3(.238,.270,.245);
    // The web thins between the actual fingers; the bones block the sky.
    // Its finer creases branch from the bone and run out through the rents.
    float fall=1.103-p.y;
    float distal=smoothstep(.080,.20,fall)*(1.-smoothstep(.39,.47,fall))
                 *smoothstep(.385,.425,p.x);
    float gap=slFingerGap(p.xy),fingerWidth=.013-.006*smoothstep(.12,.36,fall);
    float bone=1.-smoothstep(.002,fingerWidth,gap);
    float radialAngle=atan(p.x-.391,max(.003,fall));
    float fibre=sin(radialAngle*(78.+19.*fall)+17.*fall+2.4*branch.w);
    float weft=smoothstep(.80,.995,abs(fibre))*(.43+.57*pores.w);
    skin*=1.-distal*(.59*bone+.22*weft);
    membrane*=mix(1.,(.75+.28*branch.w)*(1.-.91*bone)*(1.-.54*weft),distal);
    // Moist stretched hide still picks up the backlight between opaque
    // fingers. Only the facets that actually turn across an open tear glint.
    vec3 webNormal=normalize(vec3(.15,.11,1.));
    float cutSide=smoothstep(.30,.80,1.-abs(dot(g,webNormal)));
    float cloudy=smoothstep(.32,.69,.47*grain.w+.32*branch.w+.21*pores.w);
    float streaked=distal*(1.-bone)*(.35+.65*cloudy)*(.62+.38*abs(fibre));
    vec3 through=vec3(.084,.099,.092)*streaked*(.30+.70*incidence);
    vec3 edgeWet=vec3(.18,.21,.20)*distal*cutSide*(.16+.84*max(dot(g,west),0.))*(.36+.64*cloudy);
    skin+=membrane+through+edgeWet;
    if(p.y>1.080 && p.x<.464){
      // The cloud opening catches only the exposed curve of the horn and the
      // upper facet of its first joint as the viewing angle changes.
      float horn=(1.-smoothstep(.391,.414,p.x))*smoothstep(1.084,1.103,p.y);
      vec3 plateN=normalize(mix(g,n,.16));
      float glance=max(0.,dot(plateN,normalize(vec3(-.76,.54,.32))));
      float wet=pow(glance,5.)*(.71+.29*saltBreak);
      float rim=1.-smoothstep(.32,.91,max(0.,dot(plateN,v)));
      skin+=vec3(.53,.60,.58)*wet*rim*(.10+.90*horn);
    }
  }
  return skin*(1.+.22*flash)+vec3(.036,.044,.045)*flash*(.23+.77*backB);
}

// Predict the first plate on the tangent patch. A second exact material height
// is needed only when the ray runs along a bank which can hide the next fold.
float firstMantleFold(vec3 base,vec3 ray,vec3 normal,float time,float invGradient,float incidence){
  vec3 anchor=sleeperPose(base);
  vec4 plate=mantleSculpt(anchor,normal);
  float guess=clamp(-plate.w/incidence,-.078,.058);
  if(incidence>.64) return guess;
  float slope=dot(plate.xyz,ray);
  if(incidence>.38 && abs(plate.w)<.007 && abs(slope)<.5*incidence)return guess;

  // Only the part of a view ray tangent to the mantle crosses adjoining plates.
  // Walk from the eye inward through the raised side of the relief envelope.
  vec3 slide=ray+normal*dot(normal,-ray);
  float start=-min(.080,.031/incidence),last=start,prev=.031;
  float end=max(.002,guess+.004/incidence),hit=guess;
  for(int i=1;i<=3;i++){
    float at=mix(start,end,float(i)/3.);
    float h=mantleSculpt(sleeperPose(base+slide*at),normal).w;
    float gap=-at*incidence-h;
    if(gap<=0.){
      hit=mix(last,at,prev/max(.000001,prev-gap));
      break;
    }
    last=at;prev=gap;
  }
  // Check the predicted lip against the actual curved body and its complete
  // skin (rings and pores included) before evaluating outgoing radiance.
  vec3 point=base+ray*hit;
  float separation=contactDistance(point,time)*invGradient,height;
  sleeperSurface(point-normal*separation,normal,-ray,time,0.,height);
  return hit+clamp((separation-height)/max(.24,incidence+slope),-.015,.015);
}
` + SLEEPER_MEDIUM;
const FS_DAGON = PREC + VEIL_SPACE + `
// The broad back goes under at both ends. Its underside is a genuine opening
// through the whole body and the small torn ray stands in the water behind it.
float dgOval(vec3 p, vec3 r) {
  vec3 v=p/r;
  float k=length(v);
  return (k-1.)*max(k,.001)/max(length(v/r),.003);
}
float dgFin(vec3 p,float time){
  float flex=smoothstep(.018,.26,p.y);
  p.x-=.030*flex*sin(.37*time+.9*p.y);
  p.z+=.67+.13*p.x+.014*flex*sin(.43*time);
  float tip=.256, t=clamp((p.y+.03)/tip,0.,1.);
  float lead=-.11+.48*t+.08*t*t, trail=.54-.12*t;
  float cut=length((p.xy-vec2(.56,.194))*vec2(.85,1.))-.116;
  return max(max(max(lead-p.x,p.x-trail),max(-.12-p.y,p.y-tip)),max(abs(p.z)-mix(.059,.014,t),-cut));
}
float contactDistance(vec3 p,float t){
  float breath=sin(.106*t);
  p.y-=.011*breath;
  vec3 q=p;
  q.z+=.072*p.x+.048*p.x*p.x;
  float shoulder=exp(-2.9*(p.x+.42)*(p.x+.42));
  q.y+=.252+.15*p.x+.15*p.x*p.x-.088*shoulder+.032*sin(3.1*p.x+.8);
  q.z+=.083*shoulder-.043*sin(2.2*p.x);
  // A handful of long grooves follow the nape as it rounds into the sea.
  float shell=dgOval(q,vec3(1.69,1.075,.46));
  float crest=p.y+.093*p.x*p.x+.060*p.x+.145*p.z;
  float crestLine=exp(-abs(crest-.922)*37.)+.57*exp(-abs(crest-.862-.024*p.x)*53.);
  shell-=.014*crestLine*(1.-smoothstep(.95,1.58,abs(p.x)));
  vec2 a=vec2(p.x-.31+.13*q.z,p.y+.054+.026*p.x+.04*q.z);
  a.y+=.102*a.x+.069*a.x*a.x+.019*sin(4.2*a.x-2.7*q.z);
  float vault=(length(a/vec2(.637,.304))-1.)*.304;
  shell=max(shell,-vault);
  return min(shell,dgFin(p,t));
}
` + DAGON_MEDIUM;

const VS_PLANKTON = PREC + `
uniform mat4 uVP; uniform vec2 uSite; uniform float uT,uPixels,uLight;
out float vLight;
float rand(float id){return fract(sin(id)*43758.545);}
void main(){
  float i=float(gl_VertexID)+1.;
  vec3 p=vec3((rand(i*7.3)-.48)*39.,-.8-rand(i*5.7)*15.8,(rand(i*8.1)-.49)*54.);
  p.xz+=.42*vec2(sin(i+uT*.14),cos(i*.7+uT*.12));
  p.y+=.13*sin(i*.2+uT*.31);
  gl_Position=uVP*vec4(p+vec3(uSite.x,0.,uSite.y),1.);
  gl_PointSize=clamp(uPixels*(.010+.032*rand(i*3.11))/max(gl_Position.w,.3),1.,3.4);
  float across=p.x+.54*p.y-.13*p.z+10.;
  float shaft=exp(-.067*across*across);
  vLight=(.25+.75*rand(i*9.31))*(.26+1.12*shaft)*uLight*exp(-max(gl_Position.w,0.)*.028);
}`;
const FS_PLANKTON = PREC + `
in float vLight; out vec4 o;
void main(){vec2 p=gl_PointCoord*2.-1.;o=vec4(vec3(.32,.43,.25)*vLight*max(0.,1.-dot(p,p)),0.);}
`;

export {
  FS_DAGON, FS_PLANKTON, FS_RLYEH, FS_UNDERSEA, VS_PLANKTON, VS_VEIL, sleeperEye, sleeperNeck,
  sleeperSight
};
