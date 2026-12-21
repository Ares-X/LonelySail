import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createParts, seeded } from '../../src/render/scene/port/kit.js';
import { stairStreet } from '../../src/render/scene/port/upper-street.js';
import { first, run, treads } from '../../src/world/port-steps.js';
import { portLightPool } from '../../src/render/scene/port/light-pool.js';
import { buildTown } from '../../src/render/scene/shore-town.js';
import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { placePoint } from '../../src/world/layout.js';
import { HARBOURS, chartedLandmarks } from '../../src/world/geography.js';
import { shores, ground, pathLength } from './src/shores.js';

test('灯岬塔址跟随海图，塔下石阶从栈桥连接到小屋', () => {
  const {
    origin,
    tower: [x, , z],
    walks: [pier, stairs],
  } = shores.cape;
  assert.deepEqual({ x: x + origin.x - 12, z: z + origin.z + 9 }, placePoint('charted-lighthouse'));
  assert.deepEqual(pier.points.at(-1), stairs.points[0]);
  assert.ok(Math.abs(pathLength(stairs) - 100) < 5);
  assert.ok(Math.abs(stairs.points.at(-1)[1] - stairs.points[0][1] - 17.62) < 0.05);
  assert.ok(stairs.points.some((p, i) => i > 0 && p[1] === stairs.points[i - 1][1]));
});

test('起航港两巷由岸墙上到墓园，南岸范围避开三针礁和风剪松岛', () => {
  const {
    origin,
    walks: [bridge, quay, east, west],
  } = shores.home;
  assert.equal(bridge.points.at(-1)[2], quay.points[0][2]);
  assert.notEqual(east.points[0][0], west.points[0][0]);
  for (const { points } of [east, west]) {
    assert.equal(points[0][2], quay.points[0][2]);
    assert.deepEqual(points.at(-1), [-69, 26, -175]);
  }
  for (const id of ['charted-needles', 'charted-pines']) {
    const { x, z, R } = chartedLandmarks.find((a) => a.id === id);
    const dx = Math.max(0, Math.abs(x - origin.x) - 220);
    const dz = Math.max(0, Math.abs(z - origin.z + 173) - 133);
    assert.ok(Math.hypot(dx, dz) > R, id);
  }
});

for (const [id, { origin, sites, lots, walks }] of Object.entries(shores)) {
  test(id + ' 规划岸地不占泊位，房基和路段端点贴地', () => {
    const port = HARBOURS.find((p) => p.id === id);
    assert.deepEqual(origin, { x: port.x, z: port.z });
    for (let x = -port.radius; x <= port.radius; x++)
      for (let z = -port.radius; z <= port.radius; z++)
        if (Math.hypot(x, z) <= port.radius) assert.ok(ground(id, x, z) <= -3);
    assert.equal(lots.length, id === 'home' ? 26 : 3);
    for (const {
      name,
      at: [x, y, z],
      width,
      depth,
      yaw,
    } of lots) {
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      for (const u of [-width / 2, width / 2])
        for (const v of [0, -depth])
          assert.ok(Math.abs(ground(id, x + u * c + v * s, z - u * s + v * c) - y) <= 0.05, name);
    }
    for (const { points, name } of walks.slice(1))
      for (const [x, y, z] of points) assert.ok(Math.abs(ground(id, x, z) - y) <= 0.05, name);
  });
  test(id + ' 上岸点从栈桥可往返，查看点位于 640×360 画幅内', () => {
    const seen = new Set(['pier']);
    for (const key of seen) {
      const { exits, eye, target, fov, inspect } = sites[key];
      for (const next of exits) {
        assert.ok(sites[next].exits.includes(key), next);
        seen.add(next);
      }
      if (key === 'lanternRoom') {
        // The lantern gallery is inside the tower, above the island survey.
        const [x,y,z] = shores.cape.tower;
        assert.ok(Math.hypot(eye[0]-x,eye[2]-z) < 1.5);
        assert.ok(eye[1] > y+18 && eye[1] < y+21);
        assert.deepEqual(exits, ['tower']);
        assert.deepEqual(inspect, []);
        continue;
      }
      if (key !== 'pier') assert.ok(Math.abs(eye[1] - 1.6 - ground(id, eye[0], eye[2])) < 0.05, key);
      const camera = new PerspectiveCamera(fov, 640 / 360, 0.12, 1200);
      camera.position.fromArray(eye);
      camera.lookAt(...target);
      camera.updateMatrixWorld();
      assert.ok(inspect.length >= 2 && inspect.length <= 3);
      for (const [name, ...at] of inspect) {
        const v = new Vector3(...at).project(camera);
        assert.ok(
          v.toArray().every((n) => Math.abs(n) < 1),
          name,
        );
      }
    }
    assert.equal(seen.size, Object.keys(sites).length);
    assert.equal(seen.size, id === 'home' ? 6 : 4);
  });
}

