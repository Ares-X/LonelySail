import { t } from '../i18n/language.js';
import { randomId } from '../core/voyage-random.js';
import { byId, confirmAction } from '../ui/dom.js';
import { ChartSurvey } from '../navigation/chart-survey.js';
import { Naturalist } from '../journal/naturalist.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { FishMarket } from '../harbour/fish-market.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { localKeys, readSession, removeLocal, removeSession, slotPrefix, voyageSlot, writeSession } from './keys.js';
import { Ledger } from './ledger.js';
import { AccountSchema } from './account-schema.js';
import { SaveVersionError, saveMessage } from './save-messages.js';

function archiveFailure(err,message) {
  if (err instanceof SaveVersionError) return err.message+' '+saveMessage('versionRecovery');
  return t('storage',message,{detail:err?.message || err});
}

const saveNoticeKey='lone-sail.import-result';

const SaveArchive = {
  takeNotice() {
    if (voyageSlot!=='story') return '';
    const notice=readSession(saveNoticeKey);
    if (notice===null) return '';
    removeSession(saveNoticeKey);
    return notice==='restored' || notice==='newVoyage' ? t('storage',notice) : '';
  },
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
    if (keys.some(key=>!market.receipts?.includes(key))) throw Error(t('storage','catchSettling'));
    return keys;
  },
  async snapshot({forRestart=false}={}) {
    if (voyageSlot!=='story') throw Error(t('storage','storyBackupOnly'));
    await Ledger.ready;
    if (VoyageSurvival.settling || VoyageSurvival.wreckReceipt()) await VoyageSurvival.settle();
    await ChartSurvey.flush();
    if (await VoyageLog.flush(true)===false) throw Error(t('storage','logStillSaving'));
    await FishMarket.restore();
    return new Promise((resolve,reject)=>{
      const tx=Ledger.transaction(), store=tx.objectStore('accounts');
      const req=store.get('captain');
      req.onerror=()=>reject(req.error);
      req.onsuccess=async()=>{
        try {
          const account=AccountSchema.readAccount(req.result);
          Ledger.checkArchive(account);
          this.settledSlips(account.fishMarket);
          delete account.fishMarket.receipts;
          const {archiveId}=account;
          delete account.archiveId;
          const storage=this.settings();
          await Naturalist.attachArchiveImages(account.journal,store);
          const backup={format:this.format,version:this.version,exportedAt:new Date().toISOString(),account,storage};
          resolve(forRestart ? {backup,archiveId} : backup);
        } catch (err) {reject(err);}
      };
    });
  },
  parse(text) {
    let data;
    try { data=JSON.parse(text); } catch { throw Error(t('storage','badBackupFile')); }
    if (data?.format!==this.format) throw Error(t('storage','wrongBackupFormat'));
    if (data.version!==this.version) throw new SaveVersionError();
    if (!data.account || Object.hasOwn(data.account,'__proto__')) throw Error(t('storage','backupLedgerMissing'));
    const account=AccountSchema.readAccount(data.account,{archive:true});
    Naturalist.validateArchiveAlbum(account.journal);
    if (!data.storage || typeof data.storage!=='object' || Array.isArray(data.storage))
      throw Error(t('storage','backupSettingsUnreadable'));
    for (const [key,value] of Object.entries(data.storage)) {
      if (!this.isSetting(key) || typeof value!=='string') throw Error(t('storage','backupSettingsUnreadable'));
    }
    return {format:this.format,version:data.version,account,storage:data.storage};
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
      status.textContent=t('storage','exported',{coins:data.account.coins});
    } catch (err) {
      status.textContent=t('storage','exportFailed',{detail:err?.message || err});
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
  progressKeys:['ship','fishing-log.','fishing-target','deep-soundings','school-pressure','cabin-note'],
  async restartUnreadable() {
    // Only replace the unreadable record. Another tab may have restored a valid
    // account while the player was deciding. Keep the last good backup intact.
    const archiveId=randomId(4), prefix=slotPrefix(voyageSlot);
    let damaged=false;
    await Ledger.write(draft=>{
      if (!damaged) throw Error(t('storage','saveChanged'));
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
    const previousStory=await this.snapshot({forRestart:true});
    const storage=Object.fromEntries(Object.entries(this.settings())
      .filter(([key])=>!this.progressKeys.some(name=>key.startsWith(slotPrefix('story')+name))));
    await this.apply({format:this.format,version:this.version,account:AccountSchema.fresh(),storage},true,{previousStory});
  },
  async previous() {
    try { await Ledger.ready; }
    catch (error) { if (!Ledger.damagedAccount || !Ledger.db) throw error; }
    return new Promise((resolve,reject)=>{
      const req=Ledger.transaction().objectStore('accounts').get(this.previousKey);
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
  },
  async restorePrevious() {
    const status=byId('save-status'), repairOnly=Ledger.damagedAccount;
    try {
      const data=await this.previous();
      if (!await confirmAction(t('storage','restorePreviousTitle'),t('storage','restorePreviousBody'),t('storage','restoreReload'))) return;
      status.textContent=t('storage','restoring');
      await this.apply(data,true,{repairOnly});
    } catch (err) {
      status.textContent=archiveFailure(err,'restorePreviousFailed');
    }
  },
  async apply(data,reload=true,{previousStory,repairOnly=false}={}) {
    if (voyageSlot!=='story') throw Error(t('storage','storyRestoreOnly'));
    const parsed=this.parse(typeof data==='string'?data:JSON.stringify(data)), undo=[];
    await Naturalist.verifyArchiveImages(parsed.account.journal);
    try {await Ledger.ready; await FishMarket.restore();}
    catch (err) {if (!Ledger.damagedAccount || !Ledger.db) throw err;}
    const archiveId=randomId(4);
    let damagedSlips;
    const repair=(raw,store)=>{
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
        // The damaged page may not yet know another tab has restored a readable account.
        if (repairOnly && !damagedSlips) throw Error(t('storage','saveChanged'));
        // Another tab can write a newer revision between the snapshot and this transaction.
        if (previousStory && (draft.archiveId!==previousStory.archiveId ||
            draft.revision!==previousStory.backup.account.revision)) throw Error(t('storage','saveChanged'));
        const next=parsed.account;
        next.fishMarket.receipts=damagedSlips || this.settledSlips(draft.fishMarket);
        next.archiveId=archiveId;
        AccountSchema.releaseOwners(next,archiveId);
        Naturalist.restoreArchiveAlbum(next,draft,store);
        // The local counter outlives the restore; an imported revision is never used.
        const {revision}=draft;
        for (const key of Object.keys(draft)) delete draft[key];
        Object.assign(draft,next,{revision});
        if (previousStory) store.put(previousStory.backup,this.previousKey);
        this.replaceSettings(parsed.storage,undo);
      },()=>{
        if (Ledger.damagedAccount) {
          Ledger.damagedAccount=Ledger.incompatibleAccount=false; Ledger.error=''; Ledger.ready=Promise.resolve();
        }
        if (reload) Ledger.prepareArchiveReload();
      },previousStory?undefined:repair);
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
      writeSession(saveNoticeKey,previousStory ? 'newVoyage' : 'restored');
      location.reload();
    }
    return parsed;
  },
  async importFile(file) {
    const status=byId('save-status');
    try {
      if (voyageSlot!=='story') throw Error(t('storage','storyRestoreOnly'));
      const text=await file.text(); this.parse(text);
      if (!await confirmAction(t('storage','importTitle'),t('storage','importBody'),t('storage','importReload'))) return;
      status.textContent=t('storage','restoring');
      await this.apply(text);
    } catch (err) {
      status.textContent=archiveFailure(err,'importFailed');
    }
  }
};

export { SaveArchive };
