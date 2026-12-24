import { originalBoatyard, originalFitting } from '../core/scene-identifiers.js';
import { harbourAt, requireHarbour } from '../harbour/port.js';
import { Activity } from '../voyage/activity.js';
import { Boat, stayAngle, yardAngle } from './boat-state.js';
import { voyageSlot } from '../storage/keys.js';
import { isVoyagePreview } from '../voyage/catalog.js';
import { confirmAction, officeIcon } from '../ui/dom.js';
import { clamp, lerp, mix3, scale3, smooth } from '../core/math.js';
import { updateBuffer as updateMeshBuffer } from '../render/gpu.js';
import { vesselMesh } from './vessel-mesh.js';
import { CLAW_OPENING, pearlHemp, pearlSheetTone } from '../shaders/vessels.js';
import { pearlCordMaterial } from './materials.js';
import { FLEET } from './junk-and-catamaran.js';
import { Weather } from '../world/weather.js';
import { RigStrain } from './rig-strain.js';
import { vessel } from '../render/scene-resources.js';
import { RT, renderProfiles } from '../render/targets.js';
import { RIG_SIDES, RIG_SPANS, rigSpans, runningRigLayout, sheetColor } from './geometry.js';
import { insuranceTerm, nameLimit, cleanName, hasTemper, standardFit } from './fleet-catalog.js';
import { Anchorage, CampShore, ChartSurvey, Fishing, FishMarket, Freight, HomeBay, Ledger, PortOffice, Provisions, readGraphicsVoyage, ShipHistory, StoryEvents, Treasury, UI, VoyageSurvival } from '../voyage/aboard.js';


function originalYardText(key,values) {
  const line=originalBoatyard(key);
  return values ? line.replace(/\{(\w+)\}/g,(_,name)=>values[name]) : line;
}
function yardError(key,values) {
  return Object.assign(new Error(originalYardText(key,values)),{yardKey:key,yardValues:values});
}

const sailDyes={
    original:{name:/* @__PURE__ */ originalYardText('cloth-original'), price:0},
    indigo:{name:/* @__PURE__ */ originalYardText('cloth-indigo'), price:28, cloth:[.068,.22,.32], jib:[.21,.37,.42]},
    madder:{name:/* @__PURE__ */ originalYardText('cloth-madder'), price:32, cloth:[.44,.096,.065], jib:[.61,.30,.17]}
  };
function shipFit(shipId, yard=Ledger.state?.shipyard) {
    const saved=yard?.[shipId];
    if (!saved) return standardFit;
    // A fit recorded before a standard field existed gets that field's default instead of a hole.
    for (const field in standardFit) if (!(field in saved)) return {...standardFit, ...saved};
    return saved;
}

const lampGain=70;
const lampPower=shipId=>1+lampGain/100*(shipFit(shipId).lamp || 0);

