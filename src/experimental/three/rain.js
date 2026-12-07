import { BufferAttribute, BufferGeometry, LineBasicNodeMaterial, LineSegments, Vector2, Vector3 } from 'three/webgpu';
import { Fn, attribute, float, positionGeometry, uniform, vec3 } from 'three/tsl';

// The middle rain volume from the native particle pass. Pairs share a falling
// seed and differ only in shutter position. Opaque hull and sea depth mask the
// transparent streaks. Contact beads, spray and sheltered cabins use legacy.
const box = 32, count = 1700;

export function createRain() {
  const vertices = new Float32Array(count * 6), drop = new Float32Array(count * 4);
  let random = 0x70a1c;
  function next() {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    return random / 4294967296;
  }
  for (let i = 0; i < count; i++) {
    const x = next() * box, y = next() * box, z = next() * box, size = next() ** 1.4;
    vertices.set([x, y, z, x, y, z], i * 6);
    drop.set([size, 0, size, 1], i * 4);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(vertices, 3));
  geometry.setAttribute('drop', new BufferAttribute(drop, 2));
  const material = new LineBasicNodeMaterial({transparent: true, depthWrite: false});
  const center = uniform(new Vector3()), wind = uniform(new Vector2()), travel = uniform(new Vector2());
  const time = uniform(0);
  material.positionNode = Fn(() => {
    const seed = attribute('drop', 'vec2');
    const speed = float(3.2).add(seed.x.mul(6.4)).mul(8).round().div(8);
    const slip = float(1.3).sub(seed.x.mul(.63)).mul(32).round().div(32);
    const offset = vec3(travel.x.mul(slip), speed.mul(time).negate(), travel.y.mul(slip));
    const relative = positionGeometry.add(offset).sub(center).add(box / 2);
    const head = relative.mod(box).sub(box / 2).add(center);
    const velocity = vec3(wind.x.mul(slip), speed.negate(), wind.y.mul(slip));
    return head.sub(velocity.mul(seed.y.mul(float(.019).add(seed.x.mul(.027)))));
  })();
  const mesh = new LineSegments(geometry, material);
  mesh.frustumCulled = false;
  return {
    mesh,
    update(frame) {
      const amount = frame.weather.rain;
      mesh.visible = amount > .008;
      if (!mesh.visible) return;
      geometry.setDrawRange(0, 2 * Math.round(count * Math.min(1, amount)));
      const {sky, weather, waves} = frame;
      wind.value.set(Math.sin(waves.windAng) * weather.wind, Math.cos(waves.windAng) * weather.wind);
      center.value.fromArray(frame.camera.pos);
      time.value = frame.simT % 256;
      const tx = frame.windTravel?.[0] ?? wind.value.x * frame.simT;
      const tz = frame.windTravel?.[1] ?? wind.value.y * frame.simT;
      travel.value.set(tx % 1024, tz % 1024);
      // Modulo the world origin after the wind displacement so all drop
      // classes cross a floating-origin shift at the same instant.
      mesh.position.set(-waves.originX % box, 0, -waves.originZ % box);
      center.value.sub(mesh.position);
      material.color.fromArray(sky.fogCol).multiplyScalar(1.55);
      material.opacity = .14 + .16 * amount;
    },
    dispose() {
      material.dispose();
      geometry.dispose();
    }
  };
}
