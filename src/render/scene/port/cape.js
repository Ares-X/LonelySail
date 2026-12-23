import sceneLabels from '../../../core/scene-identifiers.js';
import {door, windowBay} from './houses.js';
import {cargo, dark, hemp, timber, iron, lantern} from './fittings.js';
import {layDeck} from './boards.js';
import {pi} from './kit.js';
import {grassTufts} from './patina.js';
import {bench} from './joinery.js';
import {keeperStores} from './stores.js';
import {shakes} from './decay.js';

// The keeper's door opens towards the landing. Leave the threshold and
// the sight line from the tower clear, with the firewood under the eaves.
export function keeperFront(K, g, width) {
  const doorX = -.21*width;
  const hood = K.group(g, sceneLabels["porch"], doorX, 0, 0);
  for (const s of [-1, 1]) {
    K.box(hood, 'oak', timber, s*.78, 2.13, .06, .109, .79, .149);
    K.beam(hood, dark, [s*.78, 1.79, .1], [s*.78, 2.33, .77], .092);
    K.beam(hood, timber, [s*.78, 2.57, 0], [s*.78, 2.28, .98], .117);
    const step = K.box(hood, 'rock', 0x948b7c, s*.38, .095, .36, .75, .16, .79, [0,s*.009,0]);
    step.userData.slab = true;
    for (let i=0;i<10;i++) {
      const angle = K.rand(-.027,.027);
      const stone = K.box(g, 'rock', 0xa39987, s*(width/2-.14), .19+i*.312, -.016,
        i%2 ? .42 : .32, .304, .22, [0,angle,angle], K.rand(.82,1.16));
      stone.userData.slab = true;
    }
  }
  // Split shakes over the door, thinned by the wind.
  const cover = K.group(hood, 'shakes', 0, 2.575, .02, -pi/2);
  cover.rotation.order = 'YXZ';
  cover.rotation.z = -.291;
  cover.userData.siding = true;
  shakes(K, cover, 1, {from: 0, to: 1.02, back: -1.12, front: 1.12, course: .26, gone: .04, shade: .8});
  for (let j=-5;j<=5;j++) {
    K.box(hood, 'oak', 0x79716a, j*.198, 2.486, .46, .194, .084, K.rand(1.09,1.19),
      [.291,0,K.rand(-.048,.048)], K.rand(.82,1.26));
  }
  K.box(hood, 'oak', dark, 0, 2.266, .92, 2.24, .123, .119);
  lantern(K, hood, .79, 1.94, .92, .68);
  K.cyl(hood, 'iron', 0x6f5a36, .36, 1.08, .153, .047, .034, .103, 9, [pi/2,0,0]);
  bench(K, g, 1.26, .07, 1.05);
  for (let j=0;j<12;j++) {
    const row=Math.floor(j/4);
    K.cyl(g, 'oak', j%2?timber:dark, 3.33-(j%4)*.221-row*.039, .165+row*.193, .74,
      .107, .113, K.rand(.88,1.19), 9, [pi/2,0,K.rand(-.11,.11)]);
  }
  keeperStores(K, g, width);
  cargo(K, g, -2.94, .05, .8, -.23, 'code');
  cargo(K, g, -2.45, .05, 1.12, -.15, 'code', 'bucket');
  const clumps = [-3.25,-2.94,-.32,.13,2.48];
  grassTufts(K, g, .021, g.position.y+.021, 47, i =>
    [clumps[i%clumps.length]+K.rand(-.15,.15), K.rand(.15,.34)]);
}

function towerEntrance(K, parent, [x, y, z]) {
  const g = K.group(parent, sceneLabels["lighthouse-porch"], x, y, z - 2.28, pi);
  const stone = 0xb3ab99;
  K.box(g, 'rock', stone, 0, .093, .40, 1.76, .19, .68);
  K.box(g, 'rock', stone, 0, .228, .21, 1.68, .12, .54);
  K.box(g, 'plain', 0x35271e, 0, 1.31, .01, 1.36, 2.16, .19);
  door(K, g, 0, 1.18, 2.08, .28, .145);
  for (const side of [-1, 1]) {
    K.box(g, 'rock', stone, side * .773, 1.22, -.073, .26, 2.39, .67);
    K.box(g, 'rock', 0x988f81, side * .773, .234, -.04, .337, .46, .74);
    const h = 1.32 + side * .711;
    K.box(g, 'iron', iron, -.39, h, .264, .55, .064, .025);
    for (const u of [-.59, -.22]) K.cyl(g, 'iron', iron, u, h, .284, .019, .019, .021, 6, [pi/2,0,0]);
  }
  K.box(g, 'rock', stone, 0, 2.568, -.09, 1.993, .27, .79);
  K.box(g, 'rock', 0xbfb49d, 0, 2.74, -.056, 2.1, .117, .96);
  K.box(g, 'iron', iron, .39, 1.31, .213, .137, .273, .048);
  K.hoop(g, 'iron', 0x5d5140, .39, 1.29, .265, .093, .017, [0, 0, 0]);
  K.beam(g, iron, [.773, 2.24, .19], [.773, 2.24, .75], .051);
  lantern(K, g, .773, 1.923, .639, .78);
  const wing = K.group(parent, sceneLabels["side-house"], x + 3.71, y, z - 1.4, pi);
  windowBay(K, wing, 0, 1.52, 1.06, 1.18, false, 3, true);
  K.box(wing, 'oak', dark, 0, 2.8, .324, 3.84, .14, .13);
  K.box(wing, 'rock', stone, -.09, .226, .041, 3.61, .47, .19);
}

