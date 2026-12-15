// V6's centre line, landings and tread heights in local metres.
const smooth=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};
export const first = 4.714,
  run = 0.402;
const landings = [
  [8, 11],
  [18, 22],
  [30, 33],
  [41, 45],
  [54, 57],
  [62, 65],
];
export const treads = Array.from({ length: 65 }, (_, i) => {
  const steps =
    i + 1 - landings.reduce((sum, [lo, hi]) => sum + Math.max(0, Math.min(i + 1, hi) - lo), 0);
  return steps * 0.17;
});
export function lane(d) {
  const x =
    -1.12 * smooth(6.1, 10.4, d) +
    3.37 * smooth(10.4, 17.1, d) -
    4.06 * smooth(17.1, 24.45, d) +
    1.02 * smooth(25, 31, d);
  const width = 1.44 - 0.42 * smooth(6, 23, d) + 0.135 * Math.sin(0.88 * d + 2.37);
  const i = Math.min(treads.length - 1, Math.max(0, Math.floor((d - first) / run)));
  return { x, width, y: d < first ? 0 : treads[i] };
}


export function stairFlight(x,y,z,endY,endZ,width) {
  const scale=[width,(endY-y)/treads.at(-1),(z-endZ)/(run*treads.length)];
  const origin=[x,y,z+first*scale[2]];
  const end=[x+lane(first+run*treads.length).x*width,endY,endZ];
  return {origin,scale,end};
}
