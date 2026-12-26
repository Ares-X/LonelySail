import sceneLabels from '../../core/scene-identifiers.js';
import { smooth } from '../../core/math.js';
import { S } from '../../voyage/state.js';
import { browInSculpt, sleeperNeck, sleeperSight, sleeperSize, sleeperStand } from '../../shaders/undersea.js';
import { sleeperBank } from '../../world/geography.js';
import { SleeperPassage } from '../../world/coastlines.js';
import { Storm } from '../../world/storm.js';
import { State, bindTexture, draw, endPass, beginPass, fullscreen, makeMesh, makeTarget, makeTexture, preparePipelines, setU, targetFormat, withCommands } from '../gpu.js';
import { COLOR_FORMAT, DEPTH_FORMAT } from '../context.js';
import { PR } from '../programs.js';
import { propTexture } from '../props.js';
import { loadVoyageGLTF } from '../scene/asset-gltf.js';
import { sleeperContours } from './sleeper-contours.js';
import { RT } from '../targets.js';

// The author's Cthulhu (assets/apparitions/cthulhu.glb). It is fetched when a ship first comes near its bank; until it is
// there, and for the seconds it takes to come up, the bank holds only its weather.
const Sleeper={state:'away', since:0, eyes:[0,0,0,0,0,0,0,0]};
let model=null, image=null;

async function load() {
  Sleeper.state='loading';
  try {
    const {scene}=await loadVoyageGLTF('assets/apparitions/cthulhu.glb');
    let body;
    scene.traverse(node=>{ if(node.isMesh)body=node; });
    const {position,normal,uv,_head,_sway,_curl,_spread}=body.geometry.attributes, stir=body.userData.stir;
    const floats=(source,items,scale=1)=>Float32Array.from({length:source.count*items},(_,i)=>scale*source.getComponent(Math.floor(i/items),i%items));
    const loaded={};
    withCommands(()=>{
      const fields=[
        {loc:0,size:3,data:floats(position,3,body.scale.x)},{loc:1,size:3,data:floats(normal,3)},{loc:2,size:2,data:floats(uv,2)},
        {loc:3,size:1,data:floats(_head,1)},{loc:4,size:3,data:floats(_sway,3,stir)},{loc:5,size:3,data:floats(_curl,3,stir)},
        {loc:6,size:3,data:floats(_spread,3,stir)}
      ], indices=body.geometry.index.array;
      loaded.mesh=makeMesh(fields,indices);
      loaded.near=makeMesh(...sleeperContours(fields,indices));
      loaded.skin=propTexture(body.material.map);
    });
    const scenes=[1,4].map(samples=>targetFormat([COLOR_FORMAT],DEPTH_FORMAT,samples));
    await preparePipelines([
      [PR.sleeperBody,scenes[0],loaded.mesh,State.opaque],
      ...scenes.map(scene=>[PR.sleeper,scene,fullscreen,State.blendedCullFront]), [PR.sleeper,scenes[0],fullscreen,State.blendedCullBack]
    ]);
    model=loaded; Sleeper.state='ready'; Sleeper.since=S.t;
  } catch(error) { console.warn('The model of the sleeper is unavailable',error); }
}

// Its image is as sharp as the scene up to 1440p; the fog softens it beyond that.
function bodyImage() {
  const share=Math.min(1,Math.sqrt(2560*1440/(RT.w*RT.h))), size=[Math.ceil(RT.w*share),Math.ceil(RT.h*share)];
  if (image?.size[0]===size[0] && image.size[1]===size[1]) return image;
  image?.color.texture.destroy(); image?.depth.texture.destroy();
  const color=makeTexture({label:sceneLabels["sleeper-body"],size,format:COLOR_FORMAT,target:true});
  const depth=makeTexture({label:sceneLabels["sleeper-body-depth"],size,format:DEPTH_FORMAT,target:true});
  return image={size,color,depth,target:makeTarget({color:[color],depth})};
}

// Its breath, the turn of its head and the stroke of its limbs run on simulation time; neither the camera nor the fog moves it.
function motion() {
  const age=S.simT+sleeperBank.phase, breath=age*.36-.8, turn=age*.25-2.9, stroke=age*.21;
  return [1.25*Math.sin(stroke),1.25*Math.cos(stroke),1.7*Math.sin(breath-.76)+.5*Math.sin(turn-1.05),.8*Math.sin(breath-.3)];
}

// Draws the body as this eye sees it, ahead of the pass whose fog it stands in (drawVeils reads the image there).
function drawSleeperBody(vp,frame) {
  const P=PR.sleeperBody, {target}=bodyImage();
  beginPass(target,{clear:[0,0,0,0],depth:1,label:'sleeper body'});
  setU(P,'uVP',vp); setU(P,'uAnchor',frame.anchor); setU(P,'uTurn',frame.turn); setU(P,'uScale',sleeperBank.scale); setU(P,'uLocalEye',frame.eye);
  setU(P,'uStand',[...sleeperStand,sleeperSize,SleeperPassage.lift/sleeperSize]); setU(P,'uFace',sleeperSight); setU(P,'uNeck',sleeperNeck);
  setU(P,'uHeadJoint',[SleeperPassage.lookPitch,SleeperPassage.lookYaw]); setU(P,'uStroke',motion());
  setU(P,'uFlash',Storm.flash);
  // The lids part when it has noticed a ship, and close for a moment now and then.
  const blink=S.simT%19, open=(.30+.70*SleeperPassage.eyeContact)*(1-Math.exp(-(((blink-9)/.55)**2)));
  setU(P,'uGlow',open);
  bindTexture(P,'uSkin',model.skin);
  // Beyond the near bank (sleeper-in-fog), draw the original silhouette.
  const distance=Math.hypot(frame.eye[0],frame.eye[2])*sleeperBank.scale;
  draw(P,distance<695 ? model.near : model.mesh,State.opaque);
  endPass();
  Sleeper.eyes=[-1,1].flatMap(side=>[...SleeperPassage.onSkull([side*.0445,browInSculpt[1],browInSculpt[2]],SleeperPassage.lift),open]);
}
// Hands that image to the fog's program, for a pass of this size.
function bindSleeperBody(P,width,height) {
  bindTexture(P,'uBody',image.color);
  setU(P,'uBodyShare',[image.size[0]/width,image.size[1]/height]); setU(P,'uEyes',Sleeper.eyes);
}
// How much of it there is yet: it comes up out of the fog over some seconds once its model is in.
const sleeperPresence=()=>{
  if (Sleeper.state==='away') load();
  return Sleeper.state==='ready' ? smooth(0,9,S.t-Sleeper.since) : 0;
};

export { Sleeper, bindSleeperBody, drawSleeperBody, sleeperPresence };
