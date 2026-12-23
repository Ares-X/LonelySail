// What the hillside was built up with: dry-stone walls where a plot was dug in or banked out, stepping
// stones from each door to the lane, and the field walls above the last houses.
import sceneLabels from '../../core/scene-identifiers.js';
import {ground,inChurchyard,nearestLane,nearestPlot} from '../../world/port-shores.js';
import {inYard} from '../../world/home-farms.js';
import {farms} from './port/farms.js';
import {lookout} from './port/lookout.js';
import {saltAir} from './port/weathering.js';

const at=(x,z)=>ground('home',x,z);
const course=.34;

function block(K,g,tint,at,size,yaw,tilt=0) {
  K.box(g,'rock',tint,...at,...size,[K.rand(-.02,.02),yaw+K.rand(-.035,.035),tilt+K.rand(-.02,.02)],K.rand(.62,1.1)).userData.slab=true;
}

// Rough blocks in courses, broken at the joints of the course below, under a row of copes that follows the top.
// `line` holds [x,z,foot,top] about a metre apart. Built against a bank the courses lie level; over open ground
// they run with it.
function drystone(K,g,line,level=true) {
  const thick=level?.62:.5;
  for(let i=1;i<line.length;i++) {
    const [x,z,foot,top]=line[i-1],[u,v,foot2,top2]=line[i];
    const run=Math.hypot(u-x,v-z),yaw=Math.atan2(z-v,u-x),dx=(u-x)/run,dz=(v-z)/run;
    const low=level?Math.min(foot,foot2):(foot+foot2)/2,high=(top+top2)/2;
    if(high-low<.3)continue;
    const tilt=Math.atan2(top2-top,run),tilted=level?0:tilt;
    // Earth and rubble behind the face.
    K.box(g,'rock',0x4c463d,(x+u)/2,(low+high)/2-.12,(z+v)/2,run+.06,high-low-.2,thick*.74,[0,yaw,tilted]);
    const base=level?0:low,first=Math.floor((low-base)/course),last=Math.ceil((high-base)/course);
    for(let k=first;k<last;k++) {
      const y=base+k*course,h=Math.min(high,y+course)-y;
      if(h<.09)continue;
      const cut=K.rand(.36,.64), odd=k%2 ? .5 : 0;
      for(const [a,b] of [[-odd*cut,cut-odd*.4],[cut-odd*.4,1-odd*cut]]) {
        const s=(a+b)/2*run, w=(b-a)*run-.025, swell=K.rand(-.045,.05);
        if(w<.12)continue;
        block(K,g,K.rand()<.2?0x8d8068:0xa99c84,[x+dx*s+dz*swell,y+h/2+(s-run/2)*Math.tan(tilted),z+dz*s-dx*swell],
          [w,h-.022,thick+K.rand(-.02,.07)],yaw,tilted);
      }
    }
    if(Math.abs(tilt)<.42)block(K,g,0xb8ab94,[(x+u)/2,high+.05,(z+v)/2],[run/Math.cos(tilt)+.02,K.rand(.17,.23),thick+.1],yaw,tilt);
  }
}

function rail(K,g,line) {
  let before=null;
  line.forEach(([x,z,,top],i)=>{
    if(i%2 && i<line.length-1)return;
    K.box(g,'oak',0x443935,x,top+.42,z,.12,1.02,.12);
    const head=[x,top+.84,z], waist=[x,top+.45,z];
    if(before) {
      K.beam(g,0x74513a,before[0],head,.085,.1);
      K.beam(g,0x6a4c38,before[1],waist,.07,.085);
    }
    before=[head,waist];
  });
}

