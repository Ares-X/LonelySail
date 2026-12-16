import { TAU, bearingDeg, clamp, mulberry32, smooth } from '../core/math.js';
import { placePoint, places, worldDatum, worldLandGroups } from './layout.js';

// Retain the current startup and map interfaces. The harbour does not define the chart datum.
const DEPARTURE=placePoint('home');
const HARBOURS=places.filter(place=>place.kind==='harbour').map(({id,name,description})=>
  ({id,name,...placePoint(id),description,kind:'harbour',R:8,radius:40}));
const homeBayShore=placePoint('home-bay-shore');
const bay=places.find(place=>place.id==='home-bay');
const homeBayBerth={id:bay.id,kind:bay.kind,symbol:bay.symbol,name:bay.name,...placePoint(bay.id),
  R:bay.R,radius:bay.radius,description:bay.description};

// The navigation chart is an equidistant cylinder at game scale. The
// simulation keeps continuous metres on deck; chart longitudes repeat.
const zMin=worldDatum.z-worldDatum.south, zMax=worldDatum.z+worldDatum.north;
const equator=worldDatum.z+worldDatum.equatorOffset;
const Globe = {
  zMin,zMax,zSpan:zMax-zMin,zCenter:(zMin+zMax)/2,
  width:worldDatum.width,
  matchesWorldPlate(width,height){return width>0 && Math.round(width*this.zSpan/this.width)===height;},
  dx(delta){return delta-this.width*Math.floor(delta/this.width+.5);},
  xNear(x,reference){return reference+this.dx(x-reference);},
  latitude(z){return clamp((z-equator)/(z>=equator?zMax-equator:equator-zMin),-1,1);},
  zAtLatitude(latitude){return equator+clamp(latitude,-1,1)*(latitude>=0?zMax-equator:equator-zMin);}
};
// Each shoal, front or gyre has its own extent across and along the current.
// The two harmonics below describe the same boundary on the chart and on the water.
const seaPlaces=places.filter(place=>place.kind==='sea').map(({id,name,inner,R,aspect,angle,phase,description,appearance,symbol},index)=>
  ({id,name,kind:'sea',...placePoint(id),inner,R,aspect,angle,phase,cos:Math.cos(angle),sin:Math.sin(angle),description,appearance,symbol,index}));
