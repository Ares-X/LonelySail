import { FS_BREATH, VS_BREATH } from '../shaders/whale-breath.js';
import { program, sceneProgram } from './webgl.js';
import {
  FS_LIGHTNING, FS_OFFSHORE_ATLAS, FS_SKY, FS_SKY_REFLECTION, PREC, VS_FS, VS_LIGHTNING
} from '../shaders/sky.js';
import { FS_OCEAN, FS_OCEAN_RESOLVE, VS_OCEAN } from '../shaders/ocean.js';
import { FS_DAGON, FS_PLANKTON, FS_RLYEH, FS_UNDERSEA, VS_PLANKTON, VS_VEIL } from '../shaders/undersea.js';
import { FS_BOAT, FS_RIGGING, VS_BOAT, VS_RIGGING } from '../shaders/vessels.js';
import {
  FS_BOW_SHEET, FS_BOW_SPRAY, FS_PTS, FS_RAIN, FS_SPINDRIFT, VS_BOW_SHEET, VS_BOW_SPRAY, VS_PTS,
  VS_RAIN, VS_SPINDRIFT
} from '../shaders/weather.js';
import {
  FS_BRIGHT, FS_COMP, FS_DOWN, FS_GLOW, FS_MIST_UP, FS_PINE_SHADOW, FS_RETINA, FS_SEA_MIST, FS_UP,
  VS_GLOW
} from '../shaders/composite.js';
import { FS_ISL, FS_ISL_DEPTH, FS_ISL_RESOLVE, VS_ISL } from '../shaders/shore.js';

const PR = {
  sky: sceneProgram(VS_FS, FS_SKY, 'sky'), ocean: sceneProgram(VS_OCEAN, FS_OCEAN, 'ocean'), boat: sceneProgram(VS_BOAT, FS_BOAT, 'boat'),
  reflection: sceneProgram(VS_FS, FS_SKY_REFLECTION, 'sky reflection'),
  lightning: sceneProgram(VS_LIGHTNING, FS_LIGHTNING, 'lightning channel'),
  spindrift: sceneProgram(VS_SPINDRIFT, FS_SPINDRIFT, 'windblown sea spray'),
  rigging: sceneProgram(VS_RIGGING, FS_RIGGING, 'filtered rigging'),
  whaleBreath: sceneProgram(VS_BREATH, FS_BREATH, 'whale exhalation'),
  sleeper: sceneProgram(VS_VEIL, FS_RLYEH, 'sleeper in fog'),
  retina: program(VS_FS, FS_RETINA, 'retinal adaptation'),
  deepOne: sceneProgram(VS_VEIL, FS_DAGON, 'reef apparition'),
  undersea: sceneProgram(VS_FS, FS_UNDERSEA, 'water column'),
  plankton: sceneProgram(VS_PLANKTON, FS_PLANKTON, 'marine snow'),
  shadow: program(VS_BOAT, PREC + 'void main(){}', 'vessel shadow'),
  islDepth: program(VS_ISL, FS_ISL_DEPTH, 'island depth'),
  islResolve: program(VS_ISL, FS_ISL_RESOLVE, 'island resolve'),
  oceanResolve: program(VS_OCEAN, FS_OCEAN_RESOLVE, 'ocean resolve'),
  isl: sceneProgram(VS_ISL, FS_ISL, 'island'), glow: sceneProgram(VS_GLOW, FS_GLOW, 'glow'),
  rain: sceneProgram(VS_RAIN, FS_RAIN, 'rain'), pts: sceneProgram(VS_PTS, FS_PTS, 'pts'), bowSheets: sceneProgram(VS_BOW_SHEET, FS_BOW_SHEET, 'bow sheets'),
  overBow: sceneProgram(VS_BOW_SPRAY, FS_BOW_SPRAY, 'foredeck spray'),
  pineShadow: program(VS_FS, FS_PINE_SHADOW, 'pine mist sunlight'),
  shower: program(VS_FS, FS_OFFSHORE_ATLAS, 'offshore air'),
  mist: sceneProgram(VS_FS, FS_SEA_MIST, 'low sea mist'), mistUp: program(VS_FS, FS_MIST_UP, 'sea mist depth resolve'),
  bright: program(VS_FS, FS_BRIGHT, 'bright'), down: program(VS_FS, FS_DOWN, 'down'), up: program(VS_FS, FS_UP, 'up'), comp: program(VS_FS, FS_COMP, 'comp'),
};

export { PR };
