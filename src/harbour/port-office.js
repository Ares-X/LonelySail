import { boatyardErrorText } from '../i18n/boatyard-card.js';
import { ShoreVisit } from './shore-visit.js';
import { harbourAt } from './port.js';
import { harbourTrip, tripsPerSeason } from './voyage-trips.js';
import { Activity } from '../voyage/activity.js';
import { HARBOURS, chartLeg } from '../world/geography.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, confirmAction, officeIcon, settle, toast } from '../ui/dom.js';
import { Shipyard } from '../vessels/shipyard.js';
import { nextEclipse } from '../world/eclipse.js';
import { shipClock } from '../input/helm.js';
import { Weather } from '../world/weather.js';
import { Chart, bearingText, courseTo, distanceText } from '../navigation/chart.js';
import { PassagePilot } from '../navigation/pilotage.js';
import { Naturalist } from '../journal/naturalist.js';
import { Archaeology } from '../journal/archaeology.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { VoyageJournal } from '../journal/voyage-journal.js';
import { lostLedger, shipLedger } from '../journal/ship-ledger.js';

import { FishMarket } from './fish-market.js';
import { deskOpen, desksOpenedBy } from './port-desks.js';
import { Provisions } from './provisions.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { Ledger } from '../storage/ledger.js';
import { ShoreSalvage } from './shore-salvage.js';
import { Freight, renderTreasury, renderWaveDifficulty } from './freight.js';
import { FogVoyage } from './fog-voyage.js';
import { activateVoyageAudio, unfoldPaper } from '../audio/voyage-audio.js';
import { setSail, UI } from '../voyage/aboard.js';
import { HarbourContracts } from './contracts.js';
import { CompassTape } from '../ui/compass-tape.js';
import { chartedPlaceName, chartedPlaceNote } from '../i18n/world-places.js';
import { serviceRecord } from '../i18n/harbour-services.js';
import { S, underway } from '../voyage/state.js';
import { StoryEvents } from '../story/events.js';
import { t } from '../i18n/language.js';
import { towerNews } from './tower-talk.js';
import { storesLots, storesOnOffer, storesTower, towerStores } from './tower-stores.js';
import { contractWord as freightWord } from '../i18n/harbour-contracts.js';
import { boatyardInsurance, boatyardText } from '../i18n/boatyard-card.js';
import { pilotLampCondition, pilotLampError, pilotLampWord as lamps } from '../i18n/pilot-lamps.js';

const officeWord=(key,values)=>t('port-office',key,values);
const actionError=error=>error.code==='wrong-harbor'?officeWord('wrongHarbor'):error.message;

