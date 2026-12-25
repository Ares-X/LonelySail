import { SeaWatch } from '../voyage/sea-watch.js';
import { Cam } from '../voyage/camera.js';
import { ShoreVisit } from '../harbour/shore-visit.js';
import { Activity } from '../voyage/activity.js';
import { Sky } from '../world/sky.js';
import { Anchorage } from '../voyage/anchorage.js';
import { CampShore } from '../camping/shore.js';
import { haltVoyage, runtimeHalted } from './runtime-status.js';
import { bootRoot, graphicsRecoveryMode } from './cover-state.js';
import { startupText } from './player-text.js';
import { byId } from '../ui/dom.js';
import { manualPace } from '../voyage/routes.js';
import { RT, RenderResolution, resize, seaFrameTimer } from '../render/targets.js';
import { PassagePilot } from '../navigation/pilotage.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { S, scenePresented, underway } from '../voyage/state.js';
import { modalPaused, voyageChartPanel, voyagePausePanels } from '../ui/voyage-pause.js';
import { presentVoyage, simulateVoyage } from '../voyage/simulation.js';
import { harbourRenderer, render } from '../render/coordinator.js';
import { isDeparturePreview, titleSea } from './departure-preview.js';
import { sailTitleSea } from './title-seas.js';
import { Telemetry } from '../diagnostics/telemetry.js';
import { DeepShadow } from '../voyage/deep-shadow.js';
import { OldWrecks } from '../harbour/old-wrecks.js';
import { FogShip } from '../voyage/fog-ship.js';

