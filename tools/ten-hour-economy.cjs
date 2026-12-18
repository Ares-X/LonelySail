'use strict';
// #209: controlled CPU policy model. Wallets are production transactions;
// passages/cast decisions are timed scenarios, not real-player or sea-physics logs.
const assert=require('node:assert/strict');
const {sourceHost,memoryAccount,workshop,checkTransactions}=require('./first-hour-economy.cjs');

const hours=10, minute=60, hour=60*minute, horizon=hours*hour;
const policies={
  fishing:{actions:['fish'],boatFactor:[.60,.83],catchRate:.65,cast:[58,113],parts:['helm','hull','rig'],boats:['junk'],dyes:false},
  freight:{actions:['glass'],boatFactor:[.58,.87],catchRate:0,cast:[],parts:['rig','hull','helm'],boats:['junk','catamaran','black-pearl'],dyes:false},
  wandering:{actions:['fish','salvage','glass','pause'],boatFactor:[.39,.73],catchRate:.35,cast:[85,158],parts:['helm','hull'],maxPart:1,boats:['junk'],dyes:true},
  money:{actions:['earning'],boatFactor:[.58,.87],catchRate:0,cast:[],parts:['rig','hull','helm'],boats:['junk','catamaran','black-pearl'],dyes:false}
};
const seedCount=()=>Number(process.argv.find(arg=>arg.startsWith('--seeds='))?.slice(8)??200);
const quantile=(values,p)=>[...values].sort((a,b)=>a-b)[Math.floor((values.length-1)*p)];
const round=n=>Math.round(n*100)/100;
const distrib=values=>Object.fromEntries([.1,.5,.9].map(p=>['p'+p*100,round(quantile(values,p))]));

function wishList(e,policy){
  const {Ledger,Shipyard,Boat,FLEET_SPECS}=e;
  const state=Ledger.state, ship=Boat.ship, fit=Shipyard.fit(ship.id), items=[];
  for (const part of policy.parts){
    const price=Shipyard.fittingPrice(ship,part,fit[part]);
    if(price>0&&fit[part]<(policy.maxPart??Infinity))items.push({kind:'fit',id:part,key:'fit:'+ship.id+':'+part,price});
  }
  for(const id of policy.boats)if(!state.fleet.owned[id]){
    const next=FLEET_SPECS.find(s=>s.id===id);
    const block=Shipyard.berthBlock(next,state);
    items.push({kind:'ship',id,key:'ship:'+id,price:Shipyard.unlockStatus(next,state).activePrice,block});
  }
  if(policy.dyes)for(const id of ['indigo','madder'])if(!fit.wardrobe.includes(id))
    items.push({kind:'dye',id,key:'dye:'+ship.id+':'+id,price:Shipyard.dyes[id].price});
  return items;
}

