// Standalone hardware study. No game RAF, physics, save state or automatic
// resolution. The same GL-clip-space camera and scene bytes go to every adapter.
import {Matrix4, PerspectiveCamera, Vector3} from 'three';
import {WIDTH, HEIGHT, CAMERA, TARGET, FOV, NEAR, FAR, sunDirection,
  DRIFT, TILE_METRES, waves, makeGeometry, makeSlopeMips} from './scene.mjs';
import {createGL} from './gl.mjs';
import {createModern} from './modern.mjs';

const constructors = {raw:createGL, 'three-gl':createGL, 'three-gpu':createModern, 'three-fallback':createModern};
let active, busy = false;

function positiveInteger(value, name, minimum = 1) {
  if (!Number.isSafeInteger(value) || value < minimum) throw Error('Invalid ' + name);
  return value;
}

function finite(value, name) {
  if (!Number.isFinite(value)) throw Error('Invalid ' + name);
  return value;
}

async function exclusive(action) {
  if (busy) throw Error('A renderer study operation is already running');
  busy = true;
  try { return await action(); }
  finally { busy = false; }
}

function makeView(width, height) {
  const camera = new PerspectiveCamera(FOV, width / height, NEAR, FAR);
  const projectionView = new Matrix4();
  const home = new Vector3(...CAMERA), look = new Vector3(...TARGET);
  const heading = look.clone().sub(home).setY(0).normalize();
  const starboard = new Vector3().crossVectors(heading, camera.up);
  const course = look.clone().sub(home), target = new Vector3();
  const frame = {time:0, aspect:camera.aspect, tanHalfFov:Math.tan(FOV * Math.PI / 360),
    origin:new Float32Array(3), right:new Float32Array(3), up:new Float32Array(3),
    forward:new Float32Array(3), viewProjection:new Float32Array(16)};
  return time => {
    // At t=0 the authored view is exact. A .65 m/s approach, gentle lateral
    // swell and a slow yaw keep the rock, lighthouse and horizon in frame for
    // the 0–12 s reference sequence. Wall time never changes the camera path.
    camera.position.copy(home).addScaledVector(heading, .65 * time)
      .addScaledVector(starboard, .18 * Math.sin(.77 * time));
    camera.position.y += .13 * Math.sin(1.41 * time);
    target.copy(camera.position).add(course).addScaledVector(starboard, .82 * Math.sin(.42 * time));
    target.y += .12 * Math.sin(.81 * time);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements;
    camera.position.toArray(frame.origin);
    for (let i=0; i<3; i++) {
      frame.right[i]=e[i]; frame.up[i]=e[4+i]; frame.forward[i]=-e[8+i];
    }
    projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).toArray(frame.viewProjection);
    frame.time = time;
    return frame;
  };
}

async function release() {
  const old = active;
  active = null;
  if (!old) return;
  try { await old.adapter.dispose(); }
  finally { old.canvas.remove(); }
}

