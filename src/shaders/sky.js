// Wave, shower and lightning constants shared by the simulation and the translated shaders.
const SWELL_BANDS = 3, WIND_SET_END = 12, SURGE_WAVE = 16, NW = SURGE_WAVE + 1, ND = 16; // surface waves, then normal-only detail
// The first BAKED_RIPPLES detail waves repeat over a RIPPLE_TILE-metre square, so the sea draws them from one baked tile
// (render/passes/ripples.js); the shorter capillaries stay in the sea's shader.
const BAKED_RIPPLES = 12, RIPPLE_TILE = 32;

const LIGHTNING_TRUNK_SEGMENTS=24, LIGHTNING_BRANCH_SEGMENTS=6;
const LIGHTNING_SEGMENTS=LIGHTNING_TRUNK_SEGMENTS+2*LIGHTNING_BRANCH_SEGMENTS;
const SHOWER_INV_WIDTH=.435;
const SHOWER_WIDTH=1536, SHOWER_HEIGHT=384, SHOWER_STRIPS=16;
export { BAKED_RIPPLES, LIGHTNING_BRANCH_SEGMENTS, LIGHTNING_SEGMENTS, LIGHTNING_TRUNK_SEGMENTS, ND, NW, RIPPLE_TILE, SHOWER_HEIGHT, SHOWER_INV_WIDTH, SHOWER_STRIPS, SHOWER_WIDTH, SURGE_WAVE, SWELL_BANDS, WIND_SET_END };
