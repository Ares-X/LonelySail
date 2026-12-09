import { program as wgslProgram } from './gpu.js';
import { WGSL } from '../shaders/wgsl/index.js';

const PR = {
  sky: wgslProgram(WGSL.sky, 'sky'), ocean: wgslProgram(WGSL.ocean, 'ocean'), boat: wgslProgram(WGSL.boat, 'boat'),
  reflection: wgslProgram(WGSL['sky-reflection'], 'sky reflection'),
  lightning: wgslProgram(WGSL['lightning-channel'], 'lightning channel'),
  spindrift: wgslProgram(WGSL['windblown-sea-spray'], 'windblown sea spray'),
  breakerLips: wgslProgram(WGSL['breaking-wave-lips'], 'breaking wave lips'),
  breakerSpray: wgslProgram(WGSL['released-crest-droplets'], 'released crest droplets'),
  rigging: wgslProgram(WGSL['filtered-rigging'], 'filtered rigging'),
  whaleBreath: wgslProgram(WGSL['whale-exhalation'], 'whale exhalation'),
  sleeper: wgslProgram(WGSL['sleeper-in-fog'], 'sleeper in fog'),
  retina: wgslProgram(WGSL['retinal-adaptation'], 'retinal adaptation'),
  deepOne: wgslProgram(WGSL['reef-apparition'], 'reef apparition'),
  undersea: wgslProgram(WGSL['water-column'], 'water column'),
  plankton: wgslProgram(WGSL['marine-snow'], 'marine snow'),
  driftIce: wgslProgram(WGSL['drifting-sea-ice'], 'drifting sea ice'),
  tackle: wgslProgram(WGSL['fishing-tackle'], 'fishing tackle'),
  flyingFish: wgslProgram(WGSL['flying-fish'], 'flying fish'),
  flyingRings: wgslProgram(WGSL['flying-fish-surface-rings'], 'flying fish surface rings'),
  jellies: wgslProgram(WGSL['lantern-jellyfish'], 'lantern jellyfish'),
  nightSwimmers: wgslProgram(WGSL['night-swimmers'], 'night swimmers'),
  reefSkin: wgslProgram(WGSL['reef-swimmers'], 'reef swimmers'),
  reefWake: wgslProgram(WGSL['reef-swimmer-wakes'], 'reef swimmer wakes'),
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
