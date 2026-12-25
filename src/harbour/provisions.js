import { harbourAt, requireHarbour } from './port.js';
import { Boat } from '../vessels/boat-state.js';
import { ShipHistory } from '../vessels/ship-history.js';
import { Shipyard } from '../vessels/shipyard.js';
import { byId, closeDeckTools, officeIcon, setReadout, setReadoutAttribute, toast } from '../ui/dom.js';
import { t } from '../i18n/language.js';
import { fishName } from '../i18n/fishing-journal.js';
import original from '../i18n/provisions.zh.js';
import { portVesselName } from '../i18n/boatyard-card.js';
import { Activity } from '../voyage/activity.js';
import { isVoyagePreview } from '../voyage/catalog.js';
import { underway } from '../voyage/state.js';
import {
  PROVISIONS_ITEMS, PROVISIONS_MEAL_LIMIT, PROVISIONS_REPAIR_CAP, PROVISIONS_REPAIR_DURATION,
  PROVISIONS_REPAIR_GAIN, PROVISIONS_REPAIR_MAX_SPEED, provisionsRecord
} from '../storage/provisions-record.js';
import { Waves } from '../world/waves.js';
import { towersWanting } from '../world/northern-lighthouse-sites.js';
import { eaten, workPace } from '../camping/rested.js';
import { Anchorage, CampShore, Fishing, Freight, Ledger, PortOffice, Treasury, VoyageSurvival } from '../voyage/aboard.js';

const supplyName = id => t('provisions','supply-'+id);

