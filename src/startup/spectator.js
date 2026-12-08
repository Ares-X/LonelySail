import { clamp } from '../core/math.js';
import { initializeHarbourRenderer } from '../render/coordinator.js';
import { canvas, gl } from '../render/context.js';
import { drawVoyageFrame } from '../render/frame.js';
import { initializeSceneResources } from '../render/scene-resources.js';
import { startGameWebGL } from '../render/startup.js';
import { coastMaterials, initializeStaticTargets } from '../render/static-targets.js';
import { RenderResolution, resize } from '../render/targets.js';
import { initializeWaterplanes, Spray } from '../vessels/sailing.js';
import { Boat } from '../vessels/boat-state.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { createObserverScene } from '../voyage/observer-scene.js';
import { Fish } from '../wildlife/flying-fish.js';
import { Birds } from '../wildlife/seabirds.js';
import { WMap } from '../world/weather.js';
import { bootRoot } from './cover-state.js';
import { haltVoyage, runtimeHalted } from './runtime-status.js';

function notifyParent(type,fields={}) {
  if (parent!==window) parent.postMessage({type:'lonelysail:'+type,...fields},location.origin);
}

// The website drives this read-only entry point. The game owns both the
// presentation passes and the Black Pearl's motion, sea, sky and wildlife.
export function startSpectator(passages) {
  const director=createObserverScene(passages);
  let scene, presented, initialized=false, preparing=false, moving=false;
  const frameInterval=1000/30;
  let nextFrame=0, lastDraw=null, nextDraw=-Infinity;

  function schedule() {
    if (!nextFrame && initialized && scene && !document.hidden && !runtimeHalted &&
        bootRoot.dataset.boot!=='error' && (moving || scene!==presented)) {
      nextFrame=requestAnimationFrame(draw);
    }
  }
  function draw(now) {
    nextFrame=0;
    if (document.hidden || runtimeHalted || bootRoot.dataset.boot==='error') return;
    try {
      const changed=scene!==presented;
      const elapsed=lastDraw===null ? 0 : (now-lastDraw)/1000;
      if (changed || lastDraw===null || now>=nextDraw-1) {
        if (changed) director.present(scene);
        else if (moving && elapsed>0) {
          const start=performance.now();
          director.tick(Math.min(.12,elapsed));
          RenderResolution.observe(elapsed,(performance.now()-start)/1000);
        }
        if (drawVoyageFrame() && !gl.isContextLost() && changed) {
          presented=scene;
          notifyParent('presented',{id:scene.id});
        }
        lastDraw=now;
        // Keep the deadline on the 30 Hz grid rather than rounding every interval up to a display refresh.
        nextDraw=(changed || now-nextDraw>=frameInterval ? now : nextDraw)+frameInterval;
      }
    } catch(error) { haltVoyage('观景画面未能绘制。',error.stack || String(error)); }
    schedule();
  }
  async function prepare() {
    preparing=true;
    try {
      initializeWaterplanes();
      Boat.ship=FLEET.find(ship=>ship.id==='black-pearl');
      initializeSceneResources();
      initializeStaticTargets();
      await coastMaterials.prepared;
      if (runtimeHalted || bootRoot.dataset.boot==='error') return;
      startGameWebGL(()=>{
        initializeHarbourRenderer();
        Spray.init(); Fish.init(); Birds.init(); WMap.init();
        RenderResolution.eco=true;
        resize();
        initialized=true;
        bootRoot.dataset.boot='ready';
        schedule();
      });
    } catch(error) { haltVoyage('观景资源载入失败。',error.stack || String(error)); }
  }
  function syncMotion() {
    if (!moving || document.hidden) {
      cancelAnimationFrame(nextFrame);
      nextFrame=0; lastDraw=null; nextDraw=-Infinity;
    }
    schedule();
  }
  addEventListener('message',event=>{
    if (event.source!==parent || event.origin!==location.origin || parent===window) return;
    const message=event.data;
    if (message?.type==='lonelysail:motion' && typeof message.running==='boolean') {
      if (message.running && !moving) { lastDraw=null; nextDraw=-Infinity; }
      moving=message.running;
      syncMotion();
    } else if (message?.type==='lonelysail:scene' && Object.hasOwn(passages,message.id) &&
               Number.isFinite(message.hour) && Number.isFinite(message.weather) && Number.isFinite(message.phase)) {
      scene={id:message.id,hour:clamp(message.hour,0,24),weather:clamp(message.weather,0,1),
        phase:clamp(message.phase,0,90)};
      if (!preparing) prepare();
      else schedule();
    }
  });
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    haltVoyage('观景画面已中断。');
  });
  document.addEventListener('visibilitychange',syncMotion);
  notifyParent('ready');
}
