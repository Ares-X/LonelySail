import { runtimeHalted } from '../startup/runtime-status.js';
import { gl } from '../render/context.js';
import { loadVoyageSolid } from '../render/scene/index.js';
import { M4, scale3 } from '../core/math.js';
import { makeVAO, setU } from '../render/webgl.js';
import { junkShelter, pearlFinish, vesselMaterial } from '../shaders/vessels.js';
import { MeshBuilder } from './geometry.js';
import { Boat } from './sailing.js';
import { Cabin } from '../voyage/cabin.js';
import { S } from '../voyage/simulation.js';

/* ---------- 丹霞's stern shelter ---------- */
function fitJunkShelter(hull) {
  const wood=[.23,.12,.063], end=[.125,.067,.040];
  const cloth=[.24,.29,.235], paper=[.69,.57,.35], ceramic=[.29,.42,.38];
  const box=(a,b,color,material=0)=>hull.box(...a,...b,color,material);
  // Folded blanket and headrest on the existing stern bench leave a clear aisle.
  box([.22,1.09,-3.90],[.88,1.16,-3.59],cloth);
  box([.69,1.16,-3.87],[.87,1.235,-3.62],scale3(cloth,1.2));
  for(let x=.29;x<.68;x+=.048)
    box([x,1.157,-3.895],[x+.009,1.164,-3.594],scale3(cloth,.77));

  // Small low table to port, with a tea set and a bound notebook.
  const board=vesselMaterial.cabinTable;
  const rim=(y,inset)=>[[-.99+inset,y,-2.47-inset],[-.36-inset,y,-2.47-inset],
    [-.36-inset,y,-3.16+inset],[-.99+inset,y,-3.16+inset]];
  const edges=[rim(1.18,.005),rim(1.188,0),rim(1.232,0),rim(1.24,.007)];
  hull.quad(...edges[3],wood,board);
  hull.quad(...edges[0].slice().reverse(),end,board);
  for(let i=1;i<edges.length;i++) for(let j=0;j<4;j++){
    const next=(j+1)%4;
    hull.quad(edges[i-1][j],edges[i-1][next],edges[i][next],edges[i][j],wood,board);
  }
  for(const x of [-.91,-.47]) for(const z of [-3.08,-2.54])
    box([x-.023,.80,z-.023],[x+.023,1.18,z+.023],end,vesselMaterial.cabinTable);
  box([-.64,1.244,-3.13],[-.405,1.264,-2.93],end);
  box([-.624,1.265,-3.12],[-.425,1.280,-2.942],paper);
  box([-.625,1.280,-3.124],[-.609,1.286,-2.94],wood);
  for(let z=-3.096;z< -2.952;z+=.022)
    box([-.59,1.280,z],[-.447,1.281,z+.0025],scale3(paper,.58));
  const turn=(x,z,y0,y1,r0,r1,col,material=0)=>
    hull.cyl([x,y0,z],[x,y1,z],r0,r1,14,col,material,true);
  turn(-.80,-2.90,1.243,1.276,.041,.069,ceramic);
  turn(-.80,-2.90,1.276,1.324,.069,.075,ceramic);
  turn(-.80,-2.90,1.321,1.325,.062,.061,scale3(ceramic,.34));
}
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

// Only the occupied 丹霞 shelter requests the close-up fits. Their native
// buffers stay with the cached fleet geometry, and the decoded glTF is released.
const CabinFittings={
  lantern:{url:'assets/vessels/cabin-lantern.glb',position:junkShelter.tableLamp,yaw:-.19},
  spyglass:{url:'assets/vessels/cabin-spyglass.glb',position:junkShelter.tableGlass,yaw:Math.PI*.5},
  wickOffset:[0,.1321,0],
  load() {
    for(const prop of [this.lantern,this.spyglass]){
      if(prop.pending) continue;
      prop.pose=M4.trs(prop.position,prop.yaw,0,0);
      prop.pending=loadVoyageSolid(prop.url,name=>{
        if(/brass/i.test(name)) return vesselMaterial.cabinBrass;
        if(/iron/i.test(name)) return vesselMaterial.forgedIron;
        if(/walnut|wood/i.test(name)) return vesselMaterial.cabinTable;
        if(/leather/i.test(name)) return vesselMaterial.cabinLeather;
        if(/glass/i.test(name)) return vesselMaterial.cabinLens;
        return 0;
      }).then(({positions,normals,colors,materials,indices})=>{
        if(runtimeHalted || gl.isContextLost()) return;
        const mesh=makeVAO([
          {loc:0,size:3,data:new Float32Array(positions)},
          {loc:1,size:3,data:new Float32Array(normals)},
          {loc:2,size:3,data:new Float32Array(colors)},
          {loc:3,size:1,data:new Float32Array(materials)}
        ],indices);
        prop.mesh={...mesh,count:indices.length};
      }).catch(error=>console.warn('船舱道具未能载入',error));
    }
  },
  get wick(){return this.lantern.mesh ? M4.xform(this.lantern.pose,this.wickOffset) : junkShelter.wick;},
  draw(P,state) {
    const model=state.model, player=state===Boat;
    const lamp=player && this.lantern.mesh;
    if(!lamp){
      this.fallback??=buildCabinLampFallback();
      gl.bindVertexArray(this.fallback.vao);
      gl.drawArrays(gl.TRIANGLES,0,this.fallback.count);
    }
    if(!player) return;
    for(const prop of [this.lantern,this.spyglass]){
      if(!prop.mesh) continue;
      setU(P,'uModel',M4.mul(model,prop.pose));
      gl.bindVertexArray(prop.mesh.vao);
      gl.drawElements(gl.TRIANGLES,prop.mesh.count,gl.UNSIGNED_INT,0);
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
      gl.bindVertexArray(this.flame.vao);
      gl.drawArrays(gl.TRIANGLES,0,this.flame.count);
    }
    setU(P,'uModel',model);
  }
};

export { CabinFittings, fitJunkShelter };
