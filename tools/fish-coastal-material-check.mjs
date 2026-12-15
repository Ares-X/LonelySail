/* Fast contract for the existing coastal pigments, with no history or captures.
   Run from a checkout containing these profiles: node tools/fish-coastal-material-check.mjs */
import assert from 'node:assert/strict';
import { MeshGeometry } from '../src/vessels/mesh-geometry.js';
import { buildLandedCoastalSilver, landedSilverProfiles } from '../src/fishing/sand-whiting-visual.js';

const flankRow=Math.cos(2*Math.PI/5);
const mean=rgb=>(rgb[0]+rgb[1]+rgb[2])/3;
const within=(value,min,max,label)=>assert(value>=min&&value<=max,label+' = '+value.toFixed(4));

function pair(id){
  return [false,true].map(near=>buildLandedCoastalSilver(new MeshGeometry(),id,near));
}

// Read the real published m8 pigment on the same starboard section vertex.
// Use actual profile's section height: no fake fixture mesh or shader.
function skin(mesh,id,station,up){
  const row=landedSilverProfiles[id]?.rows.find(s=>s[0]===station);
  assert(row,id+' reference station missing: '+station);
  const y=row[4]+up*row[2], z=.5-station;
  const i=mesh.m.findIndex((m,q)=>m===8&&mesh.p[3*q]>0&&
    Math.abs(mesh.p[3*q+1]-y)<1e-6&&Math.abs(mesh.p[3*q+2]-z)<1e-6);
  assert(i>=0,id+' reference m8 surface vertex missing');
  return mean(mesh.c.slice(i*3,i*3+3));
}

const [gFar,gNear]=pair('gizzard-shad');
const g=skin(gFar,'gizzard-shad',.205,flankRow)/skin(gNear,'gizzard-shad',.205,flankRow);
within(g,1.30,1.85,'gizzard low-LOD shoulder must be softer, not erased');

const herring='silver-stripe-round-herring', [sFar,sNear]=pair(herring);
const s=skin(sFar,herring,.393,flankRow)/skin(sNear,herring,.393,flankRow);
within(s,.80,.93,'round herring silver stripe must be weaker, not erased');

const w=pair('whiting').map(mesh=>skin(mesh,'whiting',.269,.125)/skin(mesh,'whiting',.327,.125));
for(const r of w)within(r,.32,.42,'whiting upper pectoral mark versus adjacent skin');
assert(Math.abs(w[0]-w[1])<.02,'whiting upper mark must survive both LODs');
console.log(JSON.stringify({gizzardFarNear:g,silverFarNear:s,whitingMarkToAdjacent:w}));
