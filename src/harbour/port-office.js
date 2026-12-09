import { HARBOURS } from '../world/geography.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, confirmAction, officeIcon } from '../ui/dom.js';
import { Shipyard } from '../vessels/shipyard.js';
import { Weather } from '../world/weather.js';
import { Snd } from '../audio/soundscape.js';
import { underway } from '../voyage/routes.js';
import { Chart, bearingText, chartLeg, compassPoint, courseTo, distanceText } from '../navigation/chart.js';
import { PassagePilot, SailTrial } from '../navigation/pilotage.js';
import { Naturalist } from '../journal/naturalist.js';
import { Archaeology } from '../journal/archaeology.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { VoyageJournal } from '../journal/voyage-journal.js';
import { UI } from '../ui/hud.js';
import { Fishing } from '../fishing/angling.js';
import { FishMarket } from './fish-market.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { Ledger } from '../storage/ledger.js';
import { ShoreSalvage } from './shore-salvage.js';
import { Freight, renderTreasury, renderWaveDifficulty } from './freight.js';
import { FogVoyage } from './fog-voyage.js';
import { activateVoyageAudio, setSail } from '../startup/voyage.js';
import { HarbourContracts } from './contracts.js';
import { FLEET_SPECS } from '../vessels/fleet-catalog.js';
import { isVoyagePreview } from '../voyage/catalog.js';
import { nextVoyageChoices, renderNextVoyage } from './next-voyage.js';

