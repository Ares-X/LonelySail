import { bootQuery as QS } from '../startup/cover-state.js';
import { capeCourse, glassLagoon, sceneCatalog } from '../world/vantage-scenes.js';

// Gated here, not in rain-lighthouse.js: the website observer bundles this file and must not reach gameplay.
const rainLighthouseTrial=QS.get('practice')==='prologue' && QS.get('scene')==='rain-lighthouse';
// Never expose the trial as a formal scene; reuse the existing practice storage prefix.
const rainLighthouse={...capeCourse, id:'rain-lighthouse', title:'雨中的灯塔 · 序章试航',
  weather:'大雨',hour:21,area:.58,speed:1.9,orbit:0,distance:14};
const voyages = rainLighthouseTrial ? [...sceneCatalog,rainLighthouse] : sceneCatalog;
const voyage = voyages.find(v => v.id === QS.get('scene'));
const fromRlyeh = !voyage && QS.get('encounter') === 'rlyeh';
function isVoyagePreview() { return QS.has('practice'); }

export { QS, fromRlyeh, glassLagoon, isVoyagePreview, rainLighthouse, rainLighthouseTrial, voyage, voyages };
