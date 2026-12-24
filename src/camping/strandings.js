import { mulberry32 } from '../core/math.js';
import { Weather } from '../world/weather.js';

// What a tide may leave besides wood. Each beach has one thing of its own, and three may come ashore anywhere.
const everywhere=['whelk','float','bottle'], own={pine:'boat',palm:'coral',basalt:'stone',mangrove:'nautilus',ice:'bone'};

/** The foot of the beach where the tide leaves things: down from the grass until the ground falls to the mark. */
export function tideMark(beach,u,level) {
  const {strand}=beach;
  let v=strand.top;
  while (v>strand.bottom && beach.ground(u,v)>level) v-=.25;
  return beach.ground(u,v)<level-.5 ? null : v+.25;
}

// One thing on fewer than half of all mornings, well along the beach. Nothing already aboard comes twice; then it is
// only shellfish for bait. The next tide has it by noon.
export function stranded(beach,dawn,kept,wood=[]) {
  const random=mulberry32(Math.imul(dawn+61,0x85ebca6b)^beach.name.charCodeAt(0)*5209);
  if (random()>.45 || Weather.hour<6 || Weather.hour>=11) return null;
  const far=.6+.4*random(), end=random()<.5 ? 'from' : 'to', left=[own[beach.name],...everywhere].filter(kind=>!kept.includes(kind));
  const kind=random()<.7 && left[Math.floor(left.length*random())] || 'clams';
  // Clear of the driftwood, which lies along the same mark.
  let u=beach.strand[end]*far;
  const inward=-.25*Math.sign(u);
  while (wood.some(piece=>Math.abs(piece.u-u)<1.5)) u+=inward;
  const v=tideMark(beach,u,beach.strand.level+.06);
  return v===null ? null : {id:'stranded',kind,u,v,turn:random()*6};
}
