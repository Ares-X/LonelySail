import { BufferGeometry, Float32BufferAttribute } from 'three';
import { TAU } from '../../core/math.js';
import { addGeometry } from './to-mesh.js';

// Radius at each height in metres, from the bottom stave to the shoulder.
const barrelProfile=[[-.83,.42],[-.50,.65],[.09,.73],[.57,.66],[.82,.50]];
const staveCount=16, seamAngle=.019;
const untinted=[1,1,1];

function barrelSkin({oak,paint,iron}, seam) {
  const positions=[], colors=[], index=[];
  for(let stave=0;stave<staveCount;stave++){
    const first=stave*TAU/staveCount, end=(stave+1)*TAU/staveCount;
    const partition=end-seamAngle;
    const from=seam ? partition : first, to=seam ? end : partition;
    const shade=.80+.19*Math.sin(stave*2.39);
    for(let band=1;band<barrelProfile.length;band++){
      const [low,high]=[barrelProfile[band-1],barrelProfile[band]];
      const tint=seam ? iron : (band<3 ? oak : paint).map(value=>value*(shade*(band===1?.54:1)));
      const start=positions.length/3;
      for(const [[y,radius],angle] of [[low,from],[high,from],[high,to],[low,to]]){
        positions.push(radius*Math.cos(angle),y,radius*Math.sin(angle));
        colors.push(...tint);
      }
      index.push(start,start+1,start+2,start,start+2,start+3);
    }
  }
  const skin=new BufferGeometry();
  skin.setAttribute('position',new Float32BufferAttribute(positions,3));
  skin.setAttribute('color',new Float32BufferAttribute(colors,3));
  skin.setIndex(index);
  // Flat faces preserve both the plank facets and the dark joint edges.
  const flat=skin.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/** Bake the fixed barrel skin into the original buoy batch; dimensions are metres. */
export function addTrialBuoyBarrel(mesh, tints) {
  addGeometry(mesh,barrelSkin(tints,false),untinted,15);
  addGeometry(mesh,barrelSkin(tints,true),untinted,0);
}
