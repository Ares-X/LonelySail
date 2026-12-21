import { BoxGeometry } from 'three';
import { addGeometry } from './to-mesh.js';

// Lamp-local metres. The plank caps overlap the two buoyant timbers.
const halfSpacing=.59;
const pontoon={width:.48,height:.38,length:2.49,center:[0,-.03,.015]};
const cap={width:.58,height:.13,length:2.27,center:[0,.155,-.015]};
const footing={width:.51,height:.12,length:.46,center:[.105,.29,-.12]};

function addTimber(mesh,{width,height,length,center:[x,y,z]},tint,offsetX=0) {
  const shape=new BoxGeometry(width,height,length).translate(x+offsetX,y,z);
  addGeometry(mesh,shape,tint,0);
}

/** Two wooden pontoons and their plank caps, baked into the existing float. */
export function addDriftLanternPontoons(mesh,dark,wood) {
  for (const x of [-halfSpacing,halfSpacing]) {
    addTimber(mesh,pontoon,dark,x);
    addTimber(mesh,cap,wood,x);
  }
}

/** Seat for the lamp stand; the light itself keeps its existing mount. */
export function addDriftLanternFooting(mesh,dark) {
  addTimber(mesh,footing,dark);
}
