import { byId, closeDeckTools, confirmAction, officeIcon } from '../ui/dom.js';
import { canvas } from '../render/context.js';
import { SeaRegions } from '../world/geography.js';
import { M4 } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Shipyard } from '../vessels/shipyard.js';
import { Weather } from '../world/weather.js';
import { Boat } from '../vessels/sailing.js';
import { Birds } from '../wildlife/seabirds.js';
import { Whales } from '../wildlife/whales.js';
import { SeaTurtle } from '../wildlife/sea-turtle.js';
import { DriftLantern } from '../world/drift-lantern.js';
import { VoyageEncounters } from '../world/voyage-encounters.js';
import { Cam } from '../voyage/camera.js';
import { Cabin } from '../voyage/cabin.js';
import { TempleView, bearingDeg, compassPoint } from '../navigation/chart.js';
import { cancelSailingButtons, shipClock } from '../input/helm.js';
import { VoyageLog } from './voyage-log.js';
import { VoyageJournal } from './voyage-journal.js';
import { UI } from '../ui/hud.js';
import { Fishing } from '../fishing/angling.js';
import { FishingHUD } from '../fishing/catch-journal.js';
import { S } from '../voyage/simulation.js';
import { Ledger } from '../storage/ledger.js';
import { PortOffice } from '../harbour/port-office.js';
import { render, rendererReady } from '../render/coordinator.js';

