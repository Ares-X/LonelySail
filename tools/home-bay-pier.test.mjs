import assert from 'node:assert/strict';
import test from 'node:test';
import { MeshGeometry } from '../src/vessels/mesh-geometry.js';
import { addHomeBayPier } from '../src/world/home-bay-pier.js';

test('归帆湾栈桥：桩脚入土，桩头不穿桥面，岸端落到沙上',()=>{
  const mesh=new MeshGeometry(), bedAt=x=>x>10 ? .06+.043*(x-10) : -.4+.13*x;
  addHomeBayPier(mesh,bedAt);
  const points=[];
  for(let i=0;i<mesh.p.length;i+=3)points.push(mesh.p.slice(i,i+3));
  // Only the two mooring posts at the head stand above the boards.
  for(const [x,y] of points.filter(p=>p[1]>.911))assert.ok(x<-24.7,`桥面上方有构件：${x}, ${y}`);
  for(let x=-22;x<=24;x+=4.6)for(const z of [-1.29,1.29]){
    const foot=Math.min(...points.filter(p=>Math.hypot(p[0]-x,p[2]-z)<.17).map(p=>p[1]));
    assert.ok(foot<=bedAt(x)-.2,`桩脚悬空：${x}, ${z}`);
  }
  const landing=points.filter(p=>p[0]>26.4).map(p=>p[1]);
  assert.ok(landing.length && Math.min(...landing)<bedAt(26.4));
});
