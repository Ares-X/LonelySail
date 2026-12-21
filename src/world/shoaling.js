// A wave stands no higher than about 0.4 of the depth beneath it (breaking at
// H = 0.78 d); nearer the beach it runs up the sand as swash (island.frag).
// Returns the share of the open-sea displacement y kept over that depth.
// ocean.vert draws the same limit (tools/shoaling.test.mjs).
function shoalKeep(y, depth) {
  const over = y / (.4 * Math.max(depth, 0) + .015);
  return 1 / Math.sqrt(Math.sqrt(1 + over * over * over * over));
}

export { shoalKeep };
