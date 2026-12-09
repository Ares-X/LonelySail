import { Boat } from '../vessels/boat-state.js';
import { DEPARTURE, Globe, HARBOURS } from '../world/geography.js';
import { byId, officeIcon } from '../ui/dom.js';
import { gl } from '../render/context.js';
import { M4, TAU, lerp, scale3, smooth } from '../core/math.js';
import { setU } from '../render/webgl.js';
import { vesselMaterial } from '../vessels/materials.js';
import { Waves } from '../world/waves.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { Weather } from '../world/weather.js';
import { addShorePennant } from '../world/landmarks.js';
import { underway } from '../voyage/routes.js';
import { vessel } from '../render/scene-resources.js';
import { HarbourScene } from '../render/harbour-scene.js';
import { TempleView } from '../voyage/temple-view.js';
import { SailTrial } from '../navigation/pilotage.js';
import { Naturalist } from '../journal/naturalist.js';
import { UI } from '../ui/hud.js';
import { Fishing } from '../fishing/angling.js';
import { S } from '../voyage/state.js';
import { Treasury } from './treasury.js';
import { Ledger } from '../storage/ledger.js';
import { Freight } from './freight.js';
import { PortOffice } from './port-office.js';
import { FogVoyage } from './fog-voyage.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { CampShore } from '../camping/shore.js';
import { shipClock } from '../input/helm.js';
import { relicArea, relicSite, alongsideFix } from './ninth-light-relic.js';
import { recordSextantCase, recordStationPage } from './ninth-light-book.js';
import { recordStations, stationMark } from './ninth-light-stations.js';
import { oarArea, oarMark, recordOar } from './longisles-stories.js';

