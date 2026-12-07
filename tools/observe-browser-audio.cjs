'use strict';

// Install before navigation to follow the AudioContext created by the player's first gesture.
function observeBrowserAudio() {
  const Context = window.AudioContext;
  window.observedAudioContexts = [];
  window.AudioContext = class extends Context {
    constructor(...args) {
      super(...args);
      window.observedAudioContexts.push(this);
    }
  };
}
module.exports = {observeBrowserAudio};
