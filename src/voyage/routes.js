import { Activity } from './activity.js';
import { bootRoot, graphicsRecoveryMode } from '../startup/cover-state.js';
import { QS, fromRlyeh, voyage } from './catalog.js';
import { byId, setReadout, setReadoutAttribute } from '../ui/dom.js';
import { t } from '../i18n/language.js';

import { PassagePilot } from '../navigation/pilotage.js';


import { VoyageSurvival } from './survival.js';
import { readGraphicsVoyage } from './position.js';
import { Anchorage } from './anchorage.js';
import { setUnderway, underway, recoveredVoyage, setRecoveredVoyage } from './state.js';

function restoreVoyageEntry(){
  setRecoveredVoyage(graphicsRecoveryMode ? readGraphicsVoyage() : null);
  setUnderway(!!voyage || !!recoveredVoyage || QS.has('nostart'));
  bootRoot.toggleAttribute('data-direct-voyage',underway || fromRlyeh);
}
// Scripted scenes open at their authored pace. The helm can switch pace once aboard.
const manualPace = {
  fast: false,
  // Catch-up checks this on every step. The live collection also sees new panels.
  dialogs: document.getElementsByTagName('dialog'),
  available() {
    const sailing=underway && !Anchorage.point && !VoyageSurvival.forcedPace && !PassagePilot.target && Activity.trial!=='sailing' && Activity.fishing==='off' &&
      !Activity.naturalist && !Activity.temple;
    if (!sailing) return false;
    for (const panel of this.dialogs) if (panel.open) return false;
    return true;
  },
  sync() {
    const button=byId('manual-pace');
    button.toggleAttribute('hidden', !this.available());
    setReadout(button, t('settings',this.fast ? 'manualPaceFast' : 'manualPaceNormal'));
    setReadoutAttribute(button, 'aria-pressed', String(this.fast));
  }
};

export { manualPace, restoreVoyageEntry };
