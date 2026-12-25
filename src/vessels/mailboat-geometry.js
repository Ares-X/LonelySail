// The postal cutter: a tarred workboat with a stripe of postal ochre and an indigo awning over the mail.
import { TAU, add3, clamp, cross3, lerp, mix3, norm3, scale3, smooth } from '../core/math.js';
import { shoreCanvas } from '../shaders/vessels.js';
import { MeshBuilder } from './geometry.js';
import { hullData } from './hull-data.js';
import { vesselMaterial } from './materials.js';
import { addBoard, addSpar, agedCord, bentPole, chance, grown, lashing, ochre, smoked, wander } from './parts/aged-timber.js';
import { looseEnd, rag, spar } from './parts/old-rigging.js';
import { bronze, coil, iron, manila, tarred, turned } from './parts/ship-gear.js';
import { buildWorkboat, hangRudder } from './parts/workboat.js';

const wood=newness=>grown(smoked,newness), {agedPaint,agedBronze,rustedIron}=vesselMaterial;
const pale=[.335,.280,.185], tanned=[.215,.066,.042], indigo=[.036,.053,.074];
export const mailLamp=[.36,2.95,1.42];

/** Two faces of old cloth. point(u,v) places it, tint(u,v) is what sun and mildew have left of its colour. */
function sheet(mesh,point,tint,columns,rows) {
  const at=[],colors=[];
  for(let i=0;i<=columns;i++){
    at.push(Array.from({length:rows+1},(_,j)=>point(i/columns,j/rows)));
    colors.push(Array.from({length:rows+1},(_,j)=>tint(i/columns,j/rows)));
  }
  mesh.grid(at,colors,shoreCanvas,false); mesh.grid(at,colors,shoreCanvas,true);
}
const stained=(cloth,u,v,seed)=>scale3(mix3(cloth,scale3(cloth,.66),smooth(-.2,1,wander(9*u+1.5*wander(4*v,seed),seed)*.55+wander(5*v+2*u,seed+4)*.45)),.95+.10*wander(23*u+3*v,seed+7)+.05*wander(17*v,seed+9));

function awning(mesh) {
  const legs=[[-.81,.57,-.8,1.67],[.81,.57,.8,1.43]];
  for(const z of [-2.28,-.18]){
    for(const [k,[x0,y0,x1,y1]] of legs.entries()){
      addSpar(mesh,{from:[x0,y0,z],to:[x1,y1+.05,z],radius:()=>.031,seed:40000+k*7+Math.round(z*5),sides:9,steps:6,crook:.010,finish:t=>[.25,.25+.3*wander(t*5,k),wood(.3)]});
      lashing(mesh,{at:[x1,y1-.02,z],along:[0,1,0],radius:.034,turns:5,rope:.008,tint:manila,round:9});
    }
    bentPole(mesh,{points:[[-.84,1.65,z],[-.4,1.90,z],[0,2.01,z],[.4,1.77,z],[.84,1.41,z]],radius:()=>.026,seed:40040+Math.round(z*5),history:[.15,.35,wood(.35)],sides:8,bend:[0,0,1]});
  }
  // Its port eave sags where one stay came undone, while the ridge and after hoop hold.
  const roof=(t,f)=>{
    const u=2*f-1, crown=Math.abs(u), arc=Math.sin(t*Math.PI), hem=smooth(.86,1,crown);
    return [u*.94,2.045-crown*(u>0?.64:.37)-arc*(.08+crown*.12)+.018*Math.cos(u*21)-hem*.05*(1+Math.sin(t*9*TAU)),-2.44+t*2.43];
  };
  const faded=(t,f)=>{
    const u=Math.abs(2*f-1), base=mix3(indigo,[.100,.112,.118],clamp(.75-.95*u+.35*wander(6*t,11),0,.8));
    return stained(base,t,f,31);
  };
  sheet(mesh,roof,faded,30,28);
  // Two patches, one cut from a sail and one from somebody's red blanket.
  for(const [t0,t1,f0,f1,cloth,seed] of [[.18,.36,.60,.78,pale,41],[.62,.74,.24,.36,tanned,47]]){
    sheet(mesh,(a,b)=>add3(roof(lerp(t0,t1,a),lerp(f0,f1,b)),[0,.006,0]),(a,b)=>stained(scale3(cloth,.8),a,b,seed),6,6);
    agedCord(mesh,{points:[[t0,f0],[t1,f0],[t1,f1],[t0,f1]].map(([t,f])=>add3(roof(t,f),[0,.010,0])),radius:.004,segments:24,sides:4,tint:tarred,closed:true});
  }
  agedCord(mesh,{points:Array.from({length:9},(_,i)=>add3(roof(i/8,.5),[0,.012,0])),radius:.012,segments:24,sides:5,tint:manila});
  for(const side of [-1,1]){
    for(const [z0,z1] of [[-2.35,-2.62],[-.12,.16]])agedCord(mesh,{points:[[.88*side,side>0?1.38:1.60,z0],[.90*side,1.05,(z0+z1)/2],[.86*side,.66,z1]],radius:.010,segments:8,sides:5,tint:manila});
    for(const z of [-2.2,-.2]){
      const x=side*1.075;
      agedCord(mesh,{points:[[.86*side,.72,z+.12],[1.0*side,.71,z+.08],[x,.52,z+.03],[x,.34,z]],radius:.011,segments:10,sides:5,tint:manila});
      mesh.cyl([x,.03,z],[x,.35,z],.045,.050,8,scale3(manila,.6),vesselMaterial.agedCord,true);
      lashing(mesh,{at:[x,.19,z],along:[0,1,0],radius:.046,turns:9,rope:.017,tint:scale3(manila,.85),round:10});
    }
  }
}

