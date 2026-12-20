import { serviceWord as word, serviceOriginal as original, serviceRecord as record } from '../i18n/harbour-services.js';
import { chartedPlaceName } from '../i18n/world-places.js';
const salvage=(key,values)=>word('salvage.'+key,values);
const old=(key,values)=>original('salvage.'+key,values);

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

function floatingPose(x,z,yaw) {
  const y=Waves.height(x,z), pitch=-Math.atan((Waves.height(x,z+.7)-Waves.height(x,z-.7))/1.4)*.65;
  return M4.trs([x,y,z],yaw,pitch,.10*Math.sin(S.simT*.87+x));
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
const fromCape=(x,z)=>[capeBerth.x-DEPARTURE.x+x,capeBerth.z-DEPARTURE.z+z,'cape'];
const ShoreSalvage = {
  finds:[
    {kind:'keepsake',owner:'home',price:26},
    {kind:'reel',owner:'cape',price:19},
    {kind:'box',owner:'home',price:31},
    {kind:'float',owner:'cape',price:22}
  ].map(item=>({...item,name:old(item.kind+'Name'),who:old(item.kind+'Who'),thanks:old(item.kind+'Thanks')})),
  waters:[
    [-88,-6], [-110,30], fromCape(45,-5), fromCape(-6,-74), [-62,75]
  ],
  find(n) { return this.finds[n===0?0:1+(n-1)%(this.finds.length-1)]; },
  clue(n) { return salvage('water'+n%this.waters.length)+' '+salvage(this.find(n).kind+'Sign'); },
  point(n) {
    const [x,z]=this.waters[n%this.waters.length], t=S.simT*.075+n;
    return {x:DEPARTURE.x+x+2.4*Math.sin(t), z:DEPARTURE.z+z+1.7*Math.sin(t*.68)};
  },
  capeFloat() {
    const s=Ledger.state?.salvage;
    if(!s || s.aboard || this.closeCrate() || this.find(s.landed).kind!=='float')return;
    const water=this.waters[s.landed%this.waters.length];
    if(water[2]==='cape')return this.point(s.landed);
  },
  closeCrate() {
    const p=FreeSeaEncounters.active?.crate;
    if(p && !p.lift && Math.hypot(Globe.dx(p.x-Weather.absX()),p.z-Weather.absZ())<=19+Boat.ship.length*.45)return p;
  },
  approachingCrate() {
    const crate=FreeSeaEncounters.active?.crate;
    if (!crate || crate.lift || Boat.u<=0) return;
    const f=this.fix(null,crate);
    if (f.alongside || (f.fore>=0 && f.range<=55 && f.across<=Boat.ship.beam*.5+14)) return crate;
  },
  fix(n,p=this.point(n)) {
    const dx=Globe.dx(p.x-Weather.absX()), dz=p.z-Weather.absZ();
    const sin=Math.sin(Boat.heading), cos=Math.cos(Boat.heading);
    const fore=dx*sin+dz*cos, across=-dx*cos+dz*sin;
    const alongside=Math.abs(fore)<=Math.max(4.2,Boat.ship.length*.4) && Math.abs(across)<=Boat.ship.beam*.5+5 && Math.abs(across)>=Boat.ship.beam*.25;
    return {range:Math.hypot(dx,dz),across:Math.abs(across),side:across<0?'port':'starboard',fore,alongside,slow:Math.hypot(Boat.u,Boat.v)<=1.85};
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
        if (crate ? crate!==this.closeCrate() : s.landed!==expected || s.aboard) throw Error(salvage('missing'));
        if (!this.freeDeck() || !f.alongside) throw Error(salvage('emptyHook'));
        if (!f.slow) throw Error(salvage('tooFast'));
        if (side!==f.side) throw Error(salvage('wrongRail'));
        if(crate){
          draft.fishMarket.bait.shrimp+=3;
          return salvage('crateBait');
        }
        s.aboard=true;
        return salvage('recovered',{item:record(item.name)});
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
    const who=record(item.who);
    title.textContent=s.aboard?salvage('aboard',{item:record(item.name)}):salvage('fromWho',{who});
    words.textContent=s.aboard?(item.kind==='keepsake'?salvage('keepsakeAboard'):
      salvage('returnTo',{port:chartedPlaceName(owner),who})):
      (s.tipped?this.clue(n)+' '+salvage('hookHint'):salvage(item.kind+'Voice'));
    if (port && !s.aboard && !s.tipped) action('listen',salvage('listen'),()=>Ledger.change(d=>{
      requireHarbour(port.id);
      if (d.salvage.landed!==n || d.salvage.aboard || d.salvage.tipped) throw Error(salvage('clueChanged'));
      d.salvage.tipped=true; return salvage('clueReceipt');
    }));
    if (s.aboard && port) {
      if (port===owner) action('return',salvage('returnButton',{who}),()=>this.land(n,port.id,true));
      action('sell',salvage('sellButton',item),()=>this.land(n,port.id,false));
    }
    const keepsake=this.finds[0];
    if (port?.id===keepsake.owner && n>0 && !s.returned[port.id]?.includes(keepsake.kind)) {
      action('redeem',salvage('redeem',keepsake),()=>Ledger.change(d=>{
        requireHarbour(keepsake.owner);
        const rack=d.salvage.returned[keepsake.owner] ??= [];
        if (!d.salvage.landed || rack.includes(keepsake.kind)) throw Error(salvage('keepsakeReturned'));
        if (d.coins<keepsake.price) throw Error(salvage('redeemShort',{shortfall:keepsake.price-d.coins}));
        Treasury.post(d,-keepsake.price,old('entryRedeem')); rack.push(keepsake.kind);
        d.salvage.last=keepsake.thanks; return record(keepsake.thanks);
      }));
    }
    if (s.last && !s.aboard) {
      const last=document.createElement('small'); const sold=this.finds.find(item=>old('saleNote',{item:item.name,price:item.price})===s.last);
      last.textContent=salvage('last',{note:sold?salvage('saleNote',{item:record(sold.name),price:sold.price}):record(s.last)}); section.append(last);
    }
    if (s.aboard || s.tipped) root.prepend(section); else root.append(section);
  },
  land(n,portId,giveBack) {
    return Ledger.change(draft=>{
      requireHarbour(portId);
      const s=draft.salvage, item=this.find(n);
      if (!s.aboard || s.landed!==n) throw Error(salvage('alreadySettled'));
      if (giveBack && portId!==item.owner) throw Error(salvage('otherPort'));
      if (giveBack) {
        const rack=s.returned[portId] ??= [];
        if (!rack.includes(item.kind)) rack.push(item.kind);
        s.last=item.thanks;
      } else {
        Treasury.post(draft,item.price,old('entrySell',{item:item.name}));
        s.last=old('saleNote',{item:item.name,price:item.price});
      }
      s.aboard=false; s.tipped=false; s.landed++;
      return giveBack?salvage('handReceipt',{who:record(item.who)}):salvage('payReceipt',item);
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
    const approach=this.approachingCrate(), crate=approach||this.closeCrate();
    if (s && (crate || !s.aboard) && this.freeDeck()) {
      const f=this.fix(s.landed,crate), adjacent=f.range<=19+Boat.ship.length*.45;
      if (approach || adjacent || (s.tipped && !Freight.current() && f.range<125)) {
        const item=this.find(s.landed);
        title=salvage(crate?'driftCrate':adjacent?({keepsake:'driftFloat',float:'driftFloat',box:'driftBox',reel:'driftReel'}[item.kind]):'search');
        const rail=salvage(f.side+'Rail');
        words=approach && f.fore>4 && !f.slow ? salvage('crateAhead',{rail}) :
          crate && Math.abs(f.fore)<=4 && f.range>Boat.ship.beam*.5+5 && !f.alongside ? salvage('outOfReach',{rail}) :
          adjacent || approach ? salvage(f.alongside?(f.slow?'atRail':'slowRail'):f.fore < -4?'pastRail':'drawAlongside',{rail}) : this.clue(s.landed);
        // The hook cannot reach a crate still ahead of the bow.
        reach=crate ? f.alongside : adjacent;
      }
    }
    this.card.hidden=!title;
    if (!title) return;
    const lang=document.documentElement.dataset.gameLanguage==='zh'?'zh-Hans':'en';
    if (this.card.lang!==lang) {
      this.card.lang=lang;
      this.card.setAttribute('aria-label',salvage('lookout'));
      this.card.querySelector('[data-hook=port]').textContent=salvage('hookPort');
      this.card.querySelector('[data-hook=starboard]').textContent=salvage('hookStarboard');
    }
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
      if(kind==='float'){
        b.cyl([0,.62,0],[0,.73,0],.19,.14,16,[.49,.91,.77],vesselMaterial.parcelGlass,true);
        b.cord([[-.18,.66,0],[-.17,.88,0],[0,.97,0],[.17,.88,0],[.18,.66,0]],.032,.64);
      }
      if (kind==='keepsake') {
        // Five pale cuts on the flat face of the potter's seal form the character for a grain stalk.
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
      if(kind==='float')addShorePennant(b,.40,1.33,0,1.38,.59,[.89,.13,.045]);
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
