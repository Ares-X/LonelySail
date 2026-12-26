import { worldWords } from '../i18n/world-places.js';
import { harbourAt } from '../harbour/port.js';
import { UI } from '../voyage/aboard.js';
import { Activity } from '../voyage/activity.js';
import { archaeologyRoutes } from '../storage/account-records.js';
import { Boat } from '../vessels/boat-state.js';
import { DEPARTURE, Globe, HARBOURS, templeSite } from '../world/geography.js';
import { byId, setReadout, toast } from '../ui/dom.js';
import { inView, M4 } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { placePoint } from '../world/layout.js';
import { buildArchaeologyProp, loadKilnWreck } from '../world/archaeology-props.js';
import { Snd } from '../audio/soundscape.js';
import { unfoldPaper } from '../audio/voyage-audio.js';
import { worldPropCollectors } from '../render/harbour-scene.js';
import { Cam } from '../voyage/camera.js';
import { Chart } from '../navigation/chart.js';
import { TempleView } from '../voyage/temple-view.js';
import { PassagePilot } from '../navigation/pilotage.js';
import { shipClock } from '../input/helm.js';


import { S, underway } from '../voyage/state.js';
import { unlitSecondLamp } from '../render/harbour-pass.js';
import { Ledger } from '../storage/ledger.js';
import { PortOffice } from '../harbour/port-office.js';
import { t } from '../i18n/language.js';
const notes=(key,values)=>t('journal','harborKiln'+key,values);

