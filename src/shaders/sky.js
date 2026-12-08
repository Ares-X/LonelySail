import { HAS_FLOAT } from '../render/context.js';

/* ============================================================
   GLSL — sky, ocean, boat, particles, post
   ============================================================ */
const SWELL_BANDS = 3, WIND_SET_END = 12, SURGE_WAVE = 16, NW = SURGE_WAVE + 1, ND = 16; // surface waves, then normal-only detail

const SKY_RADIANCE = `
uniform highp sampler2D uSkyReflection;
vec3 skyRadianceAt(vec2 uv,float lod){
  return textureLod(uSkyReflection,uv,lod).rgb${HAS_FLOAT ? '' : '*storageScale.z'};
}`;
const CLOUD_LIGHT = SKY_RADIANCE + `
uniform float uCloudBase;
vec2 skyProbeUV(vec3 d){
  float az=dot(d.xz,d.xz)>.00000001?atan(d.x,d.z):0.;
  return vec2(az/6.2831853+.5,asin(clamp(d.y,0.,1.))/1.5707963);
}
// Angular transmittance is stored alongside sky radiance. Intersect the
// illumination ray from this point with the deck before looking up its gap.
float deckTransmission(vec3 rel,vec3 key,float lod){
  float reach=max(0.,uCloudBase-rel.y)/max(key.y,.032);
  vec3 hit=rel+key*reach;
  return textureLod(uSkyReflection,skyProbeUV(normalize(hit)),lod).a;
}
vec2 cloudLightAt(vec3 rel,vec3 sun,vec3 moon,vec2 radiance){
  vec2 vis=vec2(1.);
  if(radiance.x>0.) vis.x=mix(.14,1.,deckTransmission(rel,sun,1.6));
  if(radiance.y>0.) vis.y=mix(.14,1.,deckTransmission(rel,moon,1.6));
  return vis;
}`;

