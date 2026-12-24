import { TAU, clamp, radiansPerDegree, smooth } from '../core/math.js';
import { coastalCurrent } from './climate.js';
import { Globe, SeaRegions } from './geography.js';
import { islShapeJ } from './coastlines.js';
import { coastsNear } from './seabed.js';

/* ---------- The steady currents of the world ocean ----------
   One field in metres per second, +X west and +Z north. It depends on the place alone, so a skipper can learn it.
   The hull, the pilot, whatever drifts and the chart all read it here. */

// The bearing each named sea sets towards, in degrees, and its rate at the heart. They follow the sea's own chart note:
// the cold stream runs north along the Copper Coast, the strait drains the way the west wind blows through it.
const sets={
  'cloud-mirror':[70,.15], 'rose-swell':[245,.42], 'star-tide':[128,.36], 'flying-fish':[319,.68],
  'squall-passage':[72,.85], 'verdant-atoll':[338,.34], 'polar-drift':[234,.30], 'south-coral':[215,.44],
  'copper-current':[346,.88], 'roaring-westerlies':[94,.82], 'south-polar-drift':[280,.26],
};
// The warm eddy turns with the clock around its own middle, as warm eddies of the northern half do.
const eddies={'lantern-gyre':{rate:.66,crest:.5}};
const toward=(bearing,rate)=>[-rate*Math.sin(bearing*radiansPerDegree),rate*Math.cos(bearing*radiansPerDegree)];
const seas=SeaRegions.places.map(sea=>({sea,set:toward(...(sets[sea.id] ?? [0,0])),eddy:eddies[sea.id]}));
const strongest=.9;

// Between the named seas: west under the trades, east under the westerlies, west again by the ice. Along a continent the
// same warm water the climate reads runs poleward on its east side, and the cold runs back on its west. The bands wander
// a whole number of times around the globe, and the water stands still over the poles, where the frame turns round.
function openStream(x,z,out) {
  const latitude=Globe.latitude(z), degrees=Math.abs(latitude)*90, lon=TAU*Globe.dx(x)/Globe.width;
  const band=(middle,half)=>Math.exp(-(((degrees-middle)/half)**2));
  const still=1-smooth(.86,.96,Math.abs(latitude));
  const wander=.10*Math.sin(3*lon+5*latitude)+.06*Math.sin(5*lon-9*latitude);
  out[0]=(.32*band(14,13)-.34*band(45,13)+.18*band(72,9)+.4*wander)*still;
  out[1]=(wander+.5*coastalCurrent(x,z)*smooth(.02,.15,Math.abs(latitude))*Math.sign(latitude))*still;
  return out;
}
function seaStream(x,z,out) {
  openStream(x,z,out);
  let total=0,vx=0,vz=0;
  for (const {sea,set,eddy} of seas) {
    const m=SeaRegions.metric(sea,x,z);
    if (m>=sea.R) continue;
    const w=1-smooth(sea.inner*sea.inner,sea.R*sea.R,m*m);
    let [sx,sz]=set;
    if (eddy) {
      const dx=Globe.dx(x-sea.x),dz=z-sea.z,r=Math.hypot(dx,dz)/(eddy.crest*sea.R);
      const turn=eddy.rate*Math.exp(.5*(1-r*r))/(eddy.crest*sea.R);
      sx=-dz*turn; sz=dx*turn;
    }
    total+=w; vx+=w*sx; vz+=w*sz;
  }
  const open=Math.max(0,1-total), share=1/Math.max(1,total);
  out[0]=open*out[0]+share*vx; out[1]=open*out[1]+share*vz;
  return out;
}

// Water cannot run into a coast. Within a kilometre the part setting ashore turns along the shore, and the last few
// hundred metres are slack, so quays, landings and anchorages lie in still water and no stream carries a hull aground.
function currentAt(x,z,out=[0,0]) {
  seaStream(x,z,out);
  for (const site of coastsNear(x,z)) {
    const dx=Globe.dx(x-site.x),dz=z-site.z,r=Math.hypot(dx,dz);
    const off=r-site.R*islShapeJ(site,Math.atan2(dz,dx));
    if (off>=1000) continue;
    const nx=dx/Math.max(r,1),nz=dz/Math.max(r,1),ashore=Math.min(0,out[0]*nx+out[1]*nz)*(1-smooth(140,1000,off));
    const along=smooth(40,420,off);
    out[0]=(out[0]-ashore*nx)*along; out[1]=(out[1]-ashore*nz)*along;
  }
  const rate=Math.hypot(...out), limit=clamp(strongest/Math.max(rate,.001),0,1);
  out[0]*=limit; out[1]*=limit;
  return out;
}
// The steady set at the heart of a sea, for whatever drifts there as one field.
const heartSet=id=>toward(...sets[id]);
// How the pilot book describes a named sea: the bearing it sets towards, or that it turns, and the rate in m/s.
function seaCurrent(id) {
  if(eddies[id])return {turns:true,rate:eddies[id].rate};
  return sets[id] ? {bearing:sets[id][0],rate:sets[id][1]} : null;
}

export { currentAt, heartSet, seaCurrent };