let last = null, running = true, faultStreak = 0;
const ecoFrameInterval=1000/30;
let nextEcoFrame=-Infinity, lastSlowFrameEnd=null;
function voyageRate() {
  if (VoyageSurvival.forcedPace || VoyageSurvival.strained || SeaWatch.remaining>0 || FogShip.holdsPace || DeepShadow.holdsPace || OldWrecks.holdsPace) return 1;
  if (PassagePilot.target) return PassagePilot.effectiveRate;
  return manualPace.fast && manualPace.available() ? 3 : 1;
}
function resetVoyageClock() {
  last=null; nextEcoFrame=-Infinity; lastSlowFrameEnd=null;
  S.clockSlowed=false;
}
function observeVoyagePauses() {
  const observer=new MutationObserver(records=>{
    if (records.some(({target})=>target!==voyageChartPanel() || !PassagePilot.target)) resetVoyageClock();
  });
  for (const panel of [...voyagePausePanels(),voyageChartPanel()]) {
    observer.observe(panel,{attributeFilter:['open']});
  }
}
function advanceFrame(elapsed, betweenFramesMs=0) {
  if (!Number.isFinite(elapsed) || elapsed<=0 || document.hidden || modalPaused(PassagePilot.target)) return 0;
  const presentDt=Math.min(elapsed,.5);
  if (CampShore.active && Anchorage.advanceNight(presentDt)) return 0;
  if (titleSea) { sailTitleSea(presentDt); return presentDt; }
  const interval=Math.min(presentDt,voyageRate()===3?.25:.5);
  // The skipper still works the sheets at real-time speed in manual cruise.
  // The pilot trims in simulation time and may downshift before landfall.
  const inputScale=presentDt/interval;
  // Use at most 9 ms of the gap between slow game callbacks. Reserve the
  // first 16 ms and keep the usual budget after an isolated stall.
  const extraMs=betweenFramesMs>16 ? Math.min(9,(betweenFramesMs-16)*.25) : 0;
  const deadline=performance.now()+7+extraMs;
  let remaining=interval, simulated=0, presentingCrest=false;
  // Keep some progress after every visible stall. Discard the excess rather
  // than carrying old inputs into later frames, which can lead to a second stall.
  while (remaining>1e-7 && simulated<1.2-1e-7 && !modalPaused(PassagePilot.target)) {
    const rate=voyageRate();
    const piloting=!!PassagePilot.target, fastPassage=piloting && rate>1;
    const previousCrest=fastPassage ? VoyageSurvival.lookout?.id : null;
    const dt=Math.min(remaining*rate, fastPassage?.12:.04, 1.2-simulated);
    const wall=dt/rate;
    const inputDt=wall*inputScale;
    // Count the visible interval once even if the CPU budget drops later
    // substeps. Never repay lost seconds to physics, weather or the helm.
    simulateVoyage(dt,piloting ? dt : inputDt,inputDt,wall,simulated===0 ? presentDt : 0);
    simulated+=dt;
    remaining-=wall;
    const crest=VoyageSurvival.lookout;
    // Let the skipper see a new crest and take the helm before using the rest
    // of this frame at 1×. Like any unused frame budget, it is not banked.
    if (fastPassage && VoyageSurvival.forcedPace && Activity.survival==='aboard' &&
        crest?.seconds>0 && crest.id!==previousCrest) {
      presentingCrest=true;
      break;
    }
    if (remaining>1e-7 && performance.now()>=deadline) break;
  }
  const advanced=interval-remaining;
  // Fast passage already displays its measured multiplier. Surface overload
  // for normal sailing and fishing when their clock has materially slowed.
  if (presentingCrest || PassagePilot.target || advanced>=elapsed*.95) S.clockSlowed=false;
  else if (advanced<elapsed*.85) S.clockSlowed=true;
  // The sun and night level drive the world on every step. Mix the final
  // sky palette before thunder, meteors and the renderer consume it.
  if (simulated>0) Sky.updateLighting();
  presentVoyage(presentDt,elapsed);
  return underway && !Anchorage.point && !CampShore.active && Activity.survival==='aboard' ? advanced : 0;
}
function frame(now) {
  const paused = modalPaused(PassagePilot.target);
  const elapsed=last===null || paused ? 0 : (now-last)/1000;
  const slowFrame=elapsed>=.04 && elapsed<=.5;
  const betweenFramesMs=slowFrame && lastSlowFrameEnd!==null ? now-lastSlowFrameEnd : 0;
  lastSlowFrameEnd=null;
  last=document.hidden || paused ? null : now;
  if (runtimeHalted) return;
  try {
    const callbackStart=Telemetry.enabled ? performance.now() : 0;
    if (!document.hidden) {
      const preview=isDeparturePreview() || !!titleSea;
      // A recovery tab keeps a fixed low GPU budget; the simulation keeps its clock.
      const measure=RenderResolution.automatic && !graphicsRecoveryMode;
      const advancing=!paused && (preview || bootRoot.dataset.boot==='ready');
      // The diagnostic panel's clocks run only while it is on.
      const probe=Telemetry.enabled;
      let simulationMs=0, submitMs=0, sailingSeconds=0, drew=false;
      if (advancing) {
        const simStart=measure || probe ? performance.now() : 0;
        if (elapsed>0) {
          const pilot=PassagePilot.target, before=S.simT;
          sailingSeconds=advanceFrame(elapsed,betweenFramesMs);
          if (pilot && PassagePilot.target===pilot) PassagePilot.measureRate(elapsed,S.simT-before);
        }
        if (probe) simulationMs=performance.now()-simStart;
        if (measure) RenderResolution.observe(elapsed,(performance.now()-simStart)*.001,seaFrameTimer.read(now));
      } else if (Cam.first) Cam.update(0);  // A restored voyage's first picture is taken from its berth.
      // A saved voyage can present its first frame while its assets are arriving.
      // Only the harbour preview moves before the player can take the helm.
      const eco=ShoreVisit.panel.open || preview || graphicsRecoveryMode || RenderResolution.eco;
      const due=!eco || now>=nextEcoFrame-1;
      const ashore=ShoreVisit.panel.open;
      if ((advancing && due) || !scenePresented || resize() || faultStreak || (ashore && due)) {
        if (advancing && measure && (elapsed>RenderResolution.slowInterval() || RenderResolution.level<6)) seaFrameTimer.begin(now);
        const renderStart=probe ? performance.now() : 0;
        if (probe) Telemetry.timeFrame(now);
        if (ashore) {
          const arriving=ShoreVisit.panel.hasAttribute('aria-busy');
          const survey=arriving && harbourRenderer.prepareLanding(ShoreVisit.plan);
          if (!arriving || survey) drew=ShoreVisit.draw(Cam,RT.w/RT.h,render,now);
          if (drew && survey && survey.settled) ShoreVisit.panel.removeAttribute('aria-busy');
        } else drew=render();
        if (probe) submitMs=performance.now()-renderStart;
        // Align to the scheduled time on normal frames to avoid drifting to
        // 20–25 FPS on screens whose refresh rate is not a multiple of 30.
        nextEcoFrame=!eco ? -Infinity :
          (!due || now-nextEcoFrame>=ecoFrameInterval ? now : nextEcoFrame)+ecoFrameInterval;
      }
      if (sailingSeconds>0) window.recordLonelySailTime?.(sailingSeconds,RenderResolution.level,elapsed,drew);
      if (probe) Telemetry.frame(now,elapsed,simulationMs,submitMs,performance.now()-callbackStart,drew,paused);
      if (slowFrame && advancing) lastSlowFrameEnd=performance.now();
    }
    if (faultStreak) { faultStreak=0; byId('err').replaceChildren(); }
  } catch (error) {
    console.error(error);
    if (runtimeHalted) return;
    if (++faultStreak >= 3) {
      haltVoyage(startupText('repeatedFault'), error);
      return;
    }
    byId('err').textContent=startupText('recoveringFrame');
  }
  if (running) requestAnimationFrame(frame);
}

function stopAnimationLoop() {running=false;}

export { frame, observeVoyagePauses, resetVoyageClock, stopAnimationLoop, voyageRate };
