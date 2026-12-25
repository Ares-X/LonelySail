import sceneLabels from '../core/scene-identifiers.js';
import { seaClimateAt } from './climate.js';
import { polarSeamWater, polarShelfBed } from './polar-passages.js';
import { ground, lighthouseFoot, nearestLane, nearestPlot, shores, townGround } from './port-shores.js';
import { homeIslandSurvey, openWaterClearings, placePoint, worldDatum } from './layout.js';
import { Boat } from '../vessels/boat-state.js';
import {
  DEPARTURE, Globe, SeaRegions, chartedIsland, chartedLandmarks, chartedWorldLand, coastalBedrock,
  sleeperBank, tabletSite
} from './geography.js';
import { inView, TAU, add3, angWrap, clamp, cross3, lerp, mix3, mulberry32, norm3, scale3, smooth } from '../core/math.js';
import { bindTexture, linear, makeIndex, makeMesh, makeTexture, setU, writeTexture } from '../render/gpu.js';
import { browInSculpt, sleeperNeck, sleeperSight, sleeperSize, sleeperStand } from '../shaders/undersea.js';
import { coastMaterial } from '../shaders/vessels.js';
import { Waves } from './waves.js';
import { Tide } from './tide.js';
import { SHOAL_REACH, SHOAL_SITES, SHOAL_TILES, radialDepth, shoalKind, surveyBed } from './shoaling.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { fbmJ, ihash, vnJ } from '../core/noise.js';
import { Field, Weather, elderWeather } from './weather.js';
import { needleHeight, needleRockTriangles } from './needle-rock.js';
import { capeUpland } from './cape-relief.js';
import { homeCliff } from './home-relief.js';
import { farmed, lookout } from './home-farms.js';
import { addPalms } from './palm-grove.js';
import { TURF_CELL, TURF_REACH, addShoreTurf } from './shore-turf.js';
import { TURNS, boleAt, growTrees, low, sorts, stand } from './near-trees.js';
import { stilts } from './mangroves.js';
import { ShorePropagation } from './shore-propagation.js';
import { addCliffFall, addQuayArmour, addShoreBoulder, buildDagonTablet, placeShoreRocks } from './landmarks.js';
import { S, scenePresented, underway } from '../voyage/state.js';
import { UI } from '../voyage/aboard.js';

