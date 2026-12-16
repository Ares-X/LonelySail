import { FLEET_SPECS } from './fleet-catalog.js';
import { buildBlackPearl } from './square-riggers.js';

const observerRig = { id: 'black-pearl', build: buildBlackPearl };
// Keep all waterplane specifications. The five read-only passages only ever
// build Evernight; the normal game still uses the complete vessel catalogue.
const observerFleet = FLEET_SPECS.map(ship => ({
  ...ship, build: ship.id === observerRig.id ? observerRig.build : undefined
}));
const observerShip = observerFleet.find(ship => ship.id === observerRig.id);

export { observerFleet, observerShip };
