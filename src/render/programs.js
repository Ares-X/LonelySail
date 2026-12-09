import { FS_BREATH, VS_BREATH } from '../shaders/whale-breath.js';
import { program, sceneProgram } from './webgl.js';
import { program as wgslProgram } from './gpu.js';
import { WGSL } from '../shaders/wgsl/index.js';
import {
  FS_LIGHTNING, FS_OFFSHORE_ATLAS, VS_FS, VS_LIGHTNING
} from '../shaders/sky.js';
import { FS_DAGON, FS_PLANKTON, FS_RLYEH, FS_UNDERSEA, VS_PLANKTON, VS_VEIL } from '../shaders/undersea.js';
import {
  FS_BOW_SHEET, FS_BOW_SPRAY, FS_RAIN, FS_SPINDRIFT, VS_BOW_SHEET, VS_BOW_SPRAY, VS_RAIN, VS_SPINDRIFT
} from '../shaders/weather.js';
import {
  FS_GLOW, FS_MIST_UP, FS_PINE_SHADOW, FS_RETINA, FS_SEA_MIST, VS_GLOW
} from '../shaders/composite.js';

const PR = {
  sky: wgslProgram(WGSL.sky, 'sky'), ocean: wgslProgram(WGSL.ocean, 'ocean'), boat: wgslProgram(WGSL.boat, 'boat'),
  reflection: wgslProgram(WGSL['sky-reflection'], 'sky reflection'),
  lightning: sceneProgram(VS_LIGHTNING, FS_LIGHTNING, 'lightning channel'),
  spindrift: sceneProgram(VS_SPINDRIFT, FS_SPINDRIFT, 'windblown sea spray'),
  rigging: wgslProgram(WGSL['filtered-rigging'], 'filtered rigging'),
  whaleBreath: sceneProgram(VS_BREATH, FS_BREATH, 'whale exhalation'),
  sleeper: sceneProgram(VS_VEIL, FS_RLYEH, 'sleeper in fog'),
  retina: program(VS_FS, FS_RETINA, 'retinal adaptation'),
  deepOne: sceneProgram(VS_VEIL, FS_DAGON, 'reef apparition'),
  undersea: sceneProgram(VS_FS, FS_UNDERSEA, 'water column'),
  plankton: sceneProgram(VS_PLANKTON, FS_PLANKTON, 'marine snow'),
  shadow: wgslProgram(WGSL['vessel-shadow'], 'vessel shadow'),
  islDepth: wgslProgram(WGSL['island-depth'], 'island depth'),
  islResolve: wgslProgram(WGSL['island-resolve'], 'island resolve'),
  oceanResolve: wgslProgram(WGSL['ocean-resolve'], 'ocean resolve'),
  isl: wgslProgram(WGSL.island, 'island'), glow: sceneProgram(VS_GLOW, FS_GLOW, 'glow'),
  rain: sceneProgram(VS_RAIN, FS_RAIN, 'rain'), pts: wgslProgram(WGSL.pts, 'pts'), bowSheets: sceneProgram(VS_BOW_SHEET, FS_BOW_SHEET, 'bow sheets'),
  overBow: sceneProgram(VS_BOW_SPRAY, FS_BOW_SPRAY, 'foredeck spray'),
  pineShadow: program(VS_FS, FS_PINE_SHADOW, 'pine mist sunlight'),
  shower: program(VS_FS, FS_OFFSHORE_ATLAS, 'offshore air'),
  mist: sceneProgram(VS_FS, FS_SEA_MIST, 'low sea mist'), mistUp: program(VS_FS, FS_MIST_UP, 'sea mist depth resolve'),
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