/* ---------------- Islands (deterministic, infinite) ---------------- */
const ISL_CELL = 3200;
function islShapeJ(I, th) { const a = I.a, p = I.p; return 1 + a[0] * Math.sin(2 * th + p[0]) + a[1] * Math.sin(3 * th + p[1]) + a[2] * Math.sin(5 * th + p[2]) + a[3] * Math.sin(7 * th + p[3]); }
const fract = x => x - Math.floor(x);
// Flow from the high northern névé converges between two medial moraines.
// Calving notches expose the grounded margin of the cap. The south has a
// higher, rock-cored scarp and wider talus toes; protected bays grade to snow.
function polarShelfFront(I,th){
  const s=I.s, south=I.landGroup==='south-ice';
  const cape=.5+.5*Math.sin(5*th+s[0]+.72*Math.sin(3*th+s[3]));
  const cut=.5+.5*Math.cos(72*th+s[1]+1.8*Math.sin(23*th+s[2])+.46*Math.sin(111*th+s[0]));
  const joints=smooth(.40,.87,cut);
  const bay=smooth(.69,.98,cape);
  const spur=.5+.5*Math.cos(31*th+s[2]+.83*Math.sin(17*th+s[3]));
  const inset=(south?12:6)+bay*(south?71:48)+joints*(south?32:22);
  const width=(south?14:7)+bay*(south?44:25)+joints*9;
  const height=I.H*(south?.20:.155)*(.82+.36*spur-.30*joints-.26*bay)+6;
  const lip=2.6*Math.sin(158*th+.93*Math.sin(51*th+s[2]))*(.55+.45*spur);
  return {inset,width,height:height+lip};
}
function polarShelfHeight(I,x,z,edge,front){
  if(edge<=0)return polarShelfBed(I.x+x,I.z+z,.18*edge-.30);
  const s=I.s;
  const shelf=smooth(0,1,(edge-front.inset)/front.width);
  const apron=(1.2+front.inset*.085)*smooth(0,front.inset,edge);
  const shoulder=Math.max(0,edge-front.inset-front.width);
  const ridge=.5+.5*Math.cos(x*.00095+.49*Math.sin(z*.00138)+s[0]);
  const drift=.5+.5*Math.sin(z*.0024+x*.00091+.58*Math.cos(x*.0016+s[3]));
  const high=I.H*(.12+.40*ridge+.21*drift)*smooth(0,I.R*.58,shoulder);
  return polarShelfBed(I.x+x,I.z+z,apron+shelf*front.height+high-.30);
}
// Very narrow rings at the margin resolve the tidewater face down to the same
// submerged bed that the keel queries.
// Each wall contour follows the same setbacks at the toe and the crown.
// Sampling at equal heights prevents triangles from crossing whole cliffs.
function outletFront(th){
  const along=Math.atan2(Math.cos(th),-Math.sin(th))*1340;
  const block=.5+.5*Math.sin(along*.018+1.15*Math.sin(along*.007));
  // A broad calved bay has a sloping apron. Standing promontories retain a
  // narrow foot; the crown and foot break at different points along the bay.
  const bay=smooth(.08,.94,.5+.5*Math.sin(9*th+1.25*Math.sin(5*th-.8)+.52*Math.sin(16*th)));
  const spur=.5+.5*Math.cos(21*th+1.63*Math.sin(7*th+.5)+.68*Math.sin(13*th));
  const shelf=.5+.5*Math.sin(16*th+1.43*Math.sin(5*th)+.63*Math.cos(27*th));
  const breakLine=35*th+2.3*Math.sin(11*th-.3)+1.45*Math.cos(5*th);
  const cleft=(.24+.76*spur)*smooth(.22,.92,.5+.5*Math.cos(breakLine));
  const crownCut=(.36+.64*shelf)*smooth(.28,.89,.5+.5*Math.cos(breakLine+.7+1.1*bay));
  return {inset:6+13*bay+27*cleft,width:12+20*bay+7*shelf+12*crownCut,bay,spur,shelf,block,crownCut};
}
function outletHeight(I,x,z,e,th){
  const flow=x+74*Math.sin(z*.0017)+29*Math.sin(z*.0041+.5);
  const inland=smooth(-1.24,.82,z/I.R), rise=smooth(-1.35,-.23,z/I.R), side=flow/I.R;
  const compression=.5+.5*Math.sin(flow*.024+1.14*Math.sin(z*.006));
  const fracture=.5+.5*Math.sin(flow*.101+.42*Math.sin(z*.018)+.21*z*.054);
  const toe=1-smooth(.055,.33,e);
  const ribs=8*compression+4*Math.sin(flow*.046+z*.006);
  const center=62+124*inland+50*e+27*rise+ribs+
    18*toe*(compression-.38)+7*toe*(fracture-.45);
  const west=(side-.39)*3.9, east=(side+.49)*4.6;
  const tributaries=Math.exp(-west*west)+.83*Math.exp(-east*east);
  const divide=rise*tributaries*(99+33*Math.sin(z*.0057+side*3.7)+14*Math.sin(flow*.019+z*.012));
  const crack=Math.abs(Math.sin(z*.029+.81*Math.sin(flow*.0073)+.41*Math.sin(flow*.017+z*.003)+.73*Math.sin(z*.013+flow*.0017)));
  const notch=(1-smooth(.035,.26,crack))*(3.4+5.9*toe)*smooth(.05,.28,e);
  // Tall source divides rise above the seaward ice. At the terminus, whole
  // blocks have calved along faults, leaving offset walls and a rubble apron.
  const nunatak= Math.max(0,1-Math.abs(side-.42)*2.7-.50*Math.abs(z/I.R-.23))+
                 .74*Math.max(0,1-Math.abs(side+.57)*3.3-.88*Math.abs(z/I.R-.12));
  const height=center+divide+rise*nunatak*(197+42*Math.sin(flow*.010+z*.004))-notch;
  if(e>=.08) return height-.30;
  const {inset,width,bay,spur,shelf,block,crownCut}=outletFront(th);
  const interior=e*I.R, t=clamp((interior-inset)/width,0,1);
  const apron=(2.1+5*block+2.4*fracture)*smooth(0,4.8,interior);
  const bench=.24+.29*spur;
  const lower=.19+.34*shelf;
  const broken=lower*smooth(0,bench,t)+(1-lower)*smooth(bench+.10,1,t);
  const front=lerp(smooth(0,1,t),broken,.72*smooth(.22,.88,bay));
  const serac=(18*spur-15*bay-6*block-21*crownCut)*(1-smooth(.045,.08,e));
  return apron+(height+serac-apron)*front-.30;
}
// A survey is shared by the chart, keel, grounded scenery and both views of
// the island. Coarser distance textures select nodes from the same lattice.
const coastalSurveys=new Map(), chartSurveys=new Map();
function coastalSurvey(I,visual=true){
  let s=coastalSurveys.get(I.s); if(s)return s;
  s=chartSurveys.get(I.s);
  if(s){
    if(visual){chartSurveys.delete(I.s);coastalSurveys.set(I.s,s);}
    return s;
  }
  const seed=Math.floor(I.s[2]*17449)+73, rand=mulberry32(seed);
  const cells=I.R>1250 || I.kind==='setsail' || I.kind==='lighthouse'?384:192, span=3.36*I.R;
  const stations=Array.from({length:9},(_,i)=>{
    const at=(i-4)*.37, high=(i&1)?1.06+.52*rand():.34+.33*rand();
    return {offset:(rand()-.5)*.54,height:high*(1-.29*Math.min(1.6,Math.abs(at))),
      left:.53+.39*rand(),right:.47+.47*rand()};
  });
  const turn=I.s[3],co=Math.cos(turn),si=Math.sin(turn);
  s={I,seed,cells,span,stations,co,si,heights:null,soundings:new Map(),
    floor:-6,range:2.0*I.H+6,tiles:[],coast:new Float32Array(1024)};
  if(visual)coastalSurveys.set(I.s,s);
  else {
    // Route planning can sound a distant bay without allocating render tiles.
    if(chartSurveys.size>=32)chartSurveys.delete(chartSurveys.keys().next().value);
    chartSurveys.set(I.s,s);
  }
  return s;
}
// Keep charts reproducible without retaining every visited coast on the GPU.
function releaseDistantSurveys(x,z,reach){
  for(const [key,s] of coastalSurveys){
    if(Math.hypot(Globe.dx(s.I.x-x),s.I.z-z)<reach+s.I.R*1.65)continue;
    // Their textures go with the last reference: the GPU may still be reading one in this frame's commands.
    if(landingTile?.s===s)landingTile=null;
    for(const tile of s.tiles)if(tile)pendingCoastalTiles.delete(tile);
    coastalSurveys.delete(key);
  }
}
function coastalRadius(s,index){
  index&=1023;
  if(!s.coast[index])s.coast[index]=islShapeJ(s.I,index*TAU/1024);
  return s.coast[index];
}
function surveyedHeight(s,col,row){
  const I=s.I,x=(col/s.cells-.5)*3.36,z=(row/s.cells-.5)*3.36;
  const theta=(Math.atan2(z,x)/TAU+1)*1024, ti=Math.floor(theta), t=theta-ti;
  const radius=lerp(coastalRadius(s,ti),coastalRadius(s,ti+1),t);
  const edge=1-Math.hypot(x,z)/radius;
  let h=edge*I.R*.18-.3;
  if (I.kind==='setsail') {
    const {origin}=shores.home;
    const u=Globe.dx(I.x-origin.x)+x*I.R, v=I.z-origin.z+z*I.R;
    // Include the submerged shelf outside the nominal radius. Otherwise
    // the radial bed leaves a shallow rim around the cut-back western bank.
    const town=h>-4 || v>-100 ? ground('home',u,v) : h;
    // Cut back the waterfront even where the radial bed was still shallow.
    const quay=smooth(66,58,Math.abs(u))*smooth(-80,-68,v);
    const inset=edge*I.R;
    h=town<0 ? Math.min(h,town) : lerp(h,quay===1?town:lerp(homeCliff(town,u,-v,inset),town,quay),Math.max(quay,smooth(2.4,5,inset)));
  }else if(edge>0 && I.type===3){
    // Keel, shoreline and silhouette use the same eroded volcanic surface.
    h=legacyIslandHeight(I,x*I.R,z*I.R);
  }else if(edge>0){
    // A chain of asymmetric peaks is connected by saddles. The two flanks
    // descend into different catchments; tributary spurs turn as they descend.
    const warp=vnJ(x*3.7,z*3.7,s.seed)-.5;
    const ax=s.co*x+s.si*z, az=s.co*z-s.si*x;
    const strike=ax+.18*warp+.25*az*az;
    let station=clamp(strike/.37+4,0,7.999), k=Math.floor(station), f=station-k;
    let a=s.stations[k],b=s.stations[k+1];
    const valley=az-lerp(a.offset,b.offset,smooth(0,1,f));
    station=clamp((strike+.42*valley+.095*warp)/.37+4,0,7.999);
    k=Math.floor(station);f=station-k;a=s.stations[k];b=s.stations[k+1];
    const crest=lerp(a.height,b.height,lerp(f,smooth(0,1,f),.47));
    const side=valley<0?lerp(a.left,b.left,f):lerp(a.right,b.right,f);
    const flank=Math.max(0,1-Math.abs(valley)/(side+.09*warp));
    const field=vnJ(6.6*strike+2.1*valley,3.7*valley,s.seed+29);
    const cut=1-smooth(.035,.39,Math.abs(2*field-1));
    const rock=vnJ(13*ax+1.7*warp,10*az+3.6*field,s.seed+161)-.5;
    // Adjacent tributaries split the flanks into tapering arms. Their upper
    // ends follow the spine, while the mouths turn down the local fall line.
    const channel=6.2*ax+2.4*valley+1.21*field+.83*warp+.36*rock;
    const ravine=1-smooth(.025,.36,Math.abs(channel-Math.round(channel)));
    const rocklets=vnJ(28*ax+4.2*field,24*az+3.9*warp,s.seed+37)-.5;
    const flankCut=smooth(.035,.26,Math.abs(valley))*(.09+.20*flank);
    const gullies=flankCut*(.65*cut+.83*ravine);
    const crag=1-smooth(.045,.37,Math.abs(2*vnJ(11.8*strike+.9*warp,2.6*valley,s.seed+117)-1));
    const crestRock=(.08+.18*crag+.085*rocklets)*(1-smooth(.09,.48,Math.abs(valley)));
    const toe=smooth(.09,.48,Math.abs(valley))*(.06+.12*flank)*smooth(.15,.56,field)*(1-ravine);
    const massif=.055+.72*crest*flank*(.60+.40*flank)-gullies+crestRock+toe+.15*warp+.14*rock+.066*rocklets;
    // An eroded divide has a rounded transverse crown and a longer shoulder
    // on the lee flank. Both sides still end in the same valley. The hardest
    // residual tors survive as broad asymmetric outcrops on the backbone.
    let uplandChange=0, erosion=0;
    if(edge>.08 && I.type<2 && I.kind!=='lighthouse'){
      const cross=Math.abs(valley), width=side+.09*warp;
      const highCrest=lerp(a.height,b.height,smooth(0,1,f));
      const radius=.040+.043*highCrest;
      const back=cross*cross/(Math.hypot(cross,radius)+radius)*(Math.hypot(width,radius)+radius)/width;
      const shoulder=Math.max(0,1-back/width);
      const strength=vnJ(4.5*ax+1.7*warp,3.8*az+field,s.seed+117);
      const seam=2*vnJ(7.3*strike+.77*warp,3.1*valley+.35*field,s.seed+117)-1;
      const boss=Math.exp(-5.8*seam*seam);
      const crown=.016+.07*strength+(.11+.20*strength)*boss+.042*rocklets;
      const exposed=1-smooth(.12,.49,cross), crestBand=1-smooth(.09,.48,cross);
      const backbone=.72*(highCrest+.24*(highCrest-.65))*shoulder*(.60+.40*shoulder);
      const spine=backbone-.72*crest*flank*(.60+.40*flank)+crown*crestBand-crestRock;
      const wear=smooth(.08,.26,edge)*(.80-.24*strength);
      erosion=wear*(.45+.55*exposed);
      const wornMass=massif+wear*(spine+.17*gullies)-erosion*(.043*rock+.038*rocklets);
      const cutoff=I.type===1?.02:.025;
      uplandChange=I.H*(Math.max(cutoff,wornMass)-Math.max(cutoff,massif))*(I.type===1?.61:1);
    }
    // Resistant beds rise steeply behind capes. On lee shores the same bed
    // passes below a broad alluvial foot; the two surfaces share a contour.
    const cape=smooth(.26,.76,vnJ(3.3*x,3.3*z,s.seed+57)+.22*warp);
    const talus=smooth(0,.34+.21*(1-cape),edge);
    const scarp=smooth(.012+.08*(1-cape),.105+.22*(1-cape),edge);
    const rib=vnJ(x*7.2,z*7.2,s.seed+83);
    const headwall=Math.min(.30*I.H,3+.64*Math.sqrt(I.R))*cape*smooth(.18,.72,rib);
    let high=I.H*Math.max(.025,massif)*talus+headwall*scarp*(1-.57*smooth(.15,.64,edge));
    if(I.kind==='lighthouse'){
      const u=(x-12/I.R)*.884-(z+9/I.R)*.468, v=(x-12/I.R)*.468+(z+9/I.R)*.884;
      const bed=edge+.14*u-.05*v+.052*rock+.063*field;
      const inlet=smooth(.12,.76,field+.28*rock);
      const ledges=.18*smooth(.005,.12,bed)+.22*smooth(.10+.12*inlet,.15+.17*inlet,bed)
        +.23*smooth(.20+.12*inlet,.29+.18*inlet,bed);
      const spine=(1-smooth(.08,.67,Math.abs(v+.14*u+.12*warp)))*(1-smooth(.19,1.06,Math.abs(u)));
      high=I.H*(ledges+.23*spine+.13*rock+.054*rocklets-.085*ravine)*smooth(0,.080,edge);
      // The tower and attached keeper's cottage share the level foundation.
      const px=x*I.R,pz=z*I.R,foot=Math.hypot(Math.max(9.5-px,px-17.9,0),Math.max(-11.4-pz,pz+6.6,0));
      high=lerp(.82*I.H,high,smooth(.75,4.1,foot));
    }else if(I.type===1){
      const bed=az+.18*warp+.17*field;
      const ledges=.12*smooth(-.49,-.36,bed)+.16*smooth(.035,.19,bed);
      high=I.H*(.10+ledges+.61*Math.max(.02,massif)+.12*rock+.045*rocklets)*talus
        +headwall*scarp*(1-.41*ravine);
    }else if(I.type===2 && I.H<12)high=I.H*(.37+.50*field+.08*rock)*talus;
    uplandChange*=talus;
    if(I.landGroup && I.R>1250){
      const hinterland=smooth(.17,.84,edge);
      uplandChange*=I.type===1?.59+.39*hinterland:.36+.60*hinterland;
      if(I.type===1){
        const promontory=smooth(.31,.66,field+.26*warp)*smooth(.035,.15,edge)*(1-smooth(.26,.66,edge));
        high=high*(.59+.39*hinterland)+Math.min(.24*I.H,64)*promontory*(1-.77*ravine);
      }else high*=.36+.60*hinterland;
    }
    if(I.landGroup && I.R>1250){
      // Cross-jointed beds break the long, level lips between catchments.
      // Low ridges have a dip, an irregular strike and a gentler debris side.
      const joint=vnJ(33*ax+13*az+5.6*field,21*az-4.1*rock,s.seed+87);
      const chips=vnJ(61*az-17*ax+3.4*joint,47*ax+2.6*rock,s.seed+93);
      const strike=24*az+7*ax+3.7*field+1.23*joint+.54*rock;
      const bed=strike-Math.floor(strike);
      const ribs=smooth(.02,.24,bed)*(1-smooth(.24,.97,bed));
      const lift=I.H*smooth(.016,.17,edge);
      high+=lift*(.039*(ribs-.42)+.058*(joint-.5)+.032*(chips-.5));
      uplandChange-=lift*erosion*(.026*(ribs-.42)+.033*(joint-.5)+.027*(chips-.5));
    }
    // Soundings, intertidal shelves and enclosed low basins keep their
    // original datum, including dry ground next to the waterline.
    if(high>5 && uplandChange!==0)
      high=lerp(high,Math.max(5,high+uplandChange),smooth(5,Math.max(14,.09*I.H),high));
    if(edge<.08){
      const tidal=legacyIslandHeight(I,x*I.R,z*I.R);
      h=lerp(tidal,high-.30,smooth(.005,.08,edge)*smooth(.14,1.3,tidal));
    }else h=high-.30;
  }
  return h;
}
// The foreshore and soundings keep the planes of the survey made at twice this spacing.
// The cape rises from the dry ground behind them.
function capeHeight(s,col,row){
  const I=s.I,{origin}=shores.cape,at=n=>(n/s.cells-.5)*s.span;
  const graded=(i,j,h)=>ground('cape',Globe.dx(I.x-origin.x)+at(i),I.z-origin.z+at(j),h);
  const survey=(i,j)=>{const h=surveyedHeight(s,i,j);return h>0?graded(i,j,h):h;};
  const x=at(col),z=at(row),inset=I.R*islShapeJ(I,Math.atan2(z,x))-Math.hypot(x,z);
  let shore=2;
  if(inset<26){
    const i=col&1,j=row&1,rising=i&j&((col>>1)+(row>>1))?-1:1;
    shore=i|j ? .5*(survey(col-i,row-j*rising)+survey(col+i,row+j*rising)) : survey(col,row);
    if(shore<=.2)return shore;
  }
  return lerp(shore,graded(col,row,capeUpland(x,z,inset)),smooth(.2,1.5,shore));
}
function reliefAtNode(s,col,row){
  const index=row*(s.cells+1)+col;
  let word=s.heights?s.heights[index]:s.soundings.get(index); if(word)return word;
  const h=(s.I.kind==='lighthouse'?capeHeight:surveyedHeight)(s,col,row);
  word=clamp(Math.round((h-s.floor)/s.range*65535),1,65535);
  if(s.heights)s.heights[index]=word;else s.soundings.set(index,word);
  return word;
}
function islHeightJ(I,x,z){
  if(!I.bedrock)return legacyIslandHeight(I,x,z);
  const r=Math.hypot(x,z), coast=I.R*islShapeJ(I,Math.atan2(z,x));
  const bed=(1-r/coast)*I.R*.18-.30;
  if(bed < -6){
    // A whole cell below the encoded floor needs no survey allocation.
    // Bound the radial bed's gradient with the four coast harmonics.
    const a=I.a, minRadius=1-a[0]-a[1]-a[2]-a[3];
    const slope=.18*(1+(2*a[0]+3*a[1]+5*a[2]+7*a[3])/minRadius)/minRadius;
    if(bed < -6-slope*.0251*I.R)return bed; // 192 cells over 3.36 radii: diagonal < .025 R.
  }
  if(Math.max(Math.abs(x),Math.abs(z))>1.68*I.R)return bed;
  const s=coastalSurvey(I,false),col=clamp((x/s.span+.5)*s.cells,0,s.cells),row=clamp((z/s.span+.5)*s.cells,0,s.cells);
  const i=Math.min(s.cells-1,Math.floor(col)),j=Math.min(s.cells-1,Math.floor(row));
  // The GPU draws two triangles per cell, alternating the diagonal. Walk
  // those same planes so the keel and ground props meet the visible bank.
  const u=col-i,v=row-j, a=reliefAtNode(s,i,j),d=reliefAtNode(s,i+1,j+1);
  let word;
  if(((i+j)&1)===0){
    word=u>=v ? (1-u)*a+(u-v)*reliefAtNode(s,i+1,j)+v*d
              : (1-v)*a+(v-u)*reliefAtNode(s,i,j+1)+u*d;
  }else{
    const b=reliefAtNode(s,i+1,j),c=reliefAtNode(s,i,j+1);
    word=u+v<=1 ? (1-u-v)*a+u*b+v*c : (u+v-1)*d+(1-v)*b+(1-u)*c;
  }
  const height=s.floor+s.range*word/65535;
  const floor=s.floor+s.range/65535; // Word 1 represents a submerged, clipped node.
  // Keep every shoal a keel can reach on its drawn triangle.
  return surveyBed(height,floor,bed);
}
// The bed with the corners of the survey's triangles rounded off (a quadratic B-spline over its nodes). A flat beach meets
// the water along whole cells, up to 42 m of straight edge at a time; the strand (strand.js) takes its water's edge from here.
function strandBed(I,x,z){
  const r=Math.hypot(x,z),bed=-(r/(I.R*islShapeJ(I,Math.atan2(z,x)))-1)*I.R*.18-.3;
  if(!I.bedrock || bed<-6-.05*I.R || Math.max(Math.abs(x),Math.abs(z))>1.66*I.R)return islHeightJ(I,x,z);
  const s=coastalSurvey(I,false),col=(x/s.span+.5)*s.cells,row=(z/s.span+.5)*s.cells;
  const i=clamp(Math.round(col),1,s.cells-1),j=clamp(Math.round(row),1,s.cells-1),u=col-i,v=row-j;
  const across=[.5*(.5-u)**2,.75-u*u,.5*(.5+u)**2],down=[.5*(.5-v)**2,.75-v*v,.5*(.5+v)**2];
  let word=0;
  for(let b=0;b<3;b++)for(let a=0;a<3;a++)word+=across[a]*down[b]*reliefAtNode(s,i+a-1,j+b-1);
  return surveyBed(s.floor+s.range*word/65535,s.floor+s.range/65535,bed);
}
function surveyTile(s,lod){
  if(!s.heights){
    // A distant chart sounding must not allocate a full visual texture.
    s.heights=new Uint16Array((s.cells+1)**2);
    for(const [index,word] of s.soundings)s.heights[index]=word;
    s.soundings=null;
  }
  const step=1<<lod,n=s.cells/step+1;
  return s.tiles[lod] ||= {s,step,n,row:0,bytes:new Uint8Array(n*n*2),uv:(n-1)/(n*s.span)};
}
function surveyRow(tile){
  const {s,step,n,row,bytes}=tile;
  for(let col=0;col<n;col++){
    const h=reliefAtNode(s,col*step,row*step),i=2*(row*n+col);
    bytes[i]=h>>>8;bytes[i+1]=h&255;
  }
  tile.row++;
}
// Complete a row at a time between frames. A coarse silhouette for a new
// island takes priority over refining land already visible on the horizon.
const pendingCoastalTiles=new Set(), pendingGroves=new Set();
let coastWorkScheduled=false, sceneryTurn=false;
// While stepping ashore, finish the ground under the player before
// spending idle slices on distant silhouettes. Reuse the same survey rows.
let landingTile;
export function prepareLandingSurvey(I){
  const s=coastalSurvey(I), tile=surveyTile(s,0);
  if(tile.row<tile.n){
    landingTile=tile;
    pendingCoastalTiles.add(tile);
    scheduleCoastWork();
    return null;
  }
  return s;
}
function scheduleCoastWork(){
  if(coastWorkScheduled)return;
  coastWorkScheduled=true;
  function slice(deadline){
    const idle=deadline && !deadline.didTimeout?Math.min(2,deadline.timeRemaining()):1;
    const end=performance.now()+(landingTile?6:idle);
    do {
      if(!landingTile && pendingScenery.size && (sceneryTurn || !pendingCoastalTiles.size)){
        stepSceneryWork();
        sceneryTurn=false;
      }else if(pendingCoastalTiles.size){
        let job=landingTile || pendingCoastalTiles.values().next().value;
        if(!landingTile)for(const candidate of pendingCoastalTiles)if(candidate.step>job.step)job=candidate;
        surveyRow(job);
        if(job.row===job.n){
          pendingCoastalTiles.delete(job);
          if(job===landingTile)landingTile=null;
        }
        sceneryTurn=true;
      }else if(ShorePropagation.jobs.length) ShorePropagation.step();
      else if(pendingGroves.size) stepSceneryWork(pendingGroves);
      else break;
    }while(performance.now()<end);
    coastWorkScheduled=false;
    if(pendingCoastalTiles.size || pendingScenery.size || pendingGroves.size || ShorePropagation.jobs.length)scheduleCoastWork();
  }
  if(landingTile)setTimeout(slice,0);
  else if(window.requestIdleCallback)window.requestIdleCallback(slice,{timeout:48});
  else setTimeout(slice,16);
}
function uploadSurveyTile(tile){
  if(tile.texture)return;
  tile.texture=makeTexture({label:sceneLabels['coastline-terrain'],size:[tile.n,tile.n],format:'rg8unorm',filter:{...linear}});
  writeTexture(tile.texture,tile.bytes,[tile.n,tile.n]);tile.bytes=null;
}
// Bound where no survey is drawn. Made on first use: this module also loads without a GPU.
let blankRelief;
const noRelief=()=>blankRelief ||= makeTexture({label:sceneLabels['no-terrain'],size:[1,1],format:'rg8unorm'});
const shoalA=new Float32Array(4*SHOAL_SITES), shoalB=new Float32Array(4*SHOAL_SITES), shoalC=new Float32Array(4*SHOAL_SITES);
const shoalTile=new Float32Array(4*SHOAL_TILES);
// The coasts whose seabed the sea near the boat feels (shoaling.js). The drawn
// sea and the sea height read the same list; a rock survey counts on both only
// once its coarse tile is complete.
function selectShoals(active,ax,az){
  const sites=[];
  for(const I of active){
    if(!shoalKind(I))continue;
    sites.push({I,key:Math.hypot(I.x-ax,I.z-az)-1.6*I.R,tile:null});
  }
  sites.sort((a,b)=>a.key-b.key); sites.length=Math.min(sites.length,SHOAL_SITES);
  let tiles=0;
  for(const site of sites){
    if(shoalKind(site.I)!==2 || tiles===SHOAL_TILES)continue;
    site.tile=surveyTile(coastalSurvey(site.I),2); site.slot=tiles++;
    if(site.tile.row<site.tile.n){pendingCoastalTiles.add(site.tile);scheduleCoastWork();}
  }
  return sites;
}
function bindCoastalSurvey(P,I,lod,frameTime=performance.now()){
  if(!I.bedrock){setU(P,'uReliefSurvey',[0,0,0,0]);return false;}
  const s=coastalSurvey(I);
  const want=s.active && s.active.step<=(1<<lod) ? s.active : surveyTile(s,lod);
  let tile=want;
  if(want.row<want.n){
    pendingCoastalTiles.add(want);
    tile=s.active || surveyTile(s,2);
    if(tile.row<tile.n)pendingCoastalTiles.add(tile);
    scheduleCoastWork();
    if(tile.row<tile.n){setU(P,'uReliefSurvey',[0,0,0,0]);return false;}
  }
  uploadSurveyTile(tile);
  // A second tile can finish during the first fade on a fast approach.
  if(s.previous!==s.active && frameTime-s.changed<380)tile=s.active;
  if(tile!==s.active){
    s.previous=s.active || tile; s.active=tile; s.changed=frameTime;
  }
  const blend=s.previous===tile?1:smooth(0,380,frameTime-s.changed);
  bindTexture(P,'uLastReliefMap',s.previous.texture); bindTexture(P,'uIslandReliefMap',tile.texture);
  const spacing=s.span/s.cells*lerp(s.previous.step,tile.step,blend);
  setU(P,'uReliefSurvey',[tile.uv,spacing,s.floor,s.range]);
  setU(P,'uReliefBlend',[s.previous.uv,blend]);
  s.firstTileAt??=frameTime;
  const arrival=smooth(0,380,frameTime-s.firstTileAt);
  s.settled=tile===want && blend===1 && arrival===1;
  setU(P,'uSurveyArrival',arrival);
  return true;
}
function legacyIslandHeight(I, lx, lz) {
  const R = I.R, H = I.H, s = I.s;
  const r = Math.hypot(lx, lz), th = Math.atan2(lz, lx);
  const dn = r / (R * islShapeJ(I, th));
  if(I.iceCap && !I.glacier) return polarShelfHeight(I,lx,lz,R*(1-dn),dn<1?polarShelfFront(I,th):null);
  if (dn >= 1) return -(dn - 1) * R * 0.18 - 0.3;
  const e = 1 - dn, px = lx / R, pz = lz / R;
  if(I.glacier) return outletHeight(I,lx,lz,e,th);
  if(I.kind==='needles') return needleHeight(lx,lz,e);
  const rid = Math.abs(Math.sin(px * 5.3 + pz * 2.1 + s[0])) * 0.5 + Math.abs(Math.sin(-px * 3.1 + pz * 6.7 + s[1])) * 0.3 + Math.abs(Math.sin(px * 11 + pz * -9 + s[2])) * 0.2;
  let f;
  if (I.type === 0) {
    const cx = 0.25 * Math.sin(s[0]), cz = 0.25 * Math.cos(s[1]); const dd = (px - cx) ** 2 + (pz - cz) ** 2;
    f = Math.pow(e, 1.25) * (0.5 + 0.5 * rid) * 0.75 + 0.45 * Math.exp(-dd / 0.07) * smooth(0, 0.35, e) * (0.75 + 0.25 * rid);
  } else if (I.type === 1) {
    const gullies = 0.5 + 0.5 * Math.sin(th * 5 + s[1]);
    const terrace = 0.16 * smooth(0, 0.09, e) + 0.84 * smooth(0.06 + 0.14 * gullies, 0.28 + 0.32 * gullies, e);
    f = terrace * (0.5 + 0.5 * e) * (0.64 + 0.36 * rid) * (1 + 0.48 * (px * Math.cos(s[3]) + pz * Math.sin(s[3])));
  } else if (I.type === 2) {
    f = smooth(0, 0.5, e) * (0.85 + 0.15 * rid);
  } else {
    // Wave-cut apron, jointed towers and their slumped shoulders. Summit
    // positions and foreshore follow the original island seed.
    const seed=Math.floor(s[2]*17449)+73;
    const joint=vnJ(px*9.1,pz*7.3,seed)-.5;
    const weather=vnJ(px*24.1,pz*19.8,seed+17)-.5;
    const bedding=vnJ(px*4.8+2.3*joint,pz*3.1+joint,seed+39);
    const inland=smooth(.08,.23,e);
    f=.105*Math.pow(e,1.6)*(.42+.58*rid)+inland*(.015+.105*smooth(.24,.73,bedding)+.06*joint);
    for(let k=1;k<=3;k++){
      const cx=.4*Math.sin(s[0]*k*1.7), cz=.4*Math.cos(s[1]*k*2.3);
      const angle=s[3]+k*1.83, co=Math.cos(angle), si=Math.sin(angle);
      const along=(px-cx)*co+(pz-cz)*si, across=(pz-cz)*co-(px-cx)*si;
      const width=.14+.048*Math.cos(k+s[1]);
      const crest=along+.20*across+.036*joint;
      const side=across+.025*joint+.13*along*along;
      const d=Math.hypot(crest*(crest<0?.48:1.13),side*(1.02+.19*k))/width;
      const fracture=.44*joint+.17*weather;
      const face=1-smooth(.36+fracture,.94+fracture+.12*k,d);
      const top=1-smooth(.02,.75,Math.hypot((crest+.027)/width,side*1.57/width));
      const spur=1-smooth(.18,1.,Math.hypot((along+.13)/(.13+.025*k),(side-.071)/.097));
      const bench=smooth(.05,.27,face)*(1-smooth(.38,.73,face));
      const gully=smooth(.09,.56,d)*(1-smooth(.58,1.,d))*(1-smooth(.018,.085,Math.abs(side+.066*along+.027*joint)));
      const summit=smooth(-.14,.16,along-.37*side+fracture*.12);
      const stack=face*(.51+.20*summit+.24*joint+.14*weather)+(.12+.045*k)*top
        +(.35+.08*Math.cos(k))*spur+.12*bench-.18*gully;
      f+=(.55+.45*fract(s[2]*k*.37))*Math.max(0,stack)*smooth(.028,.17,e);
    }
  }
  let h = f * H - 0.3;
  if(I.kind==='pines'){
    const joint=.18*lx+.29*lz+.89*Math.sin(.09*lx);
    const shoulder=Math.sin(joint);
    const exposed=smooth(-.40,.46,Math.sin(.071*lx-.096*lz+.55*Math.sin(.15*lz)));
    const strength=smooth(.015,.11,e)*(.18+exposed);
    const survey=h+strength*(.45*shoulder+1.12*smooth(.46,.85,shoulder));
    const sheet=.61*shoulder+.39*Math.sin(.46*joint-.9+.88*Math.sin(.12*lz));
    const ledge=strength*(.21*sheet+.49*smooth(.38,.63,sheet));
    h=lerp(survey,Math.max(.06,h+ledge),smooth(.06,.66,survey));
  }
  if (I.kind === 'arch') {
    const ribs=Math.sin(.158*lx+.091*lz+1.38*Math.sin(.073*lz));
    const worn=e+.036*ribs+.017*Math.sin(lx*.33+lz*.17)+.012*Math.sin(lz*.26);
    h=H*(.41*smooth(.004,.075,worn)+.31*smooth(.107,.173,worn)+.28*smooth(.20,.38,worn))*(.8+.2*rid)-.30;
    h+=smooth(.045,.17,e)*(.42*ribs+.19*Math.sin(lx*.49-lz*.23));
    const along = lx*.470626 + lz*.882333;
    const across = lx*.882333 - lz*.470626 + 1.55*Math.sin(along*.064);
    return lerp(Math.min(h,-.64+.06*Math.sin(along*.10)),h,smooth(8,20,Math.abs(across)));
  }
  return h;
}
function worldCellX(i) {
  const n=Globe.width/ISL_CELL, first=Math.ceil((DEPARTURE.x-Globe.width/2)/ISL_CELL-.5);
  return first+((i-first)%n+n)%n;
}
function islandSightRange(I) { return I.R * 1.5 + 150; }
const polarShelfMeshLevels=[[640,[28,12,2]],[224,[16,8,2]],[80,[10,5,2]]];
const glacierMeshLevels=[[608,[48,25,2]],[272,[28,18,2]],[96,[15,9,2]]];
const islandClearings=openWaterClearings.map(({anchorId,offsetM:[dx,dz],radiusX,radiusZ})=>{
  const {x,z}=placePoint(anchorId);
  return {x:x+dx,z:z+dz,radiusX,radiusZ};
});
const Islands = {
  cache: new Map(), active: [], timer: 0, found: new Set(),
  worldLand:chartedWorldLand, chartCells:null, images:new WeakMap(),
  landmarks:chartedLandmarks,
  gen(ci, cj) {
    ci=worldCellX(ci);
    const key = ci + ',' + cj; if (this.cache.has(key)) return this.cache.get(key);
    const r = mulberry32((Math.imul(ci, 73856093) ^ Math.imul(cj, 19349663) ^ 0x5bd1e995) >>> 0);
    const cxw = (ci + 0.5) * ISL_CELL, czw = (cj + 0.5) * ISL_CELL;
    const east=Globe.dx(cxw-DEPARTURE.x), north=czw-DEPARTURE.z;
    const {firstColumn,lastColumn,firstRow,lastRow,warm}=homeIslandSurvey;
    const surveyed=ci>=firstColumn && ci<=lastColumn && cj>=firstRow && cj<=lastRow;
    // Keep both the old occupied cells and their open approach water.
    if(surveyed ? !Object.hasOwn(warm,key) :
      czw<Globe.zMin+900 || czw>Globe.zMax-900 ||
      islandClearings.some(site=>(Globe.dx(cxw-site.x)/site.radiusX)**2+((czw-site.z)/site.radiusZ)**2<1) ||
      Math.abs(east)>11500 && Math.abs(north+1350-640*Math.sin(east/Globe.width*TAU))<850){
      this.cache.set(key,null); return null;
    }
    const roll=r(), F=surveyed ? null : Field.sample(cxw,czw,0);
    let I = null;
    if (surveyed || roll < 0.02 + 0.3 * F.archi) {
      const w=surveyed ? warm[key] : F.warm, u=r();
      let type;
      if (w > 0.5) type = u < 0.45 ? 0 : u < 0.8 ? 2 : u < 0.9 ? 1 : 3;
      else type = u < 0.45 ? 1 : u < 0.8 ? 3 : u < 0.95 ? 0 : 2;
      const R = [lerp(500, 1250, r()), lerp(160, 480, r()), lerp(70, 220, r()), lerp(220, 560, r())][type];
      const H = [lerp(150, 400, r()), lerp(28, 85, r()), lerp(2.8, 5, r()), lerp(70, 190, r())][type];
      const m = Math.max(0, ISL_CELL - 2.5 * R);
      I = {
        id: key, type, R, H, warm: w, sandCay: type===2,
        bedrock: type===3 ? coastalBedrock['basalt-chain'] : w>.5?coastalBedrock.sandstone:coastalBedrock.shale,
        x: cxw + (r() - 0.5) * m, z: czw + (r() - 0.5) * m,
        a: [lerp(0.1, 0.22, r()), lerp(0.05, 0.14, r()), lerp(0.02, 0.07, r()), lerp(0.01, 0.04, r())],
        p: [r() * TAU, r() * TAU, r() * TAU, r() * TAU], s: [r() * TAU, r() * TAU, r() * TAU, r() * TAU],
        light: null,
      };
      const padded=I.R*1.5+180;
      const conflict=this.worldLand.some(land=>Math.hypot(Globe.dx(land.x-I.x),land.z-I.z)<land.R*1.44+padded) ||
        SeaRegions.terrainSeas.some(sea=>Math.hypot(Globe.dx(sea.x-I.x),sea.z-I.z)<Math.min(1600,Math.max(650,sea.inner))+padded);
      if(!surveyed && conflict){ this.cache.set(key,null); return null; }
      if ((type === 1 && r() < 0.6) || (type === 3 && r() < 0.25)) {
        let best = null;
        for (let k = 0; k < 24; k++) { const th = k / 24 * TAU; const rr = R * islShapeJ(I, th) * 0.86; const lx = Math.cos(th) * rr, lz = Math.sin(th) * rr; const h = islHeightJ(I, lx, lz); if (!best || h > best.h) best = { lx, lz, h }; }
        if (best.h > 8) I.light = { lx: best.lx, lz: best.lz, h: best.h - 0.5, ph: r() * 10 };
      }
    }
    this.cache.set(key,I);
    return I;
  },
  // Cache one nearest longitudinal image per survey. Active land carries
  // ordinary local coordinates for the renderer, breakers, wildlife and keel.
  imageNear(I,x) {
    const nearest=Globe.xNear(I.x,x);
    if(Math.abs(nearest-I.x)<.01) return I;
    let image=this.images.get(I);
    if(!image || Math.abs(image.x-nearest)>.01){
      image=Object.create(I); image.x=nearest; this.images.set(I,image);
    }
    return image;
  },
  prepareChart() {
    if(this.chartCells) return;
    const cells=new Map(), sites=[...this.worldLand,...this.landmarks,...outerSkerries];
    const first=worldCellX(Math.ceil((DEPARTURE.x-Globe.width/2)/ISL_CELL-.5));
    const south=Math.floor(Globe.zMin/ISL_CELL),north=Math.floor(Globe.zMax/ISL_CELL);
    for(let i=first;i<first+Globe.width/ISL_CELL;i++) for(let j=south;j<=north;j++){
      const generated=this.gen(i,j); if(generated) sites.push(generated);
    }
    for(const site of sites){
      const reach=site.R*1.64+25;
      for(let i=Math.floor((site.x-reach)/ISL_CELL);i<=Math.floor((site.x+reach)/ISL_CELL);i++){
        for(let j=Math.floor((site.z-reach)/ISL_CELL);j<=Math.floor((site.z+reach)/ISL_CELL);j++){
          const key=worldCellX(i)+','+j;
          if(!cells.has(key)) cells.set(key,[]);
          cells.get(key).push(site);
        }
      }
    }
    this.chartCells=cells;
    this.allSites=sites;
  },
  chartDepth(x,z,bed) {
    this.prepareChart();
    const key=worldCellX(Math.floor(x/ISL_CELL))+','+Math.floor(z/ISL_CELL);
    let h=-999;
    for(const I of this.chartCells.get(key)||[]){
      const dx=Globe.dx(x-I.x),dz=z-I.z;
      if(dx*dx+dz*dz>=(I.R*1.64+25)**2) continue;
      const elevation=islHeightJ(I,dx,dz);
      if(elevation>h){ h=elevation; if(bed) bed.site=I; }
    }
    return (z<Globe.zMin || z>Globe.zMax) && !polarSeamWater(x,z) ? Math.max(1,h) : h;
  },
  update(dt) {
    this.timer -= dt; if (this.timer > 0) return; this.timer = 1;
    const ax = Weather.absX(), az = Weather.absZ(), RAD = 26000;
    if(Math.hypot(Globe.dx(tabletSite.x-ax),tabletSite.z-az)<1700 && !nearbyScenery.has(tabletSite.id)){
      requestScenery(tabletSite.id,tabletSite.x,tabletSite.z,2600,buildDagonTablet(tabletSite,true));
    }
    releaseDistantSurveys(ax,az,RAD);
    const c0 = Math.floor((ax - RAD) / ISL_CELL), c1 = Math.floor((ax + RAD) / ISL_CELL), r0 = Math.floor((az - RAD) / ISL_CELL), r1 = Math.floor((az + RAD) / ISL_CELL);
    const out=[];
    const include=I=>{
      const range=Math.hypot(Globe.dx(I.x-ax),I.z-az);
      if(I.grove && !I.groveWood && range<6000) prepareGroveWood(I,range<2600);
      if(I.grove && range<I.R+300) groveStilts(I,true);
      if(range<RAD+I.R*1.65) out.push(this.imageNear(I,ax));
    };
    for(const I of this.landmarks) include(I);
    for(const I of outerSkerries) include(I);
    for(const I of this.worldLand) include(I);
    for(let i=c0;i<=c1;i++) for(let j=r0;j<=r1;j++){ const I=this.gen(i,j); if(I) include(I); }
    this.active = out;
    this.shoals = selectShoals(out,ax,az);
    for (const I of out) {
      if (this.found.has(I.id) || Math.hypot(I.x - ax, I.z - az) >= islandSightRange(I)) continue;
      this.found.add(I.id);
      if ((I.labelLand ?? Boolean(I.name)) && underway) UI.landmarkArrival(I);
    }
  },
  shoals: [],
  // The depth the waves feel at a local (rebased) point at this tide; coastDepth in shoaling.wgsl.
  shoalDepth(lx, lz) {
    let depth=999;
    for(const {I,tile} of this.shoals){
      const dx=lx-(I.x-Waves.originX), dz=lz-(I.z-Waves.originZ);
      if(Math.hypot(dx,dz)>1.6*I.R+SHOAL_REACH)continue;
      const radial=radialDepth(dx,dz,I.R,I.a,I.p);
      const surveyed=tile && tile.row>=tile.n && Math.max(Math.abs(dx),Math.abs(dz))*tile.uv<.495;
      depth=Math.min(depth,surveyed ? -islHeightJ(I,dx,dz) : radial);
    }
    return depth+Tide.level;
  },
  // What shoaling.wgsl reads of that seabed.
  bindShoals(P) {
    if(!P.u.uShoalN)return;
    const maps=[noRelief(),noRelief()];
    this.shoals.forEach(({I,tile,slot},k)=>{
      const ready=tile && tile.row>=tile.n;
      shoalA.set([I.x-Waves.originX,I.z-Waves.originZ,I.R,ready?slot+1:0],4*k);
      shoalB.set(I.a,4*k); shoalC.set(I.p,4*k);
      if(!ready)return;
      uploadSurveyTile(tile); maps[slot]=tile.texture;
      const s=tile.s; shoalTile.set([tile.uv,s.floor,s.range,0],4*slot);
    });
    setU(P,'uShoalA',shoalA); setU(P,'uShoalB',shoalB); setU(P,'uShoalC',shoalC);
    setU(P,'uShoalTile',shoalTile); setU(P,'uShoalN',this.shoals.length);
    bindTexture(P,'uShoalMap0',maps[0]); bindTexture(P,'uShoalMap1',maps[1]);
  },
  // local (rebased) coordinates
  heightAt(lx, lz) {
    return this.chartDepth(lx+Waves.originX,lz+Waves.originZ);
  },
  // Cast from the boat towards the low vista eye. Only survey terrain inside
  // the ray's chart cells and within the maximum radius of each coast.
  vistaReach(target, eye, feather=true) {
    const x=target[0]+Waves.originX, z=target[2]+Waves.originZ;
    const dx=eye[0]-target[0], dz=eye[2]-target[2], length=Math.hypot(dx,dz);
    if(length<.01)return 1;
    const ux=dx/length, uz=dz/length, slope=(eye[1]-target[1])/length;
    const col=Math.floor(x/ISL_CELL), endCol=Math.floor((x+dx)/ISL_CELL);
    const row=Math.floor(z/ISL_CELL), endRow=Math.floor((z+dz)/ISL_CELL);
    this.prepareChart();
    let reach=length;
    for(let i=Math.min(col,endCol);i<=Math.max(col,endCol);i++){
      for(let j=Math.min(row,endRow);j<=Math.max(row,endRow);j++){
        const sites=this.chartCells.get(worldCellX(i)+','+j);
        if(!sites)continue;
        for(const site of sites){
          const sx=Globe.dx(x-site.x), sz=z-site.z;
          const along=-(sx*ux+sz*uz), across=sx*uz-sz*ux;
          const radius=site.R*(1+site.a[0]+site.a[1]+site.a[2]+site.a[3])+2;
          if(Math.abs(across)>=radius)continue;
          const half=Math.sqrt(radius*radius-across*across);
          const start=Math.max(0,along-half), end=Math.min(reach,along+half);
          if(end<start)continue;
          // A little clearance above the surveyed surface protects the near
          // plane. Feather the last metres above dry rock as the orbit grazes it.
          const steps=Math.max(1,Math.ceil(end-start));
          for(let k=0;k<=steps;k++){
            const d=lerp(start,end,k/steps);
            if(d>reach)break;
            const ground=islHeightJ(site,sx+ux*d,sz+uz*d);
            const gap=target[1]+slope*d-ground;
            if(gap>=(feather?4:1.2) || (ground<-.30 && gap>=1.6))continue;
            const safe=lerp(Math.max(0,d-1.25),length,feather?smooth(1.6,4,gap):0);
            reach=Math.min(reach,safe);
          }
        }
      }
    }
    return reach/length;
  },
  nearestShore(lx, lz) {
    this.prepareChart();
    const ax = lx + Waves.originX, az = lz + Waves.originZ; let best = 1e9, bi = null;
    for(const I of this.allSites){
      const dx=Globe.dx(ax-I.x),dz=az-I.z,r=Math.hypot(dx,dz);
      if(r-I.R*1.65>=best) continue;
      const d=r-I.R*islShapeJ(I,Math.atan2(dz,dx)); if(d<best){best=d;bi=I;}
    }
    return {d:best,I:bi&&this.imageNear(bi,ax)};
  },
  // Reuse the six nearest shoreline records through all draws in this frame.
  waterUniforms: {A:new Float32Array(24),B:new Float32Array(24),C:new Float32Array(24),survey:new Int32Array(6),n:0},
  waterSites: new Array(6), waterDistances: new Float64Array(6),
  uniforms(vp) {
    const ax=Weather.absX(),az=Weather.absZ(),sites=this.waterSites,distances=this.waterDistances;
    let n=0;
    for(const I of this.active){
      if(I.outerSkerry && !inView(vp,I.x-Waves.originX,I.z-Waves.originZ,1.65*I.R+8,I.H*2+8))continue;
      const distance=Math.hypot(I.x-ax,I.z-az)-I.R;
      let k=n;
      while(k>0 && distance<distances[k-1]){
        if(k<sites.length){sites[k]=sites[k-1];distances[k]=distances[k-1];}
        k--;
      }
      if(k<sites.length){sites[k]=I;distances[k]=distance;n=Math.min(sites.length,n+1);}
    }
    const u=this.waterUniforms;u.n=n;
    for(let k=0;k<n;k++){
      const I=sites[k],i=k*4;
      u.A[i]=I.x-Waves.originX;u.A[i+1]=I.z-Waves.originZ;u.A[i+2]=I.R;u.A[i+3]=I.silt?-I.H:I.H;
      u.B.set(I.a,i);u.C.set(I.p,i);u.survey[k]=I.shoreLayer || 0;
    }
    return u;
  }
};
{
  const headland = Islands.landmarks[0];
  const [lx,lz] = lighthouseFoot;
  headland.light = { lx, lz, h: islHeightJ(headland, lx, lz) - 0.35, ph: -2.25 };
}
// The shoal is solid land. The apparition is offshore, too large to read
// at close quarters; a bank can pass while the chart mark stays put.
// The bank remains the fixed chart and weather landmark. The animal follows
// the submerged channel on its seaward side, including while hidden in fog.
const SleeperPassage={
  x:sleeperBank.x, z:sleeperBank.z, vx:0, vz:0, yaw:sleeperBank.yaw,
  cos:sleeperBank.cos, sin:sleeperBank.sin, strength:0,
  lookYaw:0, lookPitch:0, lift:0, attention:0, eyeContact:0, eye:[0,0,0],
  track(t,out){
    const rate=.024, width=220, depth=80, a=(t-4)*rate, s=Math.sin(a), c=Math.cos(a), bank=sleeperBank;
    const across=-width*s, offshore=depth*(c-1), lateral=-width*rate*c, along=-depth*rate*s;
    out.x=bank.x+bank.cos*across+bank.sin*offshore;
    out.z=bank.z-bank.sin*across+bank.cos*offshore;
    out.vx=bank.cos*lateral+bank.sin*along; out.vz=bank.cos*along-bank.sin*lateral;
    return out;
  },
  // Where a point of the skull, given in the sculpt, is now in the sleeper's frame. The head nods and turns about the neck.
  onSkull([px,py,pz],lift){
    const [nx,ny,nz]=sleeperNeck, [fx,fz]=sleeperSight, k=sleeperSize;
    const sp=Math.sin(this.lookPitch), cp=Math.cos(this.lookPitch), sy=Math.sin(this.lookYaw), cy=Math.cos(this.lookYaw);
    const x=px-nx, y=py-ny+lift/k, z=pz-nz, forward=cp*z-sp*y;
    const across=nx+cy*x+sy*forward, along=nz+cy*forward-sy*x;
    return [sleeperStand[0]+k*(across*fz+along*fx),k*(ny+cp*y+sp*z),sleeperStand[1]+k*(along*fz-across*fx)];
  },
  locateEye(lift){
    const [x,y,z]=this.onSkull(browInSculpt,lift), k=sleeperBank.scale;
    this.eye[0]=this.x+k*(this.cos*x+this.sin*z);
    this.eye[1]=k*y;
    this.eye[2]=this.z+k*(this.cos*z-this.sin*x);
  },
  update(dt,w){
    this.track(S.simT,this);
    const bx=Weather.absX(), bz=Weather.absZ(), offX=Globe.dx(bx-this.x), offZ=bz-this.z;
    const range=Math.hypot(offX,offZ), sight=Math.atan2(sleeperSight[0],sleeperSight[1]);
    // The whole mass comes about toward a ship, no faster than a headland seems to as one sails past it.
    const facing=range<3800 ? Math.atan2(offX,offZ)-sight-.38 : sleeperBank.yaw;
    this.yaw+=clamp(angWrap(facing-this.yaw)*.05,-.011,.011)*dt;
    this.cos=Math.cos(this.yaw); this.sin=Math.sin(this.yaw);
    this.strength=elderWeather(w)*(1-smooth(2800,3800,range));
    const age=S.simT+sleeperBank.phase, breath=age*.36-.8, turn=age*.25-2.9;
    const lift=this.lift=.025*(.8*Math.sin(breath)-.2*Math.sin(2*breath+.4));
    this.locateEye(lift);
    const dx=Globe.dx(bx-this.eye[0]), dz=bz-this.eye[2], horizontal=Math.hypot(dx,dz);
    const bearing=angWrap(Math.atan2(dx,dz)-this.yaw-sight);
    const elevation=Math.atan2(Boat.y+2-this.eye[1],horizontal);
    // A ship passing astern leaves its field of vision. Give a lost target
    // several seconds to fade, and bound angular speed when the bearing wraps.
    const notice=this.strength*(1-smooth(535,960,horizontal))*(1-smooth(1.05,1.80,Math.abs(bearing)));
    this.attention+=(notice-this.attention)*-Math.expm1(-dt/(notice>this.attention?3.4:6.8));
    const idleYaw=.205*Math.sin(turn)+.055*Math.sin(.57*turn-.81);
    const idlePitch=.158*Math.sin(breath-.48)+.053*Math.sin(turn+.41);
    const yaw=lerp(idleYaw,clamp(bearing,-.78,.78),this.attention);
    const pitch=lerp(idlePitch,clamp(elevation,-.62,.23),this.attention);
    const lag=-Math.expm1(-dt/1.75);
    this.lookYaw+=clamp((yaw-this.lookYaw)*lag,-.145*dt,.145*dt);
    this.lookPitch+=clamp((pitch-this.lookPitch)*lag,-.10*dt,.10*dt);
    this.locateEye(lift);
    const miss=Math.hypot(angWrap(bearing-this.lookYaw)*Math.cos(elevation),elevation-this.lookPitch);
    this.eyeContact=this.attention*(1-smooth(.09,.46,miss));
  }
};
// Unmarked outcrops on the seaward side of the inner approach, drawn and surveyed as land.
const skerry=(id,x,z,r,h,seed)=>({
  ...chartedIsland(id,'','',x-worldDatum.x,z-worldDatum.z,1,r,h,seed),silt:true,outerSkerry:true
});
const southLightSkerry=placePoint('south-light-skerry');
const outerSkerries = [
  ...[[401,666,41,4.2,102],[482,630,44,3.6,17],[552,587,52,4.8,577],[654,558,47,3.7,622]]
    .map(([x,z,r,h,seed])=>skerry('outer-skerry-'+seed,sleeperBank.x+x,sleeperBank.z+z,r,h,seed)),
  // The old light sits here, not on the skerries that follow R'lyeh.
  skerry('south-light-skerry',southLightSkerry.x,southLightSkerry.z,41,4.2,102)
];
// Sample a section once per bearing. Use the tangent to the same ring for
// cross-slope lighting, including the lateral setback along a broken wall.
function* iceShelfSamples(I,seg,pos,front){
  const count=pos.length/2, cols=front.map((_,j)=>{
    const a=j*TAU/seg;return [Math.cos(a),Math.sin(a),I.R*islShapeJ(I,a)];
  });
  const xyz=new Float32Array(count*3),samples=new Float32Array(count*4);
  for(let i=0;i<count;i++){
    if((i&127)===0)yield;
    const j=i%seg,[cx,cz,rim]=cols[j],rho=pos[2*i],r=rho*rim;
    const x=cx*r,z=cz*r,h=polarShelfHeight(I,x,z,(1-rho)*I.R,front[j]);
    xyz.set([x,h,z],3*i);samples[4*i+3]=h;
  }
  for(let i=0;i<count;i++){
    if((i&127)===0)yield;
    const j=i%seg,[cx,cz,rim]=cols[j],e=(1-pos[2*i])*I.R;
    const x=xyz[3*i],z=xyz[3*i+2],delta=.65,dr=delta/rim*I.R;
    const slope=(polarShelfHeight(I,x+cx*delta,z+cz*delta,e-dr,front[j])-
                 polarShelfHeight(I,x-cx*delta,z-cz*delta,e+dr,front[j]))/(2*delta);
    const row=i-j,l=3*(row+(j+seg-1)%seg),r=3*(row+(j+1)%seg);
    const tx=xyz[r]-xyz[l],ty=xyz[r+1]-xyz[l+1],tz=xyz[r+2]-xyz[l+2];
    const nx=ty*cz-tz*slope,ny=tz*cx-tx*cz,nz=tx*slope-ty*cx;
    const n=Math.hypot(nx,ny,nz);
    samples.set(n>.001?[nx/n,ny/n,nz/n]:[0,1,0],i*4);
  }
  return samples;
}
// The island vertex shader reads six attributes. A mesh without one of them reads WebGL's constant default (0, 0, 0, 1).
// Relief patches carry their placement and geomorph (locations 4 and 5) per instance.
const reliefInstances=[{loc:4,size:4},{loc:5,size:4}];
function islandAttributes(attributes,relief=false){
  const slots=[[1,4],[2,2],[3,4],...relief?[]:[[4,4],[5,4]]];
  return [...attributes,...slots.filter(([loc])=>!attributes.some(a=>a.loc===loc)).map(([loc,size])=>({loc,size,constant:[0,0,0,1].slice(0,size)}))];
}
// The shoreline and slope attributes are local to each island, but every grid
// with the same ring and sector counts joins exactly the same triangles: one shared index list per count, kept for good.
const islandTopologies = new Map();
function* islandMeshRows(seg, rings, survey, parent=null, retainGrid=false) {
  const rho = [];
  for (let i = 0; i <= rings[0]; i++) rho.push(0.82 * Math.pow(i / rings[0], 0.85));
  for (let i = 1; i <= rings[1]; i++) rho.push(0.82 + 0.36 * i / rings[1]);
  for (let i = 1; i <= rings[2]; i++) rho.push(1.18 + 0.4 * i / rings[2]);
  const pos = [];let front, inlandRows=0, offshoreStart=0;
  if(survey?.iceCap){
    // Keep the steep face on its own rings. A fixed radial grid would draw
    // diagonals between a crown on one ray and the seabed on the next.
    front=Array.from({length:seg},(_,j)=>survey.glacier?outletFront(j/seg*TAU):polarShelfFront(survey,j/seg*TAU));
    const inland=survey.R*.10;
    // Distances from the crown and foot are measured along each radial ray.
    const crownToFoot=[0,.06,.16,.32,.51,.72,.88,1];
    for(const r of rho.filter(r=>r<.90)){
      yield;
      for(let j=0;j<seg;j++) pos.push(r,j/seg*TAU);
    }
    inlandRows=pos.length/(2*seg);
    for(let ring=0;ring<3+crownToFoot.length+3;ring++)for(let j=0;j<seg;j++){
      if(!j)yield;
      const {inset,width}=front[j], crown=inset+width;
      let metres;
      if(ring<3) metres=lerp(inland,crown,[.4,.7,.9][ring]);
      else if(ring<3+crownToFoot.length) metres=crown-width*crownToFoot[ring-3];
      else metres=inset*[.72,.36,0][ring-3-crownToFoot.length];
      pos.push(1-metres/survey.R,j/seg*TAU);
    }
    offshoreStart=pos.length/(2*seg);
    for(const r of rho.filter(r=>r>1.001)){
      yield;
      for(let j=0;j<seg;j++) pos.push(r,j/seg*TAU);
    }
  }else{
    for(const r of rho)for(let j=0;j<seg;j++)pos.push(r,j*TAU/seg);
  }
  const attributes=[{loc:0,size:2,data:new Float32Array(pos)}];
  if(survey?.iceCap && !survey.glacier){
    attributes.push({loc:1,size:4,data:yield* iceShelfSamples(survey,seg,pos,front)});
  }else if(survey){
    const samples=new Float32Array(pos.length*2);
    for(let i=0;i<pos.length;i+=2){
      if((i&127)===0)yield;
      const a=pos[i+1], radius=pos[i]*survey.R*islShapeJ(survey,a);
      const x=radius*Math.cos(a), z=radius*Math.sin(a), delta=.35;
      const normal=norm3([islHeightJ(survey,x-delta,z)-islHeightJ(survey,x+delta,z),
        delta*2,islHeightJ(survey,x,z-delta)-islHeightJ(survey,x,z+delta)]);
      samples.set([...normal,islHeightJ(survey,x,z)],i*2);
    }
    attributes.push({loc:1,size:4,data:samples});
  }
  const rows=pos.length/(2*seg);
  if(parent){
    // Collapse each refined ring onto the corresponding parent ring and
    // bearing. Both grids have the same winding and cell diagonal, so the
    // surviving triangles exactly reproduce the old surface, even at the seam.
    const sourcePos=new Float32Array(pos.length),sourceSurvey=new Float32Array(pos.length*2);
    for(let r=0;r<rows;r++){
      yield;
      let pr=r-inlandRows+parent.inlandRows; // named crown, wall and foot rings
      if(r<inlandRows) pr=Math.round(r*(parent.inlandRows-1)/(inlandRows-1));
      if(r>=offshoreStart) pr=parent.offshoreStart+Math.round((r-offshoreStart)*(parent.rows-1-parent.offshoreStart)/(rows-1-offshoreStart));
      for(let j=0;j<seg;j++){
        const v=r*seg+j,pv=pr*parent.seg+Math.round(j*parent.seg/seg)%parent.seg;
        sourcePos[2*v]=parent.pos[2*pv]; sourcePos[2*v+1]=parent.pos[2*pv+1];
        for(let k=0;k<4;k++) sourceSurvey[4*v+k]=parent.samples[4*pv+k];
      }
    }
    attributes.push({loc:2,size:2,data:sourcePos},{loc:3,size:4,data:sourceSurvey});
  }
  const key=seg+'/'+rows, count=(rows-1)*seg*6;
  const narrow=rows*seg<=65535; // the all-ones index is reserved for primitive restart
  let indices;
  if(!islandTopologies.has(key)){
    indices=narrow?new Uint16Array(count):new Uint32Array(count);
    let at=0;
    for(let row=0;row<rows-1;row++){
      yield;
      for(let j=0;j<seg;j++){
        const a=row*seg+j,b=row*seg+(j+1)%seg,c=a+seg,d=b+seg;
        indices[at++]=a; indices[at++]=c; indices[at++]=b;
        indices[at++]=b; indices[at++]=c; indices[at++]=d;
      }
    }
  }
  // Another island may have finished streaming this topology during a yield.
  let topology=islandTopologies.get(key);
  if(!topology)islandTopologies.set(key,topology=makeIndex(indices));
  const m=makeMesh(islandAttributes(attributes),topology);
  if(retainGrid) m.iceGrid={seg,rows,inlandRows,offshoreStart,pos:attributes[0].data,samples:attributes[1].data};
  return m;
}

