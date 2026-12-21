// The opening page: continue, a new game, free sailing or a one-life hardcore voyage.
// Each choice but continuing the story reloads into its own save slot and casts off.
import { byId, confirmAction, toast } from '../ui/dom.js';
import { voyageSlot, writeSession } from '../storage/keys.js';
import { hasSave, markHardcoreDeath } from '../storage/slots.js';
import { Ledger } from '../storage/ledger.js';
import { SaveArchive } from '../storage/save-archive.js';
import { saveMessage } from '../storage/save-messages.js';
import { underway } from '../voyage/state.js';
import { departureRecoveryKey } from './cover-state.js';
import { startupText } from './player-text.js';

function slotURL(slot) {
  const url=new URL(location.href);
  for (const name of ['voyage','scene','encounter','mark']) url.searchParams.delete(name);
  if (slot!=='story') url.searchParams.set('voyage',slot);
  url.hash='';
  return url.href;
}
// The next document finds this and casts off without a second click.
function sailAt(url) {
  writeSession(departureRecoveryKey,url);
  if (url===location.href) location.reload();
  else location.assign(url);
}
function label(button,key) {
  button.dataset.startupLabel=key;
  button.firstChild.textContent=startupText(key)+' ';
}
function caption(button,key) {
  const line=button.querySelector('small');
  line.dataset.startupText=key;
  line.textContent=startupText(key);
}

async function startNewGame() {
  const damaged=Ledger.damagedAccount;
  if (damaged) {
    const reason=saveMessage(Ledger.incompatibleAccount?'version':'unreadable');
    if (!await confirmAction(reason,saveMessage('restart'),saveMessage('start'))) return;
  } else if (!await confirmAction(startupText('newGame'),startupText('backupStory'),startupText('backupStart'))) return;
  const url=slotURL(voyageSlot);
  writeSession(departureRecoveryKey,url);
  if (url!==location.href) history.replaceState(history.state,'',url);
  try {
    if (damaged) await SaveArchive.restartUnreadable();
    else await SaveArchive.startOver();
  }
  catch (error) { writeSession(departureRecoveryKey,''); toast(startupText('newGameFailed',{detail:error.message})); }
}

async function startHardcore(alive) {
  if (alive) {
    if (!await confirmAction(startupText('restartHardcore'),startupText('eraseHardcore'),startupText('eraseStart'))) return;
    markHardcoreDeath();
  }
  sailAt(slotURL('hardcore'));
}

export async function openStartScreen() {
  if (voyageSlot!=='preview') Ledger.ready.catch(()=>{
    // Storage denial and a blocked database are not invalid saves.
    if (!Ledger.damagedAccount) return;
    if (voyageSlot!=='story' || underway) return startNewGame();
    byId('launch').hidden=true;
    byId('new-game').querySelector('small').textContent=saveMessage(Ledger.incompatibleAccount?'version':'unreadable');
  });
  if (voyageSlot!=='story') {
    if (voyageSlot!=='preview') {
      const back=byId('practice-return');
      back.hidden=false; back.dataset.startupText='backToStart';
      back.textContent=startupText('backToStart'); back.href=slotURL('story');
    }
    return;
  }
  // An unreadable story save is still a save: never offer to start over it silently.
  const [story,hardcore,free]=await Promise.all([hasSave('story').catch(()=>true),hasSave('hardcore').catch(()=>false),hasSave('free').catch(()=>true)]);
  // Two saves read as two parallel voyages, so neither button needs a caption to tell them apart.
  if (!underway) label(byId('launch'),!story ? 'newGame' : hardcore ? 'continueStory' : 'continueGame');
  if (hardcore) {
    caption(byId('hardcore-mode'),'eraseCaption');
  }
  if (free) {
    label(byId('free-mode'),'continueFree');
    caption(byId('free-mode'),'freeResume');
  }
  byId('new-game').hidden=!story;
  byId('continue-hardcore').hidden=!hardcore;
  byId('free-mode').hidden=byId('hardcore-mode').hidden=false;
  byId('new-game').onclick=startNewGame;
  byId('continue-hardcore').onclick=()=>sailAt(slotURL('hardcore'));
  byId('free-mode').onclick=()=>sailAt(slotURL('free'));
  byId('hardcore-mode').onclick=()=>startHardcore(hardcore);
}
