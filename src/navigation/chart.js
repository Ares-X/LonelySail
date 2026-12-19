import { seaClimateAt } from '../world/climate.js';
import { OffshoreMail } from '../harbour/offshore-mail.js';
import { harbourAt } from '../harbour/port.js';
import { Activity } from '../voyage/activity.js';
import { CompassTape } from '../ui/compass-tape.js';
import { FogWater } from '../harbour/fog-water.js';
import { TempleView } from '../voyage/temple-view.js';
import { Boat, noGoAngle } from '../vessels/boat-state.js';
import { DEPARTURE, Globe, HARBOURS, harbourNear, chartLeg, SeaRegions, homeBayBerth, templeSite } from '../world/geography.js';
import { byId, setReadout, setReadoutAttribute } from '../ui/dom.js';
import { voyages } from '../voyage/catalog.js';
import { TAU, angWrap, clamp, lerp, mulberry32, smooth, radiansPerDegree, bearingDeg } from '../core/math.js';
import { CALM_WIND, OVR, SeaRisk, Weather, vnJ } from '../world/weather.js';
import { ISL_CELL, Islands, islHeightJ, islShapeJ, outerSkerries, islandSightRange } from '../world/coastlines.js';
import { harbourContact } from '../world/landmarks.js';
import { fogChartless, northernFog } from '../world/layout.js';
import { northernLighthouseMarks } from './northern-lighthouse-marks.js';
import { communityV1 } from '../community/world-v1.js';
import { Snd } from '../audio/soundscape.js';
import { voyageSlot } from '../storage/keys.js';
import { polarMouths } from '../world/polar-passages.js';
import { journalChoice } from '../i18n/fishing-journal.js';
import { ChartSurvey } from './chart-survey.js';
import { chartedPlaceName, chartedPlaceNote, worldWords } from '../i18n/world-places.js';
import { chartSymbol, composeSeaStamp, drawSeaStamps, shadeFogMargins } from './chart-paper.js';
import { PassagePilot, SailTrial } from './pilotage.js';

import { skyReading } from '../world/sky.js';
import { fishingGrounds, tideLine } from '../fishing/grounds-and-gear.js';

import { S } from '../voyage/state.js';
import { Ledger } from '../storage/ledger.js';
import { Freight } from '../harbour/freight.js';

import { FogVoyage } from '../harbour/fog-voyage.js';
import { Anchorage, CampShore, setSail, UI } from '../voyage/aboard.js';
import { HarbourContracts } from '../harbour/contracts.js';

import { chartForecastSky, chartSteeringText, navigationText, quayClinkText, quayHandoverText } from './text.js';
import { t } from '../i18n/language.js';

/* ---------- Nautical chart (north = +Z, east = -X) ---------- */
const speedReading = (asternPrefix='倒航 ') => Boat.backing ? asternPrefix + (-Boat.u*1.944).toFixed(1) : (Math.max(Boat.u,0)*1.944).toFixed(1);
const bearingText = deg => String(Math.round(deg) % 360).padStart(3, '0') + '°';
const distanceText = (m, precision=1) => m < 1000 ? navigationText('meters',{value:Math.round(m)}) :
  navigationText('nauticalMiles',{value:(m / 1852).toFixed(precision)});
const harbourApproachRange=1800;
const lostFix=()=>navigationText('lostFix');
function writeShareStatus(status,key) {
  status.dataset.navigationText=key;
  setReadout(status,navigationText(key));
}
// The frigate grounds in 3.72 m. Sound the centreline and both sides of a
// turning ship, using the same seabed as the keel, including across 180°.
const passageRoom = 16;
Globe.clearLeg = function(x, z, goalX, goalZ, room=passageRoom) {
  if (![x,z,goalX,goalZ].every(Number.isFinite)) return false;
  if (Math.min(z,goalZ)-room<Globe.zMin || Math.max(z,goalZ)+room>Globe.zMax) return false;
  const dx = Globe.dx(goalX-x), dz = goalZ-z, length = Math.hypot(dx,dz);
  const deep = (x,z) => Islands.chartDepth(x,z) <= -4;
  if (!length) {
    const safe = (x,z) => deep(x,z) && !harbourContact(x,z,0,1,0,0);
    return safe(x,z) && safe(x-room,z) && safe(x+room,z) && safe(x,z-room) && safe(x,z+room);
  }
  // Fixed piers and gangways are narrower than the sounding interval.
  // Sweep the entire corridor so a narrow fender cannot sit between samples.
  if (harbourContact(x+dx/2,z+dz/2,dx/length,dz/length,length/2,room)) return false;
  const sideX = -room*dz/length, sideZ = room*dx/length;
  const steps = Math.ceil(length/20);
  for (let i=0;i<=steps;i++) {
    const atX=x+dx*i/steps, atZ=z+dz*i/steps;
    if (!deep(atX,atZ) || !deep(atX+sideX,atZ+sideZ) || !deep(atX-sideX,atZ-sideZ)) return false;
  }
  return true;
};

// Water the helm keeps clear ahead of the hull. The passage pilot hands the
// helm back when its track runs out of it, so a planned change of tack needs it
// all round the turning point: a square rig wears through a full half circle.
const helmRoom = speed => Math.max(16, Boat.ship.length*1.3, speed*7);
const roomToTurn = (p, room) => Array.from({length:8}, (_,i) => i*TAU/8)
  .every(a => Globe.clearLeg(p.x, p.z, p.x+room*Math.sin(a), p.z+room*Math.cos(a)));

// A stopped boat can be afloat but inside the 16 m turning margin. Sound
// straight strokes towards open water before asking for a full turning circle.
// The hull keeps its current attitude during this short push, not the bearing
// of a turn it has no room to perform.
function offing(x,z) {
  const {I,d}=Islands.nearestShore(Boat.x,Boat.z);
  if (!I || d>90 || Boat.shoal || OffshoreMail.towing || roomToTurn({x,z},helmRoom(0))) return null;
  const out=Math.atan2(Globe.dx(x-I.x),z-I.z);
  for(const offset of [0,.38,-.38,.76,-.76,1.14,-1.14]) {
    const dx=Math.sin(out+offset), dz=Math.cos(out+offset);
    let bed=Islands.chartDepth(x,z);
    for(let r=2;r<=150;r+=2) {
      const px=x+r*dx, pz=z+r*dz, depth=Islands.chartDepth(px,pz);
      if(depth>Math.max(-4,bed+.05) || harbourContact(px,pz,Math.sin(Boat.heading),Math.cos(Boat.heading),
        Boat.ship.length*.48,Boat.ship.beam*.5+Boat.ship.hullOffset)) break;
      bed=depth;
      if(r>=30 && r%10===0 && roomToTurn({x:px,z:pz},helmRoom(0)*2.5))return {x:px,z:pz};
    }
  }
  return null;
}

// A crossing has two constraints at once: a fair exit and a final reach
// into the berth. Intersect both rays before committing to either tack.
function crossingTacks(x,z,goal,wind,nav) {
  const offset=angWrap(nav.bearing*radiansPerDegree-wind);
  const reach=Boat.ship.squareRig ? 1.14 : 1.10;
  const plan={wind,next:goal,port:null,starboard:null,crossing:true};
  if(Math.abs(offset)>=1.04) {
    return Globe.clearLeg(x,z,goal.x,goal.z) ? {...plan,rounded:true} : null;
  }
  const room=helmRoom(0)*2;
  // Penalize grazing a bank at sea. The two quays themselves have less
  // space than this, so sound the first and last boat lengths separately.
  function broad(a,b,length) {
    const f=Math.min(.45,100/length), dx=Globe.dx(b.x-a.x)*f, dz=(b.z-a.z)*f;
    return Globe.clearLeg(a.x+dx,a.z+dz,b.x-dx,b.z-dz,65);
  }
  // A narrow approach can still be usable. Favour the centre of the
  // available sector so the turn can finish a little above or below it.
  function approach(turn,length) {
    const dx=Globe.dx(turn.x-goal.x), dz=turn.z-goal.z;
    const scale=Math.min(.04,100/length);
    return [-scale,scale].every(s=>Globe.clearLeg(turn.x+dz*s,turn.z-dx*s,goal.x,goal.z));
  }
  for(const key of ['port','starboard']) {
    const side=key==='port'?1:-1;
    let best=Infinity;
    for(const open of [reach,reach+.1,1.01,reach+.23,reach+.4]) {
      // Leave sea room for the stern to swing downwind while wearing.
      for(const close of [reach+.09,reach+.19,reach,reach+.35,1.25]) {
        const len=nav.range*Math.sin(close+side*offset)/Math.sin(close+open);
        const run=nav.range*Math.sin(open-side*offset)/Math.sin(close+open);
        if(len<room || run<room || len+run>=best) continue;
        const course=wind+side*open;
        const turn={x:x-len*Math.sin(course),z:z+len*Math.cos(course)};
        if(!Globe.clearLeg(x,z,turn.x,turn.z) || !roomToTurn(turn,room*(Boat.ship.squareRig?4:1)) ||
           !Globe.clearLeg(turn.x,turn.z,goal.x,goal.z)) continue;
        const roomy=broad({x,z},turn,len) && broad(turn,goal,run);
        const score=len+run+len*.03+(roomy?0:approach(turn,run)?nav.range*.4:nav.range);
        if(score>=best) continue;
        best=score;
        plan[key]={turn,end:goal,course,approach:wind-side*close,score};
      }
    }
  }
  return plan.port || plan.starboard ? plan : null;
}

// Allow for the drift of a turning boat before taking a shortcut. Keep the
// ordinary width at the ends: these can be berths alongside a pier.
function turnClear(x,z,gx,gz) {
  if (!Globe.clearLeg(x,z,gx,gz)) return false;
  const dx=Globe.dx(gx-x), dz=gz-z, length=Math.hypot(dx,dz), margin=helmRoom(0);
  if (length<=2*margin) return true;
  const k=margin/length;
  return Globe.clearLeg(x+dx*k,z+dz*k,gx-dx*k,gz-dz*k,passageRoom+margin);
}

Globe.passage = function(x, z, goalX, goalZ) {
  if (!this.clearLeg(x,z,x,z) || !this.clearLeg(goalX,goalZ,goalX,goalZ)) return null;
  const goal = {x:this.xNear(goalX,x),z:goalZ};
  const start = {x,z}, distance = Math.hypot(goal.x-x,goal.z-z);
  const coastal=distance<=3000;
  // Even an ocean crossing starts with a harbour manoeuvre. Reserve the
  // same turning room as a coastal route until the first offshore mark.
  const departing=!coastal && harbourNear(x,z);
  if ((coastal || departing ? turnClear : Globe.clearLeg)(x,z,goal.x,goal.z)) return [goal];
  const steps = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
  // Recheck each proposed straightening against the seabed. Keep intermediate
  // longitudes continuous even when the usable passage takes the longer way round.
  const smoothRoute = (forward,backward,clear) => {
    const chain = [];
    for (let p=forward; p.parent; p=p.parent) chain.push(p);
    chain.reverse();
    for (let p=backward.parent; p; p=p.parent) chain.push(p);
    chain.push(goal);
    const route = [];
    let from=start, next=0;
    while (next<chain.length) {
      let far=chain.length-1;
      while (far>next && !clear(from.x,from.z,chain[far].x,chain[far].z)) far--;
      from={x:this.xNear(chain[far].x,from.x),z:chain[far].z};
      route.push(from); next=far+1;
    }
    return route;
  };
  const search = (cell, maxLength, clear=Globe.clearLeg) => {
    const columns=this.width/cell, south=this.zMin+passageRoom, north=this.zMax-passageRoom;
    const rowsSouth=Math.ceil((south-z)/cell);
    const key = (col,row) => (row-rowsSouth)*columns + (col%columns+columns)%columns;
    const push = (front,n) => {
      const heap=front.heap;
      front.best.set(key(n.col,n.row),n);
      let i=heap.length;
      while (i && heap[(i-1)>>1].f>n.f) {
        heap[i]=heap[(i-1)>>1]; i=(i-1)>>1;
      }
      heap[i]=n;
    };
    const pop = heap => {
      const first=heap[0], last=heap.pop();
      if (heap.length) {
        let i=0;
        while (2*i+1<heap.length) {
          let child=2*i+1;
          if (child+1<heap.length && heap[child+1].f<heap[child].f) child++;
          if (heap[child].f>=last.f) break;
          heap[i]=heap[child]; i=child;
        }
        heap[i]=last;
      }
      return first;
    };
    // Search from each harbour. An isolated basin then exhausts its own
    // reachable water without visiting every cell of the outer ocean.
    const outward={best:new Map(),heap:[],target:goal}, homeward={best:new Map(),heap:[],target:start};
    push(outward,{x,z,col:0,row:0,g:0,f:distance,parent:null});
    const nearCol=Math.round((goal.x-x)/cell), nearRow=Math.round((goal.z-z)/cell);
    for (let row=nearRow-2;row<=nearRow+2;row++) for (let col=nearCol-2;col<=nearCol+2;col++) {
      const nx=x+col*cell, nz=z+row*cell, g=Math.hypot(goal.x-nx,goal.z-nz);
      if (nz<south || nz>north || g>cell*2 || !clear(goal.x,goal.z,nx,nz)) continue;
      push(homeward,{x:nx,z:nz,col,row,g,f:g+Math.hypot(this.dx(nx-x),nz-z),parent:null});
    }
    let front=outward, other=homeward;
    while (outward.heap.length && homeward.heap.length) {
      const p=pop(front.heap), at=key(p.col,p.row);
      if (p!==front.best.get(at)) continue;
      const meet=other.best.get(at);
      if (meet) return front===outward ? smoothRoute(p,meet,clear) : smoothRoute(meet,p,clear);
      for (const [dc,dr] of steps) {
        const col=p.col+dc, row=p.row+dr, nx=x+col*cell, nz=z+row*cell;
        if (nz<south || nz>north) continue;
        const id=key(col,row), g=p.g+cell*(dc && dr ? Math.SQRT2 : 1);
        if (g>=(front.best.get(id)?.g??Infinity)) continue;
        const f=g+Math.hypot(this.dx(front.target.x-nx),front.target.z-nz);
        if (f>maxLength || !clear(p.x,p.z,nx,nz)) continue;
        push(front,{x:nx,z:nz,col,row,g,f,parent:p});
      }
      [front,other]=[other,front];
    }
    return null;
  };
  if (coastal) {
    // Prefer a fair turn over a shortcut that just clears a shoal. A narrow
    // channel can still be sailed at the full ordinary sounding width.
    const wide=search(60,distance+1600,turnClear);
    if (wide) return wide;
    if (this.clearLeg(x,z,goal.x,goal.z)) return [goal];
    const narrow=search(60,distance+1600);
    if (narrow) return narrow;
  }
  if (departing) {
    const outbound=(ax,az,bx,bz)=>{
      const first=(ax===x && az===z) || (bx===x && bz===z);
      return (first ? turnClear : Globe.clearLeg)(ax,az,bx,bz);
    };
    const wide=search(600,Infinity,outbound);
    if (wide) return wide;
    if (this.clearLeg(x,z,goal.x,goal.z)) return [goal];
  }
  return search(600,Infinity) || search(150,Infinity);
};