const LIGHTNING_TRUNK_SEGMENTS=24, LIGHTNING_BRANCH_SEGMENTS=6;
const LIGHTNING_SEGMENTS=LIGHTNING_TRUNK_SEGMENTS+2*LIGHTNING_BRANCH_SEGMENTS;
const LIGHTNING_LIGHT = `
uniform vec4 uStrike; // rebased position and exposure-averaged radiance
vec3 lightningDelta(vec3 p){ return uStrike.xyz-p; }
float lightningIrradiance(vec3 delta){
  // A finite luminous channel has a bounded near field.
  return uStrike.w/(1.+dot(delta,delta)*.00000625);
}
vec3 lightningSource(vec3 p,float optical){
  float spread=lightningIrradiance(lightningDelta(p));
  return vec3(.67,.79,1.)*spread*2.65*exp(-max(0.,optical)*3.);
}`;
const SHOWER_INV_WIDTH=.435, SHOWER_FLOOR=-.23;
const SHOWER_WIDTH=1536, SHOWER_HEIGHT=384, SHOWER_STRIPS=16;
const GLSL_SHOWER_ATLAS_SAMPLING = `
uniform float uShowerBlend[${SHOWER_STRIPS}];
vec4 blendShowerLayers(highp sampler2DArray atlas,vec2 uv,float amount){
  if(amount<=0.) return textureLod(atlas,vec3(uv,0.),0.);
  if(amount>=1.) return textureLod(atlas,vec3(uv,1.),0.);
  return mix(textureLod(atlas,vec3(uv,0.),0.),textureLod(atlas,vec3(uv,1.),0.),amount);
}
vec4 sampleShowerAtlas(highp sampler2DArray atlas,vec2 uv){
  int pixelWidth=textureSize(atlas,0).x;
  int stripWidth=pixelWidth/${SHOWER_STRIPS};
  float width=float(pixelWidth);
  float x=uv.x*width-.5;
  int left=int(floor(x)), right=left+1;
  // Wrap azimuth, including between the final and first strip. Interpolate
  // each neighbour at its own time before filtering across a strip boundary.
  int leftStrip=((left+pixelWidth)%pixelWidth)/stripWidth;
  int rightStrip=((right+pixelWidth)%pixelWidth)/stripWidth;
  float a=uShowerBlend[leftStrip], b=uShowerBlend[rightStrip];
  if(a==b) return blendShowerLayers(atlas,uv,a);
  vec2 leftUV=vec2((float(left)+.5)/width,uv.y);
  vec2 rightUV=vec2((float(right)+.5)/width,uv.y);
  return mix(blendShowerLayers(atlas,leftUV,a),blendShowerLayers(atlas,rightUV,b),fract(x));
}
`;
const GLSL_COMMON = CLOUD_LIGHT + LIGHTNING_LIGHT + `
uniform vec4 uSeaRegion; // mirror, sunset swell, luminous tide, flying fish at the vessel
uniform float uTime;
uniform vec3 uSunDir, uMoonDir, uSunCol, uSunDisk, uMoonCol, uMoonDisk;
uniform vec3 uZenith, uHorizon, uHorAnti, uGlowCol, uFogCol, uAmbTop, uAmbBot;
uniform float uCirrus, uStars, uFogDen, uSkyFog, uRainbow, uFlash, uPixAngle, uNight;
uniform vec4 uStarFrame; // cosine/sine of the night rotation, sine/cosine of latitude
uniform vec2 uCloudOff, uCloudWind;
uniform vec3 uSkyEye;
uniform sampler2D uWMap; uniform vec2 uCamMap, uCloudOrigin; uniform float uMapSize;
uniform highp sampler3D uCloudNoise;
uniform vec2 uSquall; // local rain-deck coverage, light above the deck
uniform vec4 uCloudWeather; // wind shear, convection, blend between wind axes, rainfall
uniform vec4 uCloudAxes;
uniform float uStratus;
uniform vec2 uMirrorSkyCenter;
uniform vec4 uAurora; // signed visibility toward the pole, two motion phases, longitude variation
float clearSun=1.;
uniform vec4 uWeatherMix;
uniform vec2 uMythBearing;
uniform vec4 uMythBank; // strength, reef blend, eye X/Z relative to the shoal
uniform vec4 uCoastalBank; // offset in metres, local strength, outer marine layer
uniform float uPineDawn;
uniform float uNearestShower;
uniform vec3 uWeatherEye; // XZ relative to the boat, Y above sea level
vec2 wmap(vec2 P){
  vec2 natural=texture(uWMap,(P+uCamMap)/uMapSize+.5).rg;
  float reach=1.-smoothstep(2500.,19000.,length(P+uWeatherEye.xz));
  return natural*(1.-reach*uWeatherMix.xz)+reach*uWeatherMix.yw;
}
float curveDrop(vec2 rel){ return dot(rel,rel)*7.848e-8; }
float hash12(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float hash13(vec3 p3){p3=fract(p3*.1031);p3+=dot(p3,p3.zyx+31.32);return fract((p3.x+p3.y)*p3.z);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
 return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x),mix(hash12(i+vec2(0,1)),hash12(i+1.),u.x),u.y);}
// periodic value noise (period P lattice cells) — used for ocean textures so origin rebasing is seamless
float pnoise(vec2 p,vec2 P){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
 vec2 a=mod(i,P),b=mod(i+1.,P);
 return mix(mix(hash12(a),hash12(vec2(b.x,a.y)),u.x),mix(hash12(vec2(a.x,b.y)),hash12(b),u.x),u.y);}
vec2 rippleSlope(vec2 p){
  vec2 f=fract(p), u=f*f*(3.-2.*f), a=mod(floor(p),64.), b=mod(a+1.,64.);
  float n00=hash12(a),n10=hash12(vec2(b.x,a.y)),n01=hash12(vec2(a.x,b.y)),n11=hash12(b);
  return 6.*f*(1.-f)*vec2(mix(n10-n00,n11-n01,u.y),mix(n01-n00,n11-n10,u.x));
}
const mat2 ROT=mat2(1.6,1.2,-1.2,1.6);
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vnoise(p);p=ROT*p+vec2(3.1,1.7);a*=.5;}return s;}
float fbm3(vec2 p){float a=.5,s=0.;for(int i=0;i<3;i++){s+=a*vnoise(p);p=ROT*p+vec2(3.1,1.7);a*=.5;}return s;}

vec3 celestialRay(vec3 d){
  // Express the local line of sight in the equatorial frame. Its positive Z
  // axis is due north on the horizon at the equator, overhead at the north pole.
  vec3 eq=vec3(d.x,uStarFrame.w*d.y-uStarFrame.z*d.z,uStarFrame.z*d.y+uStarFrame.w*d.z);
  return vec3(eq.x*uStarFrame.x-eq.y*uStarFrame.y,eq.x*uStarFrame.y+eq.y*uStarFrame.x,eq.z);
}
vec3 starField(vec3 d,float pixelAngle,float band,float altitude){
  // Approximately equal-area cells on the sphere give each star a fixed
  // direction. Integrating its angular footprint keeps tiny stars stable at sea.
  float latitude=asin(clamp(d.y,-1.,1.)), lon=fract(atan(d.x,d.z)/6.2831853+.5);
  vec3 col=vec3(0.);
  for(int i=0;i<3;i++){
    float rows=i==0?29.:(i==1?66.:133.);
    float row=clamp(floor((latitude/3.14159265+.5)*rows),0.,rows-1.);
    float phi=((row+.5)/rows-.5)*3.14159265;
    float columns=max(1.,floor(2.*rows*cos(phi)+.5));
    vec2 cell=vec2(floor(lon*columns),row+float(i)*179.);
    float mag=hash12(cell+vec2(11.,31.));
    float threshold=i==0?.862:(i==1?.886-.024*band:.931-.088*band);
    if(mag<=threshold) continue;
    float rank=(mag-threshold)/(1.-threshold);
    vec2 center=.15+.70*vec2(hash12(cell+4.31),hash12(cell+74.67));
    vec2 delta=vec2(fract(lon*columns)-center.x,(latitude/3.14159265+.5)*rows-row-center.y);
    delta*=vec2(6.2831853*cos(phi)/columns,3.14159265/rows);
    float radius=(i==0?.00085:(i==1?.00053:.00036))*(.65+.55*rank);
    float variance=radius*radius+.27*pixelAngle*pixelAngle, rr=dot(delta,delta);
    float core=exp(-.5*rr/variance), glow=exp(-.074*rr/variance);
    float flux=(i==0?5.6:(i==1?2.15:1.05))*(.12+.88*rank*rank)*radius*radius/variance;
    float warm=hash12(cell+38.);
    vec3 tint=mix(vec3(.78,.87,1.),vec3(1.,.85,.71),smoothstep(.42,.90,warm));
    tint=mix(tint,vec3(1.,.68,.47),smoothstep(.94,.99,warm));
    float twinkle=1.+(.036+.12*(1.-altitude))*sin(uTime*(1.2+warm*2.1)+mag*109.);
    col+=tint*twinkle*flux*(core+.023*rank*glow);
  }
  return col;
}

float cloudShape(vec3 p){
  return texture(uCloudNoise,p).r*.55 + texture(uCloudNoise,p*2.+.23).r*.26
       + texture(uCloudNoise,p*4.+.57).r*.13 + texture(uCloudNoise,p*8.+.81).r*.06;
}
// Long upwind fetch and narrow crosswind spacing organise cumulus into streets.
// Integer axes keep both samples periodic across the floating-origin wrap.
float cloudStreet(vec3 cell,vec2 axis){
  vec2 q=vec2(dot(cell.xy,axis),dot(cell.xy,vec2(-axis.y,axis.x)));
  return texture(uCloudNoise,vec3(q*vec2(1.,5.),cell.z)+vec3(.31,.23,.64)).r;
}
float windStreet(vec3 cell){
  return mix(cloudStreet(cell,uCloudAxes.xy),cloudStreet(cell,uCloudAxes.zw),uCloudWeather.z);
}
// Front-to-back transport through a turbulent rain deck. G/B/A of the
// periodic volume hold smooth weather noise, cellular billows and a curl seed.
float rainCloudMass(vec3 p){
  vec4 bulk=texture(uCloudNoise,p);
  vec3 warp=(bulk.abg-.5)*.30;
  vec4 lobes=texture(uCloudNoise,p.yzx*3.+warp+.27);
  vec4 fray=texture(uCloudNoise,p.zxy*9.-warp.zxy*1.5+lobes.abg*.16);
  vec4 droplets=texture(uCloudNoise,p*25.+fray.aba*.12);
  return bulk.g*.43+bulk.b*.14+lobes.b*.23+fray.b*.14+droplets.g*.035+droplets.b*.025;
}
vec4 rainDeck(vec3 d,float stopAt){
  float y=max(d.y,0.);
  // A storm also surrounds the viewer horizontally. A curved front gives
  // side-on anvils and scud their vertical span even right at the horizon.
  float front=mix(1750.,920.,smoothstep(-.04,.68,y))*(.84+.16*uCloudBase/450.);
  vec3 light=normalize(vec3(mix(uSunDir.xz,uMoonDir.xz,uNight),.66));
  float facing=clamp(dot(d.xz,light.xy)*.5+.5,0.,1.);
  vec3 key=uSunCol+uMoonCol;
  vec3 keyTint=key/max(.001,dot(key,vec3(.2126,.7152,.0722)));
  vec3 silver=mix(vec3(.75,.82,.88),clamp(keyTint,vec3(.28),vec3(1.64)),.38+.34*facing)*uSquall.y;
  vec3 core=(vec3(.009,.015,.021)+uHorizon*.037)*uSquall.y;
  float charge=uCloudWeather.y;
  // Rising columns feed a heavy, scalloped base. The clearer flanks still
  // admit skylight between towers, even when the rain is continuous below.
  float column=0.;
  if(charge>.001){
    vec3 root=vec3((d.xz*front+uCloudOrigin)/2048.-uCloudOff*.49,d.y*.66+.38);
    vec4 eddy=texture(uCloudNoise,root*.625);
    float tower=texture(uCloudNoise,root*1.75+eddy.abg*.24).b;
    column=smoothstep(.28,.71,.66*tower+.34*eddy.g);
  }
  float belly=charge*column;
  core*=mix(vec3(1.),vec3(.53,.57,.67),belly);
  vec3 scattering=vec3(0.); float trans=1.;
  for(int i=0;i<8;i++){
    float h=(float(i)+.42)/8.;
    float travel=front+h*560.;
    if(travel>stopAt)break;
    vec3 p=vec3((d.xz*travel+uCloudOrigin)/2048.-uCloudOff*(.43+.12*h),d.y*travel/1430.+.10*h+.37);
    p.xy-=uCloudWind*(h-.42)*uCloudWeather.x*.22;
    p.z+=belly*(.13+.07*h);
    p+=(texture(uCloudNoise,p*.5+.18).abg-.5)*.32;
    float mass=rainCloudMass(p);
    float rim=abs(h-.52)*1.88;
    float threshold=.444+.075*rim*rim+charge*(.043-.12*column);
    float optical=max(mass-threshold,0.);
    float opacity=1.-exp(-optical*16./(.8+y*.35));
    // Probe towards the light to distinguish lit lobes from dark cavities.
    float blocker=rainCloudMass(p+light*.076);
    float shade=texture(uCloudNoise,(p+light*.16)*1.625+.31).b;
    float lit=exp(-max(blocker-.39,0.)*13.-optical*9.);
    float rimLight=smoothstep(-.029,.085,mass-blocker);
    // A high shelf occludes the hemispherical light over its denser folds.
    // Exposed eddies on the lower face retain a softer blue ambient contour.
    float cavity=smoothstep(.35,.68,shade+optical*.58);
    float lining=(1.-smoothstep(.026,.138,optical))*rimLight;
    vec3 diffuse=core*(.86+.73*h)+silver*(.030+.041*rimLight)*(1.-.64*cavity);
    vec3 radiance=diffuse+silver*lit*((.035+.21*rimLight+.080*facing)*(1.-.62*cavity)+.22*lining);
    radiance*=1.-.44*belly*(1.-.47*rimLight);
    if(uStrike.w>.001 && stopAt>30000.)radiance+=lightningSource(uSkyEye+d*travel,optical);
    scattering+=trans*opacity*radiance; trans*=1.-opacity;
    if(trans<.008) break;
  }
  // A higher diffuse veil remains behind breaks in the low deck. Distant
  // texture in the opening keeps transmitted light from clipping to a flat patch.
  vec3 upper=vec3((d.xz*(front+830.)+uCloudOrigin)/2048.-uCloudOff*.57,d.y+.84);
  float veil=rainCloudMass(upper);
  float upperGap=1.-smoothstep(.389,.552,veil);
  float opening=trans*(.18+.82*upperGap);
  float farTuft=texture(uCloudNoise,upper.zxy*9.5+.29).b;
  vec3 backing=silver*(.19+.44*facing)*
               (.44+.84*upperGap+farTuft*.26)+uHorizon*.19;
  vec3 col=scattering+backing*trans;
  col+=charge*silver*pow(1.-column,3.)*(.052+.13*facing)*(.30+.70*trans);
  // Fragments below the high shelf occlude its bright breaks at a different
  // height and speed. Their lit flank follows the sun or moon.
  vec2 scudPos=(d.xz*(795./(.49+y))+uCloudOrigin)/2048.-uCloudOff*.64;
  vec3 low=vec3(scudPos,.62+d.y*.80);
  vec4 lump=texture(uCloudNoise,low*1.375+.17);
  vec4 curls=texture(uCloudNoise,low.yzx*4.8125+lump.abg*.23);
  vec4 tufts=texture(uCloudNoise,low.zxy*14.1875+curls.bag*.19);
  float scudMass=.38*lump.g+.20*lump.b+.28*curls.b+.14*tufts.g;
  if(uCloudWeather.x>.002){
    vec3 lane=vec3(scudPos/16.,low.z*.047);
    scudMass+=uCloudWeather.x*(windStreet(lane)-.48)*.76;
  }
  float scud=smoothstep(.488,.641,scudMass)*smoothstep(-.012,.095,y);
  float lightward=texture(uCloudNoise,(low+light*.054).yzx*4.8125+lump.abg*.23).b;
  float relief=clamp(.41+1.47*(curls.b-lightward)+.49*(tufts.g-.5),0.,1.);
  vec3 lower=core*1.14+silver*(.018+.100*relief*relief)*(1.-.56*smoothstep(.52,.71,scudMass));
  float lip=1.-smoothstep(.008,.070,abs(scudMass-.539));
  lower+=silver*(.14*uCloudWeather.x*lip*relief);
  // Persistent rain saturates the lower air and fills the gaps under the
  // cloud base. Thunderheads keep their separate shafts and deeper cavities.
  float sheet=smoothstep(.45,.94,uCloudWeather.w)*(1.-charge);
  float surface=.68*lump.g+.23*curls.g+.09*tufts.g;
  vec3 sheetLight=core*1.6+silver*(.046+.13*smoothstep(.31,.70,surface)*(.40+.60*facing));
  float sheetOpacity=sheet*(.48+.43*smoothstep(.26,.73,surface));
  col=mix(col,sheetLight,sheetOpacity); opening*=1.-sheetOpacity;
  float lowOpacity=scud*(.75+.17*uCloudWeather.x);
  float scudDistance=795./(.49+y);
  if(stopAt<=30000.){
    float veilTrans=trans;
    if(stopAt>front+830.)veilTrans*=.18+.82*upperGap;
    if(stopAt>scudDistance)veilTrans*=(1.-lowOpacity)*(1.-sheetOpacity);
    return vec4(vec3(0.),veilTrans);
  }
  if(uStrike.w>.001){
    lower+=lightningSource(uSkyEye+d*scudDistance,.28*scudMass);
  }
  col=mix(col,lower,lowOpacity); opening*=1.-lowOpacity;
  float haze=1.-smoothstep(-.035,.18,y);
  col=mix(col,uFogCol*.82,haze*.62);
  // A nearer curtain can be read through breaks in the distant rain. Each
  // has its own advection, base height, and oblique streaks below the shelf.
  if(y<.23){
    vec2 horizontal=normalize(d.xz+1e-5);
    for(int j=0;j<2;j++){
      float layer=float(j), range=mix(4370.,2170.,layer);
      float fallY=y*range;
      vec2 place=(horizontal*range+uCloudOrigin-uCloudWind*(fallY-230.)*.64)/2048.;
      vec3 rain=vec3(place-uCloudOff*(.40+.17*layer),.23+.14*layer+fallY/9700.);
      vec4 bulky=texture(uCloudNoise,rain);
      float threads=texture(uCloudNoise,rain*5.+bulky.gab*.21).g;
      float band=smoothstep(.31,.73,.73*bulky.g+.27*threads);
      float base=mix(180.,620.,bulky.a);
      float veilOpacity=(1.-smoothstep(base*.5,base+130.,fallY))*band*(.28+.16*layer);
      // Rain nearer the eye extinguishes the high veil. Across the farther
      // sheet a break in the shelf backlights the fine streaks.
      float exposed=upperGap*(.18+.82*opening)*(.23+.77*facing*facing);
      vec3 waterLight=uFogCol*(.44+.28*threads+.19*(1.-layer))
          +silver*exposed*(.08+.52*threads)*(1.-.51*layer);
      col=mix(col,waterLight,veilOpacity);
    }
  }
  return vec4(col,opening);
}
// Inspired by Takram's three-clouds (clouds.frag): scattered light loses
// directionality and reaches farther into a cloud than the direct solar beam.
// The square root reuses the measured transmission at half the optical depth.
float cloudBounce(float through){
  return sqrt(through)*(1.-through);
}
float cloudForward(vec3 view,vec3 source){
  float alignment=max(0.,dot(view,source));
  float lobe=alignment*alignment;
  return lobe*lobe;
}
// Shallow rolls in a continuous stratus sheet receive diffuse skylight
// through the top. Their relief is gentler than the towers in a rain front.
vec4 stratusDeck(vec3 d){
  float y=max(d.y,0.);
  vec3 toLight=normalize(vec3(mix(uSunDir.xz,uMoonDir.xz,uNight),.70));
  vec3 key=uSunCol+uMoonCol;
  float forward=cloudForward(d,mix(uSunDir,uMoonDir,uNight));
  vec3 shade=uAmbTop*.16+uHorizon*.030;
  vec3 silver=uAmbTop*.66+uHorizon*.44+key*(.09+.92*forward);
  float transmission=1.;
  vec3 scatter=vec3(0.);
  const mat2 along=mat2(.5,.5,-.5,.5);
  // Look through the overlapping, wind-aligned rolls from below. Varying the
  // advection curl per deck height breaks up perspective streaks in the mid-sky.
  for(int i=0;i<4;i++){
    float h=(float(i)+.4)*.25, range=(710.+h*320.)/(.265+y*1.08);
    vec2 q=along*((d.xz*range+uCloudOrigin)/128.-uCloudOff*(3.8+.23*h));
    float ang=h*.72; float ca=cos(ang), sa=sin(ang);
    vec2 shear=texture(uCloudNoise,vec3(q/32.,.27+.045*h)).ga-.5;
    shear=mat2(ca,-sa,sa,ca)*shear;
    q+=vec2(2.6*shear.x+1.1*shear.y,3.1*shear.y-1.2*shear.x);
    float bulk=pnoise(q*.75+vec2(.37,.8),vec2(24.));
    // A 32 km origin wrap moves q by 128 units on each rotated axis.
    const vec2 rollPeriod=vec2(40.,59.), tuftPeriod=vec2(90.,115.);
    vec2 r=q*(rollPeriod/32.)+bulk*vec2(.92,1.18)+vec2(11.6,.42*h);
    float rolls=pnoise(r,rollPeriod);
    vec2 t=q*(tuftPeriod/32.)+vec2(1.5*rolls,.90*bulk)+vec2(8.2,17.4);
    float tuft=pnoise(t,tuftPeriod);
    float fray=pnoise(q*7.5+vec2(2.*tuft,1.3*rolls),vec2(240.));
    float mass=.44*bulk+.33*rolls+.17*tuft+.06*fray;
    float density=max(0.,mass-(.392+.045*abs(h-.47)));
    float opacity=1.-exp(-density*(10.0+2.8*h));
    vec2 sun=along*toLight.xy;
    float slope=rolls-pnoise(r+sun*.75+vec2(.13,-.03),rollPeriod);
    float smaller=tuft-pnoise(t+sun*.93+vec2(.10,-.08),tuftPeriod);
    float side=clamp(.52+1.65*slope+.68*smaller+.26*(fray-.5),0.,1.);
    float through=exp(-density*(4.4+11.5*(1.-side)));
    float powder=1.-exp(-density*18.);
    float light=clamp(through*(.07+.76*side+.15*h)*(.52+.48*powder)+.14*(tuft-.49)+.09*(fray-.49),0.,1.);
    vec3 bounce=(uAmbTop*.20+key*.14)*cloudBounce(through)*(.68+.36*h);
    scatter+=transmission*opacity*(mix(shade,silver,light)+bounce);
    transmission*=1.-opacity;
  }
  float high=fbm3(d.xz/(.32+y)*1.75+uCloudOff*.12);
  float gap=smoothstep(.26,.74,high);
  float upperPass=.12+.42*gap;
  vec3 backing=mix(uAmbTop*.50+uHorizon*.25,uAmbTop*.78+uHorizon*.64,gap);
  // The upper veil scatters part of the light left by the rolls. The rest
  // reaches the eye and the angular probe through the same optical path.
  float opacity=1.-transmission*upperPass;
  vec3 deck=(scatter+backing*(transmission*(1.-upperPass)))/max(opacity,.001);
  float lift=smoothstep(-.016,.148,y);
  return vec4(mix(uFogCol*.83,deck,lift),mix(1.,opacity,lift)*smoothstep(-.015,.028,y));
}
// Rays cross an advected stratocumulus layer. Wide cells control the openings;
// rolled and entrained edges pick up light before it reaches the flat cloud base.
vec4 rollClouds(vec3 d,float overcast){
  float y=max(d.y,0.);
  float front=1560./(.52+y);
  float facing=clamp(.5+.5*dot(d,normalize(uSunDir+vec3(0.,.04,0.))),0.,1.);
  float dawnLight=smoothstep(-.080,-.018,uSunDir.y);
  float high=smoothstep(.37,.70,uSunDir.y), sunUp=smoothstep(-.02,.12,uSunDir.y);
  vec3 sunTint=mix(mix(vec3(1.04,.58,.45),vec3(1.37,.79,.38),sunUp),vec3(.85,.90,.94),high);
  // Open cells receive skylight from the sides as well as from above.
  vec3 fill=mix(uZenith*vec3(.89,1.06,1.12)+uAmbTop*.56,uAmbTop*vec3(.12,.27,.25),overcast);
  vec3 sunward=normalize(vec3(uSunDir.xz,max(.28,uSunDir.y)));
  float trans=1., thin=sunUp*(1.-overcast); vec3 scatter=vec3(0.);
  float forward=cloudForward(d,uSunDir);
  for(int i=0;i<6;i++){
    float h=(float(i)+.42)/6.;
    float travel=front+h*530.;
    vec2 P=(d.xz*travel+uCloudOrigin)/2048.-uCloudOff*(.43+.11*h);
    vec3 p=vec3(P,d.y*travel/545.+h*.10+.37);
    p+=(texture(uCloudNoise,p*.5+.18).abg-.5)*.32;
    float mass=rainCloudMass(p);
    float threshold=mix(mix(.461,.493,sunUp),.424,overcast)+.064*(h-.51)*(h-.51)*3.5;
    if(uCloudWeather.x>.002){
      vec3 lane=vec3(P/16.,d.y*.013+h*.022);
      threshold+=(.50-windStreet(lane))*.22*uCloudWeather.x;
    }
    float optical=max(mass-threshold,0.);
    float density=1.-exp(-optical*mix(18.,23.,overcast));
    float blocker=rainCloudMass(p+sunward*.075);
    float lit=exp(-max(blocker-.38,0.)*14.5-optical*7.5);
    float powder=1.-exp(-optical*22.);
    float rim=smoothstep(-.018,.082,mass-blocker);
    vec3 diffuse=fill*mix(.52,1.22,h)*(.74+.42*rim);
    // Single scattering picks out thin sun-facing folds with a silver/gold rim
    // while thicker lower bellies hold deeper atmospheric weight.
    float direct=lit*(.035+.68*rim+.42*forward+thin*(.20+.36*rim))*(.42+.58*powder);
    float bounce=cloudBounce(lit)*(.28+.13*h);
    vec3 radiance=diffuse+sunTint*(direct+bounce)*dawnLight;
    scatter+=trans*density*radiance; trans*=1.-density;
    if(trans<.024) break;
  }
  float cover=1.-trans;
  vec3 cloud=scatter/max(cover,.0001);
  // Diffuse light from the higher thin veil shows between the lower rolls.
  float veilLight=(.32+.68*facing*facing)*(1.-.43*high);
  vec3 veil=uHorizon*.35+sunTint*(.24+1.22*veilLight)*dawnLight;
  vec3 deck=mix(veil,cloud,cover);
  vec3 horizon=uFogCol*.79+sunTint*overcast*(.038+.15*trans)*facing*dawnLight;
  deck=mix(deck,horizon,exp(-y*14.)*.66);
  float lift=smoothstep(-.012,.085,y);
  deck=mix(deck,uAmbTop*.48+uHorizon*.20,.26*overcast*high);
  // Even solid overcast keeps some transmission through its thinner upper veil.
  float opacity=mix(cover*(1.-.39*sunUp),.73+.27*cover,overcast);
  return vec4(mix(cloud,deck,overcast),opacity*lift);
}
// Resolve small fair-weather cumuli as individual moist updrafts. Crossing
// their world-space cells avoids slicing distant clouds into horizontal strips.
vec4 fairCumulus(vec3 d){
  const float unit=2048.;
  vec2 eye=(uCloudOrigin-uCloudOff*1024.)/unit;
  vec3 ray=normalize(d+vec3(0.,.028,0.));
  float base=uCloudBase/unit-.095;
  float t=max(0.,(base-.19)/ray.y), end=min(11.5,(base+.70)/ray.y);
  vec2 signRay=sign(ray.xz), stepT=1./max(abs(ray.xz),vec2(.00001));
  vec2 tile=floor(eye+ray.xz*t);
  vec2 edgeT=mix(vec2(1e5),(tile+step(vec2(0.),ray.xz)-eye)*signRay*stepT,step(vec2(.00001),abs(ray.xz)));
  float transmission=1.; vec3 scatter=vec3(0.);
  float forward=cloudForward(ray,uSunDir);
  for(int i=0;i<12;i++){
    if(t>=end||transmission<.028) break;
    vec2 id=mod(tile,16.);
    float age=hash12(id+3.19), vigor=hash12(id+18.43);
    vec2 axis=vec2(cos(age*6.2832),sin(age*6.2832));
    vec2 centre=tile+.5+.14*(vec2(vigor,hash12(id+83.6))-.5)-eye;
    vec2 weather=wmap(centre*unit);
    // Neighbouring updrafts share the same 5-10 km moisture area. Only
    // a few reach the inversion; the rest leave narrow, translucent shreds.
    vec4 area=texture(uCloudNoise,vec3((id+.5)/16.+vec2(.17,.32),.30));
    float moisture=.68*area.g+.32*area.a;
    float supply=.55*smoothstep(.12,.79,weather.r)+1.17*(moisture-.47)+.52*age+.17*vigor;
    float grown=smoothstep(.405,.855,supply)*(1.-smoothstep(.12,.63,weather.g));
    vec3 bound=vec3(centre.x,base+.15,centre.y);
    vec3 miss=bound-ray*dot(bound,ray);
    if(grown>.035 && dot(miss,miss)<.48){
      float tower=smoothstep(.60,.96,.71*grown+.36*vigor);
      float radius=(.39+.50*grown)*(.75+.25*age);
      float altitude=base+.015+.16*age+.16*(moisture-.50)+.22*(1.-tower)*(vigor-.50);
      vec2 side=vec2(-axis.y,axis.x), localCentre=vec2(dot(centre,axis),dot(centre,side));
      vec3 localRay=vec3(dot(ray.xz,axis),ray.y,dot(ray.xz,side));
      vec3 localSun=vec3(dot(uSunDir.xz,axis),uSunDir.y,dot(uSunDir.xz,side));
      vec3 centre3=vec3(localCentre.x,altitude+.05,localCentre.y);
      vec3 section=localRay*dot(localRay,centre3)-centre3;
      // Sample the wider eddy on a continuous section through the cloud.
      // Its silken outer vapour then has no grazing-angle surface seam.
      vec3 phase=vec3(id.x*.37,age,id.y*.41);
      vec4 eddy=texture(uCloudNoise,section*1.68+phase+.27);
      vec3 drift=(eddy.gab-.5)*vec3(.109,.148,.085);
      float mass=-4.; vec3 normal=vec3(0.), surface=vec3(0.);
      // The persistent head grows vertically; uneven lee fragments entrain
      // clear air along a shared flow direction and lose their sharp base.
      for(int j=0;j<4;j++){
        float k=float(j), seed=hash12(id+vec2(11.7*k,19.4));
        float span=(k-1.5)*(.16-.025*tower)*radius;
        float head=exp(-1.20*(k-1.3-.9*vigor)*(k-1.3-.9*vigor));
        float rise=(.014+.029*seed+tower*(.029+.175*seed*seed)*(.30+.70*head))*radius;
        vec3 c=vec3(localCentre.x+span,altitude+rise*.60+.048*(seed-.50)*(1.-tower),localCentre.y+.118*(seed-.5));
        vec3 rad=vec3((.128+.105*seed+.030*(1.-tower))*radius,rise+.014,(.129+.080*(1.-seed))*radius);
        vec3 v=localRay/rad, o=(drift-c)/rad;
        float along=-dot(o,v)/dot(v,v);
        vec3 closest=o+v*along;
        float body=1.-dot(closest,closest);
        vec3 q=closest-v*sqrt(max(0.,body)/dot(v,v));
        vec3 n=normalize(q/rad+vec3(.00001));
        float m=clamp(.5+1.55*(body-mass),0.,1.);
        mass=mix(mass,body,m)+.32*m*(1.-m);
        normal=mix(normal,n,m);surface=mix(surface,(q*rad+c)-vec3(localCentre.x,altitude,localCentre.y),m);
      }
      if(mass>-.50){
        vec3 uv=mix(section,surface,.20)*2.45+phase;
        vec4 curl=texture(uCloudNoise,uv);
        vec4 tuft=texture(uCloudNoise,uv.zxy*3.+curl.bag*.24);
        vec4 fray=texture(uCloudNoise,uv.yzx*8.+tuft.gab*.17);
        float ragged=.93*(curl.g-.50)+.76*(curl.b-.50)+.71*(tuft.b-.50)+.33*(fray.b-.50);
        float fibres=.70*(tuft.g-.53)+.34*(fray.g-.51);
        float density=mass+ragged+(1.-tower)*(1.28*fibres-.30);
        float baseLight=smoothstep(-.077,.073,surface.y+.137*(curl.g-.5)+.073*(tuft.b-.48));
        float thin=mix(.30+.45*smoothstep(-.12,.24,fibres),1.,tower);
        float alpha=(1.-exp(-mix(1.60,2.80,tower)*max(0.,density+.18)))*baseLight*thin;
        alpha*=smoothstep(.035,.40,grown)*(1.-.87*smoothstep(4.8,10.3,length(centre)));
        float relief=dot(normalize(normal+vec3(.00001)),localSun);
        float shadowSample=texture(uCloudNoise,(uv+.095*localSun).zxy*3.+curl.bag*.24).b;
        float light=clamp(.40+.58*relief+.82*(tuft.b-shadowSample)+.15*(fray.b-.47),0.,1.);
        float upper=smoothstep(-.02,.17,surface.y);
        vec3 shade=mix(uZenith*.38+uAmbTop*.20,uZenith*.26+uAmbTop*.44,upper);
        float opt=max(0.,density+.18);
        float through=exp(-opt*(2.45-2.18*light));
        float powder=1.-exp(-opt*4.2);
        float rim=1.-smoothstep(.02,.42,density);
        float direct=through*(.045+.76*pow(light,1.35)+.08*upper+rim*(.06+.56*forward))*(.58+.42*powder);
        vec3 face=shade+uSunCol*(direct+.24*cloudBounce(through));
        float distanceHaze=1.-exp(-length(centre)*.072);
        face=mix(face,uHorizon,distanceHaze);
        scatter+=transmission*alpha*face;transmission*=1.-alpha;
      }
    }
    if(edgeT.x<edgeT.y){t=edgeT.x;tile.x+=signRay.x;edgeT.x+=stepT.x;}
    else{t=edgeT.y;tile.y+=signRay.y;edgeT.y+=stepT.y;}
  }
  return vec4(scatter/max(.0001,1.-transmission),(1.-transmission)*smoothstep(.014,.080,d.y));
}
vec4 cloudLayer(vec3 d){
  // Solar heating builds the scattered towers. Rain and the nocturnal
  // stratified layer keep their own cloud field.
  float convection=smoothstep(.028,.30,uSunDir.y)*(1.-smoothstep(.14,.55,uSkyFog))*(1.-uSquall.x)*(1.-uStratus);
  vec4 cumulus=vec4(0.);
  if(convection>.001){
    float rain=wmap(d.xz*(uCloudBase/max(d.y,.13))).g;
    convection*=1.-smoothstep(.18,.68,rain);
    if(convection>.001) cumulus=fairCumulus(d);
    if(convection>.999) return cumulus;
  }
  vec2 ray=d.xz/max(d.y+.025,.035);
  vec3 lightDir=mix(uSunDir,uMoonDir,uNight);
  float facing=pow(max(dot(d,uSunDir),0.),7.);
  float moonFacing=clamp(.5+.5*dot(d,uMoonDir),0.,1.);
  vec3 light=uSunCol+uMoonCol*(.14+.78*moonFacing*moonFacing*moonFacing), scatter=vec3(0.);
  float transmission=1.;
  float clearDay=smoothstep(-.15,.10,uSunDir.y)*(1.-uSquall.x)*(1.-uStratus);
  float thickness=mix(mix(105.,440.,smoothstep(.07,.42,d.y)),mix(205.,585.,smoothstep(.09,.50,d.y)),clearDay);
  float stable=(1.-smoothstep(.035,.26,length(uCloudWind)))*clearDay;
  thickness*=1.-.39*stable;
  // Intersect a gently curving cloud base at the horizon. Its finite path
  // keeps the distant billows from separating into horizontal sampling bands.
  float slope=sqrt(d.y*d.y+2.*uCloudBase/145000.);
  float baseRange=2.*uCloudBase/(slope+d.y);
  for(int i=0;i<10;i++){
    float h=(float(i)+.5)*.1;
    vec2 P=mix(ray*(uCloudBase+h*thickness),d.xz*(baseRange+h*thickness/slope),clearDay);
    vec2 weather=wmap(P);
    float deck=smoothstep(.54,.93,weather.r);
    float wet=smoothstep(.18,.92,weather.g);
    // One advected density field grows from isolated cumulus into a low continuous deck.
    vec3 cell=vec3((P+uCloudOrigin)/1024.-uCloudOff,h*.94+3.)/32.;
    float daylight=clearDay*(1.-wet);
    vec4 curls=texture(uCloudNoise,cell.yzx*25.+.45);
    vec4 fray=texture(uCloudNoise,cell.zxy*94.+curls.abg*.12);
    float street=0.;
    if(uCloudWeather.x>.002){
      vec3 swept=cell+vec3((curls.ag-.5)*.002,0.);
      street=(.50-windStreet(swept))*uCloudWeather.x*(1.-.75*wet);
    }
    // Curl the edge of each cumulus into lobes; the moist updraft fills the
    // core while smaller eddies entrain clear air around its rim.
    vec3 billowCell=cell+(curls.gab-.5)*(.018*daylight);
    float envelope=cloudShape(billowCell);
    if(stable>.002){
      // Gentle onshore flow leaves small, separated puffs below the inversion.
      float puff=texture(uCloudNoise,cell*2.+vec3(.43,.16,.39)).r;
      envelope=mix(envelope,.40*envelope+.60*puff,stable);
    }
    float lobes=.35*(curls.b-.50)+.17*(fray.b-.49)+.035*(fray.r-.5);
    float shape=envelope+daylight*lobes;
    float profile=abs(h-.44)*1.9;
    float threshold=mix(.68,.32,weather.r)+.12*profile*profile+.93*street;
    threshold+=daylight*(1.-deck)*(.047+.085*smoothstep(.48,.86,h))+stable*(.065+.075*profile);
    float depth=(max(shape-threshold,0.)+deck*(.035+.07*wet)*(1.-h))*mix(3.3,5.2,wet);
    float opacity=1.-exp(-depth*(1.+.50*daylight)/max(d.y+.12,.19));
    vec3 towardSun=lightDir.xzy*mix(.47,.87,daylight)/32.;
    float sunProbe=cloudShape(billowCell+towardSun);
    float blocker=max(sunProbe-threshold,0.);
    float lighting=exp(-7.*blocker-1.3*depth);
    float underside=clamp(.65+(shape-.5)*1.75, .29,1.);
    vec3 base=mix(uZenith*.56+uAmbTop*.08,uAmbTop*.69,h);
    base*=mix(1.,mix(.24,.74,underside),deck)*mix(1.,.65,wet);
    vec3 lit=base+light*(.31+.16*facing)*lighting*(1.-.71*wet);
    if(daylight>.001){
      // Side lighting resolves rounded sunward tufts over the cooler core.
      float rim=clamp((shape-threshold)*5.,0.,1.);
      float relief=clamp(.45+3.9*(envelope-sunProbe),0.,1.);
      float transmissionSun=exp(-11.*blocker-1.65*depth)*(.34+.87*relief);
      float sunwardLobe=texture(uCloudNoise,(cell+towardSun*.18).yzx*25.+.45).b;
      float tuft=clamp(.82+5.2*(curls.b-sunwardLobe)+2.7*(fray.b-.47),.16,1.75);
      vec3 shade=mix(uZenith*.43+uAmbTop*.17,uAmbTop*.82,smoothstep(.16,.85,h));
      vec3 direct=light*(.56+.12*facing)*transmissionSun*tuft;
      lit=mix(lit,shade+direct*(1.-.28*rim), daylight*(1.-deck));
    }
    lit+=uGlowCol*facing*lighting*.37*(1.-.78*wet);
    if(uStrike.w>.001){
      float altitude=uCloudBase+h*thickness;
      lit+=lightningSource(uSkyEye+vec3(P.x,altitude,P.y),depth*.35);
    }
    scatter+=transmission*opacity*lit;
    transmission*=1.-opacity;
    if(transmission<.012) break;
  }
  float alpha=1.-transmission;
  vec3 haze=mix(uZenith,uHorizon,.78);
  vec3 cloud=mix(scatter/max(alpha,.0001),haze,1.-exp(-.052/max(d.y,.01)));
  float lowDeck=1.-smoothstep(420.,1170.,uCloudBase);
  alpha*=smoothstep(.015,mix(.19,.065,lowDeck),d.y);
  if(convection<.001) return vec4(cloud,alpha);
  vec4 result=mix(vec4(cloud*alpha,alpha),vec4(cumulus.rgb*cumulus.a,cumulus.a),convection);
  return vec4(result.rgb/max(.0001,result.a),result.a);
}

float bankNoise(vec3 p){
  vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  vec4 lo=vec4(hash13(i),hash13(i+vec3(1,0,0)),hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)));
  vec4 hi=vec4(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),hash13(i+vec3(0,1,1)),hash13(i+1.));
  vec4 v=mix(lo,hi,f.z);
  return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
}
float bankCloudShape(vec3 p){
  const mat3 turn=mat3(.80,.60,0.,-.48,.64,.60,.36,-.48,.80);
  float billow=0.,weight=.53;
  for(int i=0;i<5;i++){
    billow+=weight*bankNoise(p);
    p=turn*p*2.08+vec3(5.2,1.7,7.3); weight*=.49;
  }
  return billow;
}
vec3 bankHorizon(vec3 d){
  vec2 rel=d.xz*1250.-uCoastalBank.xy;
  float h=d.y*1250.;
  vec3 q=vec3(rel.x*.004,h*.019-rel.x*.00085,rel.y*.005)-vec3(uCloudOff.x*.36,0.,uCloudOff.y*.36);
  float lee=bankNoise(q);
  float tear=bankNoise(q*2.62+vec3(1.,lee*2.4,4.));
  float ripple=bankNoise(q*6.3+vec3(tear,3.,1.));
  float lit=smoothstep(.31,.73,.57*lee+.30*tear+.13*ripple);
  float across=dot(rel,vec2(.727,-.687));
  float fracture=exp(-((h-51.-.17*across-38.*(tear-.5))/91.)*((h-51.-.17*across-38.*(tear-.5))/91.));
  float flank=exp(-((dot(rel,vec2(.687,.727))+590.)/330.)*((dot(rel,vec2(.687,.727))+590.)/330.));
  float scud=smoothstep(.27,.79,.69*lee+.31*tear);
  vec3 iron=uFogCol*vec3(.21,.24,.24), silver=uFogCol*vec3(.75,.75,.67);
  return mix(iron,silver,.19+.24*lit+.52*fracture*flank*scud)+uFogCol*.34*uFlash;
}
// A low field of maritime cumulus. Individual updrafts grow out of the
// lower moist layer and dissolve into clear air below their trade inversion.
vec4 mirrorCumulus(vec3 ray){
  vec2 bearing=normalize(ray.xz+1e-6), flank=vec2(bearing.y,-bearing.x);
  float sector=floor(atan(bearing.x,bearing.y)*.79577472+.5);
  float transmission=1.;
  vec3 scatter=vec3(0.);
  // Five independent convective areas surround this patch of calm water.
  // Their distances, changing silhouettes and clear intervals remain visible from the deck.
  for(int k=-1;k<=1;k++){
    float id=mod(sector+float(k),5.), seed=hash12(vec2(id,19.6));
    float az=(id-.065+.23*(seed-.5))*1.25663706;
    vec2 axis=vec2(sin(az),cos(az));
    float radius=mix(1330.,1790.,hash12(vec2(id,31.8)));
    vec2 center=uMirrorSkyCenter+axis*(6700.+1550.*seed)+
                180.*vec2(sin(uCloudOff.x*.7+id),cos(uCloudOff.y*.8+id));
    float range=dot(center,bearing), across=-dot(center,flank)/radius;
    if(range<2800. || abs(across)>1.65) continue;
    float altitude=ray.y/max(length(ray.xz),.08)*range;
    float height=(altitude-220.-115.*seed)/radius;
    if(height<-.08 || height>1.67) continue;
    vec2 p=vec2(across,height), uv=p*vec2(2.8,3.5)+vec2(8.*id,12.6)-uCloudOff*.16;
    float rolls=fbm3(uv), fray=fbm3(uv*4.1+rolls*2.7), grain=vnoise(uv*21.+fray*3.);
    p+=vec2(.23*(rolls-.48)+.092*(fray-.5),.24*(rolls-.48)+.10*(fray-.5)+.033*(grain-.5));
    float mass=-4., relief=0.;
    for(int j=0;j<6;j++){
      float n=float(j), a=hash12(vec2(id+3.8,n+7.6));
      float cx=(n-2.5)*.425+(a-.5)*.16;
      float updraft=exp(-.82*cx*cx)*(.47+.66*hash12(vec2(id+9.7,n)));
      vec2 extent=vec2(.39+.16*a,.22+.44*updraft);
      vec2 q=(p-vec2(cx,.12+.46*updraft))/extent;
      float body=1.-dot(q,q);
      vec3 normal=normalize(vec3(flank.x*q.x,q.y,flank.y*q.x)-vec3(bearing.x,0.,bearing.y)*sqrt(max(0.,body)));
      float merge=clamp(.5+(body-mass)*1.35,0.,1.);
      mass=mix(mass,body,merge)+.37*merge*(1.-merge);
      relief=mix(relief,dot(normal,uSunDir),merge);
    }
    float outer=mass+.37*(fray-.5)+.13*(grain-.5);
    float alpha=smoothstep(-.20,.14,outer)*smoothstep(-.04,.13,height);
    if(alpha<.001) continue;
    vec2 toward=vec2(dot(flank,uSunDir.xz),uSunDir.y);
    float sunward=fbm3(uv+toward*.53);
    float swell=smoothstep(.20,.76,rolls+.62*(fray-.45));
    float volume=clamp(.24+.38*relief+1.25*(rolls-sunward)+.60*swell,0.,1.);
    float upper=smoothstep(.025,.87,height+.49*(rolls-.5));
    float curlLight=fray-fbm3(uv*4.1+rolls*2.7+toward*.44);
    float rim=(1.-smoothstep(.0,.44,outer))*(.28+.72*upper);
    vec3 dark=(.34*uAmbTop+.22*uZenith+vec3(.035,.031,.028))*(.73+.27*upper);
    vec3 daylight=uSunCol*(.018+.46*volume*volume*(.12+.88*upper)*clamp(1.+1.65*curlLight,.48,1.48)+.035*upper+.14*rim);
    vec3 face=mix(dark+daylight,uHorizon,.14+.10*seed);
    scatter+=transmission*alpha*face; transmission*=1.-alpha;
  }
  return vec4(scatter/max(1.-transmission,.001),1.-transmission);
}

// Ice crystals feather the high deck along the upper wind. Low sunlight
// reaches thin rims while the thicker plumes stay mauve in their own shadow.
vec4 anvilCirrus(vec3 ray,float dusk,float side){
  vec2 phase=uCloudOrigin*(6.2831853/32768.);
  vec2 drift=vec2(sin(phase.x)+cos(phase.y),cos(phase.x)-sin(phase.y))*.18;
  vec2 wind=mat2(.84,.54,-.54,.84)*(ray.xz/(ray.y+.17)+drift-uCloudOff*.08);
  vec2 p=wind*.83+vec2(3.7,-8.2);
  float driftRoll=fbm3(p*.78), bulk=fbm3(p*1.47+vec2(driftRoll,-.71*driftRoll));
  vec2 trail=p*vec2(2.7,5.6)+vec2(.73*bulk,1.25*driftRoll);
  float curls=fbm3(trail), hairs=vnoise(trail*vec2(2.7,3.8)+1.72*curls);
  float optical=.47*bulk+.35*curls+.18*hairs;
  float density=smoothstep(.33,.67,optical);
  float opacity=density*smoothstep(.002,.16,ray.y);
  float filament=smoothstep(.28,.69,.54*curls+.46*hairs);
  float exposure=clamp(.15+.31*side+.75*filament-.45*density,0.,1.);
  vec3 summer=uAmbTop*.70+uSunCol*(.14+.26*exposure);
  vec3 purple=vec3(.18,.15,.275), rose=vec3(.71,.275,.37), apricot=vec3(1.38,.71,.34);
  vec3 ember=mix(purple,rose,smoothstep(.23,.66,exposure));
  ember=mix(ember,apricot,smoothstep(.51,.89,exposure+.055*side));
  return vec4(mix(summer,ember,dusk),opacity*(.67+.25*dusk));
}

// A curtain rises from a pleated arc at roughly constant altitude. Distance
// along the line of sight sets the apparent elevation of both its hem and rays.
vec3 auroralArc(vec3 ray){
  float bearing=atan(ray.x,ray.z*sign(uAurora.x));
  float tangent=ray.y/max(.04,length(ray.xz));
  vec3 light=vec3(0.);
  for(int i=0;i<2;i++){
    float farArc=float(i), seed=farArc*8.7;
    float a=bearing+mix(.22,-.56,farArc)+uAurora.w*.17;
    float span=1.-smoothstep(1.08,2.0,abs(a));
    if(span<=0.) continue;
    // Field-aligned rays lean together; folds bunch and brighten at the turn.
    float lean=.13+.28*sin(a*1.35+seed);
    float x=a+tangent*lean+.036*tangent*tangent*sin(5.1*a+seed)+.047*uAurora.y;
    float bend=sin(3.6*x+seed+.23*uAurora.z);
    float fold=x+.23*bend+.062*sin(9.7*x+seed+.21*uAurora.y);
    float range=mix(5.05,7.9,farArc)+1.72*sin(2.4*fold+seed)+.89*sin(5.7*fold+.69+seed)
               +.51*sin(11.4*fold+.45*seed);
    float height=tangent*range+.00785*range*range;
    float base=1.+.038*sin(15.*fold+seed)+.016*sin(29.*fold+.2*uAurora.z);
    float h=height-base;
    if(h<-.23 || h>2.25) continue;
    float column=fold*13.+seed+.11*uAurora.y;
    vec4 fibres=texture(uCloudNoise,vec3(column*.068,.37+seed*.053,.56+.035*uAurora.z));
    float activity=vnoise(vec2(a*3.2+seed+.18*uAurora.y,2.6+.22*uAurora.z));
    float broad=(.29+.83*smoothstep(.23,.73,fibres.g))*(.14+1.05*smoothstep(.20,.77,activity));
    float fine=texture(uCloudNoise,vec3(column*.43,.21+.045*h,.33+.011*uAurora.y)).r;
    float threads=.23+.77*smoothstep(.18,.82,.69*fine+.31*fibres.b);
    float hem=smoothstep(-.10,.072,h);
    float rise=max(h,0.);
    float crest=exp2(-rise*(3.3+2.8*fibres.g));
    float beam=exp2(-rise*(1.5+2.3*(1.-fine)))*(1.-smoothstep(.40,1.77,rise));
    float gathered=.60+.66*smoothstep(.15,.89,-cos(3.6*x+seed));
    vec3 green=mix(vec3(.013,.20,.070),vec3(.012,.144,.099),farArc)*crest
              +vec3(.018,.087,.056)*threads*beam;
    // Taller rays lose the green hem and pick up the faint red-violet upper emission.
    vec3 upper=vec3(.119,.025,.088)*smoothstep(.22,.88,rise)*beam;
    light+=(green+upper)*hem*broad*(.37+.80*threads)*gathered*span*mix(1.,.52,farArc);
  }
  return light*abs(uAurora.x)*smoothstep(.008,.075,ray.y);
}

vec3 galacticLight(vec3 p){
  // Both hemispheres see the same galactic plane. The central bulge, the
  // branching dust rift and the finer star clouds use seamless spherical coordinates.
  float bulge=smoothstep(-.28,.98,dot(p.xy,normalize(vec2(.91,.31))));
  float arm=bankNoise(p*3.2+.37);
  float veil=bankNoise(p.yzx*11.3+arm*1.34);
  float wisps=bankNoise(p.zxy*34.7+veil*1.43);
  float lat=p.z+.055*(arm-.5)+.019*(veil-.5);
  float broad=exp(-lat*lat/mix(.009,.033,bulge));
  if(broad<.002) return vec3(0.);
  float spine=exp(-lat*lat/mix(.002,.0078,bulge));
  float fine=bankNoise(p.yzx*88.+1.63*wisps);
  float grain=texture(uCloudNoise,p*9.6+.19).r;
  float lane=lat+.071*(veil-.52)+.036*(wisps-.47);
  float rift=exp(-lane*lane/.00036)*(.19+.45*veil);
  float fork=lane-.037*bulge-.039*(arm-.45);
  rift=max(rift,exp(-fork*fork/.00013)*(.13+.40*wisps)*bulge);
  float clumps=smoothstep(.22,.79,.24*veil+.35*wisps+.41*fine);
  vec3 haze=vec3(.012,.019,.032)*broad*(.30+.70*arm);
  vec3 stars=mix(vec3(.030,.040,.066),vec3(.074,.067,.059),bulge)*spine*(.18+.91*clumps);
  float dusting=smoothstep(.65,.91,grain)*broad*(.17+.83*clumps);
  return (haze+stars+vec3(.024,.032,.045)*dusting)*(.48+.67*bulge)*(1.-rift);
}

${GLSL_SHOWER_ATLAS_SAMPLING}
uniform highp sampler2DArray uShowerLight,uShowerDepth;
uniform float uShowerReady;
const float showerFloor=${SHOWER_FLOOR};
vec2 showerUV(vec3 d){
  float az=dot(d.xz,d.xz)>.0000001?atan(d.x,d.z):0.;
  float h=(asin(clamp(d.y,-1.,1.))-showerFloor)/(1.5707963-showerFloor);
  return vec2(az/6.2831853+.5,sqrt(max(0.,h)));
}
// The atlas stores the first, mean and last scattering distances along the
// ray. Clip the atmospheric contribution at the surface that is actually hit.
void offshoreView(vec3 d,float range,float fairCover,inout vec3 col,inout float water){
  float visible=(1.-uWeatherMix.z)*(1.-.66*uNight)*(1.-uSquall.x);
  if(uShowerReady<.5 || visible<.002 || range<uNearestShower || d.y<sin(showerFloor)) return;
  vec2 uv=showerUV(d);
  vec4 cloud=sampleShowerAtlas(uShowerLight,uv);
  if(cloud.a<.001) return;
  vec4 path=sampleShowerAtlas(uShowerDepth,uv);
  // The distance channels are premultiplied too, keeping sky gaps from
  // pulling the depth towards the eye at the sides of a fall.
  vec3 distances=path.gba*(16000./cloud.a);
  float first=distances.x, centre=max(first+1.,distances.y), last=max(centre+1.,distances.z);
  float fraction=range<centre?.5*smoothstep(first,centre,range):.5+.5*smoothstep(centre,last,range);
  float fairRange=uCloudBase/max(.015,d.y);
  visible*=fraction*(1.-fairCover*smoothstep(.84*fairRange,1.24*fairRange,centre));
  ${HAS_FLOAT?'':'cloud.rgb*=4.;'}
  if(uStrike.w>.001)cloud.rgb+=cloud.a*lightningSource(uSkyEye+d*min(centre,range),.32*cloud.a);
  col+=visible*(cloud.rgb-col*cloud.a);
  clearSun*=1.-visible*cloud.a;
  water=max(water,visible*path.r);
}

vec3 showerBow(float sd,float y,float rainWater){
  // The primary bow scatters light in droplets in front of the dark bank.
  // Angle is measured around the antisolar point: red outside, violet inside.
  if(uRainbow>.001 && rainWater>.001 && y>0.){
    float angle=degrees(acos(clamp(-sd,-1.,1.)));
    vec3 spectral=(angle-vec3(42.19,41.37,40.55))/vec3(.62,.54,.62);
    vec3 bow=exp(-.5*spectral*spectral)*vec3(1.,.79,.86);
    float droplets=smoothstep(.10,.58,rainWater)*smoothstep(.001,.059,y);
    return bow*uRainbow*droplets*(.059+.069*rainWater);
  }
  return vec3(0.);
}

#ifdef SKY_METEOR
uniform vec4 uMeteorHead,uMeteorTail;
vec3 meteorLight(vec3 ray){
  // Integrate a narrow trail over a pixel footprint at the active lens angle.
  // The cap test confines the work to the small patch around the track.
  if(uMeteorHead.w<.001 || dot(ray,uMeteorHead.xyz)<.98) return vec3(0.);
  vec3 path=uMeteorHead.xyz-uMeteorTail.xyz;
  float phase=clamp(dot(ray-uMeteorTail.xyz,path)/max(.000001,dot(path,path)),0.,1.);
  vec3 nearest=mix(uMeteorTail.xyz,uMeteorHead.xyz,phase);
  float separation=length(ray-normalize(nearest));
  float fire=uMeteorTail.w, pixel=max(uPixAngle,.00008);
  float intrinsic=mix(.00042,.00096,fire);
  float width=sqrt(intrinsic*intrinsic+pixel*pixel*.35);
  float core=exp(-pow(separation/width,2.))*intrinsic/width;
  float wake=exp(-pow(separation/(width*3.2),2.));
  vec3 head=mix(vec3(.52,.77,1.0),vec3(.96,.91,.64),fire);
  vec3 tail=mix(vec3(.20,.37,.61),vec3(.95,.36,.091),fire);
  return uMeteorHead.w*(core*pow(phase,1.05)*head+
    .13*wake*phase*phase*tail)*mix(.68,2.1,fire);
}
#endif

vec3 skyCol(vec3 d,bool withSun,bool withClouds){
  float y=d.y, yc=max(y,0.);
  float sd=dot(d,uSunDir), sdp=max(sd,0.);
  vec2 hz2=normalize(d.xz+1e-5), sz2=normalize(uSunDir.xz+1e-5);
  // Float rounding at the antisolar azimuth can otherwise pass a negative base to pow.
  float side=clamp(dot(hz2,sz2)*.5+.5,0.,1.);
  vec3 hor=mix(uHorAnti,uHorizon,pow(side,1.6));
  vec3 col=mix(uZenith,hor,exp(-yc*mix(6.2,8.,1.-side)));
  col+=hor*.12*exp(-yc*25.);
  float hb=.55+.45*exp(-yc*3.);
  col+=uGlowCol*(.024*sdp*sdp+.18*pow(sdp,9.)+1.1*pow(sdp,95.))*hb;
  float regionalWeather=(1.-uSquall.x)*(1.-uStratus)*(1.-smoothstep(.18,.69,uSkyFog));
  // As the sun sets, the Earth's shadow climbs the opposite horizon. The
  // narrow rose belt above it is still lit while the lower air is in shade.
  float shadowPhase=smoothstep(-.17,-.083,uSunDir.y)*(1.-smoothstep(.005,.071,uSunDir.y));
  float antisolar=shadowPhase*smoothstep(.28,.94,1.-side)*regionalWeather*(1.-uCoastalBank.z);
  float shadowEdge=.021+.98*max(0.,-uSunDir.y);
  float shadow=1.-smoothstep(shadowEdge-.032,shadowEdge+.052,yc);
  vec3 shadedAir=uZenith*vec3(.64,.82,1.06)+.13*uHorAnti;
  col=mix(col,shadedAir,.69*antisolar*shadow);
  float belt=(yc-shadowEdge-.067)/.079;
  float beltLight=min(.24,dot(uHorizon,vec3(.24,.62,.14)));
  col+=vec3(.28,.092,.128)*beltLight*antisolar*exp(-belt*belt);
  vec3 region=uSeaRegion.xyz*regionalWeather;
  float solarDay=smoothstep(-.15,-.025,uSunDir.y);
  float sunset=solarDay*(1.-smoothstep(.12,.36,uSunDir.y))*smoothstep(-.34,.37,uSunDir.x);
  // moon
  float md=dot(d,uMoonDir);
  if(uMoonDisk.r>0.){
    float facing=clamp(dot(hz2,normalize(uMoonDir.xz)),0.,1.);
    col*=mix(vec3(1.),mix(vec3(.19,.29,.24),vec3(1.32),facing*facing),uNight*smoothstep(0.,.18,uMoonDisk.r));
    if(withSun && md>.99978){
      vec3 mt=normalize(cross(uMoonDir,vec3(0,1,0))), mb=cross(mt,uMoonDir);
      vec2 mp=vec2(dot(d,mt),dot(d,mb))/.0134;
      float r=length(mp), aa=clamp(uPixAngle/.0134,.015,.32);
      float disc=1.-smoothstep(1.-aa,1.+aa,r);
      float face=sqrt(max(0.,1.-r*r));
      vec2 terrain=mp+vec2(.07*fbm3(mp*7.+2.3),.035*(1.-face));
      vec2 west=(terrain+vec2(.36,-.20))*vec2(2.7,2.4);
      vec2 east=(terrain-vec2(.25,.04))*vec2(3.6,3.0);
      float seas=clamp(exp(-dot(west,west))+.85*exp(-dot(east,east)),0.,1.);
      float rocks=fbm3(mp*12.+face*1.7);
      float surface=(.86-.49*seas+.17*(rocks-.45))*(.54+.46*face);
      col+=uMoonDisk*surface*disc;
    }
    col+=uMoonCol*(.65*pow(max(md,0.),1650.)+.16*pow(max(md,0.),126.));
  }
  if(withSun){ float disk=smoothstep(.99985,.99993,sd); col+=uSunDisk*disk; }
  if(withClouds && uStars>.001 && y>0. && md<.99984){
    vec3 celestial=celestialRay(d), pole=normalize(vec3(.82,.55,.145));
    vec3 east=normalize(cross(pole,vec3(0.,1.,0.)));
    vec3 gal=vec3(dot(celestial,east),dot(celestial,cross(east,pole)),dot(celestial,pole));
    float close=pow(max(0.,md),14.)*smoothstep(.001,.040,uMoonCol.r);
    float visible=uStars*(1.-.91*close)*smoothstep(.005,.22,y);
    float band=exp(-gal.z*gal.z/.023);
    float pixelAngle=withSun?uPixAngle:.0123;
    col+=starField(celestial,pixelAngle,band,y)*visible*(1.+.23*region.z);
    col+=galacticLight(gal)*visible*(.71+1.34*region.z);
  }
  // High-altitude emission is behind the weather. The sea samples the same
  // moving arcs from its reflection probe before wave slopes break them up.
  if(withClouds && abs(uAurora.x)>.0001 && y>.008) col+=auroralArc(d);
#ifdef SKY_METEOR
  if(y>.02) col+=meteorLight(d)*smoothstep(.02,.15,y);
#endif
  // cirrus
  if(withClouds && y>0. && uCirrus>.001){
    vec2 cp=d.xz/(y+.12);
    cp=mat2(.8,.6,-.6,.8)*cp; cp*=vec2(.25,1.8);
    float cn=fbm(cp*.5-uCloudOff*.35+vec2(7.));
    float ci=smoothstep(.48,.85,cn)*uCirrus*smoothstep(0.,.15,y);
    vec3 cc=uGlowCol*(.5+1.2*pow(sdp,3.))+uZenith*.6+uSunCol*.15;
    col=mix(col,cc,ci*.7);
    clearSun*=1.-ci*.45;
  }
  float regionalDay=solarDay*(1.-uNight);
  if(withClouds && region.y*regionalDay>.001 && y>0.){
    float upper=smoothstep(.026,.40,y)*(.75-.35*pow(sdp,12.));
    col=mix(col,vec3(.168,.147,.292),region.y*sunset*upper);
    vec4 high=anvilCirrus(d,sunset,side);
    float weight=region.y*regionalDay*high.a;
    col=mix(col,high.rgb,weight); clearSun*=1.-weight*.71;
  }
  if(withClouds && region.x*regionalDay>.001 && y>0. && y<.88){
    vec4 towers=mirrorCumulus(d);
    float weight=region.x*regionalDay*towers.a*smoothstep(.002,.046,y);
    col=mix(col,towers.rgb,weight); clearSun*=1.-weight*.88;
  }
  float fairCover=0., rainWater=0.;
  float twilightRolls=smoothstep(-.11,-.035,uSunDir.y)*(1.-smoothstep(.12,.31,uSunDir.y))*
    (1.-smoothstep(.32,.65,uSkyFog))*(1.-smoothstep(.04,.28,uCoastalBank.z))*(1.-uStratus)*(1.-uSquall.x);
  if(withClouds && uSquall.x<.999 && uStratus<.999 && y>0.){
    // The upper sunset deck thins the lower roll bank as the ship enters the western swell.
    twilightRolls*=1.-region.y*sunset;
    vec4 fair=vec4(0.), rolls=vec4(0.);
    if(twilightRolls<.999) fair=cloudLayer(d);
    if(twilightRolls>.001) rolls=rollClouds(d,0.);
    fair.a*=1.-region.x*regionalDay*(.70-.28*smoothstep(.34,.74,y));
    fair.a*=1.-region.z*uNight*(.81-.61*smoothstep(.49,.95,fair.a));
    if(region.y*sunset>.001){
      float value=clamp(dot(fair.rgb,vec3(.25,.57,.18)),0.,1.);
      float lit=clamp(value*(.72+.51*side)+.10*side,0.,1.);
      vec3 underside=mix(vec3(.19,.16,.28),vec3(.63,.30,.41),smoothstep(.16,.65,lit));
      vec3 rim=mix(underside,vec3(1.39,.69,.34),smoothstep(.51,.91,lit));
      fair.rgb=mix(fair.rgb,rim,region.y*sunset*.84);
    }
    fairCover=mix(fair.a,rolls.a,twilightRolls);
    col=col*(1.-fairCover)+mix(fair.rgb*fair.a,rolls.rgb*rolls.a,twilightRolls);
    clearSun*=1.-fairCover;
  }
  if(withClouds) offshoreView(d,32000.,fairCover,col,rainWater);
  // Continuous stratus and the local rain deck extend down in front of the showers.
  if(withClouds && uStratus>.001 && y>-.015){
    float broken=smoothstep(-.11,-.03,uSunDir.y)*(1.-smoothstep(.36,.64,uSunDir.y));
    vec4 c=vec4(0.);
    if(broken<.999) c=stratusDeck(d);
    if(broken>.001) c=mix(c,rollClouds(d,1.),broken);
    float cover=c.a*uStratus;
    col=mix(col,c.rgb,cover); clearSun*=1.-cover; rainWater*=1.-cover;
  }
  if(withClouds && uSquall.x>.001 && y>-.025){
    vec4 c=rainDeck(d,32000.);
    float k=uSquall.x*smoothstep(-.025,.012,y);
    col=mix(col,c.rgb,k); clearSun=mix(clearSun,c.a,k); rainWater*=1.-k;
  }
  if(withClouds) col+=showerBow(sd,y,rainWater);
  // fog toward horizon
  float fh=uSkyFog*exp(-yc*mix(10.,2.5,uSkyFog))*(1.-.79*uSquall.x);
  // Broad forward scattering makes the seaward veil lighter toward its source
  // while dense low fog still erases the horizon in either direction.
  float fogPhase=mix(pow(sdp,4.),pow(max(md,0.),4.),uNight);
  vec3 fogLight=uFogCol+(uSunCol+uMoonCol)*fogPhase*.29;
  col=mix(col,fogLight,clamp(fh,0.,1.));
  // The short path through humid shore air is in front of the higher clouds.
  // Its forward scattering follows the sun and fades above the marine layer.
  if(uPineDawn>.001 && sdp>.60){
    float phase=.34*pow(sdp,9.)+1.12*pow(sdp,49.);
    col+=uPineDawn*uSunCol*vec3(1.43,.47,.085)*phase*exp(-max(0.,yc-.055)*5.)*mix(.52,1.,clearSun);
  }
  if(withClouds && uCoastalBank.z*(1.-uSquall.x)>.002 && y>-.014){
    // Two weak seams in the coastal front admit light from above. Both are
    // fixed to the weather cell; their whorled edges advect independently.
    vec3 origin=vec3(-uCoastalBank.x,0.,-uCoastalBank.y);
    vec3 q=(origin+d*1430.)*.0048-vec3(uCloudOff.x,0.,uCloudOff.y)*.57;
    float curl=bankCloudShape(q*.67+vec3(6.,2.,-.6));
    q+=vec3(1.02,-.79,.71)*curl;
    float cloud=bankCloudShape(q);
    vec3 nearQ=(origin+d*1030.)*.0097+vec3(3.7,1.,-.8)+vec3(.63,-.91,.52)*curl;
    float near=bankCloudShape(nearQ);
    float fold=bankCloudShape(q*4.9+vec3(near*2.7,-cloud*2.1,curl*1.84));
    float grit=bankNoise(q*36.+vec3(near,-curl,fold)*4.3);
    float farCloud=bankCloudShape(q*1.43+vec3(-6.1,8.3,2.4)+vec3(fold,-curl,near)*.86);
    float clump=.61*cloud+.27*near+.12*fold;
    // The inner shelf catches light along two eroded breaks in the offshore front.
    float inner=1.-smoothstep(735.,846.,length(uCoastalBank.xy));
    vec3 west=normalize(vec3(uCoastalBank.x+mix(-248.,-172.,inner),170.,uCoastalBank.y+mix(90.,186.,inner)));
    float reach=uCoastalBank.w;
    vec3 east=normalize(vec3(uCoastalBank.x-mix(7.,230.,reach),mix(275.,258.,reach),uCoastalBank.y+mix(-97.,135.,reach)));
    vec3 wr=normalize(vec3(-west.z,0.,west.x)), er=normalize(vec3(-east.z,0.,east.x));
    vec2 w=vec2(dot(d,wr),dot(d,normalize(cross(wr,west))));
    vec2 e=vec2(dot(d,er),dot(d,normalize(cross(er,east))));
    w=vec2(w.x/mix(.103,.089,inner),(w.y-mix(.55,-.41,inner)*w.x)/mix(.037,.043,inner));
    e=vec2(e.x/mix(.111,.141,reach),(e.y-mix(.63,.31,reach)*e.x)/mix(.046,.080,reach));
    float western=exp(-dot(w,w)), eastern=exp(-dot(e,e));
    float rift=max(.81*western,eastern);
    float ragged=(.60-near)*.12+(fold-.5)*.17+(grit-.5)*.029;
    float depth=clump-.470-.087*rift-.119*eastern+ragged;
    float density=smoothstep(-.035,.085,depth);
    float aperture=1.-smoothstep(-.085,.035,depth);
    float rim=clamp(6.6*(bankCloudShape(q+vec3(-.19,.20,.07))-cloud),-.66,.82);
    float turbulent=abs(fold-.52)*2.2+abs(grit-.53)*.22;
    float scallop=smoothstep(-.125,-.017,depth)*(1.-smoothstep(-.017,.095,depth));
    vec3 underside=mix(uFogCol*.50,mix(uFogCol*.27,uZenith*.28,.55),density)
                  *(.62+.62*(near+.28*fold)+.85*rim);
    vec3 filtered=uFogCol*(.75+.40*turbulent+.70*rim+1.14*(farCloud-.36));
    vec3 bed=mix(underside,filtered,aperture*.72);
    // Silver light catches the exposed turrets; dense fragments continue
    // through the opening and interrupt the broad skylight.
    vec3 silver=uFogCol*mix(vec3(.96,1.0,1.01),vec3(1.72,1.16,.64),reach)+uSunCol*.024;
    float farDepth=.65*farCloud+.35*fold+.12*(grit-.50);
    float skylight=1.-smoothstep(.255,.536,farDepth);
    float turrets=smoothstep(.05,.51,1.77*(near-farCloud)+.30*rim+turbulent*.67);
    // The lee of a deep cloud shelf remains dark even above the brine. A
    // narrow, deeply recessed opening lights the edges of only the nearest tufts.
    float lee=smoothstep(.10,.39,d.y)*(1.-smoothstep(.10,.32,dot(d,wr)));
    bed*=mix(.78,.52,lee);
    // The opaque roof slopes down from the inland side. Its seams are finer
    // where the offshore opening catches their recessed, wind-frayed edges.
    float roof=(1.-smoothstep(-.76,.46,w.x+.32*(fold-.5)))*smoothstep(-1.2,.6,w.y);
    bed*=1.-inner*roof*.33;
    // Thin, wind-torn skin on the dark western shelf. Through gaps in its
    // near surface, skylight reaches the more distant rolls from above.
    float westMouth=western*smoothstep(-1.12,-.42,w.x);
    float scudZone=inner*(1.-smoothstep(1.25,2.40,w.x))*(1.-smoothstep(.13,.59,westMouth))
                  *smoothstep(.035,.19,d.y)*smoothstep(.79,.94,dot(d,west))*(1.-smoothstep(.007,.05,eastern));
    if(scudZone>.002){
      vec3 layer=origin+d*1090.;
      vec3 p=vec3(dot(layer.xz,vec2(.77,-.638))*.014,
                  layer.y*.017-.0039*dot(layer.xz,vec2(.77,-.638)),
                  dot(layer.xz,vec2(.638,.77))*.014)
             -vec3(uCloudOff.x,0.,uCloudOff.y)*1.24;
      float core=bankCloudShape(p*.61+vec3(3.8,1.6,-1.1));
      p+=(vec3(core,farCloud,near)-.5)*.84;
      float elevation=w.y-.85*w.x;
      float skyward=smoothstep(.17,2.11,elevation+.95*(core-.5));
      float inland=1.-smoothstep(-2.20,-1.02,w.x+.61*(fold-.5));
      vec2 edgeRay=vec2(w.x-1.08,elevation-1.55)+vec2(near-.48,core-.54)*1.83;
      float lighting=.72*skyward*inland+1.20*exp(-dot(edgeRay,edgeRay*vec2(3.30,.66)));
      vec3 march=.30*vec3(dot(d.xz,vec2(.77,-.638)),1.13*d.y-.26*dot(d.xz,vec2(.77,-.638)),.93*dot(d.xz,vec2(.638,.77)));
      float trans=1.,scatter=0.;
      for(int layerIndex=0;layerIndex<5;layerIndex++){
        vec3 cell=p*2.18+vec3(2.1,-1.8,3.7);
        float dome=bankNoise(cell);
        vec3 erosion=cell*2.67+vec3(dome,fold,core)*1.43;
        float ripple=bankNoise(erosion);
        float fray=bankNoise(erosion*3.46+vec3(ripple,near,dome)*1.86);
        // Interlocking lobes carry a soft self-shadow. Erosion distorts
        // their outer skin before the layers are integrated front to back.
        vec3 crest=cell*.91+vec3(.65*core,.87*ripple,.79*dome);
        vec3 outer=fract(crest+.5)-.5,innerRoll=fract(crest)-.5;
        float da=dot(outer,outer),db=dot(innerRoll,innerRoll);
        vec3 normal=mix(innerRoll,outer,smoothstep(-.06,.06,db-da));
        float billow=1.-smoothstep(.23,.58,sqrt(min(da,db))+.11*(fray-.5));
        float density=.44*dome+.20*ripple+.14*fray+.22*billow+.43*(core-.5);
        float thickness=.67*smoothstep(.41,.58,density);
        float lightPath=bankNoise(cell+vec3(.18,.41,-.19));
        float erosionLight=bankNoise(erosion+vec3(.32,.46,-.12));
        normal*=1.-smoothstep(vec3(.32),vec3(.49),abs(normal));
        float downlight=dot(normal,vec3(-.34,.80,-.47));
        float slope=clamp(.30+1.84*(dome-lightPath)+.81*(ripple-erosionLight)+.51*(fray-.50)+.68*downlight,.0,1.32);
        float diffuse=.191+lighting*(.085+1.41*slope*slope);
        scatter+=trans*thickness*diffuse;
        trans*=1.-thickness;
        p+=march;
      }
      float veil=.063*(1.-smoothstep(-.95,-.25,w.x))*(.18+.82*skyward);
      vec3 ash=uFogCol*(veil+scatter+trans*(.183+lighting*1.76));
      bed=mix(bed,ash,scudZone*.88);
    }
    vec3 unlit=bed;
    bed+=silver*rift*(.055+aperture*(.19+4.10*skylight*skylight)
                    +1.89*scallop*turrets);
    float thin=smoothstep(.20,.76,.48-farDepth+aperture*.67+rim*.24);
    float split=smoothstep(.19,.72,aperture+.72*turbulent+.18*rim);
    float leak=smoothstep(.20,.74,1.-.74*farCloud-.34*fold+.24*rim);
    vec2 windCut=e+vec2((farCloud-.47)*.59,(fold-.49)*1.03);
    float eye=exp(-dot(windCut,windCut)*2.35);
    float filaments=clamp(.54+2.1*(near-farCloud)+.84*(turbulent-.22)+.40*rim,.13,1.);
    bed+=silver*(eastern*(.10+split*split*(.36+10.7*thin*thin)*(.25+.75*leak))
                 +eye*(1.16+6.2*filaments));
    if(rift>.007){
      // Separate advancing ragged clouds lie between the bright opening and
      // the sailor. Their scales and travel differ from the deeper cloud wall.
      vec3 facing=origin+d*1025.;
      vec3 scud=vec3(dot(facing.xz,vec2(.73,-.68))*.016,
          (facing.y-.34*dot(facing.xz,vec2(.73,-.68)))*.026,
          dot(facing.xz,vec2(.68,.73))*.014)-vec3(uCloudOff.x*.89,0.,uCloudOff.y*.78);
      float curlFront=bankCloudShape(scud*.53+vec3(2.4,4.6,-6.));
      scud+=vec3(1.31,-1.56,.86)*curlFront;
      float front=bankCloudShape(scud);
      float spall=bankNoise(scud*7.3+vec3(curlFront*2.3,front*2.5,fold));
      float tuft=.77*front+.17*spall+.06*grit;
      float mass=smoothstep(.455,.579,tuft);
      float lip=exp(-((tuft-.472)/.032)*((tuft-.472)/.032));
      float flicker=smoothstep(.23,.69,spall*.57+fold*.26+.40*max(rim,0.));
      vec3 lining=silver*(.39+.62*spall+.40*farCloud+1.14*lip*flicker);
      float curtain=smoothstep(.014,.30,rift)*(.79*mass);
      bed=mix(bed,lining,curtain)+silver*rift*lip*flicker*.81;
      // Uncovered filaments remain optically bright as ragged rolls pass across them.
      bed+=silver*eastern*(.94*(1.-mass)+lip*(.87+5.24*flicker));
      if(inner>.0){
        // Two drifting cloud banks overlap in front of the light. The narrow
        // gaps show silver when their thinner lips face the open water.
        vec3 swirled=scud*2.71+vec3(fold,front,curlFront)*2.7;
        float fleece=bankCloudShape(swirled+vec3(3.1,-6.0,1.2));
        float tooth=bankNoise(swirled*7.3+vec3(2.2*spall,1.2*fleece,fold));
        float leeLobe=3.8*(near-.5)+2.5*(farCloud-.5)+1.08*(fold-.5);
        float rag=1.6*(fleece-.5)+.42*(tooth-.5);
        // Gaps between two uneven cloud walls taper independently. Extra
        // optical depth on either side shadows the light behind each opening.
        float westAxis=w.y+.75*leeLobe+rag;
        float westDepth=abs(westAxis)-.12;
        float westLight=exp(-1.9*w.x*w.x-3.1*max(westDepth,0.));
        float rivulet=e.y+1.10*(front-.49)+.57*leeLobe+1.17*(fleece-.5)+.36*(tooth-.5);
        float eastLight=exp(-.95*e.x*e.x-2.7*abs(rivulet));
        float cap=smoothstep(.34,.64,.55*farCloud+.27*fold+.18*spall);
        float ruffle=smoothstep(.29,.7,.43*front+.32*fleece+.25*spall);
        float westLip=exp(-5.3*w.x*w.x-12.*abs(westAxis-.10));
        float silverEdge=exp(-2.3*e.x*e.x-14.*abs(rivulet+.09));
        float leeFork=exp(-3.1*(e.x+.28)*(e.x+.28)-13.*abs(rivulet-.48+.37*e.x+1.35*(spall-.5)));
        float westScatter=exp(-1.51*(w.x-.43)*(w.x-.43)-.91*(westAxis+.18)*(westAxis+.18));
        vec2 wa=w+vec2(.56*(farCloud-.51)+.29*(spall-.49),.75*(fleece-.49)) - vec2(-.03,.07);
        float throat=exp(-12.*dot(wa,wa));
        vec2 ea=e+vec2(.42*(front-.49),1.20*(fleece-.50)+.40*(tooth-.50));
        vec2 ridgeA=ea-vec2(-.09,.26),ridgeB=ea-vec2(.30,-.32);
        float breaks=exp(-dot(ridgeA,ridgeA*vec2(13.,5.)))+.81*exp(-dot(ridgeB,ridgeB*vec2(27.,12.)));
        float upwind=smoothstep(.01,.62,-w.x+.49*w.y+.83*(farCloud-.49)+.42*(fold-.5));
        vec3 lit=unlit
            +silver*((1.-.79*upwind)*(western*(.02+.17*ruffle)+westScatter*(.18+1.85*cap*cap)+westLight*(.22+5.6*cap)*(.24+.79*ruffle)
                    +westLip*(.6+5.5*cap)*(.41+.57*ruffle)+throat*(.79+5.0*ruffle))
                    +eastern*(.52+.85*(1.-cap)+1.04*ruffle)+eastLight*(.62+15.*cap*cap)+breaks*(1.2+6.7*ruffle)*(.27+cap)
                    +(silverEdge+.72*leeFork)*(.89+33.*ruffle*ruffle));
        // The leading edge of the lower cloud catches the light through
        // the rift. Its two fine margins shift with the intervening scud.
        float slip=e.x+.037*(front-.5);
        float bend=.062*(1.-smoothstep(0.,.085,abs(slip-.207)))
                  -.075*(1.-smoothstep(0.,.048,abs(slip-.296)));
        float run=e.y-1.22*slip+.89+bend+.13*(fleece-.5)+.059*(tooth-.5);
        float span=1.-smoothstep(.123,.273,abs(slip-.231));
        float lipDepth=abs(run);
        float filament=exp(-lipDepth*41.)+.039*exp(-lipDepth*8.);
        float branch=exp(-37.*abs(run-.19+.82*(slip-.25)+.23*(fold-.5)))
                    *exp(-pow(abs((slip-.126)/.133),2.));
        float hole=exp(-pow(abs((e.x-.025)/.175),2.)-pow(abs((e.y+.010+.54*(fleece-.5))/.32),2.));
        float shade=smoothstep(.048,.22,lipDepth)*exp(-1.6*(e.x-.34)*(e.x-.34)-1.35*(e.y+.39)*(e.y+.39));
        lit=mix(lit,unlit+.35*silver,.68*shade*(.57+.57*ruffle));
        lit+=silver*(span*(118.*filament+15.*branch)*(.53+1.5*cap)*(1.+1.3*uFlash)
                    +hole*(13.+18.*ruffle)*(.46+.77*(1.-mass)));
        // At the western end of this gap, unlit scud passes in front of
        // the light. Broken edges show through as the cloud turns in the wind.
        vec2 leeCloud=vec2((e.x+.59)/.35,(e.y-.75)/.98);
        float shadeLobe=exp(-dot(leeCloud,leeCloud))*(.50+.48*mass);
        vec3 shadowed=unlit+silver*(.14+.58*fleece+.54*ruffle*(1.-mass));
        lit=mix(lit,shadowed,shadeLobe);
        bed=mix(bed,lit,inner*smoothstep(.007,.09,rift));
      }
    }
    // Skylight diffuses through the thinner, seaward wall beyond the
    // right-hand break. The moving low rolls remain dark in its foreground.
    vec2 seaward=vec2((e.x-1.52)/1.48,(e.y+1.42*e.x-.40)/2.29);
    float seaGate=inner*smoothstep(.74,1.55,e.x)*exp(-dot(seaward,seaward));
    if(seaGate>.001){
      vec3 mantle=nearQ*2.73+vec3(fold*1.83,near*1.61,cloud*1.15);
      float field=bankCloudShape(mantle);
      float torn=bankNoise(7.2*mantle+vec3(2.6*field,fold,grit));
      float lip=smoothstep(.28,.72,.54*field+.28*torn+.18*farCloud);
      float openAir=.42+.51*(1.-density)+.65*lip;
      float nearOpening=(e.x-1.38)/.43;
      bed+=silver*seaGate*(.25+.72*openAir)*(.54+.48*lip)
                     *(1.+1.17*exp(-nearOpening*nearOpening));
    }
    vec3 softDeck=uFogCol*mix(.70,.29,smoothstep(.36,.67,clump))
        +silver*eastern*(.29+1.58*(1.-smoothstep(.34,.60,farCloud)));
    bed=mix(bed,softDeck,.84*reach);
    float deck=uCoastalBank.z*(1.-uSquall.x)*smoothstep(-.014,.13,y);
    col=mix(col,bed,deck*.97);
    clearSun*=1.-deck*(.55+.41*density);
  }
  if(y<0.) col=mix(col,uFogCol,(1.-smoothstep(-.05,0.,y)));
  if(uCoastalBank.z>.002 && y<.29){
    float coast=uCoastalBank.z*(1.-smoothstep(.018,.28,max(y,0.)));
    col=mix(col,bankHorizon(d),coast*.91);
  }
  return col;
}
// Low stratocumulus over the two outer shoals. Angles are in world space;
// the sky probe sees the same gaps behind the rolls as the deck camera.
float mythCloudMass(vec3 p){
  vec4 lump=texture(uCloudNoise,p);
  vec4 roll=texture(uCloudNoise,p.yzx*2.73+lump.gab*.096+.27);
  vec4 skin=texture(uCloudNoise,p.zxy*6.29+roll.bag*.092);
  return .48*lump.g+.16*lump.b+.23*roll.b+.13*skin.b;
}
vec3 mythShoalSky(vec3 d){
  float reef=uMythBank.y,y=max(d.y,0.);
  vec2 bearing=uMythBearing, across=vec2(-bearing.y,bearing.x);
  vec2 horizontal=normalize(d.xz+vec2(.00001));
  float lateral=dot(horizontal,across),facing=dot(horizontal,bearing);
  float sector=smoothstep(.55,.92,facing)*exp(-lateral*lateral/mix(.029,.066,reef));
  vec2 farSite=(uMythBank.zw+horizontal*6800.)/2048.-uCloudOff*.43;
  vec4 coast=texture(uCloudNoise,vec3(farSite,.35));
  vec4 shreds=texture(uCloudNoise,vec3(farSite*3.17,.74)+coast.abg*.12);
  float notch=mix(.046,.025,reef)+.006*(coast.g-.5)+.003*(shreds.b-.52);
  vec3 shelf=vec3((uMythBank.zw+d.xz*4300.)/1130.-uCloudOff*.64,d.y*4.2);
  vec4 tufts=texture(uCloudNoise,shelf);
  vec4 wisps=texture(uCloudNoise,shelf.yzx*4.75+tufts.bag*.18);
  float baseLip=notch-.0020+.003*(coast.a-.5)+.002*(wisps.g-.5);
  float ceiling=notch+.0022+.014*(tufts.g-.47)+.006*(shreds.b-.50)+.003*(wisps.b-.50);
  float gap=smoothstep(baseLip-.004,baseLip+.001,y)*(1.-smoothstep(ceiling-.001,ceiling+.005,y));
  float scud=mix(.19,.85,smoothstep(.29,.68,.63*tufts.b+.37*wisps.g));
  float crack=gap*sector*scud;
  float glow=exp(-abs(y-notch)*mix(31.,39.,reef))*sector;
  vec3 core=mix(vec3(.035,.042,.049),vec3(.0049,.0087,.0124),reef);
  vec3 gray=mix(vec3(.13,.139,.145),vec3(.038,.057,.073),reef);
  vec3 pearl=mix(vec3(.96,.64,.38),vec3(.41,.41,.36),reef);
  vec3 distant=mix(vec3(.13,.115,.107),vec3(.036,.041,.047),reef);
  vec3 backing=gray*(.80+.61*shreds.g)+pearl*(.105*glow+1.08*crack);
  // The front curves beneath the high deck. Even at low grazing angles we
  // see the thickness of the advancing shelf, not stacked flat cloud planes.
  float base=mix(365.,540.,reef),slope=sqrt(y*y+2.*base/69000.);
  float range=mix(mix(2870.,1350.,smoothstep(.0,.58,y)),2.*base/(slope+y),.43);
  vec2 lean=normalize(bearing*.67+across*.74),crossLean=vec2(-lean.y,lean.x);
  vec3 towardLight=vec3(dot(bearing,lean)*.072,dot(bearing,crossLean)*.078,.105);
  vec3 shade=vec3(0.);float transmission=1.;
  for(int i=0;i<7;i++){
    float h=(float(i)+.45)/7.;
    float t=range+h*mix(580.,880.,reef)/mix(.81,slope,.37);
    vec2 drift=(uMythBank.zw+d.xz*t)/1930.-uCloudOff*(.50+.14*h);
    float crosswind=dot(drift,crossLean);
    vec3 p=vec3(dot(drift,lean)*mix(.84,1.03,reef),crosswind*mix(1.38,1.13,reef),
                d.y*t/mix(715.,1220.,reef)-crosswind*.29+.27);
    vec4 roll=texture(uCloudNoise,p);
    p+=(roll.abg-.50)*.082;
    float mass=mythCloudMass(p);
    float blocker=mythCloudMass(p+towardLight);
    vec4 skin=texture(uCloudNoise,p.yzx*5.5+roll.abg*.19);
    float body=mass-.443-.075*abs(2.*h-1.);
    float thickness=.018+max(body,0.)*7.;
    float opacity=(1.-exp(-thickness*2.31))*(1.-.96*crack);
    float direct=exp(-8.4*max(blocker-.43,0.)-6.3*max(body,0.));
    float lobe=clamp(.35+3.6*(mass-blocker)+.31*(skin.b-.48),0.,1.05);
    vec3 cloud=core*(.71+.42*h)+gray*(.032+direct*(.37+1.47*lobe))*(.75+.46*sector)
              +pearl*glow*direct*(.045+.09*lobe);
    shade+=transmission*opacity*cloud;
    transmission*=1.-opacity;
  }
  vec3 sky=shade+transmission*backing;
  // A lower shelf interrupts the high cells with broader, heavier rolls.
  float lowRange=mix(2150.,670.,smoothstep(.015,.62,y));
  vec2 lowDrift=(uMythBank.zw+d.xz*lowRange)/1470.-uCloudOff*.72;
  vec3 low=vec3(dot(lowDrift,lean)*.73,dot(lowDrift,crossLean)*1.41,d.y*lowRange/765.-.16*dot(lowDrift,crossLean));
  float overhang=mythCloudMass(low+vec3(.54,.08,.63));
  float baffle=smoothstep(.36,.61,overhang)*smoothstep(.022,.12,y);
  vec3 underside=core*(.76+.44*overhang)+gray*(.10+.21*(1.-smoothstep(.42,.63,overhang)));
  sky=mix(sky,underside,baffle*mix(.62,.54,reef));
  if(reef>.001 && facing>.17){
    // A low anvil shoulder advances across the reef; only its eroded upper
    // edge receives the dawn light. Open water lies beyond its seaward end.
    vec3 anvil=vec3((uMythBank.zw+horizontal*2510.)/1700.-uCloudOff*.63,
                    y*2.81+.92);
    float turret=mythCloudMass(anvil);
    vec4 plume=texture(uCloudNoise,anvil.yzx*4.37+turret*.17);
    float flank=smoothstep(-.86,-.03,lateral+.49*(turret-.49));
    float top=mix(.350,.068,flank)+.48*(turret-.49)+.077*(plume.b-.5);
    float wall=smoothstep(-.014,.033,top-y)*smoothstep(.024,.069,y);
    wall*=smoothstep(.17,.75,facing)*(1.-smoothstep(-.03,.23,lateral))*reef;
    float rim=exp(-max(0.,top-y)*27.)*(.37+.75*plume.b);
    vec3 lobeColor=core*(.86+.63*turret)+gray*(.098+.53*rim);
    sky=mix(sky,lobeColor,wall*.83);
  }
  float level=dot(sky,vec3(.21,.72,.07)),mid=mix(.067,.017,reef);
  sky*=mix(.80,1.42,smoothstep(.64*mid,1.54*mid,level));
  float shoreDistance=exp(-y*mix(8.,11.,reef));
  sky=mix(sky,distant*.73+pearl*(.115*glow+.66*crack),.47*shoreDistance);
  float seaAir=exp(-y*39.);
  sky=mix(sky,distant*(.64+.27*coast.g)+pearl*(.16*glow+.54*crack),seaAir*.81);
  float vein=(y-mix(baseLip,ceiling,.55))/.0036;
  sky+=pearl*gap*sector*exp(-vein*vein)*(.17+.64*scud);
  return sky;
}
vec3 skyOverShoals(vec3 d,bool withSun){
  float strength=uMythBank.x;
  if(strength<=.0001) return skyCol(d,withSun,true);
  vec3 front=mythShoalSky(d);
  if(strength>=.9999){clearSun=0.;return front;}
  vec3 base=skyCol(d,withSun,true);
  clearSun*=1.-strength;
  return mix(base,front,strength);
}
`;
const GLSL_ANGWRAP = `float angWrapF(float a){return a-6.2831853*floor((a+3.1415927)/6.2831853);}\n`;
const PREC = `#version 300 es\nprecision highp float;\nprecision highp int;\n`;

