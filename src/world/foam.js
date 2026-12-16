import { smooth } from '../core/math.js';
import { NW } from '../shaders/sky.js';
import { bowHead } from '../shaders/ocean.js';
import { Boat } from '../vessels/boat-state.js';
import { hullData } from '../vessels/hull-data.js';
import { hullWaterlineAt } from '../vessels/geometry.js';
import { BreakerEvents } from './breaker-events.js';
import { Waves } from './waves.js';
import { Weather } from './weather.js';

// Absolute material coordinates, shared by the simulation and the sea mesh.
// Keep the release positions, not just the last transform before a render.
const step = 1/20, span = 64, batchSize = 24;
const drops = new Map();
const a = [0,0], b = [0,0], parcel = [0,0];
// A pair of floats can use 18 strokes before any breaking crests or spray.
function batch() {
  return {count:0,lines:new Float32Array(4*batchSize),loads:new Float32Array(4*batchSize)};
}
function stroke(frame, start, end, width, charge, vx, vz) {
  if (charge <= 0) return;
  let target=frame.batches.at(-1);
  if (target.count===batchSize) {
    target=batch();
    frame.batches.push(target);
  }
  target.lines.set([start[0]-frame.x,start[1]-frame.z,end[0]-frame.x,end[1]-frame.z],4*target.count);
  target.loads.set([width,charge,vx,vz],4*target.count++);
}
function waterline(x,z,out) {
  const contact=hullWaterlineAt(Boat.model,x,z,0,out);
  out[0]+=Waves.originX;
  out[1]+=Waves.originZ;
  return contact.localY;
}
function hull(frame,stern) {
  const ship=Boat.ship, shape=hullData(ship), length=ship.length;
  const speed=Math.max(0, Boat.u-Boat.waterFlow[5]), offset=ship.hullOffset;
  const [fx,fz]=Boat.fwd();
  const beam=shape.halfBeam(0);
  for(let i=0;i<(offset?2:1);i++){
    const center=i?-offset:offset;
    // Each float sheds one continuous plume. The transom fills from
    // the centre out, even if the two quarters have different loading.
    const head=offset?stern[i]:(stern[0]+stern[1])*.5;
    if(head>0){
      const width=shape.halfBeam(-.46*length);
      waterline(center,-.425*length,a);
      waterline(center,-.53*length,b);
      stroke(frame,a,b,.09+.71*width,.69*head,-fx*.18*speed,-fz*.18*speed);
    }
    for(const side of [1,-1]){
      const lane=offset?i*2+Number((i?-1:1)!==side):Number(side<0);
      const bow=bowHead[lane], sideX=center+side*beam;
      const wet=smooth(0,.24*ship.depth,waterline(sideX,0,a)-shape.keel(0));
      const rate=wet*smooth(.6,3.8,speed);
      const outward=side*(.025+.11*speed);
      const vx=fz*outward, vz=-fx*outward;
      for(const s of [-.36,.32]){
        const z=s*length;
        waterline(center+side*shape.halfBeam(z),z,b);
        stroke(frame,a,b,.084+.06*rate,.135*rate,vx*.27,vz*.27);
      }
      if (bow<=0) continue;
      const width=.095+.12*beam;
      // The lip moves out from the shoulder before falling. Feed the
      // outside face of the ridge, rather than the dry side of the hull.
      const spill=smooth(2,3.3,speed)*smooth(.18,.63,bow/width);
      const breaking=Math.max(smooth(.23,.86,bow/width),spill);
      const reach=spill*(width+.6*bow);
      const shoulder=.412*length;
      waterline(center+side*(.1+.3*reach),(.497-.03*spill)*length,a);
      waterline(center+side*(shape.halfBeam(shoulder)+.1+reach),shoulder,b);
      stroke(frame,a,b,.085+.36*bow+.08*spill,.52*breaking,vx,vz);
      waterline(center+side*(shape.halfBeam(.27*length)+.14+1.16*reach),.27*length,a);
      stroke(frame,b,a,.11+.39*bow,.39*breaking,vx,vz);
    }
  }
}
// Snapshot the same bands that displace the mesh. Fold the tile centre
// into the phase before narrowing to floats, including during an origin shift.
function waveFront(frame,lag) {
  if (!frame.breaking) return;
  const x=frame.x-Waves.originX, z=frame.z-Waves.originZ;
  for (let i=0;i<NW;i++) {
    const [dx,dz]=Waves.dir[i], k=Waves.k[i], a=Waves.A[i];
    const phase=Waves.ph[i]+k*(dx*x+dz*z)+Waves.om[i]*lag;
    frame.bands.set([k*dx,k*dz,phase,a],4*i);
    frame.steepness[i]=Waves.Q[i]*k;
  }
}
function crests(frame,t) {
  BreakerEvents.collect(Weather.cur,t);
  for(let i=0;i<BreakerEvents.count;i++){
    const event=BreakerEvents.events[i];
    BreakerEvents.section(event,.5,t,a);
    if(Math.max(Math.abs(a[0]-frame.x),Math.abs(a[1]-frame.z))>span/2+event.halfSpan)continue;
    for(let part=0;part<3;part++){
      const along=(part+.5)/3, age=BreakerEvents.sectionAge(event,along,t);
      // Feed the field during the fold, then leave it in the water instead
      // of dragging the landed whitewater along at phase speed.
      const fold=smooth(.42,.84,age)*(1-smooth(.94,1.13,age));
      if (!fold) continue;
      BreakerEvents.section(event,along,t,a);
      const height=Waves.height(a[0]-Waves.originX,a[1]-Waves.originZ);
      const load=event.strength*fold*smooth(.17,1.29,height);
      if (!load) continue;
      BreakerEvents.section(event,part/3,t,a);
      BreakerEvents.section(event,(part+1)/3,t,b);
      stroke(frame,a,b,.74,load*.53,event.dx*.9,event.dz*.9);
    }
  }
}

