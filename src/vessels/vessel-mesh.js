import { destroyAfterSubmit, makeMesh, vertexLayout } from '../render/gpu.js';

// The vessel vertex stage reads six attributes: position, normal, colour, material, tiller-sleeve UV and sail
// batten rakes. An attribute a mesh does not carry reads zeros, as an unset attribute did in WebGL.
const unset = [{loc:4, size:2, constant:[0, 0]}, {loc:5, size:2, constant:[0, 0]}];
const vesselAttributes = attributes => [...attributes, ...unset.filter(a => !attributes.some(b => b.loc === a.loc))];
const vesselLayout = attributes => vertexLayout(vesselAttributes(attributes));
const vesselMesh = (attributes, index) => makeMesh(vesselAttributes(attributes), index);
function destroyVesselMesh(mesh) {
  if (!mesh) return;
  for (let i = 0; i < (mesh.buffers?.length || 0); i++) {
    // Constant-attribute buffers (arrayStride === 0) are cached and shared across all vessel meshes.
    if (mesh.layouts?.[i]?.arrayStride === 0) continue;
    const buffer = mesh.buffers[i];
    if (buffer?.destroy) destroyAfterSubmit(buffer);
  }
  if (mesh.index?.destroy) destroyAfterSubmit(mesh.index);
}
// The filtered rigging: six corners per physical span, whose three vec4 (start, end, fibre and run) step per instance.
const rigSpanMesh = makeMesh([], null, [{loc:0, size:4}, {loc:1, size:4}, {loc:2, size:4}]);

// The spray's point sprites: position and life, diameter and velocity of each drop, one instance per drop.
const sprayPointMesh = makeMesh([], null, [{loc:0, size:4}, {loc:1, size:1}, {loc:2, size:3}]);

// The bow's sheets of water: four float4 of each sheet, one instance per sheet.
const bowSheetMesh = makeMesh([], null, [{loc:0, size:4}, {loc:1, size:4}, {loc:2, size:4}, {loc:3, size:4}]);

export { bowSheetMesh, destroyVesselMesh, rigSpanMesh, sprayPointMesh, vesselLayout, vesselMesh };
