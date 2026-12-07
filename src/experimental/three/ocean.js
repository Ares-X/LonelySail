import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicNodeMaterial, Object3D, Vector2, Vector3, Vector4 } from 'three/webgpu';
import { Fn, If, Loop, attribute, cameraPosition, float, mix, positionGeometry, positionWorld, reflector, smoothstep, uniform, uniformArray, varyingProperty, vec2, vec3 } from 'three/tsl';

// Same geometric spectrum and wind packet as src/world/waves.js and VS_OCEAN.
// Hull wakes and the sleeper's exceptional swells still use the legacy pass.
const geometricBands = 17, totalBands = geometricBands + 16;
const windSetStart = 3, windSetEnd = 12;

function makeOceanGrid() {
  const positions = [0, 0, 0], spacing = [.4], indices = [];
  const sectors = 192;
  let radius = 0, previous = 0;
  while (radius < 45000) {
    const step = radius < 26 ? .4 : radius * (radius < 240 ? .034 : .08);
    radius += step;
    const start = spacing.length, pitch = Math.max(step, 2 * Math.PI * radius / sectors);
    for (let j = 0; j < sectors; j++) {
      const angle = j * 2 * Math.PI / sectors;
      positions.push(radius * Math.cos(angle), 0, radius * Math.sin(angle));
      spacing.push(pitch);
      const next = (j + 1) % sectors;
      if (!previous) indices.push(0, start + next, start + j);
      else indices.push(previous + j, previous + next, start + j, previous + next, start + next, start + j);
    }
    previous = start;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('wavePitch', new BufferAttribute(new Float32Array(spacing), 1));
  geometry.setIndex(indices);
  return geometry;
}

export function createOcean() {
  const waveData = () => uniformArray(Array.from({length: totalBands}, () => new Vector4()));
  const bands = waveData(), shapes = waveData(), setBound = uniform(0), center = uniform(new Vector2());
  const water = uniform(new Vector3()), sun = uniform(new Vector3()), sunColor = uniform(new Vector3());
  const foamAmount = uniform(0);
  const restPoint = varyingProperty('vec2', 'vWaterParcel');
  const steepness = varyingProperty('float', 'vCrestCompression');
  const material = new MeshBasicNodeMaterial({side: DoubleSide});
  const mesh = new Mesh(makeOceanGrid(), material);
  mesh.frustumCulled = false;
  const plane = new Object3D();
  plane.rotation.x = -Math.PI / 2;
  mesh.add(plane);
  const mirror = reflector({target: plane, resolutionScale: .5, bounces: false});
  const harmonic = (s, c) => s.mul(s).sub(c.mul(c)).mul(.82).sub(s.mul(c).mul(1.36));
  material.positionNode = Fn(() => {
    const rest = positionGeometry.xz.add(center);
    const pitch = attribute('wavePitch', 'float');
    const point = vec3(rest.x, 0, rest.y).toVar();
    const packet = vec2(0).toVar(), compression = float(0).toVar();
    Loop(geometricBands, ({i}) => {
      const w = bands.element(i), b = shapes.element(i);
      const phase = w.z.mul(w.xy.dot(rest)).add(b.z);
      const s = phase.sin(), c = phase.cos();
      const a = w.w.mul(smoothstep(pitch.mul(2.5), pitch.mul(5), b.w));
      const shapeLod = smoothstep(pitch.mul(5), pitch.mul(10), b.w);
      point.x.addAssign(b.x.mul(a).mul(w.x).mul(c));
      point.z.addAssign(b.x.mul(a).mul(w.y).mul(c));
      point.y.addAssign(a.mul(s.add(b.y.mul(shapeLod).mul(harmonic(s, c)))));
      compression.addAssign(b.x.mul(w.z).mul(a).mul(s));
      If(i.greaterThanEqual(windSetStart).and(i.lessThan(windSetEnd)), () => {
        packet.addAssign(vec2(s, c).mul(a).mul(shapeLod));
      });
    });
    point.y.addAssign(setBound.mul(harmonic(packet.x, packet.y)));
    point.y.subAssign(positionGeometry.xz.dot(positionGeometry.xz).mul(7.848e-8));
    steepness.assign(compression);
    restPoint.assign(rest);
    return point;
  })();
  const normal = Fn(() => {
    // Resolve the same Fourier slopes as the native fragment pass instead of
    // differentiating triangles. Pixel-footprint attenuation prevents shimmer.
    const footprint = restPoint.dFdx().length().max(restPoint.dFdy().length()).max(.015);
    const n = vec3(0, 1, 0).toVar();
    Loop(totalBands, ({i}) => {
      const w = bands.element(i), b = shapes.element(i);
      const phase = w.z.mul(w.xy.dot(restPoint)).add(b.z);
      const s = phase.sin(), c = phase.cos();
      const ka = w.z.mul(w.w).mul(smoothstep(footprint.mul(1.5), footprint.mul(5), b.w));
      const bound = b.y.mul(smoothstep(footprint.mul(5), footprint.mul(10), b.w));
      const dh = ka.mul(c.add(bound.mul(s.mul(c).mul(3.28).sub(c.mul(c).sub(s.mul(s)).mul(1.36)))));
      n.x.subAssign(w.x.mul(dh));
      n.z.subAssign(w.y.mul(dh));
      n.y.subAssign(b.x.mul(ka).mul(s));
    });
    return n.normalize();
  })();
  mirror.uvNode = mirror.uvNode.add(normal.xz.mul(.015));
  material.colorNode = Fn(() => {
    const n = normal;
    const eye = cameraPosition.sub(positionWorld).normalize();
    const fresnel = float(.022).add(float(1).sub(n.dot(eye).abs().clamp()).pow(5).mul(.978));
    const specular = n.dot(eye.add(sun).normalize()).max(0).pow(96).mul(sunColor);
    const radiance = mix(water.mul(.6), mirror.rgb, fresnel).add(specular);
    const foam = smoothstep(.12, .40, steepness).mul(foamAmount);
    return mix(radiance, vec3(.68, .78, .77), foam);
  })();
  return {
    mesh,
    update(frame) {
      const {waves, camera, weather, sky} = frame;
      for (let i = 0; i < Math.min(totalBands, waves.uW.length / 4); i++) {
        bands.array[i].fromArray(waves.uW, 4 * i);
        shapes.array[i].fromArray(waves.uW2, 4 * i);
      }
      setBound.value = waves.setBound;
      center.value.set(Math.round(camera.pos[0] / .4) * .4, Math.round(camera.pos[2] / .4) * .4);
      foamAmount.value = waves.foamAmount;
      water.value.fromArray(weather.water);
      sun.value.fromArray(sky.sunDir);
      sunColor.value.fromArray(sky.sunCol);
    },
    dispose() {
      mirror.dispose();
      mesh.geometry.dispose();
      material.dispose();
    }
  };
}
