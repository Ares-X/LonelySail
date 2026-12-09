import {
  DoubleSide, Frustum, LinearFilter, Matrix3, Matrix4, MirroredRepeatWrapping, NearestFilter, RepeatWrapping, SRGBColorSpace, Vector3
} from 'three';
import { device } from './context.js';
import { DFG_LUT } from './dfg-lut.js';
import { PR } from './programs.js';
import { reflectionTex } from './static-targets.js';
import {
  State, bindTexture, draw, generateMips, linear, makeMesh, makeTexture, renderState, setU, trilinear, vertexLayout, withCommands, writeTexture
} from './gpu.js';

/* The props three.js used to draw: GLB models and the camp's built meshes, lit by three's own physical material. three
   stays as the loader and the matrix maths; its shaders are the frozen GLSL of the baseline, translated (three, three-4 and
   three-5 in tools/webgpu/translate.cjs). This file supplies what WebGLRenderer supplied them: vertex buffers from the
   geometry, a program by the material's features, the lights as WebGLLights computes them, the material's uniforms and maps. */

// The three shader variants the baseline compiled, by what picks them. An attribute with `constant` is not in the geometry
// (the shader declares it, the material has no use for it).
const KINDS = {
  // Vertex colours on a one-sided mesh (the hearth's fallback stones).
  colour:{program:'propColour', state:State.opaqueCulled, attributes:[
    {name:'position', loc:0, size:3}, {name:'normal', loc:1, size:3}, {loc:2, size:2, constant:[0, 0]}, {name:'color', loc:3, size:3}]},
  // Vertex colours on a two-sided mesh whose uv are the camp's metres (the furniture).
  colourUv:{program:'propColourUv', state:State.opaque, attributes:[
    {name:'position', loc:0, size:3}, {name:'normal', loc:1, size:3}, {name:'uv', loc:2, size:2}, {name:'color', loc:3, size:3}]},
  // Base colour, occlusion, normal, roughness and metalness maps on a two-sided mesh with tangents (the stone fire pit).
  mapped:{program:'propMapped', state:State.opaque, attributes:[
    {name:'position', loc:0, size:3}, {name:'normal', loc:1, size:3}, {name:'uv', loc:2, size:2}, {name:'tangent', loc:3, size:4}]}
};
const flippedCulled = renderState({depth:'less-equal', write:true, cull:'front'});
const maps = {map:'mapTransform', aoMap:'aoMapTransform', normalMap:'normalMapTransform', roughnessMap:'roughnessMapTransform', metalnessMap:'metalnessMapTransform'};

// The pipelines of the three variants in the given targets, for startup.
function propPipelines(...targets) {
  return targets.flatMap(to => Object.values(KINDS).map(({program, state, attributes}) => [PR[program], to, vertexLayout(attributes), state]));
}

// The variant a material selects. Anything the baseline never drew is refused rather than drawn wrongly.
function propKind(material) {
  if (Array.isArray(material) || !material.isMeshStandardMaterial || material.transparent) throw Error('Prop material is outside the three variants: ' + material.type);
  if (material.map) {
    if (!(material.aoMap && material.normalMap && material.roughnessMap && material.metalnessMap) || material.vertexColors || material.side !== DoubleSide)
      throw Error('Prop material "' + material.name + '" is not the mapped variant');
    return 'mapped';
  }
  if (!material.vertexColors) throw Error('Prop material "' + material.name + '" has neither maps nor vertex colours');
  return material.side === DoubleSide ? 'colourUv' : 'colour';
}
const propProgram = material => PR[KINDS[propKind(material)].program];

/* ---------------- geometry ---------------- */
const components = ['getX', 'getY', 'getZ', 'getW'];
function pack(geometry, {name, size}) {
  const attribute = geometry.getAttribute(name);
  if (!attribute || attribute.itemSize !== size) throw Error(`Prop geometry has no ${size}-component "${name}"`);
  const data = new Float32Array(attribute.count * size);
  for (let i = 0; i < attribute.count; i++) for (let c = 0; c < size; c++) data[i * size + c] = attribute[components[c]](i);
  return data;
}
const meshes = new WeakMap();
// One mesh per geometry: a buffer for each attribute of the variant, in the geometry's own index order.
function propMesh(geometry, kind) {
  const known = meshes.get(geometry);
  if (known) {
    if (known.kind !== kind) throw Error('A prop geometry is drawn by two variants');
    return known.mesh;
  }
  const attributes = KINDS[kind].attributes.map(a => a.constant ? a : {loc:a.loc, size:a.size, data:pack(geometry, a)});
  // A buffer write covers whole 32-bit words: an odd run of 16-bit indices gets one unused slot (draws take the count from the geometry).
  const indices = geometry.index?.array, odd = indices instanceof Uint16Array && indices.length % 2;
  const mesh = makeMesh(attributes, odd ? Uint16Array.from([...indices, 0]) : indices);
  const owned = [...mesh.buffers.filter((_, i) => !attributes[i].constant), ...mesh.index ? [mesh.index] : []];
  meshes.set(geometry, {kind, mesh});
  geometry.addEventListener('dispose', () => { meshes.delete(geometry); for (const buffer of owned) buffer.destroy(); });
  return mesh;
}

