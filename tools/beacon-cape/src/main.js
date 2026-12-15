import { showShore } from './shore-view.js';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { library } from './kit.js';
import { buildCape } from './cape.js';
import { atmosphere, weather } from './weather.js';
import { finish } from './finish.js';

const $ = (s) => document.querySelector(s);
const shots = {
  pier: [
    [1.02, 1.81, 11.12],
    [0.392, 1.74, -4.4],
  ],
  wide: [
    [17.63, 15.65, 24.21],
    [-0.72, 2.46, -8.57],
  ],
  island: [
    [27.1, 32.95, 20.53],
    [1.4, 1.9, -12.72],
  ],
  cliff: [
    [-32.4, 21.08, -45.31],
    [0, 3.8, -18.5],
  ],
  boards: [
    [0.52, 0.812, 9.77],
    [-0.07, 0.115, 6.28],
  ],
  porter: [
    [-0.63, 1.505, 4.87],
    [-1.36, 1.233, 3.37],
  ],
  quay: [
    [1.34, 1.52, 1.37],
    [2.54, 1.13, -0.58],
  ],
  joinery: [
    [-0.25, 2.18, 1.56],
    [-4.31, 2.72, -2.33],
  ],
  market: [
    [0.716, 1.641, 6.442],
    [-0.066, 2.264, -6.72],
  ],
  side: [
    [11.3, 3.97, 10.45],
    [1.7, 2.51, -2.96],
  ],
  alley: [
    [0.46, 1.76, -1.29],
    [-0.35, 5.61, -12.16],
  ],
  high: [
    [-1.28, 9.997, -26.81],
    [-0.02, 1.18, -4.8],
  ],
  shop: [
    [-0.18, 4.96, 6.5],
    [-5.83, 3.17, -4.69],
  ],
  shed: [
    [0.23, 3.85, 6.22],
    [5.69, 2.562, -3.69],
  ],
  bridge: [
    [9, 7.4, 15],
    [0, 1, 4],
  ],
  inventory: [
    [0.45, 2.04, 9.52],
    [-1.68, 0.74, 5.17],
  ],
  skiff: [
    [6.79, 1.75, 8.83],
    [4.22, -0.26, 5.16],
  ],
  town: [
    [12, 13, 16],
    [0, 4.95, -13],
  ],
  tower: [
    [5.05, 12.1, -17.5],
    [-0.95, 11.91, -32.5],
  ],
};
const recipe = {
  kit: 'A　鱼铺摊面、布篷、岸吊、侧桥、货物和小艇以 World Kit 成品为主。',
  code: 'B　布棚、岸吊、木箱、桶、绳圈、小艇用代码生成。招牌、远船等沿用公共素材。',
  mix: 'C　保留程序化建筑、布棚和小艇。近景混用《孤帆》现有货物与 World Kit 小件。',
};
async function start() {
  const params = new URLSearchParams(location.search);
  const plan = params.get('plan');
  const planning = plan === 'home' || plan === 'cape';
  const renderer = new T.WebGLRenderer({ canvas: $('canvas'), antialias: planning, alpha: false });
  if (!renderer.extensions.has('EXT_color_buffer_float'))
    throw Error('此预览需要支持浮点渲染目标的 WebGL 2。');
  const assets = await library(MEDIA);
  if (planning) return showShore(renderer, assets, plan, params);
  const camera = new T.PerspectiveCamera(51, 1, 0.12, 220),
    scene = new T.Scene();
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.minDistance = 0.45;
  controls.maxDistance = 89;
  controls.maxPolarAngle = Math.PI * 0.517;
  controls.zoomToCursor = true;
  const env = atmosphere(scene, renderer, camera),
    fx = finish(renderer, env, params.get('aa') !== '0');
  renderer.info.autoReset = false;
  let cape,
    dirty = true,
    t = 0,
    lastMirror = -1,
    mirrorCalls = 0,
    last = 0,
    sampleStart = 0,
    frames = [];
  let id = params.get('sky') || 'rain',
    mode = Number(params.get('mode') ?? 1),
    view = params.has('wide')
      ? 'wide'
      : Object.hasOwn(shots, params.get('view'))
        ? params.get('view')
        : 'pier';
  let part = 'all',
    route = params.get('route') || 'mix';
  const still = params.has('still'),
    panel = $('aside'),
    beacon = $('#beacon'),
    pause = $('#pause');
  const reset = () => {
    dirty = true;
    frames = [];
    sampleStart = 0;
  };
  function rebuild() {
    const next = buildCape(assets, route, part, $('#crew').checked);
    if (cape) {
      scene.remove(cape.root);
      cape.root.traverse((o) => {
        if (o.isMesh && o.userData.packed) o.geometry.dispose();
      });
      Object.values(cape.K.m).forEach((m) => m.dispose());
    }
    cape = next;
    scene.add(cape.root);
    env.install(cape);
    env.apply(id, beacon.checked);
    $('#recipe').textContent = recipe[route];
    reset();
  }
  function pose(name) {
    const [eye, at] = shots[name];
    controls.target.set(...at);
    camera.position.set(...eye);
    if (innerWidth / innerHeight < 1.04 && name !== 'alley') {
      if (name === 'island') {
        controls.target.x += 1.49;
        camera.position.x += 1.49;
      }
      camera.position
        .sub(controls.target)
        .multiplyScalar(name === 'pier' ? 1.47 : 1.68)
        .add(controls.target);
    }
    controls.update();
    reset();
  }
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65, Math.sqrt(2650000 / (innerHeight * innerWidth))));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1.04 ? 65 : 51;
    camera.updateProjectionMatrix();
    reset();
  }
  function sync() {
    $('#route').value = route;
    $('#grade').value = mode;
    $('#part').value = part;
    $('#crew').disabled = part !== 'all';
    $('#pose').value = view;
    for (const b of document.querySelectorAll('[data-sky]'))
      b.setAttribute('aria-pressed', b.dataset.sky === id);
    for (const b of document.querySelectorAll('[data-view]'))
      b.setAttribute('aria-pressed', b.dataset.view === String(mode === 2 ? 1 : mode));
    $('#inspect').setAttribute('aria-pressed', !panel.hidden);
    reset();
  }
  function chooseView(name) {
    if (part !== 'all') {
      part = 'all';
      rebuild();
    }
    view = name;
    pose(view);
    sync();
  }
  controls.addEventListener('change', () => {
    dirty = true;
  });
  addEventListener('resize', resize);
  $('#pose').onchange = (e) => chooseView(e.target.value);
  $('#part').onchange = (e) => {
    part = e.target.value;
    rebuild();
    pose(part === 'all' ? view : part);
    sync();
  };
  $('#route').onchange = (e) => {
    route = e.target.value;
    rebuild();
    sync();
  };
  $('#grade').onchange = (e) => {
    mode = Number(e.target.value);
    sync();
  };
  $('#crew').onchange = () => {
    if (part === 'all') rebuild();
    sync();
  };
  beacon.onchange = () => {
    env.apply(id, beacon.checked);
    sync();
  };
  pause.onchange = reset;
  $('#inspect').onclick = () => {
    panel.hidden = !panel.hidden;
    sync();
  };
  $('#overview').onclick = () => chooseView('island');
  $('#boards').onclick = () => chooseView('boards');
  $('#restore').onclick = () => chooseView('pier');
  const clean = () => document.body.classList.toggle('clean');
  $('#hide').onclick = $('#show').onclick = clean;
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyH') clean();
    if (e.code === 'KeyR') chooseView('pier');
    if (e.code === 'Escape') {
      panel.hidden = true;
      document.body.classList.remove('clean');
      sync();
    }
  });
  for (const b of document.querySelectorAll('[data-sky]'))
    b.onclick = () => {
      id = b.dataset.sky;
      env.apply(id, beacon.checked);
      sync();
    };
  for (const b of document.querySelectorAll('[data-view]'))
    b.onclick = () => {
      mode = Number(b.dataset.view);
      sync();
    };
  $('#crew').checked = !params.has('empty');
  resize();
  rebuild();
  pose(view);
  sync();
  if (still || params.has('clean')) $('#controls').hidden = $('#show').hidden = true;
  function animate(now) {
    const dt = last ? now - last : 0;
    last = now;
    if (pause.checked && !dirty) {
      requestAnimationFrame(animate);
      return;
    }
    if (!pause.checked) t += Math.min(dt, 80) * 0.001;
    env.advance(t);
    if (dirty || t - lastMirror >= 0.12) {
      renderer.info.reset();
      env.updateReflection();
      mirrorCalls = renderer.info.render.calls;
      lastMirror = t;
      dirty = false;
    }
    renderer.info.reset();
    fx.draw(scene, camera, mode, weather[id].night);
    const { calls, triangles } = renderer.info.render;
    if (!sampleStart) sampleStart = now;
    else if (dt > 0) frames.push(dt);
    if (now - sampleStart > 550 || still || pause.checked) {
      const sorted = frames.sort((a, b) => a - b);
      const at = (q) => (sorted.length ? sorted[Math.floor(q * sorted.length)].toFixed(1) : '—');
      $('#stats').textContent =
        triangles.toLocaleString('en-US') +
        ' 三角形  ·  ' +
        calls +
        ' 次绘制\n' +
        (pause.checked ? '暂停' : '帧间隔 p50 / p95  ' + at(0.5) + ' / ' + at(0.95) + ' ms') +
        '\n最近一次倒影刷新另计 ' +
        mirrorCalls +
        ' 次绘制';
      frames = [];
      sampleStart = now;
    }
    if (!document.body.dataset.ready) {
      $('#load').hidden = true;
      document.body.dataset.ready = 'true';
      console.log(JSON.stringify({ route, id, mode, calls, triangles }));
    }
    if (!still) requestAnimationFrame(animate);
  }
  animate(0);
}
start().catch((e) => {
  $('#load').textContent = '场景加载失败　' + e.message;
  console.error(e);
});
