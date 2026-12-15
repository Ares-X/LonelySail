import { placePoint } from './layout.js';

// Metres from the navigable berth, +X west, +Z north. Use Y for elevations.
// Surveyed deck dimensions from harbourWorks (8a8a1646); the live module also
// starts the game renderer, so the tooling never imports it into a preview.
const cape = placePoint('cape'),
  tower = placePoint('charted-lighthouse');
export const lighthouseFoot = [12, -9];
const tx = tower.x - cape.x + lighthouseFoot[0],
  tz = tower.z - cape.z + lighthouseFoot[1];
const colour = [0x817667, 0x71908a, 0xb1a998, 0x985e49, 0x607789];
function lot(name, x, z, y, width, depth, eaves, paint, kind = 'home', yaw = 0) {
  return { name, at: [x, y, z], width, depth, eaves, paint, kind, yaw };
}
const waterfront = [
  lot('鱼市棚', -36, -68, 2, 11, 6, 3.4, 0x827354, 'market'),
  lot('港务处', -8, -69, 2, 9, 7, 6.3, 0xd1cbb1),
  lot('哈蒂饭馆', 17.9, -66, 2, 6.6, 6.4, 5.46, 0x59a5a2, 'shop', -.06),
  lot('船具铺', 30.4, -66.8, 2, 5.7, 6.1, 3.63, 0xb1987c, 'shed', .23),
  lot('船匠铺', 51, -68, 2, 8, 10, 4, 0x9a8266, 'shed'),
];
const homes = [
  [-88, -94],
  [-64, -99],
  [-44, -95],
  [-9, -97],
  [8, -92],
  [36, -101],
  [57, -94],
  [79, -98],
  [-92, -132],
  [-53, -136],
  [-14, -129],
  [5, -133],
  [43, -132],
  [64, -137],
  [89, -131],
].map(([x, z], i) =>
  lot(
    '民居 ' + (i + 1),
    x,
    z,
    i < 8 ? 5.6 : 14,
    5 + (i % 4),
    5 + (i % 3),
    [4.1, 6.2, 3.15][i % 3],
    colour[i % 5],
    'home',
    0.26 * Math.sin(i * 4),
  ),
);
const walk = (name, points, width = 2.6) => ({ name, points, width });
function site(name, eye, target, inspect, exits, fov = 56) {
  // Each destination is an edge exit. Inspection pins follow their 3D targets.
  return { name, eye, target, fov, inspect, exits };
}

export const shores = {
  cape: {
    origin: cape,
    title: '灯岬港',
    tower: [tx, 19.38, tz],
    overview: [
      [39, 94, -60],
      [-72, 7, 50],
    ],
    lots: [
      lot('船屋', -48, 22, 1.76, 6, 5, 3.5, 0x978e7d, 'shed', Math.PI),
      lot('守灯人小屋', tx - 10, tz, 19.38, 7, 6, 3.5, 0xd4cbb5, 'home', Math.PI),
      lot('油料间', tx - 21, tz + 2, 19.38, 4, 4, 2.8, 0x8a8278, 'home', Math.PI),
    ],
    walks: [
      walk(
        '固定栈桥',
        [
          [-22, 1.76, 16],
          [-47, 1.76, 16],
        ],
        2.28,
      ),
      walk('塔下石阶', [
        [-47, 1.76, 16],
        [-69, 6.2, 14],
        [-55, 11, 33],
        [-55, 11, 37],
        [-76, 16, 44],
        [-66, 18.7, 53],
        [-78, 19.38, 59],
      ]),
    ],
    sites: {
      pier: site(
        '栈桥',
        [-23, 3.36, 16],
        [-54, 6.3, 21],
        [
          ['马灯', -28, 4.09, 15.07],
          ['船屋', -48, 3.4, 22],
        ],
        ['cottage'],
      ),
      cottage: site(
        '小屋门前',
        [-83, 20.98, 58],
        [-86, 21.25, 65],
        [
          ['窗火', -87.43, 20.94, 64.8],
          ['门槛', -84.53, 19.58, 64.8],
        ],
        ['pier', 'tower'],
      ),
      tower: site(
        '塔下平台',
        [-80, 20.98, 56],
        [-82, 23, 66],
        [
          ['塔门', tx, 20.88, tz - 2.35],
          ['油料间', tx - 21, 20.58, tz + 2],
        ],
        ['cottage'],
        77,
      ),
    },
  },
  home: {
    origin: placePoint('home'),
    title: '起航港',
    overview: [
      [37, 177, 125],
      [3, 4, -77],
    ],
    lots: [...waterfront, ...homes],
    walks: [
      walk(
        '货驳接桥',
        [
          [24, 1.1, 10.8],
          [24, 2, -6],
          [24, 2, -59],
        ],
        3,
      ),
      walk(
        '岸墙街',
        [
          [-57, 2, -59],
          [57, 2, -59],
        ],
        3,
      ),
      walk('东巷', [
        [-22, 2, -59],
        [-22, 2, -79],
        [-27, 5.6, -92],
        [-27, 5.6, -110],
        [-35, 14, -130],
        [-35, 14, -145],
        [-61, 26, -171],
        [-69, 26, -175],
      ]),
      walk('西巷', [
        [24, 2, -59],
        [24, 2, -79],
        [21, 5.6, -92],
        [21, 5.6, -110],
        [26, 14, -130],
        [26, 14, -145],
        [-20, 26, -171],
        [-69, 26, -175],
      ]),
    ],
    sites: {
      pier: site(
        '栈桥',
        [24, 3.51, -48.65],
        [24, 4.09, -66],
        [
          ['三号桩', 20, 3, -56],
          ['饭馆', 17.9, 6, -66],
        ],
        ['office', 'inn', 'yard'],
        47,
      ),
      office: site(
        '港务处',
        [-9, 3.6, -59],
        [-8, 4.8, -69],
        [
          ['告示板', -11.3, 3.5, -68.5],
          ['望楼', -8, 11.3, -72],
        ],
        ['pier', 'inn', 'lane'],
        67,
      ),
      inn: site(
        '哈蒂饭馆',
        [16.7, 3.64, -57.9],
        [17.9, 4.58, -66],
        [
          ['鱼形招牌', 21.5, 5.6, -65],
          ['长凳', 18.3, 2.5, -64],
        ],
        ['office', 'pier', 'yard'],
      ),
      yard: site(
        '船匠铺',
        [48.6, 3.6, -59],
        [51, 3.8, -68],
        [
          ['绳圈', 47.3, 3.7, -66.5],
          ['船架', 53.9, 2.7, -64],
        ],
        ['inn', 'pier', 'lane'],
      ),
      lane: site(
        '坡上巷口',
        [-27, 7.2, -101],
        [-33, 12, -130],
        [
          ['石阶', -31, 10, -120],
          ['路灯', -29.5, 8, -107],
        ],
        ['office', 'yard', 'cemetery'],
      ),
      cemetery: site(
        '墓园',
        [-69, 27.6, -172],
        [-70, 27, -181],
        [
          ['石碑', -72, 26.7, -181],
          ['风弯树', -65, 29, -184],
        ],
        ['lane'],
      ),
    },
  },
};

