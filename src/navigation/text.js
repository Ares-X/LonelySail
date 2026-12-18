import { angWrap, radiansPerDegree } from '../core/math.js';
import { t } from '../i18n/language.js';

export const navigationText=(key,values)=>t('navigation',key,values);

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
