import { ExtrudeGeometry, Shape, Vector2 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, clamp, lerp, mix3, scale3, smooth } from '../core/math.js';
import { shoreCanvas } from '../shaders/vessels.js';
import { MeshBuilder } from './geometry.js';
import { hullData } from './hull-data.js';
import { vesselMaterial } from './materials.js';
import { addSpar, agedCord, boardCut, chance, lashing, sawn, sweptTimber, wander } from './parts/aged-timber.js';
import { bevelledBeam, shapedTimber } from './parts/timber.js';
import { addGeometry } from './parts/to-mesh.js';

// The ship met in the fog: a two-masted coaster of an old build, high in the stern, long out of anyone's care.
// Metres in her own frame, bow towards +z, the sea near y=0. Nobody is modelled aboard.
export const fogShip={length:17.6,beam:5,depth:2,sternTaper:.5};
const lines=hullData(fogShip), stern=-8.8, bow=8.78, breakZ=-4.5, poop=1.05;
const white=[1,1,1], hemp=[.075,.062,.043], iron=[.05,.036,.026], pitchDark=[.010,.009,.008];
const levels=[0,.19,.32,.44,.55,.64,.72,.80,.873,.94,1];
const strake=[[0,0],[.042,.05],[.034,.94],[.004,1],[-.03,1],[-.03,0]];

/** One long board on the ship's side. row(f,z) gives [half-breadth, height] at fraction f across the board. */
function sideBoard(mesh,{side,from,to,row,seed,coat,stock=.12,feather=()=>1}) {
  const steps=Math.max(3,Math.ceil((to-from)/.45));
  addGeometry(mesh,shapedTimber({section:strake,steps,frame:(offset,f,t)=>{
    const z=side>0?lerp(from,to,t):lerp(to,from,t);
    // Knocks have taken pieces off the lower edge, and the whole board has sprung a little.
    const chip=f<.1?.10*Math.max(0,wander(z*1.7,seed))+.05*Math.max(0,wander(z*5,seed+2)):0;
    const [x,y]=row(f+chip,z), sprung=.016*wander(z*.8,seed+4);
    return {point:[side*(x+(offset+sprung)*feather(z)),y,z],
      tint:[clamp(coat+.25*wander(z*.6,seed+7),0,1),(f<.1||f>.9?-.45:.12+.3*wander(z,seed+9)),stock],cut:boardCut(seed,z,f,offset)};
  }}),white,vesselMaterial.agedPlanking);
}

