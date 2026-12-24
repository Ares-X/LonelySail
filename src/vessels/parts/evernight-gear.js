import { CylinderGeometry, LatheGeometry, Quaternion, TorusGeometry, Vector2, Vector3 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, lerp, mix3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { bothSides, finished, loft } from './carving.js';
import { addBoard, addSpar, agedCord, chance, grown, lashing, pine, sawn, wander } from './aged-timber.js';
import { bronze, forecastle, iron, oak, quarterdeck, topside, wall } from './evernight-hull.js';
import { runPlank } from './planking.js';
import { bevelledBeam } from './timber.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1];
const {agedTimber,agedPlanking,agedDeck,agedBronze,rustedIron}=vesselMaterial;
export const tarred=[.052,.043,.032], manila=[.118,.090,.056];

const turned=(mesh,rows,at,finish,material=agedTimber,sides=12)=>{
  const body=new LatheGeometry(rows.map(([r,y])=>new Vector2(r,y)),sides);
  addGeometry(mesh,(material===agedBronze?finished(toCreasedNormals(body,.6),finish):sawn(body,{grain:'y',...finish})).translate(...at),white,material);
};
const rope=(mesh,points,radius,tint=manila,segments=10)=>agedCord(mesh,{points,radius,segments,sides:5,tint});

/** Links from a to b, every other one turned on edge. hang lets the chain sag. */
function chain(mesh,path,size) {
  const at=new Vector3(), next=new Vector3(), z=new Vector3(0,0,1), points=[];
  for(let i=1;i<path.length;i++){ const n=Math.max(1,Math.round(Math.hypot(...path[i].map((v,k)=>v-path[i-1][k]))/(1.55*size))); for(let k=0;k<n;k++)points.push(mix3(path[i-1],path[i],k/n)); }
  points.push(path.at(-1));
  for(let i=0;i<points.length-1;i++){
    at.set(...points[i]);next.set(...points[i+1]);
    const turn=new Quaternion().setFromUnitVectors(z,next.clone().sub(at).normalize()), open=i===points.length-2;
    // The last link has been drawn open.
    const link=new TorusGeometry(.55*size,.155*size,6,open?8:11,open?4.6:TAU).rotateX(Math.PI/2).scale(1,1,1.75).rotateZ(i%2?Math.PI/2+.2:.15).applyQuaternion(turn);
    addGeometry(mesh,link.translate(...at.add(next).multiplyScalar(.5).toArray()),iron,rustedIron);
  }
}

function anchorAndChain(mesh,hull,side) {
  // Catheads stand out over the bows. The starboard anchor is still fished; to port there is only what was left when she tore loose.
  const z=9.05, [x,y]=topside(hull,z,wall(z)+.12), tip=[x+.92,y+.10,z+.05];
  const beam=sawn(bevelledBeam({width:1.9,height:.20,length:.20,bevel:.02}),{seed:10000+side,grain:'x',coat:.5,rub:.25,stock:oak(.2)});
  addGeometry(mesh,beam.rotateZ(.055).translate(x,y+.02,z),white,agedTimber);
  addGeometry(mesh,finished(new CylinderGeometry(.13,.13,.035,14).rotateZ(Math.PI/2).translate(tip[0]+.03,tip[1]-.03,z),bronze(.5,.45)),white,agedBronze);
  for(const dz of [-.05,.05])rope(mesh,[[tip[0]-.12,tip[1]+.10,z+dz],[tip[0]-.10,tip[1]-.25,z+dz],[tip[0]-.10,tip[1]-(side>0?.50:.62),z+dz*.3]],.018,tarred,6);
  const hawse=hull.section(0,11.25,.92,1,.03);
  addGeometry(mesh,new TorusGeometry(.13,.045,7,14).rotateY(Math.PI/2-.42).translate(...hawse),iron,rustedIron);
  const metal=(rows,sides=8)=>loft(mesh,rows,{sides,steps:3,material:rustedIron,across:[0,0,1],tint:()=>iron});
  if(side>0){
    const ring=[tip[0]-.10,tip[1]-.62,z], crown=[hull.halfBeam(7.9)+.34,1.32,7.92], shank=t=>mix3(ring,crown,t);
    addGeometry(mesh,new TorusGeometry(.13,.026,6,16).rotateY(Math.PI/2).translate(...ring),iron,rustedIron);
    metal([[...shank(.03),.05,.05],[...shank(.5),.062,.062],[...shank(1),.085,.085]]);
    for(const hand of [-1,1]){
      const arm=[[crown[0],crown[1],crown[2],.085,.085],[crown[0]+.03,crown[1]+.10,crown[2]+.32*hand,.075,.075],[crown[0]+.05,crown[1]+.36,crown[2]+.58*hand,.055,.06],[crown[0]+.05,crown[1]+.62,crown[2]+.70*hand,.018,.02]];
      metal(arm);
      metal([[crown[0]+.09,crown[1]+.24,crown[2]+.43*hand,.13,.018],[crown[0]+.09,crown[1]+.40,crown[2]+.55*hand,.17,.022],[crown[0]+.07,crown[1]+.60,crown[2]+.65*hand,.02,.012]]);
      const stock=shank(.13), end=[stock[0]+.10*hand,stock[1]+.62*hand*.55,stock[2]+.62*hand];
      addSpar(mesh,{from:stock,to:end,radius:t=>lerp(.095,.062,t),seed:10020+hand,sides:8,steps:3,finish:()=>[.4,.1,oak(.2)]});
      const band=mix3(stock,end,.75); metal([[...band,.085,.085],[...mix3(stock,end,.83),.083,.083]]);
    }
    const bight=topside(hull,7.95,wall(7.95)-.1,.02);
    rope(mesh,[shank(.86),mix3(shank(.86),bight,.5),bight],.026,manila,8);
    rope(mesh,[hawse,[hawse[0]+.22,1.40,10.75],[ring[0]-.12,1.72,9.65],[ring[0],ring[1]-.10,ring[2]]],.055,manila,22);
  }else{
    // The chain that held her in the drowned temple.
    const eye=hull.section(0,9.35,.915,1,.09), drop=[eye[0]+.05,.62,9.28], path=[];
    for(let i=0;i<=8;i++){ const t=i/8, p=mix3(hawse,eye,t); p[1]-=.62*4*t*(1-t); const s=hull.section(0,p[2],Math.max(.70,.915-.13*Math.sin(Math.PI*t)),1,.10); path.push([Math.max(p[0],s[0]),p[1],p[2]]); }
    chain(mesh,[...path,[eye[0]+.04,eye[1]-.12,9.31],drop],.105);
    addGeometry(mesh,new TorusGeometry(.10,.030,6,14).translate(...eye),iron,rustedIron);
    rope(mesh,[[eye[0]+.03,eye[1]-.05,9.42],[eye[0]+.10,eye[1]-.6,9.46],[eye[0]+.04,eye[1]-1.0,9.38]],.012,manila,8);
  }
}

// The boat she carries for the places her own keel cannot go: clinker built, pale where the mother ship is black.
const tender={at:2.35,half:2.10};
function tenderBoat(mesh,hull) {
  const {at,half}=tender, floor=hull.deckSurface(at)+.27, wood=n=>.12+.3*chance(n);
  const beam=z=>{ const t=z/half; return .70*(t>0?Math.max(0,1-t**2.5)**.72:1-.36*t*t); };
  const keel=z=>floor+.16*Math.max(0,z/half)**3, sheer=z=>floor+.60+.17*(z/half)**2;
  const skin=(z,s,out=0)=>[beam(z)*Math.sin(s*Math.PI/2)**.72+out,lerp(keel(z),sheer(z),(1-Math.cos(s*Math.PI/2))**.80),at+z];
  const lands=[0,.26,.45,.61,.75,.88,1], lap=[[-.012,0],[.024,.02],[.020,.10],[.006,1],[-.012,1]];
  bothSides(mesh,(part,side)=>{
    for(let k=0;k<6;k++)runPlank(part,lap,{from:-half,to:half-.01,side:1,seed:10100+k*5+(side>0?40:0),spacing:.34,butts:[false,false]},(out,f,z)=>({
      point:skin(z,lerp(lands[k],lands[k+1],f*1.06),out*smooth(0,.12,beam(z))),history:[k>4?.55:.08,out<0?-.2:f<.05?-.5:.22+.3*wander(z*2,k+side),grown(pine,wood(k*3+side))]}));
    runPlank(part,[[-.045,-.03],[.040,-.03],[.045,.02],[-.045,.025]],{from:-half-.02,to:half,side:1,seed:10180+side,spacing:.3,butts:[false,false]},(out,y,z)=>{ const p=skin(Math.min(z,half-.004),1); return {point:[Math.max(.01,p[0]+out*smooth(0,.1,p[0])),p[1]+y,at+z],history:[.2,.55,oak(.3)],across:y*8+.4}; },agedTimber);
    for(let k=0;k<9;k++){ const z=lerp(-half+.25,half-.5,k/8); loft(part,Array.from({length:5},(_,i)=>[...skin(z,.05+.93*i/4,-.022),.014,.022]),{sides:5,steps:1,across:[1,0,0],material:agedBronze,tint:()=>bronze(.05,.2)}); }
    // Oars and a boathook lie along the thwarts; two chocks hold her, and rope gripes keep her in them.
    addSpar(part,{from:[.30,sheer(0)-.10,at-1.65],to:[.24,sheer(0)-.05,at+1.45],radius:t=>.026-.008*t,seed:10200+side,sides:7,steps:6,finish:()=>[.05,.5,oak(.3)]});
    addBoard(part,[.25,sheer(0)-.085,at+1.05],[.39,sheer(0)-.06,at+1.75],{seed:10210+side,grain:'z',coat:.1,rub:.5,stock:oak(.3)});
    for(const z of [-1.15,1.05]){
      const low=hull.deckSurface(at+z);
      addBoard(part,[.16,low,at+z-.085],[.60,low+.14,at+z+.085],{seed:10220+side+Math.round(z*5),grain:'x',coat:.4,rub:.2,stock:oak(.2),bevel:.015});
      addBoard(part,[.36,low+.12,at+z-.065],[.52,low+.42,at+z+.065],{seed:10230+side+Math.round(z*5),grain:'y',coat:.4,rub:.2,stock:oak(.2),bevel:.015,skew:-.30});
      const g=skin(z*1.12,1,.035);
      rope(part,[[0,g[1]+.025,g[2]],[g[0]*.7,g[1]+.035,g[2]],[g[0]+.02,g[1]+.01,g[2]],[g[0]+.05,g[1]-.35,g[2]],[.86,low+.03,at+z*1.12]],.016,manila,14);
      addGeometry(part,new TorusGeometry(.045,.012,5,10).rotateX(1.2).translate(.87,low+.03,at+z*1.12),iron,rustedIron);
    }
  });
  addBoard(mesh,[-.035,floor-.07,at-half],[.035,floor+.03,at+half-.35],{seed:10300,grain:'z',coat:.5,rub:.1,stock:oak(.2)});
  loft(mesh,[[0,floor-.02,at+half-.42,.035,.05],[0,floor+.12,at+half-.12,.035,.06],[0,floor+.42,at+half+.02,.034,.06],[0,sheer(half)+.10,at+half+.05,.032,.05]],{sides:6,material:rustedIron,tint:()=>[.04,.033,.027]});
  const aft=-half, w=beam(aft), low=keel(aft), high=sheer(aft);
  for(let k=0;k<3;k++)addBoard(mesh,[-w*[.62,.90,1][k],lerp(low+.03,high+.04,k/3)+.003,at+aft-.02],[w*[.62,.90,1][k],lerp(low+.03,high+.04,(k+1)/3)-.003,at+aft+.025],{seed:10320+k*7,grain:'x',coat:.2,rub:.3,stock:oak(.3)});
  for(const [k,z] of [-1.55,-.55,.55].entries())addBoard(mesh,[-beam(z)+.03,sheer(z)-.19,at+z-.11],[beam(z)-.03,sheer(z)-.15,at+z+.11],{seed:10340+k*7,grain:'x',coat:.1,rub:.6,stock:oak(.25)},agedDeck);
  for(let k=-2;k<=2;k++)addBoard(mesh,[k*.13-.055,floor+.085,at-1.6],[k*.13+.055,floor+.105,at+1.1],{seed:10370+k*5,grain:'z',coat:.1,rub:.4,stock:oak(.2)},agedDeck);
  // Lifting slings are left shackled to their ring, ready to hook on.
  const ring=[.08,sheer(0)-.02,at+.05];
  addGeometry(mesh,new TorusGeometry(.075,.018,6,14).rotateX(1.35).translate(...ring),iron,rustedIron);
  for(const [x,z] of [[-.34,-1.45],[.34,-1.45],[-.26,1.35],[.26,1.35]])rope(mesh,[ring,[x*.5,ring[1]+.03,at+z*.45],[x,sheer(z)-.08,at+z]],.015,manila,10);
}

// Two wooden davits turn outboard to put the boat in the water. They are swung in and their falls made fast.
function davits(mesh,hull) {
  for(const [k,z] of [.75,3.45].entries()){
    const b=hull.halfBeam(z), y=hull.deck(z), x=-b;
    loft(mesh,[[x-.10,y-.42,z,.075,.085],[x-.09,y+.55,z,.080,.090],[x-.05,y+1.45,z,.075,.085],[x+.14,y+2.08,z,.070,.082],[x+.55,y+2.42,z,.065,.076],[x+1.05,y+2.50,z,.055,.062]],
      {sides:8,steps:4,across:[0,0,1],material:agedBronze,tint:(t,a)=>bronze(.10+.12*Math.cos(a),.25+.3*wander(t*5,k))});
    for(const h of [-.22,.40])mesh.cyl([x-.10,y+h,z],[x-.095,y+h+.07,z],.105,.105,10,iron,rustedIron,true);
    const head=[x+1.0,y+2.42,z], low=[x+.16,y+.62,z+.05];
    block(mesh,[head[0],head[1]-.14,z],.085); block(mesh,[low[0]+.30,low[1]+.65,z+.03],.075);
    for(const d of [-.03,.03])rope(mesh,[[head[0]+d,head[1]-.16,z],[lerp(head[0],low[0]+.30,.6)+d,lerp(head[1],low[1]+.65,.55),z+.02],[low[0]+.30+d,low[1]+.70,z+.03]],.011,manila,8);
    rope(mesh,[[low[0]+.30,low[1]+.58,z+.03],low,[low[0]-.03,low[1]-.18,z+.05]],.013,manila,6);
  }
}
export function block(mesh,[x,y,z],r) {
  for(const side of [-1,1])addGeometry(mesh,sawn(new CylinderGeometry(r,r,r*.36,11).rotateZ(Math.PI/2).scale(1,1.32,1),{seed:10500+side+Math.round(z*9),grain:'y',coat:.35,rub:.35,stock:oak(.25)}).translate(x+side*r*.36,y,z),white,agedTimber);
  mesh.cyl([x-r*.62,y,z],[x+r*.62,y,z],r*.20,r*.20,7,iron,rustedIron,true);
  agedCord(mesh,{points:Array.from({length:8},(_,i)=>[x,y+r*1.40*Math.cos(i*TAU/8),z+r*1.08*Math.sin(i*TAU/8)]),radius:r*.16,segments:12,sides:4,tint:tarred,closed:true});
}

function coil(mesh,[x,y,z],r,turns,thick) {
  const steps=turns*9;
  agedCord(mesh,{points:Array.from({length:steps+1},(_,i)=>{ const t=i/9, a=TAU*t, q=r*(1-.10*(t%4))+.02*wander(t*1.7,x*9); return [x+q*Math.cos(a),y+thick*(1+1.7*Math.floor(t/4)+.3*wander(t*2.3,3)),z+q*Math.sin(a)]; }),radius:thick,segments:steps,sides:5,tint:manila});
}

function fifeRail(mesh,y,z,reach,seed) {
  for(const side of [-1,1])addBoard(mesh,[side*reach-.075,y-.01,z-.075],[side*reach+.075,y+1.02,z+.075],{seed:seed+side,grain:'y',coat:.45,rub:.25,stock:oak(.2),bevel:.02});
  addBoard(mesh,[-reach-.18,y+.70,z-.095],[reach+.18,y+.80,z+.095],{seed:seed+4,grain:'x',coat:.25,rub:.6,stock:oak(.25),bevel:.016});
  for(let k=0;k<7;k++){
    const x=lerp(-reach+.18,reach-.18,k/6);
    turned(mesh,[[.001,-.18],[.014,-.17],[.017,.10],[.030,.12],[.030,.15],[.019,.18],[.024,.30],[.001,.33]],[x,y+.70,z],{seed:seed+20+k*3,coat:.1,rub:.7,stock:oak(.4)},agedTimber,7);
    if(chance(seed+k*3.3)<.28)continue;
    const drop=.36+.16*chance(seed+k);
    for(const [dz,s] of [[.10,1],[.125,.86]])agedCord(mesh,{points:Array.from({length:9},(_,i)=>{ const a=TAU*i/9; return [x+.075*s*Math.sin(a),y+.80-drop*.5*(1-Math.cos(a))*s,z+dz*(.6+.4*Math.sin(a/2))]; }),radius:.013,segments:14,sides:4,tint:k%3?manila:tarred,closed:true});
  }
}

function capstan(mesh,y,z) {
  turned(mesh,[[.001,0],[.44,0],[.44,.07],[.33,.10],[.33,.12]],[0,y,z],{seed:10600,coat:.5,rub:.1,stock:oak(.2)},agedTimber,16);
  turned(mesh,[[.20,.10],[.17,.45],[.21,.66]],[0,y,z],{seed:10610,coat:.4,rub:.3,stock:oak(.2)},agedTimber,14);
  for(let i=0;i<7;i++){
    const a=TAU*i/7, whelp=sawn(bevelledBeam({width:.10,height:.54,length:.12,bevel:.016}),{seed:10620+i*3,grain:'y',coat:.15,rub:.65,stock:oak(.25)});
    addGeometry(mesh,whelp.rotateX(-.07).translate(0,y+.40,.23).applyQuaternion(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),a)).translate(0,0,z),white,agedTimber);
  }
  turned(mesh,[[.001,.64],[.31,.64],[.36,.67],[.36,.80],[.31,.83],[.001,.86]],[0,y,z],{seed:10650,coat:.3,rub:.5,stock:oak(.2)},agedTimber,18);
  turned(mesh,[[.362,.69],[.375,.70],[.375,.77],[.362,.78]],[0,y,z],bronze(.6,.35),agedBronze,18);
  turned(mesh,[[.001,.86],[.10,.86],[.09,.89],[.001,.91]],[0,y,z],bronze(.75,.3),agedBronze,14);
  for(const a of [.5,2.3])addSpar(mesh,{from:[.30*Math.cos(a),y+.735,z+.30*Math.sin(a)],to:[1.02*Math.cos(a),y+.735,z+1.02*Math.sin(a)],radius:t=>.036-.008*t,seed:10660+Math.round(a*3),sides:8,steps:3,finish:t=>[.1,.5+.3*t,oak(.3+.4*t)]});
}

