import { angWrap, radiansPerDegree } from '../core/math.js';
import { t } from '../i18n/language.js';
import navigationZh from '../i18n/navigation.zh.js';

export const navigationText=(key,values)=>t('navigation',key,values);

// The freight owner still produces the original labels and warnings. Only this HUD translates them.
const quayHandoverKeys=new Map(['Lamps','Floats','Mail','Glass','Supplies','Survey']
  .map(kind=>'quayHandover'+kind).map(key=>[navigationZh[key],key]));
const quayClinkKeys=new Map(['Landing','Slam','Heel']
  .map(kind=>'quayClink'+kind).map(key=>[navigationZh[key],key]));

export function quayHandoverText(label) {
  const key=quayHandoverKeys.get(label);
  return key ? navigationText(key) : navigationText('quayHandoverOther',{label});
}

export function quayClinkText(label) {
  const key=quayClinkKeys.get(label);
  return key ? navigationText(key) : label;
}

// The trial state keeps its original admission messages for non-HUD callers.
const trialRefusalKeys=new Map(['AlreadySailing','Unmoor','RaiseAnchor','StowRod','LeaveTemple','WaitWind','FindRoom']
  .map(reason=>'trial'+reason).map(key=>[navigationZh[key],key]));

export function trialRefusalText(reason) {
  const key=trialRefusalKeys.get(reason);
  return key ? navigationText(key) : reason;
}

export function trialClock(seconds) {
  return Math.floor(seconds/60) + '′' + String(Math.floor(seconds%60)).padStart(2,'0') + '″';
}

export function helmReadoutText({rudder,percent,order}) {
  const degrees=Math.round(Math.abs(rudder)*180/Math.PI);
  const blade=degrees===0 ? 'helmRudderCentered' : rudder>0 ? 'helmRudderPort' : 'helmRudderStarboard';
  const sail=percent===100 ? 'helmSailFull' : percent===0 ? 'helmSailDown' :
    order>0 ? 'helmSailRaising' : order<0 ? 'helmSailLowering' : 'helmSailSet';
  return navigationText(blade,{degrees})+' · '+navigationText(sail,{percent});
}

export function trimReadoutText({key,reach,side}) {
  const hint=navigationText(key);
  return reach ? navigationText(reach,{side:navigationText(side)})+' · '+hint : hint;
}

export function seaStatusText({direction,force,waveHeight,distance,clockSlowed}) {
  const windKey=direction===null ? (force===0 ? 'seaStatusCalm' : 'seaStatusNoBearing') : 'seaStatusWind';
  const wind=navigationText(windKey,{direction,force});
  // Keep a measurement together in this HUD line; other chart distances retain their own spacing.
  const joinedDistance=distance.replace(/ (n?m)$/, '\u00a0$1');
  const line=navigationText('seaStatus',{wind,height:waveHeight.toFixed(1),distance:joinedDistance});
  return clockSlowed ? line+' · '+navigationText('seaStatusSlowClock') : line;
}

export function passageRateText(rate) {
  return navigationText(rate===1?'pilotRateNormal':'pilotRateMaximum',{rate});
}

export function chartSteeringText(aim, heading, backing) {
  const error=angWrap((aim-heading)*radiansPerDegree)/radiansPerDegree;
  if (Math.abs(error)<4) return navigationText('chartHoldCourse');
  // When making sternway, the helm goes the opposite way from the desired turn.
  if (backing) return navigationText(error>0?'chartBackPort':'chartBackStarboard');
  return navigationText(error>0?'chartTurnStarboard':'chartTurnPort',{degrees:Math.round(Math.abs(error))});
}

const forecastPresetKeys={
  storm:'freeWeatherThunderstorm',tempest:'freeWeatherStorm',downpour:'freeWeatherDownpour',
  heavyRain:'freeWeatherHeavyRain',rain:'freeWeatherModerateRain',drizzle:'freeWeatherLightRain',
  gale:'freeWeatherStrongWind',calm:'freeWeatherCalm',breeze:'freeWeatherLightBreeze',
  overcast:'freeWeatherOvercast',clear:'freeWeatherClear'
};

export function chartForecastSky([icon,label]) {
  // The HUD uses the same drizzle icon for snow and light rain. Keep the sky
  // classifier's actual reading without duplicating its thresholds.
  if (icon==='drizzle' && label===navigationZh.chartForecastSnow) return navigationText('chartForecastSnow');
  if (icon==='fog') return navigationText('chartForecastFog');
  if (icon==='cloud') return navigationText('chartForecastCloud');
  if (icon==='night') return navigationText('chartForecastNight');
  return t('settings',forecastPresetKeys[icon]);
}
