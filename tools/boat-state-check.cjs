'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');

test('boat position and cast-off heading are available without a renderer or browser',async()=>{
  const {Boat}=await import('../src/vessels/boat-state.js');
  assert.deepEqual(Boat.fwd(),[0,1]);
  assert.equal(Boat.sailLoads,undefined);
  Boat.u=-1; Boat.v=2; Boat.rudder=.1; Boat.yawRate=.2;
  assert.equal(Boat.backing,true);
  Boat.castOff(90);
  assert.deepEqual([Boat.u,Boat.v,Boat.rudder,Boat.yawRate],[1,0,0,0]);
  assert.equal(Boat.backing,false);
  const [x,z]=Boat.fwd();
  assert.ok(Math.abs(x+1)<1e-12 && Math.abs(z)<1e-12);
});

test('the removable stern covers preserve emissive lantern geometry', async()=>{
  const {buildSloopGeometry}=await import('../src/vessels/sloop-geometry.js');
  const {buildJunkGeometry}=await import('../src/vessels/junk-geometry.js');
  for (const [build,litFaces] of [[buildSloopGeometry,16],[buildJunkGeometry,20]]) {
    const {hull,lanternCover,attach}=build();
    if (build===buildSloopGeometry) {
      const cap=attach['sloop.lanternCover'].mesh;
      assert.equal(cap.m.length/3,168);
      assert.ok(cap.m.every(material=>material!==3));
    } else assert.ok(lanternCover.length>0);
    let previous=0;
    for (const [start,end] of lanternCover || []) {
      assert.ok(start>=previous && end>start && end<=hull.m.length);
      assert.equal(start%3,0);
      assert.equal(end%3,0);
      assert.ok(hull.m.slice(start,end).every(material=>material!==3));
      previous=end;
    }
    assert.equal(hull.m.filter(material=>material===3).length/3,litFaces);
  }
});

test('the Dagon tablet toe blocks the bow locally without touching the adjacent channel',async()=>{
  const {dagonFootContact}=await import('../src/world/dagon-foot.js');
  const {tabletSite}=await import('../src/world/geography.js');
  const {sloopSpecification}=await import('../src/vessels/sloop-geometry.js');
  const hit=(x,z,heading)=>dagonFootContact(tabletSite.x+x,tabletSite.z+z,Math.sin(heading),Math.cos(heading),sloopSpecification);
  const north=hit(27.54,38,-3.268);
  assert.ok(north && north.nz<0 && north.depth>0);
  assert.equal(hit(27.54,42,-3.268),null);
  assert.equal(hit(39.54,35,-3.268),null);
  const east=hit(30,34,-Math.PI/2);
  assert.ok(east && east.nx<0 && east.depth>0);
  assert.equal(hit(42,34,-Math.PI/2),null);
});

test('deck stations stand on the planking that is drawn beneath them', async()=>{
  // Cast down from each foot into the built hull and static part nodes: the highest face below it must be within 2 mm.
  // The sloop's stern station stands in the sunken cockpit, 168 mm under the sheer.
  const {buildSloopGeometry}=await import('../src/vessels/sloop-geometry.js');
  const {buildJunkGeometry}=await import('../src/vessels/junk-geometry.js');
  for (const build of [buildSloopGeometry,buildJunkGeometry]) {
    const built=build(), {attach}=built;
    const geometries=[built.hull,...(built.staticParts || []).map(part=>part.mesh)];
    for (const station of ['bow','mast','stern']) {
      const [x,y,z]=attach[`crew.${station}.feet`].at;
      let top=-Infinity;
      for (const geometry of geometries) {
        const P=geometry.p;
        for (let i=0;i<P.length;i+=9) {
          const [ax,ay,az,bx,by,bz,cx,cy,cz]=P.slice(i,i+9);
          const d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
          if (Math.abs(d)<1e-12) continue;
          const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d, v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d;
          if (u<0 || v<0 || u+v>1) continue;
          const h=u*ay+v*by+(1-u-v)*cy;
          if (h<=y+.1 && h>top) top=h;
        }
      }
      assert.ok(Math.abs(y-top)<.002,`${build.name} ${station}: foot ${y.toFixed(4)} over deck ${top.toFixed(4)}`);
    }
  }
});
