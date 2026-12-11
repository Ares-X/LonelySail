/* global STORY_CONTENT */
import { chartLeg, harbourNear } from '../world/geography.js';
import { StoryEvents } from './events.js';

// Story places are written in content (content/story/world.json, compiled into the build):
// a circle on the world chart with an id and a name. The boat arrives when it comes inside
// and leaves when it is a little further out than that, so a boat on the rim does not flicker.
// Harbours keep their own berth and report moor. Where the boat starts the voyage counts as
// already reached: a reload never arrives anywhere.
export const storyPlaces=STORY_CONTENT.places;
const leaveMargin=1.15;
const watchers=[];

export const StoryPlaces={
  inside:null, port:undefined,
  // Where the boat is now: the story places it is inside and the harbour it lies in.
  here() { return new Set([...this.inside || [], ...this.port ? [this.port] : []]); },
  watch(watcher) { watchers.push(watcher); },
  update(x,z) {
    const first=this.inside===null, inside=new Set();
    for (const place of storyPlaces) {
      const range=chartLeg(x,z,place.x,place.z).range;
      if (range<=place.radius || (!first && this.inside.has(place.id) && range<=place.radius*leaveMargin)) inside.add(place.id);
    }
    if (!first) {
      for (const id of this.inside) if (!inside.has(id)) StoryEvents.emit('leave',id);
      for (const id of inside) if (!this.inside.has(id)) StoryEvents.emit('arrive',id);
    }
    const port=harbourNear(x,z)?.id ?? null, moved=first || port!==this.port ||
      inside.size!==this.inside.size || [...inside].some(id=>!this.inside.has(id));
    this.inside=inside;
    if (this.port!==undefined && port && port!==this.port) StoryEvents.emit('moor',port);
    this.port=port;
    if (moved) for (const watcher of watchers) watcher();
  }
};
