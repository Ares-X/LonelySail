import * as T from 'three';
import { V } from './kit.js';

// Keep the crate, elbows, cuffs and fingers on one rigid transform.
// Delayed shoulder rotation follows the neck. Boots stay on the quay.
export function gesture(K, body, head, role) {
  const root = body.parent;
  const hips = root.getWorldPosition(V()),
    neck = head.getWorldPosition(V());
  const orientation = body.getWorldQuaternion(new T.Quaternion());
  const right = V(1, 0, 0).applyQuaternion(orientation);
  const forward = V(0, 0, 1).applyQuaternion(orientation);
  const up = V(0, 1, 0);
  const parts = [];
  function capture(group, isHead) {
    K.batch(group);
    for (const mesh of group.children.filter((o) => o.isMesh)) {
      K.onPack.set(mesh, (packed, start, count) => {
        const { position, normal } = packed.attributes;
        const offset = start * 3,
          length = count * 3;
        parts.push({
          isHead,
          position,
          normal,
          offset,
          length,
          p: position.array.slice(offset, offset + length),
          n: normal.array.slice(offset, offset + length),
        });
      });
    }
  }
  // The game keeps static buffers and uploads the same two joint transforms
  // per actor. The study applies them in-place to its merged Three geometry.
  const applyPose = K.bindPose?.(body, head);
  if (!applyPose) {
    head.removeFromParent();
    capture(body, false);
    body.add(head);
    capture(head, true);
  }
  const tilt = new T.Quaternion(),
    look = new T.Quaternion(),
    q = new T.Quaternion();
  const chest = new T.Matrix4(),
    gaze = new T.Matrix4(),
    move = new T.Matrix4();
  const carrying = role === 'porter';
  const phase = carrying ? 1.62 : role === 'buyer' ? 0 : 3.23;
  function around(matrix, pivot, rotation) {
    return matrix
      .makeTranslation(pivot)
      .multiply(move.makeRotationFromQuaternion(rotation))
      .multiply(move.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
  }
  K.animated.push((t) => {
    const beat = 1.13 * t + 0.34 * Math.sin(0.69 * t) + phase;
    const breath = Math.sin(2.08 * t + phase);
    const nod = Math.max(0, Math.sin(beat + 0.6)) ** 7;
    const sway = Math.sin(beat - 0.52);
    tilt.setFromAxisAngle(up, (carrying ? 0.024 : 0.054) * sway);
    tilt.multiply(q.setFromAxisAngle(right, 0.011 * breath + 0.017 * nod));
    tilt.multiply(q.setFromAxisAngle(forward, (carrying ? 0.021 : 0.009) * sway));
    around(chest, hips, tilt);
    chest.elements[13] += 0.004 * breath;
    look.setFromAxisAngle(up, (carrying ? 0.089 : 0.117) * Math.sin(beat));
    look.multiply(q.setFromAxisAngle(right, (carrying ? 0.074 : 0.125) * nod));
    around(gaze, neck, look).premultiply(chest);
    if (applyPose) return applyPose(chest, gaze);
    for (const { position, normal, isHead, p, n, offset, length } of parts) {
      const m = (isHead ? gaze : chest).elements;
      const out = position.array,
        norm = normal.array;
      for (let i = 0; i < length; i += 3) {
        const j = i + offset;
        for (let k = 0; k < 3; k++) {
          out[j + k] = m[k] * p[i] + m[4 + k] * p[i + 1] + m[8 + k] * p[i + 2] + m[12 + k];
          norm[j + k] = m[k] * n[i] + m[4 + k] * n[i + 1] + m[8 + k] * n[i + 2];
        }
      }
      for (const attr of [position, normal]) {
        attr.addUpdateRange(offset, length);
        attr.needsUpdate = true;
      }
    }
  });
}