function belfry(mesh,[x,y,z]) {
  for(const side of [-1,1])addBoard(mesh,[x+side*.25-.045,y,z-.045],[x+side*.25+.045,y+1.12,z+.045],{seed:10700+side,grain:'y',coat:.45,rub:.2,stock:oak(.2),bevel:.012});
  addBoard(mesh,[x-.36,y+1.10,z-.075],[x+.36,y+1.17,z+.075],{seed:10710,grain:'x',coat:.4,rub:.3,stock:oak(.2),bevel:.02});
  turned(mesh,[[.150,.0],[.158,.012],[.128,.07],[.100,.15],[.085,.22],[.060,.25],[.018,.265],[.018,.32],[.001,.33]],[x,y+.77,z],bronze(.65,.35),agedBronze,16);
  rope(mesh,[[x,y+.82,z],[x+.01,y+.66,z],[x+.02,y+.50,z+.01]],.012,manila,5);
}

function stores(mesh,hull) {
  // Casks under the rail and chests by the hatch: enough for a crew that is no longer there.
  const cask=[[.001,0],[.19,0],[.20,.01],[.235,.18],[.245,.32],[.235,.46],[.20,.63],[.19,.64],[.18,.61],[.001,.61]];
  for(const [x,z,k] of [[-2.55,-1.2,0],[-2.52,-.62,1],[2.52,1.15,2],[2.30,5.05,3],[-2.32,5.15,4]]){
    const y=hull.deckSurface(z);
    turned(mesh,cask,[x,y,z],{seed:10800+k*17,coat:.35,rub:.15,stock:oak(k===3?.98:.3)},agedPlanking,14);
    for(const [h,r] of [[.09,.225],[.20,.243],[.44,.243],[.55,.225]])addGeometry(mesh,new TorusGeometry(r,.009,4,18).scale(1,1,2.4).rotateX(Math.PI/2).translate(x,y+h,z),iron,rustedIron);
  }
  for(const [x,z,w,d,h,k] of [[1.95,-3.95,.62,.42,.40,0],[-1.98,-4.15,.50,.46,.46,1]]){
    const y=hull.deckSurface(z);
    addBoard(mesh,[x-w/2,y,z-d/2],[x+w/2,y+h,z+d/2],{seed:10900+k*20,grain:'x',coat:.3,rub:.2,stock:oak(.3),bevel:.012,skew:.05*(k?1:-1),about:'y'});
    addBoard(mesh,[x-w/2-.02,y+h,z-d/2-.02],[x+w/2+.02,y+h+.07,z+d/2+.02],{seed:10910+k*20,grain:'x',coat:.25,rub:.4,stock:oak(.3),bevel:.02,skew:.05*(k?1:-1),about:'y'});
  }
  coil(mesh,[1.35,hull.deckSurface(4.75),4.75],.30,10,.024);
  coil(mesh,[-1.15,hull.deck(9.9)+forecastle,9.9],.36,11,.040);
  coil(mesh,[1.95,quarterdeck,-10.6],.28,9,.020);
}

