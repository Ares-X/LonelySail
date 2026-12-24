/* ---------- boat / props ---------- */
const CLAW_OPENING = -1.53; // signed angle from the peak to the forward horn
const junkDeckWashSpan=3.2;
const coastMaterial={grassBlade:7.40625,flightFeathers:7.25,pineBark:7.3125,stiltRoot:7.328125,weatheredBark:7.34375,pineNeedles:7.375,mangroveLeaves:7.4375,leafSprig:7.453125,coastalScrub:7.46875,hillsideTrees:7.484375,talus:8.0625,coastalBed:8.09375,quayStone:8.3125,drownedStone:8.4375};
const pearlGlass = {sash:28, lantern:29};
const pearlFinish = {carved:30, bronze:32, shingle:33};
const farPierLens=3.25; // the second green light on the finished landing stage
const shoreCanvas=19.25; // dock awnings, postal sails and hand-sized signal flags
const pearlSideLamp = [2.27,6.44,-14.06];
const pearlMastMaterial = 34;
const wheelWood = {felloe:36, spoke:37};
// Mean albedo of the tarred hemp, shared by the tubes and the filtered sailing rig.
const pearlHemp = [.8439,.7395,.5916], pearlSheetTone = .15;
const pearlYardZ = .34;
export { CLAW_OPENING, coastMaterial, farPierLens, junkDeckWashSpan, pearlFinish, pearlGlass, pearlHemp, pearlMastMaterial, pearlSheetTone, pearlSideLamp, pearlYardZ, shoreCanvas, wheelWood };