/* ---------- field observations ---------- */
const Naturalist = {
  active:false, zoom:1, saving:false, lastSighting:null, feedback:'', feedbackUntil:0, capacity:8,
  fresh() { return {photos:[],discoveries:[]}; },
  validateDiscoveries(discoveries) {
    const ids=new Set();
    if (discoveries.length>64) throw Error('海上发现记录过多。');
    for (const discovery of discoveries) {
      const {id,water,clock}=discovery || {};
      if (typeof id!=='string' || !/^[a-z0-9-]{1,48}$/.test(id) || ids.has(id) ||
          typeof water!=='string' || !water || water.length>32 ||
          typeof clock!=='string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock))
        throw Error('海上发现记录格式无效。');
      ids.add(id);
    }
  },
  // Old saves embed photographs in captain. Move each image on the next successful
  // ledger write, in the same transaction as its metadata.
  storeImages(journal,store) {
    for (const entry of journal?.photos || []) {
      if (entry.id && typeof entry.image==='string') {
        store.put(entry.image,'photo:'+entry.id); delete entry.image;
      }
    }
  },
  async readImage(entry,store) {
    if (entry.image) return entry.image;
    store ??= Ledger.transaction().objectStore('accounts');
    const req=store.get('photo:'+entry.id);
    return new Promise((resolve,reject)=>{
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
    });
  },
  // Backups carry the JPEGs inline. Normal checkpoints keep them in separate rows.
  async attachArchiveImages(journal,store) {
    await Promise.all(journal.photos.map(async entry=>{
      if (entry && !entry.image) entry.image=await this.readImage(entry,store);
    }));
    this.validateArchiveAlbum(journal,2);
  },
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
        try { jpeg=atob(photo.image.slice(prefix.length)); } catch {}
      }
      if (!jpeg.startsWith('\xff\xd8\xff') || !jpeg.endsWith('\xff\xd9')) throw Error('备份的图册原图不是完整的 JPEG。');
    }
    return complete;
  },
  async verifyArchiveImages(journal) {
    for (const photo of journal.photos) {
      const image=new Image();
      image.src=photo.image;
      try { await image.decode(); }
      catch { throw Error('备份的图册原图无法读取。'); }
    }
  },
  restoreArchiveAlbum(next,current,store,complete) {
    if (!complete) {
      next.journal.photos=current.journal.photos;
      return;
    }
    const incoming=new Set(next.journal.photos.map(photo=>photo.id));
    for (const photo of current.journal.photos) {
      if (!incoming.has(photo.id)) store.delete('photo:'+photo.id);
    }
  },
  open() {
    if (Fishing.phase!=='off') { UI.toast('先收竿，再举起望远镜。'); return; }
    Cabin.close();
    this.opener=byId('port-office').open ? byId('port-open') : document.activeElement;
    byId('port-office')?.close();
    if (TempleView.active) TempleView.toggle();
    this.active=true; this.zoom=1; this.lastSighting=null; this.feedback='';
    closeDeckTools(); cancelSailingButtons();
    UI.hidden=false; byId('hud').classList.remove('hud-hidden'); byId('hud').classList.add('observing');
    byId('nature-camera').hidden=false; byId('nature-zoom').lastElementChild.textContent='1×';
    Cam.update(0); this.update(); byId('nature-shutter').focus();
  },
  close() {
    const hadFocus=byId('nature-camera').contains(document.activeElement);
    this.active=false; byId('hud').classList.remove('observing'); byId('nature-camera').hidden=true;
    if (hadFocus) {
      const opener=this.opener;
      (opener && opener!==document.body && opener.getClientRects().length ? opener : canvas).focus({preventScroll:true});
    }
    this.opener=null; Cam.update(0);
  },
  update() {
    if (Fishing.phase!=='off' || TempleView.active) { this.close(); return; }
    byId('nature-water').textContent=SeaRegions.at(Weather.absX(),Weather.absZ())?.name || '公海';
    byId('nature-clock').textContent=shipClock();
    const nearby=Whales.list.find(w=>w.breath && w.breath.age<2.4 && Math.hypot(w.x-Boat.x,w.z-Boat.z)<220);
    if (nearby) {
      const from=compassPoint(bearingDeg(Math.atan2(Boat.x-nearby.x,nearby.z-Boat.z)));
      const toward=compassPoint(bearingDeg(-nearby.heading));
      this.lastSighting={time:S.t, note:from+'面传来鲸息，鲸正向'+toward+'游。'};
    }
    let text=VoyageEncounters.cameraClue() || SeaTurtle.cameraClue() || '拖动环视，寻找上浮的鲸或低飞的海鸟。';
    if (VoyageEncounters.active?.id!==DriftLantern.id && this.lastSighting && S.t-this.lastSighting.time<42) {
      text=this.lastSighting.note+(S.t-this.lastSighting.time>4?' 留意前方下一次浮头。':'');
    }
    const note=this.feedback && S.t<this.feedbackUntil ? this.feedback : text;
    if (byId('nature-trace').textContent!==note) byId('nature-trace').textContent=note;
  },
  report(text) {
    this.feedback=text; this.feedbackUntil=S.t+5;
    byId('nature-trace').textContent=text;
  },
  subject() {
    let best=null;
    const vp=Cam.vp, flock=[];
    function consider(omit,title,p,span,encounter) {
      const depth=vp[3]*p[0]+vp[7]*p[1]+vp[11]*p[2]+vp[15];
      if (depth<1 || depth>280) return;
      const q=M4.xform(vp,p), x=q[0]/depth, y=q[1]/depth;
      const size=.5*vpixel*span/(Math.tan(Cam.fov/2)*depth);
      if (Math.abs(x)>.96 || Math.abs(y)>.92 || size<7) return;
      const score=Math.hypot(x,y)-Math.min(size,90)/240;
      const patch={omit,title,x,y,size,score,encounter};
      if (omit===Birds) flock.push(patch);
      if (!best || score<best.score) best=patch;
    }
    const vpixel=canvas.height*Math.min(1,720/Math.max(canvas.width,canvas.height));
    for (const w of Whales.list) {
      const b=w.breath;
      const encounter=VoyageEncounters.sighting(w);
      if (b && b.age>.18 && b.age<2.85) consider(b,'鲸息',[b.p[0],b.p[1]+1.6,b.p[2]],4,encounter);
      if (w.state==='surface' || w.state==='fluke' || w.state==='breach') {
        const fluke=w.state==='fluke';
        const p=M4.xform(w.model,fluke?[0,.15,-8.4]:[0,1.35,-.8]);
        if (p[1]>Waves.height(p[0],p[2])-.12) {
          const title=fluke?'鲸尾入水':w.state==='breach'?'鲸跃':'鲸背出水';
          if (!b || b.age>=2.85 || best?.omit!==b) consider(w,title,p,fluke?6:12,encounter);
        }
      }
    }
    for (const b of Birds.list) consider(Birds,'海鸟掠空',b.p,b.span);
    const turtle=SeaTurtle.sighting();
    if (turtle) consider(SeaTurtle,'绿海龟换气',turtle,1.2);
    const lantern=VoyageEncounters.active;
    if (lantern?.id===DriftLantern.id) {
      const light=DriftLantern.sighting(lantern);
      if (light) consider(lantern,DriftLantern.name,light,2.5,lantern.id);
    }
    return best && {omit:best.omit,title:best.title,encounter:best.encounter,patches:best.omit===Birds ? flock : [best]};
  },
  async capture() {
    if (!rendererReady || !this.active || this.saving || Fishing.phase!=='off' || TempleView.active) return;
    const subject=this.subject();
    if (!subject) { this.report('望远镜里没有可记下的发现，转个方向或调高倍率试试。'); return; }
    this.saving=true; byId('nature-shutter').disabled=true;
    try {
      const picture=document.createElement('canvas'), scale=Math.min(1,720/Math.max(canvas.width,canvas.height));
      picture.width=Math.max(1,Math.round(canvas.width*scale)); picture.height=Math.max(1,Math.round(canvas.height*scale));
      const ctx=picture.getContext('2d',{willReadFrequently:true}), w=picture.width,h=picture.height;
      // The renderer draws the flock as one mesh. Compare each framed bird's own
      // patch against that same masked frame, including birds away from the centre.
      const patches=subject.patches.map(p=>{
        const radius=Math.max(8,Math.ceil(p.size*.68)), cx=Math.round((1+p.x)*w*.5), cy=Math.round((1-p.y)*h*.5);
        const x=Math.max(0,cx-radius), y=Math.max(0,cy-radius);
        return [x,y,Math.min(w,cx+radius)-x,Math.min(h,cy+radius)-y];
      });
      render(subject.omit); ctx.drawImage(canvas,0,0,w,h);
      const masked=patches.map(rect=>ctx.getImageData(...rect).data);
      render(); ctx.drawImage(canvas,0,0,w,h);
      const visible=patches.some((rect,index)=>{
        const shot=ctx.getImageData(...rect).data, without=masked[index];
        let pixels=0;
        for (let i=0;i<without.length;i+=4) {
          const delta=Math.max(Math.abs(shot[i]-without[i]),Math.abs(shot[i+1]-without[i+1]),Math.abs(shot[i+2]-without[i+2]));
          if (delta>=8 && ++pixels>=8) return true;
        }
        return false;
      });
      if (!visible) { this.report('船帆或山影挡住了，换个方向再看。'); return; }
      const photo={id:crypto.getRandomValues(new Uint32Array(4)).join('-'),title:subject.title,
        ...VoyageLog.position(),ship:Shipyard.displayName(Boat.ship),image:picture.toDataURL('image/jpeg',.82)};
      const observation=VoyageLog.photoEvent(photo);
      const discovered=await Ledger.change(draft=>{
        if (draft.journal.photos.length>=this.capacity) throw new Error('图册已满，请先移除一条记录。');
        draft.journal.photos.unshift(photo);
        VoyageLog.merge(draft.logbook,observation);
        const id=subject.encounter;
        if (!id || draft.journal.discoveries.some(entry=>entry.id===id)) return false;
        draft.journal.discoveries.push({id,water:photo.water,clock:photo.clock});
        return true;
      });
      this.report(discovered ? '记下了海上发现 · '+VoyageEncounters.names[subject.encounter] :
        '已收入手记 · '+photo.title+' · '+photo.clock);
    } catch(error) { this.report(error.message || '记录未能保存。'); }
    finally { this.saving=false; byId('nature-shutter').disabled=false; }
  },
  render(root) {
    const photos=Ledger.state.journal.photos;
    const make=(tag,className,text)=>{
      const el=document.createElement(tag);
      if (className) el.className=className;
      if (text) el.textContent=text;
      return el;
    };
    const action=(icon,label,click)=>{
      const button=make('button','nature-action');
      button.type='button'; button.append(officeIcon(icon),label); button.onclick=click;
      return button;
    };
    const head=make('div','nature-head'), names=make('div');
    names.append(make('h3','','航海图册'),make('span','nature-count',photos.length+' / '+this.capacity+' 张'));
    const start=action('zoom',Fishing.phase==='off'?'举起望远镜':'先收竿再观察',()=>this.open());
    start.id='nature-open'; start.disabled=Fishing.phase!=='off'; head.append(names,start);
    const waters=action('map','海图上标记观鲸水域',()=>{
      UI.locateOnChart(SeaRegions.places.find(sea=>sea.id==='lantern-gyre'));
    });
    const gallery=make('div','nature-album');
    for (const entry of photos) {
      const figure=make('figure'), img=make('img'), caption=make('figcaption'), text=make('div'), meta=make('div','nature-meta');
      img.alt=entry.title;
      this.readImage(entry).then(src=>{if (src) img.src=src;}).catch(e=>{img.alt=entry.title+'（读取失败）'; console.error(e);});
      for (const [icon,label] of [['compass',entry.water],['clock',entry.clock]]) {
        const mark=make('span'); mark.append(officeIcon(icon),label); meta.append(mark);
      }
      text.append(make('strong','',entry.title),meta);
      const remove=make('button','nature-remove'); remove.type='button';
      remove.append(officeIcon('trash')); remove.title='移除记录'; remove.setAttribute('aria-label','移除记录 · '+entry.title);
      remove.onclick=async ()=>{
        if (!await confirmAction('移除记录','从图册中移除「'+entry.title+'」？','移除')) return;
        try { await Ledger.change((d,store)=>{
          d.journal.photos=d.journal.photos.filter(photo=>photo.id!==entry.id); store.delete('photo:'+entry.id);
        }); }
        catch(error) { UI.toast(error.message); }
      };
      const postcard=action('post','明信片',()=>{
        VoyageJournal.photo=entry;
        PortOffice.visit('postcard');
      });
      postcard.setAttribute('aria-label','制作明信片 · '+entry.title);
      const controls=make('div','nature-photo-controls');
      controls.append(postcard,remove);
      caption.append(text,controls); figure.append(img,caption); gallery.append(figure);
    }
    const index=make('div','nature-index');
    if (!photos.length) {
      const site=make('section','nature-site'), image=make('div','nature-site-image'), copy=make('div','nature-site-copy');
      image.setAttribute('aria-hidden','true');
      copy.append(make('small','','观鲸海域'),make('strong','','南回海盆'),
        make('p','','循着鲸息举镜观察，等鲸背浮出或鲸尾入水时把所见记入图册。'),waters);
      site.append(image,copy); root.replaceChildren(head,site,index);
    } else {
      index.append(waters);
      root.replaceChildren(head,gallery,index);
    }
    if (Ledger.state.journal.discoveries.length) {
      const discoveries=make('section','nature-discoveries'), list=make('ul');
      for (const entry of Ledger.state.journal.discoveries) {
        const row=make('li');
        row.append(make('strong','',VoyageEncounters.names[entry.id] || '海上发现'),
          make('span','',entry.water+' · '+entry.clock));
        list.append(row);
      }
      discoveries.append(make('h3','','海上发现'),list);
      root.insertBefore(discoveries,head.nextSibling);
    }
    index.prepend(action('book','航海日志',()=>PortOffice.visit('voyages')));
    index.append(action('book','翻阅鱼类图鉴',()=>FishingHUD.openBook(false)));
  }
};
byId('nature-shutter').onclick=()=>Naturalist.capture();
byId('nature-stow').onclick=()=>Naturalist.close();
byId('nature-zoom').onclick=()=>{
  Naturalist.zoom=Naturalist.zoom%3+1; byId('nature-zoom').lastElementChild.textContent=Naturalist.zoom+'×'; Cam.update(0);
};

export { Naturalist };