/* ---------- fullscreen ---------- */
const VS_FS = PREC + `
out vec2 vUv;
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,1.,1.);}`;

/* ---------- sky ---------- */
const FS_SKY = PREC + `#define SKY_METEOR
` + GLSL_ANGWRAP + GLSL_COMMON + `
in vec2 vUv; uniform mat4 uInvVP; uniform vec3 uCamPos; out vec4 o;
void main(){
  vec4 p=uInvVP*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(p.xyz/p.w-uCamPos);
  o=vec4(skyOverShoals(d,true),1.);
}`;

// Project each finite channel segment to an antialiased ribbon while keeping
// its real scene depth. The same vertices draw in the main and mirrored views.
const VS_LIGHTNING = PREC + `
uniform mat4 uVP;
uniform vec2 uViewport;
uniform vec4 uStrike;
uniform vec4 uSegments[${2*LIGHTNING_SEGMENTS}];
out vec3 vPosition;
out float vAcross;
flat out float vWeight;
void main(){
  vec4 a=uSegments[2*gl_InstanceID], b=uSegments[2*gl_InstanceID+1];
  vec3 start=uStrike.xyz+a.xyz, end=uStrike.xyz+b.xyz;
  vec4 head=uVP*vec4(start,1.), tail=uVP*vec4(end,1.);
  vAcross=(gl_VertexID&1)==0?-1.:1.;
  bool next=gl_VertexID>=2;
  vPosition=next?end:start;
  vWeight=a.w;
  if(min(head.w,tail.w)<.2){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec2 line=(tail.xy/tail.w-head.xy/head.w)*uViewport;
  vec2 axis=line/max(length(line),.001), side=vec2(-axis.y,axis.x);
  vec4 clip=next?tail:head;
  clip.xy+=(side*vAcross*3.9+axis*(next?1.4:-1.4))*clip.w/uViewport;
  gl_Position=clip;
}`;
const FS_LIGHTNING = PREC + GLSL_ANGWRAP + GLSL_COMMON + `
in vec3 vPosition;
in float vAcross;
flat in float vWeight;
out vec4 o;
void main(){
  vec3 fromEye=vPosition-uSkyEye;
  float travel=length(fromEye);
  vec3 ray=fromEye/max(travel,.01);
  float trans=1.;
  if(uSquall.x>.001)trans=mix(1.,rainDeck(ray,travel).a,uSquall.x);
  float air=exp(-travel*(.00012+.00060*uSkyFog));
  float core=exp(-8.*vAcross*vAcross), bloom=1.-smoothstep(.23,1.,abs(vAcross));
  float field=vWeight*trans*air;
  float emission=uStrike.w*field*(9.5*core+1.1*bloom);
  o=vec4(vec3(.77,.86,1.)*emission,clamp(field*(core+.18*bloom),0.,1.));
}`;

