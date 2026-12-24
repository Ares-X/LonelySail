import { t } from '../i18n/language.js';
import { Activity } from '../voyage/activity.js';
import { bootRoot, requestDeparture } from '../startup/cover-state.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, closeDeckTools, deckToolsOpen, toast } from '../ui/dom.js';
import { QS, isVoyagePreview } from '../voyage/catalog.js';
import { underway } from '../voyage/state.js';
import { canvas } from '../render/context.js';
import { clamp, smooth } from '../core/math.js';
import { helmAxisValueText } from '../i18n/player-settings.js';
import { Weather } from '../world/weather.js';
import { Birds } from '../wildlife/seabirds.js';
import { Whales } from '../wildlife/whales.js';
import { DeckWalk } from '../voyage/deck-walk.js';
import { Cam } from '../voyage/camera.js';
import { Cabin } from '../voyage/cabin.js';
import { TempleView } from '../voyage/temple-view.js';
import { PassagePilot } from '../navigation/pilotage.js';
import { Naturalist } from '../journal/naturalist.js';
import { Fishing } from '../fishing/angling.js';
import { FishingSound, FishingStation, toggleFishing } from '../fishing/station-and-sound.js';
import { FishingHUD, FishingLead } from '../fishing/catch-journal.js';
import { DeepLine } from '../fishing/deep-line.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { PortOffice } from '../harbour/port-office.js';
import { CampShore } from '../camping/shore.js';
import { setSail, UI } from '../voyage/aboard.js';

