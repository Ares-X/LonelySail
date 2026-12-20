// The first minutes of a new captain, one line at a time: steer, work the sail, then call at the
// harbour office. A line leaves for good once the captain has done it, and nothing waits on it.
import { t } from '../i18n/language.js';
import { harbourAt } from '../harbour/port.js';
import { readLocal, voyageProgressPrefix, writeLocal } from '../storage/keys.js';
import { Activity } from '../voyage/activity.js';
import { input, PassagePilot } from '../voyage/aboard.js';
import { QS, isVoyagePreview } from '../voyage/catalog.js';
import { underway } from '../voyage/state.js';
import { byId, setReadout } from './dom.js';

const key=voyageProgressPrefix()+'first-steps', steps=['helm','sail','port'];
let step=isVoyagePreview() || QS.has('test') || QS.has('story') ? steps.length : Number(readLocal(key,0));

function learned() {
  if (steps[step]==='helm') return !!input.steer;
  if (steps[step]==='sail') return !!input.sail;
  return byId('port-office').open;
}
export function showFirstSteps() {
  const card=byId('first-steps');
  const aboard=underway && Activity.survival==='aboard' && Activity.fishing==='off' && !PassagePilot.target;
  while (aboard && step<steps.length && learned()) writeLocal(key,++step);
  // Out of harbour there is no office to call at; the line waits for the next berth.
  card.hidden=!aboard || step>=steps.length || (steps[step]==='port' && !harbourAt());
  if (!card.hidden) setReadout(card,t('page','firstSteps.'+steps[step]));
}
