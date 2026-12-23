import { Globe } from '../world/geography.js';
import { parseJSON, readLocal, voyageProgressPrefix, writeLocal } from '../storage/keys.js';

// Depths this sailor has felt with the deep line, inked on the chart where they lie.
const key=voyageProgressPrefix()+'deep-soundings', LIMIT=80, SPACING=70;
const valid=m=>[m?.x,m?.z,m?.depth].every(Number.isFinite) && m.depth>0;
const DeepSoundings={
  get marks() { return this.list ??= [].concat(parseJSON(readLocal(key)) ?? []).filter(valid).slice(0,LIMIT); },
  add({x,z},{depth,kind}) {
    const kept=this.marks.filter(m=>Math.hypot(Globe.dx(m.x-x),m.z-z)>SPACING);
    this.list=[{x:Math.round(x),z:Math.round(z),depth:Math.round(depth),kind},...kept].slice(0,LIMIT);
    writeLocal(key,JSON.stringify(this.list));
  }
};

export { DeepSoundings };
