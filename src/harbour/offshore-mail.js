import { contractWord as w, contractRecord as record, originalContractWord as original } from '../i18n/harbour-contracts.js';
import originalOffice from '../i18n/port-office.zh.js';
import { t as tr } from '../i18n/language.js';
import { harbourAt, requireHarbour } from './port.js';
import { UI } from '../voyage/aboard.js';
import { Activity } from '../voyage/activity.js';
import { offshoreMailBook } from './contract-books.js';
import { randomId } from '../core/voyage-random.js';
import { Waves } from '../world/waves.js';
import { Tide } from '../world/tide.js';
import { Islands } from '../world/coastlines.js';
import { Boat } from '../vessels/boat-state.js';
import { Globe, HARBOURS, chartLeg } from '../world/geography.js';
import { byId, officeIcon, toast } from '../ui/dom.js';
import { TAU, clamp, radiansPerDegree } from '../core/math.js';
import { Shipyard } from '../vessels/shipyard.js';
import { Weather } from '../world/weather.js';
import { Snd } from '../audio/soundscape.js';
import { Cam } from '../voyage/camera.js';
import { Chart, bearingText, courseTo, distanceText } from '../navigation/chart.js';

import { PassagePilot } from '../navigation/pilotage.js';
import { resetInput } from '../input/helm.js';


import { VoyageSurvival } from '../voyage/survival.js';
import { Treasury } from './treasury.js';
import { Ledger } from '../storage/ledger.js';
import { MailRelay } from './mail-relay.js';
import { Freight, renderWaveDifficulty } from './freight.js';
import { PortOffice } from './port-office.js';
import { voyagePosition } from '../voyage/position.js';
import { activateVoyageAudio } from '../audio/voyage-audio.js';
import { MailboatWater } from '../vessels/mailboat.js';
import { underway } from '../voyage/state.js';

const points=['N','NE','E','SE','S','SW','W','NW'];
const compass=deg=>tr('navigation','compass'+points[Math.round(deg/45)%8]);
// The bed from the water's surface at this tide.
const mailboatDepthAt=(x,z)=>Islands.chartDepth(x,z)-Tide.level;

