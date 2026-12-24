import { harbourAt } from '../harbour/port.js';
import { Activity } from '../voyage/activity.js';
import { voyageLogRecord } from '../storage/account-records.js';
import { randomId } from '../core/voyage-random.js';
import { Boat } from '../vessels/boat-state.js';
import { DEPARTURE, Globe, SeaRegions, homeBayBerth } from '../world/geography.js';
import { runtimeHalted } from '../startup/runtime-status.js';
import { bearingDeg, inView, clamp, compassPoint } from '../core/math.js';
import { Shipyard } from '../vessels/shipyard.js';
import { Weather } from '../world/weather.js';
import { Waves } from '../world/waves.js';
import { distanceText } from '../navigation/chart.js';
import { shipClock } from '../input/helm.js';
import { Cam } from '../voyage/camera.js';
import { visibleTotality } from '../world/eclipse.js';
import { Sky, skyReading } from '../world/sky.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { S, resumeVoyage, scenePresented, underway } from '../voyage/state.js';
import { Ledger } from '../storage/ledger.js';
import { Anchorage, Cabin, HomeBay } from '../voyage/aboard.js';
import { storyPlaces } from '../story/places.js';
import { StoryEvents } from '../story/events.js';
import { crossedMidnight, recordDay } from './daily-log.js';
import { sightInView } from './sea-sights.js';
import { nightSea } from '../camping/night-sea.js';
import { recordedShip, savedJournalLabel, savedWaterName } from './text.js';

// Keep the latest reading in an uninterrupted run before thinning isolated
// readings. The first entry and a new landfall or casualty stay at the ends.
const reading=e=>e.id.startsWith('leg:') || e.id.startsWith('weather:');
function fitWatch(events) {
  while (events.length>voyageLogRecord.eventLimit) {
    let i=events.findIndex((e,n)=>n+1<events.length && reading(e) && reading(events[n+1]));
    if (i<0) i=events.findIndex(reading);
    // With an entire book of encounters, retire repeatable records first.
    if (i<0) i=events.findIndex((e,n)=>n>0 && n+1<events.length && /^(fish|photo|port):/.test(e.id));
    events.splice(i<0 ? 1 : i,1);
  }
  return events;
}

