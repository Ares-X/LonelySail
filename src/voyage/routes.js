import { bootRoot, graphicsRecoveryMode } from '../startup/cover-state.js';
import { QS, fromRlyeh, voyage } from './catalog.js';
import { byId, setReadout, setReadoutAttribute } from '../ui/dom.js';
import { TempleView } from '../navigation/chart.js';
import { PassagePilot, SailTrial } from '../navigation/pilotage.js';
import { Naturalist } from '../journal/naturalist.js';
import { Fishing } from '../fishing/angling.js';
import { VoyageSurvival } from './survival.js';
import { readGraphicsVoyage } from './position.js';
import { Anchorage } from './anchorage.js';

let recoveredVoyage, underway=false;
function restoreVoyageEntry(){
  recoveredVoyage=graphicsRecoveryMode ? readGraphicsVoyage() : null;
  underway= !!voyage || !!recoveredVoyage || QS.has('nostart');
bootRoot.toggleAttribute('data-direct-voyage',underway || fromRlyeh);
}
// Scripted scenes open at their authored pace. The helm can switch pace once aboard.
const manualPace = {
  fast: false,
  // Catch-up checks this on every step. The live collection also sees new panels.
  dialogs: document.getElementsByTagName('dialog'),
  available() {
    const sailing=underway && !Anchorage.point && !VoyageSurvival.forcedPace && !PassagePilot.target && SailTrial.phase!=='sailing' && Fishing.phase==='off' &&
      !Naturalist.active && !TempleView.active;
    if (!sailing) return false;
    for (const panel of this.dialogs) if (panel.open) return false;
    return true;
  },
  sync() {
    const button=byId('manual-pace');
    button.toggleAttribute('hidden', !this.available());
    setReadout(button, this.fast?'快航 3×':'原速 1×');
    setReadoutAttribute(button, 'aria-pressed', String(this.fast));
  }
};

function setUnderway(value) {underway=value;}

export { manualPace, recoveredVoyage, restoreVoyageEntry, setUnderway, underway };
