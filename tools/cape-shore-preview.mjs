// Only the existing local diagnostics bundle imports this module.
import { capeDeck, capeSite } from './cape-deck.mjs';

const option=(query,name,value)=>{
  const values=query.getAll(name);
  return values.length===1&&values[0]===value;
};

// One layout for the original dock, physical door and both render routes.
const floor = Object.freeze({
  x:-.58,z:4.53,y:1.78,yaw:0,width:2.64,depth:2.24,doorHalf:.59,
  table:Object.freeze({l:.48,r:1.15,a:1.29,b:1.99}),
  westWindow:Object.freeze({low:2.54,high:3.72,a:.69,b:1.55}),
});
const landingWater=Object.freeze({x:-277814.50,z:55218});
const doorLimit=Math.PI*.495, clearAngle=1.16;
const eastSide=uv=>uv.u>=1.66&&uv.u<=2.04&&uv.v>=.63&&uv.v<=1.02;
const eastWall=[[1.40,0,0],[1.40,0,2.24],[1.40,2.205,2.24],[1.40,2.205,0]];
const nearDoor=(p,r)=>Math.hypot(p.u,p.v)<=r;
const phase=(layout,p)=>{
  if(p.part==='house')return 'room';
  const uv=layout.toHouse(p.x,p.z);
  if(uv.v>=-1.1 && uv.v<=.22 && Math.abs(uv.u)<1.15)return 'porch';
  return p.part==='dock' && p.z<1.25 ? 'pier' : 'lane';
};

