import en from './scene-labels.en.js';
import zh from './scene-labels.zh.js';

const englishByOriginal=new Map(Object.keys(zh).map(key=>[zh[key],en[key]]));

// Diagnostics may display older renderer identifiers; the scene graph and its
// existing tooling still keep the exact original names.
export function englishSceneLabel(original) {
  return englishByOriginal.get(original) ?? original;
}
