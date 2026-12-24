import { ExtrudeGeometry, Path, Shape, Vector2 } from 'three';
import { TAU, add3, clamp, lerp, mix3, smooth } from '../../core/math.js';
import { pearlYardZ as yardZ } from '../../shaders/vessels.js';
import { MeshBuilder } from '../geometry.js';
import { addPennant } from '../hull-geometry.js';
import { pearlCordMaterial, vesselMaterial } from '../materials.js';
import { measureCanvas } from '../sail-plan.js';
import { bothSides, loft } from './carving.js';
import { addBoard, addSpar, agedCord, chance, lashing, sawn, wander } from './aged-timber.js';
import { block, manila, tarred } from './evernight-gear.js';
import { bronze, iron, oak } from './evernight-hull.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1];
const {agedTimber,agedBronze,rustedIron,boltRope}=vesselMaterial;
const standing=[.058,.055,.049], braid=[.150,.127,.094];
const line=(mesh,a,b,r,tone=standing)=>mesh.stay(a,b,r,r*.94,6,tone,pearlCordMaterial);
const sagging=(mesh,a,b,r,sag)=>{ let last=a; for(let i=1;i<=8;i++){ const t=i/8, next=mix3(a,b,t); next[1]-=4*sag*t*(1-t); line(mesh,last,next,r); last=next; } };
// Pitch where a spar is wetted down each season, bare and polished where the yards and hoops have worked on it.
const worked=(seed,coat)=>t=>[clamp(coat+.35*wander(t*6,seed),0,1),.18+.35*wander(t*9,seed+2),oak(.15)];

function mast(mesh,m) {
  const {z,top,partners,platform:p,radius:r}=m, pole=(y0,y1,r0,r1,seed,coat,sides=14)=>addSpar(mesh,{from:[0,y0,z],to:[0,y1,z],radius:t=>lerp(r0,r1,t),seed,sides,steps:14,crook:.012,finish:worked(seed,coat)});
  pole(partners-.30,p+.92,r,r*.71,13000+Math.round(z*4),.62,16);
  pole(p+.18,top-.93,r*.67,r*.27,13100+Math.round(z*4),.40);
  pole(top-.97,top+.06,r*.28,r*.18,13200+Math.round(z*4),.30,10);
  addSpar(mesh,{from:[0,partners-.01,z],to:[0,partners+.25,z],radius:t=>lerp(r*1.85,r*1.05,smooth(.15,1,t)),seed:13300,sides:16,steps:4,crook:0,finish:()=>[1,-.1,oak(0)]});
  // The lower mast is a made one: staves held with iron hoops and with rope wooldings driven tight.
  for(let y=partners+1.5,k=0;y<p-1.2;y+=1.55,k++){
    const rr=lerp(r,r*.71,(y-partners)/(p-partners));
    if(k%2)mesh.cyl([0,y,z],[0,y+.08,z],rr+.013,rr+.012,16,iron,rustedIron,true);
    else lashing(mesh,{at:[0,y,z],along:[0,1,0],radius:rr*1.01,turns:6,rope:.022,tint:tarred,round:10});
  }
  for(const y of [p-.72,p+.46,p+.80])mesh.cyl([0,y,z],[0,y+.09,z],r*.82,r*.82,14,iron,rustedIron,true);
}

