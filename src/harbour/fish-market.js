import { harbourAt, requireHarbour } from './port.js';
import { harbourTrip, tripsPerSeason } from './voyage-trips.js';
import { fishRecord } from '../storage/account-records.js';
import { randomId } from '../core/voyage-random.js';
import { HARBOURS } from '../world/geography.js';
import { byId, officeIcon } from '../ui/dom.js';
import { courseTo, distanceText } from '../navigation/chart.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { fishingGrounds } from '../fishing/grounds-and-gear.js';
import { Fishing } from '../fishing/angling.js';
import { Galley } from './galley.js';
import { baitPortionsForCatch, cutCatchForBait } from './cut-bait.js';
import { Treasury } from './treasury.js';
import { Ledger } from '../storage/ledger.js';
import { localKeys, parseJSON, readLocal, removeLocal, voyageProgressPrefix, writeLocal } from '../storage/keys.js';
import { PortOffice } from './port-office.js';
import { t } from '../i18n/language.js';
import { fishName as catalogueFishName } from '../i18n/fishing-journal.js';
import { Freight } from './freight.js';
import { Shipyard } from '../vessels/shipyard.js';

const baitPackCounts=[1,2,4];

/* The hold tracks retained fish separately from the lifetime angling journal. */
const FishMarket = {
  ...fishRecord,
  selectedBait:'shrimp', selectedBaitPacks:1, selectedRod:'surf',
  menu:[
    {id:'soup',name:'今日鲜鱼汤',quantity:1,bonus:12,request:'给刚靠岸的船工煮锅热汤，捎一尾小鱼就成。'},
    {id:'grill',name:'盐烤竹荚鱼',species:'scad',quantity:2,bonus:32,request:'客人要一人一尾的盐烤，正差两尾竹荚鱼。'},
    {id:'stew',name:'味噌青花鲭',species:'mackerel',quantity:2,bonus:40,request:'味噌汤底备好了，等两尾青花鲭切段入锅。'},
  ],
  receiptPrefix:voyageProgressPrefix()+'pending-fish.',
  holdKg(market) {
    return Object.values(market.hold).reduce((kg,lot)=>kg+lot.kg,0);
  },
  recordCatch(key,fish,note,kept) {
    const species=fish.species.id, kg=fish.weight, value=this.baseValue[fish.species.rarity]+Math.round(4*kg);
    const log=kept ? VoyageLog.fishEvent(key,'留存'+fish.species.name) : null;
    const slip={species,value,kg,note,kept,log,cargoLoss:Ledger.state.navigation.cargoLoss,archiveId:Ledger.state?.archiveId};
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
    const {species,value}=slip, lot=market.hold[species] ||= {count:0,value:0,kg:0};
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
  grades:{coast:{name:'近岸鱼',home:100,cape:130}, offshore:{name:'外海鱼',home:130,cape:100}},
  stockCap:8, discount:5, recovery:2,
  seasonBonusRate:.35, seasonBonusCap:12,
  seasons:[
    {name:'春汛',port:'home',grade:'coast',reason:'船具铺旁的鱼贩开了盐坛，要收近岸鱼。'},
    {name:'夏汛',port:'cape',grade:'offshore',reason:'白昼长，往来船多，灯岬饭馆添收外海鱼。'},
    {name:'秋汛',port:'home',grade:'coast',reason:'起航港的晒鱼架腾了地方，正收近岸鱼。'},
    {name:'冬汛',port:'cape',grade:'offshore',reason:'灯岬的热汤锅缺外海鱼。'},
  ],
  // A lot left by an older build can name a fish this build no longer lists. It still
  // sells, at the offshore rate, instead of taking the whole market panel down with it.
  unlisted:{name:'未登记的鱼'},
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
      if (rod && market.rods.includes(id)) throw new Error('此竿已在钓具箱中。');
      Treasury.post(draft,-price,'购入'+(bait || rod).name);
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
      Treasury.post(draft,offer+bonus,bonus?'鱼市航季收购':'鱼市卖鱼');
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
      if (market.order) throw new Error('已有一份饭馆委托待交。');
      if (this.servedThisTrip(draft,portId)) throw Error('这家饭馆这趟已经收过鱼。出海一趟再来。');
      const terms=this.terms(draft,portId,recipe);
      if (terms.bonus!==offer.bonus || terms.rate!==offer.rate) throw Error('菜单报价已更新，请重新接单。');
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
      if (!order || order.ticket!==ticket) throw new Error('这份饭馆委托已结束。');
      requireHarbour(order.port);
      if (deliver) {
        if (this.servedThisTrip(draft,order.port)) throw Error('这家饭馆这趟已经收过鱼。出海一趟再来。');
        const recipe=this.menu.find(entry=>entry.id===order.recipe);
        const item=this.ingredients(recipe,market.hold);
        if (!item) throw new Error('鱼舱还缺菜单所需的鱼。');
        if (item.id!==quotedFish.id || item.value!==quotedFish.value) throw Error('舱里能交单的鱼刚变过，再核一眼。');
        const terms=this.contract(order,recipe);
        this.take(market,item.id,recipe.quantity,item.value);
        const fish=Fishing.species.find(f=>f.id===item.id);
        const dish=recipe.id==='soup'?(fish?.name ?? this.unlisted.name)+'鲜汤':recipe.name;
        const receipt=Treasury.settle(draft,this.mealValue(item,terms),'饭馆 · '+dish,{advancesContract:false});
        (market.mealTrips ||= {})[order.port]=harbourTrip(draft).count;
        (market.lastDish ||= {})[order.port]=dish;
        market.ordersCompleted=(market.ordersCompleted || 0)+1;
        market.order=null;
        return dish+'端上桌了。掌勺付了 '+receipt.gross+' 银币'+
          (receipt.withheld?'，其中 '+receipt.withheld+' 还了船贷，实收 '+receipt.net:'')+'。';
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
    const fishName=id=>(species(id) || this.unlisted).name;
    if (!port) root.append(el('p',desk==='fishhold' ? t('fish-sales','offshore') : '海上能看行情，回港才能买卖。','office-offshore'));
    if (desk==='market') {
      const recipes=group('码头饭馆','soup','menu');
      const lastDish=market.lastDish?.[portId];
      if (lastDish) recipes.before(el('p','上回你送来的鱼，做了'+lastDish+'。','market-served'));
      if (market.order) {
        const order=market.order, recipe=this.menu.find(entry=>entry.id===order.recipe);
        const terms=this.contract(order,recipe), item=this.ingredients(recipe,market.hold);
        const fish=species(recipe.species);
        const remaining=recipe.quantity-(market.hold[recipe.species]?.count || 0);
        const need=fish?'还差 '+remaining+' 尾'+fish.name+'，可在'+fish.habitat+'找找。':'还差一尾能抄上船的小鱼。';
        const detail=item?'从舱里取 '+recipe.quantity+' 尾'+fishName(item.id)+'，共 '+this.mealValue(item,terms)+' 银币。':need;
        const line=row(recipes,recipe.name,detail);
        line.classList.add('market-active-order');
        line.querySelector('.port-copy').append(el('small',order.place+'交鱼 · 赏金 '+terms.bonus+' 银币，另付鱼钱。','market-pay'));
        const actions=el('div','','market-actions'); line.append(actions);
        button(actions,'把鱼递给掌勺',()=>this.finish(order.ticket,true,item),!item || portId!==order.port,'market-deliver');
        button(actions,'退单',()=>this.finish(order.ticket,false),portId!==order.port,'market-cancel','已经跟掌勺说好，这道菜另找鱼。');
      } else if (port && this.servedThisTrip(Ledger.state,portId)) {
        recipes.append(el('p','这趟已经收过你的鱼了。离港八百米外，再靠港就有新的委托。'));
      } else {
        // When the hold could supply several dishes, show the matching house specialty before the all-fish soup.
        const choices=this.menu.map(recipe=>({recipe,item:this.ingredients(recipe,market.hold)}));
        choices.sort((a,b)=>(b.item?b.recipe.quantity:0)-(a.item?a.recipe.quantity:0));
        for (const {recipe,item} of choices) {
          const terms=port && this.terms(Ledger.state,portId,recipe);
          const detail=item?'舱里有 '+recipe.quantity+' 尾'+fishName(item.id)+'可做这道菜。':recipe.request;
          const line=row(recipes,recipe.name,detail);
          const pay=terms?(item?'连鱼钱共 '+this.mealValue(item,terms)+' 银币':'另给 '+terms.bonus+' 银币赏金'):'靠港问价';
          line.querySelector('.port-copy').append(el('small',pay,'market-pay'));
          button(line,item?'留给这道菜':'我来捎鱼',()=>this.accept(recipe,portId,terms),!port,'market-order-'+recipe.id,
            item?'掌勺已备好灶，等你把鱼递过来。':'掌勺记下了，回本港时把鱼捎来。');
        }
      }
      if (port) {
        const board=market.hearth?.[portId], hearth=group('饭馆后厨','soup','hearth');
        const favorite=Galley.favorite(portId);
        const tea=market.hearth?.cape?.teaForSister;
        const sister=Galley.sisterAt(portId,Ledger.state);
        if (sister) root.prepend(hearth.parentElement);
        const family=sister?'补网的小禾留了一碗茶饭，想听听阿姊的消息。':
          tea && portId==='home'?'说起那碗'+tea+'茶饭，禾婆婆笑了。「我就知道她还记得。」':
          board?.teaForSister?'小禾在食单上写了「阿姊的'+tea+'茶泡饭」。':'';
        const chalk=board?.signature?'窗边挂着你做的「'+favorite+' · '+board.signature+'」。':
          board && !family?'掌勺记得你上回的「'+board.dish+' · '+board.fish+'」。':'';
        const note=family+chalk || '掌勺留了半炉炭。空手来也能拿一尾小沙丁试试火。';
        const line=row(hearth,'借灶烤鱼',note), enter=el('button','借灶');
        enter.id='galley-open'; enter.type='button'; enter.onclick=()=>Galley.open(port); line.append(enter);
      }
      return;
    }
    if (desk==='fishhold') {
      const hold=group(t('fish-sales','hold'),'fish','hold');
      const portName=id=>t('fish-sales','port-'+id);
      const gradeName=id=>t('fish-sales','grade-'+id);
      const holdFishName=id=>{
        const fish=species(id);
        return fish ? catalogueFishName(fish) ?? fish.name : t('fish-sales','unlisted');
      };
      const order=market.order, reserved=this.reservation(market), soupOffer=this.firstSoupOffer(Ledger.state,portId);
      const season=this.season(Ledger.state), buyer=HARBOURS.find(h=>h.id===season.port);
      const seasonIndex=season.index%this.seasons.length, seasonName=t('fish-sales','season-'+seasonIndex);
      const usedSeason=market.lastTripSeasonSale>=season.index;
      const demand=this.stockCap-this.supply(Ledger.state,buyer.id,season.grade);
      if (reserved && market.hold[reserved.id]) {
        hold.append(el('p',t('fish-sales','reservedLot',{port:order.place,count:reserved.quantity,fish:holdFishName(reserved.id)}),'market-promise'));
      }
      if (!Object.keys(market.hold).length) hold.append(el('p',t('fish-sales','empty')));
      for (const [id,lot] of Object.entries(market.hold)) {
        const grade=this.grade(id);
        const prices=HARBOURS.map(h=>t('fish-sales','priceAtPort',{port:portName(h.id),silver:this.bid(Ledger.state,h.id,grade,lot)}));
        const hint=soupOffer?.id===id ? t('fish-sales','soupQuote',{silver:soupOffer.quote}) : '';
        const line=row(hold,t('fish-sales','lotTitle',{fish:holdFishName(id),count:lot.count,grade:gradeName(grade)}),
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
        if (terms) quoteNotes.push(t('fish-sales',order?'contractedQuote':'restaurantQuote',{dish:recipe.name,rate:terms.rate,bonus:terms.bonus}));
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
        const option=new Option(entry.name,entry.id);
        option.lang='zh-Hans';
        select.add(option);
      }
      select.value=selected; select.id='market-'+key;
      const line=row(shop,'',detail(item));
      const note=line.querySelector('.port-copy small');
      if (item.packPrice!==undefined) note.lang=lang;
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
        !port || coins<price || !!owned,'market-buy-'+key,item.price ? item.name+'已收入钓具箱。' : undefined);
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
    shelf(Fishing.rods.filter(r=>r.price),this.selectedRod,'selectedRod',t('provisions','tackleRod'),r=>r.note);
  }
};

// The stove borrows a fish from the hold only when the player serves it.

export { FishMarket };