async function simulate(e,key,seed,followUp=false) {
  const {AccountSchema,Ledger,Shipyard,FishMarket,Freight,ShoreSalvage,Provisions,Boat,Weather,S,Globe,
    HARBOURS,chartLeg,lerp,mulberry32,fishingSpecies,feedingWeight,fishingConditions,pickFeedingFish,
    FLEET_SPECS,VoyageSurvival,PROVISIONS_ITEMS,harbourTrip,advanceHarbourTrip,harbourAt}=e;
  const rng=Object.fromEntries(['policy','sail','fish','repair','salvage','cargo'].map((name,i)=>
    [name,mulberry32((seed^Math.imul(i+1,0x9e3779b9))>>>0)]));
  const n=(which,lo,hi)=>lerp(lo,hi,rng[which]());
  const policy=policies[key], state=AccountSchema.fresh(), flush=memoryAccount(e,state), book=()=>Ledger.state;
  const home=HARBOURS.find(p=>p.id==='home'),cape=HARBOURS.find(p=>p.id==='cape');
  const other=()=>port===home?cape:home, range=(a,b)=>chartLeg(a.x,a.z,b.x,b.z).range;
  const setPoint=p=>{site=p;Boat.x=p.x;Boat.z=p.z;};
  Object.assign(Boat,{ship:FLEET_SPECS[0],x:home.x,z:home.z,u:0,v:0,heading:0,roll:0,ground:0});
  e.setUnderway(true);
  Object.assign(VoyageSurvival,{epoch:0,flood:0,canAct:true,berth:home.id});
  Object.assign(Freight,{voyage:null,sinceSave:0,saving:false,lostCargoId:null,weighedAccount:null});
  Object.assign(ShoreSalvage,{busy:false,card:null,lift:null,floatingBox:null});
  Object.assign(Provisions,{repair:null,repairButton:{},mealButton:{},repairCard:{},repairCancel:{},repairText:{}});
  let t=0, port=home, site=home, onDock=true,nextMark=hour,catches=0,supplyCoins=0,repairCoins=0,assetCoins=0,
    oneTime=0,holdSales=0,limit=horizon,follow=null;
  const samples=[], events=[], freightRates={}, actionCount={}, sold={};
  const note=(group,id,before,more={})=>{
    const delta=book().coins-before;
    events.push({t:round(t),group,id,ship:Boat.ship.id,port:port.id,delta,...more});
    return delta;
  };
  const desires=()=>wishList(e,policy);
  function snap() {
    const current=book(), wanted=desires(), net=current.finance.income-current.finance.expense;
    const affordable=wanted.filter(item=>current.coins>=item.price),atCounter=onDock?affordable.filter(item=>!item.block):null;
    return {cash:current.coins,assetCoins,supplyCoins,repairCoins,oneTime,ongoing:net+assetCoins-oneTime,
      port:onDock?port.id:null,wanted:wanted.map(({key,price})=>({key,price})),atCounter:atCounter?.length??null,canFund:affordable.length,
      ship:Boat.ship.id,trips:harbourTrip(current).count,financeTurns:current.finance.turn,holdKg:round(FishMarket.holdKg(current.fishMarket))};
  }
  const weather=()=>{Weather.hour=(6.52+t/60)%24;S.simT=S.t=t;Weather.cur={storm:0,rain:0,fogA:0,wind:7,cloud:.18};};
  weather();
  function wait(seconds){
    assert.ok(seconds>0);
    const end=t+seconds;
    while(nextMark<end && nextMark<=limit){
      const value=snap();
      if(nextMark<=horizon)samples.push(value);
      if(follow && nextMark>=horizon)follow.hours.push({hour:nextMark/hour,actualPort:harbourAt()?.id??null,...value});
      nextMark+=hour;
    }
    t=end;weather();return t<=limit;
  }
  async function touchTrip(berth) {
    const {x,z}=site, old=harbourTrip(book());
    if(advanceHarbourTrip(old,x,z,berth)===old)return;
    await Ledger.change(draft=>{
      draft.navigation.tradeTrip=advanceHarbourTrip(harbourTrip(draft),x,z,berth);
    });
  }
  function station(){
    const to=other(),leg=chartLeg(port.x,port.z,to.x,to.z),f=920/leg.range;
    return {x:lerp(port.x,leg.x,f),z:lerp(port.z,leg.z,f)};
  }
  async function cruise(to,cargo=false,arrival=false){
    const from=site, length=range(from,to), fit=Shipyard.fit(Boat.ship.id);
    const planned=Boat.ship.hullSpeed*n('sail',...policy.boatFactor);
    // Rig raises force, not hull limiting speed; the chord model intentionally
    // does not convert the 12% force into an invented speed benefit.
    const speed=planned*(1-.003*Math.max(0,70-fit.condition));
    const elapsed=Math.max(15,length/speed),steps=Math.ceil(elapsed/90),dt=elapsed/steps;
    onDock=false;
    for(let i=1;i<=steps;i++){
      if(!wait(dt))return false;
      const q=i/steps;setPoint({x:from.x+Globe.dx(to.x-from.x)*q,z:lerp(from.z,to.z,q)});
      await touchTrip(null);
      if(cargo){
        Boat.roll=n('cargo',0,key==='wandering'?.43:.26);
        const crest=key==='wandering'&&rng.cargo()<.03?n('cargo',.70,1.26):.2;
        Freight.update(dt,crest);await flush();
      }
    }
    setPoint(to);Boat.u=Boat.v=Boat.roll=0;
    if(arrival){port=to;onDock=true;await touchTrip(to.id);}
    return true;
  }
  async function cast(){
    const bait='shrimp';
    if(!book().fishMarket.bait[bait])return true;
    const bed=e.fishingBedAt(site);
    assert.notEqual(bed.kind,'dry','ordinary policy cast must place the hook origin in water');
    if(!wait(n('fish',...policy.cast)))return false;
    await Ledger.change(d=>{d.fishMarket.bait[bait]--;});
    if(rng.fish()>policy.catchRate)return true;
    const ground=e.fishingGroundAt(site).id,conditions=fishingConditions();
    const species=pickFeedingFish(s=>s.trophy||!s.food.includes(bait)?0:feedingWeight(s,ground,conditions),rng.fish,fishingSpecies);
    if(species){
      const length=n('fish',...species.length),kg=species.mass*length**3;
      assert.ok(kg<14,'this ordinary-fishing arm must not simulate a forced trophy');
      await FishMarket.recordCatch('ten-hour-'+catches++,{species,weight:kg},null,true);
    }
    return true;
  }
  async function fishTrip(){
    const bait='shrimp',stock=book().fishMarket.bait[bait];
    if(stock<4){
      const item=e.fishingBaits.find(b=>b.id===bait);
      if(book().coins>=item.packPrice){
        const before=book().coins;await FishMarket.buy(bait,port.id);supplyCoins-=note('purchase','bait',before);
      }else if(!stock)return earnedFreight('mail');
    }
    const here=port,p=station();
    if(!await cruise(p))return false;
    for(let i=0;i<4;i++)if(!await cast())return false;
    if(!await cruise(here,false,true) || !wait(65))return false;
    // Same authentic once-per-trip limit, with the unchanged prices and ingredients.
    if(key==='fishing' && !FishMarket.servedThisTrip(book(),port.id)){
      const recipe=FishMarket.menu[0],terms=FishMarket.terms(book(),port.id,recipe);
      const fish=FishMarket.ingredients(recipe,book().fishMarket.hold);
      if(fish){
        const before=book().coins;
        await FishMarket.accept(recipe,port.id,terms);
        await FishMarket.finish(book().fishMarket.order.ticket,true,fish);
        note('revenue','soup',before);
      }
    }
    for(const [id,lot] of Object.entries(book().fishMarket.hold)){
      const before=book().coins,grade=FishMarket.grade(id),season=FishMarket.season(book());
      const premium=season.port===port.id?FishMarket.seasonQuote(book(),season,grade,lot):null;
      await FishMarket.sell(id,lot,FishMarket.bid(book(),port.id,grade,lot),port.id,premium);
      holdSales+=note('revenue','fish',before);sold[id]=(sold[id]||0)+lot.count;
    }
    return true;
  }
  async function earnedFreight(mode){
    const at=t,from=port,to=other(),ship=Boat.ship.id,previous=book();
    await Freight.start(mode);
    const cargo=book().freight.cargo;
    if(mode==='offshore'){
      const transfer=Freight.nextMark(cargo);
      assert.notEqual(e.fishingBedAt(transfer).kind,'dry','the real transfer mark must be on water');
      if(!await cruise(transfer,true) || !wait(35))return false;
      await Freight.recordWaypoint(cargo);
    }
    if(!await cruise(to,true,true) || !wait(75))return false;
    const before=book().coins,expected=Freight.payment(Freight.current(),book());
    await Freight.deliver(cargo.id);
    const extra=mode==='glass'&&to===cape&&!previous.freight.lensInstalled&&book().freight.lensInstalled?Freight.firstLightBonus:
      mode==='offshore'&&!previous.freight.voyages.offshore?expected:0;
    oneTime+=extra;
    const actual=note('revenue',mode,before,{oneTime:extra});
    if(!extra || mode==='glass'){
      const stats=freightRates[ship+':'+mode] ||= {gross:0,time:0,trips:0};
      stats.gross+=actual-extra; stats.time+=t-at; stats.trips++;
    }
    return true;
  }
  async function salvage(){
    const count=book().salvage.landed, mark=ShoreSalvage.point(count);
    if(!await cruise(mark)||!wait(n('salvage',65,160)))return false;
    const on=ShoreSalvage.point(count);setPoint({x:on.x+Boat.ship.beam,z:on.z});
    const fix=ShoreSalvage.fix(count);assert.ok(fix.alongside&&fix.slow);
    await ShoreSalvage.hook(fix.side);
    assert.equal(book().salvage.aboard,true);
    const to=range(home,site)<range(cape,site)?home:cape;
    if(!await cruise(to,false,true)||!wait(55))return false;
    const souvenir=ShoreSalvage.find(count),giveBack=to.id===souvenir.owner&&rng.salvage()<.5;
    const before=book().coins;await ShoreSalvage.land(count,to.id,giveBack);
    const gain=note('revenue',giveBack?'return-salvage':'salvage',before);
    if(count===0)oneTime+=gain;
    return true;
  }
  async function upkeep(){
    const ship=Boat.ship;
    if(rng.repair()<(key==='wandering'?.33:.085)){
      await Shipyard.strike(ship.id,n('repair',2.3,4.4));await flush();
    }
    const fit=Shipyard.fit(ship.id),price=Shipyard.repairPrice(fit.condition,ship);
    if(price>0 && fit.condition<=92 && book().coins>=price){
      const before=book().coins;await workshop(e,'repair');
      assert.equal(Shipyard.fit(ship.id).condition,100);
      assert.equal(book().coins,before-price);
      repairCoins-=note('purchase','repair',before);
    }
  }
  async function invest(){
    const state=book(),fit=Shipyard.fit(Boat.ship.id),want=desires();
    const next=want.find(w=>w.kind==='ship');
    const functional=want.find(w=>w.kind==='fit');
    const dye=want.find(w=>w.kind==='dye');
    const upcoming=key==='money'||key==='freight';
    // Protect one repair kit's worth of working cash instead of forcing debt.
    const reserve=PROVISIONS_ITEMS.repairKit.price;
    const fits=w=>w&&!w.block&&state.coins>=w.price+reserve;
    // Everyone fits the first useful rudder before only the prioritised purchases.
    const first=want.find(w=>w.kind==='fit'&&w.id==='helm'&&Boat.ship.id==='sloop'&&fit.helm===0);
    let chosen;
    if(fits(first))chosen=first;
    else if(upcoming && next) {
      if(fits(next))chosen=next;
    }else if(fits(functional))chosen=functional;
    else if(fits(next))chosen=next;
    else if(!functional&&fits(dye))chosen=dye;
    if(follow){
      const actualPort=harbourAt()?.id??null,offers=[];
      for(const w of want.filter(x=>x.kind==='fit')){
        const can=await workshop(e,w.id,true);
        assert.equal(can,Boolean(actualPort)&&state.coins>=w.price);
        offers.push({id:w.id,price:w.price,can});
      }
      const enabled=offers.filter(w=>w.can);
      const reason=!actualPort?'at-sea':!offers.length?'all-maxed':!enabled.length?'unaffordable':
        chosen?'bought':enabled.some(w=>state.coins>=w.price+reserve)?'priority':'reserve';
      follow.counter.push({at:round(t),actualPort,wallet:state.coins,preferred:functional?.id??null,offers,reason});
    }
    if(chosen){
      const before=book().coins;
      if(chosen.kind==='ship'){
        const ship=FLEET_SPECS.find(s=>s.id===chosen.id);
        await Shipyard.board(ship,true);
        Boat.ship=ship;VoyageSurvival.epoch=book().navigation.epoch;
        assert.equal(book().fleet.active,ship.id);
      }else await workshop(e,chosen.id);
      assert.equal(book().coins,before-chosen.price);
      assetCoins-=note('purchase',chosen.key,before);
      if(followUp&&chosen.key==='ship:black-pearl'&&t<=horizon){
        assert.equal(follow,null);assert.equal(book().fleet.owned['black-pearl'],true);
        assert.ok(harbourAt(),'Evernight must be purchased at a real workshop harbour');
        follow={acquiredAt:round(t),acquiredFor:chosen.price,initialWallet:book().coins,
          atPurchase:harbourAt().id,hours:[],counter:[]};
        limit=horizon+2*hour;
      }
    }
  }
  while(t<limit){
    const selection=policy.actions[Math.floor(rng.policy()*policy.actions.length)];
    const mode=selection==='earning' && Boat.ship.grade>=Freight.routes.offshore.grade && Freight.tradeQuota('offshore').left &&
      Shipyard.canLoad(Boat.ship,Freight.routes.offshore.kg,book())?'offshore':selection==='earning'?'glass':selection;
    actionCount[mode]=(actionCount[mode]||0)+1;
    const ok=mode==='fish'?await fishTrip():mode==='salvage'?await salvage():mode==='pause'?wait(n('policy',135,350)):
      await earnedFreight(mode);
    if(!ok||t>limit)break;
    if(mode!=='pause'){await upkeep();await invest();}
  }
  if(samples.length<hours)samples.push(snap());
  if(follow && follow.hours.length<3 && nextMark===limit)
    follow.hours.push({hour:nextMark/hour,actualPort:harbourAt()?.id??null,...snap()});
  if(follow)assert.deepEqual(follow.hours.map(x=>x.hour),[10,11,12]);
  assert.equal(samples.length,hours);
  assert.ok(samples.every(row=>row.cash>=0));
  assert.equal(events.reduce((sum,tx)=>sum+tx.delta,state.coins),book().coins);
  return {samples,events,freightRates,actionCount,catches,sold,holdSales,...(followUp?{follow}:null)};
}

