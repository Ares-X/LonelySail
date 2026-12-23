import { t } from '../i18n/language.js';
import { northernTowers, towerState } from '../world/northern-lighthouse-sites.js';

const northernLighthouseMarks=northernTowers.map(tower=>{
  const {sea,water:[x,z],signal,period,relight}=tower;
  return {
  id:sea+'-lighthouse',kind:'sounding',symbol:'lighthouse',x,z,R:8,radius:12,
  // Read words at display time. Chart discovery and shared coordinates keep the same mark ID across languages.
  get name(){return t('lighthouses',sea);},
  get description(){
    const flashes=Array.from(signal,flash=>t('lighthouses',flash)).join(t('lighthouses','flashJoin'));
    const light=flashes+t('lighthouses','group').replace('{period}',period);
    return t('lighthouses',towerState(tower))+light+t('lighthouses',relight?'landingMark':'offshoreMark');
  }
};});

// The one tower a captain can relight.
const keepersMark=northernLighthouseMarks[northernTowers.findIndex(tower=>tower.relight)];

export { keepersMark, northernLighthouseMarks };
