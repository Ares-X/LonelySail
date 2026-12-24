import { BLANK_START, TIP_DROP } from '../vessels/parts/fishing-rod.js';
import { M4, cross3, lerp, norm3, smooth } from '../core/math.js';

export function bentRodTip(L,model,bend,side,quiver,nodes) {
  // Integrate unit tangents along the blank. The butt keeps its length even
  // at a deep bow, and the guides turn with their cross-sections.
  const n=16, mag=Math.hypot(side,bend);
  const ux=side/(mag||1), uy=bend/(mag||1);
  const start=BLANK_START, ds=(L-start)/n;
  nodes[0]=nodes[1]=0; nodes[2]=start;
  const action=lerp(1.60,.99,smooth(.22,1.34,mag));
  let dx=0,dy=0,dz=1;
  for(let i=1;i<=n;i++){
    const u=(i-.5)/n, angle=mag*u**action,sin=Math.sin(angle);
    dx=ux*sin;dy=uy*sin;dz=Math.cos(angle);
    if (u>.72 && quiver) {
      const turn=quiver*smooth(.72,1,u),st=Math.sin(turn),ct=Math.cos(turn);
      const oldY=dy; dy=oldY*ct+dz*st; dz=dz*ct-oldY*st;
    }
    const j=i*3;
    nodes[j]=nodes[j-3]+ds*dx;nodes[j+1]=nodes[j-2]+ds*dy;nodes[j+2]=nodes[j-1]+ds*dz;
  }
  const right=norm3([dz,0,-dx]),up=cross3([dx,dy,dz],right);
  const tip=M4.xform(model,[nodes[48]-TIP_DROP*up[0],nodes[49]-TIP_DROP*up[1],nodes[50]-TIP_DROP*up[2]]);
  return tip;
}

export function sampleBracedRod(length,grip,yaw,pitch,roll,bend,nodes) {
  const model=M4.trs(grip,yaw,pitch,roll);
  return {grip,yaw,pitch,roll,tip:bentRodTip(length,model,bend,0,0,nodes)};
}