function mail(mesh,deck) {
  for(const [k,x] of [-.35,.33].entries()){
    const y=deck-.01, z=-1.56+.05*k, seed=40200+k*20;
    addBoard(mesh,[x-.26,y+.03,z-.24],[x+.26,y+.33,z+.24],{seed,grain:'x',coat:.70,rub:.25,stock:grown(ochre,.1),bevel:.012},agedPaint);
    addBoard(mesh,[x-.275,y+.33,z-.255],[x+.275,y+.40,z+.255],{seed:seed+5,grain:'x',coat:.50,rub:.45,stock:grown(ochre,.1),bevel:.014},agedPaint);
    for(const e of [-.15,.15])mesh.box(x+e-.018,y+.02,z-.262,x+e+.018,y+.408,z+.262,iron,rustedIron);
    mesh.cyl([x,y+.26,z+.236],[x,y+.26,z+.262],.034,.034,9,[.30,.050,.030],0,true);
    for(const e of [-1,1])agedCord(mesh,{points:[[x+e*.262,y+.27,z-.09],[x+e*.30,y+.17,z-.05],[x+e*.30,y+.17,z+.05],[x+e*.262,y+.27,z+.09]],radius:.012,segments:10,sides:5,tint:manila});
  }
}

function lantern(mesh) {
  const [x,y,z]=mailLamp, brass=bronze(.35,.45);
  addSpar(mesh,{from:[.11,3.10,1.23],to:[.42,3.18,1.47],radius:()=>.021,seed:40300,sides:8,steps:4,finish:()=>[.3,.3,wood(.3)]});
  agedCord(mesh,{points:[[x,3.17,z],[x,3.13,z],[x,3.10,z]],radius:.007,segments:4,sides:4,tint:tarred});
  turned(mesh,[[.001,-.14],[.072,-.14],[.092,-.11],[.122,-.075],[.001,-.070]],mailLamp,brass,agedBronze,14);
  mesh.cyl([x,y-.072,z],[x,y+.072,z],.104,.098,12,[.68,.24,.035],3,true);
  turned(mesh,[[.001,.070],[.126,.070],[.112,.092],[.052,.128],[.044,.150],[.001,.156]],mailLamp,brass,agedBronze,14);
  for(let i=0;i<6;i++){ const a=TAU*i/6, c=.116*Math.cos(a), s=.116*Math.sin(a); mesh.cyl([x+c,y-.078,z+s],[x+c,y+.076,z+s],.0055,.0055,5,brass,agedBronze); }
}

