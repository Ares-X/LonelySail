import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { files, readMedia } from './media.mjs';
import { linen } from '../../src/render/scene/port/awning.js';
import { buildCape } from './src/cape.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Texture } from 'three';

test('预览仅使用固定清单中的模型和纹理，所有输入通过 SHA-256 校验', () => {
  for (const name of files) {
    assert.match(name, /^[\w-]+\.(glb|jpg)$/);
    readMedia(name);
  }
});
test('三种开间的 #846 布面保持双层结构和网格密度', () => {
  for (const width of [4.2, 6.02, 7.1]) {
    const geo = linen(width, 1.59);
    assert.equal(geo.index.count / 3, 5240);
    assert.ok(geo.attributes.position.array.every(Number.isFinite));
    assert.ok(Math.abs(geo.boundingBox.max.x - geo.boundingBox.min.x - width) < 1e-5);
  }
});

// CPU tests keep the GLB mesh and transforms. Texture decoding is checked in the browser.
globalThis.ProgressEvent ??= class extends Event {}; // Three FileLoader issues data URI progress events in Node.
const models = {},
  maps = {};
for (const f of files) {
  if (f.endsWith('.jpg')) maps[f.slice(0, -4)] = new Texture();
  if (!f.endsWith('.glb')) continue;
  const d = readMedia(f),
    end = 20 + d.readUInt32LE(12);
  const j = JSON.parse(d.subarray(20, end));
  delete j.images;
  delete j.textures;
  j.materials = j.materials.map((m) => ({ name: m.name }));
  j.buffers[0].uri = 'data:application/octet-stream;base64,' + d.subarray(end + 8).toString('base64');
  models[f.slice(0, -4)] = (await new GLTFLoader().parseAsync(JSON.stringify(j), '')).scene;
}
for (const route of ['kit', 'code', 'mix'])
  test('灯岬组装与系缆 ' + route, () => {
    const { root, K, sectors } = buildCape({ maps, models }, route);
    assert.equal(K.onPack.size, 0);
    assert.equal(K.animated.length, 10);
    assert.ok(root.getObjectByName('塔灯'));
    assert.equal(Object.keys(sectors).length, 7);
    const pos = root.getObjectByName('鸬鹚灯岬/plain').geometry.attributes.position;
    const before = new Float32Array(pos.array);
    sectors.skiff.position.y += 0.04;
    sectors.skiff.updateMatrix();
    const fabric = root.children.find((o) => o.material === K.m.cloth).geometry.attributes.position;
    const fabricBefore = fabric.array.slice();
    K.animated.forEach((fn) => fn(1.2));
    assert.ok(fabric.array.some((v, i) => Math.abs(v - fabricBefore[i]) > 0.07));
    assert.ok(pos.array.some((v, i) => Math.abs(v - before[i]) > 0.035));
    root.traverse((o) => {
      if (o.isMesh) assert.ok(o.geometry.attributes.position.array.every(Number.isFinite), o.name);
    });
  });

test('单独查看上街时保留随风的晾布与固定上边缘', () => {
  const { root, K } = buildCape({ maps, models }, 'mix', 'town');
  const geo = root.children.find((o) => o.material === K.m.cloth).geometry;
  const { position, uv } = geo.attributes;
  const initial = position.array.slice();
  assert.equal(K.animated.length, 5);
  for (const time of [1, 3, 8, 1]) {
    K.animated.forEach((animate) => animate(time));
    for (let i = 0; i < position.count; i++) {
      const d = Math.abs(position.getZ(i) - initial[3 * i + 2]);
      assert.ok(d <= 0.107 * (1 - uv.getY(i)) ** 2 + 1e-6);
    }
  }
});

test('批处理后场景和码头道具可重复生成', () => {
  const make = () => {
    const { root, K } = buildCape({ maps, models }, 'mix', 'inventory');
    assert.ok(root.getObjectByName('鱼市·今日到港'));
    assert.equal(K.animated.length, 0);
    const h = createHash('sha256');
    root.traverse((o) => {
      if (o.isMesh) h.update(o.geometry.attributes.position.array);
    });
    return h.digest('hex');
  };
  assert.equal(make(), make());
});