function buildSides(mesh) {
  // Behind the planks only the dark of the hold. It shows where a board has gone.
  for(const side of [-1,1]){
    const rows=Array.from({length:37},(_,i)=>lerp(stern+.05,bow-.12,i/36)).map(z=>levels.map(s=>lines.section(0,z,s,side,-.07*smooth(0,.6,lines.halfBeam(z)))));
    mesh.grid(rows,rows.map(row=>row.map(()=>pitchDark)),0,side>0);
  }
  const lost=new Set(['1,8,1','1,7,3','-1,9,2','-1,7,0','-1,8,3']);
  const feather=z=>.2+.8*smooth(0,.9,lines.halfBeam(z));
  for(const side of [-1,1]){
    for(let band=0;band<levels.length-1;band++){
      const jog=1.1*wander(band*2.7,side+3), cuts=[stern,-4.3+jog,.2-jog,4.6+.6*jog,bow];
      for(let k=0;k<4;k++){
        if(lost.has([side,band,k].join()))continue;
        const seed=20*band+4*k+(side>0?900:300);
        sideBoard(mesh,{side,from:cuts[k],to:cuts[k+1],seed,feather,coat:band<5?.95:.62-.06*(band-5),stock:.08+.12*chance(seed),
          row:(f,z)=>{ const p=lines.section(0,z,lerp(levels[band],levels[band+1],f),1,0); return [p[0],p[1]]; }});
      }
    }
    // The bulwark has lost some of its planks, so daylight shows between the timbers.
    const above=(low,high)=>(f,z)=>{ const h=lerp(low,high,f)*(1+.45*smooth(2,8.8,z)); return [lines.halfBeam(z)*(1-.045*h),lines.deck(z)+h]; };
    const waist=[[0,-4.5,-1.1],[0,-1.1,2.8],[0,2.8,5.9],[0,5.9,8.5],[1,-4.5,-2.2],...(side>0?[[1,.9,3.7]]:[[1,-2.2,.7]]),[1,4.8,8.45]];
    for(const [row,a,b] of waist)sideBoard(mesh,{side,from:a,to:b,seed:1300+row*60+Math.round(a*7)+(side>0?31:0),coat:.38,feather,row:above(.02+row*.31,.30+row*.31)});
    for(let row=0;row<5;row++){
      if(side<0 && row===3)continue;
      sideBoard(mesh,{side,from:stern+.03*row,to:row===4?-5.6:breakZ,seed:1500+row*19+(side>0?7:0),coat:.45-.05*row,row:above(.02+row*.31,.31+row*.31)});
    }
    for(let i=0;i<13;i++){
      const z=-4.2+i*1.03;
      if(z>8.1 || side>0 && i===6)continue;
      const height=.74*(1+.45*smooth(2,8.8,z)), post=bevelledBeam({width:.13,height,length:.15,bevel:.012});
      addGeometry(mesh,sawn(post,{seed:1700+i+(side>0?40:0),grain:'y',coat:.25,rub:.1})
        .rotateZ(side*.05+.05*wander(i,side)).translate(side*(lines.halfBeam(z)*.965-.09),lines.deck(z)+height/2-.02,z),white,vesselMaterial.agedTimber);
    }
    // What is left of the rail.
    for(const [a,b,lift] of side>0?[[-4.4,-.6,0],[2.4,8.4,0]]:[[-4.4,2.1,0],[3.6,8.4,0]])
      addGeometry(mesh,shapedTimber({section:[[-.13,0],[.10,0],[.12,.05],[.09,.09],[-.13,.09]],steps:10,frame:(o,h,t)=>{
        const z=side>0?lerp(a,b,t):lerp(b,a,t),top=.66*(1+.45*smooth(2,8.8,z))+lift+.02*wander(z*.7,side);
        return {point:[side*(lines.halfBeam(z)*(1-.045*top)+o*smooth(0,.5,lines.halfBeam(z))),lines.deck(z)+top+h,z],tint:[.2,.25,.15],cut:boardCut(1800+side,z,(o+.13)/.25)};
      }}),white,vesselMaterial.agedPlanking);
  }
}

function buildStern(mesh) {
  const half=y=>{
    const deck=lines.deck(stern);
    if(y>=deck)return lines.halfBeam(stern)*(1-.045*(y-deck));
    let s=.5; for(let step=.25;step>.001;step/=2)s+=(lines.section(0,stern,s,1,0)[1]<y?step:-step);
    return lines.section(0,stern,s,1,0)[0];
  };
  const keel=lines.keel(stern)+.03, top=lines.deck(stern)+1.6, count=13;
  for(let i=0;i<count;i++){
    const y0=lerp(keel,top,i/count)+.012,y1=lerp(keel,top,(i+1)/count);
    if(i===9)continue;
    const w0=half(y0)+.03,w1=half(y1)+.03, sag=.03*wander(i*1.7,8);
    const board=new ExtrudeGeometry(new Shape([new Vector2(-w0,y0+sag),new Vector2(w0,y0),new Vector2(w1,y1),new Vector2(-w1,y1+sag)]),
      {depth:.055,bevelSize:.006,bevelOffset:-.006,bevelThickness:.006,bevelSegments:1});
    addGeometry(mesh,sawn(toCreasedNormals(board,Math.PI/5),{seed:2000+i*7,grain:'x',coat:i<6?.9:.42,rub:.08}).translate(0,0,stern-.05-.012*chance(i)),white,vesselMaterial.agedPlanking);
  }
  mesh.box(-half(top-.1)+.1,keel+.2,stern+.03,half(top-.1)-.1,top-.25,stern+.07,pitchDark,0);
  // Two stern lights, their glass long gone.
  for(const x of [-.75,.75]){
    const y=lines.deck(stern)+.62;
    mesh.box(x-.27,y-.24,stern-.085,x+.27,y+.24,stern-.02,pitchDark,0);
    for(const [w,h,dx,dy] of [[.70,.08,0,.28],[.70,.08,0,-.28],[.08,.64,-.31,0],[.08,.64,.31,0]])
      addGeometry(mesh,sawn(bevelledBeam({width:w,height:h,length:.08,bevel:.008}),{seed:2100+Math.round(9*x+5*dx),grain:w>h?'x':'y',coat:.3}).translate(x+dx,y+dy,stern-.10),white,vesselMaterial.agedTimber);
  }
  const rudder=bevelledBeam({width:.16,height:2.9,length:.95,bevel:.02});
  addGeometry(mesh,sawn(rudder,{seed:2200,grain:'y',coat:.85}).rotateX(-.12).translate(0,.25,stern-.52),white,vesselMaterial.agedTimber);
  addGeometry(mesh,sweptTimber({rows:[[-1.2,7.2,.13],[-.55,8.15,.15],[.5,8.72,.16],[1.7,8.98,.15],[2.75,9.08,.12]],seed:2300,history:[.6,.1,.1]}),white,vesselMaterial.agedTimber);
  addGeometry(mesh,sawn(bevelledBeam({width:.2,height:.26,length:14.2,bevel:.03}),{seed:2310,coat:.95}).translate(0,-1.2,-.7),white,vesselMaterial.agedTimber);
}