function reportFollowUp(rows) {
  const countBy=entries=>entries.reduce((m,id)=>(m[id]=(m[id]??0)+1,m),{});
  const dist=values=>values.length?distrib(values):null;
  const cohort=rows.flatMap(({seed,follow,events})=>follow?[{seed,...follow,after:events.filter(tx=>tx.t>=follow.acquiredAt&&tx.group==='purchase'&&tx.id!=='ship:black-pearl')}]:[]);
  const horizons=[10,11,12].map(h=>{
    const at=cohort.map(r=>r.hours.find(x=>x.hour===h));
    return {hour:h,wallet:dist(at.map(x=>x.cash)),atHarbour:at.filter(x=>x.actualPort).length,
      outAtSeaWithEnoughWallet:at.filter(x=>!x.actualPort&&x.canFund).length,
      affordAtHarbour:at.filter(x=>x.actualPort&&x.canFund).length,
      atHarbourNotEnough:at.filter(x=>x.actualPort&&!x.canFund&&x.wanted.length).length,
      noPlannedPurchasesLeft:at.filter(x=>!x.wanted.length).length};
  });
  const visits=cohort.flatMap(s=>s.counter.filter(c=>c.at>horizon&&c.at<=12*hour).map(c=>({seed:s.seed,...c})));
  const elapsed=when=>{
    const matched=cohort.flatMap(s=>{const found=when(s);return found?[{at:found.at??found.t,bought:s.acquiredAt}]:[];});
    return {n:matched.length,minutesAfterHour10:dist(matched.map(c=>(c.at-horizon)/minute)),
      minutesAfterPurchase:dist(matched.map(c=>(c.at-c.bought)/minute))};
  };
  const firstAfford=elapsed(s=>s.counter.find(c=>c.at>horizon&&c.offers.some(q=>q.can)));
  const firstPaid=elapsed(s=>s.after.find(o=>o.t>horizon&&o.id.startsWith('fit:')));
  return {started:rows.length,joinedByHour10:cohort.length,selectedSeeds:cohort.map(s=>s.seed),
    baseAllTenHourWallet:dist(rows.map(r=>r.samples[9].cash)),
    genuinePurchasePrice:countBy(cohort.map(x=>x.acquiredFor)),horizons,numberWithDockVisits:new Set(visits.filter(v=>v.actualPort).map(v=>v.seed)).size,
    settledVisits:countBy(visits.map(c=>c.reason)),counterAllVisits:visits.length,
    firstActualAtPortQuoteAfterHour10:firstAfford,firstActualRefitAfterHour10:firstPaid,
    refits:countBy(cohort.flatMap(c=>c.after.filter(o=>o.t>horizon&&o.id.startsWith('fit:')).map(o=>o.id))),
    remainingAt12:countBy(cohort.flatMap(c=>c.hours[2].wanted.map(w=>w.key+' @'+w.price))),
    ...(process.argv.includes('--trace')?{cohort}:{})};
}

