import { anglingText } from '../i18n/angling.js';
import { storyRecord } from '../story/facts.js';
import { readLocal, voyageProgressPrefix, writeLocal } from '../storage/keys.js';
import { Ledger } from '../storage/ledger.js';
import { byId, setReadout, toast } from '../ui/dom.js';
import { Activity } from '../voyage/activity.js';
import { isVoyagePreview, QS } from '../voyage/catalog.js';

const fact='fishing_first_swallow';
const advice={
  float:'lessonFloat',
  lure:'lessonLure',
  bottom:'lessonBottom'
};
const languageTag=()=>document.documentElement.dataset.gameLanguage==='zh'?'zh-Hans':'en';
function labelEntry(entry,completed) {
  setReadout(entry,anglingText(completed?'lessonDone':'lessonStart'));
  entry.lang=languageTag();
}
function labelHint(hint,key) {
  hint.textContent=anglingText(key);
  hint.lang=languageTag();
}
const available=!isVoyagePreview() && !QS.has('test') && !QS.has('story');

export const FirstBiteLesson={
  session:null,
  // Count completed empty casts, never individual taps or contacts on the same lure.
  emptyCasts:0, reminded:false,
  resetStreak() { this.emptyCasts=0; this.reminded=false; },
  emptyCast() {
    if (this.enabled && !this.session && !this.reminded) this.emptyCasts=Math.min(2,this.emptyCasts+1);
  },
  get needsReminder() { return this.emptyCasts===2 && !this.reminded && !this.session; },
  init(enterFishing,refreshTackle) {
    this.refreshTackle=refreshTackle;
    const toggle=byId('fish-bite-reminder'), key=voyageProgressPrefix()+'fishing-bite-reminder';
    toggle.closest('.setting-row').hidden=!available;
    this.enabled=toggle.checked=available && readLocal(key)!=='off';
    toggle.onchange=()=>{
      this.enabled=toggle.checked;
      this.resetStreak();
      if (!writeLocal(key,this.enabled?'on':'off')) toast(anglingText('reminderSession'));
    };
    const entry=byId('fish-lesson-start');
    entry.hidden=!available;
    entry.onclick=()=>{
      if (!available || entry.disabled || Activity.fishing!=='off' ||
          document.documentElement.hasAttribute('data-ashore')) return;
      byId('help').close();
      enterFishing();
      if (Activity.fishing==='ready') this.session={shown:false,writing:false,readyAfterHint:false};
    };
    this.syncEntry();
    addEventListener('ledgerchange',()=>this.syncEntry());
    byId('game-language').addEventListener('change',()=>queueMicrotask(()=>{
      labelEntry(entry,Ledger.state?.story.facts[fact]);
      const hint=byId('fish-first-bite');
      if (!hint.hidden && hint.dataset.anglingCue) labelHint(hint,hint.dataset.anglingCue);
    }));
  },
  syncEntry() {
    const entry=byId('fish-lesson-start'), completed=!!Ledger.state?.story.facts[fact];
    const ready=Activity.fishing==='ready', failed=ready && this.session?.writeFailed;
    if (failed || (completed && (this.session?.readyAfterHint || ready))) this.session=null;
    if (failed) this.refreshTackle();
    entry.disabled=!Ledger.loaded || completed || Activity.fishing!=='off';
    labelEntry(entry,completed);
  },
  phaseChanged(phase) {
    const hint=byId('fish-first-bite');
    if (phase!=='bite' && !hint.hidden) hint.hidden=true;
    if (phase==='fight') this.resetStreak();
    if (phase==='off') this.session=null;
    else if (phase==='ready' && this.session?.shown) this.session.readyAfterHint=true;
    this.syncEntry();
  },
  showHint(message) {
    const hint=byId('fish-first-bite');
    hint.dataset.anglingCue=message;
    labelHint(hint,message);
    hint.hidden=false;
    if (hint.getClientRects().length) return true;
    hint.hidden=true;
    return false;
  },
  committed(method,stillBiting,held) {
    if (this.needsReminder && document.visibilityState==='visible') {
      this.reminded=this.showHint(method==='lure' && held ? 'lessonRelease' : 'lessonStrike');
      return;
    }
    const session=this.session;
    if (!session || session.shown || session.writing) return;
    session.writing=true;
    Ledger.change(draft=>{
      // Read the current archive inside the transaction. Two tabs can enter the
      // lesson together, but only the one that records this fact displays it.
      if (this.session!==session || Activity.fishing!=='bite' || !stillBiting() ||
          document.visibilityState!=='visible' || draft.story.facts[fact]) return;
      if (!this.showHint(advice[method])) return;
      this.resetStreak();
      session.shown=true;
      storyRecord.learn(draft.story,fact,'tutorial:fishing');
    }).catch(error=>{
      if (this.session!==session) return;
      // A displayed hint ends its equipment exception when the player is safely ready.
      if (session.shown) {
        session.writeFailed=true;
        this.syncEntry();
      }
      toast(anglingText('lessonNotSaved',{error:error.message}));
    }).finally(()=>{session.writing=false;});
  }
};
