export function solveHullWaterline(m, x, z, guessY, sampleHeight, materialXZ) {
  const baseX=m[12]+m[0]*x+m[8]*z, baseZ=m[14]+m[2]*x+m[10]*z;
  const baseY=m[13]+m[1]*x+m[9]*z, vertical=m[5];
  const dx=m[4], dz=m[6];
  let y=guessY, wx=baseX+dx*y, wz=baseZ+dz*y;
  let waterY=sampleHeight(wx,wz,materialXZ);
  let residual=waterY-baseY-vertical*y;
  const projectedY=(waterY-baseY)/vertical;
  // Flat or nearly flat axes already give the same horizontal query.
  // Leave near-horizontal hull axes to the separate contact-volume solver.
  if(Math.abs(vertical)<.5 || Math.hypot(dx,dz)*Math.abs(projectedY-y)<=.002) {
    return {x:baseX+dx*projectedY,z:baseZ+dz*projectedY,waterY,localY:projectedY};
  }
  let bestY=y, bestWater=waterY, bestError=Math.abs(residual);
  let bestMX=materialXZ?.[0], bestMZ=materialXZ?.[1];
  let nextY=projectedY;
  // The first correction is the former one-sample result. At most two
  // further secant corrections resolve the slope without an unbounded loop.
  const maxStep=Math.max(.5,2*Math.abs(projectedY-guessY));
  for(let i=0;i<3;i++){
    const previousY=y, previousResidual=residual;
    y=nextY; wx=baseX+dx*y; wz=baseZ+dz*y;
    waterY=sampleHeight(wx,wz,materialXZ);
    residual=waterY-baseY-vertical*y;
    const error=Math.abs(residual);
    if(error<bestError){
      bestY=y; bestWater=waterY; bestError=error;
      bestMX=materialXZ?.[0]; bestMZ=materialXZ?.[1];
    }
    if(error<=.005)break;
    const change=residual-previousResidual;
    if(Math.abs(change)<1e-8)break;
    const step=-residual*(y-previousY)/change;
    if(!Number.isFinite(step) || Math.abs(step)>maxStep)break;
    nextY=y+step;
  }
  if(materialXZ){materialXZ[0]=bestMX;materialXZ[1]=bestMZ;}
  return {x:baseX+dx*bestY,z:baseZ+dz*bestY,waterY:bestWater,localY:bestY};
}
