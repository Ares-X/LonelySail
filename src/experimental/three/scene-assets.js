// Use the game's generated geometry before it is uploaded. The simulation owns
// positions/poses and colours. Three owns only its scene objects and GPU copies.
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshStandardNodeMaterial } from 'three/webgpu';

function makeMesh(source, material, useColors) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(source.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(source.normals, 3));
  if (source.indices) geometry.setIndex(new BufferAttribute(source.indices, 1));
  if (useColors) geometry.setAttribute('color', new BufferAttribute(source.colors, 3));
  return new Mesh(geometry, material);
}

function place(mesh, matrix) {
  mesh.matrixAutoUpdate = false;
  mesh.matrix.fromArray(matrix);
  mesh.matrixWorldNeedsUpdate = true;
}

export function createSceneAssets(scene) {
  const boatGroup = new Group();
  const hullMaterial = new MeshStandardNodeMaterial({vertexColors: true, roughness: .66, metalness: .045, side: DoubleSide});
  const pierMaterial = new MeshStandardNodeMaterial({vertexColors: true, roughness: .76, side: DoubleSide});
  const harbours = new Map();
  scene.add(boatGroup);
  let currentVessel;
  function removeVessel() {
    for (const mesh of boatGroup.children) {
      mesh.geometry.dispose();
      if (mesh.material !== hullMaterial) mesh.material.dispose();
    }
    boatGroup.clear();
  }
  function updateVessel({vessel, boat}) {
    if (currentVessel !== vessel) {
      removeVessel();
      currentVessel = vessel;
      if (vessel?.hull?.geometry) boatGroup.add(makeMesh(vessel.hull.geometry, hullMaterial, true));
      for (const sail of vessel?.sails || []) {
        if (!sail.mesh.geometry) continue;
        const material = new MeshStandardNodeMaterial({side: DoubleSide, roughness: .89});
        const mesh = makeMesh(sail.mesh.geometry, material, false);
        mesh.userData.sail = sail;
        boatGroup.add(mesh);
      }
    }
    if (boat.model) place(boatGroup, boat.model);
    hullMaterial.roughness = .66 - .33 * (boat.wet || 0);
    for (const mesh of boatGroup.children) {
      const sail = mesh.userData.sail;
      if (!sail) continue;
      const jib = sail.rig === 'jib' || sail.rig === 'lateen';
      mesh.position.set(0, 0, sail.z);
      mesh.rotation.y = sail.rig === 'square' ? boat.yard : jib ? 0 : boat.boom;
      mesh.material.color.fromArray((jib ? boat.canvasDye?.jib : boat.canvasDye?.cloth) || sail.color);
    }
  }
  return {
    update(frame) {
      updateVessel(frame);
      for (const mesh of harbours.values()) mesh.visible = false;
      for (const harbour of frame.harbourScene || []) {
        const source = harbour.mesh.geometry;
        if (!source) continue;
        let mesh = harbours.get(source);
        if (!mesh) {
          mesh = makeMesh(source, pierMaterial, true);
          harbours.set(source, mesh);
          scene.add(mesh);
        }
        mesh.visible = true;
        place(mesh, harbour.model);
      }
      for (const [source, mesh] of harbours) {
        if (!mesh.visible) {
          scene.remove(mesh);
          mesh.geometry.dispose();
          harbours.delete(source);
        }
      }
    },
    dispose() {
      removeVessel();
      for (const mesh of harbours.values()) mesh.geometry.dispose();
      harbours.clear();
      hullMaterial.dispose();
      pierMaterial.dispose();
    }
  };
}
