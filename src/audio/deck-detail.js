import { Boat } from '../vessels/boat-state.js';
import { M4, clamp, lerp, mix3, mulberry32, smooth } from '../core/math.js';
import { junkDeckWashSpan } from '../shaders/vessels.js';
import { junkShelter } from '../vessels/junk-geometry.js';
import { hullData } from '../vessels/hull-data.js';
import { DeckWash } from '../vessels/deck-wash.js';
import { Snd } from './soundscape.js';
import { vessel } from '../render/scene-resources.js';

const DECK_TAKES = {
  dryStep: ['deckStepDryA', 'deckStepDryB', 'deckStepDryC'],
  wetStep: ['deckStepWetA', 'deckStepWetB', 'deckStepWetC'],
  haul: ['rigHaulA', 'rigHaulB', 'rigHaulC'],
  ease: ['rigEaseA', 'rigEaseB'],
  release: ['moorReleaseA', 'moorReleaseB']
};

const DeckFoley = {
  random: mulberry32(0x4465636b),
  last: {},
  pendingSteps: new Set(),

  cue(sound, kind, when, rate, level, pan, reflection = .04) {
    const takes = DECK_TAKES[kind].filter(name => sound.foley[name]);
    if (!takes.length) return null;
    const otherTakes = takes.filter(name => name !== this.last[kind]);
    const pool = otherTakes.length ? otherTakes : takes;
    const name = pool[Math.floor(this.random() * pool.length)];
    this.last[kind] = name;
    const out = sound.fxPan(pan, reflection);
    const source = sound.playFoley(name, when, rate, level, out);
    source.addEventListener('ended', () => out.disconnect(), {once: true});
    return source;
  },

  soaked(point) {
    if (Boat.wet > .32) return true;
    if (Boat.ship.id !== 'junk') return false;
    // Read the same local patch that the deck shader uses for wet planking.
    const [x, , z] = point;
    const along = clamp(z/junkDeckWashSpan, -1, 1), across = smooth(-.7, .7, x);
    const end = along < 0 ? 0 : 4, fore = smooth(0, 1, Math.abs(along));
    const local = channel => lerp(lerp(channel[3], channel[end+1], fore),
      lerp(channel[2], channel[end], fore), across);
    return local(DeckWash.water) > .045 || local(DeckWash.wood) > .64;
  },

  cancelSteps() {
    for (const step of this.pendingSteps) {
      if (step.when > Snd.ctx.currentTime) step.source.stop();
    }
    this.pendingSteps.clear();
  },

  playStep(point, when, right, covered) {
    const wet = !covered && this.soaked(point);
    const [distance, bearing] = Snd.location(...M4.xform(Boat.model, point));
    const pan = clamp(.38*bearing + (right ? .13 : -.13), -.62, .62);
    const level = (covered ? .40 : .49) / (1 + (distance/6)**1.5);
    const rate = .91 + .16*this.random() + .08*(clamp(Snd.hullPitch(), .60, 1.35)-1);
    const source = this.cue(Snd, wet ? 'wetStep' : 'dryStep', when, rate, level, pan, covered ? .12 : .045);
    if (source) {
      const step = {source, when};
      this.pendingSteps.add(step);
      source.addEventListener('ended', () => this.pendingSteps.delete(step), {once: true});
      return;
    }
    const out = Snd.fxPan(pan, .05), pitch = Snd.hullPitch();
    const strike = Snd.tone(when, .12, 173*pitch, 107*pitch, .22*level, out, 'triangle', .012);
    const sole = Snd.burst(Snd.pink, when, .15, wet ? 1220 : 790, .92,
      .42*level, 'bandpass', out, .007, wet ? 760 : 430, this.random()).s;
    sole.addEventListener('ended', () => out.disconnect(), {once: true});
    for (const voice of [sole, strike]) {
      const step = {source: voice, when};
      this.pendingSteps.add(step);
      voice.addEventListener('ended', () => this.pendingSteps.delete(step), {once: true});
    }
  },

  cross(from, to, covered = false) {
    this.cancelSteps();
    if (!Snd.ready || !Snd.ambientLevel || Snd.ctx.state !== 'running' || document.hidden) return;
    const length = Math.hypot(to[0]-from[0], to[2]-from[2]);
    if (length < .25) return;
    const count = length > 2.6 ? 3 : length > .75 ? 2 : 1;
    const stride = Math.min(.59, length/count), start = Snd.ctx.currentTime;
    // Station changes elide the walk. Hear its last steps at the new
    // listening position, rather than timing a walk across the whole ship.
    for (let i = 0; i < count; i++) {
      const point = mix3(from, to, 1-(count-1-i)*stride/length);
      this.playStep(point, start + .01 + i*.175, (i&1) !== 0, covered);
    }
  },

  betweenStations(from, to) {
    const eye = vessel.attach.eye.at;
    const foot = station => vessel.attach[`crew.${station}.feet`]?.at ?? [eye[0], hullData(Boat.ship).walkable(eye[0], eye[2]), eye[2]];
    this.cross(foot(from), foot(to));
  },

  doorway(entering) {
    const z = junkShelter.doorway[2];
    const outside = [0, hullData(Boat.ship).deck(z), z];
    const inside = [junkShelter.eye[0], hullData(Boat.ship).deck(junkShelter.eye[2]), junkShelter.eye[2]+.34];
    this.cross(entering ? outside : inside, entering ? inside : outside, true);
  }
};

export { DeckFoley };
