import { BoxGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Shape, TorusGeometry, Vector2 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, clamp, lerp, smooth } from '../../core/math.js';
import { pearlGlass, pearlSideLamp } from '../../shaders/vessels.js';
import { vesselMaterial } from '../materials.js';
import { bent, bothSides, finished, loft, volute } from './carving.js';
import { addBoard, addSpar, boardCut, chance, sawn, wander } from './aged-timber.js';
import { oak, quarterdeck as top, regrown } from './evernight-hull.js';
import { layDeck } from './planking.js';
import { bronze } from './ship-gear.js';
import { bevelledBeam, shapedTimber } from './timber.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1];
const {agedPlanking,agedTimber,agedBronze}=vesselMaterial;
const stern=-13;
// The gallery's plan, from the coach door aft to the corner of the stern: [z, half-breadth].
const stations=[[-14.06,2.85],[-13.40,3.17],[-9.28,3.08],[-8.92,2.78],[-8.92,1.74],[-6.64,1.74]];
const cabinFront=stations.at(-1)[0];

// The walls lean out as they rise and every moulding follows the same mitred plan round them. at(s,y,d): s metres along
// one face, y the height, d metres proud of it.
function galleryFaces() {
  const outline=[...stations.slice().reverse().map(([z,x])=>[-x,z]),...stations.map(([z,x])=>[x,z])];
  const count=outline.length, normal=(a,b)=>{ const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz); return [dz/l,-dx/l]; };
  const mitres=outline.map((p,i)=>{
    const a=normal(outline[(i+count-1)%count],p), b=normal(p,outline[(i+1)%count]), k=1/(1+a[0]*b[0]+a[1]*b[1]);
    return [(a[0]+b[0])*k,(a[1]+b[1])*k];
  });
  return outline.map((p,i)=>{
    const j=(i+1)%count, q=outline[j], length=Math.hypot(q[0]-p[0],q[1]-p[1]);
    return {length,at:(s,y,d=0)=>{
      const f=s/length, out=d-.102*(top-y);
      return [lerp(p[0],q[0],f)+lerp(mitres[i][0],mitres[j][0],f)*out,y,lerp(p[1],q[1],f)+lerp(mitres[i][1],mitres[j][1],f)*out];
    }};
  });
}

/** A moulding or a course of boards along one face. section is drawn as [metres proud, share of lo-hi]. */
function course(mesh,{length,at},section,lo,hi,{seed,coat=.75,rub=.2,stock=oak(.2),steps},material=agedTimber,history) {
  const n=steps??Math.max(1,Math.ceil(length/.8));
  addGeometry(mesh,shapedTimber({section,steps:n,frame:(d,f,t)=>{
    const s=length*t, y=lerp(lo,hi,f), edge=f<.04||f>.96;
    return {point:at(s,y,d),tint:history?history(s,f,d):[coat,d<=0?-.6:edge?-.35:rub+.25*wander(s*1.3,seed),stock],cut:boardCut(seed,s,clamp(.7*f+1.8*(d+.05),0,1))};
  }}),white,material);
}
const flat=[[-.05,0],[.004,0],[.014,.06],[.014,.94],[.004,1],[-.05,1]];
const ovolo=out=>[[-.06,0],[out*.45,0],[out*.62,.18],[out,.46],[out,.68],[out*.80,.80],[out*.86,1],[-.06,1]];
const bead=out=>[[-.02,0],[out*.7,.12],[out,.5],[out*.7,.88],[-.02,1]];
const patina=(seed,bright=.45)=>(s,f)=>bronze(clamp(bright+.35*wander(s*1.9,seed)+(f>.3&&f<.8?.15:-.1),0,1),clamp(.40+.5*wander(s*.8,seed+5)+(f<.2?.25:0),0,1));

