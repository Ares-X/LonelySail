import { serviceWord as w, serviceOriginal as original, serviceRecord as record } from '../i18n/harbour-services.js';
import { fishName, baitName } from '../i18n/fishing-journal.js';
import { t } from '../i18n/language.js';
import { harbourAt, requireHarbour } from './port.js';
import { byId } from '../ui/dom.js';
import { TAU, clamp, mulberry32 } from '../core/math.js';
import { Snd } from '../audio/soundscape.js';
import { Fishing } from '../fishing/angling.js';
import { FishMarket } from './fish-market.js';
import { drawFishPlate } from '../fishing/catch-journal.js';
import { Ledger } from '../storage/ledger.js';
import { PortOffice, actionError } from './port-office.js';
import { eaten } from '../camping/rested.js';
import { activateVoyageAudio } from '../audio/voyage-audio.js';

const Galley = {
  round:null, frame:0, source:null,
  favorite(portId) { return portId==='cape'?original('gal.crispy'):original('gal.tender'); },
  sisterAt(portId,state) {
    return portId==='cape' && state.salvage?.returned?.home?.includes('keepsake') && !state.fishMarket.hearth?.cape?.teaForSister;
  },
  portions(market) {
    const reserved=FishMarket.reservation(market);
    return Object.entries(market.hold).filter(([id,lot])=>Fishing.species.some(f=>f.id===id) && lot.count>(id===reserved?.id?reserved.quantity:0));
  },
  takePortion(market,id,kg) {
    const lot=this.portions(market).find(([key])=>key===id)?.[1];
    if (!lot || Math.abs(lot.kg/lot.count-kg)>.001)
      throw Error(w('gal.changed'));
    FishMarket.take(market,id,1,Math.round(lot.value/lot.count));
  },
  thickness(kg) { return clamp(.75+.60*Math.sqrt(kg),.78,1.72); },
  advanceDoneness(round,seconds,heat=1) {
    round.faces[round.side]+=seconds*heat*(round.hot ? .142 : .034)/Math.sqrt(round.thickness);
    round.core+=seconds*heat*(round.hot ? .063 : .049)/round.thickness;
  },
  cooked(round) { return round.core>=.78 && Math.min(...round.faces)>=.32; },
  init() {
    const dialog=byId('galley');
    byId('galley-close').onclick=byId('galley-done').onclick=()=>dialog.close();
    byId('galley-again').onclick=()=>this.prepare();
    byId('galley-catch').onchange=()=>this.select();
    byId('galley-start').onclick=()=>{
      const r=this.round;
      if (!r || r.phase!=='prep') return;
      activateVoyageAudio();
      r.phase='cooking'; r.last=performance.now();
      Snd.updateGrill(r,1,1,-.14,'campGrillSet');
      this.controls(); this.tick();
      byId('galley-turn').focus({preventScroll:true});
    };
    byId('galley-turn').onclick=()=>{
      const r=this.round;
      if (r?.phase==='cooking') {
        r.side=1-r.side;
        Snd.updateGrill(r,r.hot ? 1 : .23,1,r.hot ? -.14 : .14,'campGrillTurn');
        this.paint();
      }
    };
    byId('galley-zone').onclick=()=>{
      const r=this.round;
      if (r?.phase==='cooking') {r.hot=!r.hot; this.paint();}
    };
    byId('galley-serve').onclick=()=>this.serve();
    dialog.addEventListener('close',()=>{
      if (dialog.open) return;
      Snd.stopGrill(); cancelAnimationFrame(this.frame); this.round=null; this.source=null;
      if (byId('port-office').open) byId('galley-open')?.focus({preventScroll:true});
    });
    document.addEventListener('visibilitychange',()=>{if(this.round) this.round.last=performance.now();});
  },
  drawCoals(canvas) {
    const ctx=canvas.getContext('2d'), random=mulberry32(703), w=canvas.width, h=canvas.height;
    const bed=ctx.createLinearGradient(0,h,w,0);
    bed.addColorStop(0,'#ab451e'); bed.addColorStop(.36,'#e18036'); bed.addColorStop(.72,'#3d322b'); bed.addColorStop(1,'#69645a');
    ctx.fillStyle=bed; ctx.fillRect(0,0,w,h);
    for (let y=-12;y<h+22;y+=23) for (let x=-15;x<w+24;x+=32) {
      const cx=x+20*random(), cy=y+15*random(), size=15+random()*11;
      const heat=clamp(1.32-cx/w*1.9+.28*random(),0,1), ash=Math.round(48+26*random());
      const r=Math.round(ash+50*heat), g=Math.round(ash-15*heat), b=Math.round(ash-25*heat);
      const crust=ctx.createLinearGradient(cx,cy-size*.6,cx+size*.3,cy+size*.65);
      crust.addColorStop(0,'rgb('+r+' '+g+' '+b+')'); crust.addColorStop(.75,'#282521');
      crust.addColorStop(1,heat>.5?'#8c4327':'#514f49');
      ctx.beginPath();
      for (let i=0;i<7;i++) {
        const angle=(i+random()*.34)*TAU/7, radius=size*(.8+random()*.36);
        const px=cx+radius*Math.cos(angle), py=cy+radius*.7*Math.sin(angle);
        if (i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
      }
      ctx.closePath(); ctx.fillStyle=crust; ctx.fill();
      ctx.strokeStyle=heat>.65?'#c26a36':'#7c756899'; ctx.lineWidth=.9;
      ctx.beginPath(); ctx.moveTo(cx-size*.57,cy+2); ctx.lineTo(cx-size*.16,cy-3); ctx.lineTo(cx+size*.17,cy-1); ctx.stroke();
    }
  },
  open(port) {
    if (!port || !PortOffice.panel.open || harbourAt()?.id!==port.id || byId('galley').open) return;
    this.port=port;
    byId('galley-place').textContent=w('gal.kitchen',{port:t('port-office',port.id)});
    for (const [id,key] of [['title','title'],['start','start'],['turn','flip'],['serve','serve'],['again','again'],['done','done'],
      ['heat-hot','heatHot'],['heat-embers','heatEmbers']]) {
      byId('galley-'+id).textContent=w('gal.'+key);
    }
    byId('galley-catch').labels[0].textContent=w('gal.choose');
    byId('galley-close').setAttribute('aria-label',w('gal.close'));
    byId('grilling-fish').setAttribute('aria-label',w('gal.fishCanvas'));
    byId('galley').showModal(); this.prepare();
  },
  prepare() {
    const hearth=byId('hearth');
    delete hearth.dataset.dish; this.drawCoals(hearth.querySelector('.coals'));
    const select=byId('galley-catch');
    const lots=this.portions(Ledger.state.fishMarket);
    select.replaceChildren(...lots.map(([id])=>new Option(w('gal.own',{fish:fishName(Fishing.species.find(f=>f.id===id))}),id)));
    select.add(new Option(w('gal.practiceFish'),'practice'));
    this.round={phase:'prep',side:0,faces:[0,0],core:0,hot:true,last:0};
    this.controls(); this.select();
  },
  select() {
    const r=this.round, id=byId('galley-catch').value;
    r.practice=id==='practice';
    r.species=Fishing.species.find(f=>f.id===(r.practice?'sardine':id));
    const lot=Ledger.state.fishMarket.hold[id];
    r.kg=r.practice ? .18 : lot ? lot.kg/lot.count : 0;
    r.thickness=this.thickness(r.kg);
    const canvas=byId('grilling-fish');
    delete canvas.dataset.plate;
    drawFishPlate(canvas,r.species,true);
    this.source=document.createElement('canvas'); this.source.width=canvas.width; this.source.height=canvas.height;
    this.source.getContext('2d').drawImage(canvas,0,0);
    const cape=this.port.id==='cape';
    r.sister=this.sisterAt(this.port.id,Ledger.state);
    byId('galley-guest').textContent=r.sister?w('gal.guestMabel'):cape?w('gal.guestRuth'):
      w('gal.guestCook');
    if (cape && !r.sister) byId('galley-guest').textContent+=Ledger.state.fishMarket.hearth?.cape?.gyreDish
      ? w('gal.menuHas')
      : w('gal.menuOffer');
    byId('galley-sign').textContent=(r.practice?w('gal.practice'):w('gal.consume',{fish:fishName(r.species)}))+
      (r.sister?w('gal.mabelHeat'):r.thickness>1.15?w('gal.thick'):w('gal.thin'));
    this.paint();
  },
  controls() {
    const phase=this.round.phase;
    byId('hearth').dataset.cooking=String(phase==='cooking');
    byId('galley-prep').hidden=phase!=='prep'; byId('galley-tools').hidden=phase!=='cooking';
    byId('galley-end').hidden=phase!=='done';
  },
  tick() {
    const r=this.round;
    if (!r || r.phase!=='cooking' || !byId('galley').open) return;
    const now=performance.now(), elapsed=now-r.last;
    if (!document.hidden && elapsed>=85) {
      const seconds=Math.min(.30,elapsed/1000);
      this.advanceDoneness(r,seconds);
      r.last=now;
      Snd.updateGrill(r,r.hot ? 1 : .23,1,r.hot ? -.14 : .14);
      this.paint();
    }
    this.frame=requestAnimationFrame(()=>this.tick());
  },
  skin(value) {
    return value<.33?w('gal.skinSilver'):value<.68?w('gal.skinCurl'):value<1.16?w('gal.skinGold'):value<1.48?w('gal.skinBrown'):w('gal.skinBlack');
  },
  paint() {
    const r=this.round, canvas=byId('grilling-fish'), ctx=canvas.getContext('2d');
    const top=r.faces[1-r.side], under=r.faces[r.side], width=canvas.width, height=canvas.height;
    ctx.clearRect(0,0,width,height); ctx.drawImage(this.source,0,0);
    ctx.save(); ctx.globalCompositeOperation='source-atop';
    const glaze=ctx.createLinearGradient(0,.32*height,0,.68*height);
    glaze.addColorStop(0,'rgba(175,94,37,'+clamp(top*.49,0,.57)+')');
    glaze.addColorStop(1,'rgba(253,184,94,'+clamp(top*.55,0,.62)+')');
    ctx.fillStyle=glaze; ctx.fillRect(0,0,width,height);
    ctx.fillStyle='rgba(59,37,22,'+clamp((top-.85)*.85,0,.86)+')'; ctx.fillRect(0,0,width,height);
    ctx.strokeStyle='rgba(62,38,22,'+clamp(top-.21,0,.84)+')'; ctx.lineWidth=width*.011;
    for(let x=-height;x<width;x+=width*.12){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+height*.34,height);ctx.stroke();}
    // The scored opening exposes the flesh beneath either face.
    ctx.beginPath(); ctx.moveTo(width*.42,height*.52); ctx.quadraticCurveTo(width*.45,height*.47,width*.49,height*.445);
    ctx.quadraticCurveTo(width*.475,height*.50,width*.42,height*.52);
    ctx.fillStyle=r.core<.43?'#ac6965':r.core<.78?'#d6b6a2':r.core<1.54?'#f2e2c0':'#c7af8a'; ctx.fill();
    ctx.restore();
    byId('hearth').dataset.zone=r.hot?'hot':'embers'; byId('hearth').dataset.side=String(r.side);
    byId('galley-zone').textContent=r.hot?w('gal.embers'):w('gal.coals');
    if (r.phase==='cooking') {
      const sign=w('gal.sides',{under:this.skin(under),top:this.skin(top)})+
        (r.core<.43?w('gal.coreRed'):r.core<.78?w('gal.coreRaw'):r.core<1.54?w('gal.coreReady'):w('gal.coreFirm'));
      if (byId('galley-sign').textContent!==sign) byId('galley-sign').textContent=sign;
    }
  },
  outcome(r) {
    const lo=Math.min(...r.faces),hi=Math.max(...r.faces);
    if (hi>=1.48) return {dish:original('gal.burnt'),words:w('gal.burntReply')};
    if (!this.cooked(r)) return {dish:original('gal.underdone'),words:w('gal.underdoneReply')};
    if (r.core>=1.54) return {dish:original('gal.tea'),words:w('gal.teaReply')};
    if (lo>=.68) return {dish:original('gal.crispy'),words:this.port.id==='cape'?w('gal.crispyRuth'):w('gal.crispyCook')};
    return {dish:original('gal.tender'),words:this.port.id==='cape'?w('gal.tenderRuth'):w('gal.tenderCook')};
  },
  plate(dish) {
    const hearth=byId('hearth'), canvas=hearth.querySelector('.coals'), ctx=canvas.getContext('2d');
    const tea=dish===original('gal.tea'), random=mulberry32(177);
    hearth.dataset.dish=tea?'tea':'fish';
    const oval=(x,y,rx,ry,angle,color)=>{
      ctx.fillStyle=color; ctx.beginPath(); ctx.ellipse(x,y,rx,ry,angle,0,TAU); ctx.fill();
    };
    const {width:w,height:h}=canvas, x=w*.50, y=h*.50;
    const wood=ctx.createLinearGradient(0,0,0,h); wood.addColorStop(0,'#885b3b'); wood.addColorStop(1,'#553c31');
    ctx.fillStyle=wood; ctx.fillRect(0,0,w,h);
    for (let i=0;i<37;i++) oval(random()*w,random()*h,18+random()*120,.3+random(),-.018,'#482b2149');
    const rx=tea?168:216, ry=tea?80:86;
    oval(x+3,y+13,rx,ry,0,'#35271ea6'); oval(x,y+7,rx,ry,0,'#7b8f8d');
    oval(x,y,rx,ry,0,'#ede7d4'); oval(x,y,rx-4,ry-4,0,'#38616a'); oval(x,y,rx-7,ry-7,0,'#faf2db');
    oval(x,y,rx-15,ry-12,0,tea?'#b58a4d':'#a6b2a5'); oval(x,y,rx-17,ry-14,0,tea?'#d2ac68':'#ebe5ce');
    if (tea) {
      for (let i=0;i<128;i++) {
        const a=random()*TAU, rad=Math.sqrt(random()), px=x+rad*114*Math.cos(a),py=y+rad*50*Math.sin(a);
        oval(px,py,5+random()*3,2.4+random(),random()*3.14,i%3?'#f8e5b2':'#e9cf94');
      }
      for (let i=0;i<26;i++) {
        const a=random()*TAU, rad=Math.sqrt(random());
        oval(x+rad*85*Math.cos(a),y+rad*34*Math.sin(a),7+random()*8,2+random()*2,random()*.9-.45,i%4?'#c98350':'#81583f');
      }
    }
    for (let i=0;i<12;i++) oval(x+(tea?7:101)+random()*31,y+random()*14-7,5,1.5,random()*2,'#5d7452');
  },
  async serve() {
    const r=this.round;
    if (!r || r.phase!=='cooking') return;
    r.phase='serving'; Snd.stopGrill(); cancelAnimationFrame(this.frame); this.controls();
    const result=this.outcome(r), id=r.species.id, portId=this.port.id;
    let message=result.words, served=true;
    if (r.sister && result.dish!==original('gal.burnt') && result.dish!==original('gal.underdone')) {
      message=result.dish===original('gal.tea')?w('gal.mabelTea'):
        w('gal.mabelOther');
    }
    if (!r.practice) {
      try {
        const gift=await Ledger.change(draft=>{
          requireHarbour(portId);
          const market=draft.fishMarket;
          if (r.sister && !this.sisterAt(portId,draft)) throw Error(w('gal.servedAlready'));
          this.takePortion(market,id,r.kg);
          if (!r.sister && result.dish!==original('gal.burnt') && result.dish!==original('gal.underdone')) eaten(draft);
          const hearth=market.hearth ||= {}, board=hearth[portId] ||= {};
          board.fish=r.species.name; board.dish=result.dish;
          if (r.sister && result.dish===original('gal.tea')) board.teaForSister=r.species.name;
          if (!r.sister && portId==='cape' && id==='lanternbelly' && result.dish===original('gal.tender') && !board.gyreDish) {
            board.gyreDish=true;
            return w('gal.menuAdded');
          }
          if (!r.sister && !board.signature && result.dish===this.favorite(portId)) {
            board.signature=r.species.name;
            const bait=portId==='cape'?'clam':'shrimp';
            market.bait[bait]+=3;
            return w('gal.gift',{bait:baitName(Fishing.baits.find(b=>b.id===bait))});
          }
        });
        if (gift) message+=gift;
      } catch(error) {message=actionError(error); served=false;}
    } else {
      message=w('gal.trial',{dish:record(result.dish)})+(result.dish===original('gal.crispy') || result.dish===original('gal.tender')?w('gal.trialPraise'):result.words);
    }
    if (this.round!==r || !byId('galley').open) return;
    r.phase='done'; this.controls();
    if (served && result.dish!==original('gal.underdone')) {
      this.plate(result.dish);
      Snd.cookware(.68,-.14);
    }
    byId('galley-sign').textContent=message;
    byId('galley-done').focus({preventScroll:true});
  }
};

export { Galley };
