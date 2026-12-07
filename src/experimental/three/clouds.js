import { Vector2, Vector3 } from 'three/webgpu';
import { Fn, cameraPosition, float, mix, normalWorldGeometry, smoothstep, texture, uniform } from 'three/tsl';
import { createCloudHistory } from './cloud-history.js';
export { cloudInterval } from './cloud-history.js';

const tileMetres = 16384;

export async function createCloudSky({renderer, device, requestCompute}) {
  const history = await createCloudHistory(renderer, device, requestCompute);
  const [first, second] = history.textures.map(image => texture(image));
  const blend = history.blend;
  const cover = uniform(0), rain = uniform(0), baseHeight = uniform(1000);
  const offset = uniform(new Vector2());
  const zenith = uniform(new Vector3()), horizon = uniform(new Vector3());
  const sun = uniform(new Vector3()), disk = uniform(new Vector3()), glow = uniform(new Vector3());
  const background = Fn(() => {
    const ray = normalWorldGeometry.normalize();
    const up = ray.y.max(0);
    const sky = mix(horizon, zenith, up.sqrt());
    const lightward = ray.dot(sun).max(0);
    const sunlight = glow.mul(lightward.pow(12)).add(disk.mul(smoothstep(.99989, .99998, lightward)));
    const range = baseHeight.sub(cameraPosition.y).max(1).div(up.max(.035));
    const sampleAt = offset.add(cameraPosition.xz.add(ray.xz.mul(range)).div(tileMetres));
    const density = mix(first.sample(sampleAt).r, second.sample(sampleAt).r, blend);
    const threshold = float(.82).sub(cover.mul(.63));
    const opacity = smoothstep(threshold, threshold.add(.13), density).mul(smoothstep(0, .075, up));
    const shade = horizon.mul(float(1.32).sub(rain.mul(.87))).add(glow.mul(lightward.pow(6).mul(.32)));
    return mix(sky.add(sunlight), shade, opacity);
  })();
  return {
    background, historyInfo:history.info,
    update(frame) {
      history.update(frame.simT);
      const {sky, weather, waves, cloudOff} = frame;
      offset.value.set(waves.originX / tileMetres - (cloudOff?.[0] || 0) / 16,
                       waves.originZ / tileMetres - (cloudOff?.[1] || 0) / 16);
      // Keep long voyages within float precision before sampling periodic textures.
      offset.value.x %= 1;
      offset.value.y %= 1;
      cover.value = weather.cloud;
      rain.value = weather.rain;
      baseHeight.value = sky.cloudBase;
      zenith.value.fromArray(sky.zen);
      horizon.value.fromArray(sky.hor);
      sun.value.fromArray(sky.sunDir);
      disk.value.fromArray(sky.sunDisk);
      glow.value.fromArray(sky.glow);
    },
    dispose() {
      background.dispose();
      history.dispose();
    }
  };
}
