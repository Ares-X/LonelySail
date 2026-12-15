import { storyRecord } from '../story/facts.js';
import { readLocal, voyageProgressPrefix, writeLocal } from '../storage/keys.js';
import { Ledger } from '../storage/ledger.js';
import { byId, setReadout, toast } from '../ui/dom.js';
import { Activity } from '../voyage/activity.js';
import { isVoyagePreview, QS } from '../voyage/catalog.js';

const fact='fishing_first_swallow';
const advice={
  float:'鱼已吞饵，漂尖持续没入。按空格或点抛竿用的按钮扬竿。',
  lure:'鱼已咬住拟饵，竿尖持续吃重。若正按住收线，松开即可扬竿；已停收就按空格或点按钮。',
  bottom:'鱼已吞饵，竿尖持续下弯或明显回弹。按空格或点抛竿用的按钮扬竿。'
};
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
      if (!writeLocal(key,this.enabled?'on':'off')) toast('咬口提醒的设置只在本次有效。');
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
  },
  syncEntry() {
    const entry=byId('fish-lesson-start'), completed=!!Ledger.state?.story.facts[fact];
    const ready=Activity.fishing==='ready', failed=ready && this.session?.writeFailed;
    if (failed || (completed && (this.session?.readyAfterHint || ready))) this.session=null;
    if (failed) this.refreshTackle();
    entry.disabled=!Ledger.loaded || completed || Activity.fishing!=='off';
    setReadout(entry,completed?'已完成咬口教学':'开始咬口教学');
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
    hint.textContent=message;
    hint.hidden=false;
    if (hint.getClientRects().length) return true;
    hint.hidden=true;
    return false;
  },
  committed(method,stillBiting,held) {
    if (this.needsReminder && document.visibilityState==='visible') {
      this.reminded=this.showHint(method==='lure' && held ? '鱼咬住了，松手扬竿。' : '鱼已吞饵，按空格或点下方按钮扬竿。');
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
      toast('咬口教学未存档 · '+error.message);
    }).finally(()=>{session.writing=false;});
  }
};
