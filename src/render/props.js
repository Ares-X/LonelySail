import sceneLabels from '../core/scene-identifiers.js';
import {
  Color, DoubleSide, Frustum, LinearFilter, Matrix3, Matrix4, MirroredRepeatWrapping, NearestFilter, RepeatWrapping, SRGBColorSpace, Vector3
} from 'three';
import { bindShoreWind } from './voyage-uniforms.js';
import { mix3 } from '../core/math.js';
import { weather } from './scene/port/grade.js';
import { COLOR_FORMAT, DEPTH_FORMAT } from './context.js';
import { bindFireShade } from './fire-shade.js';
import { DFG_LUT } from './dfg-lut.js';
import { PR } from './programs.js';
import { coastMaterials, reflectionTex, shadowTex } from './static-targets.js';
import {
  State, bindTexture, destroyAfterSubmit, draw, generateMips, linear, makeMesh, makeTexture, preparePipelines, renderState, sampler, setU, targetFormat, trilinear, uploadImage, vertexLayout, withCommands, writeTexture
} from './gpu.js';

/* The props three.js used to draw: GLB models and the camp's built meshes, lit by three's own physical material. three
   stays as the loader, the animation mixer and the matrix maths; its shaders are the frozen GLSL of the baseline, translated
   (three, three-4 and three-5 in tools/webgpu/translate.cjs; the cargo's and the turtle's three-cargo-* and three-turtle, which the
   inventory never drew, exported from the baseline in a forced state by tools/webgpu/export-forced.cjs). This file supplies what
   WebGLRenderer supplied them: vertex buffers from the geometry, a program by the material's features, the lights as WebGLLights
   computes them, the material's uniforms and maps, the bones of a skinned mesh, and the opaque and transparent draw orders. */

// The shader variants the baseline compiled, by what picks them. An attribute with `constant` is not in the geometry
// (the shader declares it, the material has no use for it).
const POSITION = {name:'position', loc:0, size:3}, NORMAL = {name:'normal', loc:1, size:3}, UV = {name:'uv', loc:2, size:2}, COLOUR = {name:'color', loc:3, size:3};
const KINDS = {
  shore:{program:'shore',state:State.opaque,attributes:[POSITION,NORMAL,{name:'surface',loc:2,size:4},COLOUR,{name:'woodUV',loc:4,size:2}]},
  pineEdge:{program:'pineEdge',state:State.opaque,attributes:[POSITION,NORMAL,{name:'socket',loc:2,size:4},{...COLOUR,size:4}]},
  // Vertex colours on a one-sided mesh (the hearth's fallback stones).
  colour:{program:'propColour', state:State.opaqueCulled, attributes:[POSITION, NORMAL, {loc:2, size:2, constant:[0, 0]}, COLOUR]},
  // Vertex colours on a two-sided mesh whose uv are the camp's metres (the furniture).
  colourUv:{program:'propColourUv', state:State.opaque, attributes:[POSITION, NORMAL, UV, COLOUR]},
  // Base colour, occlusion, normal, roughness and metalness maps on a two-sided mesh with tangents (the stone fire pit).
  mapped:{program:'propMapped', state:State.opaque, attributes:[POSITION, NORMAL, UV, {name:'tangent', loc:3, size:4}]},
  // The cargo's two-sided glTF materials, by their maps (the letters of the program: tools/webgpu/export-forced.cjs).
  cargoMt:{program:'cargoMt', state:State.opaque, attributes:[POSITION, NORMAL, UV]},
  cargoMa:{program:'cargoMa', state:State.opaque, attributes:[POSITION, NORMAL, UV]},
  cargoMnrx:{program:'cargoMnrx', state:State.opaque, attributes:[POSITION, NORMAL, UV]},
  cargoManc:{program:'cargoManc', state:State.opaque, attributes:[POSITION, NORMAL, UV, COLOUR]},
  cargoManrx:{program:'cargoManrx', state:State.opaque, attributes:[POSITION, NORMAL, UV]},
  cargoManrxc:{program:'cargoManrxc', state:State.opaque, attributes:[POSITION, NORMAL, UV, COLOUR]},
  // The sea turtle: one-sided, skinned (four bones a vertex).
  turtle:{program:'turtle', state:State.opaqueCulled, attributes:[POSITION, NORMAL, UV, {name:'skinIndex', loc:3, size:4}, {name:'skinWeight', loc:4, size:4}]},
  // The soft patches under the small cargo: alpha over what is drawn, no depth write (a transparent material).
  contact:{program:'cargoContact', attributes:[POSITION, {loc:1, size:3, constant:[0, 0, 0]}, {loc:2, size:2, constant:[0, 0]}, {name:'contactOpacity', loc:3, size:1}],
    state:renderState({depth:'less-equal', blend:{color:{srcFactor:'src-alpha', dstFactor:'one-minus-src-alpha'}, alpha:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}}})}
};
// What picks a variant: the maps (m base colour, a occlusion, n normal, r roughness, x metalness), c vertex colours, t alpha test,
// D two-sided or F one-sided, g tangents, s skinned, p MeshPhysicalMaterial (index of refraction and specular, nothing else).
const VARIANTS = {cF:'colour', cD:'colourUv', manrxDg:'mapped', mtD:'cargoMt', maDp:'cargoMa', mnrxD:'cargoMnrx', mancDp:'cargoManc', manrxD:'cargoManrx',
  manrxcDp:'cargoManrxc', mnrxFsp:'turtle'};
