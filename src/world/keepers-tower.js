import { TAU, scale3 } from '../core/math.js';
import { Globe } from './geography.js';
import { Islands, islHeightJ } from './coastlines.js';
import { northernTowers, towerState } from './northern-lighthouse-sites.js';
import { addShoreOilBurner, buildLighthouse, lighthouseLensY } from './landmarks.js';
import { coastMaterial, pearlFinish } from '../shaders/vessels.js';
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
  shaft:2.3, lodge:{x0:1.5,x1:5.5,half:1.4}, door:[6.35,-.4], bench:{x0:5.62,x1:6.02,z0:.36,z1:1.32},
  posts:[[6.95,-1.32],[6.95,1.32]]
};

let shore;
export const keepersShore=()=>shore ||= Islands.worldLand.find(I=>I.id===tower.owner);
export function keepersGround(x,z) {
  keepersShore();
  return islHeightJ(shore,Globe.dx(tower.x-shore.x)+x,tower.z-shore.z+z);
}

const {forgedIron,uprightBoard,towerPaint,paintedPlank,cabinWick,cabinLeather}=vesselMaterial;
const iron=[.047,.061,.061], limewash=[.82,.79,.69], timber=5;

function addPorch(B) {
  const oak=[.27,.205,.135], paint=[.088,.155,.150];
  // The ground falls away a little from the shaft to the porch.
  const yard=keepersGround(6.3,.8)-keepersGround(0,0)+floor;
  B.box(5.5,yard-.3,-1.02,6.32,floor+.07,.22,[.42,.38,.32],coastMaterial.quayStone);
  B.box(5.49,floor+.05,-.92,5.60,2.52,-.83,oak,timber); B.box(5.49,floor+.05,.03,5.60,2.52,.12,oak,timber);
  B.box(5.49,2.43,-.92,5.60,2.52,.12,oak,timber);
  B.box(5.50,floor+.07,-.83,5.55,2.43,.03,paint,uprightBoard);
  for(const y of [.86,1.98]) B.box(5.55,y,-.81,5.566,y+.055,-.24,iron,forgedIron);
  B.cyl([5.55,1.38,-.06],[5.62,1.38,-.06],.021,.021,7,iron,forgedIron,true);
  // The watch book hangs from a nail by the door.
  B.box(5.50,1.42,.18,5.535,1.72,.38,[.085,.050,.036],cabinLeather);
  // Lean-to roof on two posts, over the step and the bench.
  const eave=2.50, ridge=2.84, out=7.12, half=1.56, tar=[.115,.104,.088];
  for(const [x,z] of keepersPlan.posts) B.cyl([x,yard-.4,z],[x,eave,z],.058,.052,8,oak,timber);
  B.cyl([6.95,eave-.03,-half],[6.95,eave-.03,half],.052,.052,7,oak,timber,true);
  for(const z of [-1.32,0,1.32]) B.cyl([5.5,ridge-.07,z],[out-.04,eave-.05,z],.036,.036,6,oak,timber);
  B.quad([5.49,ridge,-half],[5.49,ridge,half],[out,eave,half],[out,eave,-half],tar,paintedPlank);
  B.quad([5.49,ridge-.03,half],[5.49,ridge-.03,-half],[out,eave-.03,-half],[out,eave-.03,half],scale3(oak,.7),paintedPlank);
  B.quad([out,eave-.03,-half],[out,eave,-half],[out,eave,half],[out,eave-.03,half],oak,timber);
  const {x0,x1,z0,z1}=keepersPlan.bench;
  B.box(x0,yard+.41,z0,x1,yard+.46,z1,scale3(oak,1.25),timber);
  for(const z of [z0+.10,z1-.16]) B.box(x0+.04,yard-.3,z,x1-.05,yard+.41,z+.06,oak,timber);
}

// Limewashed stones, so the keeper could walk down to the boat in the dark.
function addCairns(B) {
  for(let i=0;i<8;i++) {
    const [x,z]=along(16+19.5*i,i%2?1.7:-1.7), y=keepersGround(x,z)-keepersGround(0,0)+floor, turn=i*1.9;
    for(const [low,high,wide,narrow,shift] of [[-.35,.24,.39,.30,0],[.22,.43,.27,.20,.045],[.41,.56,.165,.085,-.03]]) {
      const dx=shift*Math.cos(turn), dz=shift*Math.sin(turn);
      B.cyl([x+dx,y+low,z+dz],[x+dx,y+high,z+dz],wide,narrow,7,scale3(limewash,.90+.05*(i%3)),towerPaint,true);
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
    for(const y of [low,high]) B.cyl(at(bay,0,y),at(bay,1,y),.022,.022,5,iron,forgedIron);
    if(whole || bay>1) {
      for(const t of [.31,.69]) B.cyl(at(bay,t,low),at(bay,t,high),.012,.012,5,iron,forgedIron);
      B.cyl(at(bay,0,19.97),at(bay,1,19.97),.012,.012,5,iron,forgedIron);
      continue;
    }
    // Slivers still held by the putty, and the stub of a glazing bar.
    B.cyl(at(bay,.31,low),at(bay,.33,18.99,radius+.03),.013,.011,5,iron,forgedIron,true);
    const pale=[.43,.41,.36], sliver=(a,b,c)=>{ B.tri(a,b,c,pale,pearlFinish.bronze); B.tri(a,c,b,pale,pearlFinish.bronze); };
    for(const [t0,t1,peak,height] of bay ? [[.07,.27,.10,.42],[.31,.47,.42,.17],[.60,.93,.90,.55]] : [[.07,.40,.09,.63],[.55,.70,.61,.15],[.77,.93,.91,.30]])
      sliver(at(bay,t0,low+.02),at(bay,t1,low+.02),at(bay,peak,low+height));
    sliver(at(bay,.66,high-.02),at(bay,.93,high-.02),at(bay,.92,high-.38));
  }
}

function furnish(state) {
  return B=>{
    addPorch(B); addCairns(B); addGlazing(B,state!=='dark');
    addShoreOilBurner(B,0,lighthouseLensY,0,.36,state==='lit'?cabinWick:forgedIron);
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
        return meshes[state] ||= buildLighthouse('unlit',furnish(state));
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
