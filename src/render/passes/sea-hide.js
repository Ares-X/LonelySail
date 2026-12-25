import { S } from '../../voyage/state.js';
import { Sky } from '../../world/sky.js';
import { Storm } from '../../world/storm.js';
import { Weather } from '../../world/weather.js';
import { State, bindTexture, makeMesh, preparePipelines, setU, targetFormat, withCommands } from '../gpu.js';
import { COLOR_FORMAT, DEPTH_FORMAT } from '../context.js';
import { propTexture } from '../props.js';
import { loadVoyageGLTF } from '../scene/asset-gltf.js';
import { reflectionTex, seaFilm } from '../static-targets.js';

// The animals bent along one spine (src/wildlife/whale-body.js) share how their models come in and how the scene lights them.
export function seaAnimal(file,program) {
  const model={ready:false,load};
  let asked=false;
  async function load() {
    if (asked) return;
    asked=true;
    try {
      const {scene}=await loadVoyageGLTF(file);
      let skin;
      scene.traverse(node=>{ if(node.isMesh)skin=node; });
      const {position,normal,uv,_fin}=skin.geometry.attributes, size=skin.scale.x, {map,normalMap}=skin.material;
      const floats=(source,items,scale=1)=>Float32Array.from({length:source.count*items},(_,i)=>scale*source.getComponent(Math.floor(i/items),i%items));
      withCommands(()=>{
        model.mesh=makeMesh([
          {loc:0,size:3,data:floats(position,3,size)},{loc:1,size:3,data:floats(normal,3)},
          {loc:2,size:2,data:floats(uv,2)},{loc:3,size:1,data:floats(_fin,1)}
        ],skin.geometry.index.array);
        model.skin=propTexture(map); if (normalMap) model.relief=propTexture(normalMap);
      });
      await preparePipelines([1,4].map(samples=>[program,targetFormat([COLOR_FORMAT],DEPTH_FORMAT,samples),model.mesh,State.opaque]));
      model.ready=true;
    } catch(error) { console.warn(`${file} is unavailable`,error); }
  }
  return model;
}

export function lightHide(P,model,vp,eye,mirrored) {
  setU(P,'uVP',vp); setU(P,'uCamPos',eye); setU(P,'uMirror',+mirrored); setU(P,'uTime',S.t%600);
  setU(P,'uSunDir',Sky.sunDir); setU(P,'uSunCol',Sky.sunCol); setU(P,'uMoonDir',Sky.moonDir); setU(P,'uMoonCol',Sky.moonCol);
  setU(P,'uAmbTop',Sky.solidSky); setU(P,'uAmbBot',Sky.ambBot); setU(P,'uDiffuseTop',Sky.ambTop); setU(P,'uHorizonBias',Sky.horizonBias);
  setU(P,'uWaterCol',Weather.cur.water); setU(P,'uFogCol',Sky.fogCol); setU(P,'uFogDen',Weather.cur.fog); setU(P,'uStrike',Storm.light);
  bindTexture(P,'uSkin',model.skin); if (model.relief) bindTexture(P,'uRelief',model.relief);
  bindTexture(P,'uSkyReflection',reflectionTex); bindTexture(P,'uSeaFilm',seaFilm);
}