function buildDecks(mesh) {
  const plank=[[0,0],[1,0],[1,1],[0,1]];
  const lay=(from,to,height,seed,gone=()=>false)=>{
    for(let i=0;i<16;i++){
      const x0=-2.4+i*.3, reach=Math.max(Math.abs(x0),Math.abs(x0+.3))+.04;
      if(gone(i))continue;
      let a=from,b=to;
      while(b>a && lines.halfBeam(b)*.96<reach)b-=.12;
      while(a<b && lines.halfBeam(a)*.96<reach)a+=.12;
      if(b-a<.3)continue;
      addGeometry(mesh,shapedTimber({section:plank,steps:Math.ceil((b-a)/.9),frame:(f,h,t)=>{
        const z=lerp(a,b,t);
        return {point:[x0+.292*f,lines.deck(z)+height-.05*(1-h)+.01*wander(z*.6,seed+i),z],tint:[.05,.1+.25*wander(z*.5,i),.1],cut:boardCut(seed+i*3,z,f)};
      }}),white,vesselMaterial.agedDeck);
    }
  };
  lay(breakZ,8.5,-.02,2400);
  lay(stern+.05,breakZ,poop,2500,i=>i===4||i===11);
  // The break of the poop: a doorway stands open on the dark.
  const wide=lines.halfBeam(breakZ)*.95, floor=lines.deck(breakZ);
  mesh.box(-wide,floor,breakZ-.09,wide,floor+poop-.06,breakZ-.05,pitchDark,0);
  for(let x=-wide+.14;x<wide;x+=.27)if(Math.abs(x+.7)>.36)
    addGeometry(mesh,sawn(bevelledBeam({width:.255,height:poop,length:.05,bevel:.008}),{seed:2600+Math.round(x*10),grain:'y',coat:.4}).translate(x,floor+poop/2,breakZ),white,vesselMaterial.agedPlanking);
  // Main hatch, half its covers missing, then the windlass and the tiller lashed amidships.
  const hatch=lines.deck(3.4);
  for(const [w,l,x,z] of [[2.0,.11,0,2.5],[2.0,.11,0,4.2],[.11,1.8,-.95,3.35],[.11,1.8,.95,3.35]])
    addGeometry(mesh,sawn(bevelledBeam({width:w,height:.36,length:l,bevel:.014}),{seed:2700+Math.round(7*x+z),grain:w>l?'x':'z',coat:.3,rub:.2}).translate(x,hatch+.15,z),white,vesselMaterial.agedTimber);
  mesh.box(-.9,hatch,2.55,.9,hatch+.04,4.15,pitchDark,0);
  for(const x of [-.68,-.33,.42])addGeometry(mesh,sawn(bevelledBeam({width:.32,height:.05,length:1.75,bevel:.008}),{seed:2720+Math.round(x*9),rub:.3}).rotateY(x>0?.16:0).translate(x,hatch+.34,3.35),white,vesselMaterial.agedDeck);
  addSpar(mesh,{from:[-1.05,lines.deck(6.4)+.5,6.4],to:[1.05,lines.deck(6.4)+.5,6.4],radius:t=>.17+.03*Math.sin(TAU*3*t),seed:2800,finish:()=>[.3,.3,.15]});
  for(const x of [-1.1,1.1])addGeometry(mesh,sawn(bevelledBeam({width:.16,height:1,length:.3,bevel:.02}),{seed:2810,grain:'y',coat:.3}).translate(x,lines.deck(6.4)+.45,6.4),white,vesselMaterial.agedTimber);
  addSpar(mesh,{from:[0,lines.deck(-8.6)+poop+.65,-8.7],to:[.12,lines.deck(-7)+poop+.75,-6.95],radius:t=>lerp(.075,.045,t),seed:2820,finish:()=>[.1,.5,.4]});
}