export const Foam = {
  span, step, pending:[], elapsed:0, resetId:0,
  reset(){
    this.resetId++;
    this.pending.length=0;
    this.elapsed=0;
    drops.clear();
  },
  // Coalesce returning drops in the same quarter-metre patch.
  land(x,z,weight) {
    x+=Waves.originX; z+=Waves.originZ;
    const key=Math.floor(x*4)+','+Math.floor(z*4);
    const patch=drops.get(key);
    if(patch) patch.weight+=weight;
    else drops.set(key,{x,z,weight});
  },
  update(dt,t,stern) {
    this.elapsed+=dt;
    while(this.elapsed>=step){
      this.elapsed-=step;
      const x=Math.round((Boat.x+Waves.originX)*4)/4, z=Math.round((Boat.z+Waves.originZ)*4)/4;
      const [fx,fz]=Boat.fwd(), [,,cross,ahead]=Boat.waterFlow;
      const drift=Weather.cur.wind*.019;
      const frame={x,z,time:t-this.elapsed,batches:[batch()],
        bands:new Float32Array(4*NW),steepness:new Float32Array(4*Math.ceil(NW/4)),breaking:Waves.whitecapAmount,
        height:Math.max(.05,Waves.Hs*.5),
        flow:[.09*(fx*ahead+fz*cross),.09*(fz*ahead-fx*cross),Math.sin(Waves.windAng)*drift,Math.cos(Waves.windAng)*drift]};
      waveFront(frame,this.elapsed);
      if(Boat.waterborne) hull(frame,stern);
      crests(frame,frame.time);
      for(const drop of drops.values()){
        parcel[0]=drop.x; parcel[1]=drop.z;
        stroke(frame,parcel,parcel,.13+drop.weight*.2,Math.min(.42,drop.weight),0,0);
      }
      drops.clear();
      this.pending.push(frame);
      // When no sea frames are rendered (e.g. a long sleep), keep just
      // the lifetime of the submerged plume, never a voyage-long backlog.
      if(this.pending.length>12/step) this.pending.shift();
    }
  }
};