test('缆桩木纹沿柱身，踏面外缘磨低后仍与路线上每级高度吻合', () => {
  const kit = createParts({}, seeded(71)), street = kit.group(null, 'street');
  const pile = kit.cyl(street, 'oak', 0x795638, 0, 0, 0, .13, .16, 3.7, 10);
  const {uv} = pile.geometry.attributes;
  assert.ok(Math.abs(uv.getX(0)-uv.getX(11)-1) < 1e-6);
  assert.equal(uv.getY(0), uv.getY(11));
  kit.lightPoints = [];
  stairStreet(kit, street);
  const seen = new Set();
  for (const stone of street.children) {
    if (!stone.userData.slab || stone.geometry.parameters.width !== 1) continue;
    const i = Math.floor((-stone.position.z-first)/run);
    const points = stone.geometry.attributes.position;
    let top = -Infinity, lip = -Infinity;
    for (let v = 0; v < points.count; v++) {
      const h = points.getY(v)+stone.position.y;
      if (points.getZ(v)>0) lip = Math.max(lip,h);
      else top = Math.max(top,h);
    }
    assert.ok(Math.abs(top-treads[i]) < .015 && lip < top && lip > top-.02);
    seen.add(i);
  }
  assert.equal(seen.size,treads.length);
});

function detailed(plan) {
  const build=buildTown(plan,{},true);
  let item;
  do item=build.next(); while(!item.done);
  return item.value;
}

test('两条弯巷保留上街晾布的固定边、自由边和四盏杆灯',()=>{
  const group=detailed(shores.home);
  const {lights,caster,localFirst}=group.userData.look;
  assert.equal(lights.length,12*4);
  assert.equal(caster,group.children[0].geometry);
  assert.ok(localFirst>0 && localFirst%3===0 && localFirst<caster.index.count);
  const {surface,position}=caster.attributes;
  const sheets=[new Set(),new Set()];
  for(let i=0;i<surface.count;i++)if(surface.getZ(i)===7)
    sheets[+(position.getX(i)>0)].add(surface.getY(i));
  for(const cloth of sheets)assert.ok(cloth.has(0) && cloth.has(1));
  const pin=shores.home.sites.lane.inspect.find(([name])=>name==='路灯');
  assert.ok(new Vector3(...pin.slice(1)).distanceTo(new Vector3().fromArray(lights,32))<.01);
});

test('turning away fades a lamp out before its slot moves, without moving the shadow caster',()=>{
  const bracket=[1,3,4,5], eye=[0,2,0];
  const row=z=>Array.from({length:11},(_,i)=>[i-5,3,z,4]);
  const pool=portLightPool(bracket,[...row(-10),...row(10)]);
  const view=(z,time)=>pool(eye,[0,0,z],time).slice();
  const first=view(-1,0);
  assert.equal(first.length,48);
  assert.deepEqual(view(1,0),first);
  const fading=view(1,.12);
  assert.deepEqual(view(1,.12),fading,'the mirror does not advance the fade');
  const dark=view(1,.24), rising=view(1,.36), settled=view(1,.48);
  for(const frame of [fading,dark,rising,settled])assert.deepEqual(frame.slice(0,4),bracket);
  for(let i=4;i<48;i+=4){
    assert.deepEqual(fading.slice(i+2,i+4),[-10,2]);
    assert.equal(dark[i+3],0);
    assert.deepEqual(rising.slice(i+2,i+4),[10,2]);
    assert.deepEqual(settled.slice(i+2,i+4),[10,4]);
  }
  assert.deepEqual(view(-1,0),first,'a new visit starts fully lit');
});

test('两港近景合批保留 V6 板长、横坐标与木纹种子',()=>{
  for(const plan of Object.values(shores)) {
    const group=detailed(plan);
    const {surface,woodUV,normal}=group.children[0].geometry.attributes;
    assert.equal(woodUV.count,surface.count);
    const seeds=new Set(), sides=new Set();
    for(let i=0;i<surface.count;i++) {
      if(surface.getZ(i)>=0)continue;
      assert.ok(surface.getX(i)>=0 && surface.getX(i)<=-surface.getZ(i)+.00001);
      // The original metre-scale UVs survive the 90 degree turn at the cape.
      if(normal.getY(i)>.9) {
        assert.ok(Math.abs(woodUV.getX(i)-surface.getW(i)-surface.getX(i)/3.7)<1e-5);
        const row=(woodUV.getY(i)-surface.getY(i)*.032)*13;
        assert.ok(row>.99 && row<13 && Math.abs(row-Math.round(row))<1e-5);
      }
      seeds.add(surface.getW(i));
      sides.add(surface.getY(i));
    }
    assert.ok(seeds.size>50,plan.title);
    assert.ok(sides.has(1) && sides.has(-1) && sides.has(0));
    if(plan.tower){
      assert.equal(group.userData.look.crew,undefined);
      assert.equal(group.userData.look.dory,undefined);
    }
  }
});

