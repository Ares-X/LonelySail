import { CircleGeometry, CylinderGeometry, RingGeometry } from 'three';
import { addGeometry } from './to-mesh.js';

const sides=12, corkMaterial=4, seatMaterial=0;
// [aft station, forward station, aft radius, forward radius, material] in rod-local metres.
const grip=[
  [-.29,-.25,.028,.029,seatMaterial], [-.25,.085,.025,.021,corkMaterial],
  [.085,.19,.020,.018,seatMaterial], [.19,.27,.024,.018,corkMaterial],
];

function gripWall(back,front,r0,r1) {
  const wall=new CylinderGeometry(r1,r0,front-back,sides,1,true).rotateX(Math.PI/2);
  const {position,normal}=wall.attributes;
  // Keep the radial lighting of the old cork and sleeve, including on tapers.
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),r=Math.hypot(x,y);
    normal.setXYZ(i,x/r,y/r,0);
  }
  return wall.translate(0,0,(back+front)/2);
}

/** Bake the fixed grip mixed with the dark reel seat, without touching the blank or reel. */
export function addFishingRodGrip(mesh, seat, cork) {
  const tint=material=>material===corkMaterial?cork:seat;
  const append=(face,z,side,material)=>addGeometry(mesh,face.rotateY(side<0?Math.PI:0).translate(0,0,z),tint(material),material);
  for(const [back,front,r0,r1,material] of grip) addGeometry(mesh,gripWall(back,front,r0,r1),tint(material),material);
  for(let i=1;i<grip.length;i++){
    const [,station,,aftRadius,aftMaterial]=grip[i-1], [,,frontRadius,,frontMaterial]=grip[i];
    const outsideAft=aftRadius>frontRadius;
    append(new RingGeometry(Math.min(aftRadius,frontRadius),Math.max(aftRadius,frontRadius),sides),
      station,outsideAft?1:-1,outsideAft?aftMaterial:frontMaterial);
  }
  append(new CircleGeometry(grip[0][2],sides),grip[0][0],-1,seatMaterial);
  // The shaft begins here open-ended; retain the old end face beneath it.
  append(new CircleGeometry(grip[3][3],sides),grip[3][1],1,corkMaterial);
}
