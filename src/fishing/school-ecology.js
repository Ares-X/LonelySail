import { DEPARTURE, Globe } from '../world/geography.js';
import { mulberry32 } from '../core/math.js';
import { feedingCell } from './grounds-and-gear.js';
import { S } from '../voyage/state.js';
import { Ledger } from '../storage/ledger.js';
import { parseJSON, readLocal, voyageProgressPrefix, writeLocal } from '../storage/keys.js';

/* Disturbed schools retain pressure in world coordinates, independently of rod or camera. */
const FishingEcology = {
  storageKey:voyageProgressPrefix()+'school-pressure', limit:64, ttl:7*86400000, decay:.004,
  records:null,
  identity(kind,cx,cz,cellSize) {
    const wrapped=Globe.xNear(cx*cellSize,DEPARTURE.x)/cellSize;
    return kind+':'+wrapped+':'+cz;
  },
  localCell(cx,cz,seed=feedingCell(cx,cz,4)) {
    const random=mulberry32(seed);
    const x=(cx+.2+.6*random())*4, z=(cz+.2+.6*random())*4;
    return {schoolId:this.identity('local',cx,cz,4),seed,x,z,anchorX:x,anchorZ:z,radius:2.1+random()*.7};
  },
  roamingId(x,z) {
    return this.identity('roaming',Math.floor(x/8),Math.floor(z/8),8)+':'+Math.floor(S.simT/24);
  },
  // Only a played voyage keeps the table between visits.
  init() {
    this.persists=true;
    addEventListener('pagehide',()=>this.checkpoint());
    // Backup imports reload the voyage. The next survey restores its sparse table.
    addEventListener('storage',event=>{
      if (event.key!==this.storageKey || !this.records) return;
      const wall=Date.now(), raw=readLocal(this.storageKey), rows=this.load(wall,raw);
      // A checkpoint cools an existing receipt without making it a new disturbance.
      // Use the event to identify our predecessor, but the latest read for its replacement.
      if (raw && raw.length<=16384) {
        const saved=parseJSON(raw);
        if (Array.isArray(saved) && saved.length===rows.size) {
          for (const [id,previous] of this.load(wall,event.oldValue)) {
            const own=this.records.get(id), next=rows.get(id);
            if (!own || own.dirty || own.written!==previous.written || own.savedPressure!==previous.pressure) continue;
            if (next ? next.written!==previous.written || next.pressure===previous.pressure : rows.size===this.limit) continue;
            const pressure=next?.pressure ?? 0;
            if (pressure<previous.pressure) {
              own.pressure=Math.min(this.pressure(own),pressure);
              own.cooled=true;
            } else own.pressure=pressure;
            own.at=S.simT;
            own.savedPressure=pressure;
          }
        }
      }
      for (const [id,record] of rows) {
        const own=this.records.get(id);
        if (own && own.written>=record.written) continue;
        if (own?.cooled) record.cooled=true;
        this.records.delete(id);
        this.records.set(id,record);
      }
      while (this.records.size>this.limit) this.records.delete(this.records.keys().next().value);
    });
  },
  load(wall=Date.now(),raw) {
    const byId=new Map();
    if (!this.persists) return byId;
    if (raw===undefined) raw=readLocal(this.storageKey);
    const rows=raw && raw.length<=16384 ? parseJSON(raw) : null;
    if (!Array.isArray(rows)) return byId;
    for (const row of rows.slice(0,this.limit).reverse()) {
      if (!Array.isArray(row)) continue;
      const [id,pressure,written]=row;
      if (typeof id!=='string' || !/^(?:local:-?\d{1,7}:-?\d{1,7}|roaming:-?\d{1,7}:-?\d{1,7}:\d{1,9})$/.test(id) ||
          !(Number.isFinite(pressure) && pressure>0 && pressure<=1) ||
          !Number.isSafeInteger(written) || written<wall-this.ttl || written>wall+60000) continue;
      byId.set(id,{pressure,written,at:S.simT,savedPressure:pressure});
    }
    return byId;
  },
  pressure(record) {
    return Math.max(0,record.pressure-this.decay*Math.max(0,S.simT-record.at));
  },
  attach(s) {
    const state=this.records ??= this.load();
    const record=state.get(s.schoolId);
    if (!record) return;
    s.pressure=this.pressure(record);
    if (record.scatter && S.simT-record.scatterAt<13) {
      s.scatter={...record.scatter,age:Math.max(0,S.simT-record.scatterAt)};
    }
  },
  disturb(s,amount,scatter) {
    // A surveyed spot can be fishable water without having a living school to startle.
    if (!s || (s.species===null && s.predator===null) || (!(amount>0) && !scatter)) return;
    const state=s.schoolId ? (this.records ??= this.load()) : null;
    const other=state?.get(s.schoolId);
    // A storage event can refresh the record before the local school is surveyed again.
    const stored=other ? this.pressure(other) : 0;
    const current=other?.cooled ? stored : Math.max(s.pressure || 0,stored);
    const pressure=Math.min(1,current+amount);
    s.pressure=pressure;
    if (scatter) s.scatter=scatter;
    // A debug or pre-existing fixture can still be startled without a world identity.
    if (!state) return;
    const record={pressure,written:Date.now(),at:S.simT,dirty:true};
    if (other?.cooled) record.cooled=true;
    if (scatter) {
      record.scatter={...scatter}; record.scatterAt=S.simT;
    } else if (other?.scatter && S.simT-other.scatterAt<13) {
      record.scatter=other.scatter; record.scatterAt=other.scatterAt;
    }
    state.delete(s.schoolId);
    state.set(s.schoolId,record);
    if (state.size>this.limit) state.delete(state.keys().next().value);
    this.flush();
  },
  flush() {
    if (Ledger.restarting || !this.persists || !this.records || ![...this.records.values()].some(record=>record.dirty)) return;
    const stored=this.load();
    let touched=false;
    for (const [id,record] of this.records) {
      if (!record.dirty) continue;
      const current=stored.get(id);
      if (record.dirty==='cooling' && (current?.written!==record.written || current.pressure!==record.savedPressure)) {
        record.dirty=false;
        continue;
      }
      touched=true;
      if (current?.written>record.written) continue;
      const pressure=this.pressure(record);
      if (pressure>0) stored.set(id,{pressure,written:record.written});
      else stored.delete(id);
    }
    if (!touched) return;
    const kept=new Map([...stored].sort((a,b)=>b[1].written-a[1].written).slice(0,this.limit));
    const rows=[...kept].map(([id,row])=>[id,row.pressure,row.written]);
    if (!writeLocal(this.storageKey,JSON.stringify(rows))) return;
    for (const [id,record] of this.records) {
      record.dirty=false;
      record.savedPressure=kept.get(id)?.pressure || 0;
    }
  },
  checkpoint() {
    if (!this.records) return;
    for (const record of this.records.values()) {
      if (!record.savedPressure) continue;
      const pressure=this.pressure(record);
      if (record.savedPressure-pressure>.025 || pressure===0) record.dirty ||= 'cooling';
    }
    this.flush();
  }
};

export { FishingEcology };