/** A run of bronze strapwork on a face: scroll points in (s,y), thick in the middle and drawn out at the ends. */
function strap(mesh,at,points,width,{proud=.02,bright=.55,green=.35}={}) {
  const n=points.length-1;
  loft(mesh,points.map(([s,y],i)=>{ const f=i/n, w=width*(.45+.75*Math.sin(Math.PI*clamp(.10+.75*f,0,1))); return [s,y,proud+.5*w,w,w*.75]; }),
    {sides:5,steps:1,across:[0,0,1],material:agedBronze,place:([s,y,d])=>at(s,y,d),tint:(t,a)=>bronze(clamp(bright+.3*Math.cos(a)+.2*wander(t*4,3),0,1),clamp(green+.5*wander(t*3,n+7),0,1))});
}
// One arabesque: two scrolls from one root bent into half a lyre, and a tendril off the upper one.
function arabesque(mesh,at,s,y,size,hand,width=.030) {
  const put=(shape,w)=>strap(mesh,at,volute(shape).map(([u,v])=>[s+hand*u*size,y+v*size]),w);
  put({at:[0,0],heading:1.35,hand:-1,length:1.9,turns:1.3,steps:14},width);
  put({at:[0,0],heading:-1.35,hand:1,length:1.45,turns:1.25,steps:12},width*.88);
  if(width>.03)put({at:[.30,.40],heading:1.2,hand:1,length:.8,turns:1.1,steps:9},width*.6);
}

function window(mesh,at,s,half,sill,crown,light,seed) {
  // Small leaded lights, no two set quite alike. The lamp in the cabin falls away towards the corners.
  const columns=3, rows=5, y=j=>lerp(sill,crown,j/rows), x=i=>s-half+2*half*i/columns;
  for(let i=0;i<columns;i++)for(let j=0;j<rows;j++){
    const lost=chance(seed+i*7+j*3.1)>.95, tilt=.006*wander(seed+i*3+j,2);
    const glow=lost?.10:light*(.70+.34*chance(seed*1.7+i*5+j*2.3))*(1.28-1.0*Math.abs((j+.5)/rows-.42)-.22*Math.abs(i-1));
    const corner=(u,v)=>at(x(i+u),y(j+v),-.055+tilt*(u-.5)), tone=(u,v)=>[u,v,glow];
    mesh.tri(corner(0,0),corner(1,1),corner(1,0),[tone(0,0),tone(1,1),tone(1,0)],pearlGlass.sash);
    mesh.tri(corner(0,0),corner(0,1),corner(1,1),[tone(0,0),tone(0,1),tone(1,1)],pearlGlass.sash);
  }
  const bar=(a,b,r)=>loft(mesh,[[...a,-.042,r,r],[...b,-.042,r,r]],{sides:4,steps:1,across:[0,0,1],material:agedBronze,place:([u,v,d])=>at(u,v,d),tint:()=>bronze(.30,.45)});
  for(let i=1;i<columns;i++)bar([x(i),sill],[x(i),crown],.011);
  for(let j=1;j<rows;j++)bar([s-half,y(j)],[s+half,y(j)],.010);
}

