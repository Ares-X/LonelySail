import { M4 } from '../core/math.js';

// One fixed lip vertex or a choice of two authored lip vertices. A posed
// mesh passes its live position buffer; a static mesh keeps only the marked
// values, rounded once like its uploaded Float32 positions.
export function retainFishMouth(geometryPositions,vertices,bodyPlacementVertex=vertices[0]) {
  const shared=vertices.indexOf(bodyPlacementVertex);
  const kept=shared<0?[...vertices,bodyPlacementVertex]:vertices;
  const positions=new Float32Array(kept.length*3);
  for(const [i,vertex] of kept.entries()){
    for(let axis=0;axis<3;axis++)positions[i*3+axis]=geometryPositions[vertex*3+axis];
  }
  // This packed vertex anchors the body; vertices lists only selectable visual lips.
  return {positions,vertices:vertices.map((_,slot)=>slot),bodyPlacementVertex:shared<0?vertices.length:shared};
}

// Use the marked vertex in the actual draw data, post-deform for a live mesh.
// The draw matrix already applies length; reading a slot never poses the fish.
export function readFishSurfacePoint(positions,vertex,model,out=[0,0,0]) {
  const i=vertex*3;
  out[0]=positions[i];out[1]=positions[i+1];out[2]=positions[i+2];
  return M4.xform(model,out,out);
}

export function readFishMouthPoints({positions,vertices},model) {
  return vertices.map(vertex=>readFishSurfacePoint(positions,vertex,model));
}