test('空港开关移除四人及足下遮光，保留系缆和晾布', () => {
  const a = buildCape({ maps, models }, 'mix', 'all', false);
  assert.equal(a.root.getObjectByName('港民'), undefined);
  assert.equal(a.K.anchors.filter((p) => p.name === '足下').length, 0);
  assert.equal(a.K.animated.length, 7);
  const b = buildCape({ maps, models }, 'mix');
  assert.equal(b.root.getObjectByName('港民').children.length, 4);
  assert.equal(b.K.anchors.filter((p) => p.name === '足下').length, 3);
  assert.equal(b.K.lightPoints.length, 11);
  const lighting = (cape) =>
    cape.K.lightPoints.map(({ at, energy }) => [at.name, energy, ...at.matrixWorld.elements]);
  assert.deepEqual(lighting(a), lighting(b));
});

test('三位前景港民上身参与回放，鞋底固定，重复求值无漂移', () => {
  const { K, root } = buildCape({ maps, models });
  const { position, normal } = root.children.find((o) => o.material === K.m.plain).geometry.attributes;
  function render(t) {
    K.animated.forEach((run) => run(t));
    return [position.array.slice(), normal.array.slice()];
  }
  const first = render(0.3),
    next = render(1.4);
  let heads = new Set();
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(first[0][3 * i] - next[0][3 * i]) < 1e-5) continue;
    assert.ok(position.getY(i) > 0.21);
    if (position.getY(i) < 1.29) continue;
    heads.add(position.getX(i) < 0 ? 'porter' : position.getX(i) < 2.5 ? 'buyer' : 'vendor');
  }
  assert.deepEqual(heads, new Set(['porter', 'buyer', 'vendor']));
  assert.deepEqual(render(0.3), first);
});
import { coastalField, shore, elevation, lane, plotDistance, plots } from './src/island.js';
import { drift, layDeck } from '../../src/render/scene/port/boards.js';
import { createKit } from './src/kit.js';