const Shipyard = {
  grades:['',/* @__PURE__ */ originalYardText('grade-1'), /* @__PURE__ */ originalYardText('grade-2'), /* @__PURE__ */ originalYardText('grade-3'), /* @__PURE__ */ originalYardText('grade-4')],
  gradeScale:[0,.5,.9,1.35,2],
  insuranceTerm, nameLimit, cleanName,
  insuranceRates:[0,0,.06,.07,.08],
  salvageRate:.30,
  scrapRate:.10,
  standard:standardFit,
  fittings:{
    helm:{name:/* @__PURE__ */ originalFitting('helm-title'), benefit:22, prices:[36,64,96]},
    rig:{name:/* @__PURE__ */ originalFitting('rig-title'), benefit:12, prices:[48,78,118]},
    hull:{name:/* @__PURE__ */ originalFitting('hull-title'), benefit:4, prices:[40,68,98]},
    lamp:{name:/* @__PURE__ */ originalFitting('lamp-title'), benefit:lampGain, prices:[26,44,66]}
  },
  dyes:sailDyes,
  displayName(ship, account=Ledger.state) { return account?.shipyard?.[ship.id]?.name || ship.name; },
  fittingPrice(ship, partId, level) {
    const base=this.fittings[partId]?.prices?.[level];
    if (!Number.isFinite(base)) return 0;
    const scale=this.gradeScale[ship?.grade] ?? 1;
    return Math.round(base*scale);
  },
  floodThreshold(shipId=Boat.ship.id, yard=Ledger.state?.shipyard) {
    return Math.max(20, 36-4*this.fit(shipId,yard).hull);
  },
  valuation(ship, yard=Ledger.state?.shipyard) {
    const fit=this.fit(ship.id,yard);
    const hull=ship.price || 0;
    let fittings=0;
    for (const partId of Object.keys(this.fittings)) {
      const level=Math.min(fit[partId] || 0, this.fittings[partId].prices.length);
      for (let i=0;i<level;i++) fittings+=this.fittingPrice(ship,partId,i);
    }
    const wardrobe=Array.isArray(fit.wardrobe)?fit.wardrobe:[];
    let dyes=0;
    for (const id of new Set(wardrobe)) dyes+=this.dyes[id]?.price || 0;
    const total=hull+fittings+dyes;
    return {
      hull, fittings, dyes, total,
      salvageFee:hull>0 ? Math.ceil(total*this.salvageRate) : 0,
      scrap:hull>0 ? Math.ceil(total*this.scrapRate) : 0
    };
  },
  insuranceQuote(ship, account=Ledger.state) {
    if (!ship || ship.price<=0) return null;
    const value=this.valuation(ship,account?.shipyard);
    const baseRate=this.insuranceRates[ship.grade] || .06;
    const streak=account?.finance?.noClaimStreak || 0;
    const penalty=account?.finance?.claimPenalty || 0;
    const discount=Math.min(.35, streak*.05);
    const penaltyFactor=penalty>0 ? 1.2 : 1;
    // Apply the published percentages as integers before the single upward rounding.
    const percentProduct=Math.round(baseRate*100)*(100-Math.round(discount*100))*Math.round(penaltyFactor*100);
    const premium=Math.max(8, Math.ceil(value.total*percentProduct/1_000_000));
    return {
      ...value, baseRate, premium, term:this.insuranceTerm,
      streak, discount, ncdPercent:Math.round(discount*100), penalty, penaltyFactor
    };
  },
  policyOf(shipId, yard=Ledger.state?.shipyard) {
    const p=this.fit(shipId,yard).policy;
    return p && p.remaining>0 ? p : null;
  },
  seamanship(account=Ledger.state) {
    const finance=account?.finance || {}, freight=account?.freight || {};
    const mailLog=account?.offshoreMail?.log || {}, market=account?.fishMarket || {};
    const journal=account?.journal || {};
    const discoveries=Array.isArray(journal.discoveries)?journal.discoveries:[];
    const photos=Array.isArray(journal.photos)?journal.photos:[];
    const returned=Object.values(account?.salvage?.returned || {})
      .reduce((count,list)=>count+(Array.isArray(list)?list.length:0),0);
    const species=typeof Fishing!=='undefined' && Fishing?.records ? Object.keys(Fishing.records).length : 0;
    const orders=Number.isSafeInteger(market.ordersCompleted)
      ? market.ordersCompleted : Object.keys(market.lastDish || {}).length;
    const seasons=Number.isSafeInteger(market.seasonSales)
      ? market.seasonSales : (Number.isSafeInteger(market.lastSeasonSale) && market.lastSeasonSale>=0 ? 1 : 0);
    const surveyed=typeof ChartSurvey!=='undefined' && Number.isFinite(ChartSurvey.count) ? ChartSurvey.count : 0;
    return {
      helm:{
        turn:finance.turn || 0,
        completed:freight.completed || 0,
        lens:!!freight.lensInstalled,
        fog:!!account?.fogVoyage?.last,
        offshore:!!freight.voyages?.offshore,
        mirror:!!mailLog.mirror,
        squall:!!mailLog.squall,
        survey:!!freight.voyages?.survey
      },
      hearth:{species, orders, seasons},
      lore:{
        photos:photos.length,
        discoveries:discoveries.length,
        whale:discoveries.some(d=>typeof d?.id==='string' && d.id.includes('whale')),
        weather:!!account?.weatherSurvey?.receipt,
        salvageReturned:returned,
        surveyed
      }
    };
  },
  unlockStatus(ship, account=Ledger.state) {
    const directPrice=ship.directPrice ?? ship.price;
    if (!ship.price) return {unlocked:true, mode:'free', price:0, directPrice:0, activePrice:0, paths:[]};
    const s=this.seamanship(account), {helm,hearth,lore}=s;
    const cap=(v,n)=>Math.min(v,n)+'/'+n;
    let paths=[];
    if (ship.id==='junk') {
      paths=[
        {id:'helm',done:helm.lens && (helm.turn>=2 || helm.fog),milestone:helm.lens?'beaconDone':'beaconDue',values:{deliveries:cap(helm.turn,2)}},
        {id:'hearth',done:hearth.species>=10 || hearth.orders>=2,values:{fish:cap(hearth.species,10),orders:cap(hearth.orders,2)}},
        {id:'lore',done:lore.photos>=2 || lore.salvageReturned>=2,values:{photos:cap(lore.photos,2),returned:cap(lore.salvageReturned,2)}}
      ];
    } else if (ship.id==='catamaran') {
      paths=[
        {id:'helm',done:helm.mirror && helm.turn>=6,milestone:helm.mirror?'mailboatDone':'mailboatDue',values:{deliveries:cap(helm.turn,6)}},
        {id:'hearth',done:hearth.species>=28,values:{fish:cap(hearth.species,28)}},
        {id:'lore',done:lore.weather || lore.whale,milestone:lore.weather?'surveyDone':'surveyDue'}
      ];
    } else if (ship.id==='corsair') {
      paths=[
        {id:'helm',done:helm.offshore && helm.turn>=8,milestone:helm.offshore?'supplyDone':'supplyDue',values:{deliveries:cap(helm.turn,8)}},
        {id:'hearth',done:hearth.species>=35 || hearth.seasons>=3,values:{fish:cap(hearth.species,35),sales:cap(hearth.seasons,3)}},
        {id:'lore',done:lore.surveyed>=20 || lore.discoveries>=4,values:{chart:cap(lore.surveyed,20),discoveries:cap(lore.discoveries,4)}}
      ];
    } else if (ship.id==='black-pearl') {
      paths=[
        {id:'helm',done:helm.squall && helm.turn>=14,milestone:helm.squall?'straitDone':'straitDue',values:{deliveries:cap(helm.turn,14)}},
        {id:'hearth',done:hearth.species>=60,values:{fish:cap(hearth.species,60)}},
        {id:'lore',done:lore.discoveries>=6 && lore.weather,milestone:lore.weather?'surveyDone':'surveyDue',values:{discoveries:cap(lore.discoveries,6)}}
      ];
    }
    const unlocked=!paths.length || paths.some(p=>p.done);
    return {
      unlocked,
      mode:unlocked?'voucher':'direct',
      price:ship.price,
      directPrice,
      activePrice:unlocked?ship.price:directPrice,
      paths
    };
  },
  personalize(ship, {name,dye}) {
    const custom=this.cleanName(name);
    if ([...custom].length>this.nameLimit) throw yardError('identityNameTooLong',{limit:this.nameLimit});
    return Ledger.change(draft=>{
      this.requireVoyage(draft);
      if (draft.fleet.active!==ship.id) throw yardError('identityWrongShip');
      const fit={...this.fit(ship.id,draft.shipyard)};
      if (name!==undefined) {
        if (custom) fit.name=custom;
        else delete fit.name;
      }
      if (dye!==undefined && dye!==fit.dye) {
        if (!harbourAt() || Boat.ship!==ship) throw yardError('identityDyeDock');
        if (!Object.hasOwn(this.dyes,dye) || (dye!=='original' && !fit.wardrobe.includes(dye)))
          throw yardError('identityDyeOwned');
        fit.dye=dye;
      }
      draft.shipyard[ship.id]=fit;
    });
  },
  active(account=Ledger.state) {
    return FLEET.find(ship=>ship.id===account.fleet.active);
  },
  requireVoyage(account) {
    if (isVoyagePreview()) throw yardError('identityPreview');
    if (account.navigation?.casualty || account.navigation?.position?.swimmer || !VoyageSurvival.canAct)
      throw yardError('identityAboard');
    if (account.fleet.active!==Boat.ship.id) throw yardError('identityOtherTab');
  },
  berthBlock(ship,account=Ledger.state) {
    if (account.navigation?.casualty || !VoyageSurvival.canAct) return originalYardText('recoverBeforeBoarding');
    if (Anchorage.point) return originalYardText('weighAnchor');
    if (!harbourAt()) return originalYardText('atHarbor');
    if (account.freight.cargo || account.offshoreMail.active || account.mailRelay.active || account.fogVoyage.active)
      return originalYardText('contractActive');
    if (account.fleet.salvage?.[ship.id]) return originalYardText('awaitingSalvage');
    if (!this.canLoad(ship,0,account)) return originalYardText('overweight');
    if (Provisions.slotsUsed(account.provisions)>Provisions.slotCap(ship)) return originalYardText('overSlotCap');
    return '';
  },
  // Claim the recorded boat and the contract in one transaction. The epoch
  // notifies every tab of this exact position, including the tab that resumed.
  resumeContract(account,trip,saved,other) {
    this.requireVoyage(account);
    if (!trip || trip.id!==saved.id || trip.owner!==saved.owner || trip.seq!==saved.seq ||
        account.navigation.epoch!==VoyageSurvival.epoch)
      throw yardError('resumePositionChanged');
    if ((other && !other.rest) || account.freight.cargo || account.mailRelay.active ||
        Anchorage.point || HomeBay.held || CampShore.active ||
        Activity.fishing!=='off' || Activity.naturalist || Activity.temple || Activity.trial==='sailing')
      throw yardError('resumeFinishActivity');
    const b=trip.boat, ship=FLEET.find(hull=>hull.id===b?.ship);
    if (!ship || !account.fleet.owned[ship.id]) throw yardError('resumeOriginalBoatMissing');
    if (!this.canLoad(ship,0,account)) throw yardError('resumeUnloadCargo');
    if (Provisions.slotsUsed(account.provisions)>Provisions.slotCap(ship)) throw yardError('resumeFreeSlots');
    const {x,z,heading,u,v,area,sheet,autoTrim,hour,hourTgt}=b;
    const position={...VoyageSurvival.position(),x,z,heading,u,v,area,sheet,autoTrim,hour,hourTgt,
      ship:ship.id,swimmer:null,flood:ship===Boat.ship ? VoyageSurvival.flood : b.flood ?? 0};
    if (!Number.isSafeInteger(trip.seq) || trip.seq<0 ||
        !readGraphicsVoyage({...position,airTime:position.weatherTime,weather:Weather.ovr}))
      throw yardError('resumeIncompletePosition');
    account.fleet.active=ship.id;
    account.navigation.epoch++;
    account.navigation.position=position;
    account.navigation.weatherTime=position.weatherTime;
    trip.owner=Freight.owner;
    trip.rest=false;
    trip.seq++;
    return structuredClone(trip);
  },
  canLoad(ship,amount,account=Ledger.state) {
    return FishMarket.holdKg(account.fishMarket)+Provisions.weightKg(account.provisions)+amount<=ship.capacityKg+1e-6;
  },
  board(ship,purchase) {
    const port=harbourAt();
    return Ledger.change(draft=>{
      requireHarbour(port?.id);
      this.requireVoyage(draft);
      if (draft.fleet.salvage?.[ship.id]) throw yardError('boardRecoverFirst');
      const block=this.berthBlock(ship,draft);
      if (block) throw Error(block+'。');
      if (!draft.fleet.owned[ship.id]) {
        if (!purchase) throw yardError('boardBuyFirst');
        const status=this.unlockStatus(ship,draft);
        const label=originalYardText(status.unlocked?'shipLedgerVoucher':'shipLedgerDirect',{name:ship.name});
        Treasury.post(draft,-status.activePrice,label);
        draft.fleet.owned[ship.id]=true;
      }
      draft.fleet.active=ship.id;
      draft.navigation.epoch++;
      draft.navigation.berth=port.id;
      draft.navigation.position=null;
    });
  },
  insure(portId, shipId, expectedPremium) {
    return Ledger.change(draft=>{
      requireHarbour(portId);
      this.requireVoyage(draft);
      const ship=FLEET.find(item=>item.id===shipId);
      if (!ship || ship.price<=0 || !draft.fleet.owned[shipId]) throw yardError('insuranceOwn');
      const current=this.fit(shipId,draft.shipyard);
      if (current.policy && current.policy.remaining>1) throw yardError('insuranceTooEarly',{left:current.policy.remaining});
      const quote=this.insuranceQuote(ship,draft);
      if (expectedPremium!==undefined && quote.premium!==expectedPremium) throw yardError('insuranceRequote');
      const renew=!!current.policy;
      Treasury.post(draft,-quote.premium,originalYardText(renew?'shipLedgerRenew':'shipLedgerInsure',{name:this.displayName(ship,draft)}));
      if (draft.finance.claimPenalty>0) draft.finance.claimPenalty--;
      draft.shipyard[shipId]={
        ...current,
        policy:{remaining:this.insuranceTerm, total:this.insuranceTerm, premium:quote.premium, insuredValue:quote.total}
      };
      return originalYardText(renew?'insuranceNamedRenewed':'insuranceNamedPaid',{name:this.displayName(ship,draft),term:this.insuranceTerm,premium:quote.premium});
    });
  },
  raiseSalvage(portId, shipId, useLoan=false, expectedFee, expectedId) {
    return Ledger.change(draft=>{
      requireHarbour(portId);
      this.requireVoyage(draft);
      const record=draft.fleet.salvage?.[shipId];
      if (!record || (expectedId && record.id!==expectedId)) throw yardError('salvageRecordChanged');
      if (expectedFee!==undefined && record.fee!==expectedFee) throw yardError('salvageQuoteChanged');
      const ship=FLEET.find(item=>item.id===shipId);
      const name=record.name || ship.name;
      let loan;
      if (useLoan) {
        if (draft.coins>=record.fee) throw yardError('salvageCashEnough');
        const shortfall=record.fee-draft.coins;
        loan=Treasury.issueSalvageLoan(draft,shortfall,shipId,name);
      }
      Treasury.post(draft,-record.fee,originalYardText('shipLedgerSalvage',{name}));
      const restored={...this.standard, ...record.fit, leakSealed:false, condition:25, policy:null, torn:null};
      draft.fleet.owned[shipId]=true;
      draft.shipyard[shipId]=restored;
      ShipHistory.note(draft,shipId,'raised',{water:ShipHistory.water(record.x,record.z)});
      delete draft.fleet.salvage[shipId];
      return {ship,record,fee:record.fee,loan};
    });
  },
  forfeitSalvage(portId, shipId, expectedId) {
    return Ledger.change(draft=>{
      requireHarbour(portId);
      this.requireVoyage(draft);
      const record=draft.fleet.salvage?.[shipId];
      if (!record || (expectedId && record.id!==expectedId)) throw yardError('salvageRecordChanged');
      const ship=FLEET.find(item=>item.id===shipId);
      const name=record.name || ship?.name || shipId;
      if (record.scrap>0) Treasury.post(draft,record.scrap,originalYardText('shipLedgerScrap',{name}));
      draft.navigation.wrecks.push({
        id:record.id, ship:shipId, name, reason:record.reason || originalYardText('salvageForfeitedCause'),
        ...(record.fit && !Object.hasOwn(record.fit,'name') && name===ship?.name ? {defaultShipName:true} : {}),
        x:record.x, z:record.z, turn:record.turn ?? draft.finance.turn, totalValue:record.valuation?.total || 0
      });
      if (draft.navigation.wrecks.length>24) draft.navigation.wrecks.shift();
      delete draft.fleet.salvage[shipId];
      return {ship,record,scrap:record.scrap};
    });
  },
  renderSalvageEntries(container, account, port, keyPrefix, copy, onDone) {
    const records=Object.values(account.fleet?.salvage || {});
    if (!records.length) return 0;
    const debt=account.finance.debt, coins=account.coins, {word}=copy;
    for (const rec of records) {
      const ship=FLEET.find(item=>item.id===rec.ship), name=copy.name(ship,rec);
      const card=document.createElement('article');
      card.className='salvage-card'; card.dataset.salvageShip=rec.ship;
      const head=document.createElement('header');
      const title=document.createElement('strong');
      title.textContent=word('salvagePending',{name});
      const feePill=document.createElement('span');
      feePill.className='salvage-fee'; feePill.textContent=word('salvageFee',rec);
      head.append(title,feePill);
      const val=rec.valuation;
      const detail=document.createElement('p');
      detail.textContent=(val?word(val.dyes?'salvageValueDyes':'salvageValue',val)+' · ':'')+word('salvageRestored');
      const cause=document.createElement('small');
      cause.textContent=word('salvageCause',{reason:copy.reason(rec.reason),scrap:rec.scrap});
      const actions=document.createElement('footer');
      const short=Math.max(0,rec.fee-coins);
      const run=(action,kind)=>{
        const done=()=>copy.complete(action,kind);
        return onDone ? onDone(done) : PortOffice.run(done);
      };
      const raise=document.createElement('button');
      raise.type='button'; raise.dataset.officeKey=keyPrefix+'-salvage-raise-'+rec.ship;
      raise.dataset.salvageAction='raise'; raise.dataset.salvageTarget=rec.ship;
      raise.textContent=word(short?'salvageShort':'salvageRaise',{short,fee:rec.fee});
      raise.setAttribute('aria-label',raise.textContent+' · '+name);
      raise.disabled=!port || short>0;
      raise.onclick=()=>run(()=>this.raiseSalvage(port.id,rec.ship,false,rec.fee,rec.id));
      actions.append(raise);
      if (short>0) {
        const quote=Treasury.quote(account,short);
        const loan=document.createElement('button');
        loan.type='button'; loan.className='office-secondary';
        loan.dataset.officeKey=keyPrefix+'-salvage-loan-'+rec.ship;
        loan.dataset.salvageAction='loan'; loan.dataset.salvageTarget=rec.ship;
        loan.textContent=debt?word('salvagePayDebt'):word('salvageLoanOffer',{short,fee:quote.fee});
        loan.setAttribute('aria-label',loan.textContent+' · '+name);
        loan.disabled=!port || debt>0;
        loan.onclick=async()=>{
          if (!await confirmAction(word('salvageLoanTitle'),
            word('salvageLoanConfirm',{name,short,fee:quote.fee,total:quote.total,price:rec.fee}),word('salvageConfirm'))) return;
          run(()=>this.raiseSalvage(port.id,rec.ship,true,rec.fee,rec.id));
        };
        actions.append(loan);
      }
      const drop=document.createElement('button');
      drop.type='button'; drop.className='office-cancel';
      drop.dataset.officeKey=keyPrefix+'-salvage-forfeit-'+rec.ship;
      drop.dataset.salvageAction='forfeit'; drop.dataset.salvageTarget=rec.ship;
      const payout={name,scrap:rec.scrap};
      drop.textContent=word('salvageDrop',payout);
      drop.setAttribute('aria-label',word('salvageDropLabel',payout));
      drop.disabled=!port;
      drop.onclick=async()=>{
        if (!await confirmAction(word('salvageDropTitle'),word('salvageDropConfirm',payout),word('salvageDropTitle'))) return;
        run(()=>this.forfeitSalvage(port.id,rec.ship,rec.id),'drop');
      };
      actions.append(drop);
      card.append(head,detail,cause,actions);
      container.append(card);
    }
    return records.length;
  },
  ncdText(account,word) {
    const streak=account.finance?.noClaimStreak || 0, penalty=account.finance?.claimPenalty || 0;
    const ncd=Math.min(35,streak*5);
    if (penalty>0) return word('insuranceSurcharge',{penalty});
    if (ncd>0) return word('insuranceDiscount',{discount:ncd,streak});
    return word('insuranceStandard');
  },
  policyPips(policy,word) {
    const wrap=document.createElement('span');
    wrap.className='yard-rank policy-pips';
    const total=policy?.total || this.insuranceTerm, left=policy?.remaining || 0;
    for (let i=0;i<total;i++) {
      const pip=document.createElement('i');
      if (i<left) pip.className='yard-filled';
      pip.setAttribute('aria-hidden','true');
      wrap.append(pip);
    }
    wrap.append(left?word('insuranceLeft',{left,total}):word('insuranceNone'));
    return wrap;
  },
  // No ledger (the website observer) means every hull is as built.
  fit:shipFit,
  impactFactor(shipId=Boat.ship.id, yard=Ledger.state?.shipyard) { return 1/(1+.4*this.fit(shipId,yard).hull); },
  repairPrice(condition, ship=Boat.ship) { return Math.ceil((100-condition)*.45*this.gradeScale[ship.grade]); },
  canvasPrice(torn, ship=Boat.ship) { return Math.ceil(24*torn.size*this.gradeScale[ship.grade]); },
  async strike(shipId, closing) {
    const epoch=Ledger.state.navigation.epoch;
    try {
      const applied=await Ledger.change(draft=>{
        if (draft.navigation.epoch!==epoch || draft.navigation.casualty ||
            (!isVoyagePreview() && draft.fleet.active!==shipId)) return false;
        const fit=this.fit(shipId,draft.shipyard);
        // A hull that has worked the shoals takes the sand more gently.
        const loss=Math.ceil((closing-.8)*3*this.impactFactor(shipId,draft.shipyard)*(hasTemper(fit,'shoal') ? .7 : 1));
        draft.shipyard[shipId]={...fit, leakSealed:false, condition:Math.max(0,fit.condition-loss)};
        return true;
      });
      const ship=FLEET.find(vessel=>vessel.id===shipId);
      if (applied) UI.shipyardWarning('groundedCondition',ship,{condition:this.fit(shipId).condition});
    } catch(error) { UI.shipyardWarning('conditionNotRecorded',null,{error}); }
  },
  render(root,fittingWord,insurance) {
    const account=Ledger.state, ship=Boat.ship, fit=this.fit(ship.id), balance=account.coins, port=harbourAt();
    const lang=document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en';
    const insuranceWord=insurance.word;
    const heading=document.createElement('h3'), name=document.createElement('bdi');
    const presentedName=fit.name || fittingWord('repairShip-'+ship.id) || ship.name;
    name.textContent=presentedName;
    heading.append(name);
    for (const key of ['grade-'+ship.grade,'type-'+ship.id]) {
      const label=document.createElement('span');
      label.dataset.fleetStat=key; label.lang=lang;
      label.textContent=insuranceWord(key);
      heading.append(' · ',label);
    }
    root.append(heading);
    const fleet=document.createElement('button');
    fleet.type='button'; fleet.dataset.shipyard='fleet'; fleet.lang=lang;
    fleet.textContent=fittingWord(voyageSlot==='free'?'fleetOpenFree':'fleetOpen');
    fleet.onclick=()=>UI.togglePanel('fleet');
    root.append(fleet);
    const salvageRecords=Object.values(account.fleet?.salvage || {});
    if (salvageRecords.length) {
      const box=document.createElement('section'); box.className='yard-section yard-salvage';
      const h=document.createElement('h3'); h.lang=lang; h.textContent=fittingWord('salvageGroup',{count:salvageRecords.length}); box.append(h);
      this.renderSalvageEntries(box,account,port,'yard',insurance.salvage);
      root.append(box);
    }
    const group=(title,kind,lang)=>{
      const section=document.createElement(title?'section':'div');
      section.className='yard-section yard-'+kind;
      if (lang) section.lang=lang;
      if (title) {
        const h=document.createElement('h3'); h.textContent=title; section.append(h);
      }
      const list=document.createElement('div'); list.className='port-list'; section.append(list);
      root.append(section); return list;
    };
    const row=(list,id,mark,name,detail,buttonText,price,available,change,display)=>{
      const entry=document.createElement('div'), copy=document.createElement('div');
      entry.className='port-row yard-row'; copy.className='port-copy';
      const title=document.createElement('strong'), note=document.createElement('small'), button=document.createElement('button');
      title.textContent=display.title; title.className='yard-item-title'; title.id='yard-item-'+id; note.textContent=detail;
      button.type='button'; button.dataset.shipyard=id; button.setAttribute('aria-describedby',title.id);
      button.textContent=display?.buttonText ?? buttonText; button.disabled=!port || !available || balance<price;
      if (available && !port) button.title=display.dockOnly;
      else if (balance<price) button.title=display.insufficient;
      button.onclick=()=>PortOffice.run(()=>Ledger.change(draft=>{
        this.requireVoyage(draft);
        if (!port || harbourAt()?.id!==port.id || Boat.ship.id!==ship.id) throw Error(display.wrongPort ?? fittingWord('wrongHarbor'));
        const current=this.fit(ship.id,draft.shipyard);
        draft.shipyard[ship.id]=change(current);
        Treasury.post(draft,-price,ship.name+' · '+name);
        if (id==='repair' || id==='canvas') ShipHistory.note(draft,ship.id,id==='repair' ? 'hull' : 'canvas');
      }).then(()=>{
        if (id!=='stern-lantern-cover') StoryEvents.emit('refit',id);
        return display.success;
      }));
      copy.append(title); if (detail) copy.append(note);
      entry.append(mark,copy,button); list.append(entry);
      return title;
    };
    const repairs=group(null,'repairs',lang);
    const repair=this.repairPrice(fit.condition,ship);
    const floodLine=this.floodThreshold(ship.id);
    const defaultRepairName=fittingWord('repairShip-'+ship.id) || ship.name;
    const repairShip=lang==='en' ? fit.name || defaultRepairName : ship.name;
    const conditionTitle=row(repairs,'repair',officeIcon('repair'),originalFitting('repairCondition').replace('{condition}',fit.condition),
      fittingWord('repairNote',{floodLine}),
      fittingWord(repair?'repairPrice':'repairNone',{price:repair}),repair,repair>0,current=>{
        if (current.condition!==fit.condition || !repair) throw Error(fittingWord('repairRequote'));
        return {...current,condition:100,leakSealed:false};
      },{title:fittingWord('repairCondition',{condition:fit.condition}),dockOnly:fittingWord('repairDockOnly'),insufficient:fittingWord('insufficient'),
        wrongPort:fittingWord('repairWrongPort'),success:fittingWord('repairPaid',{ship:repairShip,price:repair})});
    const meter=document.createElement('meter');
    meter.className='yard-condition'; meter.min=0; meter.max=100; meter.low=70; meter.optimum=100; meter.value=fit.condition;
    meter.setAttribute('aria-label',fittingWord('repairMeter')); conditionTitle.append(meter);

    const torn=fit.torn;
    if (torn) {
      const price=this.canvasPrice(torn,ship), title=fittingWord(torn.mended?'sailSewn':'sailTorn');
      row(repairs,'canvas',officeIcon('sail'),originalFitting('sailCanvas'),fittingWord('sailNote'),
        fittingWord('sailPrice',{price}),price,true,current=>{
          if (current.torn?.size!==torn.size || current.torn.mended!==torn.mended) throw Error(fittingWord('repairRequote'));
          return {...current,torn:null};
        },{title,dockOnly:fittingWord('repairDockOnly'),insufficient:fittingWord('insufficient'),
          wrongPort:fittingWord('repairWrongPort'),success:fittingWord('sailPaid',{ship:repairShip,price})});
    }

    const val=this.valuation(ship);
    const insBox=document.createElement('section'); insBox.className='yard-policy-card'; insBox.lang=lang;
    const insHead=document.createElement('header');
    const insTitle=document.createElement('strong'); insTitle.textContent=insuranceWord('insuranceTitle');
    const quote=this.insuranceQuote(ship,account);
    const policy=this.policyOf(ship.id);
    insHead.append(insTitle, quote ? this.policyPips(policy,insuranceWord) : Object.assign(document.createElement('span'),{className:'policy-free',textContent:insuranceWord('insuranceFree')}));
    const breakdown=document.createElement('p'); breakdown.className='yard-valuation';
    breakdown.textContent=quote
      ? insuranceWord('insuranceBreakdown',{...val,fee:val.salvageFee})
      : insuranceWord(val.total ? 'insuranceFreeNote' : 'insuranceFreePlain',val);
    insBox.append(insHead,breakdown);
    if (quote) {
      const rule=document.createElement('small');
      rule.textContent=insuranceWord(policy?'insuranceInForce':'insuranceNoCover')+' '+this.ncdText(account,insuranceWord);
      const foot=document.createElement('footer');
      const rate=document.createElement('small');
      rate.textContent=insuranceWord('insuranceRate',{rate:Math.round(quote.baseRate*100),term:quote.term});
      const canBuy=!policy || policy.remaining<=1;
      const btn=document.createElement('button');
      btn.type='button'; btn.dataset.shipyard='insure';
      btn.textContent=!canBuy ? insuranceWord('insuranceActive',{left:policy.remaining}) : insuranceWord(policy?'insuranceRenewTerm':'insuranceBuyTerm',quote);
      btn.disabled=!port || !canBuy || balance<quote.premium;
      btn.onclick=()=>PortOffice.run(()=>insurance.buy(()=>this.insure(port.id,ship.id,quote.premium),quote));
      foot.append(rate,btn);
      insBox.append(rule,foot);
    }
    root.append(insBox);

    const upgrades=group(fittingWord('title',{grade:ship.grade}),'upgrades',lang);
    const partIcons={helm:'helm',rig:'sail',hull:'hull',lamp:'eye'};
    const dockOnly=fittingWord('dockOnly'), insufficient=fittingWord('insufficient');
    for (const [id,part] of Object.entries(this.fittings)) {
      const level=fit[id], max=part.prices.length, available=level<max;
      const price=available?this.fittingPrice(ship,id,level):0;
      const extra=id==='hull' ? ' '+fittingWord(available?'nextFlood':'flood',{floodLine,next:Math.max(20,floodLine-part.benefit)}) : '';
      const detail=fittingWord(id+'-detail',{percent:part.benefit})+extra;
      const title=row(upgrades,id,officeIcon(partIcons[id]),part.name,detail,fittingWord(available?'upgrade':'maximum',{price}),
        price,available,current=>{
          if (level>=max || current[id]!==level) throw Error(fittingWord('upgradeChanged'));
          return {...current,[id]:level+1};
        },{title:fittingWord(id+'-title'),dockOnly,insufficient,success:fittingWord('upgradeReceipt',{ship:presentedName,part:fittingWord(id+'-title'),price})});
      const rank=document.createElement('span'); rank.className='yard-rank';
      for (let i=0;i<max;i++) {
        const pip=document.createElement('i'); if (i<level) pip.className='yard-filled';
        pip.setAttribute('aria-hidden','true'); rank.append(pip);
      }
      rank.append(level+'/'+max); title.append(rank);
    }
    if (vessel.lanternCover) {
      const covers=group(fittingWord('lanternGroup'),'lantern',lang);
      const removed=fit.sternLanternCover===false;
      row(covers,'stern-lantern-cover',officeIcon('repair'),originalFitting('lanternTitle'),
        fittingWord('lanternDetail'),removed?originalFitting('lanternRefit'):originalFitting('lanternRemove'),0,true,current=>{
          if ((current.sternLanternCover===false)!==removed) throw Error(fittingWord('lanternChanged'));
          const next={...current};
          if (removed) delete next.sternLanternCover;
          else next.sternLanternCover=false;
          return next;
        },{title:fittingWord('lanternTitle'),buttonText:fittingWord(removed?'lanternRefit':'lanternRemove'),success:fittingWord(removed?'coverFitted':'coverRemoved',{ship:presentedName})});
    }
    const dyes=group(fittingWord('dyeGroup'),'dyes',lang);
    const dyeNote=document.createElement('p'); dyeNote.textContent=fittingWord('dyeDetail');
    dyes.before(dyeNote);
    const mainSail=vessel.sails.find(s=>s.rig!=='jib' && s.rig!=='lateen') || vessel.sails[0];
    for (const [id,dye] of Object.entries(this.dyes)) {
      const equipped=fit.dye===id, owned=id==='original' || fit.wardrobe.includes(id);
      const swatch=document.createElement('span');
      swatch.className='yard-swatch'; swatch.setAttribute('aria-hidden','true');
      const linearToSrgb=v=>Math.round(clamp(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055,0,1)*255);
      swatch.style.backgroundColor='rgb('+(dye.cloth || mainSail.color).map(linearToSrgb).join(' ')+')';
      const title=fittingWord('dye-'+id);
      row(dyes,id,swatch,dye.name,'',
        fittingWord(equipped?'dyeEquipped':owned?'dyeChoose':'dyeBuy',{price:dye.price}),owned?0:dye.price,!equipped,current=>{
          if (current.dye===id || (id!=='original' && current.wardrobe.includes(id)!==owned)) throw Error(fittingWord('dyeChanged'));
          return {...current, dye:id, wardrobe:owned?current.wardrobe:[...current.wardrobe,id]};
        },{title,dockOnly:fittingWord('dyeDockOnly'),insufficient,
          success:fittingWord(owned?'dyeFitted':'dyeBought',{ship:presentedName,dye:title,price:dye.price})});
    }
  }
};