function finishScenery(steps){
  let part;
  do { part=steps.next(); } while(!part.done);
  return part.value;
}
function buildIslandMesh(seg,rings,survey){
  return finishScenery(islandMeshRows(seg,rings,survey));
}

// Retain the centres and spread of actual crowns in island-local metres.
// They follow the same lifetime as each streamed mesh, including seam images.
// Where trees with boughs and leaves stand for the eye to come close to (near-trees.js). Palms have a mesh of their own.
const wooded=I=>!!I && !I.sandCay && !I.iceCap;
// What boat.frag.wgsl reads a conifer's tone and kind from.
const needleTone=(tone,sort=sorts.pine)=>(sort===sorts.spruce?6:4)+clamp(tone,0,.99);
class WoodlandMesh extends MeshBuilder {
  crowns = [];
  plants = [];
  constructor(I) { super(); this.close=wooded(I); }
  // The cards from `first` on also stand as a near tree of this sort. Returns what marks them, for parts of the plant in other meshes.
  alsoNear(first,x,y,z,h,width,wind,exposed,tone,sort=sorts.tree) {
    if(!this.close)return 0;
    const turn=Math.floor(TURNS*ihash(Math.round(8*x),Math.round(8*z),617))+(h<low.under?TURNS:0);
    this.plants.push(x,y,z,h,width,wind,exposed,tone,sort,turn);
    // The vertex stage reads the turn out of the cards' stiffness (woodland.vert.wgsl).
    this.mark(first,2+2*turn);
    return 2+2*turn;
  }
  mark(first,taken) { for(let i=first;i<this.count;i++)this.flex[2*i+1]+=taken; }
  // Record the actual root level while the plant is being built. Stones
  // and other rigid triangles left between the plants get zero reach.
  rooted(first,level,stiffness=1) {
    this.flex ??= [];
    while(this.flex.length<first*2)this.flex.push(0,0);
    for(let i=first;i<this.count;i++)this.flex.push(Math.max(0,this.p[i*3+1]-level),stiffness);
  }
  build() {
    if(this.flex){
      this.limbs=new Float32Array(this.count*2);
      this.limbs.set(this.flex);
    }
    const mesh = super.build();
    mesh.crowns = new Float32Array(this.crowns);
    if(this.plants.length)mesh.plants=new Float32Array(this.plants);
    mesh.woodland=!!this.flex;
    return mesh;
  }
}

