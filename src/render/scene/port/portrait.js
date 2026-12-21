import sceneLabels from '../../../core/scene-identifiers.js';
import * as T from 'three';
import { pi, seeded } from './kit.js';
import { profile, cord, soften } from './tailor.js';

// Skull sections from chin to crown. Offset and depth are independent,
// so the neck meets the occiput rather than the middle of the jaw.
const rings = [
  [0, 0.033, 0.042, 0.05],
  [0.012, 0.051, 0.057, 0.044],
  [0.029, 0.067, 0.072, 0.029],
  [0.044, 0.073, 0.079, 0.024],
  [0.055, 0.076, 0.083, 0.022],
  [0.069, 0.08, 0.088, 0.017],
  [0.08, 0.083, 0.092, 0.014],
  [0.088, 0.087, 0.095, 0.012],
  [0.1, 0.09, 0.097, 0.009],
  [0.112, 0.091, 0.099, 0.006],
  [0.12, 0.091, 0.1, 0.004],
  [0.128, 0.091, 0.101, 0.004],
  [0.137, 0.09, 0.102, 0.005],
  [0.146, 0.09, 0.102, 0.004],
  [0.164, 0.09, 0.101, 0.001],
  [0.186, 0.086, 0.097, -0.003],
  [0.212, 0.074, 0.082, -0.004],
  [0.235, 0.052, 0.055, -0.009],
  [0.244, 0.019, 0.023, -0.013],
];
const bump = (a, b) => Math.exp(-a * a - b * b);
function sculpt(K, h, skin, woman) {
  const head = profile(K, h, skin, rings, 32);
  const { position: p, color: c } = head.geometry.attributes;
  const base = new T.Color(skin),
    hue = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      u = Math.abs(x),
      y = p.getY(i),
      z = p.getZ(i);
    if (z < 0.028) continue;
    const eye = bump((u - 0.037) / 0.022, (y - 0.115) / 0.012);
    const brow = bump((u - 0.033) / 0.033, (y - 0.134) / 0.009);
    const cheek = bump((u - 0.054) / 0.028, (y - 0.091) / 0.019);
    const bridge = bump(u / 0.013, (y - 0.109) / 0.031);
    const nose = bump(u / 0.016, (y - 0.083) / 0.012);
    const mouth = bump(u / 0.032, (y - 0.055) / 0.013);
    const chin = bump(u / 0.032, (y - 0.023) / 0.013);
    const beard = woman ? 0 : 1 - T.MathUtils.smoothstep(y - 0.46 * u, 0.038, 0.063);
    const face = woman ? 1 : 0.91;
    p.setXYZ(
      i,
      x * (woman ? 0.93 : 1),
      y,
      z +
        face *
          (0.009 * cheek -
            0.006 * eye +
            0.006 * brow +
            0.013 * bridge +
            0.021 * nose +
            0.006 * mouth +
            0.008 * chin),
    );
    hue
      .copy(base)
      .lerp(new T.Color(0xb85e4b), 0.39 * cheek + 0.35 * nose)
      .multiplyScalar(1 - 0.5 * eye - 0.6 * beard - 0.26 * mouth + 0.08 * brow);
    c.setXYZ(i, hue.r, hue.g, hue.b);
  }
  head.geometry.computeVertexNormals();
}
function features(K, h, skin, woman) {
  const brown = woman ? 0x57382e : 0x382621;
  for (const s of [-1, 1]) {
    const eye = K.group(h, sceneLabels["eye-socket"], s * (woman ? 0.034 : 0.037), 0.114, 0.095, s * 0.42);
    soften(K, eye, 0xab8873, 0, 0, 0, 0.016, 0.0057, 0.004);
    soften(K, eye, 0x2a2420, -0.002 * s, 0.0005, 0.003, 0.0056, 0.0045, 0.0022);
    soften(K, eye, 0xb89c7d, -0.002 * s, 0.0023, 0.005, 0.0014, 0.0013, 0.0011);
    cord(
      K,
      eye,
      0x50342c,
      [
        [-0.017, 0, 0.002],
        [-0.005, 0.0048, 0.004],
        [0.006, 0.0046, 0.004],
        [0.017, 0, 0.001],
      ],
      0.0018,
    );
    cord(
      K,
      eye,
      0xa06a56,
      [
        [-0.015, -0.003, 0.001],
        [0, -0.006, 0.001],
        [0.015, -0.002, 0.001],
      ],
      0.0016,
    );
    cord(
      K,
      eye,
      brown,
      [
        [-s * 0.021, 0.013, 0.006],
        [0, 0.019, 0.007],
        [s * 0.012, 0.018, 0.006],
        [s * 0.024, 0.014, 0.002],
      ],
      woman ? 0.003 : 0.0047,
    );
    const ear = K.group(h, sceneLabels["outer-ear"], s * (woman ? 0.083 : 0.09), 0.093, -0.001, s * 1.32);
    soften(K, ear, skin, 0, 0, 0, 0.018, 0.029, 0.011, 0.19 * s);
    soften(K, ear, 0x945842, 0, 0.003, 0.009, 0.011, 0.018, 0.004);
    cord(
      K,
      ear,
      skin,
      [
        [0.006, -0.014, 0.009],
        [-0.004, 0.002, 0.011],
        [0.003, 0.012, 0.012],
      ],
      0.0038,
    );
    if (woman) soften(K, ear, 0xc39565, -0.002, -0.025, 0.006, 0.006, 0.007, 0.006);
    soften(K, h, skin, 0.0114 * s, 0.081, 0.114, 0.009, 0.008, 0.008);
    soften(K, h, 0x6a3930, 0.0108 * s, 0.077, 0.12, 0.0048, 0.0027, 0.003);
    if (!woman) {
      cord(
        K,
        h,
        brown,
        [
          [s * 0.003, 0.069, 0.111],
          [s * 0.017, 0.066, 0.11],
          [s * 0.03, 0.057, 0.098],
        ],
        0.006,
      );
      const side = soften(K, h, 0x382a24, 0.081 * s, 0.093, 0.041, 0.014, 0.049, 0.022, 0.09 * s);
      side.rotation.y = 0.42 * s;
    }
  }
  cord(
    K,
    h,
    0x69362e,
    [
      [-0.025, 0.052, 0.103],
      [-0.009, 0.054, 0.111],
      [0, 0.053, 0.112],
      [0.009, 0.054, 0.111],
      [0.025, 0.052, 0.103],
    ],
    0.0029,
    7,
  );
  soften(K, h, woman ? 0xb76957 : 0x925444, 0, 0.048, 0.109, 0.018, 0.0036, 0.004);
}
export function portrait(K, g, role, skin) {
  const woman = role === 'vendor',
    porter = role === 'porter',
    rand = seeded(woman ? 412 : 333);
  const h = K.group(g, sceneLabels["head"], 0, 1.515, porter ? 0.094 : 0.046);
  h.rotation.set(
    porter ? 0.165 : woman ? -0.086 : 0.041,
    porter ? -0.094 : woman ? -0.225 : 0.186,
    woman ? -0.059 : porter ? 0.038 : 0,
    'YXZ',
  );
  sculpt(K, h, skin, woman);
  features(K, h, skin, woman);
  const hair = woman ? 0x49322b : role === 'buyer' ? 0x55443b : 0x30221e;
  profile(
    K,
    h,
    hair,
    [
      [0.042, 0.075, 0.057, -0.051],
      [0.093, 0.095, 0.079, -0.041],
      [0.151, 0.1, 0.103, -0.012],
      [0.194, 0.099, 0.112],
      [0.239, 0.071, 0.071],
      [0.248, 0.041],
    ],
    16,
    0.037,
  );
  for (let i = 0; i < 15; i++) {
    const a = 1.03 + i * 0.3;
    const strand = soften(
      K,
      h,
      i % 3 === 0 ? 0x4d372d : hair,
      0.083 * Math.sin(a),
      0.105 + 0.034 * Math.cos(a) + rand(-0.017, 0.015),
      0.087 * Math.cos(a) - 0.016,
      0.022,
      rand(0.029, 0.045),
      0.021,
      rand(-0.41, 0.41),
    );
    strand.rotation.y = a;
  }
  if (woman) {
    profile(
      K,
      h,
      0xb1b0a7,
      [
        [0.083, 0.084, 0.048, -0.082],
        [0.128, 0.105, 0.087, -0.047],
        [0.161, 0.109, 0.112, -0.015],
        [0.193, 0.11, 0.121, -0.006],
        [0.225, 0.099, 0.111, -0.004],
        [0.258, 0.078, 0.085, -0.031],
        [0.27, 0.035, 0.047, -0.041],
      ],
      18,
      0.041,
    );
    cord(
      K,
      h,
      0xc7c2b0,
      [
        [-0.1, 0.128, 0.019],
        [-0.067, 0.159, 0.089],
        [0.004, 0.177, 0.105],
        [0.072, 0.159, 0.084],
        [0.1, 0.128, 0.019],
      ],
      0.009,
      10,
    );
    soften(K, h, 0x928778, 0.012, 0.102, -0.139, 0.064, 0.054, 0.062);
    for (const s of [-1, 1])
      cord(
        K,
        h,
        0x9b978a,
        [
          [0.011, 0.115, -0.171],
          [0.048 * s, 0.073, -0.156],
          [s * 0.056, -0.02, -0.109],
        ],
        0.018,
      );
  } else {
    const cap = role === 'climber' ? 0x79644d : porter ? 0x454b47 : 0x3f4140;
    profile(
      K,
      h,
      0x282622,
      [
        [0.154, 0.098, 0.106],
        [0.168, 0.102, 0.112],
        [0.18, 0.103, 0.112],
      ],
      18,
    );
    profile(
      K,
      h,
      cap,
      [
        [0.176, 0.109, 0.119],
        [0.188, 0.123, 0.132, 0.011],
        [0.213, 0.127, 0.144, 0.021],
        [0.235, 0.109, 0.122, 0.012],
        [0.259, 0.074, 0.08],
        [0.269, 0.026, 0.029],
      ],
      20,
      0.027,
    );
    soften(K, h, 0x302d2a, 0, 0.165, 0.112, 0.095, 0.011, 0.071).rotation.x = 0.134;
    for (let i = 0; i < 6; i++) {
      const a = (i * pi) / 3 + 0.16;
      cord(
        K,
        h,
        0x373b39,
        [
          [0.12 * Math.sin(a), 0.202, 0.017 + 0.142 * Math.cos(a)],
          [0.107 * Math.sin(a), 0.237, 0.011 + 0.122 * Math.cos(a)],
          [0.072 * Math.sin(a), 0.26, 0.079 * Math.cos(a)],
          [0, 0.27, 0],
        ],
        0.0023,
      );
    }
    soften(K, h, 0x373a38, 0, 0.272, 0, 0.012, 0.005, 0.012);
    const beard = profile(
      K,
      h,
      hair,
      [
        [-0.011, 0.031, 0.042, 0.059],
        [0.007, 0.057, 0.069, 0.045],
        [0.021, 0.073, 0.089, 0.026],
        [0.038, 0.079, 0.096, 0.019],
      ],
      20,
      0.046,
    );
    const pos = beard.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      pos.setY(i, pos.getY(i) + Math.abs(x) * 0.26 + rand(-0.005, 0.005));
    }
    beard.geometry.computeVertexNormals();
  }
  return h;
}
