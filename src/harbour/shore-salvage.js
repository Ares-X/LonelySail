import { drawWreck, wreckWatch } from './drifting-wreck.js';
import { requireHarbour } from './port.js';
import { FreeSeaEncounters, CampShore } from '../voyage/aboard.js';
import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { DEPARTURE, Globe, HARBOURS } from '../world/geography.js';
import { byId, officeIcon, toast } from '../ui/dom.js';
import { M4, TAU, angWrap, lerp, scale3, smooth } from '../core/math.js';
import { State, draw, setU } from '../render/gpu.js';
import { vesselMaterial } from '../vessels/materials.js';
import { shoreCanvas } from '../shaders/vessels.js';
import { Waves } from '../world/waves.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { Weather } from '../world/weather.js';
import { addShorePennant } from '../world/landmarks.js';
import { vessel } from '../render/scene-resources.js';
import { HarbourScene } from '../render/harbour-scene.js';
import { S, underway } from '../voyage/state.js';
import { Treasury } from './treasury.js';
import { Ledger } from '../storage/ledger.js';
import { Freight } from './freight.js';
import { PortOffice } from './port-office.js';
import { FogVoyage } from './fog-voyage.js';
import { StoryEvents } from '../story/events.js';
import { t } from '../i18n/language.js';

function floatingPose(x,z,yaw) {
  const y=Waves.height(x,z), pitch=-Math.atan((Waves.height(x,z+.7)-Waves.height(x,z-.7))/1.4)*.65;
  return M4.trs([x,y,z],yaw,pitch,.10*Math.sin(S.simT*.87+x));
}

// The keeper's red rag is tied around the peg, not stretched like a signal flag.
function addNetFloatRag(b) {
  const cloth=[
    [[.385,1.49,-.025],[.374,1.19,-.03]],
    [[.45,1.465,.032],[.43,1.16,.044]],
    [[.56,1.434,.145],[.49,1.13,.132]],
    [[.73,1.406,.255],[.61,1.137,.236]],
    [[.93,1.349,.291],[.79,1.166,.303]],
    [[1.08,1.252,.253],[1.03,1.197,.256]]
  ];
  const dye=[.57,.143,.076], hem=[.34,.068,.046];
  const tint=cloth.map((_,i)=>[scale3(dye,1-i*.029),scale3(hem,.88+i*.051)]);
  b.grid(cloth,tint,shoreCanvas,false);
  b.grid(cloth,tint,shoreCanvas,true);
}

// Offset the box to port on the forward cap rails to leave the bow view open.
const sloopBoxBerth=[-.45,1.328249493,2.904], boxYaw=.22, boxPitch=-.16, boxRoll=-.03520323;
const hoistHeight=1.50, hoistStation=2.42, clearSide=2.58;

function floatingBoxPose(x,z,yaw) {
  const cos=Math.cos(Boat.heading), sin=Math.sin(Boat.heading);
  const lateral=(x-Boat.x)*cos-(z-Boat.z)*sin, fore=(x-Boat.x)*sin+(z-Boat.z)*cos;
  // The drift point still governs reach. Keep the visible chest beside the
  // planking when a very close pass would otherwise put it inside the hull.
  const space=clearSide*(1-smooth(4.2,5.4,Math.abs(fore)));
  const out=(lateral<0?-1:1)*Math.max(0,space-Math.abs(lateral));
  return floatingPose(x+out*cos,z-out*sin,yaw);
}

