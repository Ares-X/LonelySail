import { contractWord as w, contractRecord as record, contractEntry, originalContractWord as original } from '../i18n/harbour-contracts.js';
import navOriginal from '../i18n/navigation.zh.js';
import { t } from '../i18n/language.js';
import { pilotLampWord as lamps } from '../i18n/pilot-lamps.js';
import { boatyardText, portVesselName } from '../i18n/boatyard-card.js';
import { harbourAt } from './port.js';
import { harbourTrip, tripsPerSeason } from './voyage-trips.js';
import { Activity } from '../voyage/activity.js';
import { randomId } from '../core/voyage-random.js';
import { Boat } from '../vessels/boat-state.js';
import { HARBOURS, sleeperBank, chartLeg } from '../world/geography.js';
import { placePoint } from '../world/layout.js';
import { byId, confirmAction, toast } from '../ui/dom.js';
import { specialtyCargo, specialtyMass, specialtyPay, wearSpecialty } from './specialty-cargo.js';
import { clamp, lerp, smooth } from '../core/math.js';
import { FLEET } from '../vessels/fleet.js';
import { ShipHistory } from '../vessels/ship-history.js';
import { hasTemper } from '../vessels/fleet-catalog.js';
import { Shipyard } from '../vessels/shipyard.js';
import { SeaRisk, Weather } from '../world/weather.js';
import { Snd } from '../audio/soundscape.js';
import { Chart, courseTo } from '../navigation/chart.js';



import { fishingBedAt } from '../fishing/grounds-and-gear.js';

import { Anchorage } from '../voyage/aboard.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { Waves } from '../world/waves.js';
import { FishMarket } from './fish-market.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { S, underway } from '../voyage/state.js';
import { Treasury } from './treasury.js';
import { Ledger } from '../storage/ledger.js';
import { provisionsRecord } from '../storage/provisions-record.js';
import { PortOffice } from './port-office.js';
import { storesKg, storesLots, storesOnOffer, storesTower, towerStores } from './tower-stores.js';
import { lighthouseMark } from '../navigation/northern-lighthouse-marks.js';

const cloudMirror=placePoint('cloud-mirror');
const offshoreFreightMark={id:'offshore-freight',kind:'sounding',get name(){return w('offshoreBuoy');},
  x:cloudMirror.x,z:cloudMirror.z-700,R:8,radius:95,get description(){return w('offshoreBuoyNote');}};
const rlyehSurveyMark={
  id:'rlyeh-soundings',kind:'sounding',get name(){return w('rlyehMark');},
  // On the island's own slope facing the outer skerries, so the lead finds bottom wherever the chart puts R'lyeh.
  x:sleeperBank.x+225,z:sleeperBank.z+355,R:8,radius:60,get description(){return w('rlyehNote');}
};

