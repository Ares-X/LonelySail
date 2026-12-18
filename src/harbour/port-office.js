import { ShoreVisit } from './shore-visit.js';
import { harbourAt } from './port.js';
import { harbourTrip, tripsPerSeason } from './voyage-trips.js';
import { Activity } from '../voyage/activity.js';
import { HARBOURS, chartLeg } from '../world/geography.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, confirmAction, officeIcon, settle, toast } from '../ui/dom.js';
import { Shipyard } from '../vessels/shipyard.js';
import { Weather } from '../world/weather.js';
import { Chart, bearingText, courseTo, distanceText } from '../navigation/chart.js';
import { PassagePilot } from '../navigation/pilotage.js';
import { Naturalist } from '../journal/naturalist.js';
import { Archaeology } from '../journal/archaeology.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { VoyageJournal } from '../journal/voyage-journal.js';

import { FishMarket } from './fish-market.js';
import { Provisions } from './provisions.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { Ledger } from '../storage/ledger.js';
import { ShoreSalvage } from './shore-salvage.js';
import { Freight, renderTreasury, renderWaveDifficulty } from './freight.js';
import { FogVoyage } from './fog-voyage.js';
import { activateVoyageAudio, unfoldPaper } from '../audio/voyage-audio.js';
import { setSail, UI } from '../voyage/aboard.js';
import { HarbourContracts } from './contracts.js';
import { compassPoint } from '../core/math.js';
import { underway } from '../voyage/state.js';
import { StoryEvents } from '../story/events.js';
import { t } from '../i18n/language.js';
import { boatyardInsurance } from '../i18n/boatyard-card.js';

