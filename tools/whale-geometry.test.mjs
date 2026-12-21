import assert from 'node:assert/strict';
import test from 'node:test';
import { MeshGeometry } from '../src/vessels/mesh-geometry.js';
import { addWhale } from '../src/wildlife/whale-geometry.js';
import { cross3, norm3 } from '../src/core/math.js';

const mesh=new MeshGeometry();
addWhale(mesh);

test('one whale skin keeps the reach of both fins and the tail in the fluke shader',()=>{
  assert.equal(mesh.count,1976*3);
  assert.ok(mesh.m.every(id=>id===6));
  for(const stream of [mesh.p,mesh.n,mesh.c]){
    assert.equal(stream.length,3*mesh.count);
    assert.ok(stream.every(Number.isFinite));
  }
  const x=mesh.p.filter((_,i)=>i%3===0), z=mesh.p.filter((_,i)=>i%3===2);
  assert.deepEqual([Math.min(...x),Math.max(...x)],[-5.28,5.28]);
  assert.deepEqual([Math.min(...z),Math.max(...z)],[-9.30,7.4]);
});

test('the hooked dorsal has hard faces with no rounding before normalisation',()=>{
  const delta=(a,b)=>a.map((v,k)=>v-b[k]);
  // Each face meets one of the two heel points, even below the crest.
  const heel=([x,y,z])=>Math.abs(x)===.26 && y===1.1 && z===-2.94;
  const faces=[0,0];
  for(let i=0;i<mesh.p.length;i+=9){
    const a=mesh.p.slice(i,i+3), b=mesh.p.slice(i+3,i+6), c=mesh.p.slice(i+6,i+9);
    const root=[a,b,c].find(heel);
    if(!root) continue;
    const expected=norm3(cross3(delta(b,a),delta(c,a))).map(Math.fround);
    for(let j=i;j<i+9;j+=3) assert.deepEqual(mesh.n.slice(j,j+3).map(Math.fround),expected);
    faces[root[0]<0 ? 0 : 1]++;
  }
  assert.deepEqual(faces,[4,4]);
});
