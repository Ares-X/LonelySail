'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');

test('sloop exposes 8 independent addressable parts with stable mount IDs, bounds, orientation, and material channels', async () => {
  const {buildSloopGeometry, sloopSpecification} = await import('../src/vessels/sloop-geometry.js');
  const {SLOOP_PART_IDS, buildPartPlaceholderGeometry, measurePartGeometry} = await import('../src/vessels/part-contract.js');

  const {vesselMaterial} = await import('../src/vessels/materials.js');
  const built = buildSloopGeometry(sloopSpecification);
  assert.ok(built.partContract, 'sloop must publish partContract');
  assert.deepEqual(Object.keys(built.partContract), [...SLOOP_PART_IDS]);
  assert.deepEqual(SLOOP_PART_IDS, ['hull', 'deck', 'cabin', 'carvingWear', 'rudderTiller', 'mastSpars', 'hatch', 'lanternCover']);
  assert.deepEqual(Object.values(built.partContract).map(p => p.label),
    ['船壳', '甲板', '船舱', '雕刻与磨损', '舵与舵柄', '桅杆与帆桁', '舱口', '灯罩']);

  const mountIds = new Set();
  const channels = new Set();
  for (const id of SLOOP_PART_IDS) {
    const spec = built.partContract[id];
    assert.equal(spec.id, id);
    assert.equal(spec.shipId, 'sloop');
    assert.equal(spec.mountId, `sloop.${id}`);
    const mount = built.attach[spec.mountId];
    assert.deepEqual(mount.at, spec.pivot);
    assert.ok([...built.staticParts, ...built.helmParts].includes(mount));
    assert.equal(spec.triangles, (mount.mesh.p.length + (mount.mesh.spars?.p.length || 0)) / 9);
    assert.ok(!mountIds.has(spec.mountId), `duplicate mountId ${spec.mountId}`);
    mountIds.add(spec.mountId);
    assert.ok(!channels.has(spec.materialChannel), `duplicate materialChannel ${spec.materialChannel}`);
    channels.add(spec.materialChannel);
    assert.deepEqual(spec.orientation.forward, [0, 0, 1]);
    assert.deepEqual(spec.orientation.up, [0, 1, 0]);
    assert.ok(spec.triangles > 0, `${id} must contain triangles`);
    assert.match(spec.hash, /^[0-9a-f]{8}$/);
    assert.equal(spec.size.length, 3);
    assert.ok(spec.size.some(v => v > 0.05), `${id} must have non-degenerate dimensions`);
  }

  // Replacing one part with a placeholder produces a different hash and valid geometry without touching the other 7.
  const baseHashes = Object.fromEntries(SLOOP_PART_IDS.map(id => [id, built.partContract[id].hash]));
  for (const id of SLOOP_PART_IDS) {
    const placeholder = buildPartPlaceholderGeometry(built.partContract[id]);
    const metrics = measurePartGeometry(placeholder);
    assert.ok(metrics.triangles > 0, `placeholder for ${id} must have triangles`);
    assert.notEqual(metrics.hash, baseHashes[id], `placeholder hash for ${id} should differ from original`);
    for (const other of SLOOP_PART_IDS) {
      if (other !== id) assert.equal(built.partContract[other].hash, baseHashes[other]);
    }
  }

  // Sail plan & rudder pivot remain driven by the procedural sailing contract.
  assert.equal(built.sails.length, 1);
  assert.ok(built.sails[0].plan.area > 1, 'sloop sail plan area must remain intact');
  assert.equal(built.helmParts.length, 1);
  assert.equal(built.helmParts[0].axis, 'rudder');
  assert.equal(built.helmParts[0].gain, -1);

  assert.equal(built.helmParts[0], built.attach['sloop.rudderTiller']);
  const {mesh, hand} = built.helmParts[0];
  assert.ok(hand.m.length > 0 && hand.m.every(m => m === vesselMaterial.skin));
  assert.ok(!mesh.m.includes(vesselMaterial.skin));
  const mast = built.attach['sloop.mastSpars'];
  assert.equal(built.sails[0].mast, mast);
  assert.equal(built.sails[0].z, mast.at[2]);
  assert.ok(mast.mesh.spars.p.length > 0);
  assert.ok(mast.mesh.spars.m.every(material => material !== 1));
  assert.ok(built.staticParts.includes(built.attach['fishing.tackle']));
  assert.ok(built.attach['fishing.tackle'].mesh.p.length > 0);
  assert.equal(built.attach['sloop.tackle'], undefined);
  assert.equal(built.attach['sloop.sail'], undefined);
});

