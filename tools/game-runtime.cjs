'use strict';

const fs = require('node:fs');
const path = require('node:path');
const bundleGame = require('./bundle-game.cjs');
const {passages} = require('./website-passages.cjs');

const source = path.resolve(__dirname, '../src');
const read = file => fs.readFileSync(path.join(source, file), 'utf8');
const mediaReference = /(?<=["'(])assets\/(?:[\w-]+\/)+[\w-]+\.[a-z0-9]+(?=["')])/g;

// Files that no first frame draws or sounds: the chart lettering, journal and office art,
// and the models for the camp, the turtle, the cabin and the wreck. The shell
// keeps them out of its startup gate and streams them once the voyage's own
// files are in the document; each consumer awaits its copy, or keeps its
// fallback, when one is still late. Anything unlisted stays a startup resource.
const onDemandPrefixes = [
  'assets/ui/favicon', 'assets/ui/chart-', 'assets/ui/logbook-paper', 'assets/ui/nature-site', 'assets/ui/port-office',
  'assets/ui/cargo-plates', 'assets/ui/mail-boat', 'assets/camp/', 'assets/wildlife/', 'assets/vessels/cabin-',
  'assets/archaeology/'
];
function isOnDemand(url) {
  return /^assets\/fonts\/sail-chart(?:\.[a-f0-9]{16})?\.woff2$/.test(url) ||
    onDemandPrefixes.some(prefix => url.startsWith(prefix));
}

function pageTemplate() {
  return read('page.html').replace(/<!-- include (views\/[\w-]+\.html) -->/g,
    (_, file) => read(file).trimEnd());
}

// Keep a single mapping of stable model IDs to hashed URLs or embedded data on each page.
function runtimeAssets(program, assetURL) {
  const modelFiles = {};
  const runtime = program.replace(mediaReference, file => {
    if (!file.endsWith('.glb')) return assetURL(file);
    modelFiles[file] = assetURL(file);
    return file;
  });
  return {runtime, modelFiles};
}

// The shader programs the observer's five shots draw, from a sweep of every shot's hours and weather (tools/observer-smoke.cjs
// --report prints what a run drew), plus the few that a shot can bring about by chance: the lightning, a rain shower, the
// pine mist and flying fish. Anything else the frame code names is left out of the bundle and stands in as a program that
// says so when it is drawn (src/render/programs.js).
// The observer sees the port from the sea. Only ShoreVisit sets Cam.shoreTime
// to enable the on-foot paint, glow, rain, mist, local shadows and contact passes.
const observerPrograms = ['woodland', 'woodland-shadow', 'three-cargo-depth', 'port-town', 'boat', 'rail-overflow', 'breaking-wave-lips', 'shore-breaker', 'bright', 'comp', 'down', 'drifting-sea-ice', 'filtered-rigging',
  'flying-fish', 'flying-fish-surface-rings', 'glow', 'island', 'island-depth', 'island-resolve', 'lantern-fog', 'lightning-channel',
  'low-sea-mist', 'ocean', 'ocean-resolve', 'ocean-spectral-detail', 'offshore-air', 'pine-mist-sunlight', 'pts', 'rain',
  'released-crest-droplets', 'water-fft', 'hull-imprint', 'hull-evolve', 'hull-spectrum', 'hull-surface', 'hull-climb', 'hull-raise', 'hull-froth', 'spray-evolve', 'spray-landing', 'spray-blobs', 'spray-surface', 'bubble-raft', 'ripple-bake', 'sun-net', 'sea-mist-depth-resolve', 'sea-surface-film', 'sky', 'sky-reflection', 'sky-upsample', 'sun-beams', 'up', 'vessel-shadow', 'windblown-sea-spray'];

function bundleObserver() {
  const shots = Object.fromEntries(passages.map(({id,shot}) => [id,shot]));
  const {capeCourse,glassLagoon,sceneCatalog,sceneOrigin}=require('../src/world/vantage-scenes.js');
  const activeRoutes=new Set(Object.values(shots).map(shot=>shot.route));
  // The observer has no chart or journal, so a place's description would only repeat text it never shows.
  const unlabelled=(key,value)=>key==='description'?undefined:value;
  const visibleScenes=JSON.parse(JSON.stringify(sceneCatalog.filter(scene=>activeRoutes.has(scene.id))
    .map(scene=>({...scene,station:sceneOrigin({...scene,dx:0,dz:0})})),unlabelled));
  if (visibleScenes.length!==activeRoutes.size) throw Error('An observer passage names an unknown scene');
  const observerScenes={capeCourse,glassLagoon,sceneCatalog:visibleScenes};
  return bundleGame(path.dirname(source), {programs:observerPrograms, observerScenes, entry:{
    sourcefile:'observer-entry.js',
    contents:"import {startSpectator} from './src/startup/spectator.js';\nstartSpectator("+JSON.stringify(shots)+");"
  }});
}

function observerPage(bundle, asset, mediaURL) {
  const {runtime, modelFiles} = runtimeAssets(bundle.code,mediaURL);
  const url = asset('assets/website/observer.js',runtime);
  // The renderer needs its canvas and the coastline layers, nothing else.
  const coast = pageTemplate().match(/<div id="coast-materials"[\s\S]*?<\/div>/)[0]
    .replace(/data-coast-src="([^"]+)"/g,(_,file) => 'src="'+mediaURL(file)+'"');
  const startup=require('../src/i18n/startup.zh.js').default, notices=Object.fromEntries(
    Object.keys(startup).filter(key=>key.startsWith('observer') ||
      ['renderDrawFault','renderStartupFault','renderTargetFault'].includes(key)).map(key=>[key,startup[key]]));
  return '<!doctype html>\n<html lang="zh-CN" data-observer data-boot="loading"><head>\n'+
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta name="robots" content="noindex"><title>孤帆 · LonelySail</title>\n'+
    '<style>html,body,#c{margin:0;width:100%;height:100%;overflow:hidden;background:#112027}'+
    '#c{display:block;pointer-events:none}</style>\n'+
    "<script data-render-notices='"+JSON.stringify(notices).replace(/[&']/g,c=>c==='&'?'&amp;':'&#39;')+"'>\n"+read('startup/spectator-cover.js')+'</script></head>\n<body inert><canvas id="c" tabindex="-1" aria-label="航行海景"></canvas>\n'+coast+'\n'+
    '<script id="observer-runtime" type="application/json" data-models=\''+JSON.stringify(modelFiles)+'\' data-src="'+url+'"></script>\n</body></html>\n';
}

module.exports = {bundleObserver, observerPrograms, isOnDemand, mediaReference, observerPage, onDemandPrefixes, pageTemplate, runtimeAssets};
