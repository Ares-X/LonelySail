const SaveArchive = {
  // Keep the format and storage keys stable for archives created before the rename.
  format:'lone-sail-save', version:3,
  isSetting(key) {
    return key.startsWith('lone-sail.') && !key.startsWith('lone-sail.preview.') &&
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
    if (isVoyagePreview()) throw Error('请在正式航程备份存档。');
    await Ledger.ready;
    if (VoyageSurvival.settling || VoyageSurvival.wreckReceipt()) await VoyageSurvival.settle();
    await ChartSurvey.flush();
    if (await VoyageLog.flush(true)===false) throw Error('航海日志尚未保存，请稍后再备份。');
    await FishMarket.restore();
    return new Promise((resolve,reject)=>{
      const tx=Ledger.db.transaction('accounts'), store=tx.objectStore('accounts');
      const req=store.get('captain');
      req.onerror=()=>reject(req.error);
      req.onsuccess=async()=>{
        try {
          const account=Ledger.readAccount(req.result);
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
    const account=Ledger.readAccount(data.account,data.storage?.['lone-sail.ship'] ?? null);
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
  async apply(data,reload=true) {
    if (isVoyagePreview()) throw Error('请在正式航程恢复存档。');
    const parsed=this.parse(typeof data==='string'?data:JSON.stringify(data)), undo=[];
    if (parsed.albumComplete) await Naturalist.verifyArchiveImages(parsed.account.journal);
    try {await Ledger.ready; await FishMarket.restore();}
    catch (err) {if (!Ledger.damagedAccount || !Ledger.db) throw err;}
    const archiveId=crypto.getRandomValues(new Uint32Array(4)).join('-');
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
        for (const voyage of [next.freight.cargo,next.offshoreMail.active,next.fogVoyage?.active,next.mailRelay?.active]) {
          if (voyage?.owner) voyage.owner=next.archiveId;
        }
        Naturalist.restoreArchiveAlbum(next,draft,store,parsed.albumComplete);
        const revision=draft.revision<Number.MAX_SAFE_INTEGER-1?draft.revision:0;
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
      const notice='存档已恢复。'+(parsed.albumComplete?'':'已保留本机图册。')+(parsed.storage?'':'已保留本机设置。');
      try {sessionStorage.setItem('lone-sail.import-result',notice);} catch {}
      location.reload();
    }
    return parsed;
  },
  async importFile(file) {
    const status=byId('save-status');
    try {
      if (isVoyagePreview()) throw Error('请在正式航程恢复存档。');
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

// Coastal flotsam stays in chart coordinates as the simulation rebases its origin.
// The tally advances only when the item changes hands at a quay.
const MailboatWater = (() => {
  const sites={};
  for (const [id,dx,dz,name] of [
    ['mirror',-820,460,'云镜海东口'], ['squall',-20000,8000,'风暴海峡东口']
  ]) sites[id]={x:DEPARTURE.x+dx,z:DEPARTURE.z+dz,name,kind:'sounding',id:'mail-search-'+id,R:8,radius:22,
    description:'邮班最后传信的水面。到这里需要再辨认失帆邮艇的位置。'};
  const bowZ=3.18;
  const ropeLength=line=>line==='long'?20:7.5;
  function spawn(route,seed) {
    const water=sites[route], rng=mulberry32(seed), angle=TAU*rng(), range=88+rng()*68;
    const x=water.x+range*Math.sin(angle), z=water.z+range*Math.cos(angle);
    return {x,z,heading:TAU*rng(),vx:0,vz:0,anchorX:x,anchorZ:z,phase:TAU*rng(),time:0,strain:0,overload:0};
  }
  function step(h,dt,{stage,line,snubber=false}) {
    if (!(dt>0)) return {strain:h.strain,parted:false};
    const wind=Waves.windAng;
    if (stage!=='tow') {
      if (h.towed) {
        h.anchorX=h.x; h.anchorZ=h.z; h.towed=false;
        h.vx*=.45; h.vz*=.45;
      }
      // A small hove-to craft swings around its sea anchor; it cannot drift out
      // of a notebook full of sightings while the player is away or reads the chart.
      h.time+=dt;
      const phi=h.phase+h.time*.021, along=3.2*Math.sin(phi), across=2.2*Math.cos(phi*.67);
      const dx=Globe.dx(h.anchorX-h.x)+along*Math.sin(wind)+across*Math.cos(wind);
      const dz=h.anchorZ-h.z+along*Math.cos(wind)-across*Math.sin(wind);
      h.vx+=(.15*dx-h.vx)*-Math.expm1(-dt*.65); h.vz+=(.15*dz-h.vz)*-Math.expm1(-dt*.65);
      h.x+=h.vx*dt; h.z+=h.vz*dt;
      h.heading=angWrap(h.heading+angWrap(wind+.52+.34*Math.sin(phi)-h.heading)*-Math.expm1(-dt*.17));
      h.overload=0; h.strain=0; return {strain:0,parted:false};
    }
    h.towed=true;
    const fx=Math.sin(Boat.heading), fz=Math.cos(Boat.heading), stern=Boat.ship.length*.43;
    const tx=Weather.absX()-fx*stern, tz=Weather.absZ()-fz*stern;
    const dx=Globe.dx(tx-h.x)-bowZ*Math.sin(h.heading), dz=tz-h.z-bowZ*Math.cos(h.heading);
    const span=Math.max(.01,Math.hypot(dx,dz)), nx=dx/span, nz=dz/span;
    // Pay out freely. Haul hand over hand, pausing when a crest loads the line.
    // Old logs have the requested length only, and start at that length.
    const requested=ropeLength(line);
    h.lineOut ??= requested;
    const haul=.75*(1-smooth(.55,.95,h.strain));
    h.lineOut+=clamp(requested-h.lineOut,-haul*dt,2.4*dt);
    const paidFraction=(h.lineOut-ropeLength('short'))/(ropeLength('long')-ropeLength('short'));
    const stretch=Math.max(0,span-h.lineOut);
    const speed=Math.hypot(h.vx,h.vz), windBeam=Math.abs(Math.sin(h.heading-wind));
    const fore=nx*fx+nz*fz, lateral=nx*fz-nz*fx;
    const separating=Boat.u*fore+Boat.v*lateral-Boat.yawRate*stern*lateral-h.vx*nx-h.vz*nz;
    const pull=clamp(stretch*lerp(.93,.62,paidFraction)+clamp(stretch,0,1)*separating*.86,0,6);
    const drag=.18+.064*speed;
    h.vx+=(nx*pull-h.vx*drag)*dt; h.vz+=(nz*pull-h.vz*drag)*dt;
    // The pull on the stern cleat also checks the towing boat and turns her
    // stern toward the load. A light open hull feels this before a frigate does.
    const reaction=Math.min(.23,1800/Math.max(8000,Boat.massKg))*pull*dt;
    Boat.u-=reaction*fore; Boat.v-=reaction*lateral;
    Boat.yawRate+=lateral*reaction/(Boat.ship.length*.30);
    if (pull>.02) h.heading=angWrap(h.heading+clamp(angWrap(Math.atan2(nx,nz)-h.heading),-1,1)*dt*Math.min(.89,pull*.7));
    let nextX=h.x+h.vx*dt, nextZ=h.z+h.vz*dt;
    // Keep the towed hull out of the tug when the line goes slack in a turn.
    const ox=Globe.dx(nextX-Weather.absX()), oz=nextZ-Weather.absZ();
    const longitudinal=ox*fx+oz*fz, transverse=ox*fz-oz*fx;
    const radius=Math.hypot(longitudinal/(stern+2.7),transverse/(Boat.ship.beam*.49+1.05));
    if (radius<1 && radius>.001) {nextX+=ox*(1/radius-1); nextZ+=oz*(1/radius-1);}
    const aground=Islands.chartDepth(nextX,nextZ)>-.95;
    if (aground) {h.vx=0; h.vz=0;} else {h.x=nextX;h.z=nextZ;}
    const snatch=lerp(1,.45,paidFraction)*Math.min(1.8,Waves.Hs)*windBeam*smooth(.7,3.6,speed);
    const sharpTurn=Math.abs(Boat.yawRate)*Math.abs(Boat.u)*lerp(.68,.19,paidFraction);
    const load=(pull/lerp(2.65,3.15,paidFraction)+snatch*.57+sharpTurn)*smooth(0,.48,stretch);
    h.strain+=(load-h.strain)*-Math.expm1(-dt/(snubber?1.55:.72));
    h.overload=clamp(h.overload+dt*(h.strain>1?Math.min(1.7,.58+2*(h.strain-1)):-1.3),0,5);
    return {strain:h.strain,parted:h.overload>=(snubber?3.65:2.9)};
  }
  const lamp=[.36,2.95,1.42], amber=[1,.48,.12];
  let hullMesh,brokenRig,postalRig,crew,lineMesh;
  function build() {
    const b=new MeshBuilder(), wood=[.23,.135,.074], pale=[.68,.61,.41], blue=[.059,.116,.182], ochre=[.68,.24,.035];
    const ship={length:6.8,beam:2.06,depth:.91,sternTaper:.62};
    addFleetHull(b,ship,0,{side:[.24,.14,.076],sideAlt:[.19,.11,.063],bottom:[.081,.065,.048],deck:[.40,.29,.169],deckAlt:wood});
    // An indigo mail awning stays up after the mast has split. Its port eave
    // sags where one stay came undone, while the ridge and after hoop hold.
    for (const z of [-2.28,-.18]) {
      b.cyl([-.81,.57,z],[-.8,1.67,z],.034,.031,7,wood,15);
      b.cyl([.81,.57,z],[.8,1.43,z],.036,.031,7,wood,15);
      b.cyl([-.8,1.67,z],[0,2.03,z],.035,.031,7,wood,15);
      b.cyl([0,2.03,z],[.8,1.43,z],.034,.032,7,wood,15);
    }
    const roof=[], dyes=[];
    for (let i=0;i<=12;i++) {
      const t=i/12,z=-2.44+t*2.43, arc=Math.sin(t*Math.PI), row=[], colors=[];
      for(let j=0;j<=12;j++) {
        const u=(j-6)/6, crown=Math.abs(u);
        row.push([u*.94,2.04-crown*(u>0?.64:.37)-arc*(.08+crown*.12)+.018*Math.cos(u*21),z]);
        colors.push(scale3(blue,1+.13*Math.sin(u*21+arc)+(i===1 || i===11?.37:0)));
      }
      roof.push(row); dyes.push(colors);
    }
    b.grid(roof,dyes,shoreCanvas,false);b.grid(roof,dyes,shoreCanvas,true);
    for(const side of [-1,1]){
      b.cord([[-.8*side,1.55,-2.35],[-.88*side,.85,-2.62]],.019,.55);
      for(const z of [-2.2,-.2]) {
        const x=.96*side;
        b.cord([[.8*side,.70,z+.2],[x,.36,z+.08]],.018,.63);
        b.cyl([x,.37,z+.08],[x,.02,z],.073,.081,8,pale,0,true);
      }
    }
    // Two sealed leather cases stow under the awning. Corner straps and
    // tri-fold flaps remain visible when the survivors go aboard the tug.
    for (const x of [-.35,.33]) {
      b.box(x-.26,.56,-1.8,x+.26,.98,-1.32,[.28,.13,.060],15);
      b.tri([x-.25,.96,-1.318],[x,.74,-1.305],[x+.25,.96,-1.318],[.38,.20,.089],0);
      b.cyl([x,.76,-1.3],[x,.76,-1.27],.047,.047,8,ochre,0,true);
    }
    b.cyl([0,.57,1.1],[.09,3.26,1.23],.105,.065,11,wood,15,true);
    b.cord([[.09,3.18,1.22],[-.40,1.9,.5],[-.88,.65,-.12]],.02,.66);
    b.cyl([.12,3.10,1.23],[.39,3.13,1.45],.024,.019,6,wood,15);
    b.cyl([.36,3.13,1.42],[.36,3.06,1.42],.015,.013,6,wood,15);
    b.cyl([.36,2.82,1.42],[.36,2.88,1.42],.078,.125,10,wood,15,true);
    b.cyl([.36,2.88,1.42],[.36,3.02,1.42],.125,.105,10,ochre,3,true);
    b.cyl([.36,3.02,1.42],[.36,3.07,1.42],.125,.075,10,wood,15,true);
    const damaged=new MeshBuilder(), repaired=new MeshBuilder();
    damaged.cyl([.07,3.15,1.21],[.94,3.89,1.61],.075,.041,9,wood,15,true);
    damaged.cyl([-.62,2.93,1.01],[1.49,3.72,1.88],.039,.029,7,wood,15,true);
    // Ragged canvas hangs off a tilted spar. Each cut has its own free leech;
    // uneven cloth weight curls the yarns away from the neighbouring piece.
    for(const [start,width,drop] of [[0,.45,.9],[.46,.34,1.25],[.82,.18,.56]]) {
      const rows=[], tint=[];
      for(let i=0;i<=6;i++){
        const u=i/6,t=start+u*width,row=[],color=[];
        const depth=drop*(.63+.27*Math.sin(t*12+.7)+.22*Math.sin(i*5));
        for(let j=0;j<=4;j++){
          const f=j/4;
          row.push([-.62+2.11*t+.11*f+.06*f*Math.sin(12*t),2.93+.79*t-depth*f,
            1.01+.87*t+.24*f+.08*Math.sin(7*u+2*f)*f]);
          color.push(scale3(pale,.77+.15*Math.cos(7*u+2*f)+(j===4?.07:0)));
        }
        rows.push(row);tint.push(color);
      }
      damaged.grid(rows,tint,0,false); damaged.grid(rows,tint,0,true);
    }
    repaired.cyl([.09,3.21,1.23],[0,5.65,1.27],.067,.032,11,wood,15,true);
    repaired.cyl([0,4.8,1.40],[.12,5.53,-1.38],.046,.023,8,wood,15,true);
    // A diagonal seam follows the cut of the cloth. Split each cell along the
    // same bias so the red and unbleached panels meet at a common sail edge.
    const cut=22, sail=[];
    for(let i=0;i<=cut;i++){
      const u=i/cut, row=[];
      for(let j=0;j<=cut;j++){
        const v=j/cut, su=Math.sin(u*Math.PI), sv=Math.sin(v*Math.PI);
        const du=[.14+.44*Math.PI*Math.cos(Math.PI*u)*sv,.73-.13*v,-2.78-.34*v];
        const dv=[.44*Math.PI*su*Math.cos(Math.PI*v),-3.02-.13*u,-.34*u];
        row.push({p:[.04+.14*u+.44*su*sv,lerp(4.8+.73*u,1.78+.60*u,v),1.4-u*(2.78+.34*v)],
          n:norm3(cross3(du,dv)), tone:.94+.024*Math.cos(25*u+.6*v)+.020*Math.cos(16*v-u)});
      }
      sail.push(row);
    }
    const red=[.40,.105,.068];
    for(let i=0;i<cut;i++) for(let j=0;j<cut;j++){
      const a=sail[i][j], b=sail[i+1][j], c=sail[i+1][j+1], d=sail[i][j+1];
      for(const [vertices,corner] of [[[a,b,d],i+j>=35],[[d,b,c],i+j+1>=35]]){
        const colour=i===0||corner?red:pale;
        const points=vertices.map(v=>v.p), normals=vertices.map(v=>v.n), tint=vertices.map(v=>scale3(colour,v.tone));
        repaired.tri(...points,tint,shoreCanvas,normals);
        repaired.tri(...points.reverse(),tint.reverse(),shoreCanvas,normals.reverse().map(n=>scale3(n,-1)));
      }
    }
    repaired.cord([[0,5.62,1.27],[-.44,3.03,2.26],[-.50,.82,2.86]],.015,.6);
    brokenRig=damaged.build();postalRig=repaired.build();
    const satchel=new MeshBuilder();
    satchel.box(-.42,0,-.33,.42,.35,.35,[.33,.16,.061],15);
    const grip=[.23,.72,.30], {sleeve}=addSeatedHelmsman(satchel,0,.36,0,satchel,grip,[.22,.72,.42]);
    satchel.box(.13,.41,.13,.39,.69,.35,ochre,7);
    sleeve.pose(0,M4.ident()); crew={body:satchel.build(),sleeve};
    hullMesh=b.build();
    const rope=new MeshBuilder();
    rope.cyl([0,0,0],[0,0,1],.041,.041,7,[.66,.44,.20],0);
    lineMesh=rope.build();
  }
  function drawMesh(P,mesh,model) {
    setU(P,'uModel',model); gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  }
  function drawCrew(P,model) {
    drawMesh(P,crew.body,model);
    gl.bindVertexArray(crew.sleeve.vao); gl.drawElements(gl.TRIANGLES,crew.sleeve.count,gl.UNSIGNED_SHORT,0);
  }
  function drawLine(P,a,b,slack) {
    let from=a;
    for(let i=1;i<=7;i++){
      const t=i/7,x=lerp(a[0],b[0],t),z=lerp(a[2],b[2],t);
      const y=Math.max(Waves.height(x,z)-.08,lerp(a[1],b[1],t)-slack*4*t*(1-t));
      const to=i===7?b:[x,y,z], dx=to[0]-from[0],dy=to[1]-from[1],dz=to[2]-from[2];
      const length=Math.hypot(dx,dy,dz);
      if(length>.001){
        const model=M4.trs(from,Math.atan2(dx,dz),-Math.atan2(dy,Math.hypot(dx,dz)),0);
        for(let k=8;k<=10;k++)model[k]*=length;
        drawMesh(P,lineMesh,model);
      }
      from=to;
    }
  }
  function draw(P,vp,eye,t) {
    if (!t?.hull || t.rest) return;
    const h=t.hull,x=Globe.dx(h.x-Waves.originX),z=h.z-Waves.originZ;
    const packet=t.stage==='packet';
    const seen=Math.hypot(x-eye[0],z-eye[2])<750 && inView(vp,x,z,8,11);
    if (!seen && (t.stage==='search' || packet)) return;
    if (!hullMesh) build();
    if (!packet && t.stage!=='search' && Math.hypot(Boat.x-eye[0],Boat.z-eye[2])<130) {
      const seatZ=Boat.ship.length*.20;
      const aboard=M4.trs([Boat.ship.hullOffset || -Boat.ship.beam*.21,fleetDeck(Boat.ship,seatZ),seatZ],.7,0,0);
      drawCrew(P,M4.mul(Boat.model,aboard));
    }
    if (!seen) return;
    const sn=Math.sin(h.heading),cs=Math.cos(h.heading);
    const bow=Waves.height(x+3*sn,z+3*cs), stern=Waves.height(x-3*sn,z-3*cs);
    const port=Waves.height(x+cs,z-sn),star=Waves.height(x-cs,z+sn);
    const model=M4.trs([x,(bow+stern+port+star)*.25-.13,z],h.heading,
      clamp(Math.atan2(stern-bow,6),-.42,.42),clamp(Math.atan2(port-star,2)+.065,-.45,.45));
    const p=M4.xform(model,lamp), beat=(S.simT+(h.phase || 0))%3.6;
    const intensity=t.stage==='search'?(beat<.35 || beat>.59 && beat<.99?1.35:.08):.25+.45*S.lanternOn;
    setU(P,'uLanternPos',p); setU(P,'uLanternOn',intensity); setU(P,'uLanternCol',amber);
    drawMesh(P,hullMesh,model);
    drawMesh(P,packet?postalRig:brokenRig,model);
    if((packet || t.stage==='search') && Math.hypot(x-eye[0],z-eye[2])<140)
      drawCrew(P,M4.mul(model,M4.trs([.33,.57,.29],.7,0,0)));
    if(t.stage==='tow') {
      const sternZ=-Boat.ship.length*.43, a=M4.xform(Boat.model,[0,fleetDeck(Boat.ship,sternZ),sternZ]);
      const b=M4.xform(model,[0,.80,bowZ]);
      const gap=Math.hypot(a[0]-b[0],a[2]-b[2]);
      drawLine(P,a,b,.10+.13*Math.max(0,(h.lineOut ?? ropeLength(t.line))-gap));
    }
    return {vessel:true,p,colour:amber,intensity};
  }
  function drawPacket(P,vp,eye,hull) {
    return draw(P,vp,eye,{hull,stage:'packet'});
  }
  return {site:id=>sites[id],ropeLength,spawn,step,draw,drawPacket};
})();
