import * as T from 'three';

// Store face coordinates in metres before batching. Every cut, nail and
// streak follows the member through rotation, instancing and packing.
// across divides the sawn ends, so that decay.js can break them; along then tells it which end is which.
export function dressedBox(w, h, d, seed, row, siding, across) {
  const sizes = [w, h, d],
    grain = sizes.indexOf(Math.max(...sizes));
  const segments = [1, 1, 1];
  if (siding) segments[grain] = Math.max(3, Math.ceil(sizes[grain] / 0.46));
  if (across) segments[1 - grain] = across;
  const geo = new T.BoxGeometry(w, h, d, ...segments);
  if (across) geo.setAttribute('along', new T.BufferAttribute(Float32Array.from({ length: geo.attributes.position.count },
    (_, i) => geo.attributes.position.getComponent(i, grain) / sizes[grain] + 0.5), 1));
  const { position: p, normal: n, uv } = geo.attributes;
  const board = new T.BufferAttribute(new Float32Array(p.count * 4), 4);
  for (let i = 0; i < p.count; i++) {
    const axis = n.getX(i) ? 0 : n.getY(i) ? 1 : 2;
    const u = axis === grain ? (axis + 1) % 3 : grain;
    const v = 3 - axis - u;
    const a = p.getComponent(i, u),
      b = p.getComponent(i, v);
    uv.setXY(i, seed + a / 3.7, row + (b / sizes[v]) * 0.071);
    board.setXYZW(i, a, b, sizes[u] * 0.5, sizes[v] * 0.5);
    if (siding) {
      const t = p.getComponent(i, grain) / sizes[grain] + 0.5;
      const bow = Math.sin(t * Math.PI);
      const angle = seed * 71;
      const cross = grain === 1 ? 0 : 1;
      const side = p.getComponent(i, cross);
      const chip = Math.pow(Math.max(0, Math.sin(t * 19 + angle + Math.sign(side) * 4)), 10);
      p.setComponent(
        i,
        cross,
        side + bow * (0.006 * Math.sin(t * 7 + angle) - Math.sign(side) * chip * 0.012),
      );
      p.setZ(
        i,
        p.getZ(i) + bow * (0.014 * Math.sin(angle) + 0.008 * Math.cos(t * 9 + angle) + side * 0.042),
      );
    }
  }
  if (siding) geo.computeVertexNormals();
  geo.setAttribute('cut', board);
  return geo;
}
