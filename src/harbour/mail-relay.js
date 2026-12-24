import { contractWord as w, contractRecord as record, originalContractWord as original } from '../i18n/harbour-contracts.js';
import { t } from '../i18n/language.js';
import { harbourAt, requireHarbour } from './port.js';
import { UI } from '../voyage/aboard.js';
import { Activity } from '../voyage/activity.js';
import { mailRelayBook } from './contract-books.js';
import { randomId } from '../core/voyage-random.js';
import { Boat } from '../vessels/boat-state.js';
import { DEPARTURE, Globe, HARBOURS } from '../world/geography.js';
import { byId, officeIcon, toast } from '../ui/dom.js';
import { M4, angWrap, clamp, lerp, bearingDeg } from '../core/math.js';
import { State, draw, setU } from '../render/gpu.js';
import { Waves } from '../world/waves.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { Weather } from '../world/weather.js';
import { Cam } from '../voyage/camera.js';
import { Chart, bearingText, courseTo, distanceText } from '../navigation/chart.js';

import { PassagePilot } from '../navigation/pilotage.js';


import { S, underway } from '../voyage/state.js';
import { Treasury } from './treasury.js';
import { Ledger } from '../storage/ledger.js';
import { Freight, renderWaveDifficulty } from './freight.js';
import { PortOffice } from './port-office.js';
import { FogVoyage } from './fog-voyage.js';
import { MailboatRenderer } from '../render/passes/mailboat.js';
import { StoryEvents } from '../story/events.js';

