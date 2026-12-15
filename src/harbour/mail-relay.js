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
    sound:{name:'岬南班',start:fromCape(294,-91),end:fromCape(110,-50),turn:24,speed:1.65,pay:48,
      stops:['西滩折返点','近灯折返点'],letters:[
        ['cape','栈桥木匠','帆骨纸样','木匠把纸样压在船板上，用炭笔圈住要削薄的一截。'],
        ['home','禾婆婆','灯岬家书','禾婆婆把信念给饭馆的人听，末尾的两行留到回家再读。']]},
    mirror:{name:'镜海班',start:[-1550,805],end:[-1920,1010],turn:39,speed:2.05,pay:145,
      stops:['云影折返点','西洋折返点'],letters:[
        ['home','港口掌勺','盐货回信','掌勺读完价目，当晚把腌好的青鱼挂上梁。'],
        ['cape','守灯的阿岚','镜海外灯表','阿岚把新的灯时抄在塔门里，给晚归的海员留了一盏。']]}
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
    return {...p,id:'mail-relay-'+j.line+'-'+i,kind:'sounding',R:6,radius:22,name:l.stops[i],
      description:'守候同向驶来的班船，解下邮袋递到对面。'};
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
    const side=dx*Math.cos(hd)-dz*Math.sin(hd)<0?'左舷':'右舷';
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
    }).catch(e=>toast('邮班船位未记下 · '+e.message)).finally(()=>{this.saving=false;});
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
      if (!l || !port) throw Error('靠港领取邮袋。');
      const id=randomId(4);
      return Ledger.change(d=>{
        requireHarbour(port.id);
        if (!this.open(d) || d.offshoreMail.active) throw Error('先办妥失帆邮艇的托付，邮路才会复航。');
        const b=d.mailRelay;
        if (b.active) throw Error('已有一袋邮要递。');
        const n=b.done[line]||0;
        b.active={id,line,delivery:n%l.letters.length,phase:'out',owner:Freight.owner,
          travel:(1.63+.24*(n%2))*this.pose(line,0).half,x:Weather.absX(),z:Weather.absZ()};
        return '邮袋已上船。选折返点，在邮船回来前进到同一条航道。';
      });
    }
    if (!j) throw Error('这袋邮已办妥。');
    if (key==='mark' || key==='stop-0' || key==='stop-1') {
      let goal;
      if (!this.live) goal={x:j.x,z:j.z,id:'relay-pickup',name:'邮袋上次船位',kind:'sounding',R:6,radius:23,description:'到这里接回保存的邮袋。'};
      else if (j.phase==='back') goal=HARBOURS.find(p=>p.id===this.letter(j)[0]);
      else goal=this.stopMark(j,key==='mark'?this.fix().boat.next:Number(key.slice(-1)));
      UI.locateOnChart(goal); return;
    }
    const result=await Ledger.change(d=>{
      const b=d.mailRelay,a=b.active;
      if (!a || a.id!==j.id || a.phase!==j.phase || a.owner!==j.owner) throw Error('邮袋已交接，请查看柜台记录。');
      if (key==='resume') {
        if (a.owner===Freight.owner || courseTo(a).range>40) throw Error('请驶回邮袋上次所在的水面，靠近四十米内接回。');
        a.owner=Freight.owner; this.motion=null;
        return '已接回邮袋和班表。';
      }
      if (key==='cancel') {
        if (!port) throw Error('靠港才能把这袋邮交回柜台。');
        requireHarbour(port.id); b.active=null;
        return '柜台收回邮袋，请下一班带走。';
      }
      if (a.owner!==Freight.owner) throw Error('先接回上次的邮袋。');
      if (key==='exchange' && a.phase==='out') {
        if (!this.canWork() || !this.fix(a).ready || PortOffice.panel.open) throw Error('并到邮船舷侧，同向跟上她的速度再递袋。');
        a.phase='back'; a.travel=this.track(a).travel; a.x=Weather.absX(); a.z=Weather.absZ();
        return '两袋邮换过手。回袋写给'+this.letter(a)[1]+'。';
      }
      if (key==='deliver' && a.phase==='back') {
        const [to,who,letter,reply]=this.letter(a);
        requireHarbour(to);
        const paid=Treasury.settle(d,this.lines[a.line].pay,'交邮 · '+letter);
        b.done[a.line]=(b.done[a.line]||0)+1; b.last={who,reply,letter}; b.active=null;
        return who+'收到了'+letter+'。邮资 '+paid.gross+' 银币。';
      }
      throw Error('这一步需要再看一眼班表。');
    });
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
    title.textContent='外海交邮'; box.append(officeIcon('route'),title);
    const lv=j?.line==='mirror'?3:2;
    box.append(renderWaveDifficulty({level:lv, tags:['涌浪 '+(lv===3?'中涌':'微涌'),'货约 并舷换袋']}));
    box.append(words,actions);
    const button=(key,label,disabled=false)=>{
      const btn=document.createElement('button');btn.type='button';btn.dataset.relay=key;btn.dataset.officeKey='relay-'+key;btn.textContent=label;btn.disabled=disabled;
      actions.append(btn);
    };
    if (j) {
      const l=this.lines[j.line], [dest,who,letter]=this.letter(j);
      const receiver=HARBOURS.find(p=>p.id===dest);
      if (!this.live) {
        words.textContent=l.name+' · 邮袋上次停在'+distanceText(courseTo(j).range)+'外，驶近后可接回。';
        button('mark','标回上次船位');button('resume','接回邮袋',courseTo(j).range>40);
      } else if (j.phase==='back') {
        words.textContent='回袋 · '+letter+'，交给'+receiver.name+'的'+who+'。邮资 '+l.pay+' 银币。';
        button('mark','标往'+receiver.name);button('deliver','递给'+who,port!==receiver);
      } else {
        const f=this.fix(j), next=f.boat.next, wait=Math.max(1,Math.round(f.boat.eta));
        words.textContent=l.name+'将往'+l.stops[next]+'折返，约 '+wait+' 航行秒。你可在两头截船；并在舷侧、同向调帆再换袋。';
        button('stop-'+next,'约在'+l.stops[next]);button('stop-'+(1-next),'去另一头等她');
      }
      if (port) button('cancel','交回柜台');
    } else {
      words.textContent=(b?.last?b.last.reply+' ':'蓝篷邮船又挂起了带红角的帆。')+'邮栈有信托你带走。与班船并舷时换取回袋，再送往信封上写的港口。';
      for (const [line,l] of Object.entries(this.lines)) {
        const [dest,who]=l.letters[(b?.done?.[line]||0)%l.letters.length];
        const berth=HARBOURS.find(p=>p.id===dest);
        button('start-'+line,l.name+' · '+berth.name+' · '+who+' · '+l.pay+' 银币',!port);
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
    glance.hidden=f.range>110;
    glance.setAttribute('aria-pressed',String(Cam.glanceUntil>0 && Cam.glanceSubject==='relay'));
    hand.hidden=true; mark.hidden=false;
    if (j.phase==='back') {
      const [to,who,letter]=this.letter(j), port=HARBOURS.find(p=>p.id===to);
      note.textContent='回袋 · '+letter+'。'+port.name+'的'+who+'在等。';
      mark.textContent='标往'+port.name;return;
    }
    const l=this.lines[j.line];
    if (f.range>110) {
      note.textContent=l.name+'距船 '+distanceText(f.range)+'，正驶向'+l.stops[f.boat.next]+'。';
      mark.textContent='标下一折返点';return;
    }
    const knots=(f.boat.speed*1.94384).toFixed(1);
    const cue=f.ready?'两舷并齐，对面伸出了接袋的手。':!f.same?'顺着她的船头转，别迎面递袋。':
      !f.alongside?'将船并到她的一侧，别压住她的尾浪。':!f.matched?'调帆贴住她的速度，别从旁冲过去。':'靠近递袋。';
    note.textContent='红角邮帆在'+f.side+' '+Math.round(f.range)+' 米，'+bearingText(bearingDeg(f.boat.heading*-1))+' 航行，'+knots+' 节。'+cue;
    hand.hidden=false;hand.disabled=!f.ready;mark.hidden=true;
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
