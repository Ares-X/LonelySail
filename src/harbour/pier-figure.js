import { M4, TAU } from '../core/math.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { vesselMaterial } from '../vessels/materials.js';
import { HarbourScene } from '../render/harbour-scene.js';
import { S } from '../voyage/state.js';
import { PierScene } from './pier-scene.js';

// Variant A of the landing slice's person: the same old woman as a low-poly 3D figure standing on 起航港's stores lighter,
// drawn in the 3D frame and quantized with it. Blocky turned sections in the manner of World Kit's townsfolk (a stand-in
// until the slice's A/B decides how townsfolk are drawn). Three meshes so breathing and her habit move in code: the body,
// the head and shoulders, which rise when she breathes in, and the right forearm, which rubs the float.
const cloth=7, SIDES=9;
const skirt=[.13,.085,.052], apron=[.27,.21,.14], shawl=[.040,.066,.074], hair=[.36,.36,.34];
const skin=[.31,.205,.14], glass=[.10,.21,.21];

// A section turned about the vertical: rows of [height, radius across, radius front to back, forward offset].
function turned(B,rows,colour,mat=cloth,at=[0,0,0]) {
  const P=[], C=[];
  for (let i=0;i<=SIDES;i++) {
    const a=TAU*(i%SIDES)/SIDES;
    P.push(rows.map(([y,rx,rz,dz=0])=>[at[0]+rx*Math.sin(a),at[1]+y,at[2]+dz+rz*Math.cos(a)]));
    C.push(rows.map(()=>colour));
  }
  B.grid(P,C,mat,false);
}
const ball=(B,at,r,colour,mat)=>turned(B,[[-r,0,0],[-.7*r,.71*r,.71*r],[0,r,r],[.7*r,.71*r,.71*r],[r,0,0]],colour,mat,at);

function buildBody() {
  const B=new MeshBuilder();
  turned(B,[[0,.25,.22],[.18,.235,.205],[.55,.19,.165],[.86,.15,.13]],skirt);
  turned(B,[[.08,.10,.03,.20],[.80,.08,.03,.15]],apron);
  turned(B,[[.84,.16,.135],[1.05,.175,.14],[1.18,.18,.13]],shawl);
  // The right upper arm down to the elbow, the left arm down to the float, the float held at the waist.
  B.cyl([-.17,1.16,0],[-.16,.98,.06],.045,.04,6,shawl,cloth,true);
  B.cyl([.17,1.16,0],[.15,.94,.10],.045,.04,6,shawl,cloth,true);
  B.cyl([.15,.94,.10],[.06,.90,.20],.037,.033,6,shawl,cloth,true);
  ball(B,[.035,.90,.23],.03,skin,vesselMaterial.skin);
  ball(B,[0,.92,.25],.075,glass,vesselMaterial.parcelGlass);
  return B.build();
}
function buildHead() {
  const B=new MeshBuilder();
  turned(B,[[1.17,.18,.13],[1.27,.13,.10],[1.31,.05,.05]],shawl);
  turned(B,[[1.30,.045,.045],[1.34,.05,.05]],skin,vesselMaterial.skin);
  ball(B,[0,1.43,.01],.095,skin,vesselMaterial.skin);
  turned(B,[[1.42,.098,.096,-.008],[1.50,.088,.084,-.012],[1.535,.05,.05,-.02]],hair);
  ball(B,[0,1.47,-.09],.045,hair,cloth);
  return B.build();
}
// The right forearm from the elbow, pointing forward and in, the hand on the float.
function buildForearm() {
  const B=new MeshBuilder();
  B.cyl([0,0,0],[.10,-.02,.12],.036,.032,6,shawl,cloth,true);
  ball(B,[.12,-.02,.14],.03,skin,vesselMaterial.skin);
  return B.build();
}

export const PierFigure={
  meshes:null, place:null,
  // place: lighter-local metres [x, z] where she stands, facing back towards the landing camera.
  init(place) {
    this.place=place;
    HarbourScene.addPortProps((port,objects)=>this.collect(port,objects));
  },
  collect(port,objects) {
    if (port.port.id!=='home' || PierScene.sprite) return;
    this.meshes??={body:buildBody(),head:buildHead(),forearm:buildForearm()};
    const t=S.t, stand=M4.mul(port.model,M4.trs([this.place[0],port.work.deck,this.place[1]],0,0,0));
    const breath=.012*Math.max(0,Math.sin(t*1.25)), rub=t%7<2 ? .35*Math.sin(t*20) : 0;
    const light=port.light;
    objects.push(
      {key:'pier-figure-body',name:'老妇人',mesh:this.meshes.body,model:stand,light},
      {key:'pier-figure-head',name:'老妇人',mesh:this.meshes.head,model:M4.mul(stand,M4.trs([0,breath,0],0,0,0)),light},
      {key:'pier-figure-arm',name:'老妇人',mesh:this.meshes.forearm,model:M4.mul(stand,M4.trs([-.16,.98+breath*.5,.06],rub,0,0)),light});
  }
};
