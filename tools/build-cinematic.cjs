'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { gzipSync } = require('node:zlib');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

// Run the game's own shipyard mesh builder at site-build time. Only its final
// vertex and index buffers go to the browser, with no simulation or storage.
function bakeJunk() {
  const gl = {bindVertexArray() {}, createBuffer() {}, bindBuffer() {}, bufferData() {}, enableVertexAttribArray() {}, vertexAttribPointer() {}};
  const source = [
    read('src/core/math.js'),
    read('src/shaders/vessels.js').split('const GLSL_RIG_FLEX')[0],
    read('src/vessels/geometry.js'),
    read('src/vessels/cabin-fitout.js'),
    read('src/vessels/junk-and-catamaran.js'),
    `
    MeshBuilder.prototype.build = function() {
      for (const stay of this.stays || []) this.cyl(...stay);
      return {p:this.p, n:this.n, c:this.c, m:this.m, count:this.m.length, bufs:[]};
    };
    const specification = FLEET.find(ship => ship.id === 'junk');
    const vessel = specification.build(specification);
    const sheets = new MeshBuilder();
    const pieces = [{mesh:vessel.hull, pose:M4.ident()}];
    for (const part of vessel.helmParts) pieces.push({mesh:part.mesh,pose:M4.trs(part.pivot,0,0,0)});
    for (const sail of vessel.sails) {
      const pose = M4.trs([0,0,sail.z],.55,0,0);
      pieces.push({mesh:sail.mesh,pose,color:sail.color});
      for (const lead of sail.sheetLeads || []) {
        for (const spar of lead.spars) sheets.cyl(M4.xform(pose,spar),lead.deck,.013,.013,5,[.19,.15,.10],7);
      }
    }
    pieces.push({mesh:sheets.build(),pose:M4.ident()});
    ({pieces,lantern:vessel.lantern})
    `
  ].join('\n');
  const noop = () => {};
  return vm.runInNewContext(source, {bootQuery:new URLSearchParams(), gl,
    buildBoat:noop, buildCorsair:noop, buildBlackPearl:noop, measureCanvas:noop,
    finishScenery(generator) { for (const step of generator) { /* exhaust the mesh rows */ } }
  }, {filename:'cinematic-shipyard.js', timeout:15000});
}

function packHull() {
  const {pieces,lantern} = bakeJunk();
  const vertices = [], indices = [], keys = new Map();
  // Each point is 16 bytes. Positions retain submillimetre detail, normals and
  // colour use normalized bytes. Indexed vertices preserve the game's hard edges.
  for (const {mesh,pose,color} of pieces) {
    for (let i=0; i<mesh.count; i++) {
      const src = 3*i, x=mesh.p[src], y=mesh.p[src+1], z=mesh.p[src+2];
      const vertex = Buffer.alloc(16);
      for (let k=0; k<3; k++) {
        const p = pose[k]*x+pose[4+k]*y+pose[8+k]*z+pose[12+k];
        vertex.writeInt16LE(Math.round(p*2048),2*k);
        const n = pose[k]*mesh.n[src]+pose[4+k]*mesh.n[src+1]+pose[8+k]*mesh.n[src+2];
        vertex.writeInt8(Math.round(Math.max(-1,Math.min(1,n))*127),6+k);
      }
      const mat = mesh.m[i], cloth = mat === 1;
      let rgb = cloth ? color : mesh.c.slice(src,src+3);
      if (mat === 22) rgb = [.31,.233,.145];
      if (mat === 3) rgb = [1,.57,.12];
      for (let k=0; k<3; k++) vertex[9+k] = Math.round(255*Math.min(1,Math.max(0,rgb[k])));
      vertex[12] = mat;
      vertex[13] = cloth ? Math.round(255*mesh.c[src]) : 0;
      vertex[14] = cloth ? Math.round(255*mesh.c[src+1]) : 0;
      vertex[15] = cloth ? Math.round(255*mesh.c[src+2]) : 0;
      const key = vertex.toString('hex');
      let index = keys.get(key);
      if (index === undefined) {
        index = vertices.length;
        if (index > 65535) throw Error('Cinematic hull exceeds a 16-bit index buffer');
        keys.set(key,index); vertices.push(vertex);
      }
      indices.push(index);
    }
  }
  const header = Buffer.alloc(8), elements = Buffer.alloc(indices.length*2);
  header.writeUInt32LE(vertices.length); header.writeUInt32LE(indices.length,4);
  indices.forEach((index,i)=>elements.writeUInt16LE(index,2*i));
  return {lantern, bytes:gzipSync(Buffer.concat([header,...vertices,elements]),{level:9}).toString('base64')};
}

function buildSailingBackdrop(horizonURLs) {
  const model = packHull();
  return read('website/sailing.js').replace('/* BAKE_HULL */ null', () => JSON.stringify(model))
    .replace('/* BAKE_HORIZONS */ null', () => JSON.stringify(horizonURLs));
}

module.exports = {buildSailingBackdrop};
