// The props the harbour scene still takes from three: the camp's furniture and stone fire pit. three keeps the scene graph,
// the glTF loader and the matrices; src/render/props.js draws them. The game owns the textures, uniform values and passes.
import {Matrix4,PerspectiveCamera,Scene} from 'three';
import {drawProps} from '../props.js';
import {campScene} from './camp.js';
import {createVoyageSkyRig,updateVoyageSky,voyageSky} from './scene-material.js';
export {disposeVoyageObject,loadVoyageGLTF,loadVoyageSolid} from './asset-gltf.js';

export function createHarbourProps() {
  const scene=new Scene(), camera=new PerspectiveCamera();
  const waterReflection=new Matrix4().makeScale(1,-1,1), mirrorLens=new Matrix4();
  camera.matrixAutoUpdate=false;
  camera.matrixWorldAutoUpdate=false;
  scene.name='Harbour';
  const skyRig=createVoyageSkyRig(scene), camp=campScene(scene);
  return {
    camp,
    // Draws the camp into the open pass: its meshes are drawn from this camera, which follows the voyage's view,
    // including the wider, reflected view and off-centre framing of the water mirror.
    // skyProbe: the prefiltered sky the voyage draws each frame, [texture, storage scale, Sky].
    draw({campFrame, camera:source, mirrored, projectionScale, skyProbe}) {
      if (!camp.prepare(campFrame)) return false;
      updateVoyageSky(...skyProbe());
      skyRig.update(campFrame.sky,campFrame.sample.weather.flash);
      camera.matrixWorldInverse.fromArray(source.view);
      camera.projectionMatrix.fromArray(source.proj);
      if (mirrored) {
        camera.matrixWorldInverse.multiply(waterReflection);
        camera.projectionMatrix.premultiply(mirrorLens.makeScale(projectionScale,projectionScale,1));
      }
      camera.matrixWorld.copy(camera.matrixWorldInverse).invert();
      drawProps(scene,camera,voyageSky);
      return true;
    }
  };
}
