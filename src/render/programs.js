import { graphics } from './context.js';
import { variant, program as wgslProgram } from './gpu.js';
import { WGSL } from '../shaders/wgsl/index.js';

// A bundle may leave programs out (the website observer ships only the ones its shots draw, tools/game-runtime.cjs). Each
// left out stands in as an object that says so when anything but startup, which skips it, tries to use it.
const absent = name => new Proxy({}, {get(_, key) {
  if (key === 'absent') return true;
  throw Error(`The shader program "${name}" is not in this bundle (read ${String(key)})`);
}});
const make = (id, name, options) => WGSL[id] ? wgslProgram(WGSL[id], name, options) : absent(name);
// Trees dissolve into their distant cards, which the vessels' fragment stage does for these programs alone.
const inWoods = (P, nearTrees = 0) => P.absent ? P : variant(P, P.name, {constants:{inWoods:1, nearTrees}});

const PR = {
  sky: make('sky', 'sky'), skyUpsample: make('sky-upsample', 'sky upsample'), sunBeams: make('sun-beams', 'sun beams'), ocean: make('ocean', 'ocean', {unfilterable:['uHullWave']}), boat: make('boat', 'boat'),
  reflection: make('sky-reflection', 'sky reflection'),
  lightning: make('lightning-channel', 'lightning channel'),
  spindrift: make('windblown-sea-spray', 'windblown sea spray'),
  shoreBreaker: make('shore-breaker', 'shore breaker'),
  rigging: make('filtered-rigging', 'filtered rigging'),
  ridge: make('ridge', 'ridge'),
  waterspout: make('waterspout', 'waterspout'),
  whale: make('humpback', 'humpback'),
  dolphin: make('common-dolphin', 'common dolphin'),
  whaleSplash: make('whale-splash', 'whale splash'),
  whaleBreath: make('whale-exhalation', 'whale exhalation'),
  sleeperBody: make('sleeper-body', 'sleeper body'), sleeper: make('sleeper-in-fog', 'sleeper in fog', {unfilterable:['uBody']}),
  retina: make('retinal-adaptation', 'retinal adaptation'),
  deepOne: make('reef-apparition', 'reef apparition'),
  undersea: make('water-column', 'water column'),
  plankton: make('marine-snow', 'marine snow'),
  driftIce: make('drifting-sea-ice', 'drifting sea ice'),
  tackle: make('fishing-tackle', 'fishing tackle', {unfilterable:['uHullWave']}),
  flyingFish: make('flying-fish', 'flying fish'),
  flyingRings: make('flying-fish-surface-rings', 'flying fish surface rings'),
  jellies: make('lantern-jellyfish', 'lantern jellyfish'),
  nightSwimmers: make('night-swimmers', 'night swimmers'),
  reefSkin: make('reef-swimmers', 'reef swimmers'),
  reefWake: make('reef-swimmer-wakes', 'reef swimmer wakes'),
  shadow: make('vessel-shadow', 'vessel shadow'),
  islDepth: make('island-depth', 'island depth'),
  islResolve: make('island-resolve', 'island resolve'),
  oceanResolve: make('ocean-resolve', 'ocean resolve', {unfilterable:['uHullWave']}),
  isl: make('island', 'island'), glow: make('glow', 'glow'),
  rain: make('rain', 'rain'), pts: make('pts', 'pts'), railOverflow: make('rail-overflow', 'rail overflow'),
  pineShadow: make('pine-mist-sunlight', 'pine mist sunlight'),
  shower: make('offshore-air', 'offshore air'),
  // The mist and the fire read the resolved depth as plain values.
  mist: make('low-sea-mist', 'low sea mist', {unfilterable:['uDepth']}),
  shoreContact: make('shore-contact','shore contacts',{unfilterable:['uDepth']}),
  mistUp: make('sea-mist-depth-resolve', 'sea mist depth resolve', {unfilterable:['uDepth']}),
  lanternFog: make('lantern-fog', 'lantern fog', {unfilterable:['uDepth']}),
  campFlame: make('camp-flame-and-smoke', 'camp flame and smoke', {unfilterable:['uDepth']}),
  campFire: make('camp-fire-composite', 'camp fire composite', {unfilterable:['uDepth']}),
  bright: make('bright', 'bright'), down: make('down', 'down'), up: make('up', 'up'),
  // The composite reads the resolved depth as plain values and draws to the canvas.
  comp: make('comp', 'comp', {unfilterable:['uDepth'], present:true}),
  // The harbour's berths and lighthouses drew with three's own copy of the vessel shader and its depth stage (three-2, three-3,
  // identical to boat and vessel shadow but for two #define lines). A program of their own keeps their uniforms apart.
  harbour: make('boat', 'harbour'),
  worksShadow: make('vessel-shadow', 'works shadow'),
  // three's physical material, as the props use it: vertex colours, vertex colours and uv, and the mapped stone (src/render/props.js).
  portGlow: make('port-glow', 'port glow'),
  portPaint: make('port-paint', 'port paint', {unfilterable:['uDepth'], present:true}),
  shoreRain: make('port-rain', 'port rain'),
  shoreMist: make('port-mist', 'port mist', {unfilterable:['uDepth']}),
  portShadow: make('port-shadow','port vegetation shadow'),
  shore: make('port-town', 'port town'),
  propColour: make('three', 'prop colour'),
  woodland: inWoods(make('woodland','wind in trees')),
  nearTree: inWoods(make('near-tree','near trees'), 1),
  nearTreeShadow: make('near-tree-shadow','near tree shadow'),
  woodShadow: make('woodland-shadow','canopy shadow'),
  pineEdge: make('pine-edge', 'camp forest edge'),
  propColourUv: make('three-4', 'prop colour uv'),
  propMapped: make('three-5', 'prop mapped'),
  // The harbour cargo's materials by the maps they carry (m base colour, a occlusion, n normal, r roughness, x metalness, c vertex colours,
  // t alpha test), its contact shadow and the depth stage that casts it into the works' shadow; the sea turtle, skinned (src/render/props.js).
  cargoMt: make('three-cargo-mt', 'cargo mt'),
  cargoMa: make('three-cargo-ma', 'cargo ma'),
  cargoMnrx: make('three-cargo-mnrx', 'cargo mnrx'),
  cargoManc: make('three-cargo-manc', 'cargo manc'),
  cargoManrx: make('three-cargo-manrx', 'cargo manrx'),
  cargoManrxc: make('three-cargo-manrxc', 'cargo manrxc'),
  cargoContact: make('three-cargo-contact', 'cargo contact'),
  cargoDepth: make('three-cargo-depth', 'cargo depth'),
  turtle: make('three-turtle', 'turtle', {unfilterable:['boneTexture']}),
};

// The sea near the reef temple, with its trench: the same shader and uniforms, compiled after the first frame (#611).
PR.oceanTemple = PR.ocean.absent ? PR.ocean : variant(PR.ocean, 'ocean temple', {constants:{withTrench:1}});
// WebGPU shades the sea with an entry that never discards, so fragments behind the land are rejected before the material;
// the resolve cuts the hull. The depth-only entry goes beneath a smaller sea image (frame.js). The WebGL2 translation has
// main alone, which also cuts the hull when the sea is drawn straight into an 8-bit scene.
if (graphics.api === 'webgpu') {
  PR.ocean.fragmentEntry = PR.oceanTemple.fragmentEntry = 'waterColor';
  PR.oceanDepth = variant(PR.ocean, 'ocean depth', {fragmentEntry:'waterDepth'});
  // The breakers' solid water goes down as depth first, so what it hides is not lit.
  PR.shoreBreakerDepth = variant(PR.shoreBreaker, 'shore breaker depth', {fragmentEntry:'solidWater'});
}

export { PR };
