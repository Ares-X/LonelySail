import { dressedBox } from './timber.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const V = (...p) => new T.Vector3(...p),
  pi = Math.PI;
export function seeded(s) {
  return (lo = 0, hi = 1) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return lo + (hi - lo) * (s / 4294967296);
  };
}
export async function library(media) {
  const gltf = new GLTFLoader(),
    loader = new T.TextureLoader(),
    models = {},
    maps = {};
  await Promise.all(
    Object.entries(media).map(async ([name, url]) => {
      if (name.endsWith('.glb')) models[name.slice(0, -4)] = (await gltf.loadAsync(url)).scene;
      if (!name.endsWith('.jpg')) return;
      const tex = await loader.loadAsync(url);
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.anisotropy = 4;
      if (/diff|albedo/.test(name)) tex.colorSpace = T.SRGBColorSpace;
      maps[name.split('.')[0]] = tex;
    }),
  );
  return { models, maps };
}

// All positions in metres. A kit is local to a build, so rebuilding a recipe
// does not advance another scene's RNG or mutate any source GLTF geometry.
export function createKit({ models, maps }, seed = 154) {
  const rand = seeded(seed),
    lightPoints = [],
    anchors = [],
    animated = [];
  const onPack = new Map();
  const mat = (opts) => new T.MeshStandardMaterial({ roughness: 0.87, vertexColors: true, ...opts });
  const wood = {
    map: maps['wood-diff'],
    normalMap: maps['wood-nor_gl'],
    normalScale: new T.Vector2(0.56, 0.56),
    roughnessMap: maps['wood-rough'],
  };
  const m = {
    oak: mat(wood),
    deck: mat({ ...wood, roughness: 0.62 }),
    rock: mat({ map: maps['bedrock-albedo'], bumpMap: maps['bedrock-albedo'], bumpScale: 0.04 }),
    moss: mat({ map: maps['moss-albedo'] }),
    iron: mat({ metalness: 0.38, roughness: 0.46 }),
    plain: mat({}),
    cloth: mat({ map: maps['bedrock-albedo'], side: T.DoubleSide }),
    fire: new T.MeshBasicMaterial({ vertexColors: true }),
    pane: new T.MeshBasicMaterial({ vertexColors: true }),
  };
  for (const [name, material] of Object.entries(m)) material.name = name;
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
    const color = new T.Color(tint).multiplyScalar(variation);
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
    return mesh(g, new T.CylinderGeometry(top, bot, h, n), k, c, x, y, z, rot);
  }
  function orb(g, k, c, x, y, z, a, b, d, n = 9) {
    return mesh(g, new T.SphereGeometry(1, n, 6).scale(a, b, d), k, c, x, y, z);
  }
  function rope(g, c, points, r = 0.024, steps = 10, kind = 'plain', sides = 5) {
    const path = new T.CatmullRomCurve3(points.map((a) => V(...a)));
    return mesh(g, new T.TubeGeometry(path, steps, r, sides, false), kind, c);
  }
  function hoop(g, k, c, x, y, z, r, t, rot = [pi / 2, 0, 0], segments = 16) {
    return mesh(g, new T.TorusGeometry(r, t, 4, segments), k, c, x, y, z, rot);
  }
  function model(g, id, x, y, z, scale = 1, yaw = 0, ground = true) {
    const f = group(g, id, x, y, z, yaw),
      item = models[id].clone();
    item.scale.multiplyScalar(scale);
    if (ground) item.position.y -= new T.Box3().setFromObject(item).min.y;
    item.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = o.receiveShadow = true;
      }
    });
    f.add(item);
    return f;
  }
  // Only flatten static submeshes in this sector; retain functional anchors.
  function batch(root) {
    root.updateWorldMatrix(true, true);
    const inv = root.matrixWorld.clone().invert(),
      sets = new Map(),
      remove = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      const list = sets.get(o.material) || [];
      const geom = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      geom.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      if (onPack.has(o)) {
        onPack.set(geom, onPack.get(o));
        onPack.delete(o);
      }
      list.push(geom);
      sets.set(o.material, list);
      remove.push(o);
    });
    remove.forEach((o) => {
      o.removeFromParent();
      if (Object.values(m).includes(o.material)) o.geometry.dispose();
    });
    for (const [mat, list] of sets) {
      const obj = new T.Mesh(mergeGeometries(list), mat);
      let offset = 0;
      for (const block of list) {
        if (onPack.has(block)) {
          onPack.get(block)(obj.geometry, offset, block.attributes.position.count);
          onPack.delete(block);
        }
        offset += block.attributes.position.count;
      }
      obj.userData.packed = true;
      obj.name = root.name + '/' + mat.name;
      obj.castShadow = obj.receiveShadow = !mat.isMeshBasicMaterial;
      root.add(obj);
      list.forEach((b) => b.dispose());
    }
    return root;
  }
  return {
    onPack,
    m,
    model,
    box,
    beam,
    mesh,
    orb,
    cyl,
    rope,
    hoop,
    group,
    rand,
    batch,
    lightPoints,
    anchors,
    animated,
    anchor,
  };
}
