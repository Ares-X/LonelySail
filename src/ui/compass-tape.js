import { byId, setReadout } from './dom.js';
import { t } from '../i18n/language.js';

/* The heading tape is built once. Each update only moves the scale and bearing marks. */
const DEG_PX = 3;
const POINTS = ['N','NE','E','SE','S','SW','W','NW'];
const directionText = point => t('navigation','compass'+point);
const CompassTape = {
  half: 0, heading: null, marks: {},
  courseDegrees: null, courseBearing: '',
  init() {
    const scale = byId('compass-scale');
    const labels = [];
    for (let d = -180; d <= 540; d += 45) {
      const label = document.createElement('span');
      label.dataset.compassPoint = POINTS[((d % 360) + 360) % 360 / 45];
      label.style.left = (d + 180) * DEG_PX + 'px';
      if (d % 90 === 0) label.className = 'cardinal';
      labels.push(label);
    }
    scale.replaceChildren(...labels);
    this.localize();
    scale.style.width = 720 * DEG_PX + 'px';
    // Measured lazily: the tape has no width until the voyage is underway.
    addEventListener('resize', () => { this.half = 0; this.marks = {}; });
  },
  localize() {
    const scale = byId('compass-scale');
    scale.lang = byId('course-read').lang = document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en';
    for (const label of scale.children) label.textContent = directionText(label.dataset.compassPoint);
    // Settings can change while the voyage frame loop is paused.
    this.refreshCourse();
  },
  direction(deg) { return directionText(POINTS[Math.round(deg / 45) % POINTS.length]); },
  refreshCourse() {
    if (this.courseDegrees!==null)
      setReadout(byId('course-read'), this.courseBearing + ' ' + this.direction(this.courseDegrees));
  },
  /** Heading in compass degrees, 0 = north, clockwise. */
  setHeading(deg, bearing) {
    this.courseDegrees = deg;
    this.courseBearing = bearing;
    this.refreshCourse();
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
