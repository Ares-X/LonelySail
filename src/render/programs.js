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
  // The harbour's berths and lighthouses drew with three's own copy of the vessel shader and its depth stage (three-2, three-3,
  // identical to boat and vessel shadow but for two #define lines). A program of their own keeps their uniforms apart.
  harbour: wgslProgram(WGSL.boat, 'harbour'),
  worksShadow: wgslProgram(WGSL['vessel-shadow'], 'works shadow'),
  // three's physical material, as the props use it: vertex colours, vertex colours and uv, and the mapped stone (src/render/props.js).
  propColour: wgslProgram(WGSL.three, 'prop colour'),
  propColourUv: wgslProgram(WGSL['three-4'], 'prop colour uv'),
  propMapped: wgslProgram(WGSL['three-5'], 'prop mapped'),
  // The harbour cargo's materials by the maps they carry (m base colour, a occlusion, n normal, r roughness, x metalness, c vertex colours,
  // t alpha test), its contact shadow and the depth stage that casts it into the works' shadow; the sea turtle, skinned (src/render/props.js).
  cargoMt: wgslProgram(WGSL['three-cargo-mt'], 'cargo mt'),
  cargoMa: wgslProgram(WGSL['three-cargo-ma'], 'cargo ma'),
  cargoMnrx: wgslProgram(WGSL['three-cargo-mnrx'], 'cargo mnrx'),
  cargoManc: wgslProgram(WGSL['three-cargo-manc'], 'cargo manc'),
  cargoManrx: wgslProgram(WGSL['three-cargo-manrx'], 'cargo manrx'),
  cargoManrxc: wgslProgram(WGSL['three-cargo-manrxc'], 'cargo manrxc'),
  cargoContact: wgslProgram(WGSL['three-cargo-contact'], 'cargo contact'),
  cargoDepth: wgslProgram(WGSL['three-cargo-depth'], 'cargo depth'),
  turtle: wgslProgram(WGSL['three-turtle'], 'turtle', {unfilterable:['boneTexture']}),
};

export { PR };
