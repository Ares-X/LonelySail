import { makeMesh, vertexLayout } from '../render/gpu.js';

// The vessel vertex stage reads six attributes: position, normal, colour, material, tiller-sleeve UV and sail
// batten rakes. An attribute a mesh does not carry reads zeros, as an unset attribute did in WebGL.
const unset = [{loc:4, size:2, constant:[0, 0]}, {loc:5, size:2, constant:[0, 0]}];
const vesselAttributes = attributes => [...attributes, ...unset.filter(a => !attributes.some(b => b.loc === a.loc))];
const vesselLayout = attributes => vertexLayout(vesselAttributes(attributes));
const vesselMesh = (attributes, index) => makeMesh(vesselAttributes(attributes), index);

export { vesselLayout, vesselMesh };