/* ---------------- textures ---------------- */
const gpuTextures = new WeakMap();
const wrap = mode => mode === RepeatWrapping ? 'repeat' : mode === MirroredRepeatWrapping ? 'mirror-repeat' : 'clamp-to-edge';
// A decoded glTF image becomes a texture with its mip chain, in the colour space three read it as.
function propTexture(texture) {
  const known = gpuTextures.get(texture);
  if (known) return known;
  const image = texture.image;
  if (!(image instanceof ImageBitmap)) throw Error('Prop texture "' + texture.name + '" is not a decoded bitmap');
  const mipmapped = texture.generateMipmaps && texture.minFilter !== NearestFilter && texture.minFilter !== LinearFilter;
  const uploaded = makeTexture({label:texture.name || 'prop texture', size:[image.width, image.height], mips:mipmapped, target:true,
    format:texture.colorSpace === SRGBColorSpace ? 'rgba8unorm-srgb' : 'rgba8unorm',
    filter:{...(mipmapped ? trilinear : linear), addressModeU:wrap(texture.wrapS), addressModeV:wrap(texture.wrapT)}});
  device.queue.copyExternalImageToTexture({source:image}, {texture:uploaded.texture}, [image.width, image.height]);
  if (mipmapped) generateMips(uploaded, 'prop mips');
  gpuTextures.set(texture, uploaded);
  texture.addEventListener('dispose', () => { gpuTextures.delete(texture); uploaded.texture.destroy(); });
  return uploaded;
}
const dfgLUT = makeTexture({label:'DFG 表', size:[16, 16], format:'rg16float'});
writeTexture(dfgLUT, DFG_LUT, [16, 16]);

// Buffers and textures of a loaded model, made between frames: mip levels are passes and cannot be drawn inside the scene's.
function prepareProps(root) {
  withCommands(() => root.traverse(node => {
    if (!node.isMesh) return;
    propMesh(node.geometry, propKind(node.material));
    for (const name of Object.keys(maps)) if (node.material[name]) propTexture(node.material[name]);
  }));
}

/* ---------------- lights ---------------- */
// WebGLLights.setup and setupView: colours carry their intensity, directions and positions are in view space.
const origin = new Vector3(), direction = new Vector3(), place = new Vector3();
const scaled = (color, intensity) => [color.r * intensity, color.g * intensity, color.b * intensity];
function gatherLights(lights, view) {
  const gathered = {ambient:[0, 0, 0], directional:[], point:[], hemisphere:[]};
  for (const light of lights) {
    if (light.isAmbientLight) { const [r, g, b] = scaled(light.color, light.intensity); gathered.ambient[0] += r; gathered.ambient[1] += g; gathered.ambient[2] += b; }
    else if (light.isDirectionalLight) {
      direction.setFromMatrixPosition(light.matrixWorld).sub(origin.setFromMatrixPosition(light.target.matrixWorld)).transformDirection(view);
      gathered.directional.push({direction:direction.toArray(), color:scaled(light.color, light.intensity)});
    } else if (light.isPointLight) {
      place.setFromMatrixPosition(light.matrixWorld).applyMatrix4(view);
      gathered.point.push({position:place.toArray(), color:scaled(light.color, light.intensity), distance:light.distance, decay:light.decay});
    } else if (light.isHemisphereLight) {
      direction.setFromMatrixPosition(light.matrixWorld).transformDirection(view);
      gathered.hemisphere.push({direction:direction.toArray(), skyColor:scaled(light.color, light.intensity), groundColor:scaled(light.groundColor, light.intensity)});
    } else throw Error('Unsupported light ' + light.type);
  }
  // The variants were compiled for the camp's rig: the sun and moon, a hemisphere fill, the fire.
  if (gathered.directional.length !== 2 || gathered.point.length !== 1 || gathered.hemisphere.length !== 1)
    throw Error(`The prop shaders take 2 directional, 1 point and 1 hemisphere light, not ${gathered.directional.length}, ${gathered.point.length} and ${gathered.hemisphere.length}`);
  return gathered;
}
function setLights(P, {ambient, directional, point, hemisphere}) {
  setU(P, 'ambientLightColor', ambient);
  directional.forEach((light, i) => { setU(P, `directionalLights[${i}].direction`, light.direction); setU(P, `directionalLights[${i}].color`, light.color); });
  point.forEach((light, i) => { for (const name of ['position', 'color', 'distance', 'decay']) setU(P, `pointLights[${i}].${name}`, light[name]); });
  hemisphere.forEach((light, i) => { for (const name of ['direction', 'skyColor', 'groundColor']) setU(P, `hemisphereLights[${i}].${name}`, light[name]); });
}

