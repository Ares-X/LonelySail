'use strict';

// Accelerate only the game clock. The keyboard handler, sail travel, rudder,
// drift and coast all run in the same simulation as an interactive voyage.
function sail(page, outbound, stopRange) {
  return page.evaluate(({outbound, stopRange}) => {
    const {Boat, Weather, HARBOURS, chartLeg, angWrap, step, render, S} = window.sailQA;
    const cape = HARBOURS.find(p => p.id === 'cape');
    const target = outbound ? HARBOURS.find(p => p.id === 'home') : cape;
    const leg = p => chartLeg(Weather.absX(), Weather.absZ(), p.x, p.z);
    const start = S.simT, held = new Set();
    function key(code, down) {
      if (held.has(code) === down) return;
      if (down) held.add(code);
      else held.delete(code);
      document.body.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {
        code, key:code.slice(-1).toLowerCase(), bubbles:true, cancelable:true
      }));
    }
    let furled = false;
    try {
      for (let i = 0; i < 3000; i++) {
        const range = leg(cape).range, speed = Math.hypot(Boat.u, Boat.v);
        const state = {seconds:S.simT-start, range, speed, area:Boat.area, heading:Boat.heading};
        if (i%100===0) console.log('sail', JSON.stringify(state));
        if (outbound ? range >= 85 && Boat.area > .3 :
          stopRange ? range <= stopRange : range < 30 && Boat.area < .01 && speed < .8) {
          render();
          return state;
        }
        if (i === 2999 || Boat.ground > 0) throw Error('Cannot sail leg ' + JSON.stringify(state));
        const error = angWrap(-leg(target).bearing*Math.PI/180 - Boat.heading);
        const steer = error - 1.2 * Boat.yawRate;
        key('KeyA', steer > .04);
        key('KeyD', steer < -.04);
        if (!outbound && range < 42) furled = true;
        key('KeyW', !furled && Boat.area < .72);
        key('KeyS', furled && Boat.area > 0);
        for (let j = 0; j < 5; j++) step(.04, j === 4 ? .2 : 0);
      }
    } finally {
      for (const code of held) key(code, false);
    }
  }, {outbound, stopRange});
}
module.exports = {
  sailToCape: (page, stopRange) => sail(page, false, stopRange),
  leaveCape: page => sail(page, true)
};
