import { UI } from '../voyage/aboard.js';
import { Activity } from '../voyage/activity.js';
import { albumRecord } from '../storage/account-records.js';
import { randomId } from '../core/voyage-random.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, closeDeckTools, confirmAction, officeIcon, toast } from '../ui/dom.js';
import { canvas } from '../render/context.js';
import { SeaRegions } from '../world/geography.js';
import { M4, bearingDeg } from '../core/math.js';
import { CompassTape } from '../ui/compass-tape.js';
import { Waves } from '../world/waves.js';
import { Shipyard } from '../vessels/shipyard.js';
import { Weather } from '../world/weather.js';
import { Birds } from '../wildlife/seabirds.js';
import { Fish } from '../wildlife/flying-fish.js';
import { seaEncounterText } from '../world/sea-encounter-text.js';
import { FLUKES, bodyPoint } from '../wildlife/whale-body.js';
import { Whales } from '../wildlife/whales.js';
import { SeaTurtle } from '../wildlife/sea-turtle.js';
import { DriftLantern } from '../world/drift-lantern.js';
import { VoyageEncounters } from '../world/voyage-encounters.js';
import { Cam } from '../voyage/camera.js';
import { Cabin } from '../voyage/cabin.js';
import { TempleView } from '../voyage/temple-view.js';
import { cancelSailingButtons, shipClock } from '../input/helm.js';
import { VoyageLog } from './voyage-log.js';
import { journalText, recordedShip, savedSightingTitle, savedWaterName, sightingTitle, voyageWaterText } from './text.js';
import { VoyageJournal } from './voyage-journal.js';
import { Fishing } from '../fishing/angling.js';
import { FishingHUD } from '../fishing/catch-journal.js';
import { S } from '../voyage/state.js';
import { Ledger } from '../storage/ledger.js';
import { PortOffice } from '../harbour/port-office.js';
import { render, rendererReady } from '../render/coordinator.js';

