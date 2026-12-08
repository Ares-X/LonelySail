import { Boat } from '../vessels/boat-state.js';
import { DEPARTURE, Globe, HARBOURS, SeaRegions } from '../world/geography.js';
import { confirmAction, officeIcon } from '../ui/dom.js';
import { Waves } from '../world/waves.js';
import { CALM_WIND, Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { underway } from '../voyage/routes.js';
import { Chart, bearingDeg, bearingText, chartLeg, compassPoint, courseTo, distanceText } from '../navigation/chart.js';
import { TempleView } from '../voyage/temple-view.js';
import { SailTrial } from '../navigation/pilotage.js';
import { shipClock } from '../input/helm.js';
import { UI } from '../ui/hud.js';
import { Fishing } from '../fishing/angling.js';
import { S } from '../voyage/state.js';
import { Treasury } from './treasury.js';
import { Ledger } from '../storage/ledger.js';
import { Freight, renderWaveDifficulty } from './freight.js';
import { PortOffice } from './port-office.js';
import { CampShore } from '../camping/shore.js';

// A voluntary round trip. The record and its port receipt live alongside freight.
const WeatherSurvey = {
  section:'weatherSurvey',
  station:{tab:'weather-survey',group:'aboard',label:'外海测候',short:'测候',icon:'compass'},
  chartMarks() { return this.active?.phase==='survey' ? this.sites : []; },
  id:'squall-observation-v1', portId:'cape', pay:260, minDepth:4, maxSpeed:2.5,
  sites:[
    {id:'channel-station', name:'风口测候区', dx:2700, dz:-850,
      description:'驶入海峡风口。雨墙和涌浪变化快，靠近前先看短期预报。'},
    {id:'south-station', name:'海峡南缘测候区', dx:3100, dz:-4400,
      description:'沿海峡南缘绕过风口，也能交回有效记录。'}
  ].map(({dx,dz,...site})=>({...site,x:SeaRegions.places[5].x+dx,z:SeaRegions.places[5].z+dz,
    kind:'sounding', journalMark:true, R:240, radius:240})),
  fresh() { return {version:1,active:null,receipt:null}; },
  get active() { return Ledger.state?.weatherSurvey?.active; },
  get port() { return HARBOURS.find(port=>port.id===this.portId); },
  site(id) {return this.sites.find(site=>site.id===id);},
  inZone(site,x,z) {return chartLeg(x,z,site.x,site.z).range<=site.radius;},
  validate(book) {
    const {active,receipt}=book;
    const numberIn=(value,min,max)=>Number.isFinite(value) && value>=min && value<=max;
    const idOK=id=>typeof id==='string' && /^squall-observation-v1\/[\da-f]{32}$/.test(id);
    const readingOK=(record,id)=>{
      const site=this.site(record?.site);
      return site && record.id===id+'/reading' && Number.isFinite(record.x) && Number.isFinite(record.z) &&
        this.inZone(site,record.x,record.z) && numberIn(record.hour,0,24) && numberIn(record.time,0,Infinity) &&
        numberIn(record.wind,0,Infinity) && (record.from===null || numberIn(record.from,0,360)) &&
        numberIn(record.waves,0,Infinity) && numberIn(record.rain,0,1) && numberIn(record.fog,0,1);
    };
    if (book.version!==1 || active && receipt ||
        active!==null && (!idOK(active?.id) || typeof active.owner!=='string' || !active.owner ||
          (active.phase==='survey' ? active.reading!==null : active.phase!=='return' || !readingOK(active.reading,active.id))) ||
        receipt!==null && (!idOK(receipt?.id) || receipt.port!==this.portId || receipt.gross!==this.pay ||
          !Number.isSafeInteger(receipt.net) || !numberIn(receipt.net,0,receipt.gross) || !readingOK(receipt.reading,receipt.id)))
      throw Error('外海测候簿记录无效。');
  },
  accept() {
    const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
    return Ledger.change(draft=>{
      PortOffice.requirePort(this.portId);
      const book=draft.weatherSurvey;
      if (book.active || book.receipt) throw Error('这份委托已有记录。');
      book.active={id:this.id+'/'+nonce,owner:Freight.owner,phase:'survey',reading:null};
      return '测候簿已领取，任选一处测候区启航。';
    });
  },
  changeActive(edit,claim=false) {
    const expected=this.active;
    if (!expected) throw Error('没有待办的测候委托。');
    return Ledger.change(draft=>{
      const book=draft.weatherSurvey, job=book.active;
      if (job?.id!==expected.id || job.owner!==expected.owner || job.phase!==expected.phase ||
          !claim && job.owner!==Freight.owner) throw Error('测候簿状态已更新，请重新查看。');
      return edit(book,job,draft);
    });
  },
  resume() {
    return this.changeActive((_book,job)=>{
      job.owner=Freight.owner;
      return '已接续上次的测候委托。';
    },true);
  },
  observationBlock(site) {
    if (!site || !this.inZone(site,Weather.absX(),Weather.absZ())) return '先驶入选定的测候区。';
    if (!underway || Fishing.phase!=='off' || TempleView.active || CampShore.active || SailTrial.phase==='sailing')
      return '回到船上，结束其他操作后再记录。';
    if (Weather.ovr!==-1 || Weather.preview.amount>.02) return '等自然天气恢复后再记录。';
    if (Boat.ground || Islands.chartDepth(Weather.absX(),Weather.absZ()) > -this.minDepth) return '驶到水深至少 4 米的位置。';
    if (Math.hypot(Boat.u,Boat.v)>this.maxSpeed) return '先降帆减速到约 5 节以下，再记录。';
    return '';
  },
  observe(id) {
    return this.changeActive((_book,job)=>{
      if (job.phase!=='survey') throw Error('已经记下实况，返港交接即可。');
      const site=this.site(id), blocked=this.observationBlock(site);
      if (blocked) throw Error(blocked);
      const wind=Math.hypot(...Boat.tw);
      job.reading={id:job.id+'/reading',site:id,x:Globe.xNear(Weather.absX(),DEPARTURE.x),z:Weather.absZ(),
        hour:Weather.hour,time:S.wt,wind,from:wind<CALM_WIND?null:bearingDeg(Math.atan2(Boat.tw[0],-Boat.tw[1])),
        waves:Waves.Hs,rain:Weather.cur.rain,fog:Weather.cur.fogA};
      job.phase='return';
      return '已记录'+site.name+'实况，将测候簿带回'+this.port.name+'。';
    });
  },
  deliver() {
    return this.changeActive((book,job,draft)=>{
      PortOffice.requirePort(this.portId);
      if (job.phase!=='return') throw Error('先在测候区记下一份实况。');
      const {gross,net}=Treasury.settle(draft,this.pay,'外海测候 · '+this.site(job.reading.site).name);
      book.receipt={id:job.id,port:this.portId,reading:job.reading,gross,net};
      book.active=null;
      return '测候簿已交接 · 实收 '+net+' 银币。';
    });
  },
  abandon() {
    return this.changeActive(book=>{
      book.active=null;
      return '已放弃测候委托，可回'+this.port.name+'另领一份。';
    });
  },
  readingText(record) {
    const wind=record.from===null?'风微':compassPoint(record.from)+'来风 '+Math.round(record.wind*1.944)+' 节';
    return this.site(record.site).name+' · '+shipClock(record.hour)+' · '+wind+' · 浪高 '+record.waves.toFixed(1)+' 米'+
      (record.rain>.05?' · 有雨':record.fog>.42?' · 有雾':'');
  },
  office(root,port) {
    const {active,receipt}=Ledger.state.weatherSurvey;
    const heading=document.createElement('h3'), words=document.createElement('p');
    heading.className='freight-section-title'; heading.append(officeIcon('compass'),'外海测候');
    root.append(heading);
    if (typeof renderWaveDifficulty==='function') {
      root.append(renderWaveDifficulty({level:3, tags:['涌浪 强涌','能见 雨雾','续航 跨海','货约 减速观测']}));
    }
    root.append(words);
    if (receipt) {
      words.textContent='已在'+this.port.name+'交回测候簿，实收 '+receipt.net+' 银币。';
      const reading=document.createElement('p'); reading.textContent=this.readingText(receipt.reading); root.append(reading);
      return;
    }
    const controls=document.createElement('div'); controls.className='survey-office-actions'; root.append(controls);
    const action=(key,label,click,disabled=false,parent=controls)=>{
      const button=document.createElement('button');
      button.type='button';button.dataset.officeKey='weather-survey-'+key;button.textContent=label;
      button.disabled=disabled;button.onclick=click;parent.append(button);
    };
    const run=action=>PortOffice.run(action);
    if (!active) {
      words.textContent='任选风暴海峡风口或南缘，进区减速记下实况，再回'+this.port.name+'交接。报酬 '+this.pay+
        ' 银币。风口风浪较急，可绕到南缘或等天气好转。接取后可在此放弃。';
      action('accept','领取测候簿',()=>run(()=>this.accept()),port?.id!==this.portId);
      return;
    }
    if (active.owner!==Freight.owner) {
      words.textContent='测候簿保留了上次的进度。可在本页接续，继续用当前船位航行。';
      action('resume','接续测候委托',()=>run(()=>this.resume()));
      return;
    }
    if (active.phase==='return') {
      words.textContent=this.readingText(active.reading)+'。带测候簿回'+this.port.name+'交接。';
      action('home','标出'+this.port.name,()=>UI.locateOnChart(this.port));
      action('deliver','交回测候簿',()=>run(()=>this.deliver()),port?.id!==this.portId);
    } else {
      words.textContent='任选一处。确认天气，驶入测候区后降帆减速，再打开港务记录实况。';
      for (const site of this.sites) {
        const row=document.createElement('div'), copy=document.createElement('div');
        const name=document.createElement('strong'), detail=document.createElement('small');
        row.className='port-row freight-entry'; copy.className='port-copy';
        const {bearing,range}=courseTo(site), inside=range<=site.radius;
        const blocked=inside && this.observationBlock(site);
        name.textContent=site.name;
        detail.textContent=inside ? blocked || '可记录实况' : bearingText(bearing)+' · '+distanceText(range)+'。'+site.description;
        copy.append(name,detail);row.append(copy); root.insertBefore(row,controls);
        if (inside) action('observe-'+site.id,'记录实况',()=>run(()=>this.observe(site.id)),!!blocked,row);
        else action('mark-'+site.id,'在海图标出',()=>{
          UI.locateOnChart(site);
          if (courseTo(site).range>3200) Chart.setScale(true);
        },false,row);
      }
    }
    action('abandon','放弃委托',async()=>{
      if (await confirmAction('放弃测候委托','测候簿中的记录会一并清除。','放弃委托')) run(()=>this.abandon());
    });
  }
};

export { WeatherSurvey };
