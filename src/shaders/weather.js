import { COLOR_STORAGE } from '../render/context.js';
import { CLOUD_LIGHT, LIGHTNING_LIGHT, NW, PREC, SURGE_WAVE } from './sky.js';
import { OCEAN_UNI, RAIN_CONTACT, WAIST_SHEER } from './ocean.js';
import { junkShelter } from '../vessels/junk-geometry.js';

/* ---------- rain (lines) ---------- */
// Wind strips water from short breaking sections. Dense, fine aerosol and
// larger ballistic drops leave the displaced surface in the same packets.
const VS_SPINDRIFT = PREC + OCEAN_UNI + `
uniform mat4 uVP; uniform vec3 uCamPos; uniform vec2 uOrigin,uGridId,uWind;
uniform float uT,uSeaHeight,uWindSpeed,uStrength,uAerosolCount,uDropStart,uFocal,uAspect;
flat out vec4 vSpray; flat out vec4 vJet;
float sprayHash(vec2 p){
  vec3 v=fract(p.xyx*vec3(.1031,.0973,.1099));v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
void main(){
  int ring=gl_InstanceID/441, id=gl_InstanceID%441, vid=gl_VertexID;
  float spacing=ring==0?5.:15.;
  vec2 cell=floor((uOrigin+uCamPos.xz)/spacing)+vec2(id%21-10,id/21-10);
  vec2 key=mod(cell+uGridId*(15./spacing),1966080./spacing);
  float phase=sprayHash(key+15.3), cadence=1.62+1.25*sprayHash(key+37.1);
  float clock=uT/cadence+phase;
  key+=vec2(43.,59.)*mod(floor(clock),127.);
  vec2 random=vec2(sprayHash(key+5.5),sprayHash(key+7.1));
  vec2 site=(cell+.12+.76*random)*spacing-uOrigin;
  float age=fract(clock)*cadence, range=length(site-uCamPos.xz);
  float fade=1.-smoothstep(spacing*8.,spacing*10.,range);
  if(ring==1)fade*=smoothstep(32.,46.,range);
  fade*=smoothstep(5.,12.,range);
  // Late droplets can still be visible when the cell reseeds or reaches its age cap.
  fade*=smoothstep(0.,.16,min(cadence,1.78)-age);
  float scale=(ring==0?1.:1.68)*(.77+.49*random.x)*(.77+.12*min(6.,uSeaHeight));
  vec4 centre=uVP*vec4(site.x,0.,site.y,1.);
  bool drops=float(vid)>=uAerosolCount;
  if(drops)vid+=int(uDropStart-uAerosolCount);
  vSpray=vec4(0.);vJet=vec4(0.);gl_PointSize=1.;
  if(fade<.002 || centre.w< -12. || abs(centre.x)>max(0.,centre.w)+24.){
    gl_Position=vec4(2.,2.,2.,1.);return;
  }
  // Correlated groups follow fingers of water tearing off the same ridge.
  vec2 salt=key+float(vid+11)*vec2(9.3,31.4);
  float a=sprayHash(salt+23.7), b=sprayHash(salt+45.9), c=sprayHash(salt+80.2);
  vec2 finger=key+float(vid/8)*vec2(3.4,12.6);
  float along=clamp(sprayHash(finger+8.9)+.24*(a-.5),0.,1.);
  float family=mix(sprayHash(finger+45.),b,.39);
  float release=.55*family+.12*(b-.5);
  release+=.13*along;
  float t=max(0.,age-release);
  // A short, irregular front releases the water progressively along its length.
  vec2 across=vec2(uWind.y,-uWind.x);
  float crestSpan=mix(3.2,6.8,random.y);
  vec2 source=site+across*((along-.5)*crestSpan+(family-.5)*.85)*scale
                  +uWind*(.38*sin(along*5.+6.28*random.y)+family*.46)*scale;
  vec2 offset=vec2(0.),packet=vec2(0.); float elevation=0.,jxx=1.,jzz=1.,jxz=0.,orbital=0.;
  float footprint=mix(max(.4,.019635*range),.034*range,smoothstep(25.,28.,range));
  elevation+=shoreSwell(source,t,smoothstep(2.5*footprint,5.*footprint,uW2[0].w),
                                  smoothstep(5.*footprint,10.*footprint,uW2[0].w)).z;
  for(int i=0;i<${NW};i++){
    vec4 w=uW[i],q=uW2[i];
    if(i==${SURGE_WAVE} && w.w==0.)break;
    float omega=sqrt(9.81*w.z), theta=w.z*dot(w.xy,source)+q.z+omega*t;
    float s=sin(theta),co=cos(theta),compression=q.x*w.z*w.w*s;
    float A=w.w*smoothstep(2.5*footprint,5.*footprint,q.w);
    float harmonicLod=smoothstep(5.*footprint,10.*footprint,q.w);
    if(inWindSet(i))packet+=A*harmonicLod*vec2(s,co);
    float shape=q.y*harmonicLod;
    elevation+=A*waveProfile(s,co,shape).x;
    offset+=q.x*A*co*w.xy;
    jxx-=compression*w.x*w.x; jzz-=compression*w.y*w.y; jxz-=compression*w.x*w.y;
    orbital+=q.x*w.w*omega*s*dot(w.xy,uWind);
  }
  float J=jxx*jzz-jxz*jxz;
  elevation+=boundSet(packet)+passageSwell(source+offset,t).x;
  float crest=1.-J+.075*clamp(elevation/max(.4,.5*uSeaHeight),-.65,1.);
  float stripping=smoothstep(.075,.79,uStrength);
  float breaking=smoothstep(mix(.255,.060,stripping),mix(.405,.203,stripping),crest);
  breaking*=smoothstep(-.14,.34,elevation/max(.5,.43*uSeaHeight))*mix(smoothstep(.48,.90,random.y),1.,stripping);
  float gust=.76+.24*sin(3.8*along+6.28*random.y);
  float lift=(1.25+1.06*breaking+.065*uWindSpeed+.55*random.y*random.y)*gust*sqrt(scale);
  // Heavy drops arc back into the crest. Fine spray is stripped off lower
  // and catches the gust faster, stretching the cloud along the wave face.
  lift*=mix(.36,1.,stripping)*(drops?1.:mix(.60,.91,family));
  float kick=mix(.72,1.40,c), gravity=drops?7.:3.6;
  float y=elevation+.06+lift*kick*t-.5*gravity*t*t;
  float forward=(drops?.14:.23)*uWindSpeed+max(0.,orbital)*.33;
  float drag=((drops?.13:.21)+.07*family)*uWindSpeed;
  float lateral=((along-.5)*.74+(b-.5)*.83)*scale;
  vec2 drift=uWind*(forward*t+drag*t*t)+across*lateral*t;
  vec2 world=source+offset+drift;
  float alive=smoothstep(0.,.10,age-release)*(1.-smoothstep(.69,1.50,t));
  gl_Position=uVP*vec4(world.x,y,world.y,1.);
  float burst=.64+.36*random.y*random.y;
  float opacity=uStrength*fade*breaking*alive*burst*smoothstep(4.,13.,gl_Position.w);
  if(opacity<.002){gl_Position=vec4(2.,2.,2.,1.);return;}
  float diameter=drops?(.010+.037*c*c):(.18+.30*b+.73*t)*(.81+.4*c);
  float pixel=uFocal*diameter*scale/max(.15,gl_Position.w);
  gl_PointSize=clamp(pixel,drops?1.2:2.,drops?10.:76.);
  if(drops) opacity*=min(1.,pixel*pixel/1.44);
  // Resolve wind shear along the projected trajectory. Orientation changes
  // naturally between a head-on view and looking along a breaking crest.
  vec2 flow=uWind*(forward+2.*drag*t)+across*lateral;
  vec4 motion=uVP*vec4(flow.x,lift*kick-gravity*t,flow.y,0.);
  vec2 projected=(motion.xy-gl_Position.xy*motion.w/gl_Position.w)*vec2(uAspect,1.);
  vJet=vec4(normalize(projected+vec2(.0001)),sprayHash(salt+2.)*31.,c);
  vSpray=vec4(opacity,t,family,drops?1.:0.);
}`;
const FS_SPINDRIFT = PREC + `
uniform highp sampler3D uCloudNoise; uniform vec3 uTint;
flat in vec4 vSpray; flat in vec4 vJet; out vec4 o;
vec2 salt2(vec2 p){
  vec3 v=fract(p.xyx*vec3(.1031,.0973,.1099));v+=dot(v,v.yzx+33.33);
  return fract((v.xx+v.yz)*v.zy);
}
// Tiny bright grains merge into the locally averaged veil below pixel scale.
float droplets(vec2 p){
  vec2 cell=floor(p), uv=fract(p), s=salt2(cell);
  vec2 delta=(uv-(.21+.58*s))*vec2(1.18,.78);
  float r=.105+.16*s.y, a=clamp(max(fwidth(p.x),fwidth(p.y))*.51,.035,.48);
  float grain=(1.-smoothstep(r-a,r+a,length(delta)))*(.46+.54*s.x);
  return mix(grain,.088,smoothstep(.31,.88,a*2.));
}
void main(){
  float alpha=vSpray.x;
  vec2 point=vec2(gl_PointCoord.x,1.-gl_PointCoord.y)*2.-1.;
  vec2 q=vec2(dot(point,vec2(-vJet.y,vJet.x)),dot(point,vJet.xy));
  if(vSpray.w>.5){
    float r=dot(q*vec2(1.23,1.),q*vec2(1.23,1.)); if(r>=1.)discard;
    alpha*=.85*smoothstep(0.,.72,1.-r);
    o=vec4(uTint*(1.15+.40*(1.-r))*alpha,alpha);return;
  }
  float t=vSpray.y, seed=vJet.z;
  vec3 uv=vec3(q*vec2(2.7,1.7),t*.62)+vec3(seed*1.7,seed,seed*.71);
  float roll=texture(uCloudNoise,uv/32.).r;
  q.x+=(roll-.5)*.39;
  float width=mix(.35,.74,vJet.w)*(.89-.22*q.y);
  float r=length(q/vec2(width,1.));
  float edge=(1.-smoothstep(.25+.20*roll,.78+.21*roll,r));
  if(edge<.015)discard;
  float filaments=texture(uCloudNoise,(uv*vec3(5.6,2.7,2.3)+4.)/32.).r;
  float strands=smoothstep(.30,.76,.62*filaments+.38*roll);
  vec2 grainUV=q*vec2(17.,22.)+seed*17.;
  float grain=droplets(grainUV)+.55*droplets(grainUV*1.68+6.);
  alpha*=edge*(.073+.25*strands+.52*grain)/(1.+.59*t*t);
  o=vec4(uTint*(.90+.40*strands+.32*min(grain,1.))*alpha,alpha);
}`;

