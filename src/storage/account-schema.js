import { HARBOURS } from '../world/geography.js';
import { isVoyagePreview } from '../voyage/catalog.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { Shipyard } from '../vessels/shipyard.js';
import { HomeBay } from '../voyage/home-bay.js';
import { ChartSurvey } from '../navigation/chart-survey.js';
import { Naturalist } from '../journal/naturalist.js';
import { Archaeology } from '../journal/archaeology.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { FishMarket } from '../harbour/fish-market.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { Treasury } from '../harbour/treasury.js';
import { ShoreSalvage } from '../harbour/shore-salvage.js';
import { HarbourContracts } from '../harbour/contracts.js';
import { readLocal } from './keys.js';

const classicHullIds=['sloop','corsair','junk','catamaran','black-pearl'];

// The on-disk account, its legacy migrations and its related photo records.
export const AccountSchema = {
  fresh() {
    return HarbourContracts.addSections({revision:0, coins:120, navigation:VoyageSurvival.fresh(), fleet:Shipyard.freshFleet(),
      freight:{cargo:null, completed:0, lensInstalled:false, voyages:{}, tradeSeason:{index:0,small:0,large:0}},
      salvage:ShoreSalvage.fresh(), fishMarket:FishMarket.fresh(), shipyard:Shipyard.fresh(),
      journal:Naturalist.fresh(), logbook:VoyageLog.fresh(), finance:Treasury.fresh(), exploration:ChartSurvey.fresh(),
      homeBay:HomeBay.fresh(), archaeology:Archaeology.fresh()});
  },
  readAccount(saved,legacyShip) {
    const record=value=>value!==null && typeof value==='object' && Object.getPrototypeOf(value)===Object.prototype;
    if (saved!==undefined && !record(saved)) throw Error('港务账本不是存档格式。');
    if (saved?.fleet===undefined) {
      if (legacyShip===undefined && !isVoyagePreview()) {
        legacyShip=readLocal('lone-sail.ship');
      }
      if (!saved && !classicHullIds.includes(legacyShip)) return this.fresh();
      if (saved?.navigation!==undefined) throw Error('航程缺少船队记录。');
      saved ??= this.fresh();
      // A voyage checkpoint records the actual hull, including ships chosen by
      // an authored scene. The old ship preference only tracked manual changes.
      const watches=[saved.offshoreMail?.active,saved.fogVoyage?.active].filter(watch=>classicHullIds.includes(watch?.boat?.ship));
      const underway=watches.filter(watch=>!watch.rest);
      const ships=(underway.length?underway:watches).map(watch=>watch.boat.ship);
      const selected=ships.find(id=>id===legacyShip) ?? ships[0] ?? (classicHullIds.includes(legacyShip)?legacyShip:'junk');
      saved.fleet={active:selected,
        owned:Object.fromEntries(classicHullIds.map(id=>[id,true]))};
    }
    if (!record(saved.fleet) || !record(saved.fleet.owned) || typeof saved.fleet.active!=='string')
      throw Error('船队记录无效。');
    if (!Number.isSafeInteger(saved.coins) || saved.coins<0) throw Error('银币余额无效。');
    saved.revision ??= 0;
    if (!Number.isSafeInteger(saved.revision) || saved.revision<0) throw Error('账本修订号无效。');

    const {coins,revision,...sections}=this.fresh();
    sections.finance.turn=saved.freight?.completed ?? 0;
    for (const [key,defaults] of Object.entries(sections)) {
      const section=saved[key] ??= defaults;
      if (!record(section)) throw Error('账本分节格式无效：'+key);
      for (const [field,initial] of Object.entries(defaults)) {
        if (section[field]===undefined) section[field]=initial;
        if ((Array.isArray(initial) && !Array.isArray(section[field])) || (record(initial) && !record(section[field])))
          throw Error('账本字段格式无效：'+key+'.'+field);
      }
    }
    for (const [id,fit] of Object.entries(saved.shipyard)) {
      if (!record(fit)) throw Error('船坞记录无效：'+id);
      if (Object.hasOwn(fit,'name')) {
        const name=Shipyard.cleanName(fit.name);
        if (name && [...name].length<=Shipyard.nameLimit) fit.name=name;
        else delete fit.name;
      }
      if (fit.policy!==undefined && fit.policy!==null && (!record(fit.policy) ||
          !Number.isSafeInteger(fit.policy.remaining) || fit.policy.remaining<1 || fit.policy.remaining>Shipyard.insuranceTerm ||
          !Number.isSafeInteger(fit.policy.total) || fit.policy.total<fit.policy.remaining))
        throw Error('船险保单无效：'+id);
    }
    Naturalist.validateDiscoveries(saved.journal.discoveries);
    Archaeology.validate(saved.archaeology);
    VoyageLog.validate(saved.logbook);
    const fleet=saved.fleet;
    if (fleet.owned.sloop!==true || fleet.owned[fleet.active]!==true ||
        Object.entries(fleet.owned).some(([id,owned])=>owned!==true || !FLEET.some(ship=>ship.id===id)))
      throw Error('船队记录无效。');
    for (const [id,item] of Object.entries(fleet.salvage)) {
      if (id==='sloop' || fleet.owned[id] || !FLEET.some(ship=>ship.id===id) || !record(item) ||
          typeof item.id!=='string' || !item.id || item.ship!==id || !record(item.fit) ||
          !Number.isSafeInteger(item.fee) || item.fee<0 || !Number.isSafeInteger(item.scrap) || item.scrap<0 ||
          !Number.isFinite(item.x) || !Number.isFinite(item.z))
        throw Error('待打捞记录无效：'+id);
    }
    const nav=saved.navigation, position=nav.position;
    if (!Number.isSafeInteger(nav.epoch) || nav.epoch<0 || !HARBOURS.some(port=>port.id===nav.berth) ||
        !Number.isSafeInteger(nav.cargoLoss) || nav.cargoLoss<0 || !Number.isFinite(nav.weatherTime) || nav.weatherTime<0 || nav.crests.length>32 ||
        nav.crests.some(id=>typeof id!=='string' && !Number.isSafeInteger(id)) ||
        nav.wrecks.length>24 || nav.wrecks.some(w=>!record(w) || typeof w.id!=='string' || !w.id ||
          !FLEET.some(ship=>ship.id===w.ship) || typeof w.name!=='string' || typeof w.reason!=='string' ||
          !Number.isFinite(w.x) || !Number.isFinite(w.z)))
      throw Error('航程记录无效。');
    if (!Number.isSafeInteger(saved.finance.noClaimStreak) || saved.finance.noClaimStreak<0 ||
        !Number.isSafeInteger(saved.finance.claimPenalty) || saved.finance.claimPenalty<0)
      throw Error('船险优待记录无效。');
    const ts=saved.freight.tradeSeason;
    if (![ts.index,ts.small,ts.large].every(n=>Number.isSafeInteger(n) && n>=0))
      throw Error('航季贸易配额无效。');
    if (position!==null && (!record(position) || !FLEET.some(ship=>ship.id===position.ship) ||
        ![position.x,position.z,position.heading,position.u,position.v,position.area,position.sheet,position.hour,
          position.weatherTime,position.waveTime,position.flood].every(Number.isFinite) ||
        position.flood<0 || position.flood>1 || position.weatherTime<0 || position.waveTime<0 ||
        (position.swimmer && (!record(position.swimmer) ||
         ![position.swimmer.x,position.swimmer.z,position.swimmer.heading,position.swimmer.seconds].every(Number.isFinite)))))
      throw Error('航行坐标无效。');
    if (nav.casualty!==null && (!record(nav.casualty) || (!FLEET.some(ship=>ship.id===nav.casualty.ship)) ||
        ![nav.casualty.id,nav.casualty.reason,nav.casualty.death].every(value=>typeof value==='string') ||
        !Number.isFinite(nav.casualty.weatherTime))) throw Error('海难记录无效。');
    HarbourContracts.validate(saved);
    const bait=saved.fishMarket.bait;
    for (const [id,amount] of Object.entries(sections.fishMarket.bait)) {
      if (bait[id]===undefined) bait[id]=amount;
      if (!Number.isSafeInteger(bait[id]) || bait[id]<0) throw Error('饵料库存无效：'+id);
    }
    for (const [id,lot] of Object.entries(saved.fishMarket.hold)) lot.kg=FishMarket.lotKg(id,lot);
    HomeBay.validate(saved.homeBay);
    ChartSurvey.validate(saved.exploration);
    return saved;
  },
  prepareWrite(draft,store) {
    if (!Number.isSafeInteger(draft.coins) || draft.coins<0) throw Error('银币余额无效');
    for (const photo of draft.journal?.photos || []) {
      if (photo.id && typeof photo.image==='string') {
        store.put(photo.image,'photo:'+photo.id);
        delete photo.image;
      }
    }
    draft.revision++;
  }
};
