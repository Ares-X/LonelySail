import { waistStations } from '../vessels/hull-geometry.js';
import { HAS_FLOAT } from '../render/context.js';
import {
  BOAT_SHADOW, GLSL_ANGWRAP, GLSL_COMMON, ND, NW, PREC, SURGE_WAVE, SWELL_BANDS, WIND_SET_END
} from './sky.js';
import { SHORE_WAVE_GLSL } from './shore-propagation.js';
import { SHADED_IMAGE } from './shore.js';

/* ---------- ocean ---------- */
// Two faces on a monohull, or the outer and inner faces of each canoe.
const bowHead = new Float32Array(4);
const PASSAGE_FRONTS=6, PASSAGE_WAVE_SPEED=17.5;
const STORM_WAVE_TRAINS=2, STORM_WAVE_SPACING=216, STORM_WAVE_WIDTH=14, STORM_WAVE_SPEED=11.6;
const OCEAN_UNI = SHORE_WAVE_GLSL + `
uniform vec4 uW[${NW + ND}]; // dir.x, dir.z, k, A
uniform vec4 uW2[${NW + ND}]; // horizontal steepness, bound harmonic, phase, wavelength
uniform float uSetBound;
uniform vec3 uPassageWater; // floating-origin XZ, activity
uniform vec3 uPassageHull; // travel direction and attached shoulder height
uniform vec4 uPassageFront[${PASSAGE_FRONTS}]; // emission XZ, radius, amplitude
uniform vec2 uPassageAxis[${PASSAGE_FRONTS}];
uniform vec4 uStormSwell[${STORM_WAVE_TRAINS}]; // travel direction, floating-origin phase, amplitude
// Pressure lip followed by a longer drawdown. Its height and derivative
// vanish continuously at both edges of a packet.
vec2 passageProfile(float a){
  float b=(a+1.35)*.64,lip=max(0.,1.-a*a),lee=max(0.,1.-b*b);
  return vec2(lip*lip*lip-.59*lee*lee*lee,6.*(.59*.64*b*lee*lee-a*lip*lip));
}
vec4 stormSwell(vec2 p,float age){
  vec4 result=vec4(0.);
  for(int i=0;i<${STORM_WAVE_TRAINS};i++){
    vec4 train=uStormSwell[i];
    if(train.w<=0.)continue;
    float phase=mod(dot(p,train.xy)+train.z+${STORM_WAVE_SPEED}*age+${STORM_WAVE_SPACING}.0*.5,
      ${STORM_WAVE_SPACING}.0)-${STORM_WAVE_SPACING}.0*.5;
    float a=phase/${STORM_WAVE_WIDTH}.0;
    if(a>1. || a< -3.)continue;
    vec2 profile=passageProfile(a)*train.w;
    result.x+=profile.x;
    result.yz+=profile.y*train.xy/${STORM_WAVE_WIDTH}.0;
    result.w=max(result.w,max(profile.x,0.)/${STORM_WAVE_WIDTH}.0);
  }
  return result;
}
// A heave of the submerged flank sheds a widening shoulder and a following
// drawdown. Return elevation, world-space gradient and lip steepness.
vec4 passageSwell(vec2 p,float age){
  vec4 result=stormSwell(p,age);
  if(uPassageWater.z<=0. || any(greaterThan(abs(p-uPassageWater.xy),vec2(2100.))))return result;
  vec2 fromBody=p-uPassageWater.xy, lateral=vec2(uPassageHull.y,-uPassageHull.x);
  float run=156.-dot(fromBody,uPassageHull.xy), across=dot(fromBody,lateral);
  if(run> -18. && run<355. && abs(across)<245.){
    // The submerged brow piles water against its flanks. The two shoulders
    // widen along the body, lose height and peel into the detached rolls.
    float span=65.+run*(.48-.00033*run), width=15.+.042*run;
    float a=(abs(across)-span)/width;
    float rise=clamp((run+18.)/70.,0.,1.),tail=clamp((run-152.)/203.,0.,1.);
    float lead=rise*rise*(3.-2.*rise),follow=1.-tail*tail*(3.-2.*tail);
    float amplitude=uPassageHull.z*lead*follow;
    vec2 profile=passageProfile(a);
    float slope=amplitude*profile.y/width;
    float edgeSlope=.48-.00066*run+.042*a;
    float along=uPassageHull.z*(6.*rise*(1.-rise)*follow/70.-lead*6.*tail*(1.-tail)/203.);
    result.x+=amplitude*profile.x;
    result.yz+=sign(across)*lateral*slope+uPassageHull.xy*(slope*edgeSlope-profile.x*along);
    result.w=max(result.w,amplitude*max(profile.x,0.)/width);
  }
  for(int i=0;i<${PASSAGE_FRONTS};i++){
    vec4 front=uPassageFront[i]; vec2 d=p-front.xy;
    float radius=front.z-${PASSAGE_WAVE_SPEED}*age;
    float width=24.+.014*radius, dist=sqrt(dot(d,d)+16.);
    float a=(dist-radius)/width;
    if(radius<=0. || a>1. || a< -3.)continue;
    vec2 profile=passageProfile(a);
    vec2 radial=d/dist, axis=uPassageAxis[i];
    float facing=dot(radial,axis), spread=.5+.5*facing;
    float amplitude=front.w*(.20+.80*spread*spread);
    float slope=amplitude*profile.y/width;
    result.x+=amplitude*profile.x;
    result.yz+=slope*radial+front.w*profile.x*.80*spread*(axis-facing*radial)/dist;
    result.w=max(result.w,amplitude*max(profile.x,0.)/width);
  }
  return result;
}
bool inWindSet(int i){return i>=${SWELL_BANDS} && i<${WIND_SET_END};}
// Sum-frequency bound waves rise where neighbouring crests meet, then dissolve
// as they disperse. sc holds the group's sine and cosine displacements in metres.
float boundSet(vec2 sc){return uSetBound*(.82*(sc.x*sc.x-sc.y*sc.y)-1.36*sc.x*sc.y);}
// Height and its phase derivative. The bound harmonic travels with its
// parent crest, sharpening the front and lengthening the rear shoulder.
vec2 waveProfile(float s,float c,float shape){
  return vec2(s+shape*(.82*(s*s-c*c)-1.36*s*c),
              c+shape*(3.28*s*c-1.36*(c*c-s*s)));
}
// Convert only the leading incoming band's elevation. Keep its horizontal
// particle map, including the inverse used for ship buoyancy, unchanged.
vec3 shoreSwell(vec2 q,float age,float lod,float harmonic){
  vec4 w=uW[0],b=uW2[0];
  vec2 field=shoreSwellControl(q,w.xy,w.w);
  if(field==vec2(0.))return vec3(0.);
  float phase=w.z*dot(w.xy,q)+b.z+sqrt(9.81*w.z)*age;
  float moved=phase+field.x,shape=b.y*harmonic;
  float correction=(1.+field.y)*waveProfile(sin(moved),cos(moved),shape).x-
    waveProfile(sin(phase),cos(phase),shape).x;
  return vec3(field,w.w*lod*correction);
}
// Position of the near-field mesh at contact. A positive age reconstructs a past wave phase.
vec3 nearWavePoint(vec2 q,float age){
  vec2 xz=q,packet=vec2(0.); float y=0.;
  y+=shoreSwell(q,age,smoothstep(1.,2.,uW2[0].w),smoothstep(2.,4.,uW2[0].w)).z;
  for(int i=0;i<${NW};i++){
    vec4 w=uW[i],b=uW2[i]; if(i==${SURGE_WAVE} && w.w==0.)break;
    float th=w.z*dot(w.xy,q)+b.z+sqrt(9.81*w.z)*age;
    float s=sin(th),c=cos(th),a=w.w*smoothstep(1.,2.,b.w);
    if(inWindSet(i))packet+=a*vec2(s,c);
    xz+=b.x*a*c*w.xy;
    float shape=b.y*smoothstep(2.,4.,b.w);
    y+=a*waveProfile(s,c,shape).x;
  }
  return vec3(xz.x,y+boundSet(packet)+passageSwell(xz,age).x,xz.y);
}
`;
// Each pressure wave starts at the intersection of the incident water and its
// own hull. The two canoes each have an inboard and an outboard shoulder.
const WAIST_SHEER=`
uniform float uWaistRise;
float waistRiseAt(float z){
  const vec4 ends=vec4(${waistStations.map(z=>z.toFixed(2)).join(',')});
  return uWaistRise*smoothstep(ends.x,ends.y,z)*(1.-smoothstep(ends.z,ends.w,z));
}`;
const BOW_WAVE = WAIST_SHEER + `
uniform mat4 uBoatInv; uniform vec4 uHullSize; uniform vec3 uBoatPos;
uniform vec4 uBowHead; uniform float uAftTaper;
vec2 wettedBeam(float z,float y,float L,float halfBeam){
  float t=clamp(2.*z/L,-1.,1.), depth=uHullSize.y;
  float beam=halfBeam*(t>0.?pow(max(0.,1.-t*t),.62):sqrt(max(0.,1.-uAftTaper*t*t)));
  float deck=(.62+.36*max(t,0.)*max(t,0.)+.08*max(-t,0.)*max(-t,0.))*depth+waistRiseAt(z);
  float keel=(-.62*(1.-pow(abs(t)*3.5/3.62,3.))-.02)*depth;
  float section=pow(clamp((y-keel)/(deck-keel),0.,1.),1./.85);
  return vec2(beam*pow(section*(2.-section),.30),smoothstep(-.07*depth,.12*depth,y-keel));
}
vec4 bowShoulder(vec3 p,float head,float L,float halfBeam){
  float run=.5*L-p.z;
  vec2 section=wettedBeam(p.z,p.y,L,halfBeam);
  if(head<.001)return vec4(0.);
  // The free crest wraps the immersed stem and peels away on each side.
  // It continues outside the wet planking, where section.y alone is zero.
  float stem=.5*L*min(1.,(3.62/3.5)*pow(clamp((p.y/uHullSize.y+.64)/.62,0.,1.),1./3.));
  float reach=min(.07*L,2.2*head), rounding=.13+.24*halfBeam;
  float radial=sqrt(p.x*p.x+rounding*rounding);
  float offset=.36*(p.z-stem-reach)+.933*(radial-rounding);
  float aft=max(0.,stem-p.z), widthFree=.095+.12*halfBeam+.035*aft;
  float qFree=offset/widthFree, curl=exp(-qFree*qFree);
  float freeEnd=1.-smoothstep(.66*L,1.18*L,aft);
  float freeHead=.90*head*freeEnd;
  float grad=-2.*qFree*curl*freeHead/widthFree;
  vec4 freeWave=vec4(freeHead*curl,grad*.933*p.x/radial,grad*.36,curl*freeHead/widthFree);
  head*=section.y;
  if(head<.001)return freeWave;
  float s=max(run,0.), x=abs(p.x), ridge=section.x+.045+.128*s;
  float width=.14+.16*halfBeam+.059*s, q=(x-ridge)/width;
  float lip=exp(-q*q), trough=exp(-1.5*(q-1.38)*(q-1.38));
  float rise=clamp((run+.10)/(.085*L+.08),0.,1.), fall=clamp((run-.15*L)/(.74*L),0.,1.);
  float start=rise*rise*(3.-2.*rise), end=1.-fall*fall*(3.-2.*fall);
  float envelope=start*end*head, profile=lip-.26*trough;
  float lateral=envelope*(-2.*q*lip+.78*(q-1.38)*trough)/width;
  float beamSlope=(wettedBeam(p.z+.09,p.y,L,halfBeam).x-section.x)/.09;
  float dz=-lateral*(beamSlope-.128-.059*q)+head*profile*
      (start*6.*fall*(1.-fall)/(.74*L)-end*6.*rise*(1.-rise)/(.085*L+.08));
  // A narrow seam clings to the wet planking all the way to the transom.
  float seamWidth=.065+.11*halfBeam+.012*s;
  float seam=(x-section.x-.026)/seamWidth, rail=exp(-seam*seam);
  float railHead=head*start*(1.-smoothstep(.91*L,1.015*L,run))*.53;
  float railSlope=-2.*seam*rail*railHead/seamWidth;
  return freeWave+vec4(envelope*profile+rail*railHead,(lateral+railSlope)*sign(p.x),
              dz-railSlope*beamSlope,lip*envelope/width+rail*railHead/seamWidth);
}
vec4 bowWave(vec3 p){
  float L=7.*uHullSize.z, halfBeam=1.12*uHullSize.x, gap=uHullSize.w;
  if(p.z>.66*L || p.z<-.72*L || abs(p.x)>gap+halfBeam+.46*L+1.6)return vec4(0.);
  if(gap<.01)return bowShoulder(p,mix(uBowHead.y,uBowHead.x,smoothstep(-.13,.13,p.x)),L,halfBeam);
  vec3 port=p-vec3(gap,0.,0.), star=p+vec3(gap,0.,0.);
  return bowShoulder(port,mix(uBowHead.y,uBowHead.x,smoothstep(-.13,.13,port.x)),L,halfBeam)
       + bowShoulder(star,mix(uBowHead.z,uBowHead.w,smoothstep(-.13,.13,star.x)),L,halfBeam);
}
uniform vec2 uSternHead;
float sternShoulder(vec3 p,float headL,float headR,float L,float halfBeam){
  float head=.5*(headL+headR);
  if(head<.002 || p.z>-.44*L || p.z<-3.39*L)return 0.;
  float aft=max(0.,-.44*L-p.z), x=abs(p.x);
  float sideHead=mix(headR,headL,smoothstep(-.20,.20,p.x));
  float fade=smoothstep(0.,.18*L,aft)*(1.-smoothstep(1.95*L,2.95*L,aft));
  vec2 trough=vec2(aft/(.32*L),x/max(.22,.88*halfBeam));
  vec2 jet=vec2((aft-.74*L)/(.48*L),x/max(.30,1.02*halfBeam+.14*aft));
  vec2 swell=vec2((aft-1.48*L)/(.52*L),x/max(.36,1.15*halfBeam+.18*aft));
  float axial=head*(-.22*exp(-dot(trough,trough))+.28*exp(-dot(jet,jet))-.11*exp(-dot(swell,swell)));
  float armX=.60*halfBeam+.3536*aft;
  float armW=.24+.22*halfBeam+.075*aft;
  float qArm=(x-armX)/armW, qTrough=qArm+1.15;
  float kelvin=.24*sideHead*(exp(-qArm*qArm)-.36*exp(-qTrough*qTrough))*smoothstep(.08*L,.55*L,aft);
  return (axial+kelvin)*fade;
}
float sternRelief(vec3 p){
  float L=7.*uHullSize.z, halfBeam=1.12*uHullSize.x, gap=uHullSize.w;
  if(p.z>-.44*L || p.z<-3.39*L || abs(p.x)>gap+halfBeam+1.45*L+2.4)return 0.;
  if(gap<.01)return sternShoulder(p,uSternHead.x,uSternHead.y,L,halfBeam);
  return sternShoulder(p-vec3(gap,0.,0.),uSternHead.x,uSternHead.x,L,halfBeam)
       + sternShoulder(p+vec3(gap,0.,0.),uSternHead.y,uSternHead.y,L,halfBeam);
}`;

const VS_OCEAN = PREC + OCEAN_UNI + BOW_WAVE + `
float curveDrop(vec2 rel){ return dot(rel,rel)*7.848e-8; }
layout(location=0) in vec3 aPos;
uniform mat4 uVP; uniform vec2 uCenter;
uniform vec4 uFoamLag[${NW}];
uniform vec2 uGaleSea;
out vec2 vPastCompression;
out vec3 vWorld,vPassageFace,vShoreSwell; out vec2 vXZ, vSetSlope; out float vH,vWindPuff;
uniform vec4 uGustWater; // periodic origin in metres, storm fraction, visible ripple response
layout(std140) uniform WindPatches { highp uvec4 uPatchGrid[1024]; };
vec2 windCell(ivec2 cell){
  ivec2 site=cell&ivec2(63);
  int i=64*site.y+site.x;
  return unpackSnorm2x16(uPatchGrid[i/4][i%4]);
}
float windPuffAt(vec2 xz){
  vec2 grid=(xz+uGustWater.xy)*.125, uv=fract(grid);
  ivec2 cell=ivec2(floor(grid));
  vec2 field=mix(mix(windCell(cell),windCell(cell+ivec2(1,0)),uv.x),
                 mix(windCell(cell+ivec2(0,1)),windCell(cell+ivec2(1,1)),uv.x),uv.y);
  return dot(field,vec2(1.,uGustWater.z));
}
void main(){
  vec2 xz=aPos.xy+uCenter; float sp=aPos.z;
  // A guard band surrounds the viewing frustum by the full displacement of
  // storm waves, and by more than one diagonal of each triangle.
  vec4 flatClip=uVP*vec4(xz.x,-curveDrop(aPos.xy),xz.y,1.);
  vec2 focal=vec2(length(vec3(uVP[0].x,uVP[1].x,uVP[2].x)),
                  length(vec3(uVP[0].y,uVP[1].y,uVP[2].y)));
  float guard=128.+3.*sp;
  if(any(greaterThan(abs(flatClip.xy),flatClip.ww+guard*(1.+focal)))){
    gl_Position=flatClip; return;
  }
  vPastCompression=vec2(0.);
  vec3 P=vec3(xz.x,0.,xz.y);
  vec2 packet=vec2(0.),gradSin=vec2(0.),gradCos=vec2(0.);
  vShoreSwell=shoreSwell(xz,0.,smoothstep(2.5*sp,5.*sp,uW2[0].w),smoothstep(5.*sp,10.*sp,uW2[0].w));
  P.y+=vShoreSwell.z;
  for(int i=0;i<${NW};i++){
    vec4 w=uW[i],w2=uW2[i];
    if(i==${SURGE_WAVE} && w.w==0.) break;
    if(w2.w<=2.5*sp)continue;
    float lod=smoothstep(2.5*sp,5.*sp,w2.w);
    float th=w.z*dot(w.xy,xz)+w2.z;
    float s=sin(th),c=cos(th),A=w.w*lod;
    // Trace two ages of breaking back to this moving water parcel. Each band
    // travels at its own speed, so a crossing crest can leave foam in its trough.
    if(uGaleSea.x>.001){
      vec4 lag=uFoamLag[i];
      vPastCompression+=w2.x*w.z*A*(s*lag.xz+c*lag.yw);
    }
    float harmonicLod=smoothstep(5.*sp,10.*sp,w2.w), bound=w2.y*harmonicLod;
    if(inWindSet(i)){
      vec2 sc=A*harmonicLod*vec2(s,c);
      packet+=sc; gradSin+=w.xy*(w.z*sc.y); gradCos-=w.xy*(w.z*sc.x);
    }
    P.x+=w2.x*A*w.x*c; P.z+=w2.x*A*w.y*c;
    P.y+=A*waveProfile(s,c,bound).x;
  }
  vec4 passage=passageSwell(P.xz,0.);
  vPassageFace=passage.yzw;
  P.y+=boundSet(packet)+passage.x;
  vec2 partials=uSetBound*(1.64*vec2(packet.x,-packet.y)-1.36*packet.yx);
  vSetSlope=partials.x*gradSin+partials.y*gradCos;
  vH=P.y; vXZ=xz;
  vec2 rel=P.xz-uBoatPos.xz;
  float bowRange=8.*uHullSize.z+uHullSize.w;
  float sternRange=26.*uHullSize.z+uHullSize.w;
  if(dot(rel,rel)<sternRange*sternRange && sp<1.6){
    vec3 local=(uBoatInv*vec4(P,1.)).xyz;
    float meshFade=1.-smoothstep(.6,1.6,sp);
    if(dot(rel,rel)<bowRange*bowRange) P.y+=bowWave(local).x*meshFade;
    P.y+=sternRelief(local)*meshFade;
  }
  vWorld=P;
  vWindPuff=windPuffAt(P.xz)*uGustWater.w*(1.-smoothstep(6.,24.,sp));
  P.y-=curveDrop(xz-uCenter);
  gl_Position=uVP*vec4(P,1.);
}`;

