import { S } from '../../voyage/state.js';
import { inView } from '../../core/math.js';
import { Sky } from '../../world/sky.js';
import { Storm } from '../../world/storm.js';
import { Tide } from '../../world/tide.js';
import { Waves } from '../../world/waves.js';
import { Weather } from '../../world/weather.js';
import { Whales } from '../../wildlife/whales.js';
import { State, bindTexture, draw, makeMesh, preparePipelines, setU, targetFormat, withCommands } from '../gpu.js';
import { COLOR_FORMAT, DEPTH_FORMAT } from '../context.js';
import { PR } from '../programs.js';
import { propTexture } from '../props.js';
import { loadVoyageGLTF } from '../scene/asset-gltf.js';
import { reflectionTex, seaFilm } from '../static-targets.js';

// One humpback serves the three great whales of the chart. A blue is longer in the body, short in the fin, slate all over;
// a gray is mottled and has only stubs of fins. Tint, the humpback's white that is kept, and the length of the fins.
const HIDE={
  humpback:{hide:[1,1,1,1],fins:1},
  blue:{hide:[.62,.80,.98,.2],fins:.48},
  gray:{hide:[1.12,1.08,1,.45],fins:.55}
};
// Fetched when the first whale of the voyage is near enough to draw.
export const Humpback={asked:false,ready:false};

async function load() {
  const model=Humpback;
  model.asked=true;
  try {
    const {scene}=await loadVoyageGLTF('assets/wildlife/humpback.glb');
    let skin;
    scene.traverse(node=>{ if(node.isMesh)skin=node; });
    const {position,normal,uv,_fin}=skin.geometry.attributes, size=skin.scale.x;
    const floats=(source,items,scale=1)=>Float32Array.from({length:source.count*items},(_,i)=>scale*source.getComponent(Math.floor(i/items),i%items));
    withCommands(()=>{
      model.mesh=makeMesh([
        {loc:0,size:3,data:floats(position,3,size)},{loc:1,size:3,data:floats(normal,3)},
        {loc:2,size:2,data:floats(uv,2)},{loc:3,size:1,data:floats(_fin,1)}
      ],skin.geometry.index.array);
      model.skin=propTexture(skin.material.map); model.relief=propTexture(skin.material.normalMap);
    });
    await preparePipelines([1,4].map(samples=>[PR.whale,targetFormat([COLOR_FORMAT],DEPTH_FORMAT,samples),model.mesh,State.opaque]));
    model.ready=true;
  } catch(error) { console.warn('The humpback model is unavailable',error); }
}

export function drawWhales(vp,eye,mirrored,omit) {
  if (!Whales.list.length) return;
  const model=Humpback;
  if (!model.asked) load();
  if (!model.ready) return;
  const P=PR.whale;
  let bound=false;
  for (const w of Whales.list) {
    if (w===omit || w.y<-14 || !inView(vp,w.x,w.z,9,12)) continue;
    if (!bound) {
      bound=true;
      setU(P,'uVP',vp); setU(P,'uCamPos',eye); setU(P,'uMirror',+mirrored); setU(P,'uTime',S.t%600);
      setU(P,'uSunDir',Sky.sunDir); setU(P,'uSunCol',Sky.sunCol); setU(P,'uMoonDir',Sky.moonDir); setU(P,'uMoonCol',Sky.moonCol);
      setU(P,'uAmbTop',Sky.solidSky); setU(P,'uAmbBot',Sky.ambBot); setU(P,'uDiffuseTop',Sky.ambTop); setU(P,'uHorizonBias',Sky.horizonBias);
      setU(P,'uWaterCol',Weather.cur.water); setU(P,'uFogCol',Sky.fogCol); setU(P,'uFogDen',Weather.cur.fog); setU(P,'uStrike',Storm.light);
      bindTexture(P,'uSkin',model.skin); bindTexture(P,'uRelief',model.relief);
      bindTexture(P,'uSkyReflection',reflectionTex); bindTexture(P,'uSeaFilm',seaFilm);
    }
    const {hide,fins}=HIDE[w.pod?.species] ?? HIDE.humpback, {body}=w;
    body.fins[3]=fins;
    setU(P,'uModel',w.model); setU(P,'uSpine',body.spine); setU(P,'uFins',body.fins); setU(P,'uHide',hide);
    setU(P,'uSea',mirrored ? Tide.level : Waves.height(w.x,w.z)); setU(P,'uRun',body.run); setU(P,'uGlow',w.glow || 0);
    draw(P,model.mesh,State.opaque);
  }
}