function pierLayout(plan) {
  const {points, width} = plan.walks[0];
  const [[, y, z], [end]] = points;
  // The walking surface starts at the landward edge of the unloading stage.
  const start = -25.1;
  const count = Math.ceil((start - end) / 3.75);
  const step = (start - end) / count;
  return {start, end, width, y, z, count, step};
}

export function pierSilhouette(kit, plan) {
  const {start, end, width, y, z, count, step} = pierLayout(plan);
  const oak = 0x72533e;
  for (const side of [-1, 1]) {
    const line = z + side * (width / 2 - .09);
    kit.box(oak, (start + end) / 2, y + .82, line, start - end, .134, .119);
    for (let i = 0; i <= count; i++) kit.box(oak, start - step * i, y + .5, line, .2, 1.03, .2);
  }
  kit.box(oak, -28, y + 1.47, z - width / 2, .173, 3.51, .173);
  kit.box(oak, -28, y + 3.14, z - width / 2 + .247, .131, .129, .967);
}

export function capeLanding(K, parent, plan) {
  const {start, end, width, y, z, count, step} = pierLayout(plan);
  const deck = K.group(parent, sceneLabels["fixed-pier"], (start + end) / 2, y + .035, z, pi / 2);
  layDeck(K, deck, 0, 0, width, start - end, false, true);
  for (const side of [-1, 1]) {
    const line = z + side * (width / 2 - .09);
    K.box(parent, 'oak', dark, (start + end) / 2, y - .049, line, start - end + .23, .161, .239);
    for (let i = 0; i <= count; i++) {
      const x = start - step * i;
      const {rand} = K.aged, lean = rand(-.028, .028);
      K.box(parent, 'oak', dark, x, y + .43, line, .202, 1.107, .202, [lean, rand(-.09, .09), rand(-.025, .025)]);
      K.box(parent, 'iron', iron, x, y + .137, line, .215, .13, .215);
      if (i < 2 || rand() > .22) K.box(parent, 'oak', timber, x, y + .974, line, .227, .07, .227, [rand(-.05, .05), rand(-.16, .16), rand(-.05, .05)]);
      K.cyl(parent, 'iron', iron, x, y + .817, line - .105 * side, .026, .024, .019, 7, [pi/2, 0, 0]);
      if (!i) continue;
      // Gales take a rail now and then. Some are spliced, and one bay is only roped off.
      if (i === (side < 0 ? 3 : 5)) {
        for (const h of [.84, .46]) K.rope(parent, hemp, [[x, y + h, line], [x + step * .5, y + h - .15, line + .02], [x + step, y + h, line]], .023, 14);
        continue;
      }
      K.box(parent, 'oak', timber, x + step / 2, y + .82 + rand(-.02, .02), line, step - .188, .124, .105, [0, rand(-.008, .008), rand(-.013, .013)], 1, true);
      if (rand() < .34) K.box(parent, 'oak', timber, x + step * rand(.3, .7), y + .835, line + .085 * side, rand(.7, 1.5), .11, .045, [0, 0, rand(-.03, .03)]);
    }
  }
  const pole = K.group(parent, sceneLabels["lantern-rack"], -28, y, z - width / 2);
  K.box(pole, 'oak', dark, 0, 1.47, 0, .173, 3.51, .173);
  K.box(pole, 'oak', timber, 0, 3.14, .247, .131, .129, .967);
  K.beam(pole, dark, [0, 2.61, 0], [0, 3.14, .394], .083);
  K.box(pole, 'iron', iron, 0, .81, 0, .19, .156, .202);
  K.rope(pole, iron, [[0, 3.12, .543], [0, 3.03, .543], [0, 2.978, .543]], .014, 4);
  lantern(K, pole, 0, 2.57, .543, 1.02);
  // Terminate the handrails at the head of the last flight.
  const stairs = plan.walks[1];
  const [x0, h0, z0] = stairs.points.at(-2), [x1, h, z1] = stairs.points.at(-1);
  const head = K.group(parent, sceneLabels["head-of-stairs"], x1, h, z1, Math.atan2(x1 - x0, z1 - z0));
  const slope = (h - h0) / Math.hypot(x1 - x0, z1 - z0);
  for (const side of [-1, 1]) {
    const u = side * (stairs.width / 2 - .13);
    K.beam(head, timber, [u, .961 - slope * 2, -2], [u, .961, 0], .114, .039);
    K.box(head, 'oak', dark, u, .427, 0, .176, 1.093, .173);
    K.box(head, 'rock', 0x9e927d, u, .13, 0, .347, .32, .317);
    K.box(head, 'oak', timber, u, 1.012, 0, .214, .087, .217);
  }
  towerEntrance(K, parent, plan.tower);
}
