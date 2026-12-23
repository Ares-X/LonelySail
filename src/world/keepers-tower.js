import { TAU, scale3 } from '../core/math.js';
import { Globe } from './geography.js';
import { Islands, islHeightJ } from './coastlines.js';
import { northernTowers, towerState } from './northern-lighthouse-sites.js';
import { addShoreOilBurner, buildLighthouse, lighthouseLensY } from './lighthouse-mesh.js';
import { block, board, ironColour, limewash, masonry, post, shingles, stoneKinds } from './lighthouse-parts.js';
import { pearlFinish } from '../shaders/vessels.js';
import { vesselMaterial } from '../vessels/materials.js';
import { CampShore } from '../voyage/aboard.js';
import { Waves } from './waves.js';
import { S } from '../voyage/state.js';

// The Turnsail Basin light, the one northern tower a captain can enter. Metres from the tower's axis,
// x and z along the world axes, y from its foot: 0.35 m below the ground beside it.
const tower=northernTowers.find(tower=>tower.relight);
const [waterX,waterZ]=[Globe.dx(tower.water[0]-tower.x),tower.water[1]-tower.z], offing=Math.hypot(waterX,waterZ);
const seaward=[waterX/offing,waterZ/offing], floor=.35;
const along=(metres,aside=0)=>[seaward[0]*metres+seaward[1]*aside,seaward[1]*metres-seaward[0]*aside];

// Everything the walk ashore shares with the mesh.
export const keepersPlan={
  seaward, along, landing:166, gallery:18.4, ring:[1.52,1.84],
  shaft:2.56, lodge:{x0:1.5,x1:5.5,half:1.4}, door:[6.35,-.4], bench:{x0:5.62,x1:6.02,z0:.36,z1:1.32},
  posts:[[6.95,-1.32],[6.95,1.32]]
};

let shore;
export const keepersShore=()=>shore ||= Islands.worldLand.find(I=>I.id===tower.owner);
export function keepersGround(x,z) {
  keepersShore();
  return islHeightJ(shore,Globe.dx(tower.x-shore.x)+x,tower.z-shore.z+z);
}

const {rustedIron,cabinWick,cabinLeather}=vesselMaterial;

function addPorch(B) {
  // The ground falls away a little from the shaft to the porch.
  const yard=keepersGround(6.3,.8)-keepersGround(0,0)+floor, stone=masonry(stoneKinds.sandstone,.875,true);
  // Two flags for a step, the outer one sunk.
  block(B,[5.5,yard-.3,-1.02],[.44,0,0],[0,floor+.07-yard+.3,0],[0,0,1.24],limewash,stone);
  block(B,[5.95,yard-.32,-1.06],[.40,-.012,0],[.01,floor+.03-yard+.3,0],[0,0,1.30],limewash,stone);
  const {agedPaint}=vesselMaterial, sill=floor+.07;
  // Door frame, then five planks and two ledges that were painted once.
  for(const [z,seed] of [[-.94,201],[.03,202]]) board(B,[5.46,sill,z],[0,2.13,0],[0,0,.11],[.15,0,0],{seed,coat:.35,rub:.1});
  board(B,[5.46,2.48,-1.00],[0,0,1.20],[0,.13,0],[.16,0,0],{seed:203,coat:.35});
  for(let i=0;i<5;i++) board(B,[5.505,sill+.012*(i%3),-.828+.172*i],[0,2.02,0],[0,0,.166],[.036+.004*(i%2),0,0],{seed:210+i,coat:.66-.09*(i%3),rub:.12,material:agedPaint});
  for(const y of [.78,1.90]) {
    board(B,[5.543,y,-.80],[0,0,.80],[0,.13,0],[.028,0,0],{seed:220+y*10,coat:.55,rub:.1,material:agedPaint});
    block(B,[5.571,y+.04,-.86],[0,0,.60],[0,.052,0],[.010,0,0],ironColour,rustedIron);
  }
  // Ring latch on its plate.
  block(B,[5.54,1.24,-.10],[.010,0,0],[0,.18,0],[0,0,.075],ironColour,rustedIron);
  B.cyl([5.55,1.36,-.063],[5.60,1.36,-.063],.013,.013,7,ironColour,rustedIron,true);
  for(let i=0;i<10;i++) {
    const at=k=>[5.595,1.305+.052*Math.cos(k*TAU/10),-.063+.052*Math.sin(k*TAU/10)];
    B.cyl(at(i),at(i+1),.008,.008,5,ironColour,rustedIron);
  }
  // The watch book hangs on a nail by the door, under a little board that keeps the rain off.
  board(B,[5.50,1.77,.20],[0,0,.36],[.13,-.03,0],[0,.02,0],{seed:231,rub:.1});
  B.box(5.50,1.40,.26,5.545,1.71,.48,[.060,.034,.023],cabinLeather);
  B.box(5.507,1.408,.268,5.538,1.702,.487,[.36,.31,.22],2);
  B.cyl([5.522,1.70,.37],[5.505,1.765,.37],.004,.004,4,ironColour,rustedIron);
  // Lean-to roof on two posts, over the step and the bench.
  const eave=2.50, ridge=2.90, out=7.12, half=1.56;
  for(const [i,[x,z]] of keepersPlan.posts.entries()) {
    post(B,x,yard-.4,z,eave-.03,.115,241+i,{coat:.12,rub:.12});
    // A brace from each post to the plate.
    board(B,[x-.03,eave-.60,z-.01*Math.sign(z)],[0,.50,-.46*Math.sign(z)],[.06,0,0],[0,.05,.05*Math.sign(z)],{seed:245+i});
  }
  board(B,[6.89,eave-.06,-half-.06],[0,0,2*half+.12],[.12,0,0],[0,.12,0],{seed:250,rub:.05});
  for(const [i,z] of [-1.42,-.72,0,.72,1.42].entries()) board(B,[5.44,ridge-.09,z-.03],[out-5.42,eave-ridge+.02,0],[0,0,.06],[0,.085,0],{seed:255+i});
  shingles(B,{eave:[out+.07,eave+.03,-half-.05],along:[0,0,2*half+.10],up:[5.47-out-.07,ridge-eave+.02,0],seed:3301,row:.34,missing:.09});
  const {x0,x1,z0,z1}=keepersPlan.bench;
  for(let i=0;i<2;i++) board(B,[x0+.205*i,yard+.415,z0-.02*i],[0,0,z1-z0+.03*i],[.195,0,0],[0,.045,0],{seed:270+i,rub:.45,stock:.25});
  for(const z of [z0+.12,z1-.18]) board(B,[x0+.03,yard-.3,z],[0,.715,0],[x1-x0-.06,0,0],[0,0,.055],{seed:275+z,rub:.05});
  // A broom nobody came back for.
  board(B,[5.56,yard-.02,1.36],[.05,1.36,.06],[.028,0,0],[0,0,.028],{seed:281,rub:.5});
}

