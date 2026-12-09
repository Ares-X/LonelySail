// Harbour scene in the voyage frame graph. The game owns the context,
// FBO, textures, uniform values and VBOs. Three owns its program, VAOs and scene.
import {
  BufferGeometry, DoubleSide, GLSL3, GLBufferAttribute, LessEqualDepth, Matrix4, Mesh,
  NoBlending, NoToneMapping, PerspectiveCamera, RawShaderMaterial, REVISION,
  Scene, Sphere, Vector3, WebGLRenderer
} from 'three';
import {PREC} from '../../shaders/sky.js';
import {campScene} from './camp.js';
import {harbourCargoScene} from './harbour-cargo.js';
import {createVoyageSkyRig,updateVoyageSky} from './scene-material.js';
import {seaTurtleScene} from './sea-turtle.js';
export {disposeVoyageObject,loadVoyageGLTF,loadVoyageSolid} from './asset-gltf.js';

const attributes = [['aPos',3], ['aNor',3], ['aCol',3], ['aMat',1]];
const shaderBody = source => source.replace(/^\s*#version 300 es\s*\n/, '');

function borrowGeometry(gl, source) {
  const geometry = new BufferGeometry();
  for (let i=0; i<attributes.length; i++) {
    const [name, size] = attributes[i];
    if (!source.bufs[i]) throw Error('Missing port mesh attribute ' + name);
    geometry.setAttribute(name, new GLBufferAttribute(source.bufs[i], gl.FLOAT, size, 4, source.count));
  }
  // These shaders use their own attribute names. Specify the range directly so
  // the renderer never needs a second copy of positions or a CPU bounding box.
  geometry.setDrawRange(0, source.count);
  geometry.boundingSphere = new Sphere(new Vector3(), Infinity);
  return geometry;
}

function opaquePassState(gl, framebuffer, width, height, mirrored) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.viewport(0, 0, width, height);
  gl.colorMask(true,true,true,true);
  gl.depthMask(true);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.disable(gl.CULL_FACE);
  gl.disable(gl.BLEND);
  gl.frontFace(gl.CCW);
  gl.activeTexture(gl.TEXTURE0);
  gl.clearColor(0,0,0,mirrored ? 0 : 1);
}