test('the sloop helmsman can reach both locks without the grip crossing his body', async () => {
  const {buildSloopGeometry} = await import('../src/vessels/sloop-geometry.js');
  const {M4} = await import('../src/core/math.js');
  const {crewPose,helmParts:[helm]} = buildSloopGeometry();
  const {shoulder,wrist,upper,lower} = helm.sleeve;
  assert.deepEqual(crewPose(0), M4.ident());
  for (let i=-6;i<=6;i++) {
    const rudder=i/10, pose=crewPose(rudder);
    const hand=M4.xform(M4.trs(helm.pivot,rudder*helm.gain,0,0),wrist);
    const arm=M4.xform(pose,shoulder), delta=hand.map((x,j)=>x-arm[j]);
    const reach=Math.hypot(...delta);
    assert.ok(reach < upper+lower && reach > Math.abs(upper-lower), 'elbow can bend at '+rudder);
    // Measure outwards from the steering shoulder in the leaning torso frame.
    assert.ok(delta[0]*pose[0]+delta[1]*pose[1]>0, 'wrist stays outside the coat at '+rudder);
  }
});

test('other fleet hulls are unaffected by the sloop staticParts split', async () => {
  const {buildJunkGeometry} = await import('../src/vessels/junk-geometry.js');
  const junk = buildJunkGeometry();
  assert.equal(junk.staticParts, undefined);
  assert.ok(junk.hull.p.length > 0);
});

test('batched sloop ranges preserve all vertex attributes and the moving hand and spars', async () => {
  const {buildSloopGeometry, batchSloopGeometry} = await import('../src/vessels/sloop-geometry.js');
  const raw = buildSloopGeometry();
  const packed = batchSloopGeometry(buildSloopGeometry());
  const check = (mesh, range, original) => {
    assert.equal(range.count, original.count);
    for (const key of ['p','n','c','m']) {
      const step = key === 'm' ? 1 : 3;
      assert.deepEqual(mesh[key].slice(range.first * step, (range.first + range.count) * step), original[key]);
    }
  };
  let first = raw.hull.count;
  for (const [i, part] of packed.staticParts.entries()) {
    assert.equal(part.range.first, first);
    check(packed.hull, part.range, raw.staticParts[i].mesh);
    first += part.range.count;
  }
  assert.equal(first, packed.hull.count);
  const helm = packed.helmParts[0], sail = packed.sails[0];
  check(helm.mesh, helm.range, raw.helmParts[0].mesh);
  check(helm.mesh, helm.hand, raw.helmParts[0].hand);
  check(sail.mesh, sail.mast.range.spars, raw.sails[0].mast.mesh.spars);
  const cap = packed.attach['sloop.lanternCover'].range;
  assert.deepEqual(packed.lanternCover, [[cap.first, cap.first + cap.count]]);
});

test('moulded sloop parts have solid faces and open cabin lights', async () => {
  const {Ray,Vector3}=await import('three');
  const {buildSloopGeometry,sloopSpecification}=await import('../src/vessels/sloop-geometry.js');
  const {attach,partContract}=buildSloopGeometry();
  const shell=attach['sloop.hull'].mesh,deck=attach['sloop.deck'].mesh;
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3(),normal=new Vector3();
  const load=(mesh,i)=>{
    a.fromArray(mesh.p,i); b.fromArray(mesh.p,i+3); c.fromArray(mesh.p,i+6);
  };
  const parts=Object.values(partContract).map(part=>attach[part.mountId].mesh);
  parts.push(attach['sloop.mastSpars'].mesh.spars);
  for(const mesh of parts)for(let i=0;i<mesh.p.length;i+=9){
    load(mesh,i);
    const face=b.sub(a).cross(c.sub(a));
    assert.ok(face.lengthSq()>0,'collapsed timber or fitting');
    for(let j=0;j<9;j+=3){
      normal.fromArray(mesh.n,i+j);
      if(mesh===attach['sloop.mastSpars'].mesh && mesh.m[i/3]===14){
        // The pennant stores the cloth coordinates here for wind deformation.
        const {x:t,y:length,z:hem}=normal;
        assert.ok(t>=0 && t<=1 && length>0 && hem>=0 && hem<=1);
      }else assert.ok(face.dot(normal)>0,'zero or inverted corner normal');
    }
  }

  // Backface-cull real triangles. A ray through the bilge must hit the
  // near transom, not escape through a gap or hit the far side of the hull.
  function cast(mesh,origin,direction){
    const ray=new Ray(new Vector3(...origin),new Vector3(...direction));
    let distance=Infinity;
    for(let i=0;i<mesh.p.length;i+=9){
      load(mesh,i);
      if(ray.intersectTriangle(a,b,c,true,hit)) distance=Math.min(distance,ray.origin.distanceTo(hit));
    }
    return distance;
  }
  for(const side of [-1,1]){
    const cabin=attach['sloop.cabin'].mesh;
    assert.ok(cast(cabin,[side*2,.72,0],[-side,0,0])<2);
    for(const z of [0,.46,.93]){
      assert.equal(cast(cabin,[side*2,.93,z],[-side,0,0]),Infinity);
    }
    assert.ok(cast(shell,[side*2,.29,0],[-side,0,0])<2);
    const aft=-sloopSpecification.length/2;
    assert.ok(cast(shell,[side*.265,-.025,aft-1],[0,0,1])<1.01);
  }
  assert.ok(cast(deck,[.04,2,-1.5],[0,-1,0])<2);
});
