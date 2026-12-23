import sceneLabels from '../../core/scene-identifiers.js';
import {harbourCrew} from './port/crew.js';
import {bench,handcart,shipwright,timberStack} from './port/joinery.js';
import {churchyard} from './port/churchyard.js';
import {fitHall} from './shore-hall.js';
import {portLightPool} from '../../voyage/aboard.js';
import {house} from './port/houses.js';
import {createParts,seeded,V} from './port/kit.js';
import {distantTimber,houses,limewash,saltAir,silverHouse} from './port/weathering.js';
import {bollard,cargo,lantern,winch} from './port/fittings.js';
import {glassFloat,fishBox,fishRack,gull} from './port/harvest.js';
import {hangingNet,canvasLoad,creel,tarpaulin} from './port/nets.js';
import {upperStreet,pine} from './port/upper-street.js';
import {ground} from '../../world/port-shores.js';
import {thrift} from './port/patina.js';
import {bridgeStores,quayStores} from './port/stores.js';
import {capeLanding,keeperFront} from './port/cape.js';
import {mooredDory} from './port/dory.js';
import {layDeck} from './port/boards.js';

const oak=0x74513a, trim=0x443935, stone=0x867e72, slate=0x414852;
// Material slots only. The voyage draws the packed geometry with its own sky.
const slots=Object.fromEntries(['oak','deck','rock','moss','iron','plain','cloth','fire','pane'].map(name=>[name,{name}]));

function market({box,hip,post},w,d,h,detail) {
  hip(slate,0,h+.9,-d/2,w+.84,1.8,d+.86);
  for(const u of [-1,0,1])for(const v of [-.32,.32-d]) {
    const x=u*(w/2-.27);
    post(oak,x,h/2,v,.27,h,.27);
    if(detail)for(const s of [-1,1]) box(trim,x+s*.39,h-.48,v,.12,1.22,.14,-s*.65);
  }
  for(const z of [0,-d])box(trim,0,h-.12,z,w+.27,.29,.33);
  if(!detail)return;
  for(const x of [-3,0,3]) {
    box(oak,x,.84,-1,2.68,.13,1.44);
    for(const s of [-1,1])box(trim,x+s,.4,-1,.14,.8,1.21);
    box(0x9e815b,x,1.03,-1,2,.26,1);
    for(let i=-3;i<=3;i++)post(0xa2b7b9,x+.24*i,1.21,-1,.145,.84,.14,0,i*.07,1.56);
  }
}

function silhouette({box,roof},lot,rise,tile) {
  const {width:w,depth:d,eaves:h,paint}=lot;
  box(paint,0,h/2,-d/2,w,h,d);
  roof(paint,0,h+rise/2,-d/2,w,rise,d);
  const a=Math.atan2(rise,w/2);
  for(const s of [-1,1]) {
    box(tile,s*w/4,h+rise/2,-d/2,Math.hypot(w/2,rise)+.79,.19,d+.85,-s*a);
    for(let i=0;i<(h>5.5?2:1);i++) {
      box(trim,s*w*.21,1.52+i*3,.06,1.31,1.52,.18);
      box(null,s*w*.21,1.52+i*3,.17,1.1,1.28,.07);
    }
  }
  box(stone,-w*.21,h+rise-.29,-d*.61,.77,2.08,.81);
}

function watch({box,hip,post},d,detail) {
  box(0xc3b69b,0,8.97,-d/2,2.62,1.9,2.36);
  for(const u of [-.84,0,.84])box(null,u,9.23,-d/2+1.2,.65,.87,.07);
  hip(slate,0,10.47,-d/2,3.25,1.15,3.05);
  post(oak,0,11.91,-d/2,.105,3.3,.105);
  box(0x98513c,.76,13.02,-d/2,1.6,.75,.09,-.14);
  if(!detail)return;
  box(oak,-3.45,1.54,.24,1.28,1.29,.19);
  for(const [x,y,r] of [[-3.76,1.6,.1],[-3.3,1.44,-.16],[-3.04,1.62,.04]])
    box(0xd5c298,x,y,.35,.32,.64,.03,r);
}