function fightingTop(mesh,m) {
  const {z,platform:p,radius:r}=m, reach=4*r, at=(a,f,y)=>[reach*f*Math.cos(a),y,z-.10+.74*reach*f*Math.sin(a)];
  const seed=13400+Math.round(z*9);
  for(let k=0;k<14;k++){
    const a=k*TAU/14, b=a+TAU/14*.94, slab=new Shape([[.24,a],[1,a],[1.02,(a+b)/2],[1,b],[.24,b]].map(([f,t])=>new Vector2(reach*f*Math.cos(t),.74*reach*f*Math.sin(t))));
    const plank=sawn(new ExtrudeGeometry(slab,{depth:.055,bevelEnabled:false}),{seed:seed+k*4,grain:'y',coat:.45,rub:.25,stock:oak(chance(seed+k)>.9?.98:.2)});
    addGeometry(mesh,plank.rotateX(-Math.PI/2).translate(0,p+.10,z-.10),white,agedTimber);
    // Curved knees below, and a low basket of stanchions round the edge.
    if(k%2===0)loft(mesh,[[...at(a,.18,p-.62),.045,.05],[...at(a,.40,p-.42),.045,.05],[...at(a,.80,p-.05),.040,.05],[...at(a,.98,p+.09),.035,.04]],{sides:6,steps:2,across:[-Math.sin(a),0,Math.cos(a)],material:agedBronze,tint:()=>bronze(.06,.25)});
    addSpar(mesh,{from:at(a,.97,p+.12),to:at(a,1.05,p+.56),radius:()=>.022,seed:seed+80+k,sides:6,steps:2,finish:()=>[.4,.15,oak(.2)]});
  }
  for(const [f,y,w] of [[1.0,p+.10,.045],[1.05,p+.57,.032]])
    loft(mesh,Array.from({length:21},(_,i)=>[...at(i*TAU/20,f,y),w,w]),{sides:6,steps:1,across:[0,1,0],material:agedBronze,tint:t=>bronze(.35+.3*wander(t*9,2),.45)});
}

function deadeye(mesh,[x,y,z],flip,seed) {
  const face=new Shape();
  face.absarc(0,0,.150,0,TAU,false);
  const holes=[0,1,2].map(k=>{ const a=-Math.PI/2+k*TAU/3; return [.070*Math.cos(a),.070*Math.sin(a)*flip]; });
  for(const [u,v] of holes){ const hole=new Path(); hole.absarc(u,v,.033,0,TAU,true); face.holes.push(hole); }
  const disc=new ExtrudeGeometry(face,{depth:.052,curveSegments:5,bevelSize:.012,bevelOffset:-.012,bevelThickness:.018,bevelSegments:1}).translate(0,0,-.026);
  addGeometry(mesh,sawn(disc,{seed,grain:'y',coat:.55,rub:.20,stock:oak(.3)}).rotateY(Math.PI/2).translate(x,y,z),white,agedTimber);
  // After the turn the drawing's own right-hand side looks aft.
  return holes.map(([u,v])=>[x,y+v,z-u]);
}

function shrouds(mesh,m,hull) {
  const {z:at,platform:p,radius:r}=m, x=hull.halfBeam(at)+.18, y=hull.deck(at)+.13, reach=4*r, seed=13600+Math.round(at*5);
  addBoard(mesh,[x-.29,y-.105,at-1.52],[x+.04,y+.04,at+.60],{seed,grain:'z',coat:.5,rub:.30,stock:oak(.2),bevel:.02});
  const offsets=[-1.38,-.76,-.15,.47], head=dz=>[reach*.49,p-.13,at-.04+dz*.12], foot=dz=>[x,y+.79,at+dz];
  for(const dz of offsets){
    const z=at+dz, [cx,cy]=hull.section(0,z,.90,1,.03);
    mesh.cyl([cx,cy,z],[x+.02,y+.06,z],.034,.030,6,iron,rustedIron);
    mesh.cyl([cx-.03,cy,z],[cx+.05,cy,z],.055,.050,8,iron,rustedIron,true);
    const low=deadeye(mesh,[x,y+.19,z],1,seed+20), high=deadeye(mesh,[x,y+.64,z],-1,seed+30);
    const face=(q,d)=>[q[0]+d,q[1],q[2]];
    for(let j=0;j<3;j++){
      line(mesh,face(low[j],.044),face(high[j],.044),.016,braid);
      if(j<2)line(mesh,face(high[j],-.044),face(low[j+1],-.044),.016,braid);
    }
    line(mesh,foot(dz),head(dz),.041);
  }
  // Ratlines: some have been renewed, some hang from one end, some nobody has missed.
  const rungs=Math.round((p-y)/.43);
  for(let j=1;j<rungs;j++){
    const t=j/rungs, on=dz=>mix3(foot(dz),head(dz),t), luck=chance(j*3.3+seed);
    if(luck<.05)continue;
    for(let k=0;k<3;k++){ const a=on(offsets[k]), b=on(offsets[k+1]); if(luck<.16&&k===2){ line(mesh,a,[a[0],a[1]-.34,a[2]+.05],.018,braid); continue; } const mid=mix3(a,b,.5); mid[1]-=.035; line(mesh,a,mid,.018,braid); line(mesh,mid,b,.018,braid); }
  }
  line(mesh,[reach*.92,p+.14,at-.22],[0,m.top-.91,at],.030);
  line(mesh,[reach*.78,p+.14,at+.18],[0,m.top-2.02,at],.023);
}

