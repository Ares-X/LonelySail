import { byId } from '../ui/dom.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { Fishing } from '../fishing/angling.js';
import { Shipyard } from '../vessels/shipyard.js';
import { Galley } from '../harbour/galley.js';
import { PROVISIONS_MEAL_LIMIT } from '../storage/provisions-record.js';
import { CampLife } from './life.js';
import { applyCampText, campText } from './text.js';
import { Ledger } from '../storage/ledger.js';
import { CampShore } from './shore.js';
import { Freight } from '../voyage/aboard.js';

// The camp never reserves or removes stock while the fish is cooking. Only a
// completed serving goes through the same serialized fish-hold debit as Galley.
const CampCooking = {
  round:null, panel:null,
  mount(actions) {
    this.leave();
    if (!actions) return;
    const panel=document.createElement('div');
    panel.id='camp-cooking';
    panel.innerHTML='<select id="camp-fish" data-camp-aria="fishPicker"></select> '+
      '<button type="button" id="camp-grill" data-camp-text="grill"></button> '+
      '<button type="button" id="camp-turn" data-camp-text="turn"></button> '+
      '<button type="button" id="camp-serve" data-camp-text="serve"></button> '+
      '<button type="button" id="camp-pack" data-camp-text="pack"></button> '+
      '<button type="button" id="camp-cancel" data-camp-text="cancelGrill"></button> '+
      '<span id="camp-cook-status" role="status"></span>';
    applyCampText(panel);
    actions.append(panel);
    this.panel=panel; this.select=byId('camp-fish'); this.grill=byId('camp-grill');
    this.turn=byId('camp-turn'); this.serveButton=byId('camp-serve');
    this.packButton=byId('camp-pack');
    this.cancelButton=byId('camp-cancel'); this.status=byId('camp-cook-status');
    this.grill.onclick=()=>this.start();
    this.turn.onclick=()=>{
      const r=this.round, sample=this.fire();
      if (r && !r.serving && sample?.visit===r.visit) {
        r.side=1-r.side;
        CampAudio.update(sample,'campGrillTurn');
        this.update(0);
      }
    };
    this.serveButton.onclick=()=>this.serve(false);
    this.packButton.onclick=()=>this.serve(true);
    this.cancelButton.onclick=()=>this.clear(()=>campText('grillPutAway'));
    this.market=null; this.message=null; this.update(0);
  },
  leave() {
    this.round=null; this.panel?.remove(); this.panel=null;
  },
  fire() {
    const sample=CampLife.sample();
    return CampShore.active && CampLife.inReach() && sample?.fire.heat>0 && sample.fire.state!=='out' ? sample : null;
  },
  clear(message) {
    this.round=null; this.message=message; this.market=null; this.update(0);
  },
  start() {
    const sample=this.fire(), market=Ledger.state?.fishMarket;
    if (this.round || !sample || !Ledger.loaded) return;
    const id=this.select.value, lot=Galley.portions(market).find(([key])=>key===id)?.[1];
    if (!lot) { this.clear(()=>campText('fishMissing')); return; }
    const kg=lot.kg/lot.count;
    this.round={id,kg,name:Fishing.species.find(f=>f.id===id).name,visit:sample.visit,archiveId:Ledger.state.archiveId,
      hot:true,thickness:Galley.thickness(kg),side:0,faces:[0,0],core:0,serving:false};
    CampAudio.update(sample,'campGrillSet');
    this.message=null; this.update(0);
    this.turn.focus({preventScroll:true});
  },
  update(dt) {
    if (!this.panel) return;
    const sample=this.fire();
    this.panel.hidden=!CampShore.active || !CampLife.inReach();
    if (this.round && !this.round.debitStarted && (!sample || this.round.visit!==sample.visit)) {
      this.round=null; this.message=()=>campText('grillInterrupted'); this.market=null;
    }
    if (this.panel.hidden) return;
    const market=Ledger.state?.fishMarket;
    const r=this.round;
    if (!r && (this.market!==market || this.ledgerLoaded!==Ledger.loaded)) {
      const selected=this.select.value;
      const lots=Ledger.loaded ? Galley.portions(market) : [];
      this.select.replaceChildren(...lots.map(([id])=>new Option(Fishing.species.find(f=>f.id===id).name,id)));
      if (lots.some(([id])=>id===selected)) this.select.value=selected;
      this.market=market; this.ledgerLoaded=Ledger.loaded;
    }
    if (r && !r.serving && dt>0) Galley.advanceDoneness(r,dt,sample.fire.heat);
    this.grill.hidden=this.select.hidden=!!r;
    this.grill.disabled=!sample || !this.select.value;
    this.turn.hidden=this.serveButton.hidden=this.packButton.hidden=this.cancelButton.hidden=!r;
    this.turn.disabled=this.cancelButton.disabled=!!r?.serving;
    const ready=!!r && !r.serving && Galley.cooked(r);
    this.serveButton.disabled=!ready;
    this.packButton.disabled=!ready || (Ledger.state?.provisions?.meals?.length || 0)>=PROVISIONS_MEAL_LIMIT;
    let text=this.message ? this.message() : '';
    if (r) {
      text=r.serving ? campText('grillServing') : campText(r.core<.78 ? 'grillRaw' : 'grillWhite',{
        fish:r.name,near:Galley.skin(r.faces[r.side]),far:Galley.skin(r.faces[1-r.side])
      });
    } else if (!text) {
      if (!Ledger.loaded) text=campText('holdLoading');
      else if (!this.select.value) text=campText('holdEmpty');
      else if (!sample) text=campText('grillFireFirst');
    }
    if (this.status.textContent!==text) this.status.textContent=text;
  },
  async serve(pack=false) {
    const r=this.round;
    if (!r || r.serving || !Galley.cooked(r) || this.fire()?.visit!==r.visit) return;
    r.serving=true; this.update(0);
    try {
      await Ledger.change(draft=>{
        if (this.round!==r || this.fire()?.visit!==r.visit || draft.archiveId!==r.archiveId) throw Error(campText('grillCancelled'));
        if (pack && draft.provisions.meals.length>=PROVISIONS_MEAL_LIMIT) throw Error(campText('mealLimit'));
        Galley.takePortion(draft.fishMarket,r.id,r.kg);
        if (pack) {
          draft.provisions.meals.push({fish:r.id, kg:+r.kg.toFixed(3), kind:'camp-roast'});
          const ship=Shipyard.active(draft);
          const freightKg=draft.freight.cargo ? Freight.manifestKg(draft.freight.cargo) : 0;
          if (!Shipyard.canLoad(ship,freightKg,draft)) throw Error(campText('overload'));
        }
        // Once the atomic debit has started, report its actual commit/abort.
        r.debitStarted=true;
      });
      if (this.round===r) {
        if (pack) {
          const count=Ledger.state.provisions.meals.length;
          this.clear(()=>campText('fishPacked',{fish:r.name,count,limit:PROVISIONS_MEAL_LIMIT}));
        } else this.clear(()=>campText('fishServed',{fish:r.name}));
      }
    } catch (error) {
      if (this.round===r) this.clear(()=>error.message);
    }
  }
};

export { CampCooking };