function summarise(rows) {
  const n=rows.length, count=(values)=>Object.fromEntries([...new Set(values)].map(id=>[id,values.filter(x=>x===id).length]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])));
  const median=(values)=>quantile(values,.5);
  const hourly=Array.from({length:hours},(_,i)=>{
    const sample=rows.map(r=>r.samples[i]);
    const purchase=rows.flatMap(r=>r.events.filter(tx=>tx.group==='purchase'&&Math.ceil(tx.t/hour)===i+1).map(tx=>tx.id));
    return {hour:i+1,cash:distrib(sample.map(x=>x.cash)),atDock:sample.filter(x=>x.port).length,
      canFundWanted:sample.filter(x=>x.canFund).length,canBuyAtDock:sample.filter(x=>x.atCounter).length,
      noWanted:sample.filter(x=>!x.wanted.length).length,ships:count(sample.map(x=>x.ship)),
      purchased:count(purchase),stillWanted:count(sample.flatMap(s=>s.wanted.map(x=>x.key))),
      ongoingOperatingNetP50:median(sample.map(x=>x.ongoing)),repairCoinsP50:median(sample.map(x=>x.repairCoins)),
      assetCoinsP50:median(sample.map(x=>x.assetCoins)),tripsP50:median(sample.map(x=>x.trips)),financeTurnsP50:median(sample.map(x=>x.financeTurns))};
  });
  const allRates={},allActions={};
  for(const row of rows){
    for(const [key,stats] of Object.entries(row.freightRates)){
      const total=allRates[key]||={trips:0,time:0,gross:0};
      for(const k of Object.keys(total))total[k]+=stats[k];
    }
    for(const [key,n] of Object.entries(row.actionCount))allActions[key]=(allActions[key]||0)+n;
  }
  const evernight=rows.flatMap(row=>{
    const buy=row.events.find(tx=>tx.group==='purchase'&&tx.id==='ship:black-pearl');
    if(!buy)return [];
    const end=row.samples.at(-1);
    return [{buyMinute:buy.t/minute,remainingMinutes:(horizon-buy.t)/minute,price:-buy.delta,
      wallet:end.cash,canFund:end.canFund,canBuyAtDock:end.atCounter,
      wanted:end.wanted,postBuys:row.events.filter(tx=>tx.t>=buy.t&&tx.group==='purchase'&&tx.id!=='ship:black-pearl')}];
  });
  const lateHull=evernight.length?{
    n:evernight.length,price:count(evernight.map(x=>x.price)),purchasedAtMinutes:distrib(evernight.map(x=>x.buyMinute)),
    minutesLeft:distrib(evernight.map(x=>x.remainingMinutes)),endWallet:distrib(evernight.map(x=>x.wallet)),
    morePurchases:count(evernight.flatMap(x=>x.postBuys.map(tx=>tx.id))),
    canFundAtLeastOneNextWanted:evernight.filter(x=>x.canFund>0).length,
    canBuyAtHour10:evernight.filter(x=>x.canBuyAtDock>0).length,
    noWantedAtHour10:evernight.filter(x=>!x.wanted.length).length,
    remainingPurchases:count(evernight.flatMap(x=>x.wanted.map(w=>w.key+' @'+w.price)))
  }:null;
  const actualRate=Object.fromEntries(Object.entries(allRates).map(([key,s])=>[key,{...s,perHour:round(s.gross/s.time*hour)}]));
  return {n,hourly,lateHull,freight:actualRate,actions:allActions,catches:rows.reduce((n,r)=>n+r.catches,0),
    sold:rows.reduce((n,r)=>n+Object.values(r.sold).reduce((a,b)=>a+b,0),0),fishRevenue:rows.reduce((n,r)=>n+r.holdSales,0),
    repeatEndNetHour:distrib(rows.map(r=>r.samples.at(-1).ongoing/hours)),
    firstMajorityNoWant:hourly.find(h=>h.noWanted>=Math.ceil(n/2))?.hour??null};
}