const PortOffice = {
  tab:'freight', busy:false, newDesks:[],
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
      if (!slot) throw Error('Unknown harbor office group: '+station.group);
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
  // Each voyage brought home earns some talk on the quay, and in time another desk.
  landfall({returns,heard,relit}) {
    this.newDesks=desksOpenedBy(returns);
    const talk=[];
    if (relit) talk.push(towerNews(relit));
    if (heard) talk.push(officeWord('quayTalk',{place:chartedPlaceName(heard),note:chartedPlaceNote(heard).match(/^.*?[。.]/)[0]}));
    if (talk.length) toast(talk.join(' '));
  },
  open(tab,readLetter=false) {
    if (!VoyageSurvival.canAct) return;
    // The first look at a harbour opens where there is business; after that the office remembers the page.
    const port=harbourAt();
    if (!port) this.greeted=null;
    else if (!tab && port.id!==this.greeted) { this.greeted=port.id; tab=this.dueHere(port)[0]; }
    this.tab=tab || this.tab; this.readLetter=readLetter;
    if (!this.panel.open) {this.checkpoint(); this.viewedMarket=null; UI.togglePanel('port-office');}
    this.status.textContent=port && this.newDesks.length ?
      officeWord('newDesks',{desks:this.newDesks.map(desk=>officeWord('desk-'+desk)).join(officeWord('deskJoin'))}) : '';
    if (port) this.newDesks=[];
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
    byId('keeper-postmark').textContent=lamps('letterPostmark');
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
      b.hidden=!deskOpen(Ledger.state,tab) && tab!==highlighted && !due.includes(tab);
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
    else if (this.tab==='shipyard') {
      Shipyard.render(this.content,(key,values)=>t('ship-fittings',key,values),boatyardInsurance);
      const {wrecks}=Ledger.state.navigation;
      this.content.querySelector('.yard-policy-card').after(shipLedger(Shipyard.fit(Boat.ship.id).history),...(wrecks.length ? [lostLedger(wrecks)] : []));
    }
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
  async run(action, successMessage, describeError) {
    if (this.busy) return;
    this.busy=true;
    try {
      const message=await action();
      delete this.status.dataset.error;
      this.status.textContent=successMessage || (typeof message==='string' ? message : '');
    } catch (err) {
      this.status.dataset.error='true';
      this.status.textContent=err.code==='wrong-harbor' ? actionError(err) :
        describeError?describeError(err.message):boatyardErrorText(err);
    }
    finally {this.busy=false; this.refresh();}
  },
  mark(port, depart=false) {
    Chart.select(port);
    if (Chart.target!==port) {
      this.status.dataset.error='true';
      this.status.textContent=lamps('errorChanged');
      return;
    }
    const pilot=Chart.pilotage();
    Chart.updateRoute(pilot);
    delete this.status.dataset.error;
    if (depart && ['direct','tack'].includes(pilot.mode)) {
      this.panel.close(); PassagePilot.start(pilot);
    } else {
      PassagePilot.sync(pilot);
      this.status.textContent=lamps(depart?'pilotUnavailable':'waypointSet',{port:serviceRecord(chartedPlaceName(port))});
    }
  },
  freight(port) {
    const root=this.content, ledger=Ledger.state.freight;
    const officeLang=officeWord('tag'), portName=chartedPlaceName;
    const firstLights=(kind,origin)=>kind==='glass' && origin==='home' && !ledger.lensInstalled;
    // Cargo aboard comes first on the desk; rumours wait below it.
    const aboard=Freight.current() || ledger.cargo;
    if (!aboard) FogVoyage.office(root,port);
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
      const pilotLamps=firstLights(kind,origin);
      card.lang=officeLang;
      const art=document.createElement('span'), copy=document.createElement('div');
      art.className='cargo-art'; art.dataset.goods=kind==='mail' || kind==='survey' ? 'mail' : kind==='glass' && origin==='cape' ? 'float' : 'lens'; art.setAttribute('aria-hidden','true');
      if (art.dataset.goods==='lens') art.append(officeIcon('crate'));
      const title=document.createElement('strong'), note=document.createElement('small');
      if (kind==='trade') {
        title.lang=t('port-office','tag');
        title.textContent=t('port-office','glassTradeName'); note.textContent=detail;
      } else if (pilotLamps) {
        title.textContent=lamps('cargo');
        note.textContent=detail || lamps('standalone',{kg:Freight.job(kind,origin).kg});
      } else {
        const job=Freight.job(kind,origin);
        title.textContent=mailOffer?t('port-office','letterOfferTitle'):job.name;
        note.textContent=detail || (mailOffer?t('port-office','letterOfferNote',{kg:job.kg,minutes:Freight.mailMinutes}):freightWord('cargoSize',{kg:job.kg,note:job.note}));
      }
      const rating=renderWaveDifficulty(Freight.difficulty(kind),mailOffer ? {
        lang:t('port-office','tag'),
        badge:level=>t('port-office','letterWaveRating',{level}),
        tags:[t('port-office','letterSwell'),t('port-office','letterFullPay',{minutes:Freight.mailMinutes})],
      } : pilotLamps ? {
        lang:officeLang,badge:level=>lamps('wave',{level}),tags:[lamps('swell'),lamps('fragile')],
      } : undefined);
      copy.className='cargo-copy'; copy.append(title,rating,note);
      const footer=document.createElement('footer'), money=document.createElement('span');
      const feeText=pilotLamps && typeof fee==='string' ? fee :
        t('port-office','balance',{coins:fee});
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

    const live=Freight.current(), cargo=aboard;
    let berths=root;
    // Stores for a burning tower: what they are, what they weigh, and what they are for.
    const stores=()=>{
      const offers=port && !this.readLetter ? storesOnOffer(Ledger.state) : [];
      if (!offers.length) return;
      heading(freightWord('storesTitle'),'crate').lang=officeLang;
      for (const {tower,lot} of offers) {
        const full=!Shipyard.canLoad(Boat.ship,lot.kg+(cargo ? Freight.manifestKg(cargo) : 0));
        entry('crate',freightWord('storesFor',{lot:freightWord('cargo.tower-'+lot.id),tower:t('lighthouses',tower.sea)}),
          freightWord('storesTerms',lot)+freightWord('storesUse-'+lot.id),
          button('stores-'+tower.sea+'-'+lot.id,freightWord(full?'noSpace':'storesBuy'),()=>this.run(()=>Freight.loadStores(tower.sea,lot.id),freightWord('storesLoaded')),
            full || !!cargo && !live || Ledger.state.coins<lot.cost)).lang=officeLang;
      }
    };
    if (cargo?.kind===towerStores) {
      const mark=Freight.nextMark(cargo), lots=storesLots(live || cargo);
      heading(freightWord('storesAboard',{tower:t('lighthouses',storesTower(cargo).sea)}),'route').lang=officeLang;
      if (!live) {
        const back=chartLeg(Weather.absX(),Weather.absZ(),cargo.x,cargo.z);
        entry('compass',lamps('resumeTitle'),lamps('resumeNote',{bearing:bearingText(back.bearing),distance:distanceText(back.range)}),
          button('resume',lamps('resume'),()=>this.run(()=>Freight.resume(cargo.id),lamps('resumed')),back.range>40)).lang=officeLang;
      }
      entry('crate',lots.map(({id})=>freightWord('cargo.tower-'+id)).join(freightWord('storesJoin')),freightWord('storesStowed',{kg:Freight.manifestKg(live || cargo)}),
        button('mark-waypoint',freightWord('markPort',{port:mark.name}),()=>this.mark(mark,!!port))).lang=officeLang;
      if (port && live) entry('back',freightWord('storesReturn'),freightWord('storesReturnNote'),
        button('stores-return',freightWord('storesReturnAction',{silver:lots.reduce((sum,{cost})=>sum+cost,0)}),()=>this.run(()=>Freight.returnStores(cargo.id)))).lang=officeLang;
      stores();
      FogVoyage.office(root,port);
    } else if (cargo) {
      const dest=HARBOURS.find(p=>p.id===cargo.destination), from=HARBOURS.find(p=>p.id===cargo.origin);
      const mark=Freight.nextMark(cargo), station=mark.kind==='sounding', pilotLamps=firstLights(cargo.kind,cargo.origin);
      heading(pilotLamps?lamps('inTransit'):freightWord(cargo.kind==='trade'?'activeGlass':'activeCargo'),'route').lang=officeLang;
      const condition=pilotLampCondition(cargo.condition,pilotLamps);
      const status=cargo.kind==='mail' ? freightWord('mailClock',{used:Math.floor(cargo.elapsed/60),minutes:Freight.mailMinutes}) : cargo.kind==='survey' ?
        (station?officeWord('stationDue'):officeWord('stationDepth',cargo.station)) : condition;
      const leg=portName(from)+' → '+(station?mark.name+' → ':'')+portName(dest), kg=Number(Freight.manifestKg(cargo).toFixed(2));
      const receiptText=pilotLamps ? lamps('weightRoute',{from:portName(from),to:portName(dest),kg,condition})
        : freightWord('cargoLeg',{leg,kg,status});
      const describeError=pilotLamps?pilotLampError:undefined;
      const tag=(note)=>{if (pilotLamps) note.closest('.freight-entry').lang=officeLang;};
      parcel(root,cargo.kind,cargo.origin,receiptText+Freight.damageNote(cargo),Freight.payment(cargo),
        button('deliver',pilotLamps?lamps('handover'):cargo.kind==='survey'?officeWord('handSurvey'):freightWord('collectPay'),
          ()=>this.run(async()=>{
            const receipt=await Freight.deliver(cargo.id,pilotLamps);
            // The lamps answer from the pier: clear the desk so the captain sees them.
            if (pilotLamps) this.panel.close();
            return receipt;
          },undefined,describeError),!live || port!==dest || station));
      if (cargo.kind==='trade') {
        const {cost,premium}=cargo.terms, {sale,claim,profit}=Freight.proceeds(cargo.terms,cargo.condition,Freight.aboardShare(cargo));
        const note=document.createElement('p'); note.className='trade-terms';
        note.textContent=officeWord(profit>=0?'tradeProfit':'tradeLoss',{cost,premium,sale,claim,delta:Math.abs(profit)});
        root.append(note);
      }
      if (!live) {
        const back=chartLeg(Weather.absX(),Weather.absZ(),cargo.x,cargo.z);
        const bearing=bearingText(back.bearing), distance=distanceText(back.range);
        tag(entry('compass',lamps('resumeTitle'),lamps('resumeNote',{bearing,distance}),
          button('resume',lamps('resume'),()=>this.run(()=>Freight.resume(cargo.id),lamps('resumed'),describeError),back.range>40)));
      }
      if (station) {
        const reading=live && Freight.waypointReading(cargo);
        const outside=live && cargo.kind==='survey' && !reading;
        entry('compass',mark.name,outside?freightWord('surveyOutside',{radius:mark.radius}):reading?.hint || mark.description,
          reading?.station?button('record-waypoint',officeWord(cargo.kind==='survey'?'stationSound':'stationSeal'),()=>this.run(()=>Freight.recordWaypoint(cargo))):
            button('mark-waypoint',port===from?lamps('follow'):freightWord('markPort',{port:mark.name}),()=>this.mark(mark,port===from)));
      } else if (live && port===from) {
        tag(entry('helm',lamps('pilot'),lamps('pilotNote'),
          button('pilot',lamps('follow'),()=>this.mark(dest,true))));
      } else if (port!==dest) tag(entry('pin',lamps('receiver'),
        pilotLamps && officeLang==='en'?lamps('receiverNote',{port:portName(dest)}):chartedPlaceNote(dest),
        button('mark-receiver',pilotLamps?lamps('markReceiver'):freightWord('waypointReceiver'),()=>this.mark(dest))));
      const merchant=cargo.kind==='trade';
      const cancelLabel=merchant?t('port-office','glassDiscardAction'):pilotLamps?lamps('cancel'):freightWord('cargoCancel');
      const cancel=button('cancel',cancelLabel,async()=>{
        if (merchant && !await confirmAction(cancelLabel,t('port-office','glassDiscardWarning'),cancelLabel)) return;
        this.run(()=>Freight.cancel(cargo.id),merchant?t('port-office','glassDiscardReceipt'):pilotLamps?lamps('cancelled'):freightWord('cargoCancelled'),describeError);
      },!live);
      cancel.className='office-cancel';
      const discardNote=entry('back',merchant?t('port-office','glassDiscardTitle'):pilotLamps?lamps('cancelTitle'):freightWord('cargoCancelTitle'),
        merchant?t('port-office','glassDiscardDetail'):pilotLamps?lamps('cancelNote'):freightWord('cargoCancelNote'),cancel);
      discardNote.closest('.freight-entry').lang=officeLang;
      FogVoyage.office(root,port);
    } else if (port) {
      const dest=HARBOURS.find(p=>p!==port), offers=document.createElement('div');
      const letter=this.keeperWaiting(port) && Activity.fishing==='off' && !Activity.naturalist && Activity.trial!=='sailing';
      let other;
      if (letter) {
        const card=byId('keeper-letter').content.cloneNode(true);
        card.querySelector('article').lang=officeLang;
        card.querySelector('#keeper-subject').textContent=lamps('letter');
        card.querySelector('blockquote').append(lamps('letterOpening'),document.createElement('br'),
          document.createElement('br'),lamps('letterRequest'));
        card.querySelector('cite').textContent=lamps('letterSignature');
        const foot=card.querySelector('footer');
        foot.querySelector('small').append(lamps('pier',{kg:Freight.job('glass',port.id).kg}),document.createElement('br'),
          lamps('offer',{bonus:Freight.firstLightBonus}));
        const launch=!underway;
        foot.append(button('accept-glass',lamps(launch?'castOff':'take'),()=>this.run(async()=>{
          // Open audio on the actual touch, before waiting on the cargo transaction.
          if (launch) activateVoyageAudio();
          await Freight.start('glass');
          if (!this.panel.open || this.tab!=='freight') return;
          if (!launch) return lamps('loaded');
          this.panel.close(); setSail();
          toast(lamps('castOffReceipt'));
        },undefined,pilotLampError)));
        root.append(card);
        other=counter(freightWord('deskOther')); berths=other;
      } else heading(freightWord('deskBound',{port:portName(dest)}),'crate').lang=officeLang;
      offers.className='freight-offers'; (other || root).append(offers);
      for (const kind of letter?['mail']:['mail','glass']) {
        const mail=kind==='mail', pilotLamps=firstLights(kind,port.id);
        const feeText=mail?'20–36':pilotLamps?lamps('offerShort',{bonus:Freight.firstLightBonus}):'16–48';
        parcel(offers,kind,port.id,'',feeText,
          button('accept-'+kind,mail?t('port-office','letterOfferAccept'):pilotLamps?lamps('take'):freightWord('takeCargo'),()=>this.run(()=>Freight.start(kind),
            mail?t('port-office','letterOfferReceipt'):pilotLamps?lamps('loaded'):freightWord('freightLoaded'),
            pilotLamps?pilotLampError:undefined)),mail);
      }
      for (const kind of HarbourContracts.freightOffers(port)) {
        const job=Freight.job(kind,port.id), full=!Shipyard.canLoad(Boat.ship,job.kg);
        parcel(offers,kind,port.id,'',job.pay,
          button('accept-'+kind,full?freightWord('noSpace'):freightWord('takeCargo'),()=>this.run(()=>Freight.start(kind),freightWord('freightLoaded')),full));
      }
      if (!this.readLetter && deskOpen(Ledger.state,'longRoutes')) {
        heading(officeWord('longRoutes'),'compass');
        const voyages=document.createElement('div');
        voyages.className='freight-offers'; root.append(voyages);
        for (const kind of Object.keys(Freight.routes)) {
          const route=Freight.job(kind,port.id), quota=route.seasonCap && Freight.tradeQuota(kind);
          const locked=Boat.ship.grade<route.grade, done=kind==='survey' && ledger.voyages.survey;
          const full=!Shipyard.canLoad(Boat.ship,route.kg);
          const charge=route.minPay===route.pay?route.pay:route.minPay+'–'+route.pay;
          const exhausted=quota && !quota.left;
          const label=done?officeWord('routeDone'):locked?officeWord('routeGrade',{grade:boatyardText('grade-'+route.grade)}):
            exhausted?officeWord('routeExhausted'):full?freightWord('noSpace'):officeWord('routeAccept');
          const remaining=quota?officeWord('routeQuota',quota):'';
          parcel(voyages,kind,port.id,freightWord('cargoSize',{kg:route.kg,note:route.note+remaining}),charge,
            button('accept-'+kind,label,()=>this.run(()=>Freight.start(kind),officeWord('routeReceipt')),!!(locked || done || full || exhausted)));
        }
      }
      if (deskOpen(Ledger.state,'trade')) this.tradeOffer(other || counter(freightWord('deskTrade')),port,dest,button);
    }
    if (!cargo) stores();
    if (!this.readLetter) {
      const eclipse=port && nextEclipse(S.wt,Weather.hour);
      if (eclipse) {
        const {days,peak,band,kind}=eclipse;
        const date=officeWord(days===0?'today':days===1?'tomorrow':'daysAhead',{days});
        const latitude=kind==='solar' ? officeWord(band<0?'southLatitude':'northLatitude',{degrees:Math.abs(band).toFixed(1)}) : '';
        const note=document.createElement('p');
        note.className='freight-summary';
        note.textContent=officeWord('almanac.'+kind,{date,time:shipClock(peak),latitude});
        root.append(note);
      }
      ShoreSalvage.office(root,port);
      for (const contract of HarbourContracts.entries) {
        const notice=contract.quayNotice?.(port);
        const {tab,icon}=contract.station;
        if (!notice || !deskOpen(Ledger.state,tab)) continue;
        entry(icon,officeWord(tab+'-full'),notice.detail,button(notice.key,notice.action,()=>this.visit(tab)));
      }
    }
    const berthLang=t('port-office','tag');
    heading(t('port-office','coastalBerths'),'anchor',berths).lang=berthLang;
    for (const p of HARBOURS) {
      const here=p===port, nav=courseTo(p), action=button('mark-'+p.id,t('port-office',here?'berthHere':'berthWaypoint'),()=>this.mark(p),here);
      action.className='office-secondary'; action.lang=berthLang;
      const occupied=here && !!cargo;
      const detail=here ? officeWord(occupied?'occupiedBerth':'berthFree') :
        CompassTape.direction(nav.bearing)+' '+bearingText(nav.bearing)+' · '+distanceText(nav.range)+' · '+chartedPlaceNote(p);
      entry(here?'anchor':'pin',portName(p),detail,action,berths).lang=berthLang;
    }
    if (!ledger.completed) return;
    const total=document.createElement('p'); total.className='freight-summary';
    total.lang=officeLang;
    total.textContent=freightWord(ledger.lensInstalled?'settledLight':'settledCount',{count:ledger.completed});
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
    const size=document.createElement('select'); size.id='trade-size'; size.setAttribute('aria-label',officeWord('tradeLot'));
    for (const [id,l] of Object.entries(Freight.lots)) {
      const locked=Ledger.state.finance.turn<l.turn, full=!Shipyard.canLoad(Boat.ship,l.kg);
      const q=Freight.tradeQuota(id);
      const suffix=officeWord(locked?'tradeLocked':full?'tradeFullBoat':q.left<=0?'tradeUnavailable':'tradeLeft',{...q,turn:l.turn});
      const option=new Option(l.name+suffix,id);
      option.disabled=locked || full; size.add(option);
    }
    size.value=lotId;
    size.onchange=()=>{this.tradeSize=size.value; this.refresh();};
    const insure=button('trade-insure',officeWord(insured?'tradeInsuranceOn':'tradeInsuranceOff',lot),()=>{
      this.tradeInsured=!insured; this.refresh();
    });
    insure.className='office-secondary'; insure.setAttribute('aria-pressed',String(insured));
    insure.prepend(officeIcon('hull')); choices.append(size,insure);
    const pricing=document.createElement('p');
    pricing.textContent=officeWord('tradeQuote',{...terms,kg:lot.kg,...quota,trips:tripsToNext});
    const policy=document.createElement('small');
    policy.textContent=officeWord('tradePolicy',{deductible:terms.deductible,limit:lot.limit});
    const total=terms.cost+terms.premium;
    const quote=document.createElement('p'); quote.className='trade-forecast'; quote.lang=t('port-office','tag');
    quote.textContent=t('port-office','glassForecast',{
      profit:Freight.proceeds(terms,1).profit,
      deliveredLoss:-Freight.proceeds(terms,0).profit,
      lostCost:total, breakEven:Freight.breakEven(terms)
    });
    const enough=Ledger.state.coins>=total, full=!Shipyard.canLoad(Boat.ship,lot.kg);
    const soldOut=quota.left<=0;
    const buy=button('buy-glass',soldOut?officeWord('tradeSold'):full?freightWord('noSpace'):officeWord(enough?'tradeBuy':'tradeCannotBuy',{total}),()=>{
      this.run(()=>Freight.start('trade',{size:lotId,insured,origin:port.id}),officeWord('tradeReceipt'));
    },soldOut || !enough || full);
    card.append(title,renderWaveDifficulty(Freight.difficulty('trade')),pricing,choices,policy,quote,buy);
  }
};

export { PortOffice, actionError };
