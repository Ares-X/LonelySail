import { BoxGeometry } from 'three';
import { scale3 } from '../../core/math.js';
import { addGeometry } from './to-mesh.js';

const plankDepth=.13;
const stage={boards:80,gap:.010,beamWidth:.26,beamDepth:.26};
const gangway={width:2.28,pitch:.23,gap:.012,beamOffset:.88,beamWidth:.21,beamDepth:.24};

// Each row uses one piece of unindexed joinery. Move the loose timber to its
// surveyed centre before baking; the whole pier still has a single draw batch.
function timberRow(mesh,{positions,xLength,yDepth,zLength,colour,material}) {
  const shape=new BoxGeometry(xLength,yDepth,zLength).toNonIndexed();
  const at=shape.attributes.position;
  const template=at.array.slice();
  for(let i=0;i<positions.length;i++){
    const [x,y,z]=positions[i];
    for(let j=0;j<at.count;j++)at.setXYZ(j,template[3*j]+x,template[3*j+1]+y,template[3*j+2]+z);
    addGeometry(mesh,shape,colour(i),material);
  }
}

/** Main unloading stage. Half extents, pile offset and underside elevation are in berth-local metres. */
export function addCapeStageDeck(mesh,{halfLength,halfWidth,top,pileX,random,oak,joist,timber}) {
  const pitch=2*halfLength/stage.boards,face=pitch-stage.gap;
  timberRow(mesh,{positions:Array.from({length:stage.boards},(_,i)=>[0,top+plankDepth/2,-halfLength+i*pitch+face/2]),
    xLength:2*halfWidth,yDepth:plankDepth,zLength:face,colour:()=>scale3(oak,.84+.28*random()),material:timber});
  timberRow(mesh,{positions:[-pileX,0,pileX].map(x=>[x,top-stage.beamDepth/2,0]),
    xLength:stage.beamWidth,yDepth:stage.beamDepth,zLength:2*halfLength,colour:()=>joist,material:timber});
}

/** Shore gangway. The two surveyed edges are X coordinates, not a nominal ramp length (metres). */
export function addCapeGangwayDeck(mesh,{landing,outerEdge,top,random,oak,joist,timber}) {
  const length=outerEdge-landing;
  if(length<=0)return;
  const count=Math.round(length/gangway.pitch),pitch=length/count,face=pitch-gangway.gap;
  timberRow(mesh,{positions:Array.from({length:count},(_,i)=>[landing+i*pitch+face/2,top+plankDepth/2,0]),
    xLength:face,yDepth:plankDepth,zLength:gangway.width,colour:()=>scale3(oak,.78+.27*random()),material:timber});
  timberRow(mesh,{positions:[-gangway.beamOffset,gangway.beamOffset].map(z=>[(landing+outerEdge)/2,top-gangway.beamDepth/2,z]),
    xLength:length,yDepth:gangway.beamDepth,zLength:gangway.beamWidth,colour:()=>joist,material:timber});
}
