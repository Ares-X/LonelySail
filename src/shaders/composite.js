/* ---------- post ---------- */
const FS_BRIGHT = PREC + COLOR_STORAGE + `in vec2 vUv; uniform sampler2D uTex; uniform float uTh; out vec4 o;
void main(){ vec2 t=1./vec2(textureSize(uTex,0));
 vec3 c=(texture(uTex,vUv+t*vec2(-.5,-.5)).rgb+texture(uTex,vUv+t*vec2(.5,-.5)).rgb+texture(uTex,vUv+t*vec2(-.5,.5)).rgb+texture(uTex,vUv+t*vec2(.5,.5)).rgb)*.25;
 ${HAS_FLOAT ? '' : 'c*=storageScale.y;'}
 c=min(c,vec3(60.)); float l=max(c.r,max(c.g,c.b)); float k=max(l-uTh,0.); k=k*k/(k+.6); o=vec4(c*(k/max(l,1e-4))${HAS_FLOAT ? '' : '*storageScale.x'},1.); }`;
const FS_DOWN = PREC + `in vec2 vUv; uniform sampler2D uTex; out vec4 o;
void main(){ vec2 t=1./vec2(textureSize(uTex,0));
 vec3 c=texture(uTex,vUv).rgb*.5;
 c+=(texture(uTex,vUv+t*vec2(-1,-1)).rgb+texture(uTex,vUv+t*vec2(1,-1)).rgb+texture(uTex,vUv+t*vec2(-1,1)).rgb+texture(uTex,vUv+t*vec2(1,1)).rgb)*.125;
 o=vec4(c,1.); }`;
const FS_UP = PREC + `in vec2 vUv; uniform sampler2D uTex; uniform float uW; out vec4 o;
void main(){ vec2 t=1./vec2(textureSize(uTex,0));
 vec3 c=texture(uTex,vUv).rgb*4.;
 c+=(texture(uTex,vUv+t*vec2(-1,0)).rgb+texture(uTex,vUv+t*vec2(1,0)).rgb+texture(uTex,vUv+t*vec2(0,-1)).rgb+texture(uTex,vUv+t*vec2(0,1)).rgb)*2.;
 c+=texture(uTex,vUv+t*vec2(-1,-1)).rgb+texture(uTex,vUv+t*vec2(1,-1)).rgb+texture(uTex,vUv+t*vec2(-1,1)).rgb+texture(uTex,vUv+t*vec2(1,1)).rgb;
 o=vec4(c/16.*uW,1.); }`;