/* ---------------- drawing ---------------- */
const frustum = new Frustum(), projectionView = new Matrix4(), modelView = new Matrix4(), normalMatrix = new Matrix3(), point = new Vector3();
// Everything visible under `scene` as three's projectObject collects it: its lights, and the meshes in
// three's opaque order (group order, render order, material, near to far).
function collect(scene, camera) {
  projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projectionView);
  const lights = [], items = [];
  const visit = (object, groupOrder) => {
    if (!object.visible) return;
    if (object.isGroup) groupOrder = object.renderOrder;
    if (object.isLight) lights.push(object);
    else if (object.isMesh) {
      if (object.isSkinnedMesh) throw Error('Skinned props are not drawn: ' + object.name);
      if ((!object.frustumCulled || frustum.intersectsObject(object)) && object.material.visible)
        items.push({object, groupOrder, z:point.setFromMatrixPosition(object.matrixWorld).applyMatrix4(projectionView).z});
    }
    for (const child of object.children) visit(child, groupOrder);
  };
  visit(scene, 0);
  items.sort((a, b) => a.groupOrder - b.groupOrder || a.object.renderOrder - b.object.renderOrder || a.object.material.id - b.object.material.id || a.z - b.z || a.object.id - b.object.id);
  return {lights, items};
}

/* Draws every visible mesh under `scene` as seen by `camera` (three's matrices, set by the caller) into the open pass.
   sky: the voyage's prefiltered sky and its light, {texture, scale, ready, cloudBase, sunDir, moonDir}.
   A material's own scene values (storage, wet, fog, fogColor) are in material.userData.scene. */
function drawProps(scene, camera, sky) {
  scene.updateMatrixWorld();
  const {lights, items} = collect(scene, camera);
  if (!items.length) return;
  const gathered = gatherLights(lights, camera.matrixWorldInverse);
  for (const {object} of items) {
    const {material, geometry} = object, kind = propKind(material), P = propProgram(material), own = material.userData.scene;
    modelView.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
    normalMatrix.getNormalMatrix(modelView);
    setU(P, 'modelMatrix', object.matrixWorld.elements); setU(P, 'modelViewMatrix', modelView.elements); setU(P, 'normalMatrix', normalMatrix.elements);
    setU(P, 'projectionMatrix', camera.projectionMatrix.elements); setU(P, 'viewMatrix', camera.matrixWorldInverse.elements);
    setU(P, 'cameraPosition', point.setFromMatrixPosition(camera.matrixWorld).toArray()); setU(P, 'isOrthographic', 0);
    setLights(P, gathered);
    setU(P, 'diffuse', material.color.toArray()); setU(P, 'emissive', [material.emissive.r, material.emissive.g, material.emissive.b].map(c => c * material.emissiveIntensity));
    setU(P, 'roughness', material.roughness); setU(P, 'metalness', material.metalness); setU(P, 'opacity', material.opacity);
    setU(P, 'sceneStorage', own.storage); setU(P, 'sceneWet', own.wet); setU(P, 'sceneFog', own.fog); setU(P, 'sceneFogColor', own.fogColor);
    setU(P, 'sceneSkyScale', sky.scale); setU(P, 'sceneSkyReady', sky.ready); setU(P, 'uCloudBase', sky.cloudBase);
    setU(P, 'uSceneSunDir', sky.sunDir); setU(P, 'uSceneMoonDir', sky.moonDir);
    bindTexture(P, 'uSkyReflection', reflectionTex); bindTexture(P, 'dfgLUT', dfgLUT);
    if (kind === 'mapped') {
      for (const [name, transform] of Object.entries(maps)) {
        const texture = material[name];
        if (texture.matrixAutoUpdate) texture.updateMatrix();
        setU(P, transform, texture.matrix.elements); bindTexture(P, name, propTexture(texture));
      }
      setU(P, 'aoMapIntensity', material.aoMapIntensity); setU(P, 'normalScale', material.normalScale.toArray());
    }
    // A one-sided mesh whose matrix mirrors it winds the other way, which three answered with frontFace(CW).
    const state = material.side === DoubleSide || object.matrixWorld.determinant() >= 0 ? KINDS[kind].state : flippedCulled;
    const mesh = propMesh(geometry, kind), {start, count: range} = geometry.drawRange, total = geometry.index ? geometry.index.count : geometry.getAttribute('position').count;
    draw(P, mesh, state, start, Math.min(range, total - start));
  }
}

export { drawProps, prepareProps, propPipelines };