function coastalCrown(B,r,x,y,z,w,h,bearing,mat){
  const variation=r();
  for(let plane=0;plane<3;plane++){
    const a=bearing+plane*Math.PI/3, dx=Math.cos(a),dz=Math.sin(a);
    const lean=(r()-.5)*h*.6, spread=w*(.83+.24*r());
    const point=(u,v)=>[x+u*dx*spread+.12*v*w,y+v*h+u*lean,z+u*dz*spread];
    const corners=[point(-1,-1),point(1,-1),point(1,1),point(-1,1)];
    const uv=[[0,0,variation],[1,0,variation],[1,1,variation],[0,1,variation]];
    const left=norm3([-dx,.35,-dz]),right=norm3([dx,.38,dz]),up=[0,1,0];
    B.tri(corners[0],corners[1],corners[2],[uv[0],uv[1],uv[2]],mat,[left,right,up]);
    B.tri(corners[0],corners[2],corners[3],[uv[0],uv[2],uv[3]],mat,[left,up,up]);
  }
}

// The outline comes from where the woody limbs end. A terminal fan lies
// across its limb and a second, smaller spray catches the light on the top.
function coastalLeafFan(B,r,x,y,z,w,h,angle,tone){
  const dx=Math.cos(angle),dz=Math.sin(angle),mat=coastMaterial.coastalScrub;
  for(let layer=0;layer<2;layer++){
    const ax=layer?-dz:dx,az=layer?dx:dz,half=w*(layer?.69:1);
    const lift=(r()-.40)*h*.44,root=[x-.17*w*dx,y,z-.17*w*dz];
    const offset=(r()-.35)*w*.25,tilt=.30+.38*r(),seed=clamp(tone+.22*(r()-.5),0,1);
    const at=(u,v)=>[root[0]+u*half*ax+v*(offset*ax+tilt*h*dx),root[1]+v*h+lift*u,root[2]+u*half*az+v*(offset*az+tilt*h*dz)];
    const l=norm3([-ax,.44,-az]),right=norm3([ax,.44,az]),top=norm3([.35*dx,1,.35*dz]);
    const p=[at(-1,-.9),at(1,-.9),at(1,1),at(-1,1)];
    const uv=[[0,0,seed],[1,0,seed],[1,1,seed],[0,1,seed]];
    B.tri(p[0],p[1],p[2],[uv[0],uv[1],uv[2]],mat,[l,right,top]);
    B.tri(p[0],p[2],p[3],[uv[0],uv[2],uv[3]],mat,[l,top,top]);
  }
}