// The cape run turns in the bay off the keeper's berth, on the home side.
const capeBerth=HARBOURS.find(port=>port.id==='cape');
const fromCape=(x,z)=>[capeBerth.x-DEPARTURE.x+x,capeBerth.z-DEPARTURE.z+z];
const MailRelay = {
  ...mailRelayBook,
  lines:{
    sound:{name:original('run.sound'),start:fromCape(294,-91),end:fromCape(110,-50),turn:24,speed:1.65,pay:48,
      stops:[original('stop.westbeach'),original('stop.light')],letters:[
        ['cape',original('who.carpenter'),original('letter.template'),original('reply.carpenter')],
        ['home',original('who.maud'),original('letter.home'),original('reply.maud')]]},
    mirror:{name:original('run.mirror'),start:[-1550,805],end:[-1920,1010],turn:39,speed:2.05,pay:145,
      stops:[original('stop.cloud'),original('stop.west')],letters:[
        ['home',original('who.cook'),original('letter.price'),original('reply.cook')],
        ['cape',original('who.ruth'),original('letter.lights'),original('reply.ruth')]]}
  },
  open(draft) { return !!(draft?.offshoreMail?.log?.mirror && draft.offshoreMail.log.squall); },
  get job() {return Ledger.state?.mailRelay?.active;},
  get live() {const j=this.job; return j?.owner===Freight.owner?j:null;},
  letter(j) {return this.lines[j.line].letters[j.delivery];},
  // Constant headway on two straight reaches and their semicircular turns.
  pose(line,travel) {
    const l=this.lines[line], dx=l.end[0]-l.start[0], dz=l.end[1]-l.start[1], len=Math.hypot(dx,dz);
    const arc=Math.PI*l.turn, half=len+arc, cycle=half*2, d=((travel%cycle)+cycle)%cycle;
    const returning=d>=half, leg=d%half, a=clamp((leg-len)/l.turn,0,Math.PI);
    let along=Math.min(leg,len)+l.turn*Math.sin(a), across=l.turn*(1-Math.cos(a));
    if (returning) {along=len-along;across=2*l.turn-across;}
    const ex=dx/len,ez=dz/len, sign=returning?-1:1;
    const vx=sign*(ex*Math.cos(a)-ez*Math.sin(a)), vz=sign*(ez*Math.cos(a)+ex*Math.sin(a));
    return {x:DEPARTURE.x+l.start[0]+ex*along-ez*across,z:DEPARTURE.z+l.start[1]+ez*along+ex*across,
      heading:Math.atan2(vx,vz),speed:l.speed,
      next:(leg<=len+arc*.5)!==returning?1:0,eta:((len+arc*.5-leg+half)%half)/l.speed,half,cycle};
  },
  track(j) {
    if (this.motion?.id!==j.id) this.motion={id:j.id,travel:j.travel};
    return this.motion;
  },
  stopMark(j,i) {
    const l=this.lines[j.line], half=this.pose(j.line,0).half;
    const p=this.pose(j.line,(i?half:half*2)-Math.PI*l.turn*.5);
    return {...p,id:'mail-relay-'+j.line+'-'+i,kind:'sounding',R:6,radius:22,name:record(l.stops[i]),
      description:w('exchangeMark')};
  },
  fix(j=this.live) {
    const boat=this.pose(j.line,this.track(j).travel);
    const dx=Globe.dx(Weather.absX()-boat.x), dz=Weather.absZ()-boat.z;
    const sn=Math.sin(boat.heading),cs=Math.cos(boat.heading);
    const fore=dx*sn+dz*cs, across=dx*cs-dz*sn, margin=Boat.ship.beam*.5;
    const alongside=Math.abs(fore)<=Math.max(9,Boat.ship.length*.31) &&
      Math.abs(across)>=margin*.55+1 && Math.abs(across)<=margin+9;
    const same=Math.abs(angWrap(Boat.heading-boat.heading))<.64;
    const hd=Boat.heading;
    const rel=Math.hypot(Boat.u*Math.sin(hd)+Boat.v*Math.cos(hd)-sn*boat.speed,
      Boat.u*Math.cos(hd)-Boat.v*Math.sin(hd)-cs*boat.speed);
    const matched=Boat.u>.65 && rel<=1.35;
    const side=dx*Math.cos(hd)-dz*Math.sin(hd)<0?original('portSide'):original('starboardSide');
    return {boat,range:Math.hypot(dx,dz),side,alongside,same,matched,ready:alongside&&same&&matched};
  },
  canWork() {
    return underway && Activity.fishing==='off' && !Activity.naturalist && !Activity.temple && Activity.trial!=='sailing' &&
      (!FogVoyage.live || FogVoyage.live.rest);
  },
  checkpoint() {
    const j=this.live;
    if (!j || this.saving) return;
    const snapshot={travel:this.track(j).travel,x:Weather.absX(),z:Weather.absZ()};
    this.saving=true;
    Ledger.change(d=>{
      const a=d.mailRelay.active;
      if (a?.id===j.id && a.owner===Freight.owner && a.phase===j.phase) Object.assign(a,snapshot);
    }).catch(e=>toast(w('saveError',{reason:e.message}))).finally(()=>{this.saving=false;});
  },
  update(dt) {
    const j=this.live;
    if (!j || !underway) return;
    this.track(j).travel+=this.lines[j.line].speed*dt;
    const now=performance.now();
    if (now>(this.saveAt||0)) {this.saveAt=now+6000; this.checkpoint();}
  },
  init() {
    this.card=byId('relay-watch');
    byId('relay-glance').onclick=()=>{Cam.glanceAtCompanion('relay'); this.hud();};
    this.card.onclick=e=>{
      const key=e.target.closest('[data-relay]')?.dataset.relay;
      if (key) this.run(key);
    };
    addEventListener('ledgerchange',()=>this.hud());
  },
  async run(key) {
    if (this.busy) return;
    this.busy=true;
    try {
      const msg=await this.act(key);
      if (msg) {toast(msg);if (PortOffice.panel.open) PortOffice.status.textContent=msg;}
    } catch(e) {
      toast(e.message);if (PortOffice.panel.open) PortOffice.status.textContent=e.message;
    } finally {this.busy=false;this.hud();PortOffice.refresh();}
  },
  async act(key) {
    const j=this.job, port=harbourAt();
    if (key.startsWith('start-')) {
      const line=key.slice(6), l=this.lines[line];
      if (!l || !port) throw Error(w('collectInPort'));
      const id=randomId(4);
      return Ledger.change(d=>{
        requireHarbour(port.id);
        if (!this.open(d) || d.offshoreMail.active) throw Error(w('routesClosed'));
        const b=d.mailRelay;
        if (b.active) throw Error(w('alreadyLoaded'));
        const n=b.done[line]||0;
        b.active={id,line,delivery:n%l.letters.length,phase:'out',owner:Freight.owner,
          travel:(1.63+.24*(n%2))*this.pose(line,0).half,x:Weather.absX(),z:Weather.absZ()};
        return w('bagLoaded');
      });
    }
    if (!j) throw Error(w('alreadyDelivered'));
    if (key==='mark' || key==='stop-0' || key==='stop-1') {
      let goal;
      if (!this.live) goal={x:j.x,z:j.z,id:'relay-pickup',name:w('lastPosition'),kind:'sounding',R:6,radius:23,description:w('resumeMark')};
      else if (j.phase==='back') goal=HARBOURS.find(p=>p.id===this.letter(j)[0]);
      else goal=this.stopMark(j,key==='mark'?this.fix().boat.next:Number(key.slice(-1)));
      UI.locateOnChart(goal); return;
    }
    const result=await Ledger.change(d=>{
      const b=d.mailRelay,a=b.active;
      if (!a || a.id!==j.id || a.phase!==j.phase || a.owner!==j.owner) throw Error(w('handoverChanged'));
      if (key==='resume') {
        if (a.owner===Freight.owner || courseTo(a).range>40) throw Error(w('resumeDistance'));
        a.owner=Freight.owner; this.motion=null;
        return w('resumed');
      }
      if (key==='cancel') {
        if (!port) throw Error(w('returnInPort'));
        requireHarbour(port.id); b.active=null;
        return w('returned');
      }
      if (a.owner!==Freight.owner) throw Error(w('resumeFirst'));
      if (key==='exchange' && a.phase==='out') {
        if (!this.canWork() || !this.fix(a).ready || PortOffice.panel.open) throw Error(w('comeAlongside'));
        a.phase='back'; a.travel=this.track(a).travel; a.x=Weather.absX(); a.z=Weather.absZ();
        return w('swapped',{who:record(this.letter(a)[1])});
      }
      if (key==='deliver' && a.phase==='back') {
        const [to,who,letter,reply]=this.letter(a);
        requireHarbour(to);
        const paid=Treasury.settle(d,this.lines[a.line].pay,w('relayEntry',{job:letter},'zh'),{delivered:true});
        b.done[a.line]=(b.done[a.line]||0)+1; b.last={who,reply,letter}; b.active=null;
        return w('paid',{who:record(who),letter:record(letter),pay:paid.gross});
      }
      throw Error(w('checkSchedule'));
    });
    if (key==='deliver') globalThis.recordLonelySailProgress?.('contract');
    if (key==='exchange') {this.handAt={id:j.id,time:S.simT}; StoryEvents.emit('mailbag',j.line);}
    if (['exchange','cancel','deliver','resume'].includes(key) && /^(mail-relay-|relay-pickup$)/.test(Chart.target?.id||'')) {
      if (PassagePilot.target) PassagePilot.stop();
      Chart.select(null);Chart.updateRoute();
    }
    return result;
  },
  dueAt(port) {
    const j=this.live;
    return j?.phase==='back' && this.letter(j)[0]===port.id;
  },
  office(root,port) {
    if (!this.open(Ledger.state) || Ledger.state.offshoreMail.active) return;
    const j=this.job,b=Ledger.state.mailRelay, box=document.createElement('section');
    box.className='fog-office relay-office';
    const title=document.createElement('strong'),words=document.createElement('p'),actions=document.createElement('div');
    title.textContent=w('relayTitle'); box.append(officeIcon('route'),title);
    const lv=j?.line==='mirror'?3:2;
    box.append(renderWaveDifficulty({level:lv},{lang:t('port-office','tag'), badge:level=>w(lv===3?'waveOpen':'waveLight',{level}),
      tags:[w(lv===3?'mediumSwell':'lowSwell'),w('bagTransfer')]}));
    box.append(words,actions);
    const button=(key,label,disabled=false)=>{
      const btn=document.createElement('button');btn.type='button';btn.dataset.relay=key;btn.dataset.officeKey='relay-'+key;btn.textContent=label;btn.disabled=disabled;
      actions.append(btn);
    };
    if (j) {
      const l=this.lines[j.line], [dest,who,letter]=this.letter(j);
      const receiver=HARBOURS.find(p=>p.id===dest);
      if (!this.live) {
        words.textContent=w('recoverAt',{line:record(l.name),range:distanceText(courseTo(j).range)});
        button('mark',w('markLast'));button('resume',w('pickUpBag'),courseTo(j).range>40);
      } else if (j.phase==='back') {
        words.textContent=w('bagAddress',{letter:record(letter),port:t('port-office',receiver.id),who:record(who),pay:l.pay});
        button('mark',w('markPort',{port:t('port-office',receiver.id)}));button('deliver',w('deliverTo',{who:record(who)}),port!==receiver);
      } else {
        const f=this.fix(j), next=f.boat.next, wait=Math.max(1,Math.round(f.boat.eta));
        words.textContent=w('nextStop',{line:record(l.name),stop:record(l.stops[next]),wait});
        button('stop-'+next,w('meetAt',{stop:record(l.stops[next])}));button('stop-'+(1-next),w('otherEnd'));
      }
      if (port) button('cancel',w('returnBag'));
    } else {
      words.textContent=[b?.last?record(b.last.reply):w('redSail'),w('collectAndExchange')].join(t('port-office','tag')==='en'?' ':'');
      for (const [line,l] of Object.entries(this.lines)) {
        const [dest,who]=l.letters[(b?.done?.[line]||0)%l.letters.length];
        const berth=HARBOURS.find(p=>p.id===dest);
        button('start-'+line,w('runList',{line:record(l.name),port:t('port-office',berth.id),who:record(who),pay:l.pay}),!port);
      }
    }
    box.onclick=e=>{const key=e.target.closest('[data-relay]')?.dataset.relay;if(key)this.run(key);};
    if (j) root.prepend(box);else root.append(box);
  },
  hud() {
    if (!this.card) return;
    const j=this.live;
    this.card.hidden=!j || !this.canWork() || document.querySelector('dialog[open]');
    if (this.card.hidden) return;
    const note=byId('relay-note'), hand=byId('relay-hand'), mark=byId('relay-mark');
    const glance=byId('relay-glance'), f=this.fix(j);
    const lang=t('port-office','tag');
    if (this.card.lang!==lang) {
      this.card.lang=lang;
      const title=w('relayTitle'); this.card.setAttribute('aria-label',title); this.card.querySelector('strong').textContent=title;
      hand.textContent=w('passBag'); glance.textContent=w('glance');
    }
    const inSight=f.range<=110;
    glance.hidden=!inSight;
    glance.setAttribute('aria-pressed',String(Cam.glanceUntil>0 && Cam.glanceSubject==='relay'));
    // Hiding the focused handover button even briefly drops keyboard focus.
    hand.hidden=j.phase==='back' || !inSight;
    mark.hidden=!hand.hidden;
    if (j.phase==='back') {
      const [to,who,letter]=this.letter(j), port=HARBOURS.find(p=>p.id===to);
      note.textContent=w('waiting',{letter:record(letter),port:t('port-office',port.id),who:record(who)});
      mark.textContent=w('markPort',{port:t('port-office',port.id)});return;
    }
    const l=this.lines[j.line];
    if (!inSight) {
      note.textContent=w('underway',{line:record(l.name),range:distanceText(f.range),stop:record(l.stops[f.boat.next])});
      mark.textContent=w('nextTurn');return;
    }
    const knots=(f.boat.speed*1.94384).toFixed(1);
    const cue=f.ready?w('readyCue'):!f.same?w('turnCue'):
      !f.alongside?w('sideCue'):!f.matched?w('speedCue'):w('nearCue');
    note.textContent=w('sailSight',{side:w(f.side===original('portSide')?'portSide':'starboardSide'),meters:Math.round(f.range),heading:bearingText(bearingDeg(f.boat.heading*-1)),knots,cue});
    hand.disabled=!f.ready;
  },
  draw(P,vp,eye) {
    const j=this.live;
    if (!j) return;
    const hull=this.pose(j.line,this.track(j).travel);
    const lamp=MailboatRenderer.drawPacket(P,vp,eye,hull);
    if (this.handAt?.id!==j.id) return lamp;
    const age=S.simT-this.handAt.time;
    if (age>=2.7) return lamp;
    if (!this.bag) {
      const m=new MeshBuilder(), cloth=[.61,.38,.18], cord=[.82,.71,.50];
      for (const [h1,h2,r1,r2] of [[0,.15,.15,.29],[.15,.48,.29,.25],[.48,.63,.25,.11],[.63,.71,.11,.15]])
        m.cyl([0,h1,0],[0,h2,0],r1,r2,9,cloth,0,true);
      m.cyl([0,.59,0],[0,.65,0],.14,.12,9,cord,0,true);
      m.cord([[-.11,.64,0],[-.14,.78,0],[0,.86,0],[.14,.78,0],[.11,.64,0]],.026,.8);
      for (const face of [-1,1]) {
        m.box(-.12,.24,face*.265-.012,.12,.44,face*.265+.012,[.92,.78,.53],0);
        m.box(-.045,.25,face*.281-.008,.045,.32,face*.281+.008,[.62,.07,.035],2);
      }
      this.bag=m.build();
    }
    const x=Globe.dx(hull.x-Waves.originX),z=hull.z-Waves.originZ,cs=Math.cos(hull.heading),sn=Math.sin(hull.heading);
    const side=(Boat.x-x)*cs-(Boat.z-z)*sn>0?1:-1;
    const far=[x+cs*side*1.3,Waves.height(x,z)+1.6,z-sn*side*1.3];
    const near=M4.xform(Boat.model,[-side*Boat.ship.beam*.40,.96,Boat.ship.length*.14]);
    const u=age<1.35?age/1.35:1-(age-1.35)/1.35;
    const at=near.map((v,i)=>lerp(v,far[i],u));
    at[1]+=4*u*(1-u)*1.6;
    setU(P,'uModel',M4.trs(at,hull.heading+u*1.3,.25*Math.sin(Math.PI*u),0));
    draw(P,this.bag,State.opaque);
    return lamp;
  }
};

export { MailRelay };
