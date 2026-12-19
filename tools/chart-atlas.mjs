// Build once with the game. March the waterline on the same surface as the
// keel, including the channel inside Moon Gate and the straits in the ice.
import {contours} from 'd3-contour';
import {Islands, ISL_CELL, outerSkerries, islHeightJ} from './chart-survey-host.mjs';
import {Globe} from '../src/world/geography.js';
import {fogChartless} from '../src/world/layout.js';

// Douglas–Peucker on a closed ring. Store relative decimetres so even the
// smallest cut in a harbour stays independent of its world coordinates.
function path(ring,tolerance){
  const parts=[];
  function span(start,end) {
    const [x,y]=ring[start], [u,v]=ring[end], dx=u-x, dy=v-y;
    let farthest=tolerance*tolerance, split;
    for(let i=start+1;i<end;i++){
      const a=ring[i][0]-x,b=ring[i][1]-y;
      const t=dx||dy ? Math.max(0,Math.min(1,(a*dx+b*dy)/(dx*dx+dy*dy))) : 0;
      const d=(a-t*dx)**2+(b-t*dy)**2;
      if(d>farthest){farthest=d; split=i;}
    }
    if(split){span(start,split); span(split,end);}
    else parts.push(x+','+y);
  }
  span(0,ring.length-1);
  return parts.length<3?'':'M'+parts.join(' ')+'Z';
}

function plate(I){
  const n=I.landGroup ? 160 : 192;
  const step=3.36*I.R/n, values=new Float32Array(n*n);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    values[j*n+i]=islHeightJ(I,(n/2-i-.5)*step,(n/2-j-.5)*step);
  }
  const survey=contours().size([n,n]);
  const trace=level=>survey.contour(values,level).coordinates.flat().map(ring=>
    ring.map(([x,y])=>[Math.round((x-n/2)*step*10),Math.round((y-n/2)*step*10)]));
  const rings=trace(0);
  const outline=error=>rings.map(ring=>path(ring,error)).join('');
  // Keep ridgelines in place as the reader zooms; never tile the same forest
  // across the interior of an entire continent.
  const hills=I.R<170?'':trace(I.H*.36).map(ring=>path(ring,step*5)).join('');
  const marks=[];
  let summit,highest=.42;
  if(I.R>220){
    for(let j=2;j<8;j++)for(let i=2;i<8;i++){
      const col=Math.round((i+.23*Math.sin(j*71+i*35))*n/10);
      const row=Math.round((j+.27*Math.sin(i*27-j*49))*n/10);
      const h=values[row*n+col]/I.H;
      if(h<=.16)continue;
      const x=Math.round((col-n/2)*step),y=Math.round((row-n/2)*step);
      marks.push([x,y,h>.42||I.iceCap?1:0]);
      // Adjacent terrain patches make up one mainland. At world scale only
      // its principal massif should carry a full mountain engraving.
      if(h>highest && (I.labelLand || I.iceCap || !I.landGroup)){summit=[x,y];highest=h;}
    }
  }
  return {x:I.x,z:I.z,r:I.R,ice:!!I.iceCap,marks,summit,hills,overview:outline(I.R*.115),coast:outline(Math.max(1,step*1.2))};
}

export function surveyChart(){
  const sites=[...Islands.worldLand,...Islands.landmarks,...outerSkerries];
  for(let i=0;i<Globe.width/ISL_CELL;i++){
    for(let j=Math.floor(Globe.zMin/ISL_CELL);j<=Math.floor(Globe.zMax/ISL_CELL);j++){
      const island=Islands.gen(i,j);
      if(island)sites.push(island);
    }
  }
  return sites.filter(I=>!fogChartless(I.z)).map(plate);
}
