// The ground the hill households work: small fields under the wood, and what stands in each yard.
// Metres from the berth, +X west, +Z north. The models are in render/scene/port/farms.js.
import {mulberry32} from '../core/math.js';
import {ground,nearestLane,nearestPlot,shores,townGround} from './port-shores.js';

// Sides west to east in x, then south of the berth.
export const fields=[
  {crop:'oats',x:[-104,-90],d:[130,145]},
  {crop:'kale',x:[-89,-76],d:[141,155]},
  {crop:'tilled',x:[-60,-46],d:[145,156]},
  {crop:'hay',x:[-46,-31],d:[157,168]},
  {crop:'oats',x:[44,56],d:[155,167]},
  {crop:'kale',x:[57,68],d:[150,161]},
  {crop:'hay',x:[44,58],d:[176,187]},
  {crop:'tilled',x:[8,24],d:[186,196]},
];

// The ruined lookout on the bare shoulder of the summit.
export const lookout={x:-30,z:-236,clearing:13};

const at=(x,z)=>ground('home',x,z);

/** Metres to the nearest walked line up the hill. */
export function fromLane(x,z) {
  let best=Infinity;
  for(const {points} of shores.home.walks.slice(2))for(let i=1;i<points.length;i++) {
    const [a,,c]=points[i-1],u=points[i][0]-a,v=points[i][2]-c,t=Math.max(0,Math.min(1,((x-a)*u+(z-c)*v)/(u*u+v*v)));
    best=Math.min(best,Math.hypot(x-a-t*u,z-c-t*v));
  }
  return best;
}

/** Whether a crop can stand here: off the lanes and yards, where the slope lets the soil lie. */
export function tillable(x,z) {
  return nearestPlot('home',x,z).margin>1.6 && nearestLane('home',x,z).nearest>3.2 &&
    Math.hypot(at(x+1,z)-at(x-1,z),at(x,z+1)-at(x,z-1))<1.5;
}

let layout;
/** Sheds, kitchen gardens, drying lines and woodpiles: {kind,x,z,yaw,room} with `room` the radius each keeps. */
export function yards() {
  if(layout)return layout;
  layout=[];
  const r=mulberry32(1452), between=(lo,hi)=>lo+(hi-lo)*r();
  const free=(x,z,room)=>nearestPlot('home',x,z).margin>room && !townGround(x,z,.4) &&
    !fields.some(f=>x>f.x[0]-room && x<f.x[1]+room && -z>f.d[0]-room && -z<f.d[1]+room) &&
    layout.every(o=>Math.hypot(o.x-x,o.z-z)>o.room+room);
  // How far the ground falls across a circle.
  const fall=(x,z,room)=>{
    const h=[0,1,2,3,4,5].map(i=>at(x+room*Math.cos(i*Math.PI/3),z+room*Math.sin(i*Math.PI/3)));
    return Math.max(...h)-Math.min(...h);
  };
  const homes=shores.home.lots.filter(l=>l.at[1]>3.5 && l.kind==='home');
  for(const [i,{at:[a,,c],width,depth,yaw}] of homes.entries()) {
    const co=Math.cos(yaw),si=Math.sin(yaw),side=i%2?1:-1,edge=width/2;
    // u runs along the front of the house, v out from its door.
    const stand=(kind,room,steep,turn,spots,size)=>{
      for(const [u,v] of spots) {
        const x=a+u*co+v*si,z=c+v*co-u*si;
        if(!free(x,z,room) || fall(x,z,room)>steep)continue;
        layout.push({kind,x,z,yaw:yaw+turn,room,...size});
        return;
      }
    };
    const w=between(4.2,5.6),d=between(3.6,4.8);
    stand('garden',Math.hypot(w,d)/2,2.8,0,[[side*(edge+5.4),-depth*.4],[-side*(edge+5.4),-depth*.4],[side*(edge+5.4),3.5],[0,-depth-5]],{w,d});
    stand('shed',1.75,1.5,between(-.2,.2),[[-side*(edge+3.6),-depth*.7],[side*(edge+3.6),1.6],[-side*(edge+3.6),2.4],[0,-depth-3.8]]);
    if(i%2===0)stand('washing',2.1,1.9,.3,[[-side*(edge+3.6),2.8],[side*(edge+3.6),2.8],[0,-depth-3.4]]);
    if(i%3!==1)stand('woodpile',1.1,1,Math.PI/2,[[-side*(edge+1.7),-depth*.3],[side*(edge+1.7),-depth*.3]]);
    if(i%4===1)stand('rack',1.2,1.1,0,[[side*(edge+2.6),4.4],[-side*(edge+2.6),4]]);
    if(i%3===0)stand('barrel',.6,.6,i,[[-side*(edge+1.4),.9],[side*(edge+1.4),.9]]);
  }
  return layout;
}

/** Whether a shed, garden or drying line keeps this ground, with `room` metres to spare. */
export const inYard=(x,z,room=0)=>yards().some(o=>Math.hypot(o.x-x,o.z-z)<o.room+room);

/** Whether a household uses this ground, crops included. */
export function farmed(x,z,room=0) {
  return fields.some(f=>x>f.x[0]-room && x<f.x[1]+room && -z>f.d[0]-room && -z<f.d[1]+room && tillable(x,z)) || inYard(x,z,room);
}
