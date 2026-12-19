import { authoredWeather } from '../core/scene-identifiers.js';

// The weather a player, a scene or a story passage can ask for by name. Plain data, so the
// build can check story content against it without a page.
export const rlyehFront = { name: authoredWeather('freeWeatherFogBank'), labelKey: 'freeWeatherFogBank', f: { storm: .47, cover: .96, fog: .97, calm: .66 } };
export const OVR = [
  { name: authoredWeather('freeWeatherClear'), labelKey: 'freeWeatherClear', f: { storm: 0, cover: 0.18, fog: 0, calm: 0 } },
  { name: authoredWeather('freeWeatherCalm'), labelKey: 'freeWeatherCalm', f: { storm: 0, cover: 0.35, fog: 0, calm: 1 } },
  { name: authoredWeather('freeWeatherDownpour'), labelKey: 'freeWeatherDownpour', f: { storm: 1, cover: 1, fog: 0, calm: 0, windOffset: -8 } },
  { name: authoredWeather('freeWeatherThickFog'), labelKey: 'freeWeatherThickFog', f: { storm: 0, cover: .52, fog: 1, calm: .27, swellOffset: .43 } },
  { name: authoredWeather('freeWeatherOvercast'), labelKey: 'freeWeatherOvercast', f: { storm: .08, cover: .93, fog: 0, calm: 0 } },
  rlyehFront,
  { name: authoredWeather('freeWeatherLightRain'), labelKey: 'freeWeatherLightRain', f: { storm: .49, cover: .72, windOffset: -8 } },
  { name: authoredWeather('freeWeatherModerateRain'), labelKey: 'freeWeatherModerateRain', f: { storm: .61, cover: .84, windOffset: -7.5 } },
  { name: authoredWeather('freeWeatherHeavyRain'), labelKey: 'freeWeatherHeavyRain', f: { storm: .76, cover: .95, windOffset: -7, electric: .5 } },
  { name: authoredWeather('freeWeatherThunderstorm'), labelKey: 'freeWeatherThunderstorm', f: { storm: .86, cover: 1, windOffset: -3, electric: 1 } },
  { name: authoredWeather('freeWeatherStorm'), labelKey: 'freeWeatherStorm', f: { storm: .64, cover: .96, windOffset: 9, swellOffset: 2.3 } },
  { name: authoredWeather('freeWeatherStrongWind'), labelKey: 'freeWeatherStrongWind', f: { storm: 0, cover: .42, windOffset: 11.5 } },
  { name: authoredWeather('freeWeatherLightBreeze'), labelKey: 'freeWeatherLightBreeze', f: { storm: 0, cover: .20, calm: .70 } },
  { name: authoredWeather('freeWeatherMorningMist'), labelKey: 'freeWeatherMorningMist', f: { storm: 0, cover: .36, fog: .32, calm: .20 } },
  { name: authoredWeather('freeWeatherFogSwell'), labelKey: 'freeWeatherFogSwell', f: { storm:.13, cover:.76, fog:1, calm:.27, windOffset:1.7, swellOffset:.9 } },
];