// Three faces meet at the end of a tapered twig. At deck distance its
// diameter is only a few pixels, even on a mature tree.
function coastalTwig(B,base,tip,radius,color){
  const axis=norm3([tip[0]-base[0],tip[1]-base[1],tip[2]-base[2]]);
  const across=norm3([-axis[2],0,axis[0]]),up=cross3(axis,across);
  const ring=[0,TAU/3,2*TAU/3].map(a=>add3(base,add3(scale3(across,radius*Math.cos(a)),scale3(up,radius*Math.sin(a)))));
  for(let i=0;i<3;i++)B.tri(ring[i],ring[(i+1)%3],tip,color,7);
}

function coastalTree(B,r,x,y,z,h,wind,exposed,conifer,tone){
  const first=B.count;
  const shape=r(),dx=Math.cos(wind),dz=Math.sin(wind);
  const windfall=exposed*(.50+1.12*shape),lean=h*(.06+.70*windfall);
  const spreading=!conifer && shape<.55;
  const bark=scale3([.106,.083,.055],.75+.51*r()),saltwood=scale3(bark,1.58);
  const foot=[x,y-.27,z],fork=[x+.29*lean*dx,y+h*(spreading?.17+.105*r():.26+.16*r()),z+.29*lean*dz];
  const leader=[x+lean*dx,y+h*(spreading?.73:.95),z+lean*dz],phase=r()*TAU;
  B.cyl(foot,fork,h*.042,h*.028,4,bark,7); B.cyl(fork,leader,h*.028,h*.008,4,bark,7);
  B.crowns.push(leader[0],leader[1],leader[2],h*(conifer?.33:.46));
  const count=conifer?5:spreading?5:4;
  for(let limb=0;limb<count;limb++){
    const u=limb/(count-1),a=phase+limb*2.40+.62*(r()-.5);
    const crown=conifer?1.18-.77*u:spreading?1.34-.39*u:.93-.25*u;
    const span=h*crown*(.28+.27*r());
    const reachX=span*(Math.cos(a)+1.02*windfall*dx),reachZ=span*(Math.sin(a)+1.02*windfall*dz);
    const root=mix3(fork,leader,.03+u*(conifer?.93:spreading?.66:.85));
    const elbow=[root[0]+.58*reachX,root[1]+h*(conifer?.004:spreading?.09:.13),root[2]+.58*reachZ];
    const tip=[root[0]+reachX,elbow[1]+h*(.05+.12*r()),root[2]+reachZ];
    B.cyl(root,elbow,h*(.023-.010*u),.009*h,3,bark,7);
    coastalTwig(B,elbow,tip,.010*h,saltwood);
    const w=h*crown*(conifer?.32:.33)*(.76+.43*r());
    coastalLeafFan(B,r,tip[0],tip[1],tip[2],w,w*(conifer?.48:spreading?.58:.78),a+.51,tone+.045*u);
    if(limb===1 || limb===3 && spreading){
      // A smaller outward fork breaks the silhouette of an older bough.
      const ax=Math.cos(a+1.13)*span*.55,az=Math.sin(a+1.13)*span*.55;
      const end=[elbow[0]+ax,elbow[1]+.041*h,elbow[2]+az];
      coastalTwig(B,elbow,end,.0085*h,bark);
      coastalLeafFan(B,r,end[0],end[1],end[2],w*.66,w*.31,a+1.32,tone-.075);
    }
  }
  // The seaward side of an old crown often retains a bleached broken limb.
  if(exposed>.34){
    const snag=[fork[0]-dx*.29*h,fork[1]+.12*h,fork[2]-dz*.29*h];
    B.cyl(fork,snag,.019*h,.009*h,3,saltwood,7);
    coastalTwig(B,snag,[snag[0]-.08*h*dx,snag[1]+.13*h,snag[2]-.08*h*dz],.009*h,saltwood);
  }
  B.rooted(first,y);
  if(conifer)B.alsoNear(first,x,y,z,.98*h,1,wind,clamp(lean/(.6*h),0,1),needleTone(tone),sorts.pine);
  else B.alsoNear(first,x,y,z,.98*h,1,wind,exposed,tone);
}

function coastalThicket(B,r,x,y,z,w,wind,tone,exposed=.5){
  const first=B.count;
  const phase=r()*TAU;
  for(let arm=0;arm<3;arm++){
    const a=phase+arm*2.4,reach=w*(.20+.47*r()),bx=x+reach*Math.cos(a),bz=z+reach*Math.sin(a);
    const mass=w*(.44+.35*r());
    coastalLeafFan(B,r,bx,y+w*(.21+.19*r()),bz,mass,mass*(.37+.25*r()),wind+.62*a,tone);
  }
  B.rooted(first,y,.52);
  B.alsoNear(first,x,y,z,.72*w,1.2,wind,exposed,tone,sorts.shrub);
}

// Strand grasses colonise dry sand in scattered runners. Seaweed cast by a
// high wash lodges along a separate, discontinuous contour. Both use the bed.
function* addCayStrand(B,I){
  const r=mulberry32(Math.floor(I.s[1]*19307)),wind=I.s[1],wx=Math.cos(wind),wz=Math.sin(wind);
  const clusters=Math.ceil(I.R*.90);
  for(let i=0;i<clusters;i++){
    yield;
    const a=r()*TAU,rim=I.R*islShapeJ(I,a),radius=(.33+.62*Math.sqrt(r()))*rim;
    const cx=radius*Math.cos(a),cz=radius*Math.sin(a);
    const u=wx*cx+wz*cz,v=-wz*cx+wx*cz;
    const swale=Math.sin(.059*v+.021*u+I.s[0]+.96*Math.sin(.033*u+I.s[2]));
    if(islHeightJ(I,cx,cz)<1.08 || swale<-.42 && r()<.84)continue;
    const tone=r(),width=1.5+5.3*r(),height=.34+.49*r();
    const count=5+Math.floor(10*r());
    for(let j=0;j<count;j++){
      const along=(r()-.5)*2*width,across=(r()-.5)*width;
      const x=cx+wx*along-wz*across,z=cz+wz*along+wx*across,y=islHeightJ(I,x,z);
      if(y<1.02)continue;
      const tuft=height*(.54+.68*r())*(1-.3*Math.abs(along)/width);
      const first=B.count;
      const blades=9+Math.floor(8*r());
      for(let k=0;k<blades;k++){
        const az=r()*TAU,dx=Math.cos(az),dz=Math.sin(az),h=tuft*(.48+.62*r());
        const lean=h*(.28+.70*r()),stem=.020+.046*h;
        const root=[x+h*dx*.23,y-.035,z+h*dz*.23];
        const elbow=[root[0]+dx*lean*.41+.13*wx*h,y+.69*h,root[2]+dz*lean*.41+.13*wz*h];
        const tip=[root[0]+dx*lean+.41*wx*h,y+h*(.74+.33*r()),root[2]+dz*lean+.41*wz*h];
        const base=mix3([.058,.069,.033],[.228,.202,.097],.61*tone+.36*r());
        const sun=mix3(base,[.416,.381,.180],.29+.28*r());
        const normal=norm3([dx*.36,.88,dz*.36]);
        const left=[root[0]-dz*stem,root[1],root[2]+dx*stem],right=[root[0]+dz*stem,root[1],root[2]-dx*stem];
        const turn=[elbow[0]-dz*stem*.65,elbow[1],elbow[2]+dx*stem*.65];
        const back=[elbow[0]+dz*stem*.65,elbow[1],elbow[2]-dx*stem*.65];
        B.tri(left,right,turn,[base,base,sun],0,[normal,normal,normal]);
        B.tri(right,back,turn,[base,sun,sun],0,[normal,normal,normal]);
        B.tri(back,tip,turn,sun,0,[normal,normal,normal]);
      }
      B.rooted(first,y,0);
    }
  }
  for(let i=0;i<Math.ceil(I.R*.41);i++){
    yield;
    const a=r()*TAU,dx=Math.cos(a),dz=Math.sin(a),rim=I.R*islShapeJ(I,a);
    const target=.53+.41*r(),reach=rim*.45;
    let lo=rim-reach,hi=rim;
    if(islHeightJ(I,dx*lo,dz*lo)<target)continue;
    for(let k=0;k<7;k++){
      const mid=(lo+hi)*.5;
      if(islHeightJ(I,dx*mid,dz*mid)>target)lo=mid;else hi=mid;
    }
    const pieces=4+Math.floor(9*r()),span=1.9+6*r();
    for(let j=0;j<pieces;j++){
      const along=(r()-.5)*span,across=(r()-.5)*1.65,rad=lo+across;
      const x=dx*rad-dz*along,z=dz*rad+dx*along,y=islHeightJ(I,x,z);
      if(y<.28)continue;
      const angle=a+1.57+.90*(r()-.5),len=.18+.89*r()**2;
      const ux=Math.cos(angle)*len,uz=Math.sin(angle)*len,thick=.028+.063*r();
      const colour=mix3([.063,.074,.031],[.230,.147,.072],r());
      const root=[x,y+.015,z],tip=[x+ux,islHeightJ(I,x+ux,z+uz)+.025,z+uz];
      const elbow=[x+.52*ux+thick*dz,y+.03+.066*r(),z+.52*uz-thick*dx];
      B.cyl(root,elbow,thick*.47,thick,4,colour,0);
      B.cyl(elbow,tip,thick,thick*.21,4,colour,0);
    }
  }
}

// A thorn grown away from the wind: a bent stem, a few bare limbs, and a low crown of many small sprays.
function windThorn(B,r,x,y,z,h,wind){
  const first=B.count,dx=Math.cos(wind),dz=Math.sin(wind),lean=h*(.22+.2*r()),bark=[.088,.071,.053];
  const knee=[x+.3*lean*dx,y+.36*h,z+.3*lean*dz],head=[x+lean*dx,y+.74*h,z+lean*dz];
  B.cyl([x,y-.3,z],knee,.036*h,.027*h,6,bark,0);
  B.cyl(knee,head,.027*h,.013*h,5,bark,0);
  const limbs=5+Math.floor(3*r()),tone=.52+.22*r();
  for(let i=0;i<limbs;i++){
    const a=wind+TAU*(i+.5*r())/limbs,reach=h*(.24+.2*r())*(1+.45*Math.cos(a-wind)),up=.80+.16*r()-.05*Math.cos(a-wind);
    const tip=[head[0]+reach*Math.cos(a),y+up*h,head[2]+reach*Math.sin(a)];
    B.cyl(mix3(knee,head,.35+.6*r()),tip,.012*h,.004*h,4,bark,0);
    for(let k=0;k<4;k++){
      const w=h*(.10+.06*r()),px=tip[0]+h*.24*(r()-.5),pz=tip[2]+h*.24*(r()-.5);
      coastalLeafFan(B,r,px,tip[1]+h*.13*(r()-.35),pz,w,w*(.62+.3*r()),r()*TAU,tone+.12*(r()-.5));
    }
  }
  for(let k=0;k<5;k++){
    const w=h*(.11+.06*r());
    coastalLeafFan(B,r,head[0]+h*.3*(r()-.5),y+h*(.88+.1*r()),head[2]+h*.3*(r()-.5),w,w*.7,r()*TAU,tone+.08);
  }
  B.rooted(first,y,.3);
  B.alsoNear(first,x,y,z,.94*h,1,wind,.7,tone-.3);
}

// A pine that has grown up in the wind: flat tiers carried to leeward on a bent stem.
function windPine(B,r,x,y,z,h,wind){
  const first=B.count,dx=Math.cos(wind),dz=Math.sin(wind),lean=h*(.1+.3*r()),kink=(r()-.5)*h*.2;
  const bark=scale3([.108,.085,.062],.75+.45*r());
  const fork=[x+.2*lean*dx-kink*dz,y+.42*h,z+.2*lean*dz+kink*dx],tip=[x+lean*dx-.4*kink*dz,y+.93*h,z+lean*dz+.4*kink*dx];
  B.crowns.push(tip[0],tip[1],tip[2],h*.36);
  B.cyl([x,y-.35,z],mix3([x,y,z],fork,.18),.047*h,.032*h,5,bark,0);
  B.cyl(mix3([x,y,z],fork,.17),fork,.032*h,.026*h,5,bark,0);
  B.cyl(fork,tip,.026*h,.008*h,5,bark,0);
  // Some have thinned and yellowed.
  const tiers=4,sprays=2,turn=r()*TAU,yellowed=r()<.4,leaf=yellowed?coastMaterial.coastalScrub:coastMaterial.pineNeedles;
  for(let tier=0;tier<tiers;tier++){
    const t=tier/(tiers-1),a=turn+tier*2.41+.4*r(),root=mix3(fork,tip,.02+.95*t),reach=h*(.36-.24*t)*(.8+.4*r());
    const ax=Math.cos(a)+.62*dx,az=Math.sin(a)+.62*dz,elbow=[root[0]+.55*reach*ax,root[1]+.035*h,root[2]+.55*reach*az];
    B.cyl(root,elbow,(.016-.007*t)*h,.007*h,3,bark,0);
    for(let j=0;j<sprays;j++){
      const across=(j-(sprays-1)/2)*.7,end=[elbow[0]+reach*(.45*ax-across*az),elbow[1]+h*(.03+.04*r()+.025*(j%2)),elbow[2]+reach*(.45*az+across*ax)];
      const w=h*(.17+.06*r())*(1.12-.3*t);
      coastalCrown(B,r,end[0],end[1]+.1*w,end[2],w,w*(.36+.16*r()),a+j*.7,leaf);
    }
  }
  B.rooted(first,y);
  B.alsoNear(first,x,y,z,1.04*h,1,wind,lean/(.6*h),needleTone(yellowed?.45:.08),sorts.pine);
}

