import { CampAudio } from '../audio/camp-ambience.js';
import { Fishing } from '../fishing/angling.js';
import { Shipyard } from '../vessels/shipyard.js';
import { Galley } from '../harbour/galley.js';
import { PROVISIONS_MEAL_LIMIT } from '../storage/provisions-record.js';
import { toast } from '../ui/dom.js';
import { campText } from './text.js';
import { Ledger } from '../storage/ledger.js';
import { CampShore } from './shore.js';
import { eaten } from './rested.js';
import { Freight } from '../voyage/aboard.js';

// Seconds the fish is off the grate when it is turned.
const TURN_SECONDS=.6;
const nameOf=id=>Fishing.species.find(f=>f.id===id).name;

// The camp never reserves or removes stock while the fish is cooking. Only a
// completed serving goes through the same serialized fish-hold debit as Galley.
const CampCooking = {
  round:null, choice:0,
  enter() { this.round=null; this.choice=0; },
  leave() { this.round=null; },
  // The fire at hand, wherever the captain is ashore: the camp's or a keeper's hearth.
  get fireside() { return CampShore.place.fireside; },
  fire() {
    const sample=CampShore.fire;
    return CampShore.active && sample?.fire.heat>0 && this.fireside.inReach() ? sample : null;
  },
  // What came ashore in the creel: a kind of fish from the hold for each turn of the hand.
  get creel() { return Ledger.loaded ? Galley.portions(Ledger.state?.fishMarket).map(([id])=>id) : []; },
  things() {
    const r=this.round, {creel}=this;
    if (r) return [{id:'grill',...this.fireside.grate,h:.5,r:.24,reach:2.9,...this.grillOrders(r)}];
    if (!creel.length) return [];
    const id=creel[this.choice%creel.length], lit=!!this.fire();
    return [{id:'creel',...this.fireside.creel,h:.25,r:.3,reach:2.6,
      act:lit ? [campText('grill',{fish:nameOf(id)}),()=>this.start(id)] : [campText('grillFireFirst')],
      also:lit && creel.length>1 ? [campText('anotherFish'),()=>{this.choice++;}] : null}];
  },
  grillOrders(r) {
    if (r.serving) return {act:[campText('grillServing')]};
    if (!Galley.cooked(r)) return {act:[campText('turn'),()=>this.turn()],also:[campText('cancelGrill'),()=>this.putAway()]};
    const room=(Ledger.state?.provisions?.meals?.length || 0)<PROVISIONS_MEAL_LIMIT;
    return {act:[campText('serve'),()=>this.serve(false)],also:[campText(room ? 'pack' : 'mealLimit'),room ? ()=>this.serve(true) : null]};
  },
  putAway() { this.finish(); toast(campText('grillPutAway')); },
  finish() { this.round=null; CampShore.place.attend(false); },
  start(id) {
    const sample=this.fire();
    if (this.round || !sample || !Ledger.loaded) return;
    const lot=Galley.portions(Ledger.state?.fishMarket).find(([key])=>key===id)?.[1];
    if (!lot) { toast(campText('fishMissing')); return; }
    const kg=lot.kg/lot.count;
    this.round={id,kg,name:nameOf(id),visit:sample.visit,archiveId:Ledger.state.archiveId,
      hot:true,thickness:Galley.thickness(kg),side:0,aloft:0,faces:[0,0],core:0,serving:false};
    CampShore.place.attend(true);
    CampAudio.update(sample,'campGrillSet');
  },
  turn() {
    const r=this.round, sample=this.fire();
    if (!r || r.serving || r.aloft || sample?.visit!==r.visit) return;
    r.side=1-r.side; r.aloft=TURN_SECONDS;
  },
  update(dt) {
    const r=this.round;
    if (!r) return;
    // The fish waits on the grate while the captain walks off for wood or the fire is only coals. It goes
    // back in the creel when there is nothing under it any more.
    if (!r.debitStarted && (CampShore.fire?.visit!==r.visit || CampShore.fire.fire.state==='out')) {
      this.finish(); toast(campText('grillInterrupted'));
      return;
    }
    if (r.aloft && !(r.aloft=Math.max(0,r.aloft-dt))) CampAudio.update(CampShore.fire,'campGrillTurn');
    if (!r.serving && dt>0) Galley.advanceDoneness(r,dt,CampShore.fire.fire.heat);
  },
  async serve(pack=false) {
    const r=this.round;
    if (!r || r.serving || !Galley.cooked(r) || this.fire()?.visit!==r.visit) return;
    r.serving=true;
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
        } else eaten(draft);
        // Once the atomic debit has started, report its actual commit/abort.
        r.debitStarted=true;
      });
      if (this.round!==r) return;
      this.finish();
      toast(pack ? campText('fishPacked',{fish:r.name,count:Ledger.state.provisions.meals.length,limit:PROVISIONS_MEAL_LIMIT}) :
        campText('fishServed',{fish:r.name}));
    } catch (error) {
      if (this.round===r) { this.finish(); toast(error.message); }
    }
  }
};

export { CampCooking, TURN_SECONDS };