const OffshoreMail = {
  ...offshoreMailBook,
  station:{tab:'mail',group:'quay',label:originalOffice['mail-full'],short:originalOffice['mail-short'],icon:'post'},
  quayNotice() {
    return {key:'open-post',action:w('toPost'),detail:this.book.active ? w('activeRecord') :
      this.book.log.squall ? w('relayReopened') : w('blueLate')};
  },
  get towing() { return this.live?.stage==='tow'; },
  changeApproach(previous,next) { if (this.live && this.mark===previous) this.mark=next; },
  trip:null, busy:false, writing:false, saveAt:0, strain:0,
  stories:{
    mirror:{title:original('story.mirror.title'),person:original('story.mirror.person'),pay:96,
      lead:original('story.mirror.lead'),
      brief:original('story.mirror.brief'),
      boarded:original('story.mirror.boarded'),
      ride:original('story.mirror.ride'),
      tow:original('story.mirror.tow')},
    squall:{title:original('story.squall.title'),person:original('story.squall.person'),pay:380,grade:3,
      lead:original('story.squall.lead'),
      brief:original('story.squall.brief'),
      boarded:original('story.squall.boarded'),
      ride:original('story.squall.ride'),
      tow:original('story.squall.tow')}
  },
  get book() {return Ledger.state?.offshoreMail;},
  get live() {
    const a=this.book?.active;
    return a && !a.rest && a.owner===Freight.owner && a.id===this.trip?.id ? this.trip : null;
  },
  init() { Mailwatch.init(); },
  nearestPort() {
    return HARBOURS.reduce((near,p)=>courseTo(p).range<courseTo(near).range?p:near);
  },
  fix(t=this.live) {
    if (!t) return {};
    const {x,z}=t.hull, leg=courseTo(t.hull), dx=Globe.dx(x-Weather.absX()), dz=z-Weather.absZ();
    const sn=Math.sin(Boat.heading), cs=Math.cos(Boat.heading);
    const fore=dx*sn+dz*cs, across=-dx*cs+dz*sn;
    const alongside=Math.abs(fore)<=Boat.ship.length*.58+6 && Math.abs(across)<=Boat.ship.beam*.5+10 && Math.abs(across)>=Boat.ship.beam*.18;
    const slow=Math.hypot(Boat.u,Boat.v)<=2, home=this.nearestPort(), homeRange=courseTo(home).range;
    const inSearch=courseTo(MailboatWater.site(t.route)).range<=450;
    const onDeck=underway && Activity.fishing==='off' && !Activity.naturalist && !Activity.temple && Activity.trial!=='sailing';
    const hullHomeRange=chartLeg(home.x,home.z,x,z).range, atPort=homeRange<=home.radius;
    const canLand=t.stage!=='search' && atPort && (t.stage!=='tow' || hullHomeRange<=home.radius);
    return {range:leg.range,bearing:leg.bearing,side:across<0?'port':'starboard',alongside,slow,
      homeRange,hullHomeRange,atPort,homeName:home.name,homeId:home.id,strain:this.strain,inSearch,
      canSound:onDeck && t.stage==='search' && inSearch,canBoard:onDeck && t.stage==='search' && alongside && slow,
      canTow:onDeck && (t.stage==='aboard' || t.stage==='ride') && alongside && slow,canLand};
  },
  async save(t) {
    t.boat={...voyagePosition(),flood:VoyageSurvival.flood}; t.seq++;
    const snapshot=structuredClone(t);
    await Ledger.change(d=>{
      const saved=d.offshoreMail.active;
      if (saved?.id!==snapshot.id || saved.owner!==snapshot.owner) throw Error(w('otherVoyage'));
      if (saved.seq<snapshot.seq) d.offshoreMail.active=snapshot;
    });
  },
  checkpoint() {
    const t=this.live;
    if (!t || this.busy || this.writing) return;
    this.writing=true;
    this.save(t).catch(e=>toast(e.message)).finally(()=>{this.writing=false;});
  },
  update(dt) {
    const t=this.live;
    if (!t || !underway || this.busy || dt<=0) return;
    const result=MailboatWater.step(t.hull,dt,t,Boat,{
      wind:Waves.windAng, waveHeight:Waves.Hs, tugX:Weather.absX(), tugZ:Weather.absZ(), depthAt:mailboatDepthAt, stream:Boat.stream
    });
    this.strain=result.strain;
    if (t.stage==='tow' && result.parted) {
      t.stage='aboard'; t.lastSeen={x:t.hull.x,z:t.hull.z}; this.strain=0;
      if (PassagePilot.target) PassagePilot.stop();
      toast(w('slippedLine'));
      this.saveAt=0;
    }
    const now=performance.now();
    if (now>=this.saveAt) {this.saveAt=now+6000; this.checkpoint();}
  },
  async start(route) {
    const story=this.stories[route], port=harbourAt();
    if (!story || !port) throw Error(w('askPost'));
    const seed=crypto.getRandomValues(new Uint32Array(1))[0];
    const t={id:randomId(),owner:Freight.owner,route,stage:'search',line:'long',hull:MailboatWater.spawn(route,seed),
      bearings:[],guess:null,seed,snubber:false,rest:false,seq:0,boat:{...voyagePosition(),flood:VoyageSurvival.flood}};
    await Ledger.change(d=>{
      Shipyard.requireVoyage(d);
      requireHarbour(port.id);
      if (story.grade && Boat.ship.grade<story.grade) throw Error(w('gradeIII'));
      const book=d.offshoreMail;
      if (book.active || book.log[route] || (route==='squall' && !book.log.mirror)) throw Error(w('scheduleChanged'));
      if (d.fogVoyage?.active && !d.fogVoyage.active.rest) throw Error(w('fogBook'));
      t.snubber=book.log.mirror?.outcome==='tow';
      if (book.log.mirror?.outcome==='ride') {
        const site=MailboatWater.site(route), x=site.x+124, z=site.z-90;
        t.bearings.push(this.reading(x,z,t.hull,original('station.passing')));
      }
      book.active=structuredClone(t);
    });
    this.trip=t; this.strain=0; this.saveAt=performance.now()+6000;
    return record(story.brief);
  },
  reading(x,z,hull,station) {
    // An ear can distinguish a sector. A second, crosswise observation narrows it.
    const bearing=(Math.round(chartLeg(x,z,hull.x,hull.z).bearing/10)*10)%360;
    return {x,z,bearing,station};
  },
  async resume() {
    const saved=this.book?.active;
    if (!saved) throw Error(w('mailSettled'));
    if (this.live) return;
    this.trip=await Ledger.change(d=>Shipyard.resumeContract(d,d.offshoreMail.active,saved,d.fogVoyage?.active));
    this.strain=0; this.saveAt=performance.now()+6000;
    return w('backUnderway');
  },
  async land(t) {
    const story=this.stories[t.route], port=harbourAt();
    if (!port || !this.fix(t).canLand) throw Error(w('berthFirst'));
    const outcome=t.stage==='tow'?'tow':'ride';
    const receipt={id:t.id,route:t.route,outcome,port:port.id,bearings:t.bearings.length,pay:story.pay};
    const payment=await Ledger.change(d=>{
      const b=d.offshoreMail;
      if (b.active?.id!==t.id || b.active.owner!==Freight.owner || b.log[t.route]) throw Error(w('alreadyPaid'));
      requireHarbour(port.id);
      const paid=Treasury.settle(d,story.pay,w('postEntry',{job:story.title},'zh'),{delivered:true});
      receipt.withheld=paid.withheld;
      b.log[t.route]=receipt; b.last=receipt; b.active=null;
      VoyageSurvival.recordBerth(d,port.id);
      return paid;
    });
    globalThis.recordLonelySailProgress?.('contract');
    VoyageSurvival.berth=port.id;
    this.trip=null; this.strain=0; this.clearMark();
    const reply=w(payment.withheld?'paidLoan':'paidNoLoan',{story:record(story[outcome]),gross:payment.gross,withheld:payment.withheld,net:payment.net});
    toast(w('arrivalToast',{crew:record(story.person),net:payment.net})); return reply;
  },
  clearMark() {
    if (!this.mark || Chart.target!==this.mark) return;
    if (PassagePilot.target) PassagePilot.stop();
    this.mark=null;
    if (Freight.current()) Freight.markDestination();
    else {Chart.select(null); Chart.updateRoute();}
  },
  showMap(t) {
    const home=this.nearestPort(), site=MailboatWater.site(t.route);
    const place=t.stage==='search'?{...site,description:w('heardMark')}:home;
    this.mark=place; UI.locateOnChart(place);
  },
  async act(key,point) {
    if (this.busy) return;
    this.busy=true;
    try {
      if (key.startsWith('start-')) return await this.start(key.slice(6));
      if (key==='resume') return await this.resume();
      const current=this.live;
      if (!current) throw Error(w('openSearch'));
      if (key==='map') {this.showMap(current); return;}
      if (key==='recover') {
        if (!current.lastSeen || !['aboard','ride'].includes(current.stage)) throw Error(w('missingHull'));
        const place={...current.lastSeen,kind:'sounding',id:'mail-left-hull',R:8,radius:28,name:w('hullMark'),
          description:w('hullMarkNote')};
        this.mark=place; UI.locateOnChart(place); return;
      }
      if (key==='land') return await this.land(current);
      const next=structuredClone(current), f=this.fix(current);
      let reply;
      switch(key) {
        case 'sound': {
          if (!f.canSound) throw Error(w('hornDistance'));
          const r=this.reading(Weather.absX(),Weather.absZ(),next.hull,original('station.ours'));
          const previous=next.bearings.filter(b=>b.station===original('station.ours'));
          if (previous.some(b=>chartLeg(b.x,b.z,r.x,r.z).range<32)) return {...r,recorded:false};
          if (previous.length>=3) next.bearings.splice(next.bearings.indexOf(previous[0]),1);
          next.bearings.push(r); reply={...r,recorded:true}; break;
        }
        case 'pencil': {
          if (next.stage!=='search') throw Error(w('alreadyMet'));
          if (point && !(Number.isFinite(point.x) && Number.isFinite(point.z) && next.bearings.some(b=>chartLeg(b.x,b.z,point.x,point.z).range<=1500)))
            throw Error(w('paperBounds'));
          next.guess=point?{x:point.x,z:point.z}:null; break;
        }
        case 'board':
          if (!f.canBoard) throw Error(w('boardSlow'));
          if (PassagePilot.target) PassagePilot.stop();
          next.stage='aboard'; next.guess=null; reply=record(this.stories[next.route].boarded); break;
        case 'tow':
          if (!f.canTow) throw Error(w('towSlow'));
          next.stage='tow'; next.line='long'; next.hull.lineOut=MailboatWater.ropeLength(next.line); reply=w('towFastened'); break;
        case 'line':
          if (next.stage!=='tow') throw Error(w('towFirst'));
          next.line=next.line==='long'?'short':'long'; break;
        case 'release':
          if (next.stage!=='tow') throw Error(w('alreadyReleased'));
          next.stage='aboard'; reply=w('lineReleased'); break;
        case 'ride':
          if (next.stage!=='aboard' && next.stage!=='tow') throw Error(w('bringCrew'));
          next.stage='ride'; reply=w('rideHome'); break;
        case 'pause':
          next.rest=true; break;
        default: throw Error(w('noHandover'));
      }
      if (key==='board' || key==='release' || (key==='ride' && current.stage==='tow')) next.lastSeen={x:next.hull.x,z:next.hull.z};
      await this.save(next);
      this.trip=next;
      if (key==='pause' || ((key==='sound' || key==='board') && this.mark?.id===MailboatWater.site(next.route).id)) this.clearMark();
      if (typeof reply==='string' && !PortOffice.panel.open) toast(reply);
      return reply;
    } finally {
      this.busy=false;
      if (PortOffice.panel.open) PortOffice.refresh();
      Mailwatch.update();
    }
  },
  // The mail desk also carries the relay bags, so either delivery marks it.
  dueAt(port) { return !!this.fix().canLand || MailRelay.dueAt(port); },
  office(root,port) {
    const book=this.book, active=book.active, last=book.last;
    const card=document.createElement('article'); card.className='offshore-post';
    const title=document.createElement('h3'), words=document.createElement('p'), actions=document.createElement('div');
    const add=(key,label)=>{
      const b=document.createElement('button'); b.type='button'; b.textContent=label; b.dataset.mailOffice=key;
      b.dataset.officeKey='mail-'+key;
      b.onclick=()=>PortOffice.run(()=>this.act(key)); actions.append(b);
    };
    title.append(officeIcon('post'));
    if (active) {
      const t=this.live, story=this.stories[active.route];
      title.append(w('postStory',{title:record(story.title)}));
      if (!t) {words.textContent=w('savedNotes'); add('resume',w('resumeRun'));}
      else {
        words.textContent=t.stage==='search'?record(story.brief):t.stage==='tow'?w('towBoth'):w('aboardEither',{crew:record(story.person)});
        if (this.fix(t).canLand) add('land',w('landHelp'));
        add('map',t.stage==='search'?w('lastBell'):w('routeHome')); add('pause',w('saveRest'));
      }
    } else {
      if (last) {
        const receipt=document.createElement('p'); receipt.className='mail-receipt';
        receipt.textContent=record(this.stories[last.route][last.outcome]);
        card.append(receipt);
      }
      const route=book.log.mirror?'squall':'mirror', story=this.stories[route];
      if (book.log.squall) {
        title.append(w('twoPorts')); card.prepend(title);
        const log=document.createElement('details'), head=document.createElement('summary');
        head.textContent=w('readReceipts'); log.append(head);
        for (const r of Object.values(book.log)) {
          const line=document.createElement('p'), story=this.stories[r.route];
          line.textContent=w('receipt',{title:record(story.title),port:tr('port-office',r.port),pay:r.pay,outcome:record(story[r.outcome])});
          log.append(line);
        }
        card.append(log); MailRelay.office(root,port); root.append(card); return;
      }
      title.append(w('postStory',{title:record(story.title)})); words.textContent=record(story.lead);
      if (port) {
        const locked=story.grade && Boat.ship.grade<story.grade;
        add('start-'+route,locked?w('needsThree'):route==='mirror'?w('answerBell'):w('takeWatch'));
        actions.lastElementChild.disabled=!!locked;
      }
    }
    card.prepend(title);
    const activeRoute=active?.route || (book.log.mirror?'squall':'mirror');
    if (active || !book.log.squall) {
      const squall=activeRoute==='squall';
      title.after(renderWaveDifficulty({level:squall?4:2},{lang:tr('port-office','tag'),badge:level=>w(squall?'waveHeavy':'waveLight',{level}),
        tags:(squall?['heavySeas','findByBell','oceanRun','gradeThreeUp']:['longSwell','findByBell','towOrCarry']).map(key=>w(key))}));
    }
    if (!active || active.stage==='search') {
      const identity=byId('mail-identity').content.cloneNode(true);
      identity.querySelector('img').alt=w('identifyAlt'); identity.querySelector('figcaption').textContent=w('identify');
      card.append(identity);
    }
    card.append(words,actions);
    if (active) root.prepend(card); else root.append(card);
  }
};

