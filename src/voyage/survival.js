import { crestNotice } from '../world/crest-lookout.js';
import { splitPolarCargo } from '../world/polar-passages.js';
import { harbourAt } from '../harbour/port.js';
import { advanceHarbourTrip, harbourTrip } from '../harbour/voyage-trips.js';
import { ChartSurvey, DeepShadow, FogShip, FreeSeaEncounters, Provisions, UI } from './aboard.js';
import { Activity } from './activity.js';
import { CompassTape } from '../ui/compass-tape.js';
import { finishDeparturePreview } from '../startup/departure-preview.js';
import { HARBOURS } from '../world/geography.js';
import { isBerth, isTowerBerth } from '../world/northern-lighthouse-sites.js';
import { berthAt, refugeAt } from './berths.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, closeDeckTools, setReadout, setReadoutAttribute, toast } from '../ui/dom.js';
import { t } from '../i18n/language.js';
import { portVesselName, wreckCauseText } from '../i18n/boatyard-card.js';
import originalRescue from '../i18n/swim-rescue.zh.js';
import { originalContractWord } from '../i18n/harbour-contracts.js';
import { startupText } from '../startup/player-text.js';
import { fromRlyeh, isVoyagePreview, voyage } from './catalog.js';
import { runtimeHalted } from '../startup/runtime-status.js';
import { bootRoot, isDepartureQueued } from '../startup/cover-state.js';
import { M4, angWrap, clamp, lerp, smooth, radiansPerDegree } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Tide } from '../world/tide.js';
import { FLEET } from '../vessels/fleet.js';
import { ShipHistory } from '../vessels/ship-history.js';
import { Shipyard } from '../vessels/shipyard.js';
import { SeaRisk, Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { Spray, splash } from '../vessels/sailing.js';
import { hullData } from '../vessels/hull-data.js';
import { vessel } from '../render/scene-resources.js';
import { RigStrain } from '../vessels/rig-strain.js';
import { Fish } from '../wildlife/flying-fish.js';
import { Schools } from '../wildlife/schools.js';
import { Birds } from '../wildlife/seabirds.js';
import { Whales } from '../wildlife/whales.js';
import { Snd } from '../audio/soundscape.js';
import { manualPace } from './routes.js';
import { DeckWalk } from './deck-walk.js';
import { Cam } from './camera.js';
import { Cabin } from './cabin.js';
import { HomeBay } from './home-bay.js';
import { bearingText } from '../navigation/chart.js';
import {
  parseJSON, readLocalJSON, readSession, removeLocal, removeSession, voyageProgressPrefix, voyageSlot, writeLocal, writeSession
} from '../storage/keys.js';
import { hardcoreDeathKey, markHardcoreDeath } from '../storage/slots.js';
import { TempleView } from './temple-view.js';
import { HelmAssist, PassagePilot, SailTrial } from '../navigation/pilotage.js';
import { Keys, resetInput } from '../input/helm.js';
import { Naturalist } from '../journal/naturalist.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { savedJournalLabel, savedWaterName, temperLabels, voyageWaterText } from '../journal/text.js';
import { Fishing } from '../fishing/angling.js';
import { toggleFishing } from '../fishing/station-and-sound.js';
import { FishingHUD } from '../fishing/catch-journal.js';
import { S, resumeVoyage, setUnderway, underway } from './state.js';
import { Ledger } from '../storage/ledger.js';
import { workPace } from '../camping/rested.js';
import { provisionsRecord } from '../storage/provisions-record.js';
import { Freight } from '../harbour/freight.js';
import { FishMarket } from '../harbour/fish-market.js';
import { damageSpecialty, specialtyCargo } from '../harbour/specialty-cargo.js';
import { PortOffice } from '../harbour/port-office.js';
import { hearOfTheTower } from '../harbour/tower-talk.js';
import {
  clearGraphicsVoyage, readGraphicsVoyage, returnToVoyage, voyageCheckpoint, voyagePosition
} from './position.js';
import { Anchorage } from './anchorage.js';
import { CampShore } from '../camping/shore.js';

// Only a locally requested, committed repositioning may stow a live rig here.
const fishingRelocations=new WeakSet();

const rescueText=(key,values)=>t('swim-rescue',key,values);
const wreckTitles=new Map(['wreckDrowned','wreckCaptainLost'].flatMap(key=>[[key,key],[originalRescue[key],key]]));
function wreckTitle(value) {
  const key=wreckTitles.get(value);
  return key ? rescueText(key) : value;
}

// The one page of a hardcore voyage that outlives it. It is rendered from
// the same record even if the player changes language before leaving.
function epitaph(casualty) {
  const waters=new Set([...Ledger.state?.logbook.voyages.flatMap(voyage=>voyage.events) ?? [],...casualty.journal.events]
    .map(event=>event.water).filter(water=>water && water!==savedWaterName));
  return {days:Math.floor(casualty.weatherTime/1440)+1,waters:[...waters]};
}
function epitaphText(value) {
  if (typeof value==='string') return value;
  const waters=value.waters.length ? rescueText('wreckWaters',{waters:new Intl.ListFormat(t('journal','locale')).format(value.waters.map(voyageWaterText))})
    : rescueText('wreckStayedAtSea');
  return rescueText('wreckEpitaph',{days:value.days,waters});
}
function leaveHardcore() {
  const url=new URL(location.href);
  for (const name of ['voyage','scene','encounter']) url.searchParams.delete(name);
  location.replace(url.href);
}

// Metres. Inside this the bottom shows and the shore is within a few boat lengths.
const shoalWater=12;

// Irreversible loss is first recorded as a small receipt. If the page closes
// before IndexedDB commits, the next tab can finish the same transaction.
const VoyageSurvival = {
  get phase() { return Activity.survival; },
  set phase(value) {
    Activity.survival=value;
    // Harbour contracts stop ticking as soon as the skipper leaves the deck.
    if (value!=='aboard' && Provisions?.repair) Provisions.cancelRepair();
  },
  flood:0, danger:0, stormWatch:0, tiltTime:0, sinkTime:0, nextSave:6, epoch:0,
  berth:'home', lookout:null, seen:new Set(), warned:new Map(), swimKeys:new Map(),
  moored:false, wreckKey:voyageProgressPrefix()+'wreck', departureKey:'lone-sail.departing-position', ship:null, pending:null, practiceLoss:0, ripped:null,
  adrift:[], heave:null, heaved:false, crests:[], logged:null,
  init() {
    byId('voyage-climb').onclick=()=>this.climb();
    byId('wreck-return').onclick=()=>this.returnToPort();
    byId('wreck-report').addEventListener('cancel',event=>event.preventDefault());
    for (const button of byId('swim-controls').querySelectorAll('[data-swim]')) {
      button.onpointerdown=event=>{
        if (event.button!==0) return;
        event.preventDefault(); button.setPointerCapture(event.pointerId);
        this.swimKeys.set(event.pointerId,button.dataset.swim);
      };
      button.onpointerup=button.onpointercancel=button.onlostpointercapture=event=>this.swimKeys.delete(event.pointerId);
      button.onclick=event=>{if (!event.detail) this.swim(button.dataset.swim,.3);};
    }
    if (isVoyagePreview()) { this.loaded=true; return Promise.resolve(); }
    const placed=Ledger.ready.then(async()=>{
      if (this.wreckReceipt()) await this.settle();
      this.restore();
      addEventListener('ledgerchange',()=>{
        if (Ledger.state.navigation.epoch!==this.epoch) this.restore();
      });
    }).catch(error=>toast(error.message));
    addEventListener('storage',event=>{
      if (event.key===this.wreckKey && event.newValue) this.settle().catch(error=>toast(error.message));
      // Another tab lost this life; this one must not sail on.
      if (voyageSlot==='hardcore' && event.key===hardcoreDeathKey && event.newValue && this.phase!=='wrecked') leaveHardcore();
    });
    document.addEventListener('visibilitychange',()=>{
      if (document.hidden) this.checkpoint(true);
    });
    addEventListener('pagehide',()=>{
      // The browser can discard the final IndexedDB callbacks during navigation.
      // Keep this tab's last position until its next document can check ownership.
      if (this.loaded && underway && !runtimeHalted && !Ledger.restarting && this.phase==='aboard' && !Anchorage.point) {
        writeSession(this.departureKey,JSON.stringify({url:location.href,
          archive:Ledger.state.archiveId ?? null,savedAt:Date.now(),boat:voyageCheckpoint()}));
      }
      this.checkpoint(true);
    });
    return placed;
  },
  get bailing() {
    return this.flood>0 && this.phase==='aboard' && Activity.fishing==='off' && !!Keys.KeyO;
  },
  get forcedPace() { return this.phase!=='aboard' || this.danger>0 || this.bailing || !!this.heave; },
  get canAct() { return this.phase==='aboard' && !this.wreckReceipt(); },
  departingPosition(nav) {
    const raw=readSession(this.departureKey);
    if (!raw) return null;
    removeSession(this.departureKey);
    const saved=parseJSON(raw);
    if (saved?.url!==location.href || saved.archive!==(Ledger.state.archiveId ?? null) ||
        !Number.isSafeInteger(saved.savedAt) || nav.casualty || nav.position?.swimmer ||
        saved.savedAt<=(nav.position?.savedAt ?? 0) || !saved.boat) return null;
    const boat=readGraphicsVoyage(saved.boat);
    if (boat?.epoch===nav.epoch && boat.ship===Ledger.state.fleet.active && !splitPolarCargo(boat,Ledger.state.freight.cargo)) {
      return {...boat,savedAt:saved.savedAt,weatherTime:boat.airTime,swimmer:null};
    }
    return null;
  },
  restore() {
    const nav=Ledger.state.navigation;
    const leaving=!this.loaded && this.departingPosition(nav);
    const changed=this.loaded && this.epoch!==nav.epoch;
    const enteringRoute=!this.loaded && (voyage || fromRlyeh) && !nav.position?.swimmer;
    const graphicsValid=!this.loaded && resumeVoyage && resumeVoyage.epoch===nav.epoch &&
      resumeVoyage.ship===Ledger.state.fleet.active && !nav.position?.swimmer;
    if (!this.loaded && resumeVoyage && !graphicsValid) clearGraphicsVoyage();
    if (graphicsValid && !enteringRoute && !nav.casualty) FreeSeaEncounters.restore(resumeVoyage.freeSea);
    this.loadedBefore=this.loaded;
    this.loaded=true; this.epoch=nav.epoch; this.berth=nav.berth;
    if (!nav.position && !graphicsValid) S.wt=nav.weatherTime;
    if (nav.casualty) {
      if (changed) this.clearDeck(true);
      this.pending=nav.casualty;
      this.phase='wrecked';
      this.swimKeys.clear();
      if (!underway || !this.sinkTime) this.placeAtPort(nav.berth);
      if (!this.sinkTime || this.sinkTime>=3) this.report();
    } else if (enteringRoute && !resumeVoyage) {
      this.ship=Boat.ship.id; this.flood=nav.position?.flood ?? 0;
    } else if ((leaving || nav.position) && !graphicsValid) {
      // A fresh visit opens on the start page. A reload (the player's, a restored backup or
      // graphics recovery) goes straight back to sea.
      const wasMoored=this.moored;
      this.moored=!this.loadedBefore && !leaving && !underway && !isDepartureQueued() &&
        performance.getEntriesByType('navigation')[0]?.type!=='reload' &&
        !bootRoot.hasAttribute('data-direct-voyage') && !nav.position.swimmer;
      // The cover only previews a position. Resume its encounter schedule at departure,
      // so the schedule and ship use the same accepted checkpoint even across tabs.
      this.applyPosition(leaving || nav.position,this.moored,{resumeEncounters:!this.moored && (!this.loadedBefore || wasMoored)});
      if (leaving) this.checkpoint(true,false,leaving);
    } else if (changed || (!graphicsValid && resumeVoyage) || (!underway && nav.berth!=='home')) {
      const wasWrecked=this.phase==='wrecked';
      this.resetAtPort(nav.berth);
      if (wasWrecked) byId('launch').focus();
    }
    this.nextSave=S.simT+6;
  },
  // The saved voyage may have moved or changed ship since the start page showed it.
  castOffSaved() {
    if (!this.moored) return false;
    this.moored=false;
    const position=Ledger.state.navigation.position;
    if (!position || position.ship!==Ledger.state.fleet.active) return false;
    this.applyPosition(position,false,{resumeEncounters:true});
    return true;
  },
  // The one way to put a voyage somewhere else, or on another hull: record it in the
  // ledger and let restore() place the boat, so a reload and other tabs agree.
  async relocate({ship=Boat.ship.id,x=Weather.absX(),z=Weather.absZ(),heading=Boat.heading}) {
    if (!this.canAct) throw Error(rescueText('returnAboardFirst'));
    this.clearDeck(true,{keepFishing:true});
    const position={...this.position(),ship,x,z,heading,v:0,swimmer:null,circuit:null};
    await Ledger.change(draft=>{
      draft.fleet.owned[ship]=true; draft.fleet.active=ship;
      delete draft.fleet.salvage[ship];
      draft.navigation.epoch++;
      draft.navigation.position=position;
    },()=>fishingRelocations.add(position));
  },
  applyPosition(position,moored=false,{resumeEncounters=false}={}) {
    const ship=FLEET.find(hull=>hull.id===Ledger.state.fleet.active);
    if (!ship || ship.id!==position.ship) return;
    returnToVoyage(position,moored);
    if (resumeEncounters) FreeSeaEncounters.restore(position.freeSea);
    this.resumedLog=position.logbook;
    S.dist=position.distance ?? S.dist;
    S.wt=position.weatherTime;
    Boat.y=Tide.level;
    S.simT=position.waveTime;
    Weather.lastSolarX=position.x;
    Weather.timer=0;
    this.ship=ship.id;
    this.flood=position.flood;
    this.phase=position.swimmer?'overboard':'aboard';
    this.swimmer=position.swimmer && {...position.swimmer};
    if (!moored && !this.swimmer && position.anchorage) {
      Anchorage.point=Anchorage.recover(position.anchorage,position,ship);
      Anchorage.sync();
    }
    this.rescueId=this.swimmer?.id;
    if (this.swimmer) {
      this.reason='salvageStormOverboard';
      this.swimmer.x+=Boat.x;
      this.swimmer.z+=Boat.z;
    }
    this.refresh();
    // Ledger completion alone is not enough: the accepted position must apply.
    if (fishingRelocations.delete(position) && Fishing.phase!=='off') {
      Fishing.exit();
      FishingHUD.update(0);
    }
  },
  position() {
    return {...voyagePosition(),distance:S.dist,logbook:VoyageLog.id && {id:VoyageLog.id,started:VoyageLog.started},
      savedAt:Date.now(),weatherTime:S.wt, waveTime:S.simT, flood:this.flood,
      swimmer:this.swimmer && {...this.swimmer,x:this.swimmer.x-Boat.x,z:this.swimmer.z-Boat.z},...FreeSeaEncounters.checkpoint(),fogShip:FogShip.checkpoint(),deepShadow:DeepShadow.checkpoint()};
  },
  recordBerth(draft,berth) {
    Object.assign(draft.navigation,{berth,position:this.position(),weatherTime:S.wt});
  },
  checkpoint(force=false,rescued=false,departing=null) {
    if (isVoyagePreview() || !this.loaded || !Ledger.loaded || Ledger.restarting || this.phase==='wrecked' || this.pending || !underway) return;
    const trip=harbourTrip(Ledger.state), tracking=this.phase==='aboard' && !departing;
    const arrived=tracking && this.settledHarbour();
    const tripChanged=tracking && !this.tripSaving && advanceHarbourTrip(trip,Weather.absX(),Weather.absZ(),arrived)!==trip;
    if (!force && !tripChanged && S.simT<this.nextSave) return;
    this.nextSave=S.simT+Math.max(6,PassagePilot.effectiveRate*.7);
    const epoch=this.epoch, position=departing || this.position(), berth=arrived || tracking && this.refuge() || this.berth, rescueId=this.rescueId;
    if (tracking && Anchorage.point) {
      // Don't overwrite a safe checkpoint during a brief surge outside the rode.
      if (!Anchorage.contains(Anchorage.point,position.x,position.z)) return;
      position.anchorage=Anchorage.checkpoint();
    }
    if (tripChanged) this.tripSaving=true;
    const leg=tracking && this.leg(position);
    const live=Freight.current(), cargo=live && {id:live.id,x:live.x,z:live.z,elapsed:live.elapsed,condition:live.condition,shift:live.shift || 0};
    return Ledger.change(draft=>{
      const nav=draft.navigation;
      let landfall=null;
      if (nav.epoch!==epoch || nav.casualty || (departing && nav.position?.savedAt>=departing.savedAt) ||
          draft.fleet.active!==position.ship ||
          (nav.position?.swimmer && nav.position.swimmer.id!==rescueId)) return;
      // A tab still counting down the same fall cannot wreck the recovered ship.
      if (rescued && nav.position?.swimmer) nav.epoch++;
      const savedTrip=harbourTrip(draft);
      if (tripChanged && savedTrip.count===trip.count && savedTrip.away===trip.away && savedTrip.origin===trip.origin)
        nav.tradeTrip=advanceHarbourTrip(savedTrip,position.x,position.z,arrived);
      const returns=harbourTrip(draft).count;
      if (returns>savedTrip.count) landfall={returns,heard:ChartSurvey.hear(draft,HARBOURS.find(port=>port.id===arrived)),relit:hearOfTheTower(draft.story,arrived)};
      Object.assign(nav,{position,berth,weatherTime:position.weatherTime});
      const onboard=draft.freight.cargo;
      if (cargo && onboard?.id===cargo.id && onboard.owner===Freight.owner) Object.assign(onboard,cargo);
      const temper=leg && ShipHistory.sail(draft,position.ship,leg);
      if (temper) VoyageLog.merge(draft.logbook,VoyageLog.seaEvent('sea:'+temperLabels[temper],temperLabels[temper]));
      return landfall;
    }).then(landfall=>{if (landfall) PortOffice.landfall(landfall);}).catch(error=>toast(error.message)).finally(()=>{if (tripChanged) this.tripSaving=false;});
  },
  // What the hull went through since the last entry, for her own history.
  leg({ship,distance}) {
    const from=this.logged, crests=this.crests;
    this.logged={ship,distance}; this.crests=[];
    if (from?.ship!==ship || distance<from.distance) return null;
    return {metres:distance-from.distance,shoal:Islands.heightAt(Boat.x,Boat.z)>-shoalWater,height:Waves.Hs,crests};
  },
  // A helm order names the turn of the bow. Keep the same hand on the
  // tiller through sternway and the final countersteer, until the crest passes.
  waveHelm(steer) {
    const a=this.lookout;
    if (!a) return null;
    let error=angWrap(a.bearing-Boat.heading);
    // Letting go with the bow near the crest completes the order. The next press
    // is an ordinary turn until the bow falls off and a fresh order names the way back.
    if (!steer && Math.abs(error)<.35) a.met=true;
    if (a.met || !a.turn || a.seconds<=0 || Math.sign(steer)!==a.turn) return null;
    if (Math.abs(error)>Math.PI*.9 && error*a.turn<0) error+=a.turn*Math.PI*2;
    const limit=Math.abs(steer);
    return clamp(3.3*(error-.9*Boat.yawRate),-limit,limit);
  },
  observe(crest,dt) {
    if (!underway || !this.loaded || this.phase==='wrecked' || CampShore.active || HomeBay.held) return;
    if (this.ship!==Boat.ship.id) {
      this.ship=Boat.ship.id;
      this.flood=this.tiltTime=this.practiceLoss=0; this.ripped=null;
    }
    const takingHelm=this.danger>0;
    this.danger=Math.max(0,this.danger-dt);
    // The second train builds in the lull of the same front. Allow the
    // pilot back on watch, but spend the gap at sailing speed.
    if (Waves.swellStart==null) this.stormWatch=Math.max(0,this.stormWatch-dt);
    this.workRig(dt); this.workHeave(dt); this.driftGoods(dt);
    if (crest && !this.seen.has(crest.id)) {
      const prior=this.warned.get(crest.id);
      const fromFast=prior?.fromFast ?? (!!this.lookout?.fromFast || (!this.danger && (PassagePilot.target ? PassagePilot.effectiveRate>1 : manualPace.fast)));
      // The watch holds the pilot at 1x, so ask how fast it was going first.
      this.stormWatch=15;
      // A cross sea can hit us during the turn. Apply its load without
      // replacing a visible order for the larger wave still approaching.
      const error=angWrap(crest.bearing-Boat.heading-.9*Boat.yawRate);
      const sameTrain=this.lookout?.bearing===crest.bearing;
      const wasMet=sameTrain && this.lookout.met, met=wasMet && Math.abs(error)<.35;
      const turn=met ? 0 : wasMet ? Math.sign(error) :
        prior?.turn || (sameTrain && this.lookout.turn) || (Math.abs(error)<.14 ? 0 : Math.sign(error));
      if (!crest.impact || !this.lookout || this.lookout.id===crest.id) this.lookout={...crest,fromFast,turn,met};
      if (!this.danger) {
        const pilot=PassagePilot.target;
        PassagePilot.stop(rescueText('waveHelmReturned'));
        PassagePilot.departureHeading=null;
        if (pilot && byId('chart').open) byId('chart').close();
      }
      this.danger=Math.max(this.danger,crest.seconds+4);
      // A boundary crossing can first expose a crest already inside the
      // turn window. Treat that contact like an unannounced one. Keep the
      // original judgement even if the player later turns away from it.
      const notice=prior ?? {seconds:0,fromFast,started:S.simT,late:crest.seconds<crest.required};
      if (crest.impact) {
        this.seen.add(crest.id); this.warned.delete(crest.id);
        if (this.seen.size>32) this.seen.delete(this.seen.values().next().value);
        // Intervening cross seas use the same watch. Count the time a
        // continuous order was visible even on the intervening impact.
        this.strike(crest,notice.late ? 0 : Math.max(notice.seconds,S.simT-notice.started));
      } else {
        notice.turn=turn;
        notice.seconds+=dt;
        this.warned.set(crest.id,notice);
        if (this.warned.size>8) this.warned.delete(this.warned.keys().next().value);
      }
    } else if (this.lookout) {
      this.lookout.seconds=Math.max(0,this.lookout.seconds-dt);
      if (!this.danger) this.lookout=null;
    }
    // A first input between two HUD updates must see the current watch.
    if (takingHelm!==(this.danger>0)) PassagePilot.sync();
    const condition=this.condition();
    const listing=Math.abs(Boat.roll);
    const floodLine=Shipyard.floodThreshold(Boat.ship.id);
    if (condition<floodLine && !this.leakSealed) this.flood=Math.min(1,this.flood+dt*(floodLine-condition)*.0013);
    else if (listing<.25) this.flood=Math.max(0,this.flood-dt*.005);
    // A bucket clears water but leaves the breach open. The kit still
    // seals it permanently. Work by hand, without the pilot or fast time.
    if (this.bailing) this.flood=Math.max(0,this.flood-dt*.065*workPace());
    const dangerousSea=SeaRisk.current?.level>=3 && Waves.Hs>=2.3;
    const canCapsize=dangerousSea || this.flood>=.45;
    this.tiltTime=canCapsize && listing>1.25?this.tiltTime+dt:Math.max(0,this.tiltTime-2*dt);
    if (this.tiltTime>.65 || this.flood>=1 || condition<=0) {
      this.lose(this.tiltTime>.65?'salvageCapsized':'salvageFlooded');
      return;
    }
    if (this.phase==='overboard') this.updateSwimmer(dt);
  },
  // Canvas gives way only to a skipper who keeps driving her in open water.
  workRig(dt) {
    const rig=Boat.airRig;
    if (!rig?.strain) return;
    const exposed=this.phase==='aboard' && SeaRisk.current?.level>=2 && !Weather.sheltered() && !Anchorage.point && !harbourAt();
    // Canvas works loose while it carries more than the rig is rated for, and recovers once it is
    // eased. Half as much again parts it in about sixteen seconds.
    for (const mast of rig.strain.masts) {
      const over=mast.use-1;
      mast.fatigue=exposed ? clamp(mast.fatigue+dt*(over>0 ? Math.min(over,.6)/8 : over*.12),0,1) : 0;
      if (mast.fatigue<1) continue;
      mast.fatigue=.35;
      const pull=panel=>panel.mast===mast ? Math.abs(panel.pressure)*panel.plan.area*panel.open : 0;
      const loads=rig.loads.map(pull);
      this.tearSail(loads.indexOf(Math.max(...loads)));
    }
  },
  get strained() { return !!Boat.airRig?.strain?.masts.some(mast=>RigStrain.warning(mast)>0); },
  // The live tear leads the ledger until the write lands. A practice sail keeps it to herself.
  get torn() { return this.ripped ?? Shipyard.fit(Boat.ship.id).torn; },
  tearSail(sail) {
    const before=this.torn;
    if (before?.size===1 && !before.mended) return;
    // Another gust runs an open tear further. A mended one parts again along its seam.
    const torn=before ? {...before,size:before.mended ? before.size : Math.min(1,before.size+.25),mended:false} : {sail,size:.55,mended:false};
    this.ripped=torn;
    Snd.ripCanvas(Boat.airRig.loads[torn.sail]);
    if (isVoyagePreview() || !Ledger.loaded) return;
    const epoch=this.epoch, ship=this.ship, entry=VoyageLog.seaEvent('torn:'+Date.now(),'sailTorn');
    Ledger.change(draft=>{
      if (draft.navigation.epoch!==epoch || draft.navigation.casualty || draft.fleet.active!==ship) return;
      draft.shipyard[ship]={...Shipyard.fit(ship,draft.shipyard),torn};
      ShipHistory.note(draft,ship,'torn');
      VoyageLog.merge(draft.logbook,entry);
    }).catch(error=>toast(error.message)).finally(()=>{if (this.ripped===torn) this.ripped=null;});
  },
  get leakSealed() { return Shipyard.fit(Boat.ship.id).leakSealed===true && !this.practiceLoss; },
  condition() { return Math.max(0,Shipyard.fit(Boat.ship.id).condition-this.practiceLoss); },
  strike(crest,notice) {
    if (!isVoyagePreview()) this.crests.push(crest.height);
    const ship=Boat.ship;
    const yaw=angWrap(crest.bearing-Boat.heading), angle=Math.abs(yaw);
    const beam=Math.abs(Math.sin(yaw));
    // Ordinary cruising with a following wind is about 5 m/s. Only pressing harder than that costs extra.
    const fast=smooth(4.5,9.5,Math.max(0,Boat.u));
    const load=clamp(Freight.cargoKg/ship.capacityKg,0,1);
    const fit=Shipyard.fit(ship.id);
    const resistance=ship.seaworthiness*lerp(.58,1,this.condition()/100)*(1+.12*fit.hull);
    // A reefed hull can rise with a smaller crossing sea. Once the
    // breaker reaches half a hull length, or the bow is driven into the
    // face at speed, it takes the full blow.
    const ride=(1-smooth(.18,.50,Boat.area))*(1-fast)*(1-smooth(.20,.50,crest.height/ship.length));
    const exposure=.18+.95*beam+.35*smooth(2,3.1,angle)+.38*Boat.area+.42*fast+.16*load;
    const contact=crest.height*exposure*(1-.65*ride)/(1.75*resistance);
    // A crest can form inside the lookout range on crossing a weather boundary.
    // Its first contact still damages the hull. Give the helm a readable warning
    // before a wave can sweep the deck or turn the ship over outright.
    const severity=lerp(Math.min(contact,1.25),contact,smooth(.9,3.2,notice));
    const loss=Math.max(0,Math.round(8*(severity-.52)));
    this.reason=angle>Math.PI/3 && angle<2*Math.PI/3?'salvageBeamSea':angle>=2*Math.PI/3?'salvageFollowingSea':'salvageBowWave';
    Boat.rv+=Math.sign(yaw || Boat.roll || 1)*Math.min(2.4,.57*severity*beam);
    this.flood=clamp(this.flood+Math.max(0,severity-.85)*.22,0,1);
    const low=-Math.sign(yaw || 1), hanging=Math.sign(Freight.voyage?.shift || 0)===low && Math.abs(Freight.voyage.shift)>.8;
    // A steep sea off the bow throws the deck load to leeward, hardest on the beam. One more on a load
    // already against the rail takes a piece with it, and so does the very worst on its own.
    const swept=severity>=2.2 || (severity>=1.2 && beam>.35 && hanging);
    if (severity>.8 && beam>.35 && !isVoyagePreview()) Freight.shove(low,.95*beam*(severity-.35));
    if (loss) this.damageHold(loss,swept,crest.id,low);
    if (severity>=2.7 && beam>.69) {
      this.lose('salvageCapsized');
    } else if (this.phase==='aboard' && severity>=1.55 && (beam>.62 || fast>.63)) {
      this.fall(yaw);
    } else if (loss) {
      toast([wreckCauseText(this.reason),rescueText('waveConditionLoss',{loss}),this.flood>.15&&rescueText('waveHoldFlooding')].filter(Boolean).join(' · '));
    }
  },
  damageHold(loss,swept,crestId,low) {
    if (isVoyagePreview()) { this.practiceLoss+=loss; return; }
    if (!Ledger.loaded) return;
    const epoch=this.epoch, ship=this.ship, cargo=Freight.current();
    const drop=swept && cargo ? Freight.dropPiece(cargo) : null;
    if (drop) this.throwOver('cargo',low);
    if (cargo && !Freight.sturdy(cargo) && cargo.id!==Freight.lostCargoId) {
      const next=Math.max(0,cargo.condition-loss*.011);
      if (specialtyCargo[cargo.kind]) damageSpecialty(cargo,next,originalContractWord('waveDamage'));
      else {
        if (next<cargo.condition) cargo.damageCause=originalContractWord('reason.deck-wave');
        cargo.condition=next;
      }
    }
    const condition=cargo?.condition, damageCause=cargo?.damageCause;
    Ledger.change(draft=>{
      if (draft.navigation.epoch!==epoch || draft.navigation.casualty || draft.fleet.active!==ship ||
          draft.navigation.crests.includes(crestId)) return false;
      draft.navigation.crests.push(crestId);
      if (draft.navigation.crests.length>32) draft.navigation.crests.shift();
      const fit=Shipyard.fit(ship,draft.shipyard);
      draft.shipyard[ship]={...fit,leakSealed:false,condition:Math.max(0,fit.condition-loss)};
      const saved=draft.freight.cargo;
      if (cargo && saved?.id===cargo.id) {
        if (drop) Freight.losePiece(draft,cargo,drop.lost,'entry.sweptCargo');
        if (damageCause && saved.owner===Freight.owner && specialtyCargo[saved.kind]) damageSpecialty(saved,condition,damageCause);
        else {
          saved.condition=Math.min(saved.condition,condition);
          if (damageCause) saved.damageCause=damageCause;
        }
      }
      return true;
    }).then(applied=>{
      if (!applied) drop?.undo();
      else if (drop && !this.pending) toast(rescueText('waveCargoLost'));
    }).catch(error=>{drop?.undo(); toast(error.message);});
  },
  clearDeck(closePanels=false,{keepFishing=false}={}) {
    if (CampShore.active) CampShore.returnToBoat();
    Cabin.close(); HomeBay.release();
    PassagePilot.stop(); PassagePilot.departureHeading=null; SailTrial.stop();
    if (!keepFishing && Fishing.phase!=='off') toggleFishing();
    if (Naturalist.active) Naturalist.close();
    if (TempleView.active) TempleView.toggle();
    DeckWalk.close(); closeDeckTools();
    if (closePanels) {
      for (const panel of document.querySelectorAll('dialog[open]')) if (panel.id!=='wreck-report') panel.close();
    }
    UI.hidden=false; byId('hud').classList.remove('hud-hidden');
    resetInput(); Cam.first=true;
  },
  airTime:15, // seconds a captain in the water can last
  fall(yaw) {
    const side=Math.sign(yaw || 1), offset=Boat.ship.beam*.5+Boat.ship.hullOffset+.35;
    this.clearDeck();
    Boat.area=0;
    this.phase='overboard';
    this.rescueId=crypto.randomUUID();
    this.swimmer={id:this.rescueId,x:Boat.x+side*Math.cos(Boat.heading)*offset,z:Boat.z-side*Math.sin(Boat.heading)*offset,
      seconds:this.airTime,heading:Boat.heading-side*Math.PI/2};
    Cam.first=true;
    this.playWaterTransition(this.swimmer,false);
    this.checkpoint(true);
    this.refresh();
  },
  updateSwimmer(dt) {
    const crew=this.swimmer;
    crew.seconds=Math.max(0,crew.seconds-dt);
    if (!crew.seconds) { this.lose('salvageDidNotClimb'); return; }
    this.swim([...this.swimKeys.values()],dt);
  },
  swim(commands,dt) {
    if (this.phase!=='overboard' || !this.swimmer) return;
    const moves=Array.isArray(commands)?new Set(commands):new Set([commands]);
    const x=Number(moves.has('right'))-Number(moves.has('left'));
    const z=Number(moves.has('ahead'))-Number(moves.has('back'));
    // The helm is unmanned but the hull still makes way. Sight the near
    // gunwale afresh on every stroke, even while treading water.
    const crew=this.swimmer, dx=Boat.x-crew.x, dz=Boat.z-crew.z;
    const distance=Math.hypot(dx,dz);
    if (distance>0) crew.heading=Math.atan2(dx,dz);
    const reach=Boat.ship.beam*.5+Boat.ship.hullOffset;
    const stroke=dt*1.73/Math.max(1,Math.hypot(x,z));
    const speed=z>0 ? Math.min(stroke,Math.max(0,distance-reach)) : stroke;
    const hx=Math.sin(crew.heading), hz=Math.cos(crew.heading);
    crew.x+=(-hz*x+hx*z)*speed;
    crew.z+=(hx*x+hz*z)*speed;
  },
  canClimb() {
    if (this.phase!=='overboard' || !this.swimmer || Math.abs(Boat.roll)>.68 || this.flood>.84) return false;
    const x=this.swimmer.x-Boat.x, z=this.swimmer.z-Boat.z;
    const sin=Math.sin(Boat.heading), cos=Math.cos(Boat.heading);
    const length=Boat.ship.length*.49, beam=Boat.ship.beam*.5+Boat.ship.hullOffset;
    const fore=Math.max(0,Math.abs(x*sin+z*cos)-length);
    const side=Math.max(0,Math.abs(x*cos-z*sin)-beam);
    return Math.hypot(fore,side)<1.35 && Math.hypot(Boat.u,Boat.v)<2.15;
  },
  climb() {
    if (!this.canClimb()) return;
    const swimmer=this.swimmer;
    this.phase='aboard'; this.swimmer=null; this.swimKeys.clear();
    // Time spent swimming was not time at the helm. Judge the next
    // contact against the remaining turn window, without replaying any hits.
    this.warned.clear();
    this.playWaterTransition(swimmer,true);
    Cam.first=true; toast(t('swim-rescue','aboard'));
    this.checkpoint(true,true); this.refresh();
  },
  playWaterTransition({x,z},climbing) {
    if (!Snd.ready || Snd.ctx.state!=='running' || document.hidden) return;
    const [distance,pan]=Snd.location(x,Waves.height(x,z),z);
    const reach=1/(1+(distance/30)**1.35);
    const t=Snd.ctx.currentTime, out=Snd.fxPan(pan,.06);
    const recording=Snd.playFoley(climbing?'reboard':'overboard',t,1,(climbing?.49:.79)*reach,out);
    if (recording) {
      recording.onended=()=>out.disconnect();
      return;
    }
    if (climbing) Snd.tone(t+.06,.16,172,98,.11*reach,out,'triangle',.01);
    const water=Snd.burst(Snd.white,t,climbing?.33:.66,climbing?1450:2450,.76,
      (climbing?.29:.68)*reach,'bandpass',out,.017,490);
    water.s.addEventListener('ended',()=>out.disconnect(),{once:true});
  },
  keyboard(event,pressed) {
    if (this.phase==='aboard') return false;
    if (this.phase==='wrecked') return true;
    const direction={KeyW:'ahead',ArrowUp:'ahead',KeyS:'back',ArrowDown:'back',
      KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right'}[event.code];
    if (direction) {
      if (pressed) this.swimKeys.set(event.code,direction);
      else this.swimKeys.delete(event.code);
      event.preventDefault();
    } else if (pressed && event.code==='Space' && !event.repeat) {
      this.climb(); event.preventDefault();
    }
    return true;
  },
  shift(x,z) {
    for (const afloat of this.swimmer ? [this.swimmer,...this.adrift] : this.adrift) {afloat.x-=x; afloat.z-=z;}
  },
  // In trouble enough to give goods to the sea: the hold is filling, or the load has gone to one side.
  get inPeril() {
    return (this.flood>=.15 || Math.abs(Freight.voyage?.shift || 0)>=.35) && Activity.fishing==='off' && !isVoyagePreview() && this.canAct;
  },
  // What the hands could heave over now. A mailbag or a chart case would not lighten her.
  heavable(kind) {
    if (!this.inPeril) return false;
    if (kind==='catch') return !!FishMarket.basket();
    const cargo=Freight.current();
    return !!cargo && Freight.manifestKg(cargo)>=40;
  },
  heaveTime:1.5,
  // Hold the key while the piece is walked to the rail. Letting go sets it down again, and each
  // piece needs a fresh press.
  workHeave(dt) {
    const kind=Keys.KeyJ ? 'cargo' : Keys.KeyN ? 'catch' : null;
    if (!kind) this.heaved=false;
    const working=kind && !this.heaved && (!this.heave || this.heave.kind===kind) && this.heavable(kind);
    if (!this.heave) {
      if (!working) return;
      const lean=(kind==='cargo' && Freight.voyage.shift) || -Boat.roll;
      this.heave={kind,time:0,side:Math.sign(lean) || 1};
    }
    this.heave.time+=working ? dt : -2*dt;
    if (this.heave.time<=0) this.heave=null;
    else if (this.heave.time>=this.heaveTime) {
      const {side}=this.heave;
      this.heave=null; this.heaved=true;
      this.throwOver(kind,side);
      Freight.jettison(kind);
    }
  },
  // Goods in the water: they fall clear of the rail, wallow astern and go down.
  throwOver(kind,side) {
    const cargo=Freight.voyage, z=vessel.attach['cargo.bed'].at[2], reach=hullData(Boat.ship).halfBeam(z)+Boat.ship.hullOffset+.35;
    const [x,y,at]=M4.xform(Boat.model,[side*reach,hullData(Boat.ship).deck(z)+.3,z]);
    const c=Math.cos(Boat.heading), s=Math.sin(Boat.heading), out=1.5*side;
    this.adrift.push({parcel:kind==='catch' || !cargo ? 'fish' : Freight.parcel(cargo),x,y,z:at,age:0,wet:0,
      vx:s*Boat.u+c*(Boat.v+out),vy:1.1,vz:c*Boat.u-s*(Boat.v+out),turn:Boat.heading,spin:side*.9});
  },
  driftGoods(dt) {
    for (const goods of this.adrift) {
      goods.age+=dt; goods.turn+=goods.spin*dt;
      goods.x+=goods.vx*dt; goods.z+=goods.vz*dt;
      const sea=Waves.height(goods.x,goods.z);
      if (!goods.wet) {
        goods.vy-=9.81*dt; goods.y+=goods.vy*dt;
        if (goods.y>sea-.1) continue;
        goods.wet=goods.age; goods.spin*=.3;
        splash(goods.x,goods.z,34,3.1,.8,.9,.17);
      }
      // Half awash at first, then lower as she fills.
      const sunk=goods.age-goods.wet, ride=sea-.16+.05*Math.sin(2.1*goods.age)-Math.max(0,sunk-14)*.09;
      goods.y=lerp(goods.y,ride,-Math.expm1(-dt*3.5));
      goods.vx*=Math.exp(-dt*.9); goods.vz*=Math.exp(-dt*.9);
    }
    if (this.adrift[0]?.age>28) this.adrift.shift();
  },
  wreckReceipt() {
    if (isVoyagePreview()) return null;
    const record=readLocalJSON(this.wreckKey);
    if (!record || ![record.id,record.reason,record.death].every(value=>typeof value==='string' && value.length>0) ||
        !Number.isSafeInteger(record.epoch) || record.epoch<0 || !Number.isFinite(record.weatherTime) || record.weatherTime<0 ||
        !FLEET.some(ship=>ship.id===record.ship) || !isBerth(record.berth) ||
        (record.journal && !VoyageLog.validVoyage(record.journal))) return null;
    return record;
  },
  lose(reason) {
    if (this.phase==='wrecked') return;
    this.heave=null; this.adrift.length=0;
    const death=this.phase==='overboard'?'wreckDrowned':'wreckCaptainLost';
    this.clearDeck(true);
    const casualty={id:crypto.randomUUID(),epoch:this.epoch,archive:Ledger.state?.archiveId ?? null,
      ship:Boat.ship.id, berth:this.berth, x:Weather.absX(), z:Weather.absZ(),
      reason:(this.reason?this.reason+' · ':'')+reason, death, weatherTime:S.wt};
    if (!isVoyagePreview()) {
      VoyageLog.begin();
      const events=VoyageLog.pending.slice();
      events.push({id:'wreck:'+casualty.id,label:savedJournalLabel('oldWreck',{reason}),...VoyageLog.position()});
      casualty.journal=VoyageLog.snapshot(events);
    }
    this.pending=casualty;
    this.phase='wrecked'; this.sinkTime=.01; this.swimmer=null; this.swimKeys.clear();
    Anchorage.raise(true);
    this.wreckRoll=Math.sign(Boat.rv || Boat.roll || 1);
    Cam.mode=0; Cam.encounter=false; Cam.yawOff=.42;
    Boat.area=0;
    this.refresh();
    if (isVoyagePreview()) return;
    if (voyageSlot==='hardcore') {
      this.pending.epitaph=epitaph(casualty);
      markHardcoreDeath(); clearGraphicsVoyage();
      return;
    }
    writeLocal(this.wreckKey,JSON.stringify(casualty));
    this.settle().catch(error=>{toast(error.message); this.report();});
  },
  settle() {
    if (this.settling) return this.settling;
    const casualty=this.pending || this.wreckReceipt();
    if (!casualty || isVoyagePreview()) return Promise.resolve();
    this.settling=Ledger.change(draft=>{
      const nav=draft.navigation;
      if (nav.casualty?.id===casualty.id || nav.epoch!==casualty.epoch ||
          (draft.archiveId ?? null)!==casualty.archive || draft.fleet.active!==casualty.ship) return;
      if (casualty.journal) VoyageLog.merge(draft.logbook,casualty.journal);
      const lostShip=FLEET.find(hull=>hull.id===casualty.ship);
      const outcome={...casualty};
      // Business stays with the last real port. A tower only gives the captain somewhere to stand.
      const trip=harbourTrip(draft), port=isTowerBerth(casualty.berth) ? trip.origin : casualty.berth;
      if (lostShip && lostShip.price>0) {
        const fit=structuredClone(Shipyard.fit(lostShip.id,draft.shipyard));
        const val=Shipyard.valuation(lostShip,draft.shipyard);
        const shipName=Shipyard.displayName(lostShip,draft);
        outcome.defaultShipName=!fit.name;
        const wx=Number.isFinite(casualty.x)?casualty.x:Weather.absX();
        const wz=Number.isFinite(casualty.z)?casualty.z:Weather.absZ();
        if (fit.policy && fit.policy.remaining>0) {
          fit.condition=25; fit.policy=null;
          draft.fleet.salvage[lostShip.id]={
            id:casualty.id, ship:lostShip.id, name:shipName, fit, valuation:val,
            fee:val.salvageFee, scrap:val.scrap, berth:port,
            reason:casualty.reason, x:wx, z:wz, turn:draft.finance.turn, day:ShipHistory.day(draft)
          };
          draft.finance.noClaimStreak=0;
          draft.finance.claimPenalty=2;
          outcome.insured=true; outcome.salvageFee=val.salvageFee; outcome.totalValue=val.total; outcome.shipName=shipName;
        } else {
          ShipHistory.lost(draft,{
            id:casualty.id, ship:lostShip.id, name:shipName, reason:casualty.reason,
            ...(!fit.name ? {defaultShipName:true} : {}),
            x:wx, z:wz, turn:draft.finance.turn, totalValue:val.total
          },fit.history);
          outcome.insured=false; outcome.totalValue=val.total; outcome.shipName=shipName;
        }
      }
      delete draft.fleet.owned[casualty.ship];
      delete draft.shipyard[casualty.ship];
      draft.fleet.owned.sloop=true; draft.fleet.active='sloop';
      draft.freight.cargo=null; draft.fishMarket.hold={}; draft.provisions=provisionsRecord.fresh(); draft.salvage.aboard=false;
      draft.offshoreMail.active=null;
      draft.mailRelay.active=null;
      draft.fogVoyage.active=null;
      Object.assign(nav,{epoch:nav.epoch+1,cargoLoss:nav.cargoLoss+1,berth:casualty.berth,weatherTime:casualty.weatherTime,position:null,casualty:outcome,crests:[]});
      if (nav.tradeTrip || port!==casualty.berth) nav.tradeTrip={count:trip.count,origin:port,away:port!==casualty.berth};
    }).then(()=>{
      if (this.wreckReceipt()?.id===casualty.id) removeLocal(this.wreckKey);
      this.pending=Ledger.state.navigation.casualty;
    }).finally(()=>{ this.settling=null; this.refresh(); });
    return this.settling;
  },
  sink(dt) {
    this.sinkTime+=dt;
    const ease=-Math.expm1(-dt*1.25);
    Boat.roll=lerp(Boat.roll,this.wreckRoll*2.87,ease);
    Boat.pitch=lerp(Boat.pitch,.36,ease);
    Boat.y=lerp(Boat.y,Waves.height(Boat.x,Boat.z)-.8*Boat.ship.depth*this.sinkTime,ease);
    Boat.rudder=Boat.u=Boat.v=Boat.speed=0;
    Boat.model=M4.trs([Boat.x,Boat.y,Boat.z],Boat.heading,Boat.pitch,Boat.roll);
    Boat.inv=M4.inv(Boat.model);
    if (this.sinkTime>=3) this.report();
  },
  placeAtPort(id) {
    finishDeparturePreview(true);
    const port=berthAt(id);
    const ship=FLEET.find(hull=>hull.id===Ledger.state?.fleet?.active) || FLEET[0];
    if (!isVoyagePreview()) UI.board(ship);
    setUnderway(false);
    Anchorage.raise(true); Anchorage.sync();
    Object.assign(Boat,{x:0,z:0,y:Tide.level,heading:port.heading ?? Waves.windAng-Math.PI/2-.07,u:0,v:0,speed:0,roll:0,rv:0,
      pitch:0,pv:0,vy:0,yawRate:0,rudder:0,area:0,waterShip:null,autoTrim:HelmAssist.trim});
    Waves.originX=port.x; Waves.originZ=port.z;
    Boat.model=M4.trs([0,0,0],Boat.heading,0,0); Boat.inv=M4.inv(Boat.model);
    PassagePilot.departureHeading=null; Cam.first=true;
    Spray.clear(); S.pendingHullSound=null;
    Fish.count=0; Fish.list.length=0; Fish.rings.length=0;
    Schools.list.length=0; Birds.list.length=0; Birds.flocked.clear(); Whales.list.length=0;
    Weather.lastSolarX=port.x; Weather.timer=0; Weather.sampleNatural(); Weather.advancePreview(0);
    Weather.cur=Weather.compute(Weather.F);
    Waves.setSea(Weather.cur.wind,Weather.cur.swell,Weather.cur.chop,Weather.cur.ripple); Waves.update(S.simT);
    FishingHUD.update(0); Islands.update(0); Cam.update(0);
    const launch=byId('launch');
    byId('departure-actions').prepend(launch);
    byId('hud').classList.remove('underway'); launch.hidden=false; launch.textContent=startupText('castOff')+' →';
    bootRoot.toggleAttribute('data-underway',false);
    bootRoot.removeAttribute('data-departing');
    bootRoot.removeAttribute('data-direct-voyage');
    PortOffice.refresh(); manualPace.sync();
  },
  paintWreck(casualty) {
    // Translate the panel without altering a recorded loss or its reason.
    setReadout(byId('wreck-return'),rescueText(casualty.epitaph ? 'wreckBackToStart' : isTowerBerth(casualty.berth) ? 'wreckBackToTower' : 'wreckBackToPort',isTowerBerth(casualty.berth) ? {tower:t('lighthouses',casualty.berth)} : undefined));
    if (casualty.epitaph) {
      byId('wreck-badge').hidden=false; byId('wreck-badge').dataset.status='lost'; byId('wreck-badge').textContent=rescueText('wreckHardcore');
      byId('wreck-title').textContent=wreckTitle(casualty.death);
      byId('wreck-reason').textContent=wreckCauseText(casualty.reason);
      byId('wreck-loss').textContent=epitaphText(casualty.epitaph);
      return;
    }
    const ship=FLEET.find(hull=>hull.id===casualty.ship);
    const badge=byId('wreck-badge');
    const salvage=Ledger.state?.fleet?.salvage?.[ship.id];
    const oldDefault=casualty.defaultShipName===undefined && casualty.insured && salvage?.id===casualty.id &&
      salvage.ship===ship.id && salvage.name===ship.name && casualty.shipName===ship.name && salvage.fit &&
      !Object.hasOwn(salvage.fit,'name');
    // The Egret waits at the yard, or lies off the tower when the captain comes to there.
    const showLoss=(key,values)=>{ byId('wreck-loss').textContent=rescueText(key,values)+(isTowerBerth(casualty.berth) ? rescueText('wreckTowerBoat') : ''); };
    const name=portVesselName(ship,casualty.defaultShipName===true || oldDefault ? undefined : casualty.shipName);
    byId('wreck-title').textContent=wreckTitle(casualty.death);
    byId('wreck-reason').textContent=wreckCauseText(casualty.reason);
    if (isVoyagePreview()) {
      if (badge) badge.hidden=true;
      byId('wreck-loss').textContent=rescueText('wreckTrial');
      return;
    }
    if (!ship.price) {
      if (badge) { badge.hidden=false; badge.dataset.status='free'; badge.textContent=rescueText('wreckFreeShip'); }
      showLoss('wreckFreeLoss',{name});
      return;
    }
    if (casualty.insured) {
      if (badge) { badge.hidden=false; badge.dataset.status='insured'; badge.textContent=rescueText('wreckInsured'); }
      showLoss('wreckInsuredLoss',{name,total:casualty.totalValue,fee:casualty.salvageFee});
    } else if (casualty.insured===false) {
      if (badge) { badge.hidden=false; badge.dataset.status='lost'; badge.textContent=rescueText('wreckLost'); }
      showLoss('wreckLostSummary',{name,total:casualty.totalValue});
    } else {
      if (badge) badge.hidden=true;
      byId('wreck-loss').textContent=rescueText('wreckPending',{name});
    }
  },
  report() {
    const casualty=this.pending?.epitaph ? this.pending : Ledger.state?.navigation.casualty || this.pending;
    if (!casualty) return;
    const panel=byId('wreck-report');
    this.paintWreck(casualty);
    if (!panel.open) panel.showModal();
    this.refresh();
  },
  resetAtPort(berth) {
    if (this.phase==='wrecked') {
      VoyageLog.finish();
      S.dist=0;
      S.worldCircuit=null;
    }
    this.phase='aboard'; this.pending=null; this.lookout=null; this.reason='';
    this.swimmer=null; this.swimKeys.clear();
    this.heave=null; this.adrift.length=0; this.ripped=null;
    this.sinkTime=this.flood=this.danger=this.stormWatch=this.tiltTime=0; this.rescueId=null;
    this.resumedLog=null;
    this.seen.clear(); this.warned.clear(); Freight.lostCargoId=null;
    this.placeAtPort(berth);
    this.refresh(); byId('wreck-report').close();
  },
  async returnToPort() {
    const button=byId('wreck-return'); button.disabled=true;
    try {
      if (isVoyagePreview()) { location.reload(); return; }
      if (this.pending?.epitaph) { leaveHardcore(); return; }
      await this.settle();
      const record=Ledger.state.navigation.casualty;
      if (record) await Ledger.change(draft=>{
        if (draft.navigation.casualty?.id!==record.id) return;
        Object.assign(draft.navigation,{casualty:null,epoch:draft.navigation.epoch+1});
      });
      if (this.phase==='wrecked') this.resetAtPort(Ledger.state.navigation.berth);
      byId('launch').focus();
    } catch (error) { byId('wreck-loss').textContent=t('swim-rescue','wreckRetry',{message:error.message}); }
    finally {button.disabled=false;}
  },
  // Tied up at a tower that can take her crew in.
  refuge() {
    const posts=Anchorage.point?.moorings;
    return posts && this.danger<=0 ? refugeAt(posts) : undefined;
  },
  settledHarbour() {
    if (this.phase==='aboard' && underway && this.danger<=0 && Math.hypot(Boat.u,Boat.v)<1.1)
      return harbourAt()?.id;
  },
  refresh() {
    this.berth=this.settledHarbour() || this.phase==='aboard' && underway && this.refuge() || this.berth;
    // The urgent band carries whatever can sink the ship: an incoming crest and a
    // flooding hold. It stays up in view mode and while fishing, and clears itself.
    const a=this.lookout, notice=byId('voyage-danger'), aboard=underway && this.phase==='aboard';
    // The pilot still needs the full turn forecast. The helm display calls a crest ten seconds
    // out, or as early as this hull needs to bring her bow round to it, and keeps it up until contact.
    if (a && a.seconds>0 && a.seconds<Math.max(10,crestNotice(Boat,a.bearing))) this.calledCrest=a.id;
    const crest=aboard && a && a.seconds>0 && this.calledCrest===a.id, condition=this.condition(), flooding=aboard && this.flood>=.05;
    const lines=[];
    const bucket=byId('bail');
    bucket.hidden=!flooding || Activity.fishing!=='off';
    if (!bucket.hidden) setReadout(bucket,t('voyage-warning',this.bailing?'bailing':'bail'));
    let heaving=false;
    for (const kind of ['cargo','catch']) {
      const button=byId('heave-'+kind);
      button.hidden=!aboard || !this.heavable(kind);
      heaving ||= !button.hidden;
      if (!button.hidden) setReadout(button,t('voyage-warning','heave-'+kind));
    }
    if (!crest) setReadoutAttribute(byId('wave-orders'),'aria-keyshortcuts','');
    if (crest) {
      const degrees=Math.round((360-a.bearing/radiansPerDegree%360)%360);
      const key=a.turn>0?'A':a.turn<0?'D':'';
      const action=t('voyage-warning',Fishing.phase!=='off'?'leavingFishing':
        Boat.area>.18?(key?'reefTurn':'headIntoWave'):key?'turnHelm':'holdBow',{key});
      setReadoutAttribute(byId('wave-orders'),'aria-keyshortcuts',key);
      lines.push(t('voyage-warning','crest',{bearing:bearingText(degrees),seconds:Math.max(1,Math.floor(a.seconds)),action}));
    }
    if (flooding) {
      const rising=condition<Shipyard.floodThreshold(Boat.ship.id) && !this.leakSealed;
      const report=this.bailing?'bucketActive':this.flood>=.5 && rising?'needPatch':rising?'holdFloodRising':'holdFloodDraining';
      lines.push(t('voyage-warning',report,{percent:Math.round(this.flood*100)}));
    }
    const pointer=byId('crest-position');
    pointer.hidden=true;
    if (crest && a.distance>Boat.ship.length*1.5 && Cam.vp) {
      // Project the actual crest, not where the bow is predicted to meet it.
      const x=Boat.x+Math.sin(a.bearing)*a.distance, z=Boat.z+Math.cos(a.bearing)*a.distance;
      const m=Cam.vp, y=Waves.height(x,z), w=m[3]*x+m[7]*y+m[11]*z+m[15];
      const [u,v]=M4.xform(m,[x,y,z]);
      if (w>1 && Math.abs(u)<w*.93 && Math.abs(v)<w*.68) {
        pointer.hidden=false;
        pointer.style.left=(50+50*u/w)+'%';
        pointer.style.top=(50-50*v/w)+'%';
      }
    }
    CompassTape.mark('wave-mark',crest?-(a.bearing-Boat.heading)/radiansPerDegree:null);
    notice.hidden=!lines.length && !heaving;
    notice.toggleAttribute('data-crest',!!crest);
    if (!notice.hidden) { setReadout(byId('wave-orders'),lines.join('\n')); setReadoutAttribute(notice,'data-lines',String(lines.length)); }
    const water=byId('voyage-waterline');
    const gale=PassagePilot.target && PassagePilot.galeAhead && !crest && !flooding;
    water.hidden=!aboard || (condition>=95 && !gale);
    if (!water.hidden) setReadout(water,t('voyage-warning',gale?'turnBack':'hullCondition',{percent:condition}));
    const swim=byId('voyage-swim'); swim.hidden=this.phase!=='overboard';
    byId('hud').classList.toggle('survival-swimming',!swim.hidden);
    if (!swim.hidden) {
      const seconds=Math.ceil(this.swimmer.seconds);
      setReadout(byId('swim-seconds'),t('swim-rescue','seconds',{seconds}));
      setReadoutAttribute(swim,'style',`--air:${seconds/this.airTime}`);
      setReadoutAttribute(swim,'data-low',String(seconds<=5));
      const ready=this.canClimb();
      byId('voyage-climb').disabled=!ready;
      setReadout(byId('swim-title'),rescueText(ready?'grab':'follow'));
    }
    if (byId('wreck-report').open) {
      const latest=this.pending?.epitaph ? this.pending : Ledger.state?.navigation.casualty || this.pending;
      if (latest) this.paintWreck(latest);
      byId('wreck-return').disabled=!!this.settling;
    }
  }
};

export { VoyageSurvival };
