import { createParts, seeded } from '../../../src/render/scene/port/kit.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export { V, pi, seeded } from '../../../src/render/scene/port/kit.js';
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
  const parts=createParts(m,rand), {group}=parts;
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
    ...parts,
    batch,
    lightPoints,
    animated,
  };
}
