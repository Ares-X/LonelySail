import sceneLabels from '../../../core/scene-identifiers.js';
// Harbour extras. Metres, +Z is the face, feet on Y=0.
// Each row is [height, half width, half depth, sagittal offset].

import { pi, V } from './kit.js';
import { fishBox } from './harvest.js';
import { profile, limb, soften, cord, panel, sleeve } from './tailor.js';
import { portrait } from './portrait.js';
const boot = 0x392d27,
  leather = 0x714431;
import { gesture } from './gesture.js';
function grip(K, g, s, skin, carrying, wrist) {
  if (carrying) {
    // Palm presses the crate end. Curl the fingertips below its lower lip.
    soften(K, g, skin, s * 0.301, 0.874, 0.387, 0.032, 0.068, 0.054, s * -0.048);
    for (let i = 0; i < 4; i++) {
      const z = 0.344 + i * 0.024,
        y = 0.831 + 0.003 * Math.abs(i - 1.5);
      cord(
        K,
        g,
        skin,
        [
          [s * 0.315, 0.88, z],
          [s * 0.311, y + 0.006, z + 0.003],
          [s * 0.288, y - 0.013, z + 0.002],
          [s * (0.243 + Math.abs(1 - i) * 0.007), y - 0.012, z - 0.002],
        ],
        0.0118 - i * 0.00039,
        6,
      );
    }
    cord(
      K,
      g,
      skin,
      [
        [s * 0.31, 0.903, 0.401],
        [s * 0.305, 0.884, 0.451],
        [s * 0.293, 0.853, 0.467],
      ],
      0.014,
    );
  } else {
    const hand = K.group(g, sceneLabels["palm"], ...wrist);
    hand.rotation.z = s * -0.19;
    soften(K, hand, skin, 0, -0.035, 0, 0.029, 0.047, 0.043);
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.02;
      cord(
        K,
        hand,
        skin,
        [
          [0.009 * s, -0.051, z],
          [0, -0.094, z],
          [-0.021 * s, -0.117 + 0.009 * Math.abs(i - 1), z + 0.004],
        ],
        0.0106,
      );
    }
    cord(
      K,
      hand,
      skin,
      [
        [0, -0.018, 0.024],
        [-0.021 * s, -0.049, 0.042],
        [-0.035 * s, -0.073, 0.032],
      ],
      0.013,
    );
  }
}
function tailoring(K, g, coat, apron) {
  const trim = apron ? 0xa18b6e : 0x867563;
  for (const s of [-1, 1]) {
    const lapel = [
      [
        [0.009, 1.249, 0.186],
        [0.052, 1.285, 0.194],
      ],
      [
        [0.036, 1.356, 0.206],
        [0.108, 1.389, 0.198],
      ],
      [
        [0.088, 1.463, 0.171],
        [0.136, 1.45, 0.164],
      ],
      [
        [0.086, 1.509, 0.137],
        [0.116, 1.502, 0.138],
      ],
    ].map((row) => row.map(([x, y, z]) => [s * x, y, z]));
    if (!apron) panel(K, g, trim, s === 1 ? lapel : lapel.map((row) => row.reverse()));
    if (!apron)
      cord(
        K,
        g,
        0x342f28,
        [
          [s * 0.086, 1.458, 0.173],
          [s * 0.132, 1.483, 0.08],
          [s * 0.133, 1.465, -0.048],
          [s * 0.082, 1.403, -0.119],
          [0, 1.368, -0.13],
        ],
        0.006,
        8,
      );
  }
  if (!apron) {
    panel(K, g, 0x34281e, [
      [
        [-0.025, 1.242, 0.17],
        [0.027, 1.242, 0.17],
      ],
      [
        [-0.061, 1.452, 0.181],
        [0.066, 1.452, 0.181],
      ],
      [
        [-0.062, 1.506, 0.13],
        [0.062, 1.506, 0.13],
      ],
    ]);
    cord(
      K,
      g,
      0x3f362b,
      [
        [0, 1.047, 0.151],
        [0, 1.149, 0.16],
        [0, 1.322, 0.18],
      ],
      0.009,
    );
    for (let i = 0; i < 4; i++)
      K.cyl(g, 'plain', 0xbb956c, 0, 1.083 + i * 0.066, 0.161 + i * 0.009, 0.011, 0.011, 0.008, 8, [
        pi / 2,
        0,
        0,
      ]);
    const pocket = K.group(g, sceneLabels["breast-pocket"], -0.122, 1.274, 0.157, -0.37);
    panel(K, pocket, coat, [
      [
        [-0.043, -0.065, 0.004],
        [0.043, -0.065, 0.004],
      ],
      [
        [-0.057, -0.044, 0.009],
        [0.057, -0.044, 0.009],
      ],
      [
        [-0.058, 0.037, 0.002],
        [0.058, 0.037, 0.002],
      ],
    ]);
    cord(
      K,
      pocket,
      0x3c3633,
      [
        [-0.057, 0.033, 0.011],
        [0, 0.024, 0.018],
        [0.057, 0.034, 0.011],
      ],
      0.006,
    );
    for (let i = 0; i < 2; i++) {
      cord(
        K,
        g,
        0x413835,
        [
          [-0.178, 1.123 + i * 0.07, 0.078],
          [-0.09, 1.078 + i * 0.084, 0.146],
          [-0.019, 1.088 + i * 0.078, 0.153],
        ],
        0.006,
      );
    }
  }
}
function worker(K, parent, role, x, y, z, yaw, scale, coat, trousers) {
  const feet = K.group(parent, role, x, y, z, yaw);
  let g = feet;
  g.scale.setScalar(scale);
  if (role !== 'climber') K.anchor(g, sceneLabels["foot-contact"], 0, 0, 0);
  const carrying = role === 'porter',
    apron = role === 'vendor',
    walker = role === 'climber';
  const skin = apron ? 0xe0ac86 : 0xb37e5f;
  for (const s of [-1, 1]) {
    const step = carrying || walker;
    const stride = step ? s * (carrying ? -0.184 : 0.132) : s * 0.045;
    const ankle = [s * (apron ? 0.071 : carrying ? 0.063 : 0.107), 0.17, stride],
      knee = [
        s * (apron ? 0.07 : 0.115),
        0.523,
        stride * 0.58 + (apron ? 0.007 : carrying ? 0.121 : 0.063),
      ],
      hip = [s * (apron ? 0.075 : 0.098), carrying ? 0.87 : 0.929, carrying ? -0.038 : 0];
    const foot = K.group(g, sceneLabels["leather-boots"], ankle[0], 0, stride, s * 0.124);
    if (carrying && s === 1) {
      foot.rotation.x = 0.39;
      foot.position.y = 0.074;
    }
    profile(
      K,
      foot,
      0x231e1b,
      [
        [0.002, 0.079, 0.161, 0.057],
        [0.026, 0.082, 0.159, 0.057],
        [0.037, 0.079, 0.151, 0.057],
      ],
      12,
    );
    profile(
      K,
      foot,
      leather,
      [
        [0.246, 0.079, 0.087],
        [0.263, 0.087, 0.092],
        [0.28, 0.082, 0.09],
      ],
      12,
    );
    profile(
      K,
      foot,
      boot,
      [
        [0.012, 0.077, 0.155, 0.056],
        [0.056, 0.08, 0.157, 0.056],
        [0.105, 0.072, 0.131, 0.041],
        [0.15, 0.061, 0.084],
        [0.24, 0.068, 0.079],
        [0.248, 0.081, 0.081],
        [0.328, 0.079, 0.09],
      ],
      8,
      0.042,
    );
    const middle = V(...knee);
    const kneeLow = middle
      .clone()
      .lerp(V(...ankle), 0.132)
      .toArray();
    const kneeHigh = middle
      .clone()
      .lerp(V(...hip), 0.105)
      .toArray();
    limb(
      K,
      g,
      trousers,
      ankle,
      kneeHigh,
      [0.062, 0.073, 0.079, 0.096, 0.092, 0.105, 0.092, 0.089, 0.087],
    );
    limb(
      K,
      g,
      trousers,
      kneeLow,
      hip,
      [0.095, 0.106, 0.096, 0.109, 0.102, 0.113, 0.12, 0.125, 0.122, 0.107],
    );
    if (!apron) {
      const seam = K.group(foot, sceneLabels["bootlaces"], 0, 0.108, 0.132);
      for (let j = 0; j < 3; j++)
        cord(
          K,
          seam,
          0x79604c,
          [
            [-0.045, j * 0.024, -0.027 - j * 0.023],
            [0, j * 0.024 + 0.003, -0.011 - j * 0.023],
            [0.045, j * 0.024, -0.027 - j * 0.023],
          ],
          0.004,
        );
    }
  }
  // Pivot the loaded shoulders and cargo together about the hips.
  const hipMount = K.group(feet, sceneLabels["center-of-balance"], 0, 0.89, 0);
  hipMount.rotation.set(
    carrying ? 0.065 : walker ? 0.1 : -0.018,
    carrying ? -0.046 : 0.025,
    carrying ? -0.052 : apron ? 0.041 : 0.022,
  );
  g = K.group(hipMount, sceneLabels["upper-body"], 0, -0.89, 0);
  profile(
    K,
    g,
    coat,
    [
      [0.828, 0.223, 0.16],
      [0.89, 0.236, 0.168],
      [0.99, 0.206, 0.142],
      [1.035, 0.195, 0.131],
      [1.066, 0.22, 0.148],
      [1.102, 0.201, 0.138, 0.006],
      [1.13, 0.209, 0.145, 0.007],
      [1.153, 0.218, 0.147, 0.008],
      [1.181, 0.208, 0.141, 0.012],
      [1.218, 0.229, 0.153, 0.014],
      [1.266, 0.224, 0.152, 0.018],
      [1.3, 0.24, 0.156, 0.018],
      [1.355, 0.235, 0.15, 0.021],
      [1.409, 0.247, 0.146, 0.029],
      [1.469, 0.195, 0.118, 0.032],
      [1.514, 0.096, 0.089, 0.043],
    ],
    22,
    0.068,
  );
  profile(
    K,
    g,
    leather,
    [
      [0.996, 0.217, 0.151],
      [1.048, 0.208, 0.143],
    ],
    12,
  );
  profile(K, g, skin, [
    [1.47, 0.071, 0.078, 0.039],
    [1.62, 0.072, 0.073, carrying ? 0.072 : 0.032],
  ]);
  profile(
    K,
    g,
    coat,
    [
      [1.451, 0.116, 0.121, 0.029],
      [1.482, 0.123, 0.137, 0.029],
      [1.516, 0.109, 0.117, 0.021],
      [1.533, 0.112, 0.108, 0.018],
    ],
    10,
    0.067,
  );
  const head = portrait(K, g, role, skin);

  tailoring(K, g, coat, apron);
  for (const s of [-1, 1]) {
    const shoulder = [s * 0.191, 1.392, 0.026];
    const elbow = carrying
      ? [s * 0.318, 1.123, 0.113]
      : apron
        ? [s * 0.342, 1.129 + s * 0.046, -0.051]
        : [s * 0.266, 1.136, -0.028];
    const wrist = carrying
      ? [s * 0.299, 0.919, 0.369]
      : apron
        ? [s * 0.181, 1.107, 0.129]
        : [s * 0.247, 0.89, walker ? -s * 0.157 : 0.115];
    sleeve(K, g, coat, s, shoulder, elbow);
    soften(K, g, coat, ...elbow, 0.082, 0.084, 0.078);
    const joint = (t) =>
      V(...elbow)
        .lerp(V(...wrist), t)
        .toArray();
    limb(
      K,
      g,
      carrying ? skin : apron ? 0x92816c : coat,
      joint(0.23),
      joint(1.052),
      [0.067, 0.069, 0.066, 0.055, 0.048, 0.038, 0.031],
    );
    if (carrying || apron) {
      limb(
        K,
        g,
        carrying ? 0x796c5b : 0x9d8a70,
        joint(-0.101),
        joint(0.38),
        [0.082, 0.097, 0.096, 0.083, 0.091, 0.082, 0.081],
      );
      limb(
        K,
        g,
        apron ? 0xb49a78 : 0xa2957f,
        joint(0.19),
        joint(0.39),
        [0.093, 0.092, 0.09, 0.096, 0.081],
      );
    } else limb(K, g, 0x353e42, joint(0.79), joint(1.01), [0.062, 0.057, 0.055]);
    grip(K, g, s, skin, carrying, wrist);
  }
  if (carrying) {
    const crate = fishBox(K, g, 0, 0.832, 0.37);
    crate.scale.set(0.484, 0.49, 0.524);
  } else if (apron) {
    profile(
      K,
      g,
      0x847259,
      [
        [0.305, 0.278, 0.238],
        [0.52, 0.264, 0.217],
        [0.73, 0.259, 0.212],
        [0.91, 0.253, 0.189],
        [1.053, 0.231, 0.174],
      ],
      36,
      0.075,
    );
    panel(K, g, 0x998367, [
      [
        [-0.137, 1.016, 0.172],
        [0.137, 1.016, 0.172],
      ],
      [
        [-0.148, 1.105, 0.169],
        [0.148, 1.105, 0.169],
      ],
      [
        [-0.123, 1.283, 0.191],
        [0.123, 1.283, 0.191],
      ],
      [
        [-0.115, 1.349, 0.188],
        [0.115, 1.349, 0.188],
      ],
    ]);
    profile(
      K,
      g,
      0xab946d,
      [
        [0.98, 0.242, 0.184],
        [1.003, 0.237, 0.19],
        [1.045, 0.238, 0.188],
      ],
      18,
      0.027,
    );
    for (const s of [-1, 1])
      cord(
        K,
        g,
        0x997c55,
        [
          [0.109 * s, 1.304, 0.194],
          [s * 0.147, 1.402, 0.17],
          [s * 0.155, 1.482, 0.079],
          [s * 0.151, 1.471, -0.062],
          [s * 0.093, 1.386, -0.152],
          [-s * 0.099, 1.003, -0.179],
        ],
        0.018,
        9,
      );
  } else if (walker) {
    K.box(g, 'plain', leather, 0, 1.174, -0.246, 0.391, 0.39, 0.249);
    K.box(g, 'plain', 0x98704a, 0, 1.334, -0.265, 0.421, 0.097, 0.267);
    for (const s of [-1, 1]) K.box(g, 'plain', 0x483628, s * 0.126, 1.19, -0.377, 0.039, 0.38, 0.027);
  } else {
    K.box(g, 'plain', 0x513625, 0.176, 0.926, -0.118, 0.133, 0.174, 0.094);
  }
  if (!walker) gesture(K, g, head, role);
  return g;
}
export function harbourCrew(K, root, berths = {}) {
  const g = K.group(root, sceneLabels["harbor-townsfolk"]);
  worker(K, g, 'porter', ...(berths.porter ?? [-1.331, 0.005, 3.214]), -0.214, 1, 0x605b52, 0x525154);
  worker(K, g, 'buyer', ...(berths.buyer ?? [1.952, 0.005, -0.325]), 2.105, 0.956, 0x40484c, 0x524637);
  worker(K, g, 'vendor', ...(berths.vendor ?? [3.079, 0.005, -0.72]), -1.07, 0.899, 0x674639, 0x393c3c);
  worker(K, g, 'climber', ...(berths.climber ?? [-0.831, 0.184, -4.911]), pi + 0.28, 0.97, 0x4c5449, 0x383b3c);
  return g;
}