const FS_OFFSHORE_ATLAS = PREC + `
uniform highp sampler3D uCloudNoise;
uniform vec4 uShower[6]; // offset from boat, half-width and rain strength
uniform vec3 uWeatherEye,uSunDir,uMoonDir,uSunCol,uMoonCol,uAmbTop,uFogCol;
uniform vec2 uCloudOff,uCloudWind;
uniform float uNight,uSkyFog;
const float showerFloor=${SHOWER_FLOOR};
float clearSun=1.;
// Coordinates inside a shower are in units of its radius. The same wind-aligned
// footprint feeds the rising cloud and the rain advected beneath it.
float showerCloud(vec3 p,vec3 seed,bool detail,out float base,out float overburden){
  vec3 uv=p*vec3(.53,.78,.58)+seed;
  vec4 bulk=textureLod(uCloudNoise,uv,0.);
  vec4 lobes=textureLod(uCloudNoise,uv*2.9+.22*bulk.abg,0.);
  float erosion=1.04*(lobes.b-.5);
  if(detail){
    vec4 fray=textureLod(uCloudNoise,uv*8.7+.19*lobes.bag,0.);
    float wisps=textureLod(uCloudNoise,uv*19.1+fray.agb*.15,0.).g;
    erosion+=.55*(fray.b-.5)+.18*(wisps-.5);
  }
  vec2 q=(p.xz-vec2(.39*(p.y-.68),0.))*vec2(.64,.84);
  q+=(bulk.ag-.5)*.48;
  float bank=1.-dot(q,q);
  vec2 tower=q-vec2(-.40,.28), shelf=q-vec2(.26,-.47);
  float lift=.73*exp(-3.5*dot(tower,tower))+.39*exp(-5.8*dot(shelf,shelf));
  base=.68+.15*p.x+.42*(bulk.a-.5)+.23*(lobes.g-.5)-.14*lift;
  float crown=.87+.31*bank+lift+.78*(bulk.g-.5)+.40*(lobes.b-.5);
  overburden=max(0.,min(crown-p.y+.24*erosion,bank));
  float depth=min(bank,min((p.y-base)*3.,(crown-p.y)*2.7));
  return max(0.,min(1.25,1.65*depth+.15+erosion));
}

vec2 rainBounds=vec2(16000.,0.);
float rainMoment=0.;
void offshoreShower(vec3 d,vec4 cell,inout vec3 sky,inout float water){
  float radius=cell.z;
  vec3 eye=(uWeatherEye-vec3(cell.x,0.,cell.y))/radius;
  // Intersect a finite volume even when the sailor looks up into its underside.
  vec3 invAxes=vec3(${SHOWER_INV_WIDTH},.66,${SHOWER_INV_WIDTH});
  vec3 origin=(eye-vec3(0.,.78,0.))*invAxes, ray=d*invAxes;
  float a=dot(ray,ray), b=dot(ray,origin), discriminant=b*b-a*(dot(origin,origin)-1.);
  if(discriminant<=0.) return;
  float root=sqrt(discriminant);
  float nearT=max(0.,(-b-root)/a), farT=(-b+root)/a;
  if(farT<=nearT) return;

  float depth=(nearT+farT)*.5*radius;
  vec2 wind=normalize(uCloudWind+vec2(.0001,0.)), crosswind=vec2(wind.y,-wind.x);
  mat2 basis=mat2(wind.x,crosswind.x,wind.y,crosswind.y);
  vec3 lightDir=mix(uSunDir,uMoonDir,uNight);
  vec3 key=lightDir; key.xz=basis*key.xz;
  vec3 seed=fract(radius*vec3(.0171,.0563,.0379));
  seed.xz-=basis*uCloudOff*.16;
  vec3 direct=uSunCol+uMoonCol;
  vec3 fill=mix(uAmbTop,vec3(dot(uAmbTop,vec3(.24,.62,.14))),.53);
  vec3 rainLight=fill*vec3(.072,.086,.105)+uFogCol*.13
                +direct*(.010+.17*pow(max(0.,dot(d,lightDir)),5.));
  float surfaceWind=min(length(uCloudWind),1.4);
  const int samples=56;
  float stepLen=(farT-nearT)/float(samples);
  vec3 p=eye+d*(nearT+.5*stepLen), stride=d*stepLen;
  p.xz=basis*p.xz; stride.xz=basis*stride.xz;
  float trans=1., wet=0., moment=0., first=farT, last=nearT;
  vec3 light=vec3(0.);
  for(int j=0;j<samples;j++,p+=stride){
    float base=.66+.10*p.x, cloud=0., overburden=0.;
    if(p.y>.24) cloud=showerCloud(p,seed,true,base,overburden);
    float rain=0.;
    vec3 source=rainLight;
    if(p.y<base+.18){
      float fall=max(.75-p.y,0.);
      vec2 foot=p.xz-vec2((.27+.76*surfaceWind)*fall,
                           (.39*sin(radius*.0563)+.18*fall)*fall);
      vec3 ruv=vec3(foot*vec2(.62,.94),p.y*.27)+seed.zxy;
      vec4 gust=textureLod(uCloudNoise,ruv,0.);
      vec2 core=foot*vec2(.83,1.07)+(gust.ga-.5)*.50;
      float supply=1.-smoothstep(.28,1.20,length(core)+.15*(gust.b-.5));
      // Heavy drops reach the water. At the margins the streaks evaporate at
      // different heights and bend downwind as they fall into the marine air.
      vec3 trailUV=vec3(foot.x*.65+foot.y*.19,foot.y*2.65+fall*.32,p.y*.40);
      float streak=textureLod(uCloudNoise,trailUV+seed+gust.abg*.24,0.).g;
      float bands=smoothstep(.23,.76,streak*.62+gust.g*.38);
      float evaporation=mix(.16,.53,1.-supply)+.24*(gust.a-.5);
      float survives=mix(smoothstep(evaporation-.22,evaporation+.20,p.y),1.,supply);
      float seaMist=1.-smoothstep(.015,.32,p.y);
      rain=supply*survives*(.41+1.31*bands)*(1.-.27*seaMist)
                *(1.-smoothstep(base-.18,base+.18,p.y));
      source=mix(rainLight*(1.13-.46*bands),uFogCol*.48,seaMist*.37);
    }
    float extinction=cloud*3.8+rain*1.24;
    if(extinction<.003) continue;
    if(cloud>.003){
      float probeBase, probeDepth;
      float nearMass=showerCloud(p+key*.26,seed,false,probeBase,probeDepth);
      float exposure=exp(-2.35*nearMass-1.31*probeDepth-.40*cloud);
      float skylight=exp(-3.18*overburden);
      float topLight=smoothstep(base-.06,base+.69,p.y);
      float slope=clamp(.5+.88*(cloud-nearMass),0.,1.);
      vec3 cloudLight=fill*vec3(.73,.89,1.05)*(.11+.29*skylight+.105*topLight)
                     +direct*(.006+(.20+.59*slope)*exposure)*(.39+.61*topLight);
      source=mix(source,cloudLight,cloud*3.8/extinction);
    }
    float absorbed=trans*(1.-exp(-extinction*stepLen*cell.w));
    light+=absorbed*source;
    wet+=absorbed*rain*1.24/extinction;
    float t=nearT+(float(j)+.5)*stepLen;
    first=min(first,t-.5*stepLen); last=t+.5*stepLen;
    moment+=absorbed*t*radius;
    trans-=absorbed;
    if(trans<.012) break;
  }
  float air=exp(-depth*(.000042+.000072*uSkyFog));
  float cover=1.-trans;
  light=mix(uFogCol*cover,light,air);
  if(cover>.001){
    sky=light+trans*sky;
    clearSun*=trans;
    water=wet*air+water*trans;
    rainBounds=vec2(min(rainBounds.x,first*radius),max(rainBounds.y,last*radius));
    rainMoment=moment+trans*rainMoment;
  }
}


in vec2 vUv;
layout(location=0) out vec4 light;
layout(location=1) out vec4 depths;
void main(){
  float az=(vUv.x-.5)*6.2831853,el=mix(showerFloor,1.5707963,vUv.y*vUv.y);
  vec3 ray=vec3(sin(az)*cos(el),sin(el),cos(az)*cos(el));
  vec3 col=vec3(0.); float wet=0.;
  for(int i=0;i<6;i++) if(uShower[i].w>.01) offshoreShower(ray,uShower[i],col,wet);
  float cover=1.-clearSun;
  // sRGB storage handles encoding and decoding. A fixed linear scale preserves
  // radiance through the same texture filtering and strip fade as coverage.
  light=vec4(${HAS_FLOAT?'col':'col*.25'},cover);
  depths=vec4(wet,cover*rainBounds.x/16000.,rainMoment/16000.,cover*rainBounds.y/16000.);
}`;

