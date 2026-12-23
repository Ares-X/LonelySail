// What the player is busy with. Each owner module writes its own field through an accessor
// on its object (Fishing.phase, TempleView.active, ...); everyone else reads it from here so
// that asking "may I start something?" does not pull in the owner and its dependencies.
export const Activity = {
  fishing: 'off',      // Fishing.phase
  temple: false,       // TempleView.active
  naturalist: false,   // Naturalist.active
  trial: 'idle',       // SailTrial.phase
  survival: 'aboard',  // VoyageSurvival.phase
  lesson: false,       // first-steps.js: a first-voyage line is on the screen
  encounter: null,     // VoyageEncounters.active
  fogShip: null        // FogShip.active
};