const flippedCulled = renderState({depth:'less-equal', write:true, cull:'front'});
const maps = {map:'mapTransform', aoMap:'aoMapTransform', normalMap:'normalMapTransform', roughnessMap:'roughnessMapTransform', metalnessMap:'metalnessMapTransform'};

// The pipelines of the camp's three variants in the given targets, for startup. The cargo's and the turtle's compile when their
// models load (prepareProps).
function propPipelines(...targets) {
  const variants=targets.flatMap(to => ['colour', 'colourUv', 'pineEdge', 'mapped', 'shore'].map(name => [PR[KINDS[name].program], to, vertexLayout(KINDS[name].attributes), KINDS[name].state]));
  return [...variants,[PR.portShadow,shadowTarget,vertexLayout(KINDS.shore.attributes),State.caster]];
}

// The variant a mesh selects. Anything the baseline never drew is refused rather than drawn wrongly.
const mapLetters = [['map', 'm'], ['aoMap', 'a'], ['normalMap', 'n'], ['roughnessMap', 'r'], ['metalnessMap', 'x']];
function propKind({material, geometry, isSkinnedMesh}) {
  if (Array.isArray(material)) throw Error('A prop mesh with several materials is outside the variants');
  if (geometry.hasAttribute('socket')) return 'pineEdge';
  if (geometry.hasAttribute('surface')) return 'shore';
  if (material.isMeshBasicMaterial && material.transparent) return 'contact';
  if (!material.isMeshStandardMaterial || material.transparent) throw Error('Prop material is outside the three variants: ' + material.type);
  const key = mapLetters.filter(([name]) => material[name]).map(([, letter]) => letter).join('') + (material.vertexColors ? 'c' : '') + (material.alphaTest > 0 ? 't' : '') +
    (material.side === DoubleSide ? 'D' : 'F') + (geometry.getAttribute('tangent') ? 'g' : '') + (isSkinnedMesh ? 's' : '') + (material.isMeshPhysicalMaterial ? 'p' : '');
  if (material.clearcoat > 0 || material.sheen > 0 || material.transmission > 0 || material.iridescence > 0 || material.anisotropy > 0 || material.dispersion > 0)
    throw Error(`Prop material "${material.name}" has a layer the baseline's variants do not`);
  if (!VARIANTS[key]) throw Error(`Prop material "${material.name}" (${key}) is outside the variants the baseline compiled`);
  return VARIANTS[key];
}

