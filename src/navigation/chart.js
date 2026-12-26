import { chartWreckName } from '../i18n/boatyard-card.js';
import { etching } from './chart-seas.js';
import { drawAtlas, drawFogBank, drawVessel } from './chart-ink.js';
import { OffshoreMail } from '../harbour/offshore-mail.js';
import { harbourAt } from '../harbour/port.js';
import { Activity } from '../voyage/activity.js';
import { CompassTape } from '../ui/compass-tape.js';
import { FogWater } from '../harbour/fog-water.js';
import { TempleView } from '../voyage/temple-view.js';
import { Boat, drawingAngle, noGoAngle } from '../vessels/boat-state.js';
import { beatAngle } from './beat.js';
import { Waves } from '../world/waves.js';
import { Tide, lowestTide } from '../world/tide.js';
import { DEPARTURE, Globe, HARBOURS, harbourNear, chartLeg, SeaRegions, homeBayBerth, templeSite } from '../world/geography.js';
import { byId, setReadout, setReadoutAttribute } from '../ui/dom.js';
import { voyages } from '../voyage/catalog.js';
import { DeepSoundings } from '../fishing/deep-soundings.js';
import { TAU, angWrap, clamp, lerp, smooth, radiansPerDegree, bearingDeg } from '../core/math.js';
import { CALM_WIND, SeaRisk, Weather } from '../world/weather.js';
import { Islands, islShapeJ, islandSightRange } from '../world/coastlines.js';
import { currentAt, seaCurrent } from '../world/currents.js';
import { harbourContact } from '../world/landmarks.js';
import { fogChartless, northernFog, placePoint } from '../world/layout.js';
import { northernLighthouseMarks } from './northern-lighthouse-marks.js';
import { campAnchorages } from './camp-anchorages.js';
import { communityV1 } from '../community/world-v1.js';
import { Snd } from '../audio/soundscape.js';
import { voyageSlot } from '../storage/keys.js';
import { polarMouths } from '../world/polar-passages.js';
import { journalChoice } from '../i18n/fishing-journal.js';
import { ChartSurvey } from './chart-survey.js';
import { chartedPlaceName, chartedPlaceNote, worldWords } from '../i18n/world-places.js';
import { chartSymbol, composeSeaStamp, drawSeaStamps, shadeFogMargins } from './chart-paper.js';
import { PassagePilot, SailTrial } from './pilotage.js';

import { clockText, forecastLine, forecastRefusal, tideHeight, windKnots } from './forecast.js';
import { fishingGrounds, tideLine } from '../fishing/grounds-and-gear.js';

import { S } from '../voyage/state.js';
import { Ledger } from '../storage/ledger.js';
import { Freight } from '../harbour/freight.js';

import { FogVoyage } from '../harbour/fog-voyage.js';
import { Anchorage, CampShore, setSail, UI } from '../voyage/aboard.js';
import { HarbourContracts } from '../harbour/contracts.js';

import { chartSteeringText, navigationText, quayClinkText, quayHandoverText } from './text.js';

/* ---------- Nautical chart (north = +Z, east = -X) ---------- */
const speedReading = (asternPrefix=navigationText('hudSpeedAstern')+' ') => Boat.backing ? asternPrefix + (-Boat.u*1.944).toFixed(1) : (Math.max(Boat.u,0)*1.944).toFixed(1);
const bearingText = deg => String(Math.round(deg) % 360).padStart(3, '0') + '°';
const distanceText = (m, precision=1) => m < 1000 ? navigationText('meters',{value:Math.round(m)}) :
  navigationText('nauticalMiles',{value:(m / 1852).toFixed(precision)});
