import { bootQuery } from '../startup/cover-state.js';
import { gl, parallelCompile } from './context.js';
import { FS_BREATH, VS_BREATH } from '../shaders/whale-breath.js';
import { program, sceneProgram, startupPrograms } from './webgl.js';
import {
  FS_LIGHTNING, FS_OFFSHORE_ATLAS, FS_SKY, FS_SKY_REFLECTION, PREC, VS_FS, VS_LIGHTNING
} from '../shaders/sky.js';
import { FS_OCEAN, VS_OCEAN } from '../shaders/ocean.js';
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
import { FS_ISL, FS_ISL_DEPTH, VS_ISL } from '../shaders/shore.js';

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
  shadow: program(VS_BOAT, PREC + 'void main(){}', 'vessel shadow'),
  islDepth: program(VS_ISL, FS_ISL_DEPTH, 'island depth'),
  isl: sceneProgram(VS_ISL, FS_ISL, 'island'), glow: sceneProgram(VS_GLOW, FS_GLOW, 'glow'),
  rain: sceneProgram(VS_RAIN, FS_RAIN, 'rain'), pts: sceneProgram(VS_PTS, FS_PTS, 'pts'), bowSheets: sceneProgram(VS_BOW_SHEET, FS_BOW_SHEET, 'bow sheets'),
  overBow: sceneProgram(VS_BOW_SPRAY, FS_BOW_SPRAY, 'foredeck spray'),
  pineShadow: program(VS_FS, FS_PINE_SHADOW, 'pine mist sunlight'),
  shower: program(VS_FS, FS_OFFSHORE_ATLAS, 'offshore air'),
  mist: sceneProgram(VS_FS, FS_SEA_MIST, 'low sea mist'), mistUp: program(VS_FS, FS_MIST_UP, 'sea mist depth resolve'),
  bright: program(VS_FS, FS_BRIGHT, 'bright'), down: program(VS_FS, FS_DOWN, 'down'), up: program(VS_FS, FS_UP, 'up'), comp: program(VS_FS, FS_COMP, 'comp'),
};

// Approaching the temple gives the driver time to link before the 80 m dive
// prompt. A direct arrival joins the startup queue so its first frame is ready.
let pendingTemplePrograms=null;
function prepareTemplePrograms(){
  if(!PR.undersea){
    const queue=startupPrograms || (pendingTemplePrograms=[]);
    PR.undersea=sceneProgram(VS_FS,FS_UNDERSEA,'water column',queue);
    PR.plankton=sceneProgram(VS_PLANKTON,FS_PLANKTON,'marine snow',queue);
  }
  if(pendingTemplePrograms){
    if(pendingTemplePrograms.some(link=>!gl.getProgramParameter(link.p,parallelCompile.COMPLETION_STATUS_KHR)))return false;
    for(const link of pendingTemplePrograms)link.finish();
    pendingTemplePrograms=null;
  }
  return true;
}
// Drivers without an asynchronous link status finish in the existing startup
// batches. Inspection mode exposes the same programs for graphics regressions.
if(!parallelCompile || bootQuery.has('test'))prepareTemplePrograms();

export { PR, prepareTemplePrograms };