const northSeaPlaces=seaPlaces.filter(sea=>!sea.appearance);
const visualFamilies=northSeaPlaces.map(north=>seaPlaces.filter(sea=>sea===north || sea.appearance===north.id));
const renderSlots=visualFamilies.length;
const SeaRegions = {
  places:seaPlaces, terrainSeas:northSeaPlaces,
  weights:new Float32Array(seaPlaces.length), bounds:new Float32Array(4*renderSlots), shapes:new Float32Array(4*renderSlots),
  render:{places:[...northSeaPlaces],weights:new Float32Array(renderSlots),x:NaN,z:NaN},
  edge(a,theta){return 1+.12*Math.sin(2*theta+a.phase)+.07*Math.sin(3*theta-a.phase);},
  metric(a,x,z){
    const dx=Globe.dx(x-a.x), dz=z-a.z;
    const along=a.cos*dx+a.sin*dz, across=(-a.sin*dx+a.cos*dz)/a.aspect;
    return Math.hypot(along,across)/this.edge(a,Math.atan2(across,along));
  },
  rim(a,theta){
    const radius=a.R*this.edge(a,theta), along=radius*Math.cos(theta), across=radius*a.aspect*Math.sin(theta);
    return {x:a.x+along*a.cos-across*a.sin,z:a.z+along*a.sin+across*a.cos};
  },
  at(x,z){
    let nearest=null,ratio=1;
    for(const a of this.places){
      const r=this.metric(a,x,z)/a.R;
      if(r<ratio){nearest=a;ratio=r;}
    }
    return nearest;
  },
  sample(x,z,weights=this.weights){
    for(const [i,a] of this.places.entries()){
      const m=this.metric(a,x,z);
      weights[i]=1-smooth(a.inner*a.inner,a.R*a.R,m*m);
    }
    return weights;
  },
  prepareRender(x,z){
    const render=this.render;
    if(x!==render.x || z!==render.z){
      render.x=x;render.z=z;
      for(const [i,family] of visualFamilies.entries()){
        // Nearby water can borrow one authored appearance. Far frames keep the
        // original footprint unless a new matching sea is closer to the boat.
        let picked=family[0],distance=this.metric(picked,x,z)-picked.R;
        for(let j=1;j<family.length;j++){
          const candidate=family[j],d=this.metric(candidate,x,z)-candidate.R;
          if(d<distance){picked=candidate;distance=d;}
        }
        if(picked===render.places[i])continue;
        render.places[i]=picked;
        this.bounds.set([0,0,picked.inner*picked.inner,picked.R*picked.R],i*4);
        this.shapes.set([picked.cos,picked.sin,1/picked.aspect,picked.phase],i*4);
      }
    }
    for(const [i,sea] of render.places.entries())render.weights[i]=this.weights[sea.index];
    return render;
  },
  relativeBounds(originX,originZ){
    for(const [i,sea] of this.render.places.entries()){
      this.bounds[i*4]=Globe.dx(sea.x-originX);this.bounds[i*4+1]=sea.z-originZ;
    }
  }
};
for(const [i,sea] of SeaRegions.render.places.entries()){
  SeaRegions.bounds.set([0,0,sea.inner*sea.inner,sea.R*sea.R],i*4);
  SeaRegions.shapes.set([sea.cos,sea.sin,1/sea.aspect,sea.phase],i*4);
}
const nearSeaWeights=SeaRegions.render.weights.subarray(0,4), distantSeaWeights=SeaRegions.render.weights.subarray(4);
const nearSeaBounds=SeaRegions.bounds.subarray(0,16), distantSeaBounds=SeaRegions.bounds.subarray(16);
const turtleHabitat=placePoint('turtle-habitat');
const southCoralTurtleHabitat=placePoint('south-coral-turtle-habitat');
const {name:inkName,radius:inkRadius,description:inkDescription,along,across}=places.find(place=>place.id==='ink-sea');
const inkSeaMark={...placePoint('ink-sea'),name:inkName,radius:inkRadius,description:inkDescription,along,across};
const coastalBedrock={
  shale:[.235,.245,.215], sandstone:[.37,.298,.204],
  'west-fells':[.34,.235,.14], 'red-coast':[.342,.174,.095],
  'north-reach':[.35,.354,.327], 'east-cape':[.217,.258,.233],
  'basalt-chain':[.158,.166,.165], 'wind-chain':[.34,.302,.213],
};
function chartedIsland(kind, name, description, dx, dz, type, R, H, seed, terrainSeeds) {
  return islandAt(kind,name,description,worldDatum.x+dx,worldDatum.z+dz,type,R,H,seed,terrainSeeds);
}
function islandAt(kind,name,description,x,z,type,R,H,seed,terrainSeeds) {
  const r = mulberry32(seed);
  return {
    id: 'charted-' + kind, kind, name, description, type, R, H,
    silt: ['dagon','rlyeh','dagon-tablet','devil-reef'].includes(kind),
    bedrock: kind==='lighthouse'?coastalBedrock.sandstone:null,
    x,z,
    a: [0.18, 0.12, 0.075, 0.035], p: Array.from({ length: 4 }, () => r() * TAU),
    s: terrainSeeds || Array.from({ length: 4 }, () => r() * TAU),
    warm: kind === 'pines' || kind === 'needles' ? 0.22 : 0.76,
    light: null,
  };
}
// Parts overlap at headlands and polar capes. Each part has the same actual
// coastline in the chart, the terrain mesh, the keel survey and the breakers.
function buildWorldLand() {
  const parts=[];
  function group(id,name,description,kind,rows,label=true) {
    rows.forEach(([x,z,r,h,type,seed,amp],index)=>{
      const I=chartedIsland(id+'-'+index,name,description,x,z,type,r,h,seed);
      I.landGroup=id; I.labelLand=label && index===0;
      if(coastalBedrock[id]) I.bedrock=coastalBedrock[id];
      if(amp) I.a=amp;
      I.iceCap=kind==='ice'; I.grove=kind==='grove';
      I.warm=I.iceCap?.04:I.grove?.98:clamp(1.05-1.05*Math.abs(Globe.latitude(I.z)),.12,.95);
      parts.push(I);
    });
  }
  for (const {id,name,description,kind,parts,label} of worldLandGroups)
    group(id,name,description,kind,parts,label);
  const polar=placePoint('polar-drift');
  const outlet=chartedIsland('twin-ridge-glacier','双脊冰川',
    '北冕冰原的两道冰流在这里汇合，冰舌尽头是一道临海的蓝冰断崖。',polar.x-worldDatum.x+750,polar.z-worldDatum.z+1920,1,1200,345,43671);
  Object.assign(outlet,{iceCap:true,glacier:true,warm:.035,landGroup:'twin-ridge-glacier',labelLand:true,
    a:[.365,.042,.034,.021],p:[-Math.PI*.5,.48,2.25,4.1]});
  parts.push(outlet);
  for(const side of [-1,1]){
    const rows=[];
    for(let i=0;i<16;i++){
      const x=(i-8)*Globe.width/16, polarBay=side===1 && Math.abs(Globe.dx(worldDatum.x+x-polar.x))<6400;
      const edge=(side===1?Globe.zMax:Globe.zMin)-worldDatum.z;
      const z=edge+side*(1530+410*Math.sin(i*1.71+side));
      const r=polarBay?4220:4750+410*Math.sin(i*1.37);
      rows.push([x,z,r,180+105*(1+Math.sin(i*2.58+side)),i%3===0?0:1,13102+i+(side+1)*119,
        [.115,.076,.040,.023]]);
    }
    group(side>0?'north-ice':'south-ice',side>0?'北冕冰原':'南冠极陆',
      '厚实的极地冰架横在海尽头，冰岬间能避风，没法再往里开。','ice',rows);
  }
  // The harbour owns the chart label and navigation target. Its south bank
  // is surveyed land, not a second destination at the same port.
  const shore=placePoint('charted-setsail');
  const town=islandAt('setsail','起航港岸','渔市倚着石砌岸墙，两条小巷通往坡顶墓园。',shore.x,shore.z,1,160,38,816);
  town.a=[.04,.03,.02,.015];
  town.bedrock=coastalBedrock.sandstone;
  town.labelLand=false;
  parts.push(town);
  return parts;
}

