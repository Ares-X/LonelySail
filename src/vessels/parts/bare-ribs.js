// Frames showing through a hole in an old hull.
import { clamp, lerp } from '../../core/math.js';
import { hullData } from '../hull-data.js';
import { vesselMaterial } from '../materials.js';
import { boardCut, chance, wander } from './aged-timber.js';
import { shapedTimber } from './timber.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1], pitchDark=[.010,.009,.008];

/** A frame of the hull standing bare in the hole, over the dark of the hold. */
export function bareRibs(mesh,ship,centre,[z,,reach],seed) {
  const lines=hullData(ship), stock=clamp(ship.depth*.055,.045,.12), side=-1;
  const lining=[];
  for(let i=0;i<=10;i++){
    const zz=lerp(z-reach-.25,z+reach+.25,i/10);
    lining.push(Array.from({length:13},(_,k)=>lines.section(centre,zz,k/12,side,-3.2*stock)));
  }
  mesh.grid(lining,lining.map(row=>row.map(()=>pitchDark)),0,false); mesh.grid(lining,lining.map(row=>row.map(()=>pitchDark)),0,true);
  const count=Math.max(3,Math.round(2*reach/(5*stock)));
  for(let i=0;i<=count;i++){
    const at=lerp(z-reach,z+reach,i/count)+.3*stock*wander(i*1.9,seed), broken=chance(seed+i)>.72?.72:1;
    addGeometry(mesh,shapedTimber({section:[[-stock,-stock],[stock,-stock],[stock,stock],[-stock,stock]],steps:9,frame:(o,h,t)=>{
      const s=lerp(.12,broken,1-t), p=lines.section(centre,at+o,s,side,h-1.1*stock);
      return {point:p,tint:[.12,.2*wander(4*s,seed+i),.08],cut:boardCut(seed+i,ship.depth*s,(o+stock)/(2*stock),h)};
    }}),white,vesselMaterial.agedTimber);
  }
}
