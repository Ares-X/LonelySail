import { clamp, lerp, smooth } from '../core/math.js';

// One hull-data object per ship: its sections, half-breadth, sheer, keel and the deck you stand on.
// Physics, deck walking, fishing, anchoring, sound and the hull meshes all read this table; none of
// them evaluates the parametric section itself. The procedural fleet derives the table from the
// shared section below; a ship modelled in Blender will bake the same functions from its source.
// The shared section, in stations where the hull runs from -3.5 (stern) to 3.5 (stem).
const SECTION = {
  hb(z, sternTaper) { const t = z / 3.5; return z > 0 ? 1.12 * Math.pow(Math.max(1 - t * t, 0), 0.62) : 1.12 * Math.sqrt(Math.max(1 - sternTaper * t * t, 0)); },
  sheer(z) { const t = z / 3.5; return 0.62 + 0.36 * Math.pow(Math.max(t, 0), 2) + 0.08 * Math.pow(Math.max(-t, 0), 2); },
  keel(z) { return -0.62 * (1 - Math.pow(Math.abs(z) / 3.62, 3)) - 0.02; },
};
// The frigate's enclosed lower deck needs headroom through the waist.
// The offsets run fair into the original stem and quarter-gallery landings.
const waistStations = [-6.55, -3.8, 7.4, 10.0];

function parametricHull(ship) {
  const halfBeam = z => SECTION.hb(z * 7 / ship.length, ship.sternTaper) * ship.beam / 2.24;
  const deck = z => {
    const sheer = SECTION.sheer(z * 7 / ship.length) * ship.depth;
    return ship.waistRise ? sheer + ship.waistRise * smooth(waistStations[0], waistStations[1], z) * (1 - smooth(waistStations[2], waistStations[3], z)) : sheer;
  };
  const keel = z => SECTION.keel(z * 7 / ship.length) * ship.depth;
  const deckSurface = z => deck(z) - .015;
  // The well is open over the middle 80 % of the deck boards, which reach 98.5 % of the half-breadth.
  const cockpit = ship.id === 'sloop' ? {from: -3.30, to: -.44, width: .8 * .985, sole: z => .503 + .009 * (z + 2.5) ** 2} : null;
  return {
    halfBeam,
    canoeRim: z=>deck(z)+.24+.34*Math.pow(Math.abs(2*z/ship.length),3),
    // Sheer height: the top of the shell, where the flush deck and the rails land.
    deck,
    keel,
    // Physics samples stations as fractions of the length; it keeps that exact arithmetic.
    keelAtStation: fraction => SECTION.keel(7 * fraction) * ship.depth,
    // A point on the shell: s runs 0 at the keel to 1 at the sheer, side is ±1.
    section(centerX, z, s, side, relief) {
      const x = halfBeam(z) * Math.pow(Math.sin(s * Math.PI / 2), .6);
      const y = lerp(keel(z), deck(z), Math.pow(1 - Math.cos(s * Math.PI / 2), .85));
      return [centerX + side * (x + relief), y, z];
    },
    // Half-breadth of the shell at height y, the same section solved for x.
    breadthAt(z, y) {
      const bottom = keel(z), rise = Math.pow(clamp((y - bottom) / (deck(z) - bottom), 0, 1), 1 / .85);
      return halfBeam(z) * Math.pow(rise * (2 - rise), .3);
    },
    // Walkable surfaces: flush planking just under the sheer and, on the fishing sloop, an open
    // cockpit between its end beams whose sole runs lower aft.
    deckSurface,
    cockpit,
    // The deck a crewman stands on at (x, z): the cockpit sole inside the well, the flush planking elsewhere.
    walkable: (x, z) => cockpit && z > cockpit.from && z < cockpit.to && Math.abs(x) < cockpit.width * halfBeam(z)
      ? cockpit.sole(z) : deckSurface(z),
  };
}

const tables = new WeakMap();
export function hullData(ship) {
  let hull = tables.get(ship);
  if (!hull) tables.set(ship, hull = parametricHull(ship));
  return hull;
}
