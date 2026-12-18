import { t } from '../i18n/language.js';

export const navigationText=(key,values)=>t('navigation',key,values);

export function passageRateText(rate) {
  return navigationText(rate===1?'pilotRateNormal':'pilotRateMaximum',{rate});
}