/* ---------------- geometry ---------------- */
const components = ['getX', 'getY', 'getZ', 'getW'];
function pack(geometry, {name, size}) {
  const attribute = geometry.getAttribute(name);
  if (!attribute || attribute.itemSize !== size) throw Error(`Prop geometry has no ${size}-component "${name}"`);
  // Shore meshes already store each attribute as a tightly packed array. The GPU
  // upload copies it, so there is no need to unpack millions of components first.
  if (!attribute.isInterleavedBufferAttribute && !attribute.normalized && attribute.array instanceof Float32Array) return attribute.array;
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
  geometry.addEventListener('dispose', () => { meshes.delete(geometry); for (const buffer of owned) destroyAfterSubmit(buffer); });
  return mesh;
}

/* ---------------- textures ---------------- */
const gpuTextures = new WeakMap();
const wrap = mode => mode === RepeatWrapping ? 'repeat' : mode === MirroredRepeatWrapping ? 'mirror-repeat' : 'clamp-to-edge';
const textureFilter = (texture, filter) => ({...filter,addressModeU:wrap(texture.wrapS),addressModeV:wrap(texture.wrapT)});
function setPropMinMip(texture, lodMinClamp) {
  gpuTextures.get(texture).sampler=sampler({...textureFilter(texture,trilinear),lodMinClamp});
}
// A decoded glTF image becomes a texture with its mip chain, in the colour space three read it as.
function propTexture(texture) {
  const known = gpuTextures.get(texture);
  if (known) return known;
  const image = texture.image;
  if (texture.isCanvasTexture) {
    const size=[image.width,image.height];
    const rgba=image.getContext('2d').getImageData(0,0,...size).data;
    const uploaded=makeTexture({label:sceneLabels["pier-contact-shadow"],size,format:'r8unorm',filter:linear});
    const mask=new Uint8Array(size[0]*size[1]);
    for(let i=0;i<mask.length;i++)mask[i]=rgba[i*4];
    writeTexture(uploaded,mask,size);
    gpuTextures.set(texture,uploaded);
    texture.addEventListener('dispose',()=>{gpuTextures.delete(texture);destroyAfterSubmit(uploaded.texture);});
    return uploaded;
  }
  if (!(image instanceof ImageBitmap)) throw Error('Prop texture "' + texture.name + '" is not a decoded bitmap');
  const mipmapped = texture.generateMipmaps && texture.minFilter !== NearestFilter && texture.minFilter !== LinearFilter;
  const uploaded = makeTexture({label:texture.name || 'prop texture', size:[image.width, image.height], mips:mipmapped, target:true,
    format:texture.colorSpace === SRGBColorSpace ? 'rgba8unorm-srgb' : 'rgba8unorm',
    filter:textureFilter(texture,mipmapped ? trilinear : linear)});
  uploadImage(uploaded, image);
  if (mipmapped) generateMips(uploaded, 'prop mips');
  gpuTextures.set(texture, uploaded);
  texture.addEventListener('dispose', () => { gpuTextures.delete(texture); destroyAfterSubmit(uploaded.texture); });
  return uploaded;
}
const dfgLUT = makeTexture({label:sceneLabels["dfg-lookup-table"], size:[16, 16], format:'rg16float'});
writeTexture(dfgLUT, DFG_LUT, [16, 16]);

