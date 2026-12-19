import { CircleGeometry, CylinderGeometry, RingGeometry } from 'three';
import { addGeometry } from './to-mesh.js';

const spoolAxisY=-.106, rimSides=16, spoolMaterial=3;
const rearFlange={back:.119,shoulder:.133,backRadius:.047,rim:.051};
const frontFlange={shoulder:.183,nose:.192,rim:.048,noseRadius:.051};
const bedRadius=.040, lineTint=[.39,.47,.39];

function sleeve(start,end,backRadius,frontRadius) {
  const shape=new CylinderGeometry(frontRadius,backRadius,end-start,rimSides,1,true).rotateX(Math.PI/2);
  const {position,normal}=shape.attributes;
  // Keep the original radial lighting on the shallow tapers, not conical highlights.
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),radius=Math.hypot(x,y);
    normal.setXYZ(i,x/radius,y/radius,0);
  }
  return shape.translate(0,spoolAxisY,(start+end)/2);
}

/** Append the spinning spool profile; the shoulder, rim and winding bed are in rod-local metres. */
export function addFishingReelSpool(mesh, brass) {
  const rear=rearFlange, front=frontFlange;
  addGeometry(mesh,sleeve(rear.back,rear.shoulder,rear.backRadius,rear.rim),brass,spoolMaterial);
  addGeometry(mesh,sleeve(rear.shoulder,front.shoulder,bedRadius,bedRadius),lineTint,spoolMaterial);
  addGeometry(mesh,sleeve(front.shoulder,front.nose,front.rim,front.noseRadius),brass,spoolMaterial);

  // Only exposed faces are capped. The two annular shoulders share their
  // inner ring with the shrinking line bed and their outer ring with the brass.
  const faces=[
    [new CircleGeometry(rear.backRadius,rimSides),rear.back,-Math.PI],
    [new RingGeometry(bedRadius,rear.rim,rimSides),rear.shoulder,0],
    [new RingGeometry(bedRadius,front.rim,rimSides),front.shoulder,-Math.PI],
    [new CircleGeometry(front.noseRadius,rimSides),front.nose,0],
  ];
  for(const [shape,station,tilt] of faces) addGeometry(mesh,shape.rotateX(tilt).translate(0,spoolAxisY,station),brass,spoolMaterial);
}
