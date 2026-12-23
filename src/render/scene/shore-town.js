import {shoreKit} from './shore-kit.js';
import {pierSilhouette} from './port/cape.js';
import {building,dockWorkers,hillside,quayDetails} from './shore-buildings.js';

const oak=0x72533e, tar=0x43372f, stone=0x948c7d;

function lamp({post,box},x,y,z) {
  post(tar,x,y+1.6,z,.17,3.2,.17);
  box(oak,x,y+3.12,z+.3,.13,.14,.95);
  post(tar,x,y+2.99,z+.61,.39,.18,.39);
  post(null,x,y+2.68,z+.61,.31,.48,.31);
  post(tar,x,y+2.39,z+.61,.36,.11,.36);
}

function road(kit,{points,width,flight,posts},timber,detail,cape) {
  const {place,box,post}=kit;
  for(let i=1;i<points.length;i++) {
    if(detail && points[i]===flight?.end)continue;
    const [x,y,z]=points[i-1], [a,b,c]=points[i];
    const length=Math.hypot(a-x,c-z), rise=b-y;
    place(x,y,z,Math.atan2(a-x,c-z));
    const steps=detail?Math.ceil(Math.max(length/(timber?.34:1.32),rise/.17)):1;
    const run=length/steps;
    if(detail && timber && i===2) {
      box(tar,0,-.18,length/2,width-.05,.2,length);
    } else if(detail) {
      for(let j=0;j<steps;j++) {
        const wear=Math.sin(j*42.4);
        // Pale stone where boots have worn the leading edge smooth.
        if (cape && rise>0) box(0xc6b7a1,.014*wear,rise*(j+1)/steps+.068,j*run+.045,width-.18,.038,.09,.003*wear);
        box(timber?(wear>.4?0x89654a:oak):(wear>.48?stone:0x817a70),
          .014*wear,rise*(j+1)/steps-(timber?.1:.17),(j+.5)*run,width,.5-(timber?.3:0),run-(timber?.008:0),.003*wear);
      }
    } else box(timber?oak:cape?0x5f5a51:stone,0,rise/2-.22,length/2,width,.48,Math.hypot(length,rise),0,0,-Math.atan2(rise,length));
    for(const s of [-1,1]) {
      const rail=s*(width/2-.13);
      if(timber)box(tar,rail,rise/2-.32,length/2,.22,.39,Math.hypot(length,rise),0,0,-Math.atan2(rise,length));
      if(!detail || (!rise&&!timber))continue;
      // The last bays have wrapped bollards and sagging lines instead.
      const railed=posts && i===2?Math.abs(posts[0]-z):length;
      const count=Math.ceil(railed/(timber?3.9:2.3));
      for(let j=0;j<count;j++) {
        const h=timber?4.88:1.45;
        post(tar,rail,1.04+rise*j/count-h/2,j*railed/count,timber?.28:.13,h,timber?.28:.13);
        if(timber)post(oak,rail,.91+rise*j/count,j*railed/count,.31,.14,.31);
      }
      box(oak,rail,.9+rise/2,railed/2,.083,.092,Math.hypot(railed,rise),0,0,-Math.atan2(rise,length));
    }
  }
  place();
}

function waterfront(kit,detail,sources) {
  const {box,post}=kit;
  box(0x69645d,0,-.5,-56,120,4.94,2.34);
  for(let j=0;j<(detail?60:1);j++) {
    const w=detail?2:120;
    box(stone,(j+.5)*w-60,1.86,-55.46,w-.02,.31,1.52);
  }
  for(const x of [-53,-32,20,29,39,54]) {
    post(tar,x,2.44,-55.91,.43,1.1,.43);
    post(oak,x,2.86,-55.91,.48,.17,.48);
  }
  for(const x of [-54,-39,-21,-4,12,37,46,56]) {
    lamp(kit,x,2,-61);
    if(detail)sources.push([x,4.68,-60.39,3.6]);
  }
  if(!detail)return;
  // Raised rough-set apron. Its upper face meets the stair and bridge lips.
  box(0x605a52,0,1.93,-62.4,116,.24,12.4);
  for(const x of [-45,-30,-17,4,38,44])for(let j=0;j<3;j++){
    const u=x+j*.82;
    post(oak,u,2.52,-63+.36*Math.sin(u),.77,1,.77);
    for(const h of [2.2,2.83])post(tar,u,h,-63+.36*Math.sin(u),.81,.081,.81);
  }
}

// Yield between lots so the near version can replace a complete silhouette
// without building the entire settlement during one sailing frame.
export function* buildTown(plan,look,detail) {
  const kit=shoreKit();
  look.gutters=[];
  look.flues=[];
  if(detail && !plan.tower)look.lightSources=[];
  look.deckY=plan.walks[0].points[1][1]+(plan.tower?.035:.025);
  for(const [i,lot] of plan.lots.entries()) {
    building(kit,lot,i,detail,look);
    if(detail)yield;
  }
  kit.place();
  const cape=!!plan.tower;
  // XYZ in berth space, W in relative lamp power. Static pools cost no
  // extra render pass. They share the voyage's dusk and rainfall.
  look.lights=cape ? [
    -28,4.33,15.403,2, -48,3.75,22,3, -87.4,20.9,64,4, -85.32,21.32,64.08,3.1,
    -76.773,21.303,62.081,3.2, -97,21,66,1, -56,3,17,1, -50,4,20,1
  ] : [
    23.09,3.705,-46.50,4.65, 25.18,2.39,-46.95,2.31, 17.2,3.5,-65,8, 21.4,4.09,-65.4,6,
    30.4,4,-66.6,7, 27.16,4.1,-65,6, -8.81,4.02,-67.44,5.2, 51,4,-67,5
  ];
  for(const [i,path] of plan.walks.entries()) {
    if(cape&&i===0)continue; // The working pier follows the surveyed tidal bed.
    road(kit,path,i===0,detail,cape);
  }
  if(cape) {
    if(!detail) {
      pierSilhouette(kit,plan);
      const [x,y,z]=plan.tower;
      kit.box(tar,x,y+1.12,z-2.26,1.31,2.35,.24);
      kit.box(stone,x,y+.1,z-2.83,1.82,.25,1.32);
    }
    kit.box(oak,-48,1.62,19,2.58,.31,6.1);
    kit.box(0x716c60,-82.3,19.31,61.5,18,.24,7.5);
  } else waterfront(kit,detail,look.lightSources);
  if(detail) {
    yield;
    if(!cape) {
      yield* hillside(kit,plan,look);
      yield;
      // Only the quay and its occupants are within the hanging lamp's reach.
      look.localFirst=kit.indexCount;
      dockWorkers(kit,look);
      yield;
    } else look.localFirst=0;
    quayDetails(kit,plan,look);
    yield;
  }
  if (cape && detail) {
    // Use the four spare pools on the turns, just outside the handrail.
    const stairs=plan.walks[1];
    for (const i of [1,2,4,5]) {
      const [x,y,z]=stairs.points[i];
      const side=i===1 || i===4 ? -1 : 1;
      const postX=x+side*(stairs.width*.5+.2);
      lamp(kit,postX,y,z);
      look.lights.push(postX,y+2.68,z+.61,6.5);
    }
  } else if(!detail)look.lights.push(...new Array(16).fill(0));
  return kit.finish(plan.title,look);
}
