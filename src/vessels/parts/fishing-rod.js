import { TorusGeometry } from 'three';
import { TAU, lerp, mix3, scale3, smooth } from '../../core/math.js';
import { addGeometry } from './to-mesh.js';
import { LACQUER, METAL, WINDING, addFishingReel, bar, brass, steel, turned } from './fishing-reel.js';

const CORK=15, cork=[.300,.168,.076];
export const BLANK_START=.27, TIP_DROP=.0085;
/* Butt and tip radii in metres, thread colours and, for whole cane, the spacing of its nodes. */
const builds={
  shore:   {butt:.0112,tip:.0021,cane:.235,silk:[.23,.040,.026],trim:[.52,.36,.10],guides:6},
  spinning:{butt:.0098,tip:.0019,silk:[.50,.37,.13],trim:[.05,.09,.10],guides:6},
  boat:    {butt:.0125,tip:.0030,silk:[.035,.070,.066],trim:[.54,.36,.11],guides:5,wheel:true},
  surf:    {butt:.0122,tip:.0023,silk:[.40,.075,.035],trim:[.55,.47,.30],guides:6},
  deep:    {butt:.0132,tip:.0032,silk:[.042,.038,.035],trim:[.52,.33,.10],guides:6,wheel:true},
};
export const hasWheelReel=id=>!!builds[id].wheel;

function handle(mesh) {
  // Butt cap, rear cork, reel seat with its two hoods, fore cork and the winding check.
  turned(mesh,[[0,-.302],[.0125,-.3015],[.0178,-.297],[.0192,-.288],[.0192,-.274],[.0180,-.2715]],[.028,.026,.024],0);
  turned(mesh,[[.0176,-.272],[.0190,-.266],[.0186,-.235],[.0168,-.190],[.0163,-.120],[.0168,-.060],[.0172,-.030],[.0156,-.022]],cork,CORK);
  turned(mesh,[[.0150,-.023],[.0146,.010],[.0146,.140],[.0150,.150]],[.115,.049,.024],LACQUER);
  for(const [z,s] of [[-.020,1],[.146,-1]])
    turned(mesh,[[.0150,z-s*.004],[.0170,z-s*.003],[.0174,z],[.0174,z+s*.012],[.0163,z+s*.018],[.0150,z+s*.019]],brass,METAL);
  turned(mesh,[[.0168,.121],[.0184,.122],[.0184,.133],[.0168,.134]],brass,METAL,{sides:48,flutes:24,depth:.05});
  turned(mesh,[[.0150,.150],[.0170,.154],[.0176,.172],[.0174,.205],[.0158,.238],[.0126,.258]],cork,CORK);
  turned(mesh,[[.0128,.2575],[.0138,.2590],[.0134,.2660],[.0112,.2690],[.0100,.2700]],brass,METAL);
}

/** Append one rod and its reel. Everything past BLANK_START bends with the blank. */
export function addFishingRod(mesh,{id,length},tint) {
  const {butt,tip,cane,silk,trim,guides,wheel}=builds[id], span=length-BLANK_START;
  const radius=z=>lerp(butt,tip,((z-BLANK_START)/span)**.86);
  handle(mesh);
  const rows=[],colors=[], sides=16;
  const ring=(z,r,col)=>{
    rows.push(Array.from({length:sides+1},(_,j)=>{const a=TAU*j/sides;return [r*Math.cos(a),r*Math.sin(a),z];}));
    colors.push(Array(sides+1).fill(col));
  };
  const steps=Math.ceil(span/.03), nodes=cane ? Array.from({length:Math.floor(span/cane)},(_,k)=>BLANK_START+.12+k*cane+.02*Math.sin(k*2.4)) : [];
  const stations=[...Array.from({length:steps+1},(_,i)=>lerp(BLANK_START+.0005,length,i/steps)),
    ...nodes.flatMap(z=>[-.007,-.003,0,.003,.007].map(d=>z+d))].filter(z=>z<=length).sort((a,b)=>a-b);
  for(const z of stations){
    const node=nodes.reduce((k,n)=>Math.max(k,1-smooth(0,.0065,Math.abs(z-n))),0);
    const tone=cane ? .92+.13*Math.sin(z*6.1)+.06*Math.sin(z*17) : 1;
    ring(z,radius(z)*(1+.13*node),mix3(scale3(tint,tone),scale3(tint,.34),.8*node));
  }
  mesh.grid(rows,colors,LACQUER);

  const wrap=(from,to)=>{
    const lift=z=>radius(z)+.0011;
    turned(mesh,[[radius(from),from],[lift(from),from+.0012],[lift(to),to-.0012],[radius(to),to]],silk,WINDING,{sides:16});
    for(const z of [from+.004,to-.004])turned(mesh,[[lift(z),z-.0016],[lift(z)+.0003,z],[lift(z),z+.0016]],trim,WINDING,{sides:16});
  };
  // Decorative winding ahead of the grip, then one under each foot of every guide.
  wrap(BLANK_START+.006,BLANK_START+.060);
  let first=null,last=null;
  for(let k=0;k<=guides;k++){
    const t=k/guides, z=k===guides ? length : BLANK_START+span*lerp(.17,1,t**.80), r=lerp(wheel?.0145:.0195,.0046,t**.72);
    const out=radius(z), eye=[0,k===guides ? -TIP_DROP : -(out+r+lerp(.013,.004,t)),z];
    const foot=lerp(.034,.013,t);
    addGeometry(mesh,new TorusGeometry(r,.0013,8,24).translate(...eye),steel,METAL);
    // A polished agate liner carries the line.
    addGeometry(mesh,new TorusGeometry(r-.0015,.0011,8,24).translate(...eye),[.30,.085,.036],LACQUER);
    if(k===guides)turned(mesh,[[tip+.0009,z-.022],[tip+.0013,z-.010],[tip+.0014,z+.001],[0,z+.0025]],steel,METAL,{sides:14});
    else for(const s of [-1,1]){
      const seat=[0,-out-.0006,z+s*foot];
      bar(mesh,[[[0,-out-.0006,z+s*(foot+.012)],.0022,.0007],[seat,.0024,.0009],
        [[0,lerp(seat[1],eye[1]+r,.55),z+s*foot*.45],.0013,.0013],[[0,eye[1]+r*.99,z],.0011,.0011]],steel,METAL,8);
      wrap(z+s*foot-(s>0?.004:.013),z+s*foot+(s>0?.013:.004));
    }
    if(last)bar(mesh,[[last,.00045,.00045],[eye,.00045,.00045]],[.40,.46,.37],0,5);
    else first=eye;
    last=eye;
  }
  return addFishingReel(mesh,wheel,first);
}