// The colour pass and the sun shadow share the scene and its instances. The shadow
// swaps in a depth-only fragment and takes the fitted light from the game.
export function createHarbourRenderer({canvas, gl, vertexShader, fragmentShader, depthFragmentShader, meshes, initializeProgram, initializeDepthProgram, cargoShadows, skyProbe}) {
  if (gl.canvas !== canvas) throw Error('The harbour must share the voyage canvas and WebGL2 context');
  // Creating a renderer initializes placeholder textures on the active texture
  // unit. Capture those startup bindings once, before the first voyage frame.
  const active = gl.getParameter(gl.ACTIVE_TEXTURE);
  gl.activeTexture(gl.TEXTURE0);
  const bindings = [
    [gl.TEXTURE_2D, gl.TEXTURE_BINDING_2D], [gl.TEXTURE_CUBE_MAP, gl.TEXTURE_BINDING_CUBE_MAP],
    [gl.TEXTURE_2D_ARRAY, gl.TEXTURE_BINDING_2D_ARRAY], [gl.TEXTURE_3D, gl.TEXTURE_BINDING_3D]
  ].map(([target, binding]) => [target, gl.getParameter(binding)]);
  const previousProgram = gl.getParameter(gl.CURRENT_PROGRAM);
  const previousVAO = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
  const previousArray = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
  const previousRead = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
  const previousDraw = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
  const viewport = gl.getParameter(gl.VIEWPORT);
  let renderer, material, shader, depthMaterial, depthShader, cargoDepthMaterial, disposed = false;
  const geometries = new Map(), instances = new Map(), visible = [];
  const scene = new Scene(), camera = new PerspectiveCamera();
  const waterReflection = new Matrix4().makeScale(1,-1,1), mirrorLens = new Matrix4();
  camera.matrixAutoUpdate = false;
  camera.matrixWorldAutoUpdate = false;
  scene.name = 'Harbour';
  let camp,cargo,turtle,skyRig;
  // The program record of the pass in progress: its uniforms take each object's pose.
  let writeObject, current = null;
  const warmGeometry = new BufferGeometry();

  function dispose() {
    if (disposed) return;
    disposed = true;
    cargoDepthMaterial?.dispose();
    for (const geometry of geometries.values()) {
      // WebGLAttributes.remove deletes a GLBufferAttribute's GL buffer too.
      // Detach the borrowed attributes before releasing Three's own VAO.
      for (const [name] of attributes) geometry.deleteAttribute(name);
      geometry.dispose();
    }
    camp?.release();
    cargo?.release();
    turtle?.release();
    geometries.clear();
    instances.clear();
    visible.length = 0;
    scene.clear();
    warmGeometry.dispose();
    material?.dispose();
    depthMaterial?.dispose();
    renderer?.dispose();
  }

  try {
    renderer = new WebGLRenderer({canvas,context:gl,antialias:false});
    skyRig=createVoyageSkyRig(scene);
    camp=campScene(scene,renderer);
    cargo=harbourCargoScene(scene,renderer,cargoShadows);
    turtle=seaTurtleScene(scene,renderer);
    renderer.autoClear = false;
    renderer.sortObjects = false;
    renderer.toneMapping = NoToneMapping;
    renderer.debug.onShaderError = (ctx, program, vs, fs) => {
      throw Error([ctx.getProgramInfoLog(program), ctx.getShaderInfoLog(vs), ctx.getShaderInfoLog(fs)].filter(Boolean).join('\n'));
    };
    material = new RawShaderMaterial({
      glslVersion:GLSL3, vertexShader:shaderBody(vertexShader), fragmentShader:shaderBody(fragmentShader),
      uniforms:{}, side:DoubleSide, depthTest:true, depthWrite:true, depthFunc:LessEqualDepth,
      blending:NoBlending, toneMapped:false
    });
    material.defaultAttributeValues = {aSleeveUV:[0,0], aBatten:[0,0]};
    // An empty BufferGeometry has no drawable range. Three still prepares its
    // linked program before the public onAfterRender callback. Capture it once
    // so the voyage can bind the same lighting and shadow maps on each pass.
    const warm = new Mesh(warmGeometry,material);
    warm.frustumCulled = false;
    warm.onAfterRender = () => {
      const program = gl.getParameter(gl.CURRENT_PROGRAM);
      if (!program || !gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('Three port program failed to link');
      shader = initializeProgram(program);
    };
    scene.add(warm);
    renderer.render(scene,camera);
    scene.remove(warm);
    if (!shader?.p || renderer.info.render.calls !== 0) throw Error('Three harbour shader preparation failed');
    depthMaterial = new RawShaderMaterial({
      glslVersion:GLSL3, vertexShader:shaderBody(vertexShader), fragmentShader:shaderBody(depthFragmentShader),
      uniforms:{}, side:DoubleSide, depthTest:true, depthWrite:true, depthFunc:LessEqualDepth,
      blending:NoBlending, toneMapped:false
    });
    depthMaterial.defaultAttributeValues = {aSleeveUV:[0,0], aBatten:[0,0]};
    const warmDepth = new Mesh(warmGeometry,depthMaterial);
    warmDepth.frustumCulled = false;
    warmDepth.onAfterRender = () => {
      const program = gl.getParameter(gl.CURRENT_PROGRAM);
      if (!program || !gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('Three harbour depth program failed to link');
      depthShader = initializeDepthProgram(program);
    };
    scene.add(warmDepth);
    renderer.render(scene,camera);
    scene.remove(warmDepth);
    if (!depthShader?.p || renderer.info.render.calls !== 0) throw Error('Three harbour depth shader preparation failed');
    // The GLTF cargo keeps its own vertex buffers. Three's camera carries the
    // same fitted light, so its model matrices need no second set of uniforms.
    cargoDepthMaterial = new RawShaderMaterial({
      glslVersion:GLSL3, vertexShader:shaderBody(PREC+`in vec3 position;
        uniform mat4 modelViewMatrix, projectionMatrix;
        void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`),
      fragmentShader:shaderBody(PREC+'void main(){}'),
      uniforms:{}, side:DoubleSide, depthTest:true, depthWrite:true, depthFunc:LessEqualDepth,
      blending:NoBlending, toneMapped:false
    });
    for (const source of meshes) geometries.set(source, borrowGeometry(gl,source));
    renderer.sortObjects = true;
  } catch (error) {
    dispose();
    throw error;
  } finally {
    gl.activeTexture(gl.TEXTURE0);
    for (const [target, value] of bindings) gl.bindTexture(target,value);
    gl.activeTexture(active);
    gl.bindVertexArray(previousVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER,previousArray);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,previousRead);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,previousDraw);
    gl.viewport(...viewport);
    gl.useProgram(previousProgram);
  }

  const drawCounts = {main:0, mirror:0}, passCounts = {main:0, mirror:0};
  const readCounts = counts => Object.freeze({
    get main() { return counts.main; }, get mirror() { return counts.mirror; }
  });

  function prepareScene(objects) {
    for (const node of visible) node.visible = false;
    visible.length = 0;
    for (let i = 0; i < objects.length; i++) {
      const record = objects[i];
      if (record.key == null) throw Error('Harbour instance has no persistent key');
      let geometry = geometries.get(record.mesh);
      if (!geometry) {
        // Salvage cargo is built by the game when it first reaches this rack.
        geometry = borrowGeometry(gl,record.mesh);
        geometries.set(record.mesh,geometry);
      }
      let instance = instances.get(record.key);
      if (!instance) {
        const node = new Mesh(geometry,material);
        node.frustumCulled = false; // the voyage culler already selected the pass
        node.matrixAutoUpdate = false;
        node.visible = false;
        instance = {node,record};
        node.onBeforeRender = () => writeObject(current,instance.record);
        node.name = record.name || record.kind || (typeof record.key === 'string' ? record.key : 'Harbour prop');
        instances.set(record.key,instance);
        scene.add(node);
      }
      const {node} = instance;
      if (node.visible) throw Error('Duplicate harbour instance in a pass');
      instance.record = record;
      node.geometry = geometry;
      node.matrix.fromArray(record.model);
      node.matrixWorldNeedsUpdate = true;
      node.renderOrder = i;
      node.visible = true;
      visible.push(node);
    }
  }

  return {
    renderer, scene, camera, camp, cargo, turtle, drawCounts, passCounts,
    get cargoCasters() {return cargo?.casting ?? 0;},
    capabilities:{
      harbourRenderer:'WebGLRenderer', threeRevision:REVISION, sharedContext:true,
      baseHarbourMeshes:meshes.length, drawCounts:readCounts(drawCounts), passCounts:readCounts(passCounts)
    },
    dispose,
    // Depth only, for the sun shadow. The caller clears the target and sets the
    // caster bias; the returned count is the number of submitted casts. The cargo
    // models on the berth cast with a depth material of their own; the camp and
    // the turtle keep their own shaders and stay out of it.
    drawShadow({objects, lightVP, framebuffer, width, height, writePassUniforms, writeObjectUniforms}) {
      if (disposed) throw Error('Harbour renderer has been disposed');
      prepareScene(objects);
      if (!objects.length) return 0;
      let casts = 0;
      // Read the cargo before its group is hidden with the other scene children.
      const cargoCasts = cargo?.casting, cargoGroup = cargo?.models?.parent;
      const hidden = scene.children.filter(node => node.visible && !visible.includes(node));
      for (const node of hidden) node.visible = false;
      writeObject = writeObjectUniforms; current = depthShader;
      try {
        renderer.resetState();
        gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
        renderer.setViewport(0,0,width,height);
        gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
        gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
        gl.useProgram(depthShader.p);
        writePassUniforms(depthShader);
        scene.overrideMaterial = depthMaterial;
        renderer.render(scene,camera);
        casts = renderer.info.render.calls;
        if (cargoCasts) {
          for (const node of visible) node.visible = false;
          cargoGroup.visible = true;
          cargo.setCast(true);
          camera.projectionMatrix.fromArray(lightVP);
          camera.matrixWorldInverse.identity();
          scene.overrideMaterial = cargoDepthMaterial;
          renderer.render(scene,camera);
          casts += renderer.info.render.calls;
        }
      } finally {
        cargo?.setCast(false);
        for (const node of hidden) node.visible = true;
        for (const node of visible) node.visible = true;
        scene.overrideMaterial = null;
        writeObject = null; current = null;
        gl.bindVertexArray(null);
      }
      return casts;
    },
    drawPass({objects, campFrame, cargoFrame, turtleFrame, camera:source, projectionScale,
      framebuffer, width, height, mirrored, writePassUniforms, writeObjectUniforms}) {
      if (disposed) throw Error('Harbour renderer has been disposed');
      prepareScene(objects);
      const hasCamp=camp.prepare(campFrame,mirrored);
      const hasCargo=cargo.prepare(cargoFrame);
      const hasTurtle=turtle.prepare(turtleFrame,mirrored);
      const texturedProps=hasCamp||hasCargo||hasTurtle;
      if (!objects.length && !texturedProps) return false;
      if (texturedProps) updateVoyageSky(...skyProbe());
      if (hasCamp) skyRig.update(campFrame.sky,campFrame.sample.weather.flash);
      else if (hasCargo) skyRig.update(cargoFrame.sky,cargoFrame.flash);
      else if (hasTurtle) skyRig.update(turtleFrame.sky,turtleFrame.flash);
      else skyRig.hide();
      // Keep Three's world and projection transforms in sync with the pass,
      // including the wider, reflected view and off-centre voyage framing.
      camera.matrixWorldInverse.fromArray(source.view);
      camera.projectionMatrix.fromArray(source.proj);
      if (mirrored) {
        camera.matrixWorldInverse.multiply(waterReflection);
        camera.projectionMatrix.premultiply(mirrorLens.makeScale(projectionScale,projectionScale,1));
      }
      camera.matrixWorld.copy(camera.matrixWorldInverse).invert();
      camera.matrix.copy(camera.matrixWorld);
      camera.matrix.decompose(camera.position,camera.quaternion,camera.scale);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      const p = camera.projectionMatrix.elements;
      camera.fov = 2 * Math.atan(1/p[5]) * 180/Math.PI;
      camera.aspect = p[5]/p[0];
      camera.near = source.near;
      camera.far = source.far;
      try {
        // Re-establish GL state once for this view on its existing attachments.
        renderer.resetState();
        gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
        renderer.setViewport(0,0,width,height);
        if (objects.length) {
          gl.useProgram(shader.p);
          writePassUniforms(shader);
          writeObject = writeObjectUniforms; current = shader;
        }
        const pass = mirrored ? 'mirror' : 'main', oldCampDraws=camp.drawCounts[pass];
        renderer.render(scene,camera);
        const campDraws=camp.drawCounts[pass]-oldCampDraws;
        drawCounts[pass] += renderer.info.render.calls-campDraws;
        if(objects.length) passCounts[pass]++;
        if(campDraws) camp.submitted();
      } finally {
        writeObject = null; current = null;
        gl.bindVertexArray(null);
        opaquePassState(gl,framebuffer,width,height,mirrored);
      }
      return texturedProps;
    }
  };
}
