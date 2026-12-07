import { isVoyagePreview } from '../voyage/catalog.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { Shipyard } from '../vessels/shipyard.js';
import { HARBOURS } from '../world/landmarks.js';
import { HomeBay } from '../voyage/home-bay.js';
import { ChartSurvey } from '../navigation/chart-survey.js';
import { Naturalist } from '../journal/naturalist.js';
import { Archaeology } from '../journal/archaeology.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { UI } from '../ui/hud.js';
import { FishMarket } from '../harbour/fish-market.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { Treasury } from '../harbour/treasury.js';
import { ShoreSalvage } from '../harbour/shore-salvage.js';
import { PortOffice } from '../harbour/port-office.js';
import { clearGraphicsVoyage } from '../voyage/position.js';
import { HarbourContracts } from '../harbour/contracts.js';

function voyageProgressPrefix() {
  return isVoyagePreview()?'lone-sail.preview.':'lone-sail.';
}

const classicHullIds=['sloop','corsair','junk','catamaran','black-pearl'];
const Ledger = {
  state:null, ready:null, db:null, channel:null, loaded:false, error:'',
  fresh() {
    return HarbourContracts.addSections({revision:0, coins:120, navigation:VoyageSurvival.fresh(), fleet:Shipyard.freshFleet(),
      freight:{cargo:null, completed:0, lensInstalled:false,voyages:{}},
      salvage:ShoreSalvage.fresh(), fishMarket:FishMarket.fresh(), shipyard:Shipyard.fresh(),
      journal:Naturalist.fresh(), logbook:VoyageLog.fresh(), finance:Treasury.fresh(), exploration:ChartSurvey.fresh(),
      homeBay:HomeBay.fresh(), archaeology:Archaeology.fresh()});
  },
  readAccount(saved,legacyShip) {
    const record=value=>value!==null && typeof value==='object' && Object.getPrototypeOf(value)===Object.prototype;
    if (saved!==undefined && !record(saved)) throw Error('港务账本不是存档格式。');
    if (saved?.fleet===undefined) {
      if (legacyShip===undefined && !isVoyagePreview()) {
        try { legacyShip=localStorage.getItem('lone-sail.ship'); } catch {}
      }
      if (!saved && !classicHullIds.includes(legacyShip)) return this.fresh();
      if (saved?.navigation!==undefined) throw Error('航程缺少船队记录。');
      saved ??= this.fresh();
      // A voyage checkpoint records the actual hull, including ships chosen by
      // an authored scene. The old ship preference only tracked manual changes.
      const watches=[saved.offshoreMail?.active,saved.fogVoyage?.active].filter(watch=>classicHullIds.includes(watch?.boat?.ship));
      const underway=watches.filter(watch=>!watch.rest);
      const ships=(underway.length?underway:watches).map(watch=>watch.boat.ship);
      const selected=ships.find(id=>id===legacyShip) ?? ships[0] ?? (classicHullIds.includes(legacyShip)?legacyShip:'junk');
      saved.fleet={active:selected,
        owned:Object.fromEntries(classicHullIds.map(id=>[id,true]))};
    }
    if (!record(saved.fleet) || !record(saved.fleet.owned) || typeof saved.fleet.active!=='string')
      throw Error('船队记录无效。');
    if (!Number.isSafeInteger(saved.coins) || saved.coins<0) throw Error('银币余额无效。');
    saved.revision ??= 0;
    if (!Number.isSafeInteger(saved.revision) || saved.revision<0) throw Error('账本修订号无效。');

    const {coins,revision,...sections}=this.fresh();
    sections.finance.turn=saved.freight?.completed ?? 0;
    for (const [key,defaults] of Object.entries(sections)) {
      const section=saved[key] ??= defaults;
      if (!record(section)) throw Error('账本分节格式无效：'+key);
      for (const [field,initial] of Object.entries(defaults)) {
        if (section[field]===undefined) section[field]=initial;
        if ((Array.isArray(initial) && !Array.isArray(section[field])) || (record(initial) && !record(section[field])))
          throw Error('账本字段格式无效：'+key+'.'+field);
      }
    }
    for (const [id,fit] of Object.entries(saved.shipyard)) {
      if (!record(fit)) throw Error('船坞记录无效：'+id);
      if (Object.hasOwn(fit,'name')) {
        const name=Shipyard.cleanName(fit.name);
        if (name && [...name].length<=Shipyard.nameLimit) fit.name=name;
        else delete fit.name;
      }
    }
    Naturalist.validateDiscoveries(saved.journal.discoveries);
    Archaeology.validate(saved.archaeology);
    VoyageLog.validate(saved.logbook);
    const fleet=saved.fleet;
    if (fleet.owned.sloop!==true || fleet.owned[fleet.active]!==true ||
        Object.entries(fleet.owned).some(([id,owned])=>owned!==true || !FLEET.some(ship=>ship.id===id)))
      throw Error('船队记录无效。');
    const nav=saved.navigation, position=nav.position;
    if (!Number.isSafeInteger(nav.epoch) || nav.epoch<0 || !HARBOURS.some(port=>port.id===nav.berth) ||
        !Number.isSafeInteger(nav.cargoLoss) || nav.cargoLoss<0 || !Number.isFinite(nav.weatherTime) || nav.weatherTime<0 || nav.crests.length>32 ||
        nav.crests.some(id=>typeof id!=='string' && !Number.isSafeInteger(id)))
      throw Error('航程记录无效。');
    if (position!==null && (!record(position) || !FLEET.some(ship=>ship.id===position.ship) ||
        ![position.x,position.z,position.heading,position.u,position.v,position.area,position.sheet,position.hour,
          position.weatherTime,position.waveTime,position.flood].every(Number.isFinite) ||
        position.flood<0 || position.flood>1 || position.weatherTime<0 || position.waveTime<0 ||
        (position.swimmer && (!record(position.swimmer) ||
         ![position.swimmer.x,position.swimmer.z,position.swimmer.heading,position.swimmer.seconds].every(Number.isFinite)))))
      throw Error('航行坐标无效。');
    if (nav.casualty!==null && (!record(nav.casualty) || (!FLEET.some(ship=>ship.id===nav.casualty.ship)) ||
        ![nav.casualty.id,nav.casualty.reason,nav.casualty.death].every(value=>typeof value==='string') ||
        !Number.isFinite(nav.casualty.weatherTime))) throw Error('海难记录无效。');
    HarbourContracts.validate(saved);
    const bait=saved.fishMarket.bait;
    for (const [id,amount] of Object.entries(sections.fishMarket.bait)) {
      if (bait[id]===undefined) bait[id]=amount;
      if (!Number.isSafeInteger(bait[id]) || bait[id]<0) throw Error('饵料库存无效：'+id);
    }
    HomeBay.validate(saved.homeBay);
    ChartSurvey.validate(saved.exploration);
    return saved;
  },
  init() {
    this.state=this.fresh();
    this.ready=new Promise((resolve,reject)=>{
      const req=indexedDB.open(voyageProgressPrefix()+'harbour',1);
      let reminder;
      req.onblocked=()=>{
        this.showNotice('请关闭其他孤帆标签页，以便升级航海存档。');
        reminder=setTimeout(()=>this.showNotice('存档升级仍在等待。请关闭其他孤帆标签页，升级会自动继续。'),8000);
      };
      req.onupgradeneeded=event=>{
        clearTimeout(reminder);
        if (event.oldVersion===0) req.result.createObjectStore('accounts');
      };
      req.onerror=()=>{
        clearTimeout(reminder);
        reject(req.error.name==='VersionError' ? Error('请用新版孤帆打开这份存档。') : req.error);
      };
      req.onsuccess=()=>{
        clearTimeout(reminder);
        this.db=req.result;
        this.error='';
        this.db.onversionchange=()=>{
          // Existing transactions can finish. Further reads and writes belong
          // to the upgraded page, including focus and BroadcastChannel refreshes.
          this.db.close();
          this.db=null;
          this.loaded=false;
          this.restarting=true;
          this.showNotice('另一标签页正在更改航海存档。请刷新并使用新版孤帆继续。');
        };
        resolve();
      };
    }).then(async()=>{
      try { await FishMarket.restore(); } catch (err) { UI.toast('鱼没收进舱 · '+err.message); }
      await this.reload();
    });
    this.ready.catch(err=>{
      this.error='账本打不开 · '+err.message;
      PortOffice.refresh();
    });
    if (typeof BroadcastChannel==='function') {
      this.channel=new BroadcastChannel(voyageProgressPrefix()+'harbour');
      this.channel.onmessage=()=>this.sync();
    }
    addEventListener('focus',()=>this.sync());
    document.addEventListener('visibilitychange',()=>{if (!document.hidden) this.sync();});
  },
  showNotice(message) {
    this.error=message;
    PortOffice.refresh();
    UI.toast(message);
  },
  transaction(mode='readonly') {
    if (!this.db) throw Error(this.error || '正在读取航海账本。');
    return this.db.transaction('accounts',mode);
  },
  sync() {
    if (this.db && (this.loaded || this.damagedAccount)) this.reload().catch(err=>UI.toast('账本没读出来 · '+err.message));
  },
  publish(state) {
    if (!this.db) return;
    if (this.loaded && state.archiveId===this.state.archiveId && state.revision<=this.state.revision) return;
    this.loaded=true; this.state=state;
    dispatchEvent(new Event('ledgerchange'));
  },
  prepareArchiveReload() {
    this.restarting=true;
    clearGraphicsVoyage();
  },
  checkArchive(state) {
    if (this.restarting) throw Error('存档已恢复，正在刷新。');
    if (this.loaded && state.archiveId!==this.state.archiveId) {
      this.prepareArchiveReload(); location.reload();
      throw Error('另一标签页已恢复存档，正在刷新。');
    }
  },
  reload() {
    return new Promise((resolve,reject)=>{
      const req=this.transaction().objectStore('accounts').get('captain');
      // A record readAccount rejects ends the promise here; an exception in this
      // callback would settle nothing and leave every "await Ledger.ready" hanging.
      req.onsuccess=()=>{
        let saved;
        try {saved=this.readAccount(req.result);} catch (err) {this.damagedAccount=true;reject(err);return;}
        try {
          if (this.damagedAccount) {this.prepareArchiveReload();location.reload();}
          else {this.checkArchive(saved); this.publish(saved);}
          resolve();
        } catch (err) { reject(err); }
      };
      req.onerror=()=>reject(req.error);
    });
  },
  async change(edit,beforePublish) {
    await this.ready;
    return this.write(edit,beforePublish);
  },
  write(edit,beforePublish,repair) {
    return new Promise((resolve,reject)=>{
      const tx=this.transaction('readwrite'), store=tx.objectStore('accounts');
      const req=store.get('captain');
      let draft, result, cause;
      req.onsuccess=()=>{
        try {
          if (this.restarting) throw Error('存档已恢复，正在刷新。');
          const raw=req.result;
          let replacingDamage=false;
          try {draft=this.readAccount(repair?structuredClone(raw):raw);}
          catch (err) {
            this.damagedAccount=true;
            if (!repair) throw err;
            repair(raw,store); draft=this.fresh(); replacingDamage=true;
          }
          if (!replacingDamage) this.checkArchive(draft);
          result=edit(draft,store);
          if (!Number.isSafeInteger(draft.coins) || draft.coins<0) throw Error('银币余额无效');
          if (draft.revision>=Number.MAX_SAFE_INTEGER) throw Error('账本修订号已满，请导出并恢复备份。');
          Naturalist.storeImages(draft.journal,store);
          draft.revision++;
          store.put(draft,'captain');
        } catch (err) {cause=err; tx.abort();}
      };
      tx.onabort=()=>reject(cause || tx.error || Error('存档事务中断'));
      tx.oncomplete=()=>{
        beforePublish?.();
        this.publish(draft);
        this.channel?.postMessage(draft.revision);
        resolve(result);
      };
    });
  }
};

export { Ledger, voyageProgressPrefix };
