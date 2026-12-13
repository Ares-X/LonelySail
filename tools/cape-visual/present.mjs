import {createCapeHandoff,createCapeDoorCamera,paintCapeMatte} from './CapeHandoff.mjs';
import {prepareCapeGangwaySide,paintCapeGangwaySide} from './CapeRoom.layers.mjs';
import {createCapeAtlasFixture} from './cape-atlas-fixture.mjs';

const makeCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const unit=n=>Math.max(0,Math.min(1,n));

// No portrait placeholder is created. The actual actor owner may bind later.
export function installCapePainter(qa,cape){
  if(document.getElementById('cape-diagnostic-art')?.content!=='procedural-r2')return null;
  let assets=null,side=null,canvas=null,ticket=null,owned=false,fault='',stopped=false,actor=null;
  const lens=createCapeDoorCamera(),seenDoor=new Set();
  function clear(){
    owned=false;
    canvas?.remove();canvas=null;
    actor?.leave();
  }
  function output(){
    if(!canvas){
      canvas=makeCanvas(960,540);
      canvas.setAttribute('data-harbour-interior-2d','cape');
      canvas.setAttribute('aria-hidden','true');
      Object.assign(canvas.style,{position:'fixed',left:'50%',top:'50%',transform:'translate(-50%,-50%)',
        width:'min(100vw, calc(100vh * 16 / 9))',height:'min(100vh, calc(100vw * 9 / 16))',
        pointerEvents:'none',imageRendering:'pixelated',zIndex:'1'});
    }
    return canvas;
  }
  const choices=createCapeHandoff({
    clear,
    paint(shot){
      const s=shot.snapshot;
      const target=output(),ctx=target.getContext('2d');
      if(!ctx)return false;
      let painted=false;
      const paint=()=>{
        if(shot.scene==='room'){
          if(!actor.presented({...shot,overlayCanvas:target,clockS:qa.S.simT}))return;
        }else{
          actor?.leave();
          paintCapeGangwaySide(ctx,side,{s:unit((s.room.v+.42)/1.48),rain:qa.Weather.cur.rain,
            timeS:qa.S.simT,reducedMotion:shot.reducedMotion});
        }
        painted=true;
      };
      const matte=shot.transfer?.matte;
      if(matte){
        ctx.clearRect(0,0,target.width,target.height);
        paintCapeMatte(ctx,target.width,target.height,matte.polygon,paint);
      }else paint();
      if(!painted)return false;
      if(!target.isConnected)qa.canvas.after(target);
      owned=shot.scene==='room'&&!matte;
      return target.isConnected;
    },
  });
  const route=cape.mode==='2d'?'B':'A';
  const retire=()=>{
    if(ticket)choices.leave(ticket);
    ticket=null;lens.cancel();
  };
  const unwatch=cape.watchCamera(input=>assets&&!stopped
    ? lens.frame({...input,roomCanvasOpaque:owned&&!!canvas?.isConnected}) : input.base);
  const unpresent=cape.afterMain(packet=>{
    // The native draw already succeeded. Art failure cannot abort voyage RAF.
    try{
      const s=packet.snapshot;
      if(!packet.active){retire();seenDoor.clear();return;}
      if(choices.scene==='shore'&&!s.eastSide&&packet.zone!=='room')retire();
      ticket??=choices.enter(route);
      let portal=packet.exitRequest?.mainOpaque
        ? {...packet.exitRequest,kind:'door',crossed:false} : packet.portal;
      const entered=packet.zone==='room'&&portal?.kind==='door'&&portal.crossed;
      if(entered&&seenDoor.has(portal.serial))portal={...portal,crossed:false};
      const prior=choices.scene;
      const painted=choices.presented(ticket,{...packet,portal,mediaReady:!!assets&&!stopped});
      if(painted&&prior!=='room'&&choices.scene==='room'&&portal.crossed)seenDoor.add(portal.serial);
    }catch(error){
      stopped=true;fault=String(error.message||error);
      console.warn('Cape art disabled; native voyage continues:',error);
      retire();clear();
    }
  });
  const prepare=async()=>{
    const {createCapeAmos}=await import('./actor/runtime.mjs');
    if(stopped)return null;
    const a=createCapeAtlasFixture(makeCanvas);
    side=prepareCapeGangwaySide(makeCanvas,a);
    actor=createCapeAmos(qa,makeCanvas,a,cape.layout);
    assets=a;
    return a;
  };
  const media=prepare().catch(error=>{
    stopped=true;fault=String(error.message||error);
    console.warn('Cape art setup failed; native voyage continues:',error);return null;
  });
  const dispose=()=>{
    stopped=true;retire();clear();unwatch();unpresent();
    qa.canvas.removeEventListener('webglcontextlost',dispose);
  };
  qa.canvas.addEventListener('webglcontextlost',dispose,{once:true});
  qa.device?.lost.then(dispose);
  return Object.freeze({media,bindActor(next){actor=next;},read:()=>({ready:!!assets&&!stopped,
    scene:choices.scene,transition:choices.transition,visible:!!canvas?.isConnected,actor:actor?.read?.(),fault}),dispose});
}
