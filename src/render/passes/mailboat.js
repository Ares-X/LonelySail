import { Boat } from '../../vessels/boat-state.js';
import { Globe } from '../../world/geography.js';
import { inView, M4, clamp, lerp } from '../../core/math.js';
import { State, draw as drawGeometry, setU } from '../gpu.js';
import { Waves } from '../../world/waves.js';
import { MeshBuilder } from '../../vessels/geometry.js';
import { addSeat, brokenPostalRig, buildMailboat, mailLamp, repairedPostalRig } from '../../vessels/mailboat-geometry.js';
import { hullData } from '../../vessels/hull-data.js';
import { addSeatedHelmsman, carveSeated } from '../../vessels/helmsman-geometry.js';
import { finish } from '../../vessels/parts/casts.js';
import { padCuts } from '../../vessels/parts/to-mesh.js';
import { uploadTillerSleeve } from '../../vessels/tiller-sleeve.js';
import { S } from '../../voyage/state.js';
import { MailboatWater } from '../../vessels/mailboat.js';

// Both postal vessels share one hull and crew. The mission selects the broken or repaired rig.
const MailboatRenderer = (() => {
  const amber=[1,.48,.12];
  let hullMesh,brokenRig,postalRig,crew,lineMesh;
  function* build() {
    yield* carveSeated('boatman');
    hullMesh=(yield* buildMailboat(MailboatWater.ship)).build();
    yield; brokenRig=brokenPostalRig().build();
    yield; postalRig=repairedPostalRig().build();
    yield;
    const satchel=new MeshBuilder();
    addSeat(satchel);
    const grip=[.23,.72,.30], {sleeve:attachment}=addSeatedHelmsman(satchel,0,.36,0,satchel,grip,[.22,.72,.42],'boatman');
    satchel.box(.13,.41,.13,.39,.69,.35,[.68,.24,.035],7); padCuts(satchel);
    crew=uploadTillerSleeve(attachment,satchel);
    crew.pose(0,M4.ident());
    const rope=new MeshBuilder();
    rope.cyl([0,0,0],[0,0,1],.045,.045,7,[.118,.090,.056],0);
    lineMesh=rope.build();
  }
  // Worked through in the quiet moments of the voyage, before a mail boat is sighted.
  const work=build();
  function drawMesh(P,mesh,model) {
    setU(P,'uModel',model); drawGeometry(P,mesh,State.opaque);
  }
  function drawLine(P,a,b,slack) {
    let from=a;
    for(let i=1;i<=7;i++){
      const t=i/7,x=lerp(a[0],b[0],t),z=lerp(a[2],b[2],t);
      const y=Math.max(Waves.height(x,z)+.035,lerp(a[1],b[1],t)-slack*4*t*(1-t));
      const to=i===7?b:[x,y,z], dx=to[0]-from[0],dy=to[1]-from[1],dz=to[2]-from[2];
      const length=Math.hypot(dx,dy,dz);
      if(length>.001){
        const model=M4.trs(from,Math.atan2(dx,dz),-Math.atan2(dy,Math.hypot(dx,dz)),0);
        for(let k=8;k<=10;k++)model[k]*=length;
        drawMesh(P,lineMesh,model);
      }
      from=to;
    }
  }
  function draw(P,vp,eye,t) {
    if (!t?.hull || t.rest) return;
    const h=t.hull,x=Globe.dx(h.x-Waves.originX),z=h.z-Waves.originZ;
    const packet=t.stage==='packet';
    const seen=Math.hypot(x-eye[0],z-eye[2])<750 && inView(vp,x,z,8,11);
    if (!seen && (t.stage==='search' || packet)) return;
    if (!lineMesh) finish(work);
    if (!packet && t.stage!=='search' && Math.hypot(Boat.x-eye[0],Boat.z-eye[2])<130) {
      const seatZ=Boat.ship.length*.20;
      const aboard=M4.trs([Boat.ship.hullOffset || -Boat.ship.beam*.21,hullData(Boat.ship).deck(seatZ),seatZ],.7,0,0);
      drawMesh(P,crew,M4.mul(Boat.model,aboard));
    }
    if (!seen) return;
    const sn=Math.sin(h.heading),cs=Math.cos(h.heading);
    const bow=Waves.height(x+3*sn,z+3*cs), stern=Waves.height(x-3*sn,z-3*cs);
    const port=Waves.height(x+cs,z-sn),star=Waves.height(x-cs,z+sn);
    const model=M4.trs([x,(bow+stern+port+star)*.25-.13,z],h.heading,
      clamp(Math.atan2(stern-bow,6),-.42,.42),clamp(Math.atan2(port-star,2)+.065,-.45,.45));
    const p=M4.xform(model,mailLamp), beat=(S.simT+(h.phase || 0))%3.6;
    const intensity=t.stage==='search'?(beat<.35 || beat>.59 && beat<.99?1.35:.08):.25+.45*S.lanternOn;
    setU(P,'uLanternPos',p); setU(P,'uLanternOn',intensity); setU(P,'uLanternCol',amber);
    drawMesh(P,hullMesh,model);
    drawMesh(P,packet?postalRig:brokenRig,model);
    if((packet || t.stage==='search') && Math.hypot(x-eye[0],z-eye[2])<140)
      drawMesh(P,crew,M4.mul(model,M4.trs([.33,.57,.29],.7,0,0)));
    if(t.stage==='tow') {
      const sternZ=-Boat.ship.length*.43, a=M4.xform(Boat.model,[0,hullData(Boat.ship).deck(sternZ),sternZ]);
      const b=M4.xform(model,[0,.80,MailboatWater.bowAttachmentZ]);
      const gap=Math.hypot(a[0]-b[0],a[2]-b[2]);
      drawLine(P,a,b,.10+.13*Math.max(0,(h.lineOut ?? MailboatWater.ropeLength(t.line))-gap));
    }
    return {vessel:true,p,colour:amber,intensity};
  }
  function drawPacket(P,vp,eye,hull) {
    return draw(P,vp,eye,{hull,stage:'packet'});
  }
  return {draw,drawPacket,work};
})();

export { MailboatRenderer };
