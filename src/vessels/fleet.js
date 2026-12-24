// Every ship a player can own, with the geometry that builds her.
import { uploadVessel } from './geometry.js';
import { buildDoubleCanoe } from './double-canoe.js';
import { buildEvernight } from './evernight.js';
import { FLEET_SPECS } from './fleet-catalog.js';
import { buildJunkGeometry } from './junk-geometry.js';
import { buildNightCrow } from './night-crow.js';
import { buildSloopGeometry } from './sloop-geometry.js';

// geometry(ship) lays her out in memory; build(ship) also puts her on the graphics card.
const geometries={sloop:buildSloopGeometry, corsair:buildNightCrow, junk:buildJunkGeometry, catamaran:buildDoubleCanoe, 'black-pearl':buildEvernight};
const FLEET=FLEET_SPECS.map(ship=>({...ship, geometry:geometries[ship.id], build:hull=>uploadVessel(geometries[ship.id](hull))}));

export { FLEET };
