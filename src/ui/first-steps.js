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
import { Chart } from '../navigation/chart.js';
import { HARBOURS, chartLeg } from '../world/geography.js';
import { Weather } from '../world/weather.js';
import { byId, setReadout } from './dom.js';

const key=voyageProgressPrefix()+'first-steps', steps=['helm','sail','port'];
const scripted=isVoyagePreview() || QS.has('test') || QS.has('story');
// A touch captain has the tiller and halyard drawn on the screen, so only the harbour call is told.
const touch=matchMedia('(pointer:coarse)').matches;
let step=scripted ? steps.length : Math.max(Number(readLocal(key,0)),touch ? steps.indexOf('port') : 0);
const tried={helm:false,sail:false};
const paceKey=voyageProgressPrefix()+'pace-hint';
let paceTold=scripted || !!readLocal(paceKey,''), paceUntil=0, awayUntil=0;

// Only the captain's own keys count: the crew steadies the helm by itself on the way out.
// They count in any order, so a line never teaches what the captain is already doing.
function learned() {
  tried.helm||=!!keyHelm.pressedSide();
  tried.sail||=!!keyHalyard.side();
  return tried[steps[step]] ?? !!PortOffice.greeted;
}
// A chance find keeps quiet while a lesson is up: a small screen has room for one of them.
Activity.lesson=step<steps.length;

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
// A boat gets clear of the berth while its captain is still learning the tiller. Say once how to
// find the way back to the harbour office; after that the line waits for the next berth.
function portLine() {
  if (harbourAt()) return 'port';
  awayUntil ||= performance.now()+20000;
  return performance.now()<awayUntil && !Chart.target ? 'away' : '';
}
export function showFirstSteps() {
  const card=byId('first-steps');
  const aboard=underway && Activity.survival==='aboard' && Activity.fishing==='off' && !PassagePilot.target;
  while (aboard && step<steps.length && learned()) writeLocal(key,++step);
  const lesson=!aboard || step>=steps.length ? '' : steps[step]==='port' ? portLine() : steps[step];
  Activity.lesson=!!lesson;
  const line=lesson || (aboard && paceLine() ? 'pace' : '');
  card.hidden=!line;
  if (line) setReadout(card,t('page','firstSteps.'+line+(touch && ['port','away'].includes(line) ? 'Touch' : '')));
}
