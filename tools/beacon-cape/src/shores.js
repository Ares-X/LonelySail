export { shores, ground } from '../../../src/world/port-shores.js';

export function pathLength({ points }) {
  return points.slice(1).reduce((sum, [x, y, z], i) => {
    const [a, b, c] = points[i];
    return sum + Math.hypot(x - a, y - b, z - c);
  }, 0);
}