const TRENCH = `
// Metres relative to the fault. The height field includes two low, oblique
// ridges whose worn arrises rise out of the sediment on the near lip.
float trenchHash(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.0973,.1137));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float trenchNoise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(trenchHash(i),trenchHash(i+vec2(1,0)),f.x),
             mix(trenchHash(i+vec2(0,1)),trenchHash(i+1.),f.x),f.y);
}
// The lip is a pair of leaning, finite rock masses. Their cut faces move
// sideways with depth; a height field alone cannot show the undercut.
float trenchBevel(float a,float b,float radius) {
  float h=max(radius-abs(a-b),0.)/radius;
  return max(a,b)+.25*radius*h*h;
}
float trenchRock(vec3 p) {
  float back=clamp((-p.z+9.)/27.,0.,1.);
  float center=5.4-.17*p.z+.48*(p.y+12.)+1.15*sin(.14*p.z+.7);
  float width=mix(12.4,1.66+.53*smoothstep(-8.,-2.,p.y),back);
  float leftSide=p.x-center+width, rightSide=center+width-2.6*(1.-back)-p.x;
  float front=p.z+11.5+.27*p.x-.24*(p.y+8.);
  // Bound all possible fractures before evaluating their individual noise fields.
  float bankClearance=min(max(leftSide-5.1,front-3.1),rightSide-2.9);
  if(bankClearance>2.) return bankClearance;
  vec2 uv=vec2(p.z+.34*p.y,p.y-.37*p.z);
  // The softer interbeds recess beneath dipping slabs. Joints divide each
  // exposed bed into several blocks instead of scalloping the whole wall.
  float bedding=.34*p.y+.115*p.x+.074*p.z+.44*trenchNoise(uv*.14);
  float course=fract(bedding);
  float joint=trenchNoise(vec2(.24*p.z+.13*p.x,floor(bedding)));
  float ledge=(smoothstep(.03,.32,course)-course)*(.48+.83*joint);
  float tip=smoothstep(-5.,5.,p.x)*smoothstep(8.,18.,-p.z);
  float erosion=2.65*(trenchNoise(uv*.16)-.5)+.53*(trenchNoise(uv*.63)-.5);
  // At the nose a crossing fault truncates the horizontal beds. Its rounded
  // shoulder and lower planar spur dip at different angles into the opening.
  float shear=clamp(.22*(p.y+8.)-.077*(p.z+18.),-.83,1.48);
  float spur=max(-.62,1.19-.66*abs(p.y+.26*p.z+11.7))
            +.43*sin(.91*p.y+.24*p.z)+.28*sin(.41*p.y-.45*p.z);
  float left=leftSide-erosion-ledge*(1.-.93*tip)-tip*(shear+spur);
  // A slanting face cuts away the near end of the left buttress. The two
  // faces have different setbacks, leaving a broad forebay before the slit.
  left=trenchBevel(left,front+1.4*sin(p.x*.20)+1.83*trenchNoise(p.xy*.28)-1.24*ledge*(1.-tip),.71);
  float right=rightSide-erosion-ledge*(1.-.54*tip);
  vec2 crown=vec2(p.x+.32*p.z,p.z-.16*p.x);
  float relief=trenchNoise(crown*vec2(.19,.28))+.38*trenchNoise(crown*.73);
  float cap=min(-.12,-1.34+.93*sin(.15*p.x+.072*p.z)+.48*sin(.23*p.z-.08*p.x)+1.51*(relief-.69));
  float cut=clamp(.15*(p.x+18.)+.82*sin(.34*p.x)+1.05*(.68-relief),0.,5.1)*smoothstep(-24.,-10.,p.z);
  float rear=-p.z-25.+1.4*sin(.21*p.x)+tip*(.23*(p.y+9.)+.64*sin(.25*p.y+.17*p.x));
  float banks=min(trenchBevel(left,p.y-cap+cut,1.05),trenchBevel(right,p.y-cap,.67));
  return max(trenchBevel(banks,rear,.71),max(p.z-45.,abs(p.x)-46.));
}
float trenchShelf(vec2 p) {
  // The deposit tapers to zero beyond the far end of the shelf.
  if(p.y<=-15.)return 0.;
  float along=p.y-.32*p.x;
  float slips=trenchNoise(vec2(.34*along,6.))+ .44*trenchNoise(p*.78);
  float dip=p.x+.61*p.y;
  float a=1.-smoothstep(-.23,.16,dip+1.16+.28*sin(.43*along)+1.04*(slips-.72));
  float b=1.-smoothstep(-.20,.39,dip+7.4+.74*sin(.22*along-.6)+1.31*(slips-.72));
  float burial=trenchNoise(p*vec2(.21,.31));
  float end=smoothstep(-15.,-9.,p.y);
  float deposit=smoothstep(.23,.77,burial+.13*sin(.23*along));
  return end*(a*(.22+.40*slips)+b*(.08+.36*deposit))*(.76+.24*deposit);
}
float trenchClast(vec2 p,float seed) {
  vec2 cell=floor(p), f=fract(p)-.5;
  float size=trenchHash(cell+seed);
  if(size<=.36)return 0.;
  float turn=6.28*trenchHash(cell+seed+17.);
  f+=.46*(vec2(trenchHash(cell),trenchHash(cell+57.))-.5);
  vec2 q=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*f;
  q.y*=1.31+.62*size;
  float d=max(abs(q.x+.24*q.y),max(abs(q.y-.21*q.x),.72*abs(q.x-q.y)))/(.10+.14*size);
  float crown=min(.88-.82*q.x-.33*q.y,1.-.68*d-.32*d*d);
  return smoothstep(.36,.91,size)*max(0.,crown);
}
float trenchPebble(vec2 p) {
  float cobbles=trenchClast(p*.24+5.13,13.);
  float gravel=trenchClast(mat2(.85,.53,-.53,.85)*p*.77,42.);
  return .54*cobbles+.13*gravel;
}
float trenchFloor(vec2 p) {
  return -14.1-.074*p.x+.36*sin(.15*p.y+.12*p.x)+.58*(trenchNoise(p*.26)-.5)
         +trenchShelf(p)+trenchPebble(p);
}
// A second, submerged sill stands beyond the narrow opening. Its low
// crest screens the distant water as the observer moves past the first lip.
float trenchBanks(vec3 p) {
  float bank=trenchRock(p);
  if(p.z> -25.)return bank;
  float strike=p.x+.28*p.z;
  float crest=-11.75+.96*sin(.22*strike)+1.62*trenchNoise(vec2(.22*strike,.12*p.z));
  float face=p.z+35.2+.19*(p.x-9.)+.41*(p.y+11.)+1.20*sin(.31*strike);
  return min(bank,trenchBevel(face,p.y-crest,.47));
}
float trenchField(vec3 p) {
  float bedClearance=p.y+11.15+.074*p.x;
  if(bedClearance<1.) bedClearance=p.y-trenchFloor(p.xz);
  return min(trenchBanks(p),bedClearance);
}
float trenchFractal(vec2 uv) {
  return .56*trenchNoise(uv)+.27*trenchNoise(2.11*uv+13.2)+.12*trenchNoise(4.29*uv-9.4)+.05*trenchNoise(9.1*uv+3.);
}
// Ridged, skewed cleavage planes give rough stone a different normal at
// hand scale than the metre-scale strata used by the silhouette.
float trenchCleavage(vec2 uv) {
  vec2 p=mat2(.85,.53,-.53,.85)*uv;
  float slip=trenchNoise(p*.56)*.74;
  float a=abs(fract(.83*p.y+.25*p.x+slip)-.5);
  float b=abs(fract(.61*p.x-.22*p.y+.63*trenchNoise(p*.84))-.5);
  return min(a*1.8,b)*(.62+.38*trenchNoise(p*2.9))+.16*trenchNoise(p*3.9);
}
float trenchWave(vec2 uv,float time) {
  uv+=.42*vec2(sin(uv.y*.54+time*.21),sin(uv.x*.69-time*.18));
  return .47*sin(.91*uv.x+.42*uv.y+time*.65)+.26*sin(-1.10*uv.x+1.67*uv.y-time*.91)
       +.15*sin(2.53*uv.x+.98*uv.y+time*.98)+.12*sin(-2.09*uv.x+3.47*uv.y-time*1.2);
}
// Refraction concentrates sun on the underside and onto submerged stone.
float trenchCaustic(vec2 uv,float time) {
  float a=trenchWave(uv,time),b=trenchWave(uv*1.31+vec2(2.4,7.1),time*.84);
  float ridge=abs(a+.42*b-.11);
  return exp(-ridge*ridge*160.)*(.36+.64*smoothstep(-.35,.65,b));
}
vec3 trenchLimb(float x,float time) {
  return vec3(x,-14.3+.51*x+1.04*sin(x*.28-time*.12),-29.3+.91*sin(.21*x-time*.09));
}
// Shafts and sunlit silt share the same openings at the wave surface.
float trenchSunGate(vec3 p,float t) {
  vec2 lightUV=p.xz+p.y*vec2(.57,-.17);
  float s=lightUV.x+.11*lightUV.y+.37*sin(lightUV.y*.29+t*.17);
  float shoulder=exp(-.020*(lightUV.y-1.2)*(lightUV.y-1.2));
  float lobe=exp(-.42*(s+13.8)*(s+13.8))+.79*exp(-1.28*(s+8.4)*(s+8.4))
            +.51*exp(-1.04*(s+18.9)*(s+18.9));
  float thread=s+13.1+.22*lightUV.y;
  float narrow=exp(-1.08*thread*thread-.043*(lightUV.y+5.)*(lightUV.y+5.));
  float aperture=lobe*(.14+.86*shoulder)+1.23*narrow;
  // Outside the three apertures even the brightest filament is below the display floor.
  if(aperture<.00001) return 0.;
  float ripple=trenchWave(lightUV*.45,t*.39)+.29*sin(dot(lightUV,vec2(.46,.73))-.23*t);
  float filament=exp(-21.*ripple*ripple);
  return aperture*(.39+1.30*filament)
          *(.59+.41*trenchNoise(lightUV*.45+t*.023));
}
// Return the front of a submerged tube and the chord visible through it.
vec2 trenchTube(vec3 ro,vec3 rd,vec3 a,vec3 b,float radius) {
  vec3 axis=b-a,w=ro-a;
  float ad=dot(axis,rd),aa=dot(axis,axis),dw=dot(rd,w);
  float u=clamp((dot(axis,w)-ad*dw)/max(.0001,aa-ad*ad),0.,1.);
  float t=u*ad-dw;
  vec3 offset=w+rd*t-axis*u;
  float chord2=radius*radius-dot(offset,offset);
  if(t<=0. || chord2<=0.) return vec2(1.e4,0.);
  float chord=sqrt(chord2);
  return vec2(t-chord/sqrt(max(.12,1.-ad*ad/aa)),chord/radius);
}
vec3 trenchRadiance(vec3 ro,vec3 rd,float time,float daylight,float weather,out float visibility,out float travel) {
  float day=clamp(daylight,0.,1.), storm=clamp(weather,0.,1.);
  float light=day*mix(1.,.49,storm), clear=1.-storm;
  vec3 deep=mix(vec3(.001,.006,.007),vec3(.009,.071,.071),light);
  float surface=rd.y>.002 && ro.y<0.?-ro.y/rd.y:1.e4;
  float stop=min(83.,surface);
  float first=0.;
  if(ro.y>.05 && rd.y<-.002) first=max(0.,(.05-ro.y)/rd.y);
  float hit=1.e4, prev=first;
  if(first<stop) {
    // Dipping layers can skim the ray for metres before the next solid face.
    // Shorten steps near a surface to retain thin tips above the cleft.
    float t=first;
    for(int i=0;i<124;i++) {
      float clearance=trenchField(ro+rd*t);
      float tolerance=.012+.00036*t;
      if(clearance<tolerance) {
        float lo=prev,hi=t;
        for(int j=0;j<6;j++) {
          float m=.5*(lo+hi);
          if(trenchField(ro+rd*m)>tolerance) lo=m; else hi=m;
        }
        hit=.5*(hi+lo);break;
      }
      prev=t;
      if(t>=stop) break;
      t=min(stop,t+clamp(.63*clearance,.16,3.1));
    }
  }
  float terminal=min(hit,surface);
  travel=min(terminal,83.);
  vec3 p=ro+rd*travel;
  // Blue-green open water beyond the cleft. The nearer fractured outcrops
  // occlude this distant light from either side of the surface.
  float exitLight=exp(-.012*abs(p.x-11.)-.018*max(0.,p.z+28.));
  float skyAccess=smoothstep(-.24,.24,rd.y);
  vec3 distant=mix(deep,mix(vec3(.006,.023,.027),vec3(.033,.56,.52),light),exitLight*(.13+.87*skyAccess));
  // The rift admits a wedge of skylight. The long lower sightline crosses
  // shaded water before reaching the distant sill.
  if(rd.z<-.02) {
    float sillDistance=(-25.-ro.z)/rd.z;
    if(sillDistance>0. && sillDistance<83.) {
      vec3 sill=ro+rd*sillDistance;
      float high=smoothstep(-13.,-.8,sill.y);
      float inlet=exp(-.13*abs(sill.x-.31*sill.y-13.2));
      distant=mix(deep,distant,.29+high*(.31+.58*inlet));
      distant+=vec3(.028,.16,.11)*day*inlet*(.19+.81*high);
    }
  }
  vec3 col=distant;
  visibility=0.;
  if(hit<stop) {
    vec2 e=vec2(.065,0.);
    vec3 n=normalize(vec3(trenchField(p+e.xyy)-trenchField(p-e.xyy),
                          trenchField(p+e.yxy)-trenchField(p-e.yxy),
                          trenchField(p+e.yyx)-trenchField(p-e.yyx)));
    float rockDistance=trenchBanks(p);
    bool wall=rockDistance<p.y-trenchFloor(p.xz);
    // Project each exposed rock face along its dominant normal so its grain
    // retains scale on roofs, frontal fractures and the near-vertical sides.
    vec3 an=abs(n);
    vec2 uv=p.xz;
    if(wall && an.y<max(an.x,an.z)) uv=an.x>an.z ? p.zy : p.xy;
    float coarse=trenchFractal(uv*.48),fine=trenchFractal(uv*3.2);
    float pix=clamp(travel*.0007,.007,.11);
    float grain=trenchNoise(uv*31.)*clamp(1.-pix*5.,.36,1.);
    vec3 bed;
    if(wall) {
      float layers=p.y*.85+.34*p.z+.35*p.x+1.8*coarse+.34*fine;
      float joint=abs(fract(layers)-.5);
      float split=abs(fract(.17*p.z-.34*p.y+.24*p.x+.72*coarse+.18*fine)-.5);
      float seams=mix(.62,1.,smoothstep(.008,.044,min(joint,split)));
      float fracture=smoothstep(.47,.71,trenchNoise(uv*.7+coarse))*smoothstep(.36,.59,fine);
      float chips=trenchCleavage(uv*3.4);
      float cutLight=clamp((chips-trenchCleavage(uv*3.4+vec2(.11,.19)))*2.65,-.37,.47);
      float bedding=.34*p.y+.115*p.x+.074*p.z+.44*trenchNoise(vec2(p.z+.34*p.y,p.y-.37*p.z)*.14);
      float damp=1.-.46*exp(-9.*fract(bedding));
      float facet=(.28+.65*coarse+.40*fine+.21*grain+.37*fracture+cutLight)*seams*damp;
      bed=mix(vec3(.034,.056,.056),vec3(.162,.174,.118),smoothstep(.42,.79,coarse+.13*fine))*facet;
    } else {
      float fines=trenchNoise(vec2(.46*p.x+.25*p.z,.19*p.z)-coarse*.46);
      float grains=.44+.67*fine+.42*grain+.19*fines;
      float ripples=.5+.5*sin(4.1*p.x+1.7*p.z+5.6*coarse+.7*sin(.7*p.z));
      float chip=smoothstep(.06,.22,trenchPebble(p.xz));
      bed=mix(vec3(.178,.188,.147)*grains*(.78+.40*ripples*smoothstep(.20,.69,fines)),
              vec3(.109,.126,.103)*(.66+.76*fine),chip);
    }
    // This is the reciprocal of the ray from the wave opening in trenchSunGate.
    // A diving overhang shades its own foot and the sediment immediately below.
    const vec3 incoming=vec3(-.490,.859,.146);
    float beamDepth=clamp(-p.y*.56,1.3,8.);
    float open=smoothstep(-.31,.48,trenchBanks(p+incoming*beamDepth));
    float incidence=max(0.,dot(n,incoming))*open;
    if(wall) incidence*=.33+.67*trenchFractal(uv*.27);
    float slant=trenchFractal(vec2(p.x+.48*p.y,p.z-.23*p.y)*.135+vec2(.011,-.006)*time);
    float beam=smoothstep(.27,.72,slant)*(.72+.28*cos(.65*p.x+.31*p.z+time*.16));
    vec2 tile=p.xz*1.63+vec2(.16,-.21)*p.y+vec2(fine,coarse);
    float cc=trenchCaustic(tile,time*.64)*smoothstep(.37,.72,coarse)*(.25+.75*fine);
    float opening=1.-.86*smoothstep(-6.,9.,p.x);
    float gate=trenchSunGate(p,time)*open;
    float waterDepth=max(-p.y,0.);
    vec3 sunBeam=exp(-waterDepth*vec3(.039,.025,.032));
    float lit=incidence*(.15+.70*beam+.98*cc*clear)*opening*(.40+.60*clear);
    vec3 albedo=bed*(vec3(.037,.116,.105)+light*(vec3(.054,.126,.108)+sunBeam*vec3(.89,1.15,.82)*lit));
    if(!wall) {
      float bedding=trenchShelf(p.xz);
      float lip=clamp((bedding-trenchShelf(p.xz+vec2(.31,.17)))*3.,0.,1.);
      albedo*=vec3(.60,.74,.67)*(1.-.27*smoothstep(.02,.26,trenchPebble(p.xz-vec2(.34,.18))));
      albedo+=bed*vec3(.83,1.02,.53)*light*(.20+.80*clear)*
              sunBeam*(gate*(.29+.83*incidence)+lip*(.16+.62*gate+.29*beam*open));
      albedo*=.62+.38*smoothstep(.02,2.6,rockDistance);
    }else{
      // Diffuse skylight grazes the high fracture, fades under its roof and
      // is increasingly filtered in the lower, submerged interbeds.
      albedo+=bed*sunBeam*light*(.11+.41*gate)*incidence;
    }
    // Settling silt thickens the long, low sightline to the foot of the rift.
    float bottomPath=smoothstep(15.,48.,hit)*(1.-smoothstep(-14.,-7.,.5*(p.y+ro.y)));
    vec3 transmittance=exp(-hit*(vec3(.037,.023,.027)+.009*storm+.013*bottomPath));
    vec3 haze=deep*vec3(.78,1.33+.20*storm,1.11)*(.52+.79*clamp((-p.z+6.)/40.,0.,1.));
    haze+=mix(vec3(.002,.013,.013),vec3(.015,.089,.073),light)*bottomPath*exitLight;
    col=mix(haze,albedo,transmittance);
    vec3 apertureGlow=mix(deep,distant,smoothstep(19.,35.,-p.z));
    col=mix(col,apertureGlow,smoothstep(39.,80.,hit));
    float recess=smoothstep(8.,26.,-p.z)*exp(-.16*abs(p.x-.32*p.y-13.));
    col+=vec3(.021,.112,.096)*light*recess*(.30+.70*smoothstep(-14.,-2.,p.y));
    visibility=1.-smoothstep(46.,78.,length(p.xz));
  } else if(surface<83.) {
    // The air window opens only on facets tilted toward the observer.
    // At grazing incidence the underside returns light already in the water.
    vec2 uv=mat2(.83,.55,-.55,.83)*p.xz*.53;
    vec2 tide=vec2(trenchNoise(uv*.19+time*.032),trenchNoise(uv*.22-vec2(.043*time,3.3)));
    uv+=1.6*(tide-.5);
    float wave=trenchWave(uv,time*.58);
    vec2 grad=vec2(trenchWave(uv+vec2(.11,0.),time*.58),trenchWave(uv+vec2(0.,.11),time*.58))-wave;
    grad=mat2(.83,-.55,.55,.83)*grad*(.46/.11);
    vec2 chopUV=mat2(.72,.69,-.69,.72)*p.xz*1.14+1.9*(tide-.5);
    chopUV+=vec2(-.093,.072)*time;
    vec2 cap=vec2(trenchNoise(chopUV),trenchNoise(chopUV+vec2(3.8,5.6)))-.5;
    vec2 ruffles=vec2(trenchNoise(2.67*chopUV+cap),trenchNoise(2.35*chopUV+.67*wave+6.))- .5;
    grad+=1.02*cap+.58*ruffles;
    vec3 interfaceN=normalize(vec3(-grad.x,1.,-grad.y));
    float cosI=clamp(dot(rd,interfaceN),0.,1.);
    float skyWindow=smoothstep(.617,.739,cosI);
    float glancing=smoothstep(.13,.65,cosI);
    float pool=trenchFractal(uv*.33+vec2(.028,-.012)*time);
    float glint=pow(max(0.,dot(normalize(rd+vec3(-.49,.859,.146)),interfaceN)),21.);
    vec3 reflected=mix(vec3(.011,.045,.046),vec3(.080,.23,.16),glancing*(.33+.67*pool));
    vec3 interfaceColor=reflected+skyWindow*(.43+.76*pool)*vec3(.57,.81,.63)
                        +glint*vec3(.21,.39,.25);
    vec3 haze=mix(deep*.86,distant,.19+.57*smoothstep(7.,36.,-p.z));
    float transmitted=exp(-surface*(.027+.013*storm))*smoothstep(.09,.40,rd.y);
    vec3 surfaceLight=mix(haze,interfaceColor*(.07+light)*mix(1.,.47,storm),transmitted);
    col=mix(surfaceLight,distant,smoothstep(49.,83.,surface));
  }
  // An arc passes behind the front buttresses. Only its intersection with
  // the narrow aperture is visible to an observer on the near shelf.
  float cycle=fract(time/113.+.305);
  float visit=smoothstep(.205,.292,cycle)*(1.-smoothstep(.352,.461,cycle))*smoothstep(.44,.83,storm);
  if(visit>.002) {
    vec2 closest=vec2(1.e4,0.);
    vec3 a=trenchLimb(-6.,time);
    for(int i=1;i<=7;i++) {
      float x=-6.+4.7*float(i);
      vec3 b=trenchLimb(x,time);
      vec2 slice=trenchTube(ro,rd,a,b,1.16+.25*sin(x*.29-time*.08));
      if(slice.x<closest.x) closest=slice;
      a=b;
    }
    float shadow=visit*smoothstep(.04,.72,closest.y)*smoothstep(0.,1.1,travel-closest.x);
    col=mix(col,mix(deep,distant,.13),shadow*.84);
    if(shadow>.5) travel=closest.x;
    visibility=max(visibility,shadow);
  }
  // Integrate scattered sunlight only to the first visible interface.
  // Nearby shaft segments reach the eye before the denser water at the sill.
  float stepM=travel/12., shafts=0.;
  for(int k=0;k<12;k++) {
    float along=stepM*(float(k)+.5);
    vec3 q=ro+rd*along;
    float gate=trenchSunGate(q,time);
    if(gate==0.)continue;
    float fines=.55+.45*trenchNoise(q.xz*.29+q.y*vec2(.15,-.19)+vec2(time*.024,0.));
    float extinction=exp(-along*(.038+.016*storm)+min(q.y,0.)*.039);
    shafts+=gate*fines*extinction;
  }
  col+=vec3(.34,.50,.30)*shafts*stepM*.109*light*(.32+.68*clear);
  return max(col,vec3(0.));
}
`;
const shoreEncoding={span:3.4, bedFloor:-9, bedRange:20, distanceRange:80};
// Metres on the undisturbed water grid. A visible incoming drop and the crest
// it raises select the same point and the same time, including across a rebase.
const RAIN_CONTACT = `
uint rainHash(uint v){
  v^=v>>16u;v*=0x7feb352du;v^=v>>15u;v*=0x846ca68bu;return v^(v>>16u);
}
float rainUnit(uint v){return float(rainHash(v)>>8u)*(1./16777216.);}
vec4 rainStrike(vec2 cell,float time,float period,uint salt){
  uvec2 c=uvec2(mod(cell,period));
  uint site=rainHash(c.x+4099u*c.y+salt);
  // The same site changes position and strength between successive showers.
  // Quantised rates complete integer sets of 16 strikes in the 256 s clock.
  float rate=(10.+float(site&7u))/16.,beat=mod(time,256.)*rate+rainUnit(site);
  uint drop=rainHash(site+113u*(uint(floor(beat))&15u));
  return vec4(.23+.54*vec2(rainUnit(drop+1u),rainUnit(drop+2u)),
              (fract(beat)-.43)/rate,rainUnit(drop+3u));
}
`;
// Displacement and slope of an eel's travelling wave, shared by the body and its shadow.
const EEL_SWIM = `
vec2 eelWave(float z,float time,float vigor){
  float tail=max(0.,.40-z),phase=12.*tail-4.5*time;
  float amplitude=.060+.22*vigor;
  return vec2(amplitude*tail*sin(phase),-amplitude*(sin(phase)+12.*tail*cos(phase))*step(z,.40));
}
`;
const FS_OCEAN = PREC + EEL_SWIM + TRENCH + GLSL_ANGWRAP + GLSL_COMMON + OCEAN_UNI + BOW_WAVE + BOAT_SHADOW + RAIN_CONTACT + `
in vec2 vPastCompression;
in vec3 vWorld,vPassageFace,vShoreSwell; in vec2 vXZ, vSetSlope; in float vH,vWindPuff;
uniform float uSeaImage; // 1 while shading the single-sample image
// Relative metres retain precision as the simulation shifts its floating origin.
uniform vec4 uSeaArea[4],uFarSeaArea[4],uSeaShape[8];
uniform vec4 uInkBasin; // centre relative to the floating origin, reciprocal half-widths
float basinWeight(vec2 xz,vec4 area,vec4 shape){
  vec2 d=xz-area.xy;
  if(dot(d,d)>area.w*1.46) return 0.;
  vec2 p=vec2(dot(d,shape.xy),dot(d,vec2(-shape.y,shape.x))*shape.z);
  float heading=dot(p,p)<.0001 ? 0. : atan(p.y,p.x);
  float edge=1.+.12*sin(2.*heading+shape.w)+.07*sin(3.*heading-shape.w);
  return 1.-smoothstep(area.z,area.w,dot(p,p)/(edge*edge));
}
vec4 seaRegionAt(vec2 xz){
  vec4 w; for(int i=0;i<4;i++) w[i]=basinWeight(xz,uSeaArea[i],uSeaShape[i]); return w;
}
vec4 farSeaRegionAt(vec2 xz){
  vec4 w; for(int i=0;i<4;i++) w[i]=basinWeight(xz,uFarSeaArea[i],uSeaShape[i+4]); return w;
}
uniform vec3 uCamPos, uWaterCol, uSSSCol, uBioCol, uLanternPos, uLanternCol;
uniform float uDetail, uFoamTh, uFoamAmt, uStreak, uBio, uRain, uWaveH, uRough, uMirror, uWorldT;
uniform vec4 uTrail[40],uTrailBounds; uniform highp uvec4 uTrailFlow[10]; uniform float uTrailN;
uniform vec4 uIslA[6], uIslB[6], uIslC[6]; uniform float uIslN; uniform vec3 uShallow;
uniform highp sampler2DArray uShoreSurvey;
uniform int uSurveyLayer[6];
uniform vec4 uSchool[6]; uniform vec4 uWhale, uHookFish, uHookHeading, uWhaleImpact;
uniform float uWhaleGlow;
uniform vec2 uSwimmerLight; // visibility and signed flank turn
layout(std140) uniform SchoolPoses {
  vec4 uSchoolFish[60];    // relative XZ, heading, projected body length
  vec4 uSchoolStroke[60];  // depth, bank, tail phase, tail amplitude
  vec4 uSchoolFlank[6];    // species' back colour and half-width
  vec4 uSchoolBelly[6];    // belly colour and body height
};
uniform sampler2D uSwimmerMap;
uniform vec4 uSwimmerArea; // local XZ centre, inverse footprint, night visibility
uniform highp sampler2D uSeaFilm, uWaveDetail;
vec4 sampleWaveDetail(vec2 uv){ vec4 s=texture(uWaveDetail,uv); return ${HAS_FLOAT ? 's' : '(s-.5)*2.'}; }
float causticLight(vec2 sunFoot,vec2 wind,vec2 dx,vec2 dy){
  // The refracted light footprint already follows the wave normal. Both
  // scales advect a whole number of periods per wind wrap.
  const mat2 rotate=mat2(.79,-.61,.61,.79);
  vec2 u1=sunFoot*.150-wind*(68./4096.);
  vec2 u2=rotate*sunFoot*.210-wind*(65./4096.)+vec2(.37,.61);
  vec4 first=textureGrad(uSeaFilm,u1,dx*.150,dy*.150);
  vec4 second=textureGrad(uSeaFilm,u2+(first.rg-.5)*.035,rotate*dx*.210,rotate*dy*.210);
  // A neighbouring slope can disperse a focused ray. Break the dimmer
  // outlines where the two wave trains diverge, keeping the bright crossings.
  float web=smoothstep(.36,.83,first.b)*(.16+.65*second.a)
           +smoothstep(.43,.88,second.b)*(.12+.48*first.a);
  float nodes=smoothstep(.38,.78,first.b)*smoothstep(.38,.78,second.b)*1.55;
  return pow(clamp(web+nodes,0.,1.7),1.45);
}
uniform vec3 uDaySea; // daylight in fair seas, wind chop, overcast
uniform vec2 uWindDir,uWindTravel,uGaleSea; // developed wind sea, local storm
uniform highp sampler2D uSceneReflection; uniform mat4 uReflectionVP;
uniform vec2 uMirrorBlur; // mip levels of blur on every mirror sample; 1 when the mirror is the half-size target
uniform vec2 uTempleXZ; uniform float uTempleVis,uTrenchDay,uElderWeather;
out vec4 o;
uniform float uCoaming; uniform vec4 uBridgeDeck;
float hullHB(float z){ float t=z/3.5; return z>0.? 1.12*pow(max(1.-t*t,0.),.62) : 1.12*sqrt(max(1.-uAftTaper*t*t,0.)); }
vec4 trailFlowAt(int i){
  uint v=uTrailFlow[i/4][i%4];
  vec2 halfSpan=(vec2(float(v&255u),float((v>>8u)&255u))-128.)*(1.5*uHullSize.w/127.);
  return vec4(halfSpan,float((v>>16u)&255u)/127.5,float(v>>24u)/127.5);
}
struct SternTrack {vec2 offset,aft;float d2,age,speed,load,tip,asym;};
void closestEmission(inout SternTrack best,vec2 water,vec4 a,vec4 b,vec2 loadA,vec2 loadB,bool first,bool last){
  vec2 segment=b.xy-a.xy, rel=water-a.xy;
  float len2=dot(segment,segment);
  if(len2<.000064)return;
  float raw=dot(rel,segment)/len2, f=clamp(raw,0.,1.);
  vec2 offset=rel-f*segment;
  float d2=dot(offset,offset);
  if(d2>=best.d2)return;
  best.d2=d2;best.offset=offset;best.aft=segment*inversesqrt(len2);
  best.age=mix(a.z,b.z,f);best.speed=mix(a.w,b.w,f);
  vec2 loads=mix(loadA,loadB,f), normal=vec2(-best.aft.y,best.aft.x);
  best.load=mix(loads.y,loads.x,smoothstep(-.18,.18,dot(offset,normal)));
  best.asym=clamp(loads.x-loads.y,-1.2,1.2);
  float endDistance=((first?max(-raw,0.):0.)+(last?max(raw-1.,0.):0.))*sqrt(len2);
  best.tip=1.-smoothstep(.02,.41+.16*uHullSize.x,endDistance);
}
void shadeTrack(SternTrack h,float halfBeam,float L,float eddy,float grains,float cells,float fp,
                inout vec2 slope,inout float wake,inout float core,inout float foam,inout float scar){
  if(h.tip*h.load<.0005)return;
  vec2 normal=vec2(-h.aft.y,h.aft.x);
  float across=dot(h.offset,normal), travel=max(0.,h.speed*h.age+dot(h.offset,h.aft));
  float froude=h.speed/sqrt(9.81*L);
  float t=h.age;
  // Wind-relative hydrodynamics: headwind compresses/roughens wake froth, tailwind
  // elongates slick ribbons, and crosswind shears surface foam leeward of the bubble core.
  float alongWind=dot(uWindDir,h.aft);
  float crossWind=dot(uWindDir,normal);
  float windMag=clamp(uDaySea.y*.78+uGaleSea.x*1.15+smoothstep(.45,3.4,uWaveH)*.58,.05,1.55);
  float seaTurb=smoothstep(.18,1.35,windMag);
  float calmCoherence=1./(1.+.72*seaTurb*seaTurb);
  float headShear=max(0.,alongWind)*windMag;
  float tailRun=max(0.,-alongWind)*windMag;
  float emission=h.tip*h.load*(1.-smoothstep(10.5+1.4*tailRun,17.2+1.2*tailRun,t));
  float pace=smoothstep(.28,2.55,h.speed)*mix(.70,1.,smoothstep(.045,.28,froude));
  float signX=across>=0.?1.:-1.;
  // Outer/leeward quarter loading in a turn or heel builds a heavier shoulder wave and foam edge.
  float sideBias=clamp(1.+.30*h.asym*signX,.66,1.38);
  // A monohull sheds two shear layers where water leaves its quarters. Store
  // one centreline, then resolve both sides from the actual transom section.
  // The twin canoe already records a separate track for each float.
  float transom=halfBeam*sqrt(max(0.,1.-uAftTaper*.978*.978));
  float shoulder=uHullSize.w>.01 ? 0. : transom*(.55+.34*smoothstep(0.,L,travel));
  float baseSpread=.10+.23*halfBeam+t*mix(.072,.22,pace)*(1.+.22*seaTurb);
  float shedding=travel*(1.42-.40*pace)+5.4*eddy;
  float swirl=(eddy-.5)*(.15+min(t*.20,1.25))+.13*pace*min(t,2.3)*sin(shedding);
  // Deeper aerated bubble plume stays anchored to the water parcel while surface
  // foam drifts downwind under aerodynamic shear, visibly separating in crosswinds.
  float subAcross=across+swirl*.72-crossWind*windMag*t*.045;
  float surfAcross=across+swirl-crossWind*windMag*t*.21;
  float leeSide=sign(surfAcross)*crossWind;
  float surfSpread=baseSpread*(1.+.52*windMag*max(0.,leeSide)-.22*windMag*max(0.,-leeSide));
  float rSub=(abs(subAcross)-shoulder)/baseSpread;
  float rSurf=(abs(surfAcross)-shoulder)/max(.08,surfSpread);
  float ageDecay=exp2(-t*(.130+.048*headShear-.022*tailRun));
  float dye=exp(-rSub*rSub)*emission*pace*ageDecay;
  float surfEnv=exp(-rSurf*rSurf)*emission*pace*ageDecay*mix(1.,sideBias,.45);
  float rimOffset=abs(rSurf)-.82-.20*sin(shedding);
  float fringe=exp(-3.2*rimOffset*rimOffset);
  float pocket=smoothstep(.18,.84,grains+.24*sin(shedding+2.7*rSurf)+.30*(cells-.5));
  // Young transom jet is dense aerated froth; as it ages it drains into torn lace
  // while crosswind feathers leeward wisps off the downwind border.
  float young=exp2(-t*(.50+.16*headShear));
  float web=smoothstep(.20,.72,cells);
  float leeWisp=max(0.,leeSide)*windMag*smoothstep(.22,.78,cells+.22*(grains-.5))*.34;
  float laceOpen=smoothstep(mix(.10,.43,1.-young),mix(.62,.85,1.-young),cells*.66+grains*.34+.18*fringe+leeWisp);
  float bubbles=(young*(.48+.16*headShear)+(.15+.96*web)*laceOpen)*(.56+.44*fringe)*mix(.22,1.26,pocket);
  float jetFoam=surfEnv*bubbles;
  // Classic Kelvin wedge tan(19.47 deg)=0.3536 at displacement Froude numbers,
  // narrowing smoothly as 1/Fr for fast slender hulls (Rabaud & Moisy scaling).
  float aperture=mix(.3536,.235,smoothstep(.32,.85,froude));
  float wing=abs(across)-.58*halfBeam-aperture*travel;
  // Deep-water dispersion wavelengths: transverse lambda_T ~ 2*pi*U^2/g, divergent echelon wavelets.
  float lambdaT=clamp(.44+.46*h.speed*h.speed,.48,9.5);
  float lambdaD=clamp(.30+.22*h.speed*h.speed,.34,4.2)*(1.+.018*travel);
  float strength=smoothstep(.11,1.75,h.speed)*emission;
  // Oblique echelon Kelvin divergent cusp wavelets tilted at ~35.3 deg (sin=0.577, cos=0.816)
  // marching diagonally across the 19.47 deg V-arms, steepened on the wind-opposed arm.
  vec2 kDivDir=normalize(normal*signX*.816-h.aft*.577);
  float armVsWind=-dot(kDivDir,uWindDir);
  float windSteep=clamp(1.+.28*windMag*armVsWind,.74,1.38);
  float divCoord=.816*(abs(across)-.54*halfBeam)-.577*travel;
  float divPhase=(divCoord-.36*swirl)*(6.2831853/lambdaD)+.44*sin(.62*travel+5.1*eddy);
  float train=exp(-abs(wing)/max(.18,lambdaD*(wing>0.?.26:1.55)))*smoothstep(.04,.78,travel)
             *exp2(-t*mix(.66,.135,pace)*(1.+.52*seaTurb))*strength*calmCoherence*sideBias;
  float resD=1.-smoothstep(.17,.68,fp/lambdaD);
  float stokesDiv=sin(divPhase)+.26*sin(2.*divPhase);
  slope+=kDivDir*(stokesDiv*train*resD*mix(.14,.25,pace)*windSteep);
  // Curved transverse stern waves spanning between the two Kelvin arms behind the transom.
  float insideWedge=1.-smoothstep(-.25*lambdaD,.38*lambdaD,wing);
  float transDen=max(travel+.60*L,1.2);
  float transArc=travel+.19*(across*across)/transDen;
  float transPhase=transArc*(6.2831853/lambdaT)+.35*(eddy-.5);
  float resT=1.-smoothstep(.16,.66,fp/lambdaT);
  float transEnv=insideWedge*smoothstep(.14,1.05*L,travel)*exp2(-t*mix(.20,.46,seaTurb))*strength*calmCoherence;
  vec2 kTransDir=normalize(h.aft+normal*(.38*across/transDen));
  float stokesTrans=sin(transPhase)+.20*sin(2.*transPhase);
  slope+=kTransDir*(stokesTrans*transEnv*resT*mix(.075,.145,pace));
  // Breaking echelon cusp feathers (stronger on fast hulls and the wind-opposed arm).
  float ridge=pow(.5+.5*cos(divPhase),4.)*exp(-.82*wing*wing/(lambdaD*lambdaD));
  float cuspBreak=ridge*train*pace*(.07+.26*cells)*resD*(.85+.38*max(0.,armVsWind)*windMag);
  // The divergent bow crest is already outboard when it reaches the
  // transom. Continue it along the recorded course, including around a turn.
  float bowWing=abs(across+swirl)-(.35*L+.12+.24*halfBeam)-.3536*travel;
  float widthAtStern=.16+.15*halfBeam+.035*L+.037*travel;
  float atWing=bowWing/widthAtStern;
  float runout=emission*pace*exp2(-travel/max(2.,1.1*L))*sideBias;
  float rimWave=exp(-atWing*atWing)*runout;
  slope+=(normal*signX-h.aft*.3536)*(.62*atWing*rimWave)*resD*windSteep;
  float foamEdge=rimWave*(.12+.56*web+.28*pocket)*smoothstep(.18,.78,grains*.55+cells*.45);
  float wash=jetFoam+cuspBreak+foamEdge;
  foam=1.-(1.-foam)*(1.-clamp(wash,0.,.95));
  core=1.-(1.-core)*(1.-clamp(dye,0.,1.));
  // Aged central bubble scar damps fine wind-capillaries, leaving a silky wake ribbon.
  float scarCell=dye*smoothstep(.45,2.4,t)*(1.-.58*seaTurb)*(1.-.65*jetFoam);
  scar=max(scar,clamp(scarCell,0.,1.));
  wake=max(wake,max(core*young,train*.55));
}
float foamTex(vec2 p, float footprint){
  // periodic over 256m lattice with rotated octaves to avoid square-grid alignment
  float a=pnoise(p*.5+vec2(uWorldT*.05,0.),vec2(128.));
  float b=pnoise(mat2(2.,1.,-1.,2.)*p+vec2(0.,uWorldT*.11),vec2(256.));
  float c=pnoise(mat2(7.,-4.,4.,7.)*p,vec2(256.));
  // Keep the mean coverage when an octave is smaller than a screen pixel.
  b=mix(b,.5,smoothstep(.20,.55,footprint));
  c=mix(c,.5,smoothstep(.045,.16,footprint));
  return a*.5+b*.33+c*.17;
}
// A sparse, jittered volume seen through the gyre. Each depth refracts to
// its own bearing; unresolved specks conserve their area rather than flashing.
float gyreMotes(vec2 q,float pixel,float t,float seed){
  vec2 cell=floor(q), h=mod(cell,2048.)+seed;
  float rnd=hash12(h);
  vec2 center=.24+.52*vec2(hash12(h+5.1),hash12(h+19.7));
  vec2 off=fract(q)-center;
  float size=.017+.050*rnd*rnd, variance=size*size+min(.17,pixel*pixel*.12);
  float glow=size*size/variance*exp(-.5*dot(off,off)/variance);
  float pulse=.26+.74*(.5+.5*sin(t*(.29+.44*rnd)+rnd*53.))*(.5+.5*sin(t*(.29+.44*rnd)+rnd*53.));
  return glow*pulse*smoothstep(.73,.97,rnd)*(1.-smoothstep(.31,.95,pixel));
}
// Short sargassum fronds branch off a curved stipe in each raft. Once a
// branch is smaller than a pixel, the mat retains its mean optical coverage.
float algalFronds(vec2 water,float pixel){
  vec2 q=water*vec2(2.1,3.0), h=mod(floor(q),2048.);
  float seed=hash12(h+3.8);
  vec2 leaf=fract(q)-.5;
  leaf.y+=.18*(seed-.5)+.12*sin(leaf.x*4.+seed*5.);
  float reach=.24+.18*hash12(h+15.);
  float envelope=smoothstep(.0,.14,reach-abs(leaf.x));
  float branch=fract(leaf.x*4.6+seed);
  float pairs=abs(branch-.5)*2.;
  float width=(.018+.11*pairs*pairs)*envelope;
  float coverage=1.-smoothstep(-.008,.010+min(.06,pixel*.38),abs(leaf.y)-width);
  return mix(envelope*coverage,.13, smoothstep(.034,.17,pixel));
}
void main(){
  vec3 V=uCamPos-vWorld; float dist=length(V); V/=dist;
  // hide water inside hull
  vec3 hullLocal=(uBoatInv*vec4(vWorld,1.)).xyz;
  vec3 bl=vec3((abs(hullLocal.x)-uHullSize.w)/uHullSize.x,hullLocal.y/uHullSize.y,hullLocal.z/uHullSize.z);
  // Use the same heeled, immersed section for the contact shade and water cut.
  // A vertical wall covers half the incident hemisphere at its foot.
  bool insideHull=false;
  float blockedSky=0., wallGap=1000., wallTop=0.;
  if(abs(bl.z)<3.497 && bl.y<1.2 && abs(bl.x)<1.13+2.7*uHullSize.y/uHullSize.x){
    float t=bl.z/3.5, keel=-.62*(1.-pow(abs(bl.z)/3.62,3.))-.02;
    float deck=.62+max(t,0.)*max(t,0.)*.36+min(t,0.)*min(t,0.)*.08+waistRiseAt(hullLocal.z)/uHullSize.y;
    if(bl.y>keel && bl.y<deck+uCoaming){
      float hullT=pow(clamp((bl.y-keel)/(deck-keel),0.,1.),1./.85);
      float beam=hullHB(bl.z)*pow(max(hullT*(2.-hullT),0.),.30);
      insideHull=abs(bl.x)<beam*.977;
      wallGap=max(0.,abs(bl.x)-beam)*uHullSize.x;
      wallTop=(deck+uCoaming)*uHullSize.y;
      float height=max(.001,wallTop-hullLocal.y);
      float nearEnd=1.-smoothstep(3.1,3.497,abs(bl.z));
      float immersion=smoothstep(0.,.13,bl.y-keel);
      float lateral=1.-smoothstep(1.5,2.6,wallGap/uHullSize.y);
      blockedSky=.5*(1.-wallGap*inversesqrt(wallGap*wallGap+height*height))*nearEnd*immersion*lateral;
    }
  }
  // On a double canoe the spanned deck also screens skylight between the
  // floats. Its projected angular extent shrinks as the boat clears a trough.
  vec2 deckGap=max(vec2(abs(hullLocal.x)-uBridgeDeck.x,
                  max(uBridgeDeck.z-hullLocal.z,hullLocal.z-uBridgeDeck.w)),0.);
  bool nearBridge=uHullSize.w>0. && max(deckGap.x,deckGap.y)<2.6;
  float overhead=uBridgeDeck.y-hullLocal.y;
  if(nearBridge && overhead>0.){
    vec4 bounds=vec4(-uBridgeDeck.x,uBridgeDeck.x,uBridgeDeck.zw)-hullLocal.xxzz;
    vec4 projected=bounds*inversesqrt(bounds*bounds+overhead*overhead);
    float deckCover=.23*(projected.y-projected.x)*(projected.w-projected.z)*
                    (1.-smoothstep(1.5,2.6,max(deckGap.x,deckGap.y)));
    blockedSky+=deckCover*(1.-blockedSky);
  }
  vec2 xz=vXZ;
  vec4 localSea=seaRegionAt(vWorld.xz), farSea=farSeaRegionAt(vWorld.xz);
  // Wind roughness and rain progressively restore the open-ocean surface.
  float fairSea=(1.-smoothstep(.18,.88,max(uGaleSea.x,uGaleSea.y)))
                *(1.-smoothstep(.32,.86,uSkyFog));
  float glass=localSea.x*fairSea*(.43+.57*smoothstep(-.12,.095,uSunDir.y))*(1.-.50*uDaySea.y);
  float evening=localSea.y*fairSea*smoothstep(-.18,-.025,uSunDir.y)
               *(1.-smoothstep(.14,.46,uSunDir.y))*smoothstep(-.34,.37,uSunDir.x)*(1.-.82*uDaySea.z);
  float clearSea=localSea.w*uDaySea.x*fairSea;
  // The deep pocket follows the volcanic chain, tapering out into ordinary offshore water.
  vec2 basinOffset=vWorld.xz-uInkBasin.xy;
  vec2 basinUV=vec2(dot(basinOffset,vec2(.86,.51)),dot(basinOffset,vec2(-.51,.86)))*uInkBasin.zw;
  float inkWater=1.-smoothstep(.11,1.,dot(basinUV,basinUV));
  vec2 fw=fwidth(xz); float fp=max(length(fw),.002);
  // Each emission is tagged with the water parcel beneath the transom.
  // Interpolate the track on that material grid so crests carry old foam.
  vec2 bd=vWorld.xz-uBoatPos.xz, wakeSlope=vec2(0.);
  float halfBeam=1.12*uHullSize.x, hullLength=7.*uHullSize.z;
  float wake=0., wakeC=0., wakeFoam=0., wakeScar=0.;
  vec2 waterDx=dFdx(vWorld.xz), waterDy=dFdy(vWorld.xz);
  vec2 parcelDx=dFdx(vXZ), parcelDy=dFdy(vXZ);
  float ft=foamTex(xz,fp);
  if(uTrailN>1. && all(greaterThan(vXZ,uTrailBounds.xy)) && all(lessThan(vXZ,uTrailBounds.zw))) {
    SternTrack portTrack=SternTrack(vec2(0.),vec2(0.,-1.),1e9,0.,0.,0.,0.,0.);
    SternTrack starTrack=portTrack;
    bool twin=uHullSize.w>.01;
    vec4 fa=trailFlowAt(0);
    for(int i=0;i<39;i++){
      if(float(i+1)>=uTrailN)break;
      vec4 a=uTrail[i],b=uTrail[i+1],fb=trailFlowAt(i+1);
      if(b.z-a.z<=1.1){
        bool first=a.z<=uTrail[0].z+.008, last=float(i+2)>=uTrailN;
        if(twin){
          closestEmission(portTrack,vXZ,vec4(a.xy+fa.xy,a.zw),vec4(b.xy+fb.xy,b.zw),fa.zz,fb.zz,first,last);
          closestEmission(starTrack,vXZ,vec4(a.xy-fa.xy,a.zw),vec4(b.xy-fb.xy,b.zw),fa.ww,fb.ww,first,last);
        }else closestEmission(portTrack,vXZ,a,b,fa.zw,fb.zw,first,last);
      }
      fa=fb;
    }
    vec2 water=vXZ;
    float eddy=pnoise(water*.25+vec2(uWorldT*.016,4.3),vec2(64.));
    vec2 drainage=uWindDir*((eddy-.5)*.61+(ft-.5)*.39);
    vec2 foamUV=(water+drainage+vec2(eddy*.29,uWorldT*.048))*.375-uWindTravel*(34./4096.);
    vec4 film=textureGrad(uSeaFilm,foamUV,parcelDx*.375,parcelDy*.375);
    float grains=smoothstep(.29,.75,ft+.46*(eddy-.5)+.30*(film.a-.5));
    vec4 brokenFilm=textureGrad(uSeaFilm,foamUV*2.+film.rg*.08+vec2(.49,.12),parcelDx*.75,parcelDy*.75);
    vec4 fineFilm=textureGrad(uSeaFilm,foamUV*4.-brokenFilm.rg*.11+vec2(.17,.63),parcelDx*1.5,parcelDy*1.5);
    float cells=clamp(film.b*(.26+.92*brokenFilm.a)+.52*brokenFilm.b*fineFilm.a+.28*fineFilm.b+.10*film.a,0.,1.);
    shadeTrack(portTrack,halfBeam,hullLength,eddy,grains,cells,fp,wakeSlope,wake,wakeC,wakeFoam,wakeScar);
    if(twin)shadeTrack(starTrack,halfBeam,hullLength,eddy,grains,cells,fp,wakeSlope,wake,wakeC,wakeFoam,wakeScar);
  }
  // Evaluate against the incident surface, before the bow lifts it.
  float bowRange=8.*uHullSize.z+uHullSize.w;
  if(dot(bd,bd)<bowRange*bowRange){
    vec3 local=hullLocal-uBoatInv[1].xyz*(vWorld.y-vH);
    vec4 ridge=bowWave(local);
    vec2 port=vec2(uBoatInv[0].x,uBoatInv[2].x), fore=vec2(uBoatInv[0].z,uBoatInv[2].z);
    wakeSlope-=ridge.y*port+ridge.z*fore;
    float lip=smoothstep(.045,.42,ridge.w);
    // Fresh beads lie on displaced water parcels. The advancing crest
    // successively picks them up and leaves them behind along the planking.
    vec4 bubbles=textureGrad(uSeaFilm,vXZ*.50,parcelDx*.50,parcelDy*.50);
    float flecks=smoothstep(.32,.68,.51*ft+.49*bubbles.a+.33*bubbles.b);
    wakeFoam=max(wakeFoam,lip*(.17+.72*flecks));
    wake=max(wake,.54*lip);
  }
  // Grazing sunlight or moonlight can disappear behind the next wave.
  // Follow the same direct source used by the vessel's shadow map.
  vec3 key=uSunDir.y>=uMoonDir.y ? uSunDir : uMoonDir;
  float grazingKey=(1.-smoothstep(.22,.42,key.y))*smoothstep(-.018,.008,key.y);
  vec2 keyBearing=key.xz/max(.001,length(key.xz));
  vec3 upwaveSlope=vec3(0.);
  vec3 N=vec3(0.,1.,0.), oceanSwell=N; float jxx=1.,jzz=1.,jxz=0., shoulder=0.;
  for(int i=0;i<${NW};i++){
    vec4 w=uW[i],w2=uW2[i];
    if(i==${SURGE_WAVE} && w.w==0.) break;
    float lod=smoothstep(1.5*fp,5.*fp,w2.w);
    float th=w.z*dot(w.xy,xz)+w2.z; float s=sin(th),c=cos(th);
    float kA=w.z*w.w*lod, qk=w2.x*kA*s;
    float bound=w2.y*smoothstep(5.*fp,10.*fp,w2.w);
    float dh=kA*waveProfile(s,c,bound).y;
    N.x-=w.x*dh; N.z-=w.y*dh; N.y-=qk;
    if(grazingKey>.001){
      // Exponentially average the rise toward the light over three reaches.
      // For sin(phase+k*x), that slope is k*(cos(phase)-k*r*sin(phase))/(1+(k*r)^2).
      float along=dot(w.xy,keyBearing);
      vec3 q=(w.z*along)*vec3(.85,3.6,16.);
      upwaveSlope+=kA*along*(c-q*s)/(1.+q*q);
    }
    if(i==${SWELL_BANDS-1}) oceanSwell=N; // incoming swell train, before local wind waves
    jxx-=qk*w.x*w.x; jzz-=qk*w.y*w.y; jxz-=qk*w.x*w.y;
    // At an earlier phase the crest was here. Streaks of spent foam remain down its back.
    shoulder+=w2.x*kA*(.39*s+.92*c);
  }
  // The advected puff ruffles short waves ahead of the boat. Swell and
  // emitted wake keep their energy as the front passes through them.
  float gust=.5+.5*clamp(vWindPuff,-1.,1.);
  float catspaw=smoothstep(.08,.68,vWindPuff);
  float capillary=uDetail*mix(.55,1.73,smoothstep(.19,.83,gust));
  vec2 chopUV=xz*.25-uWindTravel*.0625;
  vec2 warp=vec2(pnoise(chopUV,vec2(64.)),pnoise(chopUV+22.7,vec2(64.)))-.5;
  vec2 rotChop=mat2(1.,1.,-1.,1.)*chopUV;
  vec2 warp2=vec2(pnoise(rotChop+vec2(7.3,13.1),vec2(64.)),pnoise(rotChop+vec2(31.7,5.9),vec2(64.)))-.5;
  // In light air the first short ripples appear in separate wind patches.
  // A passing swell and the disturbed water behind the boat stay mobile.
  float lightAir=uDaySea.x*(1.-smoothstep(.33,.87,uDaySea.y))*(1.-max(glass,evening));
  float breath=smoothstep(.006,.24,uDaySea.y)
              *smoothstep(.38,.62,gust+.36*warp.x+.13*warp.y);
  float windSkin=mix(1.,.07+1.76*breath,lightAir);
  // Falling rain dissipates the short wind waves fastest in the absence of
  // a strong wind. The longer waves and the separate impact rings survive.
  float beaten=uRain*(1.-.88*uStreak);
  capillary*=windSkin*(1.-.50*beaten);
  float J=jxx*jzz-jxz*jxz;
  // The two horizontal tangents shear across each other where a crossing sea folds.
  // The change in the actual mesh elevation includes both the refracted
  // phase gradient and the amplitude gradient at the edge of a reef shadow.
  vec2 screenSlope=vec2(dFdx(vShoreSwell.z),dFdy(vShoreSwell.z));
  float parcelArea=parcelDx.x*parcelDy.y-parcelDx.y*parcelDy.x;
  vec2 shoreSlope=abs(parcelArea)>.0000001?
    (screenSlope.x*vec2(parcelDy.y,-parcelDy.x)+screenSlope.y*vec2(-parcelDx.y,parcelDx.x))/parcelArea:vec2(0.);
  N.xz-=vSetSlope+shoreSlope;
  oceanSwell.xz-=shoreSlope;
  vec3 analytic=vec3(N.x*jzz-N.z*jxz,J,N.z*jxx-N.x*jxz);
  N=mix(N,analytic,uGaleSea.x);
  N.xz-=N.y*vPassageFace.xy;
  oceanSwell.xz-=oceanSwell.y*vPassageFace.xy;
  N.xz+=wakeSlope;
  vec3 swellNormal=normalize(N);
  float movingSea=max(uDaySea.x*uDaySea.y,uGaleSea.x)*(1.-smoothstep(.36,.88,glass))*(1.-.83*evening);
  float windFace=smoothstep(-.15,.26,dot(swellNormal.xz,uWindDir));
  float crestLoad=smoothstep(.018,.24,1.-J);
  float packetCover=smoothstep(.26,.75,gust+.15*(windFace-.5)+.12*crestLoad);
  float capRidge=0., unresolvedVariance=0.; vec2 carrierSlope=vec2(0.);
  for(int i=${NW};i<${NW + ND};i++){
    vec4 w=uW[i],w2=uW2[i];
    // Short crests lose coherence across their width. At grazing angles a
    // pixel can span several crest lengths even when its along-wave phase is constant.
    vec2 transverse=vec2(-w.y,w.x);
    vec2 cycles=vec2(dot(w.xy,parcelDx),dot(w.xy,parcelDy))/w2.w;
    vec2 breadth=.18*vec2(dot(transverse,parcelDx),dot(transverse,parcelDy))/w2.w;
    vec2 footprint=max(abs(cycles),abs(breadth));
    float frequency=max(footprint.x,footprint.y), power=dot(cycles,cycles)+dot(breadth,breadth);
    float directionalLod=exp2(-2.37*power)*(1.-smoothstep(.29,.59,frequency));
    // Centimetre packets end across their crests as well as along their
    // bearing. Filter them over the full pixel before their intersections
    // resolve into rows of dots; longer trains retain a directional response.
    float capillaryLod=smoothstep(2.5*fp,9.*fp,w2.w);
    float lod=mix(capillaryLod,directionalLod,smoothstep(.22,.58,w2.w));
    float band=float(i-${NW});
    // Keep the directional metre waves, then hand the shorter crests to the
    // filtered high-precision spectral cascades so crossing trains never form a lattice.
    float bend=dot(transverse,warp)+.45*dot(w.xy,warp2);
    float bandWeight=mix(.76,.22,smoothstep(3.,11.,band));
    float slopeAmplitude=w.z*w.w*bandWeight*(capillary+wake*.70+wakeC*.45)*(.78+.32*bend);
    unresolvedVariance+=.5*slopeAmplitude*slopeAmplitude*(1.-lod*lod);
    // A fully filtered wave still broadens the highlight. Its phase and
    // bound harmonic cannot contribute a slope to this pixel.
    if(lod==0.)continue;
    float drift=mix(.72,1.28,smoothstep(0.,15.,band));
    float th=w.z*dot(w.xy,xz)+w2.z+drift*bend;
    float c=cos(th);
    float kA=slopeAmplitude*lod;
    // Parasitic ripples ride on the metre-scale carriers. The bound
    // harmonic steepens their advancing faces only where the carrier resolves.
    if(i<${NW+5}){
      float carrier=sin(th);
      float bound=.28*movingSea*(.2+.8*packetCover)*smoothstep(.03,.58,carrier+.19);
      capRidge+=kA*lod*max(0.,carrier)*(.2+.8*windFace);
      float harmonic=exp2(-7.11*power)*(1.-smoothstep(.29,.59,2.*frequency));
      c+=bound*harmonic*(2.*carrier*c);
    }
    vec2 slope=w.xy*(kA*c);
    if(i<${NW+3}) carrierSlope+=slope;
    N.xz-=slope;
  }
  // Five non-orthogonal, incommensurate-ratio spectral cascades (31.0m, 16.5m, 14.9m, 8.16m, 5.24m)
  // sampled from the 144-mode Fourier spectrum with anisotropic mipmapping.
  // Integer sixteenths keep phases continuous across 256 m origin shifts and 4096 m wind wrap.
  vec2 baseUV=xz*.0625, advUV=uWindTravel*.0625;
  vec2 sheetUV=(xz-uWindTravel*.25+warp*.74-swellNormal.xz*.63)*.0625;
  vec4 wavelet=texture(uSeaFilm,sheetUV), folded=vec4(.5);
  const mat2 M0=mat2(8.,2.,-2.,8.)*.0625;
  const mat2 M1=mat2(15.,-4.,4.,15.)*.0625;
  const mat2 M2=mat2(14.,10.,-10.,14.)*.0625;
  const mat2 M3=mat2(29.,-12.,12.,29.)*.0625;
  const mat2 M4=mat2(45.,19.,-19.,45.)*.0625;
  vec2 uv0=M0*(baseUV-advUV*.1875+warp*.055-swellNormal.xz*.035)+vec2(.13,.41);
  vec2 uv1=M1*(baseUV-advUV*.25+warp*.048-swellNormal.xz*.040)+vec2(.37,.19);
  vec2 uv2=M2*(baseUV-advUV*.1875+warp2*.052)+vec2(.61,.29);
  vec2 uv3=M3*(baseUV-advUV*.375+warp*.030)+vec2(.23,.71);
  vec4 d0=sampleWaveDetail(uv0);
  vec4 d1=sampleWaveDetail(uv1);
  vec4 d2=sampleWaveDetail(uv2);
  vec2 sMacro=(transpose(M0)*d0.rg)*1.943;
  vec2 sMedA=(transpose(M1)*d1.rg)*1.031;
  vec2 sCapA=(transpose(M1)*d1.ba)*1.031;
  vec2 sMedB=(transpose(M2)*d2.rg)*.930;
  vec2 sCapB=(transpose(M2)*d2.ba)*.930;
  float microFade=1.-smoothstep(.045,.42,fp);
  vec2 sMicro=microFade>.001 ? (transpose(M3)*sampleWaveDetail(uv3).ba)*.510*microFade : vec2(0.);
  float ultraFade=1.-smoothstep(.015,.14,fp);
  vec2 uv4=M4*(baseUV-advUV*.4375+warp2*.020)+vec2(.47,.83);
  vec2 sUltra=ultraFade>.001 ? (transpose(M4)*sampleWaveDetail(uv4).ba)*.328*ultraFade : vec2(0.);
  vec2 mediumSlope=sMacro*.46+sMedA*.48+sMedB*.34;
  vec2 facetSlope=sCapA*.52+sCapB*.40+sMicro*.50+sUltra*.44;
  float seaWind=max(uDaySea.y,uGaleSea.x);
  float energy=capillary*(1.-.42*beaten)*(1.-.85*uMirror);
  unresolvedVariance+=.016*smoothstep(.035,.38,fp)*energy*seaWind;

  float lane=smoothstep(.18,.78,gust);
  float shortWeight=.76+.22*lane+.12*min(1.,wake+wakeC);
  N=mix(N,normalize(mix(swellNormal,normalize(N),shortWeight)),uDaySea.x);
  float rippleExposure=mix(.44,1.18,packetCover)*(.70+.30*crestLoad);
  vec2 fairSlope=mediumSlope*(.46+.52*rippleExposure)+facetSlope*(.46+.56*windFace)*(.68+.32*lane);
  vec2 galeSlope=mediumSlope*.84+facetSlope*.80;
  if(uGaleSea.x>.001){
    // Wind-sheared capillary striations racing across steep storm wave faces.
    vec2 windAcross=vec2(-uWindDir.y,uWindDir.x);
    vec2 shearAxis=uWindDir*dot(facetSlope,uWindDir)*1.38+windAcross*dot(facetSlope,windAcross)*.72;
    galeSlope=mix(galeSlope,mediumSlope*.82+shearAxis*.88,uGaleSea.x*.65);
  }
  vec2 seaSlope=mix(fairSlope,galeSlope,uGaleSea.x);
  seaSlope*=inversesqrt(1.+.65*dot(seaSlope,seaSlope));
  // Weather and light vary continuously. The same moving facets survive
  // dawn and dusk; wind, shelter and the mirror sea control their strength.
  float nightAmp=energy*(.16+.64*uDaySea.y)*(1.-.85*max(glass,evening*.7));
  float dayAmp=windSkin*(1.-.42*beaten)*mix(.40,1.06,uDaySea.y)*(.55+.45*movingSea);
  float galeAmp=(1.-.46*beaten)*(.68+.32*smoothstep(-.16,.26,dot(swellNormal.xz,uWindDir)));
  float amplitude=mix(mix(nightAmp,dayAmp,uDaySea.x),galeAmp,uGaleSea.x);
  // Rising micro-bubbles and surface shear damp fine wind capillaries inside the aged wake scar.
  float scarDamp=1.-.48*wakeScar;
  N.xz-=seaSlope*(amplitude*scarDamp);
  capRidge+=length(facetSlope)*.16*windFace*movingSea*(1.-smoothstep(.06,.50,fp))*scarDamp;
  if(uGaleSea.x>.001){
    mat2 crossSea=mat2(2.,1.,-1.,2.);
    vec2 otherUV=crossSea*((xz-uWindTravel*.125)*.0625)+warp*.031+vec2(.311,.727);
    folded=texture(uSeaFilm,otherUV);
  }
  vec3 dryNormal=normalize(N);
  // rain ripples
  float rainSheen=0., rainShadow=0.;
  if(uRain>.001){
    // At arm's length an impact has a short dimple, a travelling capillary
    // crest and a weaker follower. The next drop does not strike the same spot.
    float footprint=max(length(waterDx),length(waterDy));
    float shear=smoothstep(.035,.31,length(dryNormal.xz)+.24*uStreak+.10*crestLoad);
    if(footprint<.18 && dist<57.){
      for(int layer=0;layer<2;layer++){
        vec2 g=layer==0?xz*1.25:mat2(2.,1.,-1.,2.)*xz+vec2(17.,9.);
        vec4 hit=rainStrike(floor(g),uWorldT,layer==0?320.:256.,layer==0?157u:1039u);
        float alive=smoothstep(hit.w*.94,hit.w*.94+.057,uRain),t=hit.z;
        if(t<=0. || alive<.001)continue;
        vec2 dg=fract(g)-hit.xy;
        vec2 delta=layer==0?.8*dg:mat2(.4,-.2,.2,.4)*dg;
        float drift=.025*smoothstep(0.,.5,t)*uGaleSea.x;
        delta-=uWindDir*drift;
        float size=fract((hit.x*.79+hit.y)*13.1);
        delta-=uWindDir*dot(delta,uWindDir)*.24*uGaleSea.x;
        float r=max(.002,length(delta)), pace=(layer==0?.34:.29)*(.84+.27*size);
        vec2 radial=delta/r;
        pace*=1.+dot(radial,swellNormal.xz)*.31;
        // A ring seen at a shallow angle is long across the screen. Filter
        // its thickness across the moving front to retain the two side arcs.
        vec2 pixel=vec2(dot(parcelDx,radial),dot(parcelDy,radial));
        float radius=.008+t*pace, spread=.0055+.004*size+.014*t;
        float sigma=sqrt(spread*spread+.10*dot(pixel,pixel));
        float front=(r-radius)/sigma,back=(r-radius+.052)/sigma;
        float crests=front*exp(-.5*front*front)-.47*back*exp(-.5*back*back);
        float skirt=1.-smoothstep(layer==0?.126:.084,layer==0?.187:.113,radius);
        float dimple=t*exp(-19.*t-950.*r*r)*19.;
        // A new crown is round. As it spreads over a sloping wave the
        // windward arc steepens and the travelling ripple loses sections.
        float angle=dot(radial,(hit.xy-.5)*17.+vec2(3.,1.8))+hit.w*11.;
        float lee=dot(radial,uWindDir+1.7*swellNormal.xz);
        float arc=smoothstep(-.34,.49,.78*sin(angle)+.57*lee);
        float fray=smoothstep(.011,.061,radius)*min(1.,.24+.64*shear+.32*uRain);
        float arcCover=mix(1.,.035+.965*arc,fray);
        float impulse=alive*skirt*spread/sigma*arcCover;
        float strength=(layer==0?.32:.23)*(.78+.30*hit.w)*impulse;
        N.xz+=radial*(crests*smoothstep(.004,.048,t)-dimple)*strength;
        // The face turned to the bright sky catches a short crescent; a new
        // crown catches all bearings briefly while draining back into the sea.
        vec2 bright=uSunDir.xz*.59+V.xz+vec2(.002,.001);
        float lit=smoothstep(-.12,.93,dot(radial,bright/max(.001,length(bright))));
        float ridge=exp(-front*front*1.9)+.26*exp(-back*back*2.5);
        float crownRadius=(r-.010-.17*t)/sigma;
        float crown=exp(-crownRadius*crownRadius-27.*t);
        float event=impulse*(.37+.63*size*size)*smoothstep(0.,.028,t)
                   *(1.-smoothstep(.095,.18,footprint))*(1.-.52*uStreak);
        rainSheen+=event*(ridge*(.045+.65*lit)+crown*(.13+.54*lit));
        rainShadow+=event*ridge*(.31-.24*lit);
      }
    }
    // Many smaller drops merge into rough moving patches before individual
    // circles shrink below a pixel. Both spatial transforms wrap after 256 m.
    float shower=texture(uSeaFilm,(xz-uWindTravel*.50)*.0625+vec2(.37,.13)).b;
    vec2 field=xz*.25+.21*warp;
    mat2 crossWind=mat2(2.,1.,-1.,2.);
    float filmTime=mod(uWorldT,256.);
    vec2 rainGrain=texture(uSeaFilm,field+vec2(.125,-.1875)*filmTime).rg-.5;
    rainGrain+=transpose(crossWind)*(texture(uSeaFilm,crossWind*field+vec2(-.0625,.125)*filmTime).rg-.5)*.34;
    N.xz+=rainGrain*(.056+.28*shower)*uRain*(1.-smoothstep(.34,1.1,footprint));
  }
  N=normalize(N);

  // --- islands: shallows & shore surf ---
  float shallow=0., shore=0., blackSilt=0., rockFoam=0., rockBottom=0.;
  // Tideline (Rino Lovreglio): trace the view through the moving surface and
  // filter the bottom return by its water path. Our source is the keel survey.
  vec2 bedPoint=vec2(0.),bedOffset=vec2(0.);
  float bedPath=0., bedDepth=0., bedRock=0., bedWindow=0.;
  vec2 shoalingSlope=vec2(0.);
  for(int i=0;i<6;i++){
    if(float(i)>=uIslN) break;
    vec2 dv=vWorld.xz-uIslA[i].xy; float R=uIslA[i].z; float r=length(dv);
    if(r>R*1.6+300.) continue;
    float th=atan(dv.y,dv.x); vec4 a=uIslB[i],p=uIslC[i];
    float sh=1.+a.x*sin(2.*th+p.x)+a.y*sin(3.*th+p.y)+a.z*sin(5.*th+p.z)+a.w*sin(7.*th+p.w);
    float dd=(r/(R*sh)-1.)*R;
    // A negative height in this ocean-only payload marks dredged mud around the ruins.
    if(uIslA[i].w<0.) blackSilt=max(blackSilt,exp(-max(dd,0.)/(23.+R*.36)));
    if(uSurveyLayer[i]>0){
      if(r>.5*${shoreEncoding.span}*R)continue;
      // Horizontal displacement moves water through a fixed rock survey.
      // Sample at the actual surface position, including inside the arch.
      vec2 local=vWorld.xz-uIslA[i].xy;
      vec4 survey=textureLod(uShoreSurvey,vec3(local/(${shoreEncoding.span}*R)+.5,float(uSurveyLayer[i]-1)),0.);
      float bed=survey.r*${shoreEncoding.bedRange}. + (${shoreEncoding.bedFloor}.);
      float d=(survey.g-.5)*${shoreEncoding.distanceRange}.;
      float depth=max(0.,vWorld.y-bed);
      rockBottom=max(rockBottom,exp(-depth*.22)*(1.-smoothstep(19.,37.,d)));
      // The survey clips at -9 m. Fade before its last encoded sounding, and
      // refine the hit once on sloping rock rather than painting a radial halo.
      if(bed>-8.95 && depth<12.){
        vec3 ray=refract(-V,N,.75);
        float path=depth/max(.36,-ray.y);
        vec2 bedUV=(local+ray.xz*path)/(${shoreEncoding.span}*R)+.5;
        float hitBed=textureLod(uShoreSurvey,vec3(bedUV,float(uSurveyLayer[i]-1)),0.).r
                     *${shoreEncoding.bedRange}. + (${shoreEncoding.bedFloor}.);
        path*=clamp(depth/max(.04,depth+hitBed-bed),.52,1.75);
        float window=1.-smoothstep(6.,8.95,-bed);
        float visibility=exp(-path*.18)*window;
        if(visibility>shallow){
          shallow=visibility; bedWindow=window; bedPath=path; bedDepth=path*(-ray.y);
          bedOffset=ray.xz*path; bedPoint=local+bedOffset; bedRock=1.;
        }
      }
      float run=clamp(uWaveH,.08,3.), width=5.6+3.4*run;
      if(abs(d)<3.*width){
        vec2 seaward=survey.ba*2.-1.; seaward/=max(length(seaward),.01);
        float facing=smoothstep(-.73,.68,-dot(seaward,uW[0].xy));
        float exposure=.28+.72*facing;
        vec2 foot=vWorld.xz-d*seaward;
        float swell=uW[0].z*dot(uW[0].xy,foot)+uW2[0].z+vShoreSwell.x;
        float crossing=uW[1].z*dot(uW[1].xy,foot)+uW2[1].z;
        float fissures=pnoise((local+warp*.91)*.1875,vec2(64.));
        float cove=pnoise(local*.0625,vec2(64.));
        float advance=(swell*.15915494-d/(width*1.48)+.15*sin(crossing)
                     +.28*(cove-.5)+.10*(fissures-.5));
        float cycle=fract(advance);
        float crest=abs(fract(advance+.5)-.5);
        float pixel=min(.075,fp/(width*1.48));
        float front=1.-smoothstep(.026+pixel,.105+pixel,crest);
        // Retreating water tears the sheet into thin, intermittent cells.
        vec2 runoff=seaward*(cycle*(1.-cycle)*6.2+uWaveH*.60*sin(swell));
        vec2 uv=(local-runoff+warp*.75)*.25;
        vec4 film=textureGrad(uSeaFilm,uv,waterDx*.25,waterDy*.25);
        float pockets=smoothstep(.25,.74,.45*cove+.33*fissures+.22*film.a);
        float web=clamp(.94*film.b+.43*film.a,0.,1.);
        float reach=exp(-max(d,0.)/(width*(.60+.61*facing)));
        float wash=smoothstep(.035,.18,cycle)*(1.-smoothstep(.25,.81,cycle))*(.10+.90*web);
        float contact=exp(-abs(d-vWorld.y*1.7)/(2.4+run))*smoothstep(.13,.71,pockets+.24*sin(swell))*(.35+.65*web);
        float veil=reach*exposure*(1.38*front*(.24+.76*pockets)+wash*(.24+.91*pockets))+contact*1.10;
        float waterline=1.-smoothstep(2.5+2.1*run,5.+2.8*run,depth);
        float energy=waterline*clamp(1.+vShoreSwell.y,.20,1.35)*smoothstep(.045,.43,run)*(1.-smoothstep(16.,54.,fp));
        rockFoam=max(rockFoam,clamp(veil,0.,1.)*energy*mix(1.,.60,smoothstep(1.4,7.5,fp)));
        // A shoaling crest leans toward its bank; the longer rear shoulder
        // reflects the sky again as the film drains away.
        float phase=6.2831853*advance;
        shoalingSlope+=seaward*(sin(phase)+.40*sin(2.*phase))*.19*reach*exposure*energy;
      }
      continue;
    }
    // Ordinary islands share the 0.18 seabed slope used for keel soundings.
    // Trace the refracted view to that bottom so shoal colours stay on the bed.
    float depth=max(0.,vWorld.y+.30+.18*dd);
    if(depth>20.) continue;
    vec3 ray=refract(-V,N,.75);
    // Account for the radial slope when looking uphill or out over the shelf.
    float path=depth/max(.36,-ray.y-.18*dot(dv/max(r,.01),ray.xz)/sh);
    float window=1.-smoothstep(13.,20.,depth);
    float visibility=exp(-path*.18)*window;
    if(visibility>shallow){
      shallow=visibility; bedWindow=window; bedPath=path; bedDepth=path*(-ray.y);
      bedOffset=ray.xz*path; bedPoint=dv+bedOffset; bedRock=0.;
    }
    // Each incoming swell breaks once. Its moving front follows the height
    // and direction of the arriving waves and leaves thinning foam in its lee.
    float run=clamp(uWaveH,.10,3.);
    if(abs(dd)>7.+12.*run) continue;
    vec2 radial=dv/max(r,.01);
    vec4 harmonics=vec4(2.,3.,5.,7.);
    float bend=dot(a*harmonics,cos(th*harmonics+p))/sh;
    vec2 seaward=normalize(radial-bend*vec2(-radial.y,radial.x));
    float facing=smoothstep(-.65,.80,-dot(seaward,uW[0].xy));
    float exposure=.30+.70*facing;
    float line=dd*sh*inversesqrt(1.+bend*bend);
    vec2 foot=vWorld.xz-line*seaward;
    float swell=sin(uW[0].z*dot(uW[0].xy,foot)+uW2[0].z);
    float crossSea=sin(uW[1].z*dot(uW[1].xy,foot)+uW2[1].z);
    float shelf=pnoise((dv+.80*warp)*.107,vec2(64.));
    float crest=.52*swell+.27*crossSea+.21*(2.*shelf-1.);
    float reach=1.8+run*(2.6+3.6*facing);
    float frontAt=reach*(.52-.47*crest);
    float width=.28+.66*run+.28*min(fp,3.);
    float front=1.-smoothstep(.10*width,1.5*width,abs(line-frontAt));
    vec2 washUV=(dv-seaward*reach*(.5+.5*swell)+warp*.72)*.25;
    vec4 film=textureGrad(uSeaFilm,washUV,waterDx*.25,waterDy*.25);
    float bubbles=smoothstep(.20,.69,.56*film.a+.44*film.b);
    float pockets=smoothstep(.24,.67,.70*shelf+.30*film.a+.14*crossSea);
    float wash=exp(-abs(line-frontAt)/(1.+.52*reach))*bubbles;
    float energy=exposure*smoothstep(.045,.55,run)*(1.-smoothstep(8.,25.,fp));
    shore=max(shore,energy*(front*(.18+.82*pockets)+wash*(.27+.56*pockets)));
  }


  if(rockBottom>0.) N=normalize(N+vec3(shoalingSlope.x,0.,shoalingSlope.y));

  // --- foam ---
  float foamJ=1.-smoothstep(uFoamTh-.16,uFoamTh+.24,J);
  float lace=1.-smoothstep(.025,.17,abs(ft-.55));
  float foam=foamJ*mix(lace,1.,foamJ*.72)*uFoamAmt;
  float streak=0.;
  float spiller=0., freshBubbles=0.;
  if(uGaleSea.x>.001){
    float elevation=clamp(vH/(uWaveH+.12),-.68,1.);
    vec2 water=xz-uWindTravel*.25;
    float group=pnoise(water*.0625+warp*.13,vec2(16.));
    // The pressure ridge at the advancing face sheds a fresh lip. Older
    // material moves down the back slope while the next crest travels on.
    float pressure=1.-J+.074*elevation+.092*(group-.5);
    float broken=shoulder+.045*elevation+.067*(group-.5);
    float leading=pressure-broken;
    float aa=min(fwidth(pressure),.12);
    float breaking=smoothstep(.11-aa*.22,.30+aa*.3,pressure);
    float face=smoothstep(-.10,.115,leading);
    float life=clamp(.5-leading*1.95+(wavelet.a-.5)*.33,0.,1.);
    vec2 runoff=(uWindDir*(.25+life*.90)+swellNormal.xz*.70)*life;
    // Stretch the perforated film into threads. Preserve unwrapped
    // derivatives: every domain tiles over the 256 m floating-origin shifts.
    // Select neighbouring wind bearings on a 45-degree compass. Every basis
    // wraps over 256 m. Interpolating only adjacent bearings avoids crosshatch
    // at diagonal winds while preserving fine threads at an origin shift.
    vec2 tilt=abs(uWindDir);
    vec2 axis=tilt.x>tilt.y?vec2(1,0):vec2(0,1);
    vec2 diagonal=vec2(1.,uWindDir.x*uWindDir.y<0.?-1.:1.);
    float bias=min(tilt.x,tilt.y)/max(.001,max(tilt.x,tilt.y));
    vec2 windAcross=vec2(-uWindDir.y,uWindDir.x);
    vec2 curl=uWindDir*(folded.a-.5)*.76+windAcross*(wavelet.a-.5)*.46;
    vec2 drainage=water+warp*(.42+life*.90)+curl+runoff*(.58+2.8*life);
    vec2 axial=vec2(dot(drainage,axis),dot(drainage,vec2(-axis.y,axis.x)));
    vec2 skew=vec2(dot(drainage,diagonal),dot(drainage,vec2(-diagonal.y,diagonal.x)));
    vec2 span=vec2(.125,.375);
    vec4 parallel=texture(uSeaFilm,axial*span+vec2(.21,.68));
    vec4 slant=texture(uSeaFilm,skew*(span*.6875)+vec2(.73,.31));
    vec4 threads=mix(parallel,slant,bias);
    vec4 seedFoam=texture(uSeaFilm,(water+warp*.39+runoff*.17)*.5+vec2(.49,.23));
    float fringe=.40*threads.a+.38*folded.a+.22*seedFoam.a;
    float cells=clamp(.51*threads.b+.32*folded.b+.39*seedFoam.b,0.,1.);
    // A newly spilling roller breaks on a narrow, irregular phase boundary.
    // Beyond it lie wet disconnected patches instead of a white slab.
    // Compression has a local bearing on crossing swells. Only a narrow
    // strip on its advancing lip becomes dense white water. The lee side
    // carries small bubbles in longer, lower-contrast wind streaks.
    vec2 squeeze=vec2((1.-jxx)*uWindDir.x-jxz*uWindDir.y,
                        (1.-jzz)*uWindDir.y-jxz*uWindDir.x);
    vec2 front=squeeze+uWindDir*.045; front/=max(.001,length(front));
    float forwardTilt=dot(swellNormal.xz,front);
    float tear=.059*(folded.a-.5)+.037*(threads.a-.5)+.021*(seedFoam.b-.5);
    float lipPosition=.71*leading+.29*forwardTilt-(.073+tear);
    float ribbon=1.-smoothstep(.012+aa*.25,.064+aa*.46,abs(lipPosition));
    float spill=breaking*smoothstep(-.31,.22,elevation+.54*pressure);
    float pore=smoothstep(.23,.74,fringe+.31*(cells-.45));
    float teeth=smoothstep(.16,.72,folded.a*.61+seedFoam.b*.65);
    // Perforations open before a compact lip becomes a flat white strip.
    // The three source scales come from prefiltered foam coverage channels.
    float pores=smoothstep(.23,.70,.50*seedFoam.a+.32*threads.b+.24*folded.a);
    float fresh=spill*ribbon*(.25+.75*pore)*(.50+.50*teeth)*(.30+.70*pores);
    freshBubbles=uGaleSea.x*fresh;
    float wet=spill*face*(.15+.85*wavelet.a)*(.17+.83*fringe)*(.20+.80*cells);
    float strands=threads.b*(.23+.77*threads.a)*(.44+.56*seedFoam.a);
    float spent=smoothstep(.11,.33,broken)*(.42*strands+.22*cells+.12*seedFoam.a);
    // SeedOcean's persistent breaker foam motivated this short analytic history.
    // Repeated breaking replenishes the film. As it drains, only the rims of
    // the larger bubbles remain; the old trail admits more of the water colour.
    vec2 pastBreak=smoothstep(vec2(.12),vec2(.34),vPastCompression);
    float rafts=smoothstep(.34,.70,.44*wavelet.a+.36*threads.a+.20*ft);
    float bubbleFilm=rafts*(.21+.79*seedFoam.a);
    float oldRims=rafts*(.24*threads.b+.76*seedFoam.b);
    float residual=pastBreak.x*(.07+.54*bubbleFilm)+pastBreak.y*(.03+.39*oldRims);
    spent=max(spent,min(.61,residual)*(1.-.50*fresh));
    // Older caps feed ribbons of bubbles downwind. These longer structures
    // can remain visible after individual bubbles have merged into one pixel.
    if(uStreak>.001){
      // The diagonal projection is longer. Both rates advance whole texture
      // periods on a 256 m origin change, even at intermediate wind bearings.
      vec4 rows=mix(texture(uSeaFilm,axial*(vec2(3.,24.)/256.)+vec2(.16,.59)),
                    texture(uSeaFilm,skew*(vec2(2.,17.)/256.)+vec2(.71,.13)),bias);
      float channel=smoothstep(.29,.76,rows.a);
      float filaments=clamp(.29*channel+1.17*rows.b,0.,1.)*channel;
      float remnant=smoothstep(.005,.26,broken+.10*elevation+.15*(group-.5));
      float source=remnant*(.19+.41*remnant)*(.42+.58*fringe);
      streak=uStreak*(1.-.43*uRain)*source*filaments*(1.-smoothstep(1.8,7.,fp));
      spent*=mix(1.,.40+.48*threads.a,uStreak);
    }
    // Rain quickly wets exposed foam and breaks up the old lacy film, while
    // a newly engulfed pocket of air at the crest still appears pale.
    spent*=1.-.48*beaten;
    wet*=1.-.54*beaten;
    float windTear=smoothstep(.15,.29,pressure)*smoothstep(-.035,.15,forwardTilt)
                  *smoothstep(.46,.79,fringe)*(.46+.54*seedFoam.b);
    spiller=uGaleSea.x*clamp(max(1.35*fresh,spent*.93)+wet*.48+windTear*.41,0.,1.);
    foam=max(foam,spiller);
  }
  if(vPassageFace.z>.026){
    // Wind ripples tear the crest on its way out. Foam gathers in patches
    // along the pressure front and dies away across the following trough.
    float lips=smoothstep(.026,.15,vPassageFace.z);
    float bubbles=smoothstep(.38,.70,ft+.21*(wavelet.a-.5)+.14*(folded.b-.5));
    float breaking=lips*bubbles*(.28+.68*smoothstep(-.08,.23,1.-J));
    foam=max(foam,breaking);
    freshBubbles=max(freshBubbles,breaking*.76);
  }
  foam=clamp(foam+streak+wakeFoam+max(shore,rockFoam),0.,1.);
  foam*=exp(-dist*.0006);

  // --- lighting ---
  // Unresolved facets broaden the sky reflection. A downward ray meets another wave.
  vec3 envN=normalize(mix(swellNormal,N,mix(.82,.93,uGaleSea.x)));
  // Glassy patches shed the short wind scales. Swell, the wake and wind
  // lanes still bend the same sky that is visible above the horizon.
  float slick=max(glass*(2.-glass),evening*.68)*(1.-.85*clamp(wake+wakeC,0.,1.));
  if(slick>.001){
    vec3 longFace=normalize(oceanSwell);
    // Swell passes under a slick. Wind waves roughen its reflection in
    // patches as the breeze picks up; the wake cuts through the slick below.
    float ruffle=.44*smoothstep(.09,.50,uDaySea.y)*smoothstep(.27,.79,gust+warp.x*.55);
    vec3 mirrorFace=normalize(mix(longFace,swellNormal,ruffle));
    mirrorFace.xz+=warp*(.025*sqrt(uDaySea.y));
    envN=normalize(mix(envN,mirrorFace,slick));
  }
  float resolvedWind=movingSea*(1.-smoothstep(.11,.82,fp));
  if(resolvedWind>.001){
    float ridges=smoothstep(.035,.22,capRidge);
    envN.xz-=facetSlope*resolvedWind*(.15+.28*ridges)*scarDamp;
    envN=normalize(envN);
  }
  vec3 R=reflect(-V,envN);
  vec3 rayDx=dFdx(R),rayDy=dFdy(R);
  // Filter the reflected horizon with the variance of subpixel wave slopes.
  // Their signed mean disappears, but they still see both sky and water.
  // Once the small impact waves fall below the size of a pixel their
  // nearly isotropic slope variance still softens the reflected sky.
  float opticalVariance=(unresolvedVariance+.009*beaten*smoothstep(.045,.26,fp))*(1.-.85*slick)*(1.-.42*wakeScar);
  float skySpread=sqrt(.175*.175+1.7*opticalVariance);
  float openSky=smoothstep(.015-skySpread,.015+skySpread,R.y);
  // In a trough the water ahead occludes the lower sky and also the lower
  // part of the distant coast. A sloping facet can see above the next crest.
  float crestAngle=clamp(-dot(swellNormal.xz,R.xz)*.32+(.29-vH/(uWaveH+.06))*.027,.003,.13);
  // At the horizon, a distribution of short slopes reflects a mixture of
  // adjacent waves and sky. A hard sky/water cut produces silver flat spots.
  float windCover=uDaySea.x*uDaySea.y;
  float unresolved=smoothstep(.10,.60,fp);
  float slopeSpread=.025+(.144+.026*unresolved)*windCover;
  float horizonSpread=sqrt(slopeSpread*slopeSpread+1.7*opticalVariance+.25*unresolved*(rayDx.y*rayDx.y+rayDy.y*rayDy.y));
  // Metre-scale wind waves can hide distant sky behind a local shoulder.
  // Their analytic slopes are visible well past the finest capillary glints.
  vec3 visibleFace=normalize(swellNormal-vec3(carrierSlope.x,0.,carrierSlope.y)*.77);
  vec3 longRay=reflect(-V,visibleFace);
  float crestRay=mix(R.y,longRay.y,.50*windCover*unresolved);
  float visibleHorizon=smoothstep(crestAngle-horizonSpread,crestAngle+.038+horizonSpread,crestRay);
  float resolvedCrests=1.-smoothstep(130.,650.,dist);
  openSky=mix(openSky,visibleHorizon,uDaySea.x*.78*resolvedCrests);
  vec2 skyUv=vec2(atan(R.x,R.z)/6.2831853+.5,asin(clamp(R.y,0.,1.))/1.5707963);
  // When fine spectral facets are resolved up close, keep the sky probe crisp so
  // water reflects sharp clouds and sky gradients like wet liquid instead of frosted plastic.
  float resolvedDetail=1.-smoothstep(.035,.48,fp);
  float lobe=mix(mix(2.6,.25,uMirror)+uRough*4.5,.55+min(fp*.75,1.25),uGaleSea.y);
  lobe=mix(lobe,mix(.42,1.35,1.-resolvedDetail)+uDaySea.y*mix(.85,1.85,1.-resolvedDetail)+min(fp*.45,1.6),uDaySea.x);
  float crestGrain=smoothstep(.025,.205,capRidge);
  float skyWidth=mix(.28,.85,1.-resolvedDetail)+.95*packetCover+min(fp*.78,2.4);
  lobe=mix(lobe,skyWidth,resolvedWind);
  lobe=mix(lobe,.20+min(fp*.58,1.75),slick);
  // Filter the solid angle subtended by this water pixel. Differentiate
  // the ray rather than the wrapped longitude at the probe's meridian.
  float radial=max(.035,length(R.xz));
  vec2 azimuth=vec2(R.z,-R.x)/(radial*radial);
  vec2 texelsPerRadian=vec2(textureSize(uSkyReflection,0))*vec2(.15915494,.63661977);
  vec2 probeDx=texelsPerRadian*vec2(dot(azimuth,rayDx.xz),rayDx.y/radial);
  vec2 probeDy=texelsPerRadian*vec2(dot(azimuth,rayDy.xz),rayDy.y/radial);
  lobe=max(lobe,log2(max(1.,max(length(probeDx),length(probeDy)))));
  vec3 reflectedSky=skyRadianceAt(skyUv,lobe);
  // Around sunrise and sunset only facets returning the lit part of the
  // horizon acquire its warm radiance. Swell faces below that band stay cool.
  float lowSun=(1.-smoothstep(.13,.37,uSunDir.y))*uDaySea.x*(1.-uDaySea.z);
  vec2 sunBearing=uSunDir.xz/max(.001,length(uSunDir.xz));
  float warmBand=smoothstep(.10,.90,dot(R.xz,sunBearing))*exp2(-5.5*abs(R.y-uSunDir.y));
  // Only a small angular neighbourhood of the solar horizon can feed a
  // golden facet. Preserve gaps in the reflected clouds and islands.
  float skyFacing=clamp(.5+.5*dot(R.xz,sunBearing),0.,1.);
  vec3 horizonLight=mix(uHorAnti,uHorizon,pow(skyFacing,1.6));
  float nearSun=pow(skyFacing,8.)*exp2(-11.*abs(R.y-uSunDir.y));
  reflectedSky=mix(reflectedSky,max(reflectedSky,horizonLight*.85),lowSun*nearSun*.40);
  vec3 reflectedTrough=uWaterCol*(uAmbTop*.72+.03)+uHorizon*.17;
  reflectedTrough=mix(reflectedTrough,uWaterCol*uAmbTop*.66+uZenith*.025,uGaleSea.y);
  // At grazing angles the sky provides the silver reflection; when an
  // outgoing ray hits water it carries the greener subsurface radiance.
  reflectedTrough=mix(reflectedTrough,uWaterCol*(uAmbTop*.60+.06)+uHorizon*vec3(.036,.054,.045),uDaySea.x);
  // A thin breaking shoulder transmits the diffuse horizon through green
  // water; deeper troughs see less of it. This remains lit under rain clouds.
  float crestDepth=smoothstep(-.48,.72,vH/(uWaveH+.08)-.35*dot(swellNormal.xz,uWindDir));
  float litSlope=smoothstep(-.32,.43,dot(N.xz,sunBearing));
  vec3 diffuseSea=uHorizon*vec3(.48,.83,.76)*(.14+.40*crestDepth)*(.76+.57*litSlope);
  // A sloping wave receives light from a different part of the cloud ceiling
  // than its neighbour. The wide probe lobe represents diffuse transmission;
  // direct specular reflection keeps its own, much narrower lobe.
  float deckLight=max(uGaleSea.x,uDaySea.z*uDaySea.y)*(1.-smoothstep(.63,.92,uSkyFog));
  vec3 deckRadiance=vec3(0.);
  if(deckLight>.001){
    vec3 towardDeck=normalize(vec3(swellNormal.x*.94+uWindDir.x*.13,.34,
                                    swellNormal.z*.94+uWindDir.y*.13));
    vec2 uv=vec2(atan(towardDeck.x,towardDeck.z)/6.2831853+.5,
                 asin(clamp(towardDeck.y,0.,1.))/1.5707963);
    deckRadiance=skyRadianceAt(uv,5.2);
    vec3 fill=uAmbTop*.36+deckRadiance*.78;
    diffuseSea=mix(diffuseSea,fill*vec3(.34,.64,.61)*(.21+.58*crestDepth),deckLight*.72);
  }
  reflectedTrough+=diffuseSea*uGaleSea.x;
  if(evening>.001){
    // Peach and gold lie toward the low sun. Opposing slopes return the
    // lavender upper sky. Cloud detail comes from the actual sky probe.
    float facing=clamp(.5+.5*dot(R.xz,sunBearing),0.,1.);
    float warm=pow(facing,2.8)*exp2(-3.9*abs(R.y-uSunDir.y));
    vec3 twilight=mix(vec3(.87,.78,1.20),vec3(1.27,1.01,.70),warm);
    reflectedSky*=mix(vec3(1.),twilight,evening);
    reflectedTrough=mix(reflectedTrough,(uHorizon+uZenith)*vec3(.052,.040,.095),evening);
  }
  // At a grazing angle the clustered steep facets hide more of the
  // bright horizon. Up close the resolved capillary highlights break it up.
  openSky*=1.-.28*catspaw*(1.-smoothstep(.08,.43,V.y))*(1.-.70*uRain);
  // Water seen in another wave face returns less light from the column. Thin
  // shoulders keep more of the diffuse light than a line of sight into the trough.
  vec3 returnFraction=mix(vec3(.19,.29,.40),vec3(.52,.61,.70),crestDepth);
  reflectedTrough*=mix(vec3(1.),returnFraction,inkWater);
  // At grazing incidence the next wave face returns diffuse skylight,
  // especially when many short facets lie inside one pixel.
  if(uDaySea.x>.001){
    float grazing=1.-smoothstep(.035,.34,max(V.y,0.));
    vec3 bounce=skyRadianceAt(vec2(skyUv.x,.075+.18*abs(R.y)),max(4.2,lobe));
    reflectedTrough=mix(reflectedTrough,bounce,uDaySea.x*grazing*(.15+.28*unresolved));
  }
  vec3 refl=mix(reflectedTrough,reflectedSky,openSky);
  // Project the outgoing ray into the mirrored scene. Near the hull its
  // finite distance limits parallax. Distant silhouettes follow the wave slope.
  vec3 flatRay=reflect(-V,vec3(0.,1.,0.));
  float bend=mix(.28,.78,smoothstep(5.,85.,length(bd)));
  // Windless long swell changes the reflected direction twice per cycle;
  // calm water can still split a headland's reflection into moving strips.
  float coast=smoothstep(7.,65.,length(bd));
  vec3 coastRay=mix(flatRay,R,bend);
  // R already includes the long swell. Counting it again would stretch
  // the shoreline into dark parallel bands beneath the island.
  float slack=(1.-uDaySea.y)*coast;
  vec3 dayRay=mix(flatRay,R,mix(.50,.92,coast));
  vec4 rc=uReflectionVP*vec4(mix(coastRay,dayRay,uDaySea.x),0.);
  vec2 coastUV=.5+.5*rc.xy/max(rc.w,.001);
  vec2 border=min(coastUV,1.-coastUV);
  float inView=smoothstep(0.,.045,min(border.x,border.y))*step(.001,rc.w);
  // A pixel covers both lit water and land at a broken shoreline. Include
  // the optical width of unresolved wind facets when filtering its coverage.
  // Blur is measured in texels of the full-size mirror, whichever target was drawn.
  vec2 mirrorSize=vec2(textureSize(uSceneReflection,0))*exp2(uMirrorBlur.y);
  vec2 coastDx=dFdx(coastUV)*mirrorSize, coastDy=dFdy(coastUV)*mirrorSize;
  float shoreSpread=.24*sqrt(opticalVariance);
  float shoreRadius=shoreSpread*mirrorSize.y/max(.27,rc.w);
  float projected=max(length(coastDx),length(coastDy));
  float coastLod=log2(max(1.,sqrt(shoreRadius*shoreRadius+projected*projected)));
  coastLod+=uMirrorBlur.x;
  vec4 reflectedScene=textureLod(uSceneReflection,coastUV,max(0.,coastLod-uMirrorBlur.y));
  // A close reflection originates at this displaced water parcel. Reproject
  // the point on the neighboring plank or deck into the actual mirrored boat.
  if(wallGap<1.4*uHullSize.y || nearBridge){
    vec3 ray=(uBoatInv*vec4(R,0.)).xyz;
    float toWall=-ray.x*sign(bl.x)*sign(hullLocal.x), hit=10000.;
    if(toWall>.025 && wallGap<1.4*uHullSize.y){
      float reach=wallGap/toWall;
      vec3 point=hullLocal+reach*ray;
      if(point.y<wallTop && abs(point.z)<3.48*uHullSize.z) hit=reach;
    }
    if(nearBridge && overhead>0. && ray.y>.035){
      float reach=overhead/ray.y;
      vec3 point=hullLocal+reach*ray;
      if(abs(point.x)<uBridgeDeck.x && point.z>uBridgeDeck.z && point.z<uBridgeDeck.w) hit=min(hit,reach);
    }
    if(hit<2.6*uHullSize.y){
      vec4 clip=uReflectionVP*vec4(vWorld+R*hit,1.);
      vec2 uv=.5+.5*clip.xy/max(.001,clip.w), edge=min(uv,1.-uv);
      float valid=smoothstep(0.,.045,min(edge.x,edge.y))*step(.001,clip.w);
      vec4 local=textureLod(uSceneReflection,uv,max(0.,min(3.2,coastLod)-uMirrorBlur.y));
      reflectedScene=mix(reflectedScene,local,valid*local.a*(1.-smoothstep(1.6,2.6,hit/uHullSize.y)));
    }
  }
  // In calm water the coast stays crisp on the upward-facing part of
  // a swell; its leeward shoulder reflects the sky above the shoreline.
  float swellFace=dot(swellNormal.xz,R.xz);
  float shoreWindow=smoothstep(-.048,.039,swellFace+.024)+.19;
  inView*=mix(1.,visibleHorizon*mix(1.,min(1.,shoreWindow),slack),uDaySea.x*coast*.94*resolvedCrests);
  // Linear filtering and mipmaps average covered radiance and coverage together.
  ${HAS_FLOAT ? '' : 'reflectedScene.rgb*=storageScale.y;'}
  float cover=reflectedScene.a*inView;
  refl=refl*(1.-cover)+reflectedScene.rgb*inView;
  float NV=clamp(dot(envN,V)*.78+max(V.y,0.)*.22,0.,1.);
  NV=mix(NV,clamp(dot(envN,V),0.,1.),resolvedWind*.92);
  float F=.022+.94*pow(1.-NV,5.);
  F=mix(F,.75*F,clamp(uRough*2.,0.,1.));
  F=mix(F,.3+.7*F,uMirror);
  // A near-grazing pixel may include both sides of several crests. Estimate
  // their mean positive projected area; a point sample clips the whole strip
  // to dark water when its central wind facet turns away from the eye.
  float facing=dot(visibleFace,V), variance=.012+.022*uDaySea.y;
  vec2 change=clamp(vec2(dFdx(facing),dFdy(facing)),vec2(-.5),vec2(.5));
  float angular=dot(change,change)/12.+(1.-V.y*V.y)*(opticalVariance+.24*variance);
  float positive=.5*(facing+sqrt(facing*facing+.637*angular));
  // Only a broad sky source illuminates the next face from many directions.
  // A reflected coast or the solar disc keeps its single-bounce shadow.
  float broadSky=(1.-smoothstep(.015,.45,cover))*(1.-lowSun*skyFacing*skyFacing);
  facing=clamp(mix(max(facing,0.),positive,broadSky),.002,1.);
  float masking=2.*facing/(facing+sqrt(facing*facing+variance*(1.-facing*facing)));
  float blocked=(1.-masking)*uDaySea.x*uDaySea.y*resolvedCrests;
  float bounced=.72*broadSky*blocked;
  float visibility=1.-blocked+bounced;
  refl=mix(refl,reflectedTrough,bounced/max(visibility,.001));
  F*=visibility;
  // At shallow viewing angles a calm patch returns the broad cloud banks.
  // Up close one can still see through the water beside the hull.
  if(slick>.001){
    float skyShare=.10+.82*pow(1.-NV,1.55);
    F=mix(F,max(F,skyShare),max(glass*.97,evening*.87));
  }
  vec3 L=uSunDir;
  vec2 direct=cloudLightAt(vWorld-uCamPos,L,uMoonDir,vec2(uSunCol.r,uMoonCol.r));
  bool nearVessel=dot(bd,bd)<22500.;
  vec2 glintVisibility=vec2(1.);
  if(grazingKey>.001){
    float localRise=-dot(visibleFace.xz,keyBearing)/max(.30,visibleFace.y);
    float horizon=max(localRise,1.32*max(upwaveSlope.x,max(upwaveSlope.y,upwaveSlope.z)));
    float clearance=key.y/max(.40,length(key.xz))-horizon;
    // A partially exposed disk and the projected width of the water pixel
    // soften the moving edge. Diffuse cloud reflections still reach the trough.
    float width=.012+min(.055,.60*fwidth(horizon))+.11*sqrt(opticalVariance);
    float reach=mix(1.,smoothstep(-width,width,clearance),grazingKey);
    // Among the remaining facets, only those seen by both the eye and the
    // disk can glitter. The height-correlated Smith term avoids counting a
    // facet hidden by both directions twice. Distant pixels span many faces.
    vec2 incidence=max(vec2(.0001),vec2(dot(visibleFace,key),dot(visibleFace,V)));
    float rms=.015+.090*uDaySea.y+.50*uRough+.035*uGaleSea.x;
    vec2 projected=sqrt(incidence*incidence+rms*rms*(1.-incidence*incidence));
    float both=2.*incidence.x*incidence.y/max(.000001,dot(incidence,projected.yx));
    float visibility=mix(1.,both,grazingKey*(1.-.66*smoothstep(.52,4.1,fp)));
    if(uSunDir.y>=uMoonDir.y){ direct.x*=reach; glintVisibility.x=visibility; }
    else { direct.y*=reach; glintVisibility.y=visibility; }
  }
  vec2 skyDirect=direct;
  if(nearVessel) direct*=vesselLightAt(vWorld,L,uMoonDir);
  direct*=worksLightAt(vWorld,vec3(0.,1.,0.),L,uMoonDir);
  vec3 sunlight=uSunCol*direct.x, moonlight=uMoonCol*direct.y;
  vec3 amb=uAmbTop*(1.-.88*blockedSky);
  vec3 body=uWaterCol*(amb*.74+sunlight*max(dot(N,L),0.)*.29+moonlight*.15)*(1.-.6*uMirror);
  float crest=clamp(vH/(uWaveH+.05)*.6+.35,0.,1.);
  vec3 Lt=normalize(L+N*.6);
  float sssF=pow(clamp(dot(V,-Lt),0.,1.),4.);
  vec3 sss=uSSSCol*(sunlight*(sssF*.85+.09)+amb*.32)*crest*crest;
  // The sun penetrates a few metres below these slopes. Warm turquoise
  // survives at shoals; in deep water absorption leaves a cooler blue-green.
  // Subtle micro-slope hemisphere relief and trough-to-crest optical absorption depth.
  float slopeRelief=.82+.18*N.y;
  float troughDepth=mix(.84,1.10,crestDepth);
  vec3 deepBody=uWaterCol*(amb*.65*slopeRelief*troughDepth+sunlight*(.085+.065*movingSea)*max(dot(N,L),0.));
  deepBody=mix(deepBody,vec3(dot(deepBody,vec3(.21,.72,.07))),.12+.22*uDaySea.z);
  deepBody*=vec3(.88,.82,.64);
  deepBody+=amb*mix(vec3(.024,.020,.012),vec3(.082,.148,.118),uDaySea.z);
  if(deckLight>.001){
    // Longer rays through the trough lose more red; thin raised shoulders
    // scatter more of the sky back toward the eye.
    float depth=1.-crestDepth;
    vec3 filtered=deckRadiance*mix(vec3(.145,.255,.235),vec3(.012,.048,.060),depth);
    filtered+=uAmbTop*vec3(.042,.118,.105)*smoothstep(.50,.94,crestDepth);
    float broad=uDaySea.x*uDaySea.z*deckLight;
    deepBody=mix(deepBody,uWaterCol*amb*.42+filtered,.66*broad);
  }
  body=mix(body,deepBody,uDaySea.x);
  body+=diffuseSea*uGaleSea.x;
  sss*=mix(1.,.38+.28*uDaySea.z,uDaySea.x);
  // Thin upper wave crests transmit emerald-jade light under both sun and storm cloud deck.
  float thinWave=smoothstep(.20,.84,crestDepth)*smoothstep(.03,.28,1.-J)*(1.-foam);
  sss+=uSSSCol*(sunlight*(.22+.62*sssF)+uHorizon*vec3(.22,.44,.38)*uGaleSea.x)*thinWave*.62;
  if(clearSea>.001){
    // Longer paths absorb red and green light. The blue of deep water
    // is visible between the green sunlit shoulders, including in shade.
    float path=mix(8.8,2.5,crest)*mix(1.15,.76,clamp(dot(N,L),0.,1.));
    vec3 transmitted=exp(-path*vec3(.53,.17,.084));
    vec3 blueWater=amb*vec3(.011,.122,.238);
    blueWater+=sunlight*transmitted*vec3(.012,.25,.16)*(.20+.41*max(dot(N,L),0.));
    body=mix(body,blueWater,.88*clearSea);
    sss=mix(sss,sss*vec3(.29,1.16,1.15),clearSea);
  }
  // The same thin crest catches light under a fair sky. Short whitewater
  // throws a little air into this layer before a distinct foam film appears.
  float aerated=smoothstep(-.34,.75,vH/(uWaveH+.07))*(.29+.71*crestDepth);
  sss+=uSSSCol*amb*(uDaySea.x*uDaySea.y*.105*aerated*resolvedCrests);
  // Little suspended sediment returns light from the deep column. The thinner
  // windward shoulder still transmits sky light; foam and surface reflections
  // are separate sources and keep their incident sun, moon and cloud colours.
  body*=mix(vec3(1.),vec3(.085,.105,.17),inkWater);
  sss*=mix(vec3(1.),vec3(.22,.36,.55),inkWater);
  // Churning aerated micro-bubbles just below the surface inherit the local sea
  // hue so turquoise waters glow aqua while ink-dark waters stay cool steel-slate.
  float seaChroma=clamp(max(uWaterCol.g,uWaterCol.b)*6.5,0.,1.)*(1.-.92*inkWater)*(1.-.78*blackSilt);
  vec3 wakeTurq=mix(uWaterCol*1.25+vec3(.014,.018,.022),mix(uWaterCol*1.65,vec3(.034,.160,.175),.38),seaChroma);
  vec3 wakeLit=(amb*.68+sunlight*max(0.,L.y)*.38+moonlight*.16)*mix(1.,.48,inkWater);
  body+=wakeLit*wakeTurq*wakeC*(1.-.62*wakeFoam)*(.72+.28*ft);
  if(shallow>0.){
    float bank=pnoise(bedPoint*.063,vec2(128.));
    float sand=smoothstep(.22,.76,.6*bank+.4*pnoise(bedPoint*.14+1.38*bank,vec2(128.)));
    float light=dot(uShallow,vec3(.21,.72,.07));
    vec3 sandCol=light*vec3(1.65,1.32,.86);
    vec3 stoneCol=mix(light*vec3(.44,.55,.48),light*vec3(.94,.91,.72),bank);
    vec3 substrate=mix(stoneCol,sandCol,sand*mix(.94,.40,bedRock));
    float resolved=1.-smoothstep(.06,.42,fp);
    vec2 grains=mat2(.76,.65,-.65,.76)*bedPoint+bank*2.5;
    float gravel=pnoise(grains*2.6,vec2(128.));
    substrate*=1.-.34*resolved*(1.-.72*sand)*smoothstep(.46,.80,gravel);
    // Refract the incoming sun as well as the view. A sheltered bed keeps
    // its colour; only direct light carries the moving pattern from the surface.
    const vec3 loss=vec3(.42,.146,.105);
    // A shallow bed sees the vessel through two refracted paths. The surface
    // glint and the sand below it therefore receive different silhouettes.
    vec2 bedBeam=vec2(1.);
    if(nearVessel){
      vec3 keyDir=L.y>=uMoonDir.y?L:uMoonDir;
      if(keyDir.y>0.){
        vec3 through=refract(-keyDir,normalize(mix(vec3(0,1,0),swellNormal,.55)),.75);
        vec2 entry=vWorld.xz+bedOffset-through.xz*bedDepth/max(.34,-through.y);
        float blur=.73+min(2.6,bedDepth*(.36+1.8*uRough));
        bedBeam=vesselLightAt(vec3(entry.x,vWorld.y,entry.y),L,uMoonDir,blur);
      }
    }
    vec3 bedLight=uAmbTop*(1.-blockedSky*.88/(1.+bedDepth*bedDepth))*.78
                 +uMoonCol*skyDirect.y*bedBeam.y*.14;
    if(L.y>0.){
      vec3 sunRay=refract(-L,vec3(0,1,0),.75);
      float sunPath=bedDepth/(-sunRay.y);
      float focused=0.;
      if(resolved>0.){
        vec2 sunFoot=bedPoint-sunRay.xz*sunPath+N.xz*min(bedDepth*.28,1.0)+warp*.32;
        float depthBand=smoothstep(.08,.62,bedDepth)*exp(-bedDepth*.16)*(1.-smoothstep(4.5,10.,bedDepth));
        float bedGain=resolved*(.40+.60*sand)*depthBand*(1.-.55*uRain);
        focused=causticLight(sunFoot,uWindTravel,waterDx,waterDy)*bedGain;
      }
      // Short sand ripples follow the shoreline. Only their lit slope shows;
      // unresolved ridges average out as the view looks along the surface.
      float ripple=sin(13.*length(bedPoint)+5.8*bank+2.7*gravel);
      float slopeLight=1.+.24*sand*(1.-bedRock)*resolved*ripple
                            *dot(bedPoint/max(1.,length(bedPoint)),-sunRay.xz);
      bedLight+=uSunCol*skyDirect.x*bedBeam.x*L.y*(.64*slopeLight+1.38*focused)*exp(-loss*sunPath);
    }
    body=mix(body,substrate*bedLight,.90*bedWindow*exp(-loss*bedPath));
  }
  body=mix(body,vec3(.017,.062,.065)*(amb*.74+sunlight*.16+moonlight*.12),blackSilt*.91);
  sss*=(1.+shallow*(1.-.85*rockBottom)*1.5)*(1.-blackSilt*.76);
  body=mix(body,body*vec3(.82,.77,.76),lowSun);
  sss*=1.-.48*lowSun;
  float algae=0., blades=0., motes=0.;
  vec3 waterRay=refract(-V,normalize(mix(swellNormal,N,.55)),.75);
  vec2 through=waterRay.xz/max(.31,-waterRay.y);
  vec3 downLight=amb+sunlight*(.12+.47*max(L.y,0.))+moonlight*.35;
  if(farSea.x>.001){
    vec2 local=vWorld.xz-uFarSeaArea[0].xy;
    vec2 radial=local+vec2(-89.,146.), tangent=vec2(-radial.y,radial.x)/max(1.,length(radial));
    vec2 water=local+through*.90+.14*warp;
    float lane=pnoise(water*.047+vec2(4.7,.0),vec2(256.));
    float orbit=uWorldT*.00061;
    vec2 flow=mat2(cos(orbit),-sin(orbit),sin(orbit),cos(orbit))*water;
    vec2 drift=.40*sin(uWindTravel*.09817477); flow-=drift;
    float stream=pnoise(vec2(dot(flow,tangent)*.041,dot(flow,vec2(-tangent.y,tangent.x))*.13)
                        +2.2*lane,vec2(256.));
    vec3 indigo=mix(vec3(.012,.021,.102),vec3(.022,.072,.172),stream)*downLight;
    body=mix(body,indigo,farSea.x*.97);
    sss=mix(sss,sss*vec3(.38,.71,1.48),farSea.x);
    vec2 nearLayer=flow*1.25, deepLayer=(flow+through*1.85-drift*.24)*.83;
    float sparks=gyreMotes(nearLayer,fp*1.25,uWorldT,12.)
                +.50*gyreMotes(deepLayer,fp*.83,uWorldT,194.);
    float shoal=smoothstep(.45,.71,.38*lane+.62*stream);
    float dark=1.-smoothstep(-.21,.28,L.y);
    motes=farSea.x*sparks*(.044+.956*shoal)*(.06+1.04*dark)*(1.-.76*F)*(1.-.65*uRain);
  }
  if(farSea.y>.001){
    vec3 steel=mix(vec3(.010,.029,.050),vec3(.019,.095,.110),crestDepth)*downLight;
    body=mix(body,steel+diffuseSea*uGaleSea.x*.76,farSea.y*.72);
  }
  if(farSea.z>.001){
    vec2 local=vWorld.xz-uFarSeaArea[2].xy;
    vec2 bed=local+through*(2.0+.85*gust);
    float hummock=pnoise(bed*.077,vec2(256.));
    float sand=smoothstep(.26,.79,pnoise(bed*.031+1.7*hummock,vec2(256.)));
    vec3 lagoon=mix(vec3(.011,.156,.139),vec3(.095,.419,.223),sand);
    vec4 lightNet=textureLod(uSeaFilm,(bed+N.xz*.91+through*.15)*.096,max(0.,log2(fp*98.)));
    lagoon+=vec3(.042,.101,.045)*lightNet.b*(.3+.7*hummock)*max(L.y,0.)*direct.x;
    body=mix(body,lagoon*downLight,farSea.z*.94);
    sss=mix(sss,sss*vec3(.48,1.08,.71),farSea.z);
    // Separate mats gather in converging surface lanes. Small blades trail
    // the raft behind its dense centre. A passing hull tears an open channel.
    vec2 current=vec2(.91,.415);
    vec2 water=local-current*(uWorldT*.081)-.56*sin(uWindTravel*.09817477);
    vec2 drift=vec2(dot(water,current),dot(water,vec2(-current.y,current.x)));
    vec2 flow=drift*vec2(.052,.14);
    float meander=pnoise(drift*.038,vec2(256.));
    float raft=pnoise(flow+vec2(-.2,meander*2.65),vec2(256.));
    vec2 wisp=drift*vec2(.52,1.87)+vec2(2.*raft,2.35*meander);
    float filament=pnoise(wisp,vec2(256.));
    blades=smoothstep(.31,.75,filament);
    float outliers=pnoise(drift*vec2(.19,.30)+2.1*meander,vec2(256.));
    float mass=.58*raft+.27*outliers+.15*filament;
    float fronds=algalFronds(drift+.16*vec2(filament,meander),fp);
    float heart=smoothstep(.57,.71,mass);
    float fringe=smoothstep(.45,.60,mass)*fronds;
    algae=heart*(.25+.57*blades)+fringe*.81;
    blades=clamp(blades*.68+fronds*.45,0.,1.);
    algae*=farSea.z*(1.-smoothstep(.05,.72,max(wake,wakeC)))*(1.-.66*uRain)
           *(1.-smoothstep(.40,1.6,fp));
  }
  if(farSea.w>.001){
    vec2 local=vWorld.xz-uFarSeaArea[3].xy;
    vec2 current=vec2(.81,-.587);
    vec2 adrift=local-current*(uWorldT*.11)-.85*sin(uWindTravel*.09817477);
    vec2 flow=vec2(dot(adrift,current),dot(adrift,vec2(-current.y,current.x)));
    float tongue=pnoise(flow*vec2(.019,.057),vec2(256.));
    vec3 glacial=mix(vec3(.015,.125,.205),vec3(.056,.255,.305),.4*tongue+.6*crestDepth);
    body=mix(body,glacial*downLight,farSea.w*.93);
    sss=mix(sss,sss*vec3(.72,1.22,1.62),farSea.w);
  }
  if(uTempleVis>0. && distance(vWorld.xz,uTempleXZ)<76. && NV>.10){
    vec2 local=vWorld.xz-uTempleXZ;
    vec3 ray=refract(-V,normalize(mix(vec3(0,1,0),N,.70)),.75);
    float clarity,travel;
    vec3 bed=trenchRadiance(vec3(local.x,vWorld.y,local.y),ray,uWorldT,uTrenchDay,uElderWeather,clarity,travel);
    float tr=clarity*uTempleVis*(1.-smoothstep(49.,76.,length(local)))*smoothstep(.10,.55,NV);
    body=mix(body,bed,tr); sss*=1.-tr*.74;
  }
  // Each submerged back follows the same fish as the feeding formation above the film.
  float shoalInk=0., shoalWake=0.;
  vec3 shoalLight=vec3(0.);
  for(int i=0;i<6;i++){
    vec4 group=uSchool[i];
    vec2 fromCentre=vWorld.xz-group.xy;
    if(group.w<.01 || dot(fromCentre,fromCentre)>group.z*group.z) continue;
    for(int j=0;j<10;j++){
      vec4 fish=uSchoolFish[i*10+j];
      float len=fish.w;
      if(len<.03) break;
      vec4 strokePose=uSchoolStroke[i*10+j];
      float depth=max(0.,strokePose.x);
      // Follow the view through the moving film to each fish's own depth.
      vec2 d=vWorld.xz-fish.xy+through*depth;
      if(dot(d,d)>2.25*len*len) continue;
      vec2 dir=vec2(sin(fish.z),cos(fish.z));
      vec2 q=vec2(dot(d,dir),dot(d,vec2(dir.y,-dir.x)))/len;
      float crossTrack=q.y;
      float wag=strokePose.w*pow(clamp(.26-q.x,0.,.8),2.)*sin(strokePose.z-8.*q.x);
      q.y-=wag;
      float along=(q.x-.055)/.44;
      vec4 flankTone=uSchoolFlank[i];
      float bank=sin(strokePose.y);
      vec4 belly=uSchoolBelly[i];
      vec2 crossBody=vec2(dir.y,-dir.x);
      float bankCos=cos(strokePose.y), oblique=dot(through,crossBody);
      float breadth=length(vec2(flankTone.w*(bankCos+oblique*bank),belly.w*(bank-oblique*bankCos)));
      float flank=breadth*sqrt(max(0.,1.-along*along))*smoothstep(-.42,-.10,q.x);
      float path=depth/max(.36,-waterRay.y);
      float stroke=clamp((.54*fp+.011*path)/len,.012,.15);
      float bodyEdge=max(abs(q.y)-flank,abs(q.x-.055)-.44);
      // Two swept lobes meet the narrow tail stock and leave a notch between them.
      float fork=clamp((-.31-q.x)/.22,0.,1.);
      float tailEdge=max(abs(abs(q.y)-.108*fork)-.030,abs(q.x+.42)-.11);
      float torso=1.-smoothstep(-stroke,stroke,bodyEdge);
      float finReach=clamp((.20-q.x)/.23,0.,1.);
      float finEdge=max(abs(abs(q.y)-breadth*(.65+.80*finReach))-.018*(1.-.72*finReach),abs(q.x-.085)-.115);
      float mask=max(torso,max(.65*(1.-smoothstep(-stroke,stroke,tailEdge)),.50*(1.-smoothstep(-stroke,stroke,finEdge))));
      float visible=group.w*(1.-smoothstep(.12,.48,fp/len))*exp(-path*(.66+.85*uRain));
      visible*=smoothstep(-.14,.015,strokePose.x/len);
      float side=clamp(q.y/max(.032,flank),-1.,1.);
      float dome=sqrt(max(0.,1.-side*side));
      float facing=clamp(side*bankCos+dome*bank,-1.,1.);
      vec3 skinNormal=vec3(dir.y*facing,sqrt(max(0.,1.-facing*facing)),-dir.x*facing);
      float sideLight=dot(L.xz,crossBody);
      float scales=smoothstep(.12,.78,abs(facing))*smoothstep(-.15,.55,facing*sideLight+.34*dome*abs(bank));
      float eye=1.-smoothstep(.014,.038+stroke,length(vec2(q.x-.35,abs(q.y)-.052)));
      vec3 pigment=mix(flankTone.rgb,belly.rgb,scales*.49);
      float sheen=pow(max(0.,dot(reflect(-L,skinNormal),V)),10.);
      vec3 skin=pigment*(amb*.22+sunlight*(.038+.16*max(0.,dot(skinNormal,L))));
      skin+=scales*(.012*amb+(.011+.18*sheen)*sunlight)*smoothstep(-.34,-.09,q.x);
      shoalLight+=torso*visible*skin*(1.-.78*eye);
      shoalInk=max(shoalInk,mask*visible*(.83+.17*dome));
      // A surfacing back only dimples the film immediately behind the fish.
      float stern=smoothstep(-.88,-.57,q.x)*(1.-smoothstep(-.29,-.07,q.x));
      float ridge=abs(abs(crossTrack)-(.095-.19*q.x));
      shoalWake=max(shoalWake,(1.-smoothstep(.008,.047+stroke,ridge))*stern*
        (1.-smoothstep(.02,.15,depth/len))*visible);
    }
  }
  body=body*(1.-.90*shoalInk)+shoalLight;
  sss*=1.-.82*shoalInk;
  // Follow the hooked animal through the surface between breaches.
  if(uHookFish.w>0. && distance(vWorld.xz,uHookFish.xz)<uHookFish.w+1.5){
    float depth=vWorld.y-uHookFish.y;
    vec2 delta=vWorld.xz-uHookFish.xz+N.xz*clamp(depth,0.,1.)*.24;
    vec2 side=vec2(uHookHeading.y,-uHookHeading.x);
    vec2 q=vec2(dot(delta,uHookHeading.xy),dot(delta,side))/uHookFish.w;
    bool eel=uHookHeading.w<0.;
    if(eel)q.y-=eelWave(q.x,uWorldT,-uHookHeading.w).x;
    else q.y+=.07*sin(uWorldT*9.+q.x*6.)*smoothstep(.05,.47,-q.x);
    float along=(q.x-.05)/.44;
    float girth=uHookHeading.z*sqrt(max(0.,1.-along*along));
    if(uHookHeading.w>0.)girth*=mix(1.,.14,smoothstep(.20,.34,q.x));
    if(eel)girth=uHookHeading.z*pow(clamp(q.x+.5,0.,1.),.62)*(1.-smoothstep(.38,.505,q.x));
    float tail=eel?0.:.09*(1.-smoothstep(-.51,-.32,q.x))*smoothstep(-.55,-.49,q.x);
    float inside=(1.-smoothstep(0.,.026,abs(q.y)-max(girth,tail)))*
      smoothstep(-.56,-.49,q.x)*(1.-smoothstep(.45,.50,q.x));
    float shadow=inside*exp(-max(depth,0.)*1.25)*smoothstep(-.07,.09,depth)*uSwimmerLight.x;
    body*=1.-shadow*.82; sss*=1.-shadow*.69;
    // A fish turning under the film shows a narrow flash along its outside flank.
    float sideFlash=1.-smoothstep(.012,.065,abs(q.y-sign(uSwimmerLight.y)*.58*girth));
    float flash=shadow*sideFlash*abs(uSwimmerLight.y)*smoothstep(-.34,-.15,q.x)*(1.-smoothstep(.19,.37,q.x));
    body+=flash*(amb*.85+sunlight*.31);

    float breaking=1.-smoothstep(.07,.30,abs(depth)/uHookFish.w);
    float seam=abs(abs(q.y)-girth-.013*sin(22.*q.x+uWorldT*2.2));
    float chop=smoothstep(.40,.65,texture(uSeaFilm,fract(vWorld.xz*1.45)).r);
    foam=max(foam,breaking*(1.-smoothstep(.003,.016,seam))*smoothstep(-.48,-.25,q.x)*
      (1.-smoothstep(.25,.46,q.x))*chop*.32);
  }
  // whale shadow beneath the surface
  float whale=0.,whaleShear=0.;
  vec2 fromWhale=xz-uWhale.xy;
  if(uWhale.w> -64. && dot(fromWhale,fromWhale)<196.){
    float immersion=uWhale.w+vH;
    vec2 dv=fromWhale+N.xz*min(max(immersion,0.)*.6,1.2); float hc=cos(uWhale.z),hs=sin(uWhale.z);
    float lf=dv.x*hs+dv.y*hc, lt=dv.x*hc-dv.y*hs;
    float w=1.7*clamp(1.-pow(max(-lf-1.,0.)/7.,1.4),.12,1.)*clamp(1.-(max(lf-3.,0.)/4.8)*(max(lf-3.,0.)/4.8),0.,1.);
    vec2 silhouette=vec2(lt/max(w,.2),lf/7.6);
    float e=dot(silhouette,silhouette);
    float pectoral=(lf-2.4+abs(lt)*.35)/.5, fluke=(lf+7.6)/.6;
    float fins=exp(-pectoral*pectoral)*step(abs(lt),4.6);
    float fl=exp(-fluke*fluke)*step(abs(lt),2.4);
    float soft=.25+max(immersion,0.)*.04;
    float sh=max(1.-smoothstep(1.-soft,1.+soft,e),max(fins,fl)*.8);
    whale=sh*exp(-max(immersion,0.)/16.)*smoothstep(-.85,.2,immersion);
    body*=1.-.85*whale; sss*=1.-whale;
    // Water pushed aside by the whale breaks briefly at the shoulder and trails down its flanks.
    // Use the actual water fragment's height so the seam follows waves washing across the back.
    float wet=smoothstep(-.7,.15,immersion)*(1.-smoothstep(1.,1.7,immersion));
    if(wet>.001){
      float longitudinal=clamp((lf+7.6)/15.,0.,1.);
      float girth=.12+1.68*pow(max(0.,sin(3.14159*pow(longitudinal,.72))),.85);
      float waterline=sqrt(max(.0,girth*girth-immersion*immersion));
      float shear=abs(lt)-waterline;
      float broken=texture(uSeaFilm,fract(vec2(lf-uWorldT*.77,lt)*.068)).r;
      float offset=(shear-.39-.15*sin(lf*2.4-uWorldT*1.7))/.42;
      float shoulder=exp(-offset*offset);
      float trace=shoulder*smoothstep(-7.,-3.3,lf)*(1.-smoothstep(4.5,7.2,lf));
      foam=max(foam,wet*trace*(.17+.60*smoothstep(.28,.64,broken)));
      whaleShear=uWhaleGlow*wet*(trace+.12*sh)*(.31+.69*broken);
    }
  }
  vec3 col=mix(body+sss,refl,F);
  // The submerged sides remain tinted by the water. Rising backs interrupt the reflected sky.
  col*=1.-shoalInk*.15*(1.-F);
  col+=shoalWake*(.085*col+.006*amb);
  // The rising face receives a wider slice of sky than the sheltered trough.
  // Let coherent swell shape this illumination before adding sharp sun glints.
  float exposure=smoothstep(-.24,.26,.36*dot(swellNormal.xz,sunBearing)
                            +.16*vH/(uWaveH+.12));
  float brokenSky=(.65+.42*exposure)*mix(.95,1.,openSky);
  float litSea=uDaySea.x*(.45+.55*uDaySea.y)*(1.-smoothstep(160.,600.,dist));
  col*=mix(vec3(1.),vec3(1.,.93,.89)*brokenSky,litSea*(1.-lowSun));

  // Suspended air remains just under the shoulders of short spilling waves.
  // It returns a little sky light before the sheet of foam breaches the face.
  float incipient=smoothstep(.065,.255,1.-J)*smoothstep(-.03,.53,crestDepth);
  float scattered=incipient*(.28+.72*litSlope)*(.70+.30*wavelet.a);
  vec3 crestScatter=uHorizon*vec3(.17,.26,.235)*scattered;
  // Thin ripple shoulders return more diffuse sky light than an intervening
  // deep valley. The centimetre ripples disappear before they become sub-pixel.
  float steepSide=smoothstep(-.08,.27,dot(swellNormal.xz,uWindDir))*.52+.48*crestDepth;
  float transmitted=crestGrain*steepSide*(.26+.74*crestLoad);
  col*=mix(1.,.82+.24*crestDepth, movingSea*(1.-foam)*resolvedCrests);
  col+=uHorizon*vec3(.23,.31,.30)*transmitted*resolvedWind*(1.-foam);
  col+=crestScatter*(uDaySea.x*uDaySea.y*(.25+.75*uDaySea.z)+.87*uGaleSea.x)*(1.-foam);
  float warmFaces=warmBand*(.16+.84*openSky)*(.32+.68*exposure);
  col+=uGlowCol*lowSun*warmFaces*(.06+.37*F)*(.30+.70*nearSun)*direct.x*(1.-cover);
  // sun / moon specular (GGX)
  float rough=clamp(.035+uRough+fp*.016+min(dist*.00004,.065),.02,.5);
  // Resolve pin-like reflections on wet short faces. In the distance the
  // unresolved capillaries broaden the optical lobe again.
  rough=mix(rough,max(.047,rough*.61)+min(fp*.020,.036),uGaleSea.y*.86);
  float dayRough=mix(.046,.111,uDaySea.y)*mix(.78,1.25,gust)
               +.045*uDaySea.z+min(fp*.026,.07);
  float sunRough=mix(rough,dayRough,uDaySea.x);
  sunRough=mix(sunRough,.032+min(fp*.027,.055),max(glass*.77,evening*.47));
  // Average unresolved normal slopes over the actual pixel instead of clipping
  // individual bright points as a band of swell recedes into the horizon.
  vec2 waterSlope=N.xz/max(N.y,.25);
  vec2 gradientX=clamp(dFdx(waterSlope),vec2(-.35),vec2(.35));
  vec2 gradientY=clamp(dFdy(waterSlope),vec2(-.35),vec2(.35));
  float pixelVariance=(dot(gradientX,gradientX)+dot(gradientY,gradientY))*.041667;
  float materialVariance=sunRough*sunRough;
  float filterVariance=pixelVariance+.31*opticalVariance;
  float a2=materialVariance+filterVariance;
  vec3 H=L+V; H*=inversesqrt(max(1.e-7,dot(H,H)));
  float NH=clamp(dot(N,H),0.,1.);
  float denom=(1.-NH*NH)+a2*NH*NH;
  float sunlitWind=resolvedWind*smoothstep(0.,.035,L.y);
  if(sunlitWind>.001){
    // The unresolved slope distribution is wider along the wind. Stretch
    // one GGX axis and compress the other by the same factor to retain energy.
    vec3 wind3=vec3(uWindDir.x,0.,uWindDir.y);
    vec3 along=wind3-N*dot(wind3,N);
    float hx=dot(H,along)*inversesqrt(max(.001,dot(along,along)));
    float cross2=max(0.,1.-NH*NH-hx*hx);
    float stretch=1.+sunlitWind*(.32+.64*packetCover)*(.65+.35*windFace);
    float s2=stretch*stretch;
    denom=hx*hx/s2+cross2*s2+a2*NH*NH;
  }
  float D=a2/(3.14159*max(denom*denom,1.e-8));
  float glintFade=1.-smoothstep(.08,.78,fp);
  // The brightest facets are smoother, but occupy the same pixel footprint.
  float a2Glint=max(materialVariance*.14,.00022)+filterVariance;
  float dGlintDen=(1.-NH*NH)+a2Glint*NH*NH;
  float Dglint=a2Glint/(3.14159*max(dGlintDen*dGlintDen,1.e-8));
  float Dtotal=mix(D,D*.68+Dglint*.38,glintFade*(1.-.55*uDaySea.z));
  float Fh=.02+.98*pow(1.-max(dot(H,V),0.),5.);
  col+=sunlight*(1.-cover)*Dtotal*Fh*.14*smoothstep(-.02,.06,L.y)*smoothstep(-.04,.09,dot(N,L))*(1.-foam)*glintVisibility.x;
  if(uMoonCol.r>0.){
    // A facet sends the moon toward the eye when its slope matches the
    // half-vector. Group unresolved slopes by pixel footprint at the horizon.
    vec3 halfMoon=V+uMoonDir; halfMoon*=inversesqrt(max(1.e-7,dot(halfMoon,halfMoon)));
    vec2 shortFacets=facetSlope*.58;
    float ripples=smoothstep(.001,.018,uRough)*(1.-uGaleSea.x);
    vec2 slopeError=waterSlope-shortFacets*(.48*ripples)-halfMoon.xz/max(halfMoon.y,.06);
    float width=.028+.27*uRough+min(fp*.021,.047);
    // Partial derivatives supply the projected pixel ellipse. A row of distant
    // waves can cover many more metres in depth than across its crest.
    vec2 ddx=clamp(dFdx(slopeError),vec2(-.45),vec2(.45));
    vec2 ddy=clamp(dFdy(slopeError),vec2(-.45),vec2(.45));
    vec2 variance=vec2(width*width)+(ddx*ddx+ddy*ddy)*.083333;
    float covariance=(ddx.x*ddx.y+ddy.x*ddy.y)*.083333;
    float det=max(variance.x*variance.y-covariance*covariance,1.e-8);
    vec2 ellipse=vec2(variance.y*slopeError.x-covariance*slopeError.y,
                      variance.x*slopeError.y-covariance*slopeError.x);
    float facet=exp(-.5*dot(slopeError,ellipse)/det)*inversesqrt(det);
    float scatter=4.*width*width+pixelVariance+.0024;
    float glints=.82*facet+.18*exp(-.5*dot(slopeError,slopeError)/scatter)/scatter;
    float incidence=clamp(dot(V,halfMoon),0.,1.);
    float fresnel=.021+.979*pow(1.-incidence,5.);
    float reach=smoothstep(-.012,.085,dot(N,uMoonDir))*(1.-cover)*(1.-foam);
    col+=moonlight*(.046*glints*fresnel*reach*glintVisibility.y);
  }
  // Keep neighbouring hull pixels available through the moon and water slope derivatives.
  if(insideHull){
    // The image records the cut. A copy from a neighbour would put water inside the planking.
    if(uSeaImage>0.){o=vec4(-1.,-1.,-1.,-dist);return;}
    discard;
  }
  // lantern
  vec3 lv=uLanternPos-vWorld; float ld=length(lv); lv/=max(ld,.001);
  // The oil lamp is a small area emitter. Larger facets only catch its light
  // where the fine ripples turn through the lamp's reflected solid angle.
  if(uLanternCol.r>.001 && ld<32.){
    vec2 fleck=sampleWaveDetail(uv1).ba*.85;
    vec3 facetN=normalize(N-vec3(fleck.x,0.,fleck.y)*smoothstep(.002,.023,uRough)*.69);
    vec3 halfLamp=normalize(lv+V);
    float width=.019+min(.045,.024/max(ld,.4))+min(.033,fp*.045);
    float incidence=clamp(dot(facetN,halfLamp),0.,1.);
    float glint=exp(-(1.-incidence)/(width*width));
    float daylight=smoothstep(-.12,.23,uSunDir.y);
    float skyFill=dot(uAmbTop+.45*uFogCol,vec3(.2126,.7152,.0722));
    float contrast=mix(1.,1./(1.+58.*skyFill),daylight);
    float falloff=(1.-smoothstep(21.,32.,ld))/(1.+ld*ld*.34);
    col+=uLanternCol*(contrast*falloff)*(.82*glint+.012*max(dot(N,lv),0.));
  }
  // foam shading
  vec3 foamCol=amb*.9+sunlight*(max(dot(N,L),0.)*.55+.12)+moonlight*.25;
  // The rim picks up overhead light; the thin foam left in the trough stays blue-grey.
  float rim=clamp(.54+.52*swellNormal.y+.23*vH/(uWaveH+.12),.58,1.43);
  // Wet bubbles scatter the broad patch of sky above the crest, even when
  // the direct beam is blocked. They lose that fill as cloud light fades at dusk.
  vec3 crestLight=max(amb,uHorizon*.56+uZenith*.30);
  // Dense new bubbles scatter skylight from the wave lip. A thin remnant
  // coats the water further downslope and has very little diffuse return.
  foamCol+=crestLight*(1.28*sqrt(spiller)+2.25*freshBubbles);
  foamCol+=crestLight*(.48*wakeFoam);
  foamCol+=crestLight*(1.75*sqrt(rockFoam)+.90*sqrt(shore));
  foamCol*=mix(1.,rim*(1.05+.58*spiller),uGaleSea.x);
  if(uCoastalBank.z>.002){
    // A break in the low deck reflects as scattered silver facets on the windward slopes.
    vec3 slit=normalize(vec3(uCoastalBank.x+85.,245.,uCoastalBank.y-44.));
    vec3 halfway=normalize(V+slit);
    float facet=max(0.,dot(N,halfway));
    float peak=smoothstep(.03,.88,crest);
    float broken=smoothstep(.18,.78,ft+clamp(.55-J,-.3,.55)*.22);
    float glint=pow(facet,96.)*(.16+.84*peak)*(.21+.79*broken);
    float overcast=uCoastalBank.z;
    col*=1.-overcast*(.17+.24*(1.-peak));
    col+=uFogCol*vec3(.91,1.,1.06)*glint*overcast*1.75;
    foamCol+=uFogCol*vec3(2.6,2.75,2.85)*overcast*(.32+.68*peak)*(.67+.33*broken);
  }
  if(uMythBank.x>.002){
    // A hole in the bank is an extended light source just above the sea.
    // Each facet returns a different part of it, broken up by the next swell.
    vec3 opening=normalize(vec3(uMythBearing.x,.038,uMythBearing.y));
    vec3 radiance=skyRadianceAt(skyProbeUV(opening),1.5);
    vec3 across=vec3(opening.z,0.,-opening.x);
    float side=dot(R,across);
    float height=R.y-opening.y;
    float aperture=exp(-side*side*31.-height*height*57.)*smoothstep(.62,.98,dot(R,opening));
    float ridges=smoothstep(.21,.78,ft+.22*clamp(.72-J,-.4,.6));
    float visible=mix(.26,1.,visibleHorizon)*(1.-cover)*(1.-foam);
    float skyFace=smoothstep(-.16,.27,dot(swellNormal.xz,opening.xz));
    // At the tablet, suspended air in the exposed wave face returns pale
    // morning light. Before dawn the lee side receives very little fill.
    float night=uMythBank.x*uMythBank.y;
    col*=1.-night*(.67-.21*crestDepth-.10*skyFace);
    col+=uAmbTop*(uMythBank.x-night)*(.10+.29*crestDepth)*(.45+.55*skyFace);
    float silver=aperture*visible*F*(.32+.68*ridges);
    col+=radiance*(1.25*silver*uMythBank.x);
    foamCol+=radiance*(.28+.64*crest)*(.34+.66*ridges)*uMythBank.x;
  }
  col*=1.-min(.30,rainShadow)*(1.-foam);
  col+=rainSheen*(.64*uFogCol+.52*amb+.18*sunlight+.24*moonlight)*(1.-.72*foam);
  if(algae>.001){
    vec3 fronds=mix(vec3(.030,.073,.018),vec3(.153,.180,.038),blades);
    vec3 wet=fronds*downLight+refl*(.09+.29*F);
    col=mix(col,wet,algae*.90);
  }
  col+=motes*vec3(.055,.29,.49);
  // Separate thick sun-catching foam crests from thin translucent draining lace.
  float foamBody=smoothstep(.08,.78,foam);
  float foamMicro=.86+.26*ft+.10*clamp(dot(N,L),0.,1.);
  vec3 lacyFoam=mix(mix(body+sss,foamCol*.74,.58),foamCol*foamMicro,foamBody);
  col=mix(col,lacyFoam*.94,foam);
  // Phosphor fires where flanks push water or a landing has just displaced it.
  if(uWhaleImpact.w>.001){
    vec2 d=xz-uWhaleImpact.xy;
    float age=uWhaleImpact.z, radius=2.1+1.38*age;
    if(dot(d,d)<(radius+4.)*(radius+4.)){
      float grain=texture(uSeaFilm,(xz+N.xz*.75)*.065).g;
      float gap=length(d)-radius+(grain-.5)*2.2;
      float ring=exp(-gap*gap/(.64+.20*age));
      float foamCloud=exp(-dot(d,d)/(7.+3.2*age))*(1.-smoothstep(.2,4.7,age));
      whaleShear+=uWhaleImpact.w*(.76*ring+.52*foamCloud)*(.12+.88*smoothstep(.26,.72,grain));
    }
  }
  col+=vec3(.012,.29,.39)*whaleShear;
  // Plankton flash where water is sheared. Churn follows the emitted stern
  // track; bow lips, spilling crests and shore breaks can also fire a patch.
  if(uBio>.001){
    float vesselShear=max(wakeC*.73,wakeFoam*1.47);
    float breakers=max(freshBubbles*.85,foamJ*uFoamAmt*.60);
    float agitation=max(vesselShear,max(breakers,max(shore,rockFoam)*.64));
    if(agitation>.008){
      // The two scales are sampled in water coordinates so the flashes move
      // with the surface, including when the floating origin is shifted.
      vec2 drift=xz+warp*.38+N.xz*.11-uWindTravel*.0625;
      float colony=pnoise(drift*.5,vec2(128.));
      vec2 uv=drift*.25+vec2(.119,.373);
      vec4 film=textureLod(uSeaFilm,uv,max(0.,log2(fp*.25*float(textureSize(uSeaFilm,0).x))));
      float threads=smoothstep(.31,.76,ft+.39*(colony-.5)+.21*(film.a-.5));
      // Individual colonies flash as soft points. Integrate their area over
      // the pixel footprint so a distant wake does not blink one square at a time.
      vec2 colonyUV=drift*16., cell=mod(floor(colonyUV),4096.);
      float seed=hash12(cell);
      vec2 where=fract(colonyUV)-.5-.45*(vec2(hash12(cell+4.3),hash12(cell+7.1))-.5);
      float area=.029+min(1.,fp*fp*21.33);
      float pointLight=.029/area*exp(-.5*dot(where,where)/area);
      float pulse=.38+.62*(.5+.5*cos(seed*17.+uWorldT*(1.7+.9*seed)))*(.5+.5*cos(seed*17.+uWorldT*(1.7+.9*seed)));
      float flecks=pow(seed,7.)*pulse*mix(pointLight,.18,smoothstep(.025,.095,fp));
      float filaments=smoothstep(.18,.83,film.b)*(.42+.58*film.a);
      float emission=agitation*threads*(.014+.23*filaments+3.9*flecks);
      col+=uBioCol*vec3(.30,1.,.73)*emission*uBio;
    }
  }
  if(uSwimmerArea.w>.001 && localSea.z>.001){
    float light=localSea.z*uSwimmerArea.w;
    // Look through the displaced skin into the top metre of water. The
    // bodies and their older shed trails respond to a slightly different depth.
    vec3 submergedNormal=normalize(mix(swellNormal,N,.24));
    vec3 ray=refract(-V,submergedNormal,.750);
    vec2 uv=(vWorld.xz-uSwimmerArea.xy+ray.xz*.86/max(.34,-ray.y))*uSwimmerArea.z+.5;
    float edge=max(abs(uv.x-.5),abs(uv.y-.5));
    if(edge<.5){
      vec3 swim=texture(uSwimmerMap,uv).rgb;
      swim.r=texture(uSwimmerMap,uv-ray.xz*.45/max(.34,-ray.y)*uSwimmerArea.z).r;
      float through=(1.-.72*F)*(1.-smoothstep(.43,.50,edge))*(1.-.83*foam);
      float scatter=.62+.38*ft;
      vec3 lum=vec3(.011,.21,.81)*swim.r*scatter
              +vec3(.018,.52,.76)*swim.g
              +vec3(.17,.87,1.30)*swim.b;
      col+=lum*through*light;
    }
    // The wake uses the displaced-water track and the breaking bow lip,
    // independently of where schools happen to be swimming.
    float turn=max(.68*wakeC,1.2*wakeFoam);
    if(turn>.009){
      vec2 churnUV=(xz+warp*.43+N.xz*.08)*.25-uWindTravel*.015625;
      vec4 torn=textureLod(uSeaFilm,churnUV,max(0.,log2(fp*256.)));
      float shreds=smoothstep(.34,.76,ft+.26*(torn.a-.5));
      float beads=smoothstep(.44,.89,torn.b);
      col+=light*turn*shreds*(vec3(.003,.09,.42)+beads*vec3(.016,.49,.83));
    }
  }
  if(uStrike.w>.001){
    // The mirror already contains the channel. An extended cloud source
    // reaches rough facets and bubbles outside that sharp reflection.
    vec3 delta=lightningDelta(vWorld), strike=delta/max(length(delta),1.);
    float lit=smoothstep(-.20,.63,dot(swellNormal,strike));
    float reflected=pow(max(dot(R,strike),0.),12.)*openSky;
    float exposed=lit*(.12+.62*crestDepth);
    float kick=.025+.21*exposed+(.09+.34*lit)*foam+.26*reflected*F*(1.-cover);
    col+=2.8*vec3(.55,.64,.83)*lightningIrradiance(delta)*kick;
  }
  // distance haze into horizon
  vec3 hd=normalize(vec3(-V.x,0.,-V.z)+vec3(0.,.012,0.));
  vec3 horizon=skyCol(hd,false,false);
  float hz=smoothstep(1500.,14000.,dist);
  col=mix(col,horizon,hz);
  float fogF=1.-exp(-dist*uFogDen);
  col=mix(col,mix(uFogCol,horizon,uCoastalBank.z),fogF);
  float rainPath=0.;
  offshoreView(-V,dist,0.,col,rainPath);
  o=vec4(col,uSeaImage>0. ? -dist : 1.);
}`;
// The multisampled copy of the sea shaded into the single-sample image.
const FS_OCEAN_RESOLVE = PREC + SHADED_IMAGE + `
in vec3 vWorld; out vec4 o;
void main(){
  vec3 colour;
  if(!shadedSurface(vWorld,-1.,colour) || colour.r<-.5)discard;
  o=vec4(colour,1.);
}`;

export {
  EEL_SWIM, FS_OCEAN, FS_OCEAN_RESOLVE, OCEAN_UNI, PASSAGE_FRONTS, PASSAGE_WAVE_SPEED, RAIN_CONTACT, STORM_WAVE_SPACING,
  STORM_WAVE_SPEED, STORM_WAVE_TRAINS, STORM_WAVE_WIDTH, TRENCH, VS_OCEAN, WAIST_SHEER, bowHead,
  shoreEncoding
};
