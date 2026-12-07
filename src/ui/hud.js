import { Boat } from '../vessels/boat-state.js';
import { byId, closeDeckTools, deckToolsOpen, setReadout, setReadoutAttribute } from './dom.js';
import { QS, fromRlyeh, isVoyagePreview, voyage, voyages } from '../voyage/catalog.js';
import { graphicsRecoveryKey, graphicsRecoveryMode, voyageStoragePrefix } from '../startup/cover-state.js';
import { Globe, SeaRegions } from '../world/geography.js';
import { TAU, clamp } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { Shipyard } from '../vessels/shipyard.js';
import { CALM_WIND, OVR, Weather } from '../world/weather.js';
import { DeckWash } from '../vessels/deck-wash.js';
import { keelDraft, waterplanes } from '../vessels/sailing.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { Snd } from '../audio/soundscape.js';
import { manualPace, recoveredVoyage } from '../voyage/routes.js';
import { selectVesselMesh, vessel } from '../render/scene-resources.js';
import { RT, RenderResolution } from '../render/targets.js';
import { Trail } from '../world/trail-and-storm.js';
import { DeckWalk } from '../voyage/deck-walk.js';
import { Cam } from '../voyage/camera.js';
import { Cabin } from '../voyage/cabin.js';
import { HomeBay } from '../voyage/home-bay.js';
import {
  Chart, TempleView, bearingDeg, bearingText, compassPoint, distanceText, noGoAngle
} from '../navigation/chart.js';
import { PassagePilot, SailTrial } from '../navigation/pilotage.js';
import {
  TouchHelm, bindSailingButton, cancelButtonOrder, cancelSailingButtons, input, resetInput,
  sailingKeySources, shipClock
} from '../input/helm.js';
import { Naturalist } from '../journal/naturalist.js';
import { Archaeology } from '../journal/archaeology.js';
import { Fishing } from '../fishing/angling.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { S } from '../voyage/state.js';
import { showDockModels } from '../render/passes/dock-preview.js';
import { Ledger } from '../storage/ledger.js';
import { voyageProgressPrefix } from '../storage/keys.js';
import { SaveArchive } from '../storage/save-archive.js';
import { ShoreSalvage } from '../harbour/shore-salvage.js';
import { MailRelay } from '../harbour/mail-relay.js';
import { Freight } from '../harbour/freight.js';
import { PortOffice } from '../harbour/port-office.js';
import { Anchorage } from '../voyage/anchorage.js';
import { CampShore } from '../camping/shore.js';
import { Mailwatch } from '../harbour/offshore-mail.js';
import { FogVoyage } from '../harbour/fog-voyage.js';
import { activateVoyageAudio, setSail } from '../startup/voyage.js';

