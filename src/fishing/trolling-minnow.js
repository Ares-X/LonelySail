// Reversible trial for the existing shallow minnow; speed is the hull's
// longitudinal speed relative to its keel flow, not the ground speed.
const idle=Object.freeze({travel:0,drive:0,reason:'idle'});
export function trollMotion(dt,throughWater,abaft,range,scope) {
  if (throughWater<=.18 || abaft<=0 || range<=scope) return idle;
  const travel=Math.min(range-scope,throughWater*dt);
  // A fast boat still pulls a taut line, but does not present a swimming lure.
  // This trial envelope is not a claim about real fish or bite rates.
  if (throughWater>2.65) return {travel,drive:0,reason:'fast'};
  return {travel,drive:Math.min(1,travel/(dt*1.2)),reason:'drawing'};
}
