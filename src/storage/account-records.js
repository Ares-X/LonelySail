import { DEPARTURE, Globe } from '../world/geography.js';
import { clamp } from '../core/math.js';
import { fishingSpecies } from '../fishing/species.js';

// Stored-record rules that the account schema enforces and the owning feature
// also applies while playing. Nothing here touches the page or the scene.
export const fishRecord={
  packSize:6,
  baseValue:{common:4,uncommon:9,rare:18},
  // Old holds and delivery slips kept only the value rounded at four coins per kg.
  lotKg(id,lot) {
    if (Number.isFinite(lot.kg) && lot.kg>=0) return lot.kg;
    const species=fishingSpecies.find(f=>f.id===id);
    // A fish that rounded to zero extra coins still weighed up to 0.125 kg.
    return species ? Math.max(.0625*lot.count,(lot.value-this.baseValue[species.rarity]*lot.count)/4) : 0;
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
        list(day.fish) && list(day.salvage) && list(day.people) && list(day.facts) && text(day.note,this.noteLimit);
      const w=book.watch;
      if (!w || !this.validId(w.voyage) || !Number.isFinite(w.time) || w.time<0 || !Number.isFinite(w.hour) ||
          w.hour<0 || w.hour>=24 || !Number.isFinite(w.meter) || w.meter<0 || !list(w.known) || !page(w.page) ||
          !Array.isArray(book.days) || !book.days.every(page)) throw Error('每日日志格式无效。');
    }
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
  }
};

export const albumRecord={
  capacity:8,
  validateArchiveAlbum(journal,version) {
    if (version===1 && journal?.photos===undefined) return false;
    if (!Array.isArray(journal?.photos) || journal.photos.length>this.capacity) throw Error('备份的图册格式无效。');
    const ids=new Set(), prefix='data:image/jpeg;base64,';
    let complete=true;
    for (const photo of journal.photos) {
      if (typeof photo?.id!=='string' || !photo.id.trim() || ids.has(photo.id)) throw Error('备份的图册记录编号无效或重复。');
      ids.add(photo.id);
      if (photo.image==null) {
        if (version!==1) throw Error('备份缺少图册原图。');
        complete=false; continue;
      }
      let jpeg='';
      if (typeof photo.image==='string' && photo.image.startsWith(prefix)) {
        try { jpeg=atob(photo.image.slice(prefix.length)); } catch { /* Not base64: the JPEG check below rejects it. */ }
      }
      if (!jpeg.startsWith('\xff\xd8\xff') || !jpeg.endsWith('\xff\xd9')) throw Error('备份的图册原图不是完整的 JPEG。');
    }
    return complete;
  }
};

const surveyCellSize=300;
export const surveyColumns=Globe.width/surveyCellSize, surveyRows=2*Globe.pole/surveyCellSize;
export const surveyBytes=surveyColumns*surveyRows/8;
// Saved cell indices run east and south from the chart's upper-left corner.
export const surveyRecord={
  column(x) {
    return Math.floor((Globe.dx(DEPARTURE.x-x)+Globe.width/2)/surveyCellSize);
  },
  row(z) {
    return clamp(Math.floor((DEPARTURE.z+Globe.pole-z)/surveyCellSize),0,surveyRows-1);
  },
  validName(name) {
    return name===true || (typeof name==='string' && name.length<=24 && name.length>0 &&
      name.trim()===name && !/[\r\n\t]/.test(name));
  }
};

export const archaeologyRoutes=[['bottle'],['tower','archive'],['wreck'],['surface','below']];
export const homeBayOrnaments=['none','pennant','shell'];
