import { clamp, lerp, smooth, TAU } from '../core/math.js';
import { Globe, SeaRegions } from './geography.js';
import { worldDatum, worldLandGroups } from './layout.js';

// The persisted weather clock advances 60 units per ship-clock hour.
const seasonLength=48*24*60;
function seasonPhaseAt(time) { return Math.sin(TAU*(time%seasonLength)/seasonLength); }

const coastalSources=worldLandGroups.filter(({kind})=>kind==='continent' || kind==='grove')
  .flatMap(({kind,parts})=>parts.map(([x,z,radius])=>[x,z,radius,kind==='grove']));
const currentDegrees={
  'rose-swell':-3,'star-tide':-2,'flying-fish':3,'lantern-gyre':2,'verdant-atoll':7,'polar-drift':-2
};
// The climate is named independently of the shader slot; compile into the current sampler order.
const thermalAnomaly=SeaRegions.places.map(({id})=>currentDegrees[id]??0);
const weightsAtRest=new Float32Array(thermalAnomaly.length);

// +X is west. Warm water runs poleward on east coasts, cold water runs
// equatorward on west coasts. Blend influences across both banks of a strait.
function coastalCurrent(x,z) {
  let warm=0,cold=0,reef=0;
  for(const [ox,oz,radius,grove] of coastalSources){
    const dx=Globe.dx(x-worldDatum.x-ox),dz=z-worldDatum.z-oz,reach=radius+8500;
    if(Math.abs(dx)>reach || Math.abs(dz)>reach)continue;
    const coast=Math.hypot(dx,dz)-radius;
    if(grove){reef=Math.max(reef,.65*(1-smooth(200,3600,coast)));continue;}
    const influence=1-smooth(0,8500,coast);
    warm=Math.max(warm,smooth(0,.78*radius,-dx)*influence);
    cold=Math.max(cold,smooth(0,.78*radius,dx)*influence);
  }
  return Math.max(warm,reef)-cold;
}

function seaClimateAt(x,z,t,weights=SeaRegions.sample(x,z,weightsAtRest)) {
  const latitude=Globe.latitude(z), abs=Math.abs(latitude), season=seasonPhaseAt(t);
  const localSeason=latitude<0?-season:season;
  const current=coastalCurrent(x,z);
  let offset=0;
  for(let i=0;i<weights.length;i++)offset+=weights[i]*thermalAnomaly[i];
  const warmSeason=localSeason*lerp(1.15,5.2,smooth(.08,.66,abs));
  const waterC=clamp(lerp(29,-1.4,smooth(.05,.96,abs))+6.5*current+offset+warmSeason,-1.7,31);
  const warm=clamp((waterC+1.7)/32.7,0,1);
  const trades=smooth(26/90,38/90,abs), calm=lerp(.38,1,smooth(3/90,10/90,abs));
  const windAngle=Math.atan2(1-2*trades,clamp(latitude*90/8,-1,1)*lerp(-.32,.25,trades));
  const moisture=clamp(.54+.44*clamp(current+offset/8,-1,1)+.20*(1-smooth(.1,.52,abs))-.21*smooth(.63,.95,abs),.08,.94);
  return {waterC,warm,latitude,season,localSeason,current,windAngle,calm,moisture};
}

export { coastalCurrent, seaClimateAt, seasonLength, seasonPhaseAt };
