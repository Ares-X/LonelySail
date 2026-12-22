import { vesselMaterial } from '../vessels/materials.js';

const plank=[.31,.235,.151], timber=[.235,.2,.15], stained=[.125,.112,.082], weed=[.040,.051,.031];
const deck=[.78,.91], length=25, width=1.55, bays=4.6;

/** The little jetty in its own metres: seaward end at -x, sand at +x. bedAt(x,z) is the surveyed ground. */
export function addHomeBayPier(mesh,bedAt) {
  for (let x=-length;x<length;x+=.37)
    mesh.box(x,deck[0],-width,Math.min(x+.35,length),deck[1],width,plank,vesselMaterial.planking);
  // The last boards step down until the beach covers them.
  for (let k=0;k<4;k++) {
    const x=length+.02+.37*k, top=deck[1]-.055*(k+1);
    mesh.box(x,top-.13,-width+.04*k,x+.35,top,width-.03*k,plank,vesselMaterial.planking);
  }
  for (const z of [-1.2,0,1.2]) mesh.box(-length+.1,.63,z-.07,length,deck[0],z+.07,timber,15);
  let lean=1;
  for (let x=-22;x<=24;x+=bays) {
    // A pair of piles under a crosshead carries the stringers. Nothing passes through the boards.
    mesh.box(x-.12,.47,-1.5,x+.12,.63,1.5,timber,15);
    for (const z of [-1.29,1.29]) pile(mesh,x,z,bedAt(x,z),.5);
    const bed=Math.max(bedAt(x,-1.29),bedAt(x,1.29));
    if (bed<-.9) {
      const low=Math.max(bed+.35,-1.1);
      mesh.cyl([x+.19,low,-1.29*lean],[x+.19,.5,1.29*lean],.065,.065,5,stained,15);
      lean=-lean;
    }
  }
  // Boats lie to the two tall posts at the corners of the head.
  for (const z of [-width-.02,width+.02]) {
    const x=-length+.05;
    pile(mesh,x,z,bedAt(x,z),1.46);
    mesh.cyl([x,1.44,z],[x,1.5,z],.17,.10,8,stained,15,true);
  }
}

// Weed grows to the reach of small waves; above it the timber is stained, then bleached.
function pile(mesh,x,z,bed,head) {
  const foot=Math.min(bed-.24,head-.3);
  let low=foot;
  for (const [top,tint] of [[.10,weed],[.36,stained],[head,timber]]) {
    if (top<=low) continue;
    const radius=y=>.165-.022*(y-foot)/(head-foot);
    mesh.cyl([x,low,z],[x,top,z],radius(low),radius(top),9,tint,15);
    low=top;
  }
}
