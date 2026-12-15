import { byId } from '../ui/dom.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { Fishing } from '../fishing/angling.js';
import { Shipyard } from '../vessels/shipyard.js';
import { Galley } from '../harbour/galley.js';
import { PROVISIONS_MEAL_LIMIT } from '../storage/provisions-record.js';
import { CampLife } from './life.js';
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
    panel.innerHTML='<select id="camp-fish" aria-label="选择鱼舱里的鲜鱼"></select> '+
      '<button type="button" id="camp-grill">烤鱼</button> '+
      '<button type="button" id="camp-turn">翻面</button> '+
      '<button type="button" id="camp-serve">取下烤鱼</button> '+
      '<button type="button" id="camp-pack">油纸打包带船</button> '+
      '<button type="button" id="camp-cancel">收起烤架</button> '+
      '<span id="camp-cook-status" role="status" tabindex="-1"></span>';
    actions.append(panel);
    this.panel=panel; this.select=byId('camp-fish'); this.grill=byId('camp-grill');
    this.turn=byId('camp-turn'); this.serveButton=byId('camp-serve');
    this.packButton=byId('camp-pack');
    this.cancelButton=byId('camp-cancel'); this.status=byId('camp-cook-status');
    this.grill.onclick=()=>this.start();
    this.turn.onkeydown=e=>{
      if (e.key==='Enter' && e.repeat) e.preventDefault();
    };
    this.turn.onclick=()=>{
      const r=this.round, sample=this.fire();
      if (r && !r.serving && sample?.visit===r.visit) {
        r.side=1-r.side;
        CampAudio.hearth('grillTurn',sample);
        this.update(0);
      }
    };
    this.serveButton.onclick=()=>this.serve(false);
    this.packButton.onclick=()=>this.serve(true);
    this.cancelButton.onclick=()=>this.clear('收好了，鱼还在舱里。');
    this.market=null; this.message=''; this.update(0);
  },
  leave() {
    this.round=null; this.panel?.remove(); this.panel=null;
  },
  fire() {
    const sample=CampLife.sample();
    return CampShore.active && CampLife.inReach() && sample?.fire.heat>0 && sample.fire.state!=='out' ? sample : null;
  },
  clear(message) {
    const active=document.activeElement;
    const restoreFocus=active===this.cancelButton || (this.round?.restoreFocus && active===this.status);
    this.round=null; this.message=message; this.market=null; this.update(0);
    if (restoreFocus && !this.panel.hidden) (this.select.value ? this.select : this.status).focus({preventScroll:true});
  },
  start() {
    const sample=this.fire(), market=Ledger.state?.fishMarket;
    if (this.round || !sample || !Ledger.loaded) return;
    const id=this.select.value, lot=Galley.portions(market).find(([key])=>key===id)?.[1];
    if (!lot) { this.clear('这份鱼已不在舱里，或已留给饭馆。'); return; }
    const kg=lot.kg/lot.count;
    this.round={id,kg,name:Fishing.species.find(f=>f.id===id).name,visit:sample.visit,archiveId:Ledger.state.archiveId,
      hot:true,thickness:Galley.thickness(kg),side:0,faces:[0,0],core:0,serving:false};
    CampAudio.hearth('grillSet',sample);
    this.message=''; this.update(0);
    this.turn.focus({preventScroll:true});
  },
  update(dt) {
    if (!this.panel) return;
    const sample=this.fire();
    this.panel.hidden=!CampShore.active || !CampLife.inReach();
    if (this.round && !this.round.debitStarted && (!sample || this.round.visit!==sample.visit)) {
      this.round=null; this.message='烤制中断，鱼还在舱里。'; this.market=null;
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
    let text=this.message;
    if (r) {
      text=r.serving?'正在取鱼…':r.name+' · 贴火一面'+Galley.skin(r.faces[r.side])+'，另一面'+Galley.skin(r.faces[1-r.side])+
        (r.core<.78?'，鱼心还透亮。':ready?'，鱼心已白，可以取下。':
          r.faces[r.side]<r.faces[1-r.side]?'，鱼心已白，这一面还要再烤一会。':'，鱼心已白。翻个面再烤一会。');
    } else if (!text) {
      if (!Ledger.loaded) text='正在读鱼舱。';
      else if (!this.select.value) text='鱼舱里没有可烤的鲜鱼。垂钓后留下鱼，饭馆预留的份额会保留。';
      else if (!sample) text='先点起营火，再把鱼放上烤架。';
    }
    if (this.status.textContent!==text) this.status.textContent=text;
  },
  async serve(pack=false) {
    const r=this.round;
    if (!r || r.serving || !Galley.cooked(r) || this.fire()?.visit!==r.visit) return;
    r.restoreFocus=document.activeElement===this.serveButton;
    if (r.restoreFocus) this.status.focus({preventScroll:true});
    r.serving=true; this.update(0);
    try {
      await Ledger.change(draft=>{
        if (this.round!==r || this.fire()?.visit!==r.visit || draft.archiveId!==r.archiveId) throw Error('烤制已取消，鱼还在舱里。');
        if (pack && draft.provisions.meals.length>=PROVISIONS_MEAL_LIMIT) throw Error('船上最多带三份热食。');
        Galley.takePortion(draft.fishMarket,r.id,r.kg);
        if (pack) {
          draft.provisions.meals.push({fish:r.id, kg:+r.kg.toFixed(3), kind:'camp-roast'});
          const ship=Shipyard.active(draft);
          const freightKg=draft.freight.cargo ? Freight.manifestKg(draft.freight.cargo) : 0;
          if (!Shipyard.canLoad(ship,freightKg,draft)) throw Error('超出本船的装载上限。');
        }
        // Once the atomic debit has started, report its actual commit/abort.
        r.debitStarted=true;
      });
      if (this.round===r) {
        this.clear(pack
          ? '已将烤'+r.name+'油纸打包带船（随船 '+Ledger.state.provisions.meals.length+'/'+PROVISIONS_MEAL_LIMIT+' 份）。'
          : '烤好了'+r.name+'，已从鱼舱取用一尾。');
      }
    } catch (error) {
      if (this.round===r) this.clear(error.message);
    }
  }
};

export { CampCooking };
