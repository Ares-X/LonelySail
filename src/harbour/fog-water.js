import { inView, M4, TAU, angWrap, clamp, lerp, smooth } from '../core/math.js';
import { gl } from '../render/context.js';
import { drawVessel } from '../render/passes/vessels.js';
import { vesselMeshes } from '../render/scene-resources.js';
import { setU } from '../render/webgl.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { addSeatedHelmsman } from '../vessels/helmsman-geometry.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { uploadTillerSleeve } from '../vessels/tiller-sleeve.js';
import { S } from '../voyage/state.js';
import { Islands } from '../world/coastlines.js';
import { DEPARTURE, Globe, HARBOURS, moonGateIsland, moonGateSight } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';

// The same tidal cut, rear sight and sea-floor survey are used from the chart and the deck.
const FogWater = (() => {
  const point = (x,z,name) => ({x:DEPARTURE.x+x,z:DEPARTURE.z+z,name});
  function onArch(u,v,name) {
    const c=Math.cos(moonGateSight.angle), s=Math.sin(moonGateSight.angle);
    return {x:moonGateIsland.x+c*u+s*v,z:moonGateIsland.z-s*u+c*v,name};
  }
  const look=onArch(-36,116,'月门岩北望位');
  const landmark=onArch(moonGateSight.u,moonGateSight.v,'拱后的白岩尖');
  const meet=point(338,677,'收网的赭帆船');
  const cape=HARBOURS.find(port=>port.id==='cape');
  const routes={
    inner:[point(243,634,'东湾口'),point(188,592,'东岸浅棚'),point(174,540,'贴岸弯'),point(161,489,'出湾角'),cape],
    outer:[point(412,635,'外海转向处'),point(448,505,'迎涌水道'),point(410,401,'岩外宽水'),point(150,172,'灯岬外水'),cape]
  };
  // Both fishing runs leave the keeper's berth. The guide turns at the headland
  // and heaves to if her guest falls behind. The fishing ground itself stays on the chart.
  const fishingRuns={
    inner:{name:'塔背沙槽',bait:'worm',baitName:'沙蚕',fish:'牙鲆',
      course:[point(-111,111),point(-108,190),point(-141,247)], invitation:'上回你贴岸领我回家。塔背有条沙槽，牙鲆伏在礁脚，我带你认认。'},
    outer:{name:'岬外鲭线',bait:'sardine',baitName:'沙丁鱼片',fish:'青花鲭',
      course:[point(-96,38),point(-47,-40),point(-51,-158)], invitation:'上回你肯绕外水等我。岬外两股水碰头，常有鲭鱼追小鱼，我们去看一眼。'}
  };
  for (const [route,run] of Object.entries(fishingRuns)) {
    run.mark={...run.course.at(-1),kind:'sounding',id:'crew-fishing-'+route,R:8,radius:25,
      name:run.name,description:run.baitName+'适合在这里钓'+run.fish+'。'};
  }
  function lead(dt,t,gap){
    const crew=t.crew, course=fishingRuns[t.route].course;
    if (crew.leg>=course.length) return;
    if (gap>64) crew.hoveTo=true;
    else if (gap<39) crew.hoveTo=false;
    const next=course[crew.leg],dx=next.x-crew.x,dz=next.z-crew.z,d=Math.hypot(dx,dz);
    const bearing=Math.atan2(dx,dz), turn=angWrap(bearing-crew.heading);
    crew.heading=angWrap(crew.heading+clamp(turn,-.6*dt,.6*dt));
    const wanted=crew.hoveTo?0:1.9*clamp(1-Math.abs(turn)*.55,.22,1)*clamp((70-gap)/28,.4,1);
    crew.speed=lerp(crew.speed,wanted,1-Math.exp(-dt*1.15));
    const step=Math.min(d,dt*crew.speed), factor=d>0?step/d:0;
    crew.x+=dx*factor; crew.z+=dz*factor;
    if (d-step<.1 && ++crew.leg===course.length) crew.speed=0;
  }
  const tracks={};
  for(const [name,points] of Object.entries(routes)){
    let from=meet,length=0;
    tracks[name]=points.map(to=>{
      const dx=to.x-from.x,dz=to.z-from.z,d=Math.hypot(dx,dz);
      const leg={from,dx,dz,d,start:length,end:length+d};
      length+=d;from=to;return leg;
    });
  }
  function distanceAlong(track,point){
    let best=Infinity,along=0;
    for(const leg of track){
      const x=point.x-leg.from.x,z=point.z-leg.from.z;
      const t=clamp((x*leg.dx+z*leg.dz)/(leg.d*leg.d),0,1);
      const error=(x-t*leg.dx)**2+(z-t*leg.dz)**2;
      if(error<best){best=error;along=leg.start+t*leg.d;}
    }
    return along;
  }
  function position(track,along){
    const leg=track.find(item=>along<item.end)||track[track.length-1];
    const t=clamp((along-leg.start)/leg.d,0,1);
    return {x:leg.from.x+leg.dx*t,z:leg.from.z+leg.dz*t};
  }
  function escort(dt,ship,leader,route){
    const track=tracks[route]; if(!track || dt<=0) return;
    const along=Number.isFinite(ship.along)?ship.along:distanceAlong(track,ship);
    // The leader may tie up at the outer edge of the 40 m berth. Carry on
    // to our own mooring so both boats can enter without the leader overshooting.
    const atBerth=Math.hypot(leader.x-cape.x,leader.z-cape.z)<=cape.radius;
    const ahead=(atBerth?track[track.length-1].end:distanceAlong(track,leader))-along-11;
    const aim=position(track,along+6), bearing=Math.atan2(aim.x-ship.x,aim.z-ship.z);
    const turn=angWrap(bearing-ship.heading);
    ship.heading=angWrap(ship.heading+clamp(turn,-.40*dt,.40*dt));
    // A laden fishing junk takes time to turn, and makes less headway beam-on to a swell.
    const beam=Math.abs(Math.sin(ship.heading-Waves.windAng));
    const shelter=route==='inner' && along<245 ? .46:1;
    const cruise=clamp(2.15+.035*Weather.cur.wind-.35*Waves.Hs*beam*shelter,1.2,2.65);
    const targetSpeed=cruise*smooth(.4,14,ahead)*clamp(1-Math.abs(turn)*.35,.35,1);
    ship.speed=lerp(ship.speed||0,targetSpeed,1-Math.exp(-dt*.65));
    const next=Math.min(track[track.length-1].end,along+Math.min(Math.max(0,ahead),dt*ship.speed));
    const at=position(track,next);
    if(Islands.chartDepth(at.x,at.z)>-2){ship.speed=0;return;}
    ship.x=at.x;ship.z=at.z;ship.along=next;
  }
  const canvas={cloth:[.58,.236,.092],jib:[.83,.68,.44]};
  // A net mender sits on the forward hatch. Reuse the clothed sailor and
  // bind the working hand to her wooden shuttle in deck coordinates.
  let fisher;
  function netMender(){
    if(fisher) return fisher;
    const b=new MeshBuilder(),grip=[.12,1.28,1.53],tip=[.13,1.32,1.67];
    const {sleeve:attachment}=addSeatedHelmsman(b,-.18,.93,1.19,b,grip,tip);
    const sleeve=uploadTillerSleeve(attachment);
    b.cyl([.10,1.22,1.33],tip,.017,.013,7,[.39,.25,.11],15,true);
    // Mesh net laid across the foredeck, with corks tied to its top rope.
    for(let i=0;i<=8;i++){
      const u=i/8;
      b.cyl([.22+.56*u,.83,1.73],[.49+.48*u,.82,2.25],.007,.007,4,[.17,.16,.09],0);
      b.cyl([.22+.27*u,.83,1.73+.52*u],[.78+.19*u,.83,1.73+.52*u],.007,.007,4,[.17,.16,.09],0);
      if(i%2===0)b.cyl([.21+.56*u,.866,1.73],[.25+.56*u,.866,1.73],.027,.024,6,[.40,.245,.11],15,true);
    }
    sleeve.pose(0,M4.ident());
    fisher={body:b.build(),sleeve};
    return fisher;
  }
  function draw(P,vp,eye,ship,filtered){
    if(!ship) return;
    const x=Globe.dx(ship.x-Waves.originX),z=ship.z-Waves.originZ;
    if(Math.hypot(x-eye[0],z-eye[2])>1100 || !inView(vp,x,z,12,19)) return;
    const junk=FLEET.find(item=>item.id==='junk');
    const sn=Math.sin(ship.heading),cs=Math.cos(ship.heading),speed=ship.speed||0;
    const bow=Waves.height(x+4*sn,z+4*cs),stern=Waves.height(x-4*sn,z-4*cs);
    const star=Waves.height(x+1.4*cs,z-1.4*sn),port=Waves.height(x-1.4*cs,z+1.4*sn);
    const pitch=clamp(Math.atan2(stern-bow,8),-.31,.31),roll=clamp(Math.atan2(star-port,2.8),-.36,.36);
    const side=Math.sin(Waves.windAng-ship.heading);
    const state={ship:junk,model:M4.trs([x,(bow+stern+star+port)*.25-.16,z],ship.heading,pitch,roll),
      canvasDye:canvas,boom:-side*.62,jib:-side*.31,yard:0,area:.53+.37*smooth(0,1.8,speed),spill:0,
      billow:-side*.52,jibBillow:-side*.46,luff:0,jibLuff:0,rudder:0,aws:Weather.cur.wind,
      apparent:[side*Weather.cur.wind,Math.cos(Waves.windAng-ship.heading)*Weather.cur.wind-speed]};
    const parts=vesselMeshes(junk), wick=M4.xform(state.model,parts.lantern);
    const intensity=S.lanternOn, colour=[1,.55,.20];
    setU(P,'uLanternPos',wick); setU(P,'uLanternOn',intensity); setU(P,'uLanternCol',colour);
    drawVessel(P,parts,state,filtered);
    if(Math.hypot(x-eye[0],z-eye[2])<180){
      const {body,sleeve}=netMender();setU(P,'uModel',state.model);
      gl.bindVertexArray(body.vao);gl.drawArrays(gl.TRIANGLES,0,body.count);
      gl.bindVertexArray(sleeve.vao);gl.drawElements(gl.TRIANGLES,sleeve.count,gl.UNSIGNED_SHORT,0);
    }
    return {vessel:true,p:wick,colour,intensity};
  }
  function drawChart(c,X,Y,log){
    if(!log) return;
    c.save();c.lineWidth=1.8;c.lineJoin='round';c.lineCap='round';
    for(const [points,ink,dash] of [[log.player,'#21545f',[]],[log.follower,'#a34a21',[3,4]]]){
      if(!points?.length) continue;
      c.beginPath();c.strokeStyle=ink;c.setLineDash(dash);
      points.forEach((p,i)=>i?c.lineTo(X(p.x),Y(p.z)):c.moveTo(X(p.x),Y(p.z)));
      c.stroke();
    }
    if(log.mark){
      const mark=log.mark,x=X(mark.x),y=Y(mark.z),hd=mark.heading;
      c.setLineDash([]);c.strokeStyle='#205461';c.fillStyle='#f4d793';
      c.beginPath();c.moveTo(x,y);c.lineTo(x-11*Math.sin(hd),y-11*Math.cos(hd));c.stroke();
      c.beginPath();c.arc(x,y,3.2,0,TAU);c.fill();c.stroke();
    }
    c.restore();
  }
  return {look,landmark,meet,routes,escort,draw,drawChart,fishingRuns,lead};
})();

export { FogWater };
