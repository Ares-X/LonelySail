import { drift, layDeck } from '../../../src/render/scene/port/boards.js';
import { tarpaulin } from '../../../src/render/scene/port/nets.js';
import { farWharf } from './quayside.js';
import { harbourCrew } from '../../../src/render/scene/port/crew.js';
import { fishBox, glassFloat, gull } from '../../../src/render/scene/port/harvest.js';
import { island, stairStreet } from './island.js';
import { washingLine, dory, hangingNet, canvasLoad, street } from './dressing.js';
import { createKit, pi, V } from './kit.js';
import { house } from '../../../src/render/scene/port/houses.js';
import { bollard, cargo, winch, timber, dark, hemp, iron, lantern } from '../../../src/render/scene/port/fittings.js';

function lighthouse(K, root) {
  const { group, cyl, hoop, box, anchor } = K;
  const g = group(root, '灯塔', -0.79, 7.63, -32.51);
  cyl(g, 'rock', 0x827e6c, 0, -0.64, 0, 2.43, 3.34, 1.44, 11);
  cyl(g, 'rock', 0xc7bda9, 0, 3.71, 0, 1.23, 1.71, 7.6, 24);
  for (let i = 0; i < 5; i++) {
    const u = group(g, '塔窗', 0, 0, 0, i * 1.48);
    box(u, 'iron', iron, 0, 1.24 + i * 1.23, 1.636 - i * 0.079, 0.308, 0.71, 0.092, [-0.062, 0, 0]);
  }
  for (let j of [0, 0.18, 0.38]) cyl(g, 'rock', 0x99958a, 0, 7.4 + j, 0, 1.44 + j, 1.4 + j, 0.19, 24);
  for (let j of [7.92, 8.33, 8.69]) hoop(g, 'iron', iron, 0, j, 0, 1.699, 0.039);
  for (let i = 0; i < 16; i++) {
    const a = (2 * pi * i) / 16;
    cyl(g, 'iron', iron, Math.sin(a) * 1.7, 8.27, Math.cos(a) * 1.7, 0.025, 0.025, 0.83, 6);
    if (i % 2 === 0)
      cyl(g, 'iron', iron, Math.sin(a) * 0.988, 8.96, Math.cos(a) * 0.988, 0.065, 0.065, 1.45, 7);
  }
  cyl(g, 'iron', dark, 0, 8.14, 0, 1.103, 1.19, 0.67, 20);
  const lens = cyl(g, 'fire', 0xffdea3, 0, 9, 0, 0.92, 0.92, 1.22, 16);
  lens.name = '灯塔透镜';
  cyl(g, 'iron', iron, 0, 9.662, 0, 1.31, 1.32, 0.164, 20);
  cyl(g, 'iron', 0x564941, 0, 10.13, 0, 0.132, 1.32, 0.84, 20);
  cyl(g, 'iron', iron, 0, 10.81, 0, 0.035, 0.066, 0.85);
  anchor(g, '塔灯', 0, 9, 0);
  return g;
}
function hill(K, root) {
  const g = K.group(root, '石阶与上街');
  street(K, g);
  island(K, g);
  stairStreet(K, g);
  washingLine(K, g);
  farWharf(K, g);
  return g;
}
function pier(K, g, route) {
  const { box, beam, rand, model, rope, group } = K;
  const deck = group(g, '栈桥');
  const bay = (...args) => layDeck(K, deck, ...args);
  bay(-0.49, 6.5, 4.67, 13, true);
  bay(0.435, -2.36, 17.13, 4.72);
  bay(5.23, 1.54, 6.79, 3.08);
  for (const x of [3.06, 5.17, 8.12]) box(deck, 'oak', dark, x, -0.32, 1.5, 0.234, 0.367, 3.1);
  const stations = [0, 2.78, 5.42, 8.09, 10.583, 13];
  for (const x of [-2.64, -1.585, -0.49, 0.605, 1.64]) {
    for (let j = 1; j < stations.length; j++) {
      const a = stations[j - 1],
        b = stations[j];
      beam(deck, dark, [x + drift(a), -0.324, a], [x + drift(b), -0.324, b], 0.218, 0.386);
    }
    box(deck, 'oak', dark, x, -0.32, -2.36, 0.23, 0.37, 4.72);
  }
  for (const z of [-0.23, -2.39, -4.46]) box(deck, 'oak', dark, -0.91, -0.443, z, 19.73, 0.326, 0.255);
  for (let x of [-2.726, 1.73]) {
    let z0 = null;
    for (let z of [0.18, 2.78, 5.42, 8.09, 10.583, 12.83]) {
      const top = rand(0.874, 1.16);
      bollard(K, deck, x + drift(z), z, top);

      if (z0 !== null && !(x > 0 && z < 3))
        rope(
          deck,
          hemp,
          [
            [x + drift(z0), 0.777, z0],
            [x + (drift(z0) + drift(z)) * 0.5, z === 8.09 ? 0.702 : 0.594, (z + z0) / 2],
            [x + drift(z), top - 0.206, z],
          ],
          0.037,
          10,
        );
      z0 = z;
    }
  }
  // Lateral bracing and a tidal ladder next to the rowboat.
  for (const x of [-2.726, 1.73]) {
    for (const [a, b] of [
      [0.18, 2.78],
      [2.78, 5.42],
      [5.42, 8.09],
      [8.09, 10.583],
      [10.583, 12.83],
    ]) {
      beam(deck, timber, [x + drift(a), -1.47, a], [x + drift(b), -0.25, b], 0.141, 0.117);
    }
  }
  for (const x of [4.62, 5.16]) box(deck, 'oak', timber, x, -0.69, 3.152, 0.074, 1.54, 0.083);
  for (let i = 0; i < 5; i++)
    box(deck, 'oak', timber, 4.89, -0.18 - 0.276 * i, 3.151, 0.511, 0.063, 0.082);
  for (let x of [2.12, 3.99, 6.57, 8.415]) bollard(K, deck, x, 3.02, 0.723);
  bollard(K, deck, 4.66, 2.43, 1.015);
  gull(K, deck, 4.66, 1.015, 2.43);
  for (let x of [-7.89, -6.52, -5.09, -3.56]) bollard(K, deck, x, -0.12, 0.651, false);
  // The single comparison span is aligned by its deck plane.
  if (route === 'kit') model(deck, 'dock_span_a', -3.74, -0.2, 1.24, 1, pi / 2, false);
  else bay(-3.74, 1.25, 1.81, 2.5);
  // Sill and supports for the salt shed.
  bay(-9.54, -2.34, 2.82, 4.68);
  for (const z of [-0.19, -2, -4.3]) box(deck, 'oak', dark, -10.57, -1, z, 0.244, 1.91, 0.259);
  const lamp = group(deck, '引路灯', -2.71, 0, 6.274);
  box(lamp, 'oak', timber, 0, 1.766, 0, 0.177, 3.63, 0.207);
  box(lamp, 'oak', timber, 0.61, 3.264, 0, 1.59, 0.142, 0.153);
  beam(lamp, dark, [0, 2.447, 0], [0.903, 3.249, 0], 0.092);
  for (let u of [0.14, 1.14, 1.317]) box(lamp, 'iron', iron, u, 3.27, 0, 0.064, 0.161, 0.185);
  // Lash the short diagonal to the lamp upright. Leave a loose tail.
  for (let i = 0; i < 5; i++)
    K.hoop(
      lamp,
      'plain',
      hemp,
      0,
      2.389 + i * 0.026,
      0,
      0.142,
      0.015,
      [pi / 2 + 0.022, 0.04, 0.055],
      11,
    );
  rope(
    lamp,
    hemp,
    [
      [0.104, 2.44, 0.082],
      [0.137, 2.372, 0.105],
      [0.098, 2.274, 0.152],
      [0.074, 2.105, 0.12],
      [0.04, 2.004, 0.103],
    ],
    0.015,
    10,
  );
  for (const u of [0.14, 1.14, 1.317])
    K.cyl(lamp, 'iron', 0xa88153, u, 3.263, 0.095, 0.021, 0.026, 0.018, 8, [pi / 2, 0, 0]);
  tarpaulin(K, lamp, drift(6.274 + 2.85));
  lantern(K, lamp, 1.081, 2.53, 0, 1.157, 5.95);
  // The low lamp is pinned to a knee on the outside of the bearer.
  const base = group(deck, '灯托', 1.651, 0, 6.57);
  box(base, 'oak', timber, 0, 0.014, 0, 0.417, 0.095, 0.42);
  beam(base, dark, [-0.042, -0.38, 0], [0.178, -0.03, 0], 0.083);
  for (const z of [-0.139, 0.139]) box(base, 'iron', iron, 0, 0.019, z, 0.427, 0.11, 0.041);
  lantern(K, base, 0, 0.319, 0, 1.045, 2.31);
  beam(lamp, iron, [1.081, 3.213, 0], [1.081, 2.986, 0], 0.021, 0.02, 'iron');
  if (route === 'kit') model(deck, 'crane_quay_a', 6.104, 0, 2.33, 1.421, pi / 2);
  else winch(K, deck, 7.14, 0, 2.33, 0.22).scale.set(1.28, 1.265, 1.13);
  const inventory = group(g, '码头货物');
  for (const [x, z, style, a] of [
    [-2.286, 6.179, 'barrel', 0.19],
    [-1.92, 6.743, 'crate', -0.167],
    [-2.06, 4.23, 'crate', 0.12],
    [-1.54, 6.12, 'coil', 0.2],
    [-2.49, 2.32, 'bucket', 0.17],
    [1.954, 0.66, 'barrel', -0.18],
    [1.378, 3.52, 'coil', 0.125],
    [-3.53, -0.724, 'barrel', 0.17],
    [-2.66, -1.12, 'barrel', 0.29],
    [-2.041, -0.59, 'crate', 0.125],
    [6.37, 1.022, 'barrel', 0.465],
    [7.73, 0.44, 'bucket', 0.73],
    [8.021, 1.12, 'barrel', 0.09],
    [3.95, 1.45, 'crate', -0.37],
  ]) {
    cargo(
      K,
      inventory,
      x,
      0.008,
      z,
      a,
      route === 'mix' && style === 'crate' && x !== -1.92 ? 'code' : route,
      style,
    );
  }
  model(
    inventory,
    'stall_goods_fish_a',
    -1.928,
    route === 'kit' ? 0.608 : route === 'mix' ? 0.356 : 0.466,
    6.73,
    0.365,
    -0.167,
  );
  if (route === 'kit') model(inventory, 'net_rack_a', -5.56, 0, -0.54, 1.01, -0.1);
  else {
    hangingNet(K, lamp, 0.01, 2.86, 0.049, 0.816, 0.446);
    rope(
      lamp,
      hemp,
      [
        [0.829, 2.86, 0.074],
        [0.834, 3.13, 0.081],
        [0.851, 3.33, 0.051],
      ],
      0.011,
      4,
    );
    hangingNet(K, inventory, -2.72, 1.51, 5.25, 1.113, 0.63);
    box(inventory, 'oak', timber, -1.607, 0.791, 5.251, 0.078, 1.56, 0.078);
    canvasLoad(K, inventory, -2.058, 0.01, 5.053);
    for (let i = 0; i < 5; i++)
      K.hoop(inventory, 'plain', 0x6b5843, -2.286, 0.925 + i * 0.025, 6.179, 0.194 + 0.012 * i, 0.019, [
        pi / 2 + 0.064,
        0.031,
        0,
      ]);
    for (let j = 0; j < 3; j++)
      cargo(K, inventory, -3.06 + j * 0.71, 0.01, -0.112, j * 0.86, 'code', 'crate');
    cargo(K, inventory, -3.06, 0.49, -0.112, 0.124, 'code', 'crate');
  }
  fishBox(K, inventory, -1.773, -0.005, 7.527, 0.095);
  glassFloat(K, inventory, -2.286, route === 'kit' ? 1.075 : 1.169, 6.179);
  glassFloat(K, inventory, -1.262, 0.205, 6.814, 0.194);
  K.rope(
    inventory,
    hemp,
    [
      [-1.26, 0.45, 6.824],
      [-1.41, 0.258, 6.906],
      [-1.49, 0.03, 6.89],
      [-1.15, 0.025, 7.12],
      [-0.76, 0.025, 6.83],
      [-0.951, 0.025, 6.58],
    ],
    0.018,
    19,
  );
  // Rope end coiled loose at the first hard point.
  const bight = [];
  for (let j = 0; j <= 47; j++) {
    const angle = j * 0.522;
    const r = 0.152 + 0.0037 * j;
    bight.push([
      1.136 + r * Math.cos(angle),
      0.053 + 0.014 * Math.sin(angle * 2),
      4.362 + r * Math.sin(angle),
    ]);
  }
  bight.push([1.488, 0.115, 4.51], [1.522, 0.18, 4.921], [1.658, 0.689, 5.417]);
  rope(inventory, hemp, bight, 0.033, 60, 'plain', 4);
  model(inventory, 'creels_a', -3.01, 0.011, 3.44, 0.75, 0.15);
  if (route === 'kit') model(inventory, 'net_heap_a', -2.14, 0, 5.175, 0.85, 0.13);
  if (route === 'kit') model(inventory, 'wall_lantern_a', -7.21, 2.56, -3.191, 1, pi, false);
  return [deck, inventory];
}
export function buildCape(assets, route = 'mix', isolate = 'all', populated = true) {
  const K = createKit(assets),
    { group, model, batch } = K;
  const root = group(null, '鸬鹚灯岬');
  const [bridge, inventory] = pier(K, root, route);
  const shop = house(K, root, {
    kind: 'shop',
    name: '青木鱼铺',
    at: [-5.05, 0.01, -2.67],
    yaw: -0.04,
    width: 6.31,
    depth: 5.27,
    eaves: 5.46,
    rise: 2.076,
    paint: 0x59c0d5,
    route,
  });
  const shed = house(K, root, {
    kind: 'shed',
    name: '修船工坊',
    at: [5.648, 0.01, -2.07],
    yaw: 0.325,
    width: 4.94,
    depth: 5.02,
    eaves: 3.63,
    rise: 1.93,
    paint: 0xc3b29c,
    style: 0x887e72,
    route,
  });
  const town = hill(K, root),
    tower = lighthouse(K, root);
  const skiff = group(root, '系泊小艇', 4.26, -0.184, 5.14, 0.672);
  if (route === 'kit') {
    model(skiff, 'dock_boat_row_a', 0, 0, 0, 1.89, 0, false);
    model(skiff, 'net_heap_a', 0.12, -0.21, 0, 0.91, 0.217);
  } else {
    dory(K, skiff);
    for (let i = 0; i < 8; i++)
      K.hoop(
        skiff,
        'plain',
        i % 2 ? hemp : dark,
        0.666 + i * 0.049,
        -0.005,
        0.12,
        0.184 + 0.034 * Math.sin(i * 0.86),
        0.012,
        [0, pi * 0.5, 0.13],
        10,
      );
  }
  // Tie off to the two actual heads on the quay. Keep the ropes off the turntable.
  if (isolate === 'all')
    for (const s of [-1, 1]) {
      skiff.updateMatrix();
      const seat = V(s * (route === 'kit' ? 2.139 : 2.267), route === 'kit' ? -0.186 : 0.188, 0);
      const start = seat.clone().applyMatrix4(skiff.matrix);
      const end = V(s < 0 ? 2.12 : 6.57, 0.494, 3.02);
      const mid = start.clone().lerp(end, 0.54);
      mid.y -= 0.275;
      const line = K.rope(bridge, hemp, [start.toArray(), mid.toArray(), end.toArray()], 0.023, 12);
      // TubeGeometry's longitudinal UV runs from the stem to the fixed bollard.
      K.onPack.set(line, (packed, offset, count) => {
        const a = packed.attributes.position,
          uv = packed.attributes.uv;
        const rest = a.array.slice(offset * 3, (offset + count) * 3),
          delta = V();
        K.animated.push(() => {
          delta.copy(seat).applyMatrix4(skiff.matrix).sub(start);
          for (let i = 0; i < count; i++) {
            const k = 1 - uv.getX(offset + i);
            a.setXYZ(
              offset + i,
              rest[i * 3] + k * delta.x,
              rest[i * 3 + 1] + k * delta.y,
              rest[i * 3 + 2] + k * delta.z,
            );
          }
          a.addUpdateRange(offset * 3, count * 3);
          a.needsUpdate = true;
        });
      });
    }
  if (isolate === 'all' && populated) harbourCrew(K, root);
  const sectors = { shop, shed, bridge, inventory, town, tower, skiff };
  for (const [name, sector] of Object.entries(sectors)) {
    if (isolate !== 'all' && isolate !== name) sector.removeFromParent();
  }
  // Pack by material across the static district. Tower and boat stay addressable.
  tower.removeFromParent();
  skiff.removeFromParent();
  batch(root);
  if (isolate === 'all' || isolate === 'tower') root.add(batch(tower));
  if (isolate === 'all' || isolate === 'skiff') root.add(batch(skiff));
  root.userData.isolate = isolate;
  root.userData.route = route;
  root.updateMatrixWorld(true);
  return { root, sectors, K };
}