const VS_RAIN = PREC + OCEAN_UNI + RAIN_CONTACT + LIGHTNING_LIGHT + `
uniform mat4 uVP; uniform vec3 uCamPos; uniform float uT,uCount,uFocal,uRain;
uniform vec2 uWindV,uTravel,uViewport;
uniform vec3 uRainKey,uRainDirect;
uniform mat4 uShelterFromWorld; uniform float uSheltered;
uniform vec4 uCampAxes,uCampBounds;
uniform vec2 uCampOrigin,uCampHeights;
flat out vec3 vRainLight;
out vec2 vDrop; out float vA,vBead,vFlash;
void main(){
  const vec2 corners[4]=vec2[4](vec2(-1,0),vec2(1,0),vec2(-1,1),vec2(1,1));
  int i=gl_InstanceID;uint id=uint(i);vDrop=corners[gl_VertexID];
  vec3 p,vel;float diameter,weight,shutter;
  vBead=0.;vFlash=rainUnit(id+536u);
  if(i<576){
    // Observe the last few metres of the larger drops over nearby water.
    // At contact the raised beads travel away from the incoming trajectory.
    vec2 cell=floor(uCamPos.xz*1.25)+vec2(i%24-12,i/24-12);
    vec4 hit=rainStrike(cell,uT,320.,157u);vFlash=.64*hit.w+.36*hit.x;
    float t=hit.z,alive=smoothstep(hit.w*.94,hit.w*.94+.057,uRain);
    float rebound=.105+.080*hit.w;
    if(alive<.001 || t>rebound){vA=0.;gl_Position=vec4(2.,2.,2.,1.);return;}
    vec2 q=(cell+hit.xy)*.8;
    vec3 contact=nearWavePoint(q,t);
    vec2 impactWind=uWindV*(.79+.28*hit.w);float fall=5.6+2.5*hit.w;
    vel=vec3(impactWind.x,-fall,impactWind.y);p=contact+vec3(0.,.008,0.)+vel*t;
    weight=alive*(1.-smoothstep(7.1,9.2,length(q-uCamPos.xz)))*smoothstep(-.64,-.35,t);
    diameter=.0029+.0024*hit.w;shutter=.023+.012*uRain;
    if(t>=0.){
      float angle=6.28318*fract(13.9*hit.w+hit.x);
      vec2 scatter=impactWind*.10+vec2(cos(angle),sin(angle))*(.34+.40*hit.w);
      float v0=5.7*rebound;
      p=contact+vec3(scatter.x*t,.012+t*(v0-5.65*t),scatter.y*t);
      vel=vec3(scatter.x,v0-11.3*t,scatter.y);vBead=1.;diameter=.0075+.005*hit.w;shutter=.013;
      weight*=smoothstep(0.,.018,t)*(1.-smoothstep(.42*rebound,rebound,t));
    }
  }else{
    id-=576u;uint seed=rainHash(id+65537u);
    // Nested volumes supply real parallax and depth occlusion. A band fades
    // before its tile edge, and fresh drops replace it in the next volume.
    uint lane=id&7u;float tier=lane<2u?0.:lane<5u?1.:lane<7u?2.:3.;
    float B=16.*exp2(tier), sizeRoll=rainUnit(seed+5u);
    float calibre=pow(sizeRoll,1.4);
    // Small drops settle slowly and follow the wind. Quantised speeds close
    // each tile exactly when the wrapped wind transport or clock rolls over.
    float slip=floor((1.30-.63*calibre+.08*(rainUnit(seed+7u)-.5))*32.+.5)/32.;
    float fall=floor(mix(3.2,9.6,calibre)*256./B+.5)*B/256.;
    vec3 r=vec3(rainUnit(seed+1u),rainUnit(seed+2u),rainUnit(seed+3u));
    vec3 drift=vec3(uTravel.x*slip,-fall*uT,uTravel.y*slip);
    vel=vec3(uWindV.x*slip,-fall,uWindV.y*slip);
    p=mod(B*r+drift-uCamPos+B*.5,B)+uCamPos-B*.5;
    float range=length(p-uCamPos);
    float entry=tier==0.?smoothstep(.85,2.7,range):smoothstep(B*.085,B*.205,range);
    float exitBand=1.-smoothstep(B*.38,B*.49,range);
    float birth=smoothstep(0.,42.,uCount-float(id));
    float gust=.80+.20*sin(6.2831853*dot(p.xz-uTravel*.50,vec2(3.,-2.))/256.+.79*sin(uT*.09817477));
    // Heavier drops gradually join the finer suspended rain, in place.
    float largeLimit=mix(.54,1.16,smoothstep(.05,.85,uRain));
    float population=1.-smoothstep(largeLimit-.12,largeLimit+.10,sizeRoll);
    weight=birth*entry*exitBand*(.53+.47*rainUnit(seed+4u))*gust*population;
    diameter=mix(.0024,.0096,calibre)*(1.+.54*tier);
    shutter=mix(.019,.046,calibre)*(.87+.26*rainUnit(seed+6u));
  }
  float range=length(p-uCamPos);
  if(uSheltered>1.5){
    vec2 offset=p.xz-uCampOrigin, local=vec2(dot(offset,uCampAxes.xy),dot(offset,uCampAxes.zw));
    float front=(local.y-uCampBounds.z)/(uCampBounds.w-uCampBounds.z);
    float canopy=mix(uCampHeights.x,uCampHeights.y,clamp(front,0.,1.));
    // Include the tail of a fast streak as it passes the canvas lip.
    if(all(greaterThanEqual(local,uCampBounds.xz)) && all(lessThanEqual(local,uCampBounds.yw)) && p.y<canopy+.12){
      vA=0.;gl_Position=vec4(2.,2.,2.,1.);return;
    }
  }else if(uSheltered>.5 && range<6.){
    vec3 local=(uShelterFromWorld*vec4(p,1.)).xyz;
    if(abs(local.x)<1.13 && local.y>.75 && local.y<2.25 && local.z>${junkShelter.stern} && local.z<${junkShelter.bow}){
      vA=0.;gl_Position=vec4(2.,2.,2.,1.);return;
    }
  }
  shutter=min(shutter,range*.042/max(.1,length(vel)));
  vec4 head=uVP*vec4(p,1.),tail=uVP*vec4(p-vel*shutter,1.);
  if(min(head.w,tail.w)<.23 || weight<.001){vA=0.;gl_Position=vec4(2.,2.,2.,1.);return;}
  vec2 travel=(tail.xy/tail.w-head.xy/head.w)*.5*uViewport;
  vec2 side=length(travel)>.01?normalize(vec2(-travel.y,travel.x)):vec2(1.,0.);
  float px=diameter*uFocal/head.w,halfWidth=.64+.48*min(3.2,px);
  vec4 clip=mix(head,tail,vDrop.y);
  clip.xy+=side*(halfWidth*vDrop.x*(1.-.33*vDrop.y))*clip.w*2./uViewport;
  vec3 sight=(p-uCamPos)/max(range,.01);
  float direct=max(0.,dot(sight,uRainKey));
  vRainLight=uRainDirect*(.04+.62*direct*direct*direct*direct);
  if(uStrike.w>.001){
    vec3 delta=lightningDelta(p);
    float toward=max(0.,dot(sight,delta)/max(length(delta),1.));
    vRainLight+=vec3(.43,.49,.61)*(2.5*lightningIrradiance(delta))*(.12+.97*pow(toward,4.));
  }
  vA=weight*min(1.,px/halfWidth)*(.59+.24*uRain);
  gl_Position=clip;
}`;
const FS_RAIN = PREC + `in vec2 vDrop;in float vA,vBead,vFlash;flat in vec3 vRainLight;uniform vec3 uCol;out vec4 o;
void main(){
  float x=abs(vDrop.x),t=vDrop.y;
  float core=1.-smoothstep(.03,1.,x);
  float head=smoothstep(0.,.095,t);
  float streak=head*(1.-smoothstep(.22,1.,t));
  float highlight=.64+.44*(1.-smoothstep(.12,.46,t))+.26*vFlash;
  float a=vA*core*streak;
  o=vec4((uCol+vRainLight)*a*(highlight+.30*vBead),a);
}`;

