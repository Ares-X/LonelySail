import { FS_BREATH, VS_BREATH } from '../shaders/whale-breath.js';
import { program, sceneProgram } from './webgl.js';
import { program as wgslProgram } from './gpu.js';
import { WGSL } from '../shaders/wgsl/index.js';
import { FS_DAGON, FS_PLANKTON, FS_RLYEH, FS_UNDERSEA, VS_PLANKTON, VS_VEIL } from '../shaders/undersea.js';
import { FS_SPINDRIFT, VS_SPINDRIFT } from '../shaders/weather.js';
import { FS_MIST_UP, FS_PINE_SHADOW, FS_SEA_MIST } from '../shaders/composite.js';
import { VS_FS } from '../shaders/sky.js';

const PR = {
  sky: wgslProgram(WGSL.sky, 'sky'), ocean: wgslProgram(WGSL.ocean, 'ocean'), boat: wgslProgram(WGSL.boat, 'boat'),
  reflection: wgslProgram(WGSL['sky-reflection'], 'sky reflection'),
  lightning: wgslProgram(WGSL['lightning-channel'], 'lightning channel'),
  spindrift: sceneProgram(VS_SPINDRIFT, FS_SPINDRIFT, 'windblown sea spray'),
  rigging: wgslProgram(WGSL['filtered-rigging'], 'filtered rigging'),
  whaleBreath: sceneProgram(VS_BREATH, FS_BREATH, 'whale exhalation'),
  sleeper: sceneProgram(VS_VEIL, FS_RLYEH, 'sleeper in fog'),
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
  pineShadow: program(VS_FS, FS_PINE_SHADOW, 'pine mist sunlight'),
  shower: wgslProgram(WGSL['offshore-air'], 'offshore air'),
  mist: sceneProgram(VS_FS, FS_SEA_MIST, 'low sea mist'), mistUp: program(VS_FS, FS_MIST_UP, 'sea mist depth resolve'),
  bright: wgslProgram(WGSL.bright, 'bright'), down: wgslProgram(WGSL.down, 'down'), up: wgslProgram(WGSL.up, 'up'),
  // The composite reads the resolved depth as plain values and draws to the canvas.
  comp: wgslProgram(WGSL.comp, 'comp', {unfilterable:['uDepth'], present:true}),
};

export { PR };