// Limewashed stones, so the keeper could walk down to the boat in the dark.
function addCairns(B) {
  const cairn=masonry(stoneKinds.sandstone,.25,true);
  for(let i=0;i<8;i++) {
    const [x,z]=along(16+19.5*i,i%2?1.7:-1.7), y=keepersGround(x,z)-keepersGround(0,0)+floor, turn=i*1.9;
    for(const [low,high,wide,narrow,shift] of [[-.35,.24,.39,.30,0],[.22,.43,.27,.20,.045],[.41,.56,.165,.085,-.03]]) {
      const dx=shift*Math.cos(turn), dz=shift*Math.sin(turn);
      B.cyl([x+dx,y+low,z+dz],[x+dx,y+high,z+dz],wide,narrow,9,scale3(limewash,.90+.05*(i%3)),cairn,true);
    }
  }
}

// Eight lights around the lantern. The two that face the open sea are broken until the captain sets new ones.
function addGlazing(B,whole) {
  const radius=1.255, low=18.72, high=20.44, at=(bay,t,y,r=radius)=>{
    const a=bay*TAU/8, b=a+TAU/8;
    return [r*(Math.cos(a)*(1-t)+Math.cos(b)*t),y,r*(Math.sin(a)*(1-t)+Math.sin(b)*t)];
  };
  for(let bay=0;bay<8;bay++) {
    for(const y of [low,high]) B.cyl(at(bay,0,y),at(bay,1,y),.022,.022,5,ironColour,rustedIron);
    if(whole || bay>1) {
      for(const t of [.31,.69]) B.cyl(at(bay,t,low),at(bay,t,high),.012,.012,5,ironColour,rustedIron);
      B.cyl(at(bay,0,19.97),at(bay,1,19.97),.012,.012,5,ironColour,rustedIron);
      continue;
    }
    // Slivers still held by the putty, and the stub of a glazing bar.
    B.cyl(at(bay,.31,low),at(bay,.33,18.99,radius+.03),.013,.011,5,ironColour,rustedIron,true);
    const pale=[.43,.41,.36], sliver=(a,b,c)=>{ B.tri(a,b,c,pale,pearlFinish.bronze); B.tri(a,c,b,pale,pearlFinish.bronze); };
    for(const [t0,t1,peak,height] of bay ? [[.07,.27,.10,.42],[.31,.47,.42,.17],[.60,.93,.90,.55]] : [[.07,.40,.09,.63],[.55,.70,.61,.15],[.77,.93,.91,.30]])
      sliver(at(bay,t0,low+.02),at(bay,t1,low+.02),at(bay,peak,low+height));
    sliver(at(bay,.66,high-.02),at(bay,.93,high-.02),at(bay,.92,high-.38));
  }
}

function furnish(state) {
  return B=>{
    addPorch(B); addCairns(B); addGlazing(B,state!=='dark');
    addShoreOilBurner(B,0,lighthouseLensY,0,.36,state==='lit'?cabinWick:rustedIron);
    // The last can of oil, empty, on its side behind the burner.
    if(state!=='lit') {
      B.cyl([-.62,18.86,-.66],[-.29,18.86,-.87],.115,.115,12,[.21,.19,.155],2,true);
      B.cyl([-.29,18.86,-.87],[-.21,18.86,-.92],.034,.026,8,[.21,.19,.155],2,true);
    }
  };
}

const meshes={};
export const keepersTower={
  tower,
  glazed:false,  // New glass is in, but the lamp is not lit yet: nothing is spent.
  night:0,       // Seconds of a night watched from ashore, while the voyage clock stands still.
  get lit() { return towerState(tower)==='relit'; },
  install(light,flash) {
    Object.defineProperties(light,{
      mesh:{get:()=>{
        const state=this.lit ? 'lit' : this.glazed ? 'glazed' : 'dark';
        return meshes[state] ||= buildLighthouse({furnish:furnish(state)});
      }},
      power:{value:()=>flash(S.simT+this.night)},
      // The burner stays alight between flashes. On the ground after dark the captain's own lantern is the nearer light.
      near:{value:()=>{
        const hand=CampShore.active && CampShore.place.lantern;
        if(hand && hand[3]>.02) return hand;
        return this.lit ? [Globe.dx(tower.x-Waves.originX),light.h+lighthouseLensY,tower.z-Waves.originZ,1] : null;
      }}
    });
  }
};