// The targets the props draw into: the shaded image (one sample or four) and the mirror, which has the first, and the works' shadow.
const imageTargets = [targetFormat([COLOR_FORMAT], DEPTH_FORMAT), targetFormat([COLOR_FORMAT], DEPTH_FORMAT, 4)], shadowTarget = targetFormat([], DEPTH_FORMAT);
// Buffers, textures and pipelines of a loaded model, made between frames: mip levels are passes and cannot be drawn inside the scene's.
function prepareProps(root) {
  const uses = new Map();
  withCommands(() => root.traverse(node => {
    if (!node.isMesh) return;
    const kind = propKind(node), mesh = propMesh(node.geometry, kind), {program, state} = KINDS[kind];
    for (const name of Object.keys(maps)) if (node.material[name]) propTexture(node.material[name]);
    for (const to of imageTargets) uses.set(`${program}|${mesh.key}|${to.key}`, [PR[program], to, mesh, state]);
    if (kind.startsWith('cargo')) uses.set(`cargoDepth|${mesh.key}`, [PR.cargoDepth, shadowTarget, mesh, State.caster]);
  }));
  preparePipelines([...uses.values()]);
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
      const horizonBias = light.userData.horizonBias.map(c => c * light.intensity);
      gathered.hemisphere.push({horizonBias, skyColor:scaled(light.color, light.intensity), groundColor:scaled(light.groundColor, light.intensity)});
    } else throw Error('Unsupported light ' + light.type);
  }
  // The variants were compiled for the rig of the camp, the cargo and the turtle: the sun and moon, a hemisphere fill, and one
  // point light (the fire, the lantern). The turtle out at sea has none, which three compiled a program without; a light of no colour adds nothing.
  if (!gathered.point.length) gathered.point.push({position:[0, 0, 0], color:[0, 0, 0], distance:0, decay:2});
  if (gathered.directional.length !== 2 || gathered.point.length !== 1 || gathered.hemisphere.length !== 1)
    throw Error(`The prop shaders take 2 directional, 1 point and 1 hemisphere light, not ${gathered.directional.length}, ${gathered.point.length} and ${gathered.hemisphere.length}`);
  return gathered;
}
function setLights(P, {ambient, directional, point, hemisphere}) {
  setU(P, 'ambientLightColor', ambient);
  directional.forEach((light, i) => { setU(P, `directionalLights[${i}].direction`, light.direction); setU(P, `directionalLights[${i}].color`, light.color); });
  point.forEach((light, i) => { for (const name of ['position', 'color', 'distance', 'decay']) setU(P, `pointLights[${i}].${name}`, light[name]); });
  hemisphere.forEach((light, i) => { for (const name of ['horizonBias', 'skyColor', 'groundColor']) setU(P, `hemisphereLights[${i}].${name}`, light[name]); });
}

/* ---------------- drawing ---------------- */
const frustum = new Frustum(), projectionView = new Matrix4(), modelView = new Matrix4(), normalMatrix = new Matrix3(), point = new Vector3();
// Everything visible under `scene` as three's projectObject collects it: its lights, and the meshes in three's order: the opaque
// ones by group order, render order, material and near to far, then the transparent ones by group order, render order and far to near.
function collect(scene, camera) {
  projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projectionView);
  const lights = [], opaque = [], transparent = [];
  const visit = (object, groupOrder) => {
    if (!object.visible) return;
    if (object.isGroup) groupOrder = object.renderOrder;
    if (object.isLight) lights.push(object);
    else if (object.isMesh && (!object.frustumCulled || frustum.intersectsObject(object)) && object.material.visible)
      (object.material.transparent ? transparent : opaque).push({object, groupOrder, z:point.setFromMatrixPosition(object.matrixWorld).applyMatrix4(projectionView).z});
    for (const child of object.children) visit(child, groupOrder);
  };
  visit(scene, 0);
  opaque.sort((a, b) => a.groupOrder - b.groupOrder || a.object.renderOrder - b.object.renderOrder || a.object.material.id - b.object.material.id || a.z - b.z || a.object.id - b.object.id);
  transparent.sort((a, b) => a.groupOrder - b.groupOrder || a.object.renderOrder - b.object.renderOrder || b.z - a.z || a.object.id - b.object.id);
  return {lights, items:[...opaque, ...transparent]};
}

// The bones of a skinned mesh as a texture, four texels a matrix: three's own array (padded to the square it samples), uploaded each draw.
const boneTextures = new WeakMap();
function boneTexture(skeleton) {
  if (!skeleton.boneTexture) skeleton.computeBoneTexture();
  skeleton.update();
  const {data, width} = skeleton.boneTexture.image;
  let texture = boneTextures.get(skeleton);
  if (!texture) {
    texture = makeTexture({label:'bones', size:[width, width], format:'rgba32float'});
    boneTextures.set(skeleton, texture);
    skeleton.boneTexture.addEventListener('dispose', () => { boneTextures.delete(skeleton); destroyAfterSubmit(texture.texture); });
  }
  writeTexture(texture, data, [width, width]);
  return texture;
}

