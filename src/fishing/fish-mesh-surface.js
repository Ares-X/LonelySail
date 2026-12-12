import { M4 } from '../core/math.js';

// vertex indexes the same post-deform position stream as the submitted mesh.
// model already applies the specimen's length; this reader never poses it.
export function readFishSurfacePoint(positions,vertex,model,out=[0,0,0]) {
  const i=vertex*3;
  out[0]=positions[i];out[1]=positions[i+1];out[2]=positions[i+2];
  return M4.xform(model,out,out);
}
