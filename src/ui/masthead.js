import { t } from '../i18n/language.js';
import fittingsZh from '../i18n/ship-fittings.zh.js';
import { chartedPlaceName } from '../i18n/world-places.js';
import { byId, setReadout } from './dom.js';

// Settings pauses the voyage. Use what the player is already looking at rather than asking for another frame.
let shownPlace,shownShip,shownName;

export function localizeMasthead() {
  if (shownPlace!==undefined) showMastheadLocation(shownPlace);
  if (shownShip) showMastheadVessel(shownShip,shownName);
}

export function showMastheadLocation(place) {
  shownPlace=place;
  setReadout(byId('deck-location'), place ? chartedPlaceName(place) : t('navigation','chartUnchartedWater'));
}

export function showMastheadVessel(ship, customName) {
  shownShip=ship; shownName=customName;
  // The shipwright uses the same official names, keyed by hull rather than display text.
  const key='repairShip-'+ship.id;
  const name=customName || (fittingsZh[key]===ship.name ? t('ship-fittings',key) : ship.name);
  setReadout(byId('deck-vessel'),name);
}
