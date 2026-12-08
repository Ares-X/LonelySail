import {loadVoyageGLTF} from './asset-gltf.js';
export {disposeVoyageObject as disposeCampProps} from './asset-gltf.js';

// The build rewrites this path to a same-origin immutable URL or an embedded
// GLB. The camp owns the decoded group, including its image bitmaps.
export const campPropsFile='assets/camp/stone-fire-pit.glb';

export async function loadCampProps(signal) {
  const {scene}=await loadVoyageGLTF(campPropsFile,signal);
  return scene;
}