// Store only the transformed endpoints, so awnings and sloping eaves
// keep their own width, scale and heading after the meshes are packed.
function collectRunoff(K,look) {
  K.runoff=(frame,a,b)=>{
    for(const p of [a,b]) look.gutters.push(...frame.localToWorld(V(...p)).toArray());
  };
}

// The light is just outside the glass, so the sill and the wall around
// it catch the spill. One emitter per lit opening, not per glass panel.
function addHouse(kit,root,look) {
  kit.include(root);
  if(!look.lightSources)return;
  root.traverse(bay=>{
    if(bay.name!==sceneLabels['latticed-window'] ||
       !bay.children.some(c=>c.geometry?.attributes.opening))return;
    const p=V(0,0,.64).applyMatrix4(bay.matrixWorld);
    look.lightSources.push([p.x,p.y,p.z,1.85]);
  });
}

export function building(kit,lot,i,detail,look) {
  if(look.home && lot.stone)lot={...lot,paint:limewash(lot.paint)};
  const {place,box}=kit;
  const {at:[x,y,z],width:w,depth:d,eaves:h,kind,yaw,name}=lot;
  place(x,y,z,yaw);
  box(stone,0,-.42,-d/2,w+.21,1.02,d+.19);
  if(kind==='market')return market(kit,w,d,h,detail);
  const rise=kind==='shop'?2.62:kind==='shed'?(name===sceneLabels['shore-chandler']?2.56:2.04):w*(.34+.08*Math.sin(2.41*x+.39*z));
  const style=i%3===1?0x786356:0x69686a;
  const years=name===sceneLabels['shore-chandler']?silverHouse:houses[i%5];
  if(detail) {
    // The cape keeps its present timber until the quay has been approved (#1452).
    const K=createParts(slots,seeded(154+i),look.home && saltAir(911+i,years));
    K.lightPoints=[];
    const root=K.group(null,name);
    if(kind==='shop' || name===sceneLabels['shore-chandler'])collectRunoff(K,look);
    if(look.hall && (lot.hall || name===sceneLabels['shore-tavern'] || name===sceneLabels['shore-sail-dyer'])) {
      const hall=K.group(root,name,x,y,z,yaw);
      fitHall(K,hall,lot,look.hall.scene,rise);
      addHouse(kit,root,look);
      if(kind!=='home')look.flues.push(...K.anchors[0].getWorldPosition(V()).toArray());
      return;
    }
    const end=kind==='shop'?'west':name===sceneLabels['shore-chandler']?'east':null;
    const shell=!!end && !!look.hall;
    const front=house(K,root,{...lot,rise,style,shell,route:'code',stone:lot.stone||name===sceneLabels["lighthouse-keepers-cottage"]||name===sceneLabels["harbor-office"]});
    if(shell)fitHall(K,front,lot,look.hall.scene,rise,end);
    if(kind==='shop')bench(K,front,.52,.096,2.27);
    if(name===sceneLabels["harbor-office"]) {
      bench(K,front,1.86,.06,.54);
      handcart(K,front,2.58,.053,4.41);
    }
    if(name===sceneLabels["lighthouse-keepers-cottage"])keeperFront(K,front,w);
    if(name===sceneLabels["shipwrights-workshop"]) {
      K.lightPoints=[];
      shipwright(K,front);
      timberStack(K,root);
    }
    addHouse(kit,root,look);
    const stack=K.anchors.find(a=>a.name===sceneLabels['flue']);
    if(stack && (kind!=='home'||i%3===0))look.flues.push(...stack.getWorldPosition(V()).toArray());
    if(name===sceneLabels["shipwrights-workshop"])look.lightSources.push(...lampPoints(K));
  } else {
    const tile=i%3===1?0x5b4840:slate;
    if(look.home)silhouette(kit,{...lot,paint:lot.stone||kind==='market'?lot.paint:distantTimber(lot.paint,years)},rise,distantTimber(tile,houses[4]));
    else silhouette(kit,lot,rise,tile);
  }
  if(name===sceneLabels["harbor-office"])watch(kit,d,detail);
  if(!detail)return;
}