function hoistBox(lift,n) {
  if (lift?.n!==n || !lift.pose) return M4.trs(sloopBoxBerth,boxYaw,boxPitch,boxRoll);
  const t=S.simT-lift.at, from=lift.pose;
  const rise=smooth(0,.72,t), board=smooth(.72,1.42,t), lower=smooth(1.42,1.85,t);
  const berth=Boat.ship.id==='sloop' ? sloopBoxBerth : vessel.attach['cargo.bed'].at;
  const height=Math.max(hoistHeight,berth[1]+.85);
  const outside=(from[12]<0?-1:1)*Math.max(Math.abs(from[12]),clearSide,Boat.ship.beam*.5+.72);
  // Turn and raise the box outside the hull, swing over the foredeck and set it down.
  const pos=[lerp(lerp(from[12],outside,rise),berth[0],board),
    lerp(lerp(from[13],height,rise),berth[1],lower),
    lerp(lerp(from[14],hoistStation,rise),sloopBoxBerth[2],lower)];
  const yaw=Math.atan2(from[8],from[10]), pitch=Math.atan2(-from[9],Math.hypot(from[8],from[10]));
  const roll=Math.atan2(from[1],from[5]);
  return M4.trs(pos,yaw+angWrap(boxYaw-yaw)*rise,lerp(pitch,boxPitch,rise),lerp(roll,boxRoll,rise));
}