const Freight = {
  owner:randomId(4),
  voyage:null, sinceSave:0, saving:false, litAt:-Infinity, reply:null,
  routes:{
    offshore:{get name(){return w('offshoreJob');},kg:220,grade:2,pay:210,minPay:105,repeatPay:90,repeatMinPay:45,seasonCap:2,
      difficulty:{level:2,tags:[original('tag.long'),original('tag.coastal'),original('tag.seals'),original('tag.two')]},
      get note(){return w('offshoreBrief');}},
    survey:{get name(){return w('rlyehJob');},kg:12,grade:4,pay:680,minPay:680,
      difficulty:{level:5,tags:[original('tag.abyss'),original('tag.fog'),original('tag.expedition'),original('tag.four')]},
      get note(){return w('rlyehBrief');}}
  },
  firstLightBonus:72,
  // The ports lie 2.4 km apart across the bay (#732): half an hour on a reach, an hour beating back.
  mailMinutes:60,
  difficulty(kind) {
    if (specialtyCargo[kind]) return {level:1,tags:[record(specialtyCargo[kind].trait)]};
    if (this.routes[kind]) {const {level,tags}=this.routes[kind].difficulty;return {level,tags:tags.map(tag=>record(tag))};}
    if (kind==='mail') return {level:1,tags:[lamps('swell'),w('expressMinutes',{minutes:this.mailMinutes})]};
    if (kind==='trade') return {level:1,tags:[lamps('swell'),original('tag.fragileSelf')]};
    return {level:1,tags:[lamps('swell'),lamps('fragile')]};
  },
  seasonIndex(account=Ledger.state) {
    return account ? Math.floor(harbourTrip(account).count/tripsPerSeason) : 0;
  },
  tradeQuota(kind, account=Ledger.state) {
    const cap=(this.lots[kind] || this.routes[kind])?.seasonCap || 0;
    const season=this.seasonIndex(account), rec=account?.freight?.tradeSeason;
    const used=rec?.byTrip && rec.index===season ? (rec[kind] || 0) : 0;
    return {cap,used,left:Math.max(0,cap-used),season};
  },
  takeQuota(kind,draft) {
    const {left,used,season}=this.tradeQuota(kind,draft);
    if (!left) throw Error(kind==='offshore'?w('offshoreSold'):
      w('glassQuota',{size:this.lots[kind].name}));
    const current=draft.freight.tradeSeason;
    if (!current.byTrip || current.index!==season)
      draft.freight.tradeSeason={byTrip:true,index:season,small:0,large:0,offshore:0};
    draft.freight.tradeSeason[kind]=used+1;
  },
  job(kind, origin, account=Ledger.state) {
    if (specialtyCargo[kind]) {const goods=specialtyCargo[kind];return {...goods,name:record(goods.name),note:record(goods.note)};}
    const route=this.routes[kind];
    if (kind==='offshore' && account.freight.voyages.offshore) return {...route,pay:route.repeatPay,minPay:route.repeatMinPay};
    if (route) return route;
    if (kind==='mail') return {name:t('port-office','letterOfferTitle'),kg:2,note:w('mailTrip',{minutes:this.mailMinutes})};
    return origin==='home' ? {name:lamps('cargo'),kg:140,note:Ledger.state.freight.lensInstalled?w('lampSpare'):w('lampNeeded')} :
      {name:w('glassFloats'),kg:85,note:w('glassTrip')};
  },
  handoverLabel(cargo) {
    const goods=specialtyCargo[cargo.kind];
    if (goods) return w('giveGoods',{cargo:goods.name},'zh');
    return {mail:navOriginal.quayHandoverMail,trade:navOriginal.quayHandoverGlass,offshore:navOriginal.quayHandoverSupplies,survey:navOriginal.quayHandoverSurvey}[cargo.kind] ||
      (cargo.origin==='home'?navOriginal.quayHandoverLamps:navOriginal.quayHandoverFloats);
  },
  cargoName(cargo) {
    if (cargo.kind===towerStores) return original('cargo.towerStores');
    return specialtyCargo[cargo.kind]?.name ?? original({mail:'cargo.mail',trade:'cargo.glassLot',offshore:'cargo.supplies',survey:'cargo.survey'}[cargo.kind] ||
      (cargo.origin==='home'?'cargo.pilotLamps':'cargo.floats'));
  },
  // A consignment is lashed down in pieces two hands can shift.
  pieces(cargo) { return cargo.kind===towerStores ? cargo.parts.length : Math.ceil((specialtyCargo[cargo.kind]?.kg ?? this.bookedKg(cargo))/75); },
  aboardShare(cargo) { return 1-(cargo.lost || 0)/this.pieces(cargo); },
  manifestKg(cargo,account=Ledger.state) { return cargo.kind===towerStores ? storesKg(cargo) : this.bookedKg(cargo,account)*this.aboardShare(cargo); },
  bookedKg(cargo,account=Ledger.state) {
    if (specialtyCargo[cargo.kind]) return specialtyMass(cargo);
    return cargo.kind==='trade' ? this.lots[cargo.terms.size].kg : this.job(cargo.kind,cargo.origin,account).kg;
  },
  loadKg(account,cargo=this.aboardCargo(account)) {
    return FishMarket.holdKg(account.fishMarket)+provisionsRecord.weightKg(account.provisions)
      +(cargo ? this.manifestKg(cargo,account) : 0);
  },
  get cargoKg() {
    if (!Ledger.state) return 0; // The website observer sails without a ledger.
    // Ledger publishes a new snapshot after each committed load, sale or handover.
    if (this.weighedAccount !== Ledger.state) {
      const cargo=this.current();
      this.meltingCargo=cargo?.kind==='glacier-ice';
      this.loadedKg=this.loadKg(Ledger.state,this.meltingCargo ? null : cargo);
      this.weighedAccount=Ledger.state;
    }
    const ice=this.meltingCargo && this.current();
    return this.loadedKg+(ice ? this.manifestKg(ice) : 0);
  },
  lots:{
    small:{get name(){return w('smallLot');},kg:180,turn:0,cost:60,full:116,salvage:12,premium:6,limit:28,seasonCap:2},
    large:{get name(){return w('largeLot');},kg:480,turn:3,cost:160,full:256,salvage:24,premium:14,limit:76,seasonCap:1}
  },
  terms(size,insured) {
    const lot=this.lots[size];
    return {size,cost:lot.cost,full:lot.full,salvage:lot.salvage,
      premium:insured?lot.premium:0,limit:insured?lot.limit:0,deductible:10};
  },
  damageNote(cargo) {
    return this.missingNote(cargo)+(cargo.damageCause && Math.round(cargo.condition*100)<100 ? ' · '+record(cargo.damageCause) : '');
  },
  missingNote(cargo) {
    return cargo.lost ? ' · '+w('piecesMissing',{lost:cargo.lost,pieces:this.pieces(cargo)}) : '';
  },
  // The policy covers breakage. Pieces that went over the side are neither sold nor claimed for.
  proceeds(terms,condition,share=1) {
    const sale=terms.salvage+Math.round((terms.full-terms.salvage)*condition);
    // Base the indemnity on the rounded sale value: another broken pane can never increase the total payout.
    const coveredValue=Math.round((terms.full-terms.salvage)*(1-terms.deductible/100));
    const insuredLoss=Math.max(0,terms.salvage+coveredValue-sale);
    const claim=Math.round(terms.limit*insuredLoss/coveredValue);
    const gross=Math.round(share*(sale+claim)), sold=Math.round(share*sale);
    return {sale:sold,claim:gross-sold,gross,profit:gross-terms.cost-terms.premium};
  },
  breakEven(terms) {
    let percent=0;
    while (percent<100 && this.proceeds(terms,percent/100).profit<0) percent++;
    return percent;
  },
  payment(cargo, account=Ledger.state) {
    if (cargo.kind===towerStores) return 0;
    const share=this.aboardShare(cargo);
    if (specialtyCargo[cargo.kind]) return Math.round(share*specialtyPay(cargo));
    if (this.routes[cargo.kind]) {
      const {minPay,pay}=this.job(cargo.kind,cargo.origin,account);
      return Math.round(share*lerp(minPay,pay,cargo.condition));
    }
    if (cargo.kind==='trade') return this.proceeds(cargo.terms,cargo.condition,share).gross;
    if (cargo.kind==='mail') return cargo.elapsed<=this.mailMinutes*60 ? 36 : 20;
    const base=Math.round(share*(16+Math.round(32*cargo.condition)));
    const bonus=cargo.kind==='glass' && cargo.destination==='cape' && cargo.condition>=.60 && !account?.freight?.lensInstalled
      ? this.firstLightBonus : 0;
    return base+bonus;
  },
  start(kind,order) {
    return Ledger.change(draft=>{
      Shipyard.requireVoyage(draft);
      const from=harbourAt();
      if (!from || draft.freight.cargo) throw Error(lamps('errorAtPort'));
      const goods=specialtyCargo[kind];
      if (goods && goods.origin!==from.id) throw Error(w('otherPortLoad'));
      const to=HARBOURS.find(p=>p!==from);
      const cargo={id:randomId(),
        owner:this.owner, kind, origin:from.id, destination:to.id,
        x:Weather.absX(), z:Weather.absZ(), elapsed:0, condition:1};
      const route=this.routes[kind];
      if (route && Boat.ship.grade<route.grade) throw Error(w('gradeJob',{grade:boatyardText('grade-'+route.grade)}));
      if (kind==='survey' && draft.freight.voyages.survey) throw Error(w('surveyDone'));
      if (kind==='offshore') this.takeQuota(kind,draft);
      if (kind==='trade') {
        const lot=this.lots[order.size];
        if (order.origin!==from.id || !lot || draft.finance.turn<lot.turn) throw Error(w('tradeUnavailable'));
        this.takeQuota(order.size,draft);
        const terms=this.terms(order.size,order.insured);
        if (draft.coins<terms.cost+terms.premium) throw Error(w('notEnoughCapital'));
        Treasury.post(draft,-terms.cost,original('entry.buyGlass'));
        if (terms.premium) Treasury.post(draft,-terms.premium,original('entry.glassPremium'));
        cargo.terms=terms;
      }
      if (!Shipyard.canLoad(Boat.ship,this.manifestKg(cargo),draft)) throw Error(lamps('errorCapacity'));
      draft.freight.cargo=cargo;
    }).then(()=>this.markDestination());
  },
  loadStores(sea,id) {
    return Ledger.change(draft=>{
      Shipyard.requireVoyage(draft);
      const from=harbourAt(), aboard=draft.freight.cargo;
      const offer=storesOnOffer(draft).find(({tower,lot})=>tower.sea===sea && lot.id===id);
      if (!from || !offer || (aboard && aboard.owner!==this.owner)) throw Error(lamps('errorAtPort'));
      const {lot}=offer;
      if (draft.coins<lot.cost) throw Error(w('storesCoins'));
      // Close up the stack over anything the sea took, then add the new lot on top.
      const cargo={id:randomId(),owner:this.owner,kind:towerStores,origin:from.id,destination:sea,elapsed:0,condition:1,...aboard,
        x:Weather.absX(),z:Weather.absZ(),lost:0,parts:[...aboard ? storesLots(aboard).map(({id})=>id) : [],id]};
      if (!Shipyard.canLoad(Boat.ship,storesKg(cargo),draft)) throw Error(lamps('errorCapacity'));
      Treasury.post(draft,-lot.cost,w('entry.towerStores',{cargo:original('cargo.tower-'+id)},'zh'));
      draft.freight.cargo=cargo;
    }).then(()=>{this.restow(); this.markDestination();});
  },
  // The merchant takes back what hasn't been used, at the price paid.
  returnStores(id) {
    return Ledger.change(draft=>{
      Shipyard.requireVoyage(draft);
      const cargo=draft.freight.cargo;
      if (!harbourAt() || cargo?.id!==id || cargo.kind!==towerStores || cargo.owner!==this.owner) throw Error(lamps('errorChanged'));
      const silver=storesLots(cargo).reduce((sum,lot)=>sum+lot.cost,0);
      Treasury.post(draft,silver,original('entry.towerStoresBack'));
      draft.freight.cargo=null;
      return w('storesReturned',{silver});
    });
  },
  // A lot goes ashore and into the tower. The caller's transaction records the work it was for.
  useStores(draft,tower,id) {
    const cargo=draft.freight.cargo;
    if (cargo?.kind!==towerStores || cargo.owner!==this.owner || cargo.id===this.lostCargoId || storesTower(cargo)!==tower) throw Error(w('jobChanged'));
    const left=storesLots(cargo).map(lot=>lot.id);
    if (!left.includes(id)) throw Error(w('jobChanged'));
    cargo.parts=left.filter(part=>part!==id); cargo.lost=0;
    if (!cargo.parts.length) draft.freight.cargo=null;
  },
  // The stack changed in port or at the tower: carry on from the ledger's manifest.
  restow() {
    const cargo=Ledger.state.freight.cargo;
    if (this.voyage && cargo?.id===this.voyage.id) Object.assign(this.voyage,{parts:cargo.parts,lost:cargo.lost});
    this.weighedAccount=null;
  },
  storesFor(tower) {
    const cargo=Ledger.loaded && this.current();
    return cargo?.kind===towerStores && storesTower(cargo)===tower ? storesLots(cargo) : [];
  },
  aboardCargo(account) {
    const saved=account.freight.cargo;
    if (!saved || saved.id===this.lostCargoId || saved.owner!==this.owner) return null;
    return this.voyage?.id===saved.id ? this.voyage : saved;
  },
  current() {
    const cargo=this.aboardCargo(Ledger.state);
    if (cargo && cargo!==this.voyage) {this.voyage={...cargo}; this.sinceSave=0;}
    if (!cargo) this.voyage=null;
    return this.voyage;
  },
  markDestination() {
    const cargo=Ledger.state.freight.cargo;
    if (cargo) PortOffice.mark(this.nextMark(cargo));
  },
  surveySounding(point) {
    if (SeaRisk.at(point.x,point.z).id!=='abyss') return {hint:w('wrongWater')};
    const bed=fishingBedAt(point,0);
    // The survey lead carries an ordinary line.
    if (bed.kind==='deep' || !(bed.depth<=62)) return {hint:w('noBottom')};
    if (bed.kind==='dry') return {hint:w('dryReef')};
    return {station:{x:point.x,z:point.z,depth:Math.round(bed.depth)}};
  },
  hasStation(cargo) {
    const station=cargo.station;
    if (!station || cargo.kind!=='survey') return !!station;
    // Validate the recorded location, including soundings from before the buoy moved.
    if (![station.x,station.z,station.depth].every(Number.isFinite)) return false;
    return this.surveySounding(station).station?.depth===station.depth;
  },
  nextMark(cargo) {
    if (cargo.kind===towerStores) return lighthouseMark(storesTower(cargo));
    if (!this.routes[cargo.kind] || this.hasStation(cargo)) return HARBOURS.find(p=>p.id===cargo.destination);
    if (cargo.kind==='offshore') return offshoreFreightMark;
    return rlyehSurveyMark;
  },
  waypointReading(cargo) {
    const mark=this.nextMark(cargo);
    if (mark.kind!=='sounding' || courseTo(mark).range>mark.radius) return null;
    const x=Weather.absX(),z=Weather.absZ();
    if (cargo.kind!=='survey') return {station:{x,z,depth:null}};
    const reading=this.surveySounding({x,z});
    if (!reading.station) return reading;
    if (Boat.ground) return {hint:w('groundedSurvey')};
    if (Math.hypot(Boat.u,Boat.v)>1.2) return {hint:w('steadyLead')};
    return reading;
  },
  atMark(cargo) { return !!this.waypointReading(cargo)?.station; },
  async recordWaypoint(cargo) {
    const station=await Ledger.change(draft=>{
      Shipyard.requireVoyage(draft);
      const saved=draft.freight.cargo;
      if (saved?.id!==cargo.id || saved.owner!==this.owner || this.hasStation(saved))
        throw Error(w('jobChanged'));
      const reading=this.waypointReading(saved);
      if (!reading?.station) throw Error(reading?.hint || w('stationFirst'));
      saved.station=reading.station;
      return saved.station;
    });
    const live=this.current();
    if (live?.id===cargo.id) live.station=station;
    this.markDestination();
    return cargo.kind==='survey'?w('depthAt',{depth:station.depth}):w('sealsChecked');
  },
  // Remember only the last few boat lengths through the receiving berth. A
  // shore crew can haul back along that water, never through a pier to its centre.
  watchBerth(c) {
    const port=harbourAt(), line=c.warp;
    if (!line && (port?.id!==c.destination || this.nextMark(c)!==port)) return;
    const x=Weather.absX(), z=Weather.absZ();
    if (!line) { c.warp={port,track:[{x,z}],pulling:false};return; }
    if (port===line.port && courseTo(port).range<port.radius-6) {
      line.track.length=1; Object.assign(line.track[0],{x,z}); line.pulling=false;return;
    }
    if (line.pulling) return;
    const last=line.track.at(-1);
    // The line runs out after about 60 m of travel, including bends.
    const gap=Math.hypot(x-last.x,z-last.z);
    if (gap>=3) {
      if (line.track.length===20 || gap>60) c.warp=null;
      else line.track.push({x,z});
    }
  },
  get hauling() { return !!this.voyage?.warp?.pulling; },
  haulBack(controls,dt,busy) {
    if (!this.hauling) return;
    const c=this.current(), line=c?.warp;
    if (!line) return;
    if (busy || controls.steer || controls.sail>0 || controls.sheet || controls.spill || Boat.ground ||
        Activity.fishing!=='off' || Activity.survival!=='aboard' || S.simT>line.until) {
      c.warp=null; toast(w('warpReleased')); return;
    }
    controls.sail=-1;
    const x=Weather.absX(),z=Weather.absZ();
    let next=line.track.at(-1);
    while (line.track.length>1 && Math.hypot(next.x-x,next.z-z)<3) {
      line.track.pop(); next=line.track.at(-1);
    }
    const dx=next.x-x,dz=next.z-z,d=Math.hypot(dx,dz);
    if (d<1 && harbourAt()===line.port) {line.pulling=false;return;}
    // Cap the pull and let the normal hull integration handle wind, the keel
    // and contact. A haul can move the boat astern without turning her round.
    const [fx,fz]=Boat.fwd(), gain=1/Math.max(1,d);
    const du=(dx*fx+dz*fz)*gain-Boat.u, dv=(dx*fz-dz*fx)*gain-Boat.v;
    const k=dt/Math.max(1,Math.hypot(du,dv));
    Boat.u+=du*k; Boat.v+=dv*k;
  },
  update(dt, slam, landing = false) {
    const c=this.current();
    if (!c || !underway) return;
    this.watchBerth(c);
    this.slide(c,dt);
    const previous=c.condition;
    c.elapsed+=dt;
    if (specialtyCargo[c.kind]) wearSpecialty(c,dt,Boat,VoyageSurvival.flood);
    else if (c.kind!=='survey' && !this.sturdy(c)) {
      const heel=Math.max(0,Math.abs(Boat.roll)-.24);
      const strain=dt*(heel*.025+(Boat.ground>0 ? .018 : 0));
      // A local slap shakes less of a longer hull. Scale the whole-shell signal to a 10 m boat.
      // Re-entry moves the entire hold and remains a single impulse.
      const strike=Math.max(0,slam-.6)*(landing ? .0003 : dt*.018*Math.sqrt(10/Boat.ship.length));
      c.condition=Math.max(0,c.condition-(strain+strike)*Shipyard.impactFactor()*this.berthing);
      if (c.condition<previous) {
        c.damageCause=Boat.ground>0 ? original('reason.ground') : strike>strain ?
          (landing ? original('reason.slam') : original('reason.crest')) : original('reason.roll');
      }
      const impacts=slam>1.15 || heel>.13;
      if (impacts && !c.rattling && c.condition<previous && S.simT>=(c.nextClink || 0)) {
        c.clinkHint=landing?navOriginal.quayClinkLanding:slam>1.15?navOriginal.quayClinkSlam:navOriginal.quayClinkHeel;
        c.clinkUntil=S.simT+4; c.nextClink=S.simT+14;
        if (Activity.fishing==='off' && !Activity.naturalist && !Activity.temple) {
          Snd.glassTap(c.origin==='home',clamp(Math.max(heel,slam/3),0,1));
        }
      }
      c.rattling=impacts;
    }
    // Word comes up from the hold at the first knock, then at each further twentieth lost:
    // a timer alone would repeat itself every few seconds on a fast passage.
    c.told??=previous;
    if (c.damageCause && Math.round(c.condition*100)<Math.round(previous*100) && (c.told===1 || c.told-c.condition>=.05)) {
      c.told=c.condition;
      toast(w('conditionDrop',{cause:record(c.damageCause),percent:Math.round(c.condition*100)}));
    }
    c.x=Weather.absX(); c.z=Weather.absZ();
    this.sinceSave+=dt;
    if (this.sinceSave>=10) this.checkpoint();
  },
  // The parcel on deck that stands for the whole consignment.
  parcel:cargo=>cargo.kind===towerStores ? 'timber' : cargo.kind==='mail' || cargo.kind==='survey' ? 'mail' : cargo.origin==='home' ? 'lens' : 'float',
  // Neither letters nor building timber are the worse for a knock.
  sturdy:cargo=>cargo.kind==='mail' || cargo.kind===towerStores,
  // Which way the deck load lies, from -1 hard against the starboard rail to 1 hard against
  // the port one, weighed against what this hull is built to carry.
  get list() {
    const c=this.voyage?.shift && this.current();
    return c ? c.shift*Math.sqrt(clamp(this.manifestKg(c)/Boat.ship.capacityKg,0,1)) : 0;
  },
  // A hold that has carried many cargoes keeps the next one a little quieter.
  get berthing() { return hasTemper(Shipyard.fit(Boat.ship.id),'cargo') ? .8 : 1; },
  // A sea on the beam throws the load at the low side.
  shove(side,force) {
    const c=this.current();
    if (c && this.manifestKg(c)>=40) c.slideTo=clamp((c.shift || 0)+side*force*this.berthing,-1,1);
  },
  slide(c,dt) {
    const at=c.shift || 0, gap=(c.slideTo ?? at)-at;
    if (gap) {
      c.slideRate=Math.min(2.6,(c.slideRate || 0)+5*dt);
      c.shift=Math.abs(gap)<=c.slideRate*dt ? c.slideTo : at+Math.sign(gap)*c.slideRate*dt;
      if (c.shift!==c.slideTo) return;
      if (Snd.ready && Snd.ctx.state==='running') Snd.thud(clamp(.35+.3*c.slideRate,0,1),c.slideRate,-.5*Math.sign(gap));
      c.slideRate=0;
    } else if (at && VoyageSurvival.danger<=0 && Math.abs(Boat.roll)<.35 && (Anchorage.point || Waves.Hs<2.4)) {
      // Once the deck is steady enough to stand on, the crew work it back amidships.
      const haul=dt*(Anchorage.point ? .08 : .035);
      c.shift=c.slideTo=Math.abs(at)<=haul ? 0 : at-Math.sign(at)*haul;
    }
  },
  // One piece over the side: the manifest, the books and the commission change in the caller's transaction.
  losePiece(draft,live,lost,entryKey) {
    const saved=draft.freight.cargo;
    if (saved?.id!==live.id || saved.owner!==this.owner || (saved.lost || 0)!==lost-1) throw Error(w('jobChanged'));
    const pieces=this.pieces(saved), heavy=this.manifestKg(saved,draft), stores=saved.kind===towerStores && storesLots(saved).at(-1);
    saved.condition=Math.min(saved.condition,live.condition);
    const due=this.payment(saved,draft);
    saved.lost=lost;
    const kg=Math.round(heavy-this.manifestKg(saved,draft));
    const silver=stores ? stores.cost : due-(lost<pieces ? this.payment(saved,draft) : 0);
    Treasury.writeOff(draft,w(stores ? 'entry.lostStores' : entryKey,{cargo:stores ? original('cargo.tower-'+stores.id) : this.cargoName(saved),kg,silver},'zh'));
    ShipHistory.note(draft,draft.fleet.active,entryKey==='entry.sweptCargo' ? 'swept' : 'cargo',{cargo:this.cargoName(saved)});
    if (lost>=pieces) draft.freight.cargo=null;
  },
  // Take a piece off the live manifest at once; the ledger follows. Returns the way back if it cannot.
  dropPiece(live) {
    const lost=(live.lost || 0)+1, {shift,slideTo}=live;
    if (lost>=this.pieces(live)) this.lostCargoId=live.id;
    else live.lost=lost;
    this.weighedAccount=null;
    return {lost,undo:()=>{
      if (this.lostCargoId===live.id) this.lostCargoId=null;
      Object.assign(live,{lost:lost-1,shift,slideTo});
      this.weighedAccount=null;
    }};
  },
  // Give a piece of cargo or a basket of the catch to the sea so the boat may live.
  jettison(kind) {
    const live=kind==='cargo' && this.current(), epoch=VoyageSurvival.epoch, ship=Boat.ship.id;
    const drop=live && this.dropPiece(live), id='jettison:'+Date.now();
    // What is left stands easier once the weight on the low rail is gone.
    if (live && live.shift) live.slideTo=.45*live.shift;
    const log=VoyageLog.seaEvent(id,live ? 'cargoJettisoned' : 'catchJettisoned',live && {cargo:this.cargoName(live)});
    return Ledger.change(draft=>{
      if (draft.navigation.epoch!==epoch || draft.navigation.casualty || draft.fleet.active!==ship) throw Error(w('jobChanged'));
      if (live) this.losePiece(draft,live,drop.lost,'entry.jettisonCargo');
      else {
        const basket=FishMarket.basket(draft.fishMarket);
        if (!basket) throw Error(w('jobChanged'));
        FishMarket.take(draft.fishMarket,basket.id,basket.quantity,basket.value);
        ShipHistory.note(draft,ship,'catch');
        Treasury.writeOff(draft,w('entry.jettisonCatch',{kg:Math.round(basket.kg),silver:basket.value},'zh'));
      }
      VoyageLog.merge(draft.logbook,log);
    }).catch(error=>{drop?.undo(); toast(error.message);});
  },
  checkpoint() {
    const live=this.current();
    if (!live || this.saving || this.sinceSave<=0) return;
    this.saving=true; this.sinceSave=0;
    const {id,x,z,elapsed,condition,damageCause,shift=0}=live;
    Ledger.change(d=>{
      const c=d.freight.cargo;
      if (c?.id===id && c.owner===this.owner) {
        Object.assign(c,{x,z,elapsed,condition,shift});
        if (damageCause) c.damageCause=damageCause;
      }
    }).catch(err=>toast(w('progressSave',{reason:err.message}))).finally(()=>{this.saving=false;});
  },
  resume(id) {
    return Ledger.change(d=>{
      Shipyard.requireVoyage(d);
      const c=d.freight.cargo;
      if (c?.id!==id || chartLeg(Weather.absX(),Weather.absZ(),c.x,c.z).range>40) throw Error(lamps('errorNearCargo'));
      c.owner=this.owner;
    }).then(()=>{this.voyage=null; this.markDestination();});
  },
  lampSignal() {
    const t=S.simT-this.litAt;
    if (t<0 || t>=4) return 0;
    const phase=t%2;
    return 1.6*smooth(0,.16,phase)*(1-smooth(.85,1.16,phase));
  },
  deliver(id,fromDeck=false) {
    return Ledger.change(d=>{
      Shipyard.requireVoyage(d);
      const saved=d.freight.cargo, live=this.current();
      if (saved?.id!==id || saved.owner!==this.owner || live?.id!==id ||
          harbourAt()?.id!==saved.destination) throw Error(lamps('errorDeliveryPort'));
      const route=this.routes[saved.kind];
      if (route && (!this.hasStation(saved) || Boat.ship.grade<route.grade)) throw Error(w('useRightBoat'));
      const goods=specialtyCargo[saved.kind];
      const trade=saved.kind==='trade' && this.proceeds(saved.terms,live.condition,this.aboardShare(live));
      const lit=saved.kind==='glass' && saved.destination==='cape' && live.condition>=.60;
      const firstLight=lit && !d.freight.lensInstalled;
      const receipt=Treasury.settle(d,trade?trade.gross:this.payment(live,d),
        goods?w('specCost',{cargo:goods.name},'zh'):trade?original('entry.sellGlass'):firstLight?original('entry.lampBonus'):original('entry.freight'),
        {delivered:live.condition>=.6 && !live.lost});
      d.freight.completed++;
      d.freight.lensInstalled ||= lit;
      if (route) d.freight.voyages[saved.kind]={...saved.station,pay:receipt.gross,port:saved.destination};
      d.freight.cargo=null;
      // The receiving berth is confirmed in the same transaction as the freight payment.
      VoyageSurvival.recordBerth(d,saved.destination);
      const amount=trade?w(trade.profit>=0?'tradeProfit':'tradeLoss',{sale:trade.sale,claim:trade.claim,delta:Math.abs(trade.profit)}):
        w(firstLight?'lampPay':'freightPay',{gross:receipt.gross,bonus:this.firstLightBonus});
      const damage=goods && goods.pay-receipt.gross;
      const lossNote=this.missingNote(live)+(!goods && live.damageCause && live.condition<1 ?
        ' · '+w('freightLoss',{percent:Math.round(live.condition*100),cause:record(live.damageCause)}) : '');
      const payment=damage>0 ? w('damagePaid',{quoted:goods.pay,cause:live.damageCause?record(live.damageCause):w('waveDamage'),damage,amount})+this.missingNote(live) : amount+lossNote;
      let words;
      if (goods) words=w('goodsDelivered',{cargo:record(goods.name)});
      else if (firstLight) words=w('paidLamps');
      else if (saved.kind==='survey') words=w('paidSurvey');
      else if (saved.kind==='offshore') words=w('paidSupplies');
      else if (saved.kind==='mail') words=live.elapsed<=this.mailMinutes*60?w('paidMail'):w('lateMail');
      else if (trade) words=live.condition<.6?w('brokenGlass'):w('soundGlass');
      else if (saved.destination==='cape') words=lit?w('spareLamps'):w('brokenLamps');
      else words=live.condition<.6?w('brokenFloats'):w('soundFloats');
      return {firstLight,words,berth:saved.destination,
        amount:payment+(receipt.withheld?w('shipLoan',{withheld:receipt.withheld,net:receipt.net}):'')};
    }).then(result=>{
      globalThis.recordLonelySailProgress?.('contract');
      VoyageSurvival.berth=result.berth;
      if (result.firstLight) this.litAt=S.simT;
      if (fromDeck) {
        const el=byId('quay-reply');
        el.firstElementChild.textContent=result.words; el.lastElementChild.textContent=result.amount;
        this.reply={until:S.t+7}; Chart.updateRoute();
      }
      return result.words+' '+result.amount;
    });
  },
  cancel(id) {
    return Ledger.change(d=>{
      if (d.freight.cargo?.id!==id) throw Error(lamps('errorChanged'));
      if (d.freight.cargo.owner!==this.owner) throw Error(lamps('errorResumeFirst'));
      d.freight.cargo=null;
    }).then(()=>{
      if (Chart.target===rlyehSurveyMark) Chart.select(null);
    });
  }
};