const chord=36, hoist=18;
/** One square sail on its yard. wear 0-1 is how badly it has gone, tear how deep in metres the foot is split. */
function squareSail(m,{top,foot,half,lower,reefBand,color,ink,wear,tear},masts,hull) {
  const part=new MeshBuilder(), height=top-foot, footHalf=lower?Math.min(lower.half-.20,half*1.39):half*.95;
  const [fore,main,mizzen]=masts, r=half*.022+.025, seed=14000+Math.round(top*13);
  addSpar(part,{from:[-(half+.24),top+.035,yardZ],to:[half+.24,top+.035,yardZ],radius:t=>r*lerp(1,.40,Math.abs(2*t-1)**1.3),seed,sides:12,steps:16,crook:.02,finish:worked(seed,.45)});
  for(const side of [-1,1]){
    for(const f of [.10,.55,.86])part.cyl([side*half*f,top+.035,yardZ],[side*(half*f+.07),top+.035,yardZ],r*lerp(1.06,.60,f),r*lerp(1.05,.59,f),10,iron,rustedIron,true);
    agedCord(part,{points:[[0,Math.min(m.top-.21,top+half*.52+.57),0],[side*(half+.13)*.5,top+half*.26+.24,yardZ*.6],[side*(half+.13),top+.06,yardZ]],radius:.026,segments:8,sides:5,tint:tarred});
    const horse=t=>[side*(.25+(half-.17)*t),top-.21-.40*Math.sin(Math.PI*t),yardZ-.16];
    agedCord(part,{points:Array.from({length:7},(_,i)=>horse(i/6)),radius:.021,segments:14,sides:5,tint:manila});
    for(const t of [.04,.39,.74])agedCord(part,{points:[[horse(t)[0],top+.015,yardZ],horse(t)],radius:.016,segments:1,sides:4,tint:tarred});
    if(m===mizzen){
      // The mizzen topsail sheets to a bare crossjack yard. The lateen passes abaft it.
      addSpar(part,{from:[0,lower.top+.035,yardZ],to:[side*(lower.half+.15),lower.top+.035,yardZ],radius:t=>lerp(.095,.038,t),seed:seed+30+side,sides:9,steps:8,finish:worked(seed+3,.45)});
      agedCord(part,{points:[[0,lower.top+1.55,0],[side*(lower.half+.15),lower.top+.05,yardZ]],radius:.022,segments:2,sides:5,tint:tarred});
    }
  }
  // Rope gaskets turn round the pinched cloth and the yard, on the same columns the furled bundle is tied at.
  const bays=half>=5?6:half>=3.5?4:3, bundle=Math.min(1.01,.19+.094*height);
  for(let i=1;i<bays;i++){
    const x=(2*i/bays-1)*half, wood=r*lerp(1,.40,Math.abs(x)/(half+.24))+.020, below=bundle*.16+.048;
    const around=t=>[x+.055*Math.sin(t),top+.035+Math.cos(t)*(Math.cos(t)>0?wood:below),yardZ+Math.sin(t)*(wood+.004)];
    for(let j=0;j<12;j++)part.cyl(around(TAU*j/12),around(TAU*(j+1)/12),.024,.024,5,manila,boltRope);
  }
  // The foot was cut hollow and has frayed. A loaded clew draws hard folds up into the cloth.
  const torn=wear<.5?.26+.06*ink:.75-.035*ink, points=[],coords=[];
  for(let i=0;i<=chord;i++){
    const row=[],uv=[];
    for(let j=0;j<=hoist;j++){
      const u=i/chord, v=j/hoist, centre=Math.sin(Math.PI*u), mid=Math.sin(Math.PI*v), loose=1-v, near=Math.min(u,1-u);
      const x=(2*u-1)*(lerp(footHalf,half,v)-half*(lower?.064:.088)*mid);
      const notch=Math.max(0,1-Math.abs((u-torn)/.067)), nick=Math.max(0,1-Math.abs((u-(1-torn*.82))/.044));
      const fray=centre*(.052*Math.sin(i*2.82+ink)+tear*(.92*notch+.41*nick));
      const y=lerp(foot,top,v)+height*(lower?.084:.210)*centre*loose+fray*loose**4;
      const fan=Math.sin(13*Math.atan2(v+.04,near+.08)+3*near)*Math.exp(-4*near-2.6*v);
      const ripple=.062*centre*(mid+.32*loose)*Math.sin(32*u+3.4*v+.65*Math.sin(7*v)+ink);
      row.push([x,y,yardZ+ripple+.24*fan*mid+.155*wear*notch*loose**5]);
      uv.push([u,v,half*(lower?1.23:1.35)]);
    }
    points.push(row);coords.push(uv);
  }
  part.grid(points,coords,1,false);
  const after=m===fore?main:mizzen, braceZ=m.z-(m===mizzen?3.73:4.12), clewZ=braceZ+.78, sheetLeads=[];
  for(const side of [-1,1]){
    sheetLeads.push({spars:[[side*(half+.13),top+.06,yardZ]],deck:lower&&m!==mizzen
      ?[side*.29,Math.min(top-1.65,after.platform+.95),after.z-.12]
      :[side*hull.halfBeam(braceZ)*(m===mizzen?.85:.975),m===mizzen?4.58:hull.deck(braceZ)+.39,braceZ]});
    sheetLeads.push({squareClew:true,toYard:!!lower,spars:[[side*footHalf,foot,yardZ]],
      deck:lower?[side*(lower.half-.06),lower.top+.07,yardZ]:[side*hull.halfBeam(clewZ)*.97,hull.deck(clewZ)+.40,clewZ]});
  }
  return {rig:'square',z:m.z,footY:top,reefBand,clothSize:[2*half,height],gaskets:[bays,bundle],color,sheetLeads,mesh:part,plan:measureCanvas(true,part)};
}

