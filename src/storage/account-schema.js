import { HARBOURS } from '../world/geography.js';
import { FLEET_SPECS, shipRecord } from '../vessels/fleet-catalog.js';
import { fishingBaits } from '../fishing/species.js';
import { contractBooks } from '../harbour/contract-books.js';
import { storyRecord } from '../story/facts.js';
import { provisionsRecord } from './provisions-record.js';
import { archaeologyRoutes, fishRecord, homeBayOrnaments, surveyBytes, surveyRecord, voyageLogRecord } from './account-records.js';

const classicHullIds=['sloop','corsair','junk','catamaran','black-pearl'];
const knownShip=id=>FLEET_SPECS.some(ship=>ship.id===id);

function validateDiscoveries(discoveries) {
  const ids=new Set();
  if (discoveries.length>64) throw Error('海上发现记录过多。');
  for (const discovery of discoveries) {
    const {id,water,clock}=discovery || {};
    if (typeof id!=='string' || !/^[a-z0-9-]{1,48}$/.test(id) || ids.has(id) ||
        typeof water!=='string' || !water || water.length>32 ||
        typeof clock!=='string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock))
      throw Error('海上发现记录格式无效。');
    ids.add(id);
  }
}
function validateArchaeology({finds}) {
  if (finds.length>archaeologyRoutes.length || finds.some((entry,i)=>
    !entry || !archaeologyRoutes[i].includes(entry.id) || typeof entry.clock!=='string' || !/^\d\d:\d\d$/.test(entry.clock)))
    throw Error('寻访手记格式无效。');
}
function validateHomeBay(state) {
  if (typeof state.owned!=='boolean' || typeof state.lit!=='boolean' ||
      !homeBayOrnaments.includes(state.ornament) || (!state.owned && (state.lit || state.ornament!=='none')))
    throw Error('归帆湾存档无效。');
}
function validateSurvey({cells,places}) {
  if (typeof cells!=='string' || (cells!=='' &&
      (cells.length!==4*Math.ceil(surveyBytes/3) || !/^[a-zA-Z0-9+/]+={0,2}$/.test(cells) || atob(cells).length!==surveyBytes)))
    throw Error('海图探索格无效。');
  const ids=Object.keys(places);
  if (ids.length>128 || ids.some(id=>!/^[a-z0-9-]{1,64}$/.test(id) || !surveyRecord.validName(places[id])))
    throw Error('海图发现记录无效。');
}

// The on-disk account, its legacy migrations and its related photo records.
// Runs without a page: the caller supplies the pre-account ship preference.
export const AccountSchema = {
  fresh() {
    const account={revision:0, coins:120,
      navigation:{epoch:0, cargoLoss:0, berth:'home', weatherTime:0, position:null, casualty:null, crests:[], wrecks:[]},
      fleet:{active:'sloop', owned:{sloop:true}, salvage:{}},
      freight:{cargo:null, completed:0, lensInstalled:false, voyages:{}, tradeSeason:{index:0,small:0,large:0}},
      salvage:{landed:0,aboard:false,tipped:false,returned:{},last:''},
      fishMarket:{bait:Object.fromEntries(fishingBaits.filter(b=>b.method==='float').map(b=>[b.id,fishRecord.packSize])),
        rods:[],hold:{},order:null},
      provisions:provisionsRecord.fresh(),
      shipyard:{}, journal:{photos:[],discoveries:[]}, logbook:{voyages:[]},
      finance:{turn:0,debt:0,loanId:0,loan:null,income:0,expense:0,entries:[],share:null,noClaimStreak:0,claimPenalty:0},
      exploration:{cells:'',places:{}}, homeBay:{owned:false,lit:false,ornament:'none'}, archaeology:{finds:[]}, story:storyRecord.fresh()};
    for (const book of contractBooks) account[book.section]=book.fresh();
    return account;
  },
  // Hand work in progress to the document that restored this account.
  releaseOwners(account,archiveId) {
    for (const voyage of [account.freight.cargo,...contractBooks.map(book=>account[book.section].active)]) {
      if (voyage?.owner) voyage.owner=archiveId;
    }
  },
  readAccount(saved,legacyShip=null) {
    const record=value=>value!==null && typeof value==='object' && Object.getPrototypeOf(value)===Object.prototype;
    if (saved!==undefined && !record(saved)) throw Error('港务账本不是存档格式。');
    if (saved?.fleet===undefined) {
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
      if (fit.sternLanternCover!==false || (id!=='sloop' && id!=='junk')) delete fit.sternLanternCover;
      if (Object.hasOwn(fit,'name')) {
        const name=shipRecord.cleanName(fit.name);
        if (name && [...name].length<=shipRecord.nameLimit) fit.name=name;
        else delete fit.name;
      }
      if (fit.policy!==undefined && fit.policy!==null && (!record(fit.policy) ||
          !Number.isSafeInteger(fit.policy.remaining) || fit.policy.remaining<1 || fit.policy.remaining>shipRecord.insuranceTerm ||
          !Number.isSafeInteger(fit.policy.total) || fit.policy.total<fit.policy.remaining))
        throw Error('船险保单无效：'+id);
    }
    validateDiscoveries(saved.journal.discoveries);
    validateArchaeology(saved.archaeology);
    voyageLogRecord.validate(saved.logbook);
    const fleet=saved.fleet;
    if (fleet.owned.sloop!==true || fleet.owned[fleet.active]!==true ||
        Object.entries(fleet.owned).some(([id,owned])=>owned!==true || !knownShip(id)))
      throw Error('船队记录无效。');
    for (const [id,item] of Object.entries(fleet.salvage)) {
      if (id==='sloop' || fleet.owned[id] || !knownShip(id) || !record(item) ||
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
          !knownShip(w.ship) || typeof w.name!=='string' || typeof w.reason!=='string' ||
          !Number.isFinite(w.x) || !Number.isFinite(w.z)))
      throw Error('航程记录无效。');
    if (!Number.isSafeInteger(saved.finance.noClaimStreak) || saved.finance.noClaimStreak<0 ||
        !Number.isSafeInteger(saved.finance.claimPenalty) || saved.finance.claimPenalty<0)
      throw Error('船险优待记录无效。');
    const ts=saved.freight.tradeSeason;
    if (![ts.index,ts.small,ts.large].every(n=>Number.isSafeInteger(n) && n>=0))
      throw Error('航季贸易配额无效。');
    if (position!==null && (!record(position) || !knownShip(position.ship) ||
        ![position.x,position.z,position.heading,position.u,position.v,position.area,position.sheet,position.hour,
          position.weatherTime,position.waveTime,position.flood].every(Number.isFinite) ||
        position.flood<0 || position.flood>1 || position.weatherTime<0 || position.waveTime<0 ||
        (position.swimmer && (!record(position.swimmer) ||
         ![position.swimmer.x,position.swimmer.z,position.swimmer.heading,position.swimmer.seconds].every(Number.isFinite)))))
      throw Error('航行坐标无效。');
    if (nav.casualty!==null && (!record(nav.casualty) || !knownShip(nav.casualty.ship) ||
        ![nav.casualty.id,nav.casualty.reason,nav.casualty.death].every(value=>typeof value==='string') ||
        !Number.isFinite(nav.casualty.weatherTime))) throw Error('海难记录无效。');
    for (const book of contractBooks) book.validate?.(saved[book.section]);
    const bait=saved.fishMarket.bait;
    for (const [id,amount] of Object.entries(sections.fishMarket.bait)) {
      if (bait[id]===undefined) bait[id]=amount;
      if (!Number.isSafeInteger(bait[id]) || bait[id]<0) throw Error('饵料库存无效：'+id);
    }
    for (const [id,lot] of Object.entries(saved.fishMarket.hold)) lot.kg=fishRecord.lotKg(id,lot);
    provisionsRecord.validate(saved.provisions);
    validateHomeBay(saved.homeBay);
    validateSurvey(saved.exploration);
    storyRecord.validate(saved.story);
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
