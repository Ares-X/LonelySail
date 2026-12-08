import { byId } from './dom.js';

/* The heading tape is built once. Each update only moves the scale and bearing marks. */
const DEG_PX = 3;
const POINTS = ['北','东北','东','东南','南','西南','西','西北'];
const CompassTape = {
  half: 0, heading: null, marks: {},
  init() {
    const scale = byId('compass-scale');
    let labels = '';
    for (let d = -180; d <= 540; d += 45) {
      const point = POINTS[((d % 360) + 360) % 360 / 45];
      labels += '<span style="left:' + (d + 180) * DEG_PX + 'px"' + (d % 90 ? '' : ' class="cardinal"') + '>' + point + '</span>';
    }
    scale.innerHTML = labels;
    scale.style.width = 720 * DEG_PX + 'px';
    // Measured lazily: the tape has no width until the voyage is underway.
    addEventListener('resize', () => { this.half = 0; this.marks = {}; });
  },
  /** Heading in compass degrees, 0 = north, clockwise. */
  setHeading(deg) {
    const d = Math.round(deg * 4) / 4;
    if (d === this.heading) return;
    this.heading = d;
    byId('compass-scale').style.transform = 'translateX(' + -(d + 180) * DEG_PX + 'px)';
  },
  /** Places a bearing mark relative to the bow (degrees clockwise), or hides it with null. */
  mark(id, relative) {
    const el = byId(id);
    if (relative === null) { if (!el.hidden) el.hidden = true; this.marks[id] = null; return; }
    const wrapped = ((relative % 360) + 540) % 360 - 180;
    if (!this.half) this.half = byId('compass-tape').clientWidth / 2;
    const limit = this.half * .78;
    const x = Math.round(Math.max(-limit, Math.min(limit, wrapped * DEG_PX)));
    if (el.hidden) el.hidden = false;
    if (this.marks[id] === x) return;
    this.marks[id] = x;
    el.style.transform = 'translateX(' + x + 'px)';
    el.classList.toggle('edge', Math.abs(wrapped * DEG_PX) > limit);
  }
};

export { CompassTape };