// Same continuous grading surface for the planning mesh and foundation checks.
// At the cape the existing survey supplies the cliff outside the graded pads.
function ramp(v, a, b) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export function ground(id, x, z, natural) {
  const { lots, walks } = shores[id];
  const d = -z;
  let h;
  if (id === 'home') {
    const bank = 55 + Math.max(0, Math.abs(x) - 60) * (0.72 + 0.14 * Math.sin(x * 0.09));
    if (d < bank) return Math.min(-4, (d - bank) * 0.45);
    const ridge = 3 * Math.sin(x * 0.128) + 1.4 * Math.cos(x * 0.34);
    h = 2 + 3.6 * ramp(d + ridge, 80, 92) + 8.4 * ramp(d + ridge, 111, 128) + 12 * ramp(d + ridge, 146, 171);
    h += ramp(d, 192, 258) * (10 + 8 * Math.sin(x * 0.062) + 3 * Math.sin(z * 0.14));
    h += ramp(Math.abs(x), 98, 140) * ramp(d, bank, bank + 52) * (6 + 4 * Math.sin(z * 0.18));
  } else if (natural !== undefined) {
    h = natural;
  } else {
    const r = Math.hypot(x - tx + lighthouseFoot[0], z - tz + lighthouseFoot[1]);
    h = -4 + 23.38 * ramp(71 - r + 2 * Math.sin(x * 0.37 + z * 0.21), 0, 54);
    h +=
      ramp(r, 17, 33) *
      ramp(r, 69, 50) *
      (1.7 * Math.sin(z * 0.38 + x * 0.19) +
        1.55 * Math.cos(x * 0.31 - z * 0.24) +
        1.1 * Math.sin(x * 0.17 + z * 0.11));

  }
  // Grade the nearest section only so a switchback doesn't pull down its neighbour.
  let nearest = 6,
    bed = h;
  for (let k = id === 'home' ? 2 : 1; k < walks.length; k++) {
    const { points } = walks[k];
    for (let i = 1; i < points.length; i++) {
      const [a, b, c] = points[i - 1],
        [end, y, last] = points[i];
      const u = end - a,
        v = last - c;
      const t = Math.max(0, Math.min(1, ((x - a) * u + (z - c) * v) / (u * u + v * v)));
      const dist = Math.hypot(x - a - t * u, z - c - t * v);
      if (dist < nearest) {
        nearest = dist;
        bed = b + (y - b) * t;
      }
    }
  }
  h += (bed - h) * ramp(nearest, 6, 2.2);
  if (id === 'home' && x >= -79 && x <= -62 && d >= 171 && d <= 190) h = 26;
  for (const lot of lots) {
    const {
      at: [a, b, c],
      width,
      depth,
      yaw,
    } = lot;
    const u = (x - a) * Math.cos(yaw) - (z - c) * Math.sin(yaw);
    const v = (x - a) * Math.sin(yaw) + (z - c) * Math.cos(yaw);
    const edge = Math.max(Math.abs(u) - width / 2, Math.abs(v + depth / 2) - depth / 2);
    h += (b - h) * ramp(edge, 5, 1.9);
  }
  if (id === 'cape') {
    const edge = Math.max(Math.abs(x + 82) - 8, Math.abs(z - 61) - 5);
    h += (19.38 - h) * ramp(edge, 4, 1.4);
  }
  return h;
}