export const rendererStudy = {
  async init({backend, variant, width=WIDTH, height=HEIGHT, profileGPU=false}) {
    return exclusive(async () => {
      if (!Object.hasOwn(constructors, backend) || !['analytic','filtered','anisotropic'].includes(variant)) {
        throw Error('Unknown study configuration');
      }
      positiveInteger(width, 'width');
      positiveInteger(height, 'height');
      await release();
      const geometry = makeGeometry(), mips = makeSlopeMips();
      const sceneData = {geometry,mips,waves,sunDirection,drift:DRIFT,tileMetres:TILE_METRES};
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      canvas.style.cssText = 'display:block';
      document.body.append(canvas);
      let adapter;
      try {
        adapter = await constructors[backend]({canvas,backend,variant,sceneData,profileGPU});
        if (adapter.backend !== backend) throw Error('Unexpected backend ' + adapter.backend);
        const pose = makeView(width,height);
        // Initialise pipelines, upload resources and verify a complete frame
        // before reporting capabilities and before all warmup/measurement.
        adapter.draw(pose(0));
        await adapter.finish();
        active = {adapter,canvas,pose,profileGPU};
        return {requestedBackend:backend,backend:adapter.backend,variant,width,height,profileGPU,
          adapter:adapter.capabilities?.adapter ?? adapter.adapter ?? null,
          capabilities:adapter.capabilities,
          inputs:{waves:waves.length,triangles:geometry.positions.length/9,mipLevels:mips.length,
            geometryBytes:geometry.positions.byteLength + geometry.normals.byteLength + geometry.colors.byteLength,
            slopePyramidBytes:mips.reduce((sum, mip) => sum + mip.data.byteLength,0)}};
      } catch (error) {
        try { await adapter?.dispose(); }
        finally { canvas.remove(); }
        throw error;
      }
    });
  },

  drawPose(time) {
    if (busy || !active) throw Error('Study renderer unavailable');
    active.adapter.draw(active.pose(finite(time,'time')));
  },

  // Encode in the same JS turn as draw(), before WebGL can discard its
  // drawing buffer or the browser can acquire the next WebGPU canvas texture.
  // Readback is excluded from every performance measurement.
  async capture(time) {
    return exclusive(async () => {
      const {adapter,pose,canvas} = requireActive();
      adapter.draw(pose(finite(time,'time')));
      const png = canvas.toDataURL('image/png');
      await adapter.finish();
      if (!png.startsWith('data:image/png;base64,')) throw Error('Canvas PNG capture failed');
      return png;
    });
  },

  async benchmark({frames,start=0,sampleGroups=5,warmupFrames=30,fps=60}) {
    return exclusive(async () => {
      const {adapter,pose} = requireActive();
      validateRun(frames,warmupFrames,start,fps);
      positiveInteger(sampleGroups,'sampleGroups');
      if (sampleGroups > frames) throw Error('sampleGroups exceeds measured frames');
      const run = async (count, first) => {
        const begin = performance.now();
        for (let i=0; i<count; i++) adapter.draw(pose(start+(first+i)/fps));
        const submitted = performance.now();
        await adapter.finish();
        return {frames:count, firstTime:count ? start+first/fps : null,
          lastTime:count ? start+(first+count-1)/fps : null,
          cpuSubmitMs:submitted-begin, completionWallMs:performance.now()-begin};
      };
      await adapter.finish(); // isolate from earlier captures or trials
      const warmup = await run(warmupFrames,-warmupFrames);
      const groups = [];
      for (let i=0; i<sampleGroups; i++) {
        const first=Math.floor(i*frames/sampleGroups), end=Math.floor((i+1)*frames/sampleGroups);
        groups.push(await run(end-first,first));
      }
      return {frames,start,fps,warmup,groups};
    });
  },

  // Frame intervals include browser scheduling/presentation cadence. Draw one
  // deterministic pose per callback, then take one final RAF boundary so the
  // interval for the last measured draw is present. No GPU waits or readbacks.
  async cadence({frames,start=0,warmupFrames=12,fps=60}) {
    return exclusive(async () => {
      const {adapter,pose} = requireActive();
      validateRun(frames,warmupFrames,start,fps);
      if (document.hidden) throw Error('Cadence requires a visible page');
      return new Promise((resolve,reject) => {
        const intervalsMs=[], cpuSubmitMs=[];
        let i=-warmupFrames, previous;
        const tick = now => {
          try {
            if (document.hidden) throw Error('Study page hidden during cadence');
            if (i>0) intervalsMs.push(now-previous);
            if (i===frames) {
              resolve({frames,start,fps,warmupFrames,intervalsMs,cpuSubmitMs});
              return;
            }
            const begin=performance.now();
            adapter.draw(pose(start+i/fps));
            if (i>=0) cpuSubmitMs.push(performance.now()-begin);
            previous=now;
            i++;
            requestAnimationFrame(tick);
          } catch (error) { reject(error); }
        };
        requestAnimationFrame(tick);
      });
    });
  },

  async measureGPU({frames=90,start=2}={}) {
    return exclusive(async () => {
      const {adapter,pose,profileGPU} = requireActive();
      if (!profileGPU) throw Error('Initialise with profileGPU before measuring timestamps');
      validateRun(frames,0,start,60);
      adapter.draw(pose(start));
      await adapter.finish();
      return adapter.measureGPU(index => pose(start+index/60),frames);
    });
  },

  async dispose() { await exclusive(release); }
};

function requireActive() {
  if (!active) throw Error('Initialise the study renderer first');
  return active;
}

function validateRun(frames,warmupFrames,start,fps) {
  positiveInteger(frames,'frames');
  positiveInteger(warmupFrames,'warmupFrames',0);
  finite(start,'start');
  if (!(finite(fps,'fps')>0)) throw Error('fps must be positive');
}

window.rendererStudy = rendererStudy;