/** Everything that stands on the Evernight's decks or hangs over her bows. masts: [{z, foot}] from the bow aft. */
export function buildEvernightGear(mesh,hull,masts) {
  bothSides(mesh,(part,side)=>anchorAndChain(part,hull,side));
  tenderBoat(mesh,hull);
  davits(mesh,hull);
  const [fore,main,mizzen]=masts;
  fifeRail(mesh,fore.foot,fore.z-.62,.72,11000);
  fifeRail(mesh,main.foot,main.z+.72,.85,11100);
  fifeRail(mesh,mizzen.foot,mizzen.z-.02-.52,.62,11200);
  capstan(mesh,hull.deck(8.35)+forecastle,8.35);
  belfry(mesh,[-1.05,hull.deck(7.62)+forecastle,7.62]);
  const heel=hull.deck(9.2)+forecastle;
  for(const side of [-1,1])addBoard(mesh,[side*.43-.10,heel-.02,9.12],[side*.43+.10,heel+.98,9.34],{seed:11300+side,grain:'y',coat:.5,rub:.2,stock:oak(.2),bevel:.025});
  addBoard(mesh,[-.80,heel+.56,8.96],[.80,heel+.74,9.13],{seed:11310,grain:'x',coat:.35,rub:.45,stock:oak(.2),bevel:.02});
  lashing(mesh,{at:[-.43,heel+.42,9.23],along:[0,1,0],radius:.135,turns:4,rope:.028,tint:manila});
  stores(mesh,hull);
}