const PortOffice = {
  tab:'freight', busy:false,
  init() {
    this.panel=byId('port-office');
    this.content=byId('office-content');
    this.status=byId('office-status');
    ShoreVisit.init(this);
    byId('shore-open').onclick=byId('rain-land').onclick=()=>{
      const port=harbourAt();
      if(!port || !VoyageSurvival.canAct)return;
      ShoreVisit.prepare(port);
      UI.togglePanel('shore-visit');
    };
    byId('port-open').onclick=()=>this.open();
    byId('keeper-call').onclick=()=>{this.open('freight',true); unfoldPaper(false,'letter');};
    this.panel.querySelector('.panel-close').onclick=()=>this.panel.close();
    this.panel.addEventListener('click',e=>{
      if (e.target===this.panel) {
        const r=this.panel.getBoundingClientRect();
        if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) this.panel.close();
      }
    });
    const slots=new Map(Array.from(this.panel.querySelectorAll('[data-contract-stations]'),
      slot=>[slot.dataset.contractStations,slot]));
    for (const {station} of HarbourContracts.entries) {
      const slot=slots.get(station.group);
      if (!slot) throw Error('找不到港务页签分组：'+station.group);
      const button=document.createElement('button');
      button.type='button'; button.dataset.office=station.tab;
      button.setAttribute('aria-label',station.label); button.setAttribute('aria-controls','office-content');
      const short=document.createElement('span'), full=document.createElement('span');
      short.className='station-name'; short.textContent=station.short;
      full.className='station-full'; full.textContent=station.label;
      button.append(officeIcon(station.icon),short,full);
      slot.before(button);
    }
    for (const slot of slots.values()) slot.remove();
    for (const b of this.panel.querySelectorAll('[data-office]')) b.onclick=()=>this.visit(b.dataset.office);
    addEventListener('ledgerchange',()=>this.refresh());
    document.addEventListener('visibilitychange',()=>{if (document.hidden) this.checkpoint();});
    addEventListener('pagehide',()=>this.checkpoint());
  },
  checkpoint() { Freight.checkpoint(); HarbourContracts.checkpoint(); },
  visit(tab) {
    this.tab=tab; this.readLetter=false; this.viewedMarket=null;
    if (tab==='voyages') VoyageLog.flush(true);
    this.status.textContent='';
    this.refresh();
    this.content.scrollTop=0;
    settle(this.content); // a new page settles in; ledger refreshes on the same page stay still
  },
  // What this harbour can settle right now, most pressing first.
  dueHere(port) {
    if (!port || !Ledger.loaded) return [];
    const {freight,fishMarket}=Ledger.state, due=[];
    if (freight.cargo && Freight.nextMark(freight.cargo)?.id===port.id) due.push('freight');
    if (Object.values(fishMarket.hold).some(lot=>lot.count>0)) due.push('fishhold');
    if (Shipyard.fit(Boat.ship.id).condition<100) due.push('shipyard');
    return [...due,...HarbourContracts.dueTabs(port)];
  },
  open(tab,readLetter=false) {
    if (!VoyageSurvival.canAct) return;
    // The first look at a harbour opens where there is business; after that the office remembers the page.
    const port=harbourAt();
    if (!port) this.greeted=null;
    else if (!tab && port.id!==this.greeted) { this.greeted=port.id; tab=this.dueHere(port)[0]; }
    this.tab=tab || this.tab; this.readLetter=readLetter;
    if (!this.panel.open) {this.checkpoint(); this.viewedMarket=null; UI.togglePanel('port-office');}
    this.status.textContent='';
    this.refresh();
  },
  keeperWaiting(port) {
    const ledger=Ledger.state?.freight;
    return port?.id==='home' && ledger && !ledger.cargo && !ledger.lensInstalled;
  },
  refresh() {
    const port=harbourAt();
    byId('keeper-call').hidden=underway || !Ledger.loaded || !this.keeperWaiting(port);
    if (!this.panel?.open || !Ledger.state) return;
    this.readLetter=!!(this.readLetter && this.tab==='freight' && this.keeperWaiting(port));
    const text=(key,values)=>t('port-office',key,values);
    const shore=byId('shore-open'), tabs=byId('office-tabs');
    shore.hidden=!port || this.readLetter;
    shore.textContent=text('goAshore');
    tabs.setAttribute('aria-label',text('tabs'));
    for (const group of this.panel.querySelectorAll('[data-office-group]')) {
      const label=text('group-'+group.dataset.officeGroup);
      group.setAttribute('aria-label',label);
      group.querySelector('h3').textContent=label;
    }
    this.panel.classList.toggle('reading-letter',this.readLetter);
    this.panel.setAttribute('aria-labelledby',this.readLetter?'keeper-subject':'office-title');
    const close=this.panel.querySelector('.panel-close');
    const title=byId('office-title'), place=byId('office-place'), balance=byId('office-balance');
    for (const node of [title,place,balance,tabs,shore,close]) node.lang=text('tag');
    close.lastElementChild.textContent=text(this.readLetter?'closeLetter':'back');
    close.setAttribute('aria-label',close.lastElementChild.textContent);
    title.textContent=text(port?.id ?? 'atSea');
    place.textContent=text(port?'inPort':'underway');
    balance.textContent=Ledger.loaded ? text('balance',{coins:Ledger.state.coins}) : '';
    const highlighted=['voyages','postcard'].includes(this.tab) ? 'journal' : this.tab;
    const due=this.dueHere(port);
    for (const b of this.panel.querySelectorAll('[data-office]')) {
      const tab=b.dataset.office;
      const label=text(tab+'-full');
      b.querySelector('.station-name').textContent=text(tab+'-short');
      b.querySelector('.station-full').textContent=label;
      b.setAttribute('aria-label',label);
      b.setAttribute('aria-pressed',String(tab===highlighted));
      b.toggleAttribute('data-due',due.includes(tab));
    }
    const active=document.activeElement, scroll=this.content.scrollTop;
    const restoreFocus=this.content.contains(active);
    const key=el=>el.id || el.dataset.officeKey || el.dataset.shipyard;
    const previous=restoreFocus && key(active);
    const selection=restoreFocus && active.selectionStart!=null ?
      [active.selectionStart,active.selectionEnd,active.selectionDirection] : null;
    const desk=this.content.querySelector('.freight-counter');
    if (desk) this.browsingFreight=desk.open;
    const share=this.content.querySelector('.treasury-share'), shareOpen=share?.open;
    const focusInShare=share?.contains(active);
    this.content.replaceChildren();
    if (!Ledger.loaded) {this.content.textContent=Ledger.error || text('loading'); return;}
    const contract=HarbourContracts.forTab(this.tab);
    if (this.tab==='market' && port && this.viewedMarket!==port.id) {this.viewedMarket=port.id; StoryEvents.emit('fishmarket',port.id);}
    if (this.tab==='tackle') {
      Provisions.render(this.content);
      FishMarket.render(this.content,'tackle');
    } else if (['market','fishhold'].includes(this.tab)) FishMarket.render(this.content,this.tab);
    else if (this.tab==='shipyard') Shipyard.render(this.content,(key,values)=>t('ship-fittings',key,values),boatyardInsurance);
    else if (contract) contract.office(this.content,port);
    else if (this.tab==='finance') renderTreasury(this.content,shareOpen,boatyardInsurance);
    else if (this.tab==='journal') {
      Naturalist.render(this.content);
      Archaeology.render(this.content,port);
    }
    else if (this.tab==='voyages') VoyageJournal.render(this.content);
    else if (this.tab==='postcard') VoyageJournal.postcard(this.content);
    else this.freight(port);
    if (restoreFocus) {
      const controls=this.content.querySelectorAll('button:not(:disabled),select:not(:disabled),input:not(:disabled),textarea:not(:disabled),summary[data-office-key]');
      const next=previous && Array.from(controls).find(control=>key(control)===previous);
      const summary=focusInShare && this.content.querySelector('.treasury-share summary');
      (next || summary || this.panel.querySelector('[data-office][aria-pressed=true]')).focus({preventScroll:true});
      if (next && selection) next.setSelectionRange(...selection);
    }
    this.content.scrollTop=scroll;
  },
  async run(action, successMessage) {
    if (this.busy) return;
    this.busy=true;
    try {
      const message=await action();
      delete this.status.dataset.error;
      this.status.textContent=successMessage || (typeof message==='string' ? message : '');
    } catch (err) {this.status.dataset.error='true'; this.status.textContent=err.message;}
    finally {this.busy=false; this.refresh();}
  },
  mark(port, depart=false) {
    Chart.select(port);
    const pilot=Chart.pilotage();
    Chart.updateRoute(pilot);
    delete this.status.dataset.error;
    if (depart && ['direct','tack'].includes(pilot.mode)) {
      this.panel.close(); PassagePilot.start(pilot);
    } else {
      PassagePilot.sync(pilot);
      this.status.textContent=depart?'眼下风向或水深不便引航，先自己掌舵。':'已在罗盘标出'+port.name;
    }
  },
  freight(port) {
    const root=this.content, ledger=Ledger.state.freight;
    FogVoyage.office(root,port);
    const heading=(title,icon,parent=root)=>{
      const h=document.createElement('h3');
      h.className='freight-section-title'; h.append(officeIcon(icon),document.createTextNode(title)); parent.append(h);
      return h;
    };
    const button=(key,label,action,disabled=false)=>{
      const b=document.createElement('button');
      b.type='button'; b.dataset.officeKey=key; b.textContent=label; b.disabled=disabled; b.onclick=action;
      return b;
    };
    const entry=(icon,title,detail,action,parent=root)=>{
      const row=document.createElement('div'), copy=document.createElement('div');
      row.className='port-row freight-entry'; copy.className='port-copy';
      const name=document.createElement('strong'), note=document.createElement('small');
      name.textContent=title; note.textContent=detail; copy.append(name,note); row.append(officeIcon(icon),copy,action); parent.append(row);
      return note;
    };
    const parcel=(list,kind,origin,detail,fee,action,mailOffer=false)=>{
      const card=document.createElement('article');
      card.className='port-row cargo-offer';
      const art=document.createElement('span'), copy=document.createElement('div');
      art.className='cargo-art'; art.dataset.goods=kind==='mail' || kind==='survey' ? 'mail' : kind==='glass' && origin==='cape' ? 'float' : 'lens'; art.setAttribute('aria-hidden','true');
      if (art.dataset.goods==='lens') art.append(officeIcon('crate'));
      const title=document.createElement('strong'), note=document.createElement('small');
      if (kind==='trade') {
        title.lang=t('port-office','tag');
        title.textContent=t('port-office','glassTradeName'); note.textContent=detail;
      } else {
        const job=Freight.job(kind,origin);
        title.textContent=mailOffer?t('port-office','letterOfferTitle'):job.name;
        note.textContent=detail || (mailOffer?t('port-office','letterOfferNote',{kg:job.kg,minutes:Freight.mailMinutes}):job.kg+' 公斤 · '+job.note);
      }
      const rating=renderWaveDifficulty(Freight.difficulty(kind),mailOffer ? {
        lang:t('port-office','tag'),
        badge:level=>t('port-office','letterWaveRating',{level}),
        tags:[t('port-office','letterSwell'),t('port-office','letterFullPay',{minutes:Freight.mailMinutes})],
      } : undefined);
      copy.className='cargo-copy'; copy.append(title,rating,note);
      const footer=document.createElement('footer'), money=document.createElement('span');
      const feeText=mailOffer?t('port-office','balance',{coins:fee}):fee+' 银币';
      money.className='cargo-fee'; money.append(officeIcon('coin'),document.createTextNode(feeText));
      if (mailOffer) title.lang=note.lang=money.lang=action.lang=t('port-office','tag');
      footer.append(money,action); card.append(art,copy,footer); list.append(card);
    };

    const counter=label=>{
      const details=document.createElement('details'), summary=document.createElement('summary');
      details.className='freight-counter'; details.open=!!this.browsingFreight;
      summary.dataset.officeKey='freight-counter'; summary.textContent=label;
      details.append(summary); root.append(details); return details;
    };

    const live=Freight.current(), cargo=live || ledger.cargo;
    let berths=root;
    if (cargo) {
      const dest=HARBOURS.find(p=>p.id===cargo.destination), from=HARBOURS.find(p=>p.id===cargo.origin);
      const mark=Freight.nextMark(cargo), station=mark.kind==='sounding';
      heading(cargo.kind==='trade'?'自购玻璃 · 在途':'在途运单','route');
      const status=cargo.kind==='mail' ? '已用 '+Math.floor(cargo.elapsed/60)+' / '+Freight.mailMinutes+' 分钟' : cargo.kind==='survey' ?
        (station?'待测深':'已记水深 '+cargo.station.depth+' 米') : '货物成色 '+Math.round(cargo.condition*100)+'%';
      const leg=from.name+' → '+(station?mark.name+' → ':'')+dest.name;
      parcel(root,cargo.kind,cargo.origin,leg+' · '+Number(Freight.manifestKg(cargo).toFixed(2))+' 公斤 · '+status,Freight.payment(cargo),
        button('deliver',cargo.kind==='survey'?'交测绘簿':'交货收款',()=>this.run(()=>Freight.deliver(cargo.id)),!live || port!==dest || station));
      if (cargo.kind==='trade') {
        const {cost,premium}=cargo.terms, {sale,claim,profit}=Freight.proceeds(cargo.terms,cargo.condition);
        const note=document.createElement('p'); note.className='trade-terms';
        note.textContent='已付货本 '+cost+' · 保费 '+premium+'。当前货款 '+sale+'、赔付 '+claim+'，抵港预计'+
          (profit>=0?'赚 ':'亏 ')+Math.abs(profit)+' 银币。';
        root.append(note);
      }
      if (!live) {
        const back=chartLeg(Weather.absX(),Weather.absZ(),cargo.x,cargo.z);
        entry('compass','接回在途货物','上次船位在 '+bearingText(back.bearing)+' · '+distanceText(back.range)+'。靠近 40 米接回后，可继续运送或撤单。',
          button('resume','接续运单',()=>this.run(()=>Freight.resume(cargo.id),'已接回货物'),back.range>40));
      }
      if (station) {
        const reading=live && Freight.waypointReading(cargo);
        entry('compass',mark.name,reading?.hint || mark.description,
          reading?.station?button('record-waypoint',cargo.kind==='survey'?'记录水深':'核对封条',()=>this.run(()=>Freight.recordWaypoint(cargo))):
            button('mark-waypoint',port===from?'循标出港':'标出'+mark.name,()=>this.mark(mark,port===from)));
      } else if (live && port===from) {
        entry('helm','港口领航','沿标自动行驶，也可收起港务，亲自掌舵。',button('pilot','循标出港',()=>this.mark(dest,true)));
      } else entry('pin','收货泊位',dest.description,button('mark-receiver','标往收货港',()=>this.mark(dest)));
      const merchant=cargo.kind==='trade';
      const cancelLabel=merchant?t('port-office','glassDiscardAction'):'撤单';
      const cancel=button('cancel',cancelLabel,async()=>{
        if (merchant && !await confirmAction(cancelLabel,t('port-office','glassDiscardWarning'),cancelLabel)) return;
        this.run(()=>Freight.cancel(cargo.id),merchant?t('port-office','glassDiscardReceipt'):'运单已撤回');
      },!live);
      cancel.className='office-cancel';
      const discardNote=entry('back',merchant?t('port-office','glassDiscardTitle'):'撤回运单',
        merchant?t('port-office','glassDiscardDetail'):'撤回运单后，不再领取这趟运费。',cancel);
      if (merchant) discardNote.closest('.freight-entry').lang=t('port-office','tag');
    } else if (port) {
      const dest=HARBOURS.find(p=>p!==port), offers=document.createElement('div');
      const letter=this.keeperWaiting(port) && Activity.fishing==='off' && !Activity.naturalist && Activity.trial!=='sailing';
      let other;
      if (letter) {
        const card=byId('keeper-letter').content.cloneNode(true);
        card.querySelector('footer small').prepend(Freight.job('glass',port.id).kg+' 公斤 · ');
        const launch=!underway;
        card.querySelector('footer').append(button('accept-glass',launch?'带上引航灯，启航':'接下引航灯',()=>this.run(async()=>{
          // Open audio on the actual touch, before waiting on the cargo transaction.
          if (launch) activateVoyageAudio();
          await Freight.start('glass');
          if (!this.panel.open || this.tab!=='freight') return;
          if (!launch) return '引航灯已装船。选“循标出港”前往灯岬港，或先上岸走走。';
          this.panel.close(); setSail();
          toast('灯已装船。朝罗盘金标航行，红白灯塔下就是栈桥。');
        })));
        root.append(card);
        other=counter('急信、转运、自购玻璃与泊位'); berths=other;
      } else heading('发往'+dest.name,'crate');
      offers.className='freight-offers'; (other || root).append(offers);
      for (const kind of letter?['mail']:['mail','glass']) {
        const mail=kind==='mail';
        const feeText=mail?'20–36':(!ledger.lensInstalled && port.id==='home'?'16–48 (+72)':'16–48');
        parcel(offers,kind,port.id,'',feeText,
          button('accept-'+kind,mail?t('port-office','letterOfferAccept'):'接下货物',()=>this.run(()=>Freight.start(kind),
            mail?t('port-office','letterOfferReceipt'):'货已装船，收货港已标在罗盘上。')),mail);
      }
      for (const kind of HarbourContracts.freightOffers(port)) {
        const job=Freight.job(kind,port.id), full=!Shipyard.canLoad(Boat.ship,job.kg);
        parcel(offers,kind,port.id,'',job.pay,
          button('accept-'+kind,full?'装载空间不足':'接下货物',()=>this.run(()=>Freight.start(kind),job.name+'已装船，收货港已标在罗盘上。'),full));
      }
      if (!this.readLetter) {
        heading('远航委托','compass');
        const voyages=document.createElement('div');
        voyages.className='freight-offers'; root.append(voyages);
        for (const kind of Object.keys(Freight.routes)) {
          const route=Freight.job(kind,port.id), quota=route.seasonCap && Freight.tradeQuota(kind);
          const locked=Boat.ship.grade<route.grade, done=kind==='survey' && ledger.voyages.survey;
          const full=!Shipyard.canLoad(Boat.ship,route.kg);
          const charge=route.minPay===route.pay?route.pay:route.minPay+'–'+route.pay;
          const exhausted=quota && !quota.left;
          const label=done?'已完成':locked?'需要 '+Shipyard.grades[route.grade]:exhausted?'本航季已接满':full?'装载空间不足':'接下委托';
          const remaining=quota?' · 本航季剩 '+quota.left+' / '+quota.cap+' 单':'';
          parcel(voyages,kind,port.id,route.kg+' 公斤 · '+route.note+remaining,charge,
            button('accept-'+kind,label,()=>this.run(()=>Freight.start(kind),'委托已接下，第一站已标在罗盘上'),!!(locked || done || full || exhausted)));
        }
      }
      this.tradeOffer(other || counter('自购玻璃 · 看进价'),port,dest,button);
    }
    if (!this.readLetter) {
      ShoreSalvage.office(root,port);
      for (const contract of HarbourContracts.entries) {
        const notice=contract.quayNotice?.(port);
        if (!notice) continue;
        const {tab,icon,label}=contract.station;
        entry(icon,label,notice.detail,button(notice.key,notice.action,()=>this.visit(tab)));
      }
    }
    const berthLang=t('port-office','tag');
    heading(t('port-office','coastalBerths'),'anchor',berths).lang=berthLang;
    for (const p of HARBOURS) {
      const here=p===port, nav=courseTo(p), action=button('mark-'+p.id,t('port-office',here?'berthHere':'berthWaypoint'),()=>this.mark(p),here);
      action.className='office-secondary'; action.lang=berthLang;
      const occupied=here && !!cargo;
      const detail=here ? (occupied ? t('port-office','occupiedBerth') : '船在本港水域，能接货、卖鱼、修船。') :
        compassPoint(nav.bearing)+' '+bearingText(nav.bearing)+' · '+distanceText(nav.range)+' · '+p.description;
      const note=entry(here?'anchor':'pin',p.name,detail,action,berths);
      if (occupied) note.lang=t('port-office','tag');
    }
    if (!ledger.completed) return;
    const total=document.createElement('p'); total.className='freight-summary';
    total.textContent='跑完 '+ledger.completed+' 趟货'+(ledger.lensInstalled?' · 灯岬栈桥的绿灯已亮':'');
    root.append(total);
  },
  tradeOffer(root,port,dest,button) {
    const lotId=this.tradeSize==='large' && Ledger.state.finance.turn>=Freight.lots.large.turn &&
      Shipyard.canLoad(Boat.ship,Freight.lots.large.kg) ? 'large' : 'small';
    const insured=!!this.tradeInsured;
    const terms=Freight.terms(lotId,insured), lot=Freight.lots[lotId];
    const card=document.createElement('section'); card.className='trade-offer'; root.append(card);
    const title=document.createElement('strong'); title.lang=t('port-office','tag');
    title.textContent=t('port-office','glassTradeDelivery',{cargo:t('port-office','glassTradeName'),port:t('port-office',dest.id)});
    const quota=Freight.tradeQuota(lotId);
    const tripsToNext=tripsPerSeason-(harbourTrip(Ledger.state).count%tripsPerSeason);
    const choices=document.createElement('div'); choices.className='trade-choices';
    const size=document.createElement('select'); size.id='trade-size'; size.setAttribute('aria-label','采购批量');
    for (const [id,l] of Object.entries(Freight.lots)) {
      const locked=Ledger.state.finance.turn<l.turn, full=!Shipyard.canLoad(Boat.ship,l.kg);
      const q=Freight.tradeQuota(id);
      const suffix=locked?' · 跑满 '+l.turn+' 笔后开放':full?' · 本船载重不足':q.left<=0?' · 本季售罄':' · 本季余 '+q.left+'/'+q.cap;
      const option=new Option(l.name+suffix,id);
      option.disabled=locked || full; size.add(option);
    }
    size.value=lotId;
    size.onchange=()=>{this.tradeSize=size.value; this.refresh();};
    const insure=button('trade-insure',(insured?'已选互保':'加购互保')+' · '+lot.premium+' 银币',()=>{
      this.tradeInsured=!insured; this.refresh();
    });
    insure.className='office-secondary'; insure.setAttribute('aria-pressed',String(insured));
    insure.prepend(officeIcon('hull')); choices.append(size,insure);
    const pricing=document.createElement('p');
    pricing.textContent='载重 '+lot.kg+' 公斤 · 进货 '+terms.cost+' · 完好收购 '+terms.full+' · 碎货残价 '+terms.salvage+' 银币 · 本航季余 '+quota.left+'/'+quota.cap+' 批（再出海 '+tripsToNext+' 趟换季）。';
    const policy=document.createElement('small');
    policy.textContent='互保在抵港交货时按成色结算，超过 '+terms.deductible+'% 的破损按比例赔，最高 '+lot.limit+' 银币。货物落海或沉船时运单作废。';
    const total=terms.cost+terms.premium;
    const quote=document.createElement('p'); quote.className='trade-forecast'; quote.lang=t('port-office','tag');
    quote.textContent=t('port-office','glassForecast',{
      profit:Freight.proceeds(terms,1).profit,
      deliveredLoss:-Freight.proceeds(terms,0).profit,
      lostCost:total, breakEven:Freight.breakEven(terms)
    });
    const enough=Ledger.state.coins>=total, full=!Shipyard.canLoad(Boat.ship,lot.kg);
    const soldOut=quota.left<=0;
    const buy=button('buy-glass',soldOut?'本航季已售罄':full?'装载空间不足':enough?'付 '+total+' 银币装货':'装货需 '+total+' 银币',()=>{
      this.run(()=>Freight.start('trade',{size:lotId,insured,origin:port.id}),'货本已付，抵港按成色结算。');
    },soldOut || !enough || full);
    card.append(title,renderWaveDifficulty(Freight.difficulty('trade')),pricing,choices,policy,quote,buy);
  }
};

export { PortOffice };
