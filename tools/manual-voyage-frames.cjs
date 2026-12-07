'use strict';

// Playwright installs this before the game. The first frame may be queued before
// module evaluation finishes; its function identity is available by presentation.
function holdVoyageFrames({slot,presentFirst=false}) {
  const request = window.requestAnimationFrame.bind(window);
  function capture(callback) {
    if (callback !== window.sailQA?.frame) return false;
    if (presentFirst && !window[slot]) window.sailQA.render();
    window[slot] = callback;
    return true;
  }
  window.requestAnimationFrame = callback => {
    if (window.sailQA) return capture(callback) ? 0 : request(callback);
    return request(time => { if (!capture(callback)) callback(time); });
  };
}
module.exports = {holdVoyageFrames};
