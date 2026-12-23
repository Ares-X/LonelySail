import { harbourAt, requireHarbour } from './port.js';
import { harbourTrip, tripsPerSeason } from './voyage-trips.js';
import { fishRecord } from '../storage/account-records.js';
import { randomId } from '../core/voyage-random.js';
import { nextEclipse } from '../world/eclipse.js';
import { Weather } from '../world/weather.js';
import { S } from '../voyage/state.js';
import { HARBOURS, SeaRegions } from '../world/geography.js';
import { byId, officeIcon } from '../ui/dom.js';
import { courseTo, distanceText } from '../navigation/chart.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { fishingGrounds, fishingPeriods, fishingWeathers } from '../fishing/grounds-and-gear.js';
import { wantedFish } from './wanted-fish.js';
import { Fishing } from '../fishing/angling.js';
import { Galley } from './galley.js';
import { baitPortionsForCatch, cutCatchForBait } from './cut-bait.js';
import { Treasury } from './treasury.js';
import { Ledger } from '../storage/ledger.js';
import { localKeys, parseJSON, readLocal, removeLocal, voyageProgressPrefix, writeLocal } from '../storage/keys.js';
import { PortOffice } from './port-office.js';
import { t } from '../i18n/language.js';
import { fishName as catalogueFishName, habitatNote, baitName, journalChoice } from '../i18n/fishing-journal.js';
import { restaurantDishName, savedFishName } from '../i18n/fish-sales.js';
import fishSalesOriginal from '../i18n/fish-sales.zh.js';
import { serviceRecord } from '../i18n/harbour-services.js';

const marketText=(key,values)=>t('fish-sales',key,values);
const recipeName=recipe=>marketText('recipe-'+recipe.id);
const original=(key,values)=>values ? fishSalesOriginal[key].replace(/\{(\w+)\}/g,(_,name)=>values[name]) : fishSalesOriginal[key];
const gearName=item=>item.packPrice!==undefined ? baitName(item) : journalChoice('rod',item.id,item.name);
import { Freight } from './freight.js';
import { Shipyard } from '../vessels/shipyard.js';
import { keepersMark } from '../navigation/northern-lighthouse-marks.js';
import { keepersTower } from '../world/keepers-tower.js';

const baitPackCounts=[1,2,4];

