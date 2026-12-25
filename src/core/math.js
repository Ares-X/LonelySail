import { authoredNavigation } from './scene-identifiers.js';
/* ============================================================
   LonelySail — a procedural ocean voyage
   core: math + GL helpers
   ============================================================ */
const TAU = Math.PI * 2;
const radiansPerDegree = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const scale3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const norm3 = a => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const angWrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// A conservative box or upright cylinder must overlap all six clip planes of the requested view.
// Island boxes are centered on the sea; birds pass their altitude explicitly.
function inView(vp, x, z, radius, height, y=0, cylindrical=false) {
  for (let axis = 0; axis < 3; axis++) for (let sign = -1; sign <= 1; sign += 2) {
    const nx=vp[3]+sign*vp[axis], ny=vp[7]+sign*vp[axis+4], nz=vp[11]+sign*vp[axis+8];
    const span=cylindrical ? Math.hypot(nx,nz) : Math.abs(nx)+Math.abs(nz);
    const farthest=nx*x+ny*y+nz*z+vp[15]+sign*vp[axis+12]+radius*span+height*Math.abs(ny);
    if (farthest < 0) return false;
  }
  return true;
}

const M4 = {
  ident() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  persp(fovy, asp, n, f) {
    const t = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
    m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m;
  },
  lookAt(e, c, up) {
    const z = norm3([e[0] - c[0], e[1] - c[1], e[2] - c[2]]);
    const x = norm3(cross3(up, z)); const y = cross3(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -dot3(x, e), -dot3(y, e), -dot3(z, e), 1]);
  },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s;
    } return o;
  },
  inv(m) {
    const o = new Float32Array(16);
    const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7],
      a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11,
      b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30,
      b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let d = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06; d = 1 / d;
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * d; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * d;
    o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * d; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * d;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * d; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * d;
    o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * d; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * d;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * d; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * d;
    o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * d; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * d;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * d; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * d;
    o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * d; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * d;
    return o;
  },
  // T * Ry(yaw) * Rx(pitch) * Rz(roll)
  trs(p, yaw, pitch, roll) {
    // Keep the Float32 rounding of the three basis rotations and the first
    // matrix product. Hull contacts and camera poses share these transforms.
    const cy=Math.fround(Math.cos(yaw)), sy=Math.fround(Math.sin(yaw));
    const cp=Math.fround(Math.cos(pitch)), sp=Math.fround(Math.sin(pitch));
    const cr=Math.fround(Math.cos(roll)), sr=Math.fround(Math.sin(roll));
    const sysp=Math.fround(sy*sp), cysp=Math.fround(cy*sp);
    const m=new Float32Array(16);
    // The dot products start at +0, including rotations about a single axis.
    m[0]=0+cy*cr+sysp*sr; m[1]=0+cp*sr; m[2]=0-sy*cr+cysp*sr;
    m[4]=0-cy*sr+sysp*cr; m[5]=0+cp*cr; m[6]=0+sy*sr+cysp*cr;
    m[8]=0+sy*cp; m[9]=0-sp; m[10]=0+cy*cp;
    m[12]=p[0]; m[13]=p[1]; m[14]=p[2]; m[15]=1;
    return m;
  },
  xform(m, v, out=[]) {
    const x=v[0], y=v[1], z=v[2];
    out[0]=m[0]*x + m[4]*y + m[8]*z + m[12];
    out[1]=m[1]*x + m[5]*y + m[9]*z + m[13];
    out[2]=m[2]*x + m[6]*y + m[10]*z + m[14];
    return out;
  },
  xdir(m, v) { return [m[0] * v[0] + m[4] * v[1] + m[8] * v[2], m[1] * v[0] + m[5] * v[1] + m[9] * v[2], m[2] * v[0] + m[6] * v[1] + m[10] * v[2]]; },
};

const bearingDeg = angle => ((angle / radiansPerDegree % 360) + 360) % 360;
const compassKey = deg => ['N','NE','E','SE','S','SW','W','NW'][Math.round(deg / 45) % 8];
const compassPoint = deg => authoredNavigation('compass'+compassKey(deg));

export { TAU, radiansPerDegree, clamp, lerp, smooth, mix3, scale3, add3, norm3, cross3, dot3, angWrap, mulberry32, inView, M4, bearingDeg, compassKey, compassPoint };
