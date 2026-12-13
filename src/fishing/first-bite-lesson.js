import { storyRecord } from '../story/facts.js';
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
  init(enterFishing,refreshTackle) {
    this.refreshTackle=refreshTackle;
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
    if (phase==='off') this.session=null;
    else if (phase==='ready' && this.session?.shown) this.session.readyAfterHint=true;
    this.syncEntry();
  },
  committed(method,stillBiting) {
    const session=this.session;
    if (!session || session.shown || session.writing) return;
    session.writing=true;
    Ledger.change(draft=>{
      // Read the current archive inside the transaction. Two tabs can enter the
      // lesson together, but only the one that records this fact displays it.
      if (this.session!==session || Activity.fishing!=='bite' || !stillBiting() ||
          document.visibilityState!=='visible' || draft.story.facts[fact]) return;
      const hint=byId('fish-first-bite');
      hint.textContent=advice[method];
      hint.hidden=false;
      if (!hint.getClientRects().length) { hint.hidden=true; return; }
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