// Angular radiance map for rough water. Solar and lunar glints are resolved at screen resolution.
const FS_SKY_REFLECTION = PREC + GLSL_ANGWRAP + GLSL_COMMON + `
in vec2 vUv; out vec4 o;
void main(){
  float az=(vUv.x-.5)*6.2831853, el=vUv.y*1.5707963;
  vec3 dir=vec3(sin(az)*cos(el),sin(el),cos(az)*cos(el));
  vec3 sky=skyOverShoals(dir,false);
  o=vec4(sky,clearSun);
}`;

const BOAT_SHADOW = `
uniform mat4 uLightVP; uniform highp sampler2DArrayShadow uBoatShadow;
// Two layers of one depth array follow the higher light. Layer 0 is fitted to
// the vessel. Layer 1 holds the harbour works and lighthouses near the camera,
// so a pier, its cargo or a tower shade themselves, each other and the shore.
// At the horizon both lose their contrast before the map changes direction,
// and each shadow thins out toward the edge of its fitted volume.
float shadowLayer(vec3 p,int layer,float radius,float slope){
  if(any(lessThanEqual(p,vec3(0.))) || any(greaterThanEqual(p,vec3(1.)))) return 1.;
  vec2 texel=1./vec2(textureSize(uBoatShadow,0).xy);
  float vis=0.;
  for(int x=-1;x<=1;x+=2) for(int y=-1;y<=1;y+=2)
    vis+=texture(uBoatShadow,vec4(p.xy+vec2(x,y)*texel*radius,float(layer),p.z-.00035-slope));
  return mix(1.,vis*.25,smoothstep(0.,.07,min(min(p.x,1.-p.x),min(p.y,1.-p.y))));
}
vec2 vesselLightAt(vec3 world,vec3 sun,vec3 moon,float radius){
  float contrast=smoothstep(0.,.046,max(sun.y,moon.y));
  if(contrast==0.) return vec2(1.);
  float beam=mix(1.,shadowLayer((uLightVP*vec4(world,1.)).xyz*.5+.5,0,radius,0.),contrast);
  return sun.y>=moon.y ? vec2(beam,1.) : vec2(1.,beam);
}
uniform mat4 uWorksLightVP; uniform float uWorksReady, uWorksTexel, uWorksDepth;
// The works layer is coarser than the vessel's and lights walls, posts and the
// round tower almost edge-on. A receiver steps one texel along its normal and
// takes a depth bias that grows with the slope, so a lit flank never shades itself.
vec2 worksLightAt(vec3 world,vec3 normal,vec3 sun,vec3 moon){
  float contrast=smoothstep(0.,.046,max(sun.y,moon.y));
  if(contrast==0. || uWorksReady<.5) return vec2(1.);
  float ndl=max(dot(normal,sun.y>=moon.y?sun:moon),0.);
  float slope=uWorksTexel*uWorksDepth*min(3.,sqrt(max(0.,1.-ndl*ndl))/max(.25,ndl));
  vec3 p=(uWorksLightVP*vec4(world+normal*uWorksTexel,1.)).xyz*.5+.5;
  float beam=mix(1.,shadowLayer(p,1,.9,slope),contrast);
  return sun.y>=moon.y ? vec2(beam,1.) : vec2(1.,beam);
}
// Light that reaches a solid surface past the vessel and the works beside it.
vec2 solidLightAt(vec3 world,vec3 normal,vec3 sun,vec3 moon){
  return vesselLightAt(world,sun,moon,.73)*worksLightAt(world,normal,sun,moon);
}
vec2 vesselLightAt(vec3 world,vec3 sun,vec3 moon){
  return vesselLightAt(world,sun,moon,.73);
}`;

export {
  BOAT_SHADOW, CLOUD_LIGHT, FS_LIGHTNING, FS_OFFSHORE_ATLAS, FS_SKY, FS_SKY_REFLECTION, GLSL_ANGWRAP,
  GLSL_COMMON, LIGHTNING_BRANCH_SEGMENTS, LIGHTNING_LIGHT, LIGHTNING_SEGMENTS, LIGHTNING_TRUNK_SEGMENTS,
  ND, NW, PREC, SHOWER_HEIGHT, SHOWER_INV_WIDTH, SHOWER_STRIPS, SHOWER_WIDTH, SKY_RADIANCE, SURGE_WAVE,
  SWELL_BANDS, VS_FS, VS_LIGHTNING, WIND_SET_END
};