// Metres from the departure quay; the cape's waters follow the keeper's berth.
const capeBerth=HARBOURS.find(port=>port.id==='cape');
const CAPE_FLOAT_AFTER=3600; // One hour of eligible sailing.
const fromCape=(x,z)=>[capeBerth.x-DEPARTURE.x+x,capeBerth.z-DEPARTURE.z+z];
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
    [-110,30,'从起航港往东出港，偏北一点的水面上找。'],
    [...fromCape(45,-5),'从灯岬港向西，出泊位后放慢一点。','cape'],
    [...fromCape(-6,-74),'到灯岬港以南，栈桥外的水面上找。','cape'],
    [-62,75,'从起航港向东北，注意散在水面上的软木片。']
  ],
  find(n) { return this.finds[n===0?0:1+(n-1)%(this.finds.length-1)]; },
  water(n) { return this.waters[n%this.waters.length]; },
  clue(n) { return this.water(n)[2]+this.find(n).sign; },
  point(n) {
    const [x,z]=this.water(n), t=S.simT*.075+n;
    return {x:DEPARTURE.x+x+2.4*Math.sin(t), z:DEPARTURE.z+z+1.7*Math.sin(t*.68)};
  },
  nearbyRange() { return 19+Boat.ship.length*.45; },
  lateCapeFloat(s) {
    return !s.aboard && this.find(s.landed).kind==='float' && this.water(s.landed)[3]==='cape' &&
      FreeSeaEncounters.sailingSeconds>=CAPE_FLOAT_AFTER;
  },
  closeCrate() {
    const p=FreeSeaEncounters.active?.crate;
    if(p && !p.lift && Math.hypot(Globe.dx(p.x-Weather.absX()),p.z-Weather.absZ())<=this.nearbyRange())return p;
  },
  passingSalvage() {
    if (Boat.u<=0) return false;
    const crate=this.closeCrate(), s=Ledger.state?.salvage;
    if (!crate && !(s && this.freeDeck() && this.lateCapeFloat(s))) return false;
    const f=this.fix(s?.landed,crate);
    return f.range<=this.nearbyRange() && (f.fore>=0 || f.alongside);
  },
  fix(n,p=this.point(n)) {
    const dx=Globe.dx(p.x-Weather.absX()), dz=p.z-Weather.absZ();
    const sin=Math.sin(Boat.heading), cos=Math.cos(Boat.heading);
    const fore=dx*sin+dz*cos, across=-dx*cos+dz*sin;
    const alongside=Math.abs(fore)<=Math.max(4.2,Boat.ship.length*.4) && Math.abs(across)<=Boat.ship.beam*.5+5 && Math.abs(across)>=Boat.ship.beam*.25;
    return {range:Math.hypot(dx,dz),side:across<0?'port':'starboard',fore,alongside,slow:Math.hypot(Boat.u,Boat.v)<=1.85};
  },
  freeDeck() { return underway && Activity.fishing==='off' && !Activity.naturalist && !Activity.temple && Activity.trial!=='sailing' && (!FogVoyage.live || FogVoyage.live.rest); },
  async hook(side) {
    const expected=Ledger.state.salvage.landed, crate=this.closeCrate();
    if (this.busy) return;
    this.busy=true;
    try {
      const item=this.find(expected), bowBox=!crate && Boat.ship.id==='sloop' && item.kind==='box';
      const msg=await Ledger.change(draft=>{
        const s=draft.salvage, f=this.fix(expected,crate);
        if (crate ? crate!==this.closeCrate() : s.landed!==expected || s.aboard) throw Error('这件失物已被收起。');
        if (!this.freeDeck() || !f.alongside) throw Error('钩尖落在空水里。转个弯，让失物贴着船侧过。');
        if (!f.slow) throw Error('绳结擦过钩尖。按住卸风减到 3.6 节以内，再兜回来。');
        if (side!==f.side) throw Error('钩子伸错了舷，绳尾还漂在另一侧。');
        if(crate){
          draft.fishMarket.bait.shrimp+=3;
          return '木箱里有三份南极虾，已收进饵盒。';
        }
        s.aboard=true;
        return '已捞起'+item.name+'。回港可找失主，也可出售。';
      },crate ? ()=>{
        const pose=floatingBoxPose(Globe.dx(crate.x-Waves.originX),crate.z-Waves.originZ,.76);
        crate.lift={at:S.simT,pose:M4.mul(Boat.inv,pose)};
      } : bowBox ? ()=>{
        // IndexedDB can finish after another frame. Inherit the last visible
        // pose and express it in the hull frame before publishing the catch.
        const previous=this.floatingBox;
        let pose;
        if (previous?.n===expected) {
          pose=previous.model.slice();
          pose[12]=Globe.dx(pose[12]+previous.x-Waves.originX);
          pose[14]+=previous.z-Waves.originZ;
        } else {
          const at=this.point(expected);
          pose=floatingBoxPose(Globe.dx(at.x-Waves.originX),at.z-Waves.originZ,.76+.2*Math.sin(S.simT*.21));
        }
        this.lift={n:expected,at:S.simT,pose:M4.mul(Boat.inv,pose)};
      } : undefined);
      if(crate){toast(msg);return;}
      if (!bowBox) {
        const at=this.point(expected), x=Globe.dx(at.x-Waves.originX), z=at.z-Waves.originZ;
        this.lift={n:expected,at:S.simT,local:M4.xform(Boat.inv,[x,Waves.height(x,z),z])};
      }
      toast(msg);
      StoryEvents.emit('salvage',item.kind);
    } catch(error) { toast(error.message); }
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
      requireHarbour(port.id);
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
        requireHarbour(keepsake.owner);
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
      requireHarbour(portId);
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
    this.card.onclick=e=>{const side=e.target.closest('[data-hook]')?.dataset.hook;if (side) this.hook(side);};
    HarbourScene.addPortProps((berth,objects)=>this.collectRack(berth,objects));
  },
  hud() {
    if (!this.card) return;
    const s=Ledger.state?.salvage;
    let title='',words='',reach=false;
    wreckWatch(FreeSeaEncounters.active?.wreck,!CampShore.active && this.freeDeck());
    const crate=this.closeCrate();
    if (s && (crate || !s.aboard) && this.freeDeck()) {
      const f=this.fix(s.landed,crate), adjacent=f.range<=this.nearbyRange();
      if (adjacent || (s.tipped && !Freight.current() && f.range<125)) {
        const item=this.find(s.landed);
        title=crate?'漂来的木箱':adjacent?'漂来的'+({keepsake:'玻璃浮球',float:'玻璃浮球',box:'船钉匣',reel:'绕线木筒'}[item.kind]):'寻物口信';
        // Float kind and water rotate independently; the Cape owner doesn't locate the object.
        if(!crate && adjacent && this.lateCapeFloat(s))title=t('port-office','salvageCapeFloatCue');
        const rail=f.side==='port'?'左舷':'右舷';
        words=crate && Math.abs(f.fore)<=4 && f.range>Boat.ship.beam*.5+5 && !f.alongside ? '木箱还在钩尖以外，往'+rail+'靠一点。' : adjacent?(f.alongside?(f.slow?'绳圈贴着'+rail+'，伸钩就能够到。':'失物在'+rail+'。按住卸风，减到 3.6 节以内。'):
          (f.fore < -4?'失物已落在船尾。转回来，让它从舷边过。':'从'+rail+'一侧靠上，让绳圈和船身并排。')):this.clue(s.landed);
        reach=adjacent;
      }
    }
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
          // Light catches the thick shoulder of the bottle-green glass.
          const shine=.78+.12*Math.cos(2*a+.7)+.16*Math.sin(lat);
          const shoulder=kind==='float' ? .32*Math.exp(-((lat-.48)**2)*13) : 0;
          ink.push(scale3(sea,shine+shoulder));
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
          b.cord(net,kind==='float'?.024:.018,kind==='float'?.48:.34,5);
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
    } else if (kind==='box') {
      b.box(-.65,-.25,-.42,.65,.39,.42,wood,2); b.box(-.68,.39,-.45,.68,.49,.45,pale,2);
      for (const x of [-.41,.38]) b.box(x,.485,-.45,x+.06,.51,.45,rope,0);
    } else {
      b.cyl([-.35,.08,0],[.35,.08,0],.16,.16,10,[.63,.39,.18],2,true);
      for (const x of [-.24,.18]) b.cyl([x,.08,0],[x+.06,.08,0],.17,.17,10,pale,0);
    }
    if (kind!=='cork') {
      b.cord([[-.53,.14,.25],[-.83,.08,.6],[-1.09,.08,.45],[-1.01,.08,.20],[-.56,.16,.11]],.055,.84);
      b.cyl([.26,.31,0],[.42,1.58,0],.055,.035,7,wood,2);
      if (kind==='float') addNetFloatRag(b);
      else addShorePennant(b,.40,1.33,0,.98,.48,[.56,.111,.057]);
    }
    const mesh=b.build(); this.meshes.set(kind,mesh); return mesh;
  },
  paint(P,kind,model) {
    const mesh=this.mesh(kind);
    setU(P,'uModel',model); draw(P,mesh,State.opaque);
  },
  draw(P) {
    const s=Ledger.state?.salvage;
    if (!s) return;
    const {wreck,crate}=FreeSeaEncounters.active || {};
    if(wreck)drawWreck(P,wreck);
    if(crate){
      if(!crate.lift){
        this.paint(P,'box',floatingBoxPose(Globe.dx(crate.x-Waves.originX),crate.z-Waves.originZ,.76));
      }else if(S.simT-crate.lift.at<1.85){
        this.paint(P,'box',M4.mul(Boat.model,hoistBox(crate.lift)));
      }
    }
    const p=this.point(s.landed), x=Globe.dx(p.x-Waves.originX), z=p.z-Waves.originZ;
    const {kind}=this.find(s.landed), bowBox=Boat.ship.id==='sloop' && kind==='box';
    if (!s.aboard && Math.hypot(x-Boat.x,z-Boat.z)<500) {
      const yaw=.76+.2*Math.sin(S.simT*.21), model=bowBox?floatingBoxPose(x,z,yaw):floatingPose(x,z,yaw);
      if (bowBox) this.floatingBox={n:s.landed,model,x:Waves.originX,z:Waves.originZ};
      this.paint(P,kind,model);
      this.paint(P,'cork',floatingPose(x+3.8,z+1.6,.8));
      this.paint(P,'cork',floatingPose(x+8.6,z+2.1,1.4));
    } else if (s.aboard && bowBox) {
      this.paint(P,kind,M4.mul(Boat.model,hoistBox(this.lift,s.landed)));
    } else if (s.aboard) {
      // The opposite side of the existing cargo bed stays clear of the freight parcel.
      const [cx,cy,cz]=vessel.attach['cargo.bed'].at, lift=this.lift;
      const t=lift?.n===s.landed && lift.local ? smooth(0,1.05,S.simT-lift.at) : 1;
      const deck=[-cx,cy+.20,cz], pos=t<1?deck.map((end,i)=>lerp(lift.local[i],end,t)):deck;
      pos[1]+=.9*Math.sin(Math.PI*t);
      const local=M4.trs(pos,-.4*t,.92*t,0);
      this.paint(P,kind,M4.mul(Boat.model,local));
    }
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