const harbourApproachRange=1800;
const lostFix=()=>navigationText('lostFix');
function writeShareStatus(status,key) {
  status.dataset.navigationText=key;
  setReadout(status,navigationText(key));
}
// The frigate grounds in 3.72 m. A plan must hold for the whole passage, so the water it needs
// stands over the bed at the lowest tide of all. Sound the centreline and both sides of a
// turning ship, using the same seabed as the keel, including across 180°.
const passageRoom = 16, passageBed = lowestTide-4;
Globe.clearLeg = function(x, z, goalX, goalZ, room=passageRoom) {
  if (![x,z,goalX,goalZ].every(Number.isFinite)) return false;
  if (Math.min(z,goalZ)-room<Globe.zMin || Math.max(z,goalZ)+room>Globe.zMax) return false;
  const dx = Globe.dx(goalX-x), dz = goalZ-z, length = Math.hypot(dx,dz);
  const deep = (x,z) => Islands.chartDepth(x,z) <= passageBed;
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
function offing(x,z,drifting=false) {
  const {I,d}=Islands.nearestShore(Boat.x,Boat.z);
  if (!I || d>90 || Boat.shoal || OffshoreMail.towing || (!drifting && roomToTurn({x,z},helmRoom(0)))) return null;
  const out=Math.atan2(Globe.dx(x-I.x),z-I.z);
  for(const offset of [0,.38,-.38,.76,-.76,1.14,-1.14]) {
    const dx=Math.sin(out+offset), dz=Math.cos(out+offset);
    let bed=Islands.chartDepth(x,z);
    for(let r=2;r<=150;r+=2) {
      const px=x+r*dx, pz=z+r*dz, depth=Islands.chartDepth(px,pz);
      if(depth>Math.max(passageBed,bed+.05) || harbourContact(px,pz,Math.sin(Boat.heading),Math.cos(Boat.heading),
        Boat.ship.length*.48,Boat.ship.beam*.5+Boat.ship.hullOffset)) break;
      bed=depth;
      if(r>=30 && r%10===0 && roomToTurn({x:px,z:pz},helmRoom(0)*2.5))return {x:px,z:pz};
    }
  }
  return null;
}

// A crossing has two constraints at once: a fair exit and a final reach
// into the berth. Intersect both rays before committing to either tack.
function crossingTacks(x,z,goal,wind,nav,clear) {
  const offset=angWrap(nav.bearing*radiansPerDegree-wind);
  const reach=Boat.ship.squareRig ? 1.14 : 1.10;
  const plan={wind,next:goal,port:null,starboard:null,crossing:true};
  if(Math.abs(offset)>=1.04) {
    return clear(x,z,goal.x,goal.z) ? {...plan,rounded:true} : null;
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
        if(!clear(x,z,turn.x,turn.z) || !roomToTurn(turn,room*(Boat.ship.squareRig?4:1)) ||
           !clear(turn.x,turn.z,goal.x,goal.z)) continue;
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
function turnClear(x,z,gx,gz,clear=Globe.clearLeg) {
  if (!clear(x,z,gx,gz)) return false;
  const dx=Globe.dx(gx-x), dz=gz-z, length=Math.hypot(dx,dz), margin=helmRoom(0);
  if (length<=2*margin) return true;
  const k=margin/length;
  return Globe.clearLeg(x+dx*k,z+dz*k,gx-dx*k,gz-dz*k,passageRoom+margin);
}

// Keep through traffic out of the highest risk water. A skipper can still
// sail to a mark inside it or leave it. This is a routing constraint, not
// a shoal: depth checks, emergency helm and shared marks stay independent.
function passageClear(x,z,gx,gz) {
  // The outer limit of the irregular rim is the one used by SeaRisk.at.
  const outside=(area,x,z)=>Math.hypot(Globe.dx(area.x-x),area.z-z)>=1.19*area.R;
  const hazards=SeaRisk.regions().filter(area=>area.level===4 && outside(area,x,z) && outside(area,gx,gz));
  if (!hazards.length) return Globe.clearLeg;
  return (ax,az,bx,bz)=>{
    const dx=Globe.dx(bx-ax), dz=bz-az, length2=dx*dx+dz*dz;
    for (const area of hazards) {
      const t=length2 ? clamp((Globe.dx(area.x-ax)*dx+(area.z-az)*dz)/length2,0,1) : 0;
      if (!outside(area,ax+t*dx,az+t*dz)) return false;
    }
    return Globe.clearLeg(ax,az,bx,bz);
  };
}

Globe.passage = function(x, z, goalX, goalZ, clear=passageClear(x,z,goalX,goalZ)) {
  if (!this.clearLeg(x,z,x,z) || !this.clearLeg(goalX,goalZ,goalX,goalZ)) return null;
  const goal = {x:this.xNear(goalX,x),z:goalZ};
  const start = {x,z}, distance = Math.hypot(goal.x-x,goal.z-z);
  const coastal=distance<=3000;
  // Even an ocean crossing starts with a harbour manoeuvre. Reserve the
  // same turning room as a coastal route until the first offshore mark.
  const departing=!coastal && harbourNear(x,z);
  const wideLeg=(ax,az,bx,bz)=>turnClear(ax,az,bx,bz,clear);
  if ((coastal || departing ? wideLeg : clear)(x,z,goal.x,goal.z)) return [goal];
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
  const search = (cell, maxLength, clear) => {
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
    const wide=search(60,distance+1600,wideLeg);
    if (wide) return wide;
    if (clear(x,z,goal.x,goal.z)) return [goal];
    const narrow=search(60,distance+1600,clear);
    if (narrow) return narrow;
  }
  if (departing) {
    const outbound=(ax,az,bx,bz)=>{
      const first=(ax===x && az===z) || (bx===x && bz===z);
      return (first ? wideLeg : clear)(ax,az,bx,bz);
    };
    const wide=search(600,Infinity,outbound);
    if (wide) return wide;
    if (clear(x,z,goal.x,goal.z)) return [goal];
  }
  return search(600,Infinity,clear) || search(150,Infinity,clear);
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
  // A charted water view is reached anywhere inside its circle. If the centre
  // lacks turning room at low tide, try the deeper side, leaving half the
  // radius for drift. Each approach still has to pass the full passage survey.
  if (markedWaters.includes(I) && !Globe.clearLeg(nav.x,nav.z,nav.x,nav.z)) {
    return Array.from({length:8},(_,i)=>{
      const a=i*TAU/8, r=I.radius/2;
      const x=nav.x+r*Math.cos(a), z=nav.z+r*Math.sin(a);
      return {x,z,bed:Islands.chartDepth(x,z)};
    }).sort((a,b)=>a.bed-b.bed);
  }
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
// The sheet stays fixed while the geographic survey and live navigation marks move.
// A marked water view is a navigable sounding, with an arrival radius like a
// fishing station. Its chart destination and sailing entry share one position.
const markedWaters=voyages.filter(v=>v.waterMark).map(v=>({
  ...v.waterMark, kind:'sounding', id:v.id, voyageId:v.id, R:8
}));
const woodlandAnchorage=markedWaters.find(m=>m.voyageId==='pine-camp');
function inWaterDirectory(place) { return place.kind==='sea' || !!place.voyageId || place.pole!==undefined; }
const knots=rate=>navigationText('chartKnots',{speed:(rate*1.944).toFixed(1)});
const towards=bearing=>CompassTape.direction(bearing)+' '+bearingText(bearing);
function seaCurrentNote(place) {
  const current=place?.kind==='sea' && seaCurrent(place.id);
  if (!current) return '';
  return ' '+(current.turns ? navigationText('chartCurrentTurns',{rate:knots(current.rate)}) :
    navigationText('chartCurrentSets',{direction:towards(current.bearing),rate:knots(current.rate)}));
}
function showTargetWords(place) {
  setReadout(byId('chart-destination'),place ? ChartSurvey.name(place) : navigationText('chartChooseDestination'));
  const water=fishingGrounds[place?.id];
  setReadout(byId('chart-note'),place ? chartedPlaceNote(place)+seaCurrentNote(place)+(water ? ' '+journalChoice('hint',place.id,water.hint) : '') : '');
}
const Chart = {
  woodlandAnchorage,
  // A small anchorage close under a beach, where the last boards are short.
  offBeach(place) { return place===woodlandAnchorage || campAnchorages.includes(place); },
  // A clear plotted leg doesn't guarantee that the hull has made the turn.
  // Discard the old laylines and sound a way out on the present drift.
  clearBank(x,z) {
    this.offing=offing(x,z,true);
    if (!this.offing) return false;
    this.firstTack=this.passage=this.tacking=null;
    return true;
  },
  places: [],
  firstTack: null,
  target: null, focus: null, waters: true, world:true, passage:null, tacking:null, region:null, hits: [], labels: [], rows: new Map(), symbols: new Map(), pan:null,
  init() {
    this.places=[...SeaRegions.places, ...markedWaters, ...polarMouths, ...Islands.landmarks, templeSite, ...HARBOURS, homeBayBerth, tideLine, ...northernLighthouseMarks, ...campAnchorages].filter(place=>!fogChartless(place.z));
    this.plot = byId('chart-plot');
    this.ctx = this.plot.getContext('2d');
    this.atlas=document.createElement('canvas');
    this.homeShore=placePoint('charted-setsail');
    byId('chart-index').onclick=()=>this.showIndex(byId('chart-aside').hidden);
    const home=Islands.landmarks.filter(I=>this.landmarkArt[I.kind]);
    const west=Math.max(...home.map(I=>I.x+I.R)), east=Math.min(...home.map(I=>I.x-I.R));
    const north=Math.max(...home.map(I=>I.z+I.R)), south=Math.min(...home.map(I=>I.z-I.R));
    this.homeCoast={x:(west+east)/2,z:(north+south)/2,width:west-east,height:north-south};
    for (const I of this.places) {
      const button = document.createElement('button');
      const symbol = chartSymbol(I);
      button.className = 'place'; button.dataset.place=I.id; button.setAttribute('aria-pressed', 'false');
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
    byId('chart-in').onclick = () => this.moveView(this.viewport(),1.65);
    byId('chart-out').onclick = () => this.moveView(this.viewport(),1/1.65);
    byId('chart-center').onclick = () => this.setScale(false,Boat);
    byId('chart-world').onclick = () => this.setScale(true);
    byId('chart-local').onclick = () => this.setScale(false);
    byId('chart-waters').onclick = () => this.catalog(true);
    byId('chart-coasts').onclick = () => this.catalog(false);
    byId('clear-target').onclick = () => this.select(null);
    for (const id of ['chart-weather','chart-tides']) byId(id).addEventListener('toggle',()=>this.draw());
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
    let drag=null, dragged=false, pinch=null;
    const touches=new Map();
    const pointer=e=>{
      const rect=this.plot.getBoundingClientRect();
      return {x:e.clientX-rect.left,y:e.clientY-rect.top};
    };
    const fingers=()=>{
      const [a,b]=touches.values();
      return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
    };
    const endPointer=e=>{
      if (touches.delete(e.pointerId) && pinch) {
        pinch=null;
        if (touches.size) {
          const [id,start]=touches.entries().next().value;
          drag={id,start,view:this.viewport()};
        }
      }
      if (drag?.id===e.pointerId) drag=null;
      this.plot.style.cursor='';
    };
    this.plot.onpointerdown=e=>{
      if (!this.view || e.button!==0 || touches.size>=2) return;
      const start=pointer(e);
      this.plot.setPointerCapture(e.pointerId);
      if (e.pointerType==='touch') {
        touches.set(e.pointerId,start);
        if (touches.size===2) {
          pinch={start:fingers(),view:this.viewport()};
          dragged=true;drag=null;
          return;
        }
      }
      dragged=false;
      drag={id:e.pointerId,start,view:this.viewport()};
    };
    this.plot.onpointermove=e=>{
      const point=pointer(e);
      if (touches.has(e.pointerId)) {
        touches.set(e.pointerId,point);
        if (pinch) {
          const now=fingers();
          this.moveView(pinch.view,now.distance/pinch.start.distance,pinch.start,now);
          return;
        }
      }
      const {x,y}=point;
      if (!drag || e.pointerId!==drag.id) {
        const clickable=this.markAt(x,y) || (this.world && this.waterAt(x,y));
        this.plot.style.cursor=clickable?'pointer':this.labels.some(label=>this.onLabel(label,x,y))?'default':'grab';
        return;
      }
      if (!dragged && Math.hypot(x-drag.start.x,y-drag.start.y)<5) return;
      dragged=true;
      this.plot.style.cursor='grabbing';
      this.moveView(drag.view,1,drag.start,point);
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
      if (e.metaKey || !e.deltaY) return;
      e.preventDefault();
      // Trackpad pinch arrives as ctrl+wheel. Accumulate even subpixel movements.
      const unit=e.deltaMode===1?16:e.deltaMode===2?this.view.h:1;
      const exponent=clamp(-e.deltaY*unit*(e.ctrlKey ? .01 : .0035),-1,1);
      this.moveView(this.viewport(),Math.exp(exponent),pointer(e));
    },{passive:false});
    new ResizeObserver(() => {
      if (byId('chart').open && (this.view?.w!==this.plot.clientWidth || this.view?.h!==this.plot.clientHeight)) this.draw();
    }).observe(this.plot);
  },
  // Keep a single impression for the entire visit, including gestures.
  // Offline has both originals ready. A web download can wait until reopening.
  open() {
    const ready=id=>{
      const original=byId(id);
      return original.complete && original.naturalWidth ? original : byId(id+'-proof') || original;
    };
    this.paper=ready('chart-paper');
    this.paintings=ready('chart-landmarks');
    // While home is the only water on the sheet, the coast holds every place worth steering for.
    if (!this.opened && !this.target && this.places.filter(I=>I.kind==='sea' && ChartSurvey.knows(I)).length<2) {
      this.updateView(false,null,null); this.setDirectory(false);
      byId('chart-local').focus({preventScroll:true});
    }
    this.opened=true;
    const panel=byId('chart');
    panel.style.setProperty('--chart-paper','url("'+this.paper.src+'")');
    const fonts=getComputedStyle(panel).getPropertyValue('--quill').trim();
    this.quill=document.fonts.check('18px "Sail Chart"')?fonts:fonts.slice(fonts.indexOf(',')+1);
    this.draw();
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
    return icon || this.labels.find(label=>label.I && this.onLabel(label,x,y)) ||
      this.hits.find(hit=>hit.art && this.onLabel(hit.art,x,y));
  },
  waterAt(x,y) {
    const v=this.view;
    if (!v || x<v.l || x>v.r || y<v.t || y>v.b) return null;
    const z=v.cz-(y-v.h/2)/v.scale;
    if (fogChartless(z)) return null;
    const area=SeaRegions.at(v.cx-(x-v.w/2)/v.scale,z);
    return area && ChartSurvey.knows(area) ? area : null;
  },
  viewport() {
    // Input events may outnumber paints. Base each new gesture on the last requested view.
    return this.pan ? {...this.view,...this.pan} : this.view;
  },
  moveView(v,ratio,from,to=from) {
    const scale=clamp(v.scale*ratio,v.minScale,v.maxScale);
    if (scale===v.scale && from===to) return;
    if (!from && this.focus===Boat && this.pan?.cx===undefined) {
      this.pan={scale}; // The centre button follows a moving boat through +/- zooms.
    } else {
      // Preserve the geographic point under the cursor or moving pinch midpoint.
      const shift=(axis,mid)=>from ? (to[axis]-mid)/scale-(from[axis]-mid)/v.scale : 0;
      const cx=v.cx+shift('x',v.w/2), cz=v.cz+shift('y',v.h/2);
      const room=Globe.zSpan*(1-v.minScale/scale)/2;
      this.pan={cx:Globe.xNear(cx,DEPARTURE.x),cz:clamp(cz,Globe.zCenter-room,Globe.zCenter+room),scale};
    }
    if (!this.panFrame) this.panFrame=requestAnimationFrame(()=>{
      this.panFrame=0;
      this.draw(true);
    });
  },
  updateView(world,focus,region) {
    this.focus=focus; this.pan=null;
    this.setViewMode(world,region);
  },
  setViewMode(world,region) {
    this.world=world; this.region=region;
    this.plot.style.cursor='';
    byId('plot-wrap').dataset.view=world ? 'world' : region ? 'region' : 'local';
    byId('chart-world').setAttribute('aria-pressed',String(world));
    byId('chart-local').setAttribute('aria-pressed',String(!world && !region));
  },
  setScale(world,focus=null,region=null) {
    this.updateView(world,focus,region);
    this.draw();
  },
  showIndex(visible) {
    byId('chart-aside').hidden=!visible;
    byId('chart-index').setAttribute('aria-expanded',String(visible));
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
      name:worldWords('shared-waypoint',undefined,'zh'),description:worldWords('note.shared-waypoint',undefined,'zh')});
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
    const offChart=I && fogChartless(I.z);
    if (offChart) {
      // The harbour can give a bearing to its sounding buoy without
      // putting a selectable position on the blank part of the chart.
      const cargo=Ledger.loaded && Freight.current();
      if (!cargo || Freight.nextMark(cargo)!==I) return;
      keepView=true;
    }
    if (I && byId('chart-aside').hidden) this.showIndex(true);
    // A sea marked from the journal needs the same plate as a directory selection.
    if (!keepView && I?.kind==='sea') {
      this.updateView(false,null,I);
      keepView=true;
    }
    if (this.target !== I) {
      this.coastingUntil=0;
      this.offing=null;
      this.approachFromSea=I?.kind==='harbour' && courseTo(I).range>=harbourApproachRange;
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
    byId('chart-teleport').hidden=!I || offChart || voyageSlot!=='free';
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
  get stopAtMark() {
    const mark=this.target;
    // A fixed water destination needs a slow handover. Contract buoys
    // can be intermediate gates that the pilot must sail through.
    return !!mark?.stopAtMark || mark?.kind==='waypoint' || (mark?.kind==='sounding' && this.places.includes(mark));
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
    p.anchored=I===CampShore.mark && !!Anchorage.point && CampShore.nearLanding(Anchorage.point);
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
    // Steer for the centre of the sight line. Once the skipper has the
    // helm, any position that frames the landmark is already close enough.
    const inView=PassagePilot.target!==I && I.inView?.();
    if (p.anchored || nav.core || closeEnough || inView) {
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
    // The offshore fix gives the pole a safe direction. Resume sailing
    // once the boat can turn. Keep half a beam for drift while the sails
    // fill so a single wave doesn't send the crew back to the pole.
    if (this.offing && (Boat.shoal || roomToTurn({x,z},helmRoom(Math.hypot(Boat.u,Boat.v))+Boat.ship.beam*.5+Boat.ship.hullOffset) ||
        chartLeg(x,z,this.offing.x,this.offing.z).range<5 ||
        Math.hypot(Globe.dx(x-this.offing.x),z-this.offing.z)>160)) {
      this.offing=this.passage=this.tacking=null;
    }
    if(this.offing) return leave();
    if(Boat.shoal){p.mode='blocked'; return p;}
    const navigable=this.passage?.navigable ?? passageClear(x,z,nav.x,nav.z);
    const harbourRun=I.kind==='harbour' && windFrom!==null && !HarbourContracts.towing;
    // Inbound square rigs need room to wear. Survey the full arrival
    // once in pilot water rather than tacking between nearby shoals.
    const inbound=harbourRun && this.approachFromSea && Boat.ship.squareRig && nav.range<harbourApproachRange;
    // Inside the fairway gate use the local berth approach instead.
    if ((inbound && nav.range>fairwayOffing() && !this.passage?.arrivalSurveyed && !this.passage?.beat) ||
        (!this.passage && harbourRun && harbourAt())) {
      const beat=crossingTacks(x,z,I,wind,nav,navigable);
      if(beat) {
        this.tacking=null;
        this.passage={x,z,wind,navigable,points:[I],beat,checkedFairway:true};
        this.firstTack=beat.rounded ? null : (beat.port?.score??Infinity)<(beat.starboard?.score??Infinity)?'port':'starboard';
      } else if (this.passage) this.passage.arrivalSurveyed=true;
    }
    const beat=this.passage?.beat;
    if(beat) {
      const key=this.firstTack, choice=beat[key];
      // A wind shift while standing out from a bank can make the
      // opposite tack look shorter. Keep the turn while it can be laid.
      const reach=Boat.ship.squareRig?1.00:.96;
      const shifted=Math.abs(angWrap(wind-beat.wind))>.14;
      const standingOut=shifted && inbound && !beat.rounded && choice &&
        Math.abs(angWrap(choice.course-wind))>=reach && turnClear(x,z,choice.turn.x,choice.turn.z);
      if (!harbourRun || beat.next!==I || (!beat.rounded && !choice) || (shifted && !standingOut)) this.passage=null;
      else {
        p.crossing=true;p.helmReach=reach;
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
    const landing=this.offBeach(I) && nav.range<450;
    const inshore=(landing || this.approachFromSea && nav.range<harbourApproachRange) && Ledger.loaded &&
      Freight.cargoKg<=Boat.massKg*.01 && !HarbourContracts.towing;
    // In confined water both legs must fit: optimise the whole beat to
    // windward rather than opening up the first leg for more speed.
    // A tow needs room for the two hulls and their connecting line.
    const reach=bearing=>HarbourContracts.towing ?
      Math.max(noGoAngle(Boat.ship)+.22,1.13)+Math.round(4*smooth(4,15,windSpeed))*.035 :
      beatAngle(Boat.ship,windSpeed,inshore ? 0 : angWrap(bearing*radiansPerDegree-wind),inshore ? 0 : Waves.Hs);
    let angle=p.helmReach=reach(nav.bearing);
    // Inside the turning gate we can often lay the berth but not its centre.
    // Use the helm's real pointing angle and leave room for drift inside the arrival circle.
    if (windFrom!==null && (landing || closing && nav.range<fairwayOffing())) {
      const offset=angWrap(nav.bearing*radiansPerDegree-wind);
      const deficit=Math.max(0,angle-Math.abs(offset));
      // A square rig must wear to take a shortcut on the opposite tack.
      // By the time her stern comes through, that opening has gone.
      const wear=Boat.ship.squareRig && offset*angWrap(heading*radiansPerDegree-wind)<0;
      if (!wear && deficit<Math.PI/2 && nav.range*Math.sin(deficit)+(landing ? Boat.ship.length*.5 : helmRoom(0))<I.radius) {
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
    if (plan && checkFairway && Math.abs(angWrap(wind-plan.wind))>.1) {
      // A square rig needs room to wear. Check the inbound course before
      // rounding the gate, while there's still open water to change tack.
      const gate=plan.points.at(-2);
      if (!gate ? windwardQuay(x,z,I,wind) :
          Boat.ship.squareRig && windwardQuay(gate.x,gate.z,I,wind)) plan=null;
    }
    const moved=plan ? Math.hypot(Globe.dx(x-plan.x),z-plan.z) : Infinity;
    if (plan && moved>65) {
      const next=plan.points[0];
      const clear=closing && plan.points.length===1 ? turnClear : navigable;
      if (!next || !clear(x,z,next.x,next.z)) plan=null;
      else {
        plan.x=x;plan.z=z;
        // A long tack can carry us past a bend in the offshore route.
        // Don't beat back to it once the following leg can be laid in
        // clear water. Keep the final harbour approach and narrow turns.
        const onward=plan.points[1];
        if (onward && !checkFairway && nav.range>harbourApproachRange && windFrom!==null) {
          const leg=chartLeg(x,z,onward.x,onward.z);
          if (leg.range<chartLeg(next.x,next.z,onward.x,onward.z).range &&
              Math.abs(angWrap(leg.bearing*radiansPerDegree-wind))>=reach(leg.bearing) &&
              turnClear(x,z,onward.x,onward.z,navigable)) {
            plan.points.shift();
            this.tacking=null;
          }
        }
      }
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
        const path=fairway || Globe.passage(x,z,goal.x,goal.z,navigable);
        if (path?.length) { points=path.slice(); break; }
      }
      plan=this.passage={x,z,navigable,points,approaching,checkedFairway:checkFairway,wind,arrivalSurveyed:inbound};this.tacking=null;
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
      if ((layQuay || near<80) && (narrow ? navigable(x,z,goal.x,goal.z) : turnClear(x,z,goal.x,goal.z,navigable))) {
        points.shift();this.tacking=null;
      }
    }
    const next=points[0], leg=chartLeg(x,z,next.x,next.z);
    p.points=points; p.end=next; p.nav={...nav,range:leg.range,bearing:leg.bearing};
    for (let i=1;i<points.length;i++) p.nav.range+=chartLeg(points[i-1].x,points[i-1].z,points[i].x,points[i].z).range;
    if (windFrom===null) { p.mode='direct';p.helmReach=0;p.aim=leg.bearing;return p; }
    if (points.length>1) angle=p.helmReach=reach(leg.bearing);
    const offset=angWrap(leg.bearing*radiansPerDegree-wind);
    if (Math.abs(offset)>=angle-(this.firstTack ? .015 : .085)) {
      // Laying the mark is a commitment to the tack it lies on. A header while
      // the bow comes through the wind keeps that tack close-hauled, not the old one.
      this.tacking=null;this.firstTack=offset>0?'port':'starboard';p.mode='direct';p.aim=leg.bearing;return p;
    }
    // With the bow pinned in the eye of the wind either side is available.
    // Start on the tack toward the mark instead of wearing a full circle.
    const off=angWrap(heading*radiansPerDegree-wind);
    const boxed=Boat.ship.squareRig && Boat.backing && Math.abs(off)<.2 && !HarbourContracts.towing;
    const preferred=this.firstTack || ((boxed ? offset : off)>=0?'port':'starboard');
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
      const hold=!relaid && navigable(x,z,old.turn.x,old.turn.z) && roomToTurn(old.turn,room);
      if (hold) {tacks.x=x; tacks.z=z;}
      else tacks=this.tacking={x,z,wind,angle,next,port:null,starboard:null};
      // In a narrow passage, take a shorter pair of tacks along its safe axis.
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
          if (navigable(x,z,turn.x,turn.z) && navigable(turn.x,turn.z,end.x,end.z) && roomToTurn(turn,room)) {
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
    // A handover does not arrest the hull. Give the skipper time to take
    // the way off before offering a course back to a mark just passed.
    // A sighting has its own instructions for lining up again. The
    // generic advice to drop anchor is unavailable during that voyage.
    if (p.mode==='arrived' && this.stopAtMark && !I.inView) {
      this.coastingUntil=S.simT+15;
    }
    const overshot=!PassagePilot.target && !Boat.shoal && p.mode!=='arrived' && S.simT<this.coastingUntil;
    const compassAim = overshot ? null : SailTrial.currentGate ? SailTrial.bearing : p.aim;
    CompassTape.mark('course-mark', compassAim === null ? null : compassAim - p.heading);
    const steer=p.aim===null?'':chartSteeringText(p.aim,p.heading,p.windFrom,Boat.awa<drawingAngle(Boat.ship) && Boat.u<1 && Boat.drive<=0);
    let note=navigationText('chartPickDestination');
    const fixKnown=!fogChartless(Weather.absZ());
    if (p.nav && fixKnown) {
      const remaining=navigationText('remaining',{distance:distanceText(p.nav.range)});
      // An offshore leg can stay on the chart after the crew has stowed
      // the pole. Show its heading until the boat has room to turn.
      const poling=p.offing && Boat.poleOut;
      let route = bearingText(p.offing ? p.aim : p.nav.bearing) + ' · ' + remaining;
      if (p.anchored) {
        route=navigationText('chartAnchorRoute');
        note=navigationText('chartAnchorAdvice',{anchorage:CampShore.anchorage});
      } else if (p.mode === 'arrived') {
        route = p.nav.core ? navigationText('chartNearRoute') : navigationText('chartArrivedRoute',{distance:distanceText(p.nav.range)});
        if (I.kind==='waypoint') note=navigationText('chartWaypointArrived');
        else if (I.kind==='sounding') note=chartedPlaceNote(I);
        else if (p.nav.core) note=navigationText('chartAreaArrived',{place:chartedPlaceName(I),description:chartedPlaceNote(I)});
        else if (I.kind==='harbour') note=navigationText('chartHarborArrived');
        else if (I===templeSite) note=navigationText('chartTempleArrived');
        else note=navigationText('chartLandmarkSighted',{place:chartedPlaceName(I)});
      } else if (poling) {
        route=remaining+' · '+navigationText('poleOut');
        note=navigationText('poleResume');
      } else if (p.mode === 'blocked') {
        route=navigationText(Boat.shoal ? (Boat.shoal.clear>0?'poleClear':'aground') : 'chartBlockedRoute');
        note=navigationText(Boat.shoal ? (Boat.shoal.working?'poleWorking':'poleHold') : 'chartBlockedAdvice');
      } else if (p.mode === 'tack') {
        const bearing=bearingText(p.aim);
        route=remaining+'　'+navigationText(p.tack==='port'?'chartPortTackRoute':'chartStarboardTackRoute',{bearing})+' · '+
          (p.turn ? navigationText('chartTackIn',{distance:distanceText(p.turn.range)}) : navigationText('chartSingleTack'));
        note = p.turn ? navigationText('chartTackAfter',{bearing,distance:distanceText(p.turn.range)}) :
          navigationText(p.tack==='port'?'chartTackEnterPort':'chartTackEnterStarboard',{bearing});
      } else {
        route += '　' + steer;
        note = navigationText('chartDirectAdvice',{bearing:bearingText(p.aim),steer});
      }
      if (p.nav.inside && !p.nav.core && p.mode!=='blocked') note=navigationText('chartInsideArea',{place:chartedPlaceName(I),note});
      if (p.points.length>1 && p.mode!=='blocked') {
        route+=' · '+navigationText('coastDetour'); note+=navigationText('chartDetourAdvice',{distance:distanceText(p.nav.range)});
      }
      if (!poling && PassagePilot.target===I && (p.mode==='direct' || p.mode==='tack')) {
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
        // Don't project a lull or a slow turn over the whole passage.
        // Up to 1.0 kt at HUD precision, only keep a short final countdown.
        const waiting=speed<.25 || (speed*1.944<1.05 && seconds>=60);
        const eta=waiting ? navigationText(Weather.cur.wind<3.4 ? 'lightAirEta' : 'waitingForSpeed') : seconds<60 ?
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
        else if (cargo.clinkUntil>S.simT) route+=' · '+quayClinkText(cargo.clinkHint,PassagePilot.target===I);
        else route+=' · '+navigationText('quayCondition',{percent:Math.round(cargo.condition*100)});
      }
      if (overshot) route=note=navigationText(Math.hypot(Boat.u,Boat.v)>.72 || Boat.area>.08 ? 'coastPast' : 'coastStopped');
      if (!arrived && !missed) setReadout(el.lastElementChild, chartedPlaceName(I) + '　' + route);
    }
    if (!fixKnown) {
      note=p.mode==='blocked' ? lostFix()+' · '+navigationText(Boat.shoal?'poleHold':'chartBlockedAdvice') :
        p.mode==='arrived' && I?.kind==='sounding' && cargo && Freight.nextMark(cargo)===I
        ? chartedPlaceNote(I) : lostFix();
      if (I) setReadout(el.lastElementChild,chartedPlaceName(I)+' · '+note);
    }
    if (arrived) setReadout(el.lastElementChild,chartedPlaceName(berth)+' · '+
      navigationText(Boat.area>.1 && Math.hypot(Boat.u,Boat.v)>.6?'quaySlow':'quayReady'));
    if (missed) setReadout(el.lastElementChild,navigationText(cargo.warp.pulling?'quayWarpPulling':'quayWarpMissed'));
    if (byId('chart').open) {
      setReadout(byId('wind-reading'),(p.windFrom===null ? navigationText('chartLightAir') : towards(p.windFrom))+' · '+knots(p.windSpeed));
      setReadout(byId('heading-reading'),towards(p.heading));
      const [setX,setZ]=currentAt(Weather.absX(),Weather.absZ()), set=Math.hypot(setX,setZ);
      setReadout(byId('current-reading'),!fixKnown ? '—' : set<.05 ? navigationText('chartSlackWater') :
        towards(bearingDeg(Math.atan2(-setX,setZ)))+' · '+knots(set));
      if(fixKnown && !I && this.nearest) note=navigationText('chartPickNearby');
      setReadout(byId('pilot-note'),note);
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
  // The next four turns of the tide by the ship's clock, and how far the water stands from the soundings on the chart.
  updateTides() {
    if (!byId('chart-tides').open) return;
    const rows=byId('chart-tides-table').tBodies[0], turns=Tide.turns(4), {level}=Tide;
    setReadout(byId('chart-tides-now'),navigationText(turns[0].high ? 'chartTideRising' : 'chartTideFalling',{height:tideHeight(level)}));
    while (rows.rows.length<turns.length) {
      const row=rows.insertRow(), kind=document.createElement('th');
      kind.scope='row'; row.append(kind); row.insertCell(); row.insertCell();
    }
    turns.forEach(({hours,level,high},i)=>{
      const [kind,time,depth]=rows.rows[i].cells;
      setReadout(kind,navigationText(high ? 'chartTideHigh' : 'chartTideLow'));
      setReadout(time,clockText(Weather.hour+hours));
      setReadout(depth,tideHeight(level));
    });
  },
  updateForecast(pilot) {
    const forecast=byId('chart-weather');
    if (!forecast.open) return [];
    const table=byId('chart-weather-table'), note=byId('chart-weather-note');
    const unavailable=forecastRefusal();
    table.hidden=!!unavailable;
    if (unavailable) {setReadout(note,unavailable);return [];}

    const x=Weather.absX(), z=Weather.absZ();
    const hasRoute=pilot.mode==='direct' || pilot.mode==='tack';
    const points=hasRoute ? (pilot.turn ? [pilot.turn,...pilot.points] : pilot.points) : [];
    const speed=Boat.u>.5 ? Boat.u : 2;
    byId('chart-weather-route').hidden=!hasRoute;
    setReadout(note,hasRoute ? navigationText('chartForecastRouteNote',{speed:windKnots(speed)}) : navigationText('chartForecastHereNote'));
    const marks=[];
    for (const hours of [1,3]) {
      const t=S.wt+hours*60, hour=(Weather.hour+hours)%24;
      setReadout(byId('chart-weather-stay-'+hours),forecastLine(Weather.forecastAt(x,z,t,hour)));
      const ahead=byId('chart-weather-ahead-'+hours);
      ahead.hidden=!hasRoute;
      if (!hasRoute) continue;
      const point=chartPointAlongRoute(x,z,points,hours/Weather.clockFlow*speed);
      const solarHour=(hour-24*Globe.dx(point.x-x)/Globe.width+24)%24;
      const weather=Weather.forecastAt(point.x,point.z,t,solarHour);
      setReadout(ahead,forecastLine(weather));
      marks.push({...point,hours,wind:weather.wind,windFrom:weather.windFrom});
    }
    return marks;
  },
  draw(panOnly=false) {
    if (this.panFrame) { cancelAnimationFrame(this.panFrame); this.panFrame=0; }
    if (!byId('chart').open) return;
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
    if (!panOnly) this.updateTides();
    const weather=panOnly ? this.weatherMarks : (this.weatherMarks=this.updateForecast(pilot));
    const ax = Weather.absX(), az = Weather.absZ();
    const fixKnown=!fogChartless(az);
    const compact=w<540, home=this.homeCoast;
    const localScale=Math.min(w/970,h/840);
    const inset=compact?14:23, headingRoom=compact?45:64, footerRoom=53;
    const minScale=Math.min((w-2*inset)/Globe.width,(h-headingRoom-footerRoom)/Globe.zSpan);
    const maxScale=localScale*4.5;
    let baseScale=localScale,cx=ax,cz=az;
    if (this.pan?.cx!==undefined) {
      ({cx,cz}=this.pan);
    } else if (this.world && !this.pan) {
      baseScale=minScale;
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
        // Leave room for the bow, harbour skyline, name and zoom bar at either end.
        const roomX=Math.min(w*.26,compact?68:126),roomY=Math.min(h*.25,compact?89:150);
        baseScale=Math.min(localScale,(w-2*roomX)/Math.max(1,west-east),(h-2*roomY)/Math.max(1,north-south));
      }
    }
    const scale=clamp(this.pan?.scale??baseScale,minScale,maxScale),period=Globe.width*scale;
    const polarRoom=Globe.zSpan*(1-minScale/scale)/2;
    cz=clamp(cz,Globe.zCenter-polarRoom,Globe.zCenter+polarRoom);
    if (this.pan) {
      this.pan.scale=scale;
      if (this.pan.cx!==undefined) this.pan.cz=cz;
      // Only the annotation density changes here. The camera has no zoom steps.
      const world=scale<minScale*2;
      if (world!==this.world) {
        this.setViewMode(world,null);
        panOnly=false;
      }
    }
    const overview=this.world;
    const X=wx=>w/2-Globe.dx(wx-cx)*scale, Y=wz=>h/2-(wz-cz)*scale;
    const gx=X(DEPARTURE.x);
    const l=Math.max(inset,(w-period)/2),r=Math.min(w-inset,(w+period)/2);
    const t=Math.max(inset,Y(Globe.zMax)),b=Math.min(h-inset,Y(Globe.zMin));
    this.view={cx,cz,scale,minScale,maxScale,w,h,l,r,t,b};
    const fogTop=Math.max(t,Y(northernFog.north)),fogBottom=Math.min(b,Y(northernFog.south));
    const fogVisible=fogTop<fogBottom;
    c.clearRect(0,0,w,h);
    const minUnit=49/scale,decade=10**Math.floor(Math.log10(minUnit));
    const unit=[1,2,5,10].find(n=>n*decade>=minUnit)*decade,grid=unit*scale;
    const roseSize=compact?21:46,roseX=inset+roseSize+16,roseY=inset+roseSize+22;
    const controls=byId('plot-wrap').querySelector('.chart-tools');
    const controlsX=controls.offsetLeft,controlsY=controls.offsetTop;
    const survey=exploring ? ChartSurvey.paperGrid(gx-period/2,Y(Globe.zMax),period,Globe.zSpan*scale,cv.width/w,cv.height/h) : null;
    drawAtlas(this.atlas,c,this.view,survey,this.paintings);
    c.save();c.beginPath();c.rect(l,t,r-l,b-t);c.clip();
    const islands=this.places;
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
        c.strokeStyle=selected?'#8a533b9c':'#75492151';c.lineWidth=selected?1.25:.8;
        c.setLineDash(selected?[6,4]:[2,4]);c.stroke();c.setLineDash([]);
      }
    }
    this.drawRisks(c,X,Y,scale,period,l,r,t,b);
    for (const I of islands) {
      if (fogChartless(I.z)) continue;
      const x=X(I.x),y=Y(I.z),rad=I.R*scale;
      const reach=Math.max(rad*2,overview?0:225);
      if (x+reach<l||x-reach>r||y+reach<t||y-reach>b)continue;
      c.save();c.translate(x,y);
      const sea=I.kind==='sea', known=ChartSurvey.knows(I), art=known && this.landmarkArt[I.kind];
      let rise=0,depth=0,box;
      if(!overview && known){
        // Keep the ink foot on the actual ledge. A cape and its harbour share
        // a cliff, so the wharf sits on the shoreward side of the beacon.
        const stamp=(index,dx,dy,width,height)=>{
          etching(c,this.paintings,index,dx,dy,width,height);
          rise=height/2-dy;depth=height/2+dy;
          box={left:x+dx-width*.47,right:x+dx+width*.47,top:y-rise,bottom:y+depth};
        };
        if(I.kind==='harbour' && scale>.09){
          const home=I.id==='home';
          const size=home ? clamp(scale*465,60,222) : clamp(scale*224,34,122);
          const dx=home?X(this.homeShore.x)-x:-size*.21;
          const dy=home?Y(this.homeShore.z)-y:0;
          stamp(4,dx,dy-size*.06,size,size*(home?.84:.68));
        }else if(I===templeSite && rad>6){
          const width=clamp(rad*3.3,70,184);
          stamp(5,0,-width*.27,width,width*.84);
        }else if(art && rad>=6){
          const width=Math.min(art.maxWidth,Math.max(35,rad*art.span));
          const height=width*art.aspect;
          const ox=I.light?-I.light.lx*scale:0,oy=I.light?-I.light.lz*scale:0;
          stamp(art.index,ox,oy-height*.30,width,height);
        }
      }
      if(known && this.rows.has(I.id) && (!overview||sea||I.voyageId) && x>l && x<r && y>t && y<b){
        if ((!sea && !rise) || sea && I===this.target) {
          const symbol=this.symbols.get(chartSymbol(I));
          c.save();c.translate(-8,-8);c.scale(.67,.67);c.lineJoin='round';c.lineCap='round';
          c.strokeStyle='#f3e7c5';c.lineWidth=4.5;c.stroke(symbol);
          c.strokeStyle='#524e37';c.lineWidth=2;c.stroke(symbol);c.restore();
        }
        this.hits.push({I,x,y,r:sea?9:rise?clamp(rad*.62,10,22):9,rise,depth,art:box});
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
    if (fixKnown && pilot.points.length && !fogChartless(mark.z)) {
      c.save();c.beginPath();c.rect(l,t,r-l,b-t);c.clip();
      c.strokeStyle='#62371f';c.fillStyle=c.strokeStyle;c.lineWidth=compact?2.3:3.4;c.lineCap='round';c.setLineDash([11,7,4,7,9,8]);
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
      const destination=points.at(-1);
      c.save();c.translate(X(destination.x),Y(destination.z));
      c.scale(compact?.83:1.28,compact?.83:1.28);
      const cross=new Path2D('M-14 -8L-11 -8L-12 -10L-1 -3L8 -13L7 -10L11 -12L3 0L14 9L10 8L11 10L0 3L-12 13L-10 9L-14 11L-3 0Z');
      c.strokeStyle='#ffe3aaad';c.lineWidth=1.9;c.lineJoin='round';c.stroke(cross);
      c.fillStyle='#992316';c.fill(cross);
      c.restore();
      if(pilot.turn){
        const x=X(pilot.turn.x),y=Y(pilot.turn.z);c.beginPath();c.arc(x,y,4,0,TAU);c.fillStyle='#f4dfb3';c.fill();c.stroke();
        c.font='14px '+this.quill;c.textAlign='left';c.textBaseline='middle';
        const label=navigationText('canvasTack');
        c.strokeStyle='#edd8ad';c.lineWidth=2;c.strokeText(label,x+7,y);c.fillStyle='#863f2d';c.fillText(label,x+7,y);
        annotations.push({left:x-5,right:x+10+c.measureText(label).width,top:y-8,bottom:y+8});
      }
      c.restore();
    }
    if (DeepSoundings.marks.length && scale>.03) {
      // Soundings go on in small brown figures, the way a pilot pencils them.
      c.save();c.beginPath();c.rect(l,t,r-l,b-t);c.clip();
      c.font='italic 12px '+this.quill;c.textAlign='center';c.textBaseline='middle';
      c.fillStyle='#5b4327';c.globalAlpha=.55+.35*smooth(.03,.08,scale);
      for (const {x,z,depth} of DeepSoundings.marks) if (!fogChartless(z)) c.fillText(String(depth),X(x),Y(z));
      c.restore();
    }
    if (fixKnown && weather?.length) {
      c.save();c.beginPath();c.rect(l,t,r-l,b-t);c.clip();
      c.strokeStyle='#275b69';c.fillStyle='#275b69';c.lineWidth=1.7;
      c.font='600 11px '+this.quill;c.textAlign='left';c.textBaseline='middle';
      let previousX=X(ax), previousY=Y(az);
      for (const mark of weather) {
        if (fogChartless(mark.z)) continue;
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
        ...this.hits.filter(hit=>hit.art).map(hit=>hit.art),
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
          const label=navigationText('canvasWreck',{name:chartWreckName(wreck)});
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
      drawVessel(c,compact);
      c.restore();
    }
    if (fogVisible) {
      // Ink stops at the fog. Paint over both the baked plate and the live pencil work.
      drawFogBank(c,l,r,fogTop,fogBottom,Y(northernFog.north),Y(northernFog.south),gx);
      if (fogBottom-fogTop>=15) {
        c.save(); c.textAlign='center'; c.textBaseline='middle';
        c.font=(compact ? 11 : 15)+'px '+this.quill; c.fillStyle='#54371f';
        c.strokeStyle='#f0dbaa';c.lineWidth=4;c.lineJoin='round';
        const caption=navigationText('chartFogBoundary');
        c.strokeText(caption,(l+r)/2,(fogTop+fogBottom)/2);
        c.fillText(caption,(l+r)/2,(fogTop+fogBottom)/2);
        c.restore();
      }
      this.drawFrame(c,X,l,r,t,b,overview,compact);
      this.drawRose(c,roseX,roseY,roseSize,pilot.windFrom);
    }
    c.fillStyle='#625338'; c.fillRect(sx,sy,grid/2,3); c.strokeStyle='#625338'; c.lineWidth=1; c.strokeRect(sx,sy,grid,3);
    c.textAlign='left'; c.font='bold 11px Georgia'; c.strokeStyle='#e4cfaa'; c.lineWidth=2.5;
    c.strokeText(scaleText,sx,sy-6);c.fillText(scaleText,sx,sy-6);
    byId('chart-in').toggleAttribute('disabled',scale>=maxScale);
    byId('chart-out').toggleAttribute('disabled',scale<=minScale);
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
        c.fillStyle=area.ink+'0e';c.fill();
        c.strokeStyle=area.ink+'8a';c.lineWidth=.9;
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
      const {I,x,y,r,rise,depth=0}=hit, sea=I.kind==='sea', selected=I===this.target;
      if (I===this.region || !selected && sea!==overview) continue;
      const size=overview?(compact?12:19):selected?(compact?16:21):(compact?14:18);
      const name=ChartSurvey.name(I);
      const ink=selected?'#873d29':inWaterDirectory(I)?'#422b1b':'#4e3524';
      const gap=r+size/2+4,widthLimit=(right-left)*.53;
      c.font=size+'px '+this.quill;
      const half=Math.min(c.measureText(name).width,widthLimit)/2;
      const side=r+half+7;
      const positions=overview && sea && !selected ? [[x,y],[x,y+gap],[x,y-gap],[x,y+gap+size],[x,y-gap-size]]
        : [[x,y+depth+gap],[x,y-rise-gap],[x-side,y],[x+side,y]];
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
    lighthouse:{index:0,span:4.85,maxWidth:214,aspect:1.03},
    arch:{index:1,span:5.9,maxWidth:232,aspect:.8},
    needles:{index:2,span:5.3,maxWidth:251,aspect:.98},
    pines:{index:3,span:4.98,maxWidth:234,aspect:.88},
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
    const ink='#442719', red='#913e28', paper='#efd5a4';
    c.lineWidth=.85; c.strokeStyle=ink; c.fillStyle=paper;
    for (const radius of [1.04,.94,.80,.75]) {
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
    for (const count of [16,8,4]) for (let i=0;i<count;i++) {
      if (count>4 && i%2===0) continue;
      c.save(); c.rotate(i*TAU/count);
      const tip=r*(count===16 ? .63 : count===8 ? .91 : 1.15), base=r*(count===16 ? .055 : count===8 ? .12 : .19);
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