/** A three-cornered sail on a stay or a lateen yard. tack, head and clew in the ship's frame. */
function staySail(rig,{tack,head,clew,color,reefBand,leadZ},hull) {
  const part=new MeshBuilder(), columns=24, rows=27, length=tack[2]-clew[2], height=head[1]-tack[1];
  const scar=6+Math.floor(13*(.5+.5*Math.sin(head[1]*2.61))), weathered=rig==='lateen'||height>6.5, net=[];
  for(let i=0;i<=columns;i++){
    const u=i/columns, hem=mix3(tack,clew,u);
    hem[1]+=.30*Math.sin(Math.PI*u);
    net.push(Array.from({length:rows+1},(_,j)=>{
      const v=j/rows, p=mix3(hem,head,v), body=Math.sin(Math.PI*u)*(1-v), leech=u**4*Math.sin(Math.PI*v);
      const bite=weathered?Math.max(0,1-Math.abs(j-scar)/1.65):0;
      p[0]+=.18*body*(.35+.65*Math.sin(Math.PI*v))+.095*bite*leech;
      p[2]-=tack[2]-(.35+.46*bite+.045*Math.sin(j*2.7))*leech;
      return {p,uv:[u,v,0]};
    }));
  }
  const face=(a,b,c)=>part.tri(a.p,b.p,c.p,[a.uv,b.uv,c.uv],1);
  for(let i=0;i<columns;i++)for(let j=0;j<rows;j++){
    face(net[i][j],net[i+1][j],net[i+1][j+1]);
    if(j+1<rows)face(net[i][j],net[i+1][j+1],net[i][j+1]);
  }
  const lead=rig==='lateen'?4.78:hull.deck(leadZ)+.76;
  return {rig,z:tack[2],footY:tack[1],headY:head[1],headZ:head[2]-tack[2],reefBand,sheetTravel:rig==='lateen'?.37:.56,clothSize:[length,height],color,
    sheetLeads:[-1,1].map(side=>({stayClew:true,spars:[[0,clew[1],-length]],deck:[side*hull.halfBeam(leadZ)*.92,lead,leadZ]})),mesh:part,plan:measureCanvas(false,part)};
}

