import { FS_BREATH, VS_BREATH } from '../shaders/whale-breath.js';
import { sceneProgram } from './webgl.js';
import { program as wgslProgram } from './gpu.js';
import { WGSL } from '../shaders/wgsl/index.js';
import { FS_DAGON, FS_PLANKTON, FS_UNDERSEA, VS_PLANKTON, VS_VEIL } from '../shaders/undersea.js';
import { VS_FS } from '../shaders/sky.js';

const PR = {
  sky: wgslProgram(WGSL.sky, 'sky'), ocean: wgslProgram(WGSL.ocean, 'ocean'), boat: wgslProgram(WGSL.boat, 'boat'),
  reflection: wgslProgram(WGSL['sky-reflection'], 'sky reflection'),
  lightning: wgslProgram(WGSL['lightning-channel'], 'lightning channel'),
  spindrift: wgslProgram(WGSL['windblown-sea-spray'], 'windblown sea spray'),
  breakerLips: wgslProgram(WGSL['breaking-wave-lips'], 'breaking wave lips'),
  breakerSpray: wgslProgram(WGSL['released-crest-droplets'], 'released crest droplets'),
  rigging: wgslProgram(WGSL['filtered-rigging'], 'filtered rigging'),
  whaleBreath: sceneProgram(VS_BREATH, FS_BREATH, 'whale exhalation'),
  sleeper: wgslProgram(WGSL['sleeper-in-fog'], 'sleeper in fog'),
  retina: wgslProgram(WGSL['retinal-adaptation'], 'retinal adaptation'),
  deepOne: sceneProgram(VS_VEIL, FS_DAGON, 'reef apparition'),
  undersea: sceneProgram(VS_FS, FS_UNDERSEA, 'water column'),
  plankton: sceneProgram(VS_PLANKTON, FS_PLANKTON, 'marine snow'),
  shadow: wgslProgram(WGSL['vessel-shadow'], 'vessel shadow'),
  islDepth: wgslProgram(WGSL['island-depth'], 'island depth'),
  islResolve: wgslProgram(WGSL['island-resolve'], 'island resolve'),
  oceanResolve: wgslProgram(WGSL['ocean-resolve'], 'ocean resolve'),
  isl: wgslProgram(WGSL.island, 'island'), glow: wgslProgram(WGSL.glow, 'glow'),
  rain: wgslProgram(WGSL.rain, 'rain'), pts: wgslProgram(WGSL.pts, 'pts'), bowSheets: wgslProgram(WGSL['bow-sheets'], 'bow sheets'),
  overBow: wgslProgram(WGSL['foredeck-spray'], 'foredeck spray'),
  pineShadow: wgslProgram(WGSL['pine-mist-sunlight'], 'pine mist sunlight'),
  shower: wgslProgram(WGSL['offshore-air'], 'offshore air'),
  // The mist and the fire read the resolved depth as plain values.
  mist: wgslProgram(WGSL['low-sea-mist'], 'low sea mist', {unfilterable:['uDepth']}),
  mistUp: wgslProgram(WGSL['sea-mist-depth-resolve'], 'sea mist depth resolve', {unfilterable:['uDepth']}),
  campFlame: wgslProgram(WGSL['camp-flame-and-smoke'], 'camp flame and smoke', {unfilterable:['uDepth']}),
  campFire: wgslProgram(WGSL['camp-fire-composite'], 'camp fire composite', {unfilterable:['uDepth']}),
  bright: wgslProgram(WGSL.bright, 'bright'), down: wgslProgram(WGSL.down, 'down'), up: wgslProgram(WGSL.up, 'up'),
  // The composite reads the resolved depth as plain values and draws to the canvas.
  comp: wgslProgram(WGSL.comp, 'comp', {unfilterable:['uDepth'], present:true}),
};

export { PR };
