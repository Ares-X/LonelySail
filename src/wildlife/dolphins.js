import { M4, TAU, smooth, mulberry32 } from '../core/math.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { Boat } from '../vessels/boat-state.js';
import { Spray } from '../vessels/sailing.js';
import { Waves } from '../world/waves.js';
import { Islands } from '../world/coastlines.js';
import { Snd } from '../voyage/aboard.js';
import { State, draw, setU } from '../render/gpu.js';

let body,tail;
function buildPod(){
  const b=new MeshBuilder(), fin=new MeshBuilder(), slate=[.078,.136,.165], silver=[.32,.43,.46], pale=[.69,.73,.67];
  // Stations run from the tail stock through the melon to the tip of the beak.
  const stations=[[-.86,.06,.084,-.094],[-.61,.101,.145,-.051],[-.29,.188,.221,.01],
    [.09,.235,.253,.024],[.38,.224,.234,.02],[.59,.185,.191,.024],[.72,.143,.142,.028],
    [.79,.114,.086,.005],[.82,.088,.054,-.032],[1.02,.06,.046,-.017],[1.066,.018,.015,-.013]];
  const rings=stations.map(([z,w,h,y])=>Array.from({length:21},(_,i)=>[w*Math.cos(i*TAU/20),y+h*Math.sin(i*TAU/20),z]));
  b.grid(rings,rings.map(row=>row.map(([,y,z])=>y>.04+.045*Math.sin(z*6)?slate:y<-.089?pale:silver)),0,true);
  function blade(mesh,points,centre){
    for(let i=0;i<points.length;i++){
      const a=points[i],c=points[(i+1)%points.length];
      mesh.tri(a,c,centre,slate,0);mesh.tri(c,a,centre,slate,0);
    }
  }
  blade(b,[[0,.21,.13],[0,.38,-.064],[0,.46,-.26],[0,.34,-.18],[0,.19,-.235]],[.026,.283,-.101]);
  for(const s of [-1,1]){
    b.cyl([.166*s,.022,.64],[.181*s,.023,.64],.024,.019,8,[.012,.02,.023],0,true);
    blade(b,[[.17*s,-.06,.37],[.41*s,-.18,.19],[.54*s,-.26,-.08],[.34*s,-.18,.041],[.16*s,-.1,.154]],[.32*s,-.14,.173]);
    blade(fin,[[0,.014,-.2],[.216*s,.032,-.232],[.402*s,.012,-.415],[.437*s,0,-.51],
      [.27*s,.008,-.452],[.087*s,0,-.47],[0,0,-.41]],[.168*s,.056,-.35]);
  }
  fin.cyl([0,0,.068],[0,.015,-.371],.078,.043,12,slate,0,true);
  body=b.build();tail=fin.build();
}

export function dolphinPod(side,now,seed){
  const random=mulberry32(seed);
  return {animals:[0,1,2].map(i=>({phase:.92+i*2.18})),side,draw:drawPod,at:now,play:1,leaving:0,random};
}

function splash(p,random,loud){
  const [x,y,z]=p;
  for(let i=0;i<10;i++){
    const a=random()*TAU;
    Spray.emit([x,y,z],[1.2*Math.cos(a),1+random()*2,1.2*Math.sin(a)],.3,.45,1,.052+.055*random(),random);
  }
  if(loud && Snd.ready)Snd.ripple(x,y,z,1.22,3);
}

export function swim(pod,now){
  const t=now-pod.at,dt=t-(pod.age||0),[fx,fz]=Boat.fwd();
  pod.age=t;
  pod.play-=dt/(22+11*Math.min(Math.max(0,Boat.u),6));
  if(pod.leaving || pod.play<=0 || Boat.area<.16 || Boat.u<.4)pod.leaving+=dt;
  if(pod.leaving>4)return false;
  for(const [i,d] of pod.animals.entries()){
    const phase=d.phase+t*(2.74+.16*i), sweep=.55*t+2.04*i;
    const join=smooth(0,6+i,t), cross=smooth(.42,1,join), exit=pod.leaving, hand=i===1?-1:1;
    const side=(1-cross)*(pod.side+Math.sign(pod.side)*i*1.5)+cross*(4.4+i*.86)*Math.sin(sweep)+exit*hand*3;
    const fore=Boat.ship.length*.5+2.1+i*1.6+Math.sin(sweep*1.72)*.67-8*(1-smooth(0,.75,join));

    const x=Boat.x+fx*fore+fz*side,z=Boat.z+fz*fore-fx*side;
    const height=.93+.31*Math.sin(.81*t+i);
    const clearance=height*Math.sin(phase)-.25-.4*exit*exit-1.9*(1-smooth(0,1.25,t));
    // Keep motion in boat coordinates so a floating-origin shift never turns a swimmer.
    const yaw=Boat.heading+Math.atan2(dt ? (side-d.side)/dt : 0,
      Boat.u+(dt ? (fore-d.fore)/dt : 0));
    d.side=side; d.fore=fore;
    d.p=[x,Waves.height(x,z)+clearance,z];
    if(Islands.heightAt(x,z)>-1.3)return false;
    if((d.clearance>0)!==(clearance>0))splash(d.p,pod.random,i===0 || t<2);
    d.clearance=clearance;
    d.model=M4.trs(d.p,yaw,-.63*Math.cos(phase),.16*Math.sin(sweep));
    d.fluke=.39*Math.sin(phase*2+.4);
  }
  return true;
}

function drawPod(P,omit){
  if(!body)buildPod();
  setU(P,'uWet',1);
  for(const d of this.animals){
    if(d===omit || d.clearance<-.98)continue;
    setU(P,'uModel',d.model);
    draw(P,body,State.opaque);
    setU(P,'uModel',M4.mul(d.model,M4.trs([0,-.09,-.823],0,d.fluke,0)));
    draw(P,tail,State.opaque);
  }
}
