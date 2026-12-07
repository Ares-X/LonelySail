const Ledger = {
  state:null, ready:null, db:null, channel:null, loaded:false, error:'',
  fresh() {
    return {revision:0, coins:120, freight:{cargo:null, completed:0, lensInstalled:false},
      offshoreMail:OffshoreMail.fresh(), salvage:ShoreSalvage.fresh(), fishMarket:FishMarket.fresh(), shipyard:Shipyard.fresh(),
      journal:Naturalist.fresh(), logbook:VoyageLog.fresh(), finance:Treasury.fresh(), exploration:ChartSurvey.fresh(),
      homeBay:HomeBay.fresh(), archaeology:Archaeology.fresh(), weatherSurvey:WeatherSurvey.fresh()};
  },
  readAccount(saved) {
    if (saved===undefined) return this.fresh();
    const record=value=>value!==null && typeof value==='object' && Object.getPrototypeOf(value)===Object.prototype;
    if (!record(saved)) throw Error('港务账本不是存档格式。');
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
    WeatherSurvey.validate(saved.weatherSurvey);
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
      const req=indexedDB.open('lone-sail.harbour',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('accounts');
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{this.db=req.result; resolve();};
    }).then(async()=>{
      try { await FishMarket.restore(); } catch (err) { UI.toast('鱼没收进舱 · '+err.message); }
      await this.reload();
    });
    this.ready.catch(err=>{
      this.error='账本打不开 · '+err.message;
      PortOffice.refresh();
    });
    if (typeof BroadcastChannel==='function') {
      this.channel=new BroadcastChannel('lone-sail.harbour');
      this.channel.onmessage=()=>this.sync();
    }
    addEventListener('focus',()=>this.sync());
    document.addEventListener('visibilitychange',()=>{if (!document.hidden) this.sync();});
  },
  sync() {
    if (this.loaded || this.damagedAccount) this.reload().catch(err=>UI.toast('账本没读出来 · '+err.message));
  },
  publish(state) {
    if (this.loaded && state.archiveId===this.state.archiveId && state.revision<=this.state.revision) return;
    this.loaded=true; this.state=state;
    dispatchEvent(new Event('ledgerchange'));
  },
  prepareArchiveReload() {
    this.restarting=true;
    // Positions belong to the account that was sailing in this history entry.
    try {
      const state={...history.state};
      delete state.loneSailAnchorage;
      delete state.loneSailPosition;
      history.replaceState(state,'');
    } catch {}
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
      const req=this.db.transaction('accounts').objectStore('accounts').get('captain');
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
      const tx=this.db.transaction('accounts','readwrite'), store=tx.objectStore('accounts');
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
