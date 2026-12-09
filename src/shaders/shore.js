import { BOAT_SHADOW, GLSL_ANGWRAP, GLSL_COMMON, PREC } from './sky.js';
import { COASTAL_STONE, GLSL_COAST_LIGHT, GLSL_ISLAND_RELIEF, SURFACE_LIGHT } from './vessels.js';

/* ---------- islands ---------- */
const GLSL_ISL = `
uniform vec4 uIsl;   // cx, cz, R, H
uniform vec4 uIslA2, uIslP, uIslS; // shape amps, shape phases, seeds
uniform float uIslType, uLimestone, uPineCoast;
uniform vec3 uBedrock;
float islShape(float th){ return 1.+uIslA2.x*sin(2.*th+uIslP.x)+uIslA2.y*sin(3.*th+uIslP.y)+uIslA2.z*sin(5.*th+uIslP.z)+uIslA2.w*sin(7.*th+uIslP.w); }
float islHeight(vec2 lp){
  float R=uIsl.z, H=uIsl.w;
  float r=length(lp), th=atan(lp.y,lp.x);
  float dn=r/(R*islShape(th));
  if(dn>=1.) return -(dn-1.)*R*.18-.3;
  float e=1.-dn; vec2 p=lp/R;
  float rid=abs(sin(p.x*5.3+p.y*2.1+uIslS.x))*.5+abs(sin(-p.x*3.1+p.y*6.7+uIslS.y))*.3+abs(sin(p.x*11.+p.y*-9.+uIslS.z))*.2;
  float f;
  if(uIslType<.5){
    vec2 c=vec2(.25*sin(uIslS.x),.25*cos(uIslS.y));
    f=pow(e,1.25)*(.5+.5*rid)*.75+.45*exp(-dot(p-c,p-c)/.07)*smoothstep(0.,.35,e)*(.75+.25*rid);
  } else if(uIslType<1.5){
    float gullies=.5+.5*sin(th*5.+uIslS.y);
    float terrace=.16*smoothstep(0.,.09,e)+.84*smoothstep(.06+.14*gullies,.28+.32*gullies,e);
    f=terrace*(.5+.5*e)*(.64+.36*rid)*(1.+.48*(p.x*cos(uIslS.w)+p.y*sin(uIslS.w)));
  } else {
    // Volcanic stacks use their surveyed vertex heights.
    f=smoothstep(0.,.5,e)*(.85+.15*rid);
  }
  float h=f*H-.3;
  if(uPineCoast>.5){
    float joint=.18*lp.x+.29*lp.y+.89*sin(.09*lp.x);
    float shoulder=sin(joint);
    float exposed=smoothstep(-.40,.46,sin(.071*lp.x-.096*lp.y+.55*sin(.15*lp.y)));
    float strength=smoothstep(.015,.11,e)*(.18+exposed);
    float survey=h+strength*(.45*shoulder+1.12*smoothstep(.46,.85,shoulder));
    // Thin sheets of granite end at cross-joints instead of piling up in
    // regular domes. The intertidal toes retain their surveyed elevation.
    float sheet=.61*shoulder+.39*sin(.46*joint-.9+.88*sin(.12*lp.y));
    float ledge=strength*(.21*sheet+.49*smoothstep(.38,.63,sheet));
    h=mix(survey,max(.06,h+ledge),smoothstep(.06,.66,survey));
  }
  if(uLimestone>.5){
    // The surf has worn a shallow tidal cut through the two abutments.
    float ribs=sin(.158*lp.x+.091*lp.y+1.38*sin(.073*lp.y));
    float worn=e+.036*ribs+.017*sin(lp.x*.33+lp.y*.17)+.012*sin(lp.y*.26);
    h=H*(.41*smoothstep(.004,.075,worn)+.31*smoothstep(.107,.173,worn)+.28*smoothstep(.20,.38,worn))*(.8+.2*rid)-.30;
    h+=smoothstep(.045,.17,e)*(.42*ribs+.19*sin(lp.x*.49-lp.y*.23));
    float along=dot(lp,vec2(.470626,.882333));
    float across=dot(lp,vec2(.882333,-.470626))+1.55*sin(along*.064);
    h=mix(min(h,-.64+.06*sin(along*.10)),h,smoothstep(8.,20.,abs(across)));
  }
  return h;
}
`;
const VS_ISL = PREC + GLSL_ISL + GLSL_ISLAND_RELIEF + `
invariant gl_Position;
layout(location=0) in vec2 aPos; // rho, theta
layout(location=1) in vec4 aSurvey; // normal and elevation of a charted rock face
layout(location=2) in vec2 aIceParentPos;
layout(location=3) in vec4 aIceParentSurvey;
uniform float uIceParentMix;
uniform mat4 uVP; uniform vec2 uCamXZ;
// One instance per surveyed patch. Southwest corner, width and cell width in island metres.
layout(location=4) in vec4 aReliefPatch;
// x: cell width times focal pixels; y/z: cell-pixel range of the geomorph; w: 0 on the coarsest lattice.
layout(location=5) in vec4 aReliefMorph;
uniform float uReliefHalf; // lattice half extent
uniform float uSurveyArrival;
out vec3 vW, vN; out vec2 vLP; out float vH;
vec4 surveyedVertex(vec2 lp,float delta){
  float dx=islandReliefHeight(lp-vec2(delta,0.))-islandReliefHeight(lp+vec2(delta,0.));
  float dz=islandReliefHeight(lp-vec2(0.,delta))-islandReliefHeight(lp+vec2(0.,delta));
  return vec4(normalize(vec3(dx,2.*delta,dz)),islandReliefHeight(lp));
}
void main(){
  float R=uIsl.z; float th=aPos.y;
  vec2 lp; float h=aSurvey.w, parentDrop=0.;
  if(uReliefSurvey.x>0.){
    lp=aReliefPatch.xy+aReliefPatch.z*aPos;
    vec4 vertex=surveyedVertex(lp,uReliefSurvey.y);
    // Fine patches beside coarser ones blend by each vertex's own distance.
    // Shared edges lie beyond the fine patch's selection range, so they
    // land exactly on the parent lattice and the seam stays closed.
    float cellPixels=aReliefMorph.x/max(length(uIsl.xy+lp-uCamXZ),1.);
    float morph=aReliefMorph.w*(1.-smoothstep(aReliefMorph.y,aReliefMorph.z,cellPixels));
    if(morph>0.){
      // A new edge vertex starts on its parent edge. A new cell centre
      // starts on the parent's diagonal, including its interpolated normal.
      vec2 node=round((lp+uReliefHalf)/aReliefPatch.w);
      vec2 offset=mod(node,2.);
      if(offset.x+offset.y>0.){
        vec2 parent=floor(node*.5);
        if(offset.x*offset.y>.5 && mod(parent.x+parent.y,2.)>.5)offset.y=-offset.y;
        offset*=aReliefPatch.w;
        parentDrop=dot(offset,offset)*morph;
        vec4 a=surveyedVertex(lp-offset,uReliefSurvey.y);
        vec4 b=surveyedVertex(lp+offset,uReliefSurvey.y);
        vertex=mix(vertex,.5*(a+b),morph);
      }
    }
    vN=vertex.xyz; h=vertex.w;
    if(uSurveyArrival<1.){
      float initial=islHeight(lp), delta=max(R*.004,.6);
      vec3 initialN=normalize(vec3(initial-islHeight(lp+vec2(delta,0.)),delta,initial-islHeight(lp+vec2(0.,delta))));
      h=mix(initial,h,uSurveyArrival);
      vN=mix(initialN,vN,uSurveyArrival);
    }
  }else{
    lp=aPos.x*R*islShape(th)*vec2(cos(th),sin(th));
    if(uIceParentMix>0.){
      float pa=aIceParentPos.y;
      vec2 parent=aIceParentPos.x*R*islShape(pa)*vec2(cos(pa),sin(pa));
      lp=mix(lp,parent,uIceParentMix);
      h=mix(h,aIceParentSurvey.w,uIceParentMix);
      vN=mix(aSurvey.xyz,aIceParentSurvey.xyz,uIceParentMix);
    }else if(dot(aSurvey.xyz,aSurvey.xyz)>.5) vN=aSurvey.xyz;
    else {
      h=islHeight(lp); float e=max(R*.004,.6);
      float hx=islHeight(lp+vec2(e,0.)), hz=islHeight(lp+vec2(0.,e));
      vN=normalize(vec3(-(hx-h)/e,1.,-(hz-h)/e));
    }
  }
  vec3 w=vec3(uIsl.x+lp.x,h,uIsl.y+lp.y);
  vW=w; vLP=lp; vH=h;
  vec2 rel=w.xz-uCamXZ; w.y-=(dot(rel,rel)+parentDrop)*7.848e-8;
  gl_Position=uVP*vec4(w,1.);
}`;
const ISLAND_BED_CLIP = `
in float vH; uniform float uReflectionPass;
void clipIslandBed(){if(vH<(uReflectionPass>.5?0.:-2.5))discard;}
`;
const FS_ISL_DEPTH = PREC + ISLAND_BED_CLIP + `
out vec4 o;
void main(){clipIslandBed();o=vec4(0.);}
`;
// Edge-on terrain and distant water project to slivers, so a multisampled pixel
// is covered by several triangles and would run a whole surface shader once for
// each of them. Land and sea are shaded once per pixel into a single-sample
// image whose alpha is the distance to the eye, positive on land and negative
// on water. Each multisampled fragment then takes the shaded pixel on its own
// surface: its own pixel, or the neighbour nearest in distance where a ridge,
// a nearer crest, the sky or the other surface owns the pixel centre.
const SHADED_IMAGE = `
uniform vec3 uCamPos; uniform sampler2D uShaded;
void nearestShaded(ivec2 p,float range,float side,inout vec4 best,inout float error){
  vec4 shaded=texelFetch(uShaded,p,0);
  float e=side*shaded.a>0. ? abs(log2(abs(shaded.a))-range) : 1e9;
  if(e<error){error=e;best=shaded;}
}
// side is 1 on land and -1 on water. False where a spur or crest thinner than
// a pixel reaches none of its neighbours' centres.
bool shadedSurface(vec3 world,float side,out vec3 colour){
  float range=log2(length(uCamPos-world));
  ivec2 p=ivec2(gl_FragCoord.xy), last=textureSize(uShaded,0)-1;
  vec4 best=vec4(0.); float error=1e8;
  nearestShaded(p,range,side,best,error);
  // A matching centre is this fragment's own triangle or its smooth neighbour.
  if(error>.004){
    nearestShaded(clamp(p+ivec2(0,1),ivec2(0),last),range,side,best,error);
    nearestShaded(clamp(p-ivec2(0,1),ivec2(0),last),range,side,best,error);
    nearestShaded(clamp(p+ivec2(1,0),ivec2(0),last),range,side,best,error);
    nearestShaded(clamp(p-ivec2(1,0),ivec2(0),last),range,side,best,error);
    if(error>1e7){
      nearestShaded(clamp(p+ivec2(1,1),ivec2(0),last),range,side,best,error);
      nearestShaded(clamp(p+ivec2(-1,1),ivec2(0),last),range,side,best,error);
      nearestShaded(clamp(p+ivec2(1,-1),ivec2(0),last),range,side,best,error);
      nearestShaded(clamp(p-ivec2(1,1),ivec2(0),last),range,side,best,error);
    }
  }
  colour=best.rgb;
  return error<1e7;
}
`;
const FS_ISL_RESOLVE = PREC + ISLAND_BED_CLIP + SHADED_IMAGE + `
in vec3 vW;
out vec4 o;
void main(){
  clipIslandBed();
  vec3 colour;
  if(!shadedSurface(vW,1.,colour))discard;
  o=vec4(colour,1.);
}
`;
const FS_ISL = PREC + ISLAND_BED_CLIP + GLSL_ANGWRAP + GLSL_COMMON + BOAT_SHADOW + COASTAL_STONE + SURFACE_LIGHT + GLSL_COAST_LIGHT + `
uniform vec4 uIsl; uniform float uIslType, uWarm, uWet, uSilt, uLimestone, uPineCoast, uWorldCoast, uSandCay, uNeedleCoast, uKeeperCape;
uniform vec3 uBedrock; uniform vec4 uIslS;
uniform vec4 uCampSite,uCampAxes,uCampRoof,uCampRain,uCampFire,uCampGlow; uniform vec2 uCampRoofY;
uniform vec3 uCamPos; in vec3 vW, vN; in vec2 vLP; out vec4 o;


vec3 landColour(vec3 srgb){
  return pow(max(srgb,vec3(.001)),vec3(2.2));
}

// Follow a photographed bed through the face, but start at different points
// in its scan across the outcrop. Adjacent triangular patches share the same
// three corner samples at their common edge, including their tangent normals.
void outcropScan(vec2 uv,float layer,out vec3 colour,out vec2 tilt){
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  vec2 lattice=vec2(uv.x-.57735*uv.y,1.1547*uv.y)*1.24;
  vec2 cell=floor(lattice),f=fract(lattice);
  float upper=step(1.,f.x+f.y);
  vec3 weight=vec3(abs(1.-f.x-f.y),mix(f.x,1.-f.y,upper),mix(f.y,1.-f.x,upper));
  weight*=weight;
  weight/=dot(weight,vec3(1.));
  colour=vec3(0.); tilt=vec2(0.);
  for(int i=0;i<3;i++){
    vec2 corner=cell+(i==0?vec2(upper):i==1?vec2(1,0):vec2(0,1));
    vec2 shift=vec2(hash12(corner+3.1),hash12(corner-13.5));
    colour+=weight[i]*textureGrad(uCoastSurface,vec3(uv+shift,layer),dx,dy).rgb;
    tilt+=weight[i]*(textureGrad(uCoastSurface,vec3(uv+shift,layer+3.),dx,dy).rg*2.-1.);
  }
}

// Scan normals are tangent-space, +Y toward increasing V. Project their
// slopes along the same signed axes as the colour maps, including on cliffs.
void coastalSurface(inout vec3 alb,inout vec3 normal,inout float veg,vec3 sand){
  float aridity=clamp((uBedrock.r-uBedrock.b)*4.5,0.,1.);
  bool sandstone=uBedrock.r>uBedrock.b*1.30;
  float rockLayer=sandstone?1.:0.;
  float metres=sandstone?1.83:20.002;
  float angle=.37*uIslS.x+.72;
  mat2 spin=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
  vec2 ground=spin*vLP;
  vec3 n=vec3(0.,normal.y,0.); n.xz=spin*normal.xz;
  float scale=clamp(sqrt(uIsl.z)*.63,4.,42.);
  vec2 field=ground/scale;
  float mass=fbm3(field*.32+uIslS.xy);
  float fold=vnoise(vec2(field.x*.68,field.y*.51)+2.6*mass);
  vec2 slip=vec2(mass,fold)-.44;
  // A broad geological bed can be followed between turf patches. Small
  // cracks keep their measured scale as the boat closes on the headland.
  vec3 p=vec3(ground.x,vH,ground.y)/metres;
  p+=vec3(slip.x,slip.x*.29+slip.y*.23,slip.y)*1.73;
  vec3 s=mix(vec3(-1.),vec3(1.),step(vec3(0.),n));
  vec2 flex=vec2(vnoise(p.xz*.46+p.y*.17),vnoise(p.xz*.39-p.y*.21+7.))-.5;
  p.xz+=flex*.71; p.y+=.37*flex.x;
  vec2 uvX=vec2(-s.x*p.z,p.y), uvZ=vec2(s.z*p.x,p.y);
  // The weathered top exposes the jointed cap, even where the vertical
  // sandstone faces retain much finer bedding.
  vec2 uvY=vec2(ground.x,-s.y*ground.y)/20.002+slip+.12*flex;
  vec3 w=n*n; w*=w; w/=max(.0001,w.x+w.y+w.z);
  vec3 faceX,faceZ; vec2 gx,gz;
  outcropScan(uvX,rockLayer,faceX,gx);
  outcropScan(uvZ,rockLayer,faceZ,gz);
  vec3 cap=texture(uCoastSurface,vec3(uvY,0.)).rgb;
  vec3 rock=faceX*w.x+cap*w.y*mix(1.,.88,float(sandstone))+faceZ*w.z;
  vec2 gy=texture(uCoastSurface,vec3(uvY,3.)).rg*2.-1.;
  vec3 stoneRelief=vec3(w.y*gy.x+w.z*s.z*gz.x,w.x*gx.y+w.z*gz.y,-w.x*s.x*gx.x-w.y*s.y*gy.y);
  float bedding=vH/(scale*.62)+field.x*.17+1.8*mass+.66*fold;
  float stratum=fbm3(vec2(field.x*.66,bedding*1.92));
  float slipFace=smoothstep(.49,.73,stratum+.19*(fold-.5));
  float grade=length(n.xz);
  // Exposed beds follow the pitch of a hillside. The large-scale scan
  // breaks up the margins into talus and lenses of rock in the turf.
  vec2 cut=vec2(field.x*.19+.07*field.y,bedding*.14)+.24*slip;
  float fracture=dot(texture(uCoastSurface,vec3(cut,0.)).rgb,vec3(.21,.72,.07));
  // Soil collects below a break of slope. Keep exposed granite concentrated
  // on ridges and faces while the mainland valleys carry grass and woodland.
  float inland=smoothstep(500.,1800.,uIsl.z);
  float surveyReach=max(scale*2.,2.2*uReliefSurvey.y);
  float neighbourhood=(islandReliefHeight(vLP+vec2(surveyReach,0.))
                     +islandReliefHeight(vLP-vec2(surveyReach,0.))
                     +islandReliefHeight(vLP+vec2(0.,surveyReach))
                     +islandReliefHeight(vLP-vec2(0.,surveyReach)))*.25;
  float hollow=clamp((neighbourhood-vH)/surveyReach,-.38,.38);
  float drainage=fbm3(ground/(scale*6.)+3.6*slip);
  float ribs=.85*grade+.30*(mass-.44)+.24*(fold-.48)+.19*slipFace
            +.88*(fracture-.55)-inland*(.15+.75*hollow+.26*(drainage-.42));
  float bare=smoothstep(.28,.68,ribs);
  float turfPx=max(length(dFdx(ground)),length(dFdy(ground)));
  float fineTurfVis=1.-smoothstep(.16,2.2,turfPx);
  float grainVis=1.-smoothstep(.05,.38,turfPx);
  vec2 heathUV=vec2(ground.x,-ground.y)/15.+slip*1.32;
  heathUV+=.68*(vec2(vnoise(heathUV*.45),vnoise(heathUV*.41+8.))-.5);
  vec2 crossUV=vec2(-heathUV.y,heathUV.x)*.74+vec2(.36,.67);
  float heathBlend=smoothstep(.30,.71,fold);
  vec3 turf=mix(texture(uCoastSurface,vec3(heathUV,2.)).rgb,
                texture(uCoastSurface,vec3(crossUV,2.)).rgb,heathBlend);
  vec2 firstSlope=texture(uCoastSurface,vec3(heathUV,5.)).rg*2.-1.;
  vec2 nextSlope=texture(uCoastSurface,vec3(crossUV,5.)).rg*2.-1.;
  vec2 turfSlope=mix(firstSlope,vec2(nextSlope.y,-nextSlope.x),heathBlend);
  if(fineTurfVis>.001){
    vec2 fineUV=vec2(ground.x,-ground.y)/4.1+slip*.68;
    vec3 fineTurf=texture(uCoastSurface,vec3(fineUV,2.)).rgb;
    vec2 fineSlope=texture(uCoastSurface,vec3(fineUV,5.)).rg*2.-1.;
    float fineLuma=dot(fineTurf,vec3(.21,.72,.07));
    turf=mix(turf,turf*(.62+.92*fineLuma)+.10*(fineTurf-turf),.62*fineTurfVis);
    turfSlope+=fineSlope*(.58*fineTurfVis);
  }
  float tussock=fbm3(ground*vec2(.22,.34)+1.8*slip);
  float clump=vnoise(ground*1.18+2.1*tussock);
  float pasture=smoothstep(.30,.65,mass+.33*(fold-.46)+.38*(turf.g-.26)+.24*(tussock-.48));
  vec3 grassTone=mix(vec3(.43,.75,.53),vec3(1.65,1.87,.91),pasture);
  grassTone=mix(grassTone,vec3(1.33,1.14,.75),.43*aridity);
  vec3 raw=landColour(turf);
  vec3 soil=mix(raw,grassTone*dot(raw,vec3(.21,.72,.07)),.82)*(.80+.44*fold+.24*(tussock-.5)+.14*(clump-.5)*fineTurfVis);
  float dryThatch=smoothstep(.54,.84,tussock+.24*(clump-.45))*(1.-smoothstep(2.8,18.,vH));
  soil=mix(soil,vec3(.165,.148,.074)*(.68+.62*dot(turf,vec3(.21,.72,.07))),.34*dryThatch);
  float basin=inland*smoothstep(-.03,.24,hollow+.19*(drainage-.5));
  soil*=mix(vec3(1.),vec3(.53,.74,.64),basin);
  vec3 lithology=uBedrock/max(dot(uBedrock,vec3(.21,.72,.07)),.03);
  vec3 scan=landColour(rock);
  float iron=smoothstep(.095,.165,uBedrock.r-uBedrock.g);
  vec3 mineral=mix(vec3(1.),lithology,sandstone?.47:.35);
  vec3 ledge=mix(dot(scan,vec3(.21,.72,.07))*mineral,scan,.27+.32*iron);
  // Broad fault blocks and mineral weathering survive when the fine bedding
  // falls below a pixel. A pale cap need not make an entire mountainside white.
  vec3 blocks=texture(uCoastSurface,vec3(cut*.74+vec2(.23,.57),0.)).rgb;
  float faults=smoothstep(.30,.69,dot(blocks,vec3(.21,.72,.07)));
  ledge*=(.43+.60*stratum)*(.57+.59*faults)*mix(1.,.66,inland);
  ledge=mix(ledge,ledge*vec3(.61,.70,.68),.44*(1.-faults));
  float bermSlope=mix(.22,1.0,smoothstep(.03,.28,grade));
  float wrackLine=smoothstep(1.35-mix(.78,1.00,bermSlope),1.35+mix(.88,1.34,bermSlope),vH+(.72*(fold-.5)+.56*(tussock-.5)+.24*(clump-.5)*fineTurfVis)*mix(.45,1.0,bermSlope));
  if(uKeeperCape>.5){
    // Grass takes hold on the backs of sandstone beds. Salt trims its lower
    // edge on the windward face; sheltered seams retain darker, deeper soil.
    vec2 wind=vec2(cos(uIslS.y+.45),sin(uIslS.y+.45));
    float windward=-dot(normal.xz,wind);
    vec2 swath=vec2(dot(vLP,wind),dot(vLP,vec2(-wind.y,wind.x)));
    swath.y+=2.8*(fold-.5)+.18*vH;
    float sweeps=fbm3(swath*vec2(.077,.19)+1.3*mass);
    float lip=grade+.09*windward-.37*hollow+.21*(fold-.5)+.12*(slipFace-.5);
    float rootBed=smoothstep(2.4,9.6,vH);
    float scaleOfPixel=max(length(dFdx(vLP)),length(dFdy(vLP)));
    float tussocks=(vnoise(swath*vec2(3.2,6.8)+3.4*sweeps)-.5)*(1.-smoothstep(.065,.24,scaleOfPixel));
    bare=smoothstep(.53,.87,lip-.16*rootBed+.31*(sweeps-.5)+.26*(fracture-.45)+.095*tussocks);
    // A hard sandstone bed resurfaces on the convex side of a terrace,
    // even on a sheltered slope; its dips keep pockets of deeper turf.
    float outcrop=smoothstep(.47,.70,stratum+.24*(fracture-.48)+.20*(fold-.5)-.36*hollow);
    bare=max(bare,.90*outcrop*smoothstep(.25,.67,grade-.52*hollow));
    float spray=1.9+1.22*windward+1.15*(fold-.5)+.72*(sweeps-.5);
    wrackLine=smoothstep(spray-.47,spray+1.45,vH);
    float fresh=smoothstep(-.26,.50,1.25*hollow-.26*windward+.76*(sweeps-.45));
    vec3 bent=mix(vec3(.069,.101,.033),vec3(.036,.076,.030),fresh);
    float thatch=smoothstep(.54,.82,sweeps+.16*windward-.32*hollow);
    bent=mix(bent,vec3(.125,.129,.052),.62*thatch);
    float blades=dot(turf,vec3(.21,.72,.07));
    soil=bent*(.44+.68*blades+.37*fold+.38*stratum+.21*tussocks);
    // On thin ground the grass opens onto dry roots and lichen before it
    // gives way to bare stone. The same scanned bedding continues beneath.
    soil=mix(soil,ledge*vec3(.45,.60,.39),.65*smoothstep(.12,.76,bare));
    ledge*=mix(vec3(.34,.44,.44),vec3(.83,.85,.78),smoothstep(spray-1.,spray+4.8,vH));
  }
  // Sea-cliff joints open along a common strike. Each one dies out at
  // different beds; its recessed centre and two lips respond to the light.
  if(sandstone){
    vec2 strike=vec2(.83,-.56);
    float along=dot(ground,strike);
    float fault=(along+.19*vH)/5.7+.32*(mass-.5)+.23*(fold-.5);
    float cell=floor(fault);
    float split=fract(fault)-(.24+.52*hash12(vec2(cell,9.3)));
    float shear=.52*sin(vH*.136+6.28*hash12(vec2(cell,4.9)));
    float offset=split*5.7+shear+.32*(vnoise(vec2(cell+12.,vH*.41))-.5);
    float width=.042+.095*hash12(vec2(cell,7.1));
    float pixel=max(.012,fwidth(offset));
    float joint=(1.-smoothstep(width*.28,width+pixel,abs(offset)))*width/(width+.28*pixel);
    float end=smoothstep(.31,.65,vnoise(vec2(cell,vH*.115))+.36*(fold-.5));
    joint*=end*smoothstep(.20,.64,grade)*bare;
    ledge*=1.-.54*joint;
    vec2 lip=transpose(spin)*strike*sign(offset)*joint;
    normal=normalize(normal+vec3(lip.x,0.,lip.y)*.34);
  }
  float gravel=smoothstep(.19,.47,grade+.25*fold+.12*mass);
  float ripPhase=vH*3.6+.14*ground.x+1.35*tussock;
  float ripVis=1.-smoothstep(.18,.58,fwidth(ripPhase));
  float sandRip=sin(6.2831853*ripPhase)*ripVis*(1.-gravel)*smoothstep(.18,.82,vH);
  float sandGrain=(vnoise(ground*4.4+1.7*fold)-.5)*grainVis*(1.-gravel);
  float washOffset=(vH-.78-.24*(tussock-.5))/.26;
  float highWash=exp(-washOffset*washOffset)*(1.-gravel)*smoothstep(.34,.72,tussock+.22*(clump-.5));
  vec3 beachSand=sand*(.62+.46*turf.g+.14*(tussock-.5)+.042*sandRip+.055*sandGrain);
  beachSand=mix(beachSand,beachSand*vec3(.78,.72,.61),highWash*.48);
  vec3 strand=mix(beachSand,ledge*(.61+.28*fold),gravel);
  if(uIsl.z>1250.){
    float fan=smoothstep(.28,.76,drainage+.41*(mass-.48)+.44*(fold-.5));
    float shingle=smoothstep(.23,.68,.64*fan+.28*grade+.41*fracture);
    vec3 pebbles=mix(ledge*.74,sand*(.24+.97*turf.g),.38);
    strand=mix(strand,pebbles,.79*shingle);
    wrackLine=smoothstep(.55+1.65*fan,2.0+4.4*fan,vH+1.08*(fold-.5)+.34*(tussock-.5));
  }
  float duneFringe=smoothstep(.04,.46,wrackLine)*(1.-smoothstep(.46,.94,wrackLine))*(1.-gravel)*(1.-uKeeperCape);
  vec3 fringeSoil=mix(soil,mix(vec3(.155,.142,.082),beachSand*.84,smoothstep(.38,.74,clump)),.36*duneFringe);
  alb=mix(strand,mix(fringeSoil,ledge,bare),wrackLine);
  veg=(1.-bare)*wrackLine;
  vec3 grain=mix(vec3(turfSlope.x,0.,-turfSlope.y)*(.54+.22*fineTurfVis),stoneRelief*.90,bare);
  grain.xz=transpose(spin)*grain.xz;
  vec2 shoreGrad=length(normal.xz)>.005?normalize(normal.xz):vec2(1.,0.);
  vec3 sandN=vec3(shoreGrad.x,0.,shoreGrad.y)*(.085*sandRip)+vec3(turfSlope.x,0.,-turfSlope.y)*(.07*grainVis*(1.-gravel));
  normal=normalize(normal+(grain-normal*dot(normal,grain))*wrackLine+sandN*(1.-wrackLine));
}
// Saturated flats give way to partially drained sand and dry wind deposits.
// Tiny ripples turn with the beach normal and average away at grazing angles.
void cayStrand(inout vec3 alb,inout vec3 N,out float veg,out float beach){
  vec2 wind=vec2(cos(uIslS.y),sin(uIslS.y));
  vec2 p=vec2(dot(vLP,wind),dot(vLP,vec2(-wind.y,wind.x)));
  float drift=fbm3(p*vec2(.030,.067)+uIslS.zw);
  float shoal=vnoise(p*.061+2.1*drift);
  float waterTable=.13+uBreakerReach*.38+.49*(drift-.5)+.15*(shoal-.5);
  float exposed=vH-waterTable;
  float dry=smoothstep(-.07,.70,exposed);
  float seep=1.-smoothstep(-.53,.03,exposed);
  float shells=vnoise(p*vec2(.48,.83)+1.72*shoal);
  float pixel=max(length(dFdx(p)),length(dFdy(p)));
  shells=mix(shells,.5,smoothstep(.38,1.75,pixel));
  vec3 drySand=mix(vec3(.355,.298,.180),vec3(.70,.616,.416),.22+.57*drift+.19*shells);
  vec3 wetSand=mix(vec3(.084,.109,.100),vec3(.37,.311,.226),.16+.49*drift+.30*shells);
  float sorted=fbm3(p*vec2(.21,.59)+vec2(.8*shoal,2.7*drift));
  alb=mix(wetSand,drySand,dry)*(.62+.43*sorted+.32*shells);
  // Salt spray deposits broken, narrow wrack at the upper wash line.
  float berm=exposed-.45-.24*shoal-.11*shells;
  float deposit=(1.-smoothstep(.022,.19+fwidth(berm),abs(berm)))*
                smoothstep(.45,.66,drift+.32*(shells-.48));
  float kelp=vnoise(p*vec2(.82,2.7)+vec2(1.2*shells,1.7*shoal));
  deposit*=mix(.28,smoothstep(.34,.69,kelp),1.-smoothstep(.22,1.1,pixel));
  alb=mix(alb,vec3(.121,.103,.060),deposit*.75);
  // Sand held by pioneer plants is greyer, with bare blowouts between mats.
  float swale=sin(.059*p.y+.021*p.x+uIslS.x+.96*sin(.033*p.x+uIslS.z));
  float runners=.27*swale+.60*drift+.29*shoal+.12*sorted;
  veg=smoothstep(.73,1.45,vH+.50*(shoal-.35))*smoothstep(.23,.62,runners);
  vec3 thatch=mix(vec3(.053,.078,.034),vec3(.184,.172,.085),.41*drift+.59*shells);
  if(uSurfaceReady){
    vec2 uv=p*vec2(.081,.13)+vec2(1.4*shoal,.73*drift);
    vec3 leaves=texture(uCoastSurface,vec3(uv,2.)).rgb;
    thatch*=.39+1.44*dot(leaves,vec3(.21,.72,.07));
  }
  alb=mix(alb,thatch,veg*.98);
  float advance=length(vLP+wind*(.44*uIsl.z))+.27*p.y;
  float phase=advance*2.5+2.4*vnoise(p*.26)+1.1*shoal;
  float resolved=1.-smoothstep(.14,.49,fwidth(phase));
  float ripple=sin(6.2831853*phase)*resolved*(.26+.74*shoal)*(1.-.65*veg);
  vec2 uphill=(vLP+wind*(.44*uIsl.z))/max(1.,length(vLP+wind*(.44*uIsl.z)));
  N=normalize(N+.10*ripple*vec3(uphill.x,0.,uphill.y));
  alb*=1.+.053*ripple-.12*seep;
  beach=mix(.12,.95,dry);
}
vec3 basaltFace(vec2 uv){
  vec2 q=uv*vec2(.34,.09);
  q.x+=.21*vnoise(uv*.17)+.13*q.y;
  vec2 cell=floor(q), within=fract(q);
  float near=8., next=8., face=0.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 offset=vec2(i,j), id=cell+offset;
    float seed=hash12(id+2.79);
    vec2 delta=offset+.15+.70*vec2(seed,hash12(id+17.6))-within;
    float d=dot(delta,delta);
    if(d<near){next=near;near=d;face=seed;}
    else next=min(next,d);
  }
  float gap=next-near, joint=1.-smoothstep(.018,.11+fwidth(gap),gap);
  float chips=fbm3(uv*vec2(.97,.62)+face);
  return vec3(joint,.20*face+.19*chips-.21*joint,.45*face+.55*chips);
}
vec3 outletIce(vec2 ground,float h, inout vec3 N){
  float flow=ground.x+74.*sin(ground.y*.0017)+29.*sin(ground.y*.0041+.5);
  vec2 face=vec2(atan(ground.x,-ground.y)*1340.,h);
  float sideNoise=fbm3(face*vec2(.038,.052)+7.2);
  float granules=fbm3(face*vec2(.28,.35)+2.6);
  float top=smoothstep(.48,.88,N.y+.16*(sideNoise-.46));
  // The blue interior surfaces through oblique, folded layers. Wet scars
  // widen towards the waterline and thin out in the dry upper face.
  float foldIce=fbm3(vec2(face.x*.006+.004*h,h*.018+.46*sin(face.x*.008)));
  float clearIce=smoothstep(.31,.69,foldIce+.15*(sideNoise-.5));
  float strata=h*.034+face.x*.0024+.37*sin(face.x*.014)+sideNoise*.23;
  float layer=abs(fract(strata)-.5);
  float blueBand=(1.-smoothstep(.016,.077+fwidth(strata),layer))*
                 (1.-smoothstep(.18,.6,fwidth(strata)));
  float axis=face.x*.032+.007*h+.83*sin(face.x*.019+h*.018)+.29*sin(face.x*.046-h*.021)
            +.69*fbm3(face*vec2(.036,.034));
  float jointDist=abs(fract(axis)-.5), aa=fwidth(axis);
  float joint=(1.-smoothstep(.012,.073+aa,jointDist))*(1.-smoothstep(.17,.5,aa));
  float plates=fbm3(face*vec2(.092,.028)+vec2(sideNoise,.4*granules));
  float snowSkin=smoothstep(.34,.68,.60*plates+.40*sideNoise+.15*sin(face.x*.036+.016*h));
  vec3 ice=mix(vec3(.018,.073,.107),vec3(.22,.39,.42),.63*plates+.19*granules);
  ice=mix(ice,vec3(.40,.53,.54),snowSkin*.51);
  float fold=.058*h+.0052*face.x+.66*sin(face.x*.011)+.32*sin(face.x*.037+h*.013)+.86*sideNoise;
  float lens=abs(fract(fold)-.5);
  float blueLens=(1.-smoothstep(.033,.14+fwidth(fold),lens))*(1.-smoothstep(.21,.63,fwidth(fold)));
  float streak=smoothstep(.41,.71,fbm3(face*vec2(.021,.040))+.21*sin(face.x*.017+h*.046));
  ice=mix(ice,vec3(.021,.096,.14)*(.57+.62*granules),blueLens*(.06+.56*streak));
  float glaze=smoothstep(.57,.77,.73*sideNoise+.27*granules+.18*sin(face.x*.025-h*.013));
  ice+=vec3(.064,.087,.097)*glaze;
  ice=mix(ice,ice*vec3(.49,.78,.92)+vec3(.009,.026,.034),clearIce*(.75-.22*top));
  ice+=vec3(.016,.031,.037)*smoothstep(.22,.69,sideNoise)*(1.-top);
  // Fractures close through individual layers. Frost catches one lip in
  // patches instead of drawing two unbroken outlines from the crest to the toe.
  float seamEnd=smoothstep(.38,.72,fbm3(vec2(floor(axis)+.37,h*.044))+.12*streak);
  joint*=seamEnd;
  ice=mix(ice,vec3(.032,.135,.18),.22*blueBand+.55*joint*smoothstep(.24,.60,plates+.21*sideNoise));
  float signedJoint=fract(axis)-.5;
  float jointLip=smoothstep(-.18,-.083,signedJoint)*(1.-smoothstep(-.075,-.018,signedJoint));
  ice+=vec3(.048,.061,.064)*jointLip*seamEnd*(.18+.52*plates)*(1.-smoothstep(.12,.47,aa));
  ice*=.74+.26*smoothstep(-1.,13.,h+.9*granules);
  // Snow fills windward grooves. Cross-flow crevasses and the twin ribbons of
  // rock flour follow the surface from the accumulation basin to the ice front.
  float rows=ground.y*.029+.81*sin(flow*.0073)+.41*sin(flow*.017+ground.y*.003)+.73*sin(ground.y*.013+flow*.0017);
  float rift=1.-smoothstep(.040,.19+fwidth(rows),abs(sin(rows)));
  rift*=1.-smoothstep(.22,.70,fwidth(rows));
  float grit=fbm3(ground*.045+vec2(7.,sideNoise));
  float drift=sin(flow*.018+.48*sin(ground.y*.011))*.5+.5;
  vec3 firn=mix(vec3(.48,.61,.68),vec3(.84,.90,.91),.22+.45*grit+.28*drift);
  float faceChips=0.;
  float close=1.-smoothstep(36.,210.,length(vW-uCamPos));
  if(close>.001){
    // Keep the two projections in their own coordinates. Blending metres
    // between a curving wall and its roof stretches chips across adjacent pixels.
    vec2 chipUV=face*vec2(.41,.54);
    float brash=fbm3(chipUV+vec2(.38*granules,.80*grit));
    float grain=fbm3(2.1*chipUV)*.33+brash*.67;
    float skin=smoothstep(.22,.68,plates)*smoothstep(3.,15.,h);
    faceChips=close*.15*(1.-top)*skin*brash;
    // Fragments along an inclined shear plane expose blue glass and a
    // powdered white upper lip. Their scale is anchored to the face.
    float scar=chipUV.y*.42+.13*chipUV.x+3.4*sideNoise+1.4*grain;
    float splinter=(1.-smoothstep(.10,.34+fwidth(scar),abs(fract(scar)-.5)))
                  *smoothstep(.41,.72,brash+.23*granules);
    ice=mix(ice,ice*vec3(.61,.83,.89),close*splinter*.65);
    ice*=1.+close*(grain-.45)*.86;
    float snowGrain=fbm3(ground*.71+vec2(.38*granules,.80*grit));
    float apron=(1.-smoothstep(4.,12.,h))*smoothstep(.27,.63,snowGrain);
    firn=mix(firn,mix(ice,vec3(.32,.47,.50),grain),apron*.69*close);
    firn*=1.+close*(snowGrain-.45)*.34;
  }
  float trail=min(abs(flow-184.-22.*sin(ground.y*.0029)),abs(flow+312.+29.*sin(ground.y*.0043)));
  float moraine=(1.-smoothstep(5.,27.+13.*grit,trail))*(.39+.45*grit);
  firn=mix(firn,vec3(.24,.29,.31),moraine);
  float fractured=smoothstep(.27,.69,fbm3(ground*.007)+.18*sin(flow*.013));
  firn=mix(firn,ice*vec3(.54,.73,.81),rift*(.15+.60*fractured)*smoothstep(.17,.67,sideNoise+.16*grit));
  // Rock ribs emerge only in the steep source mountains, above the snowy
  // valley floor; this gives the receiving tongue a visible sense of scale.
  float high=smoothstep(155.,315.,h)*smoothstep(-1390.,-710.,ground.y);
  float exposed=high*(1.-smoothstep(.61,.87,N.y+.19*(grit-.48)));
  float rockEdge=smoothstep(.35,.61,grit+.18*sin(flow*.020+.017*h));
  firn=mix(firn,mix(vec3(.076,.096,.11),vec3(.22,.25,.26),grit),exposed*(.38+.58*rockEdge));
  vec3 facet=normalize(cross(dFdx(vW),dFdy(vW)));
  N=normalize(mix(N,faceforward(facet,-N,facet),.55*(1.-top)));
  float relief=faceChips+(1.-top)*(1.24*plates-.40*joint-.17*blueBand)+top*(.38*grit-.76*rift);
  vec3 dx=dFdx(vW),dy=dFdy(vW),tx=cross(dy,N),ty=cross(N,dx);
  float det=dot(dx,tx);
  N=normalize(N-sign(det)*(dFdx(relief)*tx+dFdy(relief)*ty)/max(.001,abs(det)));
  return mix(ice,firn,top*top);
}
uniform float uLandRange; // 1 while shading the single-sample land image
void main(){
  clipIslandBed();
  vec3 N=normalize(vN); vec3 V=uCamPos-vW; float dist=length(V); V/=dist;
  float slope=1.-N.y;
  float n1=vnoise(vLP*.09), n2=vnoise(vLP*.6+3.), n3=vnoise(vLP*.02+7.);
  vec3 rock=mix(vec3(.11,.105,.1),vec3(.24,.2,.17),uWarm)*(.7+.5*n1)*(.85+.3*n2);
  if(uIslType>2.5) {
    // On a wave-cut platform the joints run across the top. Rock columns
    // expose the same joints in elevation. Blend the three projections
    // continuously so a nearly flat face cannot stretch a single row of rock.
    vec3 weight=N*N; weight*=weight; weight/=dot(weight,vec3(1.));
    vec2 xFace=vec2(vLP.y+.13*vH,vH);
    vec2 zFace=vec2(vLP.x-.15*vH,vH)+7.;
    vec2 crown=mat2(.89,-.456,.456,.89)*vLP;
    vec3 planes=weight.x*basaltFace(xFace)+weight.z*basaltFace(zFace)
               +weight.y*basaltFace(vec2(crown.x,2.6*crown.y));
    float luma=.48, grain=.5;
    if(uSurfaceReady){
      vec3 sx=texture(uCoastSurface,vec3(xFace/20.002,0.)).rgb;
      vec3 sz=texture(uCoastSurface,vec3(zFace/20.002,0.)).rgb;
      vec3 top=texture(uCoastSurface,vec3(crown/20.002,0.)).rgb;
      vec3 stone=weight.x*sx+weight.y*top+weight.z*sz;
      luma=dot(stone,vec3(.21,.72,.07));
      grain=dot(texture(uCoastSurface,vec3(crown/6.8,2.)).rgb,vec3(.21,.72,.07));
    }
    float joint=planes.x, mineral=smoothstep(.23,.77,.26*planes.z+.52*luma+.22*n3);
    rock=mix(vec3(.037,.047,.054),vec3(.192,.189,.164),mineral)*(.96-.22*joint);
    float moss=smoothstep(.18,.46,grain)*smoothstep(.39,.74,N.y)*smoothstep(.36,.67,n3);
    rock=mix(rock,vec3(.13,.129,.071)*(.58+.67*n1),.46*moss);
    float relief=.19*planes.y+.25*luma-.08*joint;
    if(uReliefSurvey.x>0. && dist<1500.){
      // Salt-scoured rock beds have isolated fractures. Most of a platform
      // holds intact stone and shingle. The broken ends of columns
      // are most prominent on steep headwalls.
      float close=1.-smoothstep(750.,1500.,dist);
      vec2 bed=vec2(crown.x*.027+.011*vH,crown.y*.021-.015*vH);
      float pocket=fbm3(bed+uIslS.xy);
      float talus=smoothstep(.43,.73,pocket+.17*(grain-.5))*smoothstep(.46,.9,N.y);
      float fracture=smoothstep(.58,.78,pocket+.17*(n1-.5))*(.17+.66*(1.-weight.y));
      vec2 rockBed=vec2(crown.x*.39+vH*.12,crown.y*.18+vH*.48);
      float flakes=fbm3(rockBed+vec2(2.8*pocket,1.9*grain));
      float chips=vnoise(crown*1.37+vec2(.28*vH,2.7*flakes));
      float traces=fbm3(vec2(rockBed.x*.35,rockBed.y*1.85)+3.2*flakes);
      float seams=smoothstep(.51,.74,traces)*smoothstep(.33,.65,pocket);
      float lithology=clamp(.47+.65*(pocket-.5)+.57*(luma-.48)+.80*(flakes-.48)+.32*(chips-.5),0.,1.);
      vec3 stone=mix(vec3(.023,.035,.042),vec3(.177,.171,.147),lithology);
      stone=mix(stone,vec3(.115,.122,.103)*(.52+.66*flakes+.28*chips),talus*.45);
      stone*=1.-.24*joint*fracture-.32*seams;
      rock=mix(rock,stone,close);
      relief=mix(relief,.16*luma+.20*flakes+.085*chips-.11*seams+fracture*(.13*planes.y-.08*joint),close);
    }
    if(uNeedleCoast>.5){
      // Separate jointed basalt faces from the wave-worn platform. Bold vertical
      // cooling columns remain legible from offshore, with a dark wet tidal plinth
      // below salt-weathered upper crags.
      float run=dot(vLP,vec2(.77,-.639));
      float crossRun=dot(vLP,vec2(.639,.77));
      float colCoord=run*.27+crossRun*.16+.35*vnoise(vec2(.06*run,.02*vH));
      float colId=floor(colCoord), colF=fract(colCoord);
      float colFacet=(colF-.5)*2.;
      float colGroove=1.-smoothstep(.02,.13+fwidth(colCoord),min(colF,1.-colF));
      float colTone=hash12(vec2(colId,3.7));
      float pitch=.136*vH+.062*run+1.76*vnoise(vec2(.14*run,.041*vH))+1.13*vnoise(crown*.087);
      float slab=floor(pitch),bend=vnoise(vec2(.27*run,slab+.8));
      float split=abs(fract(pitch)-(.34+.22*bend));
      float mouth=(1.-smoothstep(.015,.075+fwidth(pitch),split))*(1.-smoothstep(.14,.50,fwidth(pitch)));
      float across=fbm3(vec2(.12*run,.041*vH)+2.1*planes.z);
      float chips=fbm3(vec2(run*.49,vH*.78)+vec2(2.2*across,1.10*bend));
      float broken=smoothstep(.45,.70,.51*across+.36*bend+.13*chips)*smoothstep(.38,.68,planes.z);
      float plane=smoothstep(.30,.72,.40*planes.z+.30*across+.16*chips+.28*colTone);
      float exposed=smoothstep(.20,.66,1.-N.y)*smoothstep(1.2,7.5,vH);
      vec3 basalt=mix(vec3(.022,.032,.042),vec3(.275,.258,.215),.14+.70*plane+.16*luma);
      basalt*=(.68+.34*luma+.22*chips-.32*mouth*broken)*(1.-.42*colGroove);
      basalt=mix(basalt,vec3(.215,.192,.146)*(.64+.48*chips),.36*broken*smoothstep(.38,.72,grain));
      // The salt-rinsed foot is dense and dark. Above it, runoff follows
      // individual cooling joints and weathering catches intermittent ledges.
      float runoff=fbm3(vec2(run*.24+.021*vH+.18*sin(.042*vH),vH*.024));
      float wash=smoothstep(4.5,13.5,vH+1.2*chips+1.4*across);
      float brow=smoothstep(.24,.70,N.y)*smoothstep(.32,.66,across+.18*chips);
      vec3 skin=mix(vec3(.032,.042,.048),vec3(.27,.245,.185),.18+.52*across+.30*runoff);
      skin=mix(skin,vec3(.285,.275,.215)*(.68+.56*grain),.48*brow);
      basalt=mix(basalt,skin,.48*wash);
      basalt*=(.62+.38*wash-.15*wash*smoothstep(.55,.75,runoff)*(1.-brow));
      rock=mix(rock,basalt,exposed);
      relief+=exposed*(.18*across+.10*chips+.22*colFacet-.14*colGroove-.04*mouth*broken-.04*runoff*wash);
    }
    vec3 dx=dFdx(vW),dy=dFdy(vW),tx=cross(dy,N),tz=cross(N,dx);
    float det=dot(dx,tx);
    vec3 gradient=sign(det)*(dFdx(relief)*tx+dFdy(relief)*tz)/max(.001,abs(det));
    N=normalize(N-gradient/(1.+1.8*length(gradient)));
  } else if(uIslType>.5 && uIslType<1.5) {
    float seam=.5+.5*cos(vH*1.27+dot(vLP,vec2(.081,.034))+2.4*n3);
    float recess=smoothstep(.77,.97,seam)*(1.-smoothstep(.35,1.25,fwidth(seam)));
    rock=mix(vec3(.13,.115,.093),vec3(.34,.285,.21),.57*n1+.43*n2)*(.99-.29*recess);
  } else if(uLimestone>.5) {
    rock=mix(vec3(.24,.218,.172),vec3(.54,.50,.401),.52*n1+.48*n2);
    float relief=limestoneBeds(vLP,vH,N,rock);
    vec3 dx=dFdx(vW),dy=dFdy(vW),tx=cross(dy,N),ty=cross(N,dx);
    float det=dot(dx,tx);
    vec3 reliefSlope=sign(det)*(dFdx(relief)*tx+dFdy(relief)*ty)/max(.0001,abs(det));
    N=normalize(N-reliefSlope/(1.+.75*length(reliefSlope)));
  }
  rock*=.9+.1*sin(vH*.35+n1*2.); rock*=mix(1.,.7,smoothstep(.6,.95,slope)*n2);
  float clumpM=fbm3(vLP*.095+uIslS.xy);
  float clumpF=fbm3(vLP*.34+2.1*clumpM+uIslS.zw);
  float tuftF=vnoise(vLP*1.05+1.9*clumpF);
  vec3 grass=mix(vec3(.11,.135,.060),vec3(.078,.132,.042),uWarm)*(.66+.56*n3+.28*(clumpM-.5));
  vec3 forest=mix(vec3(.034,.058,.029),vec3(.024,.056,.024),uWarm)*(.58+.72*n2+.26*(clumpF-.5));
  vec3 sand=mix(vec3(.32,.30,.27),vec3(.74,.67,.51),uWarm)*(.90+.20*n2);
  float vegK = uLimestone>.5?.05:(uIslType<.5?1.:(uIslType<1.5?.85:(uIslType<2.5?1.:.12)));
  float slopeScale=mix(.22,1.0,smoothstep(.03,.26,slope));
  float bermH=mix(1.75,2.45,slopeScale)+(.92*(clumpM-.5)+.46*(clumpF-.5)+.18*(tuftF-.5))*mix(.58,1.15,slopeScale);
  float bermW=mix(.95,1.24,slopeScale);
  float veg=(1.-smoothstep(.3,.55,slope+n1*.15))*smoothstep(bermH-bermW,bermH+bermW,vH)*vegK;
  vec3 vc=mix(grass,forest,smoothstep(.32,.66,n1*.52+n3*.48+.24*(clumpM-.5))*step(uIslType,.5+uWarm));
  vec3 alb=mix(rock,vc,veg);
  float beach=(1.-smoothstep(bermH-bermW*1.15,bermH+bermW*.55,vH))*(1.-smoothstep(.15,.5,slope));
  if(uIslType>2.5) { sand=mix(rock,vec3(.16,.172,.168),.36); beach*=.62; }
  if(uLimestone>.5) beach*=.27;
  if(uIslType>.5 && uIslType<1.5) beach*=smoothstep(.34,.77,n3*.64+n1*.36);
  alb=mix(alb,sand,beach);
  if(uSandCay>.5) cayStrand(alb,N,veg,beach);
  else if(uIslType<2.5 && uBedrock.r>0. && uSurfaceReady && uReliefSurvey.x>0.) coastalSurface(alb,N,veg,sand);
  else if(uIslType<2.5 && uWorldCoast<.5 && uPineCoast<.5 && uSilt<.5 && uLimestone<.5){
    // Multi-scale coastal dune grass, wind-rippled coral sand, and scalloped berm transition
    // when a relief survey tile is not active.
    float coastPx=sqrt(max(1e-6,length(dFdx(vLP))*length(dFdy(vLP))));
    float midVis=1.-smoothstep(.55,6.0,coastPx);
    float fineVis=1.-smoothstep(.15,2.2,coastPx);
    vec2 gSlope=vec2(0.);
    float turfLuma=.52;
    if(uSurfaceReady){
      vec2 uv1=vLP/15.0+vec2(clumpM,n3)*.45;
      vec2 uv2=vLP/4.6+vec2(clumpF,-clumpM)*.38;
      vec3 t1=texture(uCoastSurface,vec3(uv1,2.)).rgb;
      vec3 t2=texture(uCoastSurface,vec3(uv2,2.)).rgb;
      vec2 s1=texture(uCoastSurface,vec3(uv1,5.)).rg*2.-1.;
      vec2 s2=texture(uCoastSurface,vec3(uv2,5.)).rg*2.-1.;
      float l1=dot(t1,vec3(.21,.72,.07)), l2=dot(t2,vec3(.21,.72,.07));
      turfLuma=mix(l1,l1*(.48+1.22*l2),.75*midVis);
      gSlope=s1*.52+s2*(.62*midVis);
    }
    float scrubPatch=smoothstep(.42,.78,clumpF+.34*(tuftF-.45));
    float dryMarram=smoothstep(.46,.80,clumpM+.32*(clumpF-.45))*(1.-smoothstep(2.0,16.,vH));
    vec3 deepTurf=vc*(.42+1.38*turfLuma)*mix(vec3(.78,.86,.74),vec3(1.18,1.12,.92),scrubPatch);
    vec3 richGrass=mix(deepTurf,vec3(.165,.150,.066)*(.55+.95*turfLuma),.46*dryMarram);
    float loamy=smoothstep(.14,.42,slope+.18*(clumpM-.5));
    richGrass=mix(richGrass,vec3(.17,.14,.095)*(.64+.68*clumpF),.40*loamy);
    float ripArg=vH*3.8+dot(vLP,vec2(.10,.07))+1.6*clumpM;
    float ripVis=1.-smoothstep(.18,.62,fwidth(ripArg));
    float sandRip=sin(6.2831853*ripArg)*ripVis*smoothstep(.16,.72,vH);
    float sandGrain=(tuftF-.5)*fineVis;
    float wrackH=mix(.56,1.05,slopeScale)+.24*(clumpM-.5)+.10*(clumpF-.5);
    float wrackW=mix(.10,.26,slopeScale);
    float wrackOffset=(vH-wrackH)/wrackW;
    float driftLine=exp(-wrackOffset*wrackOffset)*smoothstep(.34,.74,clumpM+.32*(clumpF-.48));
    vec3 coralSand=mix(vec3(.30,.28,.25),vec3(.57,.52,.40),uWarm)*(.78+.26*clumpM+.16*(clumpF-.5)+.065*sandRip+.075*sandGrain);
    coralSand=mix(coralSand,coralSand*vec3(.62,.56,.44),.54*driftLine);
    float berm=smoothstep(.02,.48,veg)*(1.-smoothstep(.48,.96,veg));
    float pioneerTuft=smoothstep(.34,.72,clumpF+.36*(tuftF-.45));
    vec3 pionSand=mix(richGrass,mix(coralSand*.86,vec3(.13,.135,.060),pioneerTuft),.48*berm);
    alb=mix(mix(rock,pionSand,veg),coralSand,beach);
    vec2 shoreDir=length(N.xz)>.005?normalize(N.xz):vec2(1.,0.);
    vec3 turfN=vec3(gSlope.x,0.,-gSlope.y)*(.72*veg*(1.-beach));
    vec3 sandN=vec3(shoreDir.x,0.,shoreDir.y)*(.11*sandRip*beach)+vec3(gSlope.x,0.,-gSlope.y)*(.09*fineVis*beach);
    N=normalize(N+turfN+sandN);
    // Broad geological ridge-and-gully shading keeps distant mountain slopes
    // legible through horizon haze instead of collapsing into flat triangles.
    float upland=smoothstep(10.,42.,vH)*(1.-beach);
    if(upland>.005){
      float ridgeA=fbm3(vLP*.013+uIslS.xy);
      float ridgeB=fbm3(vLP*.036+1.8*ridgeA+uIslS.zw);
      float gully=smoothstep(.24,.78,.58*ridgeA+.42*ridgeB);
      alb*=mix(1.,.74+.52*gully,upland*.75);
      vec3 rDx=dFdx(vW), rDy=dFdy(vW), rTx=cross(rDy,N), rTy=cross(N,rDx);
      float rDet=dot(rDx,rTx);
      vec3 rGrad=sign(rDet)*(dFdx(gully)*rTx+dFdy(gully)*rTy)/max(.005,abs(rDet));
      N=normalize(N-rGrad*(.42*upland)/(1.+1.4*length(rGrad)));
    }
  }
  if(uPineCoast>.5){
    // Narrow strike ridges of pale granite emerge between soil pockets.
    float strike=.18*vLP.x+.35*vLP.y+.14*vH+2.6*n3;
    float split=abs(fract(strike*.31+.11*n1)-.47);
    // Weathered granite and pine duff stay near their measured albedo (about
    // .3 and .1-.2); the grey shell sand above the swash is darker than coral sand.
    float outcrop=smoothstep(.50,.80,.51*n1+.31*n3+.48*slope+.18*(1.-split));
    float heather=smoothstep(.36,.70,n1+.24*n2-.18*n3);
    vec3 litter=mix(vec3(.050,.044,.026),vec3(.20,.150,.078),heather)*(.60+.60*n2);
    vec3 granite=mix(vec3(.15,.143,.124),vec3(.34,.318,.262),.62*n1+.38*n2);
    granite*=.73+.27*smoothstep(.018,.10+fwidth(split),split);
    vec2 bedding=vec2(dot(vLP,vec2(.85,.53)),.44*vH+dot(vLP,vec2(-.53,.85)));
    float crust=fbm3(bedding*vec2(.68,1.45));
    sand=vec3(.40,.365,.29)*(.80+.35*crust)*(.92+.16*n2);
    alb=mix(sand,mix(litter,granite,outcrop)*(.78+.40*crust),smoothstep(.45,2.15,vH+.52*n1));
  }
  if(uWorldCoast>.5){
    if(uWorldCoast<1.5){
      float shelf=smoothstep(.7,4.6,vH+.9*n1);
      float marl=fbm3(vLP*vec2(.29,.64)+.42*n1);
      vec3 talus=mix(vec3(.079,.084,.064),vec3(.39,.343,.23),.58*n1+.42*marl);
      vec3 litter=mix(vec3(.025,.050,.026),vec3(.139,.147,.056),smoothstep(.31,.74,.58*n1+.42*n3));
      vec3 sand=mix(vec3(.31,.306,.212),vec3(.73,.665,.455),.45*n2+.55*marl);
      alb=mix(mix(sand,talus,smoothstep(.11,.37,slope)),mix(litter,talus,smoothstep(.16,.55,slope+.20*n1)),shelf);
    }else if(uWorldCoast>2.5){
      alb=outletIce(vLP,vH,N); veg=0.;
    }else{
      float southern=step(2.12,uWorldCoast);
      // Measure strata along the face, so a vertical wall keeps the grain of
      // exposed glacial ice and darker rock even where its plan view collapses.
      float a=atan(vLP.y,vLP.x);
      // Overlap the two phase seams on opposite sides of the cape.
      float arc=(a+step(a,0.)*6.2831853)*uIsl.z,wrapped=a*uIsl.z;
      float broad=fbm3(vLP*.0017+uIslS.xy);
      float flutes=mix(fbm3(vec2(wrapped*.034+5.*broad,vH*.011)),
                       fbm3(vec2(arc*.034+5.*broad,vH*.011)),smoothstep(-.1,.4,-cos(a)));
      float bed=vH+.029*vLP.x-.035*vLP.y+5.8*sin(dot(vLP,vec2(.007,.005))+uIslS.z)+3.7*flutes;
      float ribbon=1.-smoothstep(.025,.18+fwidth(bed*.063),abs(fract(bed*.063)-.5));
      ribbon*=1.-smoothstep(.16,.53,fwidth(bed*.063));
      // Broad flutes carry metre-scale chips, broken shear cracks and the
      // silty seams of compressed shelf ice. Project height onto both wall axes.
      vec2 py=vec2(vLP.y+.17*vLP.x,vH),px=vec2(vLP.x-.21*vLP.y,vH);
      float side=smoothstep(.13,.89,abs(sin(a)));
      float footprint=max(length(dFdx(vW)),length(dFdy(vW)));
      float plateWeight=1.-smoothstep(1.5,5.,footprint);
      float plates=.44,grit=.44,split=0.;
      if(plateWeight>0.){
        plates=mix(.44,mix(fbm3(py*vec2(.21,.24)),fbm3(px*vec2(.21,.24)+7.4),side),plateWeight);
        float grainWeight=1.-smoothstep(.33,1.5,footprint);
        if(grainWeight>0.)grit=mix(.44,mix(fbm3(py*vec2(.73,.94)+plates),
                            fbm3(px*vec2(.73,.94)-plates),side),grainWeight);
        vec2 faults=vec2(py.x,px.x)*.080+.32*sin(vH*.067+vec2(0.,2.1))+1.25*flutes+.33*plates;
        vec2 fw=fwidth(faults);
        vec2 cracks=(1.-smoothstep(vec2(.012),.082+fw,abs(fract(faults)-.5)))*
                    (1.-smoothstep(vec2(.09),vec2(.46),fw));
        split=plateWeight*mix(cracks.x,cracks.y,side)*smoothstep(.26,.57,plates+.10*grit);
      }
      float exposed=1.-smoothstep(.40,.86,N.y+.24*(flutes-.5));
      float rock=southern*smoothstep(.27,.71,broad+.25*(flutes-.5))*
                 (1.-smoothstep(9.,61.,vH-23.*broad));
      vec3 ice=mix(vec3(.048,.134,.19),vec3(.51,.66,.68),smoothstep(.19,.72,.75*flutes+.25*broad));
      ice*=1.-.16*ribbon;
      vec3 till=mix(vec3(.064,.071,.079),vec3(.23,.22,.21),.65*flutes+.35*broad)*(.90+.10*ribbon);
      float snowline=smoothstep(.43,.91,N.y+.15*n2-.18*flutes)*smoothstep(1.0,7.5,vH+2.*n3);
      vec3 snow=mix(vec3(.53,.65,.70),vec3(.84,.89,.90),.37+.49*broad+.14*n2);
      ice*=mix(.64,1.23,smoothstep(.20,.66,.70*plates+.30*grit))*(1.-.36*split);
      ice=mix(ice,vec3(.044,.13,.18),.36*ribbon*smoothstep(.25,.61,plates));
      till*=.58+.78*plates;
      snow*=.92+.15*grit;
      alb=mix(mix(ice,till,rock),snow,snowline*(1.-.28*exposed));
      float relief=exposed*(.75*plates+.20*grit-.42*split-.16*ribbon);
      vec3 dx=dFdx(vW),dy=dFdy(vW),tx=cross(dy,N),ty=cross(N,dx);
      float det=dot(dx,tx);
      vec3 grad=sign(det)*(dFdx(relief)*tx+dFdy(relief)*ty)/max(.001,abs(det));
      N=normalize(N-grad/(1.+.7*length(grad))); veg=0.;
    }
  }
  if(uSilt>.5){
    float stratum=sin(vH*1.8+vLP.x*.07+n3*3.5);
    alb=mix(vec3(.009,.014,.015),vec3(.055,.069,.058),.48*n1+.32*n3+.14*stratum);
  }
  float tide=wetLedge(vLP,vH,N.y,n1)*(uWorldCoast>1.5?.32:1.);
  float swashReach=mix(.18,.68,slopeScale)+uBreakerReach*mix(.14,.46,slopeScale);
  float swashCurve=(.095*(clumpM-.5)+.042*(n1-.5)+.028*sin(uTime*.72+dot(vLP,vec2(.065,.048))+3.1*n3))*mix(.55,1.35,slopeScale);
  float swashW=mix(.045,.26,slopeScale);
  float swashBand=1.-smoothstep(max(.01,swashReach+swashCurve-swashW*1.4),swashReach+swashCurve+swashW,vH);
  float swashMask=beach*(1.-veg)*(1.-step(1.5,uWorldCoast))*(1.-step(.5,uSilt))*(1.-step(.5,uLimestone));
  // The surf supplies the film at the waterline. Let the exposed sand drain gradually.
  swashMask*=smoothstep(.00,.44+.24*uBreakerReach,vH)*(.5+.5*n2);
  float swash=swashBand*swashMask;
  float wetMirror=(1.-smoothstep(.01,swashReach*.82+swashCurve+swashW*.8,vH))*swashMask;
  if(swash>.005) N=normalize(mix(N,normalize(vN),.84*swash));
  float wrack=tide*smoothstep(.30,.70,n3+.18*n2)*smoothstep(.15,.67,slope);
  alb*=mix(vec3(1.),mix(vec3(.53,.56,.54),vec3(.34,.42,.29),wrack),tide*(1.-.55*swashMask));
  alb*=mix(vec3(1.),vec3(.78,.78,.75),swash);
  alb*=1.-uWet*.15;
  // The clearing uses the surveyed island itself. In the boot-worn strip
  // sand shows through the pine litter; the tarp and rock ring shade the soil.
  float campArea=0.,campRoof=0.,campShadow=0.,campPuddle=0.,campContact=0.;
  if(uPineCoast>.5 && uCampSite.w>.5){
    vec2 delta=vW.xz-uCampSite.xz;
    vec2 uv=vec2(dot(delta,uCampAxes.xy),dot(delta,uCampAxes.zw));
    campArea=1.-smoothstep(6.,10.,length(uv));
    if(campArea>0.){
      vec2 a=uv-vec2(2.4,-7.),line=vec2(-2.65,7.2);
      float path=length(a-line*clamp(dot(a,line)/dot(line,line),0.,1.));
      float traffic=1.-smoothstep(.36,.82+.18*n2,min(path,abs(length(uv)-1.)));
      float inside=min(min(uv.x-uCampRoof.x,uCampRoof.y-uv.x),min(uv.y-uCampRoof.z,uCampRoof.w-uv.y));
      campRoof=smoothstep(-.18,.17,inside);
      vec3 sun=uSunDir.y>0.?uSunDir:uMoonDir;
      vec2 sunUV=vec2(dot(sun.xz,uCampAxes.xy),dot(sun.xz,uCampAxes.zw));
      float span=uCampRoof.w-uCampRoof.z,slope=(uCampRoofY.y-uCampRoofY.x)/span;
      float roofLine=uCampRoofY.x+slope*(uv.y-uCampRoof.z);
      float t=(roofLine-vW.y)/max(.04,sun.y-slope*sunUV.y);
      vec2 hit=uv+sunUV*t;
      float roofEdge=min(min(hit.x-uCampRoof.x,uCampRoof.y-hit.x),min(hit.y-uCampRoof.z,uCampRoof.w-hit.y));
      campShadow=smoothstep(-.16,.14,roofEdge)*step(0.,t)*campArea;
      float wet=mix(uCampRain.x,uCampRain.y,campRoof);
      float grit=vnoise(vLP*14.2+.35*n2);
      vec3 earth=mix(vec3(.075,.049,.027),vec3(.29,.221,.126),.30+.34*n2+.30*grit);
      alb=mix(alb,earth,campArea*(.20+.60*traffic+.15*campRoof));
      // The existing ground scans supply real grains and crevices at foot
      // level. Worn sand carries less litter than the ground beside the path.
      if(uSurfaceReady){
        vec2 tex=mat2(.88,.47,-.47,.88)*uv/3.3+vec2(.10*n2,.11*n1);
        vec3 surface=texture(uCoastSurface,vec3(tex,2.)).rgb;
        float scan=dot(surface,vec3(.21,.72,.07));
        vec2 slope=texture(uCoastSurface,vec3(tex,5.)).rg*2.-1.;
        float cover=campArea*(.43+.50*(1.-traffic));
        alb*=mix(1.,clamp(.47+1.50*scan,.44,1.47),cover);
        alb=mix(alb,alb*vec3(.75,.88,.62),cover*smoothstep(.03,.18,surface.g-surface.r));
        N=normalize(N+vec3(slope.x,0.,slope.y)*cover*.27);
      }
      alb*=1.-campArea*(.24*wet+.20*campRoof);
      float campSoot=(1.-smoothstep(.52,1.03+.08*n2,length(uv)))*campArea;
      alb=mix(alb,vec3(.035,.025,.019)*(.64+.60*grit),.82*campSoot);
      vec2 bench=abs(uv-vec2(-1.3,2.25));
      float seatShade=(1.-smoothstep(.8,1.2,bench.x))*(1.-smoothstep(.05,.51,bench.y));
      campContact=max(.58*seatShade,.77*(1.-smoothstep(.53,.80,length(uv))));
      campPuddle=wet*wet*campArea*(1.-campRoof)*smoothstep(.52,.72,n2)*smoothstep(.80,.985,N.y);
      if(campPuddle>.005){
        vec2 tiled=uv*2.7,id=floor(tiled),centre=.25+.50*vec2(hash12(id),hash12(id+4.7));
        vec2 r=fract(tiled)-centre;
        float phase=fract(uCampRain.w*.78+hash12(id+7.12)),edge=length(r)-phase*.42;
        float ring=sin(edge*115.)*exp(-abs(edge)*40.)*(1.-phase)*uCampRain.z;
        N=normalize(N+vec3(r.x,0.,r.y)*ring*.19*campPuddle);
      }
    }
  }
  float ndl=max(dot(N,uSunDir),0.);
  vec2 clouds=cloudLightAt(vW-uCamPos,uSunDir,uMoonDir,vec2(uSunCol.r,uMoonCol.r))*solidLightAt(vW,N,uSunDir,uMoonDir);
  float skyVisibility=1.;
  if(uReliefSurvey.x>0.){
    bool moonlit=uMoonCol.r>uSunCol.r;
    vec2 visibility=coastalVisibility(vLP,vH,moonlit?uMoonDir:uSunDir);
    skyVisibility=visibility.x;
    clouds*=moonlit?vec2(1.,visibility.y):vec2(visibility.y,1.);
  }
  vec3 sunlight=uSunCol*clouds.x*(1.-.84*campShadow), moonlight=uMoonCol*clouds.y*(1.-.84*campShadow);
  vec3 lit=sunlight*ndl*.9+moonlight*max(dot(N,uMoonDir),0.)+diffuseSky(N,uSunDir,uAmbBot,uAmbTop)*(.9*skyVisibility);
  if(uStrike.w>.001)lit+=strikeSurfaceLight(N,vW);
  vec3 col=alb*lit;
  if(campArea>0.){
    col*=(1.-.30*campRoof)*(1.-campContact);
    vec3 toFire=uCampFire.xyz-vW;float d2=dot(toFire,toFire);
    vec3 fireLight=uCampGlow.rgb*(uCampFire.w+.14*uCampGlow.w)*campArea/(1.+d2);
    col+=alb*fireLight*(.12+.76*max(dot(N,toFire*inversesqrt(max(.01,d2))),0.));
    if(campPuddle>.005){
      vec3 R=reflect(-V,N);float fresnel=.035+.42*pow(1.-max(dot(N,V),0.),4.);
      col=mix(col,skyRadianceAt(skyProbeUV(R),2.1),campPuddle*fresnel);
      col+=fireLight*campPuddle*pow(max(dot(R,normalize(toFire)),0.),25.)*.34;
    }
  }
  if(tide>.001) col+=ledgeSky(N,V,tide)*(1.-beach*.8);
  if(wetMirror>.005){
    vec3 swR=reflect(-V,N);
    float swFr=.038+.62*pow(1.-clamp(dot(N,V),0.,1.),3.4);
    col+=skyRadianceAt(skyProbeUV(swR),mix(2.4,1.0,wetMirror))*swFr*wetMirror*smoothstep(-.06,.24,swR.y)*.42;
    col+=sunlight*pow(max(dot(reflect(-uSunDir,N),V),0.),112.)*.34*wetMirror*max(0.,uSunDir.y);
  }
  col+=sunlight*pow(max(dot(reflect(-uSunDir,N),V),0.),mix(20.,46.,tide))*(.04+.13*tide)*(1.-veg);
  // aerial perspective
  vec3 hd=normalize(vec3(-V.x,.015+max(-V.y,0.)*.5,-V.z));
  vec3 hor=skyCol(hd,false,false);
  // Polar marine haze stays near the apron on clear days. A real fog bank
  // still obscures the source mountains and the front as it moves ashore.
  float dryHeight=step(1.5,uWorldCoast)*smoothstep(5.,43.,vH)*(1.-smoothstep(.28,.70,uSkyFog));
  float clearUpland=step(.000001,uReliefSurvey.x)*(1.-smoothstep(.14,.65,uSkyFog));
  float air=.00012*(1.-.47*clearUpland)+uNeedleCoast*.00024*(1.-smoothstep(16.,58.,vH));
  float a=1.-exp(-dist*(air+.8*uFogDen*(1.-uPineCoast))*(1.-.85*dryHeight));
  col=mix(col,hor*.97,clamp(a,0.,.97));
  // Distance haze on the low reef receives the same bank light as the water
  // and sky immediately behind it. This also applies in the reflection pass.
  vec3 horizonFog=uFogCol;
  if(uCoastalBank.z>.002){
    vec3 salt=bankHorizon(-V)*.47+uFogCol*.89;
    horizonFog=mix(horizonFog,salt,uCoastalBank.z);
  }
  // The depth-resolved mist already supplies the near pine shore's fog path.
  float localMist=uPineCoast*uPineDawn*(1.-smoothstep(360.,760.,dist));
  if(uMythBank.x>.002){
    // A distant headland seen through rain takes its airlight from the same
    // bank behind it. The near reef retains its dark profile below the shelf.
    vec3 lowBank=skyRadianceAt(skyProbeUV(-V),3.);
    float rainPath=uMythBank.x*smoothstep(480.,6000.,dist);
    horizonFog=mix(horizonFog,lowBank*.84,rainPath);
    col=mix(col,lowBank*.78,rainPath*(1.-exp(-dist*.00040)));
  }
  col=mix(col,horizonFog,1.-exp(-dist*uFogDen*(1.-.63*localMist)*(1.-.52*dryHeight)));
  float rainPath=0.;
  offshoreView(-V,dist,0.,col,rainPath);
  o=vec4(col,uLandRange>0. ? dist : 1.);
}`;

/* ============================================================
   world: waves, weather & sky model, meshes, boat physics
   ============================================================ */

export { FS_ISL, FS_ISL_DEPTH, FS_ISL_RESOLVE, SHADED_IMAGE, VS_ISL };