function windowBand(mesh,face,index,bays,light) {
  const {length,at}=face, width=length/bays, sill=2.26, crown=3.36, lintel=3.48;
  for(let k=0;k<bays;k++){
    const s=(k+.5)*width, half=.365*width, seed=index*40+k*9;
    // The frame is one board with an arch cut out of it.
    const plate=new Shape([[-width/2,sill-.10],[width/2,sill-.10],[width/2,lintel],[-width/2,lintel]].map(([a,b])=>new Vector2(a,b)));
    const arch=[[-half,sill],[half,sill],[half,crown-.26]];
    for(let j=1;j<8;j++){ const a=j*Math.PI/8; arch.push([half*Math.cos(a),crown-.26+.26*Math.sin(a)]); }
    arch.push([-half,crown-.26]);
    plate.holes.push(new Shape(arch.map(([a,b])=>new Vector2(a,b)).reverse()));
    const frame=sawn(new ExtrudeGeometry(plate,{depth:.09,bevelEnabled:false}).translate(0,0,-.06),{seed:6400+seed,grain:'x',coat:.8,rub:.10,stock:chance(seed)>.85?regrown:oak(.2)});
    addGeometry(mesh,bent(frame,(x,y,d)=>at(s+x,y,d)),white,agedTimber);
    window(mesh,at,s,half,sill,crown,light(k),seed);
    strap(mesh,at,[...arch.slice(1),arch[0]].map(([a,b])=>[s+a*1.05,b+(b>sill?.02:0)]),.024,{proud:.022});
    if(k)pilaster(mesh,at,k*width,sill-.08,lintel);
  }
}
function pilaster(mesh,at,s,lo,hi) {
  const height=hi-lo, put=(x0,x1,y0,y1,d,seed)=>addGeometry(mesh,bent(sawn(bevelledBeam({width:x1-x0,height:y1-y0,length:d,bevel:.012}),{seed,grain:'y',coat:.7,rub:.3,stock:oak(.2)}),
    (x,y,z)=>at(s+(x0+x1)/2+x,(y0+y1)/2+y,d/2+z)),white,agedTimber);
  put(-.065,.065,lo+.10,hi-.16,.105,6900+Math.round(s*7));
  for(const [y0,y1,w,d] of [[lo,lo+.10,.095,.135],[hi-.16,hi-.10,.080,.125],[hi-.10,hi,.110,.155]])
    addGeometry(mesh,bent(finished(bevelledBeam({width:2*w,height:y1-y0,length:d,bevel:.014}),bronze(.5,.45)),(x,y,z)=>at(s+x,(y0+y1)/2+y,d/2+z)),white,agedBronze);
  strap(mesh,at,[[s,lo+.18],[s,lo+.4*height],[s,hi-.24]],.018,{proud:.10});
}

function gallery(mesh,faces,hull) {
  const inside=(face,lo,hi)=>course(mesh,face,[[-.10,0],[-.07,0],[-.07,1],[-.10,1]],lo,hi,{seed:1,coat:1,steps:1});
  faces.forEach((face,i)=>{
    const {length,at}=face, bank=i>=2&&i<=8, seed=6200+i*31;
    if(!bank){
      // The coach front, narrower and plain: upright boards under a moulded beam.
      const floor=Math.max(hull.deck(at(0,3)[2]),hull.deck(at(length,3)[2]))-.03, count=Math.max(2,Math.round(length/.23));
      for(let k=0;k<count;k++)course(mesh,{length:length/count-.006,at:(s,y,d)=>at(s+k*length/count,y,d)},flat,floor,top-.15,{seed:seed+k*3,coat:.88,rub:.08,steps:1,stock:chance(seed+k)>.90?regrown:oak(.3*chance(k+i))},agedPlanking);
      course(mesh,face,ovolo(.10),top-.17,top+.02,{seed:seed+90,coat:.4,rub:.45});
      return;
    }
    inside(face,1.6,3.7);
    // From below: a bronze-edged footing, carved panels, the sill, the lights, the cornice.
    course(mesh,face,ovolo(.14),1.56,1.70,{seed:seed+1,coat:.7,rub:.3});
    course(mesh,face,bead(.030),1.695,1.735,{seed:2,steps:Math.ceil(length/.5)},agedBronze,patina(i));
    course(mesh,face,flat,1.73,2.10,{seed:seed+2,coat:.9,rub:.1});
    course(mesh,face,ovolo(.17),2.08,2.23,{seed:seed+3,coat:.55,rub:.45});
    course(mesh,face,bead(.026),2.065,2.10,{seed:2,steps:Math.ceil(length/.5)},agedBronze,patina(i+20));
    course(mesh,face,ovolo(.20),3.46,3.66,{seed:seed+4,coat:.55,rub:.45});
    course(mesh,face,bead(.034),3.655,3.70,{seed:2,steps:Math.ceil(length/.5)},agedBronze,patina(i+40,.6));
    const rear=i===5, quarter=i===3||i===7;
    if(rear||quarter){
      const bays=rear?5:4;
      windowBand(mesh,face,i,bays,k=>rear?.98-.10*Math.abs(k-2):.90-.17*(quarter&&(i===7?k:3-k)));
      for(let k=0;k<bays;k++){
        const s=(k+.5)*length/bays;
        for(const hand of [-1,1])arabesque(mesh,(a,y,d)=>at(a,y,d+.010),s+hand*.04,1.91,.20,hand,.018);
        if(k)addGeometry(mesh,bent(finished(bevelledBeam({width:.12,height:.34,length:.09,bevel:.03}),bronze(.5,.4)),(x,y,z)=>at(k*length/bays+x,1.91+y,.03+z)),white,agedBronze);
      }
    }else course(mesh,face,flat,2.2,3.48,{seed:seed+9,coat:.75,rub:.15},agedPlanking);
    if(rear)return; // the taffrail stands here
    // The roof sweeps back in to the quarterdeck in four courses of lead-grey boards under bronze ribs.
    const roof=(s,t,d=0)=>at(s,3.70+.74*t,.21-.50*(1-Math.cos(1.42*t))+d);
    for(let row=0;row<4;row++)course(mesh,{length,at:(s,y,d)=>roof(s,y,d)},[[-.03,0],[.022,0],[.026,.10],[.004,1],[-.03,1]],row/4,(row+1.05)/4,{seed:seed+40+row*4,coat:.55,rub:.25,stock:chance(seed+row)>.86?regrown:oak(.1)},agedPlanking);
    const ribs=quarter?4:1;
    for(let k=0;k<=ribs;k++)loft(mesh,Array.from({length:6},(_,j)=>[k*length/ribs,j/5,.028,.026,.022]),{sides:6,steps:1,across:[1,0,0],material:agedBronze,place:([s,t,d])=>roof(s,t,d),tint:t=>bronze(.45+.3*wander(t*4,k),.45)});
    if(quarter)for(let k=0;k<ribs;k++)for(const hand of [-1,1])arabesque(mesh,(s,y,d)=>roof(s,y,d+.012),(k+.5)*length/ribs+hand*.05,.42,.30,hand,.022);
  });
}

