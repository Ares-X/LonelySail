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
import { Tide } from '../world/tide.js';
import { Islands } from '../world/coastlines.js';
import { Chart, bearingText, courseTo, distanceText } from '../navigation/chart.js';


import { shipClock } from '../input/helm.js';

import { S, underway } from '../voyage/state.js';
import { Treasury } from './treasury.js';
import { Ledger } from '../storage/ledger.js';
import { Freight, renderWaveDifficulty } from './freight.js';
import { PortOffice } from './port-office.js';
import { CampShore } from '../camping/shore.js';
import { bearingDeg } from '../core/math.js';
import { CompassTape } from '../ui/compass-tape.js';
import { contractWord } from '../i18n/harbour-contracts.js';
import officeOriginal from '../i18n/port-office.zh.js';
import surveyOriginal from '../i18n/weather-survey.zh.js';

const survey=(key,values)=>t('weather-survey',key,values);
const portName=port=>t('port-office',port.id);

// A voluntary round trip. The record and its port receipt live alongside freight.
const WeatherSurvey = {
  ...weatherSurveyBook,
  station:{tab:'weather-survey',group:'aboard',label:officeOriginal['weather-survey-full'],short:officeOriginal['weather-survey-short'],icon:'compass'},
  chartMarks() { return this.active?.phase==='survey' ? this.sites : []; },
  minDepth:4, maxSpeed:2.5,
  get active() { return Ledger.state?.weatherSurvey?.active; },
  get port() { return HARBOURS.find(port=>port.id===this.portId); },
  accept() {
    const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
    return Ledger.change(draft=>{
      requireHarbour(this.portId);
      const book=draft.weatherSurvey;
      if (book.active || book.receipt) throw Error(survey('duplicate'));
      book.active={id:this.id+'/'+nonce,owner:Freight.owner,phase:'survey',reading:null};
      return survey('accepted');
    });
  },
  changeActive(edit,claim=false) {
    const expected=this.active;
    if (!expected) throw Error(survey('missing'));
    return Ledger.change(draft=>{
      const book=draft.weatherSurvey, job=book.active;
      if (job?.id!==expected.id || job.owner!==expected.owner || job.phase!==expected.phase ||
          !claim && job.owner!==Freight.owner) throw Error(survey('changed'));
      return edit(book,job,draft);
    });
  },
  resume() {
    return this.changeActive((_book,job)=>{
      job.owner=Freight.owner;
      return survey('resumed');
    },true);
  },
  observationBlock(site) {
    if (!site || !this.inZone(site,Weather.absX(),Weather.absZ())) return survey('firstArea');
    if (!underway || Activity.fishing!=='off' || Activity.temple || CampShore.active || Activity.trial==='sailing')
      return survey('firstBoat');
    if (Weather.ovr!==-1 || Weather.preview.amount>.02) return survey('naturalOnly');
    if (Boat.ground || Islands.chartDepth(Weather.absX(),Weather.absZ()) > Tide.level-this.minDepth) return survey('minDepth');
    if (Math.hypot(Boat.u,Boat.v)>this.maxSpeed) return survey('slow');
    return '';
  },
  observe(id) {
    return this.changeActive((_book,job)=>{
      if (job.phase!=='survey') throw Error(survey('hasReading'));
      const site=this.site(id), blocked=this.observationBlock(site);
      if (blocked) throw Error(blocked);
      const wind=Math.hypot(...Boat.tw);
      job.reading={id:job.id+'/reading',site:id,x:Globe.xNear(Weather.absX(),DEPARTURE.x),z:Weather.absZ(),
        hour:Weather.hour,time:S.wt,wind,from:wind<CALM_WIND?null:bearingDeg(Math.atan2(Boat.tw[0],-Boat.tw[1])),
        waves:Waves.Hs,rain:Weather.cur.rain,fog:Weather.cur.fogA};
      job.phase='return';
      return survey('logged',{site:site.name,port:portName(this.port)});
    });
  },
  deliver() {
    return this.changeActive((book,job,draft)=>{
      requireHarbour(this.portId);
      if (job.phase!=='return') throw Error(survey('needReading'));
      const {gross,net}=Treasury.settle(draft,this.pay,surveyOriginal.ledgerEntry.replace('{site}',()=>surveyOriginal[job.reading.site]));
      book.receipt={id:job.id,port:this.portId,reading:job.reading,gross,net};
      book.active=null;
      return survey('paid',{net});
    }).then(message=>{
      globalThis.recordLonelySailProgress?.('contract');
      return message;
    });
  },
  abandon() {
    return this.changeActive(book=>{
      book.active=null;
      return survey('abandoned',{port:portName(this.port)});
    });
  },
  readingText(record) {
    const wind=record.from===null?survey('calm'):survey('wind',{from:CompassTape.direction(record.from),knots:Math.round(record.wind*1.944)});
    return survey('record',{site:this.site(record.site).name,time:shipClock(record.hour),wind,height:record.waves.toFixed(1)})+
      (record.rain>.05?survey('flags-rain'):record.fog>.42?survey('flags-fog'):'');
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
    root.append(renderWaveDifficulty({level:3, tags:['tagSwell','tagVisibility','tagDistance','tagSlow'].map(key=>survey(key))}));
    root.append(words);
    if (receipt) {
      words.textContent=survey('receipt',{port:portName(this.port),net:receipt.net});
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
      words.textContent=survey('offer',{port:portName(this.port),pay:this.pay});
      action('accept',t('weather-survey','accept'),()=>run(()=>this.accept()),port?.id!==this.portId);
      return;
    }
    if (active.owner!==Freight.owner) {
      words.textContent=survey('savedProgress');
      action('resume',t('weather-survey','resume'),()=>run(()=>this.resume()));
      return;
    }
    if (active.phase==='return') {
      words.textContent=survey('returnReading',{reading:this.readingText(active.reading),port:portName(this.port)});
      action('home',contractWord('markPort',{port:portName(this.port)}),()=>UI.locateOnChart(this.port));
      action('deliver',t('weather-survey','deliver'),()=>run(()=>this.deliver()),port?.id!==this.portId);
    } else {
      words.textContent=survey('pickSite');
      for (const site of this.sites) {
        const row=document.createElement('div'), copy=document.createElement('div');
        const name=document.createElement('strong'), detail=document.createElement('small');
        row.className='port-row freight-entry'; copy.className='port-copy';
        const {bearing,range}=courseTo(site), inside=range<=site.radius;
        const blocked=inside && this.observationBlock(site);
        name.textContent=site.name;
        detail.textContent=inside ? blocked || survey('canRead') : survey('approach',{bearing:bearingText(bearing),range:distanceText(range),note:site.description});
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