const Provisions = {
  repair: null,
  eating: false,
  ...provisionsRecord,
  init() {
    this.repairButton = byId('provision-repair');
    this.repairLabel = this.repairButton.querySelector('.tool-label');
    this.mealButton = byId('provision-meal');
    this.mealLabel = this.mealButton.querySelector('.tool-label');
    this.repairCard = byId('provision-repair-card');
    this.repairText = byId('provision-repair-text');
    this.repairCancel = byId('provision-repair-cancel');
    this.mendButton = byId('provision-mend');
    this.mendLabel = this.mendButton.querySelector('.tool-label');
    this.mendButton.onclick = () => { if (this.startMend()) closeDeckTools(); };
    this.repairButton.onclick = () => { if (this.startRepair()) closeDeckTools(); };
    this.mealButton.onclick = () => { closeDeckTools(); this.eatMeal(); };
    this.repairCancel.onclick = () => this.cancelRepair(t('provisions','cancelled'));
    addEventListener('ledgerchange', () => this.syncHud());
    this.syncHud();
  },
  speedMs() {
    return Math.hypot(Boat.u, Boat.v);
  },
  buy(itemId, portId) {
    const item = PROVISIONS_ITEMS[itemId];
    if (!item) return Promise.reject(Error(t('provisions','missingSupply')));
    return Ledger.change(draft => {
      requireHarbour(portId);
      Shipyard.requireVoyage(draft);
      if (item.forTower && (draft.provisions[itemId] || 0)>=towersWanting(itemId,draft.story)) throw Error(t('provisions','oneAboard'));
      const ship = Shipyard.active(draft);
      const cap = provisionsRecord.slotCap(ship);
      if (provisionsRecord.slotsUsed(draft.provisions) + 1 > cap) {
        const name=portVesselName(ship,draft.shipyard[ship.id]?.name);
        throw Error(t('provisions','noSlot',{ship:name,cap}));
      }
      const cargoKg = draft.freight.cargo ? Freight.manifestKg(draft.freight.cargo) : 0;
      if (!Shipyard.canLoad(ship, cargoKg + item.kg, draft)) {
        throw Error(t('provisions','noLoad',{kg:ship.capacityKg}));
      }
      Treasury.post(draft, -item.price, original.entrySupply.replace('{item}',()=>item.name));
      draft.provisions[itemId]=(draft.provisions[itemId] || 0)+1;
      return t('provisions','purchaseReceipt',{item:supplyName(itemId),count:1,aboard:draft.provisions[itemId]});
    });
  },
  newJob(duration, sail = false) {
    return {elapsed: 0, duration: Math.ceil(duration/workPace()), sail, ship: Boat.ship.id, epoch: VoyageSurvival.epoch,
      archiveId: Ledger.state.archiveId, committing: false};
  },
  // Ashore nobody can reach the hull, unless the place brings the boat alongside.
  get away() { return CampShore.active && !CampShore.place.atBoat?.(); },
  get kits() { return Ledger.state?.provisions?.repairKit || 0; },
  // Sewing wants the sail down on a quiet deck: at anchor, out of the wind.
  sewingWeather: () => !!Anchorage.point && Boat.aws < 11 && Waves.Hs < 2,
  startMend() {
    if (this.repair || isVoyagePreview() || !Ledger.loaded || !VoyageSurvival.canAct || CampShore.active) return false;
    if (!this.sewingWeather()) {
      toast(t('provisions',Anchorage.point ? 'mendTooRough' : 'mendAtAnchor'));
      return false;
    }
    this.repair = this.newJob(24,true);
    this.syncHud();
    return true;
  },
  startRepair() {
    if (this.repair) return false;
    if (isVoyagePreview() || !Ledger.loaded || !VoyageSurvival.canAct || this.away) return false;
    if (this.kits <= 0) {
      toast(t('provisions','noKit'));
      return false;
    }
    const fit = Shipyard.fit(Boat.ship.id);
    if (fit.condition >= PROVISIONS_REPAIR_CAP && VoyageSurvival.flood <= 0) {
      toast(t('provisions','repairCap',{cap:PROVISIONS_REPAIR_CAP}));
      return false;
    }
    if (!Anchorage.point && this.speedMs() > PROVISIONS_REPAIR_MAX_SPEED) {
      toast(t('provisions','slowDown',{speed:PROVISIONS_REPAIR_MAX_SPEED}));
      return false;
    }
    this.repair = this.newJob(PROVISIONS_REPAIR_DURATION);
    toast(t('provisions','started',{seconds:this.repair.duration}));
    this.syncHud();
    return true;
  },
  cancelRepair(reason) {
    if (!this.repair || this.repair.committing) return;
    this.repair = null;
    if (reason) toast(reason);
    this.syncHud();
  },
  checkJob(job, draft) {
    if (this.repair !== job || !VoyageSurvival.canAct || (job.sail ? CampShore.active : this.away) || draft.navigation.epoch !== job.epoch || draft.navigation.casualty ||
        draft.fleet.active !== job.ship || draft.archiveId !== job.archiveId) {
      throw Error(t('provisions',job.sail ? 'mendStopped' : 'staleJob'));
    }
  },
  finishMend(job) {
    job.committing = true;
    Ledger.change(draft => {
      this.checkJob(job,draft);
      const fit = Shipyard.fit(job.ship, draft.shipyard);
      if (!fit.torn) throw Error(t('provisions','mendStopped'));
      draft.shipyard[job.ship] = {...fit, torn:{...fit.torn,mended:true}};
      ShipHistory.note(draft,job.ship,'mended');
    }).then(() => toast(t('provisions','mended'))).catch(error => toast(error.message)).finally(() => {
      if (this.repair === job) this.repair = null;
      this.syncHud();
    });
  },
  finishRepair(job) {
    job.committing = true;
    Ledger.change(draft => {
      this.checkJob(job,draft);
      if ((draft.provisions?.repairKit || 0) < 1) throw Error(t('provisions','kitGone'));
      const fit = Shipyard.fit(job.ship, draft.shipyard);
      if (fit.condition >= PROVISIONS_REPAIR_CAP && VoyageSurvival.flood <= 0) throw Error(t('provisions','alreadyRepaired'));
      const nextCondition = fit.condition >= PROVISIONS_REPAIR_CAP
        ? fit.condition
        : Math.min(PROVISIONS_REPAIR_CAP, fit.condition + PROVISIONS_REPAIR_GAIN);
      draft.provisions.repairKit--;
      draft.shipyard[job.ship] = {...fit, condition: nextCondition, leakSealed:true};
      ShipHistory.note(draft,job.ship,'patched');
      if (draft.navigation.position?.ship===job.ship) draft.navigation.position.flood=0;
      return nextCondition;
    }).then(nextCondition => {
      if (VoyageSurvival.epoch!==job.epoch || Boat.ship.id!==job.ship) return;
      VoyageSurvival.flood = 0;
      toast(t('provisions','completed',{condition:nextCondition}));
    }).catch(error => {
      toast(error.message);
    }).finally(() => {
      if (this.repair === job) this.repair = null;
      this.syncHud();
    });
  },
  eatMeal() {
    if (this.eating || isVoyagePreview() || !Ledger.loaded || !VoyageSurvival.canAct) return Promise.resolve(false);
    const meals = Ledger.state?.provisions?.meals;
    if (!meals?.length) {
      toast(t('provisions','missingMeal'));
      return Promise.resolve(false);
    }
    this.eating = true;
    return Ledger.change(draft => {
      Shipyard.requireVoyage(draft);
      if (!draft.provisions.meals.length) throw Error(t('provisions','lastMeal'));
      eaten(draft,true);
      return draft.provisions.meals.shift();
    }).then(meal => {
      const fish = Fishing.species.find(s => s.id === meal.fish);
      toast(t('provisions','ateMeal',{fish:fish ? fishName(fish) : t('provisions','mealFish')}));
      return true;
    }).catch(error => {
      toast(error.message);
      return false;
    }).finally(() => {
      this.eating = false;
      this.syncHud();
    });
  },
  update(dt) {
    const job = this.repair;
    if (job && !job.committing) {
      if ((job.sail ? CampShore.active : this.away) || Boat.ship.id !== job.ship || VoyageSurvival.epoch !== job.epoch) {
        this.cancelRepair(t('provisions',job.sail ? 'mendStopped' : 'interrupted'));
      } else if (job.sail && !this.sewingWeather()) {
        this.cancelRepair(t('provisions','mendStopped'));
      } else if (!Anchorage.point && this.speedMs() > PROVISIONS_REPAIR_MAX_SPEED) {
        this.cancelRepair(t('provisions','tooFast',{speed:PROVISIONS_REPAIR_MAX_SPEED}));
      } else {
        job.elapsed = Math.min(job.duration, job.elapsed + dt);
        if (job.elapsed >= job.duration) job.sail ? this.finishMend(job) : this.finishRepair(job);
      }
    }
    this.syncHud();
  },
  syncHud() {
    const p = Ledger.state?.provisions;
    const {kits} = this;
    const meals = p?.meals?.length || 0;
    const show = !isVoyagePreview() && Ledger.loaded && underway && Activity.survival === 'aboard' && !CampShore.active;
    const hideKit = !show || !kits, hideMeal = !show || !meals;
    const torn = show && VoyageSurvival.torn, hideMend = !torn || torn.mended;
    if (this.mendButton.hidden !== hideMend) this.mendButton.hidden = hideMend;
    if (this.mendButton.disabled !== !!this.repair) this.mendButton.disabled = !!this.repair;
    if (this.repairButton.hidden !== hideKit) this.repairButton.hidden = hideKit;
    const tag = document.documentElement.dataset.gameLanguage === 'zh' ? 'zh-Hans' : 'en';
    setReadoutAttribute(this.repairLabel,'lang',tag); setReadoutAttribute(this.mendLabel,'lang',tag);
    setReadout(this.mendLabel, t('provisions',this.repair?.sail ? 'mending' : 'mendSail'));
    setReadout(this.repairLabel, this.repair && !this.repair.sail ? t('provisions','patching') : t('provisions','patchReady',{kits}));
    if (this.repairButton.disabled !== !!this.repair) this.repairButton.disabled = !!this.repair;
    if (this.mealButton.hidden !== hideMeal) this.mealButton.hidden = hideMeal;
    setReadout(this.mealLabel,t('provisions','mealHud',{count:meals}));
    if (this.mealButton.disabled !== this.eating) this.mealButton.disabled = this.eating;
    if (this.repairCard.hidden !== !this.repair) this.repairCard.hidden = !this.repair;
    if (this.repair) {
      if (this.repairCancel.disabled !== this.repair.committing) this.repairCancel.disabled = this.repair.committing;
      const left = Math.ceil(this.repair.duration - this.repair.elapsed);
      setReadoutAttribute(this.repairCard,'lang',tag);
      setReadoutAttribute(this.repairCard,'aria-label',t('provisions','repairPanel'));
      setReadout(this.repairCancel,t('provisions','stopRepair'));
      setReadout(this.repairText, this.repair.sail ? t('provisions','mending') : this.repair.committing ? t('provisions','committing') : t('provisions','progress',{seconds:left}));
    }
  },
  render(root) {
    const state = Ledger.state;
    const port = harbourAt(), portId = port?.id;
    const ship = Shipyard.active(state);
    const prov = state.provisions;
    const slotsUsed = provisionsRecord.slotsUsed(prov);
    const slotCap = provisionsRecord.slotCap(ship);
    const freightKg = state.freight.cargo ? Freight.manifestKg(state.freight.cargo) : 0;
    const totalKg = +Freight.cargoKg.toFixed(1);

    const el = (tag, text = '', cls = '') => {
      const node = document.createElement(tag);
      node.textContent = text;
      if (cls) node.className = cls;
      return node;
    };

    const section = el('section', '', 'market-group provisions-shop');
    const heading = el('h3');
    const lang = document.documentElement.dataset.gameLanguage === 'zh' ? 'zh-Hans' : 'en';
    heading.lang = lang;
    heading.append(officeIcon('crate'), t('provisions','shopTitle'));
    section.append(heading);

    const summary = el('dl', '', 'provisions-summary');
    summary.lang = lang;
    const addMetric = (label, value) => {
      const wrap = el('div');
      wrap.append(el('dt', label), el('dd', value));
      summary.append(wrap);
    };
    addMetric(t('provisions','shopSlots'), t('provisions','shopSlotCount',{used:slotsUsed,limit:slotCap}));
    addMetric(t('provisions','shopLoad'), totalKg + ' / ' + ship.capacityKg + ' kg');
    addMetric(t('provisions','shopPackedMeals'), t('provisions','shopMealCount',{count:prov.meals.length,limit:PROVISIONS_MEAL_LIMIT}));
    section.append(summary);

    const list = el('div', '', 'port-list provisions-list');
    for (const item of Object.values(PROVISIONS_ITEMS)) {
      const owned = prov[item.id] || 0;
      const wanted = item.forTower ? towersWanting(item.id) : Infinity;
      if (!owned && !wanted) continue;
      const enough = owned >= wanted;
      const line = el('article', '', 'port-row provisions-row');
      line.lang = lang;
      const copy = el('div', '', 'port-copy');
      copy.append(
        el('strong', t('provisions','shopOwned',{item:supplyName(item.id),count:owned})),
        el('small', t('provisions','shopWeight',{note:item.note,kg:item.kg}))
      );
      const fullSlots = slotsUsed >= slotCap;
      const overweight = !Shipyard.canLoad(ship, freightKg + item.kg, state);
      const shortfall = item.price - state.coins;
      const disabled = !port || enough || shortfall > 0 || fullSlots || overweight;
      const label = !port ? t('provisions','shopDockOnly')
        : enough ? t('provisions','shopReady')
        : fullSlots ? t('provisions','shopSlotsFull')
        : overweight ? t('provisions','shopOverweight')
        : shortfall > 0 ? t('provisions','purchaseShortfall',{silver:shortfall})
        : t('provisions','shopBuy',{silver:item.price});
      const btn = el('button', label, 'provisions-buy');
      btn.type = 'button';
      btn.id = 'provision-buy-' + item.id;
      btn.dataset.officeKey = 'provision-buy-' + item.id;
      btn.disabled = disabled;
      btn.onclick = () => PortOffice.run(() => this.buy(item.id, portId));
      line.append(copy, btn);
      list.append(line);
    }

    const mealLine = el('article', '', 'port-row provisions-row provisions-meals');
    const mealCopy = el('div', '', 'port-copy');
    const mealNames = prov.meals.map(m => {
      const fish=Fishing.species.find(s=>s.id===m.fish);
      return (fish ? fishName(fish) : t('provisions','mealUnknown')) + ' ' + m.kg.toFixed(2) + ' kg';
    });
    mealCopy.append(
      el('strong', t('provisions','mealTitle',{count:prov.meals.length,limit:PROVISIONS_MEAL_LIMIT})),
      el('small', prov.meals.length ? t('provisions','mealList',{meals:mealNames.join(t('provisions','mealListSeparator'))}) : t('provisions','mealHint',{limit:PROVISIONS_MEAL_LIMIT}))
    );
    mealLine.append(mealCopy);
    if (prov.meals.length && underway) {
      const eatBtn = el('button', t('provisions','eat'), 'office-secondary provisions-buy');
      eatBtn.type = 'button';
      eatBtn.id = 'provision-office-eat';
      eatBtn.dataset.officeKey = 'provision-office-eat';
      eatBtn.onclick = () => PortOffice.run(() => this.eatMeal());
      mealLine.append(eatBtn);
    }
    list.append(mealLine);

    section.append(list);
    root.append(section);
  },
};

export { Provisions };