/* ---------- spray points ---------- */
const VS_PTS = PREC + `
layout(location=0) in vec4 aP; // xyz, life 0..1
layout(location=1) in float aS; // diameter; a negative sign selects flying bow droplets
layout(location=2) in vec3 aVelocity;
uniform mat4 uVP; uniform vec3 uCamPos; uniform vec2 uViewport; uniform float uPixH;uniform vec4 uWhaleImpact;
flat out float vPhosphor;
out float vL; out float vBig; out vec3 vEllipse; flat out float vSeed;
void main(){
  vL=aP.w; vBig=aS<0.?(aS<-.17?-2.:-1.):step(.3,aS);
  vPhosphor=uWhaleImpact.w>0.?uWhaleImpact.w*(1.-smoothstep(4.,10.,length(aP.xz-uWhaleImpact.xy)))
    *(1.-smoothstep(1.3,3.3,uWhaleImpact.z))*exp(-.18*max(aP.y,0.)):0.;
  vSeed=fract(sin(float(gl_VertexID)*.7231)*3672.418);
  vec4 c=uVP*vec4(aP.xyz,1.); gl_Position=c;
  float d=length(aP.xyz-uCamPos), sz=abs(aS)*(.6+.9*(1.-aP.w));
  vEllipse=vec3(1.,0.,1.);
  if((aS<0. || vPhosphor>.002) && aP.w>.001 && c.w>.1){
    vec4 dc=uVP*vec4(aVelocity,0.);
    vec2 velocity=(dc.xy-dc.w*c.xy/c.w)*uViewport/(2.*c.w);
    float motion=length(velocity);
    if(motion>.01) vEllipse.xy=velocity/motion;
    vEllipse.z=vBig< -1.5?1.36:1.35+min(2.,motion*.012/max(1.,uPixH*sz/d));
    if(aS<0.)sz*=vEllipse.z;
  }
  gl_PointSize=clamp(uPixH*sz/max(d,.5),1.,90.)*step(.001,aP.w);
}`;
const FS_PTS = PREC + `in float vL; in float vBig; in vec3 vEllipse; flat in float vSeed,vPhosphor; uniform vec3 uCol, uBowCol; out vec4 o;
void main(){
  vec2 q=gl_PointCoord*2.-1.; q.y=-q.y;
  vec2 aligned=vec2(dot(q,vEllipse.xy),dot(q,vec2(-vEllipse.y,vEllipse.x))*vEllipse.z);
  if(vBig<0.){
    float flight=1.-vL;
    float fade=smoothstep(0.,.12,flight)*(1.-smoothstep(.44,.95,flight));
    if(vBig< -1.5){
      // A soft, wind-stretched group of unresolved droplets.
      aligned.y+=.22*sin(aligned.x*4.+9.*vSeed)*(.8-.3*aligned.x);
      float dist=dot(aligned,aligned);
      float ripple=.69+.31*sin(6.*aligned.x-2.*aligned.y+13.*vSeed)*sin(4.8*aligned.y+vSeed);
      float a=fade*(.084+.055*vSeed)*exp(-3.8*dist)*ripple*(1.-smoothstep(.56,1.,dist));
      o=vec4(uBowCol*vec3(.73,.82,.85)*a,a); return;
    }
    // A liquid ligament tapers toward the tail. Only its short sun-facing edge flashes.
    aligned.y=aligned.y*mix(1.6,.83,smoothstep(-.8,.8,aligned.x))+.11*sin(2.6*aligned.x+vSeed*6.);
    float dist=dot(aligned,aligned);
    float body=exp(-2.9*dist)*(1.-smoothstep(.56,1.,dist));
    float glint=exp(-13.*dot(aligned-vec2(.26,.16),aligned-vec2(.26,.16)));
    float a=fade*body*(.28+.12*vSeed);
    o=vec4(uBowCol*mix(vec3(.39,.54,.60),vec3(.94),glint)*a,a);return;
  }
  float r=dot(aligned,aligned); if(r>1.) discard;
  float a=mix((1.-r)*vL*.55,(1.-r)*(1.-r)*(1.-r)*vL*.22,vBig);
  o=vec4((uCol+vPhosphor*vec3(.012,.61,.82)*(.16+.58*vSeed))*a,a);
}`;

