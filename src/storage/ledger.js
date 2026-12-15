// IndexedDB transactions, archive identity and cross-tab publication.
import { SaveVersionError } from './save-messages.js';

export const Ledger = {
  state:null, ready:null, db:null, channel:null, loaded:false, error:'',
  open(name,schema,{recoverPending,notify,beforeArchiveReload}) {
    this.schema=schema;
    this.notify=notify;
    this.beforeArchiveReload=beforeArchiveReload;
    this.state=schema.fresh();
    this.name=name;
    this.start(async()=>{
      await recoverPending();
      await this.reload();
    });
    if (typeof BroadcastChannel==='function') {
      this.channel=new BroadcastChannel(name);
      this.channel.onmessage=()=>this.sync();
    }
    addEventListener('focus',()=>this.sync());
    document.addEventListener('visibilitychange',()=>{if (!document.hidden) this.sync();});
  },
  connect() {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(this.name,1);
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
        // The browser can drop the connection by itself (storage process
        // restart). It fires close, not versionchange, and every later
        // transaction() throws InvalidStateError on the dead handle.
        this.db.onclose=()=>{this.db=null; this.start(()=>this.reload());};
        resolve();
      };
    });
  },
  start(work) {
    this.ready=this.connect().then(work);
    this.ready.catch(err=>{
      this.error='账本打不开 · '+err.message;
      this.notify({refresh:true});
    });
  },
  showNotice(message) {
    this.error=message;
    this.notify({message,refresh:true});
  },
  transaction(mode='readonly') {
    if (!this.db) throw Error(this.error || '正在读取航海账本。');
    return this.db.transaction('accounts',mode);
  },
  sync() {
    if (this.db && (this.loaded || this.damagedAccount)) this.reload().catch(err=>this.notify({message:'账本没读出来 · '+err.message}));
  },
  publish(state) {
    if (!this.db) return;
    if (this.loaded && state.archiveId===this.state.archiveId && state.revision<=this.state.revision) return;
    this.loaded=true; this.state=state;
    dispatchEvent(new Event('ledgerchange'));
  },
  prepareArchiveReload() {
    this.restarting=true;
    this.beforeArchiveReload();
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
        try {saved=this.schema.readAccount(req.result);}
        catch (err) {
          this.damagedAccount=true;
          this.incompatibleAccount=err instanceof SaveVersionError;
          reject(err); return;
        }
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
          try {draft=this.schema.readAccount(repair?structuredClone(raw):raw);}
          catch (err) {
            this.damagedAccount=true;
            this.incompatibleAccount=err instanceof SaveVersionError;
            if (!repair) throw err;
            repair(raw,store); draft=this.schema.fresh(); replacingDamage=true;
          }
          if (!replacingDamage) this.checkArchive(draft);
          result=edit(draft,store);
          this.schema.prepareWrite(draft,store);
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