// Store the very same boundary the climate model samples, in metres from the
// area's centre. The map and its approach choices share this contour.
const chartedRims = new WeakMap();
function seaRim(I) {
  if (!chartedRims.has(I)) {
    const outline = Array.from({length:96}, (_, i) => {
      const point = SeaRegions.rim(I, TAU*i/96);
      return {x:Globe.dx(point.x-I.x), z:point.z-I.z};
    });
    chartedRims.set(I,outline);
  }
  return chartedRims.get(I);
}
function chartPointAlongRoute(x,z,points,distance) {
  for (const point of points) {
    const leg=chartLeg(x,z,point.x,point.z);
    if (distance<leg.range) {
      const fraction=distance/leg.range;
      return {x:lerp(x,leg.x,fraction),z:lerp(z,leg.z,fraction)};
    }
    distance-=leg.range;
    x=leg.x; z=leg.z;
  }
  return {x,z};
}
function courseTo(I, x=Weather.absX(), z=Weather.absZ()) {
  const centre=chartLeg(x,z,I.x,I.z);
  if (I.kind !== 'sea') return {...centre,inside:false};
  const metric=SeaRegions.metric(I,x,z), inside=metric<=I.R, core=metric<=I.inner;
  if (core) return {x,z,range:0,bearing:centre.bearing,inside,core};
  const inner=I.inner/I.R, rim=seaRim(I), bx=(x-centre.x)/inner, bz=(z-I.z)/inner;
  let nearX=0,nearZ=0,min=Infinity;
  for (let i=0;i<rim.length;i++) {
    const a=rim[i], b=rim[(i+1)%rim.length], dx=b.x-a.x,dz=b.z-a.z;
    const t=clamp(((bx-a.x)*dx+(bz-a.z)*dz)/(dx*dx+dz*dz),0,1);
    const px=a.x+t*dx,pz=a.z+t*dz,dist=(px-bx)**2+(pz-bz)**2;
    if (dist<min) { min=dist; nearX=px; nearZ=pz; }
  }
  return {...chartLeg(x,z,centre.x+nearX*inner,I.z+nearZ*inner),inside,core};
}
function chartApproaches(I,nav,x,z) {
  if (I === templeSite || I.kind==='harbour' || I.kind==='sounding' || I.kind==='waypoint') return [nav];
  const centreX=Globe.xNear(I.x,x);
  if (I.kind==='sea') {
    // Approach the full-strength habitat. Hitting a faint outer wash is not
    // arrival, and a cove's nearest shore may require another water approach.
    const inner=I.inner/I.R;
    return [nav,...seaRim(I).filter((_,i)=>i%8===0).map(p=>({x:centreX+p.x*inner,z:I.z+p.z*inner})),I]
      .map(p=>chartLeg(x,z,centreX+Globe.dx(p.x-centreX)*.94,I.z+(p.z-I.z)*.94))
      .sort((a,b)=>a.range-b.range);
  }
  const angle=Math.atan2(z-I.z,x-centreX);
  return Array.from({length:12},(_,i)=>{
    const a=angle+i*TAU/12, r=I.R*islShapeJ(I,a)+85;
    return chartLeg(x,z,centreX+r*Math.cos(a),I.z+r*Math.sin(a));
  }).sort((a,b)=>a.range-b.range);
}
// A quay that lies near the wind needs a fairway rather than a beat between its piers.
function windwardQuay(x,z,port,wind) {
  const approach=chartLeg(x,z,port.x,port.z);
  return Math.abs(angWrap(approach.bearing*radiansPerDegree-wind))<Math.max(noGoAngle(Boat.ship)+.48,1.17);
}
// Leave room to turn under sail in deep water before the final reach to a windward quay.
const fairwayOffing=()=>Math.min(800,60*Boat.ship.length);
function harbourFairway(x,z,port,wind) {
  const offing=fairwayOffing();
  if (!windwardQuay(x,z,port,wind)) return null;
  let best=null, shortest=Infinity;
  for (let sector=0;sector<24;sector++) {
    const outward=sector*TAU/24;
    if (Math.cos(outward+Math.PI-wind)>0) continue; // The final leg needs a beam or following wind.
    const gate={x:port.x-offing*Math.sin(outward),z:port.z+offing*Math.cos(outward)};
    const distance=Math.hypot(Globe.dx(gate.x-x),gate.z-z);
    const clear=distance<offing ? turnClear : Globe.clearLeg;
    if (distance>=shortest || !Globe.clearLeg(gate.x,gate.z,gate.x,gate.z) ||
        !Globe.clearLeg(x,z,gate.x,gate.z) || !clear(gate.x,gate.z,port.x,port.z)) continue;
    shortest=distance; best=gate;
  }
  return best && [best,port];
}
// An offshore skipper can make southing here before turning across the wind
// for the quay last marked. The roadstead keeps the same offset from either berth.
const southernApproach={kind:'sounding',id:'south-roadstead',x:DEPARTURE.x-1080,z:DEPARTURE.z-330,R:8,radius:45,
  get name() { return navigationText('chartSouthernApproach'); },
  get description() { return navigationText('chartSouthernApproachNote'); }
};
// A north-up survey in metres. Sampling the grounding surface also captures
// intertidal cuts inside the nominal outline, including Moon Gate's channel.
const beachPigment=[215,186,133];
const chartLandTiles = new Map();
let chartLandPixels = 0;
// A generator, so a coast survey can be painted in slices between frames.
function* paintChartLand(I, size, divisions, column, row) {
  // The same coast keeps its pigment as the chart swaps between preview and detail tiles.
  const {warm,moisture}=seaClimateAt(I.x,I.z,0);
  const foothills=I.iceCap?[191,200,186]:[
    lerp(181,116,moisture), lerp(128,151,moisture)+7*warm,lerp(83,111,moisture)-14*warm
  ];
  const summits = I.iceCap ? [247,247,226] :
    I.landGroup==='basalt-chain' ? [174,156,130] : [224,196,148];
  const tile=document.createElement('canvas');
  tile.width=tile.height=size;
  const ctx=tile.getContext('2d'), wash=ctx.createImageData(size,size);
  const stride=size+2, heights=new Float32Array(stride*stride), metres=4*I.R/(size*divisions);
  const west=2*I.R-column*size*metres, north=2*I.R-row*size*metres;
  const seed=Math.round(I.s[0]*1031), random=mulberry32(seed+column*91+row*131);
  const neighbours=I.landGroup ? Islands.worldLand.filter(other=>other.id!==I.id).map(other=>({
    other,x:Globe.dx(I.x-other.x),z:I.z-other.z,reach:1.64*other.R+25
  })).filter(n=>Math.hypot(n.x,n.z)<2*I.R+n.reach) : [];
  const ownership=neighbours.length ? ctx.createImageData(size,size) : null;

  for (let j=0;j<stride;j++, yield) for (let i=0;i<stride;i++) {
    const x=west+(.5-i)*metres, z=north+(.5-j)*metres, k=j*stride+i;
    const h=heights[k]=islHeightJ(I,x,z);
    if (i===0 || j===0 || i>size || j>size) continue;
    const dst=((j-1)*size+i-1)*4;
    if (ownership) {
      // Keep the uppermost survey. A cape never stamps a waterline across
      // an emergent neighbour, including its image across the longitude seam.
      let visible=true;
      for (const n of neighbours) {
        const dx=n.x+x, dz=n.z+z;
        if (dx*dx+dz*dz<n.reach*n.reach && islHeightJ(n.other,dx,dz)>h) {visible=false;break;}
      }
      ownership.data[dst+3]=visible ? 255 : 0;
    }
  }

  const relief=1.5/Math.sqrt(.25+I.H/I.R);
  for (let j=0;j<size;j++) for (let i=0;i<size;i++) {
    const k=(j+1)*stride+i+1, h=heights[k];
    const dst=(j*size+i)*4;
    if (h<0) {
      const sand=1-smooth(0,.029*I.R,-h);
      if (sand<=0) continue;
      wash.data[dst]=151+73*sand; wash.data[dst+1]=168+24*sand; wash.data[dst+2]=137+2*sand;
      wash.data[dst+3]=142*sand;
      continue;
    }
    const dx=(heights[k+1]-heights[k-1])*relief/(2*metres);
    const dy=(heights[k+stride]-heights[k-stride])*relief/(2*metres);
    const shade=clamp(.55-(.69*dx+.55*dy+.29)/Math.hypot(1,dx,dy),0,1);
    const summit=smooth(.13,.81,h/I.H), beach=1-smooth(0,.044*I.H,h);
    const grain=vnJ((column+i/size)*43/divisions,(row+j/size)*53/divisions,seed);
    const pigment=21*(grain-.5)-65*(shade-.30);
    for(let band=0;band<3;band++){
      const colour=lerp(foothills[band],summits[band],summit);
      wash.data[dst+band]=lerp(colour,beachPigment[band],beach*(I.iceCap?.18:.76))+pigment;
    }
    wash.data[dst+3]=237;
  }
  ctx.putImageData(wash,0,0);
  ctx.lineCap='round';ctx.lineJoin='round';
  const nib=Math.max(.64,size/335);

  // Follow the zero crossing on each sampled cell. The broken strokes offshore
  // trace distinct measured depths, so the inner shore of a tidal cut is inked too.
  function* depthLine(level,width,ink,broken) {
    const path=new Path2D();
    for (let j=0;j<=size;j++, j%32 || (yield)) for (let i=0;i<=size;i++) {
      const k=j*stride+i, a=heights[k],b=heights[k+1],d=heights[k+stride],e=heights[k+stride+1];
      if ((a<level)===(b<level) && (a<level)===(d<level) && (a<level)===(e<level)) continue;
      if (broken && vnJ((column+i/size)*42/divisions,(row+j/size)*42/divisions,seed+Math.round(level))<broken) continue;
      const x=i-.5,y=j-.5, intersections=[];
      if ((a<level)!==(b<level)) intersections.push([x+(level-a)/(b-a),y]);
      if ((b<level)!==(e<level)) intersections.push([x+1,y+(level-b)/(e-b)]);
      if ((d<level)!==(e<level)) intersections.push([x+(level-d)/(e-d),y+1]);
      if ((a<level)!==(d<level)) intersections.push([x,y+(level-a)/(d-a)]);
      for(let n=1;n<intersections.length;n+=2) {
        path.moveTo(...intersections[n-1]);path.lineTo(...intersections[n]);
      }
    }
    ctx.strokeStyle=ink;ctx.lineWidth=width*nib;ctx.stroke(path);
  }
  yield* depthLine(-.041*I.R,.56,'#3b675d67',.48);
  yield* depthLine(-.017*I.R,.69,'#41695993',.20);
  // Hand-drawn shore ripples: unbroken pale rings that fade out to sea.
  // The offshore bed falls .18 R per radius, so these sit about a fifth, a third and half a radius out.
  for (const [depth,ink] of [[.032,'#3d5f5c66'],[.058,'#3d5f5c47'],[.09,'#3d5f5c2c']]) yield* depthLine(-depth*I.R,.85,ink,0);
  yield* depthLine(0,1.6,I.iceCap?'#4f6a62':'#3d2f1e',0);
  const contourInk=I.iceCap?'#586e6969':'#574b3477';
  for (const height of [.12,.26,.42,.59,.76]) yield* depthLine(height*I.H,.61,contourInk,.17);

  // Short quill cuts fan down the fall line on cliffs. Sparse dry strokes in
  // the light turn into close parallel hatching on the leeward rock faces.
  const lightStrokes=new Path2D(), darkStrokes=new Path2D(), stipple=new Path2D();
  const pitch=Math.max(3.2,size/65);
  for (let row=0;row<size;row+=pitch, yield) for (let col=0;col<size;col+=pitch) {
    const x=col+random()*pitch,y=row+random()*pitch;
    if (x>=size || y>=size) continue;
    const k=(Math.floor(y)+1)*stride+Math.floor(x)+1, h=heights[k];
    if (h<=0) {
      const depth=-h/I.R;
      if(depth<.057 && random()<.23*(1-depth/.057)) {
        const radius=nib*(.24+.19*random());
        stipple.moveTo(x+radius,y);stipple.arc(x,y,radius,0,TAU);
      }
      continue;
    }
    const dx=(heights[k+1]-heights[k-1])*relief/(2*metres);
    const dy=(heights[k+stride]-heights[k-stride])*relief/(2*metres);
    const slope=Math.hypot(dx,dy), shadow=clamp(.48-(.67*dx+.52*dy+.23)/Math.hypot(1,slope),0,1);
    if (random()>.08+.33*Math.min(slope,1)+.56*shadow) continue;
    const angle=Math.atan2(-dy,-dx)+.38*(random()-.5);
    const length=pitch*(.58+1.7*Math.min(slope,.95)+1.8*shadow)*(.6+.7*random());
    const u=length*Math.cos(angle),v=length*Math.sin(angle);
    const endX=clamp(x+u,.5,size-.5),endY=clamp(y+v,.5,size-.5);
    if (heights[(Math.floor(endY)+1)*stride+Math.floor(endX)+1]<=0) continue;
    const path=shadow>.50 ? darkStrokes : lightStrokes;
    path.moveTo(x,y);path.quadraticCurveTo(x+.51*u-.10*v,y+.51*v+.10*u,endX,endY);
  }
  ctx.fillStyle='rgba(82,52,28,.68)';ctx.fill(stipple);
  ctx.strokeStyle='#67533363';ctx.lineWidth=.62*nib;ctx.stroke(lightStrokes);
  ctx.strokeStyle='#473e2eaa';ctx.lineWidth=.84*nib;ctx.stroke(darkStrokes);
  if (ownership) {
    const clip=document.createElement('canvas');
    clip.width=clip.height=size;clip.getContext('2d').putImageData(ownership,0,0);
    ctx.globalCompositeOperation='destination-in';ctx.drawImage(clip,0,0);
  }
  return tile;
}
// Full surveys are painted a few milliseconds per frame. Until one is ready the
// chart shows the best sheet it has: the same tile at a lower resolution, the
// quarter of the coarser tile that covers it, or a quick 72-pixel sketch.
const chartLandQueue = new Map();
let chartLandPump = 0, chartLandRequest = 0;
function keepChartTile(key,tile) {
  const previous=chartLandTiles.get(key);
  if (previous) { chartLandTiles.delete(key); chartLandPixels-=previous.width*previous.height; }
  chartLandTiles.set(key,tile);
  chartLandPixels+=tile.width*tile.height;
  while (chartLandPixels>5*1024*1024) {
    const oldest=chartLandTiles.keys().next().value, evicted=chartLandTiles.get(oldest);
    chartLandPixels-=evicted.width*evicted.height;
    chartLandTiles.delete(oldest);
  }
}
function paintChartLandNow(I,size,divisions,column,row) {
  const painting=paintChartLand(I,size,divisions,column,row);
  let step;
  do step=painting.next(); while (!step.done);
  return step.value;
}
function pumpChartLand() {
  chartLandPump=0;
  // The voyage pauses under the chart, so most of each frame is free.
  const deadline=performance.now()+10;
  let painted=false;
  for (const [key,job] of chartLandQueue) {
    // A tile the last chart draw no longer asked for is dropped unfinished.
    if (job.request<chartLandRequest) { chartLandQueue.delete(key); continue; }
    let step;
    do step=job.painting.next(); while (!step.done && performance.now()<deadline);
    if (!step.done) break;
    chartLandQueue.delete(key);
    keepChartTile(key,step.value);
    painted=true;
  }
  if (chartLandQueue.size) chartLandPump=requestAnimationFrame(pumpChartLand);
  if (painted) Chart.draw(true);
}
function chartLandStand(I,key,divisions,column,row) {
  for (let coarser=divisions>>1, c=column>>1, r=row>>1, part=1; coarser>=1; coarser>>=1, c>>=1, r>>=1, part*=2) {
    const tile=chartLandTiles.get(I.id+':'+coarser+':'+c+':'+r);
    if (!tile) continue;
    const quarter=tile.width/part;
    return [tile,(column%part)*quarter,(row%part)*quarter,quarter];
  }
  const sketch=paintChartLandNow(I,72,divisions,column,row);
  keepChartTile(key,sketch);
  return [sketch,0,0,72];
}
function drawChartLand(c,I,r,left,top,right,bottom) {
  if (r<.45) return;
  // Refine visible slopes in patches at close range. Opening a coastal chart
  // does not rasterize the far side of an entire continent.
  let divisions=1;
  while (4*r/divisions>560) divisions*=2;
  const span=4*r/divisions;
  const firstCol=Math.max(0,Math.floor((left+2*r)/span));
  const lastCol=Math.min(divisions-1,Math.floor((right+2*r)/span));
  const firstRow=Math.max(0,Math.floor((top+2*r)/span));
  const lastRow=Math.min(divisions-1,Math.floor((bottom+2*r)/span));
  const size=span<36?28:span<96?72:span<260?160:span<450?320:448;
  // Land and its soundings stay within the reach the ownership survey uses.
  // A large coast's square also covers open sea that needs no survey.
  const reach=r*1.64+25*r/I.R;
  for (let row=firstRow;row<=lastRow;row++) for (let column=firstCol;column<=lastCol;column++) {
    const x0=column*span-2*r, y0=row*span-2*r;
    if (Math.hypot(Math.max(x0,0,-x0-span),Math.max(y0,0,-y0-span))>reach) continue;
    const key=I.id+':'+divisions+':'+column+':'+row;
    let tile=chartLandTiles.get(key);
    if (tile) keepChartTile(key,tile);
    if (tile && tile.width>=size) { c.drawImage(tile,x0,y0,span,span); continue; }
    const job=chartLandQueue.get(key);
    if (job) job.request=chartLandRequest;
    else chartLandQueue.set(key,{painting:paintChartLand(I,size,divisions,column,row),request:chartLandRequest});
    chartLandPump ||= requestAnimationFrame(pumpChartLand);
    const [sheet,sx,sy,sw]=tile ? [tile,0,0,tile.width] : chartLandStand(I,key,divisions,column,row);
    c.drawImage(sheet,sx,sy,sw,sw,x0,y0,span,span);
  }
}
// The sheet stays fixed while the geographic survey and live navigation marks move.
// A marked water view is a navigable sounding, with an arrival radius like a
// fishing station. Its chart destination and sailing entry share one position.
const markedWaters=voyages.filter(v=>v.waterMark).map(v=>({
  ...v.waterMark, kind:'sounding', id:v.id, voyageId:v.id, R:8
}));
const woodlandAnchorage=markedWaters.find(m=>m.voyageId==='pine-camp');
function inWaterDirectory(place) { return place.kind==='sea' || !!place.voyageId || place.pole!==undefined; }
function showTargetWords(place) {
  setReadout(byId('chart-destination'),place ? ChartSurvey.name(place) : navigationText('chartChooseDestination'));
  const water=fishingGrounds[place?.id];
  setReadout(byId('chart-note'),place ? chartedPlaceNote(place)+(water ? ' '+journalChoice('hint',place.id,water.hint) : '') : '');
}
const Chart = {
  woodlandAnchorage,
  places: [],
  firstTack: null,
  target: null, focus: null, waters: true, world:true, passage:null, tacking:null, zoom: 0, region:null, hits: [], labels: [], rows: new Map(), symbols: new Map(), pan:null,
  init() {
    this.places=[...SeaRegions.places, ...markedWaters, ...polarMouths, ...Islands.landmarks, templeSite, ...HARBOURS, homeBayBerth, tideLine, ...northernLighthouseMarks].filter(place=>!fogChartless(place.z));
    this.plot = byId('chart-plot');
    this.ctx = this.plot.getContext('2d');
    this.quill=getComputedStyle(byId('chart')).getPropertyValue('--quill').trim();
    this.paper=byId('chart-paper');
    this.paintings=byId('chart-landmarks');
    this.worldPlate=byId('chart-world-paint');
    // The paper supplies the texture under the survey ink and its fixed instruments.
    const showPaper=()=>{
      this.plot.parentElement.style.setProperty('--chart-paper','url("'+this.paper.src+'")');
      this.draw();
    };
    if (this.paper.naturalWidth) showPaper();
    else this.paper.addEventListener('load',showPaper,{once:true});
    for (const image of [this.paintings,this.worldPlate]) image.addEventListener('load',()=>this.draw(),{once:true});
    const home=Islands.landmarks.filter(I=>this.landmarkArt[I.kind]);
    const west=Math.max(...home.map(I=>I.x+I.R)), east=Math.min(...home.map(I=>I.x-I.R));
    const north=Math.max(...home.map(I=>I.z+I.R)), south=Math.min(...home.map(I=>I.z-I.R));
    this.homeCoast={x:(west+east)/2,z:(north+south)/2,width:west-east,height:north-south};
    for (const I of this.places) {
      const button = document.createElement('button');
      const symbol = chartSymbol(I);
      button.className = 'place'; button.setAttribute('aria-pressed', 'false');
      button.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-' + symbol + '"/></svg><span><span class="place-name"></span><span class="place-range"></span></span>';
      button.querySelector('.place-name').textContent = chartedPlaceName(I);
      if (!this.symbols.has(symbol)) {
        const drawing=byId('i-'+symbol);
        this.symbols.set(symbol,I.kind==='sea' ? composeSeaStamp(drawing) :
          new Path2D(drawing.querySelector('path').getAttribute('d')));
      }
      button.hidden = !inWaterDirectory(I);
      button.onclick = () => {
        if (!ChartSurvey.knows(I)) return;
        this.select(I);
      };
      byId('places').appendChild(button);
      this.rows.set(I.id, button);
    }
    ChartSurvey.init();
    byId('chart-in').onclick = () => this.zoomBy(1);
    byId('chart-out').onclick = () => this.zoomBy(-1);
    byId('chart-center').onclick = () => this.setScale(false,Boat);
    byId('chart-world').onclick = () => this.setScale(true);
    byId('chart-local').onclick = () => this.setScale(false);
    byId('chart-waters').onclick = () => this.catalog(true);
    byId('chart-coasts').onclick = () => this.catalog(false);
    byId('clear-target').onclick = () => this.select(null);
    byId('chart-weather').addEventListener('toggle',()=>this.draw());
    byId('chart-marginalia').addEventListener('toggle',event=>{
      if (event.currentTarget.open) this.revealTargetRow();
    });
    byId('chart-share').onclick = () => this.copyMark();
    byId('chart-share-position').onclick = () => this.copyPosition();
    addEventListener('hashchange',()=>this.openSharedWaypoint(location.hash));
    byId('chart-steer').onclick = () => {
      PassagePilot.stop(navigationText('pilotRetookHelm'));
      UI.leaveChart(); setSail();
    };
    byId('southern-approach').onclick=()=>{
      const next=this.target===southernApproach ? this.approachPort : southernApproach;
      HarbourContracts.changeApproach(this.target,next);
      this.select(next); this.updateRoute();
    };
    byId('chart-nearest').onclick = () => {
      if (this.nearest) this.select(this.nearest);
    };
    for (const side of ['port','starboard']) {
      byId('tack-' + side).onclick = () => {
        this.firstTack = side;
        this.draw();
      };
    }
    let drag=null, dragged=false, lastWheel=-Infinity, pinchDistance=0;
    const touches=new Map();
    const pointer=e=>{
      const rect=this.plot.getBoundingClientRect();
      return {x:e.clientX-rect.left,y:e.clientY-rect.top};
    };
    const endPointer=e=>{
      touches.delete(e.pointerId);
      if (touches.size<2) pinchDistance=0;
      if (drag?.id===e.pointerId) drag=null;
      this.plot.style.cursor='';
    };
    this.plot.onpointerdown=e=>{
      if (!this.view || e.button!==0) return;
      const point=pointer(e);
      if (e.pointerType==='touch') {
        touches.set(e.pointerId,point);
        if (touches.size===2) {
          const [first,second]=touches.values();
          pinchDistance=Math.hypot(first.x-second.x,first.y-second.y);
          dragged=true;drag=null;
        }
        this.plot.setPointerCapture(e.pointerId);
      }
      if (!e.isPrimary) return;
      dragged=false;
      const {x,y}=point;
      const canPan=!this.world && !this.markAt(x,y) && !this.labels.some(label=>this.onLabel(label,x,y));
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,view:this.view,canPan};
      if (canPan) this.plot.setPointerCapture(e.pointerId);
    };
    this.plot.onpointermove=e=>{
      const {x,y}=pointer(e);
      if (touches.has(e.pointerId)) {
        touches.set(e.pointerId,{x,y});
        if (touches.size>1) {
          const [first,second]=touches.values();
          const distance=Math.hypot(first.x-second.x,first.y-second.y);
          if (pinchDistance<8) pinchDistance=distance;
          const ratio=distance/Math.max(1,pinchDistance);
          if (ratio>1.28 || ratio<1/1.28) {
            this.zoomBy(ratio>1?1:-1,(first.x+second.x)/2,(first.y+second.y)/2);
            pinchDistance=distance;
          }
          return;
        }
      }
      if (!drag || e.pointerId!==drag.id) {
        const clickable=this.markAt(x,y) || (this.world && this.waterAt(x,y));
        const fixed=this.world || this.labels.some(label=>this.onLabel(label,x,y));
        this.plot.style.cursor=clickable?'pointer':fixed?'default':'grab';
        return;
      }
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y,v=drag.view;
      if (!dragged && Math.hypot(dx,dy)<5) return;
      dragged=true;
      if (!drag.canPan) return;
      this.plot.style.cursor='grabbing';
      this.pan={x:Globe.xNear(v.cx+dx/v.scale,DEPARTURE.x),z:v.cz+dy/v.scale,baseScale:v.baseScale};
      if (!this.panFrame) this.panFrame=requestAnimationFrame(()=>{
        this.panFrame=0;
        this.draw(true);
      });
    };
    this.plot.onpointerup=this.plot.onpointercancel=this.plot.onlostpointercapture=endPointer;
    this.plot.onpointerleave=e=>{if (!this.plot.hasPointerCapture(e.pointerId)) endPointer(e);};
    this.plot.onclick=e=>{
      if (dragged) {dragged=false;return;}
      const {x,y}=pointer(e), marker=this.markAt(x,y);
      if (marker) {this.select(marker.I,!this.world);return;}
      const area=this.waterAt(x,y);
      if (this.world && area) this.select(area);
    };
    this.plot.oncontextmenu=e=>{
      e.preventDefault();
      if (!this.world) this.setScale(true);
    };
    this.plot.addEventListener('wheel',e=>{
      if (e.ctrlKey || e.metaKey || !e.deltaY) return;
      e.preventDefault();
      if (e.timeStamp-lastWheel<140) return;
      lastWheel=e.timeStamp;
      const {x,y}=pointer(e);
      this.zoomBy(e.deltaY<0?1:-1,x,y);
    },{passive:false});
    new ResizeObserver(() => { if (byId('chart').open) this.draw(); }).observe(this.plot);
  },
  onLabel(label,x,y) {
    return x>=label.left && x<=label.right && y>=label.top && y<=label.bottom;
  },
  markAt(x,y) {
    if (this.view && fogChartless(this.view.cz-(y-this.view.h/2)/this.view.scale)) return null;
    let icon=null,nearest=Infinity;
    for (const hit of this.hits) {
      const distance=Math.hypot(x-hit.x,y-hit.y);
      if (distance<=hit.r && distance<nearest) {icon=hit;nearest=distance;}
    }
    return icon || this.labels.find(label=>label.I && this.onLabel(label,x,y));
  },
  waterAt(x,y) {
    const v=this.view;
    if (!v || x<v.l || x>v.r || y<v.t || y>v.b) return null;
    const z=v.cz-(y-v.h/2)/v.scale;
    if (fogChartless(z)) return null;
    const area=SeaRegions.at(v.cx-(x-v.w/2)/v.scale,z);
    return area && ChartSurvey.knows(area) ? area : null;
  },
  zoomBy(step,x,y) {
    const v=this.view;
    if (!v) return;
    if (this.world) {
      if (step<0) return;
      const fromPointer=x!==undefined;
      const area=fromPointer ? this.waterAt(x,y) : SeaRegions.at(Weather.absX(),Weather.absZ());
      if (area && ChartSurvey.knows(area)) {this.setScale(false,null,area);return;}
      if (fromPointer && x>=v.l && x<=v.r && y>=v.t && y<=v.b) {
        this.setScale(false,{x:v.cx-(x-v.w/2)/v.scale,z:v.cz-(y-v.h/2)/v.scale});
      } else this.setScale(false,Boat);
      return;
    }
    if (step<0 && this.zoom===0 && this.region) {this.setScale(true);return;}
    const next=clamp(this.zoom+step,this.region?0:-3,3);
    if (next===this.zoom) return;
    const nextScale=v.scale*1.65**(next-this.zoom);
    const dx=(x ?? v.w/2)-v.w/2,dz=(y ?? v.h/2)-v.h/2;
    // A centred zoom on a live fix is not a request to pin the paper there.
    const following=!this.region && (!this.focus || this.focus===Boat);
    if (this.pan || !following || dx || dz) {
      this.pan={x:Globe.xNear(v.cx+dx*(1/nextScale-1/v.scale),DEPARTURE.x),z:v.cz+dz*(1/nextScale-1/v.scale),baseScale:v.baseScale};
    }
    this.zoom=next;
    this.draw(true);
  },
  updateView(world,focus,region) {
    this.world=world; this.focus=focus; this.region=region; this.zoom=0; this.pan=null;
    this.plot.style.cursor='';
    byId('plot-wrap').dataset.view=world ? 'world' : region ? 'region' : 'local';
    byId('chart-world').setAttribute('aria-pressed',String(world));
    byId('chart-local').setAttribute('aria-pressed',String(!world && !region));
  },
  setScale(world,focus=null,region=null) {
    this.updateView(world,focus,region);
    this.draw();
  },
  setDirectory(waters) {
    this.waters=waters;
    byId('chart-waters').setAttribute('aria-pressed',String(waters));
    byId('chart-coasts').setAttribute('aria-pressed',String(!waters));
    for (const I of this.places) this.rows.get(I.id).hidden=inWaterDirectory(I)!==waters || !ChartSurvey.knows(I);
  },
  catalog(waters) {
    this.setDirectory(waters);
    this.setScale(waters);
  },
  markSharedWaypoint(x,z) {
    if (!this.canMarkSharedWaypoint(x,z)) return false;
    this.select({id:'shared-waypoint',kind:'waypoint',x,z,radius:25,
      name:'共享航点',description:'玩家分享的游戏内坐标。'});
    return true;
  },
  canMarkSharedWaypoint(x,z) {
    return Number.isSafeInteger(x) && Number.isSafeInteger(z) && !fogChartless(z) &&
      Globe.xNear(x,DEPARTURE.x)===x && Globe.clearLeg(x,z,x,z);
  },
  canMarkCommunityWaypoint(x,z) {
    return communityV1.contains(z,passageRoom) && this.canMarkSharedWaypoint(x,z);
  },
  openSharedWaypoint(hash) {
    const match=/^#waypoint=1,(-?\d{1,7}),(-?\d{1,7})$/.exec(hash);
    return !!match && this.markSharedWaypoint(Number(match[1]),Number(match[2]));
  },
  copyMark() {
    const mark=this.target;
    if (!mark || !this.places.includes(mark)) return;
    const url=new URL(document.querySelector('link[rel="canonical"]').href);
    url.searchParams.set('mark',mark.id);
    return this.copyShareLink(url,'copiedMark');
  },
  copyPosition() {
    const x=Globe.xNear(Math.round(Weather.absX()),DEPARTURE.x), z=Math.round(Weather.absZ());
    if (!this.canMarkSharedWaypoint(x,z)) {
      this.clearShareLink();
      const status=byId('chart-share-status');
      writeShareStatus(status,fogChartless(z) ? 'lostFix' : 'unsafeWaypoint');
      status.hidden=false;
      return;
    }
    const url=new URL(document.querySelector('link[rel="canonical"]').href);
    // The fragment lets the client read the coordinates without sending them to the host.
    url.hash='#waypoint=1,'+x+','+z;
    return this.copyShareLink(url,'copiedBoatWaypoint');
  },
  async copyShareLink(url,copiedKey) {
    this.clearShareLink();
    this.shareRequest=url;
    const input=byId('chart-share-link'), status=byId('chart-share-status');
    try {
      await navigator.clipboard.writeText(url.href);
      if (this.shareRequest!==url) return;
      writeShareStatus(status,copiedKey);
    } catch {
      if (this.shareRequest!==url) return;
      input.value=url.href;
      input.hidden=false;
      input.focus();
      input.select();
      writeShareStatus(status,'manualCopy');
    }
    status.hidden=false;
    this.revealTargetRow();
  },
  clearShareLink() {
    this.shareRequest=null;
    byId('chart-share-link').hidden=byId('chart-share-status').hidden=true;
  },
  select(I,keepView=false) {
    if (I && fogChartless(I.z)) return;
    // A sea marked from the journal needs the same plate as a directory selection.
    if (!keepView && I?.kind==='sea') {
      this.updateView(false,null,I);
      keepView=true;
    }
    if (this.target !== I) {
      this.offing=null;
      this.approachFromSea=I?.kind==='harbour' && courseTo(I).range>=harbourApproachRange;
      if (!keepView) this.zoom=0;
      Snd.markChart(!I);
      this.passage=null; this.tacking=null; this.firstTack = null;
    }
    this.target = I;
    if (I && I.kind!=='waypoint' && inWaterDirectory(I)!==this.waters) {
      const waters=inWaterDirectory(I);
      this.setDirectory(waters);
      if (!keepView) this.updateView(waters,null,null);
    }
    if (!keepView) {
      this.focus=I;
      this.pan=null;
      if (I && !inWaterDirectory(I) && this.region) this.updateView(false,I,null);
    }
    showTargetWords(I);
    ChartSurvey.documentPlace(I);
    byId('chart-steer').hidden=byId('chart-marginalia').hidden=!I;
    byId('chart-teleport').hidden=!I || voyageSlot!=='free';
    byId('chart-marginalia').open=false;
    byId('chart-share').hidden=!I || !this.places.includes(I);
    this.clearShareLink();
    if (I!==southernApproach) this.approachPort=I?.kind==='harbour' ? I : null;
    if (this.approachPort) Object.assign(southernApproach,{x:this.approachPort.x-1080,z:this.approachPort.z-330});
    byId('southern-approach').hidden=!this.approachPort;
    byId('rlyeh-depart').hidden = I?.kind !== 'rlyeh';
    const launch = byId('sea-depart');
    const courseId = I && (I.voyageId || (I.kind==='sea' ? I.id : voyages.find(v=>v.mythSite===I)?.id));
    launch.hidden = !courseId;
    if (courseId) launch.href = '?scene=' + encodeURIComponent(courseId);
    byId('clear-target').hidden = !I; byId('route-key').hidden = !I;
    this.draw();
    this.revealTargetRow();
  },
  revealTargetRow() {
    const selected=this.rows.get(this.target?.id);
    if (!selected || selected.hidden) return;
    const list=byId('places'), bounds=list.getBoundingClientRect(), row=selected.getBoundingClientRect();
    if (row.top<bounds.top || row.height>bounds.height) list.scrollTop+=row.top-bounds.top;
    else if (row.bottom>bounds.bottom) list.scrollTop+=row.bottom-bounds.bottom;
  },
  pilotage() {
    const I=this.target, x=Weather.absX(), z=Weather.absZ();
    const nav=I && courseTo(I,x,z), [wx,wz]=Boat.tw, windSpeed=Math.hypot(wx,wz);
    const wind=Math.atan2(wx,-wz), windFrom=windSpeed>=.6 ? bearingDeg(wind) : null;
    const heading=bearingDeg(-Boat.heading);
    const p={mode:'free',nav,heading,windFrom,windSpeed,aim:null,turn:null,end:nav,tack:null,points:[]};
    if (!nav) return p;
    p.directRange=nav.range;
    // A boat swings around its anchor and can leave the chart mark's
    // arrival circle. Do not plot another leg to the berth it occupies.
    p.anchored=I===woodlandAnchorage && !!Anchorage.point && CampShore.nearLanding(Anchorage.point);
    const fixedPoint=I.kind==='harbour' || I.kind==='sounding' || I.kind==='waypoint';
    const closeEnough=I===templeSite ? TempleView.near : fixedPoint ? nav.range<=I.radius :
      I.kind!=='sea' && nav.range<islandSightRange(I);
    // The tow is still entering after our bow reaches the berth. Keep the
    // inward leg until the same two-hull test used for handover succeeds.
    if (I.kind==='harbour' && closeEnough && OffshoreMail.towing && !OffshoreMail.fix().canLand) {
      p.mode='direct'; p.points=[nav]; p.helmReach=noGoAngle(Boat.ship);
      p.aim=nav.range<helmRoom(0) ? heading : nav.bearing;
      return p;
    }
    if (p.anchored || nav.core || closeEnough) {
      this.firstTack=null; this.passage=null; this.tacking=null; p.mode='arrived'; return p;
    }
    const leave=()=>{
      const point=this.offing ??= offing(x,z);
      if(!point) {p.mode='blocked';return p;}
      const leg=chartLeg(x,z,point.x,point.z);
      p.mode='direct'; p.offing=true; p.aim=leg.bearing; p.points=[point,nav];
      p.nav={...nav,range:leg.range+courseTo(I,point.x,point.z).range};
      return p;
    };
    if (this.offing && (Boat.shoal || chartLeg(x,z,this.offing.x,this.offing.z).range<5 ||
        Math.hypot(Globe.dx(x-this.offing.x),z-this.offing.z)>160)) {
      this.offing=this.passage=this.tacking=null;
    }
    if(this.offing) return leave();
    if(Boat.shoal){p.mode='blocked'; return p;}
    const harbourRun=I.kind==='harbour' && windFrom!==null && !HarbourContracts.towing;
    if (!this.passage && harbourRun && harbourAt()) {
      const beat=crossingTacks(x,z,I,wind,nav);
      if(beat) {
        this.passage={x,z,wind,points:[I],beat,checkedFairway:true};
        this.firstTack=beat.rounded ? null : (beat.port?.score??Infinity)<(beat.starboard?.score??Infinity)?'port':'starboard';
      }
    }
    const beat=this.passage?.beat;
    if(beat) {
      const key=this.firstTack, choice=beat[key];
      if (!harbourRun || beat.next!==I || (!beat.rounded && !choice) || Math.abs(angWrap(wind-beat.wind))>.14) this.passage=null;
      else {
        p.crossing=true;p.helmReach=Boat.ship.squareRig?1.00:.96;
        p.points=[I];
        if (beat.rounded) {
          p.mode='direct';p.aim=nav.bearing;
          // Wearing costs a square-rigger a turning circle to leeward. Rejoin
          // the sounded track well before the narrows instead of cutting
          // across the bank on a new straight line to the quay.
          if (beat.inbound!==undefined && nav.range>450) {
            const off=nav.range*Math.sin(nav.bearing*radiansPerDegree-beat.inbound);
            p.aim=bearingDeg(beat.inbound+Math.atan2(off,450));
          }
        } else {
          p.options=beat;p.mode='tack';p.tack=key;p.end=I;
          for(const side of ['port','starboard']) if(beat[side]) p[side]=bearingDeg(beat[side].course);
          p.turn=chartLeg(x,z,choice.turn.x,choice.turn.z);p.aim=p.turn.bearing;
          p.nav={...nav,range:p.turn.range+chartLeg(p.turn.x,p.turn.z,I.x,I.z).range};
        }
        return p;
      }
    }
    const checkFairway=this.approachFromSea && I.kind==='harbour' && windFrom!==null && nav.range<=harbourApproachRange*2;
    const closing=checkFairway && nav.range<2*fairwayOffing();
    // A loaded hull needs a wider true-wind angle than its luffing limit.
    // Quantize the polar so gusts do not invalidate every safe layline sample.
    // On a passage from open water, a light fore-and-aft rig can point higher
    // as it closes the harbour. The plotted laylines and steering share that change.
    const landing=I===woodlandAnchorage && nav.range<450;
    const inshore=(landing || this.approachFromSea && nav.range<harbourApproachRange) && !Boat.ship.squareRig && Ledger.loaded &&
      Freight.cargoKg<=Boat.massKg*.01 && !HarbourContracts.towing;
    // The helm holds the track the laylines are drawn on. A wider hold made a
    // square rig sail below its own plan, losing over half its ground to windward.
    const angle=Boat.ship.squareRig && I.kind==='harbour' && !HarbourContracts.towing ?
      1.12 : Math.max(noGoAngle(Boat.ship)+.22,inshore ? .99 : 1.13)+Math.round(4*smooth(4,15,windSpeed))*.035;
    p.helmReach=angle;
    // Inside the turning gate we can often lay the berth but not its centre.
    // Use the helm's real pointing angle and leave room for drift inside the arrival circle.
    if (windFrom!==null && (landing || closing && nav.range<fairwayOffing())) {
      const offset=angWrap(nav.bearing*radiansPerDegree-wind);
      const deficit=Math.max(0,angle-Math.abs(offset));
      if (deficit<Math.PI/2 && nav.range*Math.sin(deficit)+(landing ? Boat.ship.length*.5 : helmRoom(0))<I.radius) {
        const aim=nav.bearing*radiansPerDegree+Math.sign(offset)*deficit;
        const run=nav.range*Math.cos(deficit);
        const berth=chartLeg(x,z,x-run*Math.sin(aim),z+run*Math.cos(aim));
        if (turnClear(x,z,berth.x,berth.z)) {
          this.passage=null; this.tacking=null; this.firstTack=offset>0?'port':'starboard';
          p.points=[berth]; p.nav=p.end=berth; p.mode='direct'; p.aim=berth.bearing; return p;
        }
      }
    }
    let plan=this.passage;
    if (checkFairway && !plan?.checkedFairway) plan=null;
    // The fairway is laid for the breeze it was planned in. Once the wind has turned
    // the last reach into a beat, lay it again from here.
    if (plan && checkFairway && plan.points.length===1 && Math.abs(angWrap(wind-plan.wind))>.1 &&
        windwardQuay(x,z,I,wind)) plan=null;
    const moved=plan ? Math.hypot(Globe.dx(x-plan.x),z-plan.z) : Infinity;
    if (plan && moved>65) {
      const next=plan.points[0];
      const clear=closing && plan.points.length===1 ? turnClear : Globe.clearLeg;
      if (!next || !clear(x,z,next.x,next.z)) plan=null;
      else { plan.x=x;plan.z=z; }
    }
    if (!plan) {
      let points=[], approaching=false;
      for (const goal of chartApproaches(I,nav,x,z)) {
        if (!Globe.clearLeg(goal.x,goal.z,goal.x,goal.z)) continue;
        const fairway=checkFairway && harbourFairway(x,z,goal,wind);
        if (fairway) {
          const toGate=chartLeg(x,z,fairway[0].x,fairway[0].z);
          approaching=Math.cos((toGate.bearing-nav.bearing)*radiansPerDegree)>0;
        }
        const path=fairway || Globe.passage(x,z,goal.x,goal.z);
        if (path?.length) { points=path.slice(); break; }
      }
      plan=this.passage={x,z,points,approaching,checkedFairway:checkFairway,wind};this.tacking=null;
    }
    const points=plan.points;
    if (!points.length) return leave();
    if (points.length>1) {
      // Outside the fairway, only abandon a beat for a beam or following reach.
      // Inside, a gate we can reach without a tack may be leading us away
      // from the quay. Leave it behind once the quay itself can be laid.
      const {range:near,bearing}=chartLeg(x,z,points[0].x,points[0].z);
      const passed=plan.approaching && Math.cos((bearing-nav.bearing)*radiansPerDegree)<=0;
      const layQuay=checkFairway && points.length===2 && (this.tacking || passed) &&
        (closing && this.tacking ? !windwardQuay(x,z,I,wind) : Math.cos(nav.bearing*radiansPerDegree-wind)<=0);
      // Don't cut an inside corner. In a narrow channel wait until we have
      // reached the planned turn before following the original corridor.
      const [turn,goal]=points;
      const narrow=near<helmRoom(0) && !turnClear(turn.x,turn.z,goal.x,goal.z);
      const clear=narrow ? Globe.clearLeg : turnClear;
      if ((layQuay || near<80) && clear(x,z,goal.x,goal.z)) {
        points.shift();this.tacking=null;
      }
    }
    const next=points[0], leg=chartLeg(x,z,next.x,next.z);
    p.points=points; p.end=next; p.nav={...nav,range:leg.range,bearing:leg.bearing};
    for (let i=1;i<points.length;i++) p.nav.range+=chartLeg(points[i-1].x,points[i-1].z,points[i].x,points[i].z).range;
    if (windFrom===null) { p.mode='calm';return p; }
    const offset=angWrap(leg.bearing*radiansPerDegree-wind);
    if (Math.abs(offset)>=angle-(this.firstTack ? .015 : .085)) {
      // Laying the mark is a commitment to the tack it lies on. A header while
      // the bow comes through the wind keeps that tack close-hauled, not the old one.
      this.tacking=null;this.firstTack=offset>0?'port':'starboard';p.mode='direct';p.aim=leg.bearing;return p;
    }
    // Each close-hauled leg must clear the same land and shoals as the voyage.
    // In a narrow passage, take a shorter pair of tacks along its safe axis.
    const preferred=this.firstTack || (angWrap(heading*radiansPerDegree-wind)>=0?'port':'starboard');
    let tacks=this.tacking;
    // The helmsman needs a fixed patch of water to turn in. Rechecking a
    // freshly sailed stretch for shoals must not move that patch farther on.
    // Seven degrees is smaller than the helm's leeway correction; measure the
    // change from the original sailing angle, so a steady header still counts.
    const old=tacks?.[preferred], side=preferred==='port'?1:-1;
    const shifted=tacks && Math.abs(angWrap(wind+side*angle-(tacks.wind+side*tacks.angle)))>7*radiansPerDegree;
    const relaid=!old || tacks.next!==next || tacks.held!==preferred || shifted;
    const movedFix=tacks && Math.hypot(Globe.dx(x-tacks.x),z-tacks.z)>22;
    if (relaid || movedFix) {
      const room=helmRoom(Math.hypot(Boat.u,Boat.v));
      const hold=!relaid && Globe.clearLeg(x,z,old.turn.x,old.turn.z) && roomToTurn(old.turn,room);
      if (hold) {tacks.x=x; tacks.z=z;}
      else tacks=this.tacking={x,z,wind,angle,next,port:null,starboard:null};
      for (const key of ['port','starboard']) {
        if (hold && key===preferred) continue;
        tacks[key]=null;
        const sign=key==='port'?1:-1, first=wind+sign*angle;
        const total=leg.range*Math.cos(offset)/Math.cos(angle);
        const across=leg.range*Math.sin(offset)/Math.sin(angle);
        for (let part=1;part>.007;part*=.5) {
          const length=(total+sign*across)*part*.5;
          if (length<9) break;
          const turn={x:x-length*Math.sin(first),z:z+length*Math.cos(first)};
          const end={x:x+Globe.dx(next.x-x)*part,z:z+(next.z-z)*part};
          if (Globe.clearLeg(x,z,turn.x,turn.z) && Globe.clearLeg(turn.x,turn.z,end.x,end.z) && roomToTurn(turn,room)) {
            tacks[key]={turn,end,course:first,short:part<1};break;
          }
        }
      }
    }
    const back=preferred==='port'?'starboard':'port';
    const key=tacks[preferred]?preferred:back, choice=tacks[key];
    if (!choice) return leave();
    tacks.held=this.firstTack=key;p.mode='tack';p.tack=key;
    p.port=bearingDeg(wind+angle);p.starboard=bearingDeg(wind-angle);
    p.options=tacks;p.turn=chartLeg(x,z,choice.turn.x,choice.turn.z);p.end=choice.end;p.aim=p.turn.bearing;
    for(const side of ['port','starboard']){
      const option=tacks[side];
      if(option)p[side]=chartLeg(x,z,option.turn.x,option.turn.z).bearing;
    }
    // Once off the route axis, the end of a short beat is not on the straight
    // line from the boat to the next mark. Count both surveyed legs explicitly.
    p.nav.range+=p.turn.range+chartLeg(p.turn.x,p.turn.z,p.end.x,p.end.z).range-leg.range;
    if (choice.short) p.nav.range+=chartLeg(p.end.x,p.end.z,next.x,next.z).range;
    if (choice.short) p.points=[choice.end,...points];
    return p;
  },
  updateRoute(p = this.pilotage()) {
    this.lastPilot=p;
    const el = byId('route'), I = this.target;
    const cargo=Ledger.loaded && Freight.current(), berth=cargo && harbourAt();
    const sailing=Activity.fishing==='off' && !Activity.naturalist && !Activity.temple && Activity.trial!=='sailing';
    const unload=byId('quay-deliver'), reply=byId('quay-reply');
    const arrived=sailing && cargo && berth?.id===cargo.destination && Freight.nextMark(cargo)===berth;
    const missed=sailing && cargo?.warp && !arrived && !Anchorage.point && !HarbourContracts.towing;
    unload.toggleAttribute('hidden', !arrived && !missed);
    if (arrived || missed) {
      setReadoutAttribute(unload,'lang',document.documentElement.dataset.gameLanguage==='zh'?'zh-Hans':'en');
      setReadout(unload.firstElementChild,arrived ? quayHandoverText(Freight.handoverLabel(cargo)) :
        navigationText(cargo.warp.pulling?'quayWarpRelease':'quayWarpBack'));
    }
    reply.toggleAttribute('hidden', !sailing || !!cargo || !Freight.reply || S.t>=Freight.reply.until);
    el.toggleAttribute('hidden', (!I && !arrived && !missed) || !reply.hidden || Activity.trial==='sailing');
    CompassTape.mark('wind-mark', p.windFrom === null ? null : p.windFrom - p.heading);
    const compassAim = SailTrial.currentGate ? SailTrial.bearing : p.aim;
    CompassTape.mark('course-mark', compassAim === null ? null : compassAim - p.heading);
    const steer=p.aim===null?'':chartSteeringText(p.aim,p.heading,Boat.backing);
    let note=navigationText('chartPickDestination');
    const fixKnown=!fogChartless(Weather.absZ());
    if (p.nav && fixKnown) {
      const remaining=navigationText('remaining',{distance:distanceText(p.nav.range)});
      let route = bearingText(p.nav.bearing) + ' · ' + remaining;
      if (p.anchored) {
        route=navigationText('chartAnchorRoute');
        note=navigationText('chartAnchorAdvice');
      } else if (p.mode === 'arrived') {
        route = p.nav.core ? navigationText('chartNearRoute') : navigationText('chartArrivedRoute',{distance:distanceText(p.nav.range)});
        if (I.kind==='waypoint') note=navigationText('chartWaypointArrived');
        else if (I.kind==='sounding') note=chartedPlaceNote(I);
        else if (p.nav.core) note=navigationText('chartAreaArrived',{place:chartedPlaceName(I),description:chartedPlaceNote(I)});
        else if (I.kind==='harbour') note=navigationText('chartHarborArrived');
        else if (I===templeSite) note=navigationText('chartTempleArrived');
        else note=navigationText('chartLandmarkSighted',{place:chartedPlaceName(I)});
      } else if (p.offing) {
        route=remaining+' · '+navigationText('poleOut');
        note=navigationText('poleResume');
      } else if (p.mode === 'blocked') {
        route=navigationText(Boat.shoal?'aground':'chartBlockedRoute'); note=navigationText(Boat.shoal?'poleHold':'chartBlockedAdvice');
      } else if (p.mode === 'tack') {
        const bearing=bearingText(p.aim);
        route=remaining+'　'+navigationText(p.tack==='port'?'chartPortTackRoute':'chartStarboardTackRoute',{bearing})+' · '+
          (p.turn ? navigationText('chartTackIn',{distance:distanceText(p.turn.range)}) : navigationText('chartSingleTack'));
        note = p.turn ? navigationText('chartTackAfter',{bearing,distance:distanceText(p.turn.range)}) :
          navigationText(p.tack==='port'?'chartTackEnterPort':'chartTackEnterStarboard',{bearing});
        if (Boat.backing) { route += '　' + steer; note += navigationText('chartTackHelmAdvice',{steer}); }
      } else if (p.mode === 'calm') {
        route += '　'+navigationText('chartWaitWind');
        note = navigationText('chartCalmAdvice');
      } else {
        route += '　' + steer;
        note = navigationText('chartDirectAdvice',{bearing:bearingText(p.aim),steer});
      }
      if (p.nav.inside && !p.nav.core && p.mode!=='blocked') note=navigationText('chartInsideArea',{place:chartedPlaceName(I),note});
      if (p.points.length>1 && p.mode!=='blocked') {
        route+=' · '+navigationText('coastDetour'); note+=navigationText('chartDetourAdvice',{distance:distanceText(p.nav.range)});
      }
      if (PassagePilot.target===I && (p.mode==='direct' || p.mode==='tack')) {
        // Use the route through the turns, not instant VMG (negative on some
        // reaches). The pilot drops back to real time for the final approach.
        const speed=PassagePilot.cruiseSpeed;
        // A moment at 1× clearing the pier does not set the speed of the entire crossing.
        const rate=PassagePilot.rate;
        // At low speed the last boat can still be half a minute outside.
        const tow=I.kind==='harbour' && OffshoreMail.towing && OffshoreMail.live.hull;
        const trail=tow ? Math.max(0,courseTo(I,tow.x,tow.z).range-p.directRange) : 0;
        const distance=Math.max(0,p.nav.range+trail-(I.radius || 0));
        const final=Math.min(distance,Math.max(0,4*helmRoom(speed)+trail-(I.radius || 0)));
        const seconds=(final+(distance-final)/rate)/speed;
        const eta=speed<.25 ? navigationText('waitingForSpeed') : seconds<60 ?
          navigationText('etaSeconds',{value:Math.max(5,Math.round(seconds/5)*5)}) : navigationText('etaMinutes',{value:Math.round(seconds/60)});
        const turn=p.mode==='tack' ? ' · '+navigationText('upwindTack',{distance:distanceText(p.turn.range)}) :
          p.points.length>1 ? ' · '+navigationText('coastDetour') : '';
        route=navigationText('directDistance',{distance:distanceText(p.directRange)})+' · '+eta+turn;
      }
      if (cargo && I.id===cargo.destination) {
        if (p.mode==='arrived') note=navigationText('quayFinishDelivery');
        else if (cargo.kind==='mail') {
          const left=Freight.mailMinutes*60-cargo.elapsed;
          route+=' · '+(left>=0 ? navigationText('quayMailRemaining',{minutes:Math.ceil(left/60)}) : navigationText('quayMailLate'));
        }
        else if (cargo.clinkUntil>S.simT) route+=' · '+quayClinkText(cargo.clinkHint);
        else route+=' · '+navigationText('quayCondition',{percent:Math.round(cargo.condition*100)});
      }
      if (!arrived && !missed) setReadout(el.lastElementChild, chartedPlaceName(I) + '　' + route);
    }
    if (!fixKnown && I) setReadout(el.lastElementChild,chartedPlaceName(I)+' · '+lostFix());
    if (arrived) setReadout(el.lastElementChild,chartedPlaceName(berth)+' · '+
      navigationText(Boat.area>.1 && Math.hypot(Boat.u,Boat.v)>.6?'quaySlow':'quayReady'));
    if (missed) setReadout(el.lastElementChild,navigationText(cargo.warp.pulling?'quayWarpPulling':'quayWarpMissed'));
    if (byId('chart').open) {
      const speed=navigationText('chartKnots',{speed:(p.windSpeed*1.944).toFixed(1)});
      const from=p.windFrom===null ? navigationText('chartLightAir') : CompassTape.direction(p.windFrom)+' '+bearingText(p.windFrom);
      setReadout(byId('wind-reading'),from+' · '+speed);
      setReadout(byId('heading-reading'),CompassTape.direction(p.heading)+' '+bearingText(p.heading));
      if(!I && this.nearest) note=navigationText('chartPickNearby');
      setReadout(byId('pilot-note'),fixKnown ? note : lostFix());
      const riskReadout=byId('chart-risk');
      if (fixKnown) {
        const points=p.turn ? [p.turn,...p.points] : p.points;
        const ax=Weather.absX(),az=Weather.absZ();
        const hasRoute=!!points.length, markOnly=I && !hasRoute && p.mode!=='arrived';
        const risk=markOnly ? SeaRisk.route(I.x,I.z,[]) : SeaRisk.route(ax,az,points);
        const scope=navigationText(hasRoute?'chartRouteRisk':markOnly?'chartWaypointRisk':'chartCurrentRisk');
        const grade=['','I','II','III','IV'][risk.level];
        const waters=navigationText('chartRiskWaters'+risk.level);
        const storm=risk.storm ? ' · '+navigationText(hasRoute?'chartRouteStorm':'chartPassingStorm') : '';
        setReadoutAttribute(riskReadout,'data-level',String(risk.level));
        setReadout(riskReadout,navigationText('chartRiskShip',{scope,waters,grade})+storm);
      } else {
        riskReadout.removeAttribute('data-level');
        setReadout(riskReadout,lostFix());
      }
      byId('tack-options').toggleAttribute('hidden', !fixKnown || p.mode !== 'tack');
      if (fixKnown && p.mode === 'tack') for (const side of ['port','starboard']) {
        const btn = byId('tack-' + side);
        btn.toggleAttribute('disabled', !p.options[side]);
        setReadout(btn,navigationText(side==='port'?'chartPortTack':'chartStarboardTack',{bearing:bearingText(p[side])}));
        setReadoutAttribute(btn, 'aria-pressed', String(p.tack === side));
      }
    }
  },
  updateForecast(pilot) {
    const forecast=byId('chart-weather');
    if (!forecast.open) return [];
    const table=byId('chart-weather-table'), note=byId('chart-weather-note');
    let unavailable='';
    if (fogChartless(Weather.absZ())) unavailable=lostFix();
    else if (Weather.ovr>=0) unavailable=navigationText('chartForecastPreview',{preset:t('settings',OVR[Weather.ovr].labelKey)});
    else if (Weather.preview.amount>.02) unavailable=navigationText('chartForecastClearing');
    else if (Weather.paused || Weather.hourTgt!==null) unavailable=navigationText('chartForecastClock');
    else if (FogVoyage.live && !FogVoyage.live.rest) unavailable=navigationText('chartForecastEscort');
    table.hidden=!!unavailable;
    if (unavailable) {setReadout(note,unavailable);return [];}

    const x=Weather.absX(), z=Weather.absZ();
    const hasRoute=pilot.mode==='direct' || pilot.mode==='tack';
    const points=hasRoute ? (pilot.turn ? [pilot.turn,...pilot.points] : pilot.points) : [];
    const speed=Boat.u>.5 ? Boat.u : 2;
    byId('chart-weather-route').hidden=!hasRoute;
    const windKnots=wind=>navigationText('chartKnots',{speed:Math.round(wind*1.944)});
    setReadout(note,hasRoute ? navigationText('chartForecastRouteNote',{speed:windKnots(speed)}) : navigationText('chartForecastHereNote'));
    const format=weather=>{
      const {wind,windFrom,swell}=weather;
      const breeze=wind<CALM_WIND ? navigationText('chartLightAir') :
        navigationText('chartForecastWindFrom',{direction:CompassTape.direction(windFrom),speed:windKnots(wind)});
      return chartForecastSky(skyReading(weather,0))+' · '+breeze+(swell>=2.5?' · '+navigationText('chartForecastSwell'):'');
    };
    const marks=[];
    for (const hours of [1,3]) {
      const t=S.wt+hours*60, hour=(Weather.hour+hours)%24;
      setReadout(byId('chart-weather-stay-'+hours),format(Weather.forecastAt(x,z,t,hour)));
      const ahead=byId('chart-weather-ahead-'+hours);
      ahead.hidden=!hasRoute;
      if (!hasRoute) continue;
      const point=chartPointAlongRoute(x,z,points,hours/Weather.timeFlow*speed);
      const solarHour=(hour-24*Globe.dx(point.x-x)/Globe.width+24)%24;
      const weather=Weather.forecastAt(point.x,point.z,t,solarHour);
      setReadout(ahead,format(weather));
      marks.push({...point,hours,wind:weather.wind,windFrom:weather.windFrom});
    }
    return marks;
  },
  draw(panOnly=false) {
    if (this.panFrame) { cancelAnimationFrame(this.panFrame); this.panFrame=0; }
    if (!byId('chart').open) return;
    chartLandRequest++;
    const exploring=ChartSurvey.enabled;
    const cv = this.plot, c = this.ctx, w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    c.setTransform(cv.width / w, 0, 0, cv.height / h, 0, 0);
    const pilot = panOnly && this.lastPilot ? this.lastPilot : this.pilotage();
    if (!panOnly) this.updateRoute(pilot);
    const weather=panOnly ? this.weatherMarks : (this.weatherMarks=this.updateForecast(pilot));
    const ax = Weather.absX(), az = Weather.absZ();
    const fixKnown=!fogChartless(az);
    const overview=this.world, compact=w<540, home=this.homeCoast;
    const localScale=Math.min(w/970,h/840);
    const inset=compact?14:23, headingRoom=compact?45:64, footerRoom=53;
    let baseScale=localScale,cx=ax,cz=az;
    if (this.pan) {
      ({x:cx,z:cz,baseScale}=this.pan);
    } else if (overview) {
      baseScale=Math.min((w-2*inset)/Globe.width,(h-headingRoom-footerRoom)/Globe.zSpan);
      cx=DEPARTURE.x;cz=Globe.zCenter;
    } else if (this.region) {
      // Fit the actual water outline in the regional plate, including narrow straits.
      const I=this.region, rim=seaRim(I);
      const xs=rim.map(p=>p.x),zs=rim.map(p=>p.z);
      const west=Math.max(...xs),east=Math.min(...xs),north=Math.max(...zs),south=Math.min(...zs);
      cx=I.x+(west+east)/2;cz=I.z+(north+south)/2;
      baseScale=Math.min((w-2*inset)/(west-east),(h-headingRoom-footerRoom)/(north-south))*.94;
    } else if (!fixKnown && (!this.focus || this.focus===Boat)) {
      cx=DEPARTURE.x;cz=(northernFog.south+northernFog.north)/2;
    } else if (!this.focus && Math.abs(Globe.dx(ax-home.x))<home.width/2 && Math.abs(az-home.z)<home.height/2) {
      baseScale=Math.min((w-(compact?42:140))/home.width,(h-(compact?85:132))/home.height)*.94;
      cx=home.x;cz=home.z;
    } else if (this.focus && this.focus!==Boat) {
      cx=this.focus.x;cz=this.focus.z;
      if (this.focus.kind && this.focus.kind!=='sea' && fixKnown && courseTo(this.focus,ax,az).range<3200) {
        const points=[{x:ax,z:az},this.focus,...(pilot.turn?[pilot.turn]:[]),...pilot.points];
        const xs=points.map(p=>Globe.xNear(p.x,ax)),zs=points.map(p=>p.z);
        const west=Math.max(...xs),east=Math.min(...xs),north=Math.max(...zs),south=Math.min(...zs);
        cx=(east+west)/2;cz=(north+south)/2;
        baseScale=Math.min(localScale,(w-2*inset-44)/Math.max(1,west-east),(h-footerRoom-35)/Math.max(1,north-south));
      }
    }
    const scale=baseScale*Math.pow(1.65,this.zoom),period=Globe.width*scale;
    const polarRoom=Math.max(0,(Globe.zSpan-(h-2*inset)/scale)/2);
    cz=clamp(cz,Globe.zCenter-polarRoom,Globe.zCenter+polarRoom);
    const X=wx=>w/2-Globe.dx(wx-cx)*scale, Y=wz=>h/2-(wz-cz)*scale;
    const gx=X(DEPARTURE.x);
    const l=Math.max(inset,(w-period)/2),r=Math.min(w-inset,(w+period)/2);
    const t=Math.max(inset,Y(Globe.zMax)),b=Math.min(h-inset,Y(Globe.zMin));
    this.view={cx,cz,scale,baseScale,w,h,l,r,t,b};
    const fogTop=Math.max(t,Y(northernFog.north)),fogBottom=Math.min(b,Y(northernFog.south));
    const fogVisible=fogTop<fogBottom;
    c.clearRect(0,0,w,h);
    const minUnit=49/scale,decade=10**Math.floor(Math.log10(minUnit));
    const unit=[1,2,5,10].find(n=>n*decade>=minUnit)*decade,grid=unit*scale;
    const roseSize=compact?16:24,roseX=inset+roseSize+16,roseY=inset+roseSize+15;
    const controls=byId('plot-wrap').querySelector('.chart-tools');
    const controlsX=controls.offsetLeft,controlsY=controls.offsetTop;
    const rx=w/(2*scale),rz=h/(2*scale);
    c.save();c.beginPath();c.rect(l,t,r-l,b-t);c.clip();
    this.drawSea(c,X,Y,overview?period/(compact?6:12):grid,period,l,r,t,b,compact);
    const plate=this.worldPlate;
    // A cached plate from the older chart must not stretch onto new waters.
    if (overview && !exploring && Globe.matchesWorldPlate(plate.naturalWidth,plate.naturalHeight)) {
      c.drawImage(plate,gx-period/2,Y(Globe.zMax),period,Globe.zSpan*scale);
    } else {
      this.drawWorldRelief(c,this.view);
    }
    const islands=[...this.places,...outerSkerries];
    if (!overview && ISL_CELL*scale>=48) for(let i=Math.floor((cx-rx)/ISL_CELL)-1;i<=Math.floor((cx+rx)/ISL_CELL)+1;i++) {
      for(let j=Math.floor((cz-rz)/ISL_CELL)-1;j<=Math.floor((cz+rz)/ISL_CELL)+1;j++){
        const island=Islands.gen(i,j);if(island)islands.push(island);
      }
    }
    this.hits=[];this.labels=[];
    for (const I of SeaRegions.places) {
      if (!ChartSurvey.knows(I)) continue;
      const rim=seaRim(I),y=Y(I.z),radius=I.R*scale;
      for (const copy of [-1,0,1]) {
        const x=X(I.x)+copy*period;
        if(x+2*radius<l||x-2*radius>r||y+2*radius<t||y-2*radius>b)continue;
        c.beginPath();
        rim.forEach((p,k)=>{const px=x-p.x*scale,py=y-p.z*scale;k?c.lineTo(px,py):c.moveTo(px,py);});
        c.closePath();
        const selected=I===this.target;
        if (selected && I!==this.region) {c.fillStyle='#ac683511';c.fill();}
        c.strokeStyle=selected?'#8a533b9c':'#355e5a64';c.lineWidth=selected?1.25:.8;
        c.setLineDash(selected?[6,4]:[2,4]);c.stroke();c.setLineDash([]);
      }
    }
    this.drawRisks(c,X,Y,scale,period,l,r,t,b);
    for (const I of islands) {
      if (fogChartless(I.z)) continue;
      const x=X(I.x),y=Y(I.z),rad=I.R*scale;
      if (x+rad*2<l||x-rad*2>r||y+rad*2<t||y-rad*2>b)continue;
      c.save();c.translate(x,y);
      const sea=I.kind==='sea', known=ChartSurvey.knows(I), art=known && this.landmarkArt[I.kind];
      if(!overview && !sea && I!==templeSite && I.kind!=='harbour' && I.kind!=='sounding')drawChartLand(c,I,rad,l-x,t-y,r-x,b-y);
      let rise=0;
      if(!overview && art && rad>=8 && this.paintings.naturalWidth){
        const size=this.paintings.naturalWidth/2,width=Math.min(art.maxWidth,rad*art.span*.77);
        const ox=I.light?-I.light.lx*scale:0,oy=I.light?-I.light.lz*scale:0;
        rise=width*.83-oy;
        c.drawImage(this.paintings,art.col*size,art.row*size,size,size,ox-width/2,oy-width*.83,width,width);
      }
      if(known && this.rows.has(I.id) && (!overview||sea||I.voyageId) && x>l && x<r && y>t && y<b){
        if ((!sea && (!art || !rise)) || sea && I===this.target) {
          const symbol=this.symbols.get(chartSymbol(I));
          c.save();c.translate(-8,-8);c.scale(.67,.67);c.lineJoin='round';c.lineCap='round';
          c.strokeStyle='#f3e7c5';c.lineWidth=4.5;c.stroke(symbol);
          c.strokeStyle='#524e37';c.lineWidth=2;c.stroke(symbol);c.restore();
        }
        this.hits.push({I,x,y,r:sea?9:rise?clamp(rad*.62,10,22):9,rise});
      }
      c.restore();
    }
    const log=FogVoyage.chartLog, showTracks=!overview && !!log?.follower?.length;
    byId('fog-track-key').toggleAttribute('hidden',!showTracks);
    if(!overview) {
      FogWater.drawChart(c,X,Y,log);
      c.save();
      for (const key of Object.keys(FogVoyage.book?.fishingNotes || {})) {
        const run=FogWater.fishingRuns[key]; if (!run) continue;
        const x=X(run.mark.x), y=Y(run.mark.z);
        if (x<l || x>r || y<t || y>b) continue;
        c.fillStyle='#28575a'; c.strokeStyle='#f8e2b6'; c.lineWidth=3;
        c.beginPath(); c.arc(x,y,4,0,TAU); c.stroke(); c.fill();
        this.hits.push({I:run.mark,x,y,r:8,rise:0});
      }
      c.restore();
    }
    const paperBounds={left:l,top:t,right:r,bottom:b};
    const survey=exploring ? ChartSurvey.paperGrid(gx-period/2,Y(Globe.zMax),period,Globe.zSpan*scale,cv.width/w,cv.height/h) : null;
    if (survey) ChartSurvey.veil(c,survey,paperBounds);
    shadeFogMargins(c,paperBounds,Y(northernFog.north),Y(northernFog.south),northernFog.fade*scale,cv.height/h);
    // Show the active commissions' landmarks alongside the player's selected mark.
    const contractMarks=HarbourContracts.chartMarks();
    const mark=this.target;
    const showMark=(mark?.kind==='waypoint' || (mark?.journalMark && !overview)) && !contractMarks.includes(mark);
    for (const point of showMark ? [...contractMarks,mark] : contractMarks) {
      if (fogChartless(point.z)) continue;
      const y=Y(point.z);
      for (const copy of (point.kind==='waypoint' ? [-1,0,1] : [0])) {
        const x=X(point.x)+copy*period;
        if (x<l || x>r || y<t || y>b) continue;
        c.save(); c.fillStyle='#713222'; c.strokeStyle='#f2dbab'; c.lineWidth=2.5;
        c.beginPath(); c.arc(x,y,5,0,TAU); c.fill(); c.stroke(); c.restore();
        this.hits.push({I:point,x,y,r:8,rise:0});
      }
    }
    c.restore();
    if (!fogVisible) this.drawFrame(c,X,l,r,t,b,overview,compact);
    const annotations=[];
    if (fixKnown && pilot.points.length) {
      c.save();c.beginPath();c.rect(l,t,r-l,b-t);c.clip();
      c.strokeStyle='#8b291e';c.fillStyle=c.strokeStyle;c.lineWidth=2;c.setLineDash([7,4]);
      const points=[{x:ax,z:az},...(pilot.turn?[pilot.turn]:[]),...pilot.points];
      // Unwrap each leg relative to its predecessor, then clip repeated ink at
      // the date line. A safe crossing at the edge never cuts across the map.
      for(const copy of [-1,0,1]){
        let prev=Globe.xNear(ax,cx),sx=w/2-(prev-cx)*scale+copy*period;
        c.beginPath();c.moveTo(sx,Y(az));
        for(const p of points.slice(1)){prev=Globe.xNear(p.x,prev);sx=w/2-(prev-cx)*scale+copy*period;c.lineTo(sx,Y(p.z));}
        c.stroke();
      }
      c.setLineDash([]);
      for(const p of pilot.points){c.beginPath();c.arc(X(p.x),Y(p.z),2.6,0,TAU);c.fill();}
      if(pilot.turn){
        const x=X(pilot.turn.x),y=Y(pilot.turn.z);c.beginPath();c.arc(x,y,4,0,TAU);c.fillStyle='#f4dfb3';c.fill();c.stroke();
        c.font='14px '+this.quill;c.textAlign='left';c.textBaseline='middle';
        const label=navigationText('canvasTack');
        c.strokeStyle='#edd8ad';c.lineWidth=2;c.strokeText(label,x+7,y);c.fillStyle='#863f2d';c.fillText(label,x+7,y);
        annotations.push({left:x-5,right:x+10+c.measureText(label).width,top:y-8,bottom:y+8});
      }
      c.restore();
    }
    if (fixKnown && weather?.length) {
      c.save();c.beginPath();c.rect(l,t,r-l,b-t);c.clip();
      c.strokeStyle='#275b69';c.fillStyle='#275b69';c.lineWidth=1.7;
      c.font='600 11px '+this.quill;c.textAlign='left';c.textBaseline='middle';
      let previousX=X(ax), previousY=Y(az);
      for (const mark of weather) {
        const x=X(mark.x), y=Y(mark.z);
        if (Math.hypot(x-previousX,y-previousY)<26) continue;
        previousX=x;previousY=y;
        c.save();c.translate(x,y);
        c.beginPath();c.arc(0,0,3,0,TAU);c.fill();
        const label=navigationText('chartForecastMarkHour',{hours:mark.hours});
        c.fillText(label,7,9);
        annotations.push({left:x-4,right:x+10+c.measureText(label).width,top:y-4,bottom:y+16});
        if (mark.wind>=CALM_WIND) {
          c.rotate(mark.windFrom*radiansPerDegree);
          c.beginPath();c.moveTo(0,-16);c.lineTo(0,-3);c.moveTo(-3,-7);c.lineTo(0,-3);c.lineTo(3,-7);c.stroke();
        }
        c.restore();
      }
      c.restore();
    }
    const sx=inset+5, sy=h-inset+2, scaleText=unit>=1000?unit/1000+' km':unit+' m';
    this.labels.push(...annotations,
      {left:roseX-roseSize-16,right:roseX+roseSize+16,top:roseY-roseSize-16,bottom:roseY+roseSize+16},
      {left:sx-2,right:sx+grid+10,top:sy-22,bottom:sy+5},
    );
    this.drawLabels(c,X,Y,compact,{
      ...paperBounds,survey,fog:fogVisible?{left:l,right:r,top:fogTop,bottom:fogBottom}:null,
      occluded:[
        ...this.labels,
        {left:controlsX-4,right:w,top:controlsY-3,bottom:controlsY+controls.offsetHeight+3},
        ...(fixKnown ? [{left:X(ax)-12,right:X(ax)+12,top:Y(az)-28,bottom:Y(az)+12}] : []),
        ...(fogVisible ? [{left:l,right:r,top:fogTop,bottom:fogBottom}] : []),
      ],
    });
    if (!fogVisible) this.drawRose(c,roseX,roseY,roseSize,pilot.windFrom);
    const wrecks=Ledger.state?.navigation?.wrecks;
    if (wrecks?.length) {
      c.save();
      c.strokeStyle='#6c382bb8'; c.fillStyle='#5c2f24d4';
      c.font=(compact?10:11)+'px '+this.quill; c.textAlign='left'; c.textBaseline='middle';
      for (const wreck of wrecks) {
        if (fogChartless(wreck.z)) continue;
        const wy=Y(wreck.z);
        if (wy<t-14 || wy>b+14) continue;
        for (const copy of [-1,0,1]) {
          const wx=X(wreck.x)+copy*period;
          if (wx<l-14 || wx>r+14) continue;
          c.lineWidth=1.6;
          c.beginPath();
          c.moveTo(wx-4,wy-4); c.lineTo(wx+4,wy+4);
          c.moveTo(wx+4,wy-4); c.lineTo(wx-4,wy+4);
          c.stroke();
          c.lineWidth=2; c.strokeStyle='#f4dba9cc';
          const label=navigationText('canvasWreck',{name:wreck.name});
          c.strokeText(label,wx+6,wy);
          c.strokeStyle='#6c382bb8';
          c.fillText(label,wx+6,wy);
        }
      }
      c.restore();
    }
    // With north up the bow rotates clockwise with compass bearing.
    if (fixKnown) {
      c.save(); c.translate(X(ax),Y(az)); c.rotate(-Boat.heading);
      c.strokeStyle='#87422d'; c.setLineDash([3,3]); c.beginPath(); c.moveTo(0,-12); c.lineTo(0,-27); c.stroke(); c.setLineDash([]);
      c.beginPath(); c.moveTo(0,-11); c.lineTo(6,8); c.lineTo(0,5); c.lineTo(-6,8); c.closePath();
      c.strokeStyle='#fff0d0'; c.lineWidth=3; c.stroke(); c.fillStyle='#963f2a'; c.fill(); c.restore();
    }
    if (fogVisible) {
      // Ink stops at the fog. Paint over both the baked plate and the live pencil work.
      const wash=c.createLinearGradient(0,Y(northernFog.north),0,Y(northernFog.south));
      for (const [at,color] of [[0,'#bdbaa4'],[.5,'#7e8a7b'],[1,'#bdbaa4']]) wash.addColorStop(at,color);
      c.fillStyle=wash; c.fillRect(l,fogTop,r-l,fogBottom-fogTop);
      if (fogBottom-fogTop>=15) {
        c.save(); c.textAlign='center'; c.textBaseline='middle';
        c.font=(compact ? 11 : 13)+'px '+this.quill; c.fillStyle='#263b35';
        c.fillText(navigationText('chartFogBoundary'), (l+r)/2,(fogTop+fogBottom)/2);
        c.restore();
      }
      this.drawFrame(c,X,l,r,t,b,overview,compact);
      this.drawRose(c,roseX,roseY,roseSize,pilot.windFrom);
    }
    c.fillStyle='#625338'; c.fillRect(sx,sy,grid/2,3); c.strokeStyle='#625338'; c.lineWidth=1; c.strokeRect(sx,sy,grid,3);
    c.textAlign='left'; c.font='bold 11px Georgia'; c.strokeStyle='#e4cfaa'; c.lineWidth=2.5;
    c.strokeText(scaleText,sx,sy-6);c.fillText(scaleText,sx,sy-6);
    byId('chart-in').toggleAttribute('disabled',this.zoom===3);
    byId('chart-out').toggleAttribute('disabled',overview || !this.region && this.zoom===-3);
    if (panOnly) return; // The directory follows the vessel, independently of the paper's position.
    const title=byId('chart-title'), titleWord=overview?'worldChartTitle':this.region?'':'coastalChartTitle';
    if (titleWord) {
      setReadoutAttribute(title,'data-chart-title',titleWord);
      setReadoutAttribute(title,'lang',document.documentElement.dataset.gameLanguage==='zh'?'zh-Hans':'en');
      setReadout(title,navigationText(titleWord));
    } else {
      title.removeAttribute('data-chart-title');
      title.removeAttribute('lang');
      setReadout(title,ChartSurvey.name(this.region));
    }
    setReadout(byId('chart-drag-hint'),navigationText(overview?'chartPickSeaHint':'chartDragChartHint'));
    const region=SeaRegions.at(ax,az), risk=SeaRisk.at(ax,az);
    const water=ChartSurvey.enabled ? (region && ChartSurvey.knows(region) ? ChartSurvey.name(region) : navigationText('chartUnchartedWater')) : chartedPlaceName(risk);
    const lon=-Globe.dx(ax-DEPARTURE.x)*360/Globe.width,lat=Globe.latitude(az)*90;
    setReadout(byId('chart-position'),fixKnown ? water+' · '+Math.abs(lat).toFixed(1)+'°'+(lat<0?'S':'N')+
      ' '+Math.abs(lon).toFixed(1)+'°'+(lon<0?'W':'E') : lostFix());
    setReadout(byId('chart-log'), navigationText('voyageDistance',{distance:distanceText(S.dist,2)})+' · '+
      (exploring ? navigationText('mappedCells',{count:ChartSurvey.count}) : navigationText('islandsSighted',{count:Islands.found.size})));
    byId('chart-survey-empty').hidden=!exploring;
    ChartSurvey.documentPlace(this.target);
    const prev=this.directoryFix, language=document.documentElement.dataset.gameLanguage;
    // Switching language must not reselect the waypoint or reset its route or share link.
    if (prev?.language!==language) showTargetWords(this.target);
    else if (this.target) setReadout(byId('chart-destination'),ChartSurvey.name(this.target));
    if(this.approachPort) setReadout(byId('southern-approach'),this.target===southernApproach ?
      navigationText('chartRemarkHarbor',{port:chartedPlaceName(this.approachPort)}) : navigationText('chartMarkSouthernApproach'));
    if (prev && prev.language===language && prev.exploring===exploring && prev.x===ax && prev.z===az && prev.found===Islands.found.size &&
        prev.visited===TempleView.visited && prev.target===this.target) return;
    this.directoryFix={x:ax,z:az,exploring,found:Islands.found.size,visited:TempleView.visited,target:this.target,language};
    let nearest=null,best=Infinity,nearBearing=null;
    for (const I of this.places) {
      const row = this.rows.get(I.id), known=ChartSurvey.knows(I);
      row.hidden=!known || inWaterDirectory(I)!==this.waters;
      if (!known) continue;
      setReadout(row.querySelector('.place-name'), ChartSurvey.name(I));
      setReadoutAttribute(row,'aria-pressed',String(I===this.target));
      if (!fixKnown) {setReadout(row.querySelector('.place-range'),'');continue;}
      const nav=courseTo(I,ax,az);
      if(I.kind==='sea' && !nav.core && nav.range<best){best=nav.range;nearest=I;nearBearing=nav.bearing;}
      const risk=inWaterDirectory(I) ? navigationText('chartRiskWaters'+SeaRisk.at(I.x,I.z).level)+' · ' : '';
      const range=nav.core ? worldWords('range.near') : (nav.inside?worldWords('range.inside')+' · ':'') + bearingText(nav.bearing) + ' · ' + distanceText(nav.range) + ((I === templeSite ? TempleView.visited : Islands.found.has(I.id)) ? ' · '+worldWords('range.visited') : '');
      setReadout(row.querySelector('.place-range'),risk+range);
    }
    if (prev?.language!==language) this.revealTargetRow();
    this.nearest=nearest;
    const nearestButton=byId('chart-nearest');nearestButton.toggleAttribute('hidden',!!this.target||!nearest);
    if(nearest) setReadout(nearestButton,navigationText('chartNearestMark',{place:chartedPlaceName(nearest),
      direction:CompassTape.direction(nearBearing),bearing:bearingText(nearBearing),distance:distanceText(best)}));
  },
  drawRisks(c,X,Y,scale,period,l,r,t,b) {
    for (const area of SeaRisk.regions()) {
      if (area.level===2) continue;
      const radius=1.19*area.R*scale,y=Y(area.z);
      if (y+radius<t || y-radius>b || radius<1.8) continue;
      const rim=seaRim(area);
      for (const copy of [-1,0,1]) {
        const x=X(area.x)+copy*period;
        if (x+radius<l || x-radius>r) continue;
        c.beginPath();
        rim.forEach((point,k)=>{
          const px=x-point.x*scale,py=y-point.z*scale;
          if (k) c.lineTo(px,py);
          else c.moveTo(px,py);
        });
        c.closePath();
        c.fillStyle=area.ink+'1d';c.fill();
        c.strokeStyle=area.ink+'a5';c.lineWidth=.9;
        c.setLineDash([4,4]);c.stroke();c.setLineDash([]);
      }
    }
    for (const front of SeaRisk.fronts) {
      if (front.activity<.18 || SeaRisk.at(front.x,front.z).id!==front.area.id) continue;
      const x=X(front.x),y=Y(front.z),rx=front.along*scale,ry=front.across*scale;
      if (y+rx<t || y-rx>b) continue;
      for (const copy of [-1,0,1]) {
        const center=x+copy*period;
        if (center+rx<l || center-rx>r) continue;
        c.beginPath();
        c.ellipse(center,y,rx,ry,Math.atan2(front.area.sin,front.area.cos),0,TAU);
        c.fillStyle='#6d475f39';c.fill();
        c.strokeStyle='#6d475faa';c.lineWidth=1.2;
        c.setLineDash([2,4]);c.stroke();c.setLineDash([]);
      }
    }
  },
  drawWorldRelief(c,{cx,cz,scale,w,h,l,r,t,b}) {
    const period=Globe.width*scale;
    for (const I of Islands.worldLand) {
      if (fogChartless(I.z)) continue;
      const rad=I.R*scale,y=h/2-(I.z-cz)*scale;
      if (y+2*rad<t || y-2*rad>b) continue;
      for (const copy of [-1,0,1]) {
        const x=w/2-Globe.dx(I.x-cx)*scale+copy*period;
        if (x+2*rad<l || x-2*rad>r) continue;
        c.save();c.translate(x,y);drawChartLand(c,I,rad,l-x,t-y,r-x,b-y);c.restore();
      }
    }
  },
  drawLabels(c,X,Y,compact,{left,top,right,bottom,occluded,survey,fog}) {
    const firstLabel=this.labels.length;
    const overlap=(a,b)=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;
    const place=(text,x,y,size,ink,I,availableWidth)=>{
      c.font=size+'px '+this.quill;
      let width=c.measureText(text).width;
      if (width>availableWidth) {
        const characters=Array.from(text);
        do {
          characters.pop();text=characters.join('')+'…';
          width=c.measureText(text).width;
        } while (characters.length && width>availableWidth);
      }
      const half=width/2+3, height=size/2+2;
      const bounds={I,left:x-half,right:x+half,top:y-height,bottom:y+height};
      if (bounds.left<left+2 || bounds.right>right-2 || bounds.top<top+2 || bounds.bottom>bottom-2 ||
          occluded.some(box=>overlap(bounds,box))) return false;
      this.labels.push(bounds);occluded.push(bounds);
      c.strokeStyle='#f1e4bdec';c.lineWidth=compact?2.6:3.4;c.strokeText(text,x,y);
      c.fillStyle=ink;c.fillText(text,x,y);
      return true;
    };
    c.save();c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
    const overview=this.world;
    this.hits.sort((a,b)=>Number(b.I===this.target)-Number(a.I===this.target)
      || Number(b.I.kind==='sea')-Number(a.I.kind==='sea'));
    for (const hit of this.hits) {
      const {I,x,y,r,rise}=hit, sea=I.kind==='sea', selected=I===this.target;
      if (I===this.region || !selected && sea!==overview) continue;
      const size=overview?(compact?12:19):selected?(compact?16:21):(compact?14:18);
      const name=ChartSurvey.name(I);
      const ink=selected?'#873d29':inWaterDirectory(I)?'#244f55':'#4e3524';
      const gap=r+size/2+4,widthLimit=(right-left)*.53;
      c.font=size+'px '+this.quill;
      const half=Math.min(c.measureText(name).width,widthLimit)/2;
      const side=r+half+7;
      const positions=overview && sea && !selected ? [[x,y],[x,y+gap],[x,y-gap],[x,y+gap+size],[x,y-gap-size]]
        : [[x,y+gap],[x,y-rise-gap],[x-side,y],[x+side,y]];
      for (const [tx,ty] of positions) {
        if (!place(name,tx,ty,size,ink,I,widthLimit)) continue;
        if (tx!==x) {
          const sign=Math.sign(tx-x);
          c.strokeStyle='#6f583a8f';c.lineWidth=.75;c.beginPath();
          c.moveTo(x+sign*(r-3),y);c.lineTo(tx-sign*(half+3),y);c.stroke();
        }
        break;
      }
    }
    for (const I of Islands.worldLand) {
      if (!I.labelLand || !ChartSurvey.knows(I)) continue;
      const polar=I.landGroup==='north-ice' || I.landGroup==='south-ice';
      const rad=I.R*this.view.scale;
      if (overview && rad<7 || !overview && (polar || rad<14)) continue;
      const x=polar?this.view.w/2:X(I.x),y=polar?(I.z>DEPARTURE.z?top:bottom)+Math.sign(I.z-DEPARTURE.z)*(compact?10:15):Y(I.z);
      const small=overview && rad<15 && !polar;
      const size=compact?(overview?11:14):small?14:overview?19:22;
      const name=ChartSurvey.name(I), anchor=small?y+rad+9:y, width=(right-left)*.5;
      if (place(name,x,anchor,size,'#574330',null,width) || !overview) continue;
      // Keep polar labels on the edge and try nearby lines for other land.
      // All candidates still obey the same clipping and previously drawn labels.
      const positions=polar ? [[x-4*size,anchor],[x+4*size,anchor]] :
        [1,-1,2,3].map(line=>[x,anchor+line*(size+6)]);
      for(const [tx,ty] of positions) if(place(name,tx,ty,size,'#574330',null,width)) break;
    }
    if (overview) {
      const labels=this.labels.slice(firstLabel).filter(({I})=>I?.kind==='sea' && I!==this.target &&
        (!survey || ChartSurvey.places[I.id]));
      drawSeaStamps(c,{labels,paths:this.symbols,occluded,bounds:{left,top,right,bottom},fog,survey,compact});
    }
    c.restore();
  },
  landmarkArt: {
    lighthouse:{col:0,row:0,span:1.9,maxWidth:148}, arch:{col:1,row:0,span:2.26,maxWidth:190},
    needles:{col:0,row:1,span:2.10,maxWidth:196}, pines:{col:1,row:1,span:2.14,maxWidth:202},
  },
  drawSea(c,X,Y,grid,period,l,r,t,b,compact) {
    const {cx,cz,scale,w,h}=this.view,midX=w/2,midY=h/2;
    const waterPigment=(x,y,alpha)=>{
      const {warm}=seaClimateAt(cx-(x-midX)/scale,cz-(y-midY)/scale,0);
      const rgb=[Math.round(lerp(93,108,warm)),Math.round(lerp(133,173,warm)),Math.round(lerp(155,145,warm))];
      return 'rgba('+rgb.join(',')+','+alpha+')';
    };
    const wash=c.createLinearGradient(0,t,0,b);
    for (const [stop,alpha] of [[0,.35],[.3,.42],[.65,.52],[1,.39]]) wash.addColorStop(stop,waterPigment(midX,lerp(t,b,stop),alpha));
    c.fillStyle=wash;c.fillRect(l,t,r-l,b-t);
    // Watercolour blooms are fixed to the chart, so they pan with the sea.
    const bloomStep=Math.max(grid*3,180), phaseBX=X(DEPARTURE.x), phaseBY=Y(DEPARTURE.z);
    for (let x=l+((phaseBX-l)%bloomStep+bloomStep)%bloomStep-bloomStep;x<r+bloomStep;x+=bloomStep)
      for (let y=t+((phaseBY-t)%bloomStep+bloomStep)%bloomStep-bloomStep;y<b+bloomStep;y+=bloomStep) {
        const k=Math.round((x-phaseBX)/bloomStep)*7+Math.round((y-phaseBY)/bloomStep)*13;
        const jx=((k*37)%23-11)/23*bloomStep, jy=((k*53)%19-9)/19*bloomStep, size=bloomStep*(.55+((k*29)%10)/20);
        const bloom=c.createRadialGradient(x+jx,y+jy,0,x+jx,y+jy,size);
        bloom.addColorStop(0,waterPigment(x+jx,y+jy,.25));bloom.addColorStop(1,'#3f7a7c00');
        c.fillStyle=bloom;c.fillRect(x+jx-size,y+jy-size,2*size,2*size);
      }
    // Portolan rhumb lines from compass hubs replace a square grid.
    const reach=Math.hypot(r-l,b-t), hubStep=Math.max(period/4,reach*.6);
    c.lineWidth=.6;
    for (let hx=l+((phaseBX-l)%hubStep+hubStep)%hubStep-hubStep;hx<r+hubStep;hx+=hubStep) {
      for (let i=0;i<16;i++) {
        const a=i*Math.PI/8;
        c.strokeStyle=i%4 ? '#6b4e3024' : '#8a3b2433';
        c.beginPath();c.moveTo(hx,phaseBY);c.lineTo(hx+Math.cos(a)*reach,phaseBY+Math.sin(a)*reach);c.stroke();
      }
    }
    // Engraved wave strokes repeat with the chart coordinates at the date line.
    const pitch=Math.min(78,period/Math.ceil(period/78)), phaseX=X(DEPARTURE.x),phaseY=Y(DEPARTURE.z);
    const rowHeight=compact?30:39;
    const firstRow=Math.floor((t-phaseY)/rowHeight),lastRow=Math.ceil((b-phaseY)/rowHeight);
    c.strokeStyle='#48695d43';c.lineWidth=.65;c.beginPath();
    for (let row=firstRow;row<=lastRow;row++) {
      const stagger=(row%2)*pitch/2;
      for (let x=l+((phaseX+stagger-l)%pitch+pitch)%pitch;x<r;x+=pitch) {
        const y=phaseY+row*rowHeight;
        c.moveTo(x-9,y);c.quadraticCurveTo(x-5,y-4,x-1,y-1);c.quadraticCurveTo(x+3,y+2,x+8,y-2);
        c.moveTo(x-4,y+3);c.quadraticCurveTo(x,y+1,x+3,y+3);
      }
    }
    c.stroke();
  },
  drawFrame(c,X,l,r,t,b,overview,compact) {
    c.save();c.strokeStyle='#5a4026b0';c.lineWidth=.9;
    c.strokeRect(l-.5,t-.5,r-l+1,b-t+1);
    // An old chart's border: a chequered band between two ruled lines, with knots at the corners.
    const band=compact?3:4, seg=compact?18:26;
    c.strokeRect(l-band-2.5,t-band-2.5,r-l+2*band+5,b-t+2*band+5);
    c.fillStyle='#5a40269a';
    for (let x=l,k=0;x<r;x+=seg,k++) if (k%2) {c.fillRect(x,t-band-2,Math.min(seg,r-x),band);c.fillRect(x,b+2,Math.min(seg,r-x),band);}
    for (let y=t,k=0;y<b;y+=seg,k++) if (k%2) {c.fillRect(l-band-2,y,band,Math.min(seg,b-y));c.fillRect(r+2,y,band,Math.min(seg,b-y));}
    for (const [x,y] of [[l,t],[r,t],[l,b],[r,b]]) {
      c.save();c.translate(x,y);c.rotate(Math.PI/4);c.fillStyle='#efe0bd';c.fillRect(-5,-5,10,10);c.strokeRect(-5,-5,10,10);
      c.fillStyle='#8a3b24c0';c.fillRect(-2,-2,4,4);c.restore();
    }
    if (overview) {
      c.font='10px Georgia,serif';c.textAlign='center';c.textBaseline='bottom';
      c.fillStyle='#655039';c.strokeStyle='#8a6d47';c.beginPath();
      for (let lon=-180+(compact?60:30);lon<180;lon+=compact?60:30) {
        const x=X(DEPARTURE.x-lon/360*Globe.width);
        if (x<=l+44 || x>=r-12) continue;
        c.moveTo(x,t-band-3);c.lineTo(x,t-band-8);
        c.fillText(Math.abs(lon)+'°'+(lon<0?'W':lon>0?'E':''),x,t-band-10);
      }
      c.stroke();
    }
    c.restore();
  },
  drawRose(c,x,y,r,windFrom) {
    c.save(); c.translate(x,y);
    const ink='#5b381d', red='#913e28', paper='#efd5a4';
    c.lineWidth=.85; c.strokeStyle=ink; c.fillStyle=paper;
    for (const radius of [1.04,.94,.80]) {
      c.beginPath(); c.arc(0,0,r*radius,0,TAU);
      if (radius===1.04){c.save();c.globalAlpha=.44;c.fill();c.restore();}
      c.stroke();
    }
    c.beginPath();
    for (let i=0;i<64;i++) {
      const a=i*TAU/64, outer=i%4 ? .99 : 1.04;
      c.moveTo(Math.sin(a)*r*.94,Math.cos(a)*r*.94);
      c.lineTo(Math.sin(a)*r*outer,Math.cos(a)*r*outer);
    }
    c.stroke();
    // Print short diagonal points first; the cardinal points cross them.
    for (const count of [8,4]) for (let i=0;i<count;i++) {
      if (count===8 && i%2===0) continue;
      c.save(); c.rotate(i*TAU/count);
      const tip=r*(count===8 ? .72 : 1.15), base=r*(count===8 ? .12 : .19);
      c.beginPath(); c.moveTo(0,-tip); c.lineTo(base,0); c.lineTo(0,base); c.closePath();
      c.fillStyle=count===4 && i===0 ? red : ink; c.fill(); c.stroke();
      c.beginPath(); c.moveTo(0,-tip); c.lineTo(-base,0); c.lineTo(0,base); c.closePath();
      c.fillStyle=paper; c.fill(); c.stroke(); c.restore();
    }
    c.textAlign='center'; c.textBaseline='middle'; c.font='bold '+(r<30 ? 9 : 12)+'px Georgia';
    for (const [i,letter] of ['N','E','S','W'].entries()) {
      c.fillStyle=i===0 ? red : ink;
      c.fillText(letter,Math.sin(i*Math.PI/2)*(r*1.18+8),-Math.cos(i*Math.PI/2)*(r*1.18+8));
    }
    if (windFrom != null) {
      c.rotate(windFrom*Math.PI/180); c.fillStyle='#2b615c'; c.strokeStyle='#f4e2b8'; c.lineWidth=1.3;
      c.beginPath(); c.moveTo(0,-r*1.03); c.lineTo(r*.105,-r*.79); c.lineTo(0,1);
      c.lineTo(-r*.105,-r*.79); c.closePath(); c.fill(); c.stroke();
    }
    c.fillStyle=ink;c.beginPath();c.arc(0,0,2.3,0,TAU);c.fill();c.restore();
  }
};

export { Chart, speedReading, bearingText, courseTo, distanceText, helmRoom, passageRoom };