// Both poses are relative to the berth, like the baked points. The head
// overrides its parent's joint, while boots and the climber stay planted.
export function dockWorkers(kit,look) {
  const K=createParts(slots,seeded(472));
  K.animated=[];
  const poses=new Float32Array(6*16);
  K.bindPose=(body,head)=>{
    const joint=K.animated.length*2;
    body.traverse(o=>{o.userData.joint=joint+1;});
    head.traverse(o=>{o.userData.joint=joint+2;});
    return (chest,gaze)=>{
      chest.toArray(poses,joint*16);
      gaze.toArray(poses,(joint+1)*16);
    };
  };
  const root=K.group(null,sceneLabels["ashore"]);
  const crew=harbourCrew(K,root,{
    porter:[23.22,2.025,-52.62],buyer:[26.16,2.10,-60.1],
    vendor:[27.29,2.10,-60.49],climber:[23.16,2.09,-66.5]
  });
  const feet=crew.children.map(o=>[o.position.x,o.position.y,o.position.z,1]).flat();
  kit.include(root,true);
  // Only keep the animation curves and matrices, not the source meshes.
  const animate=K.animated;
  look.crew={poses,feet,update:t=>{for(const fn of animate)fn(t);}};
}

// Quarried fronts break the long cut below the houses. The downhill side
// gets a guard rail; the opening at the other end faces the adjoining stair.
function terrace(K,g,{at:[x,y,z],width,yaw}) {
  const sill=K.group(g,sceneLabels["stone-platform"],x,y,z,yaw);
  const side=yaw>0?-1:1;
  const w=width+.35;
  K.box(sill,'rock',0x887d6e,0,-1.5,1.48,w,3.12,3.12);
  const n=Math.ceil(w/.89);
  for(let i=0;i<n;i++) {
    K.box(sill,'rock',0xb3a691,((i+.5)/n-.5)*w,.057,2.9,w/n-.015,.24,.55,
      [0,K.rand(-.02,.02),0],K.rand(.65,1.09));
  }
  const rail=w*.62;
  for(let i=0;i<=3;i++) {
    const u=side*(w*.46-rail*i/3);
    K.box(sill,'oak',trim,u,.56,2.89,.138,1.01,.14);
  }
  for(const h of [.52,.94])
    K.box(sill,'oak',oak,side*(w*.46-rail/2),h,2.89,rail+.22,.097,.113);
  cargo(K,sill,side*(w*.42),.06,.8,x*.17,'code',yaw>0?'barrel':'crate');
}

function lampPoints(K,threshold=2) {
  return K.lightPoints.filter(({energy})=>energy>threshold).map(({at,energy})=>{
    at.updateWorldMatrix(true,false);
    const e=at.matrixWorld.elements;
    return [e[12],e[13],e[14],energy];
  });
}