function bowsprit(mesh,hull,tip) {
  const heel=[0,3.05,9.0], on=t=>mix3(heel,tip,t);
  addSpar(mesh,{from:heel,to:on(.72),radius:t=>lerp(.305,.165,t),seed:14500,sides:16,steps:16,crook:.01,finish:worked(14500,.65)});
  addSpar(mesh,{from:add3(on(.56),[0,.23,-.08]),to:tip,radius:t=>lerp(.141,.060,t),seed:14510,sides:12,steps:10,crook:.02,finish:worked(14510,.35)});
  const along=tip.map((v,i)=>v-heel[i]);
  for(const [t,r,turns] of [[.18,.285,5],[.33,.262,7],[.405,.250,7],[.52,.232,4]])lashing(mesh,{at:on(t),along,radius:r,turns,rope:.026,tint:manila,round:11});
  for(const [t,r] of [[.60,.30],[.70,.27]])lashing(mesh,{at:add3(on(t),[0,.10,0]),along,radius:r,turns:4,rope:.026,tint:tarred,round:10});
  // Gammoning holds the spar down to the stem. The bird leaves no room for a bobstay, so two pairs of guys take the headsails.
  for(let k=0;k<4;k++){ const p=on(.372+.012*k); agedCord(mesh,{points:[[-.27,p[1],p[2]],[-.20,p[1]-.45,p[2]-.12],[0,p[1]-.68,p[2]-.14],[.20,p[1]-.45,p[2]-.12],[.27,p[1],p[2]]],radius:.024,segments:12,sides:5,tint:manila}); }
  for(const side of [-1,1]){
    line(mesh,[side*(hull.halfBeam(10.37)+.10),hull.deck(10.37)+1.2,10.37],on(.72),.036);
    line(mesh,[side*(hull.halfBeam(10.37)+.10),hull.deck(10.37)+1.2,10.37],add3(on(.97),[0,-.05,0]),.022);
  }
  block(mesh,add3(on(.705),[0,-.36,0]),.10);
}

