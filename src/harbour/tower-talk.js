import { storyRecord } from '../story/facts.js';
import { keepersTower } from '../world/keepers-tower.js';

// The first quay the captain returns to after relighting the Turnsail Basin tower has already seen it.
export function hearOfTheTower(story,port) {
  if (!story.facts[keepersTower.tower.relight] || story.claims.rose_swell_seen) return false;
  storyRecord.hear(story,'rose_swell_seen','port:'+port);
  return true;
}
