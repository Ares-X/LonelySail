import { randomId } from '../core/voyage-random.js';
import { Boat } from '../vessels/boat-state.js';
import { DEPARTURE, Globe, SeaRegions } from '../world/geography.js';
import { runtimeHalted } from '../startup/runtime-status.js';
import { clamp } from '../core/math.js';
import { Shipyard } from '../vessels/shipyard.js';
import { Weather } from '../world/weather.js';
import { underway } from '../voyage/routes.js';
import { distanceText } from '../navigation/chart.js';
import { shipClock } from '../input/helm.js';
import { skyReading } from '../ui/hud.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { S } from '../voyage/state.js';
import { Ledger } from '../storage/ledger.js';
import { PortOffice } from '../harbour/port-office.js';
import { scenePresented } from '../startup/frame-loop.js';
import { resumeVoyage } from '../startup/voyage.js';

/* One local history entry per continuous sail. IndexedDB writes are batched. */
const VoyageLog = {
  voyageLimit:24, eventLimit:36, noteLimit:320,
  id:null, pending:[], nextSample:0, lastWrite:-Infinity, savedDistance:0,
  port:null, portCandidate:null, portSince:0, weather:null, weatherCandidate:null, weatherSince:0, leg:0,
  fresh() { return {voyages:[]}; },
  validId(id) { return typeof id==='string' && /^(?:\d{1,10}-){2}\d{1,10}$/.test(id); },
  validate(book) {
    const text=(value,limit)=>typeof value==='string' && value.length<=limit;
    const stamp=value=>Number.isSafeInteger(value) && value>0 && value<=8640000000000000;
    const ids=new Set();
    if (book.voyages.length>this.voyageLimit) throw Error('航程日志数量超出上限。');
    for (const v of book.voyages) {
      if (!this.validId(v?.id) || ids.has(v.id) || !stamp(v.started) || !text(v.note,this.noteLimit) ||
          !text(v.ship,48) || !Number.isSafeInteger(v.distance) || v.distance<0 ||
          !Array.isArray(v.events) || v.events.length>this.eventLimit) throw Error('航程日志格式无效。');
      ids.add(v.id);
      const keys=new Set();
      for (const e of v.events) {
        if (!text(e?.id,112) || keys.has(e.id) || !text(e.label,80) || !text(e.water,48) ||
            !text(e.clock,5) || !Number.isSafeInteger(e.x) || !Number.isSafeInteger(e.z) ||
            Math.abs(e.x-DEPARTURE.x)>Globe.width/2+1 || Math.abs(e.z-DEPARTURE.z)>Globe.pole+128)
          throw Error('航程日志事件格式无效。');
        keys.add(e.id);
      }
    }
  },
  position() {
    const x=Weather.absX(), z=Weather.absZ();
    return {x:Math.round(Globe.xNear(x,DEPARTURE.x)),z:Math.round(clamp(z,DEPARTURE.z-Globe.pole,DEPARTURE.z+Globe.pole)),
      water:SeaRegions.at(x,z)?.name || '公海',clock:shipClock()};
  },
  coordinates(x,z) {
    const lat=Globe.latitude(z)*90, lon=-Globe.dx(x-DEPARTURE.x)*360/Globe.width;
    return Math.abs(lat).toFixed(2)+'°'+(lat<0?'S':'N')+' '+Math.abs(lon).toFixed(2)+'°'+(lon<0?'W':'E');
  },
  begin() {
    if (this.id) return;
    const resumed=this.mayResume!==false && (resumeVoyage?.logbook || VoyageSurvival.resumedLog);
    this.mayResume=false;
    const restored=resumed && this.validId(resumed.id) && Number.isSafeInteger(resumed.started) &&
      resumed.started>0 && resumed.started<=8640000000000000;
    this.id=restored ? resumed.id : randomId();
    this.started=restored ? resumed.started : Date.now();
    this.port=this.portCandidate=PortOffice.atPort();
    this.weather=skyReading(Weather.cur)[1];
    this.leg=Math.floor(S.dist/600);
    if (restored) this.savedDistance=Math.floor(S.dist);
    else this.add('departure','启航 · '+this.weather);
  },
  finish() {
    // The final entry is already part of the committed wreck receipt.
    this.mayResume=false; this.id=null; this.pending=[]; this.savedDistance=0; this.nextSample=0; this.lastWrite=-Infinity;
  },
  add(id,label,position=this.position()) {
    this.pending.push({id,label,x:position.x,z:position.z,water:position.water,clock:position.clock});
    if (this.pending.length>this.eventLimit) this.pending.splice(1,1);
  },
  update() {
    if (!underway || !scenePresented || !VoyageSurvival.loaded || VoyageSurvival.phase==='wrecked' || document.hidden || S.simT<this.nextSample || Ledger.restarting || runtimeHalted) return;
    this.begin();
    this.nextSample=S.simT+2;
    const port=PortOffice.atPort();
    if (port!==this.portCandidate) {
      this.portCandidate=port;
      this.portSince=S.simT;
    } else if (port!==this.port && S.simT-this.portSince>=5) {
      this.port=port;
      if (port) this.add('port:'+port.id+':'+Date.now(),'驶入'+port.name+'水域');
    }
    const leg=Math.floor(S.dist/600);
    if (leg>this.leg) {
      this.leg=leg;
      this.add('leg:'+leg,'航过 '+distanceText(S.dist,2));
    }
    const weather=skyReading(Weather.cur)[1];
    if (weather!==this.weatherCandidate) {
      this.weatherCandidate=weather;
      this.weatherSince=S.simT;
    } else if (weather!==this.weather && S.simT-this.weatherSince>=12) {
      this.weather=weather;
      this.add('weather:'+Date.now(),'海况转为'+weather);
    }
    this.flush();
  },
  snapshot(events=[]) {
    return {id:this.id,started:this.started,ship:Shipyard.displayName(Boat.ship),distance:Math.floor(S.dist),events};
  },
  merge(book,data) {
    let entry=book.voyages.find(v=>v.id===data.id);
    if (!entry) {
      entry={id:data.id,started:data.started,ship:data.ship,distance:0,note:'',events:[]};
      book.voyages.unshift(entry);
      book.voyages.sort((a,b)=>b.started-a.started);
      book.voyages.length=Math.min(book.voyages.length,this.voyageLimit);
    }
    entry.distance=Math.max(entry.distance,data.distance);
    for (const event of data.events) {
      if (entry.events.some(e=>e.id===event.id)) continue;
      entry.events.push(event);
      if (entry.events.length>this.eventLimit) entry.events.splice(1,1);
    }
  },
  flush(force=false) {
    if (this.writing) return force ? this.writing.then(()=>this.flush(true)) : this.writing;
    if (!this.id || Ledger.restarting || (!this.pending.length && S.dist-this.savedDistance<25) ||
        (!force && performance.now()-this.lastWrite<30000)) return;
    const batch=this.pending.splice(0);
    const record=this.snapshot(batch);
    this.lastWrite=performance.now();
    this.writing=Ledger.change(draft=>this.merge(draft.logbook,record)).then(()=>{
      if (this.id===record.id) this.savedDistance=Math.max(this.savedDistance,record.distance);
    }).catch(error=>{
      this.pending=batch.concat(this.pending).slice(-this.eventLimit);
      console.warn('航海日志',error);
      return false;
    }).finally(()=>{this.writing=null;});
    return this.writing;
  },
  photoEvent(photo) {
    this.begin();
    return this.snapshot([...this.pending,{id:'photo:'+photo.id,label:'记下'+photo.title,
      x:photo.x,z:photo.z,water:photo.water,clock:photo.clock}]);
  },
  fishEvent(key,label) {
    this.begin();
    const p=this.position();
    return this.snapshot([{...p,id:'fish:'+key,label}]);
  }
};

export { VoyageLog };
