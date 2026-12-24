import { addWeatherPresets } from '../i18n/page.js';
import { hailPacket } from '../voyage/passing-packet.js';
import { applyFleetCardLanguage, applyTrialSceneLanguage, applyTrialSurgeLanguage, automaticQualityReadout } from '../i18n/player-settings.js';
import { t } from '../i18n/language.js';
import {
  applyFleetShortcutLanguage, applySailclothLanguage, boatyardBlockText, boatyardErrorText, boatyardIdentityErrorText, boatyardInsurance,
  boatyardText as fleetWord, portVesselName
} from '../i18n/boatyard-card.js';
import { VoyageEncounters } from '../world/voyage-encounters.js';
import { harbourAt } from '../harbour/port.js';
import { Activity } from '../voyage/activity.js';
import { showFirstSteps } from './first-steps.js';
import { Boat, bearAwaySide, drawingAngle } from '../vessels/boat-state.js';
import { CompassTape } from './compass-tape.js';
import { showMastheadLocation, showMastheadVessel } from './masthead.js';
import { showHelmReadout, showRigReadout, showTrimReadout } from './helm-readout.js';
import { byId, closeDeckTools, deckToolsOpen, localizedToast, setReadout, setReadoutAttribute, settle, toast, toastClock } from './dom.js';
import { QS, fromRlyeh, isVoyagePreview, rainLighthouseTrial, voyage, voyages } from '../voyage/catalog.js';
import { rainCue } from '../voyage/rain-lighthouse.js';
import { graphicsRecoveryKey, graphicsRecoveryMode } from '../startup/cover-state.js';
import { Globe, HARBOURS, SeaRegions } from '../world/geography.js';
import { TAU, clamp, bearingDeg } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { skyReading } from '../world/sky.js';
import {chartedPlaceName, worldWords} from '../i18n/world-places.js';
import {seaBearingCue,seaEncounterNames} from '../world/sea-encounter-text.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { Shipyard } from '../vessels/shipyard.js';
import { OVR, Weather } from '../world/weather.js';
import { DeckWash } from '../vessels/deck-wash.js';
import { keelDraft, waterplanes } from '../vessels/hull-dynamics.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { Snd } from '../audio/soundscape.js';
import { manualPace } from '../voyage/routes.js';
import { selectVesselMesh, vessel } from '../render/scene-resources.js';
import { RT, RenderResolution } from '../render/targets.js';
import { DeckWalk } from '../voyage/deck-walk.js';
import { Cam } from '../voyage/camera.js';
import { Cabin } from '../voyage/cabin.js';
import { TempleView } from '../voyage/temple-view.js';
import { Fishing } from '../fishing/angling.js';
import { HomeBay } from '../voyage/home-bay.js';
import { Chart, bearingText, distanceText, speedReading } from '../navigation/chart.js';
import { chartForecastSky, navigationText, seaStatusText } from '../navigation/text.js';

import { ASSIST_PRESETS, HelmAssist, PassagePilot, SailTrial } from '../navigation/pilotage.js';
import {
  TouchHelm, bindSailingButton, cancelButtonOrder, cancelSailingButtons, input, resetInput,
  sailingKeySources, shipClock
} from '../input/helm.js';
import { Naturalist } from '../journal/naturalist.js';
import { Archaeology } from '../journal/archaeology.js';

import { VoyageSurvival } from '../voyage/survival.js';
import { S, recoveredVoyage } from '../voyage/state.js';
import { showDockModels } from '../render/passes/dock-preview.js';
import { Ledger } from '../storage/ledger.js';
import { readLocal, removeLocal, removeSession, voyageProgressPrefix, voyageSlot, writeLocal } from '../storage/keys.js';
import { SaveArchive } from '../storage/save-archive.js';
import { OldWrecks } from '../harbour/old-wrecks.js';
import { ShoreSalvage } from '../harbour/shore-salvage.js';
import { MailRelay } from '../harbour/mail-relay.js';
import { Freight } from '../harbour/freight.js';
import { PortOffice } from '../harbour/port-office.js';
import { Anchorage } from '../voyage/anchorage.js';
import { CampShore } from '../camping/shore.js';
import { Mailwatch } from '../harbour/offshore-mail.js';
import { FogVoyage } from '../harbour/fog-voyage.js';
import { activateVoyageAudio, applyVolume, unfoldPaper } from '../audio/voyage-audio.js';
import { setSail } from '../voyage/aboard.js';