const spar=(mesh,from,to,r0,r1,seed,bare=.2)=>addSpar(mesh,{from,to,radius:t=>lerp(r0,r1,t),seed,sides:12,steps:14,crook:.02,
  finish:t=>[clamp(.35+.3*wander(5*t,seed),0,1),bare+.3*wander(9*t,seed+2),.16]});
function rope(mesh,a,b,radius,slack=.01) {
  const long=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  agedCord(mesh,{points:[0,.25,.5,.75,1].map(t=>{ const p=mix3(a,b,t); p[1]-=4*t*(1-t)*slack*long; return p; }),radius,segments:slack>.02?14:6,sides:5,tint:hemp});
}
// A parted end hangs from aloft and curls where it was cut.
function looseEnd(mesh,[x,y,z],length,seed) {
  agedCord(mesh,{points:[0,.3,.6,.85,1].map(t=>[x+.35*t*wander(t*2,seed)+.25*t*t,y-length*t+.18*length*t**6,z-.4*t*t+.2*t*wander(t*2,seed+4)]),radius:.022,segments:14,sides:5,tint:hemp});
}

const mainHead=[0,10.7,.95], sprit=[0,4.35,12.6];
const yard=u=>[lerp(-4.2,4.2,u),lerp(8.35,9.75,u),1.42+lerp(.95,-.95,u)];
const mainSail=(u,v)=>{
  const head=mix3([.02,7.75,.62],[.42,10.0,-3.55],u),foot=mix3([0,2.95,.70],[.62,3.1,-3.95],u), p=mix3(head,foot,v);
  p[0]+=.62*Math.sin(Math.PI*u)*Math.sin(Math.PI*Math.min(1,.12+.9*v)); return p;
};
const mizzenSail=(u,v)=>{
  const head=mix3([.02,6.4,-6.42],[.42,7.45,-8.75],u),foot=mix3([0,3.7,-6.35],[.5,3.75,-9.1],u), p=mix3(head,foot,v);
  p[0]+=.3*Math.sin(Math.PI*u)*Math.sin(Math.PI*Math.min(1,.15+.85*v)); return p;
};
const squareSail=(u,v)=>{ const p=yard(u); return [p[0]*(1+.05*v),p[1]-.1-3.9*v,p[2]+.7*Math.sin(Math.PI*Math.min(1,.8*v))]; };
const jibSail=(u,v)=>{ const p=mix3(mainHead,sprit,lerp(.36,.93,u)); return [p[0]+.55*v,p[1]-.05-lerp(4.1,1.2,u)*v,p[2]-lerp(2.6,1.5,u)*v]; };