/** Masts, spars, standing rigging and twelve sails. partners are the heights the masts pass the deck at. */
export function rigEvernight(mesh,hull,{top:height,tip,partners}) {
  const fore={z:7.15,top:21.35,partners:partners[0],platform:10.89,radius:.27};
  const main={z:-1.30,top:height,partners:partners[1],platform:12.22,radius:.315};
  const mizzen={z:-7.25,top:17.15,partners:partners[2],platform:11.08,radius:.215};
  const masts=[fore,main,mizzen], on=(m,y,dz=0)=>[0,y,m.z+dz];
  for(const m of masts){ mast(mesh,m); fightingTop(mesh,m); }
  bothSides(mesh,part=>{
    for(const m of masts)shrouds(part,m,hull);
    line(part,on(mizzen,mizzen.top-1.04),[hull.halfBeam(-10.55)*.89,4.62,-10.55],.039);
    line(part,on(main,main.top-1.15),[hull.halfBeam(-3.98),hull.deck(-3.98)+.22,-3.98],.036);
  });
  bowsprit(mesh,hull,tip);
  sagging(mesh,on(main,main.top-.47),on(fore,fore.top-.56),.025,.48);
  sagging(mesh,on(main,main.platform+4.9),on(fore,fore.platform+3.03),.028,.37);
  sagging(mesh,on(mizzen,mizzen.top-.48),on(main,main.platform+4.2),.024,.38);
  line(mesh,on(mizzen,mizzen.top-.81),on(main,main.platform+.63),.039);
  line(mesh,on(mizzen,mizzen.platform+.4),on(main,hull.deck(main.z)+1.0),.046);
  // At the main truck: the put-out sun on what is left of a black flag.
  const ensign=(u,v)=>{
    const x=(u-.42)*1.98, y=v-.5, r=Math.hypot(x,y), a=Math.atan2(y,x), ray=Math.abs((a/TAU*16+16)%1-.5)<.20*(1-smooth(.30,.44,r));
    return (r>.225&&r<.285)||(r>.30&&r<.43&&ray)?[.40,.31,.16]:[.030,.028,.027];
  };
  addPennant(mesh,main.z,main.top,3.62,1.83,ensign,.045);

  const courses=[0,.52], topsails=[.52,.84], topgallants=[.84,1];
  const canvas=[[.036,.033,.031],[.047,.042,.038],[.060,.053,.047],[.037,.038,.040],[.048,.046,.044],[.068,.061,.054]], sails=[];
  const square=(m,top,foot,half,lower,reefBand,ink,wear,tear=wear)=>{ sails.push(squareSail(m,{top,foot,half,lower,reefBand,color:canvas[ink],ink,wear,tear},masts,hull)); return {top,half}; };
  const foresail=square(fore,10.43,4.06,5.82,null,courses,1,.75,1.326);
  const foretop=square(fore,15.44,10.77,4.34,foresail,topsails,3,.41);
  square(fore,19.48,15.83,2.94,foretop,topgallants,5,.38);
  const mainsail=square(main,11.80,4.10,6.48,null,courses,0,.96,1.597);
  const maintop=square(main,17.74,12.10,4.93,mainsail,topsails,2,.43);
  square(main,21.90,18.06,3.37,maintop,topgallants,4,.77,1.093);
  square(mizzen,15.63,11.45,2.72,{top:10.97,half:3.34},topsails,2,.37);
  const stay=(from,to,lo,hi,length,rise,color,reefBand,leadZ)=>{
    line(mesh,from,to,.039);
    const tack=mix3(from,to,lo);
    sails.push(staySail('jib',{tack,head:mix3(from,to,hi),clew:[0,tack[1]+rise,tack[2]-length],color,reefBand,leadZ},hull));
  };
  stay(tip,on(fore,fore.top-2.03),.10,.73,6.22,-.63,[.056,.050,.045],[.27,.89],9.65);
  stay([0,hull.deck(12.55)+.94,12.55],on(fore,fore.platform+.54),.06,.83,4.31,.36,[.043,.039,.036],courses,6.53);
  stay(on(fore,hull.deck(fore.z)+.95,-.20),on(main,main.platform+.55,.27),.09,.626,6.62,.29,[.038,.035,.033],courses,-1.94);
  stay(on(fore,fore.platform+.72,-.20),on(main,main.top-2.24,.27),.06,.625,6.76,-.22,[.048,.044,.040],topsails,-2.48);
  // The lateen is laced to a long yard slung across the mizzen.
  const heel=on(mizzen,6.12,3.16), peak=on(mizzen,14.18,-5.43), spar=t=>mix3(heel,peak,t);
  addSpar(mesh,{from:heel,to:peak,radius:t=>lerp(.117,.055,t),seed:14600,sides:12,steps:16,crook:.03,finish:worked(14600,.45)});
  for(let j=0;j<11;j++){ const t=(j+.28)/11; lashing(mesh,{at:spar(t),along:peak.map((v,i)=>v-heel[i]),radius:lerp(.117,.055,t),turns:2,rope:.014,tint:manila,round:9}); }
  line(mesh,on(mizzen,mizzen.platform+.28),spar(.39),.053);
  line(mesh,on(mizzen,mizzen.top-.61),spar(.82),.031);
  sails.push(staySail('lateen',{tack:spar(.035),head:spar(.96),clew:on(mizzen,6.55,-4.92),color:[.047,.042,.037],reefBand:courses,leadZ:-11.80},hull));
  return {sails,masts:masts.map(m=>({z:m.z,foot:m.partners})),flexMasts:masts.map(m=>({z:m.z,top:m.top,base:m.partners+.42}))};
}