/* ---------- HUD ---------- */
const UI = {
  t: 0, chartT: 0, quiet: 0, hidden: false, previewHotkeys: true,
  init() {
    CompassTape.init();
    const sailingTop=byId('sailing-top'), actions=byId('actions');
    // The tools can take a second row in a small viewport or another language.
    // Keep their menu and the notices below the rows that actually exist.
    const layout = new ResizeObserver(() => {
      const top=sailingTop.getBoundingClientRect(), style=document.body.style;
      if (top.height) {
        style.setProperty('--sailing-top-bottom',top.bottom+'px');
        style.setProperty('--sailing-tools-bottom',actions.getBoundingClientRect().bottom+'px');
      } else {
        style.removeProperty('--sailing-top-bottom');
        style.removeProperty('--sailing-tools-bottom');
      }
    });
    layout.observe(sailingTop);
    layout.observe(actions);
    // Secondary readouts settle back after a few quiet seconds; any input brings them forward.
    const wake = () => { this.quiet = 0; };
    for (const type of ['pointerdown','pointermove','keydown','wheel']) addEventListener(type, wake, {passive:true});
    for (const id of ['chart','help','fleet']) {
      const panel = byId(id);
      byId(id+'-open').onclick = () => this.togglePanel(id);
      panel.querySelector('.panel-close').onclick = () => panel.close();
      panel.addEventListener('click', e => {
        if (e.target !== panel) return;
        const r = panel.getBoundingClientRect();
        if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) panel.close();
      });
    }
    byId('departure-settings').onclick = () => {
      byId('help-tabs').querySelector('[data-manual=settings]').click();
      this.togglePanel('help');
    };
    const deckTools=byId('deck-tools'), deckToggle=byId('deck-tools-toggle');
    if (typeof deckTools.showPopover==='function' && typeof deckTools.hidePopover==='function') {
      deckTools.addEventListener('toggle',()=>deckToggle.setAttribute('aria-expanded',String(deckToolsOpen())));
    } else {
      deckTools.removeAttribute('popover');
      deckToggle.removeAttribute('popovertarget');
      deckToggle.onclick=()=>{
        const open=deckTools.classList.toggle('menu-open');
        deckToggle.setAttribute('aria-expanded',String(open));
        if (open) deckTools.querySelector('button:not([hidden])').focus();
      };
      const dismiss=e=>{
        if (deckTools.classList.contains('menu-open') && !deckTools.contains(e.target) && !deckToggle.contains(e.target)) closeDeckTools();
      };
      document.addEventListener('pointerdown',dismiss);
      document.addEventListener('focusin',dismiss);
    }
    deckTools.addEventListener('keydown', e => {
      if (!['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      const items=[...deckTools.querySelectorAll('button:not([hidden])')];
      const index=items.indexOf(document.activeElement);
      const next=e.key==='Home'?0:e.key==='End'?items.length-1:index+(e.key==='ArrowUp'?-1:1);
      items[(next+items.length)%items.length].focus();
    });
    deckTools.addEventListener('click', e => {
      if (e.target.closest('button')) {
        closeDeckTools();
        byId('deck-tools-toggle').focus({preventScroll:true});
      }
    }, true);
    byId('deck-camera').onclick = () => Naturalist.open();
    DeckWalk.init();
    byId('trial-start').onclick = byId('trial-again').onclick = () => this.startTrial();
    byId('trial-stop').onclick = () => { SailTrial.stop(); this.trialReadout(); };
    byId('rig-toggle').onclick = () => {
      const controls=byId('rig-controls');
      controls.hidden=!controls.hidden;
      if (controls.hidden) cancelSailingButtons(controls);
      byId('rig-toggle').setAttribute('aria-expanded',String(!controls.hidden));
    };
    byId('sailing-view').onchange=e=>{
      Cam.selectView(Number(e.target.value));
      byId('help').close();
    };
    byId('trim-mode').onclick = () => this.toggleTrim();
    if (!voyage && !fromRlyeh) {
      manualPace.fast=readLocal('lone-sail.manual-pace')==='3';
    }
    byId('manual-pace').onclick=()=>{
      manualPace.fast=!manualPace.fast;
      if (!voyage && !fromRlyeh) writeLocal('lone-sail.manual-pace',manualPace.fast?'3':'1');
      manualPace.sync();
    };
    TouchHelm.init();
    for (const button of document.querySelectorAll('[data-steer]')) bindSailingButton(button);
    document.addEventListener('focusin',e=>{
      if (sailingKeySources.size && e.target.closest('dialog[open]')) cancelSailingButtons();
    });
    const manualTabs=byId('help-tabs').querySelectorAll('button');
    for (const tab of manualTabs) tab.onclick=()=>{
      for (const other of manualTabs) other.setAttribute('aria-pressed',String(other===tab));
      for (const page of byId('help-body').children) page.hidden=page.dataset.manual!==tab.dataset.manual;
      byId('help-body').scrollTop=0;
      settle(byId('help-body'));
    };
    for (const id of ['volM','volA']) {
      const slider=byId(id), key='lone-sail.'+id;
      const raw=readLocal(key), value=Number(raw);
      if (raw?.trim() && Number.isFinite(value) && value>=0 && value<=1) slider.value=String(value);
      showSetting(slider);
      slider.addEventListener('input', () => {
        writeLocal(key,slider.value);
        showSetting(slider);
        applyVolume();
      });
    }
    for(const [id,layer] of [['camp-fire-sound','fireOn'],['camp-roof-sound','rainOn']]){
      const input=byId(id), key='lone-sail.'+id;
      input.checked=readLocal(key)!=='0';
      CampAudio[layer]=input.checked;
      input.addEventListener('change',()=>{
        writeLocal(key,input.checked?'1':'0');
        CampAudio.setEnabled(layer,input.checked);
      });
    }
    const preset=byId('assist-preset'), assistBoxes={trim:byId('assist-trim'),reef:byId('assist-reef'),hold:byId('assist-hold'),crew:byId('assist-crew')};
    const showAssist=()=>{
      preset.value=HelmAssist.preset();
      for (const [key,box] of Object.entries(assistBoxes)) box.checked=HelmAssist[key];
    };
    preset.onchange=()=>{
      for (const [key,on] of Object.entries(ASSIST_PRESETS[preset.value])) HelmAssist.set(key,on);
      showAssist(); this.gauge();
    };
    for (const [key,box] of Object.entries(assistBoxes)) box.onchange=()=>{ HelmAssist.set(key,box.checked); showAssist(); this.gauge(); };
    showAssist();
    Snd.musicOn=readLocal('lone-sail.music-muted')!=='1';
    byId('music-toggle').onclick=()=>this.toggleMusic();
    applyVolume();
    if (graphicsRecoveryMode) {
      byId('graphics-recovery-note').hidden=false;
      byId('graphics-normal').onclick=()=>{
        removeSession(graphicsRecoveryKey);
        const url=new URL(location.href);
        if (url.searchParams.get('graphics')==='safe') url.searchParams.delete('graphics');
        if (url.href===location.href) location.reload();
        else location.replace(url);
      };
    }
    const quality = byId('qual'), autoQuality = byId('auto-quality');
    const eco = byId('eco-quality');
    const saved = Number(readLocal('lone-sail.quality'));
    if (saved >= +quality.min && saved <= +quality.max) {
      quality.value = String(saved); RT.quality = +quality.value;
      RenderResolution.automatic = false;
    }
    RenderResolution.eco=readLocal('lone-sail.eco-quality')==='1';
    eco.checked=RenderResolution.eco;
    eco.addEventListener('change', () => {
      RenderResolution.observe(0);
      RenderResolution.eco=eco.checked;
      writeLocal('lone-sail.eco-quality',String(+eco.checked));
    });
    autoQuality.checked = quality.disabled = RenderResolution.automatic;
    showSetting(quality);
    autoQuality.addEventListener('change', () => {
      RenderResolution.automatic = quality.disabled = autoQuality.checked;
      showSetting(quality);
      RenderResolution.level = 6;
      RenderResolution.observe(0);
      if (autoQuality.checked) removeLocal('lone-sail.quality');
      else writeLocal('lone-sail.quality', quality.value);
    });
    quality.addEventListener('input', () => {
      RT.quality = +quality.value;
      showSetting(quality);
      writeLocal('lone-sail.quality', quality.value);
    });
    const calm=byId('calm-interface');
    calm.checked=readLocal('lone-sail.calm-interface')==='1';
    const applyCalm=()=>{ if (calm.checked) document.documentElement.dataset.motion='calm'; else delete document.documentElement.dataset.motion; };
    applyCalm();
    calm.addEventListener('change',()=>{
      writeLocal('lone-sail.calm-interface',calm.checked?'1':'0');
      applyCalm();
    });
    this.previewHotkeys = readLocal('lone-sail.preview-hotkeys') !== '0';
    const previewKeys = byId('preview-hotkeys');
    previewKeys.checked = this.previewHotkeys;
    previewKeys.addEventListener('change', () => {
      this.previewHotkeys = previewKeys.checked;
      writeLocal('lone-sail.preview-hotkeys', this.previewHotkeys ? '1' : '0');
    });
    byId('save-export').onclick = () => SaveArchive.exportFile();
    if (voyageSlot!=='story') {
      byId('campaign-save-help').hidden=true;
      byId('campaign-save-buttons').hidden=true;
      byId('preview-save-help').hidden=false;
    } else {
      byId('save-previous').onclick=()=>SaveArchive.restorePrevious();
      SaveArchive.previous().then(data=>{byId('save-previous').hidden=!data;}).catch(()=>{});
    }
    byId('save-import').onclick = () => byId('save-import-file').click();
    byId('save-import-file').onchange = async e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) await SaveArchive.importFile(file);
    };
    const notice=SaveArchive.takeNotice();
    if (notice) {
      byId('save-status').textContent=notice; this.toast(notice,'success');
    }
    this.cv = byId('gauge'); this.cx = this.cv.getContext('2d');
    const mode = byId('weather-mode');
    const course = byId('scene-course'), depart = byId('scene-sail');
    if (graphicsRecoveryMode) {
      const trial=byId('rain-lighthouse-start'), url=new URL(trial.href);
      url.searchParams.set('graphics','safe'); trial.href=url.href;
    }
    const seaCourses=document.createElement('optgroup'); seaCourses.dataset.worldGroup='waters';
    const mythCourses=document.createElement('optgroup'); mythCourses.dataset.worldGroup='sights';
    for (const v of voyages) {
      const option=new Option(v.title,v.id);
      if (v.ship) {
        option.dataset.vessel=FLEET.find(ship=>ship.id===v.ship).name;
        option.dataset.vesselId=v.ship;
      }
      (v.region || v.waterMark ? seaCourses : v.mythSite ? mythCourses : course).append(option);
    }
    course.append(mythCourses,seaCourses);
    if (voyage) {
      course.value = voyage.id; depart.target = '_self';
    }
    applyTrialSceneLanguage(depart);
    const routeLink = () => {
      const url = new URL(location.href);
      url.searchParams.delete('encounter'); url.searchParams.delete('voyage'); url.searchParams.set('scene', course.value);
      depart.href = url.href;
    };
    course.onchange = routeLink; routeLink();
    this.surgeButton = byId('sea-surge');
    this.surgeButton.onclick = () => {
      if (!isVoyagePreview() && !QS.has('test')) { this.openPractice(-1,true); return; }
      if (Waves.surge) return;
      byId('help').close();
      setSail(); Waves.startSurge();
      this.surgeButton.disabled = true;
      applyTrialSurgeLanguage(this.surgeButton);
      UI.toast(navigationText('practiceSurgeApproaching'));
    };
    addWeatherPresets(mode,OVR);
    mode.onchange = () => { this.previewWeather(+mode.value); byId('help').close(); };
    this.initFleet(); Chart.init(); PassagePilot.init();
  },
  initFleet() {
    const list = byId('fleet-list'), form=byId('fleet-identity');
    const name=byId('fleet-name'), dye=byId('fleet-dye'), status=byId('fleet-identity-status');
    const save=form.querySelector('button');
    form.oninput=()=>{ status.textContent=''; this.syncFleetIdentity(); };
    form.onsubmit=async e=>{
      e.preventDefault();
      if (save.disabled) return;
      const ship=Boat.ship, nameEdit=name.value===name.dataset.saved ? undefined : name.value;
      const dyeEdit=dye.disabled || dye.value===dye.dataset.saved ? undefined : dye.value;
      form.dataset.saving='';
      this.syncFleetIdentity();
      try {
        await Shipyard.personalize(ship,{name:nameEdit,dye:dyeEdit});
        if (Boat.ship===ship) {
          this.markShip(true);
          if (dyeEdit!==undefined && byId('fleet').open) showDockModels();
          status.textContent=fleetWord('identitySaved');
        }
      } catch (error) { status.textContent=boatyardIdentityErrorText(error.message,Shipyard.nameLimit); }
      finally { delete form.dataset.saving; this.syncFleetIdentity(); }
    };
    const stat=(key,value,style='ship-length')=>
      `<span class="${style}" data-fleet-stat="${key}"${value===undefined?'':' data-value="'+value+'"'}></span>`;
    for (const ship of [...FLEET].sort((a,b)=>a.price-b.price)) {
      const wrap = document.createElement('article');
      wrap.className = 'fleet-card';
      wrap.dataset.vessel = ship.id;
      const card = document.createElement('button'); card.className = 'fleet-ship';
      card.type='button';
      card.dataset.ship = ship.id;
      const draft=keelDraft(ship).toFixed(2), rating=Math.round(ship.seaworthiness*100);
      card.innerHTML = `<canvas width="320" height="196" aria-hidden="true"></canvas>
        <span class="ship-profile"><span class="ship-state"><svg class="icon" aria-hidden="true"><use href="#pi-helm"/></svg><span data-fleet-stat="aboard"></span></span>
          <bdi class="ship-name"></bdi>${stat('handling-'+ship.id,undefined,'ship-handling')}
          <span class="ship-pills"></span>
          <span class="ship-spec"><span class="ship-type"><span data-fleet-stat="grade-${ship.grade}"></span> · <span data-fleet-stat="type-${ship.id}"></span></span>
            ${stat('length',ship.length)}${stat('lightWeight',(waterplanes.get(ship).hydro.dryMassKg/1000).toFixed(1))}
            ${stat('capacity',ship.capacityKg)}${stat('draft',draft)}${stat('rating',rating)}${stat('rudder',Math.round(ship.helm*100/ship.inertia))}
            <span class="ship-length" data-load hidden></span></span>
          ${stat('note-'+ship.id,undefined,'ship-note')}<span class="ship-board"></span>
        </span>`;
      card.onclick = async () => {
        if (this.fleetBusy) return;
        if (ship===Boat.ship) {byId('fleet').close(); return;}
        if (Anchorage.point && ship!==Boat.ship) {
          byId('fleet').close();
          this.toast(fleetWord('weighAnchor'),'warn');
          return;
        }
        this.fleetBusy=true;
        this.markShip();
        try {
          const preview=isVoyagePreview(), free=voyageSlot==='free', purchase=!Ledger.state.fleet.owned[ship.id];
          if (free) await VoyageSurvival.relocate({ship:ship.id});
          else if (!preview) await Shipyard.board(ship,purchase);
          this.board(ship);
          writeLocal(voyageProgressPrefix()+'ship',ship.id);
          byId('fleet').close();
          this.toast(portVesselName(ship,Shipyard.fit(ship.id).name)+' · '+fleetWord(preview?'trial':purchase && !free?'bought':'boarded'));
        } catch(error) {
          byId('fleet-status').textContent=boatyardErrorText(error);
        } finally {
          this.fleetBusy=false;
          this.markShip();
        }
      };
      const extra = document.createElement('div');
      extra.className = 'ship-extra';
      extra.hidden = true;
      wrap.append(card, extra);
      list.append(wrap);
    }
    applyFleetCardLanguage(list);
    this.markShip();
    byId('game-language').addEventListener('change',()=>this.markShip());
    addEventListener('ledgerchange',()=>{
      if (!this.fleetLoaded) {
        this.fleetLoaded=true;
        if (!isVoyagePreview() && !recoveredVoyage && !Ledger.state.navigation?.casualty) this.board(Shipyard.active());
      }
      if (byId('fleet').open) this.markShip();
    });
  },
  board(ship) {
    if (ship===Boat.ship) return;
    HomeBay.release();
    Cabin.close();
    DeckWalk.close(); DeckWash.reset();
    SailTrial.stop(); selectVesselMesh(ship); Boat.ship = ship; Boat.shoal=null; Boat.airRig = null; Boat.spill = 0;
    Boat.billow=Boat.jibBillow=Boat.luff=Boat.jibLuff=0; Cam.first = true; Cam.deckEye = null;
    this.markShip();
  },
  toggleTrim() {
    const auto = !Boat.autoTrim;
    if (auto) { cancelButtonOrder('KeyQ'); cancelButtonOrder('KeyE'); }
    PassagePilot.stop(navigationText('trimTaken')); Boat.autoTrim = auto;
    localizedToast(navigationText(auto?'rigAutoOn':'rigManualOn'),byId('sail-trim').lang);
    this.gauge();
  },
  startTrial() {
    if (Activity.fishing !== 'off' || Activity.temple) { this.toast(navigationText('trialSurfaceFirst'),'warn'); return; }
    Cabin.close();
    const reason = SailTrial.start();
    if (reason) { this.toast(reason,'warn'); return; }
    PassagePilot.stop(navigationText('helmTaken')); setSail();
    this.trialIndex = SailTrial.index;
    this.trialReadout();
    this.toast(navigationText('trialGateFlags'));
  },
  trialReadout() {
    const trial = SailTrial, idle = trial.phase === 'idle', done = trial.phase === 'finished';
    byId('trial-panel').toggleAttribute('hidden', Activity.temple);
    byId('trial-start').toggleAttribute('hidden', !idle || Activity.temple);
    byId('trial-card').toggleAttribute('hidden', idle);
    if (idle) return;
    const legs=['trialBeamLeg','trialUpwindLeg','trialRunLeg'];
    const clock = t => Math.floor(t/60) + '′' + String(Math.floor(t%60)).padStart(2,'0') + '″';
    const leg = byId('trial-leg'), fix = byId('trial-fix'), tip = byId('trial-tip');
    const flag = done ? navigationText('trialFinished') : (trial.index+1) + '/3　' + navigationText(legs[trial.index]);
    setReadout(leg, flag);
    setReadout(byId('trial-time'), clock(trial.elapsed));
    byId('trial-again').toggleAttribute('hidden', !done);
    this.trialPlot(trial);
    if (done) {
      setReadout(fix, trial.splits.map((t,i) => navigationText(['trialBeamSplit','trialUpwindSplit','trialFinishSplit'][i])+' '+clock(t)).join('　'));
      setReadout(tip, trial.previous ? navigationText('trialPrevious',{elapsed:clock(trial.previous.elapsed)}) : '');
      return;
    }
    if (trial.index !== this.trialIndex) {
      this.toast(navigationText('trialGateClear',{gate:trial.index,elapsed:clock(trial.splits[trial.index-1])}));
      this.trialIndex = trial.index;
    }
    const vmg = trial.vmg * 1.944, gate = trial.currentGate;
    setReadout(fix, bearingText(trial.bearing) + ' · ' + distanceText(trial.range) + '　' + navigationText('trialSpeedToMark',{speed:vmg.toFixed(1)}));
    const direction = CompassTape.direction(bearingDeg(Math.atan2(gate.dx,-gate.dz)));
    if (trial.missed) setReadout(tip, navigationText('trialMissed',{direction}));
    else if (Boat.area < .06) setReadout(tip, navigationText('trialRaiseSail'));
    else if (trial.range < Math.max(gate.half*2, Boat.ship.length*1.8)) {
      const next = trial.gates[trial.index+1];
      const turn = next && navigationText(gate.dx*next.dz - gate.dz*next.dx > 0 ? 'trialTurnRight' : 'trialTurnLeft');
      setReadout(tip, next ? navigationText(trial.index===0?'trialNextUpwind':'trialNextDownwind',{turn}) : navigationText('trialFinishDirection',{direction}));
    }
    else if (trial.index === 1) setReadout(tip, navigationText('trialKeepSpeed'));
    else if (trial.index === 2) setReadout(tip, navigationText('trialEaseSheet'));
    else setReadout(tip, navigationText('trialFindFlags'));
  },
  trialPlot(trial) {
    const plot = byId('trial-plot'), ctx = plot.getContext('2d'), w = plot.width, h = plot.height;
    ctx.clearRect(0,0,w,h);
    const local = (x,z) => [-Globe.dx(x-trial.startX), trial.startZ-z];
    const hull = local(trial.lastX, trial.lastZ);
    const sailed = trial.track.map(([x,z]) => local(x,z));
    const gates = trial.gates.map(g => {
      const c = local(g.x,g.z), px = -g.dz*g.half, py = g.dx*g.half;
      return {c, port:[c[0]+px,c[1]+py], star:[c[0]-px,c[1]-py]};
    });
    const points = [[0,0],...sailed,hull,...gates.flatMap(g => [g.port,g.star])];
    const xs = points.map(p=>p[0]), ys = points.map(p=>p[1]);
    const x0=Math.min(...xs), x1=Math.max(...xs), y0=Math.min(...ys), y1=Math.max(...ys);
    const scale=Math.min((w-22)/Math.max(1,x1-x0),(h-24)/Math.max(1,y1-y0));
    ctx.save(); ctx.translate(w/2-(x0+x1)*scale/2,h/2-(y0+y1)*scale/2); ctx.scale(scale,scale);
    ctx.beginPath(); ctx.moveTo(0,0); for (const g of gates) ctx.lineTo(...g.c);
    ctx.strokeStyle='#b8b59c'; ctx.setLineDash([4/scale,4/scale]); ctx.lineWidth=1.5/scale; ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(...sailed[0]);
    for (let i=1;i<sailed.length;i++) ctx.lineTo(...sailed[i]);
    ctx.lineTo(...hull); ctx.strokeStyle='#83dbc5'; ctx.lineWidth=2.3/scale; ctx.lineJoin='round'; ctx.stroke();
    gates.forEach((g,i)=>{
      const active = i===trial.index;
      ctx.strokeStyle=active?'#ffde99':i<trial.index?'#65988d':'#9aa593'; ctx.lineWidth=(active?3:2)/scale;
      ctx.beginPath(); ctx.moveTo(...g.port); ctx.lineTo(...g.star); ctx.stroke();
      if (active) for (const [end,ink] of [[g.port,'#eb8059'],[g.star,'#fff1cd']]) {
        ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(...end,3.4/scale,0,TAU); ctx.fill();
      }
    });
    ctx.translate(...hull); ctx.rotate(trial.phase==='finished' ? -trial.finishHeading : -Boat.heading); ctx.scale(1/scale,1/scale);
    ctx.beginPath(); ctx.moveTo(0,-8); ctx.lineTo(4.5,5); ctx.lineTo(0,3); ctx.lineTo(-4.5,5); ctx.closePath();
    ctx.fillStyle='#fff5d8'; ctx.fill(); ctx.strokeStyle='#173c40'; ctx.lineWidth=1.4; ctx.stroke(); ctx.restore();
  },
  openPractice(i,surge=false) {
    const url=new URL(location.href);
    url.search='';
    url.searchParams.set('practice','1');
    url.searchParams.set('scene','04');
    if (i>=0) url.searchParams.set('weather-practice',i);
    if (surge) url.searchParams.set('swell-practice','1');
    location.assign(url);
  },
  previewWeather(i) {
    if (!isVoyagePreview() && !QS.has('test')) {
      if (i>=0) this.openPractice(i);
      return;
    }
    activateVoyageAudio();
    Weather.setOverride(i); byId('weather-mode').value = String(i);
    this.toast(i < 0 ? t('settings','weatherReturning') : t('settings','weatherChanging',{weather:t('settings',OVR[i].labelKey)}));
  },
  markShip(resetIdentity=false) {
    const list=byId('fleet-list'), seaStrip=byId('fleet-seamanship');
    const preview=isVoyagePreview(), free=voyageSlot==='free', account=Ledger.state, port=harbourAt();
    const lang=document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en';
    const runFleetAction=async fn=>{
      if (this.fleetBusy) return;
      this.fleetBusy=true; this.markShip();
      try {
        const msg=await fn();
        byId('fleet-status').textContent=typeof msg==='string'?msg:'';
      } catch (err) { byId('fleet-status').textContent=err.message; }
      finally { this.fleetBusy=false; this.markShip(); }
    };
    if (seaStrip) {
      if (preview || !Ledger.loaded) {
        seaStrip.hidden=true;
      } else {
        seaStrip.hidden=false;
        const s=Shipyard.seamanship(account);
        const salvageCount=Object.keys(account.fleet.salvage || {}).length;
        const wrecks=(account.navigation?.wrecks || []).length;
        seaStrip.replaceChildren();
        const items=[
          ['seamHelm',[fleetWord('seamDeliveries',{count:s.helm.turn}),s.helm.lens && fleetWord('seamBeacon')]],
          ['seamCatch',[fleetWord('seamMeals',{fish:s.hearth.species,orders:s.hearth.orders})]],
          ['seamLore',[fleetWord('seamDiscoveries',s.lore),s.lore.weather && fleetWord('seamSurvey')]],
          ['seamMoney',[t('port-office','balance',{coins:account.coins}),
            salvageCount && fleetWord('seamSalvage',{count:salvageCount}),wrecks && fleetWord('seamWrecks',{count:wrecks})]]
        ];
        for (const [label,val] of items) {
          const cell=document.createElement('div'); cell.className='seamanship-cell'; cell.lang=lang;
          const dt=document.createElement('span'); dt.textContent=fleetWord(label);
          const dd=document.createElement('strong'); dd.textContent=val.filter(Boolean).join(' · ');
          cell.append(dt,dd); seaStrip.append(cell);
        }
      }
    }
    for (const wrap of list.children) {
      const card=wrap.querySelector('.fleet-ship');
      const extra=wrap.querySelector('.ship-extra');
      const ship=FLEET.find(item=>item.id===card.dataset.ship);
      const aboard=ship===Boat.ship, owned=!!account.fleet.owned[ship.id];
      const salvage=!preview && account.fleet.salvage?.[ship.id];
      const unlock=Shipyard.unlockStatus(ship,account);
      const val=Shipyard.valuation(ship,account.shipyard);
      const policy=owned && ship.price>0 ? Shipyard.policyOf(ship.id,account.shipyard) : null;
      const wasOpen=!!extra.querySelector('details.ship-unlock')?.open;
      wrap.dataset.aboard=String(aboard);
      wrap.dataset.state=aboard?'aboard':salvage?'salvage':owned?'owned':free || unlock.unlocked?'unlocked':'locked';
      card.setAttribute('aria-pressed', String(aboard));
      const displayName=portVesselName(ship,Shipyard.fit(ship.id).name);
      setReadout(card.querySelector('.ship-name'), salvage ? boatyardInsurance.salvage.name(ship,salvage) : displayName);
      const pills=card.querySelector('.ship-pills');
      pills.replaceChildren();
      const addPill=(text,tone)=>{
        const tag=document.createElement('span'); tag.className='ship-pill'; tag.dataset.tone=tone; tag.textContent=text; pills.append(tag);
      };
      if (!preview && !free && Ledger.loaded) {
        if (salvage) {
          addPill(fleetWord('badgeSalvage',salvage),'salvage');
        } else if (owned && ship.price>0) {
          addPill(policy?fleetWord('insuranceCovered',{left:policy.remaining,total:policy.total}):fleetWord('insuranceUncovered'), policy?'insured':'uninsured');
          addPill(fleetWord('insuranceValue',{total:val.total,fee:val.salvageFee}),'value');
        } else if (owned && !ship.price) {
          addPill(fleetWord('insuranceFreeBadge'),'free');
        } else if (ship.price>0) {
          addPill(fleetWord(unlock.unlocked?'badgeVoucher':'badgeDirect'), unlock.unlocked?'voucher':'direct');
          if (!unlock.unlocked) addPill(fleetWord('badgeVoucherPrice',unlock),'muted');
        }
      }
      const needCoins=!owned && !salvage && account.coins<unlock.activePrice;
      const block=!preview && !free && (salvage || Shipyard.berthBlock(ship,account) || (needCoins?fleetWord('notEnoughSilver'):''));
      card.disabled=!aboard && (this.fleetBusy || (!preview && (!Ledger.loaded || !!block)));
      let action;
      if (preview) action=fleetWord('trial');
      else if (free) action=fleetWord('board');
      else if (salvage) action=fleetWord('pendingSalvage',{price:salvage.fee});
      else if (owned) action=fleetWord('boardOwned');
      else if (unlock.unlocked) action=fleetWord('buyVoucher',{price:unlock.price});
      else action=fleetWord('buyDirect',{price:unlock.directPrice});
      const buttonLabel=card.querySelector('.ship-board'),load=card.querySelector('[data-load]');
      buttonLabel.lang=load.lang=lang;
      buttonLabel.textContent=block && !salvage?action+' · '+boatyardBlockText(block):action;
      load.hidden=!aboard || !Freight.cargoKg;
      if (!load.hidden) load.textContent=fleetWord('cargoAboard',{weight:Number(Freight.cargoKg.toFixed(2))});

      extra.replaceChildren();
      if (preview || !Ledger.loaded) {
        extra.hidden=true;
      } else if (salvage) {
        extra.hidden=false;
        Shipyard.renderSalvageEntries(extra, {...account, fleet:{...account.fleet, salvage:{[ship.id]:salvage}}}, port, 'fleet', boatyardInsurance.salvage, runFleetAction);
      } else if (!free && !owned && ship.price>0) {
        extra.hidden=false;
        if (unlock.unlocked) {
          const line=document.createElement('p'); line.className='ship-voucher-ready';
          const saved=unlock.directPrice-unlock.price;
          line.textContent=fleetWord('voucherReady',{saved,direct:unlock.directPrice});
          extra.append(line);
        } else {
          const details=document.createElement('details'); details.className='ship-unlock'; details.open=wasOpen;
          const summary=document.createElement('summary');
          summary.textContent=fleetWord('voucherPrice',{price:unlock.price,saved:unlock.directPrice-unlock.price});
          const ul=document.createElement('ul'); ul.className='ship-unlock-list'; ul.setAttribute('role','list');
          for (const path of unlock.paths) {
            const li=document.createElement('li'); li.dataset.done=String(path.done);
            const tag=document.createElement('strong'); tag.textContent=(path.done?'✓ ':'○ ')+fleetWord('path-'+path.id);
            const milestone=path.milestone && fleetWord(path.milestone);
            const desc=document.createElement('span'); desc.textContent=fleetWord('path-'+ship.id+'-'+path.id,{...path.values,milestone});
            li.append(tag,desc); ul.append(li);
          }
          details.append(summary,ul);
          extra.append(details);
        }
      } else if (owned && ship.price>0) {
        extra.hidden=false;
        const bar=document.createElement('div'); bar.className='ship-policy-bar'; bar.lang=lang;
        const info=document.createElement('small');
        const quote=Shipyard.insuranceQuote(ship,account);
        info.textContent=policy
          ? fleetWord('insuranceFleetActive',{left:policy.remaining,terms:policy.total,total:val.total,fee:val.salvageFee})
          : fleetWord('insuranceFleetQuote',{...quote,fee:val.salvageFee});
        bar.append(info);
        if (!policy || policy.remaining<=1) {
          const ins=document.createElement('button'); ins.type='button'; ins.className='ship-insure-btn';
          ins.dataset.fleetInsure=ship.id;
          ins.textContent=fleetWord(policy?'insuranceRenew':'insuranceBuy',quote);
          ins.setAttribute('aria-label',displayName+' · '+ins.textContent);
          ins.disabled=!port || this.fleetBusy || account.coins<quote.premium;
          ins.onclick=()=>runFleetAction(()=>boatyardInsurance.buy(()=>Shipyard.insure(port.id,ship.id,quote.premium),quote));
          bar.append(ins);
        }
        extra.append(bar);
      } else {
        extra.hidden=true;
      }
    }
    const current=list.querySelector('.fleet-card[data-aboard=true]');
    if (current && list.firstElementChild!==current) {
      const focus=current.contains(document.activeElement) && document.activeElement;
      list.prepend(current);
      if (focus) focus.focus({preventScroll:true});
    }
    this.syncFleetIdentity(resetIdentity);
    const activePolicy=Boat.ship.price>0 ? Shipyard.policyOf(Boat.ship.id) : null;
    const button=byId('fleet-open');
    const custom=Shipyard.fit(Boat.ship.id).name;
    button.dataset.shipName=Boat.ship.name;
    button.dataset.shipId=Boat.ship.id;
    button.dataset.shipAlias=custom || '';
    button.dataset.shipType='type-'+Boat.ship.id;
    button.dataset.shipPolicy=!preview && Ledger.loaded && Boat.ship.price>0 ?
      (activePolicy?'insuranceInsuredShort':'insuranceNone') : '';
    applyFleetShortcutLanguage(button);
    showMastheadVessel(Boat.ship,custom);
  },
  syncFleetIdentity(resetFields=false) {
    const form=byId('fleet-identity'), name=byId('fleet-name'), dye=byId('fleet-dye');
    const ship=Boat.ship, fit=Shipyard.fit(ship.id);
    const changedShip=resetFields || name.dataset.profileVessel!==ship.id;
    if (changedShip || name.value===name.dataset.saved) name.value=fit.name || '';
    name.dataset.profileVessel=ship.id; name.dataset.saved=fit.name || '';
    name.placeholder=portVesselName(ship);
    const owned=Array.isArray(fit.wardrobe)?fit.wardrobe:[];
    const colors=Object.keys(Shipyard.dyes).filter(id=>id==='original' || owned.includes(id));
    if (colors.join(',')!==dye.dataset.colors) {
      dye.replaceChildren(...colors.map(id=>new Option('',id)));
      applySailclothLanguage(dye);
      dye.dataset.colors=colors.join(',');
      dye.value=fit.dye;
    }
    if (changedShip || dye.value===dye.dataset.saved) dye.value=fit.dye;
    dye.dataset.saved=fit.dye;
    const busy=!Ledger.loaded || isVoyagePreview() || !VoyageSurvival.canAct || Object.hasOwn(form.dataset,'saving');
    name.readOnly=busy;
    dye.disabled=busy || !harbourAt() || colors.length<2;
    form.querySelector('button').disabled=busy ||
      (name.value===name.dataset.saved && (dye.disabled || dye.value===dye.dataset.saved));
  },
  leaveChart() {
    byId('chart').close();
    if (PortOffice.panel.open) PortOffice.panel.close();
    // Opening the chart hides the mail card. The map action refreshes that card
    // while the dialog is still open, so closing has to show it again itself.
    Mailwatch.update();
  },
  locateOnChart(place) {
    this.togglePanel('chart', byId('port-office').open);
    Chart.select(place);
    const route=Chart.pilotage();
    Chart.updateRoute(route); PassagePilot.sync(route);
  },
  togglePanel(id, fromOffice=false) {
    const panel = byId(id);
    if (panel.open) { panel.close(); return; }
    if (!fromOffice) {
      for (const other of document.querySelectorAll('dialog[open]')) other.close();
    }
    if (id==='chart') {
      const close=byId('chart-close');
      close.lang=document.documentElement.dataset.gameLanguage==='zh'?'zh-Hans':'en';
      close.title=t('navigation',fromOffice?'chartBackToPort':'chartClose');
      close.setAttribute('aria-label',close.title);
    }
    resetInput(); this.hidden = false; byId('hud').classList.remove('hud-hidden');
    panel.showModal();
    if (id === 'chart' || id === 'help') unfoldPaper(id === 'chart');
    if (id === 'help') {
      const view=byId('sailing-view');
      view.value=String(Cam.mode);
      view.disabled=CampShore.active || Activity.fishing!=='off' || Activity.temple;
    }
    if (id === 'chart') Chart.open();
    if (id === 'fleet') {
      const fleetStatus=byId('fleet-status');
      fleetStatus.lang=document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en';
      fleetStatus.textContent=isVoyagePreview()?fleetWord('trialContext'):fleetWord('balance',{silver:Ledger.state.coins});
      byId('fleet-identity-status').textContent='';
      this.markShip(true);
      panel.querySelector('[aria-pressed=true]').focus();
      showDockModels();
    }
  },
  toggleMusic() {
    Snd.musicOn=!Snd.musicOn;
    writeLocal('lone-sail.music-muted',Snd.musicOn?'0':'1');
    applyVolume();
    localizedToast(t('settings',Snd.musicOn?'musicUnmuted':'musicMuted'),byId('music-toggle').lang);
  },
  toast, seaBearingCue, seaEncounterNames,
  shipyardWarning(key,ship,values) {
    const name=ship && portVesselName(ship,Shipyard.fit(ship.id).name);
    const error=values.error && boatyardErrorText(values.error);
    toast(fleetWord(key,{...values,name,error}));
  },
  turtleLookout(point,breathing) {
    return t('journal',breathing?'turtleBreathing':'turtleReef',{bearing:t('navigation','compass'+point)});
  },
  landmarkArrival(place) { toast(worldWords('landfall',{place:chartedPlaceName(place)}),'landmark'); },
  cameraViewToast(mode) {
    const lang=document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en';
    localizedToast(t('settings',['trialViewChase','trialViewDistant','trialViewDeck'][mode]),lang);
  },
  updateRainLighthouse() {
    const guide=byId('rain-lighthouse-guide');
    guide.hidden=VoyageSurvival.phase!=='aboard' || Fishing.phase!=='off' ||
      TempleView.active || Naturalist.active || CampShore.active || Cabin.active;
    if (guide.hidden) return;
    const port=this.rainLeg?.port ?? HARBOURS.find(p=>p.id==='cape');
    const range=Math.hypot(Globe.dx(port.x-Weather.absX()),port.z-Weather.absZ());
    // One gentle scripted weather transition in this practice only.
    if (port.id==='cape' && !this.rainEased && range<=85) {
      this.rainEased=true;
      Weather.setOverride(OVR.findIndex(p=>p.labelKey==='freeWeatherLightRain'));
      byId('weather-mode').value=String(Weather.ovr);
    }
    const cue=rainCue({range,inPort:harbourAt()?.id===port.id,
      speed:Math.hypot(Boat.u,Boat.v),area:Boat.area,roll:Boat.roll,
      heading:Boat.heading,windSeaAngle:Waves.windAng,
      danger:VoyageSurvival.danger>0 || !!VoyageSurvival.lookout});
    // Keep the trial completion flag, but don't offer landing after sailing away.
    byId('rain-land').hidden=cue!=='arrived';
    if (cue==='arrived') this.rainArrived=true;
    setReadout(byId('rain-guide-words'),this.rainLeg?.words[cue] ?? t('page','rainGuide.'+cue));
  },
  update(dt, W) {
    if (toastClock.left > 0) { toastClock.left -= dt; if (toastClock.left <= 0) byId('toast').style.opacity = 0; }
    this.chartT -= dt;
    if (byId('chart').open && this.chartT <= 0) { Chart.draw(); this.chartT = .3; }
    this.t -= dt; if (this.hidden || this.t > 0) return; this.t = .1;
    this.quiet += .1; byId('hud').classList.toggle('settled', this.quiet > 6);
    if (rainLighthouseTrial) this.updateRainLighthouse();
    if (this.surgeButton.disabled && !Waves.surge) {
      this.surgeButton.disabled = false;
      applyTrialSurgeLanguage(this.surgeButton);
    }
    if (Activity.naturalist) Naturalist.update();
    FogVoyage.hud();
    hailPacket(VoyageEncounters.active,ShoreSalvage.freeDeck() && !CampShore.active);
    OldWrecks.watch(!CampShore.active && ShoreSalvage.freeDeck());
    ShoreSalvage.hud(); MailRelay.hud(); Mailwatch.update(); Anchorage.sync(); Archaeology.hud();
    showFirstSteps();
    const bft = [0.3, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7].findIndex(v => W.wind < v);
    // World bearings turn at the pole; the tape follows over two seconds.
    S.polarCompass=Math.max(0,S.polarCompass-dt/2);
    const deg = bearingDeg(-Boat.heading+Math.PI*S.polarCompass);
    CompassTape.setHeading(deg,bearingText(deg));
    setReadout(byId('clock-read'), shipClock() + (Weather.paused ? ' Ⅱ' : ''));
    setReadout(byId('weather-read'), chartForecastSky(skyReading(W))+' · '+Math.round(W.pressure)+' hPa');
    const pilot = Chart.pilotage();
    PassagePilot.sync(pilot);
    showMastheadLocation(harbourAt() ?? SeaRegions.at(Weather.absX(),Weather.absZ()));
    showMastheadVessel(Boat.ship,Shipyard.fit(Boat.ship.id).name);
    const status=byId('status');
    const direction=pilot.windFrom===null ? null : CompassTape.direction(pilot.windFrom+180*S.polarCompass);
    setReadout(status,seaStatusText({direction,force:bft<0 ? 12 : bft,waveHeight:Waves.Hs,distance:distanceText(S.dist,2),clockSlowed:S.clockSlowed}));
    setReadoutAttribute(status,'lang',document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en');
    Chart.updateRoute(pilot); this.gauge(); manualPace.sync(); this.trialReadout();
  },
  gauge() {
    const c = this.cx, cx = 95, cy = 92, R = 70;
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    c.save(); c.translate(cx, cy);
    c.fillStyle = 'rgba(6,21,27,.34)'; c.beginPath(); c.arc(0, 0, R+3, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(228,199,143,.75)'; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke();
    // No-go zone and wind arrows: convert world dir to screen (bow up, port left)
    const f = Boat.fwd(), sx = [Math.cos(Boat.heading), -Math.sin(Boat.heading)];
    const toScr = v => { const lx = v[0] * sx[0] + v[1] * sx[1], lz = v[0] * f[0] + v[1] * f[1]; return [-lx, -lz]; };
    const tw = Boat.tw, twl = Math.hypot(tw[0], tw[1]) || 1;
    const from = toScr([-tw[0] / twl, -tw[1] / twl]); const fa = Math.atan2(from[1], from[0]);
    c.fillStyle = 'rgba(255,120,90,.10)'; c.beginPath(); c.moveTo(0, 0);
    // The same boat-local apparent wind drives the sails, pennant and vane.
    const aa = Math.atan2(Boat.apparent[1], Boat.apparent[0]);
    const noGo = drawingAngle(Boat.ship);
    c.arc(0, 0, R, aa - noGo, aa + noGo); c.closePath(); c.fill();
    const arrow = (ang, col, len, w) => {
      const x0 = Math.cos(ang) * (R + 14), y0 = Math.sin(ang) * (R + 14), x1 = Math.cos(ang) * (R + 14 - len), y1 = Math.sin(ang) * (R + 14 - len);
      c.strokeStyle = col; c.fillStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      const hx = Math.cos(ang), hy = Math.sin(ang); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 + hx * 8 - hy * 5, y1 + hy * 8 + hx * 5); c.lineTo(x1 + hx * 8 + hy * 5, y1 + hy * 8 - hx * 5); c.closePath(); c.fill();
    };
    arrow(fa, 'rgba(140,200,255,.95)', 26, 2.5);
    arrow(aa, 'rgba(255,255,255,.6)', 18, 1.5);
    const ship = Boat.ship;
    c.fillStyle = 'rgba(243,234,216,.85)';
    const width = ship.hullOffset ? 4 : 11;
    for (const x of ship.hullOffset ? [-12,12] : [0]) {
      c.beginPath(); c.moveTo(x,-34);
      c.bezierCurveTo(x+width*1.2,-18,x+width,14,x+width*.7,30);
      c.lineTo(x-width*.7,30); c.bezierCurveTo(x-width,14,x-width*1.2,-18,x,-34); c.fill();
    }
    if (ship.hullOffset) { c.fillRect(-12,-9,24,3); c.fillRect(-12,17,24,3); }
    c.strokeStyle = Boat.area < .02 ? '#aaa' : Boat.trimErr === 1 ? '#ffc46b' : Boat.trimErr === -1 ? '#ff7a66' : '#8fe3a0';
    c.lineCap = 'round';
    // Upper and lower square sails share the same yard angle in plan view.
    const masts = new Set();
    for (const sail of vessel.sails) {
      const rigKey=sail.z+':'+sail.rig;
      if (masts.has(rigKey)) continue;
      masts.add(rigKey);
      const y = clamp(-sail.z * 64 / ship.length,-40,30);
      const onStay=sail.rig === 'jib' || sail.rig === 'lateen';
      const length = (onStay ? 20 : 31) * (.4 + .6 * Boat.area);
      c.lineWidth = onStay ? 2.5 : 3.5;
      c.beginPath();
      if (sail.rig === 'square') {
        const x = Math.cos(Boat.yard)*length, dy = Math.sin(Boat.yard)*length;
        c.moveTo(-x,y+dy); c.lineTo(x,y-dy);
      } else {
        const angle = onStay ? Boat.jib*(sail.sheetTravel ?? 1) : Boat.boom;
        c.moveTo(0,y); c.lineTo(Math.sin(angle)*length,y+Math.cos(angle)*length);
      }
      c.stroke();
    }
    // rudder
    c.strokeStyle = 'rgba(243,234,216,.8)'; c.lineWidth = 2; c.beginPath();
    for (const x of ship.hullOffset ? [-12,12] : [0]) {
      c.moveTo(x,30); c.lineTo(x + Math.sin(-Boat.rudder)*10,30 + Math.cos(Boat.rudder)*10);
    }
    c.stroke();
    c.restore();
    byId('speed-astern').toggleAttribute('hidden', !Boat.backing);
    setReadout(byId('speed-value'), speedReading(''));
    const area=Math.round(100*Boat.area);
    showHelmReadout(Boat.rudder,area,input.sail);
    setReadoutAttribute(byId('spill-wind'), 'aria-pressed', String(input.spill));
    // Hold the advice until the bow is well off the wind. Let go at the edge and she luffs straight back.
    const stalled = this.stalled = Boat.u < 1 && Boat.drive <= 0 && Boat.awa < noGo + (this.stalled ? .35 : 0);
    // Reefing gains speed above this press. Keep the advice up until enough sail is in.
    const pressed = this.pressed = Boat.press > (this.pressed ? 2 : 2.5);
    const trimWarning = Boat.poleOut ? 'poleOut' : Boat.shoal ? (Boat.shoal.clear>0?'poleClear':'aground')
      : Boat.area < .02 ? 'trimSailDown' : Boat.aws < .8 && !HelmAssist.crew ? 'trimLightWind'
      : Boat.spill > .03 ? (input.spill ? (ship.squareRig ? 'trimSquareSpill' : 'trimMainSpill') : (ship.squareRig ? 'trimSquareDraw' : 'trimMainDraw'))
      : pressed && Boat.area > .4 ? 'trimPressed'
      : S.gust.k > 1.08 && Boat.heel > .30 && Math.abs(Boat.roll) > .24 ? 'trimGust'
      : Boat.area < .35 && Boat.u < .5 && !Anchorage.point ? 'trimMoreSail'
      : stalled ? (bearAwaySide(Boat) === 'port' ? 'trimNoGoPort' : 'trimNoGoStarboard') : Boat.trimErr === 1 ? 'trimSheetIn'
      : Boat.trimErr === -1 ? 'trimEaseSheet' : null;
    const reach = Boat.awa > 2.66 ? 'trimRun' : Boat.awa < 1.21 ? 'trimUpwind' : Boat.awa < 1.94 ? 'trimBeamReach' : 'trimBroadReach';
    const side = Boat.apparent[0] > 0 ? 'trimStarboard' : 'trimPort';
    showTrimReadout(trimWarning ?? (Boat.luff > .48 ? 'trimSailFlutter' : PassagePilot.departureHeading!==null ? 'trimHoldHelm' : 'trimSailDrawing'),
      trimWarning ? null : reach,side);
    setReadoutAttribute(byId('trim-mode'), 'aria-pressed', String(Boat.autoTrim));
    showRigReadout(Boat.autoTrim,area,ship.squareRig,Math.round(Math.abs(ship.squareRig ? Boat.yard : Boat.boom)*180/Math.PI),
      Math.round(Math.abs(Boat.roll)*180/Math.PI));
  }
};

// Sliders show the value they hold; the disabled quality slider reads Auto while the renderer chooses.
function showSetting(slider) {
  slider.labels[0].querySelector('output').value=slider.disabled?automaticQualityReadout():Math.round(slider.value*100)+'%';
}

export { UI };