/* ---------- HUD ---------- */
const skySymbols = {
  clear: '<circle cx="32" cy="32" r="7"/><path d="M32 19v-3m0 32v-3M19 32h-3m32 0h-3M23 23l-2-2m22 22-2-2m0-18 2-2M23 41l-2 2"/>',
  night: '<path d="M39 20a13 13 0 1 0 5 21 14 14 0 0 1-5-21Z"/><path d="M44 23v5m-2.5-2.5h5"/>',
  cloud: '<path d="M20 39a6 6 0 0 1 0-12 9 9 0 0 1 17-3 7.5 7.5 0 1 1 5 15Z"/>',
  overcast: '<path d="M25 25a6 6 0 0 1 11-4 5 5 0 0 1 7 5m-21 12a5 5 0 0 1 0-10 7 7 0 0 1 13-2 6 6 0 1 1 4 12Z"/><path d="M23 42h16"/>',
  drizzle: '<path d="M22 33a5 5 0 0 1 0-10 8 8 0 0 1 15-2 6 6 0 1 1 4 12Zm5 6-1 2m10-1-1 2"/>',
  rain: '<path d="M21 34a5 5 0 0 1 0-10 8 8 0 0 1 15-2 6 6 0 1 1 5 12Zm4 5-2 5m10-5-2 5m10-5-2 5"/>',
  heavyRain: '<path d="M21 32a5 5 0 0 1 0-10 8 8 0 0 1 15-2 6 6 0 1 1 5 12Zm1 5-3 6m10-7-4 8m11-7-3 6m10-7-4 8"/>',
  downpour: '<path d="M21 30a5 5 0 0 1 0-10 8 8 0 0 1 15-2 6 6 0 1 1 5 12Zm2 5-3 6m10-7-5 10m12-9-3 6m10-7-5 10m-17 0-1 2m11-2-1 2"/>',
  storm: '<path d="M22 33a5 5 0 0 1 0-10 8 8 0 0 1 15-2 6 6 0 1 1 4 12h-4"/><path d="m31 29-6 10h7l-3 8 12-13h-8l3-5" fill="#d5ad69" stroke-width="1"/>',
  gale: '<path d="M17 28h18a5 5 0 1 0-5-5m-10 11h23a4 4 0 1 0-4-4m-22 9h14a4 4 0 1 1-4 4"/>',
  tempest: '<path d="M17 26h17a5 5 0 1 0-5-5m-10 11h24a4 4 0 1 0-4-4m-21 14q5 1 10-5-1 5 3 6 5 1 12-5"/>',
  breeze: '<path d="M19 30h17a4 4 0 1 0-4-4m-11 10h10q5 0 7-3"/>',
  fog: '<path d="M20 25h20m-16 5h21m-27 5h23m-18 5h20"/>',
  calm: '<path d="M18 29q5-4 10 0t10 0t9 0m-29 8q5-4 10 0t10 0t9 0"/>',
};
function skyReading(W, sunY=Sky.sunDir[1]) {
  if (W.lightning > .46) return ['storm','雷暴'];
  if (W.wind > 21) return ['tempest','风暴'];
  if (W.rain > .90) return ['downpour','暴雨'];
  if (W.rain > .62) return ['heavyRain','大雨'];
  if (W.rain > .25) return ['rain','中雨'];
  if (W.rain > .05) return ['drizzle','小雨'];
  if (W.fogA > .42) return ['fog','有雾'];
  if (W.wind >= 13.9) return ['gale','大风'];
  if (W.wind < CALM_WIND) return ['calm','无风'];
  if (W.wind < 3.4) return ['breeze','微风'];
  if (W.cloud > .77) return ['overcast','阴天'];
  if (W.cloud > .47) return ['cloud','多云'];
  return sunY < -.05 ? ['night','晴夜'] : ['clear','晴朗'];
}
const UI = {
  toastT: 0, t: 0, chartT: 0, hidden: false, weatherSign: '', previewHotkeys: true,
  init() {
    let ticks = '';
    for (let i = 0; i < 36; i++) {
      const len = i%3 === 0 ? 4 : 1.8;
      ticks += '<path class="ticks" d="M32 7v' + len + '" transform="rotate(' + i*10 + ' 32 32)"/>';
    }
    for (const g of document.querySelectorAll('.dial-case')) {
      g.innerHTML = '<circle class="rim" cx="32" cy="32" r="30"/><circle class="track" cx="32" cy="32" r="27"/>' + ticks;
    }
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
      try { manualPace.fast=localStorage.getItem('lone-sail.manual-pace')==='3'; } catch {}
    }
    byId('manual-pace').onclick=()=>{
      manualPace.fast=!manualPace.fast;
      if (!voyage && !fromRlyeh) {
        try { localStorage.setItem('lone-sail.manual-pace',manualPace.fast?'3':'1'); } catch {}
      }
      manualPace.sync();
    };
    TouchHelm.init();
    for (const button of document.querySelectorAll('[data-steer]')) bindSailingButton(button);
    document.addEventListener('focusin',e=>{
      if (sailingKeySources.size && e.target.closest('dialog[open]')) cancelSailingButtons();
    });
    for (const id of ['volM','volA']) {
      const slider=byId(id), key='lone-sail.'+id;
      try {
        const raw=localStorage.getItem(key), value=Number(raw);
        if (raw?.trim() && Number.isFinite(value) && value>=0 && value<=1) slider.value=String(value);
      } catch {}
      slider.addEventListener('input', () => {
        try { localStorage.setItem(key,slider.value); } catch {}
        this.applyVol();
      });
    }
    for(const [id,layer] of [['camp-fire-sound','fireOn'],['camp-roof-sound','rainOn']]){
      const input=byId(id), key='lone-sail.'+id;
      try { input.checked=localStorage.getItem(key)!=='0'; } catch {}
      CampAudio[layer]=input.checked;
      input.addEventListener('change',()=>{
        try { localStorage.setItem(key,input.checked?'1':'0'); } catch {}
        CampAudio.setEnabled(layer,input.checked);
      });
    }
    try { Snd.musicOn=localStorage.getItem('lone-sail.music-muted')!=='1'; } catch {}
    byId('music-toggle').onclick=()=>this.toggleMusic();
    this.applyVol();
    if (graphicsRecoveryMode) {
      byId('graphics-recovery-note').hidden=false;
      byId('graphics-normal').onclick=()=>{
        try { sessionStorage.removeItem(graphicsRecoveryKey); } catch {}
        const url=new URL(location.href);
        if (url.searchParams.get('graphics')==='safe') url.searchParams.delete('graphics');
        if (url.href===location.href) location.reload();
        else location.replace(url);
      };
    }
    const quality = byId('qual'), autoQuality = byId('auto-quality');
    const eco = byId('eco-quality');
    try {
      const saved = Number(localStorage.getItem('lone-sail.quality'));
      if (saved >= +quality.min && saved <= +quality.max) {
        quality.value = String(saved); RT.quality = +quality.value;
        RenderResolution.automatic = false;
      }
    } catch {}
    try { RenderResolution.eco=localStorage.getItem('lone-sail.eco-quality')==='1'; } catch {}
    eco.checked=RenderResolution.eco;
    eco.addEventListener('change', () => {
      RenderResolution.observe(0);
      RenderResolution.eco=eco.checked;
      try { localStorage.setItem('lone-sail.eco-quality',String(+eco.checked)); } catch {}
    });
    autoQuality.checked = quality.disabled = RenderResolution.automatic;
    autoQuality.addEventListener('change', () => {
      RenderResolution.automatic = quality.disabled = autoQuality.checked;
      RenderResolution.level = 6;
      RenderResolution.observe(0);
      try {
        if (autoQuality.checked) localStorage.removeItem('lone-sail.quality');
        else localStorage.setItem('lone-sail.quality', quality.value);
      } catch {}
    });
    quality.addEventListener('input', () => {
      RT.quality = +quality.value;
      try { localStorage.setItem('lone-sail.quality', quality.value); } catch {}
    });
    try { this.previewHotkeys = localStorage.getItem('lone-sail.preview-hotkeys') !== '0'; } catch {}
    const previewKeys = byId('preview-hotkeys');
    previewKeys.checked = this.previewHotkeys;
    previewKeys.addEventListener('change', () => {
      this.previewHotkeys = previewKeys.checked;
      try { localStorage.setItem('lone-sail.preview-hotkeys', this.previewHotkeys ? '1' : '0'); } catch {}
    });
    byId('save-export').onclick = () => SaveArchive.exportFile();
    if (isVoyagePreview()) {
      byId('campaign-save-help').hidden=true;
      byId('campaign-save-buttons').hidden=true;
      byId('preview-save-help').hidden=false;
    }
    byId('save-import').onclick = () => byId('save-import-file').click();
    byId('save-import-file').onchange = async e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) await SaveArchive.importFile(file);
    };
    try {
      const notice=sessionStorage.getItem(voyageStoragePrefix+'import-result');
      if (notice) {
        sessionStorage.removeItem(voyageStoragePrefix+'import-result');
        byId('save-status').textContent=notice; this.toast(notice);
      }
    } catch {}
    this.cv = byId('gauge'); this.cx = this.cv.getContext('2d');
    const mode = byId('weather-mode');
    const course = byId('scene-course'), depart = byId('scene-sail');
    const seaCourses=document.createElement('optgroup'); seaCourses.label='海图航线';
    const mythCourses=document.createElement('optgroup'); mythCourses.label='海上异闻';
    for (const v of voyages) {
      if (v.region || v.waterMark) seaCourses.append(new Option(v.title,v.id));
      else if(v.mythSite) mythCourses.append(new Option(v.title,v.id));
      else course.add(new Option(/^\d+$/.test(v.id) ? v.id+'　'+v.title : v.title,v.id));
    }
    course.append(mythCourses,seaCourses);
    if (voyage) {
      course.value = voyage.id; depart.target = '_self'; depart.textContent = '切换航线';
    }
    const routeLink = () => {
      const url = new URL(location.href);
      url.searchParams.delete('encounter'); url.searchParams.set('scene', course.value);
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
      this.surgeButton.textContent = '海啸长浪经过中';
      UI.toast('海啸长浪正在从外海传来');
    };
    OVR.forEach((preset,i) => mode.add(new Option(preset.name, i)));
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
          status.textContent='船只档案已保存。';
        }
      } catch (error) { status.textContent=error.message; }
      finally { delete form.dataset.saving; this.syncFleetIdentity(); }
    };
    for (const ship of [...FLEET].sort((a,b)=>a.price-b.price)) {
      const wrap = document.createElement('article');
      wrap.className = 'fleet-card';
      wrap.dataset.vessel = ship.id;
      const card = document.createElement('button'); card.className = 'fleet-ship';
      card.type='button';
      card.dataset.ship = ship.id;
      card.innerHTML = `<canvas width="320" height="196" aria-hidden="true"></canvas>
        <span class="ship-profile"><span class="ship-state"><svg class="icon" aria-hidden="true"><use href="#pi-helm"/></svg>驾驶中</span>
          <bdi class="ship-name"></bdi><span class="ship-handling">${ship.handling}</span>
          <span class="ship-pills"></span>
          <span class="ship-spec"><span class="ship-type">${Shipyard.grades[ship.grade]} · ${ship.type}</span><span class="ship-length">船长 ${ship.length} 米</span><span class="ship-length">空载 ${(waterplanes.get(ship).hydro.dryMassKg/1000).toFixed(1)} 吨</span><span class="ship-length">载重 ${ship.capacityKg} 公斤</span><span class="ship-length">吃水 ${keelDraft(ship).toFixed(2)} 米</span><span class="ship-length">抗浪 ${Math.round(ship.seaworthiness*100)}</span><span class="ship-length">舵效 ${Math.round(ship.helm*100/ship.inertia)}</span><span class="ship-length" data-load hidden></span></span>
          <span class="ship-note">${ship.note}</span><span class="ship-board"></span>
        </span>`;
      card.onclick = async () => {
        if (this.fleetBusy) return;
        if (ship===Boat.ship) {byId('fleet').close(); return;}
        if (Anchorage.point && ship!==Boat.ship) {
          byId('fleet').close();
          this.toast('先起锚，再换船');
          return;
        }
        this.fleetBusy=true;
        this.markShip();
        try {
          const preview=isVoyagePreview(), purchase=!Ledger.state.fleet.owned[ship.id];
          if (!preview) await Shipyard.board(ship,purchase);
          this.board(ship);
          try { localStorage.setItem(voyageProgressPrefix()+'ship',ship.id); } catch {}
          byId('fleet').close();
          this.toast(Shipyard.displayName(ship)+' · '+(preview?'试航':purchase?'已购并换乘':'已换乘'));
        } catch(error) {
          byId('fleet-status').textContent=error.message;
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
    this.markShip();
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
    SailTrial.stop(); selectVesselMesh(ship); Boat.ship = ship; Boat.airRig = null; Boat.spill = 0;
    Boat.billow=Boat.jibBillow=Boat.luff=Boat.jibLuff=0; Cam.first = true; Cam.deckEye = null;
    Trail.reset();
    this.markShip();
  },
  toggleTrim() {
    const auto = !Boat.autoTrim;
    if (auto) { cancelButtonOrder('KeyQ'); cancelButtonOrder('KeyE'); }
    PassagePilot.stop('已接管调帆'); Boat.autoTrim = auto;
    this.toast(auto ? '自动调帆已开启' : '手动调帆 · 收索或松索调整帆角');
    this.gauge();
  },
  startTrial() {
    if (Fishing.phase !== 'off' || TempleView.active) { this.toast('先回水面再试航'); return; }
    Cabin.close();
    const reason = SailTrial.start();
    if (reason) { this.toast(reason); return; }
    PassagePilot.stop('已接管船舵'); setSail();
    this.trialIndex = SailTrial.index;
    this.trialReadout();
    this.toast('从红旗和白旗之间驶过');
  },
  trialReadout() {
    const trial = SailTrial, idle = trial.phase === 'idle', done = trial.phase === 'finished';
    byId('trial-panel').toggleAttribute('hidden', TempleView.active);
    byId('trial-start').toggleAttribute('hidden', !idle || TempleView.active);
    byId('trial-card').toggleAttribute('hidden', idle);
    if (idle) return;
    const labels = ['横风起速', '抢上风标', '放帆冲线'];
    const clock = t => Math.floor(t/60) + '′' + String(Math.floor(t%60)).padStart(2,'0') + '″';
    const leg = byId('trial-leg'), fix = byId('trial-fix'), tip = byId('trial-tip');
    const flag = done ? '三门完航' : (trial.index+1) + '/3　' + labels[trial.index];
    setReadout(leg, flag);
    setReadout(byId('trial-time'), clock(trial.elapsed));
    byId('trial-again').toggleAttribute('hidden', !done);
    this.trialPlot(trial);
    if (done) {
      setReadout(fix, trial.splits.map((t,i) => ['横风','上风','冲线'][i]+' '+clock(t)).join('　'));
      setReadout(tip, trial.previous ? '上一趟参考 '+clock(trial.previous.elapsed) : '');
      return;
    }
    if (trial.index !== this.trialIndex) {
      this.toast('已过第'+trial.index+'门 · 用时 '+clock(trial.splits[trial.index-1]));
      this.trialIndex = trial.index;
    }
    const vmg = trial.vmg * 1.944, gate = trial.currentGate;
    setReadout(fix, bearingText(trial.bearing) + ' · ' + distanceText(trial.range) + '　向标 ' + vmg.toFixed(1) + ' 节');
    const approach = compassPoint(bearingDeg(Math.atan2(gate.dx,-gate.dz)));
    if (trial.missed) setReadout(tip, '错过旗门，绕回'+approach+'侧再进门');
    else if (Boat.area < .06) setReadout(tip, '帆已收尽，升帆恢复航速');
    else if (Boat.backing) setReadout(tip, '船在倒航，反舵让船头偏离来风');
    else if (trial.range < Math.max(gate.half*2, Boat.ship.length*1.8)) {
      const next = trial.gates[trial.index+1];
      const turn = next && (gate.dx*next.dz - gate.dz*next.dx > 0 ? '右转' : '左转');
      setReadout(tip, next ? '穿过双旗后'+turn+'，'+(trial.index === 0 ? '抢上风标' : '顺风返航') : '从'+approach+'侧穿过双旗就到终点');
    }
    else if (trial.index === 1) setReadout(tip, '斜迎风走，留足船速再换舷');
    else if (trial.index === 2) setReadout(tip, '转向最后一道门，斜顺风可松索');
    else setReadout(tip, '沿罗盘金标寻找双旗，留意下一门的转向');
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
    this.toast(i < 0 ? '逐渐恢复自然天气' : '天气渐转' + OVR[i].name);
  },
  markShip(resetIdentity=false) {
    const list=byId('fleet-list'), seaStrip=byId('fleet-seamanship');
    const preview=isVoyagePreview(), account=Ledger.state, port=PortOffice.atPort();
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
          ['领航历', s.helm.turn+' 笔交割'+(s.helm.lens?' · 灯塔已亮':'')],
          ['渔火历', '鱼谱 '+s.hearth.species+' 种 · 交菜 '+s.hearth.orders+' 次'],
          ['博物历', '实拍 '+s.lore.photos+' · 发现 '+s.lore.discoveries+(s.lore.weather?' · 已测候':'')],
          ['钱袋与船险', account.coins+' 银币'+(salvageCount?' · 待打捞 '+salvageCount:'')+(wrecks?' · 沉船标 '+wrecks:'')]
        ];
        for (const [label,val] of items) {
          const cell=document.createElement('div'); cell.className='seamanship-cell';
          const dt=document.createElement('span'); dt.textContent=label;
          const dd=document.createElement('strong'); dd.textContent=val;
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
      wrap.dataset.state=aboard?'aboard':salvage?'salvage':owned?'owned':unlock.unlocked?'unlocked':'locked';
      card.setAttribute('aria-pressed', String(aboard));
      setReadout(card.querySelector('.ship-name'), salvage?.name || Shipyard.displayName(ship));
      const pills=card.querySelector('.ship-pills');
      pills.replaceChildren();
      const addPill=(text,tone)=>{
        const tag=document.createElement('span'); tag.className='ship-pill'; tag.dataset.tone=tone; tag.textContent=text; pills.append(tag);
      };
      if (!preview && Ledger.loaded) {
        if (salvage) {
          addPill('待打捞 · 30% = '+salvage.fee+' 银币','salvage');
        } else if (owned && ship.price>0) {
          addPill(policy?'已投保 · 余 '+policy.remaining+'/'+policy.total+' 期':'未投保 · 海难即失船', policy?'insured':'uninsured');
          addPill('总值 '+val.total+' · 捞 '+val.salvageFee,'value');
        } else if (owned && !ship.price) {
          addPill('免费兜底船','free');
        } else if (ship.price>0) {
          addPill(unlock.unlocked?'优待凭照已解锁':'可商行直购 · 免任务', unlock.unlocked?'voucher':'direct');
          if (!unlock.unlocked) addPill('优待价 '+unlock.price,'muted');
        }
      }
      const needCoins=!owned && !salvage && account.coins<unlock.activePrice;
      const block=!preview && (salvage?'沉船待打捞':(Shipyard.berthBlock(ship,account) || (needCoins?'银币不足':'')));
      card.disabled=!aboard && (this.fleetBusy || (!preview && (!Ledger.loaded || !!block)));
      let action;
      if (preview) action='试航';
      else if (salvage) action='沉没待打捞 · '+salvage.fee+' 银币';
      else if (owned) action='已购 · 换乘';
      else if (unlock.unlocked) action='优待购船 · '+unlock.price+' 银币';
      else action='商行直购 · '+unlock.directPrice+' 银币';
      card.querySelector('.ship-board').textContent=block && !salvage?action+' · '+block:action;
      const load=card.querySelector('[data-load]');
      load.hidden=!aboard || !Freight.cargoKg;
      if (!load.hidden) load.textContent='载货 '+Number(Freight.cargoKg.toFixed(2))+' 公斤';

      extra.replaceChildren();
      if (preview || !Ledger.loaded) {
        extra.hidden=true;
      } else if (salvage) {
        extra.hidden=false;
        Shipyard.renderSalvageEntries(extra, {...account, fleet:{...account.fleet, salvage:{[ship.id]:salvage}}}, port, 'fleet', runFleetAction);
      } else if (!owned && ship.price>0) {
        extra.hidden=false;
        if (unlock.unlocked) {
          const line=document.createElement('p'); line.className='ship-voucher-ready';
          const saved=unlock.directPrice-unlock.price;
          line.textContent='已达优待凭照（三线任一即可），省 '+saved+' 银币（原商行直购 '+unlock.directPrice+'）。';
          extra.append(line);
        } else {
          const details=document.createElement('details'); details.className='ship-unlock'; details.open=wasOpen;
          const summary=document.createElement('summary');
          summary.textContent='任务解锁优待价 '+unlock.price+' 银币（省 '+(unlock.directPrice-unlock.price)+'，三线任一即可）';
          const ul=document.createElement('ul'); ul.className='ship-unlock-list'; ul.setAttribute('role','list');
          for (const path of unlock.paths) {
            const li=document.createElement('li'); li.dataset.done=String(path.done);
            const tag=document.createElement('strong'); tag.textContent=(path.done?'✓ ':'○ ')+path.label;
            const desc=document.createElement('span'); desc.textContent=path.summary;
            li.append(tag,desc); ul.append(li);
          }
          details.append(summary,ul);
          extra.append(details);
        }
      } else if (owned && ship.price>0) {
        extra.hidden=false;
        const bar=document.createElement('div'); bar.className='ship-policy-bar';
        const info=document.createElement('small');
        const quote=Shipyard.insuranceQuote(ship,account);
        info.textContent=policy
          ? '按船船险余 '+policy.remaining+'/'+policy.total+' 期 · 总费用 '+val.total+'（30% 打捞 '+val.salvageFee+'）'
          : '未投保 · 总费用 '+val.total+' 银币（投保 4 期需 '+quote.premium+' 银币，沉船可花 '+val.salvageFee+' 打捞）';
        bar.append(info);
        if (!policy || policy.remaining<=1) {
          const ins=document.createElement('button'); ins.type='button'; ins.className='ship-insure-btn';
          ins.dataset.fleetInsure=ship.id;
          ins.textContent=(policy?'续保 ':'投保 ')+quote.premium+' 银币';
          ins.setAttribute('aria-label',Shipyard.displayName(ship)+' · '+ins.textContent);
          ins.disabled=!port || this.fleetBusy || account.coins<quote.premium;
          ins.onclick=()=>runFleetAction(()=>Shipyard.insure(port.id,ship.id,quote.premium));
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
    const name=Shipyard.displayName(Boat.ship);
    const activePolicy=Boat.ship.price>0 ? Shipyard.policyOf(Boat.ship.id) : null;
    const riskSuffix=!preview && Ledger.loaded && Boat.ship.price>0 ? (activePolicy?' · 已投保':' · 未投保') : '';
    byId('fleet-open').title = '船坞（B） · ' + name + ' · ' + Boat.ship.type + riskSuffix;
    setReadout(byId('deck-vessel'),name);
  },
  syncFleetIdentity(resetFields=false) {
    const form=byId('fleet-identity'), name=byId('fleet-name'), dye=byId('fleet-dye');
    const ship=Boat.ship, fit=Shipyard.fit(ship.id);
    const changedShip=resetFields || name.dataset.profileVessel!==ship.id;
    if (changedShip || name.value===name.dataset.saved) name.value=fit.name || '';
    name.dataset.profileVessel=ship.id; name.dataset.saved=fit.name || '';
    name.placeholder=ship.name;
    const owned=Array.isArray(fit.wardrobe)?fit.wardrobe:[];
    const colors=Object.keys(Shipyard.dyes).filter(id=>id==='original' || owned.includes(id));
    if (colors.join(',')!==dye.dataset.colors) {
      dye.replaceChildren(...colors.map(id=>new Option(Shipyard.dyes[id].name,id)));
      dye.dataset.colors=colors.join(',');
      dye.value=fit.dye;
    }
    if (changedShip || dye.value===dye.dataset.saved) dye.value=fit.dye;
    dye.dataset.saved=fit.dye;
    const busy=!Ledger.loaded || isVoyagePreview() || !VoyageSurvival.canAct || Object.hasOwn(form.dataset,'saving');
    name.readOnly=busy;
    dye.disabled=busy || !PortOffice.atPort() || colors.length<2;
    form.querySelector('button').disabled=busy ||
      (name.value===name.dataset.saved && (dye.disabled || dye.value===dye.dataset.saved));
  },
  leaveChart() {
    byId('chart').close();
    if (PortOffice.panel.open) PortOffice.panel.close();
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
      const close=panel.querySelector('.panel-close');
      close.title=fromOffice?'返回港务':'关闭海图';
      close.setAttribute('aria-label',close.title);
    }
    resetInput(); this.hidden = false; byId('hud').classList.remove('hud-hidden');
    panel.showModal();
    if (id === 'chart' || id === 'help') Snd.unfoldPaper(id === 'chart');
    if (id === 'help') {
      const view=byId('sailing-view');
      view.value=String(Cam.mode);
      view.disabled=CampShore.active || Fishing.phase!=='off' || TempleView.active;
    }
    if (id === 'chart') Chart.draw();
    if (id === 'fleet') {
      byId('fleet-status').textContent=isVoyagePreview()?'试航场景':'持有 '+Ledger.state.coins+' 银币';
      byId('fleet-identity-status').textContent='';
      this.markShip(true);
      panel.querySelector('[aria-pressed=true]').focus();
      showDockModels();
    }
  },
  toggleMusic() {
    Snd.musicOn=!Snd.musicOn;
    try { localStorage.setItem('lone-sail.music-muted',Snd.musicOn?'0':'1'); } catch {}
    this.applyVol();
    UI.toast(Snd.musicOn?'音乐开启':'音乐静音');
  },
  applyVol() {
    Snd.setVol(+byId('volM').value, +byId('volA').value);
    const music=byId('music-toggle');
    music.setAttribute('aria-pressed',String(Snd.musicOn));
    music.textContent=Snd.musicOn?'音乐开启':'音乐静音';
  },
  toast(s,kind='') { const c=byId('toast'); c.dataset.kind=kind; c.textContent=s; c.style.opacity=1; this.toastT=2.4; },
  update(dt, W) {
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) byId('toast').style.opacity = 0; }
    this.chartT -= dt;
    if (byId('chart').open && this.chartT <= 0) { Chart.draw(); this.chartT = .3; }
    this.t -= dt; if (this.hidden || this.t > 0) return; this.t = .1;
    if (this.surgeButton.disabled && !Waves.surge) {
      this.surgeButton.disabled = false;
      this.surgeButton.textContent = '试一次海啸长浪';
    }
    if (Naturalist.active) Naturalist.update();
    FogVoyage.hud();
    ShoreSalvage.hud(); MailRelay.hud(); Mailwatch.update(); Anchorage.sync(); Archaeology.hud();
    const bft = [0.3, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7].findIndex(v => W.wind < v);
    const deg = bearingDeg(-Boat.heading);
    const dir = compassPoint(deg);
    setReadout(byId('course-read'), bearingText(deg) + ' ' + dir);
    setReadoutAttribute(byId('rose'), 'transform', 'rotate(' + Boat.heading*180/Math.PI + ' 32 32)');
    setReadoutAttribute(byId('hour-hand'), 'transform', 'rotate(' + Weather.hour*30 + ' 32 32)');
    setReadoutAttribute(byId('min-hand'), 'transform', 'rotate(' + (Weather.hour%1)*360 + ' 32 32)');
    setReadout(byId('clock-read'), shipClock() + (Weather.paused ? ' Ⅱ' : ''));
    const [sign, name] = skyReading(W);
    if (sign !== this.weatherSign) { this.weatherSign = sign; byId('sky-sign').innerHTML = skySymbols[sign]; setReadout(byId('weather-read'), name); }
    const pilot = Chart.pilotage();
    PassagePilot.sync(pilot);
    const windName = pilot.windFrom === null ? '风微 ' : compassPoint(pilot.windFrom) + '风 ';
    const water = PortOffice.atPort()?.name || SeaRegions.at(Weather.absX(),Weather.absZ())?.name || '公海';
    setReadout(byId('deck-location'), water);
    setReadout(byId('deck-vessel'), Shipyard.displayName(Boat.ship));
    const clockNote=S.clockSlowed ? ' · 航行时钟已减速' : '';
    setReadout(byId('status'), windName + (bft < 0 ? 12 : bft) + ' 级 · 浪高 ' + Waves.Hs.toFixed(1) + ' 米 · 已航 ' + distanceText(S.dist,2) + clockNote);
    Chart.updateRoute(pilot); this.gauge(); manualPace.sync(); this.trialReadout();
  },
  gauge() {
    const c = this.cx, cx = 95, cy = 92, R = 70;
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    c.save(); c.translate(cx, cy);
    c.fillStyle = 'rgba(15,42,49,.74)'; c.beginPath(); c.arc(0, 0, R+3, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(228,199,143,.75)'; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke();
    // No-go zone and wind arrows: convert world dir to screen (bow up, port left)
    const f = Boat.fwd(), sx = [Math.cos(Boat.heading), -Math.sin(Boat.heading)];
    const toScr = v => { const lx = v[0] * sx[0] + v[1] * sx[1], lz = v[0] * f[0] + v[1] * f[1]; return [-lx, -lz]; };
    const tw = Boat.tw, twl = Math.hypot(tw[0], tw[1]) || 1;
    const from = toScr([-tw[0] / twl, -tw[1] / twl]); const fa = Math.atan2(from[1], from[0]);
    c.fillStyle = 'rgba(255,120,90,.10)'; c.beginPath(); c.moveTo(0, 0);
    // The same boat-local apparent wind drives the sails, pennant and vane.
    const aa = Math.atan2(Boat.apparent[1], Boat.apparent[0]);
    const noGo = noGoAngle(Boat.ship);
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
    setReadout(byId('speed-read').firstElementChild, Boat.backing ? '倒航 ' + (-Boat.u*1.944).toFixed(1) : (Math.max(Boat.u,0)*1.944).toFixed(1));
    const rudderDeg=Math.round(Math.abs(Boat.rudder)*180/Math.PI);
    const blade=rudderDeg ? (Boat.rudder>0 ? '左舵 ' : '右舵 ')+rudderDeg+'°' : '中舵';
    const area=Math.round(100*Boat.area);
    const sail=area===100 ? '满帆' : area===0 ? '落帆' : input.sail>0 ? '升帆' : input.sail<0 ? '降帆' : '帆';
    setReadout(byId('helm-read'),blade+' · '+sail+' '+area+'%');
    const windAlongBow=Math.cos(Waves.windAng+S.gust.dir-Boat.heading);
    const windward = Boat.apparent[0] > 0 ? '右舷' : '左舷';
    const reach = Boat.awa > 2.66 ? '顺风' : windward + (Boat.awa < 1.21 ? '迎风' : Boat.awa < 1.94 ? '横风' : '斜顺风');
    setReadoutAttribute(byId('spill-wind'), 'aria-pressed', String(input.spill));
    setReadout(byId('trim-read'), input.ahead && !input.spill ? (Weather.cur.wind<.8 ? '微风 · 缓缓前行'
      : windAlongBow<-.55 ? '逆风 · 缓速前进' : windAlongBow>.55 ? '顺风 · 加速前进' : '横风 · 加速前进')
      : Boat.area < .02 ? '帆已落下' : Boat.aws < .8 ? '风微 · 等待来风'
      : Boat.spill > .03 ? (input.spill ? (ship.squareRig ? '正提下层横帆脚' : '主帆索已松开') : (ship.squareRig ? '下层横帆重新展开' : '主帆重新吃风'))
      : S.gust.k > 1.08 && Boat.heel > .30 && Math.abs(Boat.roll) > .24 ? '阵风压舷 · 可卸风'
      : Boat.awa < noGo ? '迎风失速 · 偏离来风' : Boat.trimErr === 1 ? '帆在抖 · 收紧帆索'
      : Boat.trimErr === -1 ? '帆太紧 · 放松帆索' : reach + (Boat.luff > .48 ? ' · 帆缘拍动' : PassagePilot.departureHeading!==null ? ' · 出港稳舵' : ' · 帆已吃风'));
    setReadoutAttribute(this.cv,'title',(ship.squareRig ? '横桁角 ' : '帆角 ') + Math.round(Math.abs(ship.squareRig ? Boat.yard : Boat.boom)*180/Math.PI) + '°');
    setReadoutAttribute(byId('trim-mode'), 'aria-pressed', String(Boat.autoTrim));
    setReadout(byId('trim-mode'), (Boat.autoTrim ? '自动调帆' : '手动调帆') + ' · 帆 ' + Math.round(Boat.area * 100) + '%');
    setReadout(byId('rig-read').lastElementChild, this.cv.title + ' · 横倾 ' + Math.round(Math.abs(Boat.roll) * 180 / Math.PI) + '°');
  }
};

export { UI, skyReading };
