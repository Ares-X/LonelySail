import { TAU, angWrap, lerp, smooth } from '../core/math.js';
import { Weather } from '../world/weather.js';
import { Waves } from '../world/waves.js';
import { Anchorage } from './aboard.js';
import { S } from './state.js';

// The advected wind is periodic over 512 m. Its storm-dependent strength
// is linear, so the ocean can interpolate two signed coefficients per site.
function windPatch(x, z, storm) {
  const cross = TAU * (x - z) / 512;
  const phase = TAU * (x + 2 * z) / 512 + .85 * Math.sin(cross);
  const band = Math.sin(phase), shear = -.32 * Math.sin(2 * phase);
  const eddy = Math.sin(TAU * (2 * x - z) / 128 + .6 * Math.sin(2 * cross));
  return {base: .72 * band + .28 * eddy, shear: .72 * shear, turn: Math.sin(cross + band + storm * shear)};
}

export const gustResponse=w=>.11+.12*smooth(4,16,w.wind)+.115*w.storm;

// Resolve the same advected patch at a point on the chart. The ship
// also needs the gain and turn separately for its rig and sea state.
export function windAt(x,z,w,local={}) {
  const patch=windPatch(x%512-S.gust.shiftX,z%512-S.gust.shiftZ,w.storm);
  local.k=1+gustResponse(w)*(patch.base+w.storm*patch.shear);
  if (w.wind>0 && w===Weather.cur && Weather.openingLee) local.k=Math.min(local.k,lerp(40,10.7,Weather.openingLee)/w.wind);
  local.dir=(.04+.075*w.storm)*patch.turn;
  const angle=Waves.windAng+local.dir, speed=w.wind*local.k;
  return [Math.sin(angle)*speed,Math.cos(angle)*speed];
}

// Sample at the hull's absolute position before it moves. The hull feels
// each gust immediately, while larger waves respond over a wider fetch.
function advanceSeaState(dt, weather, windBearing, absoluteX, absoluteZ, weatherDt=dt) {
  Waves.windAng += angWrap(windBearing - Waves.windAng) * -Math.expm1(-dt / 5);
  const {gust, windTravel, cloudOff} = S;
  gust.shiftX = 4 * windTravel[0] % 512;
  gust.shiftZ = 4 * windTravel[1] % 512;
  const wind=windAt(absoluteX,absoluteZ,weather,gust);
  const localWind=weather.wind*gust.k;
  const transmission=Anchorage.seaTransmission(absoluteX,absoluteZ);
  Waves.setSea(lerp(weather.wind, localWind, .32), weather.swell, weather.chop, weather.ripple * gust.k + weather.rain * .7, weatherDt,transmission);
  // A ridge cuts off wave fetch even while the raised sails still catch
  // the breeze. The wind at deck height settles separately at anchor.
  gust.shelter=lerp(gust.shelter,Anchorage.point ? transmission : 1,-Math.expm1(-dt/2));
  gust.k *= Math.sqrt(gust.shelter);

  // The long fog period is a multiple of the 4096 m near-field texture period.
  windTravel[0] = (windTravel[0] + wind[0] * .14 * dt) % 147456;
  windTravel[1] = (windTravel[1] + wind[1] * .14 * dt) % 147456;
  cloudOff[0] += (wind[0] * .0006 + .0008) * dt;
  cloudOff[1] += (wind[1] * .0006 + .0005) * dt;
  return wind;
}

export { advanceSeaState, windPatch };
