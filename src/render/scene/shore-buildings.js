import {harbourCrew} from './port/crew.js';
import {house} from './port/houses.js';
import {createParts,seeded} from './port/kit.js';
import {bollard,cargo,lantern,winch} from './port/fittings.js';
import {glassFloat,fishBox,gull} from './port/harvest.js';
import {hangingNet,canvasLoad,tarpaulin} from './port/nets.js';
import {layDeck} from './port/boards.js';

const oak=0x74513a, trim=0x443935, stone=0x867e72, slate=0x414852;
// Material slots only. The voyage draws the packed geometry with its own sky.
const slots=Object.fromEntries(['oak','deck','rock','moss','iron','plain','cloth','fire','pane'].map(name=>[name,{name}]));

export function bench({box},x,y,z) {
  for(const s of [-1,1])box(trim,x+s*.77,y+.24,z,.13,.48,.45);
  box(oak,x,y+.5,z,2,.11,.5);
  box(oak,x,y+.86,z-.22,2,.32,.1);
}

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

export function building(kit,lot,i,detail) {
  const {place,box,post}=kit;
  const {at:[x,y,z],width:w,depth:d,eaves:h,kind,yaw,name}=lot;
  place(x,y,z,yaw);
  box(stone,0,-.42,-d/2,w+.21,1.02,d+.19);
  if(kind==='market')return market(kit,w,d,h,detail);
  const rise=kind==='shop'?2.17:kind==='shed'?2.04:w*(.29+.04*(i%3));
  const style=i%3===1?0x786356:0x69686a;
  if(detail) {
    const K=createParts(slots,seeded(154+i));
    K.lightPoints=[];
    const root=K.group(null,name);
    house(K,root,{...lot,rise,style,route:'code',stone:name==='守灯人小屋'||name==='港务处'});
    kit.include(root);
  } else silhouette(kit,lot,rise,i%3===1?0x5b4840:slate);
  if(name==='港务处')watch(kit,d,detail);
  if(!detail)return;
  if(kind==='shop')bench(kit,.52,0,2.27);
  if(name==='守灯人小屋') {
    bench(kit,1.47,0,1.05);
    for(let j=0;j<12;j++)post(j%2?oak:trim,3-j%4*.22,.11+Math.floor(j/4)*.2,.85,.21,.98,.21,0,0,Math.PI/2);
  }
  if(name==='船匠铺') {
    for(const v of [2.2,4.2]) {
      box(trim,2.6,.28,v,3.3,.22,.24);
      for(const s of [-1,1])box(oak,2.6+s*1.15,.71,v,.18,1.27,.21,-s*.48);
    }
    for(let j=0;j<7;j++) {
      const t=(j-3)/3;
      box(j%2?oak:0x926746,2.6,.92+.37*t*t,3.22+t*1.54,2.4-.99*t*t,.2,.46);
    }
  }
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
  const root=K.group(null,'岸上');
  const crew=harbourCrew(K,root,{
    porter:[23.04,2.10,-55.65],buyer:[26.16,2.10,-60.1],
    vendor:[27.29,2.10,-60.49],climber:[23.16,2.09,-66.5]
  });
  const feet=crew.children.map(o=>[o.position.x,o.position.y,o.position.z,1]).flat();
  kit.include(root,true);
  // Only keep the animation curves and matrices, not the source meshes.
  const animate=K.animated;
  look.crew={poses,feet,update:t=>{for(const fn of animate)fn(t);}};
}