/** The empty mail chest a postman sits on, his own boat's or another's. */
export function addSeat(mesh) {
  addBoard(mesh,[-.40,0,-.31],[.40,.29,.33],{seed:40280,grain:'x',coat:.35,rub:.35,stock:wood(.3),bevel:.012});
  addBoard(mesh,[-.42,.29,-.33],[.42,.35,.35],{seed:40290,grain:'x',coat:.1,rub:.65,stock:wood(.35),bevel:.014});
  for(const e of [-.24,.24])mesh.box(e-.018,-.002,-.336,e+.018,.300,.338,iron,rustedIron);
}

/** Hull, awning, mail, stump of a mast and the lamp: what both her rigs share. In short steps. */
export function* buildMailboat(ship) {
  const mesh=new MeshBuilder(), hull=hullData(ship), deck=hull.deckSurface(-1);
  buildWorkboat(mesh,hull,{length:ship.length,wood,newer:wood(.97),seed:40400,tar:.78,paint:[.92,grown(ochre,.15)]});
  yield;
  hangRudder(mesh,hull,{length:ship.length,wood,seed:41500});
  awning(mesh);
  yield;
  mail(mesh,deck); lantern(mesh);
  yield;
  addSpar(mesh,{from:[0,deck-.02,1.1],to:[.09,3.26,1.23],radius:t=>lerp(.100,.066,t),seed:41600,sides:14,steps:12,crook:.008,finish:t=>[.35,.30+.3*wander(t*8,3),wood(.2)]});
  addBoard(mesh,[-.22,deck-.01,.90],[.22,deck+.055,1.32],{seed:41610,grain:'x',coat:.4,rub:.4,stock:wood(.25),bevel:.014});
  lashing(mesh,{at:[.012,deck+.36,1.115],along:[0,1,.05],radius:.098,turns:6,rope:.012,tint:manila,round:12});
  coil(mesh,[-.42,deck,1.75],.17,6,.016);
  addBoard(mesh,[-.05,deck-.01,2.42],[.05,deck+.26,2.52],{seed:41620,grain:'y',coat:.2,rub:.5,stock:wood(.3),bevel:.014});
  lashing(mesh,{at:[0,deck+.13,2.47],along:[0,1,0],radius:.060,turns:4,rope:.014,tint:manila,round:10});
  agedCord(mesh,{points:[[.09,3.18,1.22],[-.40,1.95,.52],[-.90,.70,-.12]],radius:.013,segments:12,sides:5,tint:manila});
  return mesh;
}

/** What the squall left aloft: the topmast over the side of its stump and a yard with the sail blown out of it. */
export function brokenPostalRig() {
  const mesh=new MeshBuilder(), a=[-.62,2.93,1.01], b=[1.49,3.72,1.88];
  spar(mesh,[.07,3.12,1.21],[.94,3.89,1.61],.066,.036,41700,.45);
  spar(mesh,a,b,.040,.026,41710,.35);
  lashing(mesh,{at:[.10,3.20,1.30],along:[2.11,.79,.87],radius:.041,turns:5,rope:.011,tint:manila,round:10});
  const point=(u,v)=>add3(mix3(a,b,u),[.10*v,-1.35*v,.22*v]);
  for(const [k,[from,to,end]] of [[.02,.24,.62],[.27,.45,.95],[.52,.62,.40],[.78,.98,.66]].entries())rag(mesh,point,from,to,end,41720+k*7,.3,[scale3(pale,.92),scale3(pale,.42)]);
  looseEnd(mesh,[.94,3.86,1.61],1.5,41760); looseEnd(mesh,[-.60,2.93,1.0],1.1,41767);
  return mesh;
}

