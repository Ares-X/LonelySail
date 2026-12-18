import { CylinderGeometry } from 'three';
import { addGeometry } from './to-mesh.js';

const varnish=[.039,.032,.023], ivory=[.88,.77,.52], signalOrange=[.97,.088,.013];
const shell=0, signal=6, sides=12;
// Corners are [radius, height] in metres. Adjacent paint bands share them.
const stemShoulder=[.034,-.050], crown=[.032,.080], collar=[.015,.108],
  lowerSignal=[.014,.163], darkBand=[.014,.202], upperSignal=[.015,.234];
const bands=[
  {tint:varnish,material:shell,profile:[[.006,-.18],[.010,-.085],stemShoulder]},
  {tint:ivory,material:shell,profile:[stemShoulder,[.047,.014],crown]},
  {tint:varnish,material:shell,profile:[crown,collar]},
  {tint:signalOrange,material:signal,profile:[collar,lowerSignal]},
  {tint:varnish,material:shell,profile:[lowerSignal,darkBand]},
  {tint:ivory,material:shell,profile:[darkBand,upperSignal]},
  {tint:signalOrange,material:signal,profile:[upperSignal,[.016,.284],[.003,.292]]},
];

function paintedRing([r0,from],[r1,to]) {
  // Open cylinder uses the existing panel diagonal. Flatten its normals to
  // the old radial lighting rather than adding a new highlight to the taper.
  const geometry=new CylinderGeometry(r1,r0,to-from,sides,1,true,Math.PI);
  const {position,normal}=geometry.attributes;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i),r=Math.hypot(x,z);
    normal.setXYZ(i,x/r,0,z/r);
  }
  return geometry.translate(0,(from+to)/2,0);
}

/** Bake the rigid painted shell in rod-local metres. The caller owns trim and motion. */
export function addFishingFloat(mesh) {
  for(const {tint,material,profile} of bands)for(let i=1;i<profile.length;i++)
    addGeometry(mesh,paintedRing(profile[i-1],profile[i]),tint,material);
}