/* ---------- From the broken light to the sunken kiln ---------- */
const archaeologyMark=(id,anchor,dx,dz,radius)=>({
  id:'archaeology-'+id, name:worldWords('archaeology-'+id,undefined,'zh'), x:anchor.x+dx, z:anchor.z+dz,
  kind:'sounding', R:8, radius, description:worldWords('note.archaeology-'+id,undefined,'zh'), journalMark:true
});
const capeBerth=HARBOURS.find(port=>port.id==='cape');
const southLightSkerry=placePoint('south-light-skerry');
const needles=placePoint('charted-needles');
const Archaeology = {
  // Observe from surveyed water, while the masonry and the wreck sit on rock.
  sites:[
    archaeologyMark('bottle',DEPARTURE,-74,17,17),
    {...archaeologyMark('light',southLightSkerry,62,74,29),stopAtMark:true},
    {...archaeologyMark('wreck',needles,56,154,27),stopAtMark:true},
  ],
  approaches:{
    2:archaeologyMark('north-offing',DEPARTURE,-850,270,36),
    3:archaeologyMark('cape-offing',capeBerth,100,330,36)
  },
  props:{
    light:{x:southLightSkerry.x-2,z:southLightSkerry.z-5,yaw:.62},
    wreck:{x:needles.x+28,z:needles.z+76,yaw:2.02}
  },
  routes:archaeologyRoutes,
  progress(){return Ledger.state?.archaeology?.finds.length??0;},
  mark(stage=this.progress()){return stage===3?templeSite:this.sites[stage];},
  range(place,x=Weather.absX(),z=Weather.absZ()){return Math.hypot(Globe.dx(place.x-x),place.z-z);},
  bottle(){
    const {x,z}=this.sites[0], wave=S.simT*.16;
    return {x:x+1.85*Math.sin(wave),z:z+1.15*Math.cos(wave*.69)};
  },
  init(){
    worldPropCollectors.add((pass,objects)=>this.collect(pass,objects));
    this.watch=byId('archaeology-watch');
    this.label=byId('archaeology-title');
    this.prompt=byId('archaeology-prompt');
    this.action=byId('archaeology-act');
    this.action.onclick=async()=>{
      try {toast(await this.find(this.mode));}
      catch(error){toast(error.message);}
      this.hud();
    };
    byId('archaeology-notes').onclick=()=>PortOffice.open('journal');
    addEventListener('ledgerchange',()=>this.hud());
  },
  approachingBottle() {
    if (!Ledger.loaded || this.progress() || Boat.u<=0) return false;
    const p=this.bottle(), dx=Globe.dx(p.x-Weather.absX()), dz=p.z-Weather.absZ();
    const [hx,hz]=Boat.fwd(), reach=this.sites[0].radius;
    return Math.abs(dx*hz-dz*hx)<=reach && dx*hx+dz*hz>=-reach && Math.hypot(dx,dz)<=reach+Math.max(16,Boat.u*9);
  },
  condition(stage) {
    if(!underway || Activity.fishing!=='off' || Activity.naturalist || Activity.trial==='sailing') return null;
    if(stage!==3 && Activity.temple) return null;
    const mark=this.mark(stage);
    if(!mark) return null;
    const range=this.range(stage===0?this.bottle():mark);
    const arrive=stage===3?TempleView.near:range<=mark.radius;
    if(!arrive && (stage!==0 || range>122)) return null;
    if(!arrive) return Activity.lesson ? null : {hint:notes('SeeBottle')};
    const action=['bottle','tower','wreck',Activity.temple?'below':'surface'][stage];
    if(stage===0 && Math.hypot(Boat.u,Boat.v)>2.15)
      return {hint:notes('BottleFast')};
    if(stage===3 && !Activity.temple && !(Sky.sunDir[1]>.02 && Weather.cur.rain<.57 && Waves.Hs<3.25))
      return {hint:notes('Waves')};
    return {action,hint:notes('Near'+stage)};
  },
  hud() {
    if(!this.watch) return;
    const stage=this.progress();
    let next=Ledger.loaded?this.condition(stage):null;
    // One distant glimpse per pass. Keep the retrieval prompt while in reach.
    if (!stage && underway) {
      const range=this.range(this.bottle());
      if (range>122) this.bottleUntil=null;
      else if (next) {
        if (range<=this.sites[0].radius) this.bottleUntil=S.simT;
        else {
          this.bottleUntil ??= S.simT+8;
          if (S.simT>=this.bottleUntil && range>this.sites[0].radius+5 && !this.approachingBottle()) next=null;
        }
      }
    }
    this.watch.hidden=!next;
    if(!next)return;
    setReadout(this.label,notes('Title'+stage));
    setReadout(this.prompt,next.hint);
    this.mode=next.action;
    this.action.hidden=!next.action;
    this.action.disabled=!!this.busy;
    if(next.action)setReadout(this.action,next.action==='below'?notes('CopyBelow'):notes('Action'+stage));
    byId('archaeology-notes').hidden=stage===0;
  },
  async find(id) {
    if(this.busy) throw Error(notes('Busy'));
    const stage=this.progress();
    const eligible=()=>{
      if(id==='archive') return stage===1 && harbourAt()?.id==='cape';
      return !document.querySelector('dialog[open]') && this.condition(stage)?.action===id;
    };
    if(!id || !this.routes[stage]?.includes(id) || !eligible()) throw Error(notes('TooFar'));
    this.busy=true;
    this.hud();
    try{
      await Ledger.change(draft=>{
        if(draft.archaeology.finds.length!==stage || !eligible()) throw Error(notes('Updated'));
        draft.archaeology.finds.push({id,clock:shipClock()});
      });
      if(this.sites.includes(Chart.target)) {
        if(PassagePilot.target===Chart.target) PassagePilot.stop();
        Chart.select(null); Chart.updateRoute();
      }
      if (id==='bottle' && Snd.ready && Snd.ctx.state==='running' && Snd.foley.bottleLift) {
        const bottle=this.bottle(), x=Cam.pos[0]+Globe.dx(bottle.x-Waves.originX-Cam.pos[0]);
        const [distance,pan]=Snd.location(x, .2, bottle.z-Waves.originZ);
        const out=Snd.fxPan(pan,.08);
        const cue=Snd.playFoley('bottleLift',Snd.ctx.currentTime,1,.61/(1+(distance/18)**1.35),out);
        cue.onended=()=>out.disconnect();
      } else unfoldPaper(false,'letter');
      return notes(stage===3?'Complete':'Saved',{title:notes('Title'+stage)});
    }finally{this.busy=false;this.hud();}
  },
  render(root,port) {
    const stage=this.progress(), mark=this.mark(stage);
    if(!stage && !port)return;
    const section=document.createElement('section');
    section.className='archaeology-book';
    const title=document.createElement('h3');
    title.textContent=t('journal','harborKiln');
    section.append(title);
    for(const [i,entry] of Ledger.state.archaeology.finds.entries()){
      const page=document.createElement('details'), heading=document.createElement('summary');
      const text=document.createElement('p');
      heading.textContent=notes('Title'+i)+' · '+entry.clock;
      heading.dataset.officeKey='archaeology-page-'+i;
      text.textContent=notes('Found-'+entry.id);
      page.append(heading,text); section.append(page);
    }
    if(mark){
      const clue=document.createElement('p');
      clue.textContent=notes('Clue'+stage);
      section.append(clue);
      const add=(key,name,click)=>{
        const button=document.createElement('button');
        button.type='button'; button.className='nature-action'; button.dataset.officeKey='archaeology-'+key;
        button.textContent=name; button.onclick=click; section.append(button);
      };
      const approach=this.approaches[stage];
      if(approach) add('offing',notes('Offing',{place:notes(stage===2?'NorthOffing':'CapeOffing')}),()=>UI.locateOnChart(approach));
      add('mark',notes('Mark'),()=>UI.locateOnChart(mark));
      if(stage===1 && port?.id==='cape') add('lookup',notes('Lookup'),()=>PortOffice.run(()=>this.find('archive')));
    }
    root.prepend(section);
  },
  collect({vp,eye,lanternPos},objects) {
    if(!Ledger.loaded)return;
    const stage=this.progress();
    const light={colour:[1,.6,.26],lamp:lanternPos,intensity:S.lanternOn,secondLamp:unlitSecondLamp};
    if(stage===0) this.collectObject(objects,light,vp,eye,'bottle',this.bottle(),12,145);
    this.collectObject(objects,light,vp,eye,'light',this.props.light,6,920);
    this.collectObject(objects,light,vp,eye,'wreck',this.props.wreck,14,740);
  },
  collectObject(objects,light,vp,eye,id,place,radius,visibility) {
    const x=Globe.dx(place.x-Waves.originX), z=place.z-Waves.originZ;
    const distanceSquared=(x-eye[0])**2+(z-eye[2])**2;
    if(distanceSquared>visibility**2 || !inView(vp,x,z,radius,8))return;
    this.meshes??=new Map();
    let asset=this.meshes.get(id);
    if(!asset){
      const y=id==='bottle'?0:Islands.chartDepth(place.x,place.z);
      asset={mesh:buildArchaeologyProp(id),y}; this.meshes.set(id,asset);
    }
    if (id==='wreck' && !asset.wreckRequested && distanceSquared<270**2) {
      // The distant mast remains legible before we need the hull's detail.
      asset.wreckRequested=true;
      loadKilnWreck().then(hull=>{asset.wreckHull=hull;}).catch(error=>{
        console.warn('Kiln wreck hull unavailable; showing its ribs instead',error);
      });
    }
    if (asset.wreckHull) {
      asset.wreckMesh=buildArchaeologyProp(id,asset.wreckHull);
      delete asset.wreckHull;
    }
    const floating=id==='bottle', y=floating?Waves.height(x,z)+.11:asset.y;
    const model=M4.trs([x,y,z],floating?.64+.22*Math.sin(S.simT*.27):place.yaw,0,
      floating?.16*Math.sin(S.simT*1.8):0);
    const wet=asset.wreckMesh ? .24+.65*Weather.cur.rain : undefined;
    objects.push({key:'archaeology:'+id,name:place.name || id,mesh:asset.wreckMesh || asset.mesh,model,light,wet});
  }
};

export { Archaeology };
