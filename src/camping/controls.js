// Shore controls use native buttons for mouse and keyboard activation.
// A touch release can arrive without a browser-generated click after walking.
export function bindShoreButtonTouches(panel) {
  let press = null;
  const cancel = () => { press = null; };
  const moved = (point, start) => Math.hypot(point.clientX - start.x, point.clientY - start.y) > 10;

  panel.addEventListener('touchstart', event => {
    cancel();
    const button = event.target.closest('button');
    if (!button || button.disabled || event.touches.length !== 1 || !event.cancelable) return;
    const point = event.changedTouches[0];
    // Own this tap from its start so the browser cannot issue the same order twice.
    event.preventDefault();
    press = {button, id:point.identifier, x:point.clientX, y:point.clientY};
  }, {passive:false});

  panel.addEventListener('touchmove', event => {
    if (press && (event.touches.length !== 1 || moved(event.touches[0], press))) cancel();
  }, {passive:true});
  panel.addEventListener('touchcancel', cancel);
  panel.addEventListener('contextmenu', cancel);
  panel.addEventListener('touchend', event => {
    const start = press;
    cancel();
    if (!start || event.touches.length || start.button.disabled) return;
    const point = event.changedTouches[0];
    if (point.identifier !== start.id || moved(point, start)) return;
    const target = document.elementFromPoint(point.clientX, point.clientY);
    if (!start.button.contains(target)) return;
    start.button.focus({preventScroll:true});
    start.button.click();
  });
}

export const SHORE_WALK_SPEED=1.75;

export function advanceShoreGait(state,distance,dt,reducedMotion=false) {
  // Advance the gait from accepted terrain displacement, not input intent.
  // A blocked walk retains its phase and settles smoothly to a still eye.
  state.stride+=distance*4.2;
  const target=dt>0?Math.min(1,distance/(SHORE_WALK_SPEED*dt)):0;
  state.gaitAmount=target+(state.gaitAmount-target)*Math.exp(-12*dt);
  state.bob=reducedMotion?0:Math.sin(state.stride)*.022*state.gaitAmount;
}
