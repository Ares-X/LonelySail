import { PlaneGeometry, Float32BufferAttribute } from 'three';

// Store coordinates of the entire opening independently of each pane.
export function pane(w, h, cols, i, j, lit) {
  const geo = new PlaneGeometry(w / cols - 0.019, h / 3 - 0.021),
    uv = geo.attributes.uv,
    coords = [];
  if (!lit) return geo;
  for (let k = 0; k < uv.count; k++) coords.push((i + uv.getX(k)) / cols, (j + uv.getY(k)) / 3, w, h);
  geo.setAttribute('opening', new Float32BufferAttribute(coords, 4));
  return geo;
}
