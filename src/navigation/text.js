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

export function quayClinkText(label,piloting) {
  const key=quayClinkKeys.get(label);
  if (piloting && key==='quayClinkHeel') return navigationText('quayClinkPilot');
  return key ? navigationText(key) : label;
}

export function rigReadoutText({auto,percent,square,angle,heel}) {
  const gauge=navigationText(square?'rigYardAngle':'rigSailAngle',{degrees:angle});
  return {
    gauge, mode:navigationText(auto?'rigAuto':'rigManual',{percent}),
    angles:navigationText('rigHeel',{angle:gauge,degrees:heel})
  };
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

export function chartSteeringText(aim, heading, backing, windFrom=null, stalled=false) {
  let error=angWrap((aim-heading)*radiansPerDegree)/radiansPerDegree;
  if (Math.abs(error)<4) return navigationText('chartHoldCourse');
  // A long turn through the eye of the wind stops the boat there, and one already stopped
  // cannot begin it. Send both round the other way, downwind.
  const toWind=windFrom===null ? 0 : angWrap((windFrom-heading)*radiansPerDegree)/radiansPerDegree;
  const wear=toWind*error>0 && Math.abs(toWind)<Math.abs(error) && (stalled || Math.abs(error)>90);
  if (wear) error-=Math.sign(error)*360;
  // When making sternway, the helm goes the opposite way from the desired turn.
  if (backing) return navigationText(error>0?'chartBackPort':'chartBackStarboard');
  const turn=wear ? (error>0?'chartWearStarboard':'chartWearPort') : error>0?'chartTurnStarboard':'chartTurnPort';
  return navigationText(turn,{degrees:Math.round(Math.abs(error))});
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
