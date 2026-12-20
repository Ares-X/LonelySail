import sceneLabels from '../../core/scene-identifiers.js';
// Close-range contents of the windward-pines clearing. The voyage provides
// terrain, trees, climate and a site-local fire sample for both colour passes.
import {Group,PointLight,Vector3} from 'three';
import {pineEdge} from './pine-edge.js';
import {prepareProps} from '../props.js';
import {disposeCampProps,loadCampProps} from './camp-assets.js';
import {makeCampGrill} from './camp-grill.js';
import {makeCampFurniture,makeHearthFallback} from './camp-furniture.js';
import {TEXTURED_PROP_RENDER_ORDER} from './scene-material.js';
import {CampCooking} from '../../voyage/aboard.js';

function buildCamp(frame) {
  const {site,roof,sample}=frame, base=site.ground(0,0);
  const ground=(x,z)=>site.ground(x,z)-base;
  const group=new Group(), props=new Group();
  group.name=sceneLabels["windswept-pine-island-camp"];group.renderOrder=TEXTURED_PROP_RENDER_ORDER;
  const [ux,uz,vx,vz]=sample.roofAxes;
  props.matrix.makeBasis(new Vector3(ux,0,uz),new Vector3(0,1,0),new Vector3(vx,0,vz));
  props.matrixAutoUpdate=false;props.renderOrder=TEXTURED_PROP_RENDER_ORDER;group.add(props);
  const fire=new PointLight(0,0,9,2);
  group.add(fire);
  // What the props' shaders read of the weather here (src/render/props.js).
  const look={storage:1,wet:0,fog:0,fogColor:[0,0,0]};
  const covered={...look};
  const controller=new AbortController(), camp=makeCampFurniture(ground,roof), fallback=makeHearthFallback(ground);
  let pit=fallback,assetState='loading';
  function prepare(object) {
    object.traverse(node=>{
      if(node.isGroup) node.renderOrder=TEXTURED_PROP_RENDER_ORDER;
      if(!node.isMesh) return;
      node.renderOrder=TEXTURED_PROP_RENDER_ORDER;
      node.material.userData.scene=look;
    });
  }
  camp.furniture.add(pineEdge(site,roof));
  prepare(camp.furniture);prepare(fallback);props.add(camp.furniture,fallback);
  camp.sheltered.material.userData.scene=covered;
  const grill=makeCampGrill(ground,prepare);props.add(grill.group);
  loadCampProps(controller.signal).then(asset=>{
    if(controller.signal.aborted) {disposeCampProps(asset);return;}
    // The excavated pit follows the sandy slope. Bed the scanned stone
    // bases into the survey so the downhill rim meets soil at grazing angles.
    const normal=new Vector3(ground(-.52,0)-ground(.52,0),1.04,ground(0,-.52)-ground(0,.52)).normalize();
    asset.quaternion.setFromUnitVectors(new Vector3(0,1,0),normal);
    asset.position.y=-.106;
    asset.name=sceneLabels["stone-ring-hearth"];
    try {
      prepare(asset);prepareProps(asset);
    } catch(error) {
      // The decoded asset is not yet owned by the scene; its prepared buffers belong to it.
      try { disposeCampProps(asset); }
      catch (cleanupError) { throw new AggregateError([error,cleanupError],"Could not clean up the failed campfire-ring installation"); }
      throw error;
    }
    props.remove(fallback);disposeCampProps(fallback);
    pit=asset;props.add(pit);assetState='ready';
  }).catch(error=>{
    if(controller.signal.aborted) return;
    assetState='fallback';console.warn("Using shore stones for the campfire ring",error);
  });
  return {
    group, get assetState(){return assetState;},
    update({sample,sky,storageScale}) {
      const {firePoint,light,weather}=sample;
      // Only the objects and point source are site-local; the shared sky rig stays world-aligned.
      props.matrix.setPosition(firePoint[0],base,firePoint[2]);props.matrixWorldNeedsUpdate=true;
      fire.color.setRGB(light.red,light.green,light.blue);
      fire.position.set(firePoint[0]+light.localX,firePoint[1]+light.localY,firePoint[2]+light.localZ);
      fire.intensity=(light.intensity+.14*light.coalHeat)*.19;
      look.coals=[...firePoint,light.coalHeat];
      look.lantern=sample.lantern;look.steps=sample.steps;look.roof=[roof.uMin,roof.vMin,roof.uMax,roof.vMax];
      look.air=[weather.roofX*ux+weather.roofZ*uz,weather.roofX*vx+weather.roofZ*vz,sample.elapsed];
      look.storage=storageScale;look.wet=weather.wetOpen;
      look.fog=weather.fog;look.fogColor=sky.fogCol;
      Object.assign(covered,look);covered.wet=weather.wetCovered;
      camp.setLogCount(sample.fire.addedLogs);
      grill.update(CampCooking.round,sample.elapsed);
    },
    dispose() {
      controller.abort(); group.removeFromParent();
      disposeCampProps(pit); disposeCampProps(camp.furniture);grill.dispose();group.clear();
    }
  };
}

export function campScene(scene) {
  let camp=null,visit=null;
  function release() {
    if (!camp) return;
    camp.dispose();camp=null;visit=null;
  }
  return {
    get active(){return !!camp;}, get assetState(){return camp?.assetState??'idle';}, get group(){return camp?.group??null;},
    release,
    prepare(frame) {
      if(!frame) {release(); return false;}
      if(visit!==frame.sample.visit) {
        release();
        camp=buildCamp(frame);
        scene.add(camp.group);visit=frame.sample.visit;
      }
      camp.update(frame);return true;
    }
  };
}