export function* hillside(kit,plan,look) {
  const K=createParts(slots,seeded(834));
  const g=K.group(null,sceneLabels["hillside-town"]);
  K.lightPoints=[];
  for(const {flight} of plan.walks)if(flight)upperStreet(K,g,flight);
  for(const [x,d,h] of [
    [-24,134,6],[-22,137,8],[-35,141,5],[4,86,5],[6,88,6.7],[44,97,8],[46,99,4.8],[12,122,7],[9,124,6],
    [35,117,6],[33,121,9],[-43,111,7],[-45,113,9],[-14,103,5],
    [-40,132,7],[-42,134,8],[-16,146,8],[-5,154,7],[27,157,9]
  ])pine(K,g,x,d,h,K.rand,ground('home',x,-d));
  for(const lot of plan.lots)if(lot.at[1]>2 && lot.at[1]<14)terrace(K,g,lot);
  for(const [x,z,type] of [[-30.86,-105,'barrel'],[-30.1,-104.7,'crate'],
    [-12.1,-66.7,'crate'],[-4.42,-67.3,'barrel'],[-4.93,-66.5,'crate'],[26.74,-63.8,'barrel'],[27.4,-63.7,'barrel']])
    cargo(K,g,x,z<-100?5.66:2.05,z,x*.37,'code',type);
  // The lower forecourt and short side walls catch the light at the
  // mouth of the east lane, where the grass previously reached the doors.
  K.box(g,'rock',0x807669,-27,5.49,-103,10.45,.34,8.04);
  for(const side of [-1,1]) {
    for(let i=0;i<4;i++) {
      const x=-27+side*(2.8+i*.94);
      K.box(g,'rock',0x988c7d,x,5.86,-107.6,.95,.89,1.29);
      K.box(g,'rock',0xb4a99a,x,6.34,-107.6,.93,.17,1.4,[0,K.rand(-.03,.03),0]);
    }
    cargo(K,g,-27+side*3.05,5.66,-106.45,side*.4,'code','bucket');
    cargo(K,g,-27+side*3.74,5.66,-106.43,side*.1,'code','barrel');
  }
  fishRack(K,g,-30.92,6.43,-107.63);
  cargo(K,g,-23.82,6.43,-107.52,-.22,'code','crate');
  for(let j=0;j<12;j++) {
    const side=j%2===1?1:-1;
    thrift(K,g,-27+side*K.rand(3.68,5.08),6.42,K.rand(-107.9,-107.17),K.rand(.18,.41),j+286);
  }
  kit.include(g);
  const street=lampPoints(K,0);
  look.lightSources.push(...street);
  yield;
  const ridge=K.group(null,sceneLabels["hilltop"]);
  K.lightPoints=[];
  churchyard(K,ridge);
  kit.include(ridge);
  look.lightSources.push(...lampPoints(K));
  look.lights.push(...street.filter(p=>p[3]>2).flat());
  look.seaLights=look.lights;
}

