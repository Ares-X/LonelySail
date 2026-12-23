import { storyRecord } from '../story/facts.js';
import { Globe, HARBOURS } from '../world/geography.js';
import { keepersTowers } from '../world/keepers-tower.js';
import { lighthouseMark } from '../navigation/northern-lighthouse-marks.js';
import { t } from '../i18n/language.js';

const seen=tower=>tower.relight.replace(/_light$/,'_seen');

// The first quay the captain returns to after relighting a tower has already seen it. Returns that tower.
export function hearOfTheTower(story,port) {
  const news=keepersTowers.find(({tower})=>story.facts[tower.relight] && !story.claims[seen(tower)])?.tower;
  if (news) storyRecord.hear(story,seen(news),'port:'+port);
  return news;
}
export const towerNews=tower=>t('towers',tower.sea+'-seen');

// What the inn says: the nearest tower still dark, with a mark for the chart. Once all burn, the talk is only talk.
export function innTalk(portId) {
  const port=HARBOURS.find(({id})=>id===portId), away=({tower})=>Math.hypot(Globe.dx(tower.x-port.x),tower.z-port.z);
  const dark=keepersTowers.filter(keeper=>!keeper.lit).sort((a,b)=>away(a)-away(b))[0]?.tower;
  return dark ? {words:t('towers',dark.sea+'-talk'),mark:lighthouseMark(dark)} : {words:t('towers','allLit')};
}