const rain=weather.rain;
const overcast={
  upper:scaled(new Color(rain.hemi),rain.fill), lower:scaled(new Color(rain.ground),rain.fill),
  key:scaled(new Color(rain.key),rain.sun)
};
// The fish on the camp's grate: how far each flank is done, the grate's gap along the body, and 1 for a fish.
const UNCOOKED=[0,0,0,0];
// The cargo programs have one point-light slot. Pick the closest real
// lantern per load, in berth coordinates, even in the reflected camera.
function quayLight(P, object, camera, shore, gathered) {
  const [x,z]=shore.offset, lamps=shore.quayLights;
  place.setFromMatrixPosition(object.matrixWorld);
  let near=Infinity, index=0;
  for(let i=0;i<lamps.length;i+=4) {
    const d=(place.x-x-lamps[i])**2+(place.z-z-lamps[i+2])**2;
    if(d<near){near=d;index=i;}
  }
  const power=shore.lamp*lamps[index+3]*1.26;
  place.set(x+lamps[index],lamps[index+1],z+lamps[index+2]).applyMatrix4(camera.matrixWorldInverse);
  setU(P,'pointLights[0].position',place.toArray());
  setU(P,'pointLights[0].color',[power,power*.49,power*.21]);
  const storm=shore.night*shore.wet;
  setU(P,'hemisphereLights[0].skyColor',mix3(gathered.hemisphere[0].skyColor,overcast.upper,storm));
}
// What stands on a beach is lit from below by the sand about it, in the light of the sky and the sun, and not by the sea.
function sandLight(P,{sunDir,moonDir},{directional:[sun,moon],hemisphere:[{skyColor}]},[r,g,b,open]) {
  const high=open*Math.max(0,sunDir[1]), moonHigh=open*Math.max(0,moonDir[1]);
  setU(P,'hemisphereLights[0].groundColor',[r,g,b].map((share,i)=>share*1.3*(skyColor[i]+high*sun.color[i]+moonHigh*moon.color[i])));
}
function drawProp(object, camera, sky, gathered) {
  const {material, geometry} = object, kind = propKind(object), P = PR[KINDS[kind].program], own = material.userData.scene;
  modelView.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
  normalMatrix.getNormalMatrix(modelView);
  setU(P, 'modelMatrix', object.matrixWorld.elements); setU(P, 'modelViewMatrix', modelView.elements); setU(P, 'normalMatrix', normalMatrix.elements);
  setU(P, 'projectionMatrix', camera.projectionMatrix.elements); setU(P, 'viewMatrix', camera.matrixWorldInverse.elements);
  setU(P, 'cameraPosition', point.setFromMatrixPosition(camera.matrixWorld).toArray()); setU(P, 'isOrthographic', 0);
  setU(P, 'sceneStorage', own.storage); setU(P, 'sceneWet', own.wet); setU(P, 'sceneFog', own.fog); setU(P, 'sceneFogColor', own.fogColor);
  if(P.u.uHandLamp)setU(P,'uHandLamp',own.lantern);
  if(P.u.uCoals)setU(P,'uCoals',own.coals);
  if(P.u.uHearth)bindFireShade(P);
  if(kind==='pineEdge'||kind==='colourUv')bindTexture(P,'uWood',coastMaterials.wood);
  if(kind==='pineEdge'){
    bindShoreWind(P);
    setU(P,'uFootsteps',own.steps);
  }else if(kind==='colourUv'){
    setU(P,'uCanvasAir',own.air);
    setU(P,'uRoast',object.userData.roast??UNCOOKED);
  }
  if (kind==='shore') {
    const storm=own.wet*own.night;
    setU(P,'uHaze',rain.haze);
    setU(P,'uSunDir',sky.sunDir);
    setU(P,'uSun',gathered.directional[0].color);
    setU(P,'uMoonDir',own.moonDir);
    setU(P,'uMoon',mix3(gathered.directional[1].color,overcast.key,storm));
    setU(P,'uSky',mix3(gathered.hemisphere[0].skyColor,overcast.upper,storm));
    setU(P,'uGround',mix3(gathered.hemisphere[0].groundColor,overcast.lower,storm));
    setU(P,'uNight',own.night);
    setU(P,'uLamp',own.lamp);
    setU(P,'uLights',own.lights);
    setU(P,'uTime',own.time);
    bindPortWind(P,own);
    setU(P,'uDeckY',own.deckY);
    setU(P,'uMirror',own.reflecting?-1:own.reflection?1:0);
    setU(P,'uCasts',[+!!own.key,+!!own.point]);
    bindTexture(P,'uKeyDepth',own.key?.map??shadowTex);
    bindTexture(P,'uLampDepth',own.point?.map??shadowTex);
    if(own.key)setU(P,'uKeyVP',own.key.matrices);
    if(own.point)setU(P,'uLampVP',own.point.matrices);
    bindTexture(P,'uWood',coastMaterials.wood);
    bindTexture(P,'uCoastSurface',coastMaterials.texture);
    bindTexture(P,'uHall',own.hall?.texture??coastMaterials.texture);
    bindTexture(P,'uBoardMirror',own.reflection||reflectionTex);
    setU(P,'uInhabitants',+!!own.crew);
    setU(P,'uContactAt',own.contactAt || [0,0,0]);
    bindTexture(P,'uFootprint',own.contact?propTexture(own.contact):reflectionTex);
    if(own.crew) {
      setU(P,'uFeet',own.crew.feet);
    }
  } else if (kind !== 'contact') {
    setLights(P, gathered);
    if(own.sand)sandLight(P,sky,gathered,own.sand);
    if(object.userData.quay)quayLight(P,object,camera,own.shore,gathered);
    setU(P, 'diffuse', material.color.toArray()); setU(P, 'emissive', [material.emissive.r, material.emissive.g, material.emissive.b].map(c => c * material.emissiveIntensity));
    setU(P, 'roughness', material.roughness); setU(P, 'metalness', material.metalness); setU(P, 'opacity', material.opacity); setU(P, 'alphaTest', material.alphaTest);
    if (material.isMeshPhysicalMaterial) { setU(P, 'ior', material.ior); setU(P, 'specularIntensity', material.specularIntensity); setU(P, 'specularColor', material.specularColor.toArray()); }
    setU(P, 'sceneSkyScale', sky.scale); setU(P, 'sceneSkyReady', sky.ready); setU(P, 'uCloudBase', sky.cloudBase);
    setU(P, 'uSceneSunDir', sky.sunDir); setU(P, 'uSceneMoonDir', sky.moonDir);
    bindTexture(P, 'uSkyReflection', reflectionTex); bindTexture(P, 'dfgLUT', dfgLUT);
    for (const [name, transform] of Object.entries(maps)) {
      const texture = material[name];
      if (!texture) continue;
      if (texture.matrixAutoUpdate) texture.updateMatrix();
      setU(P, transform, texture.matrix.elements); bindTexture(P, name, propTexture(texture));
    }
    setU(P, 'aoMapIntensity', material.aoMapIntensity); setU(P, 'normalScale', material.normalScale.toArray());
    // The cargo reads the voyage's own two shadow layers.
    if (own.shadow) {
      const fit = own.shadow();
      bindTexture(P, 'uBoatShadow', fit.shadow);
      setU(P, 'uLightVP', fit.vessel); setU(P, 'uWorksLightVP', fit.works); setU(P, 'uWorksReady', fit.ready); setU(P, 'uWorksTexel', fit.texel); setU(P, 'uWorksDepth', fit.depth);
    }
    for (const name in own.uniforms) setU(P, name, own.uniforms[name]);
    if (object.isSkinnedMesh) {
      setU(P, 'bindMatrix', object.bindMatrix.elements); setU(P, 'bindMatrixInverse', object.bindMatrixInverse.elements);
      bindTexture(P, 'boneTexture', boneTexture(object.skeleton));
    }
  }
  // A one-sided mesh whose matrix mirrors it winds the other way, which three answered with frontFace(CW).
  const state = material.side === DoubleSide || object.matrixWorld.determinant() >= 0 ? KINDS[kind].state : flippedCulled;
  const mesh = propMesh(geometry, kind), {start, count: range} = geometry.drawRange, total = geometry.index ? geometry.index.count : geometry.getAttribute('position').count;
  const blocks=geometry.userData.shoreBlocks;
  if(!blocks)return draw(P, mesh, state, start, Math.min(range, total - start));
  // Cull in berth coordinates, independently for the main view and each
  // reflection. Keep neighbouring visible blocks in the same submission.
  frustum.setFromProjectionMatrix(projectionView.multiplyMatrices(camera.projectionMatrix,modelView));
  let first=0, end=0;
  for(const block of blocks) {
    if(!frustum.intersectsBox(block.bounds)) {
      if(end>first)draw(P, mesh, state, first, end-first);
      first=block.end;
    }
    end=block.end;
  }
  if(end>first)draw(P, mesh, state, first, end-first);
}