// Walk round a plot a pace and a half outside the house and build where the yard and the hill are not level.
function plotWalls(K,g,{at:[a,sill,c],width,depth,yaw}) {
  const off=2.7,w=width/2+off,back=-depth-off,co=Math.cos(yaw),si=Math.sin(yaw);
  const world=(u,v)=>[a+u*co+v*si,c+v*co-u*si];
  const corners=[[-w,off],[w,off],[w,back],[-w,back],[-w,off]];
  let run=[],kind=0;
  const build=()=>{
    if(run.length>2) {
      // Either end steps down into the bank.
      for(const p of [run[0],run.at(-1)])p[3]=(p[2]+p[3])/2;
      drystone(K,g,run);
      if(kind<0 && Math.max(...run.map(p=>p[3]-p[2]))>2.1)rail(K,g,run);
    }
    run=[];
  };
  for(let i=1;i<corners.length;i++) {
    const [u0,v0]=corners[i-1],[u1,v1]=corners[i],long=Math.hypot(u1-u0,v1-v0),n=Math.round(long/.96);
    const nu=(v1-v0)/long,nv=(u1-u0)/long;
    for(let j=i>1?1:0;j<=n;j++) {
      const u=u0+(u1-u0)*j/n,v=v0+(v1-v0)*j/n;
      const [ox,oz]=world(u+nu*1.25,v+nv*1.25),hill=at(ox,oz),rise=hill-sill,low=Math.min(hill,at(...world(u+nu*2.4,v+nv*2.4)));
      // Beside a lane the wall stands closer to the house. Behind a lower neighbour it stands right at their
      // back, clear of the drop, and is theirs as well.
      let back=0,x,z,clear=false;
      for(;back<1.7 && !clear;back+=.2) {
        [x,z]=world(u-nu*back,v-nv*back);
        clear=nearestPlot('home',x,z).margin>Math.min(off-back-.1,.95) && nearestLane('home',x,z).nearest>2.05 && !inChurchyard(x,z);
      }
      const above=nearestPlot('home',ox,oz),shared=rise>0 && above.margin<3.4 && above.sill>sill+.3;
      const next=!clear || shared || Math.abs(rise)<.38 ? 0 : Math.sign(rise);
      if(next!==kind){build();kind=next;}
      if(next)run.push(next<0 ? [x,z,low-.55,sill+.13] : [x,z,sill-.3,hill+.16]);
    }
  }
  build();
}

// The nearest point of either lane, for the end of a doorstep path.
function laneBeside(plan,x,z) {
  let best=null,reach=Infinity;
  for(const {points} of plan.walks.slice(2))for(let i=1;i<points.length;i++) {
    const [a,b,c]=points[i-1],[u,y,v]=points[i];
    const t=Math.max(0,Math.min(1,((x-a)*(u-a)+(z-c)*(v-c))/((u-a)**2+(v-c)**2)));
    const p=[a+t*(u-a),b+t*(y-b),c+t*(v-c)],d=Math.hypot(p[0]-x,p[2]-z);
    if(d<reach){reach=d;best=p;}
  }
  return best;
}

function doorstep(K,g,plan,{at:[a,sill,c],width,yaw}) {
  const co=Math.cos(yaw),si=Math.sin(yaw),world=(u,v)=>[a+u*co+v*si,c+v*co-u*si];
  const lane=laneBeside(plan,a,c),side=Math.sign((lane[0]-a)*co-(lane[2]-c)*si)||1;
  const line=[world(0,.8),world(side*(width/2+.9),1.35)],gate=laneBeside(plan,...line[1]);
  if(Math.abs(gate[1]-sill)>2.4 || Math.hypot(gate[0]-line[1][0],gate[2]-line[1][1])>13)return;
  line.push([gate[0],gate[2]]);
  for(let i=1;i<line.length;i++) {
    const [x,z]=line[i-1],[u,v]=line[i],long=Math.hypot(u-x,v-z),n=Math.ceil(long/.68);
    for(let j=0;j<n;j++) {
      const t=(j+.5)/n,px=x+t*(u-x),pz=z+t*(v-z);
      if(i===2 && Math.hypot(px-u,pz-v)<1.5)break;
      // Each lies along the slope, bedded in the turf.
      const step=.3/long,fall=at(px+step*(u-x),pz+step*(v-z))-at(px-step*(u-x),pz-step*(v-z));
      const slab=K.box(g,'rock',0x857b6b,px+K.rand(-.09,.09),at(px,pz)-.09,pz+K.rand(-.09,.09),K.rand(.72,1.02),.26,K.rand(.5,.62),null,K.rand(.62,1));
      slab.rotation.set(-Math.atan2(fall,.6),Math.atan2(u-x,v-z)+K.rand(-.16,.16),0,'YXZ');
      slab.userData.slab=true;
    }
  }
}