const ShoreSalvage = {
  finds:[
    {kind:'keepsake',name:'刻了「禾」字的玻璃浮球',owner:'home',who:'禾婆婆',price:26,sign:'找浪里一截红布，底下系着青色玻璃。',
      voice:'「妹妹嫁去灯岬那年，我们各刻了一颗网浮。昨晚我这一颗跑了。看见红布，替我捞一眼？」',
      thanks:'禾婆婆擦亮那个「禾」字，挂在起航港驳船的船头。「妹妹下次过港，远远就能认出我。去灯岬吃饭，替我问问小禾，她那颗还在吗？」'},
    {kind:'reel',name:'缠着蓝线的木绕筒',owner:'cape',who:'灯岬补网人',price:19,sign:'留意木片间一闪一闪的蓝线。',
      voice:'「筒上的蓝线已经量好了。最近的破网有三道口子，正好够补。」',
      thanks:'补网人抽下蓝线，把木筒穿在栈桥边的晒网架上。'},
    {kind:'box',name:'白盖的船钉匣',owner:'home',who:'船具铺学徒',price:31,sign:'白木盖会在浪背上一闪。',
      voice:'「师傅让我带一把旧船钉去量尺寸，盖子一扣，它倒比我先下了水。」',
      thanks:'学徒在驳船边用绳扣住钉匣，再也不用怕它自己出海。'},
    {kind:'float',name:'青玻璃网浮',owner:'cape',who:'灯岬补网人',price:22,sign:'青玻璃上缠着绳结，竹签上有红布。',
      voice:'「捡回来的浮子我都会留着，等谁家新网少一颗，解绳就能带走。」',
      thanks:'补网人给青浮球套上新绳，挂在灯岬的栈桥边。'}
  ],
  waters:[
    [-88,-6,'从起航港往东出港约百米。'],
    [-110,30,'从起航港驶向灯岬港，在两港之间偏灯岬的水面上找。'],
    [-105,69,'从灯岬港向西，出泊位后放慢一点。'],
    [-156,0,'到灯岬港以南，与起航港齐平的水面上找。'],
    [-62,75,'从起航港向东北，注意散在水面上的软木片。']
  ],
  find(n) { return this.finds[n===0?0:1+(n-1)%(this.finds.length-1)]; },
  clue(n) { return this.waters[n%this.waters.length][2]+this.find(n).sign; },
  point(n) {
    const [x,z]=this.waters[n%this.waters.length], t=S.simT*.075+n;
    return {x:DEPARTURE.x+x+2.4*Math.sin(t), z:DEPARTURE.z+z+1.7*Math.sin(t*.68)};
  },
  fix(n) {
    return this.fixAt(this.point(n));
  },
  fixAt(p) {
    return alongsideFix(p,Weather.absX(),Weather.absZ(),Boat.heading,Boat.ship.length,Boat.ship.beam,Math.hypot(Boat.u,Boat.v));
  },
  nearbyRelic() {
    if (!Ledger.state?.ninthLight || Ledger.state.ninthLight.relic ||
        Math.hypot(Globe.dx(relicArea.x-Weather.absX()),relicArea.z-Weather.absZ())>760) return null;
    return relicSite();
  },
  relicDeck() {
    return this.freeDeck() && VoyageSurvival.canAct && !CampShore.active && !Boat.ground;
  },
  async hookRelic(side) {
    if (this.busy) return;
    this.busy=true;
    try {
      const msg=await Ledger.change(draft=>{
        if (draft.ninthLight.relic) throw Error('旧匣已经收起。');
        const p=this.nearbyRelic();
        if (!p || !this.relicDeck()) throw Error('回到船上，再靠近红浮标。');
        const f=this.fixAt(p);
        if (!f.alongside || !f.slow || side!==f.side) throw Error('把浮标带到正确的船舷，减到 3.6 节以内再伸钩。');
        recordSextantCase(draft,{x:p.x,z:p.z,clock:shipClock()});
        return '六分仪旧匣已捞起，铜牌上的四十七还看得清。回灯岬找沈木辨认。';
      });
      UI.toast(msg);
    } catch(error) { UI.toast(error.message); }
    finally { this.busy=false; this.hud(); }
  },
  nearbyOar() {
    if (!Ledger.state?.ninthLight?.longisles || Ledger.state.ninthLight.longisles.oar ||
        Math.hypot(Globe.dx(oarArea.x-Weather.absX()),oarArea.z-Weather.absZ())>760) return null;
    return oarMark();
  },
  async hookOar(side) {
    if (this.busy) return;
    this.busy=true;
    try {
      const msg=await Ledger.change(draft=>{
        if (draft.ninthLight.longisles.oar) throw Error('木桨已经收起。');
        const p=this.nearbyOar();
        if (!p || !this.relicDeck()) throw Error('回到船上，再靠近木桨。');
        const f=this.fixAt(p);
        if (!f.alongside || !f.slow || side!==f.side) throw Error('把木桨带到正确的船舷，减到 3.6 节以内再伸钩。');
        if (Waves.Hs>2.3) throw Error('浪太大，先退出去等一等。');
        recordOar(draft,{x:p.x,z:p.z,clock:shipClock()});
        return '木桨已捞起，两道刻痕还在。回起航港或灯岬交还。';
      });
      UI.toast(msg);
    } catch(error) { UI.toast(error.message); }
    finally { this.busy=false; this.hud(); }
  },
  nearbyStation() {
    if (!Ledger.state?.ninthLight) return null;
    const x=Weather.absX(),z=Weather.absZ();
    for (const site of recordStations) {
      if (Math.hypot(Globe.dx(site.x-x),site.z-z)>760) continue;
      const mark=stationMark(site.id);
      if (mark) return {site,mark};
    }
    return null;
  },
  async hookStation(id,side) {
    if (this.busy) return;
    this.busy=true;
    try {
      const msg=await Ledger.change(draft=>{
        const near=this.nearbyStation();
        if (!near || near.site.id!==id || !this.relicDeck()) throw Error('回到船上，再靠近记录浮标。');
        const f=this.fixAt(near.mark);
        if (!f.alongside || !f.slow || side!==f.side) throw Error('把浮标带到正确的船舷，减到 3.6 节以内再伸钩。');
        if (Waves.Hs>2.3) throw Error('浪太大，先退出去等一等。');
        if (!recordStationPage(draft,id,{x:near.mark.x,z:near.mark.z,clock:shipClock()})) return '这一页已经抄在手记里。';
        return id==='east'?'登记抄好了，防水匣已扣紧。回灯岬找伊莱。':'手记和签收条都抄好了，匣子留在浮标上。';
      });
      UI.toast(msg);
    } catch(error) { UI.toast(error.message); }
    finally { this.busy=false; this.hud(); }
  },
  freeDeck() { return underway && Fishing.phase==='off' && !Naturalist.active && !TempleView.active && SailTrial.phase!=='sailing' && (!FogVoyage.live || FogVoyage.live.rest); },
  async hook(side) {
    const expected=Ledger.state.salvage.landed;
    if (this.busy) return;
    this.busy=true;
    try {
      const msg=await Ledger.change(draft=>{
        const s=draft.salvage, f=this.fix(expected);
        if (s.landed!==expected || s.aboard) throw Error('这件失物已被收起。');
        if (!this.freeDeck() || !f.alongside) throw Error('钩尖落在空水里。转个弯，让失物贴着船侧过。');
        if (!f.slow) throw Error('绳结擦过钩尖。按住卸风减到 3.6 节以内，再兜回来。');
        if (side!==f.side) throw Error('钩子伸错了舷，绳尾还漂在另一侧。');
        s.aboard=true;
        return '已捞起'+this.find(expected).name+'。回港可找失主，也可出售。';
      });
      const at=this.point(expected), x=Globe.dx(at.x-Waves.originX), z=at.z-Waves.originZ;
      this.lift={n:expected,at:S.simT,local:M4.xform(Boat.inv,[x,Waves.height(x,z),z])};
      UI.toast(msg);
    } catch(error) { UI.toast(error.message); }
    finally {this.busy=false; this.hud();}
  },
  office(root,port) {
    const s=Ledger.state.salvage, n=s.landed, item=this.find(n), owner=HARBOURS.find(p=>p.id===item.owner);
    const section=document.createElement('article'), title=document.createElement('strong'), words=document.createElement('p'), choices=document.createElement('div');
    section.className='shore-office'; section.append(officeIcon('anchor'),title,words,choices);
    function action(key,label,fn) {
      const button=document.createElement('button'); button.type='button'; button.dataset.officeKey='salvage-'+key;
      button.textContent=label; button.onclick=()=>PortOffice.run(fn); choices.append(button);
    }
    title.textContent=s.aboard?item.name+' · 已上船':'沿岸拾物 · '+item.who;
    words.textContent=s.aboard?(item.kind==='keepsake'?'禾婆婆还等着这颗独一份的网浮。送回起航港，她会托你去灯岬找妹妹；卖给船具铺后，得先花钱赎回来。':
      '物件还在船上。'+owner.name+'的'+item.who+'正在等。两港的船具铺也收。'):
      (s.tipped?this.clue(n)+' 从船侧贴近，按住卸风，再伸钩。':item.voice);
    if (port && !s.aboard && !s.tipped) action('listen','听听落水的地方',()=>Ledger.change(d=>{
      PortOffice.requirePort(port.id);
      if (d.salvage.landed!==n || d.salvage.aboard || d.salvage.tipped) throw Error('岸上的口信已经更新。');
      d.salvage.tipped=true; return '已记住找寻的水面。';
    }));
    if (s.aboard && port) {
      if (port===owner) action('return','交还'+item.who,()=>this.land(n,port.id,true));
      action('sell','卖给船具铺 · '+item.price+' 银币',()=>this.land(n,port.id,false));
    }
    const keepsake=this.finds[0];
    if (port?.id===keepsake.owner && n>0 && !s.returned[port.id]?.includes(keepsake.kind)) {
      action('redeem','赎回网浮，交还禾婆婆 · '+keepsake.price+' 银币',()=>Ledger.change(d=>{
        PortOffice.requirePort(keepsake.owner);
        const rack=d.salvage.returned[keepsake.owner] ??= [];
        if (!d.salvage.landed || rack.includes(keepsake.kind)) throw Error('网浮已经交还。');
        if (d.coins<keepsake.price) throw Error('赎回网浮还差 '+(keepsake.price-d.coins)+' 银币。');
        Treasury.post(d,-keepsake.price,'赎回网浮'); rack.push(keepsake.kind);
        d.salvage.last=keepsake.thanks; return keepsake.thanks;
      }));
    }
    if (s.last && !s.aboard) {
      const last=document.createElement('small'); last.textContent='上趟拾物 · '+s.last; section.append(last);
    }
    if (s.aboard || s.tipped) root.prepend(section); else root.append(section);
  },
  land(n,portId,giveBack) {
    return Ledger.change(draft=>{
      PortOffice.requirePort(portId);
      const s=draft.salvage, item=this.find(n);
      if (!s.aboard || s.landed!==n) throw Error('这件失物已经交割。');
      if (giveBack && portId!==item.owner) throw Error('失主还在另一座港口等。');
      if (giveBack) {
        const rack=s.returned[portId] ??= [];
        if (!rack.includes(item.kind)) rack.push(item.kind);
        s.last=item.thanks;
      } else {
        Treasury.post(draft,item.price,'出售打捞物 · '+item.name);
        s.last='船具铺收下'+item.name+'，付了 '+item.price+' 银币。';
      }
      s.aboard=false; s.tipped=false; s.landed++;
      return giveBack?'已交还'+item.who+'。':'已入账 '+item.price+' 银币。';
    });
  },
  init() {
    if (this.card) return;
    this.card=byId('shore-watch');
    this.card.onclick=e=>{
      const side=e.target.closest('[data-hook]')?.dataset.hook,target=this.card.dataset.target;
      if (!side) return;
      if (target==='relic') this.hookRelic(side);
      else if (target==='longisles-oar') this.hookOar(side);
      else if (target?.startsWith('station-')) this.hookStation(target.slice(8),side);
      else this.hook(side);
    };
    HarbourScene.addPortProps((berth,objects)=>this.collectRack(berth,objects));
  },
  hud() {
    if (!this.card) return;
    const s=Ledger.state?.salvage;
    let title='',words='',reach=false;
    if (s && !s.aboard && this.freeDeck()) {
      const f=this.fix(s.landed), adjacent=f.range<=19+Boat.ship.length*.45;
      if (adjacent || (s.tipped && !Freight.current() && f.range<125)) {
        const item=this.find(s.landed);
        title=adjacent?'漂来的'+({keepsake:'玻璃浮球',float:'玻璃浮球',box:'船钉匣',reel:'绕线木筒'}[item.kind]):'寻物口信';
        const rail=f.side==='port'?'左舷':'右舷';
        words=adjacent?(f.alongside?(f.slow?'绳圈贴着'+rail+'，伸钩就能够到。':'失物在'+rail+'。按住卸风，减到 3.6 节以内。'):
          (f.fore < -4?'失物已落在船尾。转回来，让它从舷边过。':'从'+rail+'一侧靠上，让绳圈和船身并排。')):this.clue(s.landed);
        reach=adjacent;
      }
    }
    let target='shore';
    const relic=this.nearbyRelic();
    if (relic && this.relicDeck()) {
      const f=this.fixAt(relic),adjacent=f.range<=19+Boat.ship.length*.45;
      if (adjacent || f.range<125) {
        const rail=f.side==='port'?'左舷':'右舷';
        title=adjacent?'红浮标 · 六分仪旧匣':'海峡南缘 · 红浮标';
        words=adjacent?(f.alongside?(f.slow?'绳圈贴着'+rail+'，伸钩就能够到。':'先卸风减到 3.6 节以内。'):'让红布浮标从'+rail+'并着船身过。'):'浪背上有一截红布。留意浮标下面的旧匣。';
        target='relic'; reach=adjacent;
      }
    }
    const station=this.nearbyStation();
    if (station && !Ledger.state.ninthLight[station.site.field] && this.relicDeck()) {
      const f=this.fixAt(station.mark),adjacent=f.range<=19+Boat.ship.length*.45;
      if (f.range<125 || adjacent) {
        const rail=f.side==='port'?'左舷':'右舷';
        title=station.site.name;
        words=!adjacent?'水面有个系留浮标，下面挂着防水匣。':
          Waves.Hs>2.3?'浪太大，先退出去等一等。':
          !f.alongside?'让绳圈从'+rail+'并着船身过。':
          !f.slow?'先卸风减到 3.6 节以内。':'绳圈贴着'+rail+'。钩住它，抄一页再把匣子放回去。';
        target='station-'+station.site.id; reach=adjacent && Waves.Hs<=2.3;
      }
    }
    const oar=this.nearbyOar();
    if (oar && this.relicDeck()) {
      const f=this.fixAt(oar),adjacent=f.range<=19+Boat.ship.length*.45;
      if (adjacent || f.range<125) {
        const rail=f.side==='port'?'左舷':'右舷';
        title='长屿水道 · 刻痕木桨';
        words=!adjacent?'浪里有一截褪色布条。':Waves.Hs>2.3?'浪太大，先退出去等一等。':
          !f.alongside?'让木桨从'+rail+'并着船身过。':!f.slow?'先卸风减到 3.6 节以内。':'木桨贴着'+rail+'，伸钩就能够到。';
        target='longisles-oar'; reach=adjacent && Waves.Hs<=2.3;
      }
    }
    if (this.card.dataset.target!==target) this.card.dataset.target=target;
    this.card.hidden=!title;
    if (!title) return;
    if (byId('shore-title').textContent!==title) byId('shore-title').textContent=title;
    if (byId('shore-words').textContent!==words) byId('shore-words').textContent=words;
    byId('shore-hooks').hidden=!reach;
  },
  mesh(kind) {
    this.meshes ??= new Map();
    if (this.meshes.has(kind)) return this.meshes.get(kind);
    const b=new MeshBuilder(), rope=[.53,.34,.15], wood=[.46,.26,.12], pale=[.87,.78,.54], sea=[.10,.59,.45];
    if (kind==='float' || kind==='keepsake') {
      const shell=(angle,lat,offset=0)=>[(.67+offset)*Math.cos(lat)*Math.cos(angle),
        .18+(.49+offset)*Math.sin(lat),(.67+offset)*Math.cos(lat)*Math.sin(angle)];
      const rings=[], tint=[];
      for(let i=0;i<=32;i++){
        const a=TAU*i/32, row=[], ink=[];
        for(let j=0;j<=16;j++){
          const lat=(j/16-.5)*(Math.PI-.002);
          row.push(shell(a,lat));
          ink.push(scale3(sea,.78+.12*Math.cos(2*a+.7)+.16*Math.sin(lat)));
        }
        rings.push(row); tint.push(ink);
      }
      b.grid(rings,tint,vesselMaterial.parcelGlass,true);
      // Two crossing lengths of hemp cup the glass, tied to a small neck ring.
      for(let i=0;i<7;i++){
        for(const twist of [-1,1]){
          const net=[];
          for(let j=0;j<=18;j++){
            const t=j/18;
            net.push(shell(TAU*i/7+twist*(t-.50)*.95,-1.13+2.44*t,.016));
          }
          b.cord(net,.018,.34,5);
        }
      }
      b.cord(Array.from({length:25},(_,i)=>shell(TAU*i/24,1.30,.021)),.027,.53,6);
      if (kind==='keepsake') {
        // Five pale cuts on the flat face of the potter's seal spell 禾.
        b.box(-.15,.10,.647,.15,.43,.688,[.24,.169,.086],15);
        for (const [x,y,ex,ey] of [[.086,.398,-.078,.36],[-.118,.31,.118,.31],[0,.364,0,.137],[0,.3,-.114,.172],[0,.3,.113,.178]])
          b.cyl([x,y,.695],[ex,ey,.695],.010,.010,5,pale,0);
      }
    } else if (kind==='reel'){
      b.cyl([-.63,.15,0],[.63,.15,0],.32,.32,12,[.09,.30,.40],0,true);
      for (const x of [-.7,.63]) b.cyl([x,.15,0],[x+.08,.15,0],.56,.56,14,wood,2,true);
    } else if (kind==='longisles-oar') {
      b.cyl([-1.03,.09,0],[.65,.09,0],.065,.08,10,wood,2,true);
      b.box(.45,.04,-.19,1.21,.14,.19,[.67,.48,.29],2);
      b.box(.51,.14,-.18,1.17,.16,.18,[.55,.37,.20],2);
      for (const x of [-.79,-.68]) b.box(x,.15,-.048,x+.018,.16,.048,[.22,.15,.09],2);
    } else if (kind==='mail-float' || kind==='ice-float') {
      const blue=kind==='mail-float', paint=blue?[.12,.34,.58]:[.86,.60,.13];
      b.cyl([0,-.47,0],[0,.24,0],.70,.74,16,paint,2,true);
      b.cyl([0,.24,0],[0,.41,0],.74,.49,16,[.16,.17,.16],0,true);
      b.box(-.32,.40,-.27,.32,.72,.27,wood,2);
      b.box(-.36,.72,-.31,.36,.79,.31,pale,2);
      b.box(-.12,.52,.27,.12,.62,.30,[.55,.39,.16],15);
      b.cyl([-.28,.35,0],[-.28,1.78,0],.055,.035,7,paint,2);
      addShorePennant(b,-.28,1.56,0,.85,.38,paint);
      b.cord([[.34,.45,.20],[.85,.12,.40],[1.05,.10,.18],[.86,.13,-.04],[.37,.42,-.08]],.055,.8);
    } else if (kind==='box' || kind==='sextant-case') {
      b.box(-.65,-.25,-.42,.65,.39,.42,wood,2); b.box(-.68,.39,-.45,.68,.49,.45,pale,2);
      for (const x of [-.41,.38]) b.box(x,.485,-.45,x+.06,.51,.45,rope,0);
      if (kind==='sextant-case') {
        b.box(-.26,.08,.42,.26,.26,.45,[.56,.39,.16],15);
        b.box(-.08,.35,-.10,.08,.52,.12,[.56,.39,.16],15);
      }
    } else {
      b.cyl([-.35,.08,0],[.35,.08,0],.16,.16,10,[.63,.39,.18],2,true);
      for (const x of [-.24,.18]) b.cyl([x,.08,0],[x+.06,.08,0],.17,.17,10,pale,0);
    }
    if (!['cork','mail-float','ice-float'].includes(kind)) {
      b.cord([[-.53,.14,.25],[-.83,.08,.6],[-1.09,.08,.45],[-1.01,.08,.20],[-.56,.16,.11]],.055,.84);
      b.cyl([.26,.31,0],[.42,1.58,0],.055,.035,7,wood,2);
      addShorePennant(b,.40,1.33,0,.98,.48,[.56,.111,.057]);
    }
    const mesh=b.build(); this.meshes.set(kind,mesh); return mesh;
  },
  paint(P,kind,model) {
    const mesh=this.mesh(kind);
    setU(P,'uModel',model); gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  },
  draw(P) {
    const s=Ledger.state?.salvage;
    if (!s) return;
    const p=this.point(s.landed), x=Globe.dx(p.x-Waves.originX), z=p.z-Waves.originZ;
    if (!s.aboard && Math.hypot(x-Boat.x,z-Boat.z)<500) {
      const floating=(kind,x,z,yaw)=>{
        const y=Waves.height(x,z), pitch=-Math.atan((Waves.height(x,z+.7)-Waves.height(x,z-.7))/1.4)*.65;
        this.paint(P,kind,M4.trs([x,y,z],yaw,pitch,.10*Math.sin(S.simT*.87+x)));
      };
      floating(this.find(s.landed).kind,x,z,.76+.2*Math.sin(S.simT*.21));
      floating('cork',x+3.8,z+1.6,.8); floating('cork',x+8.6,z+2.1,1.4);
    } else if (s.aboard) {
      // The opposite side of the existing cargo bed stays clear of the freight parcel.
      const [cx,cy,cz]=vessel.cargoBed, lift=this.lift;
      const t=lift?.n===s.landed?smooth(0,1.05,S.simT-lift.at):1;
      const deck=[-cx,cy+.20,cz], pos=t<1?deck.map((end,i)=>lerp(lift.local[i],end,t)):deck;
      pos[1]+=.9*Math.sin(Math.PI*t);
      const local=M4.trs(pos,-.4*t,.92*t,0);
      this.paint(P,this.find(s.landed).kind,M4.mul(Boat.model,local));
    }
    this.drawRelic(P);
    this.drawStation(P);
    this.drawOar(P);
  },
  drawOar(P) {
    const p=this.nearbyOar();
    if (!p) return;
    const x=Globe.dx(p.x-Waves.originX),z=p.z-Waves.originZ;
    if (Math.hypot(x-Boat.x,z-Boat.z)>=500) return;
    const y=Waves.height(x,z),pitch=-Math.atan((Waves.height(x,z+.7)-Waves.height(x,z-.7))/1.4)*.65;
    this.paint(P,'longisles-oar',M4.trs([x,y,z],.76,pitch,.10*Math.sin(S.simT*.87+x)));
  },
  drawStation(P) {
    const near=this.nearbyStation();
    if (!near) return;
    const x=Globe.dx(near.mark.x-Waves.originX),z=near.mark.z-Waves.originZ;
    if (Math.hypot(x-Boat.x,z-Boat.z)>=500) return;
    const y=Waves.height(x,z),pitch=-Math.atan((Waves.height(x,z+.7)-Waves.height(x,z-.7))/1.4)*.65;
    this.paint(P,near.site.mesh,M4.trs([x,y,z],.76,pitch,.10*Math.sin(S.simT*.87+x)));
  },
  drawRelic(P) {
    const p=this.nearbyRelic();
    if (!p) return;
    const x=Globe.dx(p.x-Waves.originX),z=p.z-Waves.originZ;
    if (Math.hypot(x-Boat.x,z-Boat.z)>=500) return;
    const y=Waves.height(x,z),pitch=-Math.atan((Waves.height(x,z+.7)-Waves.height(x,z-.7))/1.4)*.65;
    this.paint(P,'sextant-case',M4.trs([x,y,z],.76,pitch,.10*Math.sin(S.simT*.87+x)));
  },
  racks:{},
  collectRack(berth,objects) {
    const {port,work}=berth;
    const kinds=Ledger.state?.salvage?.returned?.[port.id];
    if (!kinds) return;
    const rack=this.racks[port.id] ??= [];
    for (let i=0;i<kinds.length;i++) {
      const kind=kinds[i];
      let item=rack[i];
      if (!item || item.kind!==kind) {
        const pos=[.45-work.halfWidth,work.deck+.24,work.halfLength*.59-i*1.7];
        const name=this.finds.find(find=>find.kind===kind)?.name || kind;
        item=rack[i]={key:port.id+':rack:'+i+':'+kind,kind,name,mesh:this.mesh(kind),
          local:M4.trs(pos,-.65,.12,0),light:berth.light};
      }
      if (item.stamp!==berth.stamp || item.x!==berth.x || item.z!==berth.z) {
        item.model=M4.mul(berth.model,item.local);
        item.stamp=berth.stamp; item.x=berth.x; item.z=berth.z;
      }
      objects.push(item);
    }
  }
};

export { ShoreSalvage };