test('檐滴和炊烟跟随铺面变换，灯芯高度和绳股坐标保留在合批中',()=>{
  const plan=shores.home;
  const group=detailed(plan);
  const {gutters,flues,lights}=group.userData.look;
  assert.equal(gutters.length,8*6);
  assert.ok(flues.length>0 && flues.length<=32*3);
  const inn=plan.lots.find(lot=>lot.kind==='shop');
  const shift=new Vector3(.71,.35,-.87);
  const moved={...inn,at:inn.at.map((n,i)=>n+shift.getComponent(i))};
  const next=detailed({...plan,lots:plan.lots.map(lot=>lot===inn?moved:lot)}).userData.look;
  // Two gables and the awning move together, but the other shop and fly stay put.
  for(let i=0;i<gutters.length;i++) {
    const delta=i<18?shift.getComponent(i%3):0;
    assert.ok(Math.abs(next.gutters[i]-gutters[i]-delta)<1e-5);
  }
  const displaced=flues.filter((v,i)=>Math.abs(next.flues[i]-v)>1e-5);
  assert.equal(displaced.length,3);
  const {surface,position}=group.children[1].geometry.attributes;
  const lamp=new Vector3().fromArray(lights);
  const wick=new Set();
  for(let i=0;i<surface.count;i++){
    if(surface.getZ(i)===4 && new Vector3().fromBufferAttribute(position,i).distanceTo(lamp)<.25)
      wick.add(surface.getY(i));
  }
  assert.ok(wick.has(0) && wick.has(1));
  const solid=group.children[0].geometry.attributes.surface;
  let turns=0;
  for(let i=0;i<solid.count;i++)if(solid.getZ(i)===5)turns=Math.max(turns,solid.getW(i));
  assert.ok(turns>1);
});

test('小艇随浪刚体升沉，缆绳岸端固定',()=>{
  const {dory,caster}=detailed(shores.home).userData.look;
  const {surface,position}=caster.attributes;
  const ties=shores.home.dory.ties.map(t=>new Vector3(...t));
  const fixed=new Set();
  let keel=Infinity,gunwale=-Infinity;
  for(let i=0;i<surface.count;i++) {
    if(surface.getZ(i)!==9)continue;
    const weight=surface.getY(i);
    const p=new Vector3().fromBufferAttribute(position,i);
    if(weight===0)fixed.add(ties.findIndex(t=>t.distanceTo(p)<.03));
    if(weight===1) {
      keel=Math.min(keel,p.y);
      gunwale=Math.max(gunwale,p.y);
    }
  }
  assert.deepEqual(fixed,new Set([0,1]));
  assert.ok(keel<0 && gunwale>.6);
  dory.update(.37);
  assert.ok(Math.abs(dory.pose.determinant()-1)<1e-6);
  const {x,z}=shores.home.dory;
  const centre=new Vector3(x,.54,z).applyMatrix4(dory.pose);
  assert.ok(centre.y>.54);
  const {eye,target,fov}=shores.home.sites.pier;
  const camera=new PerspectiveCamera(fov,16/9,.12,1200);
  camera.position.fromArray(eye);
  camera.lookAt(...target);
  camera.updateMatrixWorld();
  const view=centre.project(camera);
  assert.ok(view.x>0 && view.x<1 && view.y> -1 && view.y<0);
});

test('港民在同一批次保留静止的双脚和三组独立的上身、头部动作',()=>{
  const group=detailed(shores.home);
  const {crew}=group.userData.look;
  const {position,surface,woodUV}=group.children[0].geometry.attributes;
  const crateGrain=new Set();
  const joints=new Set(), boots=new Set(), vertex=new Vector3();
  const feet=Array.from({length:4},(_,j)=>new Vector3().fromArray(crew.feet,j*4));
  for(let i=0;i<position.count;i++) {
    if(surface.getZ(i)!==6)continue;
    const joint=surface.getW(i);
    if(surface.getX(i)===1 && joint>0)crateGrain.add(woodUV.getX(i));
    joints.add(joint);
    vertex.fromBufferAttribute(position,i);
    for(let j=0;j<4;j++) {
      const foot=feet[j];
      if(vertex.y<foot.y+.16 && foot.distanceTo(vertex)<.45) {
        assert.equal(joint,0);
        boots.add(j);
      }
    }
  }
  assert.ok(crateGrain.size>1,'搬鱼工手里的木箱保留木纹');
  assert.equal(boots.size,4);
  assert.deepEqual([...joints].sort(),[0,1,2,3,4,5,6]);
  crew.update(.37);
  const rest=crew.poses.slice();
  crew.update(2.41);
  for(let i=0;i<6;i++) {
    const pose=new Matrix4().fromArray(crew.poses,16*i);
    assert.ok(Math.abs(pose.determinant()-1)<.00001);
    assert.notDeepEqual(crew.poses.slice(i*16,i*16+16),rest.slice(i*16,i*16+16));
  }
  crew.update(.37);
  assert.deepEqual(crew.poses,rest);
});
