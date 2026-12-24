import { t } from '../i18n/language.js';
import { DEPARTURE, Globe } from '../world/geography.js';
import { clamp } from '../core/math.js';
import { fishingSpecies } from '../fishing/species.js';

// Stored-record rules that the account schema enforces and the owning feature
// also applies while playing. Nothing here touches the page or the scene.
export const fishRecord={
  packSize:6,
  baseValue:{common:8,uncommon:16,rare:30},
  // Old holds and delivery slips kept only the value rounded at four coins per kg.
  lotKg(id,lot) {
    if (Number.isFinite(lot.kg) && lot.kg>=0) return lot.kg;
    const species=fishingSpecies.find(f=>f.id===id);
    // A fish that rounded to zero extra coins still weighed up to 0.125 kg.
    return species ? Math.max(.0625*lot.count,(lot.value-this.baseValue[species.rarity]*lot.count)/4) : 0;
  },
  take(market,id,quantity,value) {
    const lot=market.hold[id];
    lot.kg*=(lot.count-quantity)/lot.count;
    lot.count-=quantity; lot.value-=value;
    if (!lot.count) delete market.hold[id];
    // The one in the water is the first to be handed over.
    if (market.lashed?.species===id) delete market.lashed;
  }
};

export const voyageLogRecord={
  voyageLimit:24, eventLimit:36, noteLimit:320,
  validId(id) { return typeof id==='string' && /^(?:\d{1,10}-){2}\d{1,10}$/.test(id); },
  // A voyage carried on a fish slip or wreck receipt, which store no note.
  validVoyage(voyage) {
    try { this.validate({voyages:[{...voyage,note:''}]}); return true; }
    catch { return false; }
  },
  validate(book) {
    const text=(value,limit)=>typeof value==='string' && value.length<=limit;
    const stamp=value=>Number.isSafeInteger(value) && value>0 && value<=8640000000000000;
    if (book.watch!==undefined || book.days!==undefined) {
      const list=values=>Array.isArray(values) && values.every(value=>text(value,64));
      const page=day=>day && list(day.route) && day.route.length && list(day.weather) && day.weather.length &&
        typeof day.sailed==='boolean' && Number.isFinite(day.distance) && day.distance>=0 && list(day.courses) &&
        list(day.fish) && list(day.salvage) && list(day.people) && list(day.facts) && text(day.note,this.noteLimit) &&
        (day.sight===undefined || text(day.sight,64));
      const w=book.watch;
      if (!w || !this.validId(w.voyage) || !Number.isFinite(w.time) || w.time<0 || !Number.isFinite(w.hour) ||
          w.hour<0 || w.hour>=24 || !Number.isFinite(w.meter) || w.meter<0 || !list(w.known) || !page(w.page) ||
          !Array.isArray(book.days) || !book.days.every(page)) throw Error(t('storage','dailyLogInvalid'));
    }
    const ids=new Set();
    if (book.voyages.length>this.voyageLimit) throw Error(t('storage','voyageLimit'));
    for (const v of book.voyages) {
      if (!this.validId(v?.id) || ids.has(v.id) || !stamp(v.started) || !text(v.note,this.noteLimit) ||
          !text(v.ship,48) || !Number.isSafeInteger(v.distance) || v.distance<0 ||
          !Array.isArray(v.events) || v.events.length>this.eventLimit) throw Error(t('storage','voyageLogInvalid'));
      ids.add(v.id);
      const keys=new Set();
      for (const e of v.events) {
        if (!text(e?.id,112) || keys.has(e.id) || !text(e.label,80) || !text(e.water,48) ||
            !text(e.clock,5) || !Number.isSafeInteger(e.x) || !Number.isSafeInteger(e.z) ||
            Math.abs(e.x-DEPARTURE.x)>Globe.width/2+1 || e.z<Globe.zMin-128 || e.z>Globe.zMax+128)
          throw Error(t('storage','voyageEventInvalid'));
        keys.add(e.id);
      }
    }
  }
};

// What can be got off a wreck, once each.
export const wreckFinds=['board','crate','purse'];

export const shipHistoryRecord={
  noteLimit:24, tempers:['shoal','seas','cargo','passage'],
  kinds:['torn','mended','canvas','patched','hull','cargo','catch','swept','raised','relic'],
  fresh:()=>({metres:0,shoal:0,crests:0,deliveries:0,wave:null,seas:[],notes:[],tempers:[]}),
  valid(history) {
    const water=value=>value===null || (typeof value==='string' && value.length<=48);
    const dated=entry=>Number.isSafeInteger(entry?.day) && entry.day>0 && water(entry.water);
    return [history.metres,history.shoal].every(n=>Number.isFinite(n) && n>=0) &&
      [history.crests,history.deliveries].every(n=>Number.isSafeInteger(n) && n>=0) &&
      (history.wave===null || (dated(history.wave) && Number.isFinite(history.wave.height))) &&
      [history.seas,history.notes,history.tempers].every(Array.isArray) && history.seas.every(dated) &&
      history.notes.length<=this.noteLimit && history.notes.every(note=>dated(note) && this.kinds.includes(note.kind) &&
        (note.cargo===undefined || typeof note.cargo==='string')) &&
      history.tempers.length<=2 && history.tempers.every(id=>this.tempers.includes(id));
  }
};

export const albumRecord={
  capacity:8,
  validateArchiveAlbum(journal) {
    if (!Array.isArray(journal?.photos) || journal.photos.length>this.capacity) throw Error(t('storage','backupAlbumInvalid'));
    const ids=new Set(), prefix='data:image/jpeg;base64,';
    for (const photo of journal.photos) {
      if (typeof photo?.id!=='string' || !photo.id.trim() || ids.has(photo.id)) throw Error(t('storage','backupPhotoIdInvalid'));
      ids.add(photo.id);
      if (photo.image==null) throw Error(t('storage','backupPhotoMissing'));
      let jpeg='';
      if (typeof photo.image==='string' && photo.image.startsWith(prefix)) {
        try { jpeg=atob(photo.image.slice(prefix.length)); } catch { /* Not base64: the JPEG check below rejects it. */ }
      }
      if (!jpeg.startsWith('\xff\xd8\xff') || !jpeg.endsWith('\xff\xd9')) throw Error(t('storage','backupPhotoJpeg'));
    }
  }
};

const surveyCellSize=300;
export const surveyColumns=Globe.width/surveyCellSize, surveyRows=Globe.zSpan/surveyCellSize;
export const surveyBytes=surveyColumns*surveyRows/8;
// Saved cell indices run east and south from the chart's upper-left corner.
export const surveyRecord={
  column(x) {
    return Math.floor((Globe.dx(DEPARTURE.x-x)+Globe.width/2)/surveyCellSize);
  },
  row(z) {
    return clamp(Math.floor((Globe.zMax-z)/surveyCellSize),0,surveyRows-1);
  },
  validName(name) {
    return name===true || (typeof name==='string' && name.length<=24 && name.length>0 &&
      name.trim()===name && !/[\r\n\t]/.test(name));
  }
};

export const archaeologyRoutes=[['bottle'],['tower','archive'],['wreck'],['surface','below']];
export const homeBayOrnaments=['none','pennant','shell'];
