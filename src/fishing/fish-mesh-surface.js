import { M4 } from '../core/math.js';

// One fixed lip vertex or a choice of two authored lip vertices. A posed
// mesh passes its live position buffer; a static mesh keeps only the marked
// values, rounded once like its uploaded Float32 positions.
export function retainFishMouth(geometryPositions,vertices) {
  const positions=new Float32Array(vertices.flatMap(vertex=>geometryPositions.slice(vertex*3,vertex*3+3)));
  return {positions,vertices:vertices.map((_,slot)=>slot)};
}

export function readFishMouthPoints({positions,vertices},model) {
  return vertices.map(vertex=>{
    const i=vertex*3;
    return M4.xform(model,[positions[i],positions[i+1],positions[i+2]]);
  });
}