test('坡屋的基础覆盖四角，石阶不穿墙，街道沿坡回转', () => {
  for (const p of plots) {
    for (const u of [-0.5, 0.5])
      for (const v of [-0.5, 0.5]) {
        const x = p.x + p.w * u * p.c - p.l * v * p.s;
        const d = p.d + p.w * u * p.s + p.l * v * p.c;
        assert.ok(shore(x, d) > 0, p.name);
        assert.ok(p.y - elevation(x, d) < 1.7, p.name);
      }
  }
  let y = 0,
    turns = 0;
  for (let i = 0; i <= 530; i++) {
    const d = 4.69 + i * 0.05;
    const a = lane(d);
    assert.ok(a.y >= y && a.y - y < 0.171);
    y = a.y;
    if (i && Math.sign(lane(d - 0.05).x) !== Math.sign(a.x)) turns++;
    for (const p of plots)
      for (const off of [-1, 0, 1]) assert.ok(plotDistance(p, a.x + off * a.width, d) > 0.55, p.name);
  }
  assert.ok(y > 7.5 && turns >= 3);
});
test('浅滩纹理与实际岩岸同向，外缘始终在水下', () => {
  const map = coastalField(64);
  for (const [i, v] of map.image.data.entries()) {
    const x = (((i % 64) + 0.5) * 52) / 64 - 26,
      d = ((Math.floor(i / 64) + 0.5) * 52) / 64 - 4;
    assert.equal(v >= 128, shore(x, d) >= 0);
    if (i < 64 || i % 64 === 0 || i % 64 === 63 || i >= 63 * 64) assert.ok(elevation(x, d) < -0.87);
  }
  map.dispose();
});
test('栈桥逐板起伏，落钉局部坐标和朝上法线在合批后保留', () => {
  const K = createKit({ maps, models });
  const g = K.group(null, 'bridge');
  layDeck(K, g, -0.49, 6.5, 4.67, 13, true);
  assert.equal(g.children.length, 100);
  assert.ok(drift(13) - drift(0) > 1);
  for (const o of g.children) {
    const { position: p, normal: n, board: b } = o.geometry.attributes;
    let min = Infinity,
      max = -Infinity;
    for (let i = 0; i < p.count; i++) {
      if (
        Math.abs(b.getY(i)) > 0.001 ||
        p.getY(i) < -0.05 ||
        b.getX(i) < 0.001 ||
        b.getX(i) >= b.getZ(i) - 0.001
      )
        continue;
      min = Math.min(min, p.getY(i));
      max = Math.max(max, p.getY(i));
      assert.ok(n.getY(i) > 0.85);
    }
    assert.ok(max - min > 0.00001 && max - min < 0.055);
  }
  K.batch(g);
  const { position, board } = g.children[0].geometry.attributes;
  assert.equal(position.count, board.count);
  assert.equal(board.itemSize, 4);
  assert.ok(board.array.every(Number.isFinite));
});
import { Vector3 } from 'three';
import { dressedBox } from '../../src/render/scene/port/timber.js';
test('横板与竖板的长轴、边距和翘曲不受合批与旋转影响', () => {
  for (const [w, h] of [
    [4, 0.17],
    [0.17, 4],
  ]) {
    const geo = dressedBox(w, h, 0.074, 0.34, 0.5, true);
    const { cut, normal, position } = geo.attributes;
    let curved = false;
    for (let i = 0; i < cut.count; i++) {
      if (normal.getZ(i) < 0.96) continue;
      assert.equal(cut.getZ(i), 2);
      assert.ok(Math.abs(cut.getW(i) - 0.085) < 1e-5);
      assert.ok(Math.abs(position.getComponent(i, w > h ? 0 : 1) - cut.getX(i)) < 1e-5);
      if (Math.abs(position.getZ(i) - 0.037) > 0.001) curved = true;
    }
    assert.ok(curved);
    geo.dispose();
  }
  const { root, K } = buildCape({ maps, models });
  for (const [mat, attr] of [
    [K.m.oak, 'cut'],
    [K.m.pane, 'opening'],
  ]) {
    const attributes = root.children.find((o) => o.material === mat).geometry.attributes;
    assert.equal(attributes.position.count, attributes[attr].count);
    assert.ok(attributes[attr].array.every(Number.isFinite));
  }
});
test('搬鱼工承重动作中手腕与木箱跨材质保持刚性，箱体随肩膀起伏', () => {
  const { root, K } = buildCape({ maps, models });
  const pos = (mat) => root.children.find((o) => o.material === mat).geometry.attributes.position;
  const wood = pos(K.m.oak),
    hand = pos(K.m.plain);
  const wrist = new Vector3(-0.99, 0.89, 3.58);
  function near(geometry, target) {
    let best = Infinity,
      id = -1;
    const v = new Vector3();
    for (let i = 0; i < geometry.count; i++) {
      const d = v.fromBufferAttribute(geometry, i).distanceTo(target);
      if (d < best) {
        id = i;
        best = d;
      }
    }
    assert.ok(best < 0.27);
    return () => new Vector3().fromBufferAttribute(geometry, id);
  }
  const palm = near(hand, wrist);
  const corner = near(wood, new Vector3(-1.2, 1.09, 3.85));
  const original = corner(),
    d = palm().distanceTo(original);
  let displacement = 0;
  for (const t of [0.25, 0.83, 1.67, 3.4, 5.2]) {
    K.animated.forEach((run) => run(t));
    assert.ok(Math.abs(palm().distanceTo(corner()) - d) < 1e-5);
    displacement = Math.max(displacement, corner().distanceTo(original));
  }
  assert.ok(displacement > 0.006 && displacement < 0.08);
});