// Perspective depth in metres so the low veil stops at the first wave, sail or shore.
const MIST_DEPTH = `
uniform highp sampler2D uDepth;
uniform vec2 uProjZ;
float forwardDepth(vec2 uv){
  float d=texture(uDepth,uv).r;
  return uProjZ.y/min(-1.e-6,2.*d-1.+uProjZ.x);
}`;
const PINE_HEIGHT_WIDTH=256, PINE_SHADOW_WIDTH=480;
const FS_PINE_SHADOW = PREC + `
uniform sampler2D uPineHeights; uniform vec3 uLight;
in vec2 vUv; out vec4 o;
void main(){
  vec2 off=(vUv-.5)*${PINE_SHADOW_WIDTH}., sun=normalize(uLight.xz);
  float nearDist=-dot(off,sun), across=dot(off,vec2(-sun.y,sun.x));
  float chord=sqrt(max(0.,12100.-across*across));
  float start=max(0.,nearDist-chord), end=nearDist+chord;
  vec2 skyline=vec2(0.);
  if(end>start){
    float slope=uLight.y/length(uLight.xz);
    for(int j=0;j<40;j++){
      float t=mix(start,end,(float(j)+.5)/40.);
      vec2 heights=texture(uPineHeights,(off+sun*t)/${PINE_HEIGHT_WIDTH}.+.5).rg;
      skyline=max(skyline,heights-vec2(t*slope/63.75));
    }
  }
  o=vec4(skyline,0.,1.);
}`;
const FS_SEA_MIST = PREC + MIST_DEPTH + CLOUD_LIGHT + LIGHTNING_LIGHT + RAIN_TRANSPORT + `
uniform highp sampler3D uNoise;
uniform mat4 uInvRotationVP;
uniform vec3 uEye,uForward,uSunDir,uMoonDir,uShade,uLit;
uniform vec2 uWorldOrigin,uTravel,uWind;
uniform vec3 uMist; // breaking spray, advected fog, falling rain
uniform vec2 uRainTransport,uRainCloudOff,uRainCloudWind;
uniform vec3 uRainAmbient,uRainFog;
uniform float uRainNight;
uniform vec4 uNearShowers[6]; // relative to current eye in X/Z
uniform int uNearShowerCount;
uniform float uRainColumnOnly;
uniform vec4 uFogBank; // rebased centre, storm bank, outer marine layer
uniform vec2 uCoastalFog; // offshore cloud bank, still-air coastal fog
uniform sampler2D uPineShadow;
uniform vec3 uPineMist; // island centre in rebased world and dawn illumination
uniform vec3 uSunCol,uMoonCol;
uniform vec3 uTabletSpray; // local reef centre in XZ and onshore spray strength
uniform vec4 uSwell0,uSwell1,uSwell2;
uniform vec3 uPhase;
uniform float uSea;
in vec2 vUv; out vec4 o;
float noise3(vec3 p){return texture(uNoise,p/32.).r;}
// The nearest rain cells span hundreds of metres. Integrate their source on
// three weighted intervals of the near path, independently of sea-spray steps.
vec4 nearRainLayer(vec3 ray,float distance){
  if(uNearShowerCount==0 && uRainTransport.x<=.000001) return vec4(0.);
  float limit=min(distance,${NEAR_RAIN_LIMIT}.);
  vec2 deck=deckRainSegment(uEye.y,ray.y,0.,limit);
  float depth=uRainTransport.x*(nearRainLength(deck.y)-nearRainLength(deck.x));
  vec3 ambient=rainAirlight(uRainFog,uRainAmbient,uSunCol+uMoonCol,ray,mix(uSunDir,uMoonDir,uRainNight));
  vec3 source=depth*ambient;
  if(uNearShowerCount>0){
    mat2 basis=showerWindFrame(uRainCloudWind);
    float wind=min(length(uRainCloudWind),1.4);
    for(int j=0;j<6;j++){
      if(j>=uNearShowerCount)break;
      vec4 cell=uNearShowers[j];
      vec3 seed=showerNoiseSeed(cell.z,basis,uRainCloudOff);
      const vec4 bounds=vec4(0.,80.,150.,${NEAR_RAIN_LIMIT}.);
      for(int i=0;i<3;i++){
        float first=bounds[i],last=min(bounds[i+1],limit);
        if(last<=first)break;
        float a=nearRainShare(first),b=nearRainShare(last);
        float lengthWeight=(last-first)*.5*(a+b);
        float t=first+(last-first)*(a+2.*b)/(3.*(a+b));
        vec2 offset=ray.xz*t-cell.xy;
        vec3 p=vec3(offset.x,uEye.y+ray.y*t,offset.y)/cell.z;
        vec3 boundary=showerVolumeCoordinates(p);
        if(dot(boundary,boundary)>=1.)continue;
        p.xz=basis*p.xz;
        float base=.66+.10*p.x;
        if(p.y>.24){
          vec3 uv=p*vec3(.53,.78,.58)+seed;
          vec4 bulk=textureLod(uNoise,uv,0.);
          vec4 lobes=textureLod(uNoise,uv*2.9+.22*bulk.abg,0.);
          base=showerProfile(p,bulk,lobes).y;
        }
        vec2 rain=showerRain(p,cell.z,base,wind,seed,uNoise);
        float optical=rain.x*1.24*cell.w*uRainTransport.y*lengthWeight/cell.z;
        source+=optical*showerAirlight(ambient,uRainFog,rain.y,p.y);
        depth+=optical;
      }
    }
  }
  if(depth<=0.)return vec4(0.);
  float opacity=1.-exp(-depth);
  vec3 light=source/depth;
  if(uStrike.w>.001)light+=.7*lightningSource(uEye+ray*(.5*limit),0.);
  return vec4(light*opacity,opacity);
}
void main(){
  vec4 h=uInvRotationVP*vec4(vUv*2.-1.,1.,1.);
  vec3 ray=normalize(h.xyz/h.w);
  if(uRainColumnOnly>.5){o=nearRainLayer(ray,${NEAR_RAIN_LIMIT}.);return;}
  float dist=min(760.,forwardDepth(vUv)/max(.18,dot(ray,uForward)));
  float ceiling=mix(19.+36.*uMist.y+5.*uMist.x,129.,uFogBank.z), bottom=-max(8.,uSea);
  vec4 rain=nearRainLayer(ray,dist);
  float invY=1./(abs(ray.y)>.0001?ray.y:.0001);
  float a=(bottom-uEye.y)*invY,b=(ceiling-uEye.y)*invY;
  float begin=max(0.,min(a,b)), end=min(dist,max(a,b));
  if(end<=begin || (uMist.x+uMist.y+uFogBank.z+uPineMist.z+uTabletSpray.z<=.00001)){o=rain;return;}
  // The two horizons exchange light gradually while the mist retains its shape.
  float day=smoothstep(-.13,-.016,uSunDir.y);
  float backlight=0.; vec3 cloudLight=vec3(0.), scatterDir=vec3(0.), beam=vec3(0.);
  for(int i=0;i<2;i++){
    float weight=i==0?day:1.-day;
    if(weight<=0.) continue;
    vec3 key=i==0?uSunDir:uMoonDir;
    vec3 toward=normalize(key+vec3(0,.15,0));
    scatterDir+=weight*toward;
    backlight+=weight*pow(max(dot(ray,toward),0.),2.6);
    // Forward scattering from water droplets. Use the actual light colour
    // and elevation so moonlit mist and warm dawn banks retain distinct rims.
    float mu=clamp(dot(ray,key),-1.,1.);
    float phase=.51/pow(1.49-1.4*mu,1.5);
    beam+=weight*(i==0?uSunCol:uMoonCol)*(.042*phase)*smoothstep(-.012,.06,key.y);
    cloudLight+=weight*vec3(deckTransmission(ray*begin,key,2.3),
                            deckTransmission(ray*mix(begin,end,.5),key,2.3),
                            deckTransmission(ray*end,key,2.3));
  }
  // Diffuse forward scatter receives the broad sky behind the banks, even under an opaque deck.
  vec3 skyFill=skyRadianceAt(skyProbeUV(normalize(vec3(ray.x,.32+.32*max(ray.y,0.),ray.z))),3.6);
  vec3 skyRim=min(skyFill*1.15,uLit*1.90);
  float pinePhase=uPineMist.z>.001 ? pow(max(dot(ray,uSunDir),0.),12.) : 0.;
  // Integrate front to back through stretched shallow streamers and higher, billowing banks.
  // Distances are denser at the eye. Tiny details lose contrast over long integration steps.
  vec3 waveOrigin=vec3(uSwell0.z*dot(uSwell0.xy,uEye.xz),uSwell1.z*dot(uSwell1.xy,uEye.xz),
                       uSwell2.z*dot(uSwell2.xy,uEye.xz))+uPhase;
  vec3 waveRate=vec3(uSwell0.z*dot(uSwell0.xy,ray.xz),uSwell1.z*dot(uSwell1.xy,ray.xz),
                     uSwell2.z*dot(uSwell2.xy,ray.xz));
  float trans=1.,previous=begin;
  vec3 light=vec3(0);
  // The sample lattice stays fixed when a ray grazes a wave or leaves the layer.
  // Rescaling all samples to the hit distance would imprint bands across the horizon.
  float innerReef=1.-smoothstep(735.,846.,length(uEye.xz-uFogBank.xy));
  float reefWeather=uFogBank.z*(1.-smoothstep(900.,1320.,length(uEye.xz-uFogBank.xy)));
  float blownSpray=smoothstep(.08,.56,uMist.x)*(1.-uCoastalFog.y)*(1.-reefWeather);
  float settledFog=uMist.y*(1.-uMist.z)*(1.-smoothstep(.05,.52,uMist.x))*(1.-reefWeather);
  vec3 windPhase=vec3(uSwell0.z*dot(uSwell0.xy,uWind),uSwell1.z*dot(uSwell1.xy,uWind),
                      uSwell2.z*dot(uSwell2.xy,uWind));
  for(int i=0;i<28;i++){
    // Keep the first 16 stations, including the foreground spray. The broad
    // offshore banks can be integrated over pairs of the original intervals.
    float station=float(i<16?i+1:16+2*(i-15)), q=station/40.;
    float next=min(end,760.*q*(.060+.94*q));
    if(next<=previous)continue;
    float ds=next-previous, t=previous+.5*ds; previous=next;
    float footprint=min(ds,1.14+.893*(station-.5));
    vec3 local=uEye+ray*t;
    vec2 world=local.xz+uWorldOrigin;
    vec3 swellPhase=waveOrigin+waveRate*t;
    float swell=dot(sin(swellPhase),vec3(uSwell0.w,uSwell1.w,uSwell2.w));
    float z=local.y-swell*.85;
    vec2 drift=world-uTravel*3.;
    // Upwind edges curl over: higher droplets shear away faster than the base of each bank.
    vec3 mass=vec3(drift.x/96.,drift.y/128.,z/27.);
    vec3 bend=texture(uNoise,mass*.125+.23).gab-.5;
    mass+=bend*1.6;
    mass.xy-=uWind*z*.0068;
    float coarse=noise3(mass), roll=noise3(mass*2.+bend*.72+5.);
    float billow=.67*coarse+.33*roll;
    // Intermittent banks rise from the lee of groups of waves. The broken underside
    // and the eroded upper edge leave sight lines between the banks at water level.
    float ridge=.65*billow+.35*noise3(mass*.5+bend+8.7);
    float bankTop=3.+(25.+32.*uMist.y)*smoothstep(.38,.69,ridge);
    vec3 curlP=vec3(drift.x/32.,drift.y/48.,z/9.)+bend*2.;
    float curl=noise3(curlP)*.66+noise3(curlP*2.+5.4)*.34;
    float heightBand=1.-smoothstep(bankTop*.56,bankTop,z+(curl-.50)*13.);
    float cloud=smoothstep(.415,.63,ridge+(curl-.50)*.21)*heightBand;
    vec2 strip=world-uTravel*5.-uWind*max(z,0.)*1.6;
    vec3 loom=vec3((strip.x-.25*strip.y)/16.,(strip.y+.25*strip.x)/32.,z/3.3)+bend*2.;
    float folded=.49, vapour=0., edge=0.;
    if(z<30. && footprint<34.){
      folded=mix(.49,noise3(loom)*.62+noise3(loom*2.+bend*1.8)*.38,1.-smoothstep(10.,34.,footprint));
      if(z<21. && footprint<33.){
        vec3 swirl=texture(uNoise,loom*.125+.71).gab;
        vec3 detail=loom*1.75+(swirl-.5)*3.7;
        float strand=.63*noise3(detail)+.25*noise3(detail*2.+swirl*1.5)+.12*noise3(detail*4.);
        float lift=.6+2.8*(1.+sin(swellPhase.x+.55*sin(swellPhase.y)))+2.7*swirl.y;
        float shell=abs(z-lift)/(2.+5.*swirl.z), shape=strand-.21*shell;
        vapour=smoothstep(.39,.64,shape)*smoothstep(.40,.69,folded+.09*swirl.x)*(1.-smoothstep(10.,30.,footprint));
        edge=(1.-smoothstep(.42,.66,shape))*(.48+.52*swirl.z);
      }
    }
    float wispTop=1.1+uSea*.26+5.2*smoothstep(.38,.72,folded);
    float ribbons=smoothstep(.42,.71,folded)*(1.-smoothstep(wispTop*.33,wispTop,z));
    // A second, detached bank blows across the gaps between whitecaps. Eroded
    // cellular lobes give it a torn underside and a shaded windward face.
    vec2 blown=strip+uWind*(curl-.5)*10.;
    vec3 cellUV=vec3((blown.x-.25*blown.y)/128.,(blown.y+.25*blown.x)/192.,z/50.)+bend*.12;
    vec4 cells=texture(uNoise,cellUV);
    float lift=1.+13.*cells.a+6.*(curl-.42);
    float shape=cells.b*.71+cells.g*.29+.23*(cells.r-.5)+.18*(folded-.50)-abs(z-lift)/31.;
    float scud=smoothstep(.46,.68,shape)*smoothstep(1.,4.,z)*(1.-smoothstep(16.,30.,z));
    float fetch=smoothstep(16.,115.,t);
    float density=(uMist.x*.0027+uMist.y*.0022)*ribbons+
      (uMist.x*.045+uMist.y*.035)*vapour*smoothstep(5.,27.,t);
    // The offshore sky already contributes its own bank. Fade distant volume
    // independently of airborne water along the nearest crests.
    density*=1.-.54*uCoastalFog.x*smoothstep(46.,165.,t);
    density+=(1.-.81*uCoastalFog.x)*fetch*((uMist.x*.0028+uMist.y*.0068)*cloud+uMist.y*.00022*heightBand+(uMist.x*.013+uMist.y*.028)*scud);
    if(blownSpray>.001){
      // Under a gale the low cloud is separated into streamers. Wind lifts
      // spray from an upstream crest; droplets settle after crossing its lee.
      vec4 gustCell=texture(uNoise,vec3((drift-uWind*z*.9)/vec2(512.,384.),.38+z/112.));
      float pocket=smoothstep(.37,.68,.63*gustCell.g+.37*gustCell.b+.20*(curl-.5));
      float loft=max(local.y,0.);
      float run=3.+2.5*loft+8.*curl;
      float source=dot(sin(swellPhase-run*windPhase),vec3(uSwell0.w,uSwell1.w,uSwell2.w));
      float crestLift=smoothstep(-.04,.34,source/max(.5,uSea));
      float plumeHeight=source+.7+run*(.09+.19*gustCell.a);
      float plume=exp(-abs(local.y-plumeHeight)/(.85+2.4*gustCell.g));
      float fibres=smoothstep(.31,.69,.48*folded+.32*curl+.20*cells.b);
      density=mix(density,density*(.027+.29*pocket*pocket*pocket)*smoothstep(5.,32.,t)
        +.020*pocket*crestLift*plume*fibres*smoothstep(9.,36.,t),blownSpray);
    }
    // In still coastal fog the air between the camera and rig stays clear;
    // the distant tower remains visible through gaps in the moving bank.
    density*=mix(1.,mix(.085,.48,smoothstep(18.,115.,t)),uCoastalFog.y)*smoothstep(-4.,1.,z+uSea*.42);
    if(settledFog>.001){
      // Cool air pools in shallow patches above the sea. Dense banks thicken
      // upward while smaller patches still leave gaps at the waterline.
      float top=(2.2+9.*uMist.y)*(.45+1.25*ridge);
      float inversion=1.-smoothstep(top*.35,top+1.5,z+1.9*(curl-.5));
      float patchCover=smoothstep(.31,.63,billow+.17*(curl-.5));
      float shelf=settledFog*inversion*patchCover*fetch*(1.-uPineMist.z);
      density+=.0024*shelf*smoothstep(-2.,1.,z);
    }
    vec2 coast=local.xz-uFogBank.xy;
    // In the lee of the inner reef only breaking crests contribute foreground
    // spray. A uniform dense layer at eye height would hide the veiled anatomy.
    float foreground=smoothstep(25.,135.,t);
    float spume=smoothstep(.30,.77,vapour)*(1.-smoothstep(1.4,5.8,z));
    float bank=uFogBank.z*(1.-smoothstep(620.,1100.,length(coast)))
        *mix(foreground,1.-.48*(1.-foreground)*spume,innerReef);
    float seam=0., wisp=0., coastLight=0., innerGlint=0.;
    if(bank>.001){
      // Oblique advected sheets rise in the lee of this bank. Restrict their
      // fetch in 3D so a horizontal horizon ray cannot accumulate an unbroken wall.
      float crosswind=dot(coast,vec2(.727,-.687));
      float downwind=dot(coast,vec2(.687,.727));
      float curlHeight=14.*(curl-.48)+8.*sin(crosswind*.017+downwind*.013);
      float alt=z-(22.+.22*crosswind-.073*downwind+curlHeight);
      float flank=exp(-((downwind-110.)/167.)*((downwind-110.)/167.));
      float shelf=exp(-(alt/(12.+12.*roll))*(alt/(12.+12.*roll)))*flank;
      float second=exp(-((alt-33.-12.*curl)/15.)*((alt-33.-12.*curl)/15.)-((downwind+53.)/96.)*((downwind+53.)/96.));
      vec3 scoured=vec3(crosswind*.051,alt*.119,downwind*.059)+bend*.9;
      float fibre=noise3(scoured+vec3(curl*2.1,roll*1.42,0.));
      // Elongated vortices stay coherent through several depth samples but
      // break across the wind; the exposed lip is brighter than its hollow.
      vec3 tuft=vec3((crosswind+.11*downwind)/11.8,
                     (z-.32*crosswind+.055*downwind)/4.85,downwind/61.);
      float helix=noise3(tuft+vec3(.71*roll,1.8*curl,.33*fibre));
      float splinter=noise3(tuft*1.89+vec3(helix,-1.16*roll,fibre));
      float lint=.63*helix+.37*splinter;
      float shred=.33*curl+.40*fibre+.27*lint;
      seam=shelf*smoothstep(.32,.69,shred);
      wisp=second*smoothstep(.43,.73,.65*shred+.35*ridge);
      float crestAir=.00082*ribbons+.0018*scud+.0042*vapour;
      // Breaking water along the reef feeds a shallow third roll in front
      // of the land. Its gaps retain the visible waterline and the sail.
      float brine=exp(-((downwind-312.)/94.)*((downwind-312.)/94.)-((z-6.-6.*curl)/11.)*((z-6.-6.*curl)/11.));
      brine*=smoothstep(.26,.61,.51*ridge+.49*fibre);
      float apron=exp(-((downwind-282.)/122.)*((downwind-282.)/122.))*smoothstep(.36,.66,lint)
                 *smoothstep(-3.,3.5,z)*(1.-smoothstep(14.,74.,z));
      float lifted=fetch*(.017*seam+.021*wisp+.022*brine+.013*apron);
      // On the inner approach, a passing gap exposes the shaded hollow
      // behind each windward roll. Spray curls over its sun-facing lip.
      if(innerReef>.001){
        vec3 lipUVW=vec3(crosswind/43.,(z-.34*crosswind+.035*downwind)/14.,downwind/79.)
                    +vec3(-uTravel.x*.033,1.33*curl,uTravel.y*.020);
        float sprayRoll=noise3(lipUVW+bend*1.9);
        float fillet=noise3(lipUVW*2.83+vec3(2.1*sprayRoll,lint,-fibre));
        float breaking=smoothstep(.36,.80,noise3(lipUVW*6.8+vec3(1.4*fillet,1.9*fibre,lint)));
        float airPocket=smoothstep(.34,.73,.56*sprayRoll+.29*lint+.15*fillet);
        float surf=smoothstep(2.,13.,z)*smoothstep(43.,145.,t);
        lifted*=mix(1.,.10+1.57*airPocket,innerReef*surf);
        innerGlint=innerReef*surf*((airPocket-.51)*(.53+.53*fillet+.37*breaking)
                    -.29*(1.-smoothstep(12.,52.,z))*(1.-.84*exp(-pow(abs((crosswind+120.)/62.),2.))));
      }
      float seaAir=(crestAir+lifted)*smoothstep(-4.,1.,z+uSea*.42);
      density=mix(density,seaAir,bank);
      float exposed=smoothstep(.35,.71,lint+.13*fibre-.09*ridge);
      coastLight=.07+.18*curl+.12*fibre+.28*exposed
         +.49*smoothstep(.32,.70,fibre)*shelf+.17*brine+.20*apron*exposed;
    }
    float clearWaterline=uFogBank.w*(1.-smoothstep(950.,1520.,length(coast)));
    density*=mix(1.,mix(.21,.84,smoothstep(8.,52.,z)),clearWaterline);
    float pineAir=uPineMist.z*(1.-smoothstep(105.,225.,length(local.xz-uPineMist.xy)));
    if(pineAir>.001){
      float shelf=exp(-abs(z-(7.+7.*curl))*.090);
      density+=pineAir*.0031*shelf*(.38+1.2*cloud)*fetch;
    }
    float breakingShelf=0.;
    if(uTabletSpray.z>.001 && z<11.){
      vec2 reef=local.xz-uTabletSpray.xy;
      // Two exposed ledges shed salt mist into the lee. Their plumes lose
      // density independently as the swell passes the foot of the carving.
      vec2 plume=reef-uWind*max(0.,z)*1.32;
      vec2 right=(plume-vec2(18.,21.))/vec2(22.,16.);
      vec2 left=(plume-vec2(-17.,25.))/vec2(19.,13.);
      float source=max(exp(-dot(right,right)),.77*exp(-dot(left,left)));
      float kick=.45+.55*smoothstep(-.45,.48,swell/max(.25,uSea*.5));
      float height=1.55+4.9*curl*kick+1.8*folded;
      breakingShelf=uTabletSpray.z*source*(1.-smoothstep(.7,height,max(z,0.)))
                    *smoothstep(.23,.76,.66*folded+.34*curl)*(.42+.58*kick);
      density+=.094*breakingShelf;
    }
    float attenuation=exp(-density*ds);
    float rim=clamp(.56-.74*cloud+.38*curl+.30*heightBand*roll+backlight*.42,0.,1.);
    vec3 radiance=mix(uShade,uLit,rim);
    radiance=mix(radiance,uLit*(1.+edge*.60),smoothstep(.045,.46,vapour)*.84);
    if(scud>.01){
      vec4 upwind=texture(uNoise,cellUV+vec3(scatterDir.x/128.,scatterDir.z/192.,max(.35,scatterDir.y)/50.)*6.);
      float exposed=clamp(.56+(cells.b-upwind.b)*1.6+.40*(curl-.45)+backlight*.25,0.,1.);
      radiance=mix(radiance,mix(uShade*.85,uLit*1.23,exposed),smoothstep(.02,.65,scud));
    }
    float lane=(t-begin)/max(1.,end-begin);
    float opening=mix(mix(cloudLight.x,cloudLight.y,min(2.*lane,1.)),cloudLight.z,max(2.*lane-1.,0.));
    float skySide=clamp(.23+.44*edge+.25*backlight-.18*cloud,0.,.86);
    radiance=mix(radiance*(.73+.27*opening),skyRim,skySide*(.44+.42*opening));
    if(uCoastalFog.y>.001){
      // The underside of a bank sees less open sky than its eroded upper lip.
      // Forward-scattered light returns through the thinner folds.
      float skin=(1.-smoothstep(.06,.80,cloud))*(.57+.43*edge);
      vec3 marine=radiance*(.69+.20*skin+.11*opening)
          +skyRim*skin*(.13+.61*backlight)*(.67+.33*opening);
      radiance=mix(radiance,marine,uCoastalFog.y);
    }
    // A dense fold shields its interior. Only its exposed lip sees the full
    // disk through the patch of sky visible from this part of the ray.
    float exposed=(1.-.78*cloud)*(.42+.58*curl);
    radiance+=beam*opening*exposed;
    if(bank>.001){
      vec3 shade=uShade*vec3(.49,.51,.49);
      vec3 gleam=uLit*vec3(.65,.66,.63);
      gleam*=1.+.54*max(0.,innerGlint);
      radiance=mix(radiance,mix(shade,gleam,clamp(coastLight+.12*wisp+innerGlint,0.,1.)),bank);
    }
    if(pineAir>.001){
      // The projected heights give the highest terrain and crown along this solar ray.
      vec2 skyline=texture(uPineShadow,(local.xz-uPineMist.xy)/${PINE_SHADOW_WIDTH}.+.5).rg*63.75;
      vec2 block=smoothstep(vec2(local.y-1.1),vec2(local.y+1.1),skyline)*smoothstep(vec2(0.),vec2(.7),skyline);
      float sun=1.-max(block.r,.74*block.g);
      vec3 shade=uShade*vec3(.72,.85,1.)*(.72+.32*curl);
      vec3 illuminated=shade+uSunCol*vec3(1.24,.84,.58)*(.24*pinePhase+sun*(.13+3.0*pinePhase))*(.63+.59*curl);
      radiance=mix(radiance,illuminated,pineAir);
    }
    radiance=mix(radiance,uLit*vec3(.94,1.02,1.04)*(1.04+.36*curl),min(1.,breakingShelf*2.1));
    if(uStrike.w>.001)radiance+=.7*lightningSource(local,.0);
    light+=trans*(1.-attenuation)*radiance;
    trans*=attenuation;
    if(trans<.025 || next>=end)break;
  }
  // Premultiplied sources share the path. Split rain optical depth around
  // the shallow mixed layer, retaining the exact product of both transmissions.
  float halfRain=sqrt(max(0.,1.-rain.a));
  vec3 rainHalf=rain.rgb/(1.+halfRain);
  o=vec4(rainHalf*(1.+halfRain*trans)+halfRain*light,1.-(1.-rain.a)*trans);
}`;
const FS_MIST_UP = PREC + MIST_DEPTH + `
uniform sampler2D uMistImage;
in vec2 vUv;out vec4 o;
void main(){
  vec2 size=vec2(textureSize(uMistImage,0)), xy=vUv*size-.5, base=floor(xy);
  vec2 sub=fract(xy);
  float z=min(1300.,forwardDepth(vUv)), total=0.;
  vec4 sum=vec4(0.),nearest=vec4(0.);float difference=1.e8, closestDepth=0.;
  for(int i=0;i<4;i++){
    vec2 d=vec2(i&1,i>>1), uv=(base+d+.5)/size;
    float zs=min(1300.,forwardDepth(uv));
    float gap=abs(zs-z), w=exp2(-gap/max(.45,.055*min(z,zs)));
    vec2 fracWeight=mix(1.-sub,sub,d);w*=fracWeight.x*fracWeight.y;
    vec4 mist=texture(uMistImage,uv);
    sum+=w*mist;total+=w;
    if(gap<difference){nearest=mist;closestDepth=zs;difference=gap;}
  }
  if(total>.004){o=sum/total;return;}
  // Subpixel rigging can miss all four low-resolution rays. Correct the optical thickness.
  float path=min(z/max(closestDepth,.1),2.);
  if(z<closestDepth) path*=smoothstep(2.,22.,z);
  float amount=1.-pow(max(1.-nearest.a,.001),path);
  o=vec4(nearest.rgb*amount/max(.0001,nearest.a),amount);
}`;
// Integrate the display footprint before storing a fixation. A direct scaled blit
// would undersample spray and wires and leave a dotted outline across the mist.
const FS_RETINA = PREC + COLOR_STORAGE + `in vec2 vUv; uniform sampler2D uScene; out vec4 o;
void main(){
  vec3 mean=vec3(0.);
  for(int j=0;j<4;j++) for(int i=0;i<4;i++){
    vec2 offset=(vec2(i,j)-1.5)/vec2(768.,512.);
    mean+=texture(uScene,vUv+offset).rgb;
  }
  float luminance=dot(mean,vec3(.2126,.7152,.0722))/16.;
  ${HAS_FLOAT ? '' : 'luminance*=storageScale.y;'}
  o=vec4(clamp(.75+log2(.003+luminance)/12.,0.,1.),0.,0.,1.);
}`;
const FS_COMP = PREC + COLOR_STORAGE + MIST_DEPTH + CLOUD_LIGHT + NEAR_RAIN_PATH + `in vec2 vUv;
uniform sampler2D uScene,uBloom,uRainColumn; uniform float uExpo,uBloomK,uSat,uAir,uRainColumnActive;
uniform sampler2D uRetina;
uniform float uWatch; // mutual gaze, after visibility and hold time
uniform vec4 uGaze; // pressure, slow contraction, optical motion, afterimage
uniform vec2 uFixation;
uniform vec4 uRetinalField; // centre and radii of the last sustained sighting, in display UV
uniform vec3 uLift,uGain,uSunDir,uShaftLight,uForward;
uniform mat4 uInvRotationVP; out vec4 o;
// Continue the fitted film curve above scene white with the same value and
// slope. Hot daylight, moon glints and lanterns retain separate intensities.
vec3 filmResponse(vec3 x){
  x=max(x,vec3(0.));
  vec3 base=min(x,vec3(1.));
  vec3 toe=(base*(2.51*base+.03))/(base*(2.43*base+.59)+.14);
  vec3 above=max(x-1.,vec3(0.));
  return toe+.196203*above/(.9248+above);
}
float h12(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
void main(){
  float dither=h12(gl_FragCoord.xy);
  vec2 uv=vUv;
  float rim=0., strain=0.;
  if(uGaze.x>0.){
    vec2 d=vUv-uFixation;
    rim=smoothstep(.08,.70,length(d*vec2(1.22,.95)));
    strain=uGaze.x*rim;
    // The viewed detail stays registered. The horizon bows on either side of it.
    float pull=strain*uGaze.z;
    uv.x-=d.x*pull*(.012+.023*uGaze.y);
    uv.y+=pull*(.039*d.x*d.x*(1.+uGaze.y)-.015*d.y);
  }
  vec3 c=texture(uScene,uv).rgb;
  if(uGaze.z>0. && strain>.001){
    vec2 slip=(uv-uFixation)*(.007+.013*uGaze.y)*strain*uGaze.z;
    vec3 echo=texture(uScene,uv-slip).rgb;
    c=mix(c,echo,vec3(.33,.18,.41)*strain*uGaze.z);
  }
  vec3 b=texture(uBloom,uv).rgb;
  c+=b*uBloomK;
  ${HAS_FLOAT ? '' : 'c*=storageScale.y;'}
  if(uRainColumnActive>.5){
    // A clear boat can enter a wide shower without awakening the sea mist.
    // Depth clips its local column per pixel, including wires and sail edges.
    vec4 rain=texture(uRainColumn,uv);
    if(rain.a>.00001){
      vec4 h=uInvRotationVP*vec4(uv*2.-1.,1.,1.);
      vec3 ray=normalize(h.xyz/h.w);
      float range=forwardDepth(uv)/max(.18,dot(ray,uForward));
      float portion=nearRainLength(min(range,${NEAR_RAIN_LIMIT}.))/nearRainLength(${NEAR_RAIN_LIMIT}.);
      float opacity=1.-pow(max(1.-rain.a,.00001),portion);
      c=mix(c,rain.rgb${HAS_FLOAT?'':'*storageScale.y'}/rain.a,opacity);
    }
  }
  if(uAir>0.){
    vec4 clip=uInvRotationVP*vec4(uv*2.-1.,1.,1.);
    vec3 ray=normalize(clip.xyz/clip.w);
    float mu=dot(ray,uSunDir);
    if(mu>.25){
      float reach=forwardDepth(uv)/max(.17,dot(ray,uForward));
      reach=min(reach,min(6500.,uCloudBase/max(.04,ray.y)));
      // Integrate sunlit aerosol in front of the actual water, sail or island.
      // Equal optical intervals concentrate the samples near the viewer on long rays.
      float scattered=1.-exp(-uAir*reach), sunlit=0.;
      for(int i=0;i<6;i++){
        float tau=(float(i)+.5)*(scattered/6.);
        float t=-log(max(.002,1.-tau))/uAir;
        sunlit+=deckTransmission(ray*t,uSunDir,2.1);
      }
      float phase=smoothstep(.25,.90,mu)*(.20+.80*pow(max(0.,mu),7.));
      c+=uShaftLight*(scattered*sunlit/6.)*phase;
    }
  }
  vec2 film=vUv-.5;
  c*=uExpo/(1.+.52*dot(film,film));
  float peak=max(max(c.r,c.g),c.b);
  vec3 mapped=filmResponse(c);
  // Restore a little of the incident hue through the highlight shoulder.
  vec3 chroma=c*(max(max(mapped.r,mapped.g),mapped.b)/max(peak,.00001));
  c=mix(mapped,chroma,.18*smoothstep(.55,3.0,peak));
  float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uSat);
  c=pow(max(c,vec3(0.)),vec3(1./2.2));
  c=c*uGain+uLift*(1.-c);
  if(uGaze.x>0.){
    float luma=dot(c,vec3(.2126,.7152,.0722));
    // Cold peripheral vision closes first. Leave the dim folds at fixation legible.
    c=mix(c,vec3(luma),uGaze.x*(.25+.53*rim));
    c*=1.-uGaze.x*vec3(.095,.027,.042)-strain*(.32+.18*uGaze.y);
    // Once it meets the eye, the light drains out of the surroundings.
    // This optical response stays gentle even with reduced motion enabled.
    float tunnel=smoothstep(.075,.63,length((vUv-uFixation)*vec2(1.14,.92)));
    c*=1.-uWatch*tunnel*(.15+.085*uGaze.y);
    if(uGaze.w>.001){
      vec2 p=(vUv-uRetinalField.xy)/uRetinalField.zw;
      float field=1.-smoothstep(.38,1.,dot(p,p));
      if(field>0.){
        // Opponent afterimage: local contrast from the last fixation, in eye space.
        // Broad illumination cancels, so it leaves no rectangular piece of the scene.
        float radius=min(uRetinalField.z*192.,uRetinalField.w*128.);
        float here=textureLod(uRetina,vUv,.75).r;
        float surround=textureLod(uRetina,vUv,clamp(log2(.42*radius),2.,4.1)).r;
        float signal=12.*(surround-here);
        float print=signal/(1.+abs(signal));
        // A dim scene can briefly lighten, but its dark surround cannot black out.
        c+=vec3(.102,.139,.116)*print*uGaze.w*field*(print<0.?min(.48,1.8*luma):1.);
      }
    }
  }
  // Break up 8-bit gradient bands without introducing motion in a still sky.
  c+=(dither-.5)/255.;
  o=vec4(c,1.);
}`;

