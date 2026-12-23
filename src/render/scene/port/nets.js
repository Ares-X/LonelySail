import * as T from 'three';
import sceneLabels from '../../../core/scene-identifiers.js';
import { pi } from './kit.js';
import { dark, hemp, timber } from './fittings.js';

// Knotted nets: two diagonal sets of cords constrained to the same sag surface.
export function hangingNet(K, g, x, y, z, w, h) {
  const { rope } = K;
  function knot(u, v) {
    return [x + w * u, y - h * v - 0.36 * Math.sin(pi * u), z + 0.074 * Math.cos(u * 6 + v * 2)];
  }
  for (let sign of [-1, 1])
    for (let i = -9; i <= 20; i++) {
      const points = [];
      for (let j = 0; j <= 9; j++) {
        let u = (i + j) / 20;
        if (u >= 0 && u <= 1) points.push(knot(sign > 0 ? u : 1 - u, j / 9));
      }
      if (points.length > 1) rope(g, 0x614f3e, points, 0.005, points.length - 1, 'plain', 3);
    }
  for (let v of [0, 1])
    rope(
      g,
      0x715c41,
      Array.from({ length: 10 }, (_, i) => knot(i / 9, v)),
      0.014,
    );
}
// Bent ribs support a two-way willow weave. Leave the neck and gaps open.
export function creel(K, parent, x, y, z, yaw) {
  const basket=K.group(parent,sceneLabels['shore-creel'],x,y,z,yaw);
  const point=(a,t)=>{
    const r=.272-.103*t*t+.037*Math.sin(pi*t);
    return [r*Math.cos(a),.021+.54*t,r*Math.sin(a)];
  };
  for(let j=0;j<12;j++) {
    const a=j*pi/6;
    K.rope(basket,0x634a33,Array.from({length:6},(_,i)=>point(a,i/5)),.012,6,'plain',4);
    for(const side of [-1,1]) {
      const path=Array.from({length:13},(_,i)=>point(a+side*i*pi/23,i/12));
      K.rope(basket,j%2?0x664c34:0x81624a,path,.006,12,'plain',3);
    }
  }
  for(const t of [0,.06,.53,.93,1]) {
    const [r,h]=point(0,t);
    K.hoop(basket,'plain',hemp,0,h,0,r,.015,undefined,18);
  }
  return basket;
}

export function canvasLoad(K, g, x, y, z) {
  const { box, mesh } = K;
  box(g, 'oak', dark, x, y + 0.32, z, 1.14, 0.621, 0.73);
  const sheet = new T.PlaneGeometry(1, 1, 30, 26);
  const p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getY(i);
    const over = Math.max(0, Math.abs(u) - 0.29) * 2.19 + Math.max(0, Math.abs(v) - 0.242) * 1.93;
    const crease = Math.sin(u * 44 + v * 3) * 0.021 + Math.cos(v * 31 + u * 7) * 0.016;
    const fold = over * (.047*Math.sin(u*52+v*3) + .039*Math.cos(v*72+u*4));
    p.setXYZ(
      i,
      Math.tanh(u * 4.17) * 0.694 + crease + fold,
      0.715 - over + crease + fold * .82,
      -Math.tanh(v * 5) * 0.501 + crease - fold,
    );
  }
  sheet.computeVertexNormals();
  mesh(g, sheet, 'cloth', K.aged ? 0x766e58 : 0xad946a, x, y, z);
}

// A storm fly tied to the lamp post. Both end battens follow the slope.
export function tarpaulin(K, lamp, shift = 0) {
  const { box, beam, mesh, rope } = K;
  const depth = 2.85,
    w = 1.63;
  box(lamp, 'oak', dark, shift, 1.77, depth, 0.143, 3.59, 0.142);
  for (const z of [0, depth])
    beam(lamp, dark, [(shift * z) / depth, 3.55, z], [w + (shift * z) / depth, 4.38, z], 0.069);
  beam(lamp, timber, [w, 4.38, 0], [w + shift, 4.38, depth], 0.067);
  const geo = new T.PlaneGeometry(1, 1, 32, 9),
    p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5,
      v = p.getY(i) + 0.5;
    const fold = 0.046 * Math.sin(17 * u + v) + 0.023 * Math.sin(47 * u - 2 * v);
    const scallop = 0.194 + 0.081 * Math.sin(13 * u) + 0.038 * Math.sin(78 * u);
    const drop = v === 0 ? scallop : 0;
    p.setXYZ(
      i,
      w * u + shift * v,
      3.601 + 0.83 * u - 0.19 * Math.sin(Math.PI * v) + fold - drop,
      v === 0 ? -0.028 : v * depth,
    );
  }
  geo.computeVertexNormals();
  const cover = mesh(lamp, geo, 'cloth', 0x806d55);
  const edge = i => new T.Vector3().fromBufferAttribute(p,i).toArray();
  K.runoff?.(cover, edge(p.count - 1 - geo.parameters.widthSegments), edge(p.count-1));
  rope(
    lamp,
    hemp,
    [
      [0, 3.48, 0],
      [0.27, 3.48, 0],
      [0.39, 3.72, 0],
    ],
    0.012,
    6,
  );
}
