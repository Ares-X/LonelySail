import { M4, TAU, clamp, lerp } from '../core/math.js';
import { MeshBuilder } from './geometry.js';
import { addSwimmer } from './helmsman-geometry.js';
import { finish } from './parts/casts.js';
import { uploadTillerSleeve } from './tiller-sleeve.js';

// Where the left hand goes, metres from the water over his neck: out, up, ahead, and how far the fingers turn outwards.
// The breaststroke reaches along the surface, sweeps wide, and gathers under the chest. Between strokes he only treads water.
const stroke=[[.11,.004,.47,-.04],[.15,.010,.49,.08],[.36,-.012,.39,.55],[.42,-.080,.20,.75],[.24,-.140,.15,-.05],[.12,-.060,.30,-.15]];
const tread=[[.32,-.018,.30,.30],[.40,-.010,.27,.55],[.46,-.022,.19,.75],[.42,-.038,.22,.60],[.35,-.038,.28,.35],[.31,-.030,.31,.25]];
const along=(path,t)=>{
  const at=t*path.length, i=Math.floor(at), [a,b,c,d]=[5,0,1,2].map(k=>path[(i+k)%path.length]), f=at-i;
  return b.map((v,k)=>.5*(2*v+(c[k]-a[k])*f+(2*a[k]-5*v+4*c[k]-d[k])*f*f+(3*v-a[k]-3*c[k]+d[k])*f*f*f));
};

let body, arms, phase=0, effort=0, last=0;
function* build() {
  const hands=[new MeshBuilder(),new MeshBuilder()], torso=new MeshBuilder(), sleeves=yield* addSwimmer(torso,hands);
  yield;
  arms=sleeves.map((sleeve,i)=>uploadTillerSleeve(sleeve,hands[i]));
  yield;
  body=torso.build();
}
/** His making, to be worked through in the quiet moments of the voyage before anyone goes over the side. */
export const swimmerWork=build();

/** His parts for this moment: [mesh, place in his own space]. swimming is whether he is making for the boat. */
export function swimmerParts(time,swimming) {
  if(!body)finish(swimmerWork);
  const dt=clamp(time-last,0,.1);
  if(time!==last) {
    last=time;
    effort+=(swimming-effort)*(1-Math.exp(-3*dt));
    phase=(phase+dt*lerp(.42,.72,effort))%1;
  }
  // He rises as his hands press down, and slides forward low.
  const press=Math.sin(TAU*(phase-.30)), lift=M4.trs([0,.010*press+.010*effort*press,0],0,-.05*effort*press,0);
  return [[body,lift],...arms.map((arm,i)=>{
    // Treading, the hands do not keep quite the same time.
    const side=i ? -1 : 1, t=(phase+(1-effort)*.13*i)%1, swum=along(stroke,t), [x,y,z,turn]=along(tread,t).map((v,k)=>lerp(v,swum[k],effort));
    const place=M4.trs([side*x,y,z],side*turn,0,0);
    arm.pose(phase+effort,place,lift);
    return [arm,place];
  })];
}
