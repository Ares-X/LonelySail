import { vesselMaterial, pearlDeckMaterial, pearlCordMaterial } from '../vessels/materials.js';
import { junkShelter } from '../vessels/junk-geometry.js';
import { BOAT_SHADOW, CLOUD_LIGHT, LIGHTNING_LIGHT, PREC } from './sky.js';

/* ---------- boat / props ---------- */
const CLAW_OPENING = -1.53; // signed angle from the peak to the forward horn
const junkDeckWashSpan=3.2;
const coastMaterial={flightFeathers:7.25,pineNeedles:7.375,mangroveLeaves:7.4375,coastalScrub:7.46875,hillsideTrees:7.484375,talus:8.0625,coastalBed:8.09375,quayStone:8.3125,drownedStone:8.4375};
const pearlGlass = {sash:28, lantern:29};
const pearlFinish = {carved:30, bronze:32, shingle:33};
const farPierLens=3.25; // the second green light on the finished landing stage
const shoreCanvas=19.25; // dock awnings, postal sails and hand-sized signal flags
const pearlSideLamp = [2.27,6.44,-14.06];
const pearlMastMaterial = 34;
const wheelWood = {felloe:36, spoke:37};
// Mean albedo of the tarred hemp, shared by the tubes and the filtered sailing rig.
const pearlHemp = [.8439,.7395,.5916], pearlSheetTone = .15;
const pearlYardZ = .34;
// The same boat-space shear follows the mast, its sail corners and every
// standing and running rope span through colour, reflection and shadow.
const GLSL_RIG_FLEX = `
uniform vec4 uRigMastFrame[3],uRigMastBend[3],uRigFlexTransform;
vec2 rigMastBend(int i,float height){
  vec4 f=uRigMastFrame[i];
  float h=clamp((height-f.y)*f.z,0.,1.);
  return h*h*(2.-h)*uRigMastBend[i].xy;
}
vec2 rigFlexOffset(float z,float y){
  if(uRigFlexTransform.w<.5) return vec2(0.);
  if(uRigFlexTransform.w<1.5) return rigMastBend(0,y);
  if(uRigFlexTransform.w<2.5 || z<uRigMastFrame[1].x)
    return mix(rigMastBend(0,y),rigMastBend(1,y),smoothstep(uRigMastFrame[0].x,uRigMastFrame[1].x,z));
  return mix(rigMastBend(1,y),rigMastBend(2,y),smoothstep(uRigMastFrame[1].x,uRigMastFrame[2].x,z));
}
vec3 flexRigPoint(vec3 p){
  if(uRigFlexTransform.w<.5) return p;
  float c=uRigFlexTransform.x,s=uRigFlexTransform.y;
  vec2 d=rigFlexOffset(c*p.z-s*p.x+uRigFlexTransform.z,p.y);
  p.xz+=vec2(c*d.x-s*d.y,s*d.x+c*d.y);
  return p;
}`;
const VS_BOAT = PREC + GLSL_RIG_FLEX + `
layout(location=4) in vec2 aSleeveUV;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aCol; layout(location=3) in float aMat;
layout(location=5) in vec2 aBatten; // junk sail: batten centre height and rake
uniform mat4 uVP,uModel; uniform float uBillow,uLuff,uT,uRigKind,uBend,uFluke;
uniform vec2 uReef,uApparent,uCamXZ,uCanvasMetres,uGaskets,uSailSize; uniform vec3 uJib;
uniform vec3 uSailFlow; // signed twist, convected flutter phase, flow along the chord
uniform vec4 uGaffFoot,uGaffHead,uGaffShift;
float leechWave(float path){
  float phase=uSailFlow.y-6.6*path;
  return .74*sin(phase)+.26*sin(2.17*phase+.8);
}
// Offsets from the cut of a square sail. Use this same continuous surface
// for the silhouette and for the tangents passed to the lighting shader.
vec2 squareDrape(vec2 uv,float span,float x,out vec2 slope){
  float u=uv.x,v=uv.y,area=uReef.y,arc=4.*u*(1.-u),loose=1.-v;
  float mid=sin(3.14159*v),across=(u-.5)*uSailFlow.z;
  float belly=(.26+.74*arc)*mid+.32*arc*loose, shear=1.-.53*across;
  float draft=.37*span*uBillow/(.34+abs(uBillow));
  float looseEdge=mid*(.24+.76*abs(2.*u-1.))*(1.+1.1*across)+.32*loose*arc;
  float load=draft*sqrt(area),twist=sin(uSailFlow.x)*area;
  float depth=load*belly*shear-twist*x*mid;
  depth+=min(.32,.072*span)*uLuff*looseEdge*leechWave(across+.48*loose);
  depth+=(1.-area)*.105*arc*loose*sin(v*28.+u*2.);
  // Fullness between the head lashings runs out before the sheeted clews.
  float slack=1.-smoothstep(.08,.9,abs(uBillow)),phase=fract(uReef.x*.325);
  float fluteRate=3.65+.85*phase-.79*v;
  float flute=u*fluteRate+.24*sin(3.8*v+4.*phase)+.4108*v+phase;
  float ribs=sin(6.28318*flute)+.21*sin(12.56636*flute-.7);
  float cutDepth=min(uSailSize.x,uSailSize.y)*(uCanvasMetres.x>0.?.081:.064);
  float amplitude=cutDepth*(.60+.40*slack)*sqrt(area),hem=mid+.32*loose;
  depth+=amplitude*arc*hem*ribs;
  // Differentiate the pressure belly and the large hanging folds directly.
  // The fine edge flutter stays in the silhouette and the torn lips in aNor.
  float arcU=4.-8.*u,midV=3.14159*cos(3.14159*v);
  slope=load*(shear*vec2(arcU*(.74*mid+.32*loose),(.26+.74*arc)*midV-.32*arc)
                  -vec2(.53*uSailFlow.z*belly,0.));
  slope-=twist*vec2(uSailSize.x*mid,x*midV);
  float ribsD=6.28318*(cos(6.28318*flute)+.42*cos(12.56636*flute-.7));
  slope+=amplitude*(vec2(arcU*hem,arc*(midV-.32))*ribs+
    arc*hem*ribsD*vec2(fluteRate,.912*cos(3.8*v+4.*phase)+(.52-u)*.79));
  return vec2(.10*abs(draft)*arc*loose*area,depth);
}
vec3 gaffSurface(vec2 uv){
  float u=uv.x,v=uv.y,area=uReef.y,gathered=1.-area;
  vec2 foot=mix(uGaffFoot.xy,uGaffFoot.zw,u);
  vec2 head=mix(uGaffHead.xy+uGaffShift.xy,uGaffHead.zw+uGaffShift.zw,u);
  float stack=.115/max(.115,head.x-foot.x);
  float cuff=gathered*mix(1.,stack,smoothstep(0.,.12,area));
  float height=cuff*min(v/max(gathered,.0001),1.)+
    (1.-cuff)*clamp((v-gathered)/max(area,.0001),0.,1.);
  if(v>.9999) height=1.;
  float middle=sin(3.14159*height), chord=sin(3.14159*u);
  float freePart=smoothstep(-.012,.07,v-gathered);
  float draft=(pow(max(chord,0.),.88)*(1.21-.49*u)+.23*u*u*u)*middle;
  // Fan-shaped folds spread from the reinforced corners. The eyelet holds
  // a finite area flat; the folds broaden as they travel into the canvas.
  vec2 clew=vec2(1.-u+.12,v+.035), throat=vec2(u+.14,1.-v+.035);
  float ray=sin(13.*atan(clew.y,clew.x)+2.6*length(clew)+.35*sin(6.*v));
  float fan=ray*exp(-2.85*length(clew))+
    .70*sin(11.*atan(throat.y,throat.x)+2.7*length(throat))*exp(-2.75*length(throat));
  float tension=.089*fan*smoothstep(.01,.17,v)*smoothstep(.01,.15,1.-v);
  float flutter=uLuff*u*u*middle*.095*leechWave(u*uSailFlow.z+.32*v);
  // The spar holds each horizontal edge. Only the free leech can twist open.
  float spill=sin(uSailFlow.x)*(mix(foot.y,head.y,height)-mix(uGaffFoot.y,uGaffHead.y,height))*u*middle;
  float belly=freePart*(uBillow*.82*draft+tension*(1.+.4*abs(uBillow))+flutter+spill);
  // In light air the loose span hangs from the head lacing in long flutes.
  // As pressure takes up the slack the flutes flatten into the broad draft.
  float slack=(1.-smoothstep(.06,.57,abs(uBillow)))*freePart*chord*middle;
  float flute=sin(29.*u+4.5*height+.72*sin(height*5.+u*3.));
  belly+=.094*slack*flute;
  float folds=sin(35.*v+.72*sin(5.*u))+.21*sin(64.*v-9.*u);
  belly+=.135*gathered*(1.-freePart)*folds*(.15+.85*chord);
  return vec3(belly,mix(foot,head,height)-vec2(.125*slack,0.));
}
out vec3 vW,vN,vC; flat out float vM; out vec2 vWash; out vec2 vUV;
// Five longitudinal stations, packed as (damp wood, draining film) for each side.
uniform vec4 uHullWash[5]; uniform float uWashStation;
uniform vec4 uDeckWash[3]; // aft, waist, bow. Damp wood and film for port, then starboard.
void main(){
  vec3 p=aPos; vec3 n=aNor;
  vUV=aMat==${coastMaterial.pineNeedles} || aMat==${coastMaterial.mangroveLeaves} || aMat==${coastMaterial.coastalScrub} || aMat==${coastMaterial.hillsideTrees} ? aCol.xy : aPos.xz;
  vWash=vec2(-1.);
  bool washDeck=aMat==${vesselMaterial.washDeck}.;
  if(washDeck){
    float station=clamp(aPos.z/${junkDeckWashSpan},-1.,1.);
    vec4 wet=mix(uDeckWash[1],station<0.?uDeckWash[0]:uDeckWash[2],smoothstep(0.,1.,abs(station)));
    vWash=mix(wet.zw,wet.xy,smoothstep(-.7,.7,aPos.x));
    vUV=aPos.zx;
  }
  if(aMat==${vesselMaterial.forgedIron}.) vUV=vec2(aPos.z+aPos.x*.68,aPos.y-aPos.x*.54);
  if(aMat==${pearlFinish.carved}. || aMat==${pearlFinish.bronze}. || aMat==${pearlFinish.shingle}.) {
    // Oblique stock coordinates stay continuous across the cheeks of a carving,
    // the bent lip of a roof tile and all eight facets of a lamp.
    vUV=vec2(aPos.x+.43*aPos.z,aPos.y+.31*aPos.z-.19*aPos.x);
    // The main point light is the centre lantern. Bake the adjacent side
    // lantern's falloff into its fixed carvings; the flame intensity stays live.
    vec3 lamp=vec3(${pearlSideLamp.join(',')});
    lamp.x*=aPos.x<0.?-1.:1.;
    vec3 toLamp=lamp-aPos; float r2=dot(toLamp,toLamp);
    vWash.x=(.24+.76*abs(dot(aNor,toLamp)*inversesqrt(max(.001,r2))))/(1.+2.5*r2);
  }
  if(aMat==${vesselMaterial.oilskin}. || aMat==${vesselMaterial.skin}. || aMat==${shoreCanvas}){
    // Woven oilskin. The articulated sleeve carries its own rest coordinates.
    vUV=aSleeveUV.y>0. ? aSleeveUV : vec2(aPos.x*.87+aPos.z*.52,aPos.y+aPos.z*.38);
  }
  bool tarredSide=aMat==${vesselMaterial.tarredPlank}., tarredEnd=aMat==${vesselMaterial.tarredTransom}.;
  if(tarredSide || tarredEnd || aMat==5. || aMat==15. || aMat==${vesselMaterial.planking}. || aMat==${vesselMaterial.transom}. || aMat==${vesselMaterial.paintedPlank}.){
    // Grain follows the cut of the timber, across the transom and along the sides.
    if(tarredSide || aMat==${vesselMaterial.planking}.){
      float along=aPos.z*uWashStation;
      vUV=vec2(aPos.z,aPos.y-.18*max(0.,along)*max(0.,along)-.045*min(0.,along)*min(0.,along));
    } else vUV=tarredEnd || aMat==${vesselMaterial.transom}. || abs(aNor.z)>.88 ? aPos.xy : vec2(aPos.z,abs(aNor.y)>.72?aPos.x:aPos.y);
    if(tarredSide || tarredEnd || aMat==${vesselMaterial.planking}. || aMat==${vesselMaterial.transom}.){
      float station=clamp(2.+2.*aPos.z*uWashStation,0.,4.);
      int i=min(int(station),3);
      vec4 levels=mix(uHullWash[i],uHullWash[i+1],station-float(i));
      vWash=mix(levels.zw,levels.xy,smoothstep(-.39,.39,aPos.x))-aPos.y;
    }
  }
  if(aMat==${vesselMaterial.cabinTable}.)
    vUV=abs(aNor.y)>.72 ? aPos.zx : vec2(abs(aNor.x)>.72 ? aPos.z : aPos.x,aPos.y);
  if(aMat==${vesselMaterial.cabinBrass}. || aMat==${vesselMaterial.cabinLeather}.)
    vUV=vec2(aPos.x+.38*aPos.z,aPos.y+.32*aPos.z);
  bool canvas=aMat>.5 && aMat<1.5;
  if(aMat==${vesselMaterial.reedMat}.) vUV=aCol.xy;
  // Felloe grain follows the ring. The grain of each turned handle runs out along its spoke.
  if(aMat==${wheelWood.felloe}.) vUV=vec2(aPos.x+.63*aPos.y,length(aPos.xy)+.58*aPos.z);
  if(aMat==${wheelWood.spoke}.){
    float a=floor(atan(aPos.x,aPos.y)/.78539816+.5)*.78539816;
    vUV=vec2(dot(aPos.xy,vec2(sin(a),cos(a))),dot(aPos.xy,vec2(cos(a),-sin(a)))+.65*aPos.z);
  }
  if(aMat==${vesselMaterial.cabinPane}.) vUV=aPos.xy;
  if(aMat==${vesselMaterial.uprightBoard}.) vUV=abs(aNor.y)>.72 ? aPos.xz : abs(aNor.x)>.72 ? aPos.yz : aPos.yx;
  if(aMat==${vesselMaterial.towerPaint}.){
    // The shaft is measured round its arc and up its height. The cottage,
    // plinth and roofs take the metres of whichever wall they face, lifted a
    // hundred metres so the shaft's damp foot and gallery streaks leave them alone.
    vUV=length(aPos.xz)<2.6 && aPos.y>.2 ? vec2(atan(aPos.z,aPos.x)*2.3,aPos.y)
      : abs(aNor.y)>.6 ? vec2(aPos.x,aPos.z+100.) : abs(aNor.x)>.6 ? vec2(aPos.z,aPos.y+100.) : vec2(aPos.x,aPos.y+100.);
  }
  // Sail vertices carry the chord and hoist fractions. Bamboo battens move with
  // the hard sail; the booms and square yards keep their section when reefed.
  if(uRigKind==5.){
    // Each head corner follows the rigid gaff. Slack cloth collects in
    // pleats along the boom while the exposed upper panels keep their cut.
    vec2 uv=canvas?aCol.xy:vec2(0.);
    if(!canvas){
      uv.x=clamp((p.z-uGaffFoot.y)/(uGaffFoot.w-uGaffFoot.y),0.,1.);
      for(int i=0;i<2;i++){
        vec2 foot=mix(uGaffFoot.xy,uGaffFoot.zw,uv.x);
        vec2 head=mix(uGaffHead.xy,uGaffHead.zw,uv.x);
        uv.y=clamp((p.y-foot.x)/(head.x-foot.x),0.,1.);
        vec2 left=mix(uGaffFoot.xy,uGaffHead.xy,uv.y);
        vec2 right=mix(uGaffFoot.zw,uGaffHead.zw,uv.y);
        uv.x=clamp((p.z-left.y)/(right.y-left.y),0.,1.);
      }
    }
    float u=uv.x, v=uv.y;
    vec2 foot=mix(uGaffFoot.xy,uGaffFoot.zw,u), head=mix(uGaffHead.xy,uGaffHead.zw,u);
    if(canvas || aMat==${vesselMaterial.boltRope}.){
      vec3 surface=gaffSurface(uv);
      p+=surface-vec3(0.,mix(foot,head,v));
      if(canvas){
        vUV=uv;
        float du=u>.996?-.003:.003, dv=v>.996?-.003:.003;
        vec3 tu=(gaffSurface(uv+vec2(du,0.))-surface)/du;
        vec3 tv=(gaffSurface(uv+vec2(0.,dv))-surface)/dv;
        n=normalize(cross(tu,tv)+vec3(.000001,0.,0.));
      }
    } else if(v>.955) p.yz+=mix(uGaffShift.xy,uGaffShift.zw,u);
    else if(v>.045) p.yz+=gaffSurface(uv).yz-mix(foot,head,v);
  } else if(uRigKind==4.){
    // Both yards pivot on the same throat lashing. Reef by closing their
    // angle, leaving each spar straight, with both hems still stitched to it.
    float across=canvas?aCol.x:(aMat==16.?1.:0.);
    float turn=${CLAW_OPENING}*(1.-uReef.y)*across;
    mat2 fold=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
    vec2 throat=vec2(uReef.x,uJib.x);
    p.yz=throat+fold*(p.yz-throat); n.yz=fold*n.yz;
    if(canvas){
      vUV=vec2(aPos.z-throat.y,aPos.y-throat.x);
      float freedom=sin(3.14159*across)*smoothstep(.015,.50,aCol.y);
      float edgeWave=leechWave(across*uSailFlow.z+.54*aCol.y);
      p.x+=freedom*(uBillow*.57*(.30+.70*sin(2.36*aCol.y))+.088*uLuff*aCol.y*edgeWave
                   +sin(uSailFlow.x)*(p.z-throat.y)*aCol.y);
      p.x+=freedom*.055*(1.-uReef.y)*sin(across*35.);
    } else vUV=vec2(aPos.z,aPos.x*.46+aPos.y);
  } else if(canvas || uRigKind==3.){
    float u=aCol.x, v=aCol.y, area=uReef.y, gather=1.-area;
    float hoist=mix(.035,1.,area);
    if(uRigKind==3.){
      // Battens slide down the mast and fan shut without shortening.
      p.y=uReef.x+(aBatten.x-uReef.x)*hoist+(p.y-aBatten.x);
      p.z*=sqrt(1.+aBatten.y*aBatten.y*(1.-hoist*hoist));
    } else if(uRigKind!=1.) p.y=uReef.x+(p.y-uReef.x)*hoist;
    if(canvas){
      vUV=aCol.xy;
      float arc=4.*u*(1.-u);
      if(uRigKind==2.){
        // The head and clews are tied down. The loose leeches and middle of a
        // broad square course can bow much farther than those of a narrow topsail.
        float loose=1.-v;
        vec2 depthSlope;
        p.yz+=squareDrape(vec2(u,v),aCol.z,aPos.x,depthSlope);
        // The normal of the cut includes scallops, raised lips and the original
        // wrinkles. Add the wind deformation's two tangents before interpolation.
        if(area>.88 && abs(aNor.z)>.04){
          vec2 size=max(vec2(.01),uSailSize*vec2(1.,hoist));
          n=normalize(vec3(aNor.xy/aNor.z-depthSlope/size,1.));
        }
        if(uCanvasMetres.x>0.){
          float phase=fract(uReef.x*.325);
          if(gather>.0001){
            // Bring part of the original cloth up to the head. It pleats
            // under the yard in scallops between the tied rope gaskets.
            float free=max(.08,1.-.92*gather);
            float bunchedV=clamp((v-free)/(1.-free+.00001),0.,1.);
            float exposed=clamp(1.-v/free,0.,1.);
            p.y=uReef.x+(p.y-uReef.x)*exposed/max(.0001,1.-v);
            float span=u*uGaskets.x, bay=fract(span);
            float offset=.20*sin(floor(span)*2.33+phase*5.3);
            float pocket=pow(max(sin(3.14159*(bay+offset*bay*(1.-bay))),0.),.70);
            float fullness=pocket*(.81+.26*sin(floor(span)*1.97+phase*4.));
            float depth=uGaskets.y*(.16+.84*fullness)*gather;
            float loop=sin(3.14159*bunchedV);
            float fold=sin(9.42478*bunchedV+1.9*pocket+.45*sin(span*2.));
            p.x=mix(p.x,(u-.5)*uCanvasMetres.x,gather*(1.-exposed));
            p.y-=depth*loop*(1.+.085*fold);
            p.z=mix(p.z,aPos.z,smoothstep(free-.045*gather,free,v));
            p.z+=depth*(.52*sin(6.28318*bunchedV)+.23*loop*fold);
          }
        }
      } else {
        float luffZ=uJib.y*v, chord=p.z-luffZ;
        if(uRigKind==1.){
          // Furl along the forestay. The tack and head stay attached at all areas.
          float alongStay=mix(uReef.x,uJib.z,v);
          p.y=mix(alongStay,p.y,area);
          chord*=area;
          p.x=p.x*area+.04*gather*(1.-v)*sin(6.28318*u);
          chord+=.04*gather*(1.-v)*(cos(6.28318*u)-1.);
        }
        float freedom=1.-aCol.z;
        float leech=smoothstep(0.,.28,u)*smoothstep(.07,.25,abs(chord))*v*v;
        float twist=uJib.x+uSailFlow.x*leech*freedom;
        float mid=sin(3.14159*v);
        float draft=arc*(1.32-.70*u)*(.18*(1.-v)+.82*mid);
        float flutter=.112*u*u*mid*uLuff*leechWave(u*uSailFlow.z+.39*v);
        // A batten stays straight while the short cloth panels form deeper pockets.
        float pocket=uRigKind==3.?1.55:.76;
        float flex=freedom*(uBillow*pocket*draft+flutter);
        if(uRigKind==3.){
          // Each batten takes the load along its full span. Only the canvas
          // between spars can pocket; pressure reverses when the sail gybes.
          float bay=fract(v*6.);
          float round=sin(3.14159*bay)*(1.18-.36*bay);
          flex+=.047*uSailSize.y*uBillow*arc*round;
        }
        if(uRigKind==1. && uCanvasMetres.x>0.){
          // Bias folds radiate from the free clew of the triangular sail.
          // They fade into the head and the fixed stay as the sheet comes in.
          float ray=atan(v,.14+1.-u);
          float ridge=sin(16.*ray+2.*v)+.22*sin(27.*ray-.75);
          float clothDepth=min(uCanvasMetres.x,uCanvasMetres.y)*.089;
          flex+=clothDepth*arc*(1.-v)*(.18+.82*mid)*ridge*area;
        }
        if(uRigKind==0.) flex+=gather*.09*arc*sin(v*32.);
        float localX=p.x+flex;
        p.x=cos(twist)*localX+sin(twist)*chord;
        p.z=luffZ-sin(twist)*localX+cos(twist)*chord;
      }
    }
  }
  if(aMat==${vesselMaterial.boltRope}. && uRigKind==2. && uCanvasMetres.x>0.){
    vec2 spar=vec2(uReef.x+.035,${pearlYardZ});
    p.yz=mix(spar,p.yz,1.-uReef.y);
  }
  if(aMat==14.){
    // aNor stores distance along the pennant, cloth length, and hem fraction.
    float t=aNor.x, len=aNor.y, hem=aNor.z;
    float breeze=length(uApparent), extension=breeze/sqrt(breeze*breeze+3.);
    vec2 flow=uApparent/max(breeze,.01);
    float phase=uT*8.1-t*(6.+min(breeze,12.)*.32)+.7*hem;
    float slack=sqrt(max(0.,1.-extension*extension));
    float wave=(sin(phase)+.26*sin(2.3*phase))*.075*t*t*len*extension;
    p.z+=t*len;
    p.xz+=flow*t*len*extension+vec2(flow.y,-flow.x)*wave;
    // A calm flag folds against its halyard; leave some body to the drape.
    p.z-=.09*len*t*slack;
    p.y-=len*t*slack*(.65+.32*t); n=vec3(1.,0.,0.);
  }
  if(aMat>5.5&&aMat<6.5){ // whale body flex
    float zt=max(-p.z-1.,0.);
    p.y+=uBend*zt*zt*.035+uFluke*smoothstep(4.,7.6,-p.z)*(-p.z-4.)*.35;
  }
  vec4 w=uModel*vec4(flexRigPoint(p),1.);
  vW=w.xyz; vN=mat3(uModel)*n; vC=aCol; vM=washDeck || (uRigKind==4. && aMat==16.) ? 15. : aMat;
  if(aMat==${vesselMaterial.boltRope}.) vM=2.;
  vec2 rel=w.xz-uCamXZ; w.y-=dot(rel,rel)*7.848e-8;
  gl_Position=uVP*w;
}`;
// Damp ledges and their reflection use the same island-local metres as the rock mesh.
const COASTAL_STONE = `
uniform highp sampler2DArray uCoastSurface;
uniform bool uSurfaceReady;
uniform float uBreakerReach;
float stoneHash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float stoneNoise(vec2 p){
  vec2 cell=floor(p), t=fract(p); t=t*t*(3.-2.*t);
  return mix(mix(stoneHash(cell),stoneHash(cell+vec2(1,0)),t.x),mix(stoneHash(cell+vec2(0,1)),stoneHash(cell+1.),t.x),t.y);
}
float wetLedge(vec2 local,float height,float up,float grain){
  if(height>1.6+uBreakerReach) return 0.;
  float pools=stoneNoise(local*.32+vec2(.43,-.56)*grain);
  float drain=height+.35*grain-.50*pools-.27*max(0.,up);
  return 1.-smoothstep(.08,.69+uBreakerReach,drain);
}
// Beds cross the crown, vault and low shelves at the same elevation.
// The lip thins out on exposed faces, leaving pale carbonate between beds.
float limestoneBeds(vec2 local,float height,vec3 normal,inout vec3 albedo){
  float strike=dot(local,vec2(.91,.413));
  vec2 face=vec2(strike,height+.24*dot(local,vec2(-.413,.91)));
  float warp=stoneNoise(face*.23), grain=stoneNoise(face*vec2(1.1,1.8)+.73*warp);
  float course=.68*height+.080*strike+.72*warp+.17*grain;
  float layer=floor(course), edge=abs(fract(course)-.46);
  float span=fwidth(course), resolve=1.-smoothstep(.24,.66,span);
  float split=stoneNoise(vec2(strike*.49,layer*1.43)+warp*.41);
  float lip=(1.-smoothstep(.022,.11+min(span,.15),edge))*resolve*smoothstep(.29,.65,split);
  float seam=abs(fract(strike*.29+.12*face.y+.82*stoneHash(vec2(layer,6.2))+.24*grain)-.48);
  float fault=(1.-smoothstep(.024,.12+min(fwidth(seam),.16),seam))*resolve*smoothstep(.46,.77,warp+.23*grain);
  float tone=(.5-stoneHash(vec2(layer,3.7)))*resolve*smoothstep(.02,.19,min(fract(course),1.-fract(course)));
  float gravel=(grain-.5)*(1.-smoothstep(.40,1.4,fwidth(face.x)+fwidth(face.y)));
  float rub=stoneNoise(face*vec2(.59,.72)+vec2(.84,.54)*warp);
  float slip=smoothstep(.50,.72,rub+.19*(grain-.5));
  albedo*=(.89+.28*tone+.44*gravel+.21*slip-.36*lip-.39*fault)
          *mix(vec3(1.),vec3(.87,.77,.68),.48*smoothstep(.43,.76,split+.26*tone));
  // Fractured limestone exposes bedding on the walls and a weathered scan on
  // the roof. Each uses metres in its own plane, including inside the tunnel.
  float chips=.46;
  if(uSurfaceReady){
    vec3 w=normal*normal;w*=w;w/=max(.0001,dot(w,vec3(1.)));
    vec2 dip=vec2(.12*height+.53*warp,-.07*height+.81*warp);
    vec2 capUV=mat2(.91,-.415,.415,.91)*local/17.5+dip*.066;
    vec2 xUV=vec2(local.y+.55*warp,height-.085*local.y)/6.7;
    vec2 zUV=vec2(local.x+.81*warp,height+.13*local.x)/6.7;
    vec3 cap=texture(uCoastSurface,vec3(capUV,0.)).rgb;
    vec3 faceX=texture(uCoastSurface,vec3(xUV,1.)).rgb;
    vec3 faceZ=texture(uCoastSurface,vec3(zUV,1.)).rgb;
    vec3 scan=cap*w.y+faceX*w.x+faceZ*w.z;
    chips=dot(scan,vec3(.21,.72,.07));
    float patina=smoothstep(.36,.71,.51*warp+.24*split+.25*chips);
    vec3 marl=mix(vec3(.69,.70,.67),vec3(1.03,.93,.76),patina);
    albedo*=marl*(.49+.86*chips+.23*grain);
  }
  // Keep this height independent of screen derivatives: the caller takes
  // its surface gradient to bend the light across a fractured face.
  return .12*warp+.11*slip+.037*(grain-.5)+.22*chips-.028*fault;
}
vec3 ledgeSky(vec3 normal,vec3 view,float wet){
  vec3 r=reflect(-view,normal);
  vec2 uv=vec2(atan(r.x,r.z)/6.2831853+.5,asin(clamp(r.y,0.,1.))/1.5707963);
  float rim=pow(1.-max(dot(normal,view),0.),3.);
  return skyRadianceAt(uv,3.6)*wet*(.025+.21*rim)*smoothstep(-.2,.32,r.y);
}`;
// A warm horizon lights upright faces from one side.
const SURFACE_LIGHT = `
uniform vec3 uHorizonBias;
vec3 diffuseSky(vec3 n,vec3 sun,vec3 lower,vec3 upper){
  vec3 base=mix(lower,upper,.5+.5*n.y);
  return max(.53*base,base+uHorizonBias*dot(n.xz,sun.xz));
}
vec3 strikeSurfaceLight(vec3 n,vec3 point){
  vec3 delta=lightningDelta(point);
  vec3 strike=delta/max(length(delta),1.);
  return 2.5*lightningIrradiance(delta)*vec3(.54,.66,.86)*(.10+.68*max(dot(n,strike),0.)+.10*max(n.y,0.));
}`;
const GLSL_ISLAND_RELIEF = `
uniform sampler2D uIslandReliefMap;
uniform sampler2D uLastReliefMap;
uniform vec2 uReliefBlend; // previous UV scale and refinement progress
uniform vec4 uReliefSurvey; // UV per metre, normal sampling distance, decoded minimum and range in metres
float islandReliefHeight(vec2 lp){
  vec2 encoded=textureLod(uIslandReliefMap,.5+lp*uReliefSurvey.x,0.).rg;
  if(uReliefBlend.y<1.)
    encoded=mix(textureLod(uLastReliefMap,.5+lp*uReliefBlend.x,0.).rg,encoded,uReliefBlend.y);
  return uReliefSurvey.z+uReliefSurvey.w*dot(encoded,vec2(256./257.,1./257.));
}
`;
const GLSL_COAST_LIGHT = GLSL_ISLAND_RELIEF + `
// Horizon angles from the same elevation survey that shapes the coast.
// Distance is in terrain metres. Elevated crowns and boulders can see
// over a ridge which still shades the ground below.
float terrainHorizon(vec2 site,float height,vec2 ray,float reach){
  float elevation=islandReliefHeight(site+ray*reach);
  return (elevation-height)/reach;
}
vec2 coastalVisibility(vec2 site,float height,vec3 light){
  float cell=uReliefSurvey.y, span=1./uReliefSurvey.x;
  float base=max(height,islandReliefHeight(site))+.16*cell;
  float aperture=0.;
  const vec2 first=vec2(.93,.37);
  vec2 dir=first;
  for(int i=0;i<4;i++){
    float near=terrainHorizon(site,base,dir,max(cell*1.7,span*.013));
    float far=terrainHorizon(site,base,dir,max(cell*4.,span*.073));
    float slope=max(0.,max(near,far));
    aperture+=slope*inversesqrt(1.+slope*slope);
    dir=vec2(-dir.y,dir.x);
  }
  float sky=clamp(1.-.31*aperture,.37,1.);
  float horizontal=length(light.xz), sun=1.;
  if(light.y>-.02 && horizontal>.02){
    vec2 ray=light.xz/horizontal;
    float run=max(cell*1.3,span*.0055);
    float horizon=-1.;
    for(int i=0;i<7;i++){
      horizon=max(horizon,terrainHorizon(site,base,ray,run));
      run*=2.08;
    }
    float clearance=light.y/horizontal-horizon;
    sun=smoothstep(-.055,.078,clearance);
  }
  return vec2(sky,sun);
}
`;
const FS_BOAT = PREC + BOAT_SHADOW + CLOUD_LIGHT + LIGHTNING_LIGHT + COASTAL_STONE + SURFACE_LIGHT + GLSL_COAST_LIGHT + `
in vec3 vW,vN,vC; flat in float vM; in vec2 vWash; in vec2 vUV;
uniform vec3 uCamPos,uSunDir,uSunCol,uMoonDir,uMoonCol,uAmbTop,uAmbBot,uFogCol,uLanternPos,uLanternCol;
uniform vec4 uSecondLamp,uShelterLight; uniform vec3 uWaterCol;
uniform float uReflectionPass,uFogDen,uLanternOn,uWet,uClothSeed,uRigKind,uPineDawn,uWhaleGlow; uniform vec3 uCanvasColor; uniform vec2 uCanvasMetres,uReef,uSailSize;
uniform mat4 uModel; uniform float uT;
out vec4 o;
// Signed distance in cloth coordinates to an off-square piece of sailcloth.
float patchEdge(vec2 uv,vec2 centre,vec2 halfSize,float skew){
  vec2 p=uv-centre;
  p+=vec2(skew*p.y,-.35*skew*p.x);
  vec2 q=abs(p)-halfSize;
  return max(q.x,q.y);
}
// The reflection field is rendered by the game's sky. Below the horizon a
// glossy board faces water, so a downward ray should not return bright sky.
vec3 wetTimberLight(vec3 N,vec3 V,float film,bool hull){
  vec3 ray=reflect(-V,N);
  vec3 sky=skyRadianceAt(skyProbeUV(ray),mix(3.2,1.15,film));
  if(hull){
    // At the wet flank a downward ray sees the local sea and a grazing
    // ray sees reflected horizon light. Its colour follows the weather.
    float horizon=smoothstep(-.86,-.06,ray.y);
    vec3 water=mix(uWaterCol*(uAmbTop+.28*uSunCol*max(0.,uSunDir.y)),sky,.09+.32*horizon);
    vec3 reflected=mix(water,sky,smoothstep(-.38,.22,ray.y));
    float fresnel=.058+.64*pow(clamp(1.-dot(V,N),0.,1.),2.7);
    return reflected*fresnel*film;
  }
  vec3 env=mix(uAmbBot*.35,sky,smoothstep(-.25,.12,ray.y));
  float fresnel=.028+.46*pow(1.-clamp(dot(V,N),0.,1.),3.8);
  return env*fresnel*film;
}
// Water sheets break into vertical rivulets as they drain; the wood beneath
// stays saturated. Distances are in hull metres, stable under world rebasing.
vec3 hullMoisture(vec2 uv,float grain){
  float path=stoneNoise(uv*vec2(5.6,.83));
  vec2 drain=uv*vec2(20.,3.4)+vec2(1.8*path+.74*grain,.49*grain);
  float aa=max(fwidth(drain.x),fwidth(drain.y));
  float thread=smoothstep(.45,.72,stoneNoise(drain))*(1.-smoothstep(.27,.78,aa));
  float reach=.12*(path-.5)+.065*(grain-.5);
  float damp=smoothstep(-.13,.095,vWash.x+reach);
  float film=smoothstep(-.105,.155,vWash.y+.56*reach-.034+.071*thread);
  float trails=smoothstep(-.070,.22,vWash.y+reach+.095)*thread;
  film=max(film*(.82+.14*path),.39*trails)*damp;
  // Rain replenishes exposed side planks; gravity leaves narrow runs
  // between softer patches as the rain eases.
  damp=max(damp,uWet*(.77+.23*path));
  film=max(film,uWet*(.35+.36*uWet+.20*thread+.09*path));
  return vec3(damp,film,.00055*thread*film);
}
vec3 lampRadiance(vec3 delta,float power,vec3 N,vec3 V,vec3 alb,float gloss,float specK){
  float d2=dot(delta,delta);
  vec3 incoming=delta*inversesqrt(max(.0001,d2));
  float ndl=max(dot(N,incoming),0.);
  float diffuse=1.45*ndl+.16;
  float grazing=pow(1.-clamp(dot(N,V),0.,1.),3.4);
  float specular=(.55*specK+.045+.18*grazing)*pow(max(dot(N,normalize(V+incoming)),0.),max(gloss,14.))*ndl;
  return uLanternCol*(power/(.48+.84*d2))*(alb*diffuse+specular);
}
// Soft occlusion at the feet of the fittings, in tabletop metres.
float tableContact(vec2 p,vec2 centre,vec2 size){
  vec2 delta=(p-centre)/size;
  return exp(-2.25*dot(delta,delta));
}
void main(){
  if(uReflectionPass>.5 && vW.y<0.) discard;
  vec3 N=normalize(vN);
  if((vM>.5&&vM<1.5 && uRigKind!=5.) || vM==14.){
    vec3 face=normalize(cross(dFdx(vW),dFdy(vW)));
    // At the yard the gathered bundle can turn back on itself. Keep those
    // deep folds, then blend into the rounded belly as the sail is set.
    N=uRigKind==2. ? normalize(mix(face,faceforward(N,-face,N),smoothstep(.88,.98,uReef.y))) : face;
  }
  vec3 V=normalize(uCamPos-vW);
  if(dot(N,V)<0.) N=-N;
  float vaultShade=0.; vec2 vaultLight=vec2(1.);
  vec3 alb=vC; float gloss=24., specK=.25, trans=0., relief=0., timberFilm=0., hullFilm=0., envK=-1.; vec3 emit=vec3(0.);
  bool rubbedOak=vM==${wheelWood.felloe}. || vM==${wheelWood.spoke}.;
  if(vM>.5 && vM<1.5 && uRigKind==4.){
    // Palm strips are plaited into mats, then the mats are lapped and stitched
    // together. The pattern is measured across the expanded fan, before reefing.
    vec2 loom=mat2(.985,-.174,.174,.985)*vUV;
    vec2 panel=loom*vec2(1.04,1.40);
    panel.x+=.47*floor(panel.y)+.028*sin(loom.y*8.);
    float hand=stoneHash(floor(panel)+7.2), wear=stoneNoise(loom*3.5+2.*hand);
    vec2 edge=abs(fract(panel+.5)-.5);
    float lap=1.-smoothstep(.004,.016+clamp(max(fwidth(panel.x),fwidth(panel.y)),0.,.038),min(edge.x,edge.y));
    // The strips in a plaited mat cross on the bias. Their cut ends stop at
    // the sewn edge; successive pieces need not share exactly the same grain.
    float angle=.68+.24*(hand-.5), ca=cos(angle), sa=sin(angle);
    vec2 bias=mat2(ca,-sa,sa,ca)*loom;
    vec2 reed=(bias+vec2(.009*sin(bias.y*7.+hand*8.),.013*sin(bias.x*5.+wear)))*vec2(25.,29.);
    vec2 visible=1.-smoothstep(vec2(.18),vec2(.66),fwidth(reed));
    vec2 plait=cos(reed*6.28318)*visible;
    float over=mod(floor(reed.x)+floor(reed.y),2.);
    float crossing=mix(plait.x,plait.y,over), split=stoneNoise(loom*vec2(58.,15.));
    float band=stoneHash(vec2(floor(reed.x),floor(panel.y)))-.5;
    float reefWear=stoneNoise(loom*vec2(3.3,6.2)+.78*wear);
    float foxing=stoneNoise(loom*vec2(1.9,3.7)+2.*reefWear);
    float fibre=.30+.15*hand+.39*reefWear+.30*foxing+.22*crossing+.19*band*visible.x+.16*(split-.5);
    alb=uCanvasColor*fibre*mix(1.,.76,lap);
    alb=mix(alb,alb*vec3(1.18,1.11,.81),wear*.39);
    // The top mat covers the cut ends of the one below. Light picks up
    // its folded lip and the diagonal plait before dying in the overlap.
    float alongLap=fract(panel.y);
    float hem=1.-smoothstep(.018,.045,min(vC.x,1.-vC.x)*vC.y);
    float overlap=1.-smoothstep(.018,.085,alongLap);
    float binding=1.-smoothstep(.008,.022+min(fwidth(panel.y),.035),abs(alongLap-.048));
    float whip=.5+.5*cos(85.*loom.x+vC.y*15.);
    alb*=1.-.18*overlap-.15*hem;
    alb+=uCanvasColor*.16*binding*whip*(1.-smoothstep(.025,.065,fwidth(loom.x)));
    relief=.014*overlap+.012*hem+.0018*crossing;
    gloss=4.; specK=.012; trans=(.29+.38*wear+.10*split)*(1.-.5*lap)*(1.-.61*overlap)*(1.-.55*hem)*(1.-.46*uWet);
  } else if(vM>.5 && vM<1.5 && uCanvasMetres.x>0.){
    // Measured in the unreefed cloth: bolt widths, selvedges and sailmaker's
    // stitches keep their size from the lower courses to the topgallants.
    vec2 uv=vUV, metres=uv*uCanvasMetres, seed=vec2(uClothSeed,-.73*uClothSeed);
    // The staysail narrows toward the head. Fixed-width bolts terminate at
    // the leech; measuring the local chord keeps the weave at its true scale.
    if(uRigKind==1.) metres.x*=1.-uv.y;
    float bleach=stoneNoise(metres*vec2(.68,.41)+seed);
    float slub=stoneNoise(metres*vec2(15.,2.7)+seed);
    float boltWidth=.74+.15*stoneHash(seed);
    float bolt=metres.x/boltWidth+.18*(uv.y-.5)+.022*(bleach-.5);
    float piece=floor(bolt), stock=stoneHash(vec2(piece,uClothSeed));
    float lengthOfCut=2.75+2.6*stock;
    float along=(metres.y+.14*fract(bolt)+5.8*stock)/lengthOfCut;
    float cutStock=stoneHash(vec2(piece+31.*floor(along),uClothSeed+17.));
    float seam=min(fract(bolt),1.-fract(bolt))*boltWidth;
    float crossSeam=min(fract(along),1.-fract(along))*lengthOfCut;
    float widthAtHeight=uCanvasMetres.x*(uRigKind==1. ? 1.-uv.y : 1.);
    float outer=min(min(metres.x,widthAtHeight-metres.x),min(metres.y,uCanvasMetres.y-metres.y));
    float seamDistance=min(min(seam,crossSeam),outer);
    float pixel=max(fwidth(metres.x),fwidth(metres.y));
    float aa=max(.002,min(pixel,.12));
    float lap=(1.-smoothstep(.011,.028+.55*aa,seamDistance))*(1.-smoothstep(.08,.22,pixel));
    // A skewed palm-sized to half-bolt repair crosses the old bolt seam.
    vec2 centre=uCanvasMetres*vec2(.24+.50*stoneHash(seed),.28+.44*stoneHash(seed+7.));
    vec2 halfCut=min(vec2(.49,.38),uCanvasMetres*vec2(.12,.10));
    float cut=patchEdge(metres,centre,halfCut+.010*(slub-.5),.13-.27*stoneHash(seed+5.));
    float repair=1.-smoothstep(-aa,aa,cut);
    float edge=min(abs(cut+.030),seamDistance);
    float stitch=(1.-smoothstep(.003,.008+aa,abs(edge-.014)))*(.48+.52*cos(6.28318*(metres.y+metres.x)/.048));
    stitch*=1.-smoothstep(.013,.045,pixel);
    // Pressure and the pull from the corner cringles have abraded the dye.
    float corner=min(uv.x,1.-uv.x);
    float doubler=1.-smoothstep(.88,1.03,corner*uCanvasMetres.x/1.02+metres.y/1.18);
    // A replacement length runs from selvedge to selvedge up to its scarf.
    // The oldest exposed stock has lost most of its black dressing; a fresh
    // overlap stays dark and thick even when the sun is behind the sail.
    float oldCut=smoothstep(.78,.96,cutStock);
    float weathered=stoneNoise(metres*vec2(.26,.42)+seed*.5+bleach*.8);
    float chafe=smoothstep(.30,.82,weathered*.60+bleach*.40);
    float thin=smoothstep(.35,.88,.32*slub+.38*chafe+.30*stock)*(1.-repair)*(1.-doubler);
    float body=.78+.50*stock+.33*(bleach-.5)+.12*(slub-.5);
    alb=uCanvasColor*body*mix(vec3(.85,.92,1.00),vec3(1.26,1.14,.96),chafe);
    alb+=vec3(.021,.022,.020)*chafe;
    alb=mix(alb,vec3(.133,.118,.099)*(.61+.59*chafe),oldCut*(.67+.27*bleach));
    alb=mix(alb,uCanvasColor*vec3(.63,.65,.69)*(.82+.32*slub),repair);
    alb*=1.-.34*lap-.23*doubler;
    alb+=vec3(.023,.022,.020)*stitch+vec3(.012,.013,.014)*thin;
    vec2 yarn=metres*vec2(42.,55.)+.21*slub;
    vec2 resolved=1.-smoothstep(vec2(.18),vec2(.62),fwidth(yarn));
    vec2 ridges=resolved*cos(yarn*6.28318);
    alb*=1.+.042*ridges.x+.027*ridges.y;
    // A lifted lap has a narrow lit shoulder on one side. Derivatives
    // keep the relief on the same side when the sail is viewed from astern.
    // Stitch tension puckers the cloth on both sides of the lap, strongest
    // between stitches and falling away before the middle of the next bolt.
    float pucker=exp(-seam*13.)*sin(metres.y*9.+stock*3.)*(1.-smoothstep(.06,.24,pixel));
    float relief=.0075*lap+.0055*repair+.014*pucker+.00032*(ridges.x+ridges.y);
    vec3 du=dFdx(vW), dv=dFdy(vW), across=cross(dv,N), up=cross(N,du);
    float det=dot(du,across);
    N=normalize(max(abs(det),1e-8)*N-sign(det)*(across*dFdx(relief)+up*dFdy(relief)));
    gloss=4.; specK=.0009+.0011*thin;
    trans=(.09+1.39*thin+.21*oldCut)*(1.-.76*lap)*(1.-.88*repair)*(1.-.77*doubler)*(1.-.64*uWet);
  } else if(vM>.5&&vM<1.5){ // canvas sail
    vec2 uv=vUV, seed=vec2(uClothSeed,-1.73*uClothSeed);
    float age=stoneNoise(uv*vec2(3.7,4.8)+seed);
    float mottling=stoneNoise(uv*vec2(13.,16.)+2.2*age+seed);
    float wick=stoneNoise(uv*vec2(41.,10.)+mottling*2.3+seed);
    float bloom=stoneNoise(uv*vec2(66.,71.)+seed);
    float hemDist=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
    float hem=1.-smoothstep(.008,.02+fwidth(hemDist),hemDist);
    // Canvas is cut from long bolts. Only the overlapped, double-stitched
    // selvedges interrupt a width of fabric, with no transverse tile pattern.
    float strips=uv.x*(4.1+.75*uv.y)-.42*uv.y+.025*(age-.5);
    if(uRigKind==3.) strips+=.38*mod(floor(uv.y*6.),2.);
    float seamDist=abs(fract(strips+.5)-.5);
    float lap=1.-smoothstep(.015,.047+fwidth(strips),seamDist);
    lap*=1.-smoothstep(.045,.20,fwidth(strips));
    float stripTone=stoneHash(vec2(floor(strips),uClothSeed));
    // A hand-sewn tear: a wandering cut tapers away at both ends and
    // crosses the original weave. Worn fibres show through beside the seam.
    vec2 m=uv-vec2(.48+.22*(stoneHash(seed)-.5),.37+.24*(stoneHash(seed+2.)-.5));
    float tearLine=m.y+.37*m.x+.017*sin(24.*m.x)+.024*(mottling-.5);
    float tearSpan=1.-smoothstep(.115,.19,abs(m.x));
    float mend=tearSpan*(1.-smoothstep(.001,.004+fwidth(tearLine),abs(tearLine)));
    float twine=tearSpan*(1.-smoothstep(.003,.014+fwidth(tearLine),abs(tearLine)))*
      smoothstep(.18,.73,cos(m.x*440.+tearLine*220.));
    vec2 lengthwise=uv*uSailSize;
    // Scouring follows the warp. A wide, clean bolt reads as a single sheet
    // when its individual yarns fall below the projected pixel size.
    vec2 tow=lengthwise*vec2(17.3,1.8)+seed+.34*mottling;
    float nap=(stoneNoise(tow)-.5)*(1.-smoothstep(.3,1.1,fwidth(tow.x)));
    float faded=.38+.28*age+.20*wick;
    float footStain=(1.-smoothstep(.01,.42,uv.y))*(.32+.68*wick);
    // Salt and dirt wick along warp threads and accumulate in the sheltered
    // folded edges. Away from a join the flax keeps a more even body colour.
    float seamDirt=1.-smoothstep(.02,.38,seamDist);
    float grime=smoothstep(.45,.81,.15*(1.-age)+.26*mottling+.59*wick)*
      (.41+.36*bloom)*(.16+.63*seamDirt+.36*footStain);
    float ply=max(hem,lap*.75);
    // Different bolts have slightly different flax and bleaching histories.
    // Keep each change of tone on the sewn join, and keep stains near the foot.
    alb=uCanvasColor*(.76+.15*faded+.13*(stripTone-.32)+.090*nap-.23*grime-.24*footStain);
    alb*=mix(vec3(1.),vec3(1.035,1.005,.955),1.-faded);
    alb=mix(alb,alb*vec3(.64,.54,.41),grime*.54+footStain*.34);
    alb*=1.-.13*ply-.46*mend; alb+=vec3(.052,.040,.025)*twine;
    // Two rows of handwork straddle each overlapped selvedge. Thread size
    // stays in metres, while its contrast disappears below a screen pixel.
    float seamM=seamDist*uSailSize.x/4.45;
    float thread=1.-smoothstep(.0015,.0045+.45*fwidth(seamM),abs(seamM-.017));
    float stitchPhase=(lengthwise.y+.33*lengthwise.x)/.039;
    thread*= (.55+.45*cos(6.28318*stitchPhase))*(1.-smoothstep(.29,.88,fwidth(stitchPhase)));
    alb+=uCanvasColor*thread*.22;
    // Slubs disappear below pixel scale. Thin bleached areas transmit more
    // light; the rolled hem, doubled seams and damp foot stay dense in silhouette.
    vec2 weave=uv*vec2(177.,213.)+vec2(.31*mottling,.34*wick);
    vec2 resolved=1.-smoothstep(vec2(.17),vec2(.65),fwidth(weave));
    float weaveRib=dot(resolved,cos(weave*6.28318));
    alb*=1.+.032*weaveRib;
    gloss=3.5; specK=.016;
    trans=(.23+.33*faded+.05*stripTone)*(1.-.67*ply)*(1.-.60*grime)*(1.-.58*footStain)*(1.-.50*uWet);
    float repairLip=0.;
    if(uRigKind==5.){
      // The old main has been mended with separate pieces of heavier cloth.
      // Patches interrupt the bolt seams and pass less light than their surround.
      vec2 cut=uv+.004*(vec2(wick,mottling)-.5);
      float edge=min(patchEdge(cut,vec2(.293,.259),vec2(.091,.052),-.09),
                     patchEdge(cut,vec2(.744,.647),vec2(.071,.083),.08));
      edge=min(edge,patchEdge(cut,vec2(.531,.439),vec2(.063,.045),-.06));
      float aa=max(fwidth(edge),.0008);
      float repairMask=1.-smoothstep(-aa,aa,edge);
      float rim=1.-smoothstep(.001,.004+aa,abs(edge+.005));
      float stitches=.5+.5*cos((uv.x+uv.y)*513.);
      stitches=mix(stitches,.5,smoothstep(.09,.42,fwidth((uv.x+uv.y)*81.65)));
      // Mending canvas is cut on a different grain. A little of the original
      // seam shows through the single cloth; the turned rim is two plies thick.
      vec2 bias=mat2(.93,-.37,.37,.93)*lengthwise;
      float repairYarn=stoneNoise(bias*vec2(31.,5.)+seed);
      vec3 replacement=uCanvasColor*vec3(.69,.655,.59)*(.88+.24*repairYarn+.08*wick);
      repairLip=.0018*repairMask+.0011*rim;
      replacement*=1.-.09*lap;
      alb=mix(alb,replacement,repairMask)*(1.-rim*.16);
      alb+=uCanvasColor*(.095*rim*stitches);
      trans*=1.-repairMask*.67;
      // Cross joins end at the next bolt. They leave a fine seam at height,
      // while the heavier selvages still read from the following camera.
      float join=abs(fract(uv.y*2.85+.51*floor(strips)+.032*age)-.5);
      float crossLap=(1.-smoothstep(.003,.010+fwidth(join),join))*(1.-smoothstep(.03,.11,fwidth(join)));
      alb*=1.-.23*lap-.19*crossLap;
      trans*=1.-.35*crossLap;
      // The two reef bands follow the rows of real nettles on the main.
      float level=uv.y+.035*uv.x;
      float toBand=min(abs(level-.24),abs(level-.46));
      float band=1.-smoothstep(.009,.014+fwidth(level),toBand);
      float reefEye=length(vec2((fract(uv.x*6.+.5)-.5)/6.,toBand)*uSailSize);
      float eyeTab=(1.-smoothstep(.048,.063,reefEye))*smoothstep(.03,.08,min(uv.x,1.-uv.x));
      alb*=1.-band*(.12+.12*wick)-.18*eyeTab; trans*=1.-.46*band-.24*eyeTab;
    }
    if(uRigKind==3.){
      // Tanbark is sheltered under the sewn batten pockets. Their outer folds
      // and the thread that fixes them follow the six individual sail bays.
      float toSpar=abs(fract(uv.y*6.+.5)-.5)*uSailSize.y/6.;
      float sleeve=1.-smoothstep(.045,.083,toSpar);
      alb=mix(alb,alb*vec3(.72,.60,.50),sleeve);
      trans*=1.-.66*sleeve;
    }
    // Corner doublings spread the pull of the sheet and halyard. Each
    // smaller triangle laps the one below, with whipped thread at the edge.
    float corner=min(uv.x,1.-uv.x)*(uv.y>.54?1.28:1.);
    float diagonal=corner+min(uv.y,1.-uv.y)*.87;
    float aa=max(.001,fwidth(diagonal));
    float layers=1.-smoothstep(.135-aa,.135+aa,diagonal);
    layers+=1.-smoothstep(.074-aa,.074+aa,diagonal);
    float welt=1.-smoothstep(.001,.003+aa,min(abs(diagonal-.129),abs(diagonal-.068)));
    alb*=1.-.10*layers+.060*welt;
    trans*=1.-.32*layers;
    // The folded selvedge and the draw of the stitching cast a very shallow
    // shadow in raking light; the centre of a width of flax stays smooth.
    float shoulder=.0024*(1.-smoothstep(.003,.023,seamM));
    // Each side pulls toward the same seam. The phase is continuous across
    // the join, including when the camera sees it from the back of the sail.
    float pucker=.0038*exp(-seamM*14.)*sin(lengthwise.y*9.+.68*sin(lengthwise.y*2.7+round(strips)));
    relief=(shoulder+pucker+repairLip)*(1.-smoothstep(.035,.17,fwidth(strips)))+.00034*weaveRib;
  } else if(vM==${vesselMaterial.forgedIron}.){
    float scale=stoneNoise(vUV*8.3), pitting=stoneNoise(vUV*64.+scale*2.);
    float hammer=stoneNoise(vUV*22.+scale*1.6);
    float rust=smoothstep(.49,.79,.69*scale+.31*pitting);
    alb=mix(vC*vec3(.92,.96,1.02),vec3(.116,.054,.026),.72*rust)*(.72+.34*pitting+.10*(hammer-.5));
    float metalRelief=(.0014*hammer-.0009*pitting)*(1.-smoothstep(.2,.6,fwidth(vUV.x)*64.));
    vec3 dx=dFdx(vW), dy=dFdy(vW), tx=cross(dy,N), ty=cross(N,dx);
    float det=dot(dx,tx);
    N=normalize(N-sign(det)*(dFdx(metalRelief)*tx+dFdy(metalRelief)*ty)/max(abs(det),.00001));
    float ironFr=.06+.44*pow(1.-clamp(dot(N,V),0.,1.),3.8);
    emit+=skyRadianceAt(skyProbeUV(reflect(-V,N)),mix(1.7,3.8,rust))*ironFr*(1.-.84*rust);
    gloss=mix(72.,14.,rust); specK=mix(.36,.038,rust);
  } else if(vM==${vesselMaterial.tarredPlank}. || vM==${vesselMaterial.tarredTransom}.){
    vec2 uv=vUV;
    // Pitch clings in the deeper oak grain. The high fibres wear back to
    // silver in long runs; their ends feather into the intact black coating.
    float sweep=stoneNoise(uv*vec2(.33,1.58));
    float rings=stoneNoise(vec2(uv.x*.94,uv.y*21.+2.6*sweep));
    float pores=stoneNoise(uv*vec2(3.7,83.)+vec2(rings,2.9*rings));
    float fibres=1.-smoothstep(.23,.84,fwidth(uv.y)*83.);
    float exposed=smoothstep(.34,.80,.51*sweep+.33*rings+.16*pores);
    float face=smoothstep(.010,.050,vC.r);
    vec3 pitch=vC*vec3(.57,.64,.66);
    vec3 greyOak=vec3(.121,.126,.121)*(.78+.23*sweep+.15*rings);
    alb=mix(pitch,greyOak,exposed*(.31+.55*face));
    float split=1.-smoothstep(.020,.125,abs(pores-.36));
    alb*=1.-.29*split*exposed*fibres;
    // Vertical runs drain through the porous wood. Only the fresh film
    // travels with a passing crest. Dried salt holds to its old dry line.
    float run=stoneNoise(uv*vec2(8.1,.69)+.55*sweep);
    vec3 moisture=hullMoisture(uv,rings);
    float wash=moisture.x;
    float film=moisture.y*(.84+.16*(1.-exposed));
    float salt=(1.-smoothstep(.075,.42,abs(uv.y-.21+.21*sweep)))*smoothstep(.48,.69,run)*exposed;
    alb=mix(alb,vec3(.206,.200,.166),salt*.46*(1.-wash));
    // The shooting hull has a rough, pale boot-top. Shells sit in patches
    // on the old immersed timber, revealed as the ship climbs out of a wave.
    float boot=uv.y+.29*(sweep-.5)+.13*(pores-.5);
    float crust=stoneNoise(uv*vec2(2.7,3.4)+.81*sweep);
    float speck=stoneNoise(uv*vec2(15.7,17.3)+1.7*crust);
    float colony=smoothstep(-1.12,-.64,boot)*(1.-smoothstep(-.19,.11,boot))*
                 smoothstep(.31,.70,.57*crust+.34*speck+.09*rings);
    vec2 bed=uv*vec2(24.,30.), cell=floor(bed);
    vec2 centre=.26+.48*vec2(stoneHash(cell),stoneHash(cell+4.7));
    float shellDist=length(fract(bed)-centre);
    float fine=1.-smoothstep(.23,.69,max(fwidth(bed.x),fwidth(bed.y)));
    float shell=(1.-smoothstep(.05,.24,shellDist))*.8-smoothstep(.0,.08,.10-shellDist)*.6;
    vec3 chalk=mix(vec3(.090,.090,.058),vec3(.30,.285,.218),.39+.33*pores+shell*fine*.30);
    alb=mix(alb,chalk,.87*colony);
    alb*=mix(vec3(1.),vec3(.49,.53,.57),max(wash,.69*film));
    float relief=.0047*rings+.0021*pores*fibres-.0026*split*fibres+.006*shell*fine*colony+moisture.z;
    vec3 dx=dFdx(vW), dy=dFdy(vW), tx=cross(dy,N), ty=cross(N,dx);
    float det=dot(dx,tx);
    N=normalize(N-sign(det)*(dFdx(relief)*tx+dFdy(relief)*ty)*(1.-.46*film)/max(abs(det),.00001));
    gloss=mix(12.,77.,film);
    specK=mix(.014,.52,film);
    hullFilm=film;
  } else if(vM==${pearlCordMaterial}.){
    // Three hemp strands turn around a standing line. At sailing distance
    // their ridges merge into the diffuse colour of the tarred fibres.
    float turn=3.*vC.x+vC.y;
    float twist=cos(6.2831853*turn)*(1.-smoothstep(.16,.53,fwidth(turn)))*step(0.,vC.x);
    alb=vec3(${pearlHemp})*vC.z*(1.+.23*twist);
    gloss=8.; specK=.009;
  } else if(vM==${pearlMastMaterial}.){
    // Use a longitudinal cut through the timber. Grain continues around the
    // round spar, with only a slow turn along its height as the tree grew.
    float h=dot(vW-uModel[3].xyz,uModel[1].xyz);
    vec2 section=vUV*mat2(.93,.37,-.37,.93);
    float sweep=stoneNoise(section*4.2+vec2(.52,-.25)*h);
    float fibre=stoneNoise(section*41.+vec2(.95,.57)*h+2.3*sweep);
    float split=1.-smoothstep(.010,.084,abs(fibre-.33));
    float fine=1.-smoothstep(.22,.75,41.*max(fwidth(section.x),fwidth(section.y)));
    float bare=smoothstep(.38,.77,.61*sweep+.39*fibre);
    alb=mix(vC*vec3(.64,.69,.71),vec3(.237,.201,.147),bare*.84);
    alb*=1.-.29*split*fine;
    gloss=10.; specK=.012;
  } else if(vM==${pearlDeckMaterial}.){
    // Straight deck planks run fore and aft. Oakum, chamfered plank edges, and
    // staggered butts stay fixed at physical widths with true 3D seam relief.
    vec2 uv=vUV; // athwartships, fore-and-aft in hull metres
    float plank=floor(uv.x/.28), side=mod(uv.x,.28);
    float phase=mod(plank,4.)*1.21;
    float butt=mod(uv.y+phase,4.84), piece=floor((uv.y+phase)/4.84);
    float stock=stoneHash(vec2(plank,piece));
    float sweep=stoneNoise(uv*vec2(6.,.78)+stock*2.);
    float grain=stoneNoise(uv*vec2(86.,3.)+vec2(2.2*sweep,stock));
    float finePore=stoneNoise(uv*vec2(210.,9.)+vec2(3.1*grain,stock*5.));
    float seam=min(min(side,.28-side),min(butt,4.84-butt));
    float aa=max(.001,fwidth(uv.x)+fwidth(uv.y)*.18);
    float oakum=(1.-smoothstep(.002,.0065+aa,seam))*.0085/(.0085+aa);
    float bevel=smoothstep(.003,.020,seam)*(1.-smoothstep(.020,.042,seam));
    float seamAO=1.-.22*exp(-seam/.016);
    vec2 plugs=vec2(min(side,.28-side)-.058,min(butt,4.84-butt)-.079);
    float plug=1.-smoothstep(.009,.014+min(.004,aa),length(plugs));
    plug*=1.-smoothstep(.010,.045,aa);
    float crown=sin(3.14159*clamp(side/.28,0.,1.));
    vec3 warmOak=mix(vC*vec3(1.06,.97,.86),vC*vec3(.92,1.00,1.06)+vec3(.032,.030,.025),.45+.35*sweep);
    alb=warmOak*(.62+.32*stock+.24*sweep+.18*grain+.08*(finePore-.5))*seamAO*(1.-.32*plug);
    alb=mix(alb,vec3(.022,.021,.019),oakum);
    // Rain pools into shallow plank hollows; even dry decks keep a subtle salt-burnished
    // satin sheen and faint damp spray patches along the waterways.
    float puddle=uWet*smoothstep(.26,.76,.54*sweep+.26*(1.-stock)+.20*grain);
    float dampSpray=(1.-uWet)*smoothstep(.60,.90,.58*sweep+.26*(1.-stock)+.16*grain)*.26;
    float film=clamp(max(puddle,dampSpray),0.,1.)*(1.-.85*oakum);
    alb*=1.-.42*puddle-.12*dampSpray;
    float res=1.-smoothstep(.012,.065,aa);
    relief=(.0014*grain+.0007*finePore+.0009*crown+.0010*bevel-.0032*oakum-.0012*plug)*res*(1.-.58*puddle);
    timberFilm=max(film,.18*(1.-oakum)*(1.-.45*uWet));
    gloss=mix(mix(20.,32.,crown*(1.-oakum)),112.,puddle);
    specK=mix(mix(.048,.092,bevel+.5*crown)*(1.-.85*oakum),.34,puddle);
  } else if(rubbedOak){
    // Hands burnish the rim and handles. Their turned profile supplies the
    // normal; fine growth rings only tint the surface where a pixel resolves them.
    float bend=stoneNoise(vUV*vec2(2.,6.));
    float rings=vUV.y*18.+.65*bend;
    float resolved=1.-smoothstep(.16,.5,fwidth(rings));
    alb*=.95+.13*(bend-.5)+.052*cos(6.2831853*rings)*resolved;
    timberFilm=.11+.26*uWet; gloss=36.; specK=.088;
  } else if(vM==5. || vM==15. || vM==${vesselMaterial.planking}. || vM==${vesselMaterial.transom}. || vM==${vesselMaterial.uprightBoard}.){
    bool shell=vM==${vesselMaterial.planking}. || vM==${vesselMaterial.transom}.;
    float bend=stoneNoise(vUV*vec2(.94,3.1));
    vec2 poreUV=vUV*vec2(4.1,70.)+2.6*bend;
    float fine=1.-smoothstep(.15,.65,max(fwidth(poreUV.x),fwidth(poreUV.y)));
    float pores=mix(.5,stoneNoise(poreUV),fine);
    vec2 cut=vUV*vec2(.74,3.9), cell=floor(cut);
    vec2 knotAt=.2+.6*vec2(stoneHash(cell),stoneHash(cell+7.3));
    vec2 offset=(fract(cut)-knotAt)*vec2(4.5,3.1);
    float knot=exp(-4.*dot(offset,offset))*smoothstep(.28,.71,stoneHash(cell+28.));
    float grain=stoneNoise(vUV*vec2(1.1,23.)+vec2(0.,4.3*bend+1.3*knot));
    float linePhase=vUV.y*59.+grain*.9+bend*.7;
    float fibres=1.-smoothstep(.14,.52,fwidth(linePhase));
    float lines=sin(6.283*linePhase)*fibres;
    float salt=stoneNoise(vUV*vec2(2.6,8.5)+1.2*grain);
    vec3 moisture=shell?hullMoisture(vUV,grain):vec3(0.);
    float wet=moisture.x;
    float bleached=smoothstep(.40,.75,.72*salt+.28*grain)*(1.-wet);
    // Caulking and pitch-soaked strakes keep their dark core even when salt
    // has silvered the exposed oak immediately beside them.
    float bareTimber=smoothstep(.048,.218,max(alb.r,alb.g));
    alb=mix(alb,vec3(.33,.301,.246),bleached*(.038+.27*bareTimber));
    // Raised latewood follows the growth rings around knots in worn oak.
    float sweep=vUV.y*19.+1.15*bend+.59*grain+1.7*knot;
    float resolved=1.-smoothstep(.19,.51,fwidth(sweep));
    float latewood=smoothstep(.44,.95,cos(6.283*sweep))*resolved;
    // Unresolved pores merge into the board tone. Grain on planed joinery is
    // shallower than the drawknife marks on the exterior hull.
    float check=(1.-smoothstep(.026,.092,abs(pores-.34)))*fine;
    alb=mix(alb*vec3(1.08,.97,.87),alb,.50+.50*grain);
    float grainShade=mix(.81+.21*grain+.12*pores+.024*lines-.16*knot-.088*latewood-.12*check,
      .64+.46*grain+.22*pores+.068*lines-.26*knot-.20*latewood-.32*check,float(shell));
    alb*=grainShade*mix(vec3(1.),vec3(.40,.46,.52),wet);
    relief=(.00084*latewood+.00145*grain+.00042*pores-.00068*check)*resolved*(shell?1.:.63);
    if(shell){
      // The drawknife leaves overlapping shallow scoops. Salt first picks
      // out their exposed lips, while deeper runnels darken under a wash.
      vec2 tool=vec2(vUV.x*3.8+.56*bend,vUV.y*14.+1.6*bend+.6*grain);
      float hollow=stoneNoise(tool);
      float lip=smoothstep(.50,.70,hollow)*(1.-smoothstep(.70,.82,hollow));
      float reach=1.-smoothstep(.22,.68,max(fwidth(tool.x),fwidth(tool.y)));
      float wear=lip*reach*smoothstep(.32,.73,salt)*(.93-.76*wet);
      alb=mix(alb,vec3(.235,.178,.126)*(.71+.40*grain),.40*wear);
      relief+=reach*(.0014*lip-.0037*hollow);
    }
    // Hand-rubbed marine spar oil on deck/cabin joinery catches satin sky sheen;
    // rain deepens the timber and pools into glossy puddles.
    float rainPool=uWet*smoothstep(.16,.72,.48*pores+.32*grain+.20*(1.-salt));
    float deckFilm=vM==15. ? smoothstep(.015,.44,vWash.y) : 0.;
    float pooling=max(rainPool,deckFilm);
    float satinOil=shell?0.:(.30*(1.-.45*bleached)*(.62+.38*max(0.,N.y)));
    timberFilm=max(pooling,satinOil);
    if(shell){
      hullFilm=moisture.y; timberFilm=0.;
      relief=relief*(1.-.54*hullFilm)+moisture.z;
      gloss=mix(10.,72.,hullFilm);
      specK=mix(.039,.48,hullFilm);
    }else{
      float deckWood=vM==15. ? max(0.,vWash.x) : 0.;
      alb*=(1.-.26*pooling)*(1.-.36*deckWood);
      relief*=1.-.48*pooling;
      gloss=mix(32.,118.,pooling);
      specK=mix(.086*(1.-.26*bleached),.44,pooling);
    }
  } else if(vM==${vesselMaterial.cabinTable}.){
    // Rubbed wood retains broad longitudinal grain and a soft satin sheen.
    float flow=stoneNoise(vUV*vec2(2.5,8.));
    float ring=vUV.y*28.+1.2*flow;
    float resolved=1.-smoothstep(.16,.55,fwidth(ring));
    float grain=cos(6.283*ring)*resolved;
    alb*=.88+.26*flow+.055*grain;
    if(dot(N,uModel[1].xyz)>.72){
      vec2 at=vUV.yx;
      float lamp=tableContact(at,vec2(${junkShelter.tableLamp[0]},${junkShelter.tableLamp[2]}),vec2(.14,.14));
      float stand=tableContact(at,vec2(${junkShelter.tableGlass[0]},${junkShelter.tableGlass[2]}),vec2(.050,.13));
      float cup=tableContact(at,vec2(-.80,-2.90),vec2(.067));
      float book=tableContact(at,vec2(-.523,-3.03),vec2(.15,.12));
      alb*=1.-.22*max(max(lamp,stand),max(cup,book));
    }
    relief=.00038*flow+.00014*grain;
    gloss=30.; specK=.063; timberFilm=.12;
  } else if(vM==${vesselMaterial.cabinBrass}.){
    float oxide=stoneNoise(vUV*19.);
    float polish=smoothstep(.29,.79,oxide);
    alb*=mix(vec3(.69,.74,.70),vec3(1.13,1.06,.92),polish);
    float grazing=pow(1.-clamp(dot(N,V),0.,1.),4.);
    vec3 reflected=skyRadianceAt(skyProbeUV(reflect(-V,N)),mix(3.3,2.0,polish));
    emit+=reflected*vec3(.53,.34,.16)*(.022+.15*grazing);
    gloss=mix(20.,56.,polish); specK=mix(.054,.15,polish);
  } else if(vM==${vesselMaterial.cabinLeather}.){
    vec2 pebble=vUV*178.;
    float detail=1.-smoothstep(.16,.67,max(fwidth(pebble.x),fwidth(pebble.y)));
    float wear=stoneNoise(vUV*19.);
    alb*=.80+.30*wear+.095*(stoneNoise(pebble)-.5)*detail;
    gloss=mix(12.,30.,wear); specK=.028+.026*wear;
  } else if(vM==${vesselMaterial.cabinLens}.){
    float fr=.018+.31*pow(1.-clamp(dot(N,V),0.,1.),4.);
    vec3 reflected=skyRadianceAt(skyProbeUV(reflect(-V,N)),1.3);
    alb*=.50;
    emit+=reflected*vec3(.67,.85,1.)*fr;
    gloss=72.; specK=.28;
  } else if(vM==${vesselMaterial.reedMat}.){
    // Two-over, two-under split bamboo. The reed lifts over its neighbour,
    // with finer longitudinal grain and natural waxy silica sheen across each crown.
    vec2 loom=vUV+.004*vec2(sin(vUV.y*9.),sin(vUV.x*11.));
    vec2 cell=loom*vec2(32.,38.), ij=floor(cell), rib=2.*abs(fract(cell)-.5);
    float pick=step(2.,mod(ij.x+ij.y,4.));
    float crown=mix(1.-pow(rib.x,3.),1.-pow(rib.y,3.),pick);
    float visible=1.-smoothstep(.16,.62,max(fwidth(cell.x),fwidth(cell.y)));
    float strand=mix(stoneHash(vec2(ij.x,2.)),stoneHash(vec2(5.,ij.y)),pick);
    float aged=stoneNoise(loom*vec2(2.4,3.3))*.61+stoneNoise(loom*vec2(6.1,2.2))*.39;
    float grain=mix(sin(cell.x*16.+cell.y*.32),sin(cell.y*15.+cell.x*.28),pick);
    float fibre=grain*(1.-smoothstep(.08,.32,max(fwidth(cell.x),fwidth(cell.y))));
    alb=mix(vec3(.095,.054,.022),vec3(.355,.252,.132),aged+.18*vC.z);
    alb*=1.+visible*(.27*(crown-.68)+.18*(strand-.5))+.037*fibre;
    relief=.0016*(crown-.68)*visible;
    timberFilm=max(uWet*.45,.16*crown);
    gloss=mix(10.,42.,crown); specK=mix(.026,.14,crown);
  } else if(vM==${shoreCanvas}){
    vec2 uv=vUV, threads=uv*vec2(127.,151.);
    vec2 visible=1.-smoothstep(vec2(.16),vec2(.46),fwidth(threads));
    float fade=stoneNoise(uv*vec2(1.5,2.2)), nap=stoneNoise(uv*vec2(16.,4.));
    float wale=dot(visible,cos(6.283*threads+vec2(3.*nap,2.*fade)));
    float join=abs(fract(uv.x/.54+.24)-.5)*.54;
    float folded=(1.-smoothstep(.004,.010+fwidth(uv.x),join))*(1.-smoothstep(.012,.09,fwidth(uv.x)));
    alb*=.89+.14*fade+.068*nap-.047*folded+.015*wale-.075*uWet;
    gloss=8.;specK=.011; trans=.13*(1.-.6*uWet);
  } else if(vM==${vesselMaterial.skin}.){ // weathered hands and face
    float shade=stoneNoise(vUV*vec2(118.,95.))*.55+stoneNoise(vUV*43.)*.45;
    alb*=.88+.18*shade; gloss=13.; specK=.019;
  } else if(vM==${vesselMaterial.oilskin}.){ // rain-darkened flax with abraded ridges and visible yarn at arm's length
    float nap=stoneNoise(vUV*vec2(18.,11.)), wear=stoneNoise(vUV*vec2(39.,22.)+nap);
    float streak=stoneNoise(vUV*vec2(95.,7.)+.9*nap);
    vec2 thread=vUV*vec2(273.,352.), detail=1.-smoothstep(vec2(.18),vec2(.60),fwidth(thread));
    float raised=smoothstep(.37,.78,.51*nap+.36*wear+.13*streak);
    vec2 threads=cos(6.283*thread+vec2(2.7*streak+wear,3.4*wear-nap));
    float weave=dot(detail,threads)*(.40+.55*wear);
    alb*=.55+.65*raised+.22*wear+.055*weave;
    alb=mix(alb,vec3(.155,.139,.099),.14*raised*streak);
    relief=(.0011*wear+.0006*streak)*(1.-smoothstep(.2,.55,fwidth(vUV.y)*47.))+.000042*weave;
    gloss=7.+6.*wear; specK=.010+.012*raised;
  } else if(vM>1.5&&vM<2.5){ // marine brass, bronze, and weathered hardware / rope fittings
    float patina=stoneNoise(vW.xz*16.+vW.y*11.);
    float metalness=smoothstep(.05,.24,max(alb.r,max(alb.g,alb.b)));
    alb*=.86+.26*patina;
    float hwFr=.05+.38*pow(1.-clamp(dot(N,V),0.,1.),3.6);
    emit+=skyRadianceAt(skyProbeUV(reflect(-V,N)),2.0)*hwFr*metalness*(.65+.35*patina);
    gloss=mix(26.,68.,metalness); specK=mix(.14,.44,metalness);
  }
  else if(vM==${pearlFinish.carved}.){
    // The thin, soot-dark finish survives in the gouges. Where it has lifted,
    // long earlywood fibres and short chisel facets catch the sidelight.
    vec2 uv=vUV;
    float patchiness=stoneNoise(uv*4.7);
    float fibre=stoneNoise(uv*vec2(63.,5.6)+vec2(2.6*patchiness,0.));
    float facet=stoneNoise(uv*vec2(17.,24.)+.92*fibre);
    float bare=smoothstep(.36,.78,.52*patchiness+.32*fibre+.16*facet);
    float incised=(1.-smoothstep(.12,.29,fibre))*(1.-smoothstep(.22,.80,fwidth(uv.x)*63.));
    alb=vC*mix(vec3(.47,.48,.48),vec3(1.11,1.01,.87),bare)*(.88+.28*facet-.28*incised);
    float cut=.0041*facet-.0016*incised;
    vec3 dx=dFdx(vW),dy=dFdy(vW),tx=cross(dy,N),ty=cross(N,dx);
    float det=dot(dx,tx);
    N=normalize(N-sign(det)*(dFdx(cut)*tx+dFdy(cut)*ty)/max(.00001,abs(det)));
    gloss=mix(15.,9.,bare); specK=mix(.018,.008,bare);
    emit+=alb*uLanternCol*uLanternOn*vWash.x*1.45;
  } else if(vM==${pearlFinish.bronze}.){
    float oxide=stoneNoise(vUV*9.2);
    float pit=stoneNoise(vUV*37.+oxide);
    float exposed=smoothstep(.47,.80,.62*oxide+.38*pit);
    alb=mix(vC*vec3(.55,.68,.67),vC*vec3(1.32,1.13,.82),exposed)*(.89+.19*pit);
    gloss=mix(18.,55.,exposed); specK=mix(.027,.12,exposed);
  } else if(vM==${pearlFinish.shingle}.){
    float tarnish=stoneNoise(vUV*vec2(4.7,8.1)), fleck=stoneNoise(vUV*59.);
    alb=vC*mix(vec3(.59,.68,.65),vec3(1.20,1.13,.94),tarnish)*(.88+.22*fleck);
    gloss=25.+18.*tarnish; specK=.023+.037*tarnish;
    emit+=alb*uLanternCol*uLanternOn*vWash.x;
  } else if(vM==${vesselMaterial.parcelGlass}.) {
    // Refraction and reflection use the same sky and horizon as the sea.
    vec3 ray=reflect(-V,N), through=refract(-V,N,1./1.52);
    vec2 uv=vec2(atan(ray.x,ray.z)/6.2831853+.5,asin(clamp(ray.y,-1.,1.))/3.1415927+.5);
    float fresnel=.05+.65*pow(1.-clamp(dot(V,N),0.,1.),4.);
    vec3 refracted=mix(uFogCol*.19,uAmbTop*.86,smoothstep(-.21,.42,through.y));
    emit=mix(refracted*vC,skyRadianceAt(uv,.65),fresnel);
    alb*=.24; gloss=110.; specK=.63;
  } else if(vM==${pearlGlass.sash}.){
    // Reflected sky picks up small ripples in the hand-blown pane. The
    // warm interior remains behind it, even as the viewing angle changes.
    vec2 uv=vC.xy, edge=min(uv,1.-uv);
    float veil=stoneNoise(uv*vec2(2.5,5.3)+vC.z*13.);
    float clear=smoothstep(.008,.14,min(edge.x,edge.y))*(.69+.30*veil);
    float evening=1.-smoothstep(-.085,.18,uSunDir.y);
    float grazing=pow(1.-max(0.,dot(N,V)),3.);
    float lamp=vC.z*vC.z*(.023+.59*evening)*(.50+.50*clear);
    float reflected=smoothstep(-.09,.35,reflect(-V,N).y+.12*(veil-.5));
    alb=vec3(.042,.034,.026)*(.66+.38*clear);
    emit=vec3(.88,.367,.107)*lamp
       +mix(uAmbBot,uAmbTop,reflected)*(.009+.105*grazing)*(.46+.54*clear);
    gloss=65.; specK=.048+.044*clear;
  } else if(vM==${pearlGlass.lantern}.){
    // Trace the wick inside the octagonal cage. Adjacent panes see the same
    // flame through different angles; the sooty glass remains visible around it.
    vec2 uv=vC.xy, edge=min(uv,1.-uv);
    float a=vC.z, r=mix(.178,.316,uv.y), c=cos(a), sn=sin(a);
    vec3 view=transpose(mat3(uModel))*V;
    vec3 ray=vec3(dot(view.xz,vec2(c,sn)),view.y,dot(view.xz,vec2(sn,-c)));
    vec3 glass=vec3((uv.x-.5)*.76537*r,mix(-.35,.36,uv.y),.92388*r);
    float pulse=1.+.029*sin(8.2*uT+1.7*vUV.x)+.018*sin(12.7*uT);
    vec3 bulb=vec3(.043,.116*pulse,.043);
    vec3 p=(glass-vec3(0.,-.048,0.))/bulb, d=ray/bulb;
    vec3 nearest=p-d*max(0.,dot(p,d)/dot(d,d));
    float dist2=dot(nearest,nearest);
    float lit=max(uLanternOn,.40*(1.-smoothstep(-.09,.105,uSunDir.y)));
    float rim=smoothstep(.0,.16,min(edge.x,edge.y));
    float veil=stoneNoise(uv*vec2(4.1,2.7)+vec2(8.7*a,0.));
    float soot=(.57+.37*rim-.28*smoothstep(.58,.97,uv.y+.13*veil))*(.87+.20*veil);
    float wick=exp(-1.85*dist2), halo=exp(-.16*dist2);
    alb=vec3(.062,.047,.031)*soot;
    float reflected=smoothstep(-.10,.40,reflect(-V,N).y+.12*(veil-.5));
    emit=vec3(.019,.014,.008)*soot+mix(uAmbBot,uAmbTop,reflected)*.045*rim
        +(vec3(.19,.080,.022)+vec3(1.20,.48,.095)*halo+vec3(3.55,2.52,1.35)*wick)*lit*soot*pulse;
    gloss=67.; specK=.13;
  }
  else if(vM==${vesselMaterial.cabinWick}.){
    alb=vec3(.029,.019,.009);
    emit=vec3(2.35,1.06,.30)*uSecondLamp.w;
  }
  else if(vM==${vesselMaterial.cabinPane}.){
    // One lamp inside the stern cabin throws an uneven pool through the five sashes.
    vec3 view=transpose(mat3(uModel))*V;
    vec2 behind=vec2(vUV.x-.32,(vC.y-.55)*.54)-.44*view.xy/max(.35,abs(view.z));
    behind*=vec2(1.8,2.8);
    float pool=1./(1.+dot(behind,behind));
    vec2 edge=min(vC.xy,1.-vC.xy);
    float clear=vC.z*mix(.63,1.,smoothstep(.012,.16,min(edge.x,edge.y)));
    float evening=1.-smoothstep(-.09,.19,uSunDir.y);
    float grazing=pow(1.-max(0.,dot(N,V)),3.);
    float ripple=.5+.5*sin(vUV.x*38.+1.3*sin(vUV.y*15.));
    alb=vec3(.061,.073,.069);
    emit=(vec3(.53,.170,.035)+vec3(1.25,.60,.196)*pool*pool)*clear*evening*(1.+.22*uLanternOn)
       +mix(uAmbBot,uAmbTop,.7)*(.011+.095*grazing)*(.7+.3*ripple);
    gloss=54.; specK=.12;
  } else if(vM==${vesselMaterial.paintedPlank}.){
    // Planking under paint. The grain only rides faintly under a skin of oil
    // paint. The foot of the hull stays wet, takes the neighbouring sea on its
    // sheen, and collects a pale salt line where the water dries.
    vec2 uv=vUV;
    float localY=vW.y-uModel[3].y;
    float bend=stoneNoise(uv*vec2(.94,3.1));
    vec2 poreUV=uv*vec2(4.1,70.)+2.6*bend;
    float fine=1.-smoothstep(.15,.65,max(fwidth(poreUV.x),fwidth(poreUV.y)));
    float pores=mix(.5,stoneNoise(poreUV),fine);
    float brush=stoneNoise(uv*vec2(9.,2.2)+.8*bend);
    float paint=smoothstep(.06,.16,max(vC.r,vC.g));
    float runs=stoneNoise(uv*vec2(7.3,.55)+.4*bend);
    float wet=smoothstep(.46,.04,localY);
    float scum=exp(-pow((localY-.30+.035*(bend-.5))/.045,2.))*smoothstep(.35,.70,stoneNoise(uv*vec2(2.4,9.)));
    alb=vC*(1.+.075*(brush-.5)+.035*(bend-.5)+paint*.05*(pores-.5));
    alb*=1.-.13*smoothstep(.50,.82,runs)*smoothstep(.35,1.1,localY);
    alb=mix(alb,vec3(.40,.415,.34),.42*scum*paint);
    alb*=mix(vec3(1.),vec3(.56,.60,.62),wet*(.78+.22*stoneNoise(uv*vec2(3.1,1.4))));
    float film=wet*(.62+.38*stoneNoise(uv*vec2(1.8,5.5)+1.7*bend));
    relief=(.00035*(pores-.5)+.00025*(brush-.5))*(1.-.6*film);
    gloss=mix(mix(16.,30.,paint),84.,film); specK=mix(mix(.03,.10,paint),.52,film);
    hullFilm=film; envK=mix(.5,1.,paint);
  } else if(vM==${vesselMaterial.towerPaint}.){
    // Limewash over masonry, banded in red lead. Rain carries rust and soot
    // from the gallery down the shaft; salt and damp darken the foot. The
    // paint keeps a satin skin, so the round tower carries the sky on its flank.
    vec2 uv=vUV;
    float red=smoothstep(.40,.14,vC.g);
    float wash=stoneNoise(uv*vec2(.55,.21)), bloom=stoneNoise(uv*vec2(3.1,1.7)+2.2*wash);
    float runs=stoneNoise(uv*vec2(11.,.42)+.61*wash), runEdge=stoneNoise(uv*vec2(23.,.9)+1.3*runs);
    float streak=smoothstep(.52,.80,.46*runs+.30*runEdge+.24*wash);
    float belowGallery=smoothstep(12.6,17.6,uv.y)*(1.-smoothstep(17.9,18.2,uv.y));
    float foot=1.-smoothstep(.6,3.4,uv.y);
    float soot=smoothstep(.46,.78,stoneNoise(uv*vec2(1.3,2.9)+7.));
    alb=vC*(.90+.13*bloom+.07*(wash-.5))*(1.-.05*red*stoneNoise(uv*vec2(2.,9.)));
    alb=mix(alb,vec3(.235,.128,.066),streak*(.12+.46*belowGallery)*(1.-.55*red));
    alb=mix(alb,vec3(.036,.037,.034),soot*belowGallery*.38*(1.-red));
    alb*=mix(vec3(1.),vec3(.70,.74,.68),foot*(.55+.45*wash));
    // Turned octaves of trowel grain: no single lattice reads as courses.
    float trowel=stoneNoise(mat2(.76,-.65,.65,.76)*uv*vec2(2.3,5.1)+2.2*bloom);
    float grit=stoneNoise(mat2(.42,.91,-.91,.42)*uv*vec2(17.,13.)+1.3*trowel);
    float cut=.00045*bloom+.00035*wash+.00030*trowel+.00012*grit;
    vec3 dxT=dFdx(vW),dyT=dFdy(vW),txT=cross(dyT,N),tyT=cross(N,dxT);
    float detT=dot(dxT,txT);
    N=normalize(N-sign(detT)*(dFdx(cut)*txT+dFdy(cut)*tyT)/max(.00001,abs(detT)));
    gloss=mix(34.,22.,foot); specK=mix(.075,.03,foot); envK=1.;
  } else if(vM>2.5&&vM<3.5){
    float strength=vM==${farPierLens}?uSecondLamp.w:uLanternOn;
    vec3 glass=vW-(vM==${farPierLens}?uSecondLamp.xyz:uLanternPos);
    if(length(glass)<.45){
      float offset=length(glass-V*max(dot(glass,V),0.));
      float wick=exp(-1120.*offset*offset);
      emit=uLanternCol*strength*(.30+1.12*max(dot(N,V),0.)+2.9*wick)*(.47+.65*vC.r);
      gloss=67.; specK=.20;
    } else emit=uLanternCol*strength*2.2;
    alb*=.3;
  }
  else if(vM>3.5&&vM<4.5){ gloss=90.; specK=1.2; }      // fish (silver)
  else if(vM>5.5&&vM<6.5){
    // A wet cetacean back picks up the sky across its curved shoulder even in low sun.
    vec3 skyRay=reflect(-V,N);
    vec2 skyUv=vec2(atan(skyRay.x,skyRay.z)/6.2831853+.5,asin(clamp(skyRay.y,0.,1.))/1.5707963);
    float slick=stoneNoise(vUV*vec2(1.6,.64));
    float skinReflection=(.065+.42*pow(1.-clamp(dot(N,V),0.,1.),3.))*(.78+.47*slick);
    emit=skyRadianceAt(skyUv,2.4)*skinReflection;
    if(uWhaleGlow>.001){
      float sheet=stoneNoise(vUV*vec2(4.3,.95)+1.4*slick);
      float grazing=1.-clamp(dot(V,N),0.,1.);
      float wet=(.78+.22*sheet)*(.17+.64*grazing*grazing+.26*clamp(vC.r,0.,1.));
      emit+=vec3(.0018,.026,.044)*wet*uWhaleGlow;
    }
    gloss=62.; specK=.30;
  } else if(vM==${coastMaterial.flightFeathers}){ // Skylight scattered through the thinner flight feathers.
    emit=alb*(.28*uAmbTop+.12*uFogCol); trans=.25; gloss=6.; specK=.018;
  }
  else if(vM==${coastMaterial.pineNeedles}){ // Separate wind-pruned needle sprays, viewed through each other.
    vec2 p=vUV*2.-1.; p.y+=.14*p.x;
    float seed=vC.z;vec2 uv=p+seed*19.3;
    float clusters=stoneNoise(uv*3.7),twigs=stoneNoise(uv*9.7+clusters);
    float pixel=max(fwidth(p.x),fwidth(p.y));
    float needles=mix(stoneNoise(uv*25.),.5,smoothstep(.025,.12,pixel));
    // A spray follows the woody bough. Three tapered fans leave gaps
    // between twigs and thin towards the salt-exposed tip.
    float side=mix(-1.,1.,step(.5,seed));
    float x=p.x*side;
    vec2 a=vec2(x+.44,p.y+.09+.18*x)*vec2(1.65,2.35);
    vec2 b=vec2(x-.015,p.y-.18-.28*x)*vec2(1.85,1.88);
    vec2 c=vec2(x-.50,p.y+.13-.12*x)*vec2(2.12,2.50);
    float outline=1.-min(dot(a,a),min(dot(b,b),dot(c,c)));
    float density=outline+.69*(clusters-.52)+.58*(twigs-.49)+.31*(needles-.47);
    if(density<.07 || density<.44 && twigs+.28*needles<.36) discard;
    float crown=smoothstep(-.68,.82,p.y+.76*(clusters-.51));
    float tips=.47*crown+.24*twigs+.15*needles+.12*seed;
    alb=mix(vec3(.013,.030,.023),vec3(.099,.140,.073),tips*(.68+.32*crown));
    float interior=smoothstep(.20,.88,density)*(1.-.56*crown);
    alb*=.69+.26*crown;
    N=normalize(vec3(.70*vN.x,.41+.53*vN.y-.70*interior,.70*vN.z));
    trans=(1.-smoothstep(.19,.64,density))*(.47+.53*crown)*uPineDawn;
    gloss=4.; specK=.012;
  } else if(vM==${coastMaterial.hillsideTrees}){
    // Crown skirts overlap the leader. The notches between boughs are also
    // present in the reflection. At distance the finest needle detail filters out.
    float seed=vC.z;
    float retreat=smoothstep(1350.+90.*seed,1690.+70.*seed,length(uCamPos.xz-vW.xz));
    if(retreat>.995) discard;
    float height=vUV.y/(1.-.6*retreat),spread=(vUV.x*2.-1.)/(1.-retreat);
    float aa=max(fwidth(height),fwidth(spread));
    vec2 uv=vec2(spread,height)+seed*23.1;
    float bough=stoneNoise(uv*vec2(3.4,4.7)),twigs=stoneNoise(uv*9.+bough);
    twigs=mix(twigs,.5,smoothstep(.06,.20,aa));
    float leader=spread-(seed-.5)*.34*height-.036*sin(8.*height+11.*seed);
    float branchPhase=(height-.21*abs(leader))*(29.+seed*11.)+seed*17.+2.4*bough;
    float branches=sin(branchPhase)*(1.-smoothstep(.55,2.8,fwidth(branchPhase)));
    float pointed=clamp((1.-height)*1.33,0.,1.)*(.71+.23*branches+.34*(bough-.5));
    // Overlapping scaffold limbs carry crowns at different heights. Small
    // gaps below outer branches expose sky, grass, or a tree behind them.
    vec2 crown=vec2(leader,height);
    float left=1.-length((crown-vec2(-.33,.57+.09*seed))*vec2(2.04,4.0));
    float right=1.-length((crown-vec2(.36,.53+.08*bough))*vec2(2.20,4.6));
    float top=1.-length((crown-vec2(.03,.71))*vec2(1.91,3.65));
    float broad=max(left,max(right,top))+.48*(bough-.47)+.30*(twigs-.50);
    float broadleaf=smoothstep(.61,.80,seed);
    float radius=mix(pointed,abs(leader)+broad,broadleaf)*smoothstep(.13,.29,height)+.12*(twigs-.51);
    float trunk=.036*(1.-height);
    if(abs(leader)>max(trunk,radius)) discard;
    float needles=smoothstep(trunk,.13+trunk,radius);
    float skylight=.53*height+.29*(1.-min(1.,abs(leader)))+.18*(seed-.5);
    float litSpray=smoothstep(.27,.75,.51*bough+.49*twigs);
    float lobe=clamp(.08+.53*skylight+.14*branches+.72*(litSpray-.38),0.,1.);
    vec3 tips=mix(vec3(.058,.092,.048),vec3(.112,.128,.052),broadleaf);
    vec3 deepLeaf=mix(vec3(.008,.024,.016),vec3(.012,.028,.014),broadleaf);
    alb=mix(vec3(.064,.051,.036),mix(deepLeaf,tips,lobe),needles)*(.76+.28*seed);
    N=normalize(vN+vec3(0.,.26,0.)); trans=.14*lobe*needles; gloss=4.; specK=.005;
  } else if(vM==${coastMaterial.coastalScrub}){
    // A spray widens at its forks; gaps between the terminal twigs remain
    // visible against sky. Distant leaf detail converges on the canopy colour.
    vec2 p=vUV*2.-1.;
    float seed=vC.z, aa=max(fwidth(p.x),fwidth(p.y));
    vec2 uv=p+seed*21.72;
    float cluster=stoneNoise(uv*3.7), leaf=stoneNoise(uv*11.+cluster*1.4);
    leaf=mix(leaf,.5,smoothstep(.038,.16,aa));
    vec2 s0=(p-vec2(-.52,.03+.21*seed))*vec2(1.94,1.65);
    vec2 s1=(p-vec2(.02,-.20+.26*seed))*vec2(1.78,1.40);
    vec2 s2=(p-vec2(.52,.24-.26*seed))*vec2(2.02,1.79);
    float profile=1.-min(dot(s0,s0),min(dot(s1,s1),dot(s2,s2)));
    float silhouette=profile+.83*(cluster-.49)+.61*(leaf-.50);
    if(silhouette<.065 || silhouette<.60 && leaf+.31*cluster<.40)discard;
    float top=smoothstep(-.64,.84,p.y+.69*(cluster-.53));
    vec3 shade=mix(vec3(.011,.028,.018),vec3(.034,.035,.018),smoothstep(.43,.91,seed));
    vec3 tips=mix(vec3(.074,.128,.054),vec3(.155,.146,.060),smoothstep(.29,.96,seed));
    alb=mix(shade,tips,top*(.39+.58*leaf))*(.76+.43*cluster);
    N=normalize(vec3(0.,.46,0.)+.88*vN); trans=.15*top; gloss=4.; specK=.009;
  } else if(vM==${coastMaterial.mangroveLeaves}){
    vec2 p=vUV*2.-1.,uv=p+vC.z*21.72;
    float bough=stoneNoise(uv*3.45),sprays=stoneNoise(uv*8.2+bough);
    float footprint=max(fwidth(p.x),fwidth(p.y));
    sprays=mix(sprays,.5,smoothstep(.045,.16,footprint));
    // Large opposite leaf sprays have open notches and a dense, shaded interior.
    vec2 left=(p-vec2(-.42,.16-.22*vC.z))*vec2(1.79,1.39);
    vec2 right=(p-vec2(.35,.20*vC.z))*vec2(1.57,1.21);
    float outline=1.-min(dot(left,left),dot(right,right))+.85*(bough-.51)+.64*(sprays-.5);
    if(outline<.09 || outline<.58 && sprays+.20*bough<.37)discard;
    float sunlit=smoothstep(-.89,.82,p.y+.78*(bough-.49))*(.38+.55*sprays);
    float leaflets=stoneNoise(uv*vec2(22.,27.)+vec2(1.3*bough,.75*sprays));
    sunlit+=.18*(leaflets-.50)*(1.-smoothstep(.025,.085,footprint));
    vec3 shade=mix(vec3(.011,.029,.024),vec3(.024,.039,.019),vC.z);
    vec3 tips=mix(vec3(.077,.130,.058),vec3(.134,.161,.066),vC.z);
    alb=mix(shade,tips,sunlit)*(.78+.34*bough);
    N=normalize(vec3(0.,.47,0.)+.83*vN);
    trans=.075*sunlit*(1.-smoothstep(.18,.65,outline)); gloss=5.; specK=.010;
  } else if(vM==${coastMaterial.drownedStone}){
    // Slaty cleavage continues through the worn carved crests and the rubble.
    vec2 face=vec2(dot(vUV,vec2(.91,.414)),vW.y-.28*vUV.y);
    float split=stoneNoise(face*vec2(.27,.61)), stain=stoneNoise(face*vec2(.64,.25)+.88*split);
    vec2 folia=vec2(face.x,.32*face.x+face.y+.51*split);
    float bed=stoneNoise(folia*vec2(1.3,6.2)), grit=stoneNoise(face*8.7+2.1*split);
    float seam=1.-smoothstep(.025,.17,abs(bed-.53));
    float resolve=1.-smoothstep(.11,.36,fwidth(folia.y));
    float pores=smoothstep(.62,.87,grit)*resolve;
    vec2 cleavage=vec2(face.x-.23*face.y,face.y+.49*face.x);
    float fault=stoneNoise(cleavage*vec2(1.37,.21)+.39*split);
    float vein=1.-smoothstep(.017,.075,abs(fault-.48));
    float chips=stoneNoise(cleavage*vec2(4.4,1.95)+.75*stain);
    float salt=vein*smoothstep(.47,.72,chips)*(.35+.65*resolve);
    float streak=smoothstep(.39,.82,stoneNoise(face*vec2(2.05,.36)+split));
    float relief=.055*split+.042*bed+.013*grit-.022*seam*resolve-.061*vein+.033*chips;
    vec3 dx=dFdx(vW),dy=dFdy(vW),tx=cross(dy,N),ty=cross(N,dx);
    float det=dot(dx,tx);
    vec3 slope=sign(det)*(dFdx(relief)*tx+dFdy(relief)*ty)/max(.00001,abs(det));
    N=normalize(N-.78*slope/(1.+.75*length(slope)));
    float tide=wetLedge(vUV,vW.y,N.y,split);
    float rind=smoothstep(.46,.75,stain+.12*bed);
    alb*=vec3(.88,.94,.91)*(.54+.58*grit+.33*stain-.21*seam*resolve-.26*pores);
    alb=mix(alb,alb*vec3(1.12,1.04,.94),rind);
    alb*=.72+.31*streak+.27*chips;
    alb+=vec3(.072,.074,.067)*salt*(.40+.60*grit);
    float shellBand=(1.-smoothstep(1.8,5.2,vW.y+.61*stain))*
        smoothstep(.46,.72,stoneNoise(face*1.48+.7*split));
    alb+=vec3(.101,.074,.037)*shellBand*smoothstep(.58,.85,grit);
    alb*=mix(vec3(1.),vec3(.36,.44,.39),tide);
    // The full rock wall sees the low western opening under the cloud deck.
    // Rims tilted toward that opening catch more sky than a carved undercut.
    vec3 opening=normalize(vec3(uSunDir.x,.46,uSunDir.z+.42));
    float raking=max(0.,dot(N,opening));
    emit=ledgeSky(N,V,tide)*.57+alb*(uAmbTop+uFogCol)*vec3(.86,.91,1.13)*(.26+1.20*raking);
    gloss=mix(5.,31.,tide); specK=mix(.004,.044,tide); envK=mix(.15,1.,tide);
  } else if(vM>7.5&&vM<8.5){ // Marine limestone: horizontal beds, solution pits and salt bleached faces.
    vec2 uv=vec2(dot(vUV,vec2(.87,.49)),vW.y+.29*dot(vUV,vec2(-.49,.87)));
    float erosion=stoneNoise(uv*.36), chip=stoneNoise(uv*1.63+1.2*erosion);
    if(vM==8.375){
      // Each section carries its shelter and distance to the two mouths.
      // A low sun can enter along the axis from either end of the vault.
      alb=vec3(.56,.53,.426)*vC.r;
      vaultShade=vC.g;
      vec2 axis=vec2(.470626,.882333)*vC.b;
      vec2 mouth=vec2(dot(uSunDir.xz,axis),dot(uMoonDir.xz,axis))-.8*vec2(uSunDir.y,uMoonDir.y);
      vaultLight=mix(vec2(1.),smoothstep(.03,.74,mouth),vaultShade);
    }
    float relief=.17*erosion+.09*chip;
    if(vM>8.1) relief+=limestoneBeds(vUV,vW.y,N,alb);
    // Dressed treads keep the mineral grain with millimetres of relief;
    // their larger broken corners and masonry joints are modelled.
    if(vM==${coastMaterial.quayStone}) relief*=.030;
    if(vM==${coastMaterial.coastalBed}){
      // Resistant beds split along an inclined bedding plane. Tarnish and
      // isolated flaked surfaces remain legible past the fine grains.
      float block=stoneNoise(vUV*.089+.54*erosion);
      float bed=.37*vW.y+dot(vUV,vec2(.087,-.053))+.63*block;
      float rim=abs(fract(bed)-.46);
      float joint=(1.-smoothstep(.018,.105+fwidth(bed),rim))*smoothstep(.31,.68,block);
      alb*=mix(vec3(.44,.45,.42),vec3(.92,.79,.61),smoothstep(.21,.76,.52*block+.32*chip+.16*erosion))*(1.-.36*joint);
      relief=.17*block+.061*chip-.065*joint;
    }
    if(vM==${coastMaterial.talus}){
      // Rough joints run through detached blocks on the same bedding plane.
      // The sunlit fracture shows lighter grains inside the darker rind.
      vec2 bed=vec2(uv.x*.89,uv.y*3.7+.90*erosion);
      float fissure=abs(stoneNoise(bed)-.48);
      float seam=(1.-smoothstep(.018,.073+fwidth(fissure),fissure))*smoothstep(.39,.63,chip);
      float grain=stoneNoise(uv*8.4+2.*chip);
      alb*=.85+.26*grain-.28*seam;
      relief+=.028*grain-.055*seam;
    }
    vec3 dx=dFdx(vW), dy=dFdy(vW), tx=cross(dy,N), ty=cross(N,dx);
    float det=dot(dx,tx);
    vec3 slope=sign(det)*(dFdx(relief)*tx+dFdy(relief)*ty)/max(.00001,abs(det));
    N=normalize(N-slope/(1.+.55*length(slope)));
    float tide=wetLedge(vUV,vW.y,N.y,erosion);
    vec3 damp=mix(vec3(.20,.28,.245),vec3(.54,.61,.54),erosion);
    alb*=mix(vec3(1.),damp,tide)*(.75+.27*erosion+.18*chip);
    if(tide>.001) emit=ledgeSky(N,V,tide)*(1.-.75*vaultShade);
    gloss=mix(5.,39.,tide); specK=mix(.014,.095,tide); envK=mix(.15,1.,tide);
  } else if(vM>6.5){ gloss=4.; specK=.02; }
  // Convert the fibre or timber relief in metres into a geometric normal.
  if((vM==1. && uCanvasMetres.x==0.) || vM==5. || vM==15. || vM==${vesselMaterial.cabinTable}. || vM==${vesselMaterial.uprightBoard}. || vM==${pearlDeckMaterial}. || vM==${vesselMaterial.planking}. || vM==${vesselMaterial.transom}. || vM==${vesselMaterial.oilskin}. || vM==${vesselMaterial.reedMat}.){
    vec3 dx=dFdx(vW),dy=dFdy(vW),across=cross(dy,N),along=cross(N,dx);
    float det=dot(dx,across);
    vec3 slope=sign(det)*(dFdx(relief)*across+dFdy(relief)*along)/max(abs(det),.00000001);
    if(vM==5. || vM==15. || vM==${vesselMaterial.cabinTable}. || vM==${vesselMaterial.reedMat}.)
      slope/=1.+1.6*length(slope);
    N=normalize(N-slope);
  }
  // wetness
  float surfaceWet=vM==${vesselMaterial.oilskin}. || vM==${vesselMaterial.skin}. ? .13*uWet : uWet;
  if(vM==${vesselMaterial.planking}. || vM==${vesselMaterial.transom}. || vM==${vesselMaterial.tarredPlank}. ||
     vM==${vesselMaterial.tarredTransom}. || vM==${pearlDeckMaterial}.) surfaceWet=0.;
  if(vM==${vesselMaterial.forgedIron}.) surfaceWet*=.27;
  if(vM==${vesselMaterial.cabinTable}. || vM==${vesselMaterial.cabinBrass}. ||
     vM==${vesselMaterial.cabinLeather}. || vM==${vesselMaterial.cabinLens}.) surfaceWet=0.;
  if(vM==${pearlMastMaterial}. || vM==${pearlCordMaterial}.) surfaceWet*=.19;
  if(vM==${pearlFinish.carved}. || vM==${pearlFinish.bronze}. || vM==${pearlFinish.shingle}. ||
     vM==${pearlGlass.sash}. || vM==${pearlGlass.lantern}.) surfaceWet*=.24;
  bool cloth=vM>.5 && vM<1.5;
  // How much of the prefiltered sky each finish returns, unless the finish has
  // already said so. Cloth and foliage are matte; the glass, lamp and whale
  // finishes already trace the sky themselves; tarred and shell-planked hulls
  // take their sheen from the water film alone.
  if(envK>=0.) {}
  else if(cloth || vM==14.) envK=.10;
  else if(vM==${vesselMaterial.forgedIron}.) envK=.35;
  else if(vM==${vesselMaterial.tarredPlank}. || vM==${vesselMaterial.tarredTransom}. || vM==${vesselMaterial.planking}. || vM==${vesselMaterial.transom}.) envK=.22;
  else if(vM==${pearlGlass.sash}. || vM==${pearlGlass.lantern}. || vM==${vesselMaterial.cabinPane}. || vM==${vesselMaterial.cabinWick}. ||
          vM==${vesselMaterial.parcelGlass}. || (vM>5.5&&vM<6.5) || vM==${coastMaterial.flightFeathers} || vM==${coastMaterial.pineNeedles} ||
          vM==${coastMaterial.hillsideTrees} || vM==${coastMaterial.coastalScrub} || vM==${coastMaterial.mangroveLeaves}) envK=0.;
  else if(vM==${pearlCordMaterial}. || vM==${shoreCanvas} || vM==${vesselMaterial.skin}.) envK=.25;
  else if(vM==${vesselMaterial.oilskin}. || vM==2. || vM==${vesselMaterial.reedMat}. || vM==${pearlFinish.carved}. || vM==${pearlFinish.shingle}.) envK=.55;
  else if(vM==${pearlMastMaterial}.) envK=.45;
  else if(vM==${vesselMaterial.uprightBoard}.) envK=.75;
  else if(vM==${pearlFinish.bronze}.) envK=.6;
  else if(vM==${coastMaterial.talus} || vM==${coastMaterial.coastalBed} || vM==${coastMaterial.quayStone}) envK=.16;
  else if(vM==${coastMaterial.drownedStone}) envK=.7;
  else if((vM>3.5&&vM<4.5)) envK=.8;
  else if(vM>6.5) envK=.5;
  // Plain vertex colour and anything unnamed keeps only the old rim.
  else envK=0.;
  // Rain darkens fibres through their thickness. A soaked sail does not
  // acquire the broad bright reflection of an oiled plank.
  gloss=mix(gloss,90.,surfaceWet*(cloth?.11:.5));
  specK+=surfaceWet*(cloth?.017:.25); alb*=1.-surfaceWet*(cloth?.34:.25);
  vec3 L=uSunDir;
  float ndl=max(dot(N,L),0.);
  float waterFilm=max(hullFilm,timberFilm);
  if(waterFilm>.005) emit+=wetTimberLight(N,V,waterFilm,hullFilm>0.);
  vec3 hemi=diffuseSky(N,L,uAmbBot,uAmbTop);
  hemi=hemi*(1.-.88*vaultShade)+uAmbTop*vec3(.034,.25,.235)*vaultShade;
  vec2 clouds=cloudLightAt(vW-uCamPos,L,uMoonDir,vec2(uSunCol.r,uMoonCol.r));
  vec2 direct=clouds*solidLightAt(vW,N,L,uMoonDir);
  if(uReliefSurvey.x>0.){
    bool moonlit=uMoonCol.r>uSunCol.r;
    vec2 visibility=coastalVisibility(vW.xz-uModel[3].xz,vW.y,moonlit?uMoonDir:L);
    hemi*=visibility.x;
    direct*=moonlit?vec2(1.,visibility.y):vec2(visibility.y,1.);
  }
  vec3 sunlight=uSunCol*direct.x*vaultLight.x, moonlight=uMoonCol*direct.y*vaultLight.y;
  // Sunlight is an irradiance; dark dyed flax and cured palm scatter only
  // part of it back from the fibres. Keep skylight lifting the shaded folds.
  float dye=cloth?smoothstep(.12,.45,(uCanvasColor.r-uCanvasColor.b)/max(.035,uCanvasColor.r)):0.;
  float scatter=cloth && uCanvasMetres.x>0. ? .56 : mix(1.,uRigKind==4.?.88:.48,dye);
  vec3 lit=hemi+(sunlight*ndl+moonlight*max(dot(N,uMoonDir),0.))*scatter;
  vec3 col=alb*lit;
  bool vesselHull=vM==${vesselMaterial.planking}. || vM==${vesselMaterial.transom}. ||
                  vM==${vesselMaterial.tarredPlank}. || vM==${vesselMaterial.tarredTransom}. ||
                  vM==${vesselMaterial.paintedPlank}. || vM==5. || vM==15. || rubbedOak;
  if((vesselHull || cloth) && vW.y>-.6 && vW.y<8.5){
    float nearSea=exp(-max(vW.y,0.)*(cloth?.34:.62));
    float seaFace=smoothstep(-.22,.82,-N.y*(cloth?.65:.82)+(cloth?.35:.24));
    float sunLift=max(0.,L.y)*clouds.x;
    vec3 seaBounce=(uWaterCol*(uSunCol*sunLift*1.15+uAmbTop*.52)+uAmbTop*.14*(.35+.65*sunLift))*(1.-.82*vaultShade);
    float causticMod=1.;
    if(vesselHull && sunLift>.04){
      // Integer wave counts keep the reflected patches fixed through a 256 m rebase.
      vec2 wp=vW.xz*(6.2831853/256.);
      float rise=.45*vW.y;
      float c1=sin(dot(wp,vec2(133.,82.))+3.4*rise-uT*2.3+sin(wp.y*107.+1.7*rise+uT*1.4));
      float c2=sin(dot(wp,vec2(-88.,158.))+1.1*rise+uT*1.9+sin(wp.x*120.+1.9*rise-uT*1.2));
      float caustic=smoothstep(.18,.92,.5+.28*c1+.28*c2);
      causticMod+=.55*caustic*exp(-max(vW.y,0.)*.90)*direct.x;
    }
    col+=alb*seaBounce*seaFace*nearSea*causticMod*(cloth?.30:.46);
  }
  // The bamboo and slatted partition screen the deck lantern from the cabin.
  // The sheltered candle leaves a smaller pool on the table and nearby boards.
  vec3 toCandle=uSecondLamp.xyz-vW;
  float deckLight=uLanternOn, candleLight=uSecondLamp.w;
  if(uShelterLight.w>0.){
    vec3 fromShelter=(vW-uShelterLight.xyz)*vec3(.92,.74,.86);
    deckLight*=mix(.22,1.,smoothstep(.65,1.75,length(fromShelter)));
    candleLight*=exp2(-.72*dot(toCandle,toCandle));
  }
  if(deckLight>0.) col+=lampRadiance(uLanternPos-vW,deckLight,N,V,alb,gloss,specK);
  if(candleLight>0.) col+=lampRadiance(toCandle,candleLight,N,V,alb,gloss,specK);
  if(trans>0.){
    vec2 incidence=max(vec2(dot(-N,L),dot(-N,uMoonDir)),0.);
    vec2 forward=.5+.5*max(vec2(dot(-V,L),dot(-V,uMoonDir)),0.);
    if(cloth){
      // Skylight enters through the far face even with the disk behind a
      // cloud. A repair or doubled seam scatters much less than a single ply.
      float sheet=clamp(trans,0.,.94);
      vec3 fibreTint=mix(vec3(1.),uCanvasColor/max(.035,uCanvasColor.r),.47*dye);
      vec3 warmSunFibre=fibreTint*mix(vec3(1.10,1.02,.85),vec3(1.18,1.01,.78),dye);
      vec3 skyBehind=diffuseSky(-N,L,uAmbBot,uAmbTop);
      col+=alb*sheet*(.91*fibreTint*skyBehind-.24*hemi);
      // The optical path through the yarn lengthens at grazing incidence.
      // The direct beam retains the rig's shadow; the diffuse fill above does not.
      vec2 path=incidence/max(vec2(.01),1.-sheet*(1.-incidence));
      vec2 towardDisk=min(vec2(1.),vec2(dot(-V,L),dot(-V,uMoonDir)));
      vec2 fibreLobe=exp(-38.*(1.-towardDisk));
      vec2 through=direct*incidence*path*(.82*forward*forward+4.9*sheet*fibreLobe);
      col+=alb*trans*(warmSunFibre*uSunCol*through.x+fibreTint*uMoonCol*through.y);
    }else{
      vec2 through=mix(direct,clouds,.24)*incidence*forward*forward;
      col+=alb*trans*(uSunCol*through.x+uMoonCol*through.y);
    }
  }
  if(cloth){
    float clothSheen=pow(1.-clamp(dot(N,V),0.,1.),3.2)*(.22+.78*ndl)*(1.-surfaceWet*.6);
    col+=alb*(sunlight*.065+hemi*.045)*clothSheen;
  }
  vec3 H=normalize(L+V);
  float ndv=clamp(dot(N,V),0.,1.);
  col+=sunlight*pow(max(dot(N,H),0.),gloss)*specK*ndl;
  // Satin marine oil / wet-deck clearcoat lobe catches grazing sunrise & midday glints along wood grain.
  if(vM==5. || vM==15. || rubbedOak || vM==${pearlDeckMaterial}. || vM==${vesselMaterial.reedMat}.){
    float coatFr=.04+.54*pow(1.-ndv,3.6);
    float coatGloss=mix(68.,148.,uWet);
    float coatMask=(.28+.72*timberFilm)*smoothstep(-.02,.18,ndl);
    col+=sunlight*pow(max(dot(N,H),0.),coatGloss)*coatFr*coatMask*.42;
  }
  vec3 Hm=normalize(uMoonDir+V);
  float ndm=max(dot(N,uMoonDir),0.);
  col+=moonlight*pow(max(dot(N,Hm),0.),gloss)*specK*ndm;
  float moonShare=uMoonCol.r/max(.0001,uSunCol.r+uMoonCol.r);
  float nightFinish=smoothstep(.25,.75,moonShare);
  if(nightFinish>0. && (vesselHull || vM==${pearlDeckMaterial}.)){
    float moonDew=pow(1.-ndv,3.1)*(.32+.68*ndm)*(1.-.80*vaultShade);
    float upSkylight=max(0.,N.y)*(1.-.80*vaultShade);
    vec3 nightCoat=(uAmbTop*.58+moonlight*1.15)*mix(vec3(.76,.85,1.),alb*1.7+.20,.42)*moonDew*.28;
    nightCoat+=alb*uAmbTop*vec3(.78,.86,1.06)*upSkylight*.38;
    nightCoat+=moonlight*pow(max(dot(N,Hm),0.),max(gloss,20.))*max(specK,.12)*ndm*.78;
    col+=nightCoat*nightFinish;
  }
  float fr=pow(1.-ndv,5.);
  // The same prefiltered sky the water mirrors. A painted, oiled or wet surface
  // returns it in proportion to its gloss and to the grazing angle, so a hull
  // carries the sky on its flank instead of ending in a matte edge. The ray
  // just below the horizon meets the neighbouring sea, as on a wet flank.
  vec3 skyRay=reflect(-V,N);
  vec3 skyEnv=skyRadianceAt(skyProbeUV(skyRay),mix(5.,1.4,smoothstep(3.,110.,gloss)));
  vec3 nearSea=uWaterCol*(uAmbTop+.30*uSunCol*max(0.,uSunDir.y)+.60*uMoonCol*max(0.,uMoonDir.y));
  skyEnv=mix(skyEnv,mix(skyEnv,nearSea,.86),1.-smoothstep(-.30,.16,skyRay.y));
  col+=hemi*fr*min(specK,.5)*.6*(1.-envK)+skyEnv*(.04+.96*fr)*envK;
  col+=emit;
  if(uStrike.w>.001){
    vec3 delta=lightningDelta(vW), strike=delta/max(length(delta),1.);
    float rim=pow(max(dot(N,normalize(V+strike)),0.),gloss)*specK*max(dot(N,strike),0.);
    col+=alb*strikeSurfaceLight(N,vW)+2.5*lightningIrradiance(delta)*vec3(.54,.66,.86)*rim;
  }
  float d=length(uCamPos-vW);
  if(vM==${coastMaterial.mangroveLeaves}){
    // Land and treetops share the same daylight or moonlit horizon in both views.
    vec3 horizonRay=normalize(vec3(-V.x,.015+.5*max(-V.y,0.),-V.z));
    vec3 air=skyRadianceAt(skyProbeUV(horizonRay),1.3);
    col=mix(col,.97*air,1.-exp(-d*(.00012+.8*uFogDen)));
  }
  col=mix(col,uFogCol,1.-exp(-d*uFogDen));
  o=vec4(col,1.);
}`;

