// The first minutes of a new captain, one line at a time: steer, work the sail, then call at the
// harbour office. A line leaves for good once the captain has done it, and nothing waits on it.
// The first passage out in open water also names the 3x pace, once.
import { t } from '../i18n/language.js';
import { harbourAt } from '../harbour/port.js';
import { readLocal, voyageProgressPrefix, writeLocal } from '../storage/keys.js';
import { Activity } from '../voyage/activity.js';
import { keyHalyard, keyHelm, PassagePilot, PortOffice } from '../voyage/aboard.js';
import { QS, isVoyagePreview } from '../voyage/catalog.js';
import { manualPace } from '../voyage/routes.js';
import { underway } from '../voyage/state.js';
import { HARBOURS, chartLeg } from '../world/geography.js';
import { Weather } from '../world/weather.js';
import { byId, setReadout } from './dom.js';

const key=voyageProgressPrefix()+'first-steps', steps=['helm','sail','port'];
const scripted=isVoyagePreview() || QS.has('test') || QS.has('story');
let step=scripted ? steps.length : Number(readLocal(key,0));
const paceKey=voyageProgressPrefix()+'pace-hint';
let paceTold=scripted || !!readLocal(paceKey,''), paceUntil=0;

// Only the captain's own keys count: the crew steadies the helm by itself on the way out.
function learned() {
  if (steps[step]==='helm') return !!keyHelm.pressedSide();
  if (steps[step]==='sail') return !!keyHalyard.side();
  return !!PortOffice.greeted;
}

// Told until the captain tries it, or for twenty seconds.
function paceLine() {
  if (paceTold || !manualPace.available()) return false;
  const x=Weather.absX(), z=Weather.absZ();
  if (!paceUntil && !manualPace.fast && HARBOURS.some(port=>chartLeg(x,z,port.x,port.z).range<300)) return false;
  paceUntil ||= performance.now()+20000;
  if (!manualPace.fast && performance.now()<paceUntil) return true;
  paceTold=true; writeLocal(paceKey,'1');
  return false;
}
export function showFirstSteps() {
  const card=byId('first-steps');
  const aboard=underway && Activity.survival==='aboard' && Activity.fishing==='off' && !PassagePilot.target;
  while (aboard && step<steps.length && learned()) writeLocal(key,++step);
  // Out of harbour there is no office to call at; the line waits for the next berth.
  const line=!aboard ? '' : step<steps.length && (steps[step]!=='port' || harbourAt()) ? steps[step] : paceLine() ? 'pace' : '';
  card.hidden=!line;
  if (line) setReadout(card,t('page','firstSteps.'+line));
}