// Compare settled operating income within the same hour and seed, not the
// ten-hour average or differences between two cohort medians. Freight pays
// on arrival, so a zero/negative reference is not a meaningful multiplier.
function compareHourlyEarnings(series) {
  const freight=series.freight;
  const delta=(tick,i)=>tick[i]-(i?tick[i-1]:0);
  return Object.fromEntries(Object.entries(series).filter(([id])=>id!=='freight').map(([id,runs])=>[id,
    Array.from({length:hours},(_,i)=>{
      let net=0, reference=0, positiveReferences=0, aboveTwice=0, previousAlsoAbove=0, toDateAbove=0, largest=null;
      const observed=[];
      for(let seed=0;seed<runs.length;seed++){
        const ours=delta(runs[seed],i), ordinary=delta(freight[seed],i);
        net+=ours;reference+=ordinary;
        if(freight[seed][i]>0&&runs[seed][i]>2*freight[seed][i])toDateAbove++;
        if(ordinary>0){
          positiveReferences++;
          if(ours>2*ordinary){
            aboveTwice++;
            if(i&&delta(freight[seed],i-1)>0&&delta(runs[seed],i-1)>2*delta(freight[seed],i-1))previousAlsoAbove++;
            if(!largest||ours*largest.ordinary>largest.ours*ordinary)largest={seed:seed+1,ours,ordinary};
          }
          observed.push(ours/ordinary);
        }
      }
      return {hour:i+1,modelRuns:runs.length,operatingNet:net,ordinaryOperatingNet:reference,
        pooledRatio:reference>0?round(net/reference):null,
        positiveReferences,nonpositiveReferences:runs.length-positiveReferences,aboveTwice,previousAlsoAbove,toDateAbove,largestAboveTwice:largest,
        pairedRatio:observed.length?distrib(observed):null};
    })]));
}

