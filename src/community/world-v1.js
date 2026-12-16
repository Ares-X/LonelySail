// The public v1 wire and bucket grid still use the original world. This is
// not the circumference or latitude scale of the local chart.
const datumX=-275712, width=76800, zMin=34816, zMax=73216, cellSize=2400;
const rows=(zMax-zMin)/cellSize;
const communityV1={
  datumX,zMin,zMax,
  dx(delta){return delta-width*Math.floor(delta/width+.5);},
  xNear(x){return datumX+this.dx(x-datumX);},
  contains(z,room=0){return z-room>=zMin && z+room<=zMax;},
  cell(x,z){
    return {col:Math.floor((x-datumX+width/2)/cellSize),row:Math.min(rows-1,Math.floor((z-zMin)/cellSize))};
  }
};

export {communityV1};
