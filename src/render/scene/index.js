// The props the harbour scene still takes from three: the camp's furniture and stone fire pit, the berth's cargo and the sea turtle.
// three keeps the scene graph, the glTF loader, the animation and the matrices; src/render/props.js draws them. The game owns the
// textures, uniform values and passes.
import {Matrix4,PerspectiveCamera,Scene} from 'three';
import {drawProps,drawPropShadows} from '../props.js';
import {campScene} from './camp.js';
import {harbourCargoScene} from './harbour-cargo.js';
import {createVoyageSkyRig,updateVoyageSky,voyageSky} from './scene-material.js';
import {seaTurtleScene} from './sea-turtle.js';
export {disposeVoyageObject,loadVoyageGLTF,loadVoyageSolid} from './asset-gltf.js';

export function createHarbourProps() {
  const scene=new Scene(), camera=new PerspectiveCamera();
  const waterReflection=new Matrix4().makeScale(1,-1,1), mirrorLens=new Matrix4();
  camera.matrixAutoUpdate=false;
  camera.matrixWorldAutoUpdate=false;
  scene.name='Harbour';
  const skyRig=createVoyageSkyRig(scene), camp=campScene(scene), cargo=harbourCargoScene(scene), turtle=seaTurtleScene(scene);
  return {
    camp, cargo, turtle,
    // How many models stand in the works' shadow layer; a change asks for a fresh cast.
    get cargoCasters() {return cargo.casting;},
    // The cargo on the berth casts into the works' shadow layer: depth only, through the fitted light.
    drawShadow(lightVP) {
      if (!cargo.casting) return;
      scene.updateMatrixWorld();
      drawPropShadows(cargo.models,lightVP);
    },
    // Draws the camp, the cargo and the turtle into the open pass: their meshes are drawn from this camera, which follows the
    // voyage's view, including the wider, reflected view and off-centre framing of the water mirror.
    // skyProbe: the prefiltered sky the voyage draws each frame, [texture, storage scale, Sky].
    draw({campFrame, cargoFrame, turtleFrame, camera:source, mirrored, projectionScale, skyProbe}) {
      const hasCamp=camp.prepare(campFrame), hasCargo=cargo.prepare(cargoFrame), hasTurtle=turtle.prepare(turtleFrame,mirrored);
      if (!hasCamp && !hasCargo && !hasTurtle) return false;
      updateVoyageSky(...skyProbe());
      if (hasCamp) skyRig.update(campFrame.sky,campFrame.sample.weather.flash);
      else if (hasCargo) skyRig.update(cargoFrame.sky,cargoFrame.flash);
      else skyRig.update(turtleFrame.sky,turtleFrame.flash);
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