// A commission can supply offers to the existing desk without creating a station.
const SpecialtyFreight={
  section:'freight',
  freightOffers(port) {
    return Object.keys(specialtyCargo).filter(kind=>specialtyCargo[kind].origin===port?.id);
  }
};

const waveDifficultyLevels=[
  null,
  {roman:'Ⅰ',tone:'safe'},
  {roman:'Ⅱ',tone:'fair'},
  {roman:'Ⅲ',tone:'wind'},
  {roman:'Ⅳ',tone:'danger'},
  {roman:'Ⅴ',tone:'abyss'}
];
function renderWaveDifficulty(spec,copy) {
  const level=clamp(spec?.level || 1,1,5), meta=waveDifficultyLevels[level];
  const bar=document.createElement('div');
  bar.className='wave-rating'; bar.dataset.level=String(level); bar.dataset.tone=meta.tone;
  if (copy) bar.lang=copy.lang;
  const badge=document.createElement('span'); badge.className='wave-badge';
  const pips=document.createElement('span'); pips.className='wave-pips'; pips.setAttribute('aria-hidden','true');
  for (let i=1;i<=5;i++) {
    const pip=document.createElement('i'); if (i<=level) pip.className='wave-on'; pips.append(pip);
  }
  badge.append(pips,document.createTextNode(copy?.badge(meta.roman) ?? w('wave.'+level,{roman:meta.roman})));
  bar.append(badge);
  for (const tag of copy?.tags ?? spec?.tags ?? []) {
    const chip=document.createElement('span'); chip.className='wave-tag'; chip.textContent=record(tag); bar.append(chip);
  }
  return bar;
}

