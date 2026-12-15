import { randomId } from '../core/voyage-random.js';
import { byId, confirmAction } from '../ui/dom.js';
import { ChartSurvey } from '../navigation/chart-survey.js';
import { Naturalist } from '../journal/naturalist.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { FishMarket } from '../harbour/fish-market.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { localKeys, removeLocal, slotPrefix, voyageSlot, writeSession } from './keys.js';
import { Ledger } from './ledger.js';
import { AccountSchema } from './account-schema.js';

const SaveArchive = {
  // Keep the format and storage keys stable for archives created before the rename.
  format:'lone-sail-save', version:3,
  isSetting(key) {
    // Other slots keep their progress to themselves: hardcore must not come back from a backup.
    return key.startsWith('lone-sail.') && !['preview','hardcore','free'].some(slot=>key.startsWith(slotPrefix(slot))) &&
      !key.startsWith('lone-sail.voyage.') && key!==VoyageSurvival.wreckKey && !key.startsWith(FishMarket.receiptPrefix);
  },
  settings() {
    const settings={};
    for (const key of Object.keys(localStorage)) {
      if (!this.isSetting(key)) continue;
      const value=localStorage.getItem(key);
      if (value!==null) settings[key]=value;
    }
    return settings;
  },
  // Receipts still on disk after settlement must not credit an imported voyage a second time.
  settledSlips(market) {
    const keys=Object.keys(localStorage).filter(key=>key.startsWith(FishMarket.receiptPrefix));
    if (keys.some(key=>!market.receipts?.includes(key))) throw Error('有鱼获正在入账，请稍后重试。');
    return keys;
  },
  async snapshot() {
    if (voyageSlot!=='story') throw Error('请在剧情航程备份存档。');
    await Ledger.ready;
    if (VoyageSurvival.settling || VoyageSurvival.wreckReceipt()) await VoyageSurvival.settle();
    await ChartSurvey.flush();
    if (await VoyageLog.flush(true)===false) throw Error('航海日志尚未保存，请稍后再备份。');
    await FishMarket.restore();
    return new Promise((resolve,reject)=>{
      const tx=Ledger.transaction(), store=tx.objectStore('accounts');
      const req=store.get('captain');
      req.onerror=()=>reject(req.error);
      req.onsuccess=async()=>{
        try {
          const account=AccountSchema.readAccount(req.result,Ledger.legacyShip);
          Ledger.checkArchive(account);
          this.settledSlips(account.fishMarket);
          delete account.fishMarket.receipts;
          delete account.archiveId;
          const storage=this.settings();
          await Naturalist.attachArchiveImages(account.journal,store);
          resolve({format:this.format,version:this.version,exportedAt:new Date().toISOString(),account,storage});
        } catch (err) {reject(err);}
      };
    });
  },
  parse(text) {
    let data;
    try { data=JSON.parse(text); } catch { throw Error('这份存档文件读不开，格式不对。'); }
    if (data?.format!==this.format || ![1,2,this.version].includes(data.version))
      throw Error('这不是孤帆的存档备份。');
    if (!data.account || Object.hasOwn(data.account,'__proto__')) throw Error('存档里缺了港务账本。');
    const albumComplete=Naturalist.validateArchiveAlbum(data.account.journal,data.version);
    if (data.version===3 && (!data.account.fleet || !data.account.navigation)) throw Error('备份缺少船队或航程记录。');
    const account=AccountSchema.readAccount(data.account,data.storage?.['lone-sail.ship'] ?? null);
    if (data.version!==1 || data.storage!==undefined) {
      if (!data.storage || typeof data.storage!=='object' || Array.isArray(data.storage))
        throw Error('存档里的本机设置读不出来。');
      for (const [key,value] of Object.entries(data.storage)) {
        if (!this.isSetting(key) || typeof value!=='string') throw Error('存档里的本机设置读不出来。');
      }
    }
    return {format:this.format,version:data.version,account,storage:data.storage,albumComplete};
  },
  async exportFile() {
    const status=byId('save-status');
    try {
      const data=await this.snapshot(), stamp=data.exportedAt.slice(0,10).replace(/-/g,'');
      const href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
      const a=document.createElement('a');
      a.href=href; a.download='lonelysail-save-'+stamp+'.json';
      document.body.append(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(href),1000);
      status.textContent='已导出存档备份（'+data.account.coins+' 银币）。';
    } catch (err) {
      status.textContent='导出失败 · '+(err?.message || err);
    }
  },
  replaceSettings(next,undo) {
    const current=this.settings();
    const change=(key,before,after)=>{
      if (before===after) return;
      if (after===null) localStorage.removeItem(key); else localStorage.setItem(key,after);
      undo.push({key,before,after});
    };
    // Try the incoming writes first: a store that denies all setItem calls
    // may still allow removeItem, which would otherwise erase the old settings.
    for (const [key,value] of Object.entries(next)) change(key,current[key] ?? null,value);
    for (const [key,value] of Object.entries(current)) if (!Object.hasOwn(next,key)) change(key,value,null);
  },
  // A new story keeps this machine's settings and drops its progress. The old one is
  // kept in the same database, in the backup format, until the next new story.
  previousKey:'backup:previous-story',
  progressKeys:['ship','fishing-log.','fishing-target','school-pressure','cabin-note'],
  async restartUnreadable() {
    // Only replace the unreadable record. Another tab may have restored a valid
    // account while the player was deciding. Keep the last good backup intact.
    const archiveId=randomId(4), prefix=slotPrefix(voyageSlot);
    let damaged=false;
    await Ledger.write(draft=>{
      if (!damaged) throw Error('存档已更新，请刷新后再试。');
      draft.archiveId=archiveId;
    },()=>Ledger.prepareArchiveReload(),(raw,store)=>{
      store.put(raw,'recovery:'+archiveId+':captain');
      damaged=true;
    });
    for (const name of [...this.progressKeys,'wreck']) {
      for (const key of localKeys(prefix+name)) removeLocal(key);
    }
    location.reload();
  },
  async startOver() {
    const previous=await this.snapshot();
    await Ledger.change((draft,store)=>store.put(previous,this.previousKey));
    const storage=Object.fromEntries(Object.entries(this.settings())
      .filter(([key])=>!this.progressKeys.some(name=>key.startsWith(slotPrefix('story')+name))));
    await this.apply({format:this.format,version:this.version,account:AccountSchema.fresh(),storage},true,'新的航程。');
  },
  async previous() {
    await Ledger.ready;
    return new Promise((resolve,reject)=>{
      const req=Ledger.transaction().objectStore('accounts').get(this.previousKey);
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
  },
  async restorePrevious() {
    const status=byId('save-status');
    try {
      const data=await this.previous();
      if (!await confirmAction('找回旧存档','用开始新游戏前的剧情存档替换现在这一份。','找回并刷新')) return;
      status.textContent='正在恢复存档…';
      await this.apply(data);
    } catch (err) {
      status.textContent='找回失败 · '+(err?.message || err);
    }
  },
  async apply(data,reload=true,notice) {
    if (voyageSlot!=='story') throw Error('请在剧情航程恢复存档。');
    const parsed=this.parse(typeof data==='string'?data:JSON.stringify(data)), undo=[];
    if (parsed.albumComplete) await Naturalist.verifyArchiveImages(parsed.account.journal);
    try {await Ledger.ready; await FishMarket.restore();}
    catch (err) {if (!Ledger.damagedAccount || !Ledger.db) throw err;}
    const archiveId=randomId(4);
    let damagedSlips;
    const repair=(raw,store)=>{
      if (!parsed.albumComplete || !parsed.storage) throw Error('本机账本已损坏，请选择包含图册与设置的完整备份。');
      const prefix='recovery:'+archiveId+':';
      store.put(raw,prefix+'captain');
      // Keep unreadable records and any originals the restored album would
      // overwrite. Photo rows unknown to the damaged account remain in place.
      for (const photo of parsed.account.journal.photos) {
        const key='photo:'+photo.id, req=store.get(key);
        req.onsuccess=()=>{if (req.result!==undefined) store.put(req.result,prefix+key);};
      }
      damagedSlips=Object.keys(localStorage).filter(key=>key.startsWith(FishMarket.receiptPrefix));
      for (const key of damagedSlips) store.put(localStorage.getItem(key),prefix+key);
    };
    try {
      await Ledger.write((draft,store)=>{
        const next=parsed.account;
        next.fishMarket.receipts=damagedSlips || this.settledSlips(draft.fishMarket);
        next.archiveId=archiveId;
        AccountSchema.releaseOwners(next,archiveId);
        Naturalist.restoreArchiveAlbum(next,draft,store,parsed.albumComplete);
        // The local counter outlives the restore; an imported revision is never used.
        const {revision}=draft;
        for (const key of Object.keys(draft)) delete draft[key];
        Object.assign(draft,next,{revision});
        if (parsed.storage) this.replaceSettings(parsed.storage,undo);
      },()=>{
        if (Ledger.damagedAccount) {Ledger.damagedAccount=false;Ledger.error='';Ledger.ready=Promise.resolve();}
        if (reload) Ledger.prepareArchiveReload();
      },repair);
    } catch (err) {
      // IndexedDB aborts the ledger and photos together. Undo just this import's
      // completed setting writes, leaving subsequent writes in another tab alone.
      for (const {key,before,after} of undo.reverse()) {
        if (localStorage.getItem(key)!==after) continue;
        if (before===null) localStorage.removeItem(key); else localStorage.setItem(key,before);
      }
      throw err;
    }
    if (reload) {
      writeSession('lone-sail.import-result',
        notice ?? '存档已恢复。'+(parsed.albumComplete?'':'已保留本机图册。')+(parsed.storage?'':'已保留本机设置。'));
      location.reload();
    }
    return parsed;
  },
  async importFile(file) {
    const status=byId('save-status');
    try {
      if (voyageSlot!=='story') throw Error('请在剧情航程恢复存档。');
      const text=await file.text(), parsed=this.parse(text);
      const album=parsed.albumComplete?'图册也会替换。':'这份旧备份缺少图册原图，保留本机图册。';
      const settings=parsed.storage?'使用备份里的本机设置。':'这份旧备份没有设置，保留本机设置。';
      if (!await confirmAction('导入存档','将恢复银币、港务与图鉴。'+album+settings+'其他航程标签页也会刷新。','导入并刷新')) return;
      status.textContent='正在恢复存档…';
      await this.apply(text);
    } catch (err) {
      status.textContent='导入失败 · '+(err?.message || err);
    }
  }
};

export { SaveArchive };
