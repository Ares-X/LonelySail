// The seabed the waves feel near a coast and how much of a wave it leaves.
// The drawn sea and what stands on it (shoaling.wgsl) and the sea height a hull floats on (Waves.height)
// read the same islands through these formulas; tools/shoaling.test.mjs runs
// the shader's copies against them.

// The sea reads this many nearest coasts, two of them from their rock surveys.
const SHOAL_SITES = 6, SHOAL_TILES = 2;
// Beyond this distance past a shore the bed is over 100 m deep and keeps a wave whole.
const SHOAL_REACH = 900;

// 0: no seabed is drawn for the sea (a polar ice shelf), 1: the bed falls away
// radially from the shoreline (legacyIslandHeight), 2: a surveyed rock coast.
function shoalKind(I) {
  return I.iceCap && !I.glacier ? 0 : I.bedrock ? 2 : 1;
}

// Depth below the radial bed at (dx, dz) from the island centre.
function radialDepth(dx, dz, R, a, p) {
  const th = Math.atan2(dz, dx);
  const shape = 1 + a[0] * Math.sin(2 * th + p[0]) + a[1] * Math.sin(3 * th + p[1]) + a[2] * Math.sin(5 * th + p[2]) + a[3] * Math.sin(7 * th + p[3]);
  return (Math.hypot(dx, dz) / (R * shape) - 1) * R * .18 + .3;
}

// A survey stores nothing below its floor. In the last metre above it the
// bed joins the unclipped radial bed, which goes on deepening.
function surveyBed(height, floor, bed) {
  const t = Math.min(1, Math.max(0, height - floor));
  return height + Math.min(0, bed - floor) * (1 - t * t * (3 - 2 * t));
}

// A wave stands no higher than about 0.4 of the depth beneath it (breaking at
// H = 0.78 d); nearer the beach it runs up the sand as swash (island.frag).
// Returns the share of the open-sea displacement y kept over that depth.
function shoalKeep(y, depth) {
  const over = y / (.4 * Math.max(depth, 0) + .015);
  return 1 / Math.sqrt(Math.sqrt(1 + over * over * over * over));
}

export { SHOAL_REACH, SHOAL_SITES, SHOAL_TILES, radialDepth, shoalKeep, shoalKind, surveyBed };
