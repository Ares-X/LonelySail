// The voyage composites scene-linear colour and applies exposure after the
// ocean. Match its storage encoding, distance fog and rain-darkened surfaces.
export function shadeVoyageObject(shader,uniforms) {
  Object.assign(shader.uniforms,uniforms);
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>',`#include <common>
      uniform float sceneStorage, sceneWet, sceneFog;
      uniform vec3 sceneFogColor;`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,max(.18,roughnessFactor*.58),sceneWet);
      diffuseColor.rgb*=1.-.25*sceneWet;`)
    .replace('#include <colorspace_fragment>',`
      gl_FragColor.rgb=mix(gl_FragColor.rgb,sceneFogColor,1.-exp(-sceneFog*length(vViewPosition)))*sceneStorage;`);
}