/* ---------- glow sprite (lighthouse beacons) ---------- */
const VS_GLOW = PREC + `uniform mat4 uVP; uniform vec3 uP,uEye,uBeam; uniform float uSize,uFocal;
out float vScatter;
void main(){
  vec3 p=uP; float width=0.; vScatter=-1.;
  if(dot(uBeam,uBeam)>1.){
    // Integrate scattering along the actual rotating Fresnel beam. Samples
    // spread with the cone so the overlap stays smooth near and far.
    float a=float(gl_VertexID)/48., b=a+1./48., t=.5*(a*a+b*b);
    p+=uBeam*t;
    float extent=length(uBeam), radius=1.4+.052*extent*t;
    float facing=dot(uBeam/extent,normalize(uEye-p));
    float phase=.28+.9*pow(max(facing,0.),3.);
    vScatter=phase*extent*(b*b-a*a)/radius/(1.+extent*t*.026)*(1.-smoothstep(.64,1.,t));
    width=2.*radius;
  }
  vec2 r=p.xz-uEye.xz; p.y-=dot(r,r)*7.848e-8;
  gl_Position=uVP*vec4(p,1.);
  gl_PointSize=width>0.?clamp(width*uFocal/max(gl_Position.w,.1),1.,160.):uSize;
  if(width>0.) vScatter*=smoothstep(2.,12.,gl_Position.w);
}`;
const FS_GLOW = PREC + `uniform vec3 uCol; uniform float uHaze; in float vScatter; out vec4 o;
void main(){
  vec2 q=gl_PointCoord*2.-1.; float r2=dot(q,q), rim=max(1.-r2,0.);
  float lens=exp(-48.*r2)+.13*exp(-7.*r2);
  float air=uHaze*.12*exp(-2.8*r2)*rim;
  float weight=vScatter<0. ? lens+air : vScatter*exp(-2.8*r2);
  o=vec4(uCol*weight*rim,1.);
}`;