// A pair of short-lived water sheets sheds spray from the bow shoulders.
// Each cross section follows a ballistic path from its own time of release.
const BOW_RIBS = 22, BOW_LAYERS = 7, BOW_SHEET_VERTS = 2 * BOW_RIBS * BOW_LAYERS * 6;
const VS_BOW_SPRAY = PREC + COLOR_STORAGE + CLOUD_LIGHT + WAIST_SHEER + `
uniform mat4 uVP, uInvBoat;
uniform vec3 uKeyDir, uEye;
uniform vec4 uOrigin, uSide, uFore, uShape, uHit;
uniform vec3 uVelocity, uAir, uRight, uUp; uniform vec2 uSlip, uWaterY; uniform vec4 uPlatform; uniform float uAftTaper;
out vec2 vUV; out vec3 vWorld; out float vOpacity, vFlight; flat out int vKind;
flat out vec2 vDropLight; flat out float vKeyPass;
float rand(float k){return fract(sin(mod(k+uOrigin.w,1371.89)*28.31)*4712.53);}
void main(){
  vKeyPass=mix(.14,1.,deckTransmission(uOrigin.xyz-uEye,uKeyDir,1.6)); vDropLight=vec2(0.);
  int id=gl_VertexID/6, corner=gl_VertexID%6;
  vec2 uv=vec2((corner==1||corner==2||corner==4)?1.:0.,(corner==2||corner==4||corner==5)?1.:0.);
  const int ribs=${BOW_RIBS}, layers=${BOW_LAYERS}, cells=ribs*layers;
  bool sheet=id<2*cells;
  float k=float(id), side, along, layer, variation;
  if(sheet){
    int cell=id%cells; side=id<cells?-1.:1.;
    along=(float(cell%ribs)+uv.x)/float(ribs);
    layer=(float(cell/ribs)+uv.y)/float(layers); variation=.5;
    vUV=vec2(along,layer); vKind=0;
  } else {
    float family=floor(float(id-2*cells)/5.);
    side=rand(family*2.7)<.5?-1.:1.;
    along=clamp(rand(family*3.3)+.085*(rand(k*1.17)-.5),0.,1.);
    layer=clamp(rand(family*.91)+.22*(rand(k*.87)-.5),0.,1.);
    variation=rand(k*1.7); vUV=uv*2.-1.; vKind=(id-2*cells)%5==0?2:1;
  }
  float age=uHit.x, bias=side*uHit.z, power=uHit.y*(1.-.72*max(-bias,0.));
  float delay=.085*along+.085*max(-bias,0.)+(.17+.065*power)*(1.-layer);
  float t=max(0.,age-delay);
  float z=min(uFore.w+.018*uShape.x,.475*uShape.x)-along*uShape.x*.17;
  float halfBeam=.5*uShape.y*pow(max(.001,1.-(2.*z/uShape.x)*(2.*z/uShape.x)),.62);
  float x=side*(uShape.w+halfBeam*(.93+.07*layer));
  vec3 p=uOrigin.xyz+uSide.xyz*(x-uSide.w)+uFore.xyz*(z-uFore.w);
  p.y=mix(p.y,side>0.?uWaterY.y:uWaterY.x,.85);
  p+=uVelocity*delay;
  float corrugation=sin(13.*along+side*2.+uOrigin.w+1.4*sin(along*7.+side))*.075+sin(26.*along-uOrigin.w)*.028;
  float jet=(2.25+2.30*sqrt(power)+.22*min(uHit.w,6.))*(.83+.19*sin(along*3.14)+corrugation);
  jet*=mix(.63,1.,layer)*(sheet?1.:.92+.22*variation);
  vec3 horizontal=-uSide.xyz*side*(.23+.42*sqrt(power))*(sheet?1.:.45+1.3*rand(k*.35))
                 -uFore.xyz*(.40+.92*power+.56*along)*(sheet?1.:.60+.9*variation);
  float drag=vKind==2?1.45:.68, carry=(1.-exp(-drag*t))/drag;
  vec3 entryV=uVelocity+horizontal+vec3(0.,jet,0.);
  // Water loses its inward normal velocity at the planking; it keeps
  // sliding along the shoulder as the overturning crest climbs aboard.
  float stationZ=2.*z/uShape.x;
  float entrySlope=1.24*uShape.y/uShape.x*stationZ*pow(max(.001,1.-stationZ*stationZ),-.38);
  vec2 normal=normalize(side*uSide.xz+entrySlope*uFore.xz);
  entryV.xz+=.68*(uSlip-normal*min(0.,dot(uSlip,normal)));
  // Headwind strips the fine droplets aft first. The heavy lip folds inboard.
  vec3 fold=-side*uSide.xyz*(.92+.95*power)*(sheet?1.:.3+1.3*variation);
  p+=(entryV-uAir)*carry+uAir*t+(fold+vec3(0.,-4.3,0.))*t*t;
  float vy=(entryV.y-uAir.y)*exp(-drag*t)+uAir.y-8.6*t;
  vFlight=t; vOpacity=smoothstep(0.,.055,age-delay)*(1.-smoothstep(.42+.08*power,1.03+.13*power,t));
  vOpacity*=mix(.46,1.,smoothstep(.05,1.,power))*(1.-.57*max(-bias,0.));
  vec3 local=(uInvBoat*vec4(p,1.)).xyz;
  float station=2.*local.z/uShape.x, deck=(.62+.36*max(station,0.)*max(station,0.)+.08*max(-station,0.)*max(-station,0.))*uShape.z;
  deck+=waistRiseAt(local.z);
  float rail=.5*uShape.y*(station>0.?pow(max(0.,1.-station*station),.62):sqrt(max(0.,1.-uAftTaper*station*station)));
  bool overDeck=abs(station)<1. && abs(abs(local.x)-uShape.w)<rail;
  if(abs(local.x)<uPlatform.x && local.z>uPlatform.z && local.z<uPlatform.w){
    deck=uPlatform.y; overDeck=true;
  }
  float radius=(.005+.013*variation*variation)*(.82+.20*power);
  if(vKind==2) radius=(.095+.15*variation)*(.80+.32*power);
  float penetration=deck+.035-local.y;
  if(overDeck && penetration>0. && vy<0.){
    // A returning sheet spreads briefly across the moving deck. The same contact
    // clips the low edge of the mist instead of projecting droplets through the planks.
    local.y=deck+.018; local.z-=min(.20,penetration*.47);
    if(!sheet) local.xz+=vUV*radius*vec2(1.35,2.3)*(1.+min(.9,penetration*3.));
    p=transpose(mat3(uInvBoat))*(local-uInvBoat[3].xyz);
    vOpacity*=.77*(1.-smoothstep(.01,.22,penetration));
  } else {
    if(overDeck) vOpacity*=smoothstep(-.03,vKind==2?radius:.08,local.y-deck);
    if(!sheet){
      vec3 velocity=(entryV-uAir)*exp(-drag*t)+uAir+2.*t*(fold+vec3(0.,-4.3,0.));
      vec2 axis=normalize(vec2(dot(velocity,uRight),dot(velocity,uUp)) + vec2(.001,.002));
      float stretch=vKind==2?1.45:1.55+min(length(velocity)*.22,1.75);
      vec2 quad=vec2(-axis.y,axis.x)*vUV.x+axis*vUV.y*stretch;
      vec2 key=vec2(dot(uKeyDir,uRight),dot(uKeyDir,uUp));
      vDropLight=.41*vec2(dot(key,vec2(-axis.y,axis.x)),dot(key,axis)/stretch);
      p+=(uRight*quad.x+uUp*quad.y)*radius;
    }
  }
  gl_Position=uVP*vec4(p,1.);
  vWorld=p;
  if(!sheet) vOpacity*=smoothstep(.38,1.5,gl_Position.w);
}`;
const FS_BOW_SPRAY = PREC + `
uniform vec3 uFoam, uWater, uDirect, uKeyDir, uEye; uniform vec4 uOrigin;
in vec2 vUV; in vec3 vWorld; in float vOpacity, vFlight; flat in int vKind; out vec4 o;
flat in vec2 vDropLight; flat in float vKeyPass;
float hash(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
void main(){
  float a=vOpacity; vec3 col;
  vec3 rel=vWorld-uEye, ray=normalize(rel);
  float forward=max(0.,dot(ray,uKeyDir));
  float scatter=forward*forward; scatter*=scatter;
  vec3 direct=uDirect*vKeyPass;
  if(vKind==0){
    vec2 uv=vUV, p=uv*vec2(16.,5.)+vec2(uOrigin.w,-vFlight*2.);
    float n=noise(p+1.25*noise(p*.42))*.66+noise(p*2.8)*.34;
    float fringe=smoothstep(.05,.2,uv.x)*smoothstep(0.,.16,1.-uv.x);
    float cord=noise(vec2(uv.x*21.+uv.y*2.+uOrigin.w,uv.y*2.-vFlight));
    float lip=.68+.25*cord+.05*n, d=(lip-uv.y-.09)/.16;
    float lace=smoothstep(.30,.69,n+.12*(1.-uv.y)-.19*vFlight);
    float rim=exp(-d*d)*smoothstep(.30,.73,cord);
    a*=fringe*(.24*lace+.32*rim)*smoothstep(0.,.20,uv.y)*(1.-smoothstep(lip-.12,lip+.036,uv.y));
    col=mix(uWater,uFoam,clamp(.16+.39*n+.22*rim,0.,1.));
    // Face orientation follows the bending sheet. Bright folds catch the
    // source in reflection while separated droplets transmit it forward.
    vec3 area=cross(dFdx(vWorld),dFdy(vWorld));
    vec3 normal=area*inversesqrt(max(1.e-16,dot(area,area)));
    float glint=max(0.,dot(reflect(-uKeyDir,normal),-ray));
    col+=direct*(.035+.13*abs(dot(normal,uKeyDir))*lace
          +(.08+.65*scatter+1.14*pow(glint,15.))*(.22*lace+.85*rim));
  } else {
    float r=dot(vUV,vUV); if(r>=1.) discard;
    if(vKind==2){
      float vapor=noise(vUV*2.5+uOrigin.w+vFlight*.6);
      a*=exp(-3.6*r)*(.071+.074*vapor)*(1.-smoothstep(.64,1.,r));
      col=mix(uWater,uFoam,.79)+direct*(.038+.98*scatter);
    }
    else {
      float glint=1.-smoothstep(.04,.70,length((vUV-vDropLight)*vec2(1.,1.4)));
      a*=exp(-2.4*r)*(1.-smoothstep(.57,1.,r))*(.26+.22*glint);
      col=mix(uWater,uFoam,.46+.38*glint)+direct*(.035+.24*scatter+glint*(.14+.94*scatter));
    }
  }
  o=vec4(col*a,a);
}`;

