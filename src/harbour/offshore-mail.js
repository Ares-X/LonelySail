import { harbourAt, requireHarbour } from './port.js';
import { UI } from '../voyage/aboard.js';
import { Activity } from '../voyage/activity.js';
import { offshoreMailBook } from './contract-books.js';
import { randomId } from '../core/voyage-random.js';
import { Waves } from '../world/waves.js';
import { Islands } from '../world/coastlines.js';
import { Boat } from '../vessels/boat-state.js';
import { Globe, HARBOURS, chartLeg } from '../world/geography.js';
import { byId, officeIcon, toast } from '../ui/dom.js';
import { TAU, clamp, radiansPerDegree, compassPoint } from '../core/math.js';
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

const mailboatDepthAt=(x,z)=>Islands.chartDepth(x,z);

const OffshoreMail = {
  ...offshoreMailBook,
  station:{tab:'mail',group:'quay',label:'海上邮栈',short:'邮栈',icon:'post'},
  quayNotice() {
    return {key:'open-post',action:'去邮栈',detail:this.book.active ? '寻船簿还夹在邮栈。' :
      this.book.log.squall ? '外海邮班已复航，可以捎一袋信出海。' : '蓝篷邮艇迟了，邮栈还有人在等信。'};
  },
  get towing() { return this.live?.stage==='tow'; },
  changeApproach(previous,next) { if (this.live && this.mark===previous) this.mark=next; },
  trip:null, busy:false, writing:false, saveAt:0, strain:0,
  stories:{
    mirror:{title:'迟迟未归的邮艇',person:'阿穗',pay:96,
      lead:'「阿穗说好早饭前来拿信的。云镜海口那边有人听见两声铃，却没瞧见她的蓝篷。她常走那条水道，从没耽搁过这么久。」',
      brief:'去云镜海口应铃。找到蓝篷后，把人和信袋带回任一港。邮资 96 银币。',
      boarded:'阿穗把油布信袋递过来，跟着跨上你的船。「信是干的。我的小艇……你看这阵风，咱们拖得动吗？」',
      ride:'阿穗赶上了过路的船工，把联络的铃号教给他们。下一趟寻船，有人会先替你听一耳朵。',
      tow:'阿穗把艇系在邮栈，解下用过的麻缆。船匠在里面编进一截能吃劲的软索，留给你下次拖船。'},
    squall:{title:'风口上的守望者',person:'小满',pay:380,grade:3,
      lead:'小满托船带话：「半截桅杆上还挂着灯。我会守完这一班。若你能来，记得把这些天的涌向带回港里，后面还有船要走这条路。」',
      brief:'往风暴海峡东口找报潮艇。小满带着测候簿，等你鸣号。两港合付 380 银币。',
      boarded:'小满把记满涌向的簿子塞进信袋。「站了三夜，今天换我坐船。空艇要是拖不稳，就让它在这里候风。」',
      ride:'小满把涌向一页页贴在栈桥。过路船认得了背风水道，挂起邮旗，接走了头一袋信。',
      tow:'小满把测候艇交还船匠。修好的艇接了下一班，外海邮路重新开始换袋。'}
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
      homeRange,hullHomeRange,atPort,homeName:home.name,strain:this.strain,inSearch,
      canSound:onDeck && t.stage==='search' && inSearch,canBoard:onDeck && t.stage==='search' && alongside && slow,
      canTow:onDeck && (t.stage==='aboard' || t.stage==='ride') && alongside && slow,canLand};
  },
  async save(t) {
    t.boat={...voyagePosition(),flood:VoyageSurvival.flood}; t.seq++;
    const snapshot=structuredClone(t);
    await Ledger.change(d=>{
      const saved=d.offshoreMail.active;
      if (saved?.id!==snapshot.id || saved.owner!==snapshot.owner) throw Error('这趟寻船已经在别处接上了。');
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
      wind:Waves.windAng, waveHeight:Waves.Hs, tugX:Weather.absX(), tugZ:Weather.absZ(), depthAt:mailboatDepthAt
    });
    this.strain=result.strain;
    if (t.stage==='tow' && result.parted) {
      t.stage='aboard'; t.lastSeen={x:t.hull.x,z:t.hull.z}; this.strain=0;
      if (PassagePilot.target) PassagePilot.stop();
      toast('拖缆滑脱，接回船舵。人和信袋在船上，还来得及回头挂缆。');
      this.saveAt=0;
    }
    const now=performance.now();
    if (now>=this.saveAt) {this.saveAt=now+6000; this.checkpoint();}
  },
  async start(route) {
    const story=this.stories[route], port=harbourAt();
    if (!story || !port) throw Error('先到邮栈听这封来信。');
    const seed=crypto.getRandomValues(new Uint32Array(1))[0];
    const t={id:randomId(),owner:Freight.owner,route,stage:'search',line:'long',hull:MailboatWater.spawn(route,seed),
      bearings:[],guess:null,seed,snubber:false,rest:false,seq:0,boat:{...voyagePosition(),flood:VoyageSurvival.flood}};
    await Ledger.change(d=>{
      Shipyard.requireVoyage(d);
      requireHarbour(port.id);
      if (story.grade && Boat.ship.grade<story.grade) throw Error('风口上的守望者需要 III 级远洋船。');
      const book=d.offshoreMail;
      if (book.active || book.log[route] || (route==='squall' && !book.log.mirror)) throw Error('邮栈班簿刚改过，再看一眼。');
      if (d.fogVoyage?.active && !d.fogVoyage.active.rest) throw Error('赭帆船主还在等你。先把她的航簿收好，便可改走邮路。');
      t.snubber=book.log.mirror?.outcome==='tow';
      if (book.log.mirror?.outcome==='ride') {
        const site=MailboatWater.site(route), x=site.x+124, z=site.z-90;
        t.bearings.push(this.reading(x,z,t.hull,'过路船'));
      }
      book.active=structuredClone(t);
    });
    this.trip=t; this.strain=0; this.saveAt=performance.now()+6000;
    return story.brief;
  },
  reading(x,z,hull,station) {
    // An ear can distinguish a sector. A second, crosswise observation narrows it.
    const bearing=(Math.round(chartLeg(x,z,hull.x,hull.z).bearing/10)*10)%360;
    return {x,z,bearing,station};
  },
  async resume() {
    const saved=this.book?.active;
    if (!saved) throw Error('这封邮报已经结清。');
    if (this.live) return;
    this.trip=await Ledger.change(d=>Shipyard.resumeContract(d,d.offshoreMail.active,saved,d.fogVoyage?.active));
    this.strain=0; this.saveAt=performance.now()+6000;
    return '接回航程。';
  },
  async land(t) {
    const story=this.stories[t.route], port=harbourAt();
    if (!port || !this.fix(t).canLand) throw Error('靠到泊区再交接。拖艇时两条船都要进港。');
    const outcome=t.stage==='tow'?'tow':'ride';
    const receipt={id:t.id,route:t.route,outcome,port:port.id,bearings:t.bearings.length,pay:story.pay};
    const payment=await Ledger.change(d=>{
      const b=d.offshoreMail;
      if (b.active?.id!==t.id || b.active.owner!==Freight.owner || b.log[t.route]) throw Error('邮局已收过这封信。');
      requireHarbour(port.id);
      const paid=Treasury.settle(d,story.pay,'外海邮资 · '+story.title);
      receipt.withheld=paid.withheld;
      b.log[t.route]=receipt; b.last=receipt; b.active=null;
      VoyageSurvival.recordBerth(d,port.id);
      return paid;
    });
    VoyageSurvival.berth=port.id;
    this.trip=null; this.strain=0; this.clearMark();
    const reply=story[outcome]+' 邮资 '+payment.gross+' 银币'+(payment.withheld?'，扣还船贷 '+payment.withheld+'，实收 '+payment.net:'已入账')+'。';
    toast(story.person+'和信袋已到港 · 实收 '+payment.net+' 银币'); return reply;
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
    const place=t.stage==='search'?{...site,description:'最后一次有人听见邮铃的水面。进区后收帆、鸣号，听她从哪边应你。'}:home;
    this.mark=place; UI.locateOnChart(place);
  },
  async act(key,point) {
    if (this.busy) return;
    this.busy=true;
    try {
      if (key.startsWith('start-')) return await this.start(key.slice(6));
      if (key==='resume') return await this.resume();
      const current=this.live;
      if (!current) throw Error('先到港务翻开这趟寻船记录。');
      if (key==='map') {this.showMap(current); return;}
      if (key==='recover') {
        if (!current.lastSeen || !['aboard','ride'].includes(current.stage)) throw Error('还没有留下空艇的船位。');
        const place={...current.lastSeen,kind:'sounding',id:'mail-left-hull',R:8,radius:28,name:'留艇处',
          description:'你上次看见蓝篷空艇的地方。到附近还要看水面，慢速靠舷重新系缆。'};
        this.mark=place; UI.locateOnChart(place); return;
      }
      if (key==='land') return await this.land(current);
      const next=structuredClone(current), f=this.fix(current);
      let reply;
      switch(key) {
        case 'sound': {
          if (!f.canSound) throw Error('驶近约定的水面再鸣号，这里听不见她的回铃。');
          const r=this.reading(Weather.absX(),Weather.absZ(),next.hull,'本船');
          const previous=next.bearings.filter(b=>b.station==='本船');
          if (previous.some(b=>chartLeg(b.x,b.z,r.x,r.z).range<32)) return {...r,recorded:false};
          if (previous.length>=3) next.bearings.splice(next.bearings.indexOf(previous[0]),1);
          next.bearings.push(r); reply={...r,recorded:true}; break;
        }
        case 'pencil': {
          if (next.stage!=='search') throw Error('已经和艇上的人会合了。');
          if (point && !(Number.isFinite(point.x) && Number.isFinite(point.z) && next.bearings.some(b=>chartLeg(b.x,b.z,point.x,point.z).range<=1500)))
            throw Error('在听音纸的范围内落笔。');
          next.guess=point?{x:point.x,z:point.z}:null; break;
        }
        case 'board':
          if (!f.canBoard) throw Error('收帆卸风，让邮艇贴着一侧船舷慢慢过。');
          if (PassagePilot.target) PassagePilot.stop();
          next.stage='aboard'; next.guess=null; reply=this.stories[next.route].boarded; break;
        case 'tow':
          if (!f.canTow) throw Error('回到空艇一侧，放慢船速再挂缆。');
          next.stage='tow'; next.line='long'; next.hull.lineOut=MailboatWater.ropeLength(next.line); reply='长缆系好。徐徐吃风，留意艇首和缆绳。'; break;
        case 'line':
          if (next.stage!=='tow') throw Error('先挂上拖缆。');
          next.line=next.line==='long'?'short':'long'; break;
        case 'release':
          if (next.stage!=='tow') throw Error('拖缆已经解开。');
          next.stage='aboard'; reply='解下拖缆，信袋和人都在你船上。'; break;
        case 'ride':
          if (next.stage!=='aboard' && next.stage!=='tow') throw Error('先接人上船。');
          next.stage='ride'; reply='收好信袋。就近进港，邮局有人接班。'; break;
        case 'pause':
          next.rest=true; break;
        default: throw Error('邮栈没有这项交接。');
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
      title.append('外海邮报 · '+story.title);
      if (!t) {words.textContent='上次的船位、听向和艇况都记着。翻开就回到那段水面。'; add('resume','接回这趟船');}
      else {
        words.textContent=t.stage==='search'?story.brief:t.stage==='tow'?'人和袋在船上，邮艇正在缆尾。进泊区后一起交接。':story.person+'已经上船。两港都收这袋信。';
        if (this.fix(t).canLand) add('land','扶她上岸，交邮袋');
        add('map',t.stage==='search'?'标出最后听铃的水面':'看返港航路'); add('pause','记下船位，暂别');
      }
    } else {
      if (last) {
        const receipt=document.createElement('p'); receipt.className='mail-receipt';
        receipt.textContent=this.stories[last.route][last.outcome];
        card.append(receipt);
      }
      const route=book.log.mirror?'squall':'mirror', story=this.stories[route];
      if (book.log.squall) {
        title.append('两港邮路复航'); card.prepend(title);
        const log=document.createElement('details'), head=document.createElement('summary');
        head.textContent='翻看两封回执'; log.append(head);
        for (const r of Object.values(book.log)) {
          const line=document.createElement('p'), story=this.stories[r.route];
          line.textContent=story.title+' · '+HARBOURS.find(p=>p.id===r.port).name+' · '+r.pay+' 银币。'+story[r.outcome];
          log.append(line);
        }
        card.append(log); MailRelay.office(root,port); root.append(card); return;
      }
      title.append('外海邮报 · '+story.title); words.textContent=story.lead;
      if (port) {
        const locked=story.grade && Boat.ship.grade<story.grade;
        add('start-'+route,locked?'需要 III 级远洋船':route==='mirror'?'我去应铃':'我去接班');
        actions.lastElementChild.disabled=!!locked;
      }
    }
    card.prepend(title);
    const activeRoute=active?.route || (book.log.mirror?'squall':'mirror');
    if (active || !book.log.squall) {
      title.after(renderWaveDifficulty(activeRoute==='squall'
        ? {level:4, tags:['涌浪 巨浪','能见 听铃','续航 远洋','船级 III+']}
        : {level:2, tags:['涌浪 长涌','能见 听铃','货约 载人/拖艇']}));
    }
    if (!active || active.stage==='search') card.append(byId('mail-identity').content.cloneNode(true));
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
const listenAgain='两条线没有明显交会。横穿声线，再听一次。';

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
  fold(shut) {
    byId('mail-controls').hidden=shut;
    const b=byId('mail-fold'); b.textContent=shut?'展开':'收起';
    b.setAttribute('aria-expanded',String(!shut)); b.setAttribute('aria-label',b.textContent+'邮艇提示');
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
        this.say('号声已出，等对方回两响。');
        this.echoTimer=setTimeout(()=>{
          this.echoTimer=0;
          if (OffshoreMail.live?.id!==trip.id || OffshoreMail.live.stage!=='search') return;
          this.say('两声回铃，约在'+compassPoint(b)+' '+bearingText(b)+'。'+(result.recorded?'已在纸上记线。':'船位太近，先横着驶开一段。'));
          this.update();
        },1000*(travel+.27));
      } else if (key==='pencil') {
        this.nib=null;
        byId('mail-pencil-status').textContent=arg?'已圈下这片水面。':'已擦去铅笔圈。';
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
    const crew=t.route==='squall'?'小满':'阿穗';
    const stage=t.stage, notes=t.bearings || [], rail=f.side==='port'?'左舷':'右舷';
    const labels={}, buttons=[];
    let title, words;
    if (stage==='search') {
      const sighted=f.range<42 || f.canBoard;
      if (sighted) {
        title='断桅的蓝篷艇';
        words=f.canBoard?'船舷已经并齐。'+crew+'伸手等你拉一把。':
          !f.slow?'蓝篷在'+rail+'。收帆卸风，缓下来再并靠。':'把邮艇留在'+rail+'，从船侧缓缓靠过去。';
        buttons.push('board','sound');
      } else if (f.inSearch) {
        title='听邮艇的回铃';
        if (t.guess) {
          const g=courseTo(t.guess);
          words=g.range<25?'已到你圈的水面，留意蓝篷和桅上连闪两下的灯。':'你圈的水面在'+compassPoint(g.bearing)+' '+bearingText(g.bearing)+'，约 '+distanceText(g.range)+'。';
        } else if (notes.length) {
          const b=notes[notes.length-1].bearing;
          const cue=notes.length===1?'横着驶开一段，再听一次。':
            listeningLines(notes.slice(-2)).crossing?'展开听音图，在交会处附近圈出搜索区。':listenAgain;
          words='上次铃声约在'+compassPoint(b)+' '+bearingText(b)+'。'+cue;
        } else words='鸣一声号。若有人回应，记下铃声传来的方向。';
        buttons.push('sound');
      } else {
        title='失帆的邮艇'; words='先航到寄信人说的水面。那里听得见回铃，也能看见断桅的灯。';
        labels.map='看搜索海区';buttons.push('map');
      }
      if (notes.length) buttons.push('paper');
      labels.sound=this.echoTimer?'听回铃…':'鸣号听铃';
    } else if (stage==='tow') {
      const tight=f.strain>.77, line=t.line==='short'?'短索':'长索';
      const left=t.hull.lineOut ?? MailboatWater.ropeLength(t.line);
      const handling=Math.abs(left-MailboatWater.ropeLength(t.line))>.15;
      title=handling?(t.line==='short'?'正在收索':'正在放索')+' · '+Math.round(left)+' 米':'拖带中 · '+line;
      words=f.canLand?'两条船都进了'+f.homeName+'泊区，可以把缆递给岸上的人了。':
        f.atPort?'你已进港，蓝篷艇还在泊区外。往里再带一点，或收短索等她跟上。':
        tight?'拖索猛地绷紧。收一点帆，缓缓转向，等艇艏越过浪脊。':
        f.strain>.40?'拖索已吃力。留意艇艏起伏，转弯时给它一些余量。':'拖索还有垂度。长索缓冲涌浪，短索便于小范围转向。';
      labels.line=t.line==='short'?'放长拖索':'收成短索';
      if (f.canLand) buttons.push('land');
      buttons.push('line','release');
      if (!f.atPort && !f.canLand) {labels.map='看返港航路';buttons.push('map');}
    } else if (stage==='aboard') {
      title=crew+'已上船';
      words=f.canTow?crew+'护住包裹，回头望了眼蓝篷。可以先载人走，也可以把艇拖回去。':
        '人和包裹都在。要带回邮艇，回到蓝篷旁慢速并靠，再系拖索。';
      if (f.canLand) buttons.push('land');
      if (f.canTow) buttons.push('tow');
      buttons.push('ride');
      if (t.lastSeen && f.range>46) buttons.push('recover');
    } else {
      title='带'+crew+'返港'; words=f.canLand?'已到'+f.homeName+'泊位，'+crew+'护着包裹等你靠岸。':crew+'抱着包裹坐在船尾。驶入任一港口的泊位，就能把她送上岸。';
      if (t.route==='squall' && !f.canLand && f.homeRange<1400 && Chart.target?.kind==='harbour' && Chart.firstTack)
        words='小满指向灯岬南面：「北边浅。咱们在开水里转过舷，再借横风进港。」海图笔记里能标出她指的水面。';
      labels.map='看返港航路'; buttons.push(f.canLand?'land':'map');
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
      c.font='bold 11px sans-serif';c.fillText(i?'乙':'甲',x+5,y-7);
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
    c.font='bold 11px sans-serif';c.fillText('北',10,16);
    c.lineWidth=1.5;stroke(16,36,16,21);stroke(12,26,16,21);stroke(20,26,16,21);
    const metres=scale>1?25:scale>.35?50:100, bar=scale*metres;
    c.fillStyle='#f4ecd9';c.fillRect(5,201,bar+18,20);c.strokeStyle=c.fillStyle='#385556';
    stroke(12,216,12+bar,216);stroke(12,213,12,218);stroke(12+bar,213,12+bar,218);
    c.font='10px sans-serif';c.fillText(metres+' m',12,211);
    const write=(node,s)=>{if (node.textContent!==s) node.textContent=s;};
    write(this.paper.querySelector('.mail-paper-place'),(t.route==='squall'?'风暴海峡 · 测候班':'云镜海 · 海上邮班')+' · 航行已暂停');
    const reply=byId('mail-paper-reply');
    reply.hidden=this.feedbackStage!==t.stage || performance.now()>=this.until;
    if (!reply.hidden) write(reply,this.feedback);
    write(byId('mail-notes'),sample.map((p,i)=>(i?'乙':'甲')+' · '+(p.station || '本船')+' '+bearingText(p.bearing)).join('　／　'));
    const clue=sample.length===1?'一条声线只给方向。横着驶开一段，再听一次。':
      crossing?'两条线在前方交会。邮艇可能随浪漂移，点图圈出搜索区。':listenAgain;
    write(byId('mail-paper-hint'),clue);
    const status=byId('mail-pencil-status');
    if (guess && !status.textContent) status.textContent='虚线圈是你选的水面。';
    byId('mail-erase').hidden=!guess;
  }
};

export { Mailwatch, OffshoreMail };