function trophySensitivity(e, ordinaryRate){
  const samples=[
    {id:'greater-amberjack',kg:44.67,swallow:42.8,fight:89.2},
    {id:'black-marlin',kg:88.09,swallow:49.9,fight:78.4},
    {id:'pacific-halibut',kg:257.59,swallow:35.6,fight:124.2},
  ];
  const caps={sloop:40,junk:160,catamaran:90,corsair:350,'black-pearl':Infinity};
  const rows=samples.map(s=>{
    const fish=e.fishingSpecies.find(f=>f.id===s.id), base=e.FishMarket.baseValue[fish.rarity],
      approved=base+Math.round(4*Math.min(s.kg,14)+.5*Math.max(0,s.kg-14));
    const grade=e.FishMarket.grade(s.id);
    const limits=e.FLEET_SPECS.filter(ship=>s.kg<=Math.min(caps[ship.id],ship.capacityKg)).map(ship=>{
      const baseline=ordinaryRate[ship.id];
      return {ship:ship.id,ordinaryGrossHour:baseline??null,onOpenHoldOnly:true,
        minimumMinutesPerLandedAtTwoTimes:baseline?Object.fromEntries(e.HARBOURS.map(p=>{
          const undiscounted=e.FishMarket.grades[grade][p.id], landedAtBuyer=Math.round(approved*undiscounted/100);
          return [p.id,round(landedAtBuyer/(2*baseline)*60)];
        })):null};
    });
    return {...s,approvedBeforeMarket:approved,liveOldBeforeMarket:base+Math.round(4*s.kg),limits};
  });
  return {rows,source:'PR #991 three selected successful QA casts, not a natural occurrence denominator',
    encounteredPerHour:null,tenHourIncome:null,
    threshold:'Minimum interval per kept specimen at 2 × realised same-hull ordinary freight gross; excludes gear/bait, transit, freight damage and proposed trophy saturation. A rate cannot be inferred from successful soak + fight.'};
}

