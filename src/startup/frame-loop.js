import { Sky } from '../world/sky.js';
import { Anchorage } from '../voyage/anchorage.js';
import { CampShore } from '../camping/shore.js';
import { haltVoyage, runtimeHalted } from './runtime-status.js';
import { bootRoot } from './cover-state.js';
import { gl } from '../render/context.js';
import { byId } from '../ui/dom.js';
import { manualPace, underway } from '../voyage/routes.js';
import { RenderResolution, resize, seaFrameTimer } from '../render/targets.js';
import { PassagePilot } from '../navigation/pilotage.js';
import { Naturalist } from '../journal/naturalist.js';
import { UI } from '../ui/hud.js';
import { Fishing } from '../fishing/angling.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { S } from '../voyage/state.js';
import { modalPaused, voyageChartPanel, voyagePausePanels } from '../ui/voyage-pause.js';
import { presentVoyage, simulateVoyage } from '../voyage/simulation.js';
import { render } from '../render/coordinator.js';

let last = null, running = true, faultStreak = 0, scenePresented = false, coverWasVisible=false;
const ecoFrameInterval=1000/30;
let nextEcoFrame=-Infinity, lastSlowFrameEnd=null;
function voyageRate() {
  if (VoyageSurvival.forcedPace) return 1;
  if (PassagePilot.target) return PassagePilot.effectiveRate;
  return manualPace.fast && manualPace.available() ? 3 : 1;
}
function resetVoyageClock() {
  last=null; nextEcoFrame=-Infinity; lastSlowFrameEnd=null;
  S.clockSlowed=false;
}
function observeVoyagePauses() {
  const observer=new MutationObserver(records=>{
    if (records.some(({target})=>target!==voyageChartPanel || !PassagePilot.target)) resetVoyageClock();
  });
  for (const panel of [...voyagePausePanels,voyageChartPanel]) {
    observer.observe(panel,{attributeFilter:['open']});
  }
}
function advanceFrame(elapsed, betweenFramesMs=0) {
  if (!Number.isFinite(elapsed) || elapsed<=0 || document.hidden || modalPaused(PassagePilot.target)) return;
  const presentDt=Math.min(elapsed,.5);
  const interval=Math.min(presentDt,voyageRate()===3?.25:.5);
  // The skipper still works the sheets at real-time speed in manual cruise.
  // The pilot trims in simulation time and may downshift before landfall.
  const inputScale=presentDt/interval;
  // Use at most 9 ms of the gap between slow game callbacks. Reserve the
  // first 16 ms and keep the usual budget after an isolated stall.
  const extraMs=betweenFramesMs>16 ? Math.min(9,(betweenFramesMs-16)*.25) : 0;
  const deadline=performance.now()+7+extraMs;
  let remaining=interval, simulated=0;
  // Keep some progress after every visible stall. Discard the excess rather
  // than carrying old inputs into later frames, which can lead to a second stall.
  while (remaining>1e-7 && simulated<1.2-1e-7 && !modalPaused(PassagePilot.target)) {
    const rate=voyageRate();
    const piloting=!!PassagePilot.target;
    const dt=Math.min(remaining*rate, piloting && rate>1?.12:.04, 1.2-simulated);
    const wall=dt/rate;
    const inputDt=wall*inputScale;
    simulateVoyage(dt,piloting ? dt : inputDt,inputDt);
    simulated+=dt;
    remaining-=wall;
    if (remaining>1e-7 && performance.now()>=deadline) break;
  }
  const advanced=interval-remaining;
  // Fast passage already displays its measured multiplier. Surface overload
  // for normal sailing and fishing when their clock has materially slowed.
  if (!PassagePilot.target && advanced<elapsed*.85) S.clockSlowed=true;
  else if (PassagePilot.target || advanced>=elapsed*.95) S.clockSlowed=false;
  // The sun and night level drive the world on every step. Mix the final
  // sky palette before thunder, meteors and the renderer consume it.
  if (simulated>0) Sky.updateLighting();
  presentVoyage(presentDt,elapsed);
  if (underway && !Anchorage.point && !CampShore.active && VoyageSurvival.phase==='aboard') {
    window.recordLonelySailTime?.(advanced);
  }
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
    if (!document.hidden) {
      const coverVisible=scenePresented && !underway && !UI.hidden && !Naturalist.active &&
        Fishing.phase==='off' && !bootRoot.hasAttribute('data-preview-water');
      if (!paused) {
        const measure=RenderResolution.automatic && !coverVisible;
        const simStart=measure ? performance.now() : 0;
        if (elapsed>0) {
          const pilot=PassagePilot.target, before=S.simT;
          advanceFrame(elapsed,coverVisible ? 0 : betweenFramesMs);
          if (pilot && PassagePilot.target===pilot) PassagePilot.measureRate(elapsed,S.simT-before);
        }
        if (measure) RenderResolution.observe(elapsed,(performance.now()-simStart)*.001,seaFrameTimer.read(now));
      }
      // Keep the clock running under the cover. The first frame, unlike
      // subsequent covered frames, must be drawn even with an open panel.
      const eco=RenderResolution.eco;
      const due=!eco || now>=nextEcoFrame-1;
      if ((!paused && !coverVisible && due) || (!coverVisible && coverWasVisible) || !scenePresented || resize() || faultStreak) {
        const timed=!paused && !coverVisible && RenderResolution.automatic &&
          (elapsed>RenderResolution.slowInterval() || RenderResolution.level<6) && seaFrameTimer.begin(now);
        try { render(); }
        finally { if (timed) gl.endQuery(seaFrameTimer.ext.TIME_ELAPSED_EXT); }
        // Align to the scheduled time on normal frames to avoid drifting to
        // 20–25 FPS on screens whose refresh rate is not a multiple of 30.
        nextEcoFrame=!eco ? -Infinity :
          (!due || now-nextEcoFrame>=ecoFrameInterval ? now : nextEcoFrame)+ecoFrameInterval;
      }
      coverWasVisible=coverVisible;
      if (slowFrame && !coverVisible) lastSlowFrameEnd=performance.now();
    }
    if (faultStreak) { faultStreak=0; byId('err').replaceChildren(); }
  } catch (error) {
    console.error(error);
    if (runtimeHalted) return;
    if (++faultStreak >= 3) {
      haltVoyage('航行连续出错，已暂停。刷新后可重新启航，已写入航簿的进度会保留。', error?.stack || error);
      return;
    }
    byId('err').textContent='航行画面暂时中断，正在恢复。';
  }
  if (running) requestAnimationFrame(frame);
}

function presentFirstFrame() {scenePresented=true;}
function stopAnimationLoop() {running=false;}

export {
  frame, observeVoyagePauses, presentFirstFrame, resetVoyageClock, scenePresented, stopAnimationLoop,
  voyageRate
};
