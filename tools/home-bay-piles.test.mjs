import assert from 'node:assert/strict';
import test from 'node:test';
import { MeshGeometry } from '../src/vessels/mesh-geometry.js';
import { addHomeBayPile } from '../src/world/home-bay-piles.js';

function triangles(mesh) {
  const vertex=i=>[...mesh.p.slice(3*i,3*i+3),...mesh.n.slice(3*i,3*i+3),
    ...mesh.c.slice(3*i,3*i+3),mesh.m[i]].map(Math.fround).join(',');
  const result=[];
  for(let i=0;i<mesh.m.length;i+=3){
    const a=vertex(i),b=vertex(i+1),c=vertex(i+2);
    // Ignore triangle order and first corner, but not winding or vertex attributes.
    result.push([a+';'+b+';'+c,b+';'+c+';'+a,c+';'+a+';'+b].sort()[0]);
  }
  return result.sort();
}

for(const bed of [-7.703,-.13,1])test('归帆湾桥桩保留原排布、绕序和材质，海床 '+bed+'m',()=>{
  const old=new MeshGeometry(), next=new MeshGeometry();
  for(let x=-22;x<=24;x+=4.6)for(const z of [-1.29,1.29]){
    old.cyl([x,Math.min(.76,bed-.24),z],[x,1.15,z],.16,.14,7,[.27,.243,.192],15);
    addHomeBayPile(next,x,z,bed);
  }
  assert.equal(next.m.length/3,308);
  const expected=triangles(old);
  assert.deepEqual(triangles(next),expected);
  next.p[0]+=.025;
  assert.notDeepEqual(triangles(next),expected);
});
