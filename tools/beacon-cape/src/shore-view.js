import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { shores, pathLength } from './shores.js';
import { buildShore } from './shore-model.js';

export function showShore(renderer, assets, id, params) {
  const plan = shores[id],
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(50, 1, 0.12, 1200);
  const canvas = renderer.domElement,
    controls = new OrbitControls(camera, canvas);
  const { root, K } = buildShore(assets, id);
  const [focusX, , focusZ] = plan.overview[1];
  scene.add(root);
  const sea = new T.Mesh(
    new T.PlaneGeometry(1700, 1700),
    new T.MeshStandardMaterial({ color: 0x346274, roughness: 0.51 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.receiveShadow = true;
  scene.add(sea);
  const hemi = new T.HemisphereLight(0xd0def0, 0xa08b72, 1.9);
  const sun = new T.DirectionalLight(0xffe1b5, 2.7);
  sun.target.position.set(focusX, 0, focusZ);
  sun.position.set(focusX - 72, 140, focusZ + 52);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  sun.castShadow = true;
  const extent = id === 'home' ? 138 : 95;
  Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, far: 420 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.06;
  scene.add(hemi, sun, sun.target);
  const lights =
    id === 'cape'
      ? [
          [-28, 4.09, 15.28],
          [-77.4, 25.5, 66],
        ]
      : [
          [-10, 4, -67],
          [8, 4, -65],
          [50, 4, -66],
        ];
  for (const pos of lights) {
    const lamp = new T.PointLight(0xffa35b, 14, 10);
    lamp.position.set(...pos);
    scene.add(lamp);
  }
  const tracks = new T.Group();
  for (const { points } of plan.walks) {
    const curve = new T.CurvePath();
    for (let i = 1; i < points.length; i++)
      curve.add(
        new T.LineCurve3(...points.slice(i - 1, i + 1).map(([x, y, z]) => new T.Vector3(x, y + 0.35, z))),
      );
    tracks.add(
      new T.Mesh(
        new T.TubeGeometry(curve, 160, 0.38, 5, false),
        new T.MeshBasicMaterial({ color: 0xffbf60 }),
      ),
    );
  }
  scene.add(tracks);
  const el = (id) => document.getElementById(id);
  el('controls').hidden = el('show').hidden = el('load').hidden = true;
  el('shore').hidden = false;
  const other = id === 'home' ? 'cape' : 'home';
  el('other').textContent = id === 'home' ? '灯岬港 ↗' : '起航港 ↗';
  const pins = el('pins'),
    exits = el('exits');
  let current,
    night = params.get('sky') === 'night',
    pixel = false;
  const bar = el('shore').querySelector('header');
  function draw() {
    renderer.render(scene, camera);
    for (const button of pins.children) {
      const v = button.anchor.clone().project(camera);
      button.hidden = v.z > 1 || v.z < -1 || Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.97;
      const [dx, dy] = button.offset || [0, -12];
      const x = ((v.x + 1) * innerWidth) / 2,
        y = ((1 - v.y) * innerHeight) / 2;
      const bound = button.offsetWidth / 2 + 4;
      const left = Math.max(bound, Math.min(innerWidth - bound, x + dx));
      const top = Math.max(bar.getBoundingClientRect().bottom + 38, Math.min(innerHeight - 100, y + dy));
      button.style.left = left + 'px';
      button.style.top = top + 'px';
      button.style.setProperty('--stem', Math.hypot(left - x, top - y) + 'px');
      button.style.setProperty('--angle', Math.atan2(y - top, x - left) + 'rad');
    }
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = current ? current.fov : 47;
    if (camera.aspect < 1.55)
      camera.fov =
        (2 * Math.atan((Math.tan((camera.fov * Math.PI) / 360) * 1.55) / camera.aspect) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    const h = pixel ? 360 : Math.min(innerHeight, 1200);
    renderer.setSize(Math.round(h * camera.aspect), h, false);
    canvas.style.imageRendering = pixel ? 'pixelated' : 'auto';
    draw();
  }
  function button(container, label, action) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = action;
    container.append(b);
    return b;
  }
  function locate(key) {
    current = plan.sites[key];
    const [eye, target] = current ? [current.eye, current.target] : plan.overview;
    controls.enabled = !current;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = current ? 0 : 24;
    controls.maxDistance = 490;
    camera.position.fromArray(eye);
    controls.target.fromArray(target);
    if (current) camera.lookAt(controls.target);
    else controls.update();
    tracks.visible = !current;
    el('map').hidden = !current;
    el('other').href = '?plan=' + other + (key === 'pier' ? '&site=pier' : '');
    el('place').textContent = plan.title + ' · ' + (current?.name || '岸线规划');
    el('legend').textContent = current
      ? '琥珀标记可检查构件位置，底部为相邻出口'
      : (id === 'cape'
          ? '上塔石阶 ' + Math.round(pathLength(plan.walks[1])) + ' 米 · 塔灯熄灭'
          : '临水五处 · 五间作坊商铺 · 十六栋民居 · 东西两巷通墓园') + '　拖动环绕，点标记上岸';
    pins.replaceChildren();
    exits.replaceChildren();
    if (current) {
      for (const [name, ...point] of current.inspect) {
        const b = button(pins, name, () => {
          el('legend').textContent = name + '　泊位相对坐标（米）　' + point.join('  /  ');
        });
        b.anchor = new T.Vector3(...point);
        if (key === 'lane') b.offset = name === '石阶' ? [74, -24] : [-72, -32];
        if (name === '马灯') b.offset = [50, -32];
      }
      for (const next of current.exits) button(exits, '→ ' + plan.sites[next].name, () => locate(next));
    } else {
      for (const [next, s] of Object.entries(plan.sites)) {
        const b = button(pins, s.name, () => locate(next));
        b.anchor = new T.Vector3(...(next === 'pier' ? s.eye : s.target));
        b.offset = {
          cottage: [-63, -13],
          tower: [65, -16],
          office: [-55, -10],
          inn: [3, -50],
          yard: [61, -6],
          pier: [48, -6],
          cemetery: [-42, -6],
        }[next];
      }
    }
    resize();
    document.body.dataset.site = current ? key : 'map';
  }
  function light() {
    scene.background = new T.Color(night ? 0x172638 : 0xb5cbd0);
    scene.fog = new T.FogExp2(scene.background, night ? 0.0028 : 0.0017);
    hemi.intensity = night ? 0.72 : 1.9;
    sun.intensity = night ? 0.58 : 2.7;
    sun.color.set(night ? 0x9cbfe7 : 0xffe1b5);
    K.m.fire.color.setScalar(night ? 2.6 : 0.5);
    K.m.pane.color.setScalar(night ? 1.48 : 0.38);
    el('light').textContent = night ? '切到清晨' : '切到夜间';
    draw();
  }
  el('map').onclick = () => locate('map');
  el('light').onclick = () => {
    night = !night;
    light();
  };
  el('pixels').onclick = () => {
    pixel = !pixel;
    el('pixels').textContent = pixel ? '全分辨率' : '360 行';
    resize();
  };
  controls.addEventListener('change', draw);
  addEventListener('resize', resize);
  locate(params.get('site') || 'map');
  light();
  document.body.dataset.ready = 'true';
}
