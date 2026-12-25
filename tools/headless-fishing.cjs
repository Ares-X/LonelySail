'use strict';
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const src = pathToFileURL(path.resolve(__dirname, '../src') + path.sep).href;
// Keep the real CPU particle emitter without loading the renderer and boat integrator.
const sailing = readFileSync(new URL('vessels/sailing.js', src), 'utf8');
const sprayBuffer = sailing.slice(sailing.indexOf('const SPRAY_N'), sailing.indexOf('  get firstPoint()'));
const sprayEmit = sailing.match(/^  emit\(pos, vel,[\s\S]*?^  },/m)[0];
// Load the real fishing station, release clock, chart and angling loop without a GPU
// or a saved voyage. External render/UI owners are not allowed to run in this test.
const surfaces = {
  'render/scene-resources.js': `import { fishingHand } from '../vessels/hull-geometry.js';
    import { sloopSpecification } from '../vessels/sloop-geometry.js';
    export const vessel={attach:{'fishing.hand':fishingHand(sloopSpecification,-.32,1.06,1.42)}};`,
  'world/waves.js': 'export const Waves={originX:0,originZ:0,windAng:0,height:()=>0};',
  'startup/cover-state.js': 'export const bootQuery=new URLSearchParams();',
  'core/voyage-seed.js': `import {mulberry32} from './math.js';
    export const sideRandom=mulberry32, voyageRandom=()=>{
      const probe=globalThis.__seasonProbe;
      probe.draws++;
      if (!probe.random) throw Error('test attempted a voyage draw');
      return probe.random();
    };`,
  'ui/dom.js': 'toast byId', 'render/gpu.js': 'bindTexture linear makeIndex makeMesh makeTexture setU writeTexture',
  'shaders/undersea.js': 'browInSculpt sleeperNeck sleeperSight sleeperSize sleeperStand', 'shaders/vessels.js': 'coastMaterial',
  'shaders/sky.js': 'SHOWER_INV_WIDTH', 'world/sky.js': 'Sky', 'world/shore-propagation.js': 'ShorePropagation',
  'world/landmarks.js': 'addCliffFall addQuayArmour addShoreBoulder buildDagonTablet harbourContact placeShoreRocks', 'vessels/geometry.js': 'MeshBuilder',
  'vessels/helmsman-geometry.js': 'addSeatedHelmsman', 'vessels/sail-plan.js': 'measureCanvas',
  'vessels/sailing.js': `import { voyageRandom } from '../core/voyage-seed.js';
    ${sprayBuffer}${sprayEmit}};export {Spray};`,
  'wildlife/flying-fish.js': 'Fish', 'wildlife/whales.js': 'export const Whales={burst(){}};', 'wildlife/schools.js': 'export const Schools={list:[]};',
  'journal/voyage-log.js': 'VoyageLog', 'fishing/school-ecology.js': 'FishingEcology',
  'harbour/fish-market.js': 'FishMarket', 'fishing/tackle-renderer.js': 'FishingRodMotion FishingVisual',
  'fishing/catch-journal.js': 'FishGuide FishingHUD FishingLead', 'storage/ledger.js': 'Ledger',
  'audio/soundscape.js': 'Snd', 'render/targets.js': 'RT', 'voyage/camera.js': 'Cam', 'voyage/cabin.js': 'Cabin',
  'voyage/temple-view.js': 'TempleView', 'navigation/pilotage.js': 'PassagePilot SailTrial', 'input/helm.js': 'resetInput',
  'journal/naturalist.js': 'Naturalist', 'voyage/aboard.js': 'Ledger setSail UI Anchorage FogVoyage HomeBay workedWaterNear',
  'story/events.js': 'StoryEvents', 'fishing/first-bite-lesson.js': 'FirstBiteLesson',
  'storage/keys.js': 'export const voyageSlot=\'preview\', voyageProgressPrefix=()=>\'test.\', localKeys={}, parseJSON=JSON.parse, readLocal=()=>null, writeLocal=()=>true;'
};
function loadStub(url, context, nextLoad) {
  const stub = surfaces[url.slice(src.length)];
  if (stub === undefined) return nextLoad(url, context);
  const source = /^(export|import) /.test(stub) ? stub : stub.split(' ').map(name =>
    `export function ${name}(){throw Error("unexpected headless dependency: ${name}");}`).join('\n');
  return {format:'module', shortCircuit:true, source};
}

module.exports = {src, loadStub};
