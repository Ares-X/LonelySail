import { TAU } from '../core/math.js';
import { MeshBuilder } from './geometry.js';

/* What a landed fish leaves on the planks, in the hull's own frame. The angling side lays it down once a
   frame; the vessel passes read it for the fish's shadow, the dark under it and the wet it has slapped out.
   place: x, z, heading, length. body: half width, plank height, clearance, presence. stains: x, z, size, wet. */
export const DeckCatch={
  model:null, place:[0,0,0,0], body:[0,0,0,0], stains:new Float32Array(24),
  lay(marks) {
    this.model=marks?.model ?? null;
    this.place=marks?.place ?? [0,0,0,0];
    this.body=marks?.body ?? [0,0,0,0];
    this.stains=marks?.stains ?? this.stains.fill(0);
  },
  // A plain body and tail, a unit ellipsoid that the model matrix stretches to the fish.
  get caster() {
    if(!this.mesh) {
      const b=new MeshBuilder(), rows=Array.from({length:11},(_,i)=>Array.from({length:15},(_,j)=>{
        const a=TAU*j/14, v=Math.PI*i/10, r=Math.sin(v);
        return [r*Math.sin(a),r*Math.cos(a),-Math.cos(v)];
      }));
      b.grid(rows,rows.map(row=>row.map(()=>[1,1,1])),0);
      b.tri([0,0,-.80],[0,.8,-1.28],[0,-.8,-1.28],[1,1,1],0);
      this.mesh=b.build();
    }
    return this.mesh;
  }
};
