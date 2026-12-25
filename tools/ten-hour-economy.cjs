'use strict';
// #209: how fast each way of playing earns, and what it buys. Wallets, prices and quotas are production
// transactions; passages, casts and landings are timed scenarios, not player telemetry or sea physics.
// node tools/ten-hour-economy.cjs [--seeds=20] [--policy=angler] [--pace=1] [--hours=10] [--json] [--trace]
// Passages run with and against the ocean's own stream; the tide moves no money.
const assert=require('node:assert/strict');
const {sourceHost,memoryAccount,workshop,checkTransactions,passage,catchWeight,seaCosts,lightTower,autopilotFactor,learnerFactor}=
  require('./first-hour-economy.cjs');

const option=(name,fallback)=>process.argv.find(arg=>arg.startsWith('--'+name+'='))?.slice(name.length+3)??fallback;
const minute=60, hour=60*minute, hours=Number(option('hours',10)), horizon=hours*hour;
const ladder=['junk','catamaran','black-pearl'], refits=['helm','rig','hull'];
const sailor={boatFactor:autopilotFactor,pace:8,parts:refits,boats:ladder,strikes:.085};
// Casting times and landings. The practised figures lean on a scripted angler with a .35 s reaction in the QA build
// (float 44 casts, mean 58 s, all landed; deep drop 26 strings held for a second bite, mean 161 s, 16 with a mate;
// bluefin 15 hooked, 12 landed, 57 to 126 s each), eased for human hands. The casual ones are assumptions.
const casual={catchRate:.65,cast:[58,113]}, practised={catchRate:.9,cast:[45,80]};
const policies={
  casual:{...sailor,label:'随手钓（四竿就回）',actions:['fish'],...casual},
  angler:{...sailor,label:'认真钓（两港之间）',actions:['angle'],...practised},
  bluefin:{...sailor,label:'守潮线钓蓝鳍',actions:['bluefin'],...practised},
  deep:{...sailor,label:'深放钓底',actions:['deep'],...practised},
  freight:{...sailor,label:'只送灯具',actions:['glass']},
  money:{...sailor,label:'挑最赚的货',actions:['earning']},
  loser:{...sailor,label:'丢一条船再捞（没买船险）',actions:['glass'],losesShip:3},
  keeper:{...sailor,label:'送货养灯塔',actions:['tower']},
  wandering:{label:'边逛边做（不快进）',actions:['fish','salvage','glass','pause'],boatFactor:learnerFactor,pace:1,strikes:.33,
    catchRate:.35,cast:[85,158],parts:['helm','hull'],maxPart:1,boats:['junk'],dyes:true}
};
const deepDrop={time:[150,180],landed:.9,mate:.6,hooks:3}, party={time:[55,130],landed:.8,rest:1200,search:45};
const quantile=(values,p)=>[...values].sort((a,b)=>a-b)[Math.floor((values.length-1)*p)];
const round=n=>Math.round(n*100)/100;
const distrib=values=>Object.fromEntries([.1,.5,.9].map(p=>['p'+p*100,round(quantile(values,p))]));
const tally=values=>Object.fromEntries([...values.reduce((m,v)=>m.set(v,(m.get(v)??0)+1),new Map())].sort((a,b)=>b[1]-a[1]));

function wishList(e,policy){
  const {Ledger,Shipyard,Boat,FLEET_SPECS}=e;
  const state=Ledger.state, ship=Boat.ship, fit=Shipyard.fit(ship.id), items=[];
  for (const part of policy.parts){
    const price=Shipyard.fittingPrice(ship,part,fit[part]);
    if(price>0&&fit[part]<(policy.maxPart??Infinity))items.push({kind:'fit',id:part,key:'fit:'+ship.id+':'+part,price});
  }
  for(const id of policy.boats)if(!state.fleet.owned[id]){
    const next=FLEET_SPECS.find(s=>s.id===id);
    items.push({kind:'ship',id,key:'ship:'+id,price:Shipyard.unlockStatus(next,state).activePrice,block:Shipyard.berthBlock(next,state)});
  }
  if(policy.dyes)for(const id of ['indigo','madder'])if(!fit.wardrobe.includes(id))
    items.push({kind:'dye',id,key:'dye:'+ship.id+':'+id,price:Shipyard.dyes[id].price});
  return items;
}