/* ---------- field observations ---------- */
const Naturalist = {
  get active() { return Activity.naturalist; }, set active(value) { Activity.naturalist=value; },
  zoom:1, saving:false, lastSighting:null, feedback:'', feedbackUntil:0,
  ...albumRecord,
  async readImage(entry,store) {
    store ??= Ledger.transaction().objectStore('accounts');
    const req=store.get('photo:'+entry.id);
    return new Promise((resolve,reject)=>{
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
    });
  },
  // Backups carry the JPEGs inline. Normal checkpoints keep them in separate rows.
  async attachArchiveImages(journal,store) {
    await Promise.all(journal.photos.map(async entry=>{
      entry.image=await this.readImage(entry,store);
    }));
    this.validateArchiveAlbum(journal);
  },
  async verifyArchiveImages(journal) {
    for (const photo of journal.photos) {
      const image=new Image();
      image.src=photo.image;
      try { await image.decode(); }
      catch { throw Error(journalText('backupPhotoUnreadable')); }
    }
  },
  restoreArchiveAlbum(next,current,store) {
    const incoming=new Set(next.journal.photos.map(photo=>photo.id));
    for (const photo of current.journal.photos) {
      if (!incoming.has(photo.id)) store.delete('photo:'+photo.id);
    }
  },
  open() {
    if (Fishing.phase!=='off') { toast(journalText('stowRod')); return; }
    Cabin.close();
    this.opener=byId('port-office').open ? byId('port-open') : document.activeElement;
    byId('port-office')?.close();
    if (TempleView.active) TempleView.toggle();
    const [x,y,z]=Cam.dir;
    this.bearing=Math.atan2(x,z)-Cam.yawOff;
    this.elevation=Math.atan2(y,Math.hypot(x,z))+(Cam.mode===2?-1:1)*Cam.pitch;
    this.active=true; this.zoom=1; this.lastSighting=null; this.lastBearing=null; this.feedback='';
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
    byId('nature-water').textContent=voyageWaterText(SeaRegions.at(Weather.absX(),Weather.absZ())?.name || savedWaterName);
    byId('nature-clock').textContent=shipClock();
    const nearby=Whales.list.find(w=>!w.pod && w.breath && w.breath.age<2.4 && Math.hypot(w.x-Boat.x,w.z-Boat.z)<220);
    if (nearby) {
      const from=bearingDeg(Math.atan2(Boat.x-nearby.x,nearby.z-Boat.z));
      const toward=bearingDeg(-nearby.heading);
      this.lastSighting={time:S.t,from,toward};
    }
    let text=VoyageEncounters.cameraClue() || SeaTurtle.cameraClue() || journalText('lookForWildlife');
    if (VoyageEncounters.active?.id!==DriftLantern.id && this.lastSighting && S.t-this.lastSighting.time<42) {
      const {from,toward,time}=this.lastSighting;
      text=journalText('whaleBearing',{from:CompassTape.direction(from),toward:CompassTape.direction(toward)});
      if (S.t-time>4) text+=' '+journalText('watchForNextBreath');
    }
    const seen=this.subject();
    if (seen) this.lastBearing={title:seen.title,angle:seen.angle,at:S.t};
    else if (this.lastBearing && S.t-this.lastBearing.at<15) {
      const {title,angle}=this.lastBearing;
      text=journalText('lastBearing',{title:sightingTitle(title),direction:CompassTape.direction(angle),bearing:Math.round(angle)%360});
    }
    const note=this.feedback && S.t<this.feedbackUntil ? this.feedback : text;
    if (byId('nature-trace').textContent!==note) byId('nature-trace').textContent=note;
  },
  report(text) {
    this.feedback=text; this.feedbackUntil=S.t+5;
    byId('nature-trace').textContent=text;
  },
  subject(miss={}) {
    let best=null, nearest=Infinity;
    const vp=Cam.vp, flock=[];
    function consider(omit,title,p,span,encounter) {
      const depth=vp[3]*p[0]+vp[7]*p[1]+vp[11]*p[2]+vp[15];
      if (depth<1 || depth>280) {
        if (encounter && depth<0) miss.hint ??= journalText('turnBehind');
        return;
      }
      const q=M4.xform(vp,p), x=q[0]/depth, y=q[1]/depth;
      const size=.5*vpixel*span/(Math.tan(Cam.fov/2)*depth);
      if (Math.abs(x)>.96 || Math.abs(y)>.92 || size<7) {
        // For a flock, guide the lens towards the bird nearest the centre.
        const offset=Math.hypot(x,y);
        if (encounter && offset<nearest) {
          nearest=offset;
          if (Math.abs(x)>.96) miss.hint=x<0?journalText('lookLeft'):journalText('lookRight');
          else if (Math.abs(y)>.92) miss.hint=y<0?journalText('lookDown'):journalText('lookUp');
          else miss.hint=Naturalist.zoom<3?journalText('zoomSubject'):journalText('approachSubject');
        }
        return;
      }
      const score=Math.hypot(x,y)-Math.min(size,90)/240;
      const patch={omit,title,x,y,size,score,encounter,angle:bearingDeg(Math.atan2(Boat.x-p[0],p[2]-Boat.z))};
      if (omit===Birds) flock.push(patch);
      if (!best || score<best.score) best=patch;
    }
    const vpixel=canvas.height*Math.min(1,720/Math.max(canvas.width,canvas.height));
    for (const w of Whales.list) {
      const b=w.breath;
      const encounter=VoyageEncounters.sighting(w);
      if (b && b.age>.18 && b.age<2.85) consider(b,savedSightingTitle('sightingWhaleSpout'),[b.p[0],b.p[1]+1.6,b.p[2]],4,encounter);
      if (w.state==='surface' || w.state==='fluke' || w.state==='breach') {
        const fluke=w.state==='fluke';
        const p=bodyPoint(w,fluke?FLUKES:[0,1.4,-.8]);
        if (p[1]>Waves.height(p[0],p[2])-.12) {
          const title=fluke?savedSightingTitle('sightingWhaleFluke'):w.state==='breach'?savedSightingTitle('sightingWhaleBreach'):savedSightingTitle('sightingWhaleBack');
          if (!b || b.age>=2.85 || best?.omit!==b) consider(w,title,p,fluke?6:12,encounter);
        }
      }
    }
    for (const b of Birds.list) {
      const sighting=VoyageEncounters.sightingObject(b);
      consider(Birds,sighting?seaEncounterText[sighting].name:savedSightingTitle('sightingSeabird'),b.p,b.span,sighting);
    }
    for (const fish of VoyageEncounters.active?.fish || []) {
      const sighting=VoyageEncounters.sightingObject(fish);
      if(sighting && Fish.list.includes(fish)) consider(Fish,seaEncounterText[sighting].name,fish.p,fish.scale*.8,sighting);
    }
    const encounter=VoyageEncounters.active;
    for (const d of encounter?.pod?.animals || []) {
      if (d.clearance>-.12) consider(d,seaEncounterText[encounter.id].name,d.p,2.3,encounter.id);
    }
    const turtle=SeaTurtle.sighting();
    if (turtle) consider(SeaTurtle,savedSightingTitle('sightingTurtle'),turtle,1.2);
    const lantern=VoyageEncounters.active;
    if (lantern?.id===DriftLantern.id) {
      const light=DriftLantern.sighting(lantern);
      if (light) consider(lantern,DriftLantern.name,light,2.5,lantern.id);
    }
    return best && {angle:best.angle,omit:best.omit,title:best.title,encounter:best.encounter,
      patches:best.omit===Birds && !best.encounter ? flock : [best]};
  },
  async capture() {
    if (!rendererReady || !this.active || this.saving || Fishing.phase!=='off' || TempleView.active) return;
    const miss={}, subject=this.subject(miss);
    if (!subject) {
      const event=VoyageEncounters.active;
      if (!miss.hint && VoyageEncounters.cameraClue()) {
        if (event.pod) miss.hint=journalText('waitDolphin');
        else if (event.fish) miss.hint=journalText('waitFlyingFish');
        else if (event.whale) miss.hint=journalText('waitWhale');
        else if (event.id===DriftLantern.id) miss.hint=journalText('distantLantern');
      }
      this.report(miss.hint || journalText('nothingToRecord'));
      return;
    }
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
      if (!visible) { this.report(journalText('viewBlocked')); return; }
      const photo={id:randomId(4),title:subject.title,
        ...VoyageLog.position(),...recordedShip(Boat.ship,Shipyard.fit(Boat.ship.id).name),image:picture.toDataURL('image/jpeg',.82)};
      const observation=VoyageLog.photoEvent(photo);
      const discovered=await Ledger.change(draft=>{
        if (draft.journal.photos.length>=this.capacity) throw new Error(journalText('albumFull'));
        draft.journal.photos.unshift(photo);
        VoyageLog.merge(draft.logbook,observation);
        const id=subject.encounter;
        if (!id || draft.journal.discoveries.some(entry=>entry.id===id)) return false;
        draft.journal.discoveries.push({id,water:photo.water,clock:photo.clock});
        return true;
      });
      this.report(discovered
        ? journalText('firstEncounter',{name:VoyageEncounters.names[subject.encounter]})
        : journalText('addedSighting',{title:sightingTitle(photo.title),clock:photo.clock}));
    } catch(error) { this.report(error.message || journalText('sightingSaveFailed')); }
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
    names.append(make('h3','',journalText('album')),make('span','nature-count',journalText('albumCount',{count:photos.length,capacity:this.capacity})));
    const start=action('zoom',journalText(Fishing.phase==='off' ? 'raiseSpyglass' : 'rodForSpyglass'),()=>this.open());
    start.id='nature-open'; start.disabled=Fishing.phase!=='off'; head.append(names,start);
    const waters=action('map',journalText('whaleMarker'),()=>{
      UI.locateOnChart(SeaRegions.places.find(sea=>sea.id==='lantern-gyre'));
    });
    const gallery=make('div','nature-album');
    for (const entry of photos) {
      const figure=make('figure'), img=make('img'), caption=make('figcaption'), text=make('div'), meta=make('div','nature-meta');
      const title=sightingTitle(entry.title);
      img.alt=title;
      this.readImage(entry).then(src=>{if (src) img.src=src;}).catch(e=>{img.alt=journalText('imageLoadFailed',{title}); console.error(e);});
      for (const [icon,label] of [['compass',voyageWaterText(entry.water)],['clock',entry.clock]]) {
        const mark=make('span'); mark.append(officeIcon(icon),label); meta.append(mark);
      }
      text.append(make('strong','',title),meta);
      const remove=make('button','nature-remove'); remove.type='button';
      remove.append(officeIcon('trash')); remove.title=journalText('removeEntry'); remove.setAttribute('aria-label',journalText('removeEntryLabel',{title}));
      remove.onclick=async ()=>{
        if (!await confirmAction(journalText('removeEntry'),journalText('removePrompt',{title}),journalText('remove'))) return;
        try { await Ledger.change((d,store)=>{
          d.journal.photos=d.journal.photos.filter(photo=>photo.id!==entry.id); store.delete('photo:'+entry.id);
        }); }
        catch(error) { toast(error.message); }
      };
      const postcard=action('post',journalText('postcard'),()=>{
        VoyageJournal.photo=entry;
        PortOffice.visit('postcard');
      });
      postcard.setAttribute('aria-label',journalText('postcardLabel',{title}));
      const controls=make('div','nature-photo-controls');
      controls.append(postcard,remove);
      caption.append(text,controls); figure.append(img,caption); gallery.append(figure);
    }
    const index=make('div','nature-index');
    if (!photos.length) {
      const site=make('section','nature-site'), image=make('div','nature-site-image'), copy=make('div','nature-site-copy');
      image.setAttribute('aria-hidden','true');
      copy.append(make('small','',journalText('whaleWaters')),make('strong','',journalText('whalingBasin')),
        make('p','',journalText('whaleGuide')),waters);
      site.append(image,copy); root.replaceChildren(head,make('p','',journalText('emptyAlbum')),site,index);
    } else {
      index.append(waters);
      root.replaceChildren(head,gallery,index);
    }
    if (Ledger.state.journal.discoveries.length) {
      const discoveries=make('section','nature-discoveries'), list=make('ul');
      for (const entry of Ledger.state.journal.discoveries) {
        const row=make('li');
        row.append(make('strong','',VoyageEncounters.names[entry.id] || journalText('discovery')),
          make('span','',voyageWaterText(entry.water)+' · '+entry.clock));
        list.append(row);
      }
      discoveries.append(make('h3','',journalText('discoveries')),list);
      root.insertBefore(discoveries,head.nextSibling);
    }
    index.prepend(action('book',journalText('voyageLog'),()=>PortOffice.visit('voyages')));
    index.append(action('book',journalText('fishGuide'),()=>FishingHUD.openBook(false)));
  },
  init() {
    const camera=byId('nature-camera'), shutter=byId('nature-shutter'), stow=byId('nature-stow'), zoom=byId('nature-zoom');
    const office=byId('port-office'), tab=office.querySelector('[data-office="journal"]');
    const setButtonLabel=(button,key)=>{
      const label=Array.from(button.childNodes).find(node=>node.nodeType===Node.TEXT_NODE && node.textContent.trim());
      label.textContent=' '+journalText(key)+' ';
    };
    const labels=()=>{
      camera.setAttribute('aria-label',journalText('observe'));
      setButtonLabel(shutter,'recordSighting');
      setButtonLabel(stow,'lowerSpyglass');
      stow.title=journalText('lowerShortcut');
      zoom.setAttribute('aria-label',journalText('zoom'));
      tab.setAttribute('aria-label',journalText('journalTab'));
      tab.querySelector('.station-name').textContent=journalText('journalShort');
      tab.querySelector('.station-full').textContent=journalText('journalTab');
      if (office.open && ['journal','voyages','postcard'].includes(PortOffice.tab)) PortOffice.refresh();
    };
    labels();
    byId('game-language').addEventListener('change',()=>queueMicrotask(labels));
    shutter.onclick=()=>Naturalist.capture();
    stow.onclick=()=>Naturalist.close();
    zoom.onclick=()=>{
      Naturalist.zoom=Naturalist.zoom%3+1; zoom.lastElementChild.textContent=Naturalist.zoom+'×'; Cam.update(0);
    };
  }
};

export { Naturalist };