function buildRig(mesh) {
  const step=lines.deck(1.3);
  spar(mesh,[0,step-.3,1.3],[0,11.1,.92],.205,.135,3000);
  spar(mesh,[.03,10.0,1.18],[.12,12.95,1.02],.095,.062,3010,.05);
  // The topmast broke above the cap. Its upper half still hangs by the rigging that held it.
  for(const [dx,dz,h] of [[-.03,.02,.62],[.035,.01,.42],[0,-.04,.8],[.02,.045,.3]])
    spar(mesh,[.12+dx,12.75,1.02+dz],[.13+dx*1.8,12.95+h,1.0+dz*1.7],.026,.004,3020+Math.round(dx*90),.6);
  spar(mesh,[.62,11.25,1.30],[1.75,7.45,1.85],.045,.07,3030);
  rope(mesh,[.12,12.6,1.02],[.66,11.1,1.32],.022,.12); rope(mesh,[0,10.6,1],[1.25,9.1,1.6],.02,.1);
  addGeometry(mesh,sawn(bevelledBeam({width:1.7,height:.1,length:.16,bevel:.012}),{seed:3040,grain:'x',coat:.3}).translate(0,10.35,1.0),white,vesselMaterial.agedTimber);
  addGeometry(mesh,sawn(bevelledBeam({width:.44,height:.14,length:.62,bevel:.012}),{seed:3050,coat:.3}).translate(0,10.95,1.02),white,vesselMaterial.agedTimber);
  const y0=yard(0),y1=yard(1),mid=yard(.5);
  spar(mesh,y0,mid,.055,.115,3060); spar(mesh,mid,y1,.115,.055,3070);
  lashing(mesh,{at:mid,along:[1,.16,-.2],radius:.115,turns:6,rope:.022,tint:hemp});
  for(const [u,turns] of [[.06,3],[.2,2],[.37,3],[.6,2],[.78,3],[.93,3]])lashing(mesh,{at:yard(u),along:[1,.16,-.2],radius:.085,turns,rope:.02,tint:hemp});
  spar(mesh,[.02,7.75,.68],[.45,10.2,-3.95],.09,.055,3080);
  spar(mesh,[.03,2.72,.72],[.66,2.9,-4.3],.10,.075,3090);
  spar(mesh,[0,lines.deck(-6.2)+poop-.3,-6.2],[0,9.3,-6.62],.135,.06,3100);
  spar(mesh,[.02,6.45,-6.45],[.46,7.6,-9.05],.062,.04,3110); spar(mesh,[.02,3.5,-6.3],[.55,3.62,-9.55],.07,.045,3120);
  spar(mesh,[0,lines.deck(7)+.45,6.7],sprit,.16,.075,3130);
  rope(mesh,mainHead,sprit,.034,.006); rope(mesh,[0,10.6,1],[0,lines.deck(8.2)+1.0,8.4],.036,.005);
  rope(mesh,sprit,[0,.35,8.75],.03,.004); rope(mesh,[0,9.1,-6.6],[0,10.2,.85],.024,.05); rope(mesh,[.45,10.1,-3.9],[0,11,.95],.02,.02);
  rope(mesh,[.46,7.6,-9],[0,9.1,-6.6],.018,.03); rope(mesh,y0,[0,10.9,1],.02,.05); rope(mesh,y1,[0,10.9,1],.02,.02);
  rope(mesh,y0,[-1.9,lines.deck(-4)+1.8,-4.6],.018,.09); rope(mesh,[.62,2.88,-4.1],[.1,lines.deck(-4.4)+poop+.1,-4.9],.022,.05);
  const lost=new Set(['1,3','-1,1']);
  for(const side of [-1,1]){
    const foot=i=>{ const z=1.35-i*.62; return [side*(lines.halfBeam(z)+.10),lines.deck(z)+.55,z]; };
    const head=[side*.12,10.3,1.0], at=(i,t)=>mix3(foot(i),head,t);
    for(let i=0;i<4;i++)if(!lost.has([side,i].join()))rope(mesh,foot(i),head,.034,.004);
    // Ratlines, one in three carried away.
    for(let k=1;k<17;k++)for(let i=0;i<3;i++){
      if(chance(k*7+i*3+side*40)<.42 || lost.has([side,i].join()) || lost.has([side,i+1].join()))continue;
      const t=k*.05; rope(mesh,at(i,t),at(i+1,t),.014,.05+.1*chance(k+i));
    }
    for(const z of [-6.0,-6.9])rope(mesh,[side*(lines.halfBeam(z)*.95),lines.deck(z)+1.55,z],[side*.05,8.7,-6.55],.026,side>0&&z<-6.5?.05:.005);
  }
  looseEnd(mesh,[.1,10.2,.7],5.4,1); looseEnd(mesh,yard(.03),3.6,5); looseEnd(mesh,yard(.98),4.4,9); looseEnd(mesh,[.44,10,-3.8],3.2,13);
  looseEnd(mesh,[-.11,10.2,1.1],7.2,17); looseEnd(mesh,[.05,8.6,-6.6],3.9,21); looseEnd(mesh,[0,4.3,12.4],1.7,25);
}

