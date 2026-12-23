import { PlaneGeometry, Float32BufferAttribute } from 'three';

// Store coordinates of the entire opening independently of each pane. whole is the height of a single sheet.
export function pane(w, h, cols, i, j, lit, whole) {
  const geo = new PlaneGeometry(w / cols - 0.019, whole ?? h / 3 - 0.021),
    uv = geo.attributes.uv,
    coords = [];
  if (!lit) return geo;
  for (let k = 0; k < uv.count; k++) coords.push((i + uv.getX(k)) / cols, whole ? uv.getY(k) : (j + uv.getY(k)) / 3, w, h);
  geo.setAttribute('opening', new Float32BufferAttribute(coords, 4));
  return geo;
}
