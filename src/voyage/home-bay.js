import { UI } from './aboard.js';
import { Activity } from './activity.js';
import { homeBayOrnaments } from '../storage/account-records.js';
import { Boat } from '../vessels/boat-state.js';
import { Globe, homeBayBerth, homeBayShore } from '../world/geography.js';
import { byId, setReadout } from '../ui/dom.js';
import { inView, M4, smooth } from '../core/math.js';
import { vesselMaterial } from '../vessels/materials.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { addShoreOilBurner, addShorePennant, harbourContact, homeBayPier } from '../world/landmarks.js';
import { seaDensity, waterplanes } from '../vessels/hull-dynamics.js';
import { Snd } from '../audio/soundscape.js';
import { worldPropCollectors } from '../render/harbour-scene.js';

import { PassagePilot } from '../navigation/pilotage.js';
import { resetInput } from '../input/helm.js';

import { S, underway } from './state.js';
import { unlitSecondLamp, unlitWorldProp } from '../render/harbour-pass.js';
import { Ledger } from '../storage/ledger.js';
import { Freight } from '../harbour/freight.js';
import { Anchorage } from './anchorage.js';

// The existing mooring point has a real opening without changing the buoy height or water pose.
function addHomeBayMooringEye(buoy) {
  const muted=[.104,.086,.071], iron=[.073,.078,.067], lip=[.118,.122,.103];
  buoy.box(-.098,.345,-.057,.098,.373,.057,muted,2);
  for(const x of [-.071,.071]) {
    buoy.box(x-.011,.372,-.031,x+.011,.382,-.008,lip,2);
    buoy.box(x-.011,.372,.008,x+.011,.382,.031,lip,2);
  }
  buoy.box(-.047,.365,-.038,.047,.388,.038,iron,2);
  const points=[], colours=[], tau=2*Math.PI;
  for(let i=0;i<=32;i++) {
    const a=tau*(i%32)/32,c=Math.cos(a),s=Math.sin(a);
    const d=Math.hypot(c/.092,s/.090),nx=c/.092/d,ny=s/.090/d;
    const row=[], tone=[];
    for(let j=0;j<=8;j++) {
      const v=tau*(j%8)/8,cv=Math.cos(v);
      const dent=1-.032*Math.abs(Math.sin(3*a+.42))*(1-.4*cv);
      const gauge=.020*(s>.98&&cv>.94?1:dent);
      row.push([.092*c+nx*cv*gauge,.46+.090*s+ny*cv*gauge,Math.sin(v)*gauge*.64]);
      tone.push(iron.map((u,h)=>u*(.82+.19*Math.cos(3*a+.32)+.08*Math.sin(v+a))+
        .010*(.5+.5*Math.cos(4*a-v))*muted[h]));
    }
    points.push(row);colours.push(tone);
  }
  buoy.grid(points,colours,2,false);
}