export function installCapeShore(qa){
  const {QS,CampShore,Globe,Islands,HARBOURS,harbourWorks,islHeightJ}=qa;
  const matches=!QS.has('test')&&!QS.has('story')&&!QS.has('facts')&&!QS.has('voyage')&&
    option(QS,'practice','cape-shore')&&option(QS,'scene','09');
  const mode=['3d','2d'].find(id=>option(QS,'harbourInterior',id));
  if(!matches||!mode)return null;

  const port=HARBOURS.find(p=>p.id==='cape'), work=harbourWorks.cape;
  const island=Islands.landmarks.find(p=>p.id==='charted-lighthouse');
  const rx=Globe.dx(port.x+work.x-island.x),rz=port.z+work.z-island.z;
  const bed=(x,z)=>islHeightJ(island,rx+x,rz+z); // Same datum as buildHarbourWorks.
  const deck={...capeDeck({port,work,bed}),first:{x:1.10,z:0,y:work.deck}};
  const layout=capeSite({deck,bed,house:floor});
  const point=layout.world(deck.first.x,deck.first.z);
  const facing=layout.world(.7,2.7);
  let angle=0,targetOpen=false,zone='boat',last=null,serial=0,portal=null,doorControl=null;
  let exitRequest=null,entryRequest=null,requestSerial=0;
  let cameraLease=null;
  const passes=()=>angle>=clearAngle;
  let native=null, movedOut=false, movedIn=false;
  const local=p=>layout.local(p.x,p.z);
  const toDoor=p=>{const q=local(p);return layout.toHouse(q.x,q.z);};
  const surface=(x,z)=>layout.foot(x,z,passes());
  function changeZone(next){
    if(zone===next)return;
    exitRequest=null;
    if(zone==='room'||next==='room'||zone==='pier'&&next==='lane'||zone==='lane'&&next==='pier'){
      portal={from:zone,to:next,serial:++serial,kind:zone==='room'||next==='room'?'door':'bridge',crossed:true};
    }
    zone=next;
  }
  function toggle(){
    if(!last||!nearDoor(toDoor(last),1.16)||last.part==='door')return false;
    targetOpen=!targetOpen;
    return true;
  }
  function state(shore){
    const p=last, active=shore.active&&!!p;
    return {mode,active,zone,portal:active&&portal?{...portal,angle,clearAngle}:null,
      exitRequest:active&&exitRequest?{...exitRequest,angle,clearAngle}:null,
      entryRequest:active&&entryRequest?{...entryRequest,angle,clearAngle}:null,
      eastSide:active&&eastSide(toDoor(p)),
      player:active?{x:p.x,y:p.y,z:p.z}:null,local:active?local(p):null,
      room:active?toDoor(p):null,yaw:shore.yaw,pitch:shore.pitch,gait:shore.gaitAmount,
      door:{angle,clearAngle,openness:angle/doorLimit,targetOpen},
      boarding:active&&!!shore.crossing,
      anchor:active?{x:shore.anchor.x,z:shore.anchor.z}:null};
  }
  const visit={
    site:{
      id:layout.id, landingWater,landing:{...point,y:deck.first.y,part:'dock'},
      look:facing,world:layout.world,
      local(x,z){const q=layout.local(x,z);return {u:q.x,v:q.z};},
      ground(x,z){return surface(x,z)?.y??NaN;},
    },
    layout:floor,
    accepts(anchor,ship){
      return ship.id==='sloop'&&Math.hypot(Globe.dx(anchor.x-landingWater.x),anchor.z-landingWater.z)<=1.35;
    },
    enter(shore){
      last=shore.player;
      angle=0;targetOpen=false;zone='pier';portal=entryRequest=exitRequest=null;
      const title=shore.controls.querySelector('header strong');
      title.textContent='灯岬 · 栈棚';shore.controls.setAttribute('aria-label','灯岬岸上');
      doorControl=document.createElement('button');
      doorControl.type='button';doorControl.id='cape-shore-door';doorControl.hidden=true;
      doorControl.onclick=toggle;
      title.parentNode.appendChild(doorControl);
      shore.seatButton.hidden=true;
      this.update(shore,0);
    },
    leave(){
      if(native && angle!==0)qa.worksFit.target=null;
      last=null;angle=0;targetOpen=false;zone='boat';portal=entryRequest=exitRequest=null;
      doorControl.remove();doorControl=null;
    },
    step(previous,dx,dz){
      const at=local(previous),next=layout.step(at,dx,dz,passes());
      if(next===at)return previous;
      const p={...layout.world(next.x,next.z),y:next.y,part:next.part};
      const nextZone=phase(layout,next), uv=layout.toHouse(next.x,next.z);
      const prev=layout.toHouse(at.x,at.z);
      if(nextZone==='lane' && eastSide(uv) && !eastSide(prev)){
        portal={from:'lane',to:'lane',serial:++serial,kind:'bridge',crossed:true};
      }
      if(zone==='room' && nextZone==='room'){
        const outbound=passes()&&uv.v<=.66&&uv.v<prev.v&&Math.abs(uv.u)<.43;
        movedOut=outbound;
        if(outbound&&!exitRequest)exitRequest={kind:'door',from:'room',to:'porch',serial:++requestSerial};
        if(!outbound)exitRequest=null;
      }
      const headingIn=passes()&&uv.v>=-.28&&uv.v<=.52&&uv.v>prev.v&&Math.abs(uv.u)<.43;
      movedIn=headingIn;
      if(headingIn&&!entryRequest)entryRequest={kind:'door',direction:'in',serial:++requestSerial};
      if(!headingIn)entryRequest=null;
      last=p;changeZone(nextZone);return p;
    },
    update(shore,dt){
      if(!movedOut)exitRequest=null;
      if(!movedIn)entryRequest=null;
      movedOut=movedIn=false;
      const target=targetOpen?doorLimit:0, previousAngle=angle;
      angle+=Math.sign(target-angle)*Math.min(Math.abs(target-angle),3.1*dt);
      if(native && angle!==previousAngle && angle===target)qa.worksFit.target=null;
      const touch=nearDoor(toDoor(last),1.16)&&last.part!=='door';
      if(doorControl.hidden===touch)doorControl.hidden=!touch;
      const name=targetOpen?'关门':'开门';
      if(doorControl.textContent!==name)doorControl.textContent=name;
      const returnButton=document.getElementById('shore-return');
      const allowed=this.canReturn(shore);
      if(returnButton.disabled===allowed)returnButton.disabled=!allowed;
    },
    toggle,
    frameView(cam){
      if(!cameraLease||!native)return;
      const portObject=qa.HarbourScene.ports.find(p=>p.port.id==='cape');
      const corners=native.model.pose(portObject.model,angle).outline;
      const out=exitRequest&&{...exitRequest,direction:'out'};
      const base={eye:cam.pos,target:cam.tgt,fov:cam.fov};
      const shot=cameraLease({base,intent:out??entryRequest,clockS:qa.S.simT,corners,
        aspect:qa.RT.w/qa.RT.h,reducedMotion:CampShore.motion.matches});
      if(shot!==base){
        cam.tgt=shot.target;cam.fov=shot.fov;
        cam.dir=qa.norm3(shot.target.map((t,i)=>t-shot.eye[i]));
      }
    },
    canReturn(shore){return layout.canReturn(local(last),!!shore.crossing);},
  };
  CampShore.cape=visit;
  CampShore.site=visit.site;
  CampShore.syncLanding();
  function bindNative(createModel,collectModel){
    if(native)return native;
    const model=createModel(()=>new qa.MeshBuilder(),floor);
    const meshes={shell:model.shell.build(),door:model.door.build()};
    const collect=collectModel(model,meshes,()=>angle);
    island.light.capeDark=true;
    qa.HarbourScene.addPortProps(collect);
    qa.worksFit.target=null;
    return (native={model,meshes,collect});
  }
  function afterMain(present){
    // Use the existing writable diagnostic bindings, not a second animation
    // loop or draw. Capture the same door mesh in the actual opaque main pass.
    const originalDraw=qa.drawHarbourPass,originalRender=qa.render;
    let marked=null,frameId=0;
    const draw=(objects,pass)=>{
      const result=originalDraw(objects,pass);
      if(!pass.mirrored && CampShore.active && native){
        const visible=objects.find(o=>o.mesh===native.meshes.door);
        const shell=objects.find(o=>o.mesh===native.meshes.shell);
        if(visible||shell){
          const portObject=qa.HarbourScene.ports.find(p=>p.port.id==='cape');
          const actual=native.model.pose(portObject.model,angle);
          const door=visible && actual.door.every((v,i)=>v===visible.model[i]) ? actual.outline : null;
          const wall=shell && actual.room.every((v,i)=>v===shell.model[i]) ? eastWall.map(p=>qa.M4.xform(shell.model,p)) : null;
          marked={vp:pass.vp,door,wall};
        }
      }
      return result;
    };
    const render=(...args)=>{
      marked=null;
      const shown=originalRender(...args);
      if(shown){
        const snapshot=state(CampShore);
        const corners=snapshot.portal?.kind==='door'?marked?.door:snapshot.eastSide?marked?.wall:null;
        present({snapshot,active:snapshot.active,zone:snapshot.zone,presented:true,
          mirrored:false,frameId:++frameId,vp:marked?.vp??qa.Cam.vp,
          portal:snapshot.portal&&{...snapshot.portal,
            mainOpaque:!!corners,corners},
          exitRequest:snapshot.exitRequest&&{...snapshot.exitRequest,
            mainOpaque:!!marked?.door,corners:marked?.door},
          reducedMotion:CampShore.motion.matches});
      }
      return shown;
    };
    qa.drawHarbourPass=draw;qa.render=render;
    return ()=>{
      if(qa.drawHarbourPass===draw)qa.drawHarbourPass=originalDraw;
      if(qa.render===render)qa.render=originalRender;
    };
  }
  // A reproducible position for the diagnostic comparison, not a simulated
  // sailing approach. Leave the actual Anchor/Land actions to the game.
  function stageBerth(){
    if(!qa.rendererReady||!qa.running||CampShore.active||qa.Anchorage.point)
      throw Error('Use a fresh offline Cape practice after startup, before anchoring');
    const at={...qa.voyagePosition(),x:-277811.84,z:55218,ship:'sloop',heading:-Math.PI/2,
      u:0,v:0,area:0,hour:21,hourTgt:null};
    qa.returnToVoyage(at);
    qa.Weather.paused=true;
    qa.Weather.init(qa.OVR.find(p=>p.name==='小雨'));
    const ref=qa.Anchorage.survey(landingWater,qa.Boat.ship,qa.Freight.cargoKg,qa.voyagePosition());
    if(typeof ref==='string'||qa.Anchorage.exposed(ref))
      throw Error(typeof ref==='string'?ref:'The actual weather does not permit Cape anchoring');
    return {depth:ref.depth,kind:ref.kind,anchor:[ref.x,ref.z],hour:qa.Weather.hour};
  }
  return Object.freeze({mode,layout:floor,snapshot:()=>state(CampShore),stageBerth,bindNative,afterMain,
    watchCamera(lens){cameraLease=lens;return ()=>{if(cameraLease===lens)cameraLease=null;};}});
}
