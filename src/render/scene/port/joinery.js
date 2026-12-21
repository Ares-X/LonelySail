import sceneLabels from '../../../core/scene-identifiers.js';
import {cargo, dark, hemp, iron, lantern, tar, timber} from './fittings.js';
import {pi} from './kit.js';

// Each worn board keeps its own cut coordinates when packed into the town.
export function bench(K, parent, x, y, z) {
  const g = K.group(parent, sceneLabels["bench"], x, y, z);
  for (const s of [-1, 1]) {
    const u = .73 * s;
    K.box(g, 'oak', dark, u, .18, .15, .103, .38, .111, [-.08, 0, 0]);
    K.beam(g, dark, [u, -.01, -.13], [u, .91, -.295], .105);
    K.box(g, 'oak', timber, u, .36, 0, .12, .11, .51);
    K.beam(g, dark, [u, .12, .09], [s * .47, .38, .09], .072);
    for (const v of [-.16, .16]) K.box(g, 'iron', tar, u, .035, v, .115, .07, .125);
  }
  K.box(g, 'oak', dark, 0, .167, -.15, 1.57, .096, .079);
  for (let i = -1; i <= 1; i++) {
    K.box(g, 'oak', timber, 0, .44, i * .166, 1.91, .066, .156, null, K.rand(.84, 1.1));
  }
  for (const h of [.69, .863]) {
    const v = -.2 - (h - .69) * .18;
    K.box(g, 'oak', timber, 0, h, v, 1.91, .155, .056, [-.18, 0, 0], K.rand(.86, 1.16));
    for (const u of [-.73, .73]) K.cyl(g, 'iron', iron, u, h, v + .029, .014, .016, .009, 6, [pi/2, 0, 0]);
  }
}

export function shipwright(K, parent) {
  const g = K.group(parent, sceneLabels["carpenters-rack"], 2.6, .05, 3.2);
  for (const v of [-1, 1]) {
    K.box(g, 'oak', 0xafa08c, 0, .105, v, 3.14, .194, .26);
    for (const s of [-1, 1]) {
      K.beam(g, timber, [s * 1.28, .12, v], [s * .91, .93, v], .17, .174);
      K.beam(g, dark, [s * 1.18, .32, v], [s * .43, .88, v], .092, .13);
      K.box(g, 'iron', iron, s * 1.33, .11, v, .081, .203, .273);
      for (const h of [.115, .912])
        K.cyl(g, 'iron', tar, s * (h < .2 ? 1.26 : .938), h, v + .135, .029, .031, .012, 8, [pi/2, 0, 0]);
    }
    K.box(g, 'oak', timber, 0, .91, v, 2.79, .163, .26);
  }
  for (const u of [-1.08, 1.08]) K.box(g, 'oak', dark, u, .49, 0, .128, .114, 2.25);
  // Two long stringers carry the loose planks. Leave the near end exposed.
  for (const u of [-.74, .74]) K.box(g, 'oak', dark, u, 1.06, 0, .134, .141, 3.52);
  for (let i = -3; i <= 3; i++) {
    const u = K.rand(-.083, .08), length = 2.55 - .046 * i * i;
    K.box(g, 'oak', timber, u, 1.18, i * .428, length, .093, .39,
      [0, K.rand(-.018, .018), 0], K.rand(.78, 1.22), true);
  }
  for (let i = 0; i < 3; i++) {
    const x = -.78 + .036 * i;
    K.rope(g, hemp, [[x, 1.14, 1.07], [x, 1.23, 1.07], [x, 1.245, 1.28], [x, 1.23, 1.5],
      [x, 1, 1.5], [x, .977, 1.34], [x, .99, 1.07], [x, 1.14, 1.07]], .018, 14);
  }
  lantern(K, g, -.48, 1.422, 1.28, .8, 3.2);
  // Hand plane, wedge and iron on the working face.
  const plane = K.group(g, sceneLabels["hand-plane"], .39, 1.228, 1.23, -.31);
  K.box(plane, 'oak', timber, 0, .047, 0, .42, .094, .112);
  K.box(plane, 'iron', iron, -.04, .142, 0, .021, .156, .072, [0, 0, .62]);
  K.box(plane, 'oak', dark, .006, .121, 0, .044, .108, .078, [0, 0, .56]);
  K.cyl(plane, 'oak', timber, .138, .127, 0, .031, .023, .083, 7);
}

export function timberStack(K, parent) {
  const g = K.group(parent, sceneLabels["timber-stack"], 44.41, 2.05, -66);
  for (const v of [-1.84, 1.84]) K.box(g, 'oak', dark, 0, .07, v, 1.49, .14, .14);
  for (let row = 0; row < 4; row++) for (let col = -1; col <= 1; col++) {
    K.box(g, 'oak', timber, .424 * col, .227 + .177 * row, K.rand(-.14, .14),
      .391, .172, K.rand(4.72, 5.12), [0, K.rand(-.005, .005), 0], K.rand(.75, 1.12));
  }
}

export function handcart(K, parent, x, y, z) {
  const g = K.group(parent, sceneLabels["loaded-cart"], x, y, z, .51);
  K.cyl(g, 'iron', iron, 0, .32, -.13, .033, .033, 1.27, 9, [0, 0, pi/2]);
  for (const side of [-1, 1]) {
    const wheel = K.group(g, sceneLabels["cartwheel"], .546 * side, .32, -.13, pi/2);
    K.hoop(wheel, 'iron', iron, 0, 0, 0, .297, .025, [0, 0, 0], 20);
    K.hoop(wheel, 'plain', 0x80583a, 0, 0, 0, .276, .024, [0, 0, 0], 20);
    for (let i = 0; i < 5; i++) K.box(wheel, 'oak', timber, 0, 0, 0, .535, .027, .031, [0, 0, i*pi/5]);
    K.cyl(wheel, 'iron', tar, 0, 0, 0, .075, .071, .148, 10, [pi/2, 0, 0]);
    K.box(g, 'oak', dark, side * .371, .39, -.034, .078, .095, 1.42);
    K.box(g, 'oak', dark, side * .371, .18, .52, .071, .38, .082);
    K.beam(g, timber, [side * .371, .39, .41], [side * .321, .736, 1.32], .071);
  }
  for (let i = -3; i <= 3; i++) K.box(g, 'oak', timber, 0, .47, i * .172, .94, .071, .163);
  cargo(K, g, 0, .506, -.19, 0, 'code', 'crate');
  cargo(K, g, .046, .512, .36, -.1, 'code', 'coil');
}
