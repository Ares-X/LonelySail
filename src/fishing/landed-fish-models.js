import { MeshBuilder } from '../vessels/geometry.js';
import { vesselMesh } from '../vessels/vessel-mesh.js';
import { RT, RenderResolution, renderProfiles } from '../render/targets.js';
import { retainFishMouth } from './fish-mesh-surface.js';
import { buildLandedCoastalSilver, landedSilverProfiles } from './sand-whiting-visual.js';
import { buildLandedSparid, landedSparidProfiles } from './landed-sparid-visual.js';
import { buildLandedRibbon, landedRibbonProfiles } from './landed-ribbon-visual.js';
import { buildLandedFlatfish, landedFlatfishProfiles } from './landed-flatfish-visual.js';
import { buildLandedTuna, landedTunaProfiles } from './landed-tuna-visual.js';
import { buildLandedTrigger,landedTriggerProfiles } from './landed-trigger-visual.js';
import { buildLandedRockfish, landedGrouperProfiles, landedGruntProfiles, landedRockfishProfiles, landedSnapperProfiles } from './landed-rockfish-visual.js';
import { buildLandedGurnard, landedGurnardProfiles } from './landed-gurnard-visual.js';

// Match actual species IDs, not their gameplay template. Adding a member of a
// supported shape family is a data entry, not another branch in the renderer.
const landed=new Map();
for(const [profiles,build] of [
  [landedSilverProfiles,(id,near)=>{
    const source=buildLandedCoastalSilver(new MeshBuilder(),id,near);
    const {p,n,c,m,indices}=source;
    const mesh=indices ? vesselMesh([p,n,c,m].map((values,loc)=>({
      loc,size:loc===3?1:3,data:Float32Array.from(values)
    })),indices) : source.build();
    if(source.mouthVertices)mesh.mouth=retainFishMouth(p,source.mouthVertices);
    return mesh;
  }],
  [landedSparidProfiles,buildLandedSparid],
  [landedRibbonProfiles,buildLandedRibbon],
  [landedFlatfishProfiles,buildLandedFlatfish],
  [landedTunaProfiles,buildLandedTuna],
  [landedTriggerProfiles,buildLandedTrigger],
  [landedRockfishProfiles,buildLandedRockfish],
  [landedGrouperProfiles,buildLandedRockfish],
  [landedSnapperProfiles,buildLandedRockfish],
  [landedGruntProfiles,buildLandedRockfish],
  [landedGurnardProfiles,buildLandedGurnard],
]){
  for(const [id,profile] of Object.entries(profiles))landed.set(id,{id,profile,build,meshes:[],warming:false});
}

export const landedFishFor=id=>landed.get(id);
export function landedFishMesh(recipe,near){
  return recipe.meshes[+near]??=recipe.build(recipe.id,near);
}

function canWarmNear(){
  return RT.pixelLimit===Infinity && (RenderResolution.automatic || RenderResolution.profile()===renderProfiles.high);
}

export function prepareLandedFish(id, continuingFloat, stillFishing){
  const recipe=landedFishFor(id);
  if(!recipe || recipe.warming || (recipe.meshes[0] && (recipe.meshes[1] || !canWarmNear())))return;

  const keepFar=recipe.profile.activeAxial==='hooked-float' && recipe.profile.keepHookedLandedFar;
  recipe.warming=true;
  // Start only after a real strike. Spread the two one-time builds over
  // separate frames instead of blocking startup or building the whole roster.
  requestAnimationFrame(()=>{
    if(stillFishing?.()===false){recipe.warming=false;return;}
    landedFishMesh(recipe,false);
    requestAnimationFrame(()=>{
      // Fixed low/medium and recovery only draw far. A later upgrade still builds near on demand.
      // Some tracked float catches keep the same far silhouette through the whole net landing.
      if(stillFishing?.()!==false && canWarmNear() && !(keepFar && continuingFloat?.()))landedFishMesh(recipe,true);
      recipe.warming=false;
    });
  });
}