async function simulate(e,key,seed) {
  const {AccountSchema,Ledger,Shipyard,FishMarket,Freight,ShoreSalvage,Provisions,Boat,Weather,S,Globe,
    HARBOURS,chartLeg,lerp,mulberry32,fishingSpecies,feedingWeight,fishingBottomWeight,fishingLayerWeight,fishingConditions,pickFeedingFish,currentAt,ShipHistory,OldWrecks,
    FLEET_SPECS,VoyageSurvival,PROVISIONS_ITEMS,harbourTrip,advanceHarbourTrip,SeaRisk,tideLine,northernTowers,fitted,fittingFact,storyRecord}=e;
  const fitOut=northernTowers.find(tower=>tower.fittings);
  const rng=Object.fromEntries(['policy','sail','fish','repair','salvage','cargo'].map((name,i)=>
    [name,mulberry32((seed^Math.imul(i+1,0x9e3779b9))>>>0)]));
  const n=(which,lo,hi)=>lerp(lo,hi,rng[which]());
  const policy=policies[key], pace=Number(option('pace',policy.pace));
  const state=AccountSchema.fresh(), flush=memoryAccount(e,state), book=()=>Ledger.state;
  const home=HARBOURS.find(p=>p.id==='home'),cape=HARBOURS.find(p=>p.id==='cape');
  const other=()=>port===home?cape:home, range=(a,b)=>chartLeg(a.x,a.z,b.x,b.z).range;
  const setPoint=p=>{site=p;Boat.x=p.x;Boat.z=p.z;};
  Object.assign(Boat,{ship:FLEET_SPECS[0],x:home.x,z:home.z,u:0,v:0,heading:0,roll:0,ground:0});
  e.setUnderway(true);
  Object.assign(VoyageSurvival,{epoch:0,flood:0,canAct:true,berth:home.id});
  Object.assign(Freight,{voyage:null,sinceSave:0,saving:false,lostCargoId:null,weighedAccount:null});
  Object.assign(ShoreSalvage,{busy:false,card:null,lift:null,floatingBox:null});
  Object.assign(Provisions,{repair:null,repairButton:{},mealButton:{},repairCard:{},repairCancel:{},repairText:{}});
  // t is the player's clock, sun the world's. They part company on a fast passage.
  let t=0,sun=0,port=home,site=home,onDock=true,nextMark=hour,catches=0,assetCoins=0,oneTime=0,partyAt=0,emptyAt=null;
  const samples=[],events=[],rates={},sold={},broke=[];
  const note=(group,id,before,more={})=>{
    const delta=book().coins-before;
    events.push({t:round(t),group,id,ship:Boat.ship.id,port:port.id,delta,...more});
    return delta;
  };
  function snap() {
    const current=book(), wanted=wishList(e,policy);
    return {cash:current.coins,ongoing:current.finance.income-current.finance.expense+assetCoins-oneTime,
      port:onDock?port.id:null,wanted:wanted.map(({key,price})=>({key,price})),canFund:wanted.filter(item=>current.coins>=item.price).length,
      ship:Boat.ship.id,trips:harbourTrip(current).count};
  }
  const weather=()=>{
    Weather.hour=(6.52+sun/60)%24;S.simT=S.t=sun;
    Weather.cur={storm:0,rain:0,fogA:0,wind:7,cloud:.18,waterC:e.seaClimateAt(site.x,site.z,0).waterC};
  };
  weather();
  function wait(seconds,world=seconds){
    assert.ok(seconds>0);
    for(t+=seconds;nextMark<=Math.min(t,horizon);nextMark+=hour)samples.push(snap());
    sun+=world;weather();return t<=horizon;
  }
  async function touchTrip(berth) {
    const {x,z}=site, old=harbourTrip(book());
    if(advanceHarbourTrip(old,x,z,berth)===old)return;
    await Ledger.change(draft=>{draft.navigation.tradeTrip=advanceHarbourTrip(harbourTrip(draft),x,z,berth);});
  }
  // A point so many metres out along the passage to the other port.
  function station(metres){
    const to=other(),leg=chartLeg(port.x,port.z,to.x,to.z),f=metres/leg.range;
    return {x:lerp(port.x,leg.x,f),z:lerp(port.z,leg.z,f)};
  }
  // Speed over the ground along the straight course: the stream helps or hinders, and holding the course across it costs way.
  function madeGood(from,to,speed){
    const dx=Globe.dx(to.x-from.x),dz=to.z-from.z,length=Math.max(1,Math.hypot(dx,dz)),legs=Math.max(4,Math.ceil(length/500));
    let time=0;
    for(let i=0;i<legs;i++){
      const [x,z]=currentAt(from.x+dx*(i+.5)/legs,from.z+dz*(i+.5)/legs),along=(x*dx+z*dz)/length,across=(x*dz-z*dx)/length;
      time+=length/legs/(along+Math.sqrt(speed*speed-across*across));
    }
    return length/time;
  }
  async function cruise(to,cargo=false,arrival=false){
    const from=site, fit=Shipyard.fit(Boat.ship.id), towed=FishMarket.lashedFish(book().fishMarket)?.kg??0;
    const speed=Boat.ship.hullSpeed*(1+.05*fit.rig)*n('sail',...policy.boatFactor)*(1-.003*Math.max(0,70-fit.condition))
      /Math.sqrt(1+.5*towed/(towed+130*Boat.ship.inertia));
    const clocks=passage(Math.max(15,range(from,to)/madeGood(from,to,speed)),pace),steps=Math.ceil(clocks.ship/90),dt=clocks.ship/steps;
    onDock=false;
    for(let i=1;i<=steps;i++){
      if(!wait(clocks.player/steps,clocks.world/steps))return false;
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
  const water=()=>fishingConditions(Weather.hour,Weather.forecastAt(site.x,site.z,sun,Weather.hour));
  const keep=(species,lash=false,weight=catchWeight(e,species,rng.fish))=>
    FishMarket.recordCatch('ten-hour-'+catches++,{species,weight,length:Math.cbrt(weight/species.mass),visualSeed:1},null,true,lash);
  // Short of the price: remember what for, and go without.
  function afford(price,what){
    if(book().coins>=price)return true;
    broke.push(what);return false;
  }
  async function stock(bait,count){
    const short=Math.ceil((count-book().fishMarket.bait[bait])/FishMarket.packSize);
    if(short<=0)return true;
    const packs=[1,2,4].find(size=>size>=short)??4,item=e.fishingBaits.find(b=>b.id===bait);
    if(!afford(item.packPrice*packs,'鱼饵'))return book().fishMarket.bait[bait]>0;
    const before=book().coins;await FishMarket.buy(bait,port.id,packs);note('purchase','bait',before);
    return true;
  }
  async function cast(){
    if(!book().fishMarket.bait.shrimp)return true;
    assert.notEqual(e.fishingBedAt(site).kind,'dry','a cast must land in water');
    if(!wait(n('fish',...policy.cast)))return false;
    await Ledger.change(d=>{d.fishMarket.bait.shrimp--;});
    if(rng.fish()>policy.catchRate)return true;
    const ground=e.fishingGroundAt(site).id,conditions=water();
    const species=pickFeedingFish(s=>s.trophy||!s.food.includes('shrimp')?0:feedingWeight(s,ground,conditions),rng.fish,fishingSpecies);
    if(species)await keep(species);
    return true;
  }
  async function drop(){
    const bait=book().fishMarket.bait.shrimp;
    if(!bait)return true;
    if(!wait(n('fish',...deepDrop.time)))return false;
    await Ledger.change(d=>{d.fishMarket.bait.shrimp-=Math.min(bait,deepDrop.hooks);});
    if(rng.fish()>deepDrop.landed)return true;
    const ground=e.fishingGroundAt(site).id,conditions=water(),bed=e.fishingBedAt(site);
    const weigh=s=>s.trophy||!s.food.includes('shrimp')?0:feedingWeight(s,ground,conditions,true)*
      (s.substrate?fishingBottomWeight(s,bed.kind):.3)*fishingLayerWeight(s,bed.depth-1,bed.depth,conditions.period);
    for(let fish=0;fish<(rng.fish()<deepDrop.mate?2:1);fish++){
      const species=pickFeedingFish(weigh,rng.fish,fishingSpecies);
      if(species)await keep(species);
    }
    return true;
  }
  // Everything a careful skipper takes at the counter: the regular's order, one dish a trip, then the buyer.
  async function sellCatch(cook){
    const ask=FishMarket.wanted(book(),port.id),lot=ask&&book().fishMarket.hold[ask.species];
    if(cook&&lot){
      const before=book().coins;
      await FishMarket.bringWanted(port.id,ask,FishMarket.wantedPay(book(),port.id,ask,lot));note('revenue','wanted',before);
    }
    if(cook&&!FishMarket.servedThisTrip(book(),port.id)){
      const recipe=[...FishMarket.menu].reverse().find(dish=>FishMarket.ingredients(dish,book().fishMarket.hold));
      if(recipe){
        const before=book().coins,fish=FishMarket.ingredients(recipe,book().fishMarket.hold);
        await FishMarket.accept(recipe,port.id,FishMarket.terms(book(),port.id,recipe));
        await FishMarket.finish(book().fishMarket.order.ticket,true,fish);note('revenue',recipe.id,before);
      }
    }
    for(const [id,lot] of Object.entries(book().fishMarket.hold)){
      const before=book().coins,grade=FishMarket.grade(id),season=FishMarket.season(book());
      const premium=season.port===port.id?FishMarket.seasonQuote(book(),season,grade,lot):null;
      await FishMarket.sell(id,lot,FishMarket.bid(book(),port.id,grade,lot),port.id,premium);
      note('revenue','fish:'+id,before);sold[id]=(sold[id]||0)+lot.count;
    }
  }
  async function fishTrip(){
    if(!await stock('shrimp',4))return freight('mail');
    const here=port;
    if(!await cruise(station(920)))return false;
    for(let i=0;i<4;i++)if(!await cast())return false;
    if(!await cruise(here,false,true)||!wait(65))return false;
    await sellCatch(key==='casual');return true;
  }
  async function anglingPassage(){
    await stock('shrimp',12);
    const to=other();
    if(!await cruise(station(920)))return false;
    for(let i=0;i<12;i++)if(!await cast())return false;
    if(!await cruise(to,false,true)||!wait(65))return false;
    await sellCatch(true);return true;
  }
  async function deepPassage(){
    if(!book().fishMarket.rods.includes('deep')){
      const rod=e.Fishing.rods.find(r=>r.id==='deep');
      if(!afford(rod.price,'深海竿'))return anglingPassage();
      const before=book().coins;await FishMarket.buy('deep',port.id);assetCoins-=note('purchase','rod:deep',before);
    }
    await stock('shrimp',18);
    const to=other();
    // Both ports have a hundred metres of water within half a kilometre.
    if(!await cruise(port===home?{x:home.x,z:home.z+450}:{x:cape.x+100,z:cape.z-430}))return false;
    assert.ok(e.fishingBedAt(site).depth>=90,'the winch rod needs deep water: '+JSON.stringify(e.fishingBedAt(site)));
    for(let i=0;i<6;i++)if(!await drop())return false;
    if(!await cruise(to,false,true)||!wait(65))return false;
    await sellCatch(true);return true;
  }
  // The tide line lies 626 m from home. A party hunts there again twenty minutes after the last one was landed.
  async function bluefinTrip(){
    await stock('live-scad',1);await stock('shrimp',12);
    const bluefin=fishingSpecies.find(s=>s.id==='bluefin'),ready=()=>sun>=partyAt&&feedingWeight(bluefin,'offshore',water())>0;
    if(!await cruise(tideLine))return false;
    for(let i=0;i<12&&!(book().fishMarket.bait['live-scad']&&ready());i++)if(!await cast())return false;
    if(book().fishMarket.bait['live-scad']&&ready()){
      if(!wait(party.search+n('fish',...party.time)))return false;
      await Ledger.change(d=>{d.fishMarket.bait['live-scad']--;});
      const weight=catchWeight(e,bluefin,rng.fish),landed=rng.fish()<party.landed;
      if(landed)await keep(bluefin,weight>Boat.ship.hoistKg,weight);
      partyAt=sun+(landed?party.rest:240);
    }
    if(!await cruise(home,false,true)||!wait(65))return false;
    await sellCatch(true);return true;
  }
  async function freight(mode){
    const at=t,from=port,to=other(),ship=Boat.ship.id,previous=book(),before=book().coins;
    await Freight.start(['small','large'].includes(mode)?'trade':mode,{size:mode,origin:from.id,insured:true});
    const cargo=book().freight.cargo,outlay=before===book().coins?0:note('purchase','cargo:'+mode,before),afloat=book().coins;
    if(mode==='offshore'){
      if(!await cruise(Freight.nextMark(cargo),true)||!wait(35))return false;
      await Freight.recordWaypoint(cargo);
    }
    if(!await cruise(to,true,true)||!wait(75))return false;
    const expected=Freight.payment(Freight.current(),book());
    await Freight.deliver(cargo.id);
    const extra=mode==='glass'&&to===cape&&!previous.freight.lensInstalled&&book().freight.lensInstalled?Freight.firstLightBonus:
      mode==='offshore'&&!previous.freight.voyages.offshore?expected-Freight.payment(cargo,book()):0;
    oneTime+=extra;
    const net=note('revenue',mode,afloat,{oneTime:extra})+outlay-extra,row=rates[ship+':'+mode]??={net:0,time:0,trips:0};
    row.net+=net;row.time+=t-at;row.trips++;
    return true;
  }
  // What clears most over the quay today: the quota runs first, pilot lamps the rest of the season.
  function bestCargo(){
    const {offshore}=Freight.routes,ship=Boat.ship,lamps=Freight.payment({kind:'glass',origin:port.id,destination:other().id,condition:1},book());
    if(ship.grade>=offshore.grade&&Freight.tradeQuota('offshore').left&&Shipyard.canLoad(ship,offshore.kg,book()))return 'offshore';
    return ['large','small'].find(size=>{
      const lot=Freight.lots[size];
      return book().finance.turn>=lot.turn&&Freight.tradeQuota(size).left&&Shipyard.canLoad(ship,lot.kg,book())&&
        lot.full-lot.cost-lot.premium>lamps&&book().coins>=lot.cost+lot.premium;
    })??'glass';
  }
  async function salvage(){
    const count=book().salvage.landed;
    if(!await cruise(ShoreSalvage.point(count))||!wait(n('salvage',65,160)))return false;
    const on=ShoreSalvage.point(count);setPoint({x:on.x+Boat.ship.beam,z:on.z});
    const fix=ShoreSalvage.fix(count);assert.ok(fix.alongside&&fix.slow);
    await ShoreSalvage.hook(fix.side);
    assert.equal(book().salvage.aboard,true);
    const to=range(home,site)<range(cape,site)?home:cape;
    if(!await cruise(to,false,true)||!wait(55))return false;
    const giveBack=to.id===ShoreSalvage.find(count).owner&&rng.salvage()<.5,before=book().coins;
    await ShoreSalvage.land(count,to.id,giveBack);
    const gain=note('revenue',giveBack?'return-salvage':'salvage',before);
    if(count===0)oneTime+=gain;
    return true;
  }
  const unfitted=()=>fitOut.fittings.filter(({id})=>!fitted(fitOut,id));
  // The stores for a burning tower that can be made fit to live in, saved up for and taken out in one load. An Egret would
  // need a trip for each lot.
  async function storesRun(){
    const lots=unfitted(),cost=lots.reduce((sum,lot)=>sum+lot.cost,0),berth=port,at=t;
    if(!afford(cost+PROVISIONS_ITEMS.repairKit.price,'修塔的料'))return freight('glass');
    for(const lot of lots){
      const before=book().coins;await Freight.loadStores(fitOut.sea,lot.id);
      note('purchase','stores:'+lot.id,before);
    }
    if(!await cruise({x:fitOut.water[0],z:fitOut.water[1]})||!wait(90*lots.length))return false;
    for(const lot of lots)
      await Ledger.change(draft=>{Freight.useStores(draft,fitOut,lot.id);storyRecord.learn(draft.story,fittingFact(fitOut,lot.id),'tower:'+fitOut.sea);});
    if(!await cruise(berth,false,true)||!wait(65))return false;
    const row=rates[Boat.ship.id+':stores']??={net:0,time:0,trips:0};
    row.net-=cost;row.time+=t-at;row.trips++;
    return true;
  }
  // Freight until there is a junk to go in and the nearest dark tower can be supplied, then out through open water and back
  // with nothing earned.
  async function towerRun(){
    if(Boat.ship.id==='sloop')return freight('glass');
    const reach=tower=>range(port,{x:tower.water[0],z:tower.water[1]});
    const tower=northernTowers.filter(site=>!book().story.facts[site.relight]).sort((a,b)=>reach(a)-reach(b))[0];
    if(book().story.facts[fitOut.relight] && unfitted().length)return storesRun();
    if(!tower)return freight('glass');
    const price=tower.supplies.reduce((sum,id)=>sum+PROVISIONS_ITEMS[id].price,0);
    if(!afford(price+PROVISIONS_ITEMS.repairKit.price,'灯塔物料'))return freight('glass');
    const at=t,before=book().coins,berth=port;
    for(const id of tower.supplies)await Provisions.buy(id,port.id);
    note('purchase','tower:'+tower.sea,before);
    const mark={x:tower.water[0],z:tower.water[1]};
    assert.ok(SeaRisk.at(mark.x,mark.z).level>=2);
    if(!await cruise(mark)||!wait(180))return false;
    await lightTower(e,tower);
    // One open passage in eight costs a sail. An assumption: a skipper who reefs in time loses none.
    if(rng.repair()<.125)await Ledger.change(d=>{d.shipyard[Boat.ship.id]={...Shipyard.fit(Boat.ship.id,d.shipyard),torn:{sail:0,size:.55,mended:false}};});
    if(!await cruise(berth,false,true)||!wait(65))return false;
    const row=rates[Boat.ship.id+':tower']??={net:0,time:0,trips:0};
    row.net-=price;row.time+=t-at;row.trips++;
    return true;
  }
  // An uninsured hull goes down half way over. The settlement below repeats VoyageSurvival.settle, which needs the page;
  // what can still be got off her is the game's own transaction.
  let sailedHere=0;
  async function losing(){
    if(Boat.ship.id==='sloop'||book().navigation.wrecks.length||sailedHere++<policy.losesShip)return freight('glass');
    const lost=Boat.ship,berth=port,to=other(),value=Shipyard.valuation(lost).total;
    if(!await cruise(station(range(port,to)/2)))return false;
    const {x,z}=site;
    await Ledger.change(draft=>{
      ShipHistory.lost(draft,{id:'ten-hour-wreck',ship:lost.id,name:lost.name,reason:'capsized',defaultShipName:true,x,z,turn:draft.finance.turn,totalValue:value},Shipyard.fit(lost.id,draft.shipyard).history);
      delete draft.fleet.owned[lost.id];delete draft.shipyard[lost.id];
      draft.fleet.owned.sloop=true;draft.fleet.active='sloop';
      draft.navigation.epoch++;draft.navigation.berth=berth.id;
    });
    assetCoins-=value;Boat.ship=FLEET_SPECS.find(s=>s.id==='sloop');VoyageSurvival.epoch=book().navigation.epoch;
    setPoint(berth);port=berth;onDock=true;
    // An assumption: half a minute to read the report and cast off again, then the three finds one after another.
    if(!wait(30))return false;
    const at=t,before=book().coins,[wreck]=book().navigation.wrecks;
    if(!await cruise(wreck))return false;
    Boat.x=Globe.dx(wreck.x);
    for(let i=0;i<3;i++){
      if(!wait(n('salvage',30,60)))return false;
      const near=OldWrecks.approach(book().navigation.wrecks[0]);
      await OldWrecks.salvage(wreck.id,near.id);
      assert.equal(book().navigation.wrecks[0].salvaged.length,i+1);
    }
    const net=note('revenue','wreck',before,{lost:value});
    if(!await cruise(to,false,true)||!wait(65))return false;
    const row=rates['sloop:wreck']??={net:0,time:0,trips:0};
    row.net+=net;row.time+=t-at;row.trips++;
    return true;
  }
  async function upkeep(){
    const ship=Boat.ship;
    if(rng.repair()<policy.strikes){await Shipyard.strike(ship.id,n('repair',2.3,4.4));await flush();}
    const fit=Shipyard.fit(ship.id);
    for(const [action,price] of [['canvas',fit.torn?Shipyard.canvasPrice(fit.torn,ship):0],['repair',fit.condition<=92?Shipyard.repairPrice(fit.condition,ship):0]]){
      if(!price||!afford(price,action==='canvas'?'换帆布':'修船'))continue;
      const before=book().coins;await workshop(e,action);
      assert.equal(note('purchase',action,before),-price);
    }
  }
  async function invest(){
    const want=wishList(e,policy),coins=book().coins,first=want.find(w=>w.id==='helm'&&Boat.ship.id==='sloop'&&!Shipyard.fit('sloop').helm);
    if(!want.length){emptyAt??=t;return;}
    if(key==='keeper'&&Boat.ship.id!=='sloop'&&unfitted().length)return;
    // Keep the price of a repair kit back, take the first rudder, then save for the next ship; a stroller buys as he goes.
    const reserve=PROVISIONS_ITEMS.repairKit.price,fits=w=>w&&!w.block&&coins>=w.price+reserve;
    const goal=policy.dyes?want.find(fits):first??want.find(w=>w.kind==='ship'&&!w.block)??want[0];
    if(!fits(goal))return;
    if(goal.kind==='ship'){
      const ship=FLEET_SPECS.find(s=>s.id===goal.id);
      await Shipyard.board(ship,true);
      Boat.ship=ship;VoyageSurvival.epoch=book().navigation.epoch;
      assert.equal(book().fleet.active,ship.id);
    }else await workshop(e,goal.id);
    assert.equal(book().coins,coins-goal.price);
    assetCoins-=note('purchase',goal.key,coins);
  }
  const act={fish:fishTrip,angle:anglingPassage,deep:deepPassage,bluefin:bluefinTrip,salvage,tower:towerRun,
    pause:async()=>wait(n('policy',135,350)),glass:()=>policy.losesShip?losing():freight('glass'),earning:()=>freight(bestCargo())};
  while(t<horizon){
    const action=policy.actions[Math.floor(rng.policy()*policy.actions.length)];
    if(!await act[action]())break;
    if(action!=='pause'){await upkeep();await invest();}
  }
  while(samples.length<hours)samples.push(snap());
  assert.ok(samples.every(row=>row.cash>=0));
  assert.equal(events.reduce((sum,tx)=>sum+tx.delta,state.coins),book().coins);
  return {samples,events,rates,catches,sold,broke,emptyAt,towers:northernTowers.filter(tower=>book().story.facts[tower.relight]).length};
}

function summarise(rows) {
  const minutes=when=>{const at=rows.map(when).map(v=>v??Infinity);return {reached:at.filter(Number.isFinite).length,p50:quantile(at,.5)/minute};};
  const bought=test=>minutes(row=>row.events.find(tx=>tx.group==='purchase'&&test(tx.id))?.t);
  const net=distrib(rows.map(r=>r.samples.at(-1).ongoing/hours));
  // The longest a skipper went without being able to buy the next thing he was saving for.
  const saving=rows.map(row=>{
    const big=[{t:0},...row.events.filter(tx=>/^(fit|ship|dye|rod):/.test(tx.id))];
    if(row.samples.at(-1).wanted.length)big.push({t:horizon,id:(row.samples.at(-1).wanted.find(w=>w.key.startsWith('ship:'))??row.samples.at(-1).wanted[0]).key+' (没买成)'});
    return big.slice(1).map((tx,i)=>({id:tx.id,wait:tx.t-big[i].t})).sort((a,b)=>b.wait-a.wait)[0];
  });
  const common=Object.keys(tally(saving.map(s=>s.id)))[0];
  const rates={};
  for(const row of rows)for(const [key,stats] of Object.entries(row.rates)){
    const total=rates[key]??={net:0,time:0,trips:0};for(const k of Object.keys(total))total[k]+=stats[k];
  }
  const fish={};
  for(const row of rows)for(const tx of row.events)if(tx.group==='revenue')fish[tx.id]=(fish[tx.id]??0)+tx.delta/rows.length;
  return {runs:rows.length,netPerHour:net,firstHourNet:distrib(rows.map(r=>r.samples[0].ongoing)),
    firstRefit:bought(id=>id.startsWith('fit:')),secondShip:bought(id=>id.startsWith('ship:')),
    dearestShip:bought(id=>id==='ship:black-pearl'),nothingLeft:minutes(r=>r.emptyAt),
    longestWait:{for:common,minutes:quantile(saving.filter(s=>s.id===common).map(s=>s.wait),.5)/minute},
    brokeRuns:rows.filter(r=>r.broke.length).length,broke:tally(rows.flatMap(r=>r.broke)),
    towersLit:quantile(rows.map(r=>r.towers),.5),cash:distrib(rows.map(r=>r.samples.at(-1).cash)),
    rates:Object.fromEntries(Object.entries(rates).map(([key,s])=>[key,{trips:s.trips,netPerHour:round(s.net/s.time*hour)}])),
    incomePerRun:Object.fromEntries(Object.entries(fish).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([k,v])=>[k,round(v)])),
    hourly:Array.from({length:hours},(_,i)=>({hour:i+1,cash:distrib(rows.map(r=>r.samples[i].cash)),ships:tally(rows.map(r=>r.samples[i].ship))}))};
}

function print(results,costs){
  const names={'fit:':'改装 ','ship:':'买船 ','dye:':'染帆 ','rod:':'钓竿 '};
  const say=id=>id.replace(/^(fit|ship|dye|rod):/,m=>names[m]);
  const when=({reached,p50},runs)=>Number.isFinite(p50)?Math.round(p50)+' 分'+(reached<runs?`（${reached}/${runs}）`:''):reached?`多数没买到（${reached}/${runs}）`:'没买到';
  console.log(`| 玩法 | 每小时净收入 | 第一小时 | 第一件改装 | 第二条船 | 最贵的船 | 买空清单 | 攒得最久的一次 | 付不起的时刻 |\n|${' --- |'.repeat(9)}`);
  for(const [key,r] of Object.entries(results)){
    const short=Object.entries(r.broke)[0];
    console.log('| '+[policies[key].label,Math.round(r.netPerHour.p50),Math.round(r.firstHourNet.p50),when(r.firstRefit,r.runs),when(r.secondShip,r.runs),
      when(r.dearestShip,r.runs),when(r.nothingLeft,r.runs),`${say(r.longestWait.for)}，${Math.round(r.longestWait.minutes)} 分`,
      short?`${short[0]}（${r.brokeRuns}/${r.runs} 局）`:'无'].join(' | ')+' |');
  }
  console.log(`\n每趟净收入折成每小时：`);
  for(const [key,r] of Object.entries(results))if(Object.keys(r.rates).length)
    console.log(`- ${policies[key].label}：`+Object.entries(r.rates).map(([id,s])=>`${id} ${Math.round(s.netPerHour)}`).join('，'));
  console.log(`\n| 船 | 换帆布（撕开／再撕／全破） | 灯具每丢一件后的运费 | 近海补给每丢一件后的运费 | 弃一筐 12 kg 沙丁 |\n|${' --- |'.repeat(5)}`);
  for(const row of costs)console.log('| '+[row.ship,row.canvas.join('／'),row.cargo.glass.join(' → '),row.cargo.offshore?.join(' → ')??'装不了',row.twelveKiloBasket].join(' | ')+' |');
}

async function main(){
  const seeds=Number(option('seeds',20)),only=option('policy');
  assert.ok(Number.isSafeInteger(seeds)&&seeds>=1&&seeds<=1000);assert.ok(Number.isSafeInteger(hours)&&hours>=1);
  if(only)assert.ok(Object.hasOwn(policies,only),'unknown policy');
  const e=await sourceHost(), transactions=await checkTransactions(e), costs=await seaCosts(e), results={};
  for(const key of only?[only]:Object.keys(policies)){
    const rows=[];
    for(let seed=1;seed<=seeds;seed++)rows.push(await simulate(e,key,seed));
    if(process.argv.includes('--trace'))console.error(JSON.stringify({key,seed:1,...rows[0]}));
    results[key]=summarise(rows);
  }
  if(process.argv.includes('--json'))console.log(JSON.stringify({hours,seeds:{start:1,end:seeds},policies,transactions,costs,results},null,2));
  else {
    console.log(`${hours} 小时，每种玩法 ${seeds} 局，固定种子。时间是玩家的钟，快进航程按默认 8 倍算，除非另写。\n`);
    print(results,costs);
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