const HomeBay={
  tiedShip:null, writing:false, bellWatch:-1,
  get state() { return Ledger.state?.homeBay; },
  get range() { return Math.hypot(Globe.dx(homeBayBerth.x-Weather.absX()),homeBayBerth.z-Weather.absZ()); },
  get held() { return this.tiedShip===Boat.ship && this.range<21; },
  get anchored() { return !!Anchorage.point && this.range<21; },
  canTie() {
    if (this.range>=18 || !underway || this.anchored || Boat.ground>0 ||
        Activity.fishing!=='off' || Activity.temple || Activity.trial==='sailing' ||
        Weather.cur.storm>.63 || Waves.Hs>2.3 || Boat.area>.10 || Math.hypot(Boat.u,Boat.v)>.72) return false;
    // Keep even loaded and twin-hulled boats off the shallows and fender.
    const sections=waterplanes.get(Boat.ship);
    const draft=1.3*Boat.ship.depth+Boat.ship.loadDraft+Freight.cargoKg/(seaDensity*sections.hydro.waterplaneM2);
    const x=Weather.absX(), z=Weather.absZ(), length=Boat.ship.length*.56;
    const headingX=Math.sin(Boat.heading), headingZ=Math.cos(Boat.heading);
    for (const fore of [-length,0,length]) for (const side of [-Boat.ship.beam*.55,0,Boat.ship.beam*.55]) {
      if (Islands.chartDepth(x+fore*headingX+side*headingZ,z+fore*headingZ-side*headingX)>-draft-.5) return false;
    }
    return !harbourContact(x,z,headingX,headingZ,length,Boat.ship.beam*.55);
  },
  init() {
    worldPropCollectors.add((pass,objects,lights)=>this.collect(pass,objects,lights));
    this.panel=byId('home-bay-panel');
    this.panel.querySelector('.panel-close').onclick=()=>this.panel.close();
    byId('home-bay-open').onclick=()=>{
      if (this.range>80) {UI.locateOnChart(homeBayBerth);return;}
      this.refresh();
      UI.togglePanel('home-bay-panel');
    };
    byId('home-bay-mark').onclick=()=>UI.locateOnChart(homeBayBerth);
    byId('home-bay-tie').onclick=()=>this.toggleTie();
    byId('home-bay-claim').onclick=()=>this.edit(state=>{state.owned=true;},'已记下这处归航泊位。');
    byId('home-bay-light').onclick=()=>this.edit(state=>{
      if (state.owned) state.lit=!state.lit;
    },'灯火设置已保存。');
    byId('home-bay-ornament').onchange=event=>{
      const ornament=event.target.value;
      if (homeBayOrnaments.includes(ornament)) this.edit(state=>{if (state.owned) state.ornament=ornament;},'纪念品已摆好。');
    };
    addEventListener('ledgerchange',()=>{if(this.panel.open)this.refresh();});
  },
  release() { this.tiedShip=null; },
  toggleTie() {
    if (this.held) {this.release();this.refresh();return;}
    if (!this.canTie()) return;
    PassagePilot.stop();
    PassagePilot.departureHeading=null;
    resetInput(); this.tiedShip=Boat.ship;
    this.refresh();
  },
  refresh() {
    const held=this.held || this.anchored, state=this.state;
    setReadout(byId('home-bay-note'), held ? '船已停稳，风浪仍从船底经过。' : this.range<18 ?
      '收帆并等船慢下来，即可系在外侧浮标。' : '从西北侧驶向泊位浮标。浅滩上的木栈桥不能穿过。');
    const tie=byId('home-bay-tie');
    tie.disabled=!this.held && !this.canTie();
    setReadout(tie,this.held?'解开缆绳':'系在泊位浮标');
    const claim=byId('home-bay-claim'); claim.hidden=!!state?.owned;
    claim.disabled=!Ledger.loaded || !held || this.writing;
    byId('home-bay-fittings').hidden=!state?.owned;
    const lamp=byId('home-bay-light');lamp.disabled=!held || this.writing;
    setReadout(lamp,state?.lit?'熄灯':'点亮灯塔');
    lamp.setAttribute('aria-pressed',String(!!state?.lit));
    const decoration=byId('home-bay-ornament');decoration.disabled=!held || this.writing;
    decoration.value=state?.ornament || 'none';
  },
  async edit(change,message) {
    if (this.writing || !Ledger.loaded || !(this.held || this.anchored)) return;
    this.writing=true;this.refresh();
    const status=byId('home-bay-status');
    try {
      await Ledger.change(account=>change(account.homeBay));
      setReadout(status,message);
    } catch (error) {setReadout(status,'归航记录未写入 · '+error.message);}
    finally {this.writing=false;this.refresh();}
  },
  updateSound() {
    if (!(this.state?.lit && Sky.night>.42 && Snd.ready && Snd.ctx.state==='running' && this.range<200)) return;
    const watch=Math.floor(S.t/18);
    if (watch===this.bellWatch) return;
    this.bellWatch=watch;
    const volume=.032*(1-this.range/200), start=Snd.ctx.currentTime+.02;
    Snd.tone(start,.36,461,456,volume,Snd.amb,'sine',.015);
    Snd.tone(start+.57,.39,473,466,volume*.62,Snd.amb,'sine',.013);
  },
  build() {
    const wood=[.31,.235,.151], weathered=[.27,.243,.192], iron=[.077,.085,.078];
    const pier=new MeshBuilder(), buoy=new MeshBuilder(), house=new MeshBuilder(), tower=new MeshBuilder();
    const towerLow=new MeshBuilder(), objects=homeBayOrnaments.slice(1).map(()=>new MeshBuilder());
    const pileX=homeBayBerth.x+homeBayPier.x,pileZ=homeBayBerth.z+homeBayPier.z;
    for (let x=-25;x<25;x+=.37)
      pier.box(x,.78,-1.55,Math.min(x+.35,25),.91,1.55,wood,vesselMaterial.planking);
    for (let x=-22;x<=24;x+=4.6) for (const z of [-1.29,1.29]) {
      const bed=Islands.chartDepth(pileX+x,pileZ+z);
      pier.cyl([x,Math.min(.76,bed-.24),z],[x,1.15,z],.16,.14,7,weathered,15);
    }
    buoy.cyl([0,-.28,0],[0,.36,0],.46,.36,10,wood,vesselMaterial.planking,true);
    for (const [y,r] of [[-.13,.441],[.20,.393]])
      buoy.cyl([0,y,0],[0,y+.052,0],r,r,10,iron,vesselMaterial.forgedIron);
    addHomeBayMooringEye(buoy);
    house.box(-4,-1,-2.9,4,3.1,2.9,weathered,15);
    const roof=[.205,.097,.074], door=[.063,.082,.073];
    house.quad([-4.3,3,-3.25],[-4.3,4.6,0],[4.3,4.6,0],[4.3,3,-3.25],roof,7);
    house.quad([4.3,3,3.25],[4.3,4.6,0],[-4.3,4.6,0],[-4.3,3,3.25],roof,7);
    house.tri([-4.03,3,2.9],[-4.03,4.6,0],[-4.03,3,-2.9],weathered,15);
    house.tri([4.03,3,-2.9],[4.03,4.6,0],[4.03,3,2.9],weathered,15);
    house.box(-4.06,.02,-.55,-3.96,2.08,.55,door,15);
    for (const z of [-1.8,1.8]) {
      house.box(-4.09,1.12,z-.36,-4.02,1.93,z+.36,[.13,.093,.059],vesselMaterial.planking);
      for (const dz of [-.33,-.021,.30])
        house.box(-4.12,1.15,z+dz,-4.08,1.90,z+dz+.035,wood,15);
    }
    house.box(-6.1,-.12,-2.72,-4,.13,2.72,wood,15);
    house.box(-5.8,.13,1.26,-5.12,1.02,2.32,weathered,15);
    const ivory=[.62,.55,.40], black=[.096,.113,.111], towerWickY=9.02;
    for (const [mesh,segments] of [[tower,14],[towerLow,7]]) {
      mesh.cyl([0,-.65,0],[0,8.4,0],1.34,.93,segments,ivory,7,true);
      mesh.cyl([0,8.16,0],[0,8.43,0],1.4,1.4,segments,black,2,true);
      addShoreOilBurner(mesh,0,towerWickY,0,.30);
      for(const direction of [0,Math.PI/2,Math.PI,Math.PI*1.5]) {
        const x=Math.cos(direction)*.69,z=Math.sin(direction)*.69;
        mesh.cyl([x,8.40,z],[x,9.53,z],.04,.037,5,black,vesselMaterial.forgedIron);
      }
      mesh.cyl([0,9.45,0],[0,10.65,0],1.04,.09,segments,black,2,true);
    }
    objects[0].cyl([0,0,0],[0,2.4,0],.05,.04,7,wood,15);
    addShorePennant(objects[0],0,2.3,0,-1.06,.54,[.17,.34,.36]);
    objects[1].cyl([0,0,0],[0,.46,0],.36,.32,8,[.31,.34,.29],7,true);
    for (let i=-2;i<=2;i++) objects[1].cyl([0,.42,0],[.13*i,.86-.029*i*i,.09*i],.078,.027,6,[.88,.71,.53],7,true);
    this.towerHeight=Islands.chartDepth(homeBayShore.x+72,homeBayShore.z-74);
    this.houseHeight=Islands.chartDepth(homeBayShore.x+69,homeBayShore.z-57);
    return {pier:pier.build(),buoy:buoy.build(),house:house.build(),tower:tower.build(),towerLow:towerLow.build(),
      objects:objects.map(mesh=>mesh.build())};
  },
  collect({vp,eye,mirrored},objects,lights) {
    const x=Globe.dx(homeBayShore.x-Waves.originX), z=homeBayShore.z-Waves.originZ;
    const range=Math.hypot(x-eye[0],z-eye[2]);
    if (range>1650 || !inView(vp,x+36,z-35,84,23)) return;
    const models=this.models ||= this.build();
    const pierX=x-24+homeBayPier.x, pierZ=z-6+homeBayPier.z;
    let light=unlitWorldProp;
    const add=(key,mesh,px,py,pz)=>{
      objects.push({key:'home-bay:'+key,name:'归帆湾 '+key,mesh,model:M4.trs([px,py,pz],0,0,0),
        light,wet:Weather.cur.rain*.35});
    };
    if (range<430) {
      add('pier',models.pier,pierX,0,pierZ);
      add('buoy',models.buoy,x-24,Waves.height(x-24,z-6),z-6);
    }
    if (!this.state?.owned) return;
    const towerX=x+72, towerZ=z-74, towerY=this.towerHeight;
    const lamp=[towerX,towerY+9.02,towerZ], colour=[1,.69,.34], phase=S.t%10;
    const flash=smooth(0,.10,phase)*(1-smooth(.26,.50,phase))+
      smooth(.64,.74,phase)*(1-smooth(.89,1.14,phase));
    const power=this.state.lit ? smooth(.03,.87,Sky.night)*(.24+1.65*flash) : 0;
    light={colour,lamp,intensity:power,secondLamp:unlitSecondLamp};
    add('tower',range<340 && !mirrored ? models.tower : models.towerLow,towerX,towerY,towerZ);
    if (!mirrored && power>.05) lights.push({harbour:true,p:lamp,colour,intensity:power});
    if (range>610) return;
    add('house',models.house,x+69,this.houseHeight,z-57);
    const decoration=homeBayOrnaments.indexOf(this.state.ornament)-1;
    if (decoration>=0 && range<220 && !mirrored) add('ornament',models.objects[decoration],x+63,
      this.houseHeight+.13,z-56);
  },
};

export { HomeBay };