// Under the gallery the boards run down and in to the transom and the quarters, over a row of carved knees.
function counter(mesh,faces,hull) {
  for(const i of [2,3,4,5,6,7,8]){
    const {length,at}=faces[i], foot=s=>{
      const [x,,z]=at(s,1.6,.02), side=Math.sign(x)||1, beam=hull.halfBeam(stern);
      if(i===5){ const u=x/2.55; return [u*beam*.93,1.02+.22*u*u,stern-.02]; }
      const p=hull.section(0,Math.max(z,stern),z<-13.3?.735:.735,side,.02);
      return z<stern?[lerp(p[0],side*beam*.94,smooth(-13.2,-13.8,z)),lerp(p[1],1.24,smooth(-13.2,-13.8,z)),stern-.02]:p;
    };
    const skin=(s,f,d=0)=>{ const a=foot(s), b=at(s,1.60,.07), e=f*f*(1.6-.6*f); return [lerp(a[0],b[0],e),lerp(a[1],b[1],f)-d*.7,lerp(a[2],b[2],e)+(i===5?-d*.6:0)]; };
    for(let row=0;row<4;row++)course(mesh,{length,at:(s,f,d)=>skin(s,f,d)},[[-.04,0],[.012,0],[.016,.08],[.016,.92],[.012,1],[-.04,1]],row/4,(row+1)/4,{seed:7300+i*21+row*4,coat:.9,rub:.08,stock:oak(.12)},agedPlanking);
    const knees=i===5?6:i===3||i===7?5:0;
    for(let k=0;k<knees;k++){
      const s=length*(k+.5)/knees;
      loft(mesh,Array.from({length:7},(_,j)=>{ const f=j/6; return [...skin(s,f,.05+.05*Math.sin(Math.PI*f)),.050+.045*f,.055+.04*Math.sin(Math.PI*f)]; }),
        {sides:8,steps:2,across:i===5?[1,0,0]:[0,0,1],material:agedBronze,tint:(t,a)=>bronze(clamp(.35+.35*Math.sin(3*a)+.2*wander(t*3,k),0,1),.45+.3*wander(t*2,k+9))});
    }
  }
}

