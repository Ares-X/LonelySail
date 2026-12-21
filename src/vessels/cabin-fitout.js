import { Boat } from './boat-state.js';
import { runtimeHalted } from '../startup/runtime-status.js';
import { loadVoyageSolid } from '../render/scene/index.js';
import { M4 } from '../core/math.js';
import { State, draw, setU } from '../render/gpu.js';
import { vesselMesh } from './vessel-mesh.js';
import { junkShelter } from './junk-geometry.js';
import { pearlFinish } from '../shaders/vessels.js';
import { vesselMaterial } from './materials.js';
import { MeshBuilder } from './geometry.js';
import { S } from '../voyage/state.js';
import { Cabin } from '../voyage/aboard.js';

function buildCabinLampFallback() {
  const hull=new MeshBuilder(), brass=[.40,.24,.082], end=[.125,.067,.040];
  const [x,y,z]=junkShelter.wick;
  const turn=(x,z,y0,y1,r0,r1,col,material=0)=>
    hull.cyl([x,y0,z],[x,y1,z],r0,r1,14,col,material,true);
  turn(x,z,1.242,y-.093,.095,.109,brass,pearlFinish.bronze);
  turn(x,z,y-.093,y-.03,.109,.046,end);
  turn(x,z,y-.031,y+.073,.026,.010,[.92,.57,.17],vesselMaterial.cabinWick);
  for(const side of [-1,1]) for(const depth of [-1,1]){
    const base=[x+side*.073,y-.076,z+depth*.073];
    const crown=[x+side*.057,y+.11,z+depth*.057];
    hull.cyl(base,crown,.008,.008,6,brass,0);
  }
  turn(x,z,y+.108,y+.127,.092,.054,end);
  return hull.build();
}

// Only the occupied Danxia shelter requests the close-up fits. Their native
// buffers stay with the cached fleet geometry, and the decoded glTF is released.
const CabinFittings={
  lantern:{url:'assets/vessels/cabin-lantern.glb',position:junkShelter.tableLamp,yaw:-.19},
  spyglass:{url:'assets/vessels/cabin-spyglass.glb',position:junkShelter.tableGlass,yaw:Math.PI*.5},
  wickOffset:[0,.1321,0],
  load() {
    for(const prop of [this.lantern,this.spyglass]){
      if(prop.pending) continue;
      prop.pose=M4.trs(prop.position,prop.yaw,0,0);
      const pending=loadVoyageSolid(prop.url,name=>{
        if(/brass/i.test(name)) return vesselMaterial.cabinBrass;
        if(/iron/i.test(name)) return vesselMaterial.forgedIron;
        if(/walnut|wood/i.test(name)) return vesselMaterial.cabinTable;
        if(/leather/i.test(name)) return vesselMaterial.cabinLeather;
        if(/glass/i.test(name)) return vesselMaterial.cabinLens;
        return 0;
      }).then(({positions,normals,colors,materials,indices})=>{
        if(runtimeHalted || prop.pending!==pending) return;
        const mesh=vesselMesh([
          {loc:0,size:3,data:new Float32Array(positions)},
          {loc:1,size:3,data:new Float32Array(normals)},
          {loc:2,size:3,data:new Float32Array(colors)},
          {loc:3,size:1,data:new Float32Array(materials)}
        ],indices);
        prop.mesh={...mesh,count:indices.length};
      }).catch(error=>{
        if(prop.pending===pending) prop.pending=null;
        console.warn('Could not load the cabin props',error);
      });
      prop.pending=pending;
    }
  },
  get wick(){return this.lantern.mesh ? M4.xform(this.lantern.pose,this.wickOffset) : junkShelter.wick;},
  // render: the render state of the pass, as for gpu.js draw.
  draw(P,state,render=State.opaque) {
    const model=state.model, player=state===Boat;
    const lamp=player && this.lantern.mesh;
    if(!lamp){
      this.fallback??=buildCabinLampFallback();
      draw(P,this.fallback,render);
    }
    if(!player) return;
    for(const prop of [this.lantern,this.spyglass]){
      if(!prop.mesh) continue;
      setU(P,'uModel',M4.mul(model,prop.pose));
      draw(P,prop.mesh,render);
    }
    if(lamp && Cabin.lit){
      if(!this.flame){
        const b=new MeshBuilder();
        const rings=[[0,.002,.003],[0,.010,.008],[.001,.019,.009],[.003,.033,.005],[.006,.043,.0009]];
        for(let i=1;i<rings.length;i++){
          const [x,a,r]=rings[i-1], [u,z,s]=rings[i];
          b.cyl([x,a,0],[u,z,0],r,s,12,[.92,.57,.17],vesselMaterial.cabinWick,i===1 || i===rings.length-1);
        }
        this.flame=b.build();
      }
      setU(P,'uModel',M4.mul(model,M4.trs(this.wick,0,.075*Math.sin(S.t*8.1),.095*Math.sin(S.t*6.4))));
      draw(P,this.flame,render);
    }
    setU(P,'uModel',model);
  }
};

export { CabinFittings };