/** A borrowed topmast fished to the stump and a lugsail pieced out of two others. */
export function repairedPostalRig() {
  const mesh=new MeshBuilder();
  addSpar(mesh,{from:[.155,2.42,1.235],to:[0,5.65,1.27],radius:t=>lerp(.060,.032,t),seed:41800,sides:11,steps:14,crook:.012,finish:t=>[.1,.35+.3*wander(t*7,5),wood(.8)]});
  for(const [x,y,turns] of [[.115,2.62,7],[.100,3.12,7]])lashing(mesh,{at:[x,y,1.222],along:[-.02,1,.02],radius:.112,turns,rope:.013,tint:manila,round:14});
  addSpar(mesh,{from:[-.004,4.76,1.52],to:[.125,5.56,-1.48],radius:t=>.040-.016*Math.abs(2*t-1),seed:41810,sides:10,steps:12,crook:.014,finish:t=>[.25,.3+.3*wander(t*6,8),wood(.3)]});
  lashing(mesh,{at:[.02,4.84,1.24],along:[.12,.8,-2.95],radius:.042,turns:5,rope:.011,tint:manila,round:10});
  const place=(u,v)=>[.04+.14*u+.44*Math.sin(u*Math.PI)*Math.sin(v*Math.PI),lerp(4.8+.73*u,1.78+.60*u,v),1.4-u*(2.78+.34*v)];
  // Two sails went into this one. The join runs on the bias, so the cells are split along it.
  const n=44, dyed=(i,j)=>i<2||i+j>=70;
  const out=(u,v)=>norm3(cross3(add3(place(u+.01,v),scale3(place(u-.01,v),-1)),add3(place(u,v+.01),scale3(place(u,v-.01),-1))));
  const vertex=(i,j)=>({p:place(i/n,j/n),n:out(i/n,j/n),u:i/n,v:j/n});
  const rows=Array.from({length:n+1},(_,i)=>Array.from({length:n+1},(_,j)=>vertex(i,j)));
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const a=rows[i][j],b=rows[i+1][j],c=rows[i+1][j+1],d=rows[i][j+1];
    for(const [corners,red] of [[[a,b,d],dyed(i,j)],[[d,b,c],dyed(i,j+1)]]){
      const bolt=Math.floor(corners[0].u*5+.2), tint=corners.map(({u,v})=>stained(scale3(red?tanned:pale,.86+.22*chance(bolt*3.7+red)),u*2,v*2,53+red));
      mesh.tri(...corners.map(v=>v.p),tint,shoreCanvas,corners.map(v=>v.n));
      mesh.tri(...corners.map(v=>v.p).reverse(),tint.slice().reverse(),shoreCanvas,corners.map(v=>scale3(v.n,-1)).reverse());
    }
  }
  const line=(at,radius,tint,count=10)=>agedCord(mesh,{points:Array.from({length:count+1},(_,k)=>place(...at(k/count))),radius,segments:count*2,sides:4,tint});
  for(let k=1;k<5;k++)line(t=>[k/5-.04,t],.0050,[.145,.115,.075]);
  line(t=>[Math.min(1,70/n-1+t*(2-70/n)),Math.max(0,1-t*(2-70/n))],.0065,tarred);
  for(const edge of [t=>[0,t],t=>[1,t],t=>[t,1],t=>[t,0]])line(edge,.011,manila);
  for(let k=1;k<9;k++){ const p=place(k/9,.70); for(const s of [-1,1])agedCord(mesh,{points:[p,add3(p,[s*.03,-.07,0]),add3(p,[s*.045+.02*wander(k,5),-.21,.03*wander(k,9)])],radius:.0055,segments:5,sides:4,tint:manila}); }
  // The lacing to the yard, a turn at every eyelet.
  for(let k=0;k<12;k++){ const p=place((k+.5)/12,.012), q=add3(p,[-.02,.075,0]); agedCord(mesh,{points:[p,add3(mix3(p,q,.5),[.05,.02,0]),add3(q,[0,.02,0]),add3(mix3(p,q,.5),[-.05,.02,0])],radius:.0055,segments:10,sides:4,tint:tarred,closed:true}); }
  agedCord(mesh,{points:[place(1,1),[.20,1.5,-1.75],[.10,.86,-2.55]],radius:.011,segments:10,sides:5,tint:manila});
  agedCord(mesh,{points:[place(0,1),[.05,1.2,1.5],[0,.80,2.40]],radius:.011,segments:8,sides:5,tint:manila});
  agedCord(mesh,{points:[[0,5.60,1.27],[-.46,3.03,2.26],[-.54,.80,2.70]],radius:.012,segments:12,sides:5,tint:tarred});
  return mesh;
}
