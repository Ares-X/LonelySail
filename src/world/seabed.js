import { Globe, SeaRegions } from './geography.js';
import { Islands, islHeightJ } from './coastlines.js';
import { TAU, lerp, mulberry32, smooth } from '../core/math.js';

/* ---------- The open seabed beyond the charted coast survey ---------- */
// Coasts run out as a slope that steepens past the survey rim. Every sea clear
// of the reefs also has one seamount near its middle. Between them the plain lies out of reach.
const PLAIN=1400, SLOPE_REACH=1900, CELL=2000;
const REEF_SEAS=['verdant-atoll','south-coral'];
// The glaciers fill the northern half of this sea with their own slope.
const CLEAR_OF_ICE={sea:'polar-drift',bearing:4.02,off:1050};
const seamounts=SeaRegions.places.map((sea,i)=>{
  const draw=mulberry32(0x5ea40d+i*7919), drawn=draw()*TAU, reach=sea.inner*lerp(.22,.42,draw());
  const {bearing,off}=sea.id===CLEAR_OF_ICE.sea ? CLEAR_OF_ICE : {bearing:drawn,off:reach};
  return {sea:sea.id,x:sea.x+Math.sin(bearing)*off,z:sea.z+Math.cos(bearing)*off,
    crown:lerp(95,190,draw()),R:lerp(900,1350,draw()),seed:draw()*50};
}).filter(mount=>!REEF_SEAS.includes(mount.sea));
let slopes=null;
// Every charted coast whose slope can reach this water.
function coastsNear(x,z) {
  if (!slopes) {
    Islands.prepareChart();
    slopes=new Map();
    for (const site of Islands.allSites) {
      const reach=site.R*1.64+SLOPE_REACH;
      for (let i=Math.floor((site.x-reach)/CELL);i<=Math.floor((site.x+reach)/CELL);i++)
        for (let j=Math.floor((site.z-reach)/CELL);j<=Math.floor((site.z+reach)/CELL);j++) {
          const key=column(i*CELL+CELL/2)+','+j, list=slopes.get(key);
          if (list) list.push(site); else slopes.set(key,[site]);
        }
    }
  }
  return slopes.get(column(x)+','+Math.floor(z/CELL)) ?? [];
}
// Longitude wraps, so one meridian has to share its cell from either side.
const column=x=>Math.floor(Globe.xNear(x,0)/CELL);
// Ledges and gullies a drifting lead can feel, a few dozen metres across.
function relief(x,z,seed) {
  return .5*Math.sin(x*.031+1.7*Math.sin(z*.017+seed))+.32*Math.sin(z*.043-x*.012+seed)+.18*Math.sin(x*.083+z*.071);
}
function seabedAt(x,z) {
  x=Globe.xNear(x,0);
  let depth=PLAIN, rocky=0, seed=0;
  for (const site of coastsNear(x,z)) {
    const dx=Globe.dx(x-site.x), dz=z-site.z, past=Math.hypot(dx,dz)-site.R*1.64;
    if (past>SLOPE_REACH) continue;
    const slope=-islHeightJ(site,dx,dz)+Math.max(0,past)*.10;
    if (slope<depth) { depth=slope; seed=site.R; rocky=site.silt ? -.5 : .12-.5*smooth(120,320,slope); }
  }
  for (const mount of seamounts) {
    const r=Math.hypot(Globe.dx(x-mount.x),z-mount.z)/mount.R;
    if (r>=1) continue;
    const side=lerp(mount.crown,PLAIN,smooth(.12,1,r)**1.25);
    if (side<depth) { depth=side; seed=mount.seed; rocky=.75-1.5*smooth(.15,.55,r); }
  }
  if (depth>=PLAIN) return {depth:PLAIN,kind:'silt'};
  // The coast survey already draws its own relief in water a lead line reaches.
  const rough=relief(x,z,seed);
  depth+=rough*9*smooth(45,110,depth);
  const hard=rocky+.55*relief(x*.6,z*.6,seed+9);
  return {depth,kind:hard>.12 ? 'rock' : hard>-.35 ? 'sand' : 'silt'};
}

export { PLAIN as OPEN_PLAIN, coastsNear, seabedAt, seamounts };
