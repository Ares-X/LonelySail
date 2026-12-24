import { t } from '../i18n/language.js';
import { validWorldCircuit } from '../voyage/world-circuit.js';
import { HARBOURS } from '../world/geography.js';
import { FLEET_SPECS, shipRecord } from '../vessels/fleet-catalog.js';
import { fishingBaits } from '../fishing/species.js';
import { contractBooks } from '../harbour/contract-books.js';
import { isBerth } from '../world/northern-lighthouse-sites.js';
import { towerStores, validStores } from '../harbour/tower-stores.js';
import { storyRecord } from '../story/facts.js';
import { archaeologyRoutes, fishRecord, homeBayOrnaments, shipHistoryRecord, surveyBytes, surveyRecord, voyageLogRecord, wreckFinds } from './account-records.js';
import { SaveVersionError } from './save-messages.js';

const chartLayout=3;
const knownShip=id=>FLEET_SPECS.some(ship=>ship.id===id);

function validateDiscoveries(discoveries) {
  const ids=new Set();
  if (discoveries.length>64) throw Error(t('storage','discoveriesLimit'));
  for (const discovery of discoveries) {
    const {id,water,clock}=discovery || {};
    if (typeof id!=='string' || !/^[a-z0-9-]{1,48}$/.test(id) || ids.has(id) ||
        typeof water!=='string' || !water || water.length>32 ||
        typeof clock!=='string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock))
      throw Error(t('storage','discoveryInvalid'));
    ids.add(id);
  }
}
function validateArchaeology({finds}) {
  if (finds.length>archaeologyRoutes.length || finds.some((entry,i)=>
    !entry || !archaeologyRoutes[i].includes(entry.id) || typeof entry.clock!=='string' || !/^\d\d:\d\d$/.test(entry.clock)))
    throw Error(t('storage','expeditionJournalInvalid'));
}
function validateHomeBay(state) {
  if (typeof state.owned!=='boolean' || typeof state.lit!=='boolean' ||
      !homeBayOrnaments.includes(state.ornament) || (!state.owned && (state.lit || state.ornament!=='none')))
    throw Error(t('storage','homeBayInvalid'));
}
function validateSurvey({cells,places}) {
  if (typeof cells!=='string' || (cells!=='' &&
      (cells.length!==4*Math.ceil(surveyBytes/3) || !/^[a-zA-Z0-9+/]+={0,2}$/.test(cells) || atob(cells).length!==surveyBytes)))
    throw Error(t('storage','chartGridInvalid'));
  const ids=Object.keys(places);
  if (ids.length>128 || ids.some(id=>!/^[a-z0-9-]{1,64}$/.test(id) || !surveyRecord.validName(places[id])))
    throw Error(t('storage','chartDiscoveriesInvalid'));
}

// The account shape written by every current voyage slot.
export const AccountSchema = {
  fresh() {
    const account={revision:0, coins:120,
      navigation:{chartLayout, epoch:0, cargoLoss:0, berth:'home', weatherTime:0, position:null, casualty:null, crests:[], wrecks:[]},
      fleet:{active:'sloop', owned:{sloop:true}, salvage:{}},
      freight:{cargo:null, completed:0, lensInstalled:false, voyages:{}, tradeSeason:{index:0,small:0,large:0,offshore:0}},
      salvage:{landed:0,aboard:false,tipped:false,returned:{},last:''},
      fishMarket:{bait:Object.fromEntries(fishingBaits.filter(b=>b.method==='float').map(b=>[b.id,fishRecord.packSize])),
        rods:[],hold:{},order:null},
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
  readAccount(saved,{archive=false}={}) {
    if (saved===undefined) return this.fresh();
    const record=value=>value!==null && typeof value==='object' && Object.getPrototypeOf(value)===Object.prototype;
    if (!record(saved)) throw Error(t('storage','ledgerFormatInvalid'));
    if (saved.navigation?.chartLayout!==chartLayout) throw new SaveVersionError();
    if (!Number.isSafeInteger(saved.coins) || saved.coins<0) throw Error(t('storage','silverInvalid'));
    if (!Number.isSafeInteger(saved.revision) || saved.revision<0) throw Error(t('storage','ledgerRevisionInvalid'));

    const {coins,revision,...sections}=this.fresh();
    for (const [key,defaults] of Object.entries(sections)) {
      const section=saved[key];
      if (!record(section)) throw Error(t('storage','ledgerSectionInvalid',{section:key}));
      for (const [field,initial] of Object.entries(defaults)) {
        if (!Object.hasOwn(section,field) ||
            (Array.isArray(initial) && !Array.isArray(section[field])) || (record(initial) && !record(section[field])))
          throw Error(t('storage','ledgerFieldInvalid',{field:key+'.'+field}));
      }
    }
    for (const [id,fit] of Object.entries(saved.shipyard)) {
      if (!record(fit)) throw Error(t('storage','shipyardInvalid',{ship:id}));
      if (fit.leakSealed!==undefined && typeof fit.leakSealed!=='boolean') throw Error(t('storage','hullRepairInvalid'));
      const torn=fit.torn;
      if (torn!=null && (!record(torn) || !Number.isInteger(torn.sail) || torn.sail<0 || typeof torn.mended!=='boolean' ||
          !(torn.size>0 && torn.size<=1))) throw Error(t('storage','shipyardInvalid',{ship:id}));
      if (fit.history!=null && (!record(fit.history) || !shipHistoryRecord.valid(fit.history))) throw Error(t('storage','shipyardInvalid',{ship:id}));
      if (fit.sternLanternCover!==false || (id!=='sloop' && id!=='junk')) delete fit.sternLanternCover;
      if (Object.hasOwn(fit,'name')) {
        const name=shipRecord.cleanName(fit.name);
        if (name && [...name].length<=shipRecord.nameLimit) fit.name=name;
        else delete fit.name;
      }
      if (fit.policy!==undefined && fit.policy!==null && (!record(fit.policy) ||
          !Number.isSafeInteger(fit.policy.remaining) || fit.policy.remaining<1 || fit.policy.remaining>shipRecord.insuranceTerm ||
          !Number.isSafeInteger(fit.policy.total) || fit.policy.total<fit.policy.remaining))
        throw Error(t('storage','policyInvalid',{ship:id}));
    }
    if (!archive && saved.journal.photos.some(photo=>!record(photo) || Object.hasOwn(photo,'image')))
      throw Error(t('storage','albumRecordInvalid'));
    validateDiscoveries(saved.journal.discoveries);
    validateArchaeology(saved.archaeology);
    voyageLogRecord.validate(saved.logbook);
    const fleet=saved.fleet;
    if (fleet.owned.sloop!==true || fleet.owned[fleet.active]!==true ||
        Object.entries(fleet.owned).some(([id,owned])=>owned!==true || !knownShip(id)))
      throw Error(t('storage','fleetInvalid'));
    for (const [id,item] of Object.entries(fleet.salvage)) {
      if (id==='sloop' || fleet.owned[id] || !knownShip(id) || !record(item) ||
          typeof item.id!=='string' || !item.id || item.ship!==id || !record(item.fit) ||
          !Number.isSafeInteger(item.fee) || item.fee<0 || !Number.isSafeInteger(item.scrap) || item.scrap<0 ||
          !Number.isFinite(item.x) || !Number.isFinite(item.z))
        throw Error(t('storage','salvageInvalid',{ship:id}));
    }
    const cargo=saved.freight.cargo;
    if (record(cargo) && ((cargo.lost!==undefined && (!Number.isSafeInteger(cargo.lost) || cargo.lost<0)) ||
        (cargo.shift!==undefined && !(Math.abs(cargo.shift)<=1)) || (cargo.kind===towerStores && !validStores(cargo)))) throw Error(t('storage','ledgerFieldInvalid',{field:'freight.cargo'}));
    const camp=saved.camp;
    if (camp!==undefined && (!record(camp) || !record(camp.hearths) ||
        Object.values(camp.hearths).some(at=>!record(at) || !Number.isFinite(at.u) || !Number.isFinite(at.v))))
      throw Error(t('storage','ledgerFieldInvalid',{field:'camp'}));
    const nav=saved.navigation, position=nav.position, trip=nav.tradeTrip;
    if (Object.hasOwn(nav,'tradeTrip') && (!record(trip) || !Number.isSafeInteger(trip.count) || trip.count<0 ||
        !HARBOURS.some(port=>port.id===trip.origin) || typeof trip.away!=='boolean'))
      throw Error(t('storage','departureInvalid'));
    const market=saved.fishMarket;
    if (Object.hasOwn(market,'mealTrips') && (!record(market.mealTrips) ||
        Object.entries(market.mealTrips).some(([id,visit])=>!HARBOURS.some(port=>port.id===id) ||
          !Number.isSafeInteger(visit) || visit<0 || visit>(trip?.count ?? 0))))
      throw Error(t('storage','tavernCommissionInvalid'));
    if (!Number.isSafeInteger(nav.epoch) || nav.epoch<0 || !isBerth(nav.berth) ||
        !Number.isSafeInteger(nav.cargoLoss) || nav.cargoLoss<0 || !Number.isFinite(nav.weatherTime) || nav.weatherTime<0 || nav.crests.length>32 ||
        nav.crests.some(id=>typeof id!=='string' && !Number.isSafeInteger(id)) ||
        nav.wrecks.length>24 || nav.wrecks.some(w=>!record(w) || typeof w.id!=='string' || !w.id ||
          !knownShip(w.ship) || typeof w.name!=='string' || typeof w.reason!=='string' ||
          !Number.isFinite(w.x) || !Number.isFinite(w.z) || !Number.isSafeInteger(w.day) || w.day<1 ||
          !Array.isArray(w.salvaged) || new Set(w.salvaged).size!==w.salvaged.length || w.salvaged.some(id=>!wreckFinds.includes(id)) ||
          !(w.history===null || shipHistoryRecord.valid(w.history))))
      throw Error(t('storage','voyageRecordInvalid'));
    if (!Number.isSafeInteger(saved.finance.noClaimStreak) || saved.finance.noClaimStreak<0 ||
        !Number.isSafeInteger(saved.finance.claimPenalty) || saved.finance.claimPenalty<0)
      throw Error(t('storage','insuranceDiscountInvalid'));
    const ts=saved.freight.tradeSeason;
    if (![ts.index,ts.small,ts.large,ts.offshore===undefined?0:ts.offshore].every(n=>Number.isSafeInteger(n) && n>=0) ||
        (Object.hasOwn(ts,'byTrip') && ts.byTrip!==true))
      throw Error(t('storage','tradeQuotaInvalid'));
    if (position!==null && (!record(position) || !knownShip(position.ship) ||
        ![position.x,position.z,position.heading,position.u,position.v,position.area,position.sheet,position.hour,
          position.weatherTime,position.waveTime,position.flood].every(Number.isFinite) ||
        !validWorldCircuit(position.circuit) || position.flood<0 || position.flood>1 || position.weatherTime<0 || position.waveTime<0 ||
        (position.swimmer && (!record(position.swimmer) ||
         ![position.swimmer.x,position.swimmer.z,position.swimmer.heading,position.swimmer.seconds].every(Number.isFinite)))))
      throw Error(t('storage','positionInvalid'));
    if (nav.casualty!==null && (!record(nav.casualty) || !knownShip(nav.casualty.ship) ||
        ![nav.casualty.id,nav.casualty.reason,nav.casualty.death].every(value=>typeof value==='string') ||
        !Number.isFinite(nav.casualty.weatherTime))) throw Error(t('storage','casualtyInvalid'));
    for (const book of contractBooks) book.validate?.(saved[book.section]);
    const bait=saved.fishMarket.bait;
    for (const id of Object.keys(sections.fishMarket.bait)) {
      if (!Number.isSafeInteger(bait[id]) || bait[id]<0) throw Error(t('storage','baitStockInvalid',{bait:id}));
    }
    for (const [id,lot] of Object.entries(saved.fishMarket.hold)) {
      if (!record(lot) || !Number.isFinite(lot.kg) || lot.kg<0) throw Error(t('storage','catchWeightInvalid',{fish:id}));
    }
    const lashed=saved.fishMarket.lashed;
    if (lashed!==undefined && (!record(lashed) || typeof lashed.species!=='string' ||
        ![lashed.kg,lashed.length].every(n=>Number.isFinite(n) && n>0))) throw Error(t('storage','catchWeightInvalid',{fish:lashed?.species}));
    validateHomeBay(saved.homeBay);
    validateSurvey(saved.exploration);
    storyRecord.validate(saved.story);
    return saved;
  },
  prepareWrite(draft,store) {
    if (!Number.isSafeInteger(draft.coins) || draft.coins<0) throw Error(t('storage','silverWriteInvalid'));
    for (const photo of draft.journal?.photos || []) {
      if (photo.id && typeof photo.image==='string') {
        store.put(photo.image,'photo:'+photo.id);
        delete photo.image;
      }
    }
    draft.revision++;
  }
};