export function quayDetails(kit,plan,look) {
  const K=createParts(slots,seeded(642),look.home && saltAir(643));
  K.lightPoints=[];
  const g=K.group(null,sceneLabels["quay"]);
  if(plan.tower) {
    capeLanding(K,g,plan);
  } else {
    const bridge=plan.walks[0];
    const [x,y,start]=bridge.points[1];
    const deck=K.group(g,sceneLabels["gangway"],x,y+.025,0);
    const lip=-55.32;
    layDeck(K,deck,0,(start+lip)/2,bridge.width,start-lip,false,true);
    const apron=K.group(g,sceneLabels["shopfront-platform"],x,y+.10,0);
    layDeck(K,apron,0,(lip-65.12)/2,21,lip+65.12,false,true);
    for(const u of [-1,1]) {
      // Leave a boarding gap by the skiff, with the line ending on its own post.
      const posts=u>0?[bridge.posts[0],-46.58,...bridge.posts.slice(1)]:bridge.posts;
      for(const [j,z] of posts.entries()) {
        const q=u*1.44;
        bollard(K,deck,q,z,1.02);
        if(j && !(u>0 && j===1))K.rope(deck,0x99734e,[[q,.81,z],[q,.56,(z+posts[j-1])/2],[q,.81,posts[j-1]]],.029);
      }
    }
    const hook=K.group(deck,sceneLabels["hanging-lantern-bracket"],-1.46,0,-46.50);
    K.box(hook,'oak',0xa48866,0,1.26,0,.16,2.78,.16);
    K.box(hook,'oak',0x9c876f,.35,2.36,0,1.13,.13,.13);
    K.beam(hook,0x9a8366,[0,1.81,0],[.58,2.36,0],.086);
    const fly=K.group(hook,sceneLabels["rain-awning"],0,0,0);
    fly.scale.set(.74,.636,.57);
    collectRunoff(K,look);
    tarpaulin(K,fly);
    K.runoff(hook,[-.21,2.30,.065],[.91,2.30,.065]);
    hangingNet(K,hook,.01,2.07,.113,.32,.38);
    K.rope(hook,0x97754c,[[.33,2.07,.16],[.32,2.28,.092],[.31,2.40,0]],.011);
    for(let j=0;j<5;j++)K.hoop(hook,'plain',0x917451,0,1.77+.025*j,0,.116,.016);
    lantern(K,hook,.55,1.68,0,1).scale.setScalar(.88);
    K.rope(hook,0x514339,[[.55,2.02,0],[.53,2.19,0],[.55,2.35,0]],.018);
    // Keep the laden side of the pier clear of the walk down its centre.
    cargo(K,deck,-1.1,.02,-45.42,.12,'code','crate').scale.setScalar(.64);
    fishBox(K,deck,-1.1,.308,-45.42,.13).scale.setScalar(.71);
    const load=K.group(deck,sceneLabels["rain-awning"],-1.03,.01,-47.24,1.42);
    load.scale.set(.74,1.00,.89);
    canvasLoad(K,load,0,0,0);
    creel(K,deck,-1.23,.735,-47.28,.34).scale.set(.85,.66,.82);
    glassFloat(K,deck,-1.23,1.008,-47.28,.153);
    creel(K,deck,-.67,.015,-47.99,-.21).scale.set(.92,1.08,.92);
    creel(K,deck,1.13,.012,-51.45,-.32).scale.set(.82,1.08,.85);
    K.rope(deck,0x937149,[[.8,.046,-48.3],[.62,.044,-48.14],[.71,.043,-47.96],[1.12,.052,-48.04],[1.45,.19,-47.68],[1.55,.72,-47.64]],.022);
    K.box(deck,'oak',0x694732,1.18,.06,-46.95,.42,.11,.43);
    lantern(K,deck,1.18,.36,-46.95,1);
    bollard(K,deck,3.47,-56.28,1.07);
    gull(K,deck,3.47,1.07,-56.28);
    winch(K,g,31.55,2,-56,.12).scale.setScalar(1.31);
    hangingNet(K,g,19.1,4.72,-62.8,2.7,1.04);
    canvasLoad(K,g,21,2.11,-57.46);
    glassFloat(K,g,21.36,3,-57.56);
    fishBox(K,g,21.47,2.15,-56.56,.15);
    // Landed catch below the drying rack; leave the bench and door clear.
    fishBox(K,g,16.66,2.11,-62.72,-.17).scale.setScalar(.71);
    // A lamp hangs over the scales. Keep the support independent of the
    // asynchronously loaded crates. The other lamp stands on the bench.
    const market=K.group(g,sceneLabels["fish-drying-rack"],14.36,2.11,-62.39,.14);
    K.box(market,'oak',oak,0,.92,0,.103,1.84,.11);
    K.box(market,'oak',oak,.34,1.77,0,.94,.097,.09);
    K.beam(market,oak,[0,1.24,0],[.48,1.77,0],.068);
    K.lightPoints=[];
    lantern(K,market,.68,1.421,0,.76,2.92);
    lantern(K,g,19.02,2.745,-63.67,.69,2.18);
    const stallLights=lampPoints(K);
    creel(K,g,14.04,2.11,-62.73,.1);
    creel(K,g,21.66,2.11,-63.48,-.34).scale.set(1.12,1.24,1.12);
    for(const [j,u] of [27,32,35,46].entries()) {
      cargo(K,g,u,2.11,-62.3+.4*Math.cos(j),j*.3,'code');
      cargo(K,g,u+.73,2.11,-61.9,.17,'code',j%2?'crate':'coil');
    }
    winch(K,g,45,2,-56,-.37);
    // Timber rubbing piles below the stone coping, behind the hull.
    for(const u of [26.05,28.78,31.54,34.23]) {
      K.cyl(g,'oak',0x79634e,u,.57,-54.56,.144,.173,2.98,10);
      for(const h of [.34,1.75])K.cyl(g,'iron',0x49423a,u,h,-54.56,.169,.171,.11,10);
    }
    const [tieX,tieY,tieZ]=plan.dory.ties[1];
    bollard(K,g,tieX,tieZ,tieY+.22);
    lantern(K,g,tieX,tieY+.38,tieZ,.7);
    // Berth cargo retains its nearest physical wick when the visitor turns.
    look.quayLights=[...look.lights.slice(0,32),...stallLights.flat(),tieX,tieY+.38,tieZ,3.1];
    if(portLightPool)look.lightPool=portLightPool(look.quayLights,look.lightSources);
    look.dory=mooredDory(K,g,plan.dory);
    bridgeStores(K,deck);
    quayStores(K,g);
  }
  kit.include(g);
}
