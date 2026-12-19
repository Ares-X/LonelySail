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

/* ---------- From the broken light to the sunken kiln ---------- */
const archaeologyMark=(id,name,anchor,dx,dz,radius,description)=>({
  id:'archaeology-'+id, name, x:anchor.x+dx, z:anchor.z+dz,
  kind:'sounding', R:8, radius, description, journalMark:true
});
const capeBerth=HARBOURS.find(port=>port.id==='cape');
const southLightSkerry=placePoint('south-light-skerry');
const needles=placePoint('charted-needles');
const Archaeology = {
  // Observe from surveyed water, while the masonry and the wreck sit on rock.
  sites:[
    archaeologyMark('bottle','起航港东口漂瓶',DEPARTURE,-74,17,17,'放慢船，找青瓶上系着的麻绳。'),
    archaeologyMark('light','南角旧灯',southLightSkerry,62,74,29,'绕过暗礁，从北面看旧塔上那块未拆的引航牌。'),
    archaeologyMark('wreck','云镜海南口 · 断桅',needles,56,154,27,'断桅露出水面，船骨搁在礁边。留在三针礁北侧的深水辨认它。'),
  ],
  approaches:{
    2:archaeologyMark('north-offing','三针礁北外水',DEPARTURE,-850,270,36,'先从礁西驶过这片外水，再向东转回断桅。'),
    3:archaeologyMark('cape-offing','灯岬北外水',capeBerth,100,330,36,'从灯岬和月门岩之间的外水过，再往北，神殿标记在灯照的尽头。')
  },
  props:{
    light:{x:southLightSkerry.x-2,z:southLightSkerry.z-5,yaw:.62},
    wreck:{x:needles.x+28,z:needles.z+76,yaw:2.02}
  },
  chapters:[
    {title:'瓶中的值夜簿', action:'捞起青瓶', clue:'起航港东口漂着一只系麻绳的青瓶，船慢一点就够得到。'},
    {title:'南角残灯', action:'辨认旧引航牌', clue:'「南角的灯早不亮了。找最靠西的矮礁，从北面望，还能看见石塔墙上的牌。」灯岬港也留着一册那年的引航簿。'},
    {title:'礁畔的窑船', action:'比对船骨与袖图', clue:'旧牌上三根直线是一排黑石柱，凹口开向云镜海。先从礁西绕到北外水，再向东看那副横着搁在浅岸上的船骨。'},
    {title:'沉没神殿下的回潮窑', action:'测记沉没神殿', clue:'断桅旁的船腹还扣着一枚白瓷印。半圈釉纹对着月门岩，另一半刻进了北边的石梁。从灯岬北外水绕过浅岸，等风浪稍缓时在神殿上方比对水下刻纹，也可开潜望镜看清。'},
  ],
  findings:[
    ['bottle','青瓶里是半张旧灯值夜簿。「替最后一趟窑船看着南角灯。牌上的缺口是北边，不是灯芯。」'],
    ['tower','废灯台的引航牌写着「三针之北、云镜南口」。一段炭线画出避开黑礁的外水，末端画着断桅。'],
    ['archive','灯岬港抄本保留了南角引航牌上的句子。「三针之北、云镜南口。」抄写人还在页边画了一截断桅。'],
    ['wreck','船骨间压着瓷印和半幅海图。「回潮窑」三字仍辨得清，墨线绕过月门岩，落在南面的沉没神殿。'],
    ['surface','风浪间看见石梁上的半圆。和断桅旁的瓷印对上，原来沉没神殿的廊道是回潮窑的旧卸货道。完整的印记留在手记，瓷片仍在原处。'],
    ['below','潜望镜沿断层照见半圆窑印。它与窑船的瓷印接成整圆，所谓神殿的廊道正是回潮窑的旧卸货道。描下印记，瓷片仍在原处。']
  ],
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
  condition(stage) {
    if(!underway || Activity.fishing!=='off' || Activity.naturalist || Activity.trial==='sailing') return null;
    if(stage!==3 && Activity.temple) return null;
    const mark=this.mark(stage);
    if(!mark) return null;
    const range=this.range(stage===0?this.bottle():mark);
    const arrive=stage===3?TempleView.near:range<=mark.radius;
    if(!arrive && (stage!==0 || range>122)) return null;
    if(!arrive) return {hint:'有只系麻绳的青瓶在浪里。靠近些，放慢船。'};
    const action=['bottle','tower','wreck',Activity.temple?'below':'surface'][stage];
    if(stage===0 && Math.hypot(Boat.u,Boat.v)>2.15)
      return {hint:'瓶已靠近船侧。收一点帆，船速降至 4 节再捞。'};
    if(stage===3 && !Activity.temple && !(Sky.sunDir[1]>.02 && Weather.cur.rain<.57 && Waves.Hs<3.25))
      return {hint:'浪面遮住了石梁。等天亮风浪转缓，或用潜望镜观察。'};
    return {action,hint:['麻绳就在近处。','旧灯石座还留着一面引航牌。','断骨间露出一片釉白。','石梁的半圆与瓷印在同一处。'][stage]};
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
          if (S.simT>=this.bottleUntil && range>this.sites[0].radius+5) next=null;
        }
      }
    }
    this.watch.hidden=!next;
    if(!next)return;
    setReadout(this.label,this.chapters[stage].title);
    setReadout(this.prompt,next.hint);
    this.mode=next.action;
    this.action.hidden=!next.action;
    this.action.disabled=!!this.busy;
    if(next.action)setReadout(this.action,next.action==='below'?'临摹水下窑印':this.chapters[stage].action);
    byId('archaeology-notes').hidden=stage===0;
  },
  async find(id) {
    if(this.busy) throw Error('正在写入这页手记。');
    const stage=this.progress();
    const eligible=()=>{
      if(id==='archive') return stage===1 && harbourAt()?.id==='cape';
      return !document.querySelector('dialog[open]') && this.condition(stage)?.action===id;
    };
    if(!id || !this.routes[stage]?.includes(id) || !eligible()) throw Error('线索够不着了。回到标记的水面再看看。');
    this.busy=true;
    this.hud();
    try{
      await Ledger.change(draft=>{
        if(draft.archaeology.finds.length!==stage || !eligible()) throw Error('这页线索已更新，打开手记查看。');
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
      return (stage===3?'发现回潮窑':'已记下'+this.chapters[stage].title)+' · 可在港务手记重读';
    }finally{this.busy=false;this.hud();}
  },
  render(root,port) {
    const stage=this.progress(), mark=this.mark(stage);
    if(!stage && !port)return;
    const section=document.createElement('section');
    section.className='archaeology-book';
    const title=document.createElement('h3');
    title.textContent='寻访回潮窑';
    section.append(title);
    for(const [i,entry] of Ledger.state.archaeology.finds.entries()){
      const page=document.createElement('details'), heading=document.createElement('summary');
      const text=document.createElement('p');
      heading.textContent=this.chapters[i].title+' · '+entry.clock;
      heading.dataset.officeKey='archaeology-page-'+i;
      text.textContent=this.findings.find(([id])=>id===entry.id)[1];
      page.append(heading,text); section.append(page);
    }
    if(mark){
      const clue=document.createElement('p');
      clue.textContent=this.chapters[stage].clue;
      section.append(clue);
      const add=(key,name,click)=>{
        const button=document.createElement('button');
        button.type='button'; button.className='nature-action'; button.dataset.officeKey='archaeology-'+key;
        button.textContent=name; button.onclick=click; section.append(button);
      };
      const approach=this.approaches[stage];
      if(approach) add('offing','先标外水 · '+approach.name,()=>UI.locateOnChart(approach));
      add('mark','在海图标出水面',()=>UI.locateOnChart(mark));
      if(stage===1 && port?.id==='cape') add('lookup','查灯岬引航簿',()=>PortOffice.run(()=>this.find('archive')));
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
        console.warn('断桅船壳暂不可用，使用船骨轮廓',error);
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
