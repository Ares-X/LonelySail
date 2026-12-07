'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = path.join(__dirname, '../src');
const read = file => fs.readFileSync(path.join(src, file), 'utf8');

// Run the production shipyard at build time. The first screen only needs a
// distant mesh of the starter boat, its gaff sail and the helmsman.
function buildStarterBoat() {
  const shipyard = [
    'core/math.js', 'shaders/vessels.js', 'vessels/geometry.js',
    'vessels/junk-and-catamaran.js', 'vessels/shipyard.js'
  ].map(file=>file==='shaders/vessels.js' ? read(file).split('const GLSL_RIG_FLEX')[0] : read(file)).join('\n');
  const collect = `
    const grid = MeshBuilder.prototype.grid, cyl = MeshBuilder.prototype.cyl, cord = MeshBuilder.prototype.cord;
    const sample = (n,steps) => Array.from({length:Math.min(n,steps+1)},(_,i)=>Math.round(i*(n-1)/Math.min(n-1,steps)));
    MeshBuilder.prototype.grid = function(points,colors,mat,flip) {
      const rows=sample(points.length,mat===1?7:12), columns=sample(points[0].length,6);
      const pick=values=>rows.map(i=>columns.map(j=>values[i][j]));
      grid.call(this,pick(points),pick(colors),mat,flip);
    };
    MeshBuilder.prototype.cyl = function(a,b,r0,r1,sides,color,mat,capped) {
      if (Math.max(r0,r1)<.026 && Math.hypot(...a.map((x,i)=>b[i]-x))<.52) return;
      cyl.call(this,a,b,r0,r1,Math.min(sides,5),color,mat,capped);
    };
    MeshBuilder.prototype.cord = function(points,r,tone,sides) { if(r>.024) cord.call(this,points,r,tone,4); };
    MeshBuilder.prototype.build = function() { return this; };
    const ship = FLEET.find(s => s.id === 'sloop');
    const vessel = ship.build(ship), sail = vessel.sails[0];
    const lines = new MeshBuilder();
    const yaw = .36, eased = M4.trs([0, 0, sail.z], yaw, 0, 0);
    for (const [a,b] of vessel.hull.stays || []) lines.cyl(a,b,.025,.019,4,[.075,.059,.043],2);
    for (const lead of sail.sheetLeads)
      for (const spar of lead.spars) lines.cyl(M4.xform(eased,spar), lead.deck,.017,.017,4,[.12,.10,.07],2);
    [
      [vessel.hull,M4.ident()], [sail.mesh,eased,sail.color], [lines,M4.ident()],
      ...vessel.helmParts.map(p=>[p.mesh,M4.trs(p.pivot,0,0,0)])
    ]
  `;
  const noop = () => {};
  return vm.runInNewContext(shipyard + '\n' + collect, {
    bootQuery: new URLSearchParams(), buildCorsair: noop, buildBlackPearl: noop,
    gl:{}, makeVAO: () => ({bufs:[]}), measureCanvas: noop, finishScenery: generator => { for (const step of generator) {} }
  }, {filename:'departure-shipyard', timeout:15000});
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
module.exports = function buildDepartureSea() {
  packed ||= packBoat();
  return read('startup/departure-passages.js')+'\n'+read('startup/departure-sea.js').replace('/* STARTER_BOAT */ null',()=>JSON.stringify(packed));
};
