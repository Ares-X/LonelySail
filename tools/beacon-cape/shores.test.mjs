import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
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
    assert.equal(lots.length, id === 'home' ? 20 : 3);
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
    assert.equal(seen.size, id === 'home' ? 6 : 3);
  });
}
