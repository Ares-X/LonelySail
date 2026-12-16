import { Boat } from '../vessels/boat-state.js';
import { Globe } from '../world/geography.js';
import { communityV1 } from './world-v1.js';
import { inView, M4, TAU, add3, angWrap, clamp, cross3, lerp, mix3, norm3, scale3, smooth } from '../core/math.js';
import { State, draw, setU } from '../render/gpu.js';
import { shoreCanvas } from '../shaders/vessels.js';
import { Waves } from '../world/waves.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { hullData } from '../vessels/hull-data.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { Weather } from '../world/weather.js';

// The low-detail ships share the fleet's hull sections, proportions and rig
// silhouettes. They stay outside physics, navigation hazards and the ledger.
const encounterShipShapes = {
  sloop: {wood:[.30,.25,.17], cloth:[.69,.68,.58], masts:[[1.04,6.63]]},
  junk: {wood:[.31,.16,.079], cloth:[.56,.146,.058], masts:[[-.46,7.05],[2.72,4.86]]},
  catamaran: {wood:[.23,.138,.067], cloth:[.49,.27,.105], masts:[[.42,5.1]]},
  corsair: {wood:[.29,.21,.137], cloth:[.55,.48,.37], masts:[[-2.51,9.34],[1.57,11.70]]},
  'black-pearl': {wood:[.098,.084,.070], cloth:[.15,.123,.097], masts:[[-7.4,16.1],[.22,24.15],[7.2,21.1]]}
};

function buildEncounterVessel(ship) {
  const hull=new MeshBuilder(), sails=new MeshBuilder();
  const {wood,cloth,masts}=encounterShipShapes[ship.id];
  const keel=scale3(wood,.52), deck=mix3(wood,[.49,.37,.22],.46), timber=15;
  const offsets=ship.hullOffset ? [-ship.hullOffset,ship.hullOffset] : [0];
  const levels=[0,.38,.72,1], stations=12;
  for (const center of offsets) {
    const rings=Array.from({length:stations+1},(_,i)=>{
      const z=ship.length*(i/stations-.5);
      const sheer=ship.id==='junk' ? .29*smooth(ship.length*.23,ship.length*.50,Math.abs(z)) : 0;
      return [-1,1].map(side=>levels.map(level=>{
        const point=hullData(ship).section(center,z,level,side,0);
        point[1]+=sheer*level;
        return point;
      }));
    });
    for (let i=1;i<rings.length;i++) {
      const [a,b]=rings[i-1], [c,d]=rings[i];
      for (let j=1;j<levels.length;j++) {
        const tint=j===1 ? keel : j===2 ? wood : scale3(wood,1.26);
        hull.quad(a[j-1],c[j-1],c[j],a[j],tint,timber);
        hull.quad(d[j-1],b[j-1],b[j],d[j],tint,timber);
      }
      hull.quad(a.at(-1),c.at(-1),d.at(-1),b.at(-1),deck,timber);
    }
    const [a,b]=rings[0];
    for (let j=1;j<levels.length;j++) hull.quad(a[j-1],a[j],b[j],b[j-1],wood,timber);
  }
  if (ship.hullOffset) {
    const width=ship.hullOffset+.19, y=hullData(ship).deck(0);
    hull.box(-width,y,-1.57,width,y+.18,1.57,deck,timber);
  } else if (ship.id==='junk' || ship.id==='black-pearl') {
    const width=ship.beam*.32, rock=hullData(ship).deck(-ship.length*.31);
    hull.box(-width,rock,-ship.length*.43,width,rock+ship.depth*.72,-ship.length*.21,wood,timber);
    hull.box(-width-.06,rock+ship.depth*.72,-ship.length*.45,width+.06,rock+ship.depth*.81,-ship.length*.19,deck,timber);
  }

  function clothFace(points,tint=cloth) {
    if (points.length===3) {
      sails.tri(points[0],points[1],points[2],tint,shoreCanvas);
      return;
    }
    const across=norm3(cross3(add3(points[1],scale3(points[0],-1)),add3(points[2],scale3(points[0],-1))));
    const bend=mix3(mix3(points[0],points[2],.5),mix3(points[1],points[3],.5),.5);
    const belly=add3(bend,scale3(across,ship.beam*.06));
    for (let i=0;i<4;i++) sails.tri(points[i],points[(i+1)%4],belly,tint,shoreCanvas);
  }
  for (const [z,top] of masts) {
    hull.cyl([0,hullData(ship).deck(z),z],[0,top,z],ship.beam*.035,ship.beam*.017,6,deck,timber);
    if (ship.squareRig) {
      for (const [start,end,width] of [[.40,.65,.84],[.67,.84,.66],[.86,.96,.45]]) {
        const span=ship.beam*width, foot=top*start, head=top*end;
        hull.cyl([-span,head,z],[span,head,z],.045,.045,4,deck,timber);
        clothFace([[-span*.88,head,z],[span*.88,head,z],[span,foot,z+.22],[-span,foot,z+.22]]);
      }
    } else if (ship.id==='junk') {
      const width=top*.48;
      for (let i=0;i<5;i++) {
        const lower=i/5, upper=(i+1)/5, y=top*(.35+.61*lower), high=top*(.35+.61*upper);
        const leech=z-width*(1-.41*lower), highLeech=z-width*(1-.41*upper);
        const shade=i%2 ? cloth : scale3(cloth,.84);
        clothFace([[0,y,z+.12],[0,high,z+.12],[.10,high+.23,highLeech],[.12,y+.23,leech]],shade);
      }
    } else if (ship.hullOffset) {
      clothFace([[0,1.46,1.64],[.06,6.16,-1.88],[.18,3.05,4.13]]);
    } else {
      clothFace([[0,1.59,z],[0,5.28,z],[.14,6.35,z-1.71],[.22,1.63,z-3.85]]);
    }
  }
  return {hull:hull.build(),sails:sails.build()};
}

