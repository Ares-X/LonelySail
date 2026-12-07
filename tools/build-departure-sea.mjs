import { readFileSync } from 'node:fs';
import { M4 } from '../src/core/math.js';
import { MeshGeometry } from '../src/vessels/mesh-geometry.js';
import { buildSloopGeometry, sloopSpecification } from '../src/vessels/sloop-geometry.js';

function sampleRows(count, steps) {
  return Array.from({length:Math.min(count,steps+1)}, (_,i) => Math.round(i*(count-1)/Math.min(count-1,steps)));
}

class DistantMeshGeometry extends MeshGeometry {
  grid(points, colors, material, flip) {
    const rows = sampleRows(points.length, material === 1 ? 7 : 12);
    const columns = sampleRows(points[0].length, 6);
    const pick = values => rows.map(i => columns.map(j => values[i][j]));
    super.grid(pick(points), pick(colors), material, flip);
  }

  cyl(a, b, r0, r1, sides, color, material, capped) {
    if (Math.max(r0,r1) < .026 && Math.hypot(...a.map((x,i) => b[i]-x)) < .52) return;
    super.cyl(a, b, r0, r1, Math.min(sides,5), color, material, capped);
  }

  cord(points, radius, tone) {
    if (radius > .024) super.cord(points, radius, tone, 4);
  }
}

function buildStarterBoat() {
  const vessel = buildSloopGeometry(sloopSpecification, DistantMeshGeometry);
  const sail = vessel.sails[0], lines = new DistantMeshGeometry();
  const eased = M4.trs([0, 0, sail.z], .36, 0, 0);
  for (const [a,b] of vessel.hull.stays || []) lines.cyl(a,b,.025,.019,4,[.075,.059,.043],2);
  for (const lead of sail.sheetLeads)
    for (const spar of lead.spars) lines.cyl(M4.xform(eased,spar),lead.deck,.017,.017,4,[.12,.10,.07],2);
  return [
    [vessel.hull,M4.ident()], [sail.mesh,eased,sail.color], [lines,M4.ident()],
    ...vessel.helmParts.map(part => [part.mesh,M4.trs(part.pivot,0,0,0)])
  ];
}

function packBoat() {
  const vertices = [], indices = [], lookup = new Map(), faces = new Set(), positions = new Map();
  for (const [mesh, pose, cloth] of buildStarterBoat()) {
    for (let i=0; i<mesh.m.length; i+=3) {
      const mat=mesh.m[i], fabric=mat===1 && cloth;
      const points=[], colors=[];
      for (let v=i; v<i+3; v++) {
        const [x,y,z]=mesh.p.slice(v*3,v*3+3);
        // Fill the canvas from its actual rig coordinates before quantisation.
        const uv=mesh.c.slice(v*3,v*3+3);
        const camber=fabric ? .24*Math.sin(uv[0]*Math.PI)*Math.sin(.28+uv[1]*2.7) : 0;
        const p=[0,1,2].map(k=>pose[k]*(x+camber)+pose[4+k]*y+pose[8+k]*z+pose[12+k]);
        points.push(p); colors.push(fabric ? cloth : mat===35 ? [.12,.10,.08] : uv);
      }
      if (points.every(p=>p[1]<-.18)) continue;
      // Cluster to screen-space detail at a 14 m chase distance. Leave the
      // mast, stays and boom at a finer pitch so they retain their thickness.
      const thin=!fabric && points.every(p=>p[1]>2);
      const pitch=fabric ? .18 : thin ? .026 : .11;
      const cells=points.map(p=>p.map(n=>Math.round(n/pitch)));
      const key=cells.map(p=>p.join(','));
      if(new Set(key).size<3) continue;
      const face=[mat,...key.sort()].join('/');
      if(faces.has(face)) continue;
      faces.add(face);
      for(let v=0; v<3; v++){
        // Preserve real vertex positions and their normals rather than snapping
        // exposed edges to a grid. Quantised normals keep the hull's round bilge.
        const normal=mesh.n.slice(3*(i+v),3*(i+v)+3);
        const cell=pitch+':'+cells[v].join(',');
        if(!positions.has(cell)) positions.set(cell,points[v]);
        const p=positions.get(cell), n=[0,1,2].map(k=>pose[k]*normal[0]+pose[4+k]*normal[1]+pose[8+k]*normal[2]);
        const k=[mat,cell,...n.map(f=>Math.round(f*1.5))].join(',');
        let index=lookup.get(k);
        if(index===undefined){
          index=vertices.length; lookup.set(k,index);
          const bytes=Buffer.alloc(12);
          for(let a=0;a<3;a++){
            bytes.writeInt16LE(Math.round(p[a]*1024),a*2);
            bytes.writeInt8(Math.round(Math.min(1,Math.max(-1,n[a]))*127),6+a);
            bytes[9+a]=Math.round(255*Math.min(1,Math.max(0,colors[v][a])));
          }
          vertices.push(bytes);
        }
        indices.push(index);
      }
    }
  }
  if(vertices.length>=65536) throw Error('Departure hull exceeds 16-bit indices');
  const indexBytes=Buffer.alloc(indices.length*2);
  indices.forEach((index,i)=>indexBytes.writeUInt16LE(index,2*i));
  return [Buffer.concat(vertices).toString('base64'),indexBytes.toString('base64')];
}

let packed;
export function buildDepartureSea() {
  packed ||= packBoat();
  return readFileSync(new URL('../src/startup/departure-sea.js', import.meta.url), 'utf8').replace('/* STARTER_BOAT */ null',()=>JSON.stringify(packed));
}
