import { Cam } from '../voyage/camera.js';
import { Weather } from '../world/weather.js';
import { OVR } from '../world/weather-presets.js';
import { HelmAssist } from '../navigation/pilotage.js';
import { Snd } from '../audio/soundscape.js';

// The staging a passage asks for with tags as its lines are reached: the camera, a held clock,
// a weather preset, taking the helm, a sound. Whatever it changes is put back when the passage
// ends, however it ends (read through, skipped or answered), so a cutscene never keeps the
// player's helm, clock or weather. `wait` and `picture` are staged by the dialogue itself.
// The words content may use are listed in commands.js; each needs its entry here.
const views={follow:0, vista:1, deck:2};
const sounds={thunder:()=>Snd.thunder(0,1,()=>0)};

export const StoryCutscene={
  helm:false, saved:null,
  stage(name,[value]) {
    if (!(name in this.commands)) return;
    this.saved ??= {view:Cam.mode, paused:Weather.paused, ovr:Weather.ovr, hold:HelmAssist.hold};
    this.commands[name].call(this,value);
  },
  commands:{
    camera(view) { if (Cam.mode!==views[view]) Cam.selectView(views[view]); },
    clock(hour) { Weather.jumpHour(Number(hour)); Weather.paused=true; },
    weather(name) { Weather.setOverride(OVR.findIndex(preset=>preset.name===name)); },
    // The boat keeps its heading under the assist while the player's orders are set aside.
    helm(order) { this.helm=order==='take'; HelmAssist.hold=this.helm || this.saved.hold; },
    sound(name) { if (Snd.ready) sounds[name](); }
  },
  restore() {
    const saved=this.saved;
    if (!saved) return;
    this.saved=null; this.helm=false; HelmAssist.hold=saved.hold;
    Weather.paused=saved.paused; Weather.setOverride(saved.ovr);
    if (Cam.mode!==saved.view) Cam.selectView(saved.view);
  }
};
