import { harbourAt, requireHarbour } from './port.js';
import { byId } from '../ui/dom.js';
import { TAU, clamp, mulberry32 } from '../core/math.js';
import { Snd } from '../audio/soundscape.js';
import { Fishing } from '../fishing/angling.js';
import { FishMarket } from './fish-market.js';
import { drawFishPlate } from '../fishing/catch-journal.js';
import { Ledger } from '../storage/ledger.js';
import { PortOffice } from './port-office.js';
import { activateVoyageAudio } from '../audio/voyage-audio.js';

const Galley = {
  round:null, frame:0, source:null,
  favorite(portId) { return portId==='cape'?'双面脆皮':'余烬嫩烤'; },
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
      throw Error('舱里的鱼刚动过，重挑一尾。');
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
    this.port=port; byId('galley-place').textContent=port.name+' · 饭馆后厨';
    byId('galley').showModal(); this.prepare();
  },
  prepare() {
    const hearth=byId('hearth');
    delete hearth.dataset.dish; this.drawCoals(hearth.querySelector('.coals'));
    const select=byId('galley-catch');
    const lots=this.portions(Ledger.state.fishMarket);
    select.replaceChildren(...lots.map(([id])=>new Option(Fishing.species.find(f=>f.id===id).name+' · 自带鱼',id)));
    select.add(new Option('掌勺的沙丁鱼 · 试火','practice'));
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
    byId('galley-guest').textContent=r.sister?'你捎了禾婆婆的口信。小禾从门边的旧网上解下一颗同样的浮球。「阿姊小时候把鱼放余烬上焖，肉一收紧就拆进茶饭。你能给我做一碗吗？」':cape?'守灯的阿岚在窗边吃饭。「皮烤脆一点，我爱听筷子敲上去那一声。」':
      '掌勺把饭碗放下。「今天我也想吃口热的。鱼心刚好变白就端来，我喜欢嫩的。」';
    if (cape && !r.sister) byId('galley-guest').textContent+=Ledger.state.fishMarket.hearth?.cape?.gyreDish
      ? ' 灶边菜牌：南回发光鲷 · 余烬嫩烤。'
      : ' 想在菜牌留一道南回发光鲷？带自己的鱼来，用余烬焖熟，别把两面都烤脆。';
    byId('galley-sign').textContent=(r.practice?'这尾是掌勺请你练手的。':'上桌会用掉舱里一尾'+r.species.name+'。')+
      (r.sister?'两面都烤出颜色，再移到余烬上，让鱼肉慢慢收紧。':r.thickness>1.15?'鱼身厚，先烤两面，挪到余烬里慢慢焖。':'鱼身薄，留心两面的皮色，鱼心变白就能吃。');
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
    return value<.33?'银亮':value<.68?'边缘卷起':value<1.16?'金黄':value<1.48?'深褐':'焦黑';
  },
  paint() {
    const r=this.round, canvas=byId('grilling-fish'), ctx=canvas.getContext('2d');
    const top=r.faces[1-r.side], under=r.faces[r.side], w=canvas.width, h=canvas.height;
    ctx.clearRect(0,0,w,h); ctx.drawImage(this.source,0,0);
    ctx.save(); ctx.globalCompositeOperation='source-atop';
    const glaze=ctx.createLinearGradient(0,.32*h,0,.68*h);
    glaze.addColorStop(0,'rgba(175,94,37,'+clamp(top*.49,0,.57)+')');
    glaze.addColorStop(1,'rgba(253,184,94,'+clamp(top*.55,0,.62)+')');
    ctx.fillStyle=glaze; ctx.fillRect(0,0,w,h);
    ctx.fillStyle='rgba(59,37,22,'+clamp((top-.85)*.85,0,.86)+')'; ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='rgba(62,38,22,'+clamp(top-.21,0,.84)+')'; ctx.lineWidth=w*.011;
    for(let x=-h;x<w;x+=w*.12){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+h*.34,h);ctx.stroke();}
    // The scored opening exposes the flesh beneath either face.
    ctx.beginPath(); ctx.moveTo(w*.42,h*.52); ctx.quadraticCurveTo(w*.45,h*.47,w*.49,h*.445);
    ctx.quadraticCurveTo(w*.475,h*.50,w*.42,h*.52);
    ctx.fillStyle=r.core<.43?'#ac6965':r.core<.78?'#d6b6a2':r.core<1.54?'#f2e2c0':'#c7af8a'; ctx.fill();
    ctx.restore();
    byId('hearth').dataset.zone=r.hot?'hot':'embers'; byId('hearth').dataset.side=String(r.side);
    byId('galley-zone').textContent=r.hot?'移到余烬':'移回炭心';
    if (r.phase==='cooking') {
      const sign='贴网一面'+this.skin(under)+'，朝上一面'+this.skin(top)+'。'+
        (r.core<.43?'刀口里还透着红。':r.core<.78?'刀口边上泛白，鱼心还透亮。':r.core<1.54?'鱼心刚白，拨开会分瓣。':'鱼肉已开始收紧。');
      if (byId('galley-sign').textContent!==sign) byId('galley-sign').textContent=sign;
    }
  },
  outcome(r) {
    const lo=Math.min(...r.faces),hi=Math.max(...r.faces);
    if (hi>=1.48) return {dish:'焦边烤鱼',words:'掌勺刮下发苦的焦边。「下回闻到焦香，就把鱼挪离炭心。」'};
    if (!this.cooked(r)) return {dish:'回炉烤鱼',words:'掌勺把鱼移回余烬。「心里还差一点，一起在炉边等它熟。」'};
    if (r.core>=1.54) return {dish:'烤鱼茶泡饭',words:'鱼肉紧了，掌勺拆下鱼肉，浇一匙热茶，换了道吃法。'};
    if (lo>=.68) return {dish:'双面脆皮',words:this.port.id==='cape'?'阿岚用筷尖敲了两下鱼皮。「就这个响儿。」她把这道菜记上窗边的小牌。':'掌勺掰开一角金皮，留给了刚下工的伙计。「你这一手烤得脆。」'};
    return {dish:'余烬嫩烤',words:this.port.id==='cape'?'阿岚尝了一筷。「这口很嫩。下回给我在炭心多留一瞬，我爱脆皮。」':'掌勺夹开鱼肉，两瓣刚好分开。「给我留块鱼腮。这道我替你写上去。」'};
  },
  plate(dish) {
    const hearth=byId('hearth'), canvas=hearth.querySelector('.coals'), ctx=canvas.getContext('2d');
    const tea=dish==='烤鱼茶泡饭', random=mulberry32(177);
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
    if (r.sister && result.dish!=='焦边烤鱼' && result.dish!=='回炉烤鱼') {
      message=result.dish==='烤鱼茶泡饭'?'小禾拆了半尾鱼拌进茶饭。「就是这一口。你下回过港，跟阿姊说，我那颗也还在。」':
        '小禾尝了口，笑着把茶碗收了起来。「这个我也爱。阿姊那道要在余烬上再多等一会。」';
    }
    if (!r.practice) {
      try {
        const gift=await Ledger.change(draft=>{
          requireHarbour(portId);
          const market=draft.fishMarket;
          if (r.sister && !this.sisterAt(portId,draft)) throw Error('小禾已经吃过这桌饭了。这尾鱼还在船上。');
          this.takePortion(market,id,r.kg);
          const hearth=market.hearth ||= {}, board=hearth[portId] ||= {};
          board.fish=r.species.name; board.dish=result.dish;
          if (r.sister && result.dish==='烤鱼茶泡饭') board.teaForSister=r.species.name;
          if (!r.sister && portId==='cape' && id==='lanternbelly' && result.dish==='余烬嫩烤' && !board.gyreDish) {
            board.gyreDish=true;
            return ' 灶边菜牌记下了「南回发光鲷 · 余烬嫩烤」。';
          }
          if (!r.sister && !board.signature && result.dish===this.favorite(portId)) {
            board.signature=r.species.name;
            const bait=portId==='cape'?'clam':'shrimp';
            market.bait[bait]+=3;
            return '临走，桌边的人把三份'+Fishing.baits.find(b=>b.id===bait).name+'包好，塞进你的饵盒。';
          }
        });
        if (gift) message+=gift;
      } catch(error) {message=error.message; served=false;}
    } else {
      message='试火这一尾做成了'+result.dish+'。'+(result.dish==='双面脆皮' || result.dish==='余烬嫩烤'?'掌勺点点头。「下回带船上的鱼来，我给你留位置。」':result.words);
    }
    if (this.round!==r || !byId('galley').open) return;
    r.phase='done'; this.controls();
    if (served && result.dish!=='回炉烤鱼') {
      this.plate(result.dish);
      Snd.cookware(.68,-.14);
    }
    byId('galley-sign').textContent=message;
    byId('galley-done').focus({preventScroll:true});
  }
};

export { Galley };
