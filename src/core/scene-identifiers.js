// Stable scene names used by the player and by CAD/asset inspection tools.
// The sea-only observer stages the same technical keys instead of these names.
export { default } from '../i18n/scene-labels.zh.js';

import places from '../i18n/world-places.zh.js';
import ports from '../i18n/port-office.zh.js';
import fish from '../i18n/fishing-journal.zh.js';
import weather from '../i18n/settings.zh.js';
import ships from '../i18n/ship-fittings.zh.js';
import nav from '../i18n/navigation.zh.js';

export const authoredPlace=key=>places[key];
export const authoredPort=key=>ports[key];
export const authoredFish=key=>fish[key];
export const authoredWeather=key=>weather[key];
export const authoredShip=key=>ships['repairShip-'+key];
export const authoredNavigation=key=>nav[key];

import boatyard from '../i18n/boatyard-card.zh.js';
export const originalBoatyard=key=>boatyard[key];
export const originalFitting=key=>ships[key];
