// #549. Bind the original Amos review take to the exact R2 shared art.
// All optical calibration is a single fixed screen model; no bone/cloth or physics change.
import { prepareCapeHalfroom,paintCapeHalfroom } from './CapeRoom.layers.mjs';
import { fitBrothMount } from './Hut-Actor-Mount.mjs';

export function createAmosHalfroomStage(makeCanvas, materialAtlas, mapRoomSnapshot, surface={}){
 if(!materialAtlas?.width||!materialAtlas?.height)return null;
 const assets=prepareCapeHalfroom(makeCanvas,materialAtlas,{texture:surface.texture!==false,externalBowl:true});
 const {view,room}=assets,d=room.desk;
 if(assets.ownsBowl||view.w!==480||view.h!==270)throw Error('Expected the fixed shared R2 art without its static bowl');
 const x=d.x0+.69*(d.x1-d.x0), z=d.z0+.31*(d.z1-d.z0);
 const point=[x,d.y,z], deskCorners=[[d.x0,d.z0],[d.x1,d.z0],[d.x1,d.z1],[d.x0,d.z1]].map(([a,b])=>view.lens([a,d.y,b]));
 const actorPlacement=fitBrothMount({deskCorners,landing:view.lens(point),along:view.lens([x-.10,d.y,z])});
 return {assets,actorPlacement,point:Object.freeze(point),
  paint(ctx,snapshot,frame,layers){
   const state=mapRoomSnapshot(snapshot,frame);
   if(!state||ctx.canvas.width!==960||ctx.canvas.height!==540)return false;
   // Only Amos here. No walk callback: the guest/player is not drawn.
   return paintCapeHalfroom(ctx,assets,state,layers);
  },
 };
}