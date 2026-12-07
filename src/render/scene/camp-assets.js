import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

// The build rewrites this path to a same-origin immutable URL or an embedded
// GLB. The camp owns the decoded group, including its image bitmaps.
export async function loadCampProps(signal) {
  const response = await fetch('assets/camp/stone-fire-pit.glb', {signal});
  if (!response.ok) throw Error('营地火塘读取失败 (' + response.status + ')');
  const {scene} = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '');
  if (signal?.aborted) {
    disposeCampProps(scene);
    throw signal.reason;
  }
  return scene;
}

export function disposeCampProps(group) {
  const geometries = new Set(), materials = new Set(), textures = new Set(), images = new Set();
  group.traverse(node => {
    if (node.geometry) geometries.add(node.geometry);
    if (node.material) {
      const assigned = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of assigned) materials.add(material);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) {
    if (texture.image?.close) images.add(texture.image);
    texture.dispose();
  }
  for (const image of images) image.close();
}