function transom(mesh,hull) {
  const cuts=[0,.16,.30,.42,.53,.63,.72,.80,.88,1], edge=s=>{ const [x,y]=hull.section(0,stern,s,1,.012); return new Vector2(x,y); };
  for(let i=1;i<cuts.length;i++){
    const side=[cuts[i-1],(cuts[i-1]+cuts[i])/2,cuts[i]].map(edge), outline=new Shape([...side,...side.map(({x,y})=>new Vector2(-x,y)).reverse()]);
    const plank=new ExtrudeGeometry(outline,{depth:.05,bevelSize:.010,bevelOffset:-.010,bevelThickness:.012,bevelSegments:1});
    addGeometry(mesh,sawn(toCreasedNormals(plank.translate(0,0,stern-.035-.006*(i%2))),{seed:7600+i*17,grain:'x',coat:.95,rub:.06,stock:i===6?regrown:oak(.15)}),white,agedPlanking);
  }
  addSpar(mesh,{from:[0,-.35,stern-.03],to:[0,1.75,stern-.10],radius:()=>.125,seed:7800,sides:8,steps:6,crook:0,finish:()=>[.9,.05,oak(.1)]});
}

// Her own mark: the sun put out, with a ring of fire left round it.
function eclipse(mesh,place,y,size) {
  const put=(geometry,history,material=agedBronze)=>addGeometry(mesh,bent(finished(geometry,history),(x,h,d)=>place(size*x,y+size*h,size*d)),white,material);
  put(new CylinderGeometry(.30,.30,.05,28).rotateX(Math.PI/2),[1,-.2,oak(0)],agedTimber);
  put(new TorusGeometry(.325,.052,8,36),bronze(.75,.20));
  put(new TorusGeometry(.405,.020,6,36),bronze(.45,.55));
  for(let i=0;i<24;i++){
    const a=TAU*i/24, long=i%6===0?.34:i%2===0?.24:.14, ray=new ConeGeometry(.040,long,4).scale(1,1,.55).translate(0,.42+long/2,.01).rotateZ(a);
    put(ray,bronze(i%2?.45:.7,.25+.4*chance(i)));
  }
}

