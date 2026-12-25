import { COLOR_FORMAT, DEPTH_FORMAT } from '../context.js';
import { clamp } from '../../core/math.js';
import { TURNS, stand, standNear, standing, nearTreeLayout } from '../../world/near-trees.js';
import { scenePresented } from '../../voyage/state.js';
import { State, draw, preparePipelines, targetFormat, vertexLayout } from '../gpu.js';
import { PR } from '../programs.js';

// Most voyages never pass such a wood, so its pipelines compile at the first one, off the main thread. The cards stand
// until then and give way over a second and a half, outwards from the eye. A voyage that goes on beside one waits for
// them behind the opening page (coordinator.js), and its trees stand in the first picture.
let pipelines=null, compiling=false, ready=false, since=null, grown=0;
function prepareNearTrees() {
  if(pipelines || PR.nearTree.absent)return;
  compiling=true;
  pipelines=preparePipelines([
    ...[1,4].map(samples=>[PR.nearTree,targetFormat([COLOR_FORMAT],DEPTH_FORMAT,samples),vertexLayout(...nearTreeLayout),State.opaque]),
    [PR.nearTreeShadow,targetFormat([],DEPTH_FORMAT),vertexLayout(...nearTreeLayout),State.caster]
  ]).then(()=>{ ready=true; }).finally(()=>{ compiling=false; });
}
const nearTreesCompiling=()=>compiling;
function nearTreesReady(meshes,now) {
  if(!meshes || PR.nearTree.absent)return false;
  prepareNearTrees();
  if(ready && now!==undefined){ since??=scenePresented ? now : now-1500; grown=clamp((now-since)/1500,0,1); }
  return ready && grown>0;
}
// Where the first and the last turn's cards have taken over, and over how many metres; everywhere while no near trees stand.
const cardStand=near=>{
  const half=.5*(stand.to-stand.from)/TURNS, held=(1-(near?grown:0))*stand.to;
  return [stand.from+half-held,2*half,stand.over];
};

function drawNearTrees(program,state,meshes,woods,model,eye,seen,coarse) {
  for(const {plants} of woods)if(plants)standNear(plants,model[12],model[14],eye,grown,seen,coarse);
  for(const {mesh,streamed,count} of standing(meshes))draw(program,mesh,state,0,mesh.count,count,streamed);
}

export { cardStand, drawNearTrees, nearTreesCompiling, nearTreesReady, prepareNearTrees };
