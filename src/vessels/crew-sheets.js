import { smooth } from '../core/math.js';
import { drawingAngle, noGoAngle } from './boat-state.js';

// How the crew works the sails when the boat has too little way for the rudder.
// Stalled inside the eye of the wind they let the sheets run: a sail hauled flat
// on the centreline weathervanes the bow back into the wind and pins it there.
// Caught there with the helm over, they hold the sail aback on the side that turns
// the bow the way the helm asks, until the bow lies off the wind; then they sheet
// in on the new side. Going astern the rudder works the other way round, so the
// helm asks for the opposite turn.
// turn: the way the helm wants the bow to swing, in the sign of the heading.
// letRun: 0 for the ordinary trim, 1 for sheets fully eased.
export function crewSheets(boat, awa, steer) {
  const headway = boat.u - boat.waterFlow[5];
  // A backed square rig needs to finish swinging off the wind. Once
  // drawing, don't back it again each time a wave runs past the rudder.
  const noGo = boat.aback ? noGoAngle(boat.ship) : drawingAngle(boat.ship);
  const turn = Math.sign(steer) * (headway < 0 ? -1 : 1);
  if (!turn || headway > .2 || awa > noGo + .2) boat.aback = 0;
  else if (awa < noGo && headway < .2) boat.aback = 1;
  const inIrons = smooth(noGo, noGo - .2, awa) * smooth(1, .3, headway);
  return {turn, letRun: Math.max(inIrons, boat.aback)};
}
