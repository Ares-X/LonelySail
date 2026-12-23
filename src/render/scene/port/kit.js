import * as T from 'three';
import { dressedBox } from './timber.js';

export const V = (...p) => new T.Vector3(...p),
  pi = Math.PI;
export function seeded(s) {
  return (lo = 0, hi = 1) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return lo + (hi - lo) * (s / 4294967296);
  };
}

// The game and the study share the very same metre-scale joinery. The host
// supplies its materials and decides how to pack the finished geometry.
// aged comes from weathering.js. Without it the timber keeps the tints it was given.
export function createParts(m,rand,aged) {
  const anchors=[];
  function group(parent, name, x = 0, y = 0, z = 0, yaw = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    g.name = name;
    parent?.add(g);
    return g;
  }
  function anchor(g, name, x, y, z) {
    const a = group(g, name, x, y, z);
    anchors.push(a);
    return a;
  }
  function mesh(g, geo, kind, tint, x = 0, y = 0, z = 0, rot, variation = 1) {
    const color = (aged && (kind === 'oak' || kind === 'deck')
      ? aged.tint(g, tint, kind === 'deck' || g.userData.siding) : new T.Color(tint)).multiplyScalar(variation);
    const count = geo.attributes.position.count,
      c = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) color.toArray(c, i * 3);
    geo.setAttribute('color', new T.BufferAttribute(c, 3));
    if (kind === 'oak' && !geo.hasAttribute('cut'))
      geo.setAttribute('cut', new T.BufferAttribute(new Float32Array(count * 4), 4));
    const obj = new T.Mesh(geo, m[kind]);
    obj.position.set(x, y, z);
    if (rot) obj.rotation.set(...rot);
    obj.castShadow = obj.receiveShadow = !['fire', 'pane'].includes(kind);
    g.add(obj);
    return obj;
  }
  // Horizontal grain follows the longest axis. Sample a single board between
  // seams of the 13-board wood scan, including on the end returns.
  function box(g, kind, tint, x, y, z, w, h, d, rot, shade = 1, siding = false) {
    const o = rand(),
      v = Math.floor(rand(1, 13)) / 13;
    if (kind === 'oak')
      return mesh(g, dressedBox(w, h, d, o, v, siding), kind, tint, x, y, z, rot, shade);
    const geo = new T.BoxGeometry(w, h, d);
    const { position: p, uv } = geo.attributes;
    for (let i = 0; i < p.count; i++)
      uv.setXY(
        i,
        o + (i < 8 ? p.getZ(i) : p.getX(i)) * 0.53,
        v + (i >= 8 && i < 16 ? p.getZ(i) : p.getY(i)) * 0.53,
      );
    return mesh(g, geo, kind, tint, x, y, z, rot, shade);
  }
  function beam(g, tint, a, b, width, depth = width, kind = 'oak') {
    const u = V(...a),
      v = V(...b),
      center = u.clone().lerp(v, 0.5);
    const obj = box(g, kind, tint, ...center.toArray(), width, u.distanceTo(v), depth);
    obj.quaternion.setFromUnitVectors(V(0, 1, 0), v.sub(u).normalize());
    return obj;
  }
  function cyl(g, k, c, x, y, z, top, bot, h, n = 12, rot) {
    const geo = new T.CylinderGeometry(top, bot, h, n);
    if (k === 'oak') {
      // Cut along the trunk. Three's default U wraps the circumference,
      // which would lay the grain in rings around every pile.
      const {position: p, normal, uv} = geo.attributes;
      const offset = Math.abs(x*7.17 + z*3.35 + y*.39) % 1;
      for (let i = 0; i < p.count; i++) {
        const cap = Math.abs(normal.getY(i)) > .99;
        const along = cap ? p.getX(i) : p.getY(i);
        const across = cap ? p.getZ(i) : (uv.getX(i)-.5)*pi*(top+bot);
        uv.setXY(i, offset+along/3.7, (1+Math.floor(12*offset))/13+across*.069);
      }
    }
    return mesh(g, geo, k, c, x, y, z, rot);
  }
  function orb(g, k, c, x, y, z, a, b, d, n = 9) {
    return mesh(g, new T.SphereGeometry(1, n, 6).scale(a, b, d), k, c, x, y, z);
  }
  function rope(g, c, points, r = 0.024, steps = 10, kind = 'plain', sides = 5) {
    const path = new T.CatmullRomCurve3(points.map((a) => V(...a)));
    const line = mesh(g, new T.TubeGeometry(path, steps, r, sides, false), kind, aged && kind === 'plain' ? aged.rope(c) : c);
    if (kind === 'plain' && r >= .013) line.userData.turns = path.getLength() / (r * 4.7);
    return line;
  }
  function hoop(g, k, c, x, y, z, r, t, rot = [pi / 2, 0, 0], segments = 16) {
    const ring = mesh(g, new T.TorusGeometry(r, t, 4, segments), k, aged && k === 'plain' ? aged.rope(c) : c, x, y, z, rot);
    if (k === 'plain') ring.userData.turns = Math.round(2*pi*r / (t * 4.7));
    return ring;
  }
  const parts = {box,beam,mesh,orb,cyl,rope,hoop,group,rand,aged,anchors,anchor};
  // For the streets, whose caller only knows that it wants a street.
  parts.weather = air => { aged = parts.aged = air; };
  return parts;
}