const crest=x=>{ const u=Math.abs(x); return u<1.62?5.44+.40*Math.cos(Math.PI/2*u/1.62)**2:5.44-.05*Math.sin(Math.PI*(u-1.62)/.98)-.30*smooth(2.35,2.62,u); };
function taffrail(mesh) {
  // One great board from the cornice to the lamps. Its shoulders follow the roof, and its head is bowed like a bow at full draw.
  const place=(x,y,d)=>[x,y,-14.11-.03*(y-top)-d], reach=2.62, foot=3.66;
  const curve=Array.from({length:41},(_,i)=>lerp(-reach,reach,i/40)), shoulder=t=>[3.06-.50*(1-Math.cos(1.42*t)),lerp(foot,top,t)];
  const flank=[0,.2,.4,.6,.8,1].map(shoulder);
  const shape=new Shape([...flank.map(([x,y])=>[x,y]),...curve.slice().reverse().map(x=>[x,crest(x)]),...flank.slice().reverse().map(([x,y])=>[-x,y])].map(([x,y])=>new Vector2(x,y)));
  const panel=sawn(new ExtrudeGeometry(shape,{depth:.15,bevelEnabled:false}),{seed:7900,grain:'x',coat:.88,rub:.04,stock:oak(.15),wear:(x,y)=>.22*wander(x*1.7,Math.round(y*3))});
  addGeometry(mesh,bent(panel,(x,y,d)=>place(x,y,d-.15)),white,agedPlanking);
  // The coping rolls over at both ends. The lower mouldings bow with it.
  loft(mesh,curve.map(x=>[x,crest(x)+.02,-.075,.085,.135]),{sides:8,steps:1,across:[0,1,0],material:agedBronze,place:p=>place(...p),tint:(t,a)=>bronze(clamp(.45+.4*Math.cos(a)+.3*wander(t*9,4),0,1),clamp(.40-.3*Math.cos(a)+.4*wander(t*6,8),0,1))});
  for(const [drop,r] of [[.17,.026],[.25,.013]])for(const d of [.012,-.162])
    loft(mesh,curve.filter((_,i)=>i%2===0).map(x=>[x*.965,crest(x)-drop,d,r,r]),{sides:6,steps:1,across:[0,1,0],material:agedBronze,place:p=>place(...p),tint:t=>bronze(.55+.3*wander(t*8,5),.35)});
  for(const hand of [-1,1])loft(mesh,flank.map(([x,y])=>[hand*(x-.03),y,-.05,.045,.10]),{sides:7,steps:1,across:[1,0,0],material:agedBronze,place:p=>place(...p),tint:(t,a)=>bronze(.45+.3*Math.cos(a),.45)});
  // A second bow springs over the middle windows and carries the eclipse.
  const sill=x=>3.86+.30*Math.cos(Math.PI/2*clamp(Math.abs(x)/1.5,0,1))**2;
  loft(mesh,curve.map(x=>[x*1.12,sill(x*1.12),.02,.050,.055]),{sides:7,steps:1,across:[0,1,0],material:agedBronze,place:p=>place(...p),tint:(t,a)=>bronze(clamp(.45+.35*Math.cos(a)+.25*wander(t*9,14),0,1),.42)});
  eclipse(mesh,(x,y,d)=>place(x,y,d+.03),4.83,1.34);
  eclipse(mesh,(x,y,d)=>{ const p=place(-x,y,0); return [p[0],p[1],p[2]+.17+d]; },5.10,.55);
  for(const hand of [-1,1]){
    for(const [x,y,size,w] of [[.86,4.62,.72,.058],[1.72,4.50,.56,.048]])arabesque(mesh,place,hand*x,y,size,hand,w);
    for(const [x,y,size,w] of [[.62,4.98,.40,.034],[1.40,4.90,.32,.030]])arabesque(mesh,(s,h,d)=>{ const p=place(s,h,0); return [p[0],p[1],p[2]+.15+d]; },hand*x,y,size,hand,w);
  }
  // Finials between the lamps.
  const urn=[[.001,0],[.075,0],[.075,.03],[.035,.06],[.030,.09],[.070,.15],[.080,.20],[.055,.26],[.020,.29],[.030,.33],[.012,.40],[.001,.42]].map(([r,h])=>new Vector2(r,h));
  for(const x of [-1.15,1.15]){ const [,y,z]=place(x,crest(x)+.09,-.075); addGeometry(mesh,finished(new LatheGeometry(urn,10).translate(x,y,z),bronze(.6,.4)),white,agedBronze); }
}

