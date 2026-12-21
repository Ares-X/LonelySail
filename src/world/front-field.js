import { smooth } from '../core/math.js';
import { PASSAGE_FRONTS, PASSAGE_WAVE_SPEED } from '../shaders/ocean.js';

// Sample the same moving cell on both sides of the boat's weather fix. A
// long swell can outrun a rain core. No phase depends on time since sighting.
export function wallAt(sample,t) {
  const core=sample(t);
  const side=sign=>.44*sample(t+sign*22)+.34*sample(t+sign*46)+.22*sample(t+sign*72);
  const ahead=side(1), behind=side(-1);
  const edge=smooth(.37,.79,core);
  const lead=ahead*(1-edge), wake=behind*(1-edge);
  return {lead,wake,turn:.89*edge-.34*lead+.48*wake,
    pressure:1015-21*core-8*lead-4*wake,
    swell:1.5*lead+1.15*wake, gust:3.1*edge*(1-smooth(.77,1,core))};
}

// One independent trial per minute of rough open water, never per frame.
export function rogueChance(hs) {
  return .035*smooth(3.8,6.3,hs);
}

export function vortexStrength(charge,waterC,wind) {
  return smooth(.68,.97,charge)*smooth(23,27,waterC)*smooth(.6,2,wind)*(1-smooth(7,10,wind));
}

// Two crossing wave trains focus in a finite patch. Away from their
// intersection a boat meets the much smaller individual shoulders.
// Use the ordinary detached-front uniforms, including the signed trough.
export function fillRogue(waves,group,age) {
  const {x,z,angle,amplitude,id}=group;
  waves.passageWater.set([x,z,1]);
  waves.passageHull.fill(0);
  for(let i=0;i<PASSAGE_FRONTS;i++){
    const crest=i>>1, heading=angle+(i%2?.21:-.21);
    const dx=Math.sin(heading), dz=Math.cos(heading);
    const run=age-crest*10;
    const gain=smooth(0,7,run)*(1-smooth(43,61,run));
    const height=amplitude*gain*(crest===1?1:crest===0?.77:.68);
    waves.passageFront.set([x-560*dx,z-560*dz,run*PASSAGE_WAVE_SPEED,height*.5],4*i);
    waves.passageAxis.set([dx,dz],2*i);
    waves.passageCrestIds[i]=id*3+crest;
  }
}
