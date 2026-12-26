import { Activity } from './activity.js';
import { clamp, smooth } from '../core/math.js';
import { SailTrial } from '../navigation/pilotage.js';
import { RenderResolution } from '../render/targets.js';
import { byId } from '../ui/dom.js';
import { t } from '../i18n/language.js';
import { Globe, templeSite } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Cabin } from './cabin.js';
import { Cam } from './camera.js';
import { S } from './state.js';

const TempleView = {
  get active() { return Activity.temple; }, set active(value) { Activity.temple=value; },
  visited: false, near: false, yaw: .16, distance: 29,
  update() {
    const distance = Math.hypot(Globe.dx(Weather.absX()-templeSite.x), Weather.absZ()-templeSite.z);
    const near = distance <= (this.active ? 105 : templeSite.radius);
    if (near === this.near) return;
    this.near = near;
    if (this.near) this.visited = true;
    if (!this.near && this.active) this.toggle();
    byId('temple-look').hidden = !this.near;
  },
  async prepareWater(compiled) {
    const toggle=byId('temple-look');
    toggle.disabled=true;
    await compiled;
    toggle.disabled=false;
  },
  toggle() {
    if (!this.active && (!this.near || byId('temple-look').disabled)) return;
    Cabin.close();
    this.active = !this.active;
    if (this.active) { SailTrial.stop(); this.yaw = .16; this.distance = 29; }
    Cam.first = true;
    const toggle=byId('temple-look');
    toggle.querySelector('use').setAttribute('href',this.active?'#pi-back':'#pi-eye');
    toggle.setAttribute('aria-pressed', String(this.active));
    this.localize();
  },
  localize() {
    const toggle=byId('temple-look'), label=t('settings',this.active?'templeSurface':'templeLook');
    toggle.querySelector('.tool-label').textContent=label;
    toggle.title=t('settings','templeViewShortcut',{label});
    toggle.lang=document.documentElement.dataset.gameLanguage==='zh'?'zh-Hans':'en';
  },
  zoom(metres) {
    this.distance = clamp(this.distance+metres, 11, 39);
  },
  camera(cam) {
    const x = Globe.dx(templeSite.x-Waves.originX), z = templeSite.z-Waves.originZ;
    const r = this.distance;
    // Travel inside the ravine with the surface above the viewer and both
    // silt shelves beneath. The bounded lateral arc stays between its walls.
    cam.pos = [x+Math.sin(this.yaw)*r*.21, -9.7+.029*r+.055*Math.sin(S.t*.53),
      z-4+Math.cos(this.yaw)*r*.69];
    const aspect=RenderResolution.width/Math.max(1,RenderResolution.height);
    const narrow=1-smooth(.58,1.35,aspect);
    cam.tgt = [x-2.15+7.4*narrow, -8.65, z-13]; cam.up = [0,1,0];
    cam.fov=2*Math.atan(Math.max(Math.tan(27.5*Math.PI/180),.40/aspect));
  },
  init() {
    byId('temple-look').onclick=()=>this.toggle();
    this.localize();
    byId('game-language').addEventListener('change',()=>queueMicrotask(()=>this.localize()));
  }
};

export { TempleView };