// Interpolate in public v1, but only draw absolute coordinates the new chart
// actually has. Neither public boat nor wake should hop across the new seam.
function peerChartOffset(x) {
  const here=Globe.xNear(Weather.absX(),communityV1.datumX);
  const dx=x-here;
  return Globe.xNear(x,communityV1.datumX)===x && Math.abs(dx)<Globe.width/2 ? dx : null;
}
const EncounterVessel = {
  samples:[], meshes:new Map(), visible:false, framePose:null, frameTime:-Infinity, model:null,
  receive({x,z,heading,ship,sail}, now=performance.now()) {
    if (![x,z,heading,sail,now].every(Number.isFinite) || !Object.hasOwn(encounterShipShapes,ship) ||
        Math.abs(heading)>TAU || sail<0 || sail>1 || communityV1.xNear(x)!==x ||
        !communityV1.contains(z)) return;
    const latest=this.samples.at(-1);
    if (latest && now<latest.now) return;
    // A new hull or a large discontinuity can come from the other player's
    // local travel. Never sail an interpolated line across that discontinuity.
    if (latest && (latest.ship!==ship || now-latest.now>3500 ||
        Math.hypot(communityV1.dx(x-latest.x),z-latest.z)>120)) this.clear();
    this.samples.push({x,z,heading,ship,sail,now});
    if (this.samples.length>4) this.samples.shift();
  },
  clear() {
    this.samples.length=0;
    this.visible=false; this.framePose=null; this.frameTime=-Infinity; this.model=null;
  },
  wake(now) {
    const newest=this.samples.at(-1), previous=this.samples.at(-2);
    if (!previous || now-newest.now>1450) return null;
    const dt=(newest.now-previous.now)*.001;
    if (dt<.15 || dt>1.45) return null;
    const speed=Math.min(7.5,Math.hypot(communityV1.dx(newest.x-previous.x),newest.z-previous.z)/dt);
    if (speed<.65) return null;
    const pose=this.sample(now);
    return peerChartOffset(pose.x)===null ? null : {...pose,speed};
  },
  sample(now=performance.now()) {
    const rows=this.samples, newest=rows.at(-1);
    if (!newest || now-newest.now>3500) return null;
    const target=now-550;
    let a=rows[0], b=a;
    if (target<=a.now || rows.length===1) return a;
    for (let i=1;i<rows.length;i++) {
      a=b; b=rows[i];
      if (target<=b.now) break;
    }
    const time=b.now-a.now;
    if (time<=0) return b;
    // Pose output lags the 2 Hz packet stream. A late packet can use at
    // most 250 ms of capped prediction before the boat holds its position.
    const dx=communityV1.dx(b.x-a.x), dz=b.z-a.z;
    const between=clamp((target-a.now)/time,0,1);
    const beyond=clamp(target-b.now,0,250)/Math.max(time,250);
    const prediction=Math.min(beyond,5/Math.max(1,Math.hypot(dx,dz)));
    return {x:communityV1.xNear(a.x+dx*(between+prediction)),
      z:clamp(a.z+dz*(between+prediction),communityV1.zMin,communityV1.zMax),
      heading:angWrap(a.heading+angWrap(b.heading-a.heading)*between),
      ship:b.ship,sail:lerp(a.sail,b.sail,between)};
  },
  draw(P,vp,eye,frameTime,mirrored) {
    if (!this.samples.length) return;
    if (this.frameTime!==frameTime) {
      this.frameTime=frameTime;
      this.framePose=this.sample(frameTime);
      this.model=null;
    }
    if (!mirrored) this.visible=false;
    const pose=this.framePose;
    if (!pose) { this.clear(); return; }
    const ship=FLEET.find(ship=>ship.id===pose.ship);
    const dx=peerChartOffset(pose.x);
    if(dx===null) return;
    const x=Boat.x+dx,z=pose.z-Waves.originZ;
    const fromBoat=Math.hypot(x-Boat.x,z-Boat.z);
    if (fromBoat<.31*(Boat.ship.length+ship.length) || Math.hypot(x-eye[0],z-eye[2])>1550 ||
        !inView(vp,x,z,ship.length*.61,ship.rigHeight || ship.length*1.35)) return;
    if (!this.model) {
      const sn=Math.sin(pose.heading), cs=Math.cos(pose.heading), length=ship.length*.42, beam=ship.beam*.46+ship.hullOffset;
      const bow=Waves.height(x+length*sn,z+length*cs), stern=Waves.height(x-length*sn,z-length*cs);
      const star=Waves.height(x+beam*cs,z-beam*sn), port=Waves.height(x-beam*cs,z+beam*sn);
      const pitch=clamp(Math.atan2(stern-bow,2*length),-.28,.28), roll=clamp(Math.atan2(star-port,2*beam),-.33,.33);
      this.model=M4.trs([x,(bow+stern+star+port)*.25-.12*ship.depth,z],pose.heading,pitch,roll);
    }
    if (!this.meshes.has(ship.id)) this.meshes.set(ship.id,buildEncounterVessel(ship));
    const {hull,sails}=this.meshes.get(ship.id);
    setU(P,'uWet',Weather.cur.rain*.62);
    setU(P,'uModel',this.model);
    draw(P,hull,State.opaque);
    if (pose.sail>.015) {
      const rig=this.model.slice(), fraction=lerp(.13,1,pose.sail), foot=hullData(ship).deck(0);
      for (let i=0;i<3;i++) {
        rig[12+i]+=rig[4+i]*foot*(1-fraction);
        rig[4+i]*=fraction;
      }
      setU(P,'uModel',rig);
      draw(P,sails,State.opaque);
    }
    if (!mirrored) this.visible=true;
  }
};

export { EncounterVessel };
