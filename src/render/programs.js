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
if(!parallelCompile || QS.has('test'))prepareTemplePrograms();
