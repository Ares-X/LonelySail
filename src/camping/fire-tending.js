import { S } from '../voyage/state.js';
import { CampCooking } from '../voyage/aboard.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { Ledger } from '../storage/ledger.js';
import { toast } from '../ui/dom.js';
import { BILLET } from './campfire.js';
import { ARMFUL } from './firewood.js';
import { campText } from './text.js';

// The hands' part of keeping a fire: gathering, laying, lighting and feeding it. A fire on the sand under the canvas and the
// one in a keeper's hearth are tended alike. The owner has fire, fireTime, wood and current (this step's sample, whose
// weather is what reaches the fire), and says with inReach() whether the captain is beside it and refresh(dt) what it looks like.
export const fireTending={
  // Off shore, catch up only when the fire is visited, saved or rested beside.
  advanceFire() {
    if (!this.fire) return;
    // A navigation restore can move the voyage clock back, as for ground moisture.
    this.fire.advance(Math.max(0,S.simT-this.fireTime),S.simT);
    this.fireTime=S.simT;
  },
  // Pieces of wood lying about, each where `at` puts it on the site.
  lyingWood(at) {
    return this.wood.carried>=ARMFUL ? [] : this.wood.lying.map(piece=>({id:piece.id,...at(piece),h:.1,r:.35,reach:2,
      act:[campText(piece.kind==='drift' ? 'takeDriftwood' : 'takeBough'),()=>this.gather(piece)]}));
  },
  hearthOrder() {
    const {fire,weather}=this.current, laid=Math.round(fire.fuel/BILLET);
    if (fire.state!=='out') return this.wood.held && !fire.full ? [campText('addWood'),()=>this.feed()] : null;
    // One stick does not make a fire.
    if (laid+this.wood.held<2) return [campText('noWood')];
    if (weather.rain>.05 && !(Ledger.state?.provisions?.firestarter>0)) return [campText('woodWet')];
    return [campText('ignite'),()=>this.ignite()];
  },
  gather(piece) {
    if (this.wood.gather(piece)) CampAudio.gather();
  },
  feed() {
    if (this.current.fire.full || !this.wood.spend()) return;
    this.fire.addWood(S.simT);
    this.refresh(0); CampCooking.update(0);
  },
  // Lay the first three billets and put a flame to them. In the rain it takes dry kindling from the boat.
  async ignite() {
    if (this.igniting || !this.inReach() || this.current.fire.state!=='out') return;
    const {visit}=this.current, wet=this.current.weather.rain>.05;
    this.igniting=true;
    try {
      if (wet) {
        const {archiveId}=Ledger.state;
        await Ledger.change(draft=>{
          if (this.current?.visit!==visit || !this.inReach() || this.current.fire.state!=='out' || draft.archiveId!==archiveId) throw Error(campText('rainLeft'));
          if ((draft.provisions?.firestarter || 0)<1) throw Error(campText('rainSpent'));
          draft.provisions.firestarter--;
        });
        if (this.current?.visit!==visit) return;
        toast(campText('rainLit'));
      }
      while (this.fire.snapshot(S.simT).fuel<2.5*BILLET && this.wood.spend()) this.fire.addWood(S.simT);
      this.fire.ignite();
      CampAudio.ignite(this.current);
      this.refresh(0); CampCooking.update(0);
    } catch (error) {
      if (this.current?.visit===visit) toast(error.message);
    } finally { this.igniting=false; }
  }
};