// Pines planted along the ridge behind Setsail keep the wind off the town. Thorns have come up round the houses.
function* addTownWood(B,I,wind){
  const {origin}=shores.home,ox=Globe.dx(I.x-origin.x),oz=I.z-origin.z,r=mulberry32(90211),step=3.7;
  for(let u=-112;u<92;u+=step){
    yield;
    for(let d=72;d<330;d+=step){
      const px=u+3.4*r(),pd=d+3.4*r(),pick=r(),size=r(),x=px-ox,z=-pd-oz,y=islHeightJ(I,x,z);
      if(y<2.6 || Math.hypot(px-lookout.x,.6*(pd+lookout.z))<lookout.clearing)continue;
      const noise=.6*vnJ(px*.034,pd*.034,881)+.4*vnJ(px*.1,pd*.1,883);
      const pine=pick<.87*smooth(170,196,pd+34*(noise-.5))*smooth(.30,.42,noise),h=pine?(3.1+6.4*size*size)*(.7+.5*noise):3+2.1*size;
      const plot=nearestPlot('home',px,-pd).margin;
      if(!pine && (pick>.10 || plot>13))continue;
      // Boughs stay clear of roofs, lanes and crops, and the roots need more than a ledge.
      if(plot<2+.3*h || townGround(px,-pd,1.2+.12*h) || farmed(px,-pd,.8+.16*h))continue;
      const drop=Math.max(...[0,1,2,3,4,5].map(i=>Math.abs(islHeightJ(I,x+2*Math.cos(i*TAU/6),z+2*Math.sin(i*TAU/6))-y)));
      if(drop>1.7)continue;
      if(pine)windPine(B,r,x,y,z,h,wind+.3*(r()-.5));
      else windThorn(B,r,x,y,z,h,wind+.4*(r()-.5));
    }
  }
}

function* addIslandScrub(B,I){
  const town=I.kind==='setsail'?'home':I.kind==='lighthouse'?'cape':null;
  const origin=town && shores[town].origin;
  const seed=Math.floor(I.p[2]*7919),r=mulberry32(seed),groups=town?(town==='home'?225:150):Math.min(112,Math.ceil(I.R*.63));
  const climate=seaClimateAt(I.x,I.z,0);
  const wind=climate.windAngle+.2*Math.sin(I.s[1]),conifer=I.kind==='pines' || climate.warm<.55,woodland=I.R>250;
  for(let i=0;i<groups;i++){
    yield;
    const a=r()*TAU,rim=I.R*islShapeJ(I,a);
    const radius=rim*(woodland ? .49+.46*Math.sqrt(r()) : .94*Math.sqrt(r()));
    const cx=radius*Math.cos(a),cz=radius*Math.sin(a),inland=1-radius/rim;
    const lee=.53+.28*Math.cos(a-wind)+.19*vnJ(cx*.029,cz*.029,seed);
    const scale=woodland?1.76:1,spread=(2.6+Math.min(13,I.R*.034)*r())*scale;
    const tone=clamp((conifer?.15:.34)+.32*r()+.19*(1-lee),.04,.93);
    const height=(1.5+4.6*lee+2.4*inland)*(.77+.32*r())*(woodland?1.35:1);
    for(let j=0;j<7;j++){
      const offset=spread*(r()-.5)*2,x=cx+offset*Math.cos(wind)-spread*(r()-.5)*Math.sin(wind);
      const z=cz+offset*Math.sin(wind)+spread*(r()-.5)*Math.cos(wind),y=islHeightJ(I,x,z);
      if(y<2.2 || (I.light && Math.hypot(x-I.light.lx,z-I.light.lz)<8) || I.campBeach?.clearance(x,z)<2.5)continue;
      const grade=Math.hypot(islHeightJ(I,x+1,z)-y,islHeightJ(I,x,z+1)-y);
      if(grade>.94)continue;
      // The steps, walled churchyard and keeper's terrace have their own
      // planting. Consume the same random sequence for every trimmed shrub.
      let patch=B,beside=false;
      if(town){
        const u=Globe.dx(I.x-origin.x)+x, v=I.z-origin.z+z;
        const tended=town==='home' ? townGround(u,v,1) || nearestPlot(town,u,v).margin<3.6 || farmed(u,v,.8) : Math.hypot(u+82,v-61)<21;
        const lane=nearestLane(town,u,v).nearest;
        beside=town==='home' && lane<12;
        if(tended || lane<4)patch=new WoodlandMesh();
      }
      if(town){
        // Gorse and blackthorn keep to the gullies and the lee of the crest, low and close.
        const hollow=(islHeightJ(I,x+6,z)+islHeightJ(I,x-6,z)+islHeightJ(I,x,z+6)+islHeightJ(I,x,z-6))*.25-y;
        if(hollow<-.25)continue;
        // A few thorns and pines have grown up where the hill keeps the wind off.
        if(town==='home' && j<2 && hollow>.12 && grade<.7 && y>3.5)
          windThorn(patch,r,x,y,z,2.3+1.9*r()+1.5*clamp(hollow,0,1),wind+.31*(r()-.5));
        for(let k=0;k<6;k++){
          const bx=x+3.4*(r()-.5),bz=z+3.4*(r()-.5),w=.32+.42*r()*(1+.5*clamp(hollow,0,1));
          const by=islHeightJ(I,bx,bz);
          if(Math.hypot(islHeightJ(I,bx+1,bz)-islHeightJ(I,bx-1,bz),islHeightJ(I,bx,bz+1)-islHeightJ(I,bx,bz-1))>1.5)continue;
          const first=patch.count,turn=r()*TAU,shade=.60+.25*r();
          // Small sprays over a dome where people pass; elsewhere three broad ones hold the outline.
          if(beside)for(let spray=0;spray<10;spray++){
            const a=turn+spray*2.4,out=Math.sqrt((spray+.5)/10),size=w*(.27+.13*r());
            coastalLeafFan(patch,r,bx+w*out*Math.cos(a),by+w*(.66*Math.sqrt(1-.86*out*out)-.1),bz+w*out*Math.sin(a),size,size*(.7+.4*r()),a,shade+.16*(r()-.5));
          }else for(let arm=0;arm<3;arm++)
            coastalLeafFan(patch,r,bx+.3*w*(r()-.5),by+w*(.34+.16*r()),bz+.3*w*(r()-.5),w,w*(.55+.3*r()),turn+arm*2.1,shade);
          patch.rooted(first,by,.52);
          if(beside)patch.alsoNear(first,bx,by,bz,1.05*w,1.2,wind,1-lee,shade-.35,sorts.shrub);
        }
      }else if(j<(woodland?3:2) && grade<.70 && y>3.5 && lee+.60*inland>(woodland?.53:.67)){
        coastalTree(patch,r,x,y,z,height*(.63+.47*r()),wind+.31*(r()-.5),1-lee,conifer,tone);
      }else{
        const w=(1.3+2.3*r())*scale*(.75+.60*lee)*(woodland?1.22:1);
        coastalThicket(patch,r,x,y-.10*w,z,w,wind,tone+.05,1-lee);
      }
    }
  }
  if(town==='home')yield* addTownWood(B,I,wind);
  if(woodland){
    const sectors=Math.ceil(TAU*I.R/270);
    for(let sector=0;sector<sectors;sector++)yield* addHillsideWoods(B,I,sector,sectors);
  }
}

// A block parted from its bed along the joints: broken corners, hard layers standing out over soft ones down its sides, and
// a worn top that dips back the way `turn` faces away from. `long` and `deep` are half its breadths.
function addJointBlock(B,I,r,x,z,turn,long,deep,h,dip,color){
  const cx=Math.cos(turn),cz=Math.sin(turn),base=islHeightJ(I,x,z);
  const plan=[[1,-.9],[1.02,.45],[.62,1],[-.15,.92+.2*r()],[-.70,1.02],[-1,.52],[-.98,-.92]].map(([u,v])=>[u*(.78+.32*r()),v*(.74+.36*r()),.30*(r()-.62)]);
  const top=(u,v)=>base+h*.62+dip*v*deep+.10*h*Math.sin(3*u+turn);
  const at=(k,wide,drop)=>{
    // No two corners have worn alike.
    const chip=wide*(.95+.10*r()),u=plan[k][0]*chip,v=plan[k][1]*chip,worn=h*plan[k][2]*Math.exp(-2.5*(drop??h)/h),px=x+u*long*cx-v*deep*cz,pz=z+u*long*cz+v*deep*cx;
    return [px,drop===null?Math.min(islHeightJ(I,px,pz)-.30,top(u,v)-1.2*h):top(u,v)+worn-drop,pz];
  };
  const face=(p,q,o,tone)=>{
    const n=norm3(cross3(add3(q,scale3(p,-1)),add3(o,scale3(p,-1)))),lichen=smooth(.62,.95,n[1])*(.10+.22*r());
    const c=mix3(scale3(color,tone*(.88+.24*r())),[.200,.196,.118],lichen);
    B.tri(p,q,o,[c,c,c],coastMaterial.talus,[n,n,n]);
  };
  const ring=(wide,drop)=>plan.map((_,k)=>at(k,wide,drop));
  // Two rings to a layer, its upper edge and its lower one. Loose pieces have come away along fewer of them.
  const layers=long>.55?4:long>.25?2:1;
  const rows=[ring(.80+.12*r(),.01*h),ring(1,.07*h+.10*h*r())],tones=[.82];
  for(let drop=.14*h,layer=0;layer<layers;layer++){
    const wide=.05*layer+(layer%2?.90+.05*r():1+.07*r()),lower=drop+h*(.12+.20*r());
    if(layer){rows.push(ring(wide,drop+.02*h));tones.push(layer%2?.46:.80-.06*layer);}
    rows.push(ring(wide*(1+.03*r()),lower));tones.push(layer%2?.54:.84-.08*layer); drop=lower;
  }
  rows.push(ring(1.24,null));tones.push(.50);
  const crown=[x+.3*long*(r()-.5),top(0,0)+.10*h*(r()-.6),z+.3*deep*(r()-.5)];
  for(let k=0;k<plan.length;k++){
    const j=(k+1)%plan.length;
    face(rows[0][j],rows[0][k],crown,.86);
    for(let row=0;row+1<rows.length;row++){
      const over=rows[row],under=rows[row+1];
      face(under[k],over[k],over[j],tones[row]);face(under[k],over[j],under[j],tones[row]);
    }
  }
}
// A hard bed crops out of the slope. Joints part it into blocks that have each settled a little, their backs under the
// soil, and what the frost has worked loose lies below them. `w` is half its length, `d` half its breadth.
function addLedge(B,I,r,x,z,w,d,h,color,strike,least=.22){
  const ground=(u,v,a)=>islHeightJ(I,x+u*Math.cos(a)-v*Math.sin(a),z+u*Math.sin(a)+v*Math.cos(a));
  // Its broken face looks downhill.
  const turn=ground(0,d,strike)<ground(0,-d,strike)?strike:strike+Math.PI,cx=Math.cos(turn),cz=Math.sin(turn);
  const fall=(ground(0,-d,turn)-ground(0,d,turn))/(2*d),dip=clamp(.30*h/d-.40*fall,-.30,.20);
  const block=(u,v,a,long,deep,high,lean)=>{
    if(ground(u,v,turn)>least)addJointBlock(B,I,r,x+u*cx-v*cz,z+u*cz+v*cx,turn+a,long,deep,high,lean,scale3(color,.86+.28*r()));
  };
  for(let u=-w;u<w;){
    const long=clamp(w*(.11+.27*r()),.22,2.2),end=1-.45*((u+long)/w)**2;
    block(u+long,d*.6*(r()-.5),.32*(r()-.5),long,d*end*(.80+.35*r()),h*end*(.70+.6*r()),dip+.10*(r()-.5));
    u+=2*long+.05+.30*r()*r();
  }
  for(let i=0,loose=2+Math.floor((2+w)*r());i<loose;i++){
    const size=h*(.18+.44*r()*r());
    block(w*2.1*(r()-.5),d*(1.15+1.5*r()),TAU*r(),size*1.2,size*(.6+.4*r()),size*(.7+.6*r()),.6*(r()-.5));
  }
}
// A sector follows the surveyed coastline. Blocks collect beneath exposed
// rock ribs; sheltered patches farther inland carry crooked stems and crowns.
// Trees take root in the same surveyed bedrock as the terrain mesh. Depressions
// and sheltered faces sustain contiguous stands; exposed ridges and scarps
// divide the forest into drainages. Several depth layers hide their own trunks.
function woodlandShelter(I,x,z,seed){
  // Sheltered hollows follow long folds, interrupted by rocky noses. A
  // clump can continue across two mesh sectors on the same headland.
  const co=Math.cos(I.s[3]),si=Math.sin(I.s[3]),u=x*co+z*si,v=z*co-x*si;
  const fold=vnJ(u*.0025,v*.0044,seed+206);
  return .59*fold+.41*vnJ(u*.006+1.7*fold,v*.011,seed+211);
}
function* addHillsideWoods(B,I,sector,count){
  const seed=Math.round(I.s[1]*3517),r=mulberry32(seed+sector*79811);
  const heading=TAU*(sector+.5)/count,reachClimate=.85*I.R;
  const climate=seaClimateAt(I.x+Math.cos(heading)*reachClimate,I.z+Math.sin(heading)*reachClimate,0);
  const dry=climate.moisture<.45,northern=climate.warm<.43,heath=!dry && climate.moisture<.53;
  const island=I.R<=1250,volcanic=I.landGroup==='basalt-chain';
  const reach=Math.min(1260,I.R*.43),limit=island?clamp(.74*I.H,30,172):northern?334:dry?183:285;
  const rows=Math.ceil(reach/(island?53:48)),lanes=island?4:6;
  for(let row=0;row<rows;row++)for(let lane=0;lane<lanes;lane++){
    if(!lane)yield;
    const a=TAU*(sector+(lane+r())/lanes)/count,dx=Math.cos(a),dz=Math.sin(a);
    const inset=(island?Math.min(108,I.R*.17):42)+(row+r())*reach/rows;
    const radius=I.R*islShapeJ(I,a)-inset,x=radius*dx,z=radius*dz;
    const y=islHeightJ(I,x,z);
    if(y<3 || y>limit+35)continue;
    const e=islHeightJ(I,x+36,z),w=islHeightJ(I,x-36,z),n=islHeightJ(I,x,z+36),s=islHeightJ(I,x,z-36);
    const grade=Math.hypot(e-w,n-s)/72,basin=clamp(((e+w+n+s)*.25-y)/8,-1,1);
    const green=fbmJ(x*.0063,z*.0054,seed,3);
    const lee=clamp((w-e)*.009+(n-s)*.004,-.24,.24);
    // How open the ground is to the prevailing wind: its side of the island, less so in a hollow.
    const windward=clamp(.5-.62*Math.cos(a-climate.windAngle)-.35*basin,0,1);
    let size,stems,height,mixed;
    if(island){
      const edge=green+.23*basin+lee-(volcanic?.45:.31)-.52*smooth(.42,.95,grade)
        -.67*smooth(limit*.64,limit+30,y);
      if(edge<=0)continue;
      const full=smooth(0,.39,edge);
      size=(13+21*r())*(.76+.36*full);
      stems=Math.ceil(8*(.42+full)*(.65+size/42));
      height=(volcanic?5.8:8.)*(.67+.73*r())*(.79+.27*full);
      mixed=clamp(.10+.62*climate.warm+(volcanic?-.17:0)+.50*(green-.4),.08,.87);
    }else{
      const shelter=woodlandShelter(I,x,z,seed);
      const salt=smooth(15,315,inset),exposed=1-smooth(.30,.68,shelter);
      const edge=.68*green+.68*shelter+.28*basin+lee-(dry?.78:heath?.77:northern?.64:.61)
        -.51*smooth(.36,.91,grade)-.75*(1-salt)*exposed-.65*smooth(limit*.64,limit+30,y);
      if(edge<=0)continue;
      const full=smooth(0,.29,edge);
      size=(10+23*r())*(.69+.43*full);
      stems=Math.ceil((dry?8:heath?10:15)*(.24+full)*(.59+size/42));
      // The salt edge is squat. Mature trees stand higher in protected cuts
      // and grow over smaller trees in front of them.
      const maturity=(.27+.73*full)*(.66+.34*salt);
      height=(dry?7:heath?11:northern?17:14)*(.56+.81*r())*(.48+.70*maturity);
      mixed=clamp(.08+.75*climate.warm+.5*(green-.4),.08,.87);
    }
    for(let j=0;j<stems;j++){
      const t=TAU*r(),d=Math.sqrt(r())*size;
      const tx=x+Math.cos(t)*d,tz=z+Math.sin(t)*d*.83,base=islHeightJ(I,tx,tz)-.50;
      if(base<1)continue;
      // No firs stand among the near trees of the warm coast. Windward woods are lower and lean.
      const bare=B.close?windward:0;
      const h=height*(.67+.77*r())*(1-.24*d/size)*(1-.34*bare),az=r()*Math.PI;
      const broad=r()<mixed || B.close && climate.warm>.55,shade=broad?.73+.26*r():.05+.52*r();
      const span=h*(broad?.31+.16*r():.24+.12*r()),lean=(r()-.4)*h*.12+.2*h*bare*Math.cos(climate.windAngle);
      const leanZ=.2*h*bare*Math.sin(climate.windAngle);
      B.crowns.push(tx+lean,base+.78*h,tz,span);
      const first=B.count;
      const mat=coastMaterial.hillsideTrees;
      const uv=[[0,0,shade],[1,0,shade],[1,1,shade],[0,1,shade]];
      for(let k=0;k<2;k++){
        const cx=Math.cos(az+k*Math.PI/2),cz=Math.sin(az+k*Math.PI/2);
        const footL=[tx-span*cx,base,tz-span*cz],footR=[tx+span*cx,base,tz+span*cz];
        const topL=[footL[0]+lean,base+h,footL[2]+leanZ],topR=[footR[0]+lean,base+h,footR[2]+leanZ];
        const left=[-.68*cx,.73,-.68*cz],right=[.68*cx,.73,.68*cz],up=[0,1,0];
        B.tri(footL,footR,topR,[uv[0],uv[1],uv[2]],mat,[left,right,up]);
        B.tri(footL,topR,topL,[uv[0],uv[2],uv[3]],mat,[left,up,up]);
      }
      B.rooted(first,base);
      if(broad)B.alsoNear(first,tx,base+.5,tz,h-.5,1.05,climate.windAngle,bare,4*(shade-.73)*.8);
      else B.alsoNear(first,tx,base+.5,tz,h-.5,1.05,climate.windAngle,bare,needleTone(shade,sorts.spruce),sorts.spruce);
    }
  }
}