/* One local history entry per continuous sail. IndexedDB writes are batched. */
const VoyageLog = {
  ...voyageLogRecord,
  id:null, pending:[], samples:[], nextSample:0, lastWrite:-Infinity, savedDistance:0,
  port:null, portCandidate:null, portSince:0, weather:null, weatherCandidate:null, weatherSince:0, leg:0,
  stormAt:-Infinity, greySince:null, sight:null, sightSince:0,
  position() {
    const x=Weather.absX(), z=Weather.absZ();
    return {x:Math.round(Globe.xNear(x,DEPARTURE.x)),z:Math.round(clamp(z,Globe.zMin,Globe.zMax)),
      water:SeaRegions.at(x,z)?.name || savedWaterName,clock:shipClock()};
  },
  coordinates(x,z) {
    const lat=Globe.latitude(z)*90, lon=-Globe.dx(x-DEPARTURE.x)*360/Globe.width;
    return Math.abs(lat).toFixed(2)+'°'+(lat<0?'S':'N')+' '+Math.abs(lon).toFixed(2)+'°'+(lon<0?'W':'E');
  },
  atSea(key,kind='sea') {
    // merge() keeps only the first observation of each kind on this voyage.
    if (this.id) this.add(kind+':'+key,savedJournalLabel(key));
  },
  circuit(kind) { this.add('world-circuit:'+kind,savedJournalLabel(kind==='poles'?'circuitPoles':'circuitLongitude')); },
  begin() {
    if (this.id) return;
    const resumed=this.mayResume!==false && (resumeVoyage?.logbook || VoyageSurvival.resumedLog);
    this.mayResume=false;
    const restored=resumed && this.validId(resumed.id) && Number.isSafeInteger(resumed.started) &&
      resumed.started>0 && resumed.started<=8640000000000000;
    this.id=restored ? resumed.id : randomId();
    this.eclipse=null;
    this.started=restored ? resumed.started : Date.now();
    this.port=this.portCandidate=harbourAt();
    this.weather=skyReading(Weather.cur)[1];
    this.leg=Math.floor(S.dist/600);
    if (restored) this.savedDistance=Math.floor(S.dist);
    else this.add('departure',savedJournalLabel('oldDeparture',{weather:this.weather}));
  },
  finish() {
    // The final entry is already part of the committed wreck receipt.
    this.mayResume=false; this.id=null; this.pending=[]; this.savedDistance=0; this.nextSample=0; this.lastWrite=-Infinity;
  },
  add(id,label,position=this.position()) {
    this.pending.push({id,label,x:position.x,z:position.z,water:position.water,clock:position.clock});
    fitWatch(this.pending);
  },
  // From a camping beach, what is out at sea in the dark, if it is in view.
  fromShore() {
    const seen=nightSea();
    if (!seen || seen.strength<.5) return null;
    return seen.kind==='lamp' && !inView(Cam.vp,Globe.dx(seen.x-Waves.originX),seen.z-Waves.originZ,0,0,seen.y) ? null : 'night-'+seen.kind;
  },
  // A sight counts once it has held for ten minutes on the ship's clock, with the
  // boat under way and clear of port.
  lookUp(port) {
    const W=Weather.cur, sun=Sky.sunDir[1], now=S.wt;
    if (W.wind>=17) this.stormAt=now;
    if (now-(this.lastSample?.time ?? now)>30) this.greySince=null;
    if (sun>.02 && W.cloud>.77) this.greySince??=now;
    else if (sun>.02) this.greySince=null;
    const sight=port || HomeBay.held ? null : Anchorage.point ? this.fromShore() : sightInView({W,sun,moon:Sky.moonDir[1],hour:Weather.hour,
      sinceStorm:now-this.stormAt,greyFor:this.greySince===null ? 0 : now-this.greySince});
    if (sight!==this.sight) { this.sight=sight; this.sightSince=now; }
    return sight && now-this.sightSince>=10 ? sight : undefined;
  },
  sample(port,event) {
    const place=port?.name || (HomeBay.range<21 ? homeBayBerth.name : this.position().water);
    const mark={time:S.wt,hour:Weather.hour,voyage:this.id,meter:S.dist,place,weather:this.weather,
      course:compassPoint(bearingDeg(-Boat.heading)),held:!!Anchorage.point || HomeBay.held,port:!!port,
      known:Object.keys(Ledger.state.story.facts),event,sight:this.lookUp(port)};
    this.lastSample=mark;
    this.samples.push(mark);
  },
  update(force=false,event) {
    if (!underway || !scenePresented || !VoyageSurvival.loaded || Activity.survival==='wrecked' || document.hidden || Ledger.restarting || runtimeHalted) return;
    const previous=this.lastSample || Ledger.state.logbook.watch;
    const midnight=crossedMidnight(previous,S.wt,Weather.hour);
    // The ledger publishes a fresh object on commit. Take a reading when a new
    // fact appears, even if the next regular sample would fall after midnight.
    const story=Ledger.state.story;
    const learned=previous && story!==this.story && Object.keys(story.facts).length>previous.known.length;
    this.story=story;
    if (!force && !midnight && !learned && S.simT<this.nextSample) return;
    this.begin();
    this.nextSample=S.simT+2;
    const port=harbourAt();
    if (port!==this.portCandidate) {
      this.portCandidate=port;
      this.portSince=S.simT;
    } else if (port!==this.port && S.simT-this.portSince>=5) {
      this.port=port;
      if (port) this.add('port:'+port.id+':'+Date.now(),savedJournalLabel('oldArrival',{port:port.name}));
    }
    const leg=Math.floor(S.dist/600);
    if (leg>this.leg) {
      this.leg=leg;
      this.add('leg:'+leg,savedJournalLabel('oldDistance',{distance:distanceText(S.dist,2)}));
    }
    const weather=skyReading(Weather.cur)[1];
    if (weather!==this.weatherCandidate) {
      this.weatherCandidate=weather;
      this.weatherSince=S.simT;
    } else if (weather!==this.weather && S.simT-this.weatherSince>=12) {
      this.weather=weather;
      this.add('weather:'+Date.now(),savedJournalLabel('oldWeather',{weather}));
    }
    if (!force && !Cabin.active && Cam.vp) {
      const sight=visibleTotality(Sky,([x,y,z])=>inView(Cam.vp,Cam.pos[0]+100*x,Cam.pos[2]+100*z,0,0,Cam.pos[1]+100*y));
      if (sight && sight!==this.eclipse) this.atSea(sight);
      this.eclipse=sight;
    }
    this.sample(port,event);
    this.flush(force || midnight || learned);
  },
  snapshot(events=[]) {
    return {id:this.id,started:this.started,...recordedShip(Boat.ship,Shipyard.fit(Boat.ship.id).name),distance:Math.floor(S.dist),events:fitWatch(events)};
  },
  merge(book,data) {
    let entry=book.voyages.find(v=>v.id===data.id);
    if (!entry) {
      entry={id:data.id,started:data.started,ship:data.ship,distance:0,note:'',events:[]};
      if (data.defaultShipId) entry.defaultShipId=data.defaultShipId;
      book.voyages.unshift(entry);
      book.voyages.sort((a,b)=>b.started-a.started);
      book.voyages.length=Math.min(book.voyages.length,this.voyageLimit);
    }
    entry.distance=Math.max(entry.distance,data.distance);
    for (const event of data.events) {
      if (entry.events.some(e=>e.id===event.id)) continue;
      entry.events.push(event);
      fitWatch(entry.events);
    }
  },
  flush(force=false) {
    if (this.writing) return force ? this.writing.then(()=>this.flush(true)) : this.writing;
    if (!this.id || Ledger.restarting || (!this.samples.length && !this.pending.length && S.dist-this.savedDistance<25) ||
        (!force && performance.now()-this.lastWrite<30000)) return;
    const batch=this.pending.splice(0), samples=this.samples.splice(0);
    const record=this.snapshot(batch);
    this.lastWrite=performance.now();
    this.writing=Ledger.change(draft=>{
      this.merge(draft.logbook,record);
      for (const sample of samples) recordDay(draft.logbook,sample);
    }).then(()=>{
      if (this.id===record.id) this.savedDistance=Math.max(this.savedDistance,record.distance);
    }).catch(error=>{
      this.samples=samples.concat(this.samples);
      this.pending=fitWatch(batch.concat(this.pending));
      console.warn('Voyage log',error);
      return false;
    }).finally(()=>{this.writing=null;});
    return this.writing;
  },
  photoEvent(photo) {
    this.begin();
    return this.snapshot([...this.pending,{id:'photo:'+photo.id,label:savedJournalLabel('oldPhoto',{title:photo.title}),
      x:photo.x,z:photo.z,water:photo.water,clock:photo.clock}]);
  },
  fishEvent(key,label) {
    this.begin();
    const p=this.position();
    return this.snapshot([{...p,id:'fish:'+key,label}]);
  },
  // For an entry that must land in the same transaction as what it tells of.
  seaEvent(id,key,values) {
    this.begin();
    return this.snapshot([{...this.position(),id,label:savedJournalLabel(key,values)}]);
  }
};

const dayEvents={catch:'fish',salvage:'salvage',talk:'people'};
StoryEvents.listen((type,id)=>{
  if (dayEvents[type]) VoyageLog.update(true,{field:dayEvents[type],id});
  else if (type==='arrive') VoyageLog.update(true,{field:'route',id:storyPlaces.find(place=>place.id===id).name});
  else if (type==='moor') VoyageLog.update(true);
});

export { VoyageLog };
