import { TAU, angWrap, lerp, smooth } from '../core/math.js';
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

// Sample at the hull's absolute position before it moves. The hull feels
// each gust immediately, while larger waves respond over a wider fetch.
function advanceSeaState(dt, weather, windBearing, absoluteX, absoluteZ, weatherDt=dt) {
  Waves.windAng += angWrap(windBearing - Waves.windAng) * -Math.expm1(-dt / 5);
  const {gust, windTravel, cloudOff} = S;
  gust.shiftX = 4 * windTravel[0] % 512;
  gust.shiftZ = 4 * windTravel[1] % 512;
  const patch = windPatch(absoluteX % 512 - gust.shiftX, absoluteZ % 512 - gust.shiftZ, weather.storm);
  const gustStrength = .11 + .12 * smooth(4, 16, weather.wind) + .115 * weather.storm;
  gust.k = 1 + gustStrength * (patch.base + weather.storm * patch.shear);
  gust.dir = (.04 + .075 * weather.storm) * patch.turn;
  const localBearing = Waves.windAng + gust.dir, localWind = weather.wind * gust.k;
  const wind = [Math.sin(localBearing) * localWind, Math.cos(localBearing) * localWind];
  const transmission=Anchorage.point ? Anchorage.transmission(Anchorage.point) : 1;
  Waves.setSea(lerp(weather.wind, localWind, .32), weather.swell, weather.chop, weather.ripple * gust.k + weather.rain * .7, weatherDt,transmission);
  // The exposed wind still advects offshore clouds. Give the same sheltered
  // gust to the rig, hull and soundscape.
  gust.k *= Math.sqrt(Waves.transmission);

  // The long fog period is a multiple of the 4096 m near-field texture period.
  windTravel[0] = (windTravel[0] + wind[0] * .14 * dt) % 147456;
  windTravel[1] = (windTravel[1] + wind[1] * .14 * dt) % 147456;
  cloudOff[0] += (wind[0] * .0006 + .0008) * dt;
  cloudOff[1] += (wind[1] * .0006 + .0005) * dt;
  return wind;
}

export { advanceSeaState, windPatch };
