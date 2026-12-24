import * as T from 'three';
import sceneLabels from '../../../core/scene-identifiers.js';
import {pi, V} from './kit.js';
import {hemp, dark, timber} from './fittings.js';
import { Tide } from '../../../world/tide.js';

// Section-built clinker hull with external strakes and inner frames.
// Waterline 0.54 m below the local origin. Mooring lines use the animated boat's local axes.
export function dory(K, g) {
  const { box, beam } = K;
  const section = (u, t, side) => [
    2.27 * u,
    0.145 * Math.pow(u, 4) - 0.843 + t * 0.861,
    side * (0.055 + 0.765 * (1 - Math.pow(Math.abs(u), 2.15))) * (0.334 + 0.666 * Math.pow(t, 0.64)),
  ];
  for (const s of [-1, 1]) {
    for (let i = -7; i < 7; i++) {
      const u = i / 7,
        v = (i + 1) / 7;
      for (let j = 0; j < 5; j++) {
        const t = (j + 0.5) / 5;
        const a = section(u, t, s),
          b = section(v, t, s);
        const [x, y, z] = a;
        const dx = b[0] - x,
          dz = b[2] - z;
        const roll = s * 0.29;
        box(
          g,
          'oak',
          j % 2 ? 0xd6b892 : timber,
          (x + b[0]) / 2,
          (y + b[1]) / 2,
          (z + b[2]) / 2,
          Math.hypot(dx, dz) + 0.056,
          0.191,
          0.067,
          [roll, -Math.atan2(dz, dx), Math.atan2(b[1] - y, dx), 'YZX'],
        );
      }
      beam(g, dark, section(u, 1, s), section(v, 1, s), 0.087, 0.081);
      if (i % 2 === 0) beam(g, dark, section(u, 0.32, s), section(u, 1, s), 0.078, 0.068);
    }
  }
  // Inset watertight lining continues beneath the benches to the stems.
  const floor = new T.PlaneGeometry(1, 1, 28, 10);
  const p = floor.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = 2 * p.getX(i),
      v = 2 * p.getY(i);
    const [x, y, z] = section(u, 0.49, 1);
    p.setXYZ(i, x, y + 0.019 * (1 - v * v), -z * v * 1.01);
  }
  floor.computeVertexNormals();
  K.mesh(g, floor, 'oak', dark);
  for (const s of [-1, 1]) {
    const board = new T.PlaneGeometry(1, 1, 28, 6),
      a = board.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const u = -s * 2 * a.getX(i),
        v = 0.5 + a.getY(i);
      const [x, y, z] = section(u, 0.49 + 0.51 * v, s);
      a.setXYZ(i, x, y, z * 0.984);
    }
    board.computeVertexNormals();
    K.mesh(g, board, 'oak', timber);
  }
  for (let j = -1; j <= 1; j++)
    box(g, 'oak', timber, 1.08 * j, -0.163, 0, 0.288, 0.065, j ? 1.24 : 1.56);
  for (let s of [-1, 1]) {
    box(g, 'oak', dark, 2.266 * s, -0.24, 0, 0.144, 1.05, 0.19);
  }
  for (const s of [-1, 1]) {
    const oar = K.group(g, sceneLabels["shore-oar"], 0.04, -0.083, 0.23 * s, s * 0.138);
    K.cyl(oar, 'oak', timber, 0, 0, 0, 0.02, 0.036, 2.45, 8, [0, 0, pi / 2]);
    K.box(oar, 'oak', timber, 1.405, 0.004, 0, 0.514, 0.043, 0.16, [0.19, 0, 0]);
    K.cyl(oar, 'plain', 0x584433, 0.51, 0, 0, 0.042, 0.042, 0.133, 8, [0, 0, pi / 2]);
  }
  for (let j = 0; j < 6; j++)
    K.hoop(g, 'plain', hemp, -1.1, -0.111 + j * 0.03, 0.13, 0.184 + 0.037 * Math.sin(j), 0.024);
  for (let i = 0; i < 8; i++)
    K.hoop(
      g,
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

export function mooringLine(K, parent, start, end) {
  const mid = start.clone().lerp(end, .54);
  mid.y -= .275;
  return K.rope(parent, hemp, [start.toArray(), mid.toArray(), end.toArray()], .023, 12);
}

// Local roll and pitch about the rest heading, with heave in metres.
export function swayDory(t, angle) {
  angle.x = .027 * Math.sin(1.88*t);
  angle.z = .011 * Math.cos(1.36*t);
  return .026 * Math.sin(1.37*t);
}

// The same delta moves all hull timbers and the free ends of both lines.
// Keep only the two transforms after the berth geometry is packed.
export function mooredDory(K, root, berth) {
  const {x, z, yaw, ties} = berth;
  const boat = K.group(root, sceneLabels["shore-dory"], x, .54, z, yaw);
  dory(K, boat);
  boat.updateMatrix();
  boat.traverse(o => { if (o.isMesh) o.userData.floating = true; });
  for (const [i, end] of ties.entries()) {
    const start = V(i ? 2.267 : -2.267, .188, 0).applyMatrix4(boat.matrix);
    const rope = mooringLine(K, root, start, V(...end));
    rope.userData.mooring = true;
  }
  const rest = boat.matrix.clone().invert(), pose = new T.Matrix4(), angle = boat.rotation.clone();
  return {pose, update(t) {
    const height = .54 + Tide.level + swayDory(t, angle);
    pose.makeRotationFromEuler(angle).setPosition(x,height,z).multiply(rest);
  }};
}