// An instanced patch of water leaves one bow shoulder. Its outer lip travels
// faster than its foot, rolls over, then breaks into the separate spray drops.
const VS_BOW_SHEET = PREC + `
layout(location=0) in vec4 aOrigin;  // position and side
layout(location=1) in vec4 aDrift;   // forward direction, speed retained, leeway
layout(location=2) in vec4 aLaunch;  // outward speed, upward speed, length, initial hull flare
layout(location=3) in vec4 aTime;    // age, lifespan, seed, contact strength
uniform mat4 uVP; out vec2 vUV; out vec3 vState;
void main(){
  const ivec2 corner[6]=ivec2[6](ivec2(0,0),ivec2(1,0),ivec2(1,1),ivec2(0,0),ivec2(1,1),ivec2(0,1));
  int cell=gl_VertexID/6; ivec2 q=ivec2(cell%20,cell/20)+corner[gl_VertexID%6];
  float s=float(q.x)/20., v=float(q.y)/7., seed=aTime.z;
  float t=max(0.,aTime.x-.048*s-.036*(1.-v));
  float crown=sin(3.14159*s), ripple=sin(12.*s+seed+1.25*sin(7.*s-seed));
  vec2 f=aDrift.xy, side=vec2(f.y,-f.x)*aOrigin.w;
  float lip=(.19+.81*v)*(.71+.29*crown)*(.91+.09*ripple);
  float curl=smoothstep(.55,1.,v);
  vec2 xz=aOrigin.xz + f*(aDrift.z*t-s*aLaunch.z-(.12+.20*s)*v*aLaunch.z)
        + side*(aLaunch.w*s+aLaunch.x*t*(.17+.77*v*v+.24*curl)*(.78+.22*crown)+aDrift.w*aOrigin.w*t);
  float y=aOrigin.y+aLaunch.y*t*(lip+.19*sin(3.14159*v)-.16*curl) - 4.905*t*t;
  gl_Position=uVP*vec4(xz.x,y,xz.y,1.);
  vUV=vec2(s,v); vState=vec3(t/aTime.y,aTime.z,aTime.w);
}`;
const FS_BOW_SHEET = PREC + `
in vec2 vUV; in vec3 vState; uniform vec3 uCol, uWater; out vec4 o;
float hash(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.1137,.0927));a+=dot(a,a.yzx+31.71);return fract((a.x+a.y)*a.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
void main(){
  float s=vUV.x, v=vUV.y, age=vState.x, seed=vState.y;
  vec2 p=vec2(s*8.+seed*5.,v*3.-age*.91);
  float bend=noise(p*.64+seed);
  float veins=noise(vec2(p.x*2.1+bend*2.+v*.55,p.y*.89+seed));
  float pore=noise(p*vec2(2.4,2.1)+vec2(bend*3.,veins));
  float crest=.66+.26*veins+.05*sin(s*10.+seed), dist=crest-v;
  float fringe=smoothstep(0.,.14,s)*smoothstep(0.,.17,1.-s);
  float body=smoothstep(-.055,.106,dist)*smoothstep(0.,.16,v);
  float roll=(dist-.085)/.15;
  float threads=smoothstep(.37,.72,veins+.12*pore)*exp(-roll*roll);
  float holes=smoothstep(.30,.67,pore+.24*(1.-v)-.19*age);
  float alpha=(.13*body*holes+.32*threads)*fringe*(.39+.61*vState.z)
             *smoothstep(0.,.14,age)*(1.-smoothstep(.43,.91,age));
  vec3 light=mix(uWater,uCol*.86,.27+.47*veins+.19*threads);
  o=vec4(light*alpha,alpha);
}`;

export {
  BOW_SHEET_VERTS, FS_BOW_SHEET, FS_BOW_SPRAY, FS_PTS, FS_RAIN, FS_SPINDRIFT, VS_BOW_SHEET,
  VS_BOW_SPRAY, VS_PTS, VS_RAIN, VS_SPINDRIFT
};