// On the copper coast a resistant bed dips back through the beach. Its
// wave-cut face breaks across the strike; the long opposite wing peters out.
function addCopperShelf(B,I,seed,x,z,along,length,depth,relief,hue){
  const dx=Math.cos(along),dz=Math.sin(along),r=mulberry32(seed*2879+219);
  const hand=r()<.5?-1:1,cut=.29+.33*r(),rise=relief*(.51+.17*r());
  const dip=(r()-.52)*.24,step=.17+.19*r(),rock=mix3(hue,[.155,.140,.112],.64);
  // The short vertical steps belong to the same projecting ledge. The
  // lowest row and the back of the gently tilted cap end below the terrain.
  const section=[[-1.03,-.52,.52],[-.86,.05,.64],[-.83,.25,.72],[-.79,.31,1.16],
    [-.58,.34,.97],[-.55,.37,.50],[-.54,.61,.65],[-.49,.66,1.15],
    [-.39,.66,.82],[-.40,.85,.74],[-.34,.96,1.20],[-.04,.92,1.04],
    [.28,.53,.84],[.67,-.18,.64],[.94,-.62,.59]];
  const faces=[],tones=[],stations=Array.from({length:29},(_,i)=>i/14-1);
  stations.push(cut-.018,cut+.018);stations.sort((a,b)=>a-b);
  for(const u of stations){
    const long=length*.75*u*hand,t=(u+1)*14;
    const fracture=vnJ(t*.25,2,seed),seam=vnJ(t*.67,5,seed);
    const split=smooth(cut-.019,cut+.020,u);
    const wing=smooth(-1,-.48,u)*(1.-smooth(.72,1.,u));
    const joint=vnJ(t*.29,9,seed),notch=smooth(-.45,-.34,u)*(1.-smooth(-.24,-.06,u));
    const front=depth*(.17*Math.sin(3.7*u+seed)+.30*(fracture-.5)+step*split+.25*notch);
    const tx=x+long*dx-front*dz,tz=z+long*dz+front*dx;
    const datum=islHeightJ(I,tx,tz);
    const crest=rise*wing*(.86+.15*u+.18*fracture-.76*split-.14*notch);
    const row=[],colors=[],lens=smooth(.28,.71,joint+.18*Math.sin(3.7*u+seed));
    for(const [v,h,tone] of section){
      const side=depth*(v*(.69+.25*wing)-.20+.09*(joint-.5)*h);
      const px=tx-side*dz,pz=tz+side*dx,ground=islHeightJ(I,px,pz);
      if(ground<.15)return;
      const buried=ground-.36-.09*depth;
      // The thinner wave-cut bench pinches out along strike. Where it has
      // crumbled, both ledges run together into one rubble-covered ramp.
      const face=smooth(-.99,-.34,v),intact=.15+.85*lens;
      const sectionHeight=v<-.34?lerp(.96*face,h,intact):h;
      const bed=datum+crest*(sectionHeight+dip*u)-.12*rise+.11*rise*(seam-.5);
      const edge=wing*smooth(-1.03,-.84,v)*(1.-smooth(.28,.93,v));
      const height=lerp(buried,Math.min(bed,ground+.95*crest+.1),edge);
      row.push([px,height,pz]);
      const streak=smooth(.48,.84,seam+.16*joint)*(1.-smooth(-.40,-.20,v));
      const heath=.58*smooth(.06,.78,v)*smooth(.23,.77,joint);
      const lip=v<-.34?lerp(.79+.15*face,tone,intact):tone;
      colors.push(mix3(scale3(rock,lip*(.79+.26*joint-.36*streak)),[.076,.079,.051],heath));
    }
    faces.push(row);tones.push(colors);
  }
  B.grid(faces,tones,coastMaterial.talus,hand>0);
  // Fallen splinters settle against the foot of the cut; their weathered
  // faces and irregular sizes lead from the bed into the shingle.
  for(let i=0;i<4+Math.floor(depth*.42);i++){
    const u=cut+(r()-.52)*.58,long=length*.75*u*hand,side=-depth*(.61+.48*r());
    const px=x+long*dx-side*dz,pz=z+long*dz+side*dx,y=islHeightJ(I,px,pz);
    if(y<.32)continue;
    const w=(.45+.18*depth)*(.34+.83*r());
    addShoreBoulder(B,I,r,px,y,pz,w,w*(.41+.29*r()),w*(.25+.22*r()),rock,along+.59*(r()-.5),true);
  }
}

// An exposed bed runs out into the foreshore. Its top dips back into
// the hill; a resistant lip shelters the darker, broken face underneath.
function addCoastalBed(B,I,r,x,z,along,length,depth,relief,color){
  const cx=Math.cos(along),cz=Math.sin(along),seed=Math.floor(r()*1703);
  if(I.landGroup==='west-fells')return addCopperShelf(B,I,seed,x,z,along,length,depth,relief,color);
  const faces=[],tones=[],profile=[-1,-.81,-.51,-.29,.10,.54,1];
  for(let i=0;i<=10;i++){
    const u=i/5-1,long=u*length*.5, row=[],colors=[];
    const dome=Math.max(0,1-u*u),pivot=.62*(vnJ(i*.32,1,seed)-.5);
    const lip=(1-.28*u)*(.31+.69*smooth(.21,.71,vnJ(i*.46,3,seed)));
    for(const v of profile){
      const side=depth*(v+pivot);
      const px=x+long*cx-side*cz,pz=z+long*cz+side*cx,base=islHeightJ(I,px,pz);
      if(base<.15)return;
      const cap=smooth(-.92,-.37,v)*(1.-smooth(-.37,1.,v));
      const fracture=vnJ(px*.085,pz*.085,seed);
      const h=relief*dome*cap*lip*(.58+.69*fracture);
      row.push([px,base+h-.42,pz]);
      const tone=.91+.24*fracture-.18*(1.-smooth(-.83,-.36,v));
      const heath=.45*smooth(-.13,.72,v)*smooth(.32,.70,fracture);
      colors.push(mix3(scale3(color,tone),[.061,.067,.037],heath));
    }
    faces.push(row);tones.push(colors);
  }
  B.grid(faces,tones,coastMaterial.coastalBed,true);
}
function* buildMainlandBank(I,sector,count){
  const B=new WoodlandMesh(I), seed=Math.floor(I.s[0]*8513), r=mulberry32(seed+sector*7919);
  const granite=I.landGroup==='north-reach', arid=I.landGroup==='red-coast';
  const rock=scale3(I.bedrock,granite?.70:.74);
  for(let group=0;group<8;group++){
    yield;
    const a=TAU*(sector+(group+.16+.68*r())/8)/count, ux=Math.cos(a),uz=Math.sin(a);
    const edge=I.R*islShapeJ(I,a);
    const headland=.5+.28*Math.sin(18*ux+13*uz+I.s[0]+1.2*Math.sin(7*uz))
      +.19*Math.sin(22*uz-12*ux+I.s[1]);
    const exposure=.78*headland+.22*vnJ(ux*21,uz*21,seed);
    // Low sandy margins can extend many metres inside the hydrographic edge.
    // Find the first dry ground on this ray before laying down any objects.
    let low=0,high=I.R*.16;
    for(let k=0;k<8;k++){
      const inset=(low+high)*.5, radius=edge-inset;
      if(islHeightJ(I,ux*radius,uz*radius)<.55) low=inset; else high=inset;
    }
    const rim=edge-high;
    const copper=I.landGroup==='west-fells',sedimentary=copper || arid;
    const faceSeed=vnJ(ux*53.7,uz*53.7,seed+29);
    const bedFace=.62*headland+.38*faceSeed;
    const strike=a+Math.PI*.5+.57*(faceSeed-.50)+.22*Math.sin(7*a+I.s[0]);
    // Dry cut banks show several pieces of the same angled bed. They come
    // to the surface as isolated ribs, with smaller split stones below.
    if(sedimentary && bedFace>(copper?.39:.47)){
      const reach=(copper?29:16)+(copper?48:38)*faceSeed;
      const depth=reach*(.12+.13*r()),rise=depth*(copper?.32+.35*r():.25+.24*r());
      const inset=2+depth*1.15+48*faceSeed*faceSeed;
      const shade=mix3(scale3(I.bedrock,copper?.65:.49),[.140,.139,.116],.45+.27*r());
      const runs=1+Math.floor(3*bedFace*r());
      for(let k=0;k<runs;k++){
        yield;
        const shift=(r()-.5)*reach*.6,radius=rim-inset-k*depth*(.58+.41*r());
        addCoastalBed(B,I,r,ux*radius-uz*shift,uz*radius+ux*shift,strike+.12*(r()-.5),
          reach*(.61+.58*r()),depth*(.82+.45*r()),rise*(.66+.52*r()),shade);
      }
    }
    if(bedFace>(sedimentary?.41:.32) && r()<.83){
      const field=vnJ(ux*28+7,uz*28-12,seed+17);
      const shelf=!sedimentary && field>.54 && r()<.45;
      const blocks=3+Math.floor(10*field),spread=12+34*field;
      const size=(.80+field*field*(granite?6.8:4.6))*(.6+.7*r());
      const drift=r()-.5,stone=mix3(scale3(rock,.66+.15*r()),[.106,.121,.112],.22+.31*r());
      for(let k=0;k<blocks;k++){
        const toe=k/blocks,shift=(r()-.5+toe*drift)*spread,radial=rim-(1-toe)*(5+17*field)-2*r();
        const x=ux*radial-uz*shift,z=uz*radial+ux*shift,y=islHeightJ(I,x,z);
        if(y<.22 || y>12)continue;
        const w=size*(k===0?1:(.15+.53*r())*(1-.41*toe)),d=w*(.29+.48*r());
        if(shelf && k===0){
          addLedge(B,I,mulberry32(Math.round(1e4*field)+sector),x,z,w,d,w*(.24+.18*r()),stone,strike);
          // It takes a fixed share of the sector's draws, so the stones and plants after it keep their places whatever its shape.
          for(let draw=0;draw<22;draw++)r();
        }
        else addShoreBoulder(B,I,r,x,y,z,w,d,w*(.27+.46*r()),stone,strike+.73*(r()-.5));
      }
    }
    const sheltered=vnJ(ux*48+3,uz*48+1,seed+93);
    const woodland=woodlandShelter(I,ux*(rim-85),uz*(rim-85),Math.round(I.s[1]*3517));
    const lee=clamp(.39*sheltered+.34*(1-exposure)+.54*woodland-.19,0,1);
    const climate=seaClimateAt(I.x+ux*rim,I.z+uz*rim,0),dry=climate.moisture<.45;
    if(lee<lerp(.48,.22,climate.moisture))continue;
    const wind=climate.windAngle+.44*Math.sin(a*2),conifer=climate.warm<.51;
    const treeCount=3+Math.floor(lerp(5,17,climate.moisture)*lee);
    const inland=18+104*lee*lee+37*r(),spread=24+55*lee;
    const standHeight=dry?3.2+3.1*r():5.6+6.1*r(),tone=(dry?.58:conifer?.13:.32)+.22*r();
    for(let k=0;k<treeCount;k++){
      const along=(r()-.5)*spread*1.76,across=(r()-.5)*spread;
      const radius=rim-inland+across,x=ux*radius-uz*along,z=uz*radius+ux*along,y=islHeightJ(I,x,z);
      const grade=Math.hypot(islHeightJ(I,x+2,z)-y,islHeightJ(I,x,z+2)-y)*.5;
      if(y<1.5 || grade>.87)continue;
      const fringe=clamp(Math.abs(along)/spread+.35*across/spread,0,1);
      if(r()<.22+.32*lee){
        if(grade>.65)continue;
        const h=standHeight*(1-.48*fringe)*(.69+.54*r());
        coastalTree(B,r,x,y,z,h,wind+.31*(r()-.5),clamp((exposure+.30*fringe)*(1.12-.69*lee)*(.52+.54*r()),0,1),conifer,tone);
      }else coastalThicket(B,r,x,y-.18,z,(1.4+2.5*r())*(1+.30*lee),wind,tone+.11);
    }
  }
  yield* addHillsideWoods(B,I,sector,count);
  return B.build();
}

// Both render passes only request mesh data. Geometry is generated between
// frames, in short steps shared with the coastal elevation streamer.
const nearbyScenery=new Map(), pendingScenery=new Set();

function gatherCrowns(out, mesh, x, y, z) {
  const trees=mesh?.crowns;
  if(!trees)return;
  for(let i=0;i<trees.length;i+=4){
    const dx=trees[i]-x,dz=trees[i+2]-z,flat=dx*dx+dz*dz;
    if(flat>=40*40)continue;
    const dy=trees[i+1]-y,r=trees[i+3],range=flat+dy*dy;
    // Nearby crowns dominate. Blend their bearings instead of switching
    // the stereo image abruptly when the closest tree changes.
    const weight=(r*r/(4+range))**2*(1-smooth(24*24,40*40,range));
    out.dx+=dx*weight; out.dz+=dz*weight; out.reach+=weight;
    if(dy>0)out.cover=Math.max(out.cover,(1-smooth(.75*r,r+5,Math.sqrt(flat)))*smooth(0,r,dy));
  }
}