/* ---------- input ---------- */
const Keys = {};
const helmKeys=new Set(['KeyA','KeyD','KeyW','KeyS','KeyQ','KeyE','KeyX','KeyZ','KeyO','ArrowLeft','ArrowRight','ArrowUp','ArrowDown']);
const input = { steer: 0, sail: 0, sheet: 0, spill: false, crew: false };
// The helm command builds with a sustained press. The blade and the hull
// still answer through the same rudder actuator and stern water flow.
const keyHelm = {
  side:0, held:0, pending:0,
  pressedSide() {
    return Number(!!(Keys.KeyA || Keys.ArrowLeft)) - Number(!!(Keys.KeyD || Keys.ArrowRight));
  },
  sample(dt) {
    releaseInactiveTrollingHelm();
    const side = this.pressedSide() || this.pending;
    this.pending = 0;
    if (TouchHelm.axis !== null || !side) {
      this.side = this.held = 0;
      return TouchHelm.axis ?? 0;
    }
    if (side !== this.side) {
      // Start counterhelm promptly when the blade is still over to the other side.
      this.held = .55 * smooth(.08,.48,-side*Boat.rudder);
      this.side = side;
    }
    const fraction = .48 + .52*smooth(.08,.48,this.held+dt*.5);
    this.held = Math.min(.62,this.held+dt);
    return side*fraction;
  }
};
// A short haul is an order to move a fifth of the sail. The halyard still
// travels in helm time, including when the whole press falls between frames.
const keyHalyard = {
  target:null, rate:.3,
  side() {
    return Number(!!(Keys.KeyW || Keys.ArrowUp)) - Number(!!(Keys.KeyS || Keys.ArrowDown));
  },
  order(side) {
    if (!side) { this.target=null; return; }
    const extend=this.target!==null && side*(this.target-Boat.area)>0;
    this.target=clamp((extend ? this.target : Boat.area)+side*.2,0,1);
  },
  sample(dt) {
    const held=this.side();
    if (this.target===null || dt<=0) return held;
    const gap=this.target-Boat.area, travel=this.rate*dt;
    // At an end stop let the hull's existing clamp finish the stroke.
    // A fractional last haul can otherwise leave a sliver of sail set.
    if (this.target===0 || this.target===1) {
      if (Math.abs(gap)<=travel) this.target=null;
      return held || Math.sign(gap);
    }
    if (Math.abs(gap)<=travel+1e-8) this.target=null;
    return held || clamp(gap/travel,-1,1);
  }
};
// A shortcut, a focused button and multiple fingers can hold the same order.
const sailingKeySources = new Map();
const trollingShortcut=Symbol('trolling helm'), trollingShortcuts=new Set(), retiredTrollingKeys=new Set();
const trollingPointers=new Map();
const trollingHeld=source=>source===trollingShortcut || trollingPointers.has(source);
// Under tow every sailing key is live. With a big fish on, A and D work the
// rod, so only the halyard answers.
const towingOrder=code=>Fishing.fightHelm ? code==='KeyW' || code==='KeyS' : Fishing.towingHelm && helmKeys.has(code);
let fightOrders=false;
const towingTouch=()=>Fishing.towingHelm && matchMedia('(pointer:coarse)').matches;
function releaseTrollingPointer(pointer) {
  const {button,code}=trollingPointers.get(pointer);
  releaseSailingKey(code,pointer);
  trollingPointers.delete(pointer);
  if (button.hasPointerCapture(pointer)) button.releasePointerCapture(pointer);
}
function releaseInactiveTrollingHelm() {
  if ((trollingShortcuts.size || trollingPointers.size || TouchHelm.trolling) && (!Fishing.towingHelm || Fishing.fightHelm!==fightOrders)) releaseTrollingHelm();
  fightOrders=Fishing.fightHelm;
}
function releaseTrollingHelm() {
  for (const code of trollingShortcuts) {
    retiredTrollingKeys.add(code);
    releaseSailingKey(code,trollingShortcut);
  }
  trollingShortcuts.clear();
  for (const pointer of trollingPointers.keys()) releaseTrollingPointer(pointer);
  if (TouchHelm.trolling) TouchHelm.release();
}
function pressSailingKey(code, source='shortcut') {
  if (helmKeys.has(code)) DeckWalk.takeHelm();
  let sources=sailingKeySources.get(code);
  if (!sources) {
    sources=new Set();
    sailingKeySources.set(code,sources);
  }
  sources.add(source);
  if (Keys[code]) return;
  // A complete tap can land between two rendered frames.
  const before = keyHelm.pressedSide(), sailBefore=keyHalyard.side();
  Keys[code] = true;
  const after = keyHelm.pressedSide();
  const sailAfter=keyHalyard.side();
  // Troll steering is a held order, never a queued command after the angler takes over.
  if (!trollingHeld(source) && sailAfter!==sailBefore) keyHalyard.order(sailAfter);
  if (after !== before) {
    if (!trollingHeld(source)) keyHelm.pending = after;
    PassagePilot.departureHeading=null;
  }
}
function releaseSailingKey(code, source='shortcut', cancelled=false) {
  const sources=sailingKeySources.get(code);
  if (!sources?.delete(source) || sources.size) return;
  sailingKeySources.delete(code);
  const rudderBefore=keyHelm.pressedSide(), before=keyHalyard.side();
  Keys[code]=false;
  if (trollingHeld(source)) return;
  const after=keyHalyard.side();
  // When opposite orders overlap, the last key still held takes the line.
  if (!before && after) keyHalyard.order(after);
  if (cancelled && before && !after) keyHalyard.target=null;
  if (cancelled && rudderBefore!==keyHelm.pressedSide()) keyHelm.pending=keyHelm.pressedSide();
}
function releaseSailingShortcut(code) {
  if (trollingShortcuts.delete(code)) releaseSailingKey(code,trollingShortcut);
  retiredTrollingKeys.delete(code);
  releaseSailingKey(code);
}
function cancelButtonOrder(code, keepPointers=false) {
  for (const source of sailingKeySources.get(code) || []) {
    if (source==='shortcut' || source===trollingShortcut || (keepPointers && typeof source==='number')) continue;
    if (trollingPointers.has(source)) releaseTrollingPointer(source);
    else releaseSailingKey(code,source,true);
  }
}
function cancelSailingButtons(group=document) {
  for (const button of group.querySelectorAll('[data-steer]')) cancelButtonOrder(button.dataset.steer);
}
function bindSailingButton(button) {
  const code=button.dataset.steer;
  let pulseTimer;
  const press=source=>{
    PassagePilot.stop(t('navigation','helmTaken')); setSail(true);
    pressSailingKey(code,source);
  };
  button.onpointerdown=e=>{
    if (e.button!==0) return;
    if ((code==='KeyW' || code==='KeyS') && towingTouch()) trollingPointers.set(e.pointerId,{button,code});
    button.setPointerCapture(e.pointerId);
    press(e.pointerId);
  };
  const release=(e,cancelled=false)=>{
    if (trollingPointers.has(e.pointerId)) releaseTrollingPointer(e.pointerId);
    else releaseSailingKey(code,e.pointerId,cancelled);
  };
  button.onpointerup=e=>release(e);
  button.onpointercancel=button.onlostpointercapture=e=>release(e,true);
  const activation=e=>e.key===' ' || e.key==='Enter';
  button.onkeydown=e=>{
    if (!activation(e) || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat) press(e.code || e.key);
  };
  button.onkeyup=e=>{
    if (!activation(e)) return;
    e.preventDefault(); e.stopPropagation();
    releaseSailingKey(code,e.code || e.key);
  };
  // A second finger may change focus while the first still has pointer capture.
  button.onblur=()=>cancelButtonOrder(code,true);
  button.onclick=e=>{
    // Pointer presses already issued their order. Assistive clicks have no press duration.
    if (e.detail!==0) return;
    clearTimeout(pulseTimer);
    releaseSailingKey(code,'click');
    press('click');
    pulseTimer=setTimeout(()=>releaseSailingKey(code,'click'),180);
  };
}
const TouchHelm = {
  axis: null, pointer: null, trolling:false,
  set(fraction) {
    const thumb=byId('helm-axis'), value=clamp(fraction,-1,1), percent=Math.round(value*100);
    PassagePilot.departureHeading=null;
    this.axis=-value; // Screen left is positive in the boat's steering frame.
    thumb.style.setProperty('--grip',(50+50*value)+'%');
    thumb.setAttribute('aria-valuenow',String(percent));
    thumb.setAttribute('aria-valuetext',helmAxisValueText(percent));
  },
  release() {
    if(this.axis===null) return;
    const thumb=byId('helm-axis'), id=this.pointer;
    this.pointer=null; this.trolling=false;
    this.set(0); this.axis=null;
    if(id!==null && thumb.hasPointerCapture(id)) thumb.releasePointerCapture(id);
  },
  init() {
    const thumb=byId('helm-axis'), rail=byId('helm-rail');
    const move=e=>{
      if(e.pointerId!==this.pointer) return;
      const box=rail.getBoundingClientRect();
      this.set(2*(e.clientX-box.left)/box.width-1);
    };
    thumb.onpointerdown=e=>{
      if(this.pointer!==null || e.button!==0) return;
      e.preventDefault(); PassagePilot.stop(t('navigation','helmTaken')); setSail(true);
      DeckWalk.takeHelm();
      this.pointer=e.pointerId; this.trolling=towingTouch();
      thumb.setPointerCapture(e.pointerId); move(e);
    };
    thumb.onpointermove=move;
    thumb.onpointerup=thumb.onpointercancel=thumb.onlostpointercapture=e=>{
      if(e.pointerId===this.pointer) this.release();
    };
    thumb.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      if(this.pointer!==null) return;
      if(!e.repeat){PassagePilot.stop(t('navigation','helmTaken')); setSail(true); DeckWalk.takeHelm();}
      if(e.key==='Home' || e.key==='End') this.set(e.key==='Home'?-1:1);
      else this.set(-(this.axis??0)+(e.key==='ArrowLeft'?-.1:.1));
    };
    thumb.onkeyup=e=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      // Focus may have moved here after the global shortcut received keydown.
      releaseSailingShortcut(e.code);
      if(this.pointer===null) this.release();
    };
    thumb.onblur=()=>{if(this.pointer===null) this.release();};
  }
};
function resetInput() {
  CampShore.resetMovement();
  TouchHelm.release();
  releaseTrollingHelm();
  sailingKeySources.clear(); VoyageSurvival.swimKeys.clear();
  for (const code in Keys) Keys[code] = false;
  keyHelm.side = keyHelm.held = keyHelm.pending = 0;
  keyHalyard.target=null;
  FishingHUD.sideKeys.clear();
  Fishing.sideTarget=0;
  drag = null;
  FishingHUD.release();
  if (Fishing.held) Fishing.actionUp();
  if (Activity.fishing==='fight' || Activity.fishing==='sound') FishingSound.stopSpool();
}
function onHelmKeyDown(e) {
  if (e.metaKey || e.altKey || e.ctrlKey || e.isComposing) return;
  releaseInactiveTrollingHelm();
  if (retiredTrollingKeys.has(e.code)) {
    if (e.repeat) { e.preventDefault(); return; }
    retiredTrollingKeys.delete(e.code);
  }
  // A recovered or linked voyage sails as soon as its sea is drawn, while the
  // rest of the startup files may still arrive. Its helm answers from then on.
  const sailingDrawn=underway && bootRoot.hasAttribute('data-scene-presented');
  if (bootRoot.dataset.boot!=='ready' && !sailingDrawn && !bootRoot.hasAttribute('data-manual-frames')) {
    if (helmKeys.has(e.code) && !e.target.closest?.('button, a, select, input, textarea')) {
      e.preventDefault();
      requestDeparture();
    }
    return;
  }
  if (CampShore.handleKey(e) || VoyageSurvival.keyboard(e,true) || byId('decision').open) return;
  // All sailing shortcuts use physical keys, including on non-QWERTY layouts.
  const k=e.code.startsWith('Key') ? e.code.slice(3).toLowerCase() :
    e.code.startsWith('Digit') ? e.code.slice(5) : e.code.startsWith('Numpad') && /^\d$/.test(e.key) ? e.key : e.code;
  if (k==='Escape') cancelSailingButtons();
  if (k==='Escape' && deckToolsOpen()) {
    e.preventDefault(); closeDeckTools(); byId('deck-tools-toggle').focus(); return;
  }
  if (e.target.isContentEditable || e.target.closest?.('select, textarea, input:not([type=range]):not([type=button]):not([type=checkbox])')) return;
  if (byId('fish-book').open || byId('galley').open) return;
  if (PortOffice.panel.open && byId('chart').open && k !== 'g') return;
  const towing=towingOrder(e.code);
  // A repeat may continue the towing order, but must not start one from the rod controls.
  if (towing && e.repeat && !trollingShortcuts.has(e.code)) { e.preventDefault(); return; }
  if (Activity.fishing !== 'off' && !towing) {
    if (document.querySelector('dialog[open]')) return;
    if (['fish-range','fish-drag'].includes(e.target.id) && e.code.startsWith('Arrow')) return;
    if (k === 'f' || k === 'Escape') {
      if (!e.repeat) toggleFishing();
    } else if (e.code === 'Space') {
      if (e.target.closest?.('button') && e.target.id !== 'fish-action') return;
      if (!e.repeat && (Activity.fishing!=='ready' || FishingHUD.pointer===null)) Fishing.actionDown();
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      const direction = e.code === 'ArrowLeft' ? -1 : 1;
      if (FishingStation.heavyFight) Fishing.dragIndex = clamp(Fishing.dragIndex + direction, 0, 2);
      else if (FishingHUD.canAdjustReelSpeed) Fishing.reelGear=clamp(Fishing.reelGear+direction,0,2);
      else FishingStation.adjustAim(direction * Math.PI / 24);
    } else if (Activity.fishing==='fight' && (e.code==='KeyA' || e.code==='KeyD')) {
      FishingHUD.sideKey(e.code,true);
    } else if (e.code==='KeyN' && Activity.fishing==='fight') {
      if (!e.repeat) Fishing.tryLand();
    } else if (k==='r' && Fishing.keepPlan) {
      if (!e.repeat) Fishing.releaseCatch();
    } else if (k==='p' && Activity.fishing==='ready' && !Fishing.deepDrop) {
      if (!e.repeat) FishingLead.start();
    } else if (k === 'c') {
      if (!e.repeat) FishingStation.toggleView();
    } else if (k==='j' && Fishing.canTwitch) {
      if (!e.repeat) Fishing.twitch();
    } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      if (Activity.fishing === 'ready') {
        const range=Fishing.castRange+(e.code==='ArrowUp'?1:-1);
        if (range>=5 && range<=Fishing.rod.range) Fishing.setRange(range);
      } else if (Fishing.deepWaiting) {
        if (e.repeat) return;
        if (e.code==='ArrowDown') DeepLine.payOut(); else DeepLine.brake();
      } else if (Activity.fishing==='fight') Fishing.liftTarget=e.code==='ArrowUp'?1:0;
    } else return;
    e.preventDefault(); FishingHUD.update(0); return;
  }
  if (k === 'f' && !document.querySelector('dialog[open]')) {
    if (!e.repeat) toggleFishing();
    e.preventDefault(); return;
  }
  if (k==='k' && (!document.querySelector('dialog[open]') || PortOffice.panel.open)) {
    if (!e.repeat) {if (PortOffice.panel.open) PortOffice.panel.close(); else PortOffice.open();}
    e.preventDefault(); return;
  }
  if (k === 'g' || k === 'h' || k === 'b') {
    if (!e.repeat) UI.togglePanel(k === 'g' ? 'chart' : k === 'b' ? 'fleet' : 'help');
    e.preventDefault(); return;
  }
  if (document.querySelector('dialog[open]:not(#free-sail)') || e.target.closest?.('#free-sail')) return;
  const free=byId('free-sail');
  if (free.open) {
    // The Free sheet is nonmodal. Outside its controls, the boat still answers the helm.
    if (e.target.closest?.('input,[role="slider"]')) return;
    if (k==='Escape' && !Cabin.active && !Activity.naturalist && !Activity.temple && !DeckWalk.previousView) {
      e.preventDefault(); free.close(); byId('free-open').focus(); return;
    }
    if (!helmKeys.has(e.code)) return;
  }
  if (k==='Escape' && Cabin.active){e.preventDefault(); Cabin.close(false); return;}
  if (k==='j' && !UI.hidden && !byId('quay-deliver').hidden) {
    if (!e.repeat) byId('quay-deliver').click();
    e.preventDefault(); return;
  }
  if (e.code.startsWith('Arrow')) e.preventDefault();
  if (helmKeys.has(e.code)) {
    PassagePilot.stop(t('navigation','helmTaken')); setSail(true);
  }
  if (towing) trollingShortcuts.add(e.code);
  pressSailingKey(e.code,towing?trollingShortcut:'shortcut');
  if (e.repeat) return;
  if (k === 'p') { if (Activity.naturalist) Naturalist.capture(); else Naturalist.open(); }
  if (k === 'Escape' && Activity.naturalist) Naturalist.close();
  if (UI.previewHotkeys && (isVoyagePreview() || QS.has('test'))) {
    if (k >= '1' && k <= '4') UI.previewWeather(+k - 1);
    if (k === 'y') UI.previewWeather(4);
    if (k === '0') UI.previewWeather(-1);
    if (k === '5') { Weather.jumpHour(17.55); toast(t('page','practiceDusk')); }
    if (k === '6') { Weather.jumpHour(23); toast(t('page','practiceNight')); }
    if (k === '7') { Weather.jumpHour(6.1); toast(t('page','practiceDawn')); }
    if (k === '8') { Whales.spawn(true); toast(t('page','practiceWhale')); }
    if (k === '9') { Birds.spawnAlbatross(); Birds.spawnV(); toast(t('page','practiceSeabirds')); }
  }
  if (k === 'r') UI.toggleTrim();
  if (k === 'v' || ((k === 'c' || k === 'Escape') && Activity.temple)) { TempleView.toggle(); return; }
  if (k === 'c') Cam.selectView(Cam.encounter ? 0 : (Cam.mode+1)%3);
  if ((isVoyagePreview() || QS.has('test')) && k === 't') { Weather.paused = !Weather.paused; toast(Weather.paused ? t('page','practiceTimePaused') : t('page','practiceTimeResumed')); }
  if ((isVoyagePreview() || QS.has('test')) && k === 'BracketRight') { Weather.timeFlow = Math.min(Weather.timeFlow * 2, 32 / 60); Weather.paused = false; toast(t('page','practiceTimeSpeed',{speed:+(Weather.timeFlow * 60).toFixed(2)})); }
  if ((isVoyagePreview() || QS.has('test')) && k === 'BracketLeft') { Weather.timeFlow = Math.max(Weather.timeFlow / 2, 1 / 60 / 16); toast(t('page','practiceTimeSpeed',{speed:+(Weather.timeFlow * 60).toFixed(3)})); }
  if (k === 'm') UI.toggleMusic();
  if (k === 'l' || (k === 'Escape' && DeckWalk.previousView && !Activity.naturalist && !Activity.temple)) {
    DeckWalk.toggle();
    e.preventDefault(); return;
  }
  if (k === 'u') DeckWalk.toggleHUD();
}
function onHelmKeyUp(e) {
  CampShore.releaseKey(e.code);
  if (VoyageSurvival.keyboard(e,false)) return;
  releaseSailingShortcut(e.code);
  if (FishingHUD.sideKeys.has(e.code)) FishingHUD.sideKey(e.code,false);
  if (e.code === 'Space' && Activity.fishing !== 'off' && !document.querySelector('dialog[open]')) {
    if (FishingHUD.pointer === null) Fishing.actionUp(true);
    FishingHUD.update(0);
  }
}
let drag = null;
function onHelmPointerDown(e) {
  if (e.button !== 0) return;
  if (drag) {
    if (!CampShore.active && drag.touch && e.pointerType==='touch' && !drag.second && drag.id!==e.pointerId) {
      drag.second={id:e.pointerId,x:e.clientX,y:e.clientY};
      canvas.setPointerCapture(e.pointerId);
    }
    return;
  }
  if (Cam.glanceUntil) {Cam.glanceUntil=0; Cam.first=true;}
  drag={id:e.pointerId,touch:e.pointerType==='touch',x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,phase:Activity.fishing,
    lift:Fishing.liftTarget,side:Fishing.sideTarget,flicked:false};
  canvas.setPointerCapture(e.pointerId);
}
function onHelmPointerMove(e) {
  if (CampShore.active && e.pointerType==='mouse') CampShore.point(e.clientX,e.clientY);
  if (!drag) return;
  if (drag.second) {
    const finger=e.pointerId===drag.id ? drag : e.pointerId===drag.second.id ? drag.second : null;
    if (!finger) return;
    const before=Math.hypot(drag.x-drag.second.x,drag.y-drag.second.y);
    finger.x=e.clientX; finger.y=e.clientY;
    const after=Math.hypot(drag.x-drag.second.x,drag.y-drag.second.y);
    if (before>2 && after>2) zoomCamera(before/after);
    return;
  }
  if (e.pointerId!==drag.id) return;
  const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
  if (drag.phase!==Activity.fishing) {
    if (Activity.fishing==='fight' && ['retrieve','wait','bite'].includes(drag.phase)) {
      // Start fight control at the last hand position and the rod's actual strike pose.
      drag.startX=drag.x; drag.startY=drag.y; drag.lift=Fishing.liftTarget; drag.side=Fishing.sideTarget;
    } else if (Activity.fishing==='bite' && (drag.phase==='wait' || drag.phase==='retrieve')) {
      if (drag.phase==='wait') drag.startY=drag.y;
    } else if (Activity.fishing==='retrieve' && drag.phase==='bite' && Fishing.method==='lure') {
      // The lure stays out after a miss. Only a fresh lift may twitch it.
      drag.startY=e.clientY; drag.flicked=false;
    } else return;
    drag.phase=Activity.fishing;
  }
  drag.x=e.clientX; drag.y=e.clientY;
  if (CampShore.active) { CampShore.look(dx,dy); return; }
  if (Activity.fishing !== 'off') {
    const pull=drag.startY-e.clientY;
    if (Activity.fishing==='ready') FishingStation.adjustAim(dx*.004);
    else if (Activity.fishing==='fight') {
      Fishing.liftTarget=clamp(drag.lift+pull/clamp(canvas.clientHeight*.22,72,150),0,1);
      Fishing.sideTarget=clamp(drag.side+(e.clientX-drag.startX)/clamp(canvas.clientWidth*.18,65,140),-1,1);
    }
    else if (Activity.fishing==='bite' || Fishing.canTwitch) {
      if (!drag.flicked && pull>24) {
        if (Activity.fishing==='bite') {
          Fishing.setHook(); FishingHUD.update(0);
        } else Fishing.twitch();
        drag.flicked=true;
      }
      // One lift per stroke. Lowering the hand resets it for the next lift.
      if (drag.flicked) drag.startY=Math.min(drag.startY,e.clientY);
      if (e.clientY>drag.startY) {
        if (e.clientY-drag.startY>18) drag.flicked=false;
        if (!drag.flicked) drag.startY=e.clientY;
      }
    }
    return;
  }
  if (Cabin.active) { Cabin.adjust(dx,dy); return; }
  if (Activity.temple) {
    TempleView.yaw = clamp(TempleView.yaw-dx*.004,-1.05,1.05);
    TempleView.zoom(dy*.067);
    return;
  }
  const inv = Cam.mode === 2 ? -1 : 1;
  Cam.yawOff -= dx * 0.005 * inv; Cam.pitch = clamp(Cam.pitch + dy * 0.004 * inv, Cam.mode === 2 ? -1.14 : -0.04, 1.35); Cam.idle = 0;
}
function onHelmPointerLost(e) {
  if (drag?.id!==e.pointerId && drag?.second?.id!==e.pointerId) return;
  if (CampShore.active && Math.hypot(drag.x-drag.startX,drag.y-drag.startY)<7) CampShore.tap(drag.x,drag.y,drag.touch);
  const remaining=drag.second && (drag.id===e.pointerId ? drag.second : drag);
  if (!remaining || !canvas.hasPointerCapture(remaining.id)) { drag=null; return; }
  // A pinch ends at the surviving finger, not at the original stroke origin.
  const {id,x,y}=remaining;
  drag={id,touch:true,x,y,startX:x,startY:y,phase:Activity.fishing,
    lift:Fishing.liftTarget,side:Fishing.sideTarget,flicked:false};
}
function zoomCamera(ratio) {
  if(Cabin.active || CampShore.active)return;
  if (Activity.temple) TempleView.zoom(TempleView.distance*(ratio-1));
  else if (Activity.fishing!=='off') FishingStation.lensScale=clamp(FishingStation.lensScale/ratio,.7,2.5);
  else if (!Cam.encounter && Cam.mode!==0) Cam.lensScale=clamp(Cam.lensScale/ratio,.7,2.5);
  else Cam.dist=clamp(Cam.dist*ratio,7,90);
}
function onHelmWheel(e) {
  zoomCamera(Math.exp(clamp(e.deltaY*.001,-3,3)));
  e.preventDefault();
}

function installHelmInput() {
  addEventListener('blur', resetInput);
  addEventListener('keydown', onHelmKeyDown);
  addEventListener('keyup', onHelmKeyUp);
  canvas.addEventListener('pointerdown', onHelmPointerDown);
  canvas.addEventListener('pointermove', onHelmPointerMove);
  canvas.addEventListener('lostpointercapture', onHelmPointerLost);
  canvas.addEventListener('wheel', onHelmWheel, {passive:false});
}

function shipClock(hour=Weather.hour) {
  const minutes=((Math.floor(hour*60)%1440)+1440)%1440;
  return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}

export {
  Keys, TouchHelm, bindSailingButton, cancelButtonOrder, cancelSailingButtons, input, keyHalyard,
  installHelmInput, keyHelm, resetInput, sailingKeySources, shipClock
};