function lamp(mesh,[x,y,z],size,pale) {
  const profile=(rows,sides,history)=>addGeometry(mesh,finished(toCreasedNormals(new LatheGeometry(rows.map(([r,h])=>new Vector2(r,h)),sides),.6).scale(size,size,size).rotateY(Math.PI/8).translate(x,y,z),history),white,agedBronze);
  const p=(r,h,a)=>[x+size*r*Math.sin(a),y+size*h,z-size*r*Math.cos(a)];
  // The wick reads its own angle round the lamp. The middle flame burns paler: it is told by whole turns added to the angle.
  const told=pale?4*TAU:0;
  for(let i=0;i<8;i++){
    const a=i*TAU/8, b=a+TAU/8, mid=(a+b)/2+told, q=[p(.178,-.35,a),p(.178,-.35,b),p(.316,.36,b),p(.316,.36,a)];
    mesh.tri(q[0],q[1],q[2],[[0,0,mid],[1,0,mid],[1,1,mid]],pearlGlass.lantern);
    mesh.tri(q[0],q[2],q[3],[[0,0,mid],[1,1,mid],[0,1,mid]],pearlGlass.lantern);
    loft(mesh,[[...p(.183,-.36,a),.016*size,.016*size],[...p(.324,.37,a),.018*size,.018*size]],{sides:5,steps:1,material:agedBronze,tint:()=>bronze(.55,.4)});
  }
  profile([[.001,-.78],[.050,-.74],[.105,-.66],[.060,-.58],[.085,-.50],[.180,-.42],[.215,-.38],[.200,-.34],[.170,-.34]],12,bronze(.45,.55));
  for(const h of [-.12,.10])profile([[lerp(.178,.316,(h+.35)/.71)+.006,h-.010],[lerp(.178,.316,(h+.35)/.71)+.020,h],[lerp(.178,.316,(h+.35)/.71)+.008,h+.012]],8,bronze(.5,.4));
  profile([[.300,.350],[.360,.350],[.385,.385],[.340,.400],[.310,.46],[.225,.55],[.130,.585],[.120,.64],[.140,.655],[.085,.70],[.050,.72],[.066,.76],[.030,.80],[.020,.90],[.001,1.0]],8,bronze(.35,.65));
  for(let i=0;i<8;i++)loft(mesh,[[...p(.375,.385,i*TAU/8),.012*size,.012*size],[...p(.395,.45,i*TAU/8),.009*size,.009*size],[...p(.385,.49,i*TAU/8),.004*size,.004*size]],{sides:4,steps:1,material:agedBronze,tint:()=>bronze(.7,.3)});
}

function companionways(mesh,hull,side) {
  const low=hull.deck(-6.55)+.01, from=1.97, to=2.61, foot=[-6.48,low], head=[-8.94,top];
  for(let j=0;j<10;j++){
    const f=(j+1)/10, z=lerp(foot[0],head[0],j/10), y=lerp(low,top,f);
    addBoard(mesh,[from,y-.055,z-.30],[to,y-.004,z-.005],{seed:8100+j*7+(side>0?80:0),grain:'x',coat:.15,rub:.62,stock:oak(j===6&&side>0?.98:.2),bevel:.012,skew:.006*wander(j*1.3,side)});
  }
  const slope=Math.atan2(top-low,foot[0]-head[0]), run=Math.hypot(top-low,foot[0]-head[0]);
  for(const x of [from-.03,to+.03]){
    const string=sawn(bevelledBeam({width:.075,height:.27,length:run+.1,bevel:.012}),{seed:8300+Math.round(x*20)+side,grain:'z',coat:.6,rub:.12,stock:oak(.15)});
    addGeometry(mesh,string.rotateX(slope).translate(x,(low+top)/2-.08,(foot[0]+head[0])/2),white,agedTimber);
  }
  const rail=f=>[to+.05,lerp(low,top,f)+.86,lerp(foot[0],head[0],f)];
  addSpar(mesh,{from:rail(-.02),to:rail(1.02),radius:()=>.036,seed:8400+side,sides:8,steps:6,finish:()=>[.15,.7,oak(.3)]});
  for(const f of [.02,.35,.68,1]){ const p=rail(f); addSpar(mesh,{from:[p[0],p[1]-.95,p[2]],to:[p[0],p[1]+.03,p[2]],radius:t=>.033+.012*Math.sin(3*Math.PI*t)**2,seed:8420+Math.round(f*30),sides:7,steps:6,finish:()=>[.45,.2,oak(.2)]}); }
}

function coachDoor(mesh,face,hull) {
  const middle=face.length/2, at=(x,y,d)=>face.at(middle+x,y,d), sill=hull.deck(cabinFront)+.02;
  for(let i=0;i<5;i++)course(mesh,{length:.196,at:(s,y,d)=>at(-.50+i*.20+s,y,d+.03)},flat,sill,3.86,{seed:8500+i*5,coat:.70,rub:.22,steps:1,stock:oak(i===3?.98:.3)});
  for(const y of [2.15,3.5])addGeometry(mesh,bent(finished(new BoxGeometry(.94,.07,.02),bronze(.4,.5)),(x,h,d)=>at(x,y+h,.055+d)),white,agedBronze);
  for(const side of [-1,1])course(mesh,{length:.13,at:(s,y,d)=>at(side*.60-.065+s,y,d)},[[-.05,0],[.09,0],[.10,.02],[.10,.98],[.09,1],[-.05,1]],sill-.02,3.98,{seed:8560+side,coat:.5,rub:.3,steps:1});
  course(mesh,{length:1.5,at:(s,y,d)=>at(s-.75,y,d)},ovolo(.16),3.94,4.10,{seed:8570,coat:.4,rub:.4});
  addGeometry(mesh,bent(finished(new TorusGeometry(.055,.012,6,14),bronze(.9,.1)),(x,y,d)=>at(.34+x,2.85+y,.07+d)),white,agedBronze);
}

