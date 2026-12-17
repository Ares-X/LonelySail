import { requireHarbour } from './port.js';
import { UI } from '../voyage/aboard.js';
import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { t } from '../i18n/language.js';
import { weatherSurveyBook } from './contract-books.js';
import { DEPARTURE, Globe, HARBOURS } from '../world/geography.js';
import { confirmAction, officeIcon } from '../ui/dom.js';
import { Waves } from '../world/waves.js';
import { CALM_WIND, Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { Chart, bearingText, courseTo, distanceText } from '../navigation/chart.js';


import { shipClock } from '../input/helm.js';

import { S, underway } from '../voyage/state.js';
import { Treasury } from './treasury.js';
import { Ledger } from '../storage/ledger.js';
import { Freight, renderWaveDifficulty } from './freight.js';
import { PortOffice } from './port-office.js';
import { CampShore } from '../camping/shore.js';
import { bearingDeg, compassPoint } from '../core/math.js';

// A voluntary round trip. The record and its port receipt live alongside freight.
const WeatherSurvey = {
  ...weatherSurveyBook,
  station:{tab:'weather-survey',group:'aboard',label:'外海测候',short:'测候',icon:'compass'},
  chartMarks() { return this.active?.phase==='survey' ? this.sites : []; },
  minDepth:4, maxSpeed:2.5,
  get active() { return Ledger.state?.weatherSurvey?.active; },
  get port() { return HARBOURS.find(port=>port.id===this.portId); },
  accept() {
    const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
    return Ledger.change(draft=>{
      requireHarbour(this.portId);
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
    if (!underway || Activity.fishing!=='off' || Activity.temple || CampShore.active || Activity.trial==='sailing')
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
      requireHarbour(this.portId);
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
  // The office marks this desk when the filled survey book can be handed in here.
  dueAt(port) {
    const active=Ledger.state.weatherSurvey.active;
    return active?.phase==='return' && active.owner===Freight.owner && port.id===this.portId;
  },
  office(root,port) {
    const {active,receipt}=Ledger.state.weatherSurvey;
    const heading=document.createElement('h3'), words=document.createElement('p');
    heading.className='freight-section-title'; heading.append(officeIcon('compass'),t('weather-survey','heading'));
    root.append(heading);
    root.append(renderWaveDifficulty({level:3, tags:['涌浪 强涌','能见 雨雾','续航 跨海','货约 减速观测']}));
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
      action('accept',t('weather-survey','accept'),()=>run(()=>this.accept()),port?.id!==this.portId);
      return;
    }
    if (active.owner!==Freight.owner) {
      words.textContent='测候簿保留了上次的进度。可在本页接续，继续用当前船位航行。';
      action('resume',t('weather-survey','resume'),()=>run(()=>this.resume()));
      return;
    }
    if (active.phase==='return') {
      words.textContent=this.readingText(active.reading)+'。带测候簿回'+this.port.name+'交接。';
      action('home','标出'+this.port.name,()=>UI.locateOnChart(this.port));
      action('deliver',t('weather-survey','deliver'),()=>run(()=>this.deliver()),port?.id!==this.portId);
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
        if (inside) action('observe-'+site.id,t('weather-survey','observe'),()=>run(()=>this.observe(site.id)),!!blocked,row);
        else action('mark-'+site.id,t('weather-survey','mark'),()=>{
          UI.locateOnChart(site);
          if (courseTo(site).range>3200) Chart.setScale(true);
        },false,row);
      }
    }
    action('abandon',t('weather-survey','abandon'),async()=>{
      if (await confirmAction(t('weather-survey','abandonTitle'),t('weather-survey','abandonDetail'),t('weather-survey','abandon'))) run(()=>this.abandon());
    });
  }
};

export { WeatherSurvey };
