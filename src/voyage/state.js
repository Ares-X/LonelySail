// Shared voyage clock and motion state persist across simulation and presentation frames.
export const S = {
  t: 0,
  simT: 0,
  wt: 0,
  clockSlowed: false,
  windTravel: [0, 0],
  cloudOff: [0, 0],
  gust: {k: 1, shelter: 1, dir: 0, shiftX: 0, shiftZ: 0},
  lanternOn: 0,
  lampPower: 1,
  slam: 0,
  pendingHullSound: null,
  lastLandingAt: -Infinity,
  polarCompass: 0,
  worldCircuit: null,
  dist: 0
};

export let scenePresented = false;
export function presentFirstFrame() {scenePresented=true;}

// Whether the save has been read, or could not be, and the boat lies where this voyage begins.
export let voyagePlaced = false;
export function placeVoyage() {voyagePlaced=true;}

export let underway = false;
export function setUnderway(value) {underway=value;}

export let recoveredVoyage;
export function setRecoveredVoyage(value) {recoveredVoyage=value;}

// The saved position this voyage resumes from, if any.
export let resumeVoyage;
export function setResumeVoyage(value) {resumeVoyage=value;}
