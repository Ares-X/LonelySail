import { byId, confirmAction, toast } from '../ui/dom.js';
import { randomId } from '../core/voyage-random.js';
import { AccountSchema } from '../storage/account-schema.js';
import { Ledger } from '../storage/ledger.js';
import { voyageSlot, writeSession } from '../storage/keys.js';
import { QS } from '../voyage/catalog.js';
import { bootRoot, departureRecoveryKey } from './cover-state.js';
import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { harbourAt } from '../harbour/port.js';
import { StoryEvents } from '../story/events.js';
import { storyRecord } from '../story/facts.js';
import { underway } from '../voyage/state.js';
import { rainCue } from '../voyage/rain-lighthouse.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { Weather } from '../world/weather.js';

// Explicit acceptance entry until the complete prologue becomes the default for new games.
export const storyPrologueCandidate=voyageSlot==='story' && QS.get('story-prologue')==='1' && !location.hash &&
  !['scene','encounter','mark','nostart'].some(key=>QS.has(key));

let newStory=false, changing=false, berthing=false, berthAttempted=false, berthReported=false;
const stage=()=>Ledger.state.navigation.prologue;

export function startStoryPrologue(account) {
  account.navigation.prologue='rain';
  storyRecord.learn(account.story,'prologue_started','startup:prologue');
}

export function offerStoryPrologue(fresh) {
  if (!storyPrologueCandidate) return;
  newStory=fresh;
  if (stage()) bootRoot.dataset.storyPrologue=stage();
  if (!fresh && stage()!=='rain') return;
  const skip=document.createElement('button');
  skip.type='button'; skip.id='prologue-skip';
  skip.className=fresh ? 'departure-choice' : 'hud-button';
  skip.textContent='跳过序章';
  (fresh ? byId('free-mode').parentElement : byId('deck-tools')).append(skip);
  if (!fresh && !underway) {
    const openingSkip=skip.cloneNode(true);
    openingSkip.id='prologue-skip-opening'; openingSkip.className='departure-choice';
    openingSkip.onclick=skipPrologue;
    byId('free-mode').parentElement.append(openingSkip);
  }
  skip.onclick=skipPrologue;
}

async function changePrologue(next) {
  if (changing) return;
  changing=true;
  try {
    const archiveId=randomId(4);
    await Ledger.change((draft,_store,hasCaptain)=>{
      const {navigation}=draft;
      if (hasCaptain && (navigation.prologue!=='rain' || next!=='skipped'))
        throw Error('已有剧情存档，请继续或先备份再开始新游戏。');
      if (navigation.casualty || navigation.position?.swimmer) throw Error('请先处理当前海难。');
      if (!hasCaptain) draft.fleet=AccountSchema.fresh().fleet;
      draft.archiveId=archiveId;
      if (next==='rain') startStoryPrologue(draft);
      else navigation.prologue='skipped';
      if (hasCaptain) Object.assign(navigation,{
        epoch:navigation.epoch+1,berth:'home',position:null,casualty:null,weatherTime:0
      });
    },()=>Ledger.prepareArchiveReload());
    writeSession(departureRecoveryKey,location.href);
    location.reload();
  } catch (error) { changing=false; toast(error.message); }
}

async function skipPrologue() {
  if (newStory || await confirmAction('跳过序章','保留剧情存档，从普通航程出发。','跳过')) await changePrologue('skipped');
}

export function launchStoryPrologue() {
  if (!newStory) return false;
  changePrologue('rain');
  return true;
}

function reportBerth() {
  if (berthReported || Ledger.state.story.facts.prologue_finished) return;
  berthReported=true;
  StoryEvents.prologueBerthed();
}

export function observePrologueBerth() {
  if (!storyPrologueCandidate || changing || !underway || !VoyageSurvival.loaded) return;
  if (stage()==='berthed') { reportBerth(); return; }
  if (stage()!=='rain') return;
  const settled=Activity.survival==='aboard' && harbourAt()?.id==='cape' &&
    rainCue({range:0,inPort:true,speed:Math.hypot(Boat.u,Boat.v),area:Boat.area,
      danger:VoyageSurvival.danger>0 || !!VoyageSurvival.lookout})==='arrived';
  if (!settled) { berthAttempted=false; return; }
  if (berthing || berthAttempted) return;
  const epoch=VoyageSurvival.epoch, position=VoyageSurvival.position();
  berthing=berthAttempted=true;
  Ledger.change(({navigation,fleet})=>{
    if (navigation.prologue!=='rain' || navigation.epoch!==epoch || navigation.casualty ||
        fleet.active!==position.ship || navigation.position?.swimmer) return false;
    Object.assign(navigation,{prologue:'berthed',berth:'cape',position,weatherTime:position.weatherTime});
    return true;
  }).then(committed=>{
    berthing=false;
    if (!committed) return;
    Weather.paused=false;
    bootRoot.dataset.storyPrologue='berthed';
    byId('prologue-skip').hidden=true;
    const openingSkip=byId('prologue-skip-opening');
    if (openingSkip) openingSkip.hidden=true;
    reportBerth();
  },error=>{berthing=false; toast(error.message);});
}
