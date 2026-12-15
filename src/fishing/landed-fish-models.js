import { MeshBuilder } from '../vessels/geometry.js';
import { vesselMesh } from '../vessels/vessel-mesh.js';
import { retainFishMouth } from './fish-mesh-surface.js';
import { buildLandedCoastalSilver, landedSilverProfiles } from './sand-whiting-visual.js';
import { buildLandedSparid, landedSparidProfiles } from './landed-sparid-visual.js';
import { buildLandedRibbon, landedRibbonProfiles } from './landed-ribbon-visual.js';
import { buildFlatfishSurface, landedFlatfishProfiles } from './landed-flatfish-visual.js';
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
  [landedFlatfishProfiles,(id,near)=>{
    const {p,n,c,m,index,mouthVertex}=buildFlatfishSurface(id,near);
    const mesh=vesselMesh([p,n,c,m].map((data,loc)=>({loc,size:loc===3?1:3,data})),index);
    mesh.mouth=retainFishMouth(p,[mouthVertex]);
    return mesh;
  }],
  [landedTunaProfiles,buildLandedTuna],
  [landedTriggerProfiles,buildLandedTrigger],
  [landedRockfishProfiles,buildLandedRockfish],
  [landedGrouperProfiles,buildLandedRockfish],
  [landedSnapperProfiles,buildLandedRockfish],
  [landedGruntProfiles,buildLandedRockfish],
  [landedGurnardProfiles,buildLandedGurnard],
]){
  for(const [id,profile] of Object.entries(profiles))landed.set(id,{id,profile,build,meshes:[]});
}

export const landedFishFor=id=>landed.get(id);
export function landedFishMesh(recipe,near){
  return recipe.meshes[+near]??=recipe.build(recipe.id,near);
}