/** A width of rotten canvas, sound at the head and torn free below. point(u,v): v runs 0 at the head to 1 at the foot. */
function rag(mesh,point,from,to,end,seed,held=.25) {
  const rows=[],tints=[],across=5,down=18;
  for(let i=0;i<=down;i++){
    const t=i/down, free=smooth(held,1,t), mid=(from+to)/2+.35*(to-from)*free*wander(t*2.3,seed);
    const gap=side=>clamp(.03+.24*free+.34*Math.max(0,wander(t*4.6,seed+side))*smooth(.1,.4,t)+.1*wander(t*13,seed+side*3)*free,0,.46);
    const a=lerp(from,mid,2*gap(1)),b=lerp(to,mid,2*gap(5)), row=[],tint=[];
    for(let j=0;j<=across;j++){
      const w=j/across, short=1-.42*free**3*chance(seed*3+j);
      const p=point(lerp(a,b,w),end*t*short), curl=free*free;
      p[0]+=curl*(.30*wander(t*2.1+w*.6,seed+11)+.22*(w-.5)); p[2]+=curl*(.26*wander(t*2.4+w*.8,seed+17)-.18);
      row.push(p);
      const rot=.5+.5*wander(3*w+t*4,seed+23);
      tint.push(scale3(mix3([.285,.254,.194],[.118,.096,.066],clamp(.55*t+.42*rot-.1,0,1)),.86+.2*chance(seed)+.10*wander(t*9+w*5,seed+29)));
    }
    rows.push(row);tints.push(tint);
  }
  mesh.grid(rows,tints,shoreCanvas,false); mesh.grid(rows,tints,shoreCanvas,true);
}

function buildSail(point,cloths) {
  const mesh=new MeshBuilder();
  cloths.forEach(([from,to,end,held],i)=>rag(mesh,point,from,to,end,point(0,0)[2]*3+i*5+1,held));
  return mesh.build();
}

function buildLantern(mesh) {
  const top=lines.deck(stern)+1.6, [x,y,z]=lampAt;
  mesh.cyl([x,top-.4,stern-.02],[x,y+.62,stern-.12],.035,.03,7,iron,vesselMaterial.rustedIron,true);
  mesh.cyl([x,y+.62,stern-.12],[x,y+.52,z],.028,.022,7,iron,vesselMaterial.rustedIron,true);
  mesh.cyl([x,y+.52,z],[x,y+.36,z],.012,.012,5,iron,vesselMaterial.rustedIron);
  mesh.cyl([x,y-.26,z],[x,y-.19,z],.15,.19,10,iron,vesselMaterial.rustedIron,true);
  mesh.cyl([x,y-.19,z],[x,y+.17,z],.17,.15,10,[.42,.33,.17],3,true);
  mesh.cyl([x,y+.17,z],[x,y+.36,z],.21,.05,10,iron,vesselMaterial.rustedIron,true);
  for(let i=0;i<6;i++){ const a=TAU*i/6,c=Math.cos(a),s=Math.sin(a); mesh.cyl([x+.185*c,y-.2,z+.185*s],[x+.165*c,y+.18,z+.165*s],.012,.012,5,iron,vesselMaterial.rustedIron); }
}

export const lampAt=[.35,4.05,stern-.42];

/** The hull with her standing rig, and each rotten sail with the line [height, rise per metre aft-to-fore] it hangs from. */
export function buildFogShip() {
  const hull=new MeshBuilder();
  buildSides(hull); buildStern(hull); buildDecks(hull); buildRig(hull); buildLantern(hull);
  return {hull:hull.build(),sails:[
    {mesh:buildSail(mainSail,[[0,.13,.96,.7],[.13,.27,.74,.35],[.28,.40,.35,.1],[.41,.53,.52,.2],[.54,.67,.88,.45],[.67,.80,.60,.3],[.81,1,.98,.6]]),line:[8.1,-.53],across:true,rate:.61},
    {mesh:buildSail(squareSail,[[.05,.17,.62,.2],[.18,.29,.28,.1],[.33,.45,.95,.35],[.56,.68,.80,.3],[.69,.80,.38,.1],[.82,.95,.70,.2]]),line:[9.0,0],across:false,rate:.83},
    {mesh:buildSail(mizzenSail,[[0,.22,.9,.5],[.23,.42,.42,.1],[.46,.63,.66,.2],[.74,.97,.50,.2]]),line:[3.6,-.45],across:true,rate:.94},
    {mesh:buildSail(jibSail,[[0,.17,.55,.1],[.18,.36,.9,.3],[.40,.55,.48,.1],[.66,.82,.8,.2]]),line:[11.3,-.545],across:true,rate:1.13}
  ]};
}