/* Draws every visible mesh under `scene` as seen by `camera` (three's matrices, set by the caller) into the open pass.
   sky: the voyage's prefiltered sky and its light, {texture, scale, ready, cloudBase, sunDir, moonDir}.
   A material's own values are in material.userData.scene: storage, wet, fog and fogColor of the weather there, and optionally
   shadow() (the voyage's shadow layers: {shadow, vessel, works, ready, texel, depth}) and uniforms (more values by name). */
function drawProps(scene, camera, sky, reflecting) {
  scene.updateMatrixWorld();
  const {lights, items} = collect(scene, camera);
  if (!items.length) return;
  const gathered = gatherLights(lights, camera.matrixWorldInverse);
  for (const {object} of items) {
    const look=object.material.userData.scene;
    if (!reflecting || look===reflecting || (object.userData.quay && look.shore===reflecting)) drawProp(object, camera, sky, gathered);
  }
}

// Port vertices and the light cameras are already in berth coordinates.
const identity=new Matrix4();
function bindPortWind(P,look) {
  setU(P,'uWindTime',look.time);
  if(look.crew)setU(P,'uPose',look.crew.poses);
  if(look.dory)setU(P,'uDory',look.dory.pose.elements);
  setU(P,'uOffset',look.offset);
  bindShoreWind(P,look.walkTime);
}
export function castShoreDepth(shore,vp,first) {
  const geometry=shore.caster, P=PR.portShadow;
  bindPortWind(P,shore);
  setU(P,'projectionMatrix',vp);
  setU(P,'modelViewMatrix',identity.elements);
  draw(P,propMesh(geometry,'shore'),State.caster,first,geometry.index.count-first);
}

// The meshes under `root` into a shadow map seen through `lightVP`: depth only, from their positions alone.
function drawPropShadows(root, lightVP) {
  const P = PR.cargoDepth;
  setU(P, 'projectionMatrix', lightVP);
  const visit = object => {
    if (!object.visible) return;
    if (object.isMesh) {
      const {geometry} = object, {start, count: range} = geometry.drawRange, total = geometry.index ? geometry.index.count : geometry.getAttribute('position').count;
      setU(P, 'modelViewMatrix', object.matrixWorld.elements);
      draw(P, propMesh(geometry, propKind(object)), State.caster, start, Math.min(range, total - start));
    }
    for (const child of object.children) visit(child);
  };
  visit(root);
}

export { propTexture, setPropMinMip, drawProps, drawPropShadows, prepareProps, propPipelines };
