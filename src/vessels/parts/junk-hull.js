import { BufferAttribute, BufferGeometry, ExtrudeGeometry, Shape, Vector2 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, clamp, lerp, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { addGeometry } from './to-mesh.js';
import { shapedTimber } from './timber.js';
import { addBoard, boardCut, buttedStations, chalk, chance, cinnabar, grown, hardwood, lampblack, sawn, wander } from './aged-timber.js';

const white=[1,1,1];
const {agedPlanking,agedDeck,agedTimber,agedPaint,rustedIron}=vesselMaterial;
export const oiled=newness=>grown(hardwood,newness);
// Strakes from the garboard to the sheer, as shares of the moulded girth.
const levels=[0,.13,.25,.36,.46,.55,.64,.72,.80,.873,.94,1];
// Carvel planks: [proud of the moulded shell in metres, share of the plank's width]. The seam between two is payed with lime and oil.
const plank=[[-.02,0],[.001,0],[.010,.05],[.014,.20],[.014,.80],[.010,.95],[.001,1],[-.02,1]];
// The two wales are split logs, left round.
const wale=[[-.004,0],[.020,.03],[.040,.22],[.050,.5],[.040,.78],[.020,.97],[-.004,1]];
const bulwark=[[-.052,0],[-.003,0],[.004,.05],[.005,.95],[-.003,1],[-.052,1]];
const rail=[[-.092,-.012],[.030,-.012],[.040,.004],[.038,.034],[.018,.046],[-.076,.044],[-.092,.030]];
// Lateral share of a deck board and depth below the walking surface.
const deckBoard=[[-.5,-.03],[.5,-.03],[.5,-.012],[.482,-.012],[.476,-.004],[.44,0],[-.44,0],[-.476,-.004],[-.482,-.012],[-.5,-.012]];
// Rise, station and half-width of the great scarfed stem.
const stem=[[.86,4.54,.13],[1.36,4.73,.14],[1.98,4.85,.103],[2.48,5.0,.077]];

/** Run a section along the ship between two stations. at(offset,share,z) returns the point and its history. Its butts sink into their seams. */
function run(mesh,section,{from,to,side,seed,spacing=.2,butts=[true,true]},at,material=agedPlanking) {
  const knots=buttedStations(to-from,spacing), last=knots.length-1;
  addGeometry(mesh,shapedTimber({section,steps:last,frame:(offset,share,t)=>{
    // Stations run aft to forward on the port-hand mould only, which keeps the faces outward on both sides.
    const n=Math.round((side>0?t:1-t)*last), z=lerp(from,to,knots[n]);
    const sunk=n===0&&butts[0] || n===last&&butts[1];
    const {point,history,across=share}=at(offset,share,z);
    if(sunk){ point[0]-=side*.006; history[1]=-.8; }
    return {point,tint:history,cut:boardCut(seed,z,across,offset)};
  }}),white,material);
}

function strakes(mesh,hull,side,half) {
  for(let band=0;band<levels.length-1;band++){
    const jog=.3*wander(band*2.7,side+3);
    const cuts=[-half,...(band%2?[-1.7+jog,1.5-jog]:[-2.9+jog,.2+.3*side+jog,3.0-jog]),half-.004];
    for(let k=0;k<cuts.length-1;k++){
      const seed=13*(band*4+k)+(band*5+k*4+(side>0?7:0))%13+(side>0?700:0);
      const fresh=chance(seed*.83+2)>.88 && band>4, stock=fresh?.80:.05+.35*chance(seed);
      const proud=(fresh?.004:0)+.002*wander(seed*.37,5), oil=clamp((band<5?1:.86-.09*(band-5))+.2*wander(seed*.71,2),0,1);
      run(mesh,plank,{from:cuts[k],to:cuts[k+1],side,seed,butts:[k>0,k<cuts.length-2]},(offset,f,z)=>{
        const s=lerp(levels[band],levels[band+1],f), fine=smooth(0,.45,hull.halfBeam(z))*smooth(0,.14,s);
        const point=hull.section(0,z,s,side,(offset+(offset>0?proud+.003*wander(z*1.3,seed+2):0))*fine);
        const corner=f===0||f===1?.75:f===.05||f===.95?.12:0;
        const knocked=.5*smooth(2.6,3.9,z)*smooth(5,8,band)+.35*smooth(.1,.7,wander(z*.9,seed+4));
        return {point,history:[fresh?.2:oil,knocked*(1-corner)-corner,oiled(stock)]};
      });
    }
  }
  // Two wales stiffen the topsides and take every quay she lies against.
  for(const [level,girth,scale] of [[.865,.082,1],[.60,.060,.8]])for(const [k,[from,to]] of [[0,[-half,.6*side]],[1,[.6*side,half-.02]]]){
    const seed=910+k*13+(side>0?26:0)+Math.round(level*100);
    run(mesh,wale,{from,to,side,seed,spacing:.16,butts:[k>0,k<1]},(proud,f,z)=>{
      const nose=smooth(.02,.05,proud), bite=nose*(.013*smooth(.1,.9,wander(z*1.9,seed))+.005*wander(z*7.1,seed+1));
      const along=1-Math.min(1,(z/half)**2);
      return {point:hull.section(0,z,level+(f-.5)*girth,side,.012*smooth(0,.45,hull.halfBeam(z))+(scale*proud-bite)*smooth(0,.3,hull.halfBeam(z))),
        history:[.75-.6*nose,nose*(.35+.45*along+.3*wander(z*1.4,seed+3))-(f<.05||f>.95?.7:0),oiled(.12)]};
    });
  }
}

/** Point on the bulwark's outer face: v runs 0 at the deck edge to 1 under the rail. */
export const bulwarkFace=(hull,height)=>(side,z,v,relief=0)=>
  [side*(hull.halfBeam(z)*(.99+.025*v)+relief),hull.deck(z)-.04+v*height(z),z];

function bulwarks(mesh,hull,height,side,half) {
  const face=bulwarkFace(hull,height);
  const courses=[[0,.40,agedPlanking,.55],[.40,.71,agedPaint,.88],[.71,1,agedPlanking,.42]];
  courses.forEach(([lo,hi,material,coat],band)=>{
    const jog=.25*wander(band*3.1,side+8), cuts=[-half,-2.6+.8*band+jog,.9-.5*band+jog,2.9+jog,half-.004];
    for(let k=0;k<4;k++){
      const seed=1500+13*(band*4+k)+(band*5+k*3)%13+(side>0?200:0), paint=material===agedPaint;
      const renewed=band===2&&k===1&&side>0 || paint&&k===2&&side<0, stock=renewed?.85:.10+.3*chance(seed);
      run(mesh,bulwark,{from:cuts[k],to:cuts[k+1],side,seed,spacing:.24,butts:[k>0,k<3]},(offset,f,z)=>{
        const inward=offset<-.01, fine=smooth(0,.18,hull.halfBeam(z)), chipped=f>.9&&!inward&&band<2?-.02*Math.max(0,wander(z*5.3,seed+3)):0;
        const point=face(side,z,lerp(lo,hi,f)+chipped,(offset+(inward?0:.004*wander(z*1.1,seed)))*fine);
        const edge=f===0||f===1?.7:0;
        return {point,history:[renewed?.08:inward?.35:coat+.12*wander(z*.8,seed+1),(inward?.1*wander(z*2,seed)-.3*(1-f):.25*wander(z*1.5,seed+5))*(1-edge)-edge,
          paint?grown(cinnabar,stock):oiled(stock)]};
      },material);
    }
  });
  // Hands, sheets and mooring lines have polished the rail and taken pieces out of its outer edge.
  [[-half-.02,-1.1+.5*side],[-1.1+.5*side,2.1],[2.1,half]].forEach(([from,to],k)=>{
    const seed=1900+13*k+(side>0?52:0)+3*k;
    run(mesh,rail,{from,to,side,seed,spacing:.13,butts:[k>0,k<2]},(offset,rise,at)=>{
      const z=Math.min(at,half-.004), beam=hull.halfBeam(z), out=offset>.02;
      const bite=out?.016*Math.max(0,wander(z*3.3,seed+1))+.006*wander(z*11,seed+2):0;
      const [x,y]=face(side,z,1);
      return {point:[x+side*((offset<0?offset*Math.min(1,beam/.18):offset)-bite),y-.012+rise-(rise>.03?.007*Math.max(0,wander(z*2.4,seed+6)):0),at],
        history:[.30,rise<0?-.6:.30+.4*smooth(.1,.8,wander(z*1.2,seed+4))+(z<-1?.2:0),oiled(k===1&&side<0?.75:.30)],across:clamp((offset+.092)/.132,0,1)};
    });
  });
  // Sawn frame heads stand up inside the bulwark and carry it.
  for(let z=-3.9,k=0;z<4.2;z+=.74,k++){
    const h=height(z), [x,y]=face(side,z,0), deck=hull.deckSurface(z), depth=.075, seed=2200+k*7+(side>0?3:0);
    if(hull.halfBeam(z)<.35)continue;
    const head=new Shape([[0,0],[-.13,0],[-depth,.10],[-.055,y+h-deck],[0,y+h-deck]].map(([a,b])=>new Vector2(a,b)));
    const timber=sawn(toCreasedNormals(new ExtrudeGeometry(head,{depth:.07,bevelSize:.005,bevelOffset:-.005,bevelThickness:.005,bevelSegments:1}),Math.PI/5),
      {seed,grain:'y',coat:.35,rub:.05,stock:oiled(.1+.3*chance(seed)),wear:(a,b)=>b<.05?-.5:0});
    timber.translate(-.050,0,-.035);
    if(side<0)timber.rotateY(Math.PI);
    timber.rotateY(-Math.atan(side*(hull.halfBeam(z-.05)-hull.halfBeam(z+.05))/.10));
    addGeometry(mesh,timber.translate(x,deck,z),white,agedTimber);
  }
}

function transom(mesh,hull,height,stern) {
  const top=hull.deck(stern)+height(stern), sill=hull.deck(stern)-.02, beam=hull.halfBeam(stern);
  const breaks=[0,3,5,7,9,11];
  for(let i=1;i<breaks.length;i++){
    const edge=levels.slice(breaks[i-1],breaks[i]+1).map(s=>{ const [x,y]=hull.section(0,stern,s,1,.008); return new Vector2(x,y); });
    const outline=new Shape([...edge,...edge.map(({x,y})=>new Vector2(-x,y)).reverse()]);
    const board=new ExtrudeGeometry(outline,{depth:.03,bevelSize:.006,bevelOffset:-.006,bevelThickness:.007,bevelSegments:1});
    addGeometry(mesh,sawn(toCreasedNormals(board.translate(0,0,stern-.018-.004*(i%2))),
      {seed:2400+i*17,grain:'x',coat:[1,1,.9,.75,.6][i-1],rub:.08,stock:oiled(i===4?.7:.2)}),white,agedPlanking);
  }
  // Above the counter: two boards that still carry most of the old red, between two that never had any.
  const course=(top-sill)/4;
  for(let j=0;j<4;j++)addBoard(mesh,[-beam-.01,sill+j*course+.004,stern-.020-.004*(j%2)],[beam+.01,sill+(j+1)*course-.003,stern+.045],
    {seed:2500+j*17,grain:'x',coat:j%2?.55:.86,rub:.05,stock:j%2?oiled(.25):grown(cinnabar,.2),skew:.004*(j%3-1)},j%2?agedPlanking:agedPaint);
  addBoard(mesh,[-beam-.075,top-.075,stern-.062],[beam+.060,top+.006,stern+.13],{seed:2570,grain:'x',coat:.25,rub:.42,stock:oiled(.3),bevel:.012,skew:-.006});
}

function stemPost(mesh) {
  // One grown timber, square-cut at the head where the bow line has sawn a groove.
  const section=[[-1,0],[1,0],[1,1],[-1,1]], heights=stem.length-1;
  const post=shapedTimber({section,steps:15,frame:(x,back,t)=>{
    const k=Math.min(heights-1,Math.floor(t*heights)), f=t*heights-k, [a,b]=[stem[k],stem[k+1]];
    const [y,z,w]=a.map((v,i)=>lerp(v,b[i],f)), chipped=back?0:.014*Math.max(0,wander(y*6,41+x))+.012*wander(y*2.1,43);
    return {point:[x*(w+.004*wander(y*3.1,47+x)),y,z-(back?.16:chipped)],tint:[.42*(1-smooth(1.2,2.3,y)),(back?-.1:.35)+(t===1?.2:0),oiled(.2)],
      cut:boardCut(2600+(back?13:0),y,x*.5+.5,back*.16)};
  }});
  addGeometry(mesh,post,white,agedTimber);
  // Two iron staples hold the scarf; one has wept over the wood for years.
  for(const [y,z] of [[1.30,4.715],[1.74,4.815]])for(const side of [-1,1])
    mesh.box(side*.137-.006,y-.013,z-.13,side*.137+.006,y+.013,z-.02,[.075,.045,.030],rustedIron);
}

// The painted eye that finds her way: boards of lime white and lampblack nailed over the red, and half gone.
function eye(mesh,face,side) {
  const disc=(dz,dv,relief,kind,coat,seed)=>{
    const p=[],c=[],cut=[], at=(a,r)=>face(side,3.93+r*dz*Math.cos(a),.42+r*dv*Math.sin(a),relief-(r>.95?.010:0));
    const put=(a,r)=>{ const v=at(a,r);p.push(...v);c.push(coat-(r>.95?.25:0),r>.95?-.1:.12*wander(3*a,seed),grown(kind,.25));cut.push(v[2]+9,seed+.5+.4*r*Math.sin(a)); };
    for(let k=0;k<24;k++)for(const [r0,r1] of [[0,.9],[.9,1]]){
      const a=TAU*k/24,b=TAU*(k+1)/24, corners=[[a,r0],[a,r1],[b,r1],...(r0?[[a,r0],[b,r1],[b,r0]]:[])];
      for(const v of side>0?corners:corners.reverse())put(...v);
    }
    const geometry=new BufferGeometry();
    for(const [name,data,size] of [['position',p,3],['color',c,3],['cut',cut,2]])geometry.setAttribute(name,new BufferAttribute(new Float32Array(data),size));
    geometry.computeVertexNormals();
    addGeometry(mesh,geometry,white,agedPaint);
  };
  disc(.27,.225,.030,cinnabar,.85,2701);
  disc(.221,.174,.040,chalk,.86,2714);
  disc(.088,.145,.048,lampblack,.95,2727);
}

function deck(mesh,hull,half) {
  const lanes=14, width=2/lanes;
  for(let i=0;i<lanes;i++){
    const mid=-1+width*(i+.5), jog=.5*wander(i*1.9,71);
    const cuts=[-half,...(i%3===0?[-2.4+jog,1.3+jog]:i%3===1?[-.9+jog,2.6+jog]:[.4+jog]),half-.05];
    for(let k=0;k<cuts.length-1;k++){
      const seed=3000+13*(3*i+k)+(i*6+k*5)%13, fresh=chance(seed*.61)>.90, stock=fresh?.72:.06+.34*chance(seed);
      const start=cuts[k], knots=buttedStations(cuts[k+1]-start,.26), last=knots.length-1;
      addGeometry(mesh,shapedTimber({section:deckBoard,steps:last,frame:(across,depth,t)=>{
        const n=Math.round(t*last), z=lerp(start,cuts[k+1],knots[n]), beam=hull.halfBeam(z)*.985, seam=depth<-.01;
        const sunk=n===0&&k>0||n===last&&k<cuts.length-2;
        const edge=Math.abs(across)>.44&&Math.abs(across)<.5?.018*wander(z*4.1,seed+(across>0?1:2)):0;
        const x=(mid+(across+edge)*width)*beam;
        // The crew goes round the hatch and the mast on both sides, and in under the mats by the middle.
        const way=z>-1.6?Math.abs(Math.abs(x)-.80*smooth(4.2,2.2,z)):Math.abs(x-.15);
        const walked=1-smooth(.10,.46,way), damp=smooth(.72,.99,Math.abs(mid))*(.38+.16*wander(z*2.3,i));
        const tread=walked*(.80+.2*wander(z*1.4,i*.4+9))-.16*(1-walked);
        return {point:[x,hull.deckSurface(z)+depth-(sunk&&!seam?.006:0),z],tint:[seam?.9:.22,seam?-.65:sunk?-.6:tread-damp,oiled(stock)],
          cut:boardCut(seed,z,across+edge+.5,depth)};
      }}),white,agedDeck);
    }
  }
}

/** Danxia's shell, deck, bulwarks and painted eyes. height(z) is the bulwark's rise above the sheer. */
export function buildJunkHull(mesh,hull,{length,height}) {
  const half=length/2, face=bulwarkFace(hull,height);
  for(const side of [-1,1]){
    strakes(mesh,hull,side,half);
    bulwarks(mesh,hull,height,side,half);
    eye(mesh,face,side);
  }
  deck(mesh,hull,half);
  transom(mesh,hull,height,-half);
  stemPost(mesh);
}