function renderFleetInsurance(root, account, port, insurance) {
  const word=insurance.word;
  const heading=root.querySelector('#treasury-ins-title'), intro=root.querySelector('.treasury-ins-note');
  const discount=root.querySelector('.treasury-ncd');
  const lang=document.documentElement.dataset.gameLanguage==='zh'?'zh-Hans':'en';
  heading.lang=intro.lang=discount.lang=lang;
  heading.textContent=word('insuranceBankTitle');
  intro.textContent=word('insuranceBankInfo',{term:Shipyard.insuranceTerm});
  discount.textContent=Shipyard.ncdText(account,word);
  const salvageBox=root.querySelector('.treasury-salvage');
  if (salvageBox) {
    const count=Shipyard.renderSalvageEntries(salvageBox,account,port,'treasury',insurance.salvage);
    salvageBox.hidden=!count;
  }
  const list=root.querySelector('.treasury-policies');
  list.lang=lang;
  const owned=FLEET.filter(ship=>ship.price>0 && account.fleet.owned[ship.id]).sort((a,b)=>a.price-b.price);
  if (!owned.length) {
    const empty=document.createElement('p'); empty.className='treasury-empty';
    empty.textContent=word('insuranceBankEmpty');
    list.append(empty);
    return;
  }
  for (const ship of owned) {
    const quote=Shipyard.insuranceQuote(ship,account), policy=Shipyard.policyOf(ship.id,account.shipyard);
    const name=portVesselName(ship,account.shipyard[ship.id]?.name), aboard=account.fleet.active===ship.id;
    const row=document.createElement('div'); row.className='treasury-option treasury-policy-row';
    const copy=document.createElement('div'); copy.className='treasury-policy-copy';
    const head=document.createElement('strong');
    head.textContent=aboard?word('insuranceBankAboard',{name}):name;
    head.append(' ',Shipyard.policyPips(policy,word));
    const note=document.createElement('small');
    note.id='policy-note-'+ship.id;
    note.textContent=word(quote.dyes?'insuranceBankBreakdownDyes':'insuranceBankBreakdown',{...quote,fee:quote.salvageFee});
    copy.append(head,note);
    const canBuy=!policy || policy.remaining<=1;
    const btn=document.createElement('button');
    btn.type='button'; btn.dataset.officeKey='insure-'+ship.id;
    btn.setAttribute('aria-describedby',note.id);
    btn.textContent=!canBuy ? word('insuranceBankLeft',{left:policy.remaining}) : word(policy?'insuranceBankRenew':'insuranceBankBuy',quote);
    btn.setAttribute('aria-label',name+' · '+btn.textContent);
    btn.disabled=!port || !canBuy || account.coins<quote.premium;
    btn.onclick=()=>PortOffice.run(()=>insurance.buy(()=>Shipyard.insure(port.id,ship.id,quote.premium),quote));
    row.append(copy,btn);
    list.append(row);
  }
}