function createRunningRig(parts, ship) {
  const {leads,count,positions,normals,indices}=parts.rigLayout || runningRigLayout(parts);
  // Every rope of a ship has one fibre colour and material.
  const pearl = ship.id === 'black-pearl';
  const mesh = parts.rigLayout ? parts.hull : vesselMesh([{loc: 0, size: 3, data: positions}, {loc: 1, size: 3, data: normals},
    {loc: 2, size: 3, constant: pearl ? [-1, 0, pearlSheetTone] : sheetColor},
    {loc: 3, size: 1, constant: [pearl ? pearlCordMaterial : 2]}], indices);
  const spans = new Float32Array(count * RIG_SPANS * 12);
  const fiber=ship.id==='black-pearl' ? scale3(pearlHemp,pearlSheetTone) : sheetColor;
  for (let i=0;i<spans.length;i+=12) spans.set(fiber,i+8);
  const expanded=parts.rigLayout ? new Float32Array(indices.length*3) : null;
  return {leads, positions, normals, mesh, indices, expanded, spans, strokes:rigSpans(spans)};
}
// Lower the throat and ease the peak halyard while keeping the wooden gaff
// its original length. These offsets also position the halyard attachment eyes.
function gaffHeadShift(sail, area) {
  const [throatY, throatZ, peakY, peakZ] = sail.head;
  const span = Math.hypot(peakY-throatY, peakZ-throatZ);
  const rise = lerp(.053, (peakY-throatY)/span, smooth(0, .81, area));
  const throat = lerp(sail.footY+.14, throatY, area);
  return [throat-throatY, 0, throat+span*rise-peakY,
    throatZ+Math.sign(peakZ-throatZ)*span*Math.sqrt(1-rise*rise)-peakZ];
}
function sailArea(sail, state){
  const band=sail.reefBand, area=band ? clamp((state.area-band[0])/(band[1]-band[0]),0,1) : state.area;
  // The crew brails up the courses. Topsails and staysails keep drawing.
  return sail.rig==='square' && band?.[0]===0 ? area*(1-.76*state.spill) : area;
}
function updateRunningRig(rig, state, sagX, sagY, sagZ, motion=0) {
  let cursor = 0, span = 0;
  function rope(a, b, radius, slack, ripple, phase) {
    const dx=b[0]-a[0], dy=b[1]-a[1], dz=b[2]-a[2], length2=dx*dx+dy*dy+dz*dz;
    const drop=Math.min(Math.sqrt(length2)*slack,.23*Math.abs(dy)+.09);
    const along=(sagX*dx+sagY*dy+sagZ*dz)/Math.max(.000001,length2);
    const cx=drop*(sagX-along*dx), cy=drop*(sagY-along*dy), cz=drop*(sagZ-along*dz);
    const axis=ripple?(Math.hypot(dx,dz)||1):1, wiggleX=ripple*dz/axis, wiggleZ=-ripple*dx/axis;
    const wave=7.7, origin=phase+.017*span;
    let lastX=a[0], lastY=a[1], lastZ=a[2], runLength=0;
    for (let j = 0; j <= RIG_SPANS; j++) {
      const t=j/RIG_SPANS, bend=4*t*(1-t);
      const angle=origin-wave*t, oscillation=ripple?Math.sin(angle):0;
      const x=a[0]+dx*t+(cx+wiggleX*oscillation)*bend, y=a[1]+dy*t+cy*bend;
      const z=a[2]+dz*t+(cz+wiggleZ*oscillation)*bend;
      if (j) {
        const data=rig.spans;
        data[span]=lastX; data[span+1]=lastY; data[span+2]=lastZ; data[span+3]=radius;
        data[span+4]=x; data[span+5]=y; data[span+6]=z; data[span+7]=radius;
        data[span+11]=runLength;
        runLength+=Math.hypot(x-lastX,y-lastY,z-lastZ);
        span+=12;
      }
      lastX=x; lastY=y; lastZ=z;
      const gradient=4*(1-2*t);
      const waveSlope=ripple?gradient*oscillation-bend*wave*Math.cos(angle):0;
      const tx=dx+cx*gradient+wiggleX*waveSlope, ty=dy+cy*gradient, tz=dz+cz*gradient+wiggleZ*waveSlope;
      const run=Math.hypot(tx,tz), length=Math.hypot(run,ty)||1;
      const ux=run>.0001 ? tz/run : 1, uz=run>.0001 ? -tx/run : 0;
      // Unit binormal formed with the local tangent of this hanging span.
      const vx=ty*uz/length, vy=(tz*ux-tx*uz)/length, vz=-ty*ux/length;
      for (let side = 0; side < RIG_SIDES; side++) {
        const sign = side < 2 ? 1 : -1, odd = side % 2;
        const nx = sign * (odd ? vx : ux), ny = odd ? sign * vy : 0, nz = sign * (odd ? vz : uz);
        rig.normals[cursor] = nx; rig.positions[cursor++] = x + radius * nx;
        rig.normals[cursor] = ny; rig.positions[cursor++] = y + radius * ny;
        rig.normals[cursor] = nz; rig.positions[cursor++] = z + radius * nz;
      }
    }
  }
  for (const {sail,sailIndex,spars,deck,clawSpar=1,gaffHeadU,battenRakes,squareClew,stayClew,toYard} of rig.leads) {
    const yaw = sail.rig === 'square' ? yardAngle(state, sail) : state.boom;
    const c = Math.cos(yaw), s = Math.sin(yaw), gathered = spars.length > 1;
    const hoist = squareClew ? .035+.965*sailArea(sail,state) : gathered || battenRakes ? .035+.965*state.area : 1;
    const sparPoint = ([x, y, z],i=0) => {
      if (stayClew) {
        const area=sailArea(sail,state), angle=stayAngle(state, sail), reach=z*area;
        return [Math.sin(angle)*reach,lerp(sail.footY,y,area),sail.z+Math.cos(angle)*reach];
      }
      if (battenRakes) z*=Math.sqrt(1+battenRakes[i]**2*(1-hoist*hoist));
      if (gaffHeadU !== undefined) {
        const shift=gaffHeadShift(sail,state.area);
        y+=lerp(shift[0],shift[2],gaffHeadU); z+=lerp(shift[1],shift[3],gaffHeadU);
      } else if (sail.rig === 'claw') {
        const turn=CLAW_OPENING*(1-state.area)*clawSpar, cy=y-sail.footY, cz=z-sail.tackZ;
        y=sail.footY+cy*Math.cos(turn)-cz*Math.sin(turn);
        z=sail.tackZ+cy*Math.sin(turn)+cz*Math.cos(turn);
      }
      return [x*c+z*s,sail.footY+(y-sail.footY)*hoist,sail.z-x*s+z*c];
    };
    const airLoad=state.sailLoads?.[sailIndex];
    const pressure=airLoad?.billow ?? state.billow;
    const load=clamp(Math.abs(pressure)*sailArea(sail,state)/1.4,0,1);
    const ripple=motion*Math.min(.009,Math.abs(airLoad?.mast?.rate || 0)*.004)*(.55+.45*load);
    const phase=airLoad?.phase || 0;
    if (gathered) {
      const ends = spars.map(sparPoint), euphroe = mix3(ends[1], deck, .62);
      for (const end of ends) rope(end, euphroe, .014, .014 + .065 * (1 - load),ripple,phase);
      rope(euphroe, deck, .022, .012 + .05 * (1 - load),ripple,phase);
    } else {
      // As the spar swings over, the opposing brace or sheet pays out slack.
      const cross=airLoad ? (sail.rig==='square' ? airLoad.crossFlow : Math.tanh(2.5*pressure)) : s;
      const slackSide=Math.max(0,-Math.sign(deck[0])*cross);
      const end=toYard ? [deck[0]*c+deck[2]*s,deck[1],sail.z-deck[0]*s+deck[2]*c] : deck;
      rope(sparPoint(spars[0]),end,squareClew ? .017 : sail.rig==='square' ? .022 : .012,
        .010+.093*slackSide+.067*(1-load),ripple,phase);
    }
  }
  // The batched hull uses triangle lists. Expand just the moving rope tips
  // into their reserved tail, leaving the static hull and stays untouched.
  if (rig.expanded) {
    const {indices,expanded,mesh}=rig;
    for (let attr=0;attr<2;attr++) {
      const source=attr ? rig.normals : rig.positions;
      for(let i=0;i<indices.length;i++){
        const at=indices[i]*3;
        expanded[i*3]=source[at]; expanded[i*3+1]=source[at+1]; expanded[i*3+2]=source[at+2];
      }
      updateMeshBuffer(mesh.buffers[attr],expanded,expanded.length,0,mesh.rigStart*3);
    }
  } else {
    updateMeshBuffer(rig.mesh.buffers[0],rig.positions); updateMeshBuffer(rig.mesh.buffers[1],rig.normals);
  }
}
function prepareRunningRig(parts, state) {
  const rig = parts.runningRig || (parts.runningRig = createRunningRig(parts,state.ship));
  // Cache the gravity and air deflection seen by the ropes in the hull's moving frame.
  const windFactor=.004*Math.min(18,state.aws);
  const sagX=-state.model[1]+clamp(state.apparent[0]*windFactor,-1.1,1.1);
  const sagY=-state.model[5], sagZ=-state.model[9]+clamp(state.apparent[1]*windFactor,-1.1,1.1);
  const motion=RigStrain.enabled && state.airRig?.strain && !RigStrain.reducedMotion.matches ? (RT.profile===renderProfiles.low?.25:1) : 0;
  if (motion !== rig.motion || state.sailLoadRevision !== rig.sailLoadRevision || state.boom !== rig.boom || state.jib !== rig.jib ||
      state.yard !== rig.yard || state.headYard !== rig.headYard || state.area !== rig.area || state.billow !== rig.billow ||
      state.spill !== rig.spill || sagX !== rig.sagX || sagY !== rig.sagY || sagZ !== rig.sagZ) {
    updateRunningRig(rig, state, sagX, sagY, sagZ,motion);
    rig.motion=motion;
    rig.sagX=sagX; rig.sagY=sagY; rig.sagZ=sagZ; rig.spill=state.spill;
    rig.sailLoadRevision=state.sailLoadRevision;
    rig.boom = state.boom; rig.jib = state.jib; rig.yard = state.yard; rig.headYard = state.headYard; rig.area = state.area; rig.billow = state.billow;
  }
  return rig;
}

export { Shipyard, shipFit, lampPower, sailDyes, prepareRunningRig, gaffHeadShift, sailArea };