/* The hold tracks retained fish separately from the lifetime angling journal. */
const FishMarket = {
  ...fishRecord,
  selectedBait:'shrimp', selectedBaitPacks:1, selectedRod:'surf',
  menu:[
    {id:'soup',name:original('recipe-soup'),quantity:1,bonus:12},
    {id:'grill',name:original('recipe-grill'),species:'scad',quantity:2,bonus:32},
    {id:'stew',name:original('recipe-stew'),species:'mackerel',quantity:2,bonus:40},
  ],
  receiptPrefix:voyageProgressPrefix()+'pending-fish.',
  // A fish lashed alongside floats. It slows the boat without filling the hold.
  holdKg(market) {
    return Object.values(market.hold).reduce((kg,lot)=>kg+lot.kg,0)-(this.lashedFish(market)?.kg ?? 0);
  },
  // A basketful from the heaviest lot below, enough to tell when it goes over the side.
  basket(market=Ledger.state?.fishMarket) {
    const lashed=market && this.lashedFish(market)?.species;
    const [id,lot]=Object.entries(market?.hold ?? {}).filter(([species])=>species!==lashed).sort((a,b)=>b[1].kg-a[1].kg)[0] ?? [];
    if (!lot || lot.kg<8) return null;
    const quantity=Math.min(lot.count,Math.ceil(25*lot.count/lot.kg));
    return {id,quantity,kg:lot.kg*quantity/lot.count,value:Math.round(lot.value*quantity/lot.count)};
  },
  // It is sold, cooked or lost with the rest of its species.
  lashedFish(market=Ledger.state?.fishMarket) {
    return market?.lashed && market.hold[market.lashed.species] ? market.lashed : null;
  },
  // The first fourteen kilos fetch the full rate. A giant sells by the side, not the fillet.
  worth(species,kg) {
    return this.baseValue[species.rarity]+Math.round(4*Math.min(kg,14)+.5*Math.max(0,kg-14));
  },
  recordCatch(key,fish,note,kept,lash=false) {
    const species=fish.species.id, kg=fish.weight, value=this.worth(fish.species,kg);
    const log=kept ? VoyageLog.fishEvent(key,original('entryRetained',{fish:fish.species.name})) : null;
    const slip={species,value,kg,note,kept,log,...(lash && {lashed:{length:fish.length,visualSeed:fish.visualSeed}}),cargoLoss:Ledger.state.navigation.cargoLoss,archiveId:Ledger.state?.archiveId};
    if (!writeLocal(key,JSON.stringify(slip))) {
      // With no localStorage slip, retire the optimistic note at commit before
      // the open guide combines the new ledger with this tab's pending catches.
      return Ledger.change(draft=>{
        if (draft.archiveId!==slip.archiveId) return;
        const receipt=this.creditCatch(draft,slip);
        if (log) VoyageLog.merge(draft.logbook,log);
        return receipt;
      },()=>Fishing.pendingNotes.delete(key));
    }
    return Ledger.ready.then(async()=> (await this.settle([key])).get(key) ?? null);
  },
  creditCatch(draft,slip) {
    const {capacityKg}=Shipyard.active(draft);
    const beforeKg=Freight.loadKg(draft);
    const kept=this.credit(draft.fishMarket,slip,draft.navigation);
    const afterKg=kept ? Freight.loadKg(draft) : beforeKg;
    const limit=capacityKg+1e-6;
    return {kept,beforeKg,afterKg,capacityKg,crossedRating:kept && beforeKg<=limit && afterKg>limit};
  },
  credit(market,slip,navigation=Ledger.state.navigation) {
    if (slip.note) Fishing.addSpecimen(market.log ||= {},slip.species,slip.note);
    if (slip.kept===false || (slip.cargoLoss ?? 0)!==navigation.cargoLoss || navigation.casualty) return false;
    if (!this.lashedFish(market)) delete market.lashed;
    const {species,value}=slip, lot=market.hold[species] ||= {count:0,value:0,kg:0};
    if (slip.lashed) market.lashed={species,kg:slip.kg,...slip.lashed};
    lot.kg+=this.lotKg(species,{count:1,value,kg:slip.kg});
    lot.count++; lot.value+=value;
    return true;
  },
  async restore() {
    const keys=localKeys(this.receiptPrefix);
    if (keys.length) await this.settle(keys);
  },
  async settle(keys) {
    // A landed fish stays on the delivery slip through a reload. Its receipt
    // and hold balance commit together, including when a second tab gets here first.
    const settled=await Ledger.write((draft,store)=>{
      const {fishMarket,archiveId,logbook}=draft;
      const receipts=(fishMarket.receipts || []).filter(key=>readLocal(key)!==null);
      const done=new Map();
      for (const key of keys) {
        const raw=readLocal(key);
        if (raw===null || done.has(key)) continue;
        done.set(key,null);
        if (!receipts.includes(key)) {
          const slip=parseJSON(raw);
          const id=slip?.species, note=slip?.note;
          const valid=typeof id==='string' && id.length>0 && !Object.hasOwn(Object.prototype,id) &&
            Number.isSafeInteger(slip.value) && slip.value>0 &&
            (!note || (Number.isSafeInteger(note.at) && note.at>0 && Object.hasOwn(fishingGrounds,note.ground) &&
              Number.isFinite(note.length) && note.length>0 && Number.isFinite(note.weight) && note.weight>0));
          if (!valid) {
            // Retain the original slip for recovery, outside the pending queue.
            store.put(raw,'rejected-fish:'+key.slice(this.receiptPrefix.length));
            continue;
          }
          // Skip a previous voyage's catch if it landed during restoration. Keep
          // the receipt until localStorage cleanup succeeds, as for credited fish.
          if (slip.archiveId===archiveId) {
            done.set(key,this.creditCatch(draft,slip));
            const log=slip.log;
            // Fish settlement is authoritative even if optional history data is damaged.
            if (log && VoyageLog.validVoyage(log) && log.events.length<=1) VoyageLog.merge(logbook,log);
          }
          receipts.push(key);
        }
      }
      fishMarket.receipts=receipts;
      return done;
    });
    // If the browser denies cleanup, the committed receipt still prevents re-credit.
    for (const key of settled.keys()) removeLocal(key);
    return settled;
  },
  // The buyer pays the blended price for an entire lot. Each successive fish
  // uses the next demand step, including when one boat unloads the whole hold.
  grades:{coast:{home:100,cape:130}, offshore:{home:130,cape:100}},
  stockCap:8, discount:5, recovery:2,
  seasonBonusRate:.35, seasonBonusCap:12,
  seasons:[
    {port:'home',grade:'coast'}, {port:'cape',grade:'offshore'},
    {port:'home',grade:'coast'}, {port:'cape',grade:'offshore'},
  ],
  // A lot left by an older build can name a fish this build no longer lists. It still
  // sells, at the offshore rate, instead of taking the whole market panel down with it.
  grade(id) { return Fishing.species.find(f=>f.id===id)?.grounds.coast ? 'coast' : 'offshore'; },
  supply(draft,portId,grade) {
    const stock=draft.fishMarket.stock?.[portId]?.[grade];
    return stock ? Math.max(0,stock.count-(harbourTrip(draft).count-(stock.trip ?? 0))*this.recovery) : 0;
  },
  rate(draft,portId,grade) {
    return this.grades[grade][portId]-this.discount*this.supply(draft,portId,grade);
  },
  bid(draft,portId,grade,lot) {
    const stock=this.supply(draft,portId,grade), firstRate=this.rate(draft,portId,grade);
    const steps=Math.min(lot.count,this.stockCap-stock);
    let totalRate=(lot.count-steps)*(this.grades[grade][portId]-this.stockCap*this.discount);
    for (let i=0;i<steps;i++) totalRate+=firstRate-i*this.discount;
    return Math.round(lot.value*(totalRate/lot.count)/100);
  },
  season(draft) {
    const trips=harbourTrip(draft).count, index=Math.floor(trips/tripsPerSeason);
    return {...this.seasons[index%this.seasons.length],index,left:tripsPerSeason-trips%tripsPerSeason};
  },
  seasonQuote(draft,season,grade,lot) {
    if (grade!==season.grade || draft.fishMarket.lastTripSeasonSale>=season.index) return null;
    const count=Math.min(lot.count,this.stockCap-this.supply(draft,season.port,grade));
    if (count<=0) return null;
    const bonus=Math.min(this.seasonBonusCap,Math.round(lot.value*count/lot.count*this.seasonBonusRate));
    return bonus ? {period:season.index,count,bonus} : null;
  },
  wanted(draft,portId) {
    const ask=wantedFish(this.season(draft).index,portId);
    return draft.fishMarket.wantedServed?.[portId]===ask.season ? null : ask;
  },
  wantedPay(draft,portId,ask,lot) {
    return this.bid(draft,portId,this.grade(ask.species),{count:1,value:lot.value/lot.count})+ask.bonus;
  },
  bringWanted(portId,ask,pay) {
    return Ledger.change(draft=>{
      requireHarbour(portId);
      const market=draft.fishMarket, lot=market.hold[ask.species], now=this.wanted(draft,portId);
      if (!lot || now?.species!==ask.species || now.season!==ask.season || this.reservation(market)?.id===ask.species ||
          this.wantedPay(draft,portId,ask,lot)!==pay) throw Error(t('fish-sales','changedPrice'));
      this.take(market,ask.species,1,Math.round(lot.value/lot.count));
      Treasury.post(draft,pay,original('entryWanted'));
      (market.wantedServed ||= {})[portId]=ask.season;
      return marketText('wantedPaid',{silver:pay});
    });
  },
  terms(draft,portId,recipe) {
    if (recipe.species) {
      const rate=this.rate(draft,portId,this.grade(recipe.species));
      return {rate,bonus:Math.round(recipe.bonus*rate/100)};
    }
    const rate=Math.round((this.rate(draft,portId,'coast')+this.rate(draft,portId,'offshore'))/2);
    return {rate,bonus:recipe.bonus};
  },
  contract(order,recipe) { return order.terms || {rate:100,bonus:recipe.bonus}; },
  mealValue(item,terms) { return Math.round(item.value*terms.rate/100)+terms.bonus; },
  buy(id,portId,packs=1) {
    const bait=Fishing.baits.find(b=>b.id===id && b.method==='float');
    const rod=Fishing.rods.find(r=>r.id===id && r.price);
    return Ledger.change(draft=>{
      requireHarbour(portId);
      const market=draft.fishMarket;
      if (bait && !baitPackCounts.includes(packs)) throw Error(t('provisions','tackleChooseQuantity'));
      const price=bait ? bait.packPrice*packs : rod.price;
      if (rod && market.rods.includes(id)) throw Error(t('provisions','tackleDuplicateRod'));
      Treasury.post(draft,-price,original('entryBought',{gear:(bait || rod).name}));
      if (bait) {
        const count=packs*this.packSize;
        market.bait[id]+=count;
        return t('provisions','tackleBoughtBait',{count,aboard:market.bait[id]});
      }
      market.rods.push(id);
    });
  },
  reservation(market) {
    const recipe=market.order && this.menu.find(r=>r.id===market.order.recipe);
    if (!recipe) return null;
    const id=recipe.species || this.ingredients(recipe,market.hold)?.id;
    return id ? {id,quantity:recipe.quantity} : null;
  },
  sell(id,lot,offer,portId,seasonOffer) {
    return Ledger.change(draft=>{
      requireHarbour(portId);
      const market=draft.fishMarket, current=market.hold[id], grade=this.grade(id);
      if (this.reservation(market)?.id===id) throw Error(t('fish-sales','reservedError'));
      if (!current || current.count!==lot.count || current.value!==lot.value || this.bid(draft,portId,grade,current)!==offer)
        throw new Error(t('fish-sales','changedPrice'));
      let bonus=0;
      if (seasonOffer) {
        const season=this.season(draft), quote=this.seasonQuote(draft,season,grade,current);
        if (season.port!==portId || !quote || quote.period!==seasonOffer.period ||
            quote.bonus!==seasonOffer.bonus || quote.count!==seasonOffer.count)
          throw Error(t('fish-sales','changedSeason'));
        bonus=quote.bonus;
        market.lastTripSeasonSale=quote.period;
        market.seasonSales=(market.seasonSales || 0)+1;
      }
      const count=Math.min(this.stockCap,this.supply(draft,portId,grade)+current.count);
      const firstSale=!Object.keys(market.stock || {}).length;
      const ports=market.stock ||= {}, stock=ports[portId] ||= {};
      stock[grade]={trip:harbourTrip(draft).count,count};
      Treasury.post(draft,offer+bonus,original(bonus?'entrySeasonal':'entrySold'));
      delete market.hold[id];
      return (bonus ? t('fish-sales','soldSeason',{total:offer+bonus,bonus}) : t('fish-sales','sold',{total:offer}))+
        (firstSale ? t('fish-sales','firstSale') : '');
    });
  },
  servedThisTrip(account,portId) {
    return account.fishMarket.mealTrips?.[portId]===harbourTrip(account).count;
  },
  accept(recipe,portId,offer) {
    return Ledger.change(draft=>{
      const port=requireHarbour(portId), market=draft.fishMarket;
      if (market.order) throw Error(marketText('duplicateOrder'));
      if (this.servedThisTrip(draft,portId)) throw Error(marketText('alreadyServed'));
      const terms=this.terms(draft,portId,recipe);
      if (terms.bonus!==offer.bonus || terms.rate!==offer.rate) throw Error(marketText('changedOrder'));
      market.order={recipe:recipe.id,port:port.id,place:port.name,terms,
        ticket:randomId()};
    });
  },
  ingredients(recipe,hold) {
    const entries=Object.entries(hold).filter(([id,lot])=>(!recipe.species || id===recipe.species) && lot.count>=recipe.quantity);
    // The daily soup takes the least valuable fish in the hold.
    entries.sort(([,a],[,b])=>a.value/a.count-b.value/b.count);
    if (!entries.length) return null;
    const [id,lot]=entries[0];
    return {id,value:Math.round(lot.value*recipe.quantity/lot.count)};
  },
  firstSoupOffer(account,portId) {
    const market=account.fishMarket;
    if (!HARBOURS.some(port=>port.id===portId) || market.order ||
        market.ordersCompleted || Object.keys(market.lastDish || {}).length) return null;
    const recipe=this.menu.find(item=>item.id==='soup'), fish=this.ingredients(recipe,market.hold);
    return fish && {id:fish.id, quote:this.mealValue(fish,this.terms(account,portId,recipe))};
  },
  finish(ticket,deliver,quotedFish) {
    return Ledger.change(draft=>{
      const market=draft.fishMarket, order=market.order;
      if (!order || order.ticket!==ticket) throw Error(marketText('orderClosed'));
      requireHarbour(order.port);
      if (deliver) {
        if (this.servedThisTrip(draft,order.port)) throw Error(marketText('alreadyServed'));
        const recipe=this.menu.find(entry=>entry.id===order.recipe);
        const item=this.ingredients(recipe,market.hold);
        if (!item) throw Error(marketText('orderMissingFish'));
        if (item.id!==quotedFish.id || item.value!==quotedFish.value) throw Error(marketText('orderChangedFish'));
        const terms=this.contract(order,recipe);
        this.take(market,item.id,recipe.quantity,item.value);
        const fish=Fishing.species.find(f=>f.id===item.id);
        const dish=recipe.id==='soup'?original('recordedSoup',{fish:fish?.name ?? fishSalesOriginal.unlisted}):recipe.name;
        const receipt=Treasury.settle(draft,this.mealValue(item,terms),original('entryRestaurant',{dish}),{advancesContract:false});
        (market.mealTrips ||= {})[order.port]=harbourTrip(draft).count;
        (market.lastDish ||= {})[order.port]=dish;
        market.ordersCompleted=(market.ordersCompleted || 0)+1;
        market.order=null;
        return marketText(receipt.withheld?'receiptWithLoan':'receipt',{...receipt,dish:restaurantDishName(dish)});
      }
      market.order=null;
    });
  },
  render(root,desk) {
    const {fishMarket:market,coins}=Ledger.state, port=harbourAt(), portId=port?.id;
    const el=(tag,text='',cls='')=>{
      const node=document.createElement(tag); node.textContent=text;
      if (cls) node.className=cls;
      return node;
    };
    const group=(title,icon,kind)=>{
      const section=el('section','','market-group market-'+kind);
      const heading=el('h3'); heading.append(officeIcon(icon),title);
      const list=el('div','','port-list'); section.append(heading,list); root.append(section); return list;
    };
    const row=(list,title,detail)=>{
      const line=el('div','','port-row market-row'), copy=el('div','','port-copy');
      copy.append(el('strong',title),el('small',detail)); line.append(copy); list.append(line);
      return line;
    };
    const button=(line,label,act,disabled,id,message)=>{
      const btn=el('button',label); btn.type='button'; btn.disabled=disabled; btn.id=id;
      btn.onclick=()=>PortOffice.run(act, message);
      line.append(btn); return btn;
    };
    const species=id=>Fishing.species.find(f=>f.id===id);
    const fishName=id=>{const fish=species(id); return fish ? catalogueFishName(fish) : marketText('unlisted');};
    const portName=id=>marketText('port-'+id);
    if (!port) root.append(el('p',marketText('offshore'),'office-offshore'));
    if (desk==='market') {
      const ask=port && this.wanted(Ledger.state,portId);
      if (ask) {
        const fish=species(ask.species), lot=market.hold[ask.species], held=this.reservation(market)?.id===ask.species;
        const list=group(marketText('wantedHeading'),'fish','wanted'), either=values=>values.join(marketText('wantedJoin'));
        const line=row(list,fishName(fish.id),marketText('wantedNote',{habitat:habitatNote(fish),
          sea:journalChoice('ground',ask.ground,fishingGrounds[ask.ground].name),
          when:either(fish.periods.map(id=>journalChoice('period',id,fishingPeriods[id]))),
          sky:either(fish.weather.map(id=>journalChoice('weather',id,fishingWeathers[id])))}));
        const pay=lot && this.wantedPay(Ledger.state,portId,ask,lot);
        line.querySelector('.port-copy').append(el('small',lot ? marketText('wantedAboard',{silver:pay}) :
          marketText('wantedBonus',{bonus:ask.bonus,left:this.season(Ledger.state).left}),'market-pay'));
        const water=SeaRegions.places.find(place=>place.id===ask.ground);
        if (lot) button(line,marketText('wantedHand'),()=>this.bringWanted(portId,ask,pay),held,'market-wanted');
        else if (water) button(line,marketText('wantedMark'),()=>PortOffice.mark(water),false,'market-wanted-mark');
      }
      const recipes=group(marketText('restaurant'),'soup','menu');
      const eclipse=port && nextEclipse(S.wt,Weather.hour);
      if (eclipse && eclipse.days<=3 && eclipse.kind!=='partial')
        recipes.before(el('p',marketText(eclipse.kind==='solar'?'sunTalk':'moonTalk'),'market-explain'));
      if (port) {
        // A dark tower is worth a mark on the chart. Once it burns, the talk is only talk.
        const talk=el('div','','port-row market-row');
        talk.append(el('p',marketText(keepersTower.lit?'towerLitTalk':'towerDarkTalk'),'market-explain'));
        if (!keepersTower.lit) button(talk,marketText('wantedMark'),()=>PortOffice.mark(keepersMark),false,'market-tower-mark');
        recipes.before(talk);
      }
      const lastDish=market.lastDish?.[portId];
      if (lastDish) recipes.before(el('p',marketText('lastDish',{dish:restaurantDishName(lastDish)}),'market-served'));
      if (market.order) {
        const order=market.order, recipe=this.menu.find(entry=>entry.id===order.recipe);
        const terms=this.contract(order,recipe), item=this.ingredients(recipe,market.hold);
        const fish=species(recipe.species);
        const remaining=recipe.quantity-(market.hold[recipe.species]?.count || 0);
        const need=fish?marketText('needFish',{count:remaining,fish:fishName(fish.id)})+' '+habitatNote(fish):marketText('needSmall');
        const detail=item?marketText('orderFish',{count:recipe.quantity,fish:fishName(item.id),silver:this.mealValue(item,terms)}):need;
        const line=row(recipes,recipeName(recipe),detail);
        line.classList.add('market-active-order');
        line.querySelector('.port-copy').append(el('small',marketText('orderPay',{port:portName(order.port),bonus:terms.bonus}),'market-pay'));
        const actions=el('div','','market-actions'); line.append(actions);
        button(actions,marketText('handFish'),()=>this.finish(order.ticket,true,item),!item || portId!==order.port,'market-deliver');
        button(actions,marketText('cancelOrder'),()=>this.finish(order.ticket,false),portId!==order.port,'market-cancel',marketText('cancelReceipt'));
      } else if (port && this.servedThisTrip(Ledger.state,portId)) {
        recipes.append(el('p',marketText('servedTrip')));
      } else {
        // When the hold could supply several dishes, show the matching house specialty before the all-fish soup.
        const choices=this.menu.map(recipe=>({recipe,item:this.ingredients(recipe,market.hold)}));
        choices.sort((a,b)=>(b.item?b.recipe.quantity:0)-(a.item?a.recipe.quantity:0));
        for (const {recipe,item} of choices) {
          const terms=port && this.terms(Ledger.state,portId,recipe);
          const detail=item?marketText('fishInHold',{count:recipe.quantity,fish:fishName(item.id)}):marketText('request-'+recipe.id);
          const line=row(recipes,recipeName(recipe),detail);
          const pay=terms?(item?marketText('payWithFish',{silver:this.mealValue(item,terms)}):marketText('payReward',terms)):marketText('askInPort');
          line.querySelector('.port-copy').append(el('small',pay,'market-pay'));
          button(line,marketText(item?'reserveFish':'fetchFish'),()=>this.accept(recipe,portId,terms),!port,'market-order-'+recipe.id,
            marketText(item?'reservedToday':'accepted'));
        }
      }
      if (port) {
        const board=market.hearth?.[portId], hearth=group(marketText('kitchen'),'soup','hearth');
        const favorite=Galley.favorite(portId);
        const tea=market.hearth?.cape?.teaForSister;
        const sister=Galley.sisterAt(portId,Ledger.state);
        if (sister) root.prepend(hearth.parentElement);
        const family=sister?marketText('mabelWaiting'):
          tea && portId==='home'?marketText('maidsTea',{fish:savedFishName(tea)}):
          board?.teaForSister?marketText('sistersMenu',{fish:savedFishName(tea)}):'';
        const chalk=board?.signature?marketText('signature',{dish:serviceRecord(favorite),fish:savedFishName(board.signature)}):
          board && !family?marketText('cookRemembers',{dish:serviceRecord(board.dish),fish:savedFishName(board.fish)}):'';
        const note=[family,chalk].filter(Boolean).join(' ') || marketText('hearthInvitation');
        const line=row(hearth,marketText('hearthTitle'),note), enter=el('button',marketText('hearthAction'));
        enter.id='galley-open'; enter.type='button'; enter.onclick=()=>Galley.open(port); line.append(enter);
      }
      return;
    }
    if (desk==='fishhold') {
      const hold=group(t('fish-sales','hold'),'fish','hold');
      const gradeName=id=>t('fish-sales','grade-'+id);
      const order=market.order, reserved=this.reservation(market), soupOffer=this.firstSoupOffer(Ledger.state,portId);
      const season=this.season(Ledger.state), buyer=HARBOURS.find(h=>h.id===season.port);
      const seasonIndex=season.index%this.seasons.length, seasonName=t('fish-sales','season-'+seasonIndex);
      const usedSeason=market.lastTripSeasonSale>=season.index;
      const demand=this.stockCap-this.supply(Ledger.state,buyer.id,season.grade);
      if (reserved && market.hold[reserved.id]) {
        hold.append(el('p',t('fish-sales','reservedLot',{port:portName(order.port),count:reserved.quantity,fish:fishName(reserved.id)}),'market-promise'));
      }
      if (!Object.keys(market.hold).length) hold.append(el('p',t('fish-sales','empty')));
      for (const [id,lot] of Object.entries(market.hold)) {
        const grade=this.grade(id);
        const prices=HARBOURS.map(h=>t('fish-sales','priceAtPort',{port:portName(h.id),silver:this.bid(Ledger.state,h.id,grade,lot)}));
        const hint=soupOffer?.id===id ? t('fish-sales','soupQuote',{silver:soupOffer.quote}) : '';
        const line=row(hold,t('fish-sales','lotTitle',{fish:fishName(id),count:lot.count,grade:gradeName(grade)}),
          t('fish-sales','lotPrice',{prices:prices.join(t('fish-sales','priceSeparator')),hint}));
        const offer=port && this.bid(Ledger.state,portId,grade,lot);
        const promised=reserved?.id===id;
        if (promised) {
          const go=el('button',portId===order.port ? t('fish-sales','deliverFish') : t('fish-sales','viewOrder'));
          go.type='button'; go.dataset.officeKey='meal-promise';
          go.onclick=()=>{
            PortOffice.visit('market');
            const handover=byId('market-deliver');
            (handover.disabled ? byId('market-cancel') : handover).focus();
            handover.scrollIntoView({block:'nearest'});
          };
          line.append(go);
          continue;
        }
        const seasonal=this.seasonQuote(Ledger.state,season,grade,lot);
        let actions=line;
        if (seasonal) {
          const total=this.bid(Ledger.state,buyer.id,grade,lot)+seasonal.bonus;
          if (buyer===port) {
            line.classList.add('market-season-row');
            line.querySelector('.port-copy').append(el('small',t('fish-sales','seasonExtra',{bonus:seasonal.bonus})));
            actions=el('div','','market-actions'); line.append(actions);
            button(actions,t('fish-sales','sellSeason',{total}),()=>this.sell(id,lot,offer,portId,seasonal),false,'market-season-sell-'+id);
          } else line.querySelector('.port-copy').append(el('small',t('fish-sales','otherSeasonPrice',{port:portName(buyer.id),total,bonus:seasonal.bonus})));
        }
        const regular=button(actions,port ? t('fish-sales','sell',{offer}) : t('fish-sales','dockToSell'),
          ()=>this.sell(id,lot,offer,portId),!port,'market-sell-'+id);
        if (actions!==line) regular.className='office-secondary';
        const portions=baitPortionsForCatch(id);
        if (portions) {
          const quote={id,archiveId:Ledger.state.archiveId,...lot};
          const cut=()=>Ledger.change(draft=>cutCatchForBait(draft,quote,this.reservation(draft.fishMarket)?.id));
          button(actions,t('fish-sales','cutBait',{portions}),cut,false,'market-cut-'+id).className='office-secondary';
        }
      }
      const quotes=el('table','','market-quotes');
      quotes.setAttribute('aria-label',t('fish-sales','rateDescription'));
      const header=quotes.createTHead().insertRow();
      for (const label of [t('fish-sales','rateHeading'),...Object.keys(this.grades).map(gradeName)]) {
        const th=el('th',label); th.scope='col'; header.append(th);
      }
      const body=quotes.createTBody();
      for (const harbour of HARBOURS) {
        const tr=body.insertRow(), th=el('th',harbour===port ? t('fish-sales','here',{port:portName(harbour.id)}) : portName(harbour.id)); th.scope='row'; tr.append(th);
        for (const grade of Object.keys(this.grades)) {
          const rate=this.rate(Ledger.state,harbour.id,grade), cell=tr.insertCell();
          cell.textContent=rate+'%';
          if (HARBOURS.every(h=>h===harbour || this.rate(Ledger.state,h.id,grade)<rate)) cell.className='market-best';
          if (!usedSeason && harbour===buyer && grade===season.grade) cell.dataset.season=seasonName;
        }
      }
      const board=group(t('fish-sales','bothPorts'),'route','board');
      const demandNote=usedSeason ? t('fish-sales','bonusUsed') : demand>0 ? t('fish-sales','demand',{count:demand}) : t('fish-sales','fullBuyer');
      const marketWindow=row(board,t('fish-sales','window',{season:seasonName,port:portName(buyer.id),grade:gradeName(season.grade)}),
        t('fish-sales','windowDetail',{reason:t('fish-sales','reason-'+seasonIndex),demand:demandNote,left:season.left}));
      marketWindow.classList.add('market-season');
      if (!usedSeason && demand>0 && buyer!==port) {
        const nav=courseTo(buyer);
        marketWindow.querySelector('.port-copy').append(el('small',t('fish-sales','buyerDistance',{distance:distanceText(nav.range,2)})));
        const mark=el('button',t('fish-sales','markBuyer'),'office-secondary');
        mark.id='market-season-route'; mark.type='button'; mark.onclick=()=>PortOffice.mark(buyer); marketWindow.append(mark);
      }
      board.append(quotes);
      const quoteNotes=[];
      for (const recipe of this.menu) {
        const order=market.order;
        if (order && order.recipe!==recipe.id) continue;
        const terms=order?this.contract(order,recipe):port && this.terms(Ledger.state,portId,recipe);
        if (terms) quoteNotes.push(t('fish-sales',order?'contractedQuote':'restaurantQuote',{dish:recipeName(recipe),rate:terms.rate,bonus:terms.bonus}));
      }
      if (quoteNotes.length) board.append(el('p',t('fish-sales','restaurantPrices',{offers:quoteNotes.join(t('fish-sales','restaurantSeparator'))}),'market-explain'));
      const rules=el('details','','market-rules'), summary=el('summary',t('fish-sales','rules'));
      summary.dataset.officeKey='market-rules';
      rules.append(summary,el('p',t('fish-sales','bonusRule',{rate:Math.round(100*this.seasonBonusRate),cap:this.seasonBonusCap}),'market-explain'),
        el('p',t('fish-sales','ratesRule',{discount:this.discount,stockCap:this.stockCap,recovery:this.recovery,trips:tripsPerSeason}),'market-explain'));
      board.append(rules);
      return;
    }
    const lang=t('port-office','tag');
    const shop=group(t('provisions','tackleTitle'),'store','shop');
    shop.previousElementSibling.lang=lang;
    const shelf=(list,selected,key,caption,detail)=>{
      const item=list.find(x=>x.id===selected), select=el('select');
      select.lang=lang;
      select.setAttribute('aria-label',caption);
      for (const entry of list) {
        const option=new Option(gearName(entry),entry.id);
        option.lang=lang;
        select.add(option);
      }
      select.value=selected; select.id='market-'+key;
      const line=row(shop,'',detail(item));
      const note=line.querySelector('.port-copy small');
      note.lang=lang;
      const label=el('label',caption); label.htmlFor=select.id; label.lang=lang;
      const field=el('span','','market-field'); field.append(officeIcon(item.price?'rod':'bait'),label);
      line.querySelector('strong').replaceChildren(field,select);
      select.onchange=()=>{this[key]=select.value; PortOffice.refresh();};
      const owned=item.price && market.rods.includes(item.id);
      const packs=item.packPrice===undefined ? 1 : this.selectedBaitPacks;
      if (item.packPrice!==undefined) {
        const qty=el('select'), qtyLabel=el('label',t('provisions','tackleQuantity'),'market-field');
        qty.id=qtyLabel.htmlFor='market-bait-quantity';
        qty.lang=qtyLabel.lang=lang;
        for (const n of baitPackCounts) qty.add(new Option(String(n*this.packSize),String(n)));
        qty.value=String(packs);
        qty.onchange=()=>{this.selectedBaitPacks=Number(qty.value); PortOffice.refresh();};
        note.before(qtyLabel,qty);
      }
      const price=item.price ?? item.packPrice*packs;
      const purchase=button(line,owned?t('provisions','tackleOwned'):t('provisions','shopBuy',{silver:price}),()=>this.buy(item.id,portId,packs),
        !port || coins<price || !!owned,'market-buy-'+key,item.price ? t('provisions','tackleBoughtRod',{item:gearName(item)}) : undefined);
      purchase.lang=lang;
      if (port && item.packPrice!==undefined && coins<price) {
        const shortfall=el('span',t('provisions','purchaseShortfall',{silver:price-coins}));
        shortfall.id='market-bait-purchase-shortfall';
        shortfall.lang=lang;
        note.append(' · ',shortfall);
        purchase.setAttribute('aria-describedby',shortfall.id);
      }
    };
    shelf(Fishing.baits.filter(b=>b.method==='float'),this.selectedBait,'selectedBait',t('provisions','tackleBait'),
      b=>t('provisions','tackleBaitPack',{pack:this.packSize,aboard:market.bait[b.id]}));
    shelf(Fishing.rods.filter(r=>r.price),this.selectedRod,'selectedRod',t('provisions','tackleRod'),r=>journalChoice('rodNote',r.id,r.note));
  }
};

// The stove borrows a fish from the hold only when the player serves it.

export { FishMarket };
