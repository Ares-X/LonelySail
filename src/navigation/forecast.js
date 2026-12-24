import { t } from '../i18n/language.js';
import { CompassTape } from '../ui/compass-tape.js';
import { FogVoyage } from '../voyage/aboard.js';
import { fogChartless } from '../world/layout.js';
import { skyReading } from '../world/sky.js';
import { CALM_WIND, OVR, Weather } from '../world/weather.js';
import { chartForecastSky, navigationText } from './text.js';

// Why nobody can say what the weather will do, or an empty string. The chart and a watch window ashore read the same sky.
export function forecastRefusal() {
  if (fogChartless(Weather.absZ())) return navigationText('lostFix');
  if (Weather.ovr>=0) return navigationText('chartForecastPreview',{preset:t('settings',OVR[Weather.ovr].labelKey)});
  if (Weather.preview.amount>.02) return navigationText('chartForecastClearing');
  if (Weather.paused || Weather.hourTgt!==null) return navigationText('chartForecastClock');
  return FogVoyage.live && !FogVoyage.live.rest ? navigationText('chartForecastEscort') : '';
}

export const clockText=hour=>[hour%24,hour%1*60].map(part=>String(Math.floor(part)).padStart(2,'0')).join(':');
export const windKnots=wind=>navigationText('chartKnots',{speed:Math.round(wind*1.944)});

export function forecastLine(weather) {
  const {wind,windFrom,swell}=weather;
  const breeze=wind<CALM_WIND ? navigationText('chartLightAir') :
    navigationText('chartForecastWindFrom',{direction:CompassTape.direction(windFrom),speed:windKnots(wind)});
  return chartForecastSky(skyReading(weather,0))+' · '+breeze+(swell>=2.5?' · '+navigationText('chartForecastSwell'):'');
}

export const tideHeight=metres=>navigationText(metres<0 ? 'chartTideBelow' : 'chartTideAbove',{metres:Math.abs(metres).toFixed(1)});