const bank=(key,values)=>w('bank.'+key,values);

function renderPartnership(details,account,port,wasOpen) {
  const holding=Treasury.position(account);
  details.open=wasOpen ?? !!holding?.mature;
  const summary=details.querySelector('summary span');
  summary.textContent=holding
    ? bank(holding.mature?'shareMature':'shareOpen',holding)
    : bank('shares',{count:Treasury.shares.length});
  if (holding?.mature) details.querySelector('.treasury-share-intro').textContent=bank('shareSettled');
  const container=details.querySelector('.treasury-offers');
  for (const share of holding?[holding]:Treasury.shares) {
    const card=document.createElement('article'), header=document.createElement('header'), title=document.createElement('h4');
    card.className='treasury-offer'; title.textContent=bank('share'+share.id);
    const duration=document.createElement('span');
    duration.textContent=bank(holding?(share.mature?'shareReady':'shareProgress'):'shareLength',share);
    header.append(title,duration);
    const terms=document.createElement('p'), foot=document.createElement('footer'), note=document.createElement('small'), button=document.createElement('button');
    terms.id='share-terms-'+share.id; button.type='button'; button.setAttribute('aria-describedby',terms.id);
    terms.textContent=bank('shareTerms',share);
    if (holding) {
      const loss=share.capital-share.early;
      note.textContent=bank(share.mature?'sharePaid':'shareLoss',{...share,loss});
      button.textContent=bank(share.mature?'shareCollectAction':'shareWithdrawAction',share);
      button.dataset.officeKey=share.mature?'share-collect':'share-exit';
      button.disabled=!port;
      if (!share.mature) button.className='office-cancel';
      button.onclick=async()=>{
        if (!share.mature && !await confirmAction(bank('shareExitTitle'),bank('shareExitConfirm',{...share,loss}),bank('shareExitButton'))) return;
        PortOffice.run(()=>Treasury.redeem(port.id,share.ticket,share.payout,share.dividend));
      };
    } else {
      const shortfall=Math.max(0,share.capital-account.coins);
      note.textContent=bank('shareEarly',share)+(shortfall?' '+bank('short',{shortfall}):'');
      button.textContent=bank('shareBuy',share); button.dataset.officeKey='share-buy-'+share.id;
      button.disabled=!port || shortfall>0;
      button.onclick=()=>PortOffice.run(()=>Treasury.subscribe(port.id,share.id));
    }
    foot.append(note,button); card.append(header,terms,foot); container.append(card);
  }
}