// Walls round the worked ground and over the upper hill, in x and metres south of the berth. Winters have opened gaps in them.
const fields=[
  [[-13,113.5],[-8,112],[-3,113]],
  [[-11,100.5],[-6,99.5],[0,101]],
  [[-105,146],[-90,146]],
  [[-90,140],[-75.5,140],[-68,146]],
  [[-47,156],[-30,157],[-14,157]],
  [[-47,169],[-30,169.5],[-14,169]],
  [[43,154],[56.5,154],[57,149.2],[69,149]],
  [[43,168],[56,168],[69,162]],
  [[61,145],[70,148],[79,156]],
  [[69,150],[69,162],[63,188]],
  [[-8,198],[8,197],[24,197],[38,198.5],[63,189]],
  [[-81,185],[-95,181],[-113,188]],
];
function fieldWall(K,g,line) {
  let run=[];
  // Both ends have tumbled down to the turf.
  const build=()=>{
    if(run.length>5) {
      for(const [k,left] of [[0,.42],[1,.62],[2,.86]])for(const p of [run[k],run.at(-1-k)])p[3]=p[2]+(p[3]-p[2])*left;
      drystone(K,g,run,false);
    }
    run=[];
  };
  for(let i=1;i<line.length;i++) {
    const [x,d]=line[i-1],[u,e]=line[i],n=Math.round(Math.hypot(u-x,e-d)/.95);
    for(let j=i>1?1:0;j<=n;j++) {
      const t=j/n,px=x+t*(u-x)+.5*Math.sin(t*7+x),pz=-(d+t*(e-d)+.5*Math.sin(t*9+d)),y=at(px,pz);
      if(nearestLane('home',px,pz).nearest<2.4 || nearestPlot('home',px,pz).margin<1.5 || inYard(px,pz,.3) || Math.sin(px*.31+pz*.17)>.965){build();continue;}
      run.push([px,pz,y-.4,y+.86+.08*Math.sin(px*1.3)]);
    }
  }
  build();
}

// Flags laid at the mouth of the east lane. The outer ones have sunk or gone.
function forecourt(K,g) {
  for(let i=0;i<10;i++)for(let j=0;j<9;j++) {
    const u=(i-4.5)/4.5,v=(j-4)/4,x=-27+u*4.9+K.rand(-.05,.05)+(j%2-.5)*.5,z=-103+v*3.65+K.rand(-.04,.04);
    const rim=Math.max(Math.abs(u),Math.abs(v));
    if(rim>.95 && K.rand()<.45)continue;
    K.box(g,'rock',0x857c6d,x,5.55-.05*rim+K.rand(-.012,.012),z,K.rand(1,1.08),.24,K.rand(.84,.9),
      [K.rand(-.012,.012),K.rand(-.05,.05),K.rand(-.012,.012)],K.rand(.72,1.08)).userData.slab=true;
  }
}

export function* earthworks(kit,K,plan) {
  let g=K.group(null,sceneLabels['stone-platform']);
  forecourt(K,g);
  for(const [i,lot] of plan.lots.entries()) {
    if(i && i%9===0) {
      kit.include(g);
      g=K.group(null,sceneLabels['stone-platform']);
      yield;
    }
    if(lot.at[1]>2)doorstep(K,g,plan,lot);
    plotWalls(K,g,lot);
  }
  kit.include(g);
  yield;
  const upland=K.group(null,sceneLabels['stone-platform']);
  for(const line of fields)fieldWall(K,upland,line);
  kit.include(upland);
  yield;
  K.weather(saltAir(977));
  yield* farms(kit,K);
  yield;
  const tower=K.group(null,'lookout');
  lookout(K,tower);
  kit.include(tower);
}
