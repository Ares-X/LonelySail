// TSL counterparts of the raw GLSL functions in gl-shaders.mjs. Inputs and
// outputs use the same linear radiance and final display encoding on all paths.
import { Discard, Fn, If, attribute, float, mix, smoothstep, texture, varying, vec2, vec3, vec4 } from 'three/tsl';

function encodeDisplay(color) {
  const c = color.max(0);
  return c.mul(c.mul(2.51).add(.03)).div(c.mul(c.mul(2.43).add(.59)).add(.14)).clamp().pow(1 / 2.2);
}

function skyLight(dir, sun) {
  const up = dir.y.clamp(), facing = dir.dot(sun).max(0);
  const sky = mix(vec3(.82,.57,.38), vec3(.115,.275,.49), up.sqrt())
    .add(vec3(.78,.39,.14).mul(facing.pow(14)))
    .add(vec3(3.4,2.55,1.56).mul(smoothstep(.99986,.99998,facing)));
  const wisps = dir.x.mul(10).add(up.mul(17)).add(dir.z.mul(6).sin().mul(1.40)).sin()
    .add(up.mul(26).sub(dir.z.mul(3)).sin().mul(.42));
  return mix(sky, vec3(1,.77,.61), smoothstep(.42,1.18,wisps).mul(.23).mul(smoothstep(.01,.12,up)));
}

function waterLight(ray, xz, detail, distanceToWater, time, sun) {
  const swell = xz.dot(vec2(.135,.082)).sub(time.mul(.73)).cos().mul(.115);
  const cross = xz.dot(vec2(-.077,.195)).sub(time.mul(.61)).cos().mul(.052);
  const slope = vec2(swell.add(cross.mul(.45)), swell.mul(.66).sub(cross)).add(detail.mul(.74));
  const n = vec3(slope.x.negate(),1,slope.y.negate()).normalize();
  const fresnel = float(1).sub(n.dot(ray.negate()).clamp()).pow(5).mul(.967).add(.033);
  const water = mix(vec3(.018,.128,.123),skyLight(ray.reflect(n),sun),fresnel);
  const specular = n.dot(sun.sub(ray).normalize()).max(0).pow(125);
  const shoal = float(1).sub(smoothstep(4,19,xz.sub(vec2(-12,-45)).length()));
  const lit = water.add(vec3(1.6,.86,.38).mul(specular))
    .add(vec3(.022,.112,.078).mul(shoal).mul(float(1).sub(fresnel)));
  const haze = float(1).sub(distanceToWater.mul(-.00155).exp());
  return mix(lit, skyLight(vec3(ray.x,0,ray.z),sun), haze);
}

export function createStudyMaterials(u, data, slopes) {
  const sun = vec3(...data.sunDirection);
  const worldPos = varying(attribute('position','vec3'));
  const normal = varying(attribute('normal','vec3'));
  const albedo = varying(attribute('color','vec3'));
  const sea = Fn(() => {
    const ndc = worldPos.xy;
    const ray = u.forward.add(u.right.mul(ndc.x).mul(u.aspect).mul(u.tanHalfFov))
      .add(u.up.mul(ndc.y).mul(u.tanHalfFov)).normalize().toVar();
    const light = vec3(0).toVar();
    If(ray.y.greaterThanEqual(-.0001), () => {
      light.assign(skyLight(ray,sun));
    }).Else(() => {
      const distanceToWater = u.origin.y.negate().div(ray.y).min(2000);
      const xz = u.origin.xz.add(ray.xz.mul(distanceToWater));
      const uv = xz.div(data.tileMetres).add(vec2(...data.drift).mul(u.time));
      let detail;
      if (slopes) {
        detail = texture(slopes, uv).rg.mul(2).sub(1);
      } else {
        detail = vec2(0);
        for (const [kx,kz,amplitude] of data.waves) {
          const wave = vec2(kx,kz);
          detail = detail.add(wave.mul(amplitude / Math.hypot(kx,kz)).mul(wave.dot(uv).mul(6.28318530718).cos()));
        }
      }
      light.assign(waterLight(ray,xz,detail,distanceToWater,u.time,sun));
    });
    return vec4(encodeDisplay(light),1);
  })();
  const solid = Fn(() => {
    If(worldPos.y.lessThan(0), () => { Discard(); });
    const n = normal.normalize();
    const diffuse = n.dot(sun).max(0), ambient = n.y.max(0).mul(.22).add(.32);
    const lit = albedo.mul(vec3(1.45,.99,.64).mul(diffuse).add(ambient));
    const haze = float(1).sub(worldPos.distance(u.origin).mul(-.00155).exp());
    return vec4(encodeDisplay(mix(lit,vec3(.82,.57,.38),haze)),1);
  })();
  return {sea, solid};
}
