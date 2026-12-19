import { t } from '../i18n/language.js';
import { northernTowers } from '../world/northern-lighthouse-sites.js';

const northernLighthouseMarks=northernTowers.map(({sea,water:[x,z],signal,period,state})=>({
  id:sea+'-lighthouse',kind:'sounding',symbol:'lighthouse',x,z,R:8,radius:12,
  // Read words at display time. Chart discovery and shared coordinates keep the same mark ID across languages.
  get name(){return t('lighthouses',sea);},
  get description(){
    const flashes=Array.from(signal,flash=>t('lighthouses',flash)).join(t('lighthouses','flashJoin'));
    const light=flashes+t('lighthouses','group').replace('{period}',period);
    return t('lighthouses',state)+light+t('lighthouses','offshoreMark');
  }
}));

export { northernLighthouseMarks };
