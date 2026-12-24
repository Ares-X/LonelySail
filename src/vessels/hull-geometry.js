import { hullData } from './hull-data.js';

// Attach points share one shape: a position in the hull frame and, where a crewman faces somewhere, a yaw.
// Standing and seated eye heights are added above the same navigable deck point.
function deckStation(x,y,z,yaw=0) {
  return {at:[x,y,z],yaw};
}
// The angler stands at a fraction of the length and holds the rod outboard of the starboard rail.
function fishingHand(ship,station,handHeight,yaw) {
  const z=station*ship.length, hull=hullData(ship);
  return {at:[ship.hullOffset+hull.halfBeam(z)+.49,hull.deck(z)+handHeight,z],yaw};
}
function addPennant(mesh, z, top, length, height, color, notch) {
  // Both edges reach the tip; the midline is shortened for a swallowtail.
  const painted = typeof color === 'function';
  const columns = painted ? 48 : 12, rows = painted ? 32 : 2;
  const point = (station, hem) => {
    const t = station / columns * (1 - notch * (1 - Math.abs(hem * 2 - 1)));
    return {pos: [0, top - height * hem, z - length * t], cloth: [t, length, hem], ink: painted ? color(t, hem) : color};
  };
  for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
    const a = point(i, j/rows), b = point(i+1, j/rows);
    const c = point(i+1, (j+1)/rows), d = point(i, (j+1)/rows);
    mesh.tri(a.pos,b.pos,c.pos,[a.ink,b.ink,c.ink],14,[a.cloth,b.cloth,c.cloth]);
    mesh.tri(a.pos,c.pos,d.pos,[a.ink,c.ink,d.ink],14,[a.cloth,c.cloth,d.cloth]);
  }
}

export { addPennant, deckStation, fishingHand };
