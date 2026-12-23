import { t } from '../i18n/language.js';
import { northernTowers, towerState } from '../world/northern-lighthouse-sites.js';

const northernLighthouseMarks=northernTowers.map(tower=>{
  const {sea,water:[x,z],signal,period,relight,berth}=tower;
  return {
  id:sea+'-lighthouse',kind:'sounding',symbol:'lighthouse',x,z,R:8,radius:12,
  // Read words at display time. Chart discovery and shared coordinates keep the same mark ID across languages.
  get name(){return t('lighthouses',sea);},
  get description(){
    const flashes=Array.from(signal,flash=>t('lighthouses',flash)).join(t('lighthouses','flashJoin'));
    const light=flashes+t('lighthouses','group').replace('{period}',period);
    return t('lighthouses',towerState(tower))+light+t('lighthouses',berth?'berth-'+sea:relight?'landingMark':'offshoreMark');
  }
};});

const lighthouseMark=tower=>northernLighthouseMarks[northernTowers.indexOf(tower)];

// Where the boat lies for a landing. The chart mark itself, unless the water there is too deep or too open.
function lighthouseBerth(tower) {
  const mark=lighthouseMark(tower);
  if (!tower.berth) return mark;
  const [x,z]=tower.berth;
  return {id:tower.sea+'-berth',kind:'sounding',symbol:'lighthouse',x,z,R:8,radius:12,get name(){return mark.name;},get description(){return mark.description;}};
}

export { lighthouseBerth, lighthouseMark, northernLighthouseMarks };