// A stay can be much narrower than a pixel. Project the physical diameter
// and integrate its cross section over a pixel instead of rounding it to an
// MSAA sample. The endpoints and sag come from the same rig as the shadow.
const VS_RIGGING = PREC + GLSL_RIG_FLEX + `
layout(location=0) in vec4 aStart; layout(location=1) in vec4 aEnd; layout(location=2) in vec4 aFiberRun;
uniform mat4 uVP,uModel; uniform vec2 uViewport; uniform float uFocalPixels;
flat out vec4 vLine; flat out vec2 vRadii; flat out vec3 vAxis,vFiber;
out vec3 vWorld; out float vTurns;
void main(){
  vec3 a=(uModel*vec4(flexRigPoint(aStart.xyz),1.)).xyz;
  vec3 b=(uModel*vec4(flexRigPoint(aEnd.xyz),1.)).xyz;
  vec4 ca=uVP*vec4(a,1.), cb=uVP*vec4(b,1.);
  // Clip the centreline before the perspective divide, including deck views
  // where one end of a shroud can pass behind the eye.
  if(max(ca.w,cb.w)<.301){gl_Position=vec4(2.,2.,2.,1.);return;}
  float tA=ca.w<.301?(.301-ca.w)/(cb.w-ca.w):0.;
  float tB=cb.w<.301?(.301-ca.w)/(cb.w-ca.w):1.;
  vec4 c0=mix(ca,cb,tA),c1=mix(ca,cb,tB);
  vec2 p0=(c0.xy/c0.w*.5+.5)*uViewport, p1=(c1.xy/c1.w*.5+.5)*uViewport;
  vLine=vec4(p0,p1);
  vRadii=uFocalPixels*mix(vec2(aStart.w),vec2(aEnd.w),vec2(tA,tB))/vec2(c0.w,c1.w);
  vAxis=normalize(b-a); vFiber=aFiberRun.rgb;
  int vertex=gl_VertexID%6;
  bool end=vertex==2 || vertex==4 || vertex==5;
  float side=vertex==0 || vertex==3 || vertex==5 ? -1. : 1.;
  vec2 tangent=(p1-p0)/max(length(p1-p0),.001), normal=vec2(-tangent.y,tangent.x);
  vec2 pad=normal*side*((end?vRadii.y:vRadii.x)+1.)+tangent*(end?.6:-.6);
  vec4 clip=end?c1:c0;
  gl_Position=clip+vec4(2.*pad/uViewport*clip.w,0.,0.);
  float t=end?tB:tA;
  vWorld=mix(a,b,t);
  vTurns=(aFiberRun.w+t*length(b-a))/(10.*mix(aStart.w,aEnd.w,t));
}`;
const FS_RIGGING = PREC + BOAT_SHADOW + CLOUD_LIGHT + LIGHTNING_LIGHT + SURFACE_LIGHT + `
flat in vec4 vLine; flat in vec2 vRadii; flat in vec3 vAxis,vFiber; in vec3 vWorld; in float vTurns;
uniform vec3 uCamPos,uSunDir,uSunCol,uMoonDir,uMoonCol,uAmbTop,uAmbBot,uFogCol,uLanternPos;
uniform float uFogDen,uWet,uLanternOn; out vec4 o;
// A square pixel projects a trapezoid onto the rope normal. Integrate
// its coverage and first moment to antialias both width and flank lighting.
vec2 ropePixel(float x,vec2 halfWidth){
  float a=max(halfWidth.x,halfWidth.y),b=min(halfWidth.x,halfWidth.y);
  float p=abs(x),tail,moment;
  if(p<=a-b){
    tail=.5-p/(2.*a);
    moment=(p*p-a*a-b*b/3.)/(4.*a);
  }else{
    float tip=max(a+b-p,0.);
    tail=tip*tip/(8.*a*max(b,.00001));
    moment=-tail*(a+b-2.*tip/3.);
  }
  return vec2(x<0.?tail:1.-tail,moment);
}
void main(){
  vec2 line=vLine.zw-vLine.xy, from=gl_FragCoord.xy-vLine.xy;
  float len=max(length(line),.001); vec2 dir=line/len;
  float along=dot(from,dir), d=dot(from,vec2(-dir.y,dir.x));
  float r=mix(vRadii.x,vRadii.y,clamp(along/len,0.,1.));
  vec2 halfWidth=max(.5*abs(dir),vec2(.00001));
  vec2 slice=ropePixel(d+r,halfWidth)-ropePixel(d-r,halfWidth);
  float cover=slice.x;
  cover*=clamp(along+.5,0.,1.)-clamp(along-len+.5,0.,1.);
  if(cover<.001) discard;
  vec3 view=normalize(uCamPos-vWorld), side=cross(view,vAxis);
  side/=max(length(side),.001);
  // An unresolved rope shows both flanks. Sampling just its pixel centre
  // would turn the brightly lit flank on and off as the ship rolls.
  float arc=clamp((d-slice.y/max(slice.x,.00001))/max(r,.001),-.999,.999);
  vec3 normal=cross(vAxis,side)*sqrt(max(0.,1.-arc*arc))+side*arc;
  vec3 light=diffuseSky(normal,uSunDir,uAmbBot,uAmbTop);
  vec2 direct=cloudLightAt(vWorld-uCamPos,uSunDir,uMoonDir,vec2(uSunCol.r,uMoonCol.r))*solidLightAt(vWorld,normal,uSunDir,uMoonDir);
  light+=direct.x*uSunCol*max(dot(normal,uSunDir),0.)+direct.y*uMoonCol*max(dot(normal,uMoonDir),0.);
  vec3 lamp=uLanternPos-vWorld;
  light+=vec3(1.,.60,.26)*uLanternOn*.5*max(dot(normal,normalize(lamp)),0.)/(1.+1.5*dot(lamp,lamp));
  // A three-strand lay appears only while the projected fibres are resolved.
  float lay=3.*vTurns+.47746*asin(arc);
  float relief=cos(6.28318*lay)*smoothstep(1.3,3.3,r)*(1.-smoothstep(.16,.52,fwidth(lay)));
  if(uStrike.w>.001)light+=strikeSurfaceLight(normal,vWorld);
  vec3 color=vFiber*(1.+.12*relief)*(1.-.28*uWet)*light;
  color=mix(uFogCol,color,exp(-length(uCamPos-vWorld)*uFogDen));
  o=vec4(color*cover,cover);
}`;

export {
  CLAW_OPENING, COASTAL_STONE, FS_BOAT, FS_RIGGING, GLSL_COAST_LIGHT, GLSL_ISLAND_RELIEF, SURFACE_LIGHT,
  VS_BOAT, VS_RIGGING, coastMaterial, farPierLens, junkDeckWashSpan,
  pearlFinish, pearlGlass, pearlHemp, pearlMastMaterial, pearlSheetTone,
  pearlSideLamp, pearlYardZ, shoreCanvas, wheelWood
};