// The soundings and boat tracks live in absolute chart coordinates across local-origin shifts.
// Bearings are drawn from the two places the player actually listened. The
// paper never sees the hull position. Its pencil circle is the player's guess.
function listeningLines(sample) {
  const {x:ox,z:oz}=sample[0];
  const point=(x,z)=>({x:-Globe.dx(x-ox),y:oz-z});
  const readings=sample.map(note=>{
    const a=note.bearing*radiansPerDegree;
    return {...point(note.x,note.z),dx:Math.sin(a),dy:-Math.cos(a)};
  });
  const [a,b]=readings;
  let crossing=null;
  if (b) {
    const det=a.dx*b.dy-a.dy*b.dx, qx=b.x-a.x, qy=b.y-a.y;
    if (Math.abs(det)>.21) {
      const da=(qx*b.dy-qy*b.dx)/det, db=(qx*a.dy-qy*a.dx)/det;
      if (Math.min(da,db)>0 && Math.max(da,db)<1200) {
        crossing={x:a.x+a.dx*da,y:a.y+a.dy*da};
      }
    }
  }
  return {ox,oz,point,readings,crossing};
}
const listenAgain=()=>w('plotCrossAgain');

const Mailwatch = {
  card:null, paper:null, busy:false, voyageId:null, feedback:'', until:0, echoTimer:0, nib:null,
  init() {
    this.card=byId('mail-watch'); this.paper=byId('mail-paper'); this.plot=byId('mail-plot');
    byId('mail-fold').onclick=()=>this.fold(!byId('mail-controls').hidden);
    this.card.onclick=e=>{
      const key=e.target.closest('[data-mail-action]')?.dataset.mailAction;
      if (key==='paper') {
        if (!OffshoreMail.live) return;
        this.nib=null; byId('mail-pencil-status').textContent=''; resetInput(); this.paper.showModal(); this.drawPaper(OffshoreMail.live);
      } else if (key==='glance') {Cam.glanceAtCompanion('mail'); this.update();}
      else if (key) this.command(key);
    };
    byId('mail-paper-close').onclick=()=>this.paper.close();
    this.paper.addEventListener('keydown',e=>e.stopPropagation());
    this.paper.addEventListener('close',()=>{
      if (!this.card.hidden) this.card.querySelector('[data-mail-action=paper]:not([hidden])')?.focus({preventScroll:true});
    });
    byId('mail-erase').onclick=()=>this.command('pencil',null);
    this.plot.onclick=e=>{
      const rect=this.plot.getBoundingClientRect();
      this.mark([(e.clientX-rect.left)/rect.width*450,(e.clientY-rect.top)/rect.height*226]);
    };
    this.plot.onkeydown=e=>{
      const moves={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
      if (moves[e.key]) {
        e.preventDefault(); const [x,y]=this.nib || [225,113], [dx,dy]=moves[e.key];
        const step=e.shiftKey?15:5;
        this.nib=[clamp(x+step*dx,5,445),clamp(y+step*dy,5,221)];
        this.drawPaper(OffshoreMail.live);
      } else if (e.key==='Enter' || e.key===' ') {e.preventDefault();this.mark(this.nib || [225,113]);}
    };
  },
  localize() {
    const lang=tr('port-office','tag');
    if (lang===this.card.lang) return;
    this.card.lang=this.paper.lang=lang;
    this.card.setAttribute('aria-label',w('mailWatch')); this.plot.setAttribute('aria-label',w('plotControl'));
    byId('mail-paper-title').textContent=w('plotTitle'); byId('mail-paper-close').textContent=w('toDeck'); byId('mail-erase').textContent=w('erase');
    for (const id of ['paper','board','tow','ride','glance','recover','release','land']) {
      this.card.querySelector('[data-mail-action="'+id+'"]').textContent=w('button.'+id);
    }
    this.fold(byId('mail-controls').hidden);
  },
  fold(shut) {
    byId('mail-controls').hidden=shut;
    const b=byId('mail-fold'); b.textContent=shut?w('expand'):w('collapse');
    b.setAttribute('aria-expanded',String(!shut)); b.setAttribute('aria-label',w(shut?'unfoldHint':'foldHint'));
  },
  mark([x,y]) {
    if (!this.view) return;
    const {ox,oz,scale,tx,ty}=this.view;
    this.command('pencil',{x:ox-(x-tx)/scale,z:oz-(y-ty)/scale});
  },
  async command(key,arg) {
    const trip=OffshoreMail.live;
    if (!trip || this.busy || (key==='sound' && this.echoTimer)) return;
    const trigger=this.card.contains(document.activeElement)?document.activeElement:null;
    this.busy=true; this.update();
    try {
      const f=OffshoreMail.fix();
      if (key==='sound') {
        activateVoyageAudio();
        if (Snd.ready) {
          const t=Snd.ctx.currentTime;
          Snd.tone(t,.26,313,320,.10,Snd.amb,'triangle',.038);
          Snd.tone(t+.30,.15,320,308,.075,Snd.amb,'triangle',.025);
        }
      }
      const result=await OffshoreMail.act(key,arg);
      if (key==='land' && OffshoreMail.book.last?.id===trip.id && !document.querySelector('dialog[open]')) {
        PortOffice.open('mail'); // Read the reply as the crew steps onto the quay.
      }
      if (OffshoreMail.live?.id!==trip.id) return;
      if (key==='sound' && Number.isFinite(result?.bearing)) {
        const b=result.bearing, travel=.51+Math.min(f.range,650)/343;
        if (Snd.ready && Snd.ctx.state==='running') {
          const angle=b*radiansPerDegree;
          const out=Snd.fxPan(.95*Snd.directionPan(-Math.sin(angle),Math.cos(angle)));
          const t=Snd.ctx.currentTime+travel, level=.18/(1+f.range/210);
          for (const beat of [t,t+.27]) {
            Snd.tone(beat,.28,1279,1274,level*.55,out,'sine',.005);
            const ring=Snd.tone(beat,.76,636,633,level,out,'sine',.004);
            if (beat!==t) ring.onended=()=>out.disconnect();
          }
        }
        this.say(w('hornOut'));
        this.echoTimer=setTimeout(()=>{
          this.echoTimer=0;
          if (OffshoreMail.live?.id!==trip.id || OffshoreMail.live.stage!=='search') return;
          this.say(w('twoBells',{direction:compass(b),bearing:bearingText(b),cue:w(result.recorded?'bearingLogged':'tooClose')}));
          this.update();
        },1000*(travel+.27));
      } else if (key==='pencil') {
        this.nib=null;
        byId('mail-pencil-status').textContent=arg?w('plotMarked'):w('plotErased');
      } else if (typeof result==='string') this.say(result);
    } catch (error) {
      if (this.paper.open) byId('mail-pencil-status').textContent=error.message;
      else this.say(error.message);
    } finally {
      this.busy=false;this.update();
      if (trigger && !this.card.hidden && document.activeElement===document.body && !document.querySelector('dialog[open]')) {
        const next=trigger.hidden || trigger.disabled?this.card.querySelector('[data-primary=true]:not([hidden]):enabled'):trigger;
        next?.focus({preventScroll:true});
      }
    }
  },
  say(words) {this.feedback=words;this.feedbackStage=OffshoreMail.live?.stage;this.until=performance.now()+6000;},
  update() {
    if (!this.card) return;
    this.localize();
    const t=typeof OffshoreMail==='undefined'?null:OffshoreMail.live;
    if (t?.id!==this.voyageId) {
      clearTimeout(this.echoTimer); this.echoTimer=0;
      this.voyageId=t?.id; this.until=0; this.nib=null; this.fold(false);
      if (this.paper.open) this.paper.close();
    }
    if (this.paper.open && t?.stage!=='search') this.paper.close();
    if (this.paper.open && t) this.drawPaper(t);
    this.card.hidden=!t || !!t.rest || Activity.fishing!=='off' || Activity.naturalist || Activity.temple ||
      Activity.trial==='sailing' || !!document.querySelector('dialog[open]:not(#mail-paper)');
    if (this.card.hidden) return;
    const f=OffshoreMail.fix(); if (!f) {this.card.hidden=true;return;}
    const otherWatch=!byId('fog-watch').hidden || !byId('shore-watch').hidden;
    if (otherWatch && t.stage==='search' && !f.inSearch) {this.card.hidden=true;return;}
    const crew=record(OffshoreMail.stories[t.route].person);
    const stage=t.stage, notes=t.bearings || [], rail=w(f.side==='port'?'portSide':'starboardSide');
    const labels={}, buttons=[];
    let title, words;
    if (stage==='search') {
      const sighted=f.range<42 || f.canBoard;
      if (sighted) {
        title=w('lostMast');
        words=f.canBoard?w('handOut',{crew}):
          !f.slow?w('easeSail',{rail}):w('approachRail',{rail});
        buttons.push('board','sound');
      } else if (f.inSearch) {
        title=w('listenBell');
        if (t.guess) {
          const g=courseTo(t.guess);
          words=g.range<25?w('searchHere'):w('circledAt',{direction:compass(g.bearing),bearing:bearingText(g.bearing),distance:distanceText(g.range)});
        } else if (notes.length) {
          const b=notes[notes.length-1].bearing;
          const cue=notes.length===1?w('crossTrack'):
            listeningLines(notes.slice(-2)).crossing?w('plotCross'):listenAgain();
          words=w('lastRing',{direction:compass(b),bearing:bearingText(b),cue});
        } else words=w('firstHorn');
        buttons.push('sound');
      } else {
        title=w('lostSail'); words=w('reachSearch');
        labels.map=w('showSearch');buttons.push('map');
      }
      if (notes.length) buttons.push('paper');
      labels.sound=this.echoTimer?w('awaitBell'):w('soundHorn');
    } else if (stage==='tow') {
      const tight=f.strain>.77, line=t.line==='short'?w('shortLine'):w('longLine');
      const left=t.hull.lineOut ?? MailboatWater.ropeLength(t.line);
      const handling=Math.abs(left-MailboatWater.ropeLength(t.line))>.15;
      title=handling?w(t.line==='short'?'shortening':'lengthening',{meters:Math.round(left)}):w('towing',{line});
      words=f.canLand?w('towArrived',{port:tr('port-office',f.homeId)}):
        f.atPort?w('towLag'):
        tight?w('towTight'):
        f.strain>.40?w('towSome'):w('towSlack');
      labels.line=t.line==='short'?w('payOut'):w('haulIn');
      if (f.canLand) buttons.push('land');
      buttons.push('line','release');
      if (!f.atPort && !f.canLand) {labels.map=w('routeHome');buttons.push('map');}
    } else if (stage==='aboard') {
      title=w('aboardCrew',{crew});
      words=f.canTow?w('passengerChoice',{crew}):
        w('canStillTow');
      if (f.canLand) buttons.push('land');
      if (f.canTow) buttons.push('tow');
      buttons.push('ride');
      if (t.lastSeen && f.range>46) buttons.push('recover');
    } else {
      title=w('homeward',{crew}); words=f.canLand?w('landedAt',{port:tr('port-office',f.homeId),crew}):w('onStern',{crew});
      if (t.route==='squall' && !f.canLand && f.homeRange<1400 && Chart.target?.kind==='harbour' && Chart.firstTack)
        words=w('capeAdvice');
      labels.map=w('routeHome'); buttons.push(f.canLand?'land':'map');
      if (!f.canLand && f.canTow) buttons.push('tow');
      else if (!f.canLand && t.lastSeen && f.range>46) buttons.push('recover');
    }
    const write=(id,s)=>{const el=byId(id);if (el.textContent!==s) el.textContent=s;};
    if (f.range<42 || stage==='tow') buttons.push('glance');
    const glance=byId('mail-actions').querySelector('[data-mail-action=glance]');
    glance.setAttribute('aria-pressed',String(Cam.glanceUntil>0 && Cam.glanceSubject==='mail'));
    write('mail-heading',title);write('mail-cue',words);
    const reply=byId('mail-reply'); reply.hidden=stage!==this.feedbackStage || performance.now()>=this.until;
    if (!reply.hidden) write('mail-reply',this.feedback);
    const actions=byId('mail-actions');
    // Keep the current manoeuvre first for both touch and tab navigation.
    buttons.forEach((key,i)=>{
      if (actions.children[i].dataset.mailAction!==key)
        actions.insertBefore(actions.querySelector('[data-mail-action="'+key+'"]'),actions.children[i]);
    });
    for (const b of actions.children) {
      const k=b.dataset.mailAction; b.hidden=!buttons.includes(k);
      if (b.hidden) continue;
      if (labels[k] && b.textContent!==labels[k]) b.textContent=labels[k];
      b.disabled=this.busy || (k==='sound' && (!f.canSound || !!this.echoTimer));
      b.dataset.primary=String(k===buttons[0]);
    }
  },
  drawPaper(t) {
    const sample=(t?.bearings || []).slice(-2);
    if (!sample.length) {this.paper.close();this.view=null;return;}
    const {ox,oz,point,readings,crossing}=listeningLines(sample);
    const boat=point(Weather.absX(),Weather.absZ()), guess=t.guess && point(t.guess.x,t.guess.z);
    const bounds=readings.flatMap(p=>[p,{x:p.x+160*p.dx,y:p.y+160*p.dy}]);
    if (crossing) bounds.push(crossing);
    if (guess) bounds.push(guess);
    if (Math.hypot(boat.x,boat.y)<1000) bounds.push(boat);
    const x0=Math.min(...bounds.map(p=>p.x)), x1=Math.max(...bounds.map(p=>p.x));
    const y0=Math.min(...bounds.map(p=>p.y)), y1=Math.max(...bounds.map(p=>p.y));
    const scale=Math.min(395/Math.max(185,x1-x0),153/Math.max(112,y1-y0));
    const tx=225-(x1+x0)*.5*scale, ty=109-(y1+y0)*.5*scale;
    this.view={ox,oz,tx,ty,scale};
    const px=p=>tx+p.x*scale, py=p=>ty+p.y*scale;
    const c=this.plot.getContext('2d');
    c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,450,226);
    c.strokeStyle='#d3c7ab';c.lineWidth=.65;
    const spacing=scale*(scale>1?25:scale>.35?50:100);
    c.beginPath();
    for(let x=tx%spacing;x<450;x+=spacing){c.moveTo(x,0);c.lineTo(x,226);}
    for(let y=ty%spacing;y<226;y+=spacing){c.moveTo(0,y);c.lineTo(450,y);}
    c.stroke();
    const stroke=(x,y,ex,ey)=>{c.beginPath();c.moveTo(x,y);c.lineTo(ex,ey);c.stroke();};
    const circle=(x,y,r,fill)=>{c.beginPath();c.arc(x,y,r,0,TAU);if(fill)c.fill();else c.stroke();};
    for (const [i,p] of readings.entries()) {
      const x=px(p),y=py(p),fan=58, reach=680;
      c.fillStyle=i?'#49787325':'#b0773a25';
      c.beginPath();c.moveTo(x,y);
      c.lineTo(x+p.dx*reach-p.dy*fan,y+p.dy*reach+p.dx*fan);
      c.lineTo(x+p.dx*reach+p.dy*fan,y+p.dy*reach-p.dx*fan);c.closePath();c.fill();
      c.strokeStyle=c.fillStyle=i?'#306b69':'#93603a';c.lineWidth=1.8;
      c.setLineDash(i?[5,3]:[]);stroke(x,y,x+p.dx*reach,y+p.dy*reach);c.setLineDash([]);
      circle(x,y,3.6,true);
      c.font='bold 11px sans-serif';c.fillText(w(i?'bearingB':'bearingA'),x+5,y-7);
    }
    if (px(boat)>4 && px(boat)<446 && py(boat)>4 && py(boat)<222) {
      c.save();c.translate(px(boat),py(boat));c.rotate(-Boat.heading);
      c.fillStyle='#203e4c';c.strokeStyle='#fff6db';c.lineWidth=1.3;
      c.beginPath();c.moveTo(0,-7);c.lineTo(4.5,6);c.lineTo(0,4);c.lineTo(-4.5,6);c.closePath();c.fill();c.stroke();c.restore();
    }
    if (guess) {
      c.save();c.translate(px(guess),py(guess));c.rotate(-.22);c.setLineDash([5,2]);
      c.strokeStyle='#79483b';c.lineWidth=1.8;
      c.beginPath();c.ellipse(0,0,15,11,0,0,TAU);c.stroke();c.restore();
    }
    if (this.nib) {
      c.strokeStyle='#644038';c.lineWidth=1;
      const [x,y]=this.nib;stroke(x-7,y,x+7,y);stroke(x,y-7,x,y+7);
    }
    c.fillStyle='#f4ecd9';c.fillRect(5,4,23,38);c.fillStyle=c.strokeStyle='#385556';
    c.font='bold 11px sans-serif';c.fillText(tr('navigation','compassN'),10,16);
    c.lineWidth=1.5;stroke(16,36,16,21);stroke(12,26,16,21);stroke(20,26,16,21);
    const metres=scale>1?25:scale>.35?50:100, bar=scale*metres;
    c.fillStyle='#f4ecd9';c.fillRect(5,201,bar+18,20);c.strokeStyle=c.fillStyle='#385556';
    stroke(12,216,12+bar,216);stroke(12,213,12,218);stroke(12+bar,213,12+bar,218);
    c.font='10px sans-serif';c.fillText(metres+' m',12,211);
    const write=(node,s)=>{if (node.textContent!==s) node.textContent=s;};
    write(this.paper.querySelector('.mail-paper-place'),w(t.route==='squall'?'paperStrait':'paperMirror'));
    const reply=byId('mail-paper-reply');
    reply.hidden=this.feedbackStage!==t.stage || performance.now()>=this.until;
    if (!reply.hidden) write(reply,this.feedback);
    write(byId('mail-notes'),sample.map((p,i)=>(w(i?'bearingB':'bearingA'))+' · '+record(p.station || original('station.ours'))+' '+bearingText(p.bearing)).join(this.card.lang==='en'?' / ':'　／　'));
    const clue=sample.length===1?w('plotOne'):
      crossing?w('plotTwo'):listenAgain();
    write(byId('mail-paper-hint'),clue);
    const status=byId('mail-pencil-status');
    if (guess && !status.textContent) status.textContent=w('plotDashed');
    byId('mail-erase').hidden=!guess;
  }
};

export { Mailwatch, OffshoreMail };