export function quayDetails(kit,plan) {
  const K=createParts(slots,seeded(642));
  K.lightPoints=[];
  const g=K.group(null,'码头');
  if(plan.tower) {
    // Thin wet wearing course on the existing, surveyed gangway. Keep
    // the original bearers, tidal piles, handrails and collision geometry.
    const {points,width}=plan.walks[0];
    const [[,y,z],[end]]=points;
    const start=-25.1;
    const deck=K.group(g,'栈桥面',(start+end)/2,y+.035,z,Math.PI/2);
    layDeck(K,deck,0,0,width,start-end,false,true);
    lantern(K,g,-28,4.41,15.11,1.09);
    cargo(K,g,-89,19.38,64,-.23,'code');
    cargo(K,g,-84,19.38,64,-.15,'code','bucket');
  } else {
    const bridge=plan.walks[0];
    const [x,y,start]=bridge.points[1];
    const deck=K.group(g,'接桥',x,y+.025,0);
    const lip=-55.32;
    layDeck(K,deck,0,(start+lip)/2,bridge.width,start-lip,false,true);
    const apron=K.group(g,'铺前木台',x,y+.10,0);
    layDeck(K,apron,0,(lip-65.12)/2,21,lip+65.12,false,true);
    for(const u of [-1,1]) {
      const posts=[-47.65,-50.34,-53.1,-55.67,-58.16,-60.5];
      for(const [j,z] of posts.entries()) {
        const q=u*1.44;
        bollard(K,deck,q,z,1.02);
        if(j)K.rope(deck,0x99734e,[[q,.81,z],[q,.56,(z+posts[j-1])/2],[q,.81,posts[j-1]]],.034);
      }
    }
    const hook=K.group(deck,'挂灯架',-1.46,0,-51.16);
    K.box(hook,'oak',0xa48866,0,1.33,0,.16,2.9,.16);
    K.box(hook,'oak',0x9c876f,.35,2.55,0,1.13,.13,.13);
    K.beam(hook,0x9a8366,[0,1.98,0],[.49,2.53,0],.086);
    const fly=K.group(hook,'防雨篷',0,0,0);
    fly.scale.set(.69,.72,.79);
    tarpaulin(K,fly);
    hangingNet(K,hook,.01,2.27,.113,.32,.35);
    K.rope(hook,0x97754c,[[.33,2.27,.16],[.32,2.47,.092],[.31,2.61,0]],.011);
    for(let j=0;j<5;j++)K.hoop(hook,'plain',0x917451,0,1.77+.025*j,0,.116,.016);
    lantern(K,hook,.49,2.09,0,.72);
    K.rope(hook,0x514339,[[.49,2.38,0],[.47,2.51,0],[.49,2.57,0]],.018);
    cargo(K,deck,-1.11,.02,-51.86,.12,'code','crate').scale.setScalar(.79);
    fishBox(K,deck,-1.13,.38,-51.86,.13).scale.setScalar(.74);
    cargo(K,deck,-1.14,.01,-52.72,.24,'code');
    glassFloat(K,deck,-1.14,1.12,-52.72,.18);
    cargo(K,deck,-.82,.02,-51.19,.15,'code','coil');
    K.rope(deck,0x99734e,[[-.82,.12,-51.19],[-.53,.04,-51.01],[-.36,.04,-51.36],[-.57,.04,-51.72]],.021);
    K.box(deck,'oak',0x694732,1.18,.06,-53.98,.42,.11,.43);
    lantern(K,deck,1.18,.36,-53.98,.8);
    cargo(K,deck,.94,.02,-55.11,.04,'code','coil');
    bollard(K,deck,3.47,-56.28,1.07);
    gull(K,deck,3.47,1.07,-56.28);
    winch(K,g,28.1,2,-56,.12);
    hangingNet(K,g,19.1,4.72,-62.8,2.7,1.04);
    canvasLoad(K,g,21,2.11,-57.46);
    glassFloat(K,g,21.36,3,-57.56);
    fishBox(K,g,21.47,2.15,-56.56,.15);
    for(const [j,u] of [15,20,22,27,32,35,46].entries()) {
      cargo(K,g,u,2.11,-62.3+.4*Math.cos(j),j*.3,'code');
      cargo(K,g,u+.73,2.11,-61.9,.17,'code',j%2?'crate':'coil');
    }
    winch(K,g,45,2,-56,-.37);
  }
  kit.include(g);
}
