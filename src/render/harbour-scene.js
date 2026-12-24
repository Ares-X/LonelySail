import sceneLabels from '../core/scene-identifiers.js';
import { Globe, HARBOURS } from '../world/geography.js';
import { inView, M4 } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { browModel, harbourModel, harbourWorks } from '../world/landmarks.js';

// One record per charted berth. The colour pass and water reflection share the
// same mesh, floating pose, lamp positions and saved cargo.
// Offshore content contributes opaque props to the same main and reflection passes as berths.
const worldPropCollectors = new Set();

const HarbourScene = {
  ports:[],
  initializePorts() {
    if (this.ports.length) return;
    this.ports=HARBOURS.map(port=>{
      const work=harbourWorks[port.id];
      const lamps=work.lamps.map(()=>[0,0,0]);
      return {key:port,name:port.name,port,work,mesh:work.mesh,model:M4.ident(),x:NaN,z:NaN,stamp:null,
        lamps,light:{lamp:lamps[0],secondLamp:[0,0,0,0]}};
    });
    const home=this.ports.find(({work})=>work.brow);
    const brow={key:'home:brow',name:sceneLabels["gangway"],mesh:home.work.brow,light:home.light};
    this.addPortProps((berth,objects)=>{
      if (berth!==home) return;
      if (brow.stamp!==berth.stamp || brow.x!==berth.x || brow.z!==berth.z) {
        brow.model=browModel(berth.x-berth.work.x,berth.z-berth.work.z,berth.model);
        brow.stamp=berth.stamp; brow.x=berth.x; brow.z=berth.z;
      }
      objects.push(brow);
    });
  },
  propCollectors:new Set(),
  // Register once from the owning gameplay module. For each visible berth,
  // append {key,name,mesh,model,light} to objects. Reuse a mesh across
  // instances, a stable key per instance, and berth.light for local lighting.
  addPortProps(collect) { this.propCollectors.add(collect); }
};

function visibleHarbourPort(object,eye,vp,stamp) {
  const {port,work,model}=object;
  const x=Globe.dx(port.x-Waves.originX)+work.x, z=port.z-Waves.originZ+work.z;
  // The sun shadow collects works without a view volume: a pier behind the
  // camera still shades the water ahead of it.
  if (Math.hypot(x-eye[0],z-eye[2])>1200 || vp && !inView(vp,x,z,work.gangway+11,13)) return false;
  if (stamp!==object.stamp || x!==object.x || z!==object.z) {
    harbourModel(x,z,port.id==='home',model);
    for (const [i,local] of work.lamps.entries()) M4.xform(model,local,object.lamps[i]);
    object.stamp=stamp; object.x=x; object.z=z;
  }
  return true;
}

export { HarbourScene, visibleHarbourPort, worldPropCollectors };
