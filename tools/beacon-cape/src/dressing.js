import { hemp, dark } from '../../../src/render/scene/port/fittings.js';

export { hangingNet, canvasLoad } from '../../../src/render/scene/port/nets.js';
export function street(K, g) {
  const { box, model, group, beam, rope } = K;
  const quay = group(g, '西侧泊位', -13.24, 0, -2.33, 0.334);
  box(quay, 'oak', dark, 0, -0.15, 0, 5.82, 0.29, 1.69);
  for (const x of [-2.65, -0.02, 2.41]) {
    box(quay, 'oak', dark, x, -0.36, 0.714, 0.164, 3.19, 0.178);
    box(quay, 'fire', 0xffb963, x, 1.32, 0.714, 0.093, 0.187, 0.093);
  }
  const h = 6.47;
  const tender = model(quay, 'dock_boat_row_a', 0, -0.5, 3.12, 1.86, -0.09, false);
  box(tender, 'oak', dark, 0, -0.315, 0, 3.83, 0.071, 1.49);
  K.cyl(quay, 'oak', dark, 0, h * 0.5 - 0.4, 3.12, 0.026, 0.078, h, 8);
  beam(quay, dark, [-1.77, h * 0.63, 3.12], [1.77, h * 0.69, 3.12], 0.071);
  for (let xx of [-2.53, 2.51])
    rope(
      quay,
      hemp,
      [
        [0, h - 0.54, 3.12],
        [xx * 0.68, h * 0.32, 3.12],
        [xx, -0.35, 3.12],
      ],
      0.016,
      6,
      'plain',
      3,
    );
}

export {washingLine} from '../../../src/render/scene/port/upper-street.js';