export function sampleCanopy(out,I,shore,x,y,z){
  out.dx=out.dz=out.reach=out.cover=0;
  if(!I || shore>50)return;
  x-=I.x; z-=I.z;
  gatherCrowns(out,I.scenery || nearbyScenery.get(I.s)?.mesh,x,y,z);
  if(I.landGroup && I.bedrock && I.R>1250){
    const count=Math.ceil(TAU*I.R/270),mid=Math.floor(Math.atan2(z,x)*count/TAU);
    for(let k=-1;k<=1;k++){
      const key=I.id+'/'+((mid+count+k)%count);
      gatherCrowns(out,nearbyScenery.get(key)?.mesh,x,y,z);
    }
  }
  out.reach=-Math.expm1(-38*out.reach);
}
function requestScenery(key,x,z,keepRange,steps,immediate=false){
  const entry={x,z,keepRange,steps,mesh:null};
  nearbyScenery.set(key,entry);
  if(immediate){entry.mesh=finishScenery(steps);entry.steps=null;}
  else {pendingScenery.add(entry);scheduleCoastWork();}
  return entry;
}
function stepSceneryWork(queue=pendingScenery){
  const entry=queue.values().next().value;
  if(!entry)return;
  const part=entry.steps.next();
  if(part.done){
    entry.mesh=part.value;entry.steps=null;queue.delete(entry);
  }
}
// From the eye, which asked for them: ashore it can be hundreds of metres from the ship.
function releaseDistantScenery(x,z){
  for(const [key,entry] of nearbyScenery){
    if(Math.hypot(Globe.dx(entry.x-x),entry.z-z)<entry.keepRange)continue;
    pendingScenery.delete(entry);
    // The mesh's buffers go with its last reference; the GPU may still be reading them.
    nearbyScenery.delete(key);
  }
}
function* buildScrubMesh(I){
  const b=new WoodlandMesh(I);
  if(I.sandCay)yield* addCayStrand(b,I);
  else {
    if(I.type<3)yield* addIslandScrub(b,I);
    if(I.kind==='setsail'){
      yield* addCliffFall(b,I);
      yield* addQuayArmour(b,I);
    }
    yield* placeShoreRocks(b,I,I.bedrock,Math.round(I.s[0]*937),95);
  }
  return b.build();
}
// The stacks reach the island's vertex stage as ring and bearing with a surveyed height,
// so one mesh serves the depth, colour, resolve and mirror passes.
function* needleIslandRows(I,level){
  const {positions,normals,indices}=yield* needleRockTriangles(I,islShapeJ,level);
  const count=positions.length/3, pos=new Float32Array(count*2), survey=new Float32Array(count*4);
  for(let i=0;i<count;i++){
    const x=positions[3*i],y=positions[3*i+1],z=positions[3*i+2],a=Math.atan2(z,x);
    pos[2*i]=Math.hypot(x,z)/(I.R*islShapeJ(I,a)); pos[2*i+1]=a;
    survey.set([normals[3*i],normals[3*i+1],normals[3*i+2],y],4*i);
  }
  return makeMesh(islandAttributes([{loc:0,size:2,data:pos},{loc:1,size:4,data:survey}]),makeIndex(indices));
}
// The horizon mesh is always there. Stream the two finer ones just ahead of
// their 36/210-pixel drawing thresholds.
function needleSurveyMesh(I,lod,mainPixels){
  let mesh=I.needleHorizon;
  // A close scene link (or a recovered position) draws its selected LOD
  // immediately. Once sailing, fill the nearer levels between frames.
  const firstFrame=!scenePresented;
  const coarsest=firstFrame?Math.min(lod,1):1;
  const prefetch=mainPixels>=165?0:mainPixels>=28?1:2;
  const finest=firstFrame?lod:Math.min(lod,prefetch);
  for(let level=coarsest;level>=finest;level--){
    const key=I.id+'/survey/'+level;
    let entry=nearbyScenery.get(key);
    entry||=requestScenery(key,I.x,I.z,27000,needleIslandRows(I,level),firstFrame);
    if(entry.mesh && level>=lod)mesh=entry.mesh;
  }
  return mesh;
}
function polarSceneryView(I,pixels,frameTime){
  const key=I.id+'/ice/',levels=I.glacier?glacierMeshLevels:polarShelfMeshLevels;
  let mesh=I.iceHorizon, ready=3;
  // Prepare the next level before it is needed. Building from coarse to fine
  // also gives each streamed grid its exact starting surface after a cold load.
  const prefetch=pixels>178?0:pixels>28?1:2;
  let far;
  for(let level=2;level>=prefetch;level--){
    let entry=nearbyScenery.get(key+level);
    if(!entry){
      const [segments,rings]=levels[level];
      entry=requestScenery(key+level,I.x,I.z,27000+I.R*1.65,
        islandMeshRows(segments,rings,I,mesh.iceGrid,level>0));
    }
    if(level===2) far=entry;
    if(!entry.mesh) break;
    ready=level; mesh=entry.mesh;
  }
  const view=far.view ||= {target:2,goal:3,level:3,mesh:I.iceHorizon,parentMix:0,time:-1};
  if(view.time===frameTime) return view; // mirror, depth and main share one pose
  if(pixels>228) view.target=0;
  else if(pixels<32) view.target=2;
  else if((view.target===0 && pixels<190) || (view.target===2 && pixels>41)) view.target=1;
  const goal=Math.max(ready,view.target);
  // Freeze on the first frame a new target becomes available; a slow build,
  // background tab or an off-screen interval cannot consume the transition.
  const step=goal===view.goal?clamp(frameTime-view.time,0,65)/850:0;
  view.level+=clamp(goal-view.level,-step,step);
  const level=Math.floor(view.level);
  view.mesh=level===3?I.iceHorizon:nearbyScenery.get(key+level).mesh;
  view.parentMix=smooth(0,1,view.level-level);
  view.time=frameTime; view.goal=goal;
  return view;
}
function* buildShoreTurf(I,cx,cz,near){
  const B=new WoodlandMesh(I), climate=seaClimateAt(I.x,I.z,0), wind=climate.windAngle, arid=climate.moisture<.45;
  const town=I.kind==='setsail' && shores.home.origin, seed=Math.floor(I.s[1]*6151);
  const stone=scale3(I.bedrock,.9);
  yield* addShoreTurf(B,{cx,cz,seed,wind,arid,near,heightAt:(x,z)=>islHeightJ(I,x,z),
    keep(x,z){
      if(I.campBeach?.clearance(x,z)<.6)return false;
      if(!town)return true;
      const u=Globe.dx(I.x-town.x)+x,v=I.z-town.z+z;
      return !townGround(u,v) && !farmed(u,v);
    }},
    (r,x,y,z,w)=>coastalThicket(B,r,x,y-.05,z,w,wind,arid || town?.62:.36+.3*r()),
    (r,x,y,z,w)=>addShoreBoulder(B,I,r,x,y,z,w,w*(.6+.35*r()),w*(.5+.4*r()),stone,r()*TAU));
  return B.build();
}
// A voyage can go on from a berth beside a wood. What its first picture shows of that wood is then built at once, behind
// the opening page, and not between the frames that follow.
function woodAtDeparture(I){
  if(scenePresented || !underway || !wooded(I))return false;
  const x=Waves.originX+Boat.x, z=Waves.originZ+Boat.z, dx=Globe.dx(x-I.x), dz=z-I.z;
  return Math.hypot(dx,dz)-I.R*islShapeJ(I,Math.atan2(dz,dx))<stand.to;
}
const departsBesideWood=()=>Islands.active.some(woodAtDeparture);
// The near trees' meshes, one set for every wood. First asked for just ahead of the island's own wood, so they are there before the eye is.
function nearTreeMeshes(I){
  if(!wooded(I))return null;
  return (nearbyScenery.get('near trees') || requestScenery('near trees',I.x,I.z,I.R+4500,growTrees(),departsBesideWood())).mesh;
}
// Cells of standing grass follow the eye along any surveyed shore.
function collectShoreTurf(I,lx,lz,eye,vp,out){
  const ex=eye[0]-lx,ez=eye[2]-lz,reach=Math.ceil(TURF_REACH/TURF_CELL);
  const mx=Math.floor(ex/TURF_CELL),mz=Math.floor(ez/TURF_CELL);
  for(let cx=mx-reach;cx<=mx+reach;cx++)for(let cz=mz-reach;cz<=mz+reach;cz++){
    const x=(cx+.5)*TURF_CELL,z=(cz+.5)*TURF_CELL;
    const range=Math.hypot(x-ex,z-ez);
    if(range>TURF_REACH || Math.hypot(x,z)>I.R*islShapeJ(I,Math.atan2(z,x))+TURF_CELL)continue;
    const key=I.id+'/turf/'+cx+','+cz, near=range<TURF_CELL*1.3;
    const cell=near=>nearbyScenery.get(key+near) ||
      requestScenery(key+near,I.x+x,I.z+z,(near?2:1)*TURF_CELL+(near?0:TURF_REACH+2*TURF_CELL),buildShoreTurf(I,cx,cz,near));
    const far=cell(false).mesh, mesh=near && cell(true).mesh || far;
    if(mesh?.count && inView(vp,lx+x,lz+z,TURF_CELL*.75,50))out.push(mesh);
  }
}
function collectMainlandBanks(I,lx,lz,eye,vp,out){
  const count=Math.ceil(TAU*I.R/270), width=TAU/count;
  const dx=eye[0]-lx,dz=eye[2]-lz,range=Math.hypot(dx,dz);
  const half=range>1970?Math.asin(1970/range):Math.PI;
  const middle=Math.atan2(dz,dx), first=Math.floor((middle-half)/width)-1;
  const slices=Math.min(count,Math.ceil(2*half/width)+4);
  for(let k=0;k<slices;k++){
    const sector=((first+k)%count+count)%count, a=(sector+.5)*width;
    const radius=I.R*islShapeJ(I,a);
    const forestReach=Math.min(1260,I.R*.43),middle=radius-.5*forestReach;
    const nearest=clamp(dx*Math.cos(a)+dz*Math.sin(a),radius-forestReach,radius);
    if(Math.hypot(dx-nearest*Math.cos(a),dz-nearest*Math.sin(a))>2030 ||
      !inView(vp,lx+middle*Math.cos(a),lz+middle*Math.sin(a),470+.5*forestReach,Math.min(I.H+32,385)))continue;
    const key=I.id+'/'+sector;
    let bank=nearbyScenery.get(key);
    if(!bank){
      // The hill trees may extend >1 km inland. Retain from their joint
      // bounding circle with a further kilometre for a returning boat.
      const centreX=I.x+middle*Math.cos(a),centreZ=I.z+middle*Math.sin(a);
      bank=requestScenery(key,centreX,centreZ,3100+.5*forestReach,buildMainlandBank(I,sector,count),woodAtDeparture(I));
    }
    if(bank.mesh?.count)out.push(bank.mesh);
  }
}

// The palms stand off the camping beach of their cay; the scrub behind them stays the island's own.
function buildPalmGrove(I) {
  const B=new WoodlandMesh(), beach=I.campBeach, [,,vx,vz]=beach.axes;
  addPalms(B,(u,v)=>{ const p=beach.world(u,v), x=Globe.dx(p.x-I.x), z=p.z-I.z; return [x,islHeightJ(I,x,z),z]; },[-vx,-vz]);
  return B.build();
}
// Mangroves on a low sand bank. The oldest stand on its crest, the ones at the edge on stilts in the tide; the navigable
// gap between islets is open sea. What is built here is their distant look, and the plants that near-trees.js stands up.
function buildAtollGrove(I) {
  const branches=[], roots=[], trunks=I.trunks=[], B=new WoodlandMesh(I), seed=Math.floor(I.p[0]*5801)+717, r=mulberry32(seed), bark=[.13,.089,.048];
  const bedAt=(x,z)=>islHeightJ(I,x,z);
  // Three interlocking leaf sprays give each crown volume from the deck and
  // from above. The shared cutout material opens the perimeter into leaflets.
  function tree(x,z,ground,h,crownRadius){
    trunks.push({x,z,h});
    const start=B.count, a=r()*TAU, dx=Math.cos(a),dz=Math.sin(a), splay=h*(.13+.08*r());
    // One in the tide leans out over it, towards the light; on the crest they stand straighter.
    const wet=1-smooth(.5,2.6,ground), wind=Math.atan2(z,x)+1.5*(r()-.5), exposed=lerp(.12,.35+.65*r(),wet);
    const plant={x,z,h:h+.25*crownRadius,wind,exposed,sort:sorts.mangrove};
    plant.width=1.75*crownRadius/plant.h*(.86+.28*r());
    const bole=up=>{ const p=boleAt(plant,up); return [x+p[0],ground+p[1],z+p[2]]; };
    const base=bole(0),fork=bole(h*.40),top=bole(h*.74), own=[];
    base[1]-=.38;
    const branch=(...cylinder)=>own.push({cylinder,ground});
    B.crowns.push(top[0],top[1],top[2],crownRadius);
    branch(base,fork,h*.026,h*.022,5,bark,7); branch(fork,top,h*.022,h*.012,5,bark,7);
    const age=ihash(Math.round(x),Math.round(z),seed+85);
    const join=crownRadius*(.36+.37*age);
    for(let lobe=0;lobe<3;lobe++){
      const arm=a+lobe*TAU/3+.50*r(),reach=join*(1+.30*Math.sin(arm));
      const bx=top[0]+reach*Math.cos(arm),bz=top[2]+reach*Math.sin(arm);
      const by=top[1]+h*((lobe===0?.10:-.13)+.16*r()),size=crownRadius*(.58+.30*r());
      const first=[top[0]-.20*dx*splay,top[1]-h*(.12+.07*lobe),top[2]-.20*dz*splay];
      const elbow=[.5*(first[0]+bx),by-.12*h,.5*(first[2]+bz)];
      branch(first,elbow,h*(.024+.005*age),h*.013,4,bark,7);
      own.push({ground,twig:[elbow,[bx,by,bz],h*.015,bark]});
      coastalCrown(B,r,bx,by,bz,size,size*(.68+.22*r()),arm,coastMaterial.mangroveLeaves);
    }
    B.rooted(start,ground);
    const taken=B.alsoNear(start,x,ground,z,plant.h,plant.width,wind,exposed,2+r(),plant.sort);
    for(const part of own)branches.push({...part,taken});
    roots.push({seed:Math.floor(r()*2**31),height:h,wet,ground,boleAt:bole,bedAt});
  }
  const spacing=11.6, bound=Math.ceil(I.R*1.56/spacing);
  for(let row=-bound;row<=bound;row++) for(let col=-bound;col<=bound;col++){
    const x=(col+.5*(row&1)+.86*(r()-.5))*spacing,z=(row+.84*(r()-.5))*spacing*.90;
    const d=Math.hypot(x,z),radius=I.R*islShapeJ(I,Math.atan2(z,x));
    if(d>.935*radius) continue;
    const stand=fbmJ(x*.032,z*.032,seed,3),edge=1-d/radius;
    const ground=bedAt(x,z); if(ground<.45)continue;
    // Someone once cut a way up to the light, and nothing tall has grown back in it.
    const open=Math.min(I.keptClear?.(x,z) ?? Infinity,(I.campBeach?.clearance(x,z) ?? Infinity)+3); if(open<7.5)continue;
    // Close stands, thin ones and gaps where an old tree came down.
    const gap=vnJ(x*.047,z*.047,seed+19), thin=.62*smooth(.52,.24,gap);
    // Sheltered stands interlock across the high ground. Low shrubs fill
    // gaps between exposed trunks while leaving occasional bare rock and sand.
    if((stand>.29 || edge>.26) && r()>thin){
      const heightPatch=vnJ(x*.023,z*.023,seed+51);
      const h=(7+7*stand+3*r())*(.66+.31*smooth(.10,.32,edge)+.37*heightPatch)*(.66+.52*r());
      tree(x,z,ground,h,(4.95+3.2*stand+1.25*r())*(.70+.028*h));
    }
    if(open>12 && (stand>.40 || edge<.17 || thin>.3)){
      const bx=x+spacing*(r()-.5),bz=z+spacing*(r()-.5),floor=bedAt(bx,bz);
      // Young trees fill in below, crowns near the ground.
      const h=2.5+2.9*r(); if(floor>.1)tree(bx,bz,floor,h,h*(.60+.22*r()));
    }
  }
  // The edge of the bank, from its beach out to where the bed lies half a metre under the mean sea. Trees keep in
  // companies there with open sand between, the smallest farthest out.
  const fringe=Math.ceil(TAU*I.R/4.6);
  for(let j=0;j<fringe;j++){
    const a=(j+.8*r())*TAU/fringe, gap=vnJ(Math.cos(a)*5.1,Math.sin(a)*5.1,seed+8), level=lerp(-.55,.45,r()), young=r();
    if(gap<.36 || r()>2.2*(gap-.22))continue;
    let radius=I.R*islShapeJ(I,a)*1.12;
    while(radius>.8*I.R*islShapeJ(I,a) && bedAt(radius*Math.cos(a),radius*Math.sin(a))<level)radius-=.4;
    const x=radius*Math.cos(a),z=radius*Math.sin(a),ground=bedAt(x,z);
    // Boats come in to the landing of a tower.
    if(ground<-.7 || I.keptClear?.(x,z)<15 || I.campBeach?.clearance(x,z)<5)continue;
    const h=lerp(3.1,8.4,young**1.3)*lerp(.80,1.05,smooth(-.5,.5,ground));tree(x,z,ground,h,h*(.52+.20*r()));
  }
  I.groveJob={steps:buildGroveWood(I,branches)}; I.groveRoots=roots;
  return B.build();
}

// Begin timber well outside its 2.3 km draw range. A voyage that starts
// beside the roots or a camera already in range needs them on its first frame.
function prepareGroveWood(I,immediate){
  const job=I.groveJob;
  if(immediate){
    pendingGroves.delete(job);
    job.mesh=finishScenery(job.steps); job.steps=null;
  }else if(!pendingGroves.has(job)){
    pendingGroves.add(job); scheduleCoastWork();
  }
}
// The crowns define the distant silhouette. Timber is visible inside 2.3 km.
function* buildGroveWood(I,branches){
  const wood=new WoodlandMesh();
  for(const part of branches){
    yield;
    const first=wood.count;
    if(part.twig)coastalTwig(wood,...part.twig);
    else wood.cyl(...part.cylinder);
    wood.rooted(first,part.ground);
    if(part.taken)wood.mark(first,part.taken);
  }
  I.groveWood=wood.build();
  return I.groveWood;
}

// Their stilts are finer still. They are built between frames well before they can be made out, or at once for a voyage
// that starts among them, before its first frame.
function groveStilts(I,immediate=woodAtDeparture(I)){
  const key=I.s+'/stilts';
  const entry=nearbyScenery.get(key) || requestScenery(key,I.x,I.z,I.R+2600,buildGroveStilts(I.groveRoots));
  if(immediate && entry.steps){
    entry.mesh=finishScenery(entry.steps); entry.steps=null;
    pendingScenery.delete(entry);
  }
  return entry.mesh;
}
function* buildGroveStilts(roots){
  // A few trees to a mesh, so that no one frame has a whole island's roots to hand to the GPU.
  const meshes=[];
  for(let i=0;i<roots.length;i+=24){
    const mesh=new WoodlandMesh();
    for(const root of roots.slice(i,i+24)){
      const first=mesh.count;
      yield* stilts(mesh,mulberry32(root.seed),root);
      mesh.rooted(first,root.ground);
    }
    if(mesh.count){ yield; meshes.push(mesh.build()); yield; }
  }
  return meshes;
}

// Queued and resident coastal work, for the diagnostic panel (#435).
const coastWork = () => ({tiles:pendingCoastalTiles.size, scenery:pendingScenery.size, groves:pendingGroves.size,
  shoreJobs:ShorePropagation.jobs.length, resident:nearbyScenery.size});
export { addLedge, departsBesideWood, woodAtDeparture, needleTone, noRelief, WoodlandMesh, ISL_CELL, Islands, coastWork, SleeperPassage, addIslandScrub, bindCoastalSurvey, islandAttributes, reliefInstances, buildAtollGrove, buildIslandMesh, buildPalmGrove, buildScrubMesh, coastalRadius, coastalSurvey, collectMainlandBanks, collectShoreTurf, finishScenery, groveStilts, islHeightJ, islShapeJ, strandBed, islandMeshRows, nearbyScenery, nearTreeMeshes, needleIslandRows, needleSurveyMesh, outerSkerries, polarSceneryView, prepareGroveWood, releaseDistantScenery, requestScenery, scheduleCoastWork, islandSightRange };