const PortOffice = {
  tab:'freight', busy:false,
  requirePort(id) {
    const port=this.atPort();
    if (!port || port.id!==id) throw Error('回原来那座港再办。');
    return port;
  },
  atPort() {
    return HARBOURS.find(p=>chartLeg(Weather.absX(),Weather.absZ(),p.x,p.z).range<=p.radius) || null;
  },
  init() {
    this.panel=byId('port-office');
    this.content=byId('office-content');
    this.status=byId('office-status');
    byId('port-open').onclick=()=>this.open();
    byId('keeper-call').onclick=()=>{this.open('freight',true); Snd.unfoldPaper(false,'letter');};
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
    this.tab=tab; this.readLetter=false;
    if (tab==='voyages') VoyageLog.flush(true);
    this.status.textContent='';
    this.refresh();
    this.content.scrollTop=0;
  },
  open(tab=this.tab,readLetter=false) {
    if (!VoyageSurvival.canAct) return;
    this.tab=tab; this.readLetter=readLetter;
    if (!this.panel.open) {this.checkpoint(); UI.togglePanel('port-office');}
    this.status.textContent='';
    this.refresh();
  },
  keeperWaiting(port) {
    const ledger=Ledger.state?.freight;
    return port?.id==='home' && ledger && !ledger.cargo && !ledger.lensInstalled;
  },
  refresh() {
    const port=this.atPort();
    byId('keeper-call').hidden=underway || !Ledger.loaded || !this.keeperWaiting(port);
    if (!this.panel?.open || !Ledger.state) return;
    this.readLetter=!!(this.readLetter && this.tab==='freight' && this.keeperWaiting(port));
    this.panel.classList.toggle('reading-letter',this.readLetter);
    this.panel.setAttribute('aria-labelledby',this.readLetter?'keeper-subject':'office-title');
    const close=this.panel.querySelector('.panel-close');
    close.lastElementChild.textContent=this.readLetter?'收起信纸':'回到船上';
    close.setAttribute('aria-label',close.lastElementChild.textContent);
    byId('office-title').textContent=port?.name || '海上翻看';
    byId('office-place').textContent=port ? '港务 · 港区内' : '港务 · 航行中';
    byId('office-balance').textContent=Ledger.loaded ? Ledger.state.coins+' 银币' : '';
    const highlighted=['voyages','postcard'].includes(this.tab) ? 'journal' : this.tab;
    for (const b of this.panel.querySelectorAll('[data-office]')) b.setAttribute('aria-pressed',String(b.dataset.office===highlighted));
    const active=document.activeElement, scroll=this.content.scrollTop;
    const restoreFocus=this.content.contains(active);
    const key=el=>el.id || el.dataset.officeKey || el.dataset.shipyard;
    const previous=restoreFocus && key(active);
    const desk=this.content.querySelector('.freight-counter');
    if (desk) this.browsingFreight=desk.open;
    const share=this.content.querySelector('.treasury-share'), shareOpen=share?.open;
    const focusInShare=share?.contains(active);
    this.content.replaceChildren();
    if (!Ledger.loaded) {this.content.textContent=Ledger.error || '正在读取航海账本…'; return;}
    const contract=HarbourContracts.forTab(this.tab);
    if (['market','fishhold','tackle'].includes(this.tab)) FishMarket.render(this.content,this.tab);
    else if (this.tab==='shipyard') Shipyard.render(this.content);
    else if (this.tab==='next') this.nextVoyage(port);
    else if (contract) contract.office(this.content,port);
    else if (this.tab==='finance') renderTreasury(this.content,shareOpen);
    else if (this.tab==='journal') {
      Naturalist.render(this.content);
      Archaeology.render(this.content,port);
    }
    else if (this.tab==='voyages') VoyageJournal.render(this.content);
    else if (this.tab==='postcard') VoyageJournal.postcard(this.content);
    else this.freight(port);
    if (restoreFocus) {
      const buttons=this.content.querySelectorAll('button:not(:disabled),select:not(:disabled),summary[data-office-key]');
      const next=previous && Array.from(buttons).find(control=>key(control)===previous);
      const summary=focusInShare && this.content.querySelector('.treasury-share summary');
      (next || summary || this.panel.querySelector('[data-office][aria-pressed=true]')).focus({preventScroll:true});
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
  nextVoyage(port) {
    const account=Ledger.state, preview=isVoyagePreview();
    const nearest=port || HARBOURS.reduce((a,b)=>courseTo(a).range<=courseTo(b).range?a:b);
    const available=FLEET_SPECS.filter(ship=>!account.fleet.owned[ship.id] && !account.fleet.salvage?.[ship.id])
      .map(ship=>({name:ship.name,price:Shipyard.unlockStatus(ship,account).activePrice}))
      .filter(ship=>ship.price<=account.coins).sort((a,b)=>a.price-b.price);
    const choices=nextVoyageChoices(account,{
      preview,portId:port?.id,nearestPortId:nearest.id,grade:Boat.ship.grade,
      condition:Shipyard.fit(Boat.ship.id,account.shipyard).condition,
      affordableShip:available[0],knownMarks:Chart.places.map(place=>place.id)
    });
    renderNextVoyage(this.content,choices,choice=>{
      if (choice.close) this.panel.close();
      else if (choice.tab) this.visit(choice.tab);
      else if (choice.mark) {
        const place=Chart.places.find(p=>p.id===choice.mark);
        if (place) UI.locateOnChart(place);
      }
    },preview,account.freight.lensInstalled);
  },
  freight(port) {
    const root=this.content, ledger=Ledger.state.freight;
    FogVoyage.office(root,port);
    const heading=(title,icon,parent=root)=>{
      const h=document.createElement('h3');
      h.className='freight-section-title'; h.append(officeIcon(icon),document.createTextNode(title)); parent.append(h);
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
    };
    const parcel=(list,kind,origin,detail,fee,action)=>{
      const job=Freight.job(kind,origin), card=document.createElement('article');
      card.className='port-row cargo-offer';
      const art=document.createElement('span'), copy=document.createElement('div');
      art.className='cargo-art'; art.dataset.goods=kind==='mail' || kind==='survey' ? 'mail' : origin==='home' ? 'lens' : 'float'; art.setAttribute('aria-hidden','true');
      if (art.dataset.goods==='lens') art.append(officeIcon('crate'));
      const title=document.createElement('strong'), note=document.createElement('small');
      title.textContent=job.name; note.textContent=detail || (job.kg+' 公斤 · '+job.note);
      copy.className='cargo-copy'; copy.append(title,renderWaveDifficulty(Freight.difficulty(kind)),note);
      const footer=document.createElement('footer'), money=document.createElement('span');
      money.className='cargo-fee'; money.append(officeIcon('coin'),document.createTextNode(fee+' 银币'));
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
    if (port && !cargo && !this.readLetter && !isVoyagePreview()) {
      entry('compass','下一程','找一件想做的事；也可以直接出海。',
        button('open-next-voyage','查看方向',()=>this.visit('next')));
    }
    if (cargo) {
      const dest=HARBOURS.find(p=>p.id===cargo.destination), from=HARBOURS.find(p=>p.id===cargo.origin);
      const mark=Freight.nextMark(cargo), station=mark.kind==='sounding';
      heading(cargo.kind==='trade'?'自购玻璃 · 在途':'在途运单','route');
      const status=cargo.kind==='mail' ? '已用 '+Math.floor(cargo.elapsed)+' / 180 秒' : cargo.kind==='survey' ?
        (station?'待测深':'已记水深 '+cargo.station.depth+' 米') : '货物成色 '+Math.round(cargo.condition*100)+'%';
      const leg=from.name+' → '+(station?mark.name+' → ':'')+dest.name;
      parcel(root,cargo.kind,cargo.origin,leg+' · '+Freight.manifestKg(cargo)+' 公斤 · '+status,Freight.payment(cargo),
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
      const cancel=button('cancel',merchant?'放弃货物':'撤单',async()=>{
        if (merchant && !await confirmAction('放弃货物','扔掉这批玻璃？货本和保费不退，互保也不赔。','放弃货物')) return;
        this.run(()=>Freight.cancel(cargo.id),merchant?'这批玻璃已弃置。':'运单已撤回');
      },!live);
      cancel.className='office-cancel';
      entry('back',merchant?'弃货止航':'撤回运单',merchant?'卸下这批玻璃，结束这趟买卖。':'退掉这单就没运费了。',cancel);
    } else if (port) {
      const dest=HARBOURS.find(p=>p!==port), offers=document.createElement('div');
      const letter=this.keeperWaiting(port) && Fishing.phase==='off' && !Naturalist.active && SailTrial.phase!=='sailing';
      let other;
      if (letter) {
        const card=byId('keeper-letter').content.cloneNode(true);
        card.querySelector('footer small').prepend(Freight.job('glass',port.id).kg+' 公斤 · ');
        card.querySelector('footer').append(button('accept-glass','捎上引航灯，出港',()=>this.run(async()=>{
          // Open audio on the actual touch, before waiting on the cargo transaction.
          activateVoyageAudio();
          await Freight.start('glass');
          if (!this.panel.open || this.tab!=='freight') return;
          this.panel.close(); setSail();
          UI.toast('引航灯装船了。朝罗盘上的金标掌舵，红白灯塔下就是栈桥。');
        })));
        root.append(card);
        other=counter('急信、自购玻璃与泊位'); berths=other;
      } else heading('发往'+dest.name,'crate');
      offers.className='freight-offers'; (other || root).append(offers);
      for (const kind of letter?['mail']:['mail','glass']) {
        const feeText=kind==='mail'?'20–36':(!ledger.lensInstalled && port.id==='home'?'16–48 (+72)':'16–48');
        parcel(offers,kind,port.id,'',feeText,
          button('accept-'+kind,'装货接单',()=>this.run(()=>Freight.start(kind),'已装货，收货港已标在罗盘上')));
      }
      if (!this.readLetter) {
        heading('远航委托','compass');
        const voyages=document.createElement('div');
        voyages.className='freight-offers'; root.append(voyages);
        for (const [kind,route] of Object.entries(Freight.routes)) {
          const locked=Boat.ship.grade<route.grade, done=kind==='survey' && ledger.voyages.survey;
          const full=!Shipyard.canLoad(Boat.ship,route.kg);
          const charge=route.minPay===route.pay?route.pay:route.minPay+'–'+route.pay;
          const label=done?'已完成':locked?'需要 '+Shipyard.grades[route.grade]:full?'装载空间不足':'接下委托';
          parcel(voyages,kind,port.id,route.kg+' 公斤 · '+route.note,charge,
            button('accept-'+kind,label,()=>this.run(()=>Freight.start(kind),'委托已接下，第一站已标在罗盘上'),!!(locked || done || full)));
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
    heading('沿岸泊位','anchor',berths);
    for (const p of HARBOURS) {
      const here=p===port, nav=courseTo(p), action=button('mark-'+p.id,here?'本船所在':'设为航标',()=>this.mark(p),here);
      action.className='office-secondary';
      entry(here?'anchor':'pin',p.name,here ? '船在本港水域，能接货、卖鱼、修船。' :
        compassPoint(nav.bearing)+' '+bearingText(nav.bearing)+' · '+distanceText(nav.range)+' · '+p.description,action,berths);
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
    const title=document.createElement('strong'); title.textContent=Freight.job('glass',port.id).name+' · '+dest.name+'收货';
    const quota=Freight.tradeQuota(lotId);
    const turnsToNext=4-(Ledger.state.finance.turn%4);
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
    pricing.textContent='载重 '+lot.kg+' 公斤 · 进货 '+terms.cost+' · 完好收购 '+terms.full+' · 碎货残价 '+terms.salvage+' 银币 · 本航季余 '+quota.left+'/'+quota.cap+' 批（再交 '+turnsToNext+' 单换季）。';
    const policy=document.createElement('small');
    policy.textContent='互保在抵港交货时按成色结算，超过 '+terms.deductible+'% 的破损按比例赔，最高 '+lot.limit+' 银币。货物落海或沉船时运单作废。';
    const quote=document.createElement('p'); quote.className='trade-forecast';
    quote.textContent='完好赚 '+Freight.proceeds(terms,1).profit+' · 全损亏 '+(-Freight.proceeds(terms,0).profit)+
      ' · 保本完好 '+Freight.breakEven(terms)+'%';
    const total=terms.cost+terms.premium, enough=Ledger.state.coins>=total, full=!Shipyard.canLoad(Boat.ship,lot.kg);
    const soldOut=quota.left<=0;
    const buy=button('buy-glass',soldOut?'本航季已售罄':full?'装载空间不足':enough?'付 '+total+' 银币装货':'装货需 '+total+' 银币',()=>{
      this.run(()=>Freight.start('trade',{size:lotId,insured,origin:port.id}),'货本已付，抵港按成色结算。');
    },soldOut || !enough || full);
    card.append(title,renderWaveDifficulty(Freight.difficulty('trade')),pricing,choices,policy,quote,buy);
  }
};

export { PortOffice };