async function main(){
  const n=seedCount();assert.ok(Number.isSafeInteger(n)&&n>=1&&n<=1000);
  const only=process.argv.find(arg=>arg.startsWith('--policy='))?.slice(9);
  if(only)assert.ok(Object.hasOwn(policies,only),'unknown policy');
  const extension=process.argv.find(arg=>arg.startsWith('--extend-evernight'));
  if(extension){
    assert.equal(extension,'--extend-evernight=2','pass --extend-evernight=2 for the two-hour cohort');
    assert.ok(!only||only==='money','Evernight follow-up uses the stock money policy');
  }
  const e=await sourceHost(), transactions=await checkTransactions(e), results={}, trace=[], hourlySeries={};
  if(extension){
    const rows=[];
    for(let seed=1;seed<=n;seed++)rows.push({seed,...await simulate(e,'money',seed,true)});
    console.log(JSON.stringify({seeds:{start:1,end:n},release:process.env.ECONOMY_BASE||null,transactions,
      chart:'Same fixed ordinary two-port paths and original RNG; holdings came from normal in-model purchase.',
      time:'Follow only owners by hour 10, with the same in-flight voyage and account through hour 12.',
      policy:'Actual Shipyard quotes are separate from the policy’s one purchase per dock, ranked upgrades and repair-kit reserve. "priority" means another enabled offer would preserve the reserve; "reserve" means none would. No player telemetry.',
      ...reportFollowUp(rows)},null,2));
    return;
  }
  for(const key of only?[only]:Object.keys(policies)){
    const rows=[];
    for(let seed=1;seed<=n;seed++){
      rows.push(await simulate(e,key,seed));
    }
    trace.push({key,seed:1,...rows[0]});
    results[key]=summarise(rows);
    if(!only)hourlySeries[key]=rows.map(row=>row.samples.map(s=>s.ongoing));
  }
  const ordinary=Object.fromEntries(Object.entries(results.freight?.freight??{}).filter(([key])=>key.endsWith(':glass')).map(([key,v])=>[key.split(':')[0],v.perHour]));
  if(process.argv.includes('--trace'))for(const row of trace)console.error(JSON.stringify(row));
  const range=e.chartLeg(e.HARBOURS[0].x,e.HARBOURS[0].z,e.HARBOURS[1].x,e.HARBOURS[1].z).range;
  console.log(JSON.stringify({hours,seeds:{start:1,end:n},release:process.env.ECONOMY_BASE||null,harbourRangeM:range,transactions,assumptions:{
    policies,navigation:'measured chart chords, 90s subdivisions; original advanceHarbourTrip and account ledger; no wind/reef steering or visual proof',
    fishing:'ordinary licensed weights, 920m along harbour waterline, raw seabed checked, assumed cast time/success, no fish appearance telemetry',
    upkeep:'seeded original Shipyard.strike, port repairs after ≤92%, real buttons; no invented effect of +12% force on speed',
    spend:'declared role-specific wishlists, keeps one repair kit price in reserve, uses true prerequisites; cash and actual counter differ',
    ongoing:'income minus expense adding back ship/fitting/dye capital, subtracting first light/crown salvage/first offshore proceeds; includes bait and repairs',
    comparison:'same hull rates use full settled cargo legs only; count and time supplied; not all game activities or preferences'
  },results,...(only?{}:{hourlyComparison:{unit:'One simulated hour. Net is recognised at settlement, not an accrued voyage rate; hulls and policies may diverge across the same seed. Local freight is the reference. A nonpositive reference has no paired ratio.',byPolicy:compareHourlyEarnings(hourlySeries)}}),
    trophy:trophySensitivity(e,ordinary)},null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