const chartedLandmarks=places.filter(place=>place.kind==='landmark')
  .map(({id,landform,name,description,type,R,H,seed,terrainSeeds})=>{
    const {x,z}=placePoint(id);
    return islandAt(landform,name,description,x,z,type,R,H,seed,terrainSeeds);
  });
const chartedWorldLand=buildWorldLand();

const elderBanks = chartedLandmarks.filter(i=>i.kind==='dagon' || i.kind==='rlyeh').map(island=>{
  const sleeper=island.kind==='rlyeh', yaw=sleeper?.64:2.36;
  return { sleeper, yaw, cos:Math.cos(yaw), sin:Math.sin(yaw), scale:sleeper?270:200,
    phase:sleeper?8:39, x:island.x+(sleeper?-155:110), z:island.z+(sleeper?-190:-162) };
});
const sleeperBank=elderBanks.find(site=>site.sleeper);

const tabletSite=chartedLandmarks.find(i=>i.kind==='dagon-tablet');
const devilReef=chartedLandmarks.find(i=>i.kind==='devil-reef');
const pineIsland=chartedLandmarks.find(site=>site.kind==='pines');

const moonGateIsland=chartedLandmarks.find(site=>site.kind==='arch');
const moonGateSight = {angle:.49, u:14, v:-40};

const pineLandingWater=placePoint('pine-landing-water');
const temple=places.find(place=>place.id==='sunken-temple');
const templeSite={kind:temple.kind,id:temple.id,name:temple.name,description:temple.description,
  ...placePoint(temple.id),R:temple.R};

// Range and true bearing from one point to another, taking the short way round the world.
function chartLeg(x,z,toX,toZ) {
  const dx=Globe.dx(toX-x), dz=toZ-z;
  return {x:x+dx,z:toZ,range:Math.hypot(dx,dz),bearing:bearingDeg(Math.atan2(-dx,dz))};
}
// The harbour whose berth holds this point, if any.
const harbourNear=(x,z)=>HARBOURS.find(p=>chartLeg(x,z,p.x,p.z).range<=p.radius) || null;

export {
  DEPARTURE, Globe, HARBOURS, SeaRegions, chartedIsland, chartedLandmarks, chartLeg, chartedWorldLand, harbourNear,
  coastalBedrock, devilReef, distantSeaBounds, distantSeaWeights, elderBanks, homeBayBerth,
  homeBayShore, inkSeaMark, moonGateIsland, moonGateSight, nearSeaBounds, nearSeaWeights, southCoralTurtleHabitat,
  pineIsland, pineLandingWater, sleeperBank, tabletSite, turtleHabitat, templeSite
};