function renderTreasury(root,shareOpen,insurance) {
  const account=Ledger.state, {finance,coins}=account, {debt,turn}=finance;
  const port=harbourAt(), terms=Treasury.terms(account);
  root.append(byId('treasury-page').content.cloneNode(true));
  const field=selector=>root.querySelector(selector);
  for (const node of root.querySelectorAll('[data-bank-word]')) node.textContent=bank(node.dataset.bankWord);
  const number=value=>value.toLocaleString(t('port-office','tag')==='en'?'en-US':'zh-CN');
  field('[data-figure=cash]').textContent=number(coins);
  field('[data-figure=debt]').textContent=number(debt);
  field('[data-figure=debt]').toggleAttribute('data-owing',debt>0);
  field('[data-figure=net]').textContent=number(coins-debt);

  field('.treasury-rank').textContent=bank('rank'+terms.turn);
  field('.treasury-standing').textContent=bank(terms.nextTier?'standingNext':'standingTop',{
    limit:number(terms.limit),turn:number(turn),left:terms.nextTier && number(terms.nextTier.turn-turn),threshold:terms.nextTier && number(terms.nextTier.turn)
  });
  if (terms.nextTier) {
    const preview=field('.treasury-next'); preview.hidden=false;
    preview.textContent=bank('nextCredit',{limit:number(terms.nextTier.limit),rate:terms.nextTier.rate});
  }
  if (debt && finance.loan) {
    const {principal,fee,total,kind}=finance.loan, original=field('.treasury-original');
    original.hidden=false; original.textContent=bank(kind==='salvage'?'loanSalvage':'loanOriginal',{principal:number(principal),fee:number(fee),repaid:number(total-debt)});
  }
  field('.treasury-offshore').hidden=!!port;
  const paymentRule=bank('paymentRule');
  field('.treasury-terms').textContent=debt ? paymentRule+' '+bank('loanEarly') : bank('loanFee',terms)+' '+paymentRule;

  const option=(label,key,description,allowed,callback)=>{
    const row=document.createElement('div'), note=document.createElement('small'), button=document.createElement('button');
    row.className='treasury-option'; note.id='terms-'+key; note.textContent=description;
    button.type='button'; button.dataset.officeKey=key; button.textContent=label;
    button.disabled=!port || !allowed; button.setAttribute('aria-describedby',note.id);
    button.onclick=()=>PortOffice.run(callback);
    row.append(note,button); field('.treasury-options').append(row);
  };
  if (debt) {
    for (const amount of new Set([Math.min(20,debt),debt])) {
      const left=debt-amount, available=amount<=coins;
      option(bank(left?'repay':'repayAll',{amount:number(amount)}),'repay-'+amount,
        available ? bank(left?'leftAfter':'clearAfter',{left:number(left)}) : bank('short',{shortfall:number(amount-coins)}),
        available,()=>Treasury.repay(port.id,amount,finance.loanId,debt));
    }
  } else {
    for (const amount of new Set([40,terms.limit])) {
      const quote=Treasury.quote(account,amount);
      option(bank('newLoan',{principal:number(quote.principal)}),'borrow-'+amount,
        bank('loanCost',{fee:number(quote.fee),total:number(quote.total)}),true,()=>Treasury.borrow(port.id,quote.principal));
    }
  }

  renderFleetInsurance(field('.treasury-insurance'),account,port,insurance);
  renderPartnership(field('.treasury-share'),account,port,shareOpen);
  field('.treasury-totals').textContent=bank('totals',{income:number(finance.income),expense:number(finance.expense)});
  const table=field('.treasury-log table'), body=table.tBodies[0];
  table.hidden=!finance.entries.length;
  field('.treasury-empty').hidden=!!finance.entries.length;
  for (const entry of finance.entries) {
    const row=body.insertRow(), incoming=entry.amount>0;
    row.insertCell().textContent=number(entry.turn);
    row.insertCell().textContent=contractEntry(entry.label);
    const amount=row.insertCell(); amount.textContent=(incoming?'+':'')+number(entry.amount);
    amount.dataset.direction=incoming?'in':'out';
    row.insertCell().textContent=number(entry.balance);
  }
}

export { Freight, SpecialtyFreight, renderTreasury, renderWaveDifficulty };