function quarterRails(mesh,side) {
  // Open rails run forward from the crest to the head of the ladders.
  const line=z=>[lerp(2.58,2.94,smooth(-14.0,-12.8,z)),5.16,z];
  const rail=Array.from({length:14},(_,i)=>line(lerp(-14.06,-9.0,i/13)));
  addGeometry(mesh,shapedTimber({section:[[-.075,-.03],[.075,-.03],[.085,.01],[.05,.045],[-.05,.045],[-.085,.01]],steps:13,frame:(x,y,t)=>{
    const p=rail[Math.round((1-t)*13)];
    return {point:[p[0]-x,p[1]+y,p[2]],tint:[.35,y<0?-.4:.5+.3*wander(p[2],side),oak(.2)],cut:boardCut(8600+(side>0?9:0),p[2],x*5+.5)};
  }}),white,agedTimber);
  for(let k=0;k<9;k++){
    const [x,y,z]=line(-13.55+k*.55);
    addSpar(mesh,{from:[x,top-.02,z],to:[x,y-.02,z],radius:t=>.030+.030*Math.sin(Math.PI*Math.min(1,1.6*t))**2,seed:8620+k*4+side,sides:8,steps:7,crook:0,finish:()=>[.5,.12,oak(k===4&&side>0?.98:.2)]});
  }
  const [x,y,z]=line(-9.02);
  addBoard(mesh,[x-.09,top-.05,z-.09],[x+.09,y+.16,z+.09],{seed:8700+side,grain:'y',coat:.45,rub:.25,stock:oak(.2),bevel:.02});
  addGeometry(mesh,finished(new LatheGeometry([[.001,.0],[.08,0],[.10,.03],[.05,.06],[.09,.13],[.06,.20],[.001,.23]].map(([r,h])=>new Vector2(r,h)),10).translate(x,y+.16,z),bronze(.7,.35)),white,agedBronze);
}

/** The Evernight's stern castle. Returns the centre of the middle lamp. */
export function buildEvernightCastle(mesh,hull) {
  const faces=galleryFaces();
  transom(mesh,hull);
  counter(mesh,faces,hull);
  gallery(mesh,faces,hull);
  coachDoor(mesh,faces[11],hull);
  const width=z=>z<-13.4?lerp(2.95,3.17,(z+14.0)/.6):lerp(3.17,3.08,(z+13.4)/4.1);
  layDeck(mesh,{from:-13.95,to:-8.90,beam:z=>width(z)-.10,level:()=>top,lanes:19,seed:9000,wood:oak,newer:regrown,walked:(x,z)=>.55+.45*Math.exp(-(x*x+(z+9.3)**2)*.5)-.4*smooth(-11.5,-13.5,z)});
  layDeck(mesh,{from:-8.94,to:cabinFront+.04,beam:()=>1.78,level:()=>top,lanes:11,seed:9800,wood:oak,newer:regrown,walked:()=>.75});
  taffrail(mesh);
  bothSides(mesh,(part,side)=>{ companionways(part,hull,side); quarterRails(part,side); });
  // The three lamps that never go out, on brackets sprung from the crest.
  const middle=[0,6.92,-14.19];
  lamp(mesh,middle,1.53,true);
  for(const hand of [-1,1])lamp(mesh,[hand*pearlSideLamp[0],pearlSideLamp[1],pearlSideLamp[2]],1.30,false);
  return middle;
}
