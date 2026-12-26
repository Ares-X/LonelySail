import { sampleCanopy } from '../world/coastlines.js';
import { shapeFoley } from './foley.js';
import { grillSizzle } from './scene-effects.js';
import { rainSheet, rustle } from './weather-texture.js';
import { Activity } from '../voyage/activity.js';
import { Cabin, CampShore, EncounterVessel, input } from '../voyage/aboard.js';
import { Boat } from '../vessels/boat-state.js';
import { readAssetFile, takeEarlyVoyageAudio } from '../startup/cover-state.js';
import { runtimeHalted, voyageStopSignal } from '../startup/runtime-status.js';
import { Globe, homeBayBerth } from '../world/geography.js';
import { M4, TAU, clamp, lerp, mulberry32, smooth } from '../core/math.js';
import { SURGE_WAVE } from '../shaders/sky.js';
import { junkShelter } from '../vessels/junk-geometry.js';
import { Waves } from '../world/waves.js';
import { Tide } from '../world/tide.js';
import { hullData } from '../vessels/hull-data.js';
import { FLEET } from '../vessels/fleet.js';
import { vnJ } from '../core/noise.js';
import { CALM_WIND, Weather } from '../world/weather.js';
import { collisionPiers, harbourWorks, homeBayPier } from '../world/landmarks.js';
import { DeckWash } from '../vessels/deck-wash.js';
import { RigStrain } from '../vessels/rig-strain.js';
import { seaDensity } from '../vessels/hull-dynamics.js';
import { VOYAGE_FOLEY_CUES, VOYAGE_FOLEY_MP3 } from './voyage-foley.js';
import { CAMP_AND_DECK_FOLEY_CUES, CAMP_AND_DECK_FOLEY_MP3 } from './camp-and-deck-foley.js';
import { CampAudio } from './camp-ambience.js';
import { lightningStrokes } from '../world/storm.js';
import { Cam } from '../voyage/camera.js';

import { S, underway } from '../voyage/state.js';
import { DeckFoley } from './deck-detail.js';
import { DETAIL_FOLEY_CUES, DETAIL_FOLEY_MP3 } from './detail-foley.js';
import { sideRandom } from '../core/voyage-seed.js';

/* ============================================================
   audio: sampled ship, procedural weather, sea and score
   ============================================================ */
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const CH = {
  Dmaj9: [0, 4, 7, 11, 14], Gmaj7s11: [-7, -3, 4, 6, 11], Bm11: [-3, 2, 4, 7, 12], Asus: [-5, 2, 4, 7, 12], Em9: [-10, -3, 2, 5, 9],
  Fsm7: [-8, -1, 4, 9], EoverD: [0, 6, 9, 14, 18], Dm: [0, 5, 9, 12], Bb: [-4, 2, 5, 10], Gm: [-7, -2, 5, 10], A7: [-5, 1, 4, 7],
  C: [-2, 2, 5, 10], Open1: [0, 7, 14], Open2: [-7, 0, 9], Open3: [-3, 4, 11], Open4: [-10, -3, 7],
};
const MOODS = {
  mirror: { bpm: 52, scale: [0, 2, 4, 6, 7, 9, 11], prog: ['Dmaj9', 'Gmaj7s11', 'Bm11', 'Asus'], lead: 'piano', density: 0.45, pad: 0.75, padB: 900, tanpura: 0.45, arp: 0, oct: 12, rhythm: 'slow' },
  day: { bpm: 70, scale: [0, 2, 4, 7, 9], prog: ['Dmaj9', 'Asus', 'Bm11', 'Gmaj7s11'], lead: 'harp', density: 0.8, pad: 0.55, padB: 1600, tanpura: 0.4, arp: 0.7, oct: 12, rhythm: 'lively' },
  sunset: { bpm: 60, scale: [0, 2, 4, 5, 7, 9, 11], prog: ['Gmaj7s11', 'Dmaj9', 'Em9', 'Asus', 'Bm11', 'Gmaj7s11', 'Fsm7', 'Asus'], lead: 'piano', density: 0.7, pad: 0.75, padB: 1200, tanpura: 0.5, arp: 0.3, oct: 12, rhythm: 'mid' },
  night: { bpm: 50, scale: [0, 2, 4, 6, 7, 9, 11], prog: ['Dmaj9', 'EoverD', 'Dmaj9', 'EoverD', 'Bm11', 'Gmaj7s11'], lead: 'bell', density: 0.55, pad: 0.7, padB: 800, tanpura: 0.55, arp: 0.25, oct: 24, rhythm: 'slow' },
  starry: { bpm: 46, scale: [0, 2, 4, 6, 7, 9, 11], prog: ['Dmaj9', 'EoverD', 'Bm11', 'Gmaj7s11'], lead: 'bell', density: 0.3, pad: 0.85, padB: 700, tanpura: 0.3, arp: 0, oct: 24, rhythm: 'slow' },
  storm: { bpm: 84, scale: [0, 2, 3, 5, 7, 8, 10], prog: ['Dm', 'Bb', 'Gm', 'A7', 'Dm', 'C', 'Bb', 'A7'], lead: 'cello', density: 0.6, pad: 0.4, padB: 500, tanpura: 0, arp: 0, oct: -12, rhythm: 'storm', drums: 1, trem: 1 },
  fog: { bpm: 48, scale: [0, 2, 3, 5, 7, 9, 10], prog: ['Open1', 'Open2', 'Open3', 'Open4'], lead: 'piano', density: 0.25, pad: 0.9, padB: 600, tanpura: 0.25, arp: 0, oct: 12, rhythm: 'slow' },
  afterrain: { bpm: 62, scale: [0, 2, 4, 7, 9, 11], prog: ['Dmaj9', 'Fsm7', 'Gmaj7s11', 'Asus'], lead: 'harp', density: 0.6, pad: 0.65, padB: 1300, tanpura: 0.35, arp: 0.45, oct: 12, rhythm: 'mid' },
};
const RHY = {
  slow: [[[0, 3], [3, 1], [4, 4]], [[1, 2], [3, 1], [4, 1], [5, 3]], [[0, 2], [2, 2], [6, 2]], [[0, 4], [4, 1.5], [5.5, 2.5]], [[2, 1], [3, 1], [4, 4]]],
  mid: [[[0, 1.5], [1.5, .5], [2, 2], [4, 1], [5, 3]], [[0, 1], [1, 1], [2, 1], [3, 1], [4, 4]], [[0, .5], [.5, .5], [1, 1.5], [2.5, 1.5], [4, 4]], [[1, 1], [2, 2], [4, 2], [6, 2]]],
  lively: [[[0, .5], [.5, .5], [1, 1], [2, .5], [2.5, .5], [3, 1], [4, 2], [6, 2]], [[0, 1], [1, .5], [1.5, .5], [2, 2], [4, .5], [4.5, .5], [5, 1], [6, 2]], [[0, .75], [.75, .25], [1, 1], [2, 2], [4, 1], [5, 1], [6, 2]]],
  storm: [[[0, 2], [2, 2], [4, 4]], [[0, 3], [3, 1], [4, 4]], [[0, 1.5], [1.5, .5], [2, 4], [6, 2]]],
};

// Sound synthesis and the score must not advance the gameplay random stream.
const rainRandom = sideRandom(0x5241494e);
const kitchenRandom = sideRandom(0x4b495443);
const cabinRainRandom = sideRandom(0x524f4f46);
const waterRandom = sideRandom(0x57415452);
const audioRandom = sideRandom(0x534f554e);

// A wave may hit twice in quick succession. Keep the last take out
// of the next draw, independently for the hull and the pier.
function waterTake(bank, takes, last) {
  const other=takes.filter(name=>bank[name] && name!==last);
  // While the other banks load the first take is the original recording.
  return other.length ? other[Math.floor(waterRandom()*other.length)] : takes[0];
}

const Snd = {
  ctx: null, ready: false, musicOn: true,
  init() {
    if (this.ready) return;
    const C = this.ctx = takeEarlyVoyageAudio() || new (window.AudioContext || window.webkitAudioContext)();
    voyageStopSignal.addEventListener('abort',()=>C.suspend().catch(error=>console.warn('audio suspend',error)),{once:true});
    const sr = C.sampleRate;
    this.g = level => { const node = C.createGain(); node.gain.value = level; return node; };
    this.flt = (type, hz, q = .7) => {
      const node = C.createBiquadFilter();
      node.type = type; node.frequency.value = hz; node.Q.value = q; return node;
    };
    const comp = C.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 5;
    comp.attack.value = .006; comp.release.value = .24;
    this.master = this.g(.84); this.master.connect(comp);
    // Leave normal transients linear. A soft ceiling catches coincident strikes.
    const headroom = this.g(.5), ceiling = C.createWaveShaper();
    ceiling.curve = Float32Array.from({length: 2049}, (_, i) => {
      const x = (i / 1024 - 1) * 2, a = Math.abs(x);
      return Math.sign(x) * (a <= .68 ? a : .68 - .24 * Math.expm1(-((a - .68) / .24)));
    });
    this.apparitionGate = this.g(1); this.apparitionQuiet = false;
    comp.connect(headroom); headroom.connect(ceiling);
    ceiling.connect(this.apparitionGate); this.apparitionGate.connect(C.destination);
    this.mus = this.g(0); this.mus.connect(this.master);
    this.amb = this.g(0); this.medium = this.flt('lowpass', Math.min(18000, sr * .45), .64);
    this.amb.connect(this.medium); this.medium.connect(this.master);
    this.exterior = this.flt('lowpass', this.medium.frequency.value, .64);
    this.exteriorLevel = this.g(1);
    this.exterior.connect(this.exteriorLevel); this.exteriorLevel.connect(this.amb);

    // Independent returns keep the score's hall and the short sea reflection on their own faders.
    const reverb = (seconds, level, bus) => {
      const ir = C.createBuffer(2, Math.ceil(sr * seconds), sr);
      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch); let lp = 0;
        for (let i = 0; i < data.length; i++) {
          const u = i / data.length;
          lp += (.72 - .6 * u) * (audioRandom() * 2 - 1 - lp);
          data[i] = lp * (1-u)**3 * Math.min(1, i / (.012 * sr));
        }
      }
      const conv = C.createConvolver(), gain = this.g(level);
      conv.buffer = ir; conv.connect(gain); gain.connect(bus); return conv;
    };
    this.revIn = reverb(3.2, .46, this.mus);
    this.revAmb = reverb(.85, .36, this.exterior);

    // Splice the end into the beginning of each noise bed, including its filter history.
    const noise = color => {
      const n = Math.ceil(sr * 3.71), overlap = Math.ceil(sr * .045);
      const buf = C.createBuffer(2, n, sr), data = new Float32Array(n + overlap);
      for (let ch = 0; ch < 2; ch++) {
        let low = 0, mid = 0, high = 0;
        for (let i = 0; i < data.length; i++) {
          const w = audioRandom() * 2 - 1;
          if (color === 'pink') {
            low = .99765 * low + w * .099046; mid = .963 * mid + w * .2965164;
            high = .57 * high + w * 1.0526913;
            data[i] = (low + mid + high + w * .1848) * .13;
          } else if (color === 'brown') {
            low += .019 * (w - low); data[i] = low * 3.6;
          } else data[i] = w;
        }
        const out = buf.getChannelData(ch);
        out.set(data.subarray(0, n));
        // The two ends are unrelated noise: their powers add, so it is the powers that cross over evenly.
        for (let i = 0; i < overlap; i++) {
          const turn = i / overlap * Math.PI / 2;
          out[i] = data[n+i] * Math.cos(turn) + data[i] * Math.sin(turn);
        }
      }
      return buf;
    };
    this.white = noise('white'); this.pink = noise('pink'); this.brown = noise('brown');
    // Bake the individual landings into stereo loops; no per-drop audio nodes during a squall.
    const rainDrops = (seconds, perSecond, surface, heavy = false) => {
      const rate = Math.min(sr, 24000);
      const buffer = C.createBuffer(2, Math.ceil(seconds * rate), rate);
      const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
      const runoff = surface === 'runoff', canvas = surface === 'canvas';
      const water = surface === 'water' || runoff;
      let cluster = 0, streamPan = .5;
      for (let k = 0; k < seconds * perSecond; k++) {
        let at = Math.floor(rainRandom() * left.length), pan = .08 + .84 * rainRandom();
        if (runoff) {
          // Runnels spill in short trains from the same edge. The bubbles in
          // each train are bigger and lower than isolated drops on open water.
          if (k % 7 === 0) { cluster = at; streamPan = pan; }
          at = cluster + Math.round(rate * (k % 7) * (.014 + .006 * rainRandom()));
          pan = streamPan;
        }
        const size = rainRandom(), l = Math.sqrt(1-pan), r = Math.sqrt(pan);
        let hz = (heavy ? 205 : 320) + 215 * (1-size);
        if (water) hz = runoff ? 310 + 640*(1-size) : 1470 + 2600*(1-size)**2;
        if (canvas) hz = 585 + 270 * (1-size);
        const step = TAU * hz / rate, level = .06 + .28 * size**2;
        const decay = Math.exp(-1 / (rate * (water ? .002 + .003*size : .005 + .006*size)));
        const tickDecay = Math.exp(-1 / (rate * (water ? .0018 : .0011)));
        const bubbleAt = Math.round(rate * (.0015 + .0025*size));
        let amp = level, tick = level, phase = 0, previousNoise = 0;
        for (let j = 0; amp > .0005; j++, amp *= decay, tick *= tickDecay) {
          const noise = rainRandom() * 2 - 1;
          const contact = tick * (noise - previousNoise) * .36;
          previousNoise = noise;
          let body = 0;
          if (water) {
            // The splash crown comes first. The entrained bubble starts a little later
            // and bends upward as it rings out; the water has no fixed resonant board.
            if (j >= bubbleAt) {
              body = amp * Math.sin(phase);
              phase += step * (.76 + .38*Math.min(1, (j-bubbleAt)/(rate*.008)));
            }
          } else if (canvas) {
            // Rain on a taut, wet sail has a short falling membrane pitch.
            body = amp * (.72*Math.sin(phase) + .43*Math.sin(1.59*phase) + .18*Math.sin(2.14*phase));
            phase += step * (.90 + .36*amp/level);
          } else {
            // A short knock excites several inharmonic plank modes. The upper modes die first.
            body = amp * (.77*Math.sin(phase) + .43*(amp/level)*Math.sin(2.74*phase)
                         + .22*(amp/level)**2*Math.sin(4.36*phase));
            phase += step;
          }
          const sample = (body + contact) * Math.min(1, j / (rate * .0004));
          const i = (at + j) % left.length;
          left[i] += l * sample; right[i] += r * sample;
        }
      }
      return buffer;
    };
    const layer = (type, hz, q, dest) => {
      const filter = this.flt(type, hz, q), gain = this.g(0);
      filter.connect(gain); gain.connect(dest);
      return {filter, gain: gain.gain};
    };
    const bed = (buffer, type, hz, q, dest = this.amb, rate = 1, phase = audioRandom()) => {
      const sound = layer(type, hz, q, dest), source = C.createBufferSource();
      source.buffer = buffer; source.loop = true; source.playbackRate.value = rate;
      source.connect(sound.filter); source.start(0, phase * buffer.duration);
      return {...sound, rate: source.playbackRate};
    };
    const texture = (buffer, type, hz, q, dest) => ({
      ...layer(type, hz, q, dest), buffer, source: null, nextTake: 0
    });
    this.rainLayers = [];
    const rainBed = (buffer, type, hz, q, dest) => {
      const sound = texture(buffer, type, hz, q, dest);
      this.rainLayers.push(sound);
      return sound;
    };
    this.thunderSpace = this.g(1); this.thunderSpace.connect(this.exterior);
    this.weatherBed = this.g(1); this.weatherBed.connect(this.thunderSpace);
    this.seaRainLight = rainBed(rainSheet(C, rainRandom, 105, 'sea'), 'lowpass', 4400, .65, this.weatherBed);
    this.seaRainHeavy = rainBed(rainSheet(C, rainRandom, 680, 'sea'), 'lowpass', 5300, .65, this.weatherBed);
    this.cabinRain = rainBed(rainSheet(C, cabinRainRandom, 152, 'roof'), 'lowpass', 2900, .65, this.amb);
    // Three very short reflections soften the roof patter as the listener sits
    // under the shelter. The original weather sources never restart.
    this.cabinSend=this.g(0);
    this.weatherBed.connect(this.cabinSend);
    for(const [seconds,level] of [[.012,.20],[.024,.11],[.039,.064]]){
      const delay=C.createDelay(.08), returnGain=this.g(level);
      delay.delayTime.value=seconds;
      this.cabinSend.connect(delay); delay.connect(returnGain); returnGain.connect(this.exterior);
    }
    this.windPan = this.fxPan(0, 0, this.weatherBed); this.shorePan = this.fxPan(0, .16, this.exterior);
    this.ocean = bed(this.brown, 'bandpass', 140, .60, this.exterior, .81);
    this.wash = bed(this.pink, 'bandpass', 620, .55, this.exterior);
    this.wake = bed(this.white, 'bandpass', 1600, .52, this.weatherBed, .91);
    this.peerWakePan = this.fxPan(0, 0, this.weatherBed);
    this.peerWake = bed(this.pink, 'bandpass', 820, .65, this.peerWakePan, .90, .16);
    this.wind = bed(this.pink, 'bandpass', 660, .85, this.windPan, 1.13);
    this.windBuffet = bed(this.brown, 'bandpass', 140, .80, this.windPan, .69);
    this.rigWind = bed(this.white, 'bandpass', 1150, 9, this.windPan);
    this.windRush = bed(this.pink, 'bandpass', 320, .64, this.windPan, .83);
    this.shroud = bed(this.pink, 'bandpass', 780, 15, this.windPan);
    this.rainFront = this.fxPan(0, 0, this.weatherBed);
    this.rain = rainBed(this.white, 'bandpass', 3100, .60, this.rainFront);
    this.waterDrops = rainBed(rainDrops(5.83, 17, 'water'), 'lowpass', 5600, .62, this.weatherBed);
    this.deckRainPan = this.fxPan(0, 0, this.weatherBed);
    this.deckPatter = rainBed(rainSheet(C, rainRandom, 310, 'deck'), 'lowpass', 4800, .68, this.deckRainPan);
    this.deckRain = rainBed(rainDrops(6.73, 3.5, 'wood'), 'lowpass', 4900, .64, this.deckRainPan);
    this.heavyDrops = rainBed(rainDrops(4.19, 27, 'wood', true), 'lowpass', 3900, .64, this.deckRainPan);
    this.canvasRain = rainBed(rainDrops(2.87, 19, 'canvas'), 'lowpass', 2700, .68, this.deckRainPan);
    this.runoff = rainBed(rainDrops(2.91, 55, 'runoff'), 'bandpass', 720, .75, this.deckRainPan);
    this.shoreBreak = bed(this.brown, 'bandpass', 145, .76, this.shorePan, .84);
    this.shore = bed(this.pink, 'bandpass', 800, .68, this.shorePan, .73);
    this.backwash = bed(this.white, 'bandpass', 1600, .74, this.shorePan, .81);
    this.deep = bed(this.brown, 'bandpass', 104, 1.2);
    const shoreRandom = this.shoreRandom = mulberry32(rainRandom()*0x100000000);
    this.canopy = {};
    this.treePan = this.fxPan(0, 0, this.weatherBed);
    this.treeWind = texture(rustle(C, shoreRandom), 'bandpass', 1850, .59, this.treePan);
    this.leafRain = texture(rainSheet(C, shoreRandom, 70, 'leaves'), 'lowpass', 4800, .65, this.treePan);
    this.sandRain = texture(rainSheet(C, shoreRandom, 565, 'sand'), 'lowpass', 2700, .62, this.weatherBed);
    this.surgePan = this.fxPan(0, .18, this.exterior);
    this.surgeRumble = bed(this.brown, 'bandpass', 82, .86, this.exterior, .63);
    this.surgeWash = bed(this.pink, 'bandpass', 620, .66, this.surgePan, .83);
    this.canvasBus = this.g(1); this.canvasBus.connect(this.exterior);
    this.fishingBus = this.g(1); this.fishingBus.connect(this.amb);
    this.windTravel = 0; this.swash = 0;
    this.resetDeckMotion();
    this.nextRipple = 0; this.mixClock = 1;
    this.ks = new Map(); this.phraseT = C.currentTime + 1.2; this.ci = 0;
    this.motif = null; this.mood = 'sunset'; this.lastDeg = 7;
    this.foley = {};
    this.deckWater = null;
    this.harbourLaps = null;
    this.harbourCreakAt = 0;
    this.nextLap = 0;
    this.lastLap = '';
    this.lastBreaker = '';
    this.lastRipple = '';
    this.harbourLoaded = false;
    this.harbourKitchenAt = 0;
    // Activating the device only connects clips already prepared for this voyage.
    this.prepareFoley();
    this.foleyReady = this.voyageBank.then(foley => {
      Object.assign(this.foley, foley);
      return true;
    }).catch(() => false);
    this.actionFoleyReady = this.actionBank.then(foley => {
      this.deckWaterPan = this.fxPan(0, 0, this.weatherBed);
      this.deckWater = texture(foley.deckWater, 'lowpass', 3200, .72, this.deckWaterPan);
      Object.assign(this.foley, foley);
      return true;
    }).catch(() => false);
    this.detailFoleyReady = this.detailBank.then(foley => {
      this.harbourPan = this.fxPan(0, .08, this.exterior);
      this.harbourLaps = texture(foley.quayWater, 'lowpass', 2350, .72, this.harbourPan);
      Object.assign(this.foley, foley);
      return true;
    }).catch(() => false);
    const quietLocalVoices = () => {
      this.stopGrill();
      CampAudio.leave(true);
      DeckFoley.cancelSteps();
    };
    C.addEventListener('statechange',()=>{
      if (C.state==='running') return;
      this.strainRig=null;
      quietLocalVoices();
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden)quietLocalVoices();});
    window.addEventListener('pagehide',quietLocalVoices);
    this.thunderSources = [];
    this.ready = true;
  },
  prepareFoley() {
    if (this.banksReady) return this.banksReady;
    // AudioBuffer can be played by the live context at any device sample rate.
    // Decode without activating the speakers or requiring a departure gesture.
    const ctx=new OfflineAudioContext(1,1,44100);
    this.voyageBank=this.loadFoley(ctx,VOYAGE_FOLEY_MP3,VOYAGE_FOLEY_CUES);
    this.actionBank=this.loadFoley(ctx,CAMP_AND_DECK_FOLEY_MP3,CAMP_AND_DECK_FOLEY_CUES);
    this.detailBank=this.loadFoley(ctx,DETAIL_FOLEY_MP3,DETAIL_FOLEY_CUES);
    this.banksReady=Promise.all([this.voyageBank,this.actionBank,this.detailBank]).then(()=>{});
    this.banksReady.catch(()=>{});
    return this.banksReady;
  },
  async loadFoley(ctx,url,cues) {
    let bytes;
    const file=readAssetFile(url);
    if (file) bytes=await (await file).arrayBuffer();
    else {
      const response=await fetch(url);
      if (!response.ok) throw Error('Voyage recording unavailable ('+response.status+')');
      bytes=await response.arrayBuffer();
    }
    const bank=await ctx.decodeAudioData(bytes);
    const clips = {};
    for (const [name, [offset, duration, channels]] of Object.entries(cues)) {
      const start = Math.round(offset * bank.sampleRate), length = Math.round(duration * bank.sampleRate);
      if (start + length > bank.length || channels > bank.numberOfChannels) throw Error('Incomplete voyage audio');
      const clip = ctx.createBuffer(channels, length, bank.sampleRate);
      for (let channel = 0; channel < channels; channel++) {
        clip.copyToChannel(bank.getChannelData(channel).subarray(start, start + length), channel);
      }
      clips[name] = clip;
    }
    shapeFoley(ctx,clips);
    return clips;
  },
  playFoley(name, when, rate, level, destination) {
    const buffer = this.foley[name];
    if (!buffer) return null;
    const source = this.ctx.createBufferSource(), gain = this.g(level);
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(gain); gain.connect(destination);
    source.addEventListener('ended', () => { source.disconnect(); gain.disconnect(); }, {once: true});
    source.start(when);
    return source;
  },
  setVol(m, a) {
    if (!this.ready) return;
    this.musicLevel = m;
    const wasMuted=!this.ambientLevel;
    this.ambientLevel=a;
    if(!a) {
      this.stopGrill();
      CampAudio.leave(true);
      DeckFoley.cancelSteps();
    }
    else if(wasMuted)CampAudio.update(CampShore.fire);
    const t = this.ctx.currentTime;
    for (const [param, value] of [[this.mus.gain, this.musicOn ? m : 0], [this.amb.gain, a]]) {
      param.cancelScheduledValues(t); param.setTargetAtTime(value, t, .035);
    }
  },
  quietUntil:0, quietLatched:false, lastSleeperAt:-Infinity,
  apparitionPrelude(sleeperSeen,pressure,blocked) {
    const now=performance.now()/1000;
    if (sleeperSeen) {
      this.lastSleeperAt=now;
      if (!this.quietLatched && pressure>=.20) {
        this.quietLatched=true;
        // Leave a short, click-free cut before the three seconds at zero.
        this.quietUntil=now+3.018;
      }
    } else if (now-this.lastSleeperAt>12) this.quietLatched=false;
    if (blocked) this.quietUntil=0;
    const quiet=now<this.quietUntil;
    if(this.ready)this.setApparitionQuiet(quiet);
    return quiet;
  },
  setApparitionQuiet(quiet) {
    if (this.apparitionQuiet===quiet) return;
    const gain=this.apparitionGate.gain, now=this.ctx.currentTime;
    this.apparitionQuiet=quiet;
    gain.cancelAndHoldAtTime(now);
    gain.linearRampToValueAtTime(quiet ? 0 : 1, now+(quiet ? .012 : .32));
  },
  P(param, value, tc = .12) { param.setTargetAtTime(value, this.ctx.currentTime, tc); },
  directionPan(dx, dz) {
    const len = Math.hypot(dx, dz);
    return len ? clamp((Cam.view[0] * dx + Cam.view[8] * dz) / len, -1, 1) : 0;
  },
  location(x, y, z) {
    const dx = x - Cam.pos[0], dz = z - Cam.pos[2];
    return [Math.hypot(dx, y - Cam.pos[1], dz), this.directionPan(dx, dz) * .9];
  },
  deckLevel() {
    const dist = Math.hypot(Boat.x-Cam.pos[0], Boat.y-Cam.pos[1], Boat.z-Cam.pos[2]);
    return 1 / (1 + Math.max(dist - 9, 0) / 48);
  },
  hullPitch() { return Math.sqrt(7 / Boat.ship.length) * (Boat.ship.hullOffset ? 1.25 : 1); },
  fxPan(pan = 0, wet = 0, dest = this.amb) {
    const node = this.ctx.createStereoPanner();
    node.pan.value = pan; node.connect(dest);
    if (wet) {
      const send = this.g(wet);
      node.connect(send); send.connect(this.revAmb);
    }
    return node;
  },
  // How far walls and a roof close the listener in: a room ashore, or the junk's cabin.
  cabinCover(ear) {
    if (CampShore.active) return CampShore.place.cover || 0;
    if (Boat.ship.id !== 'junk' || Activity.temple || !(Cabin.active || Cabin.shift)) return 0;
    return smooth(junkShelter.stern-.25, junkShelter.stern+.45, ear[2])
      * (1-smooth(junkShelter.bow-.27, junkShelter.bow+.18, ear[2]))
      * (1-smooth(.65, 1.35, Math.abs(ear[0]))) * (1-smooth(1.93, 2.65, ear[1]));
  },
  playTexture(sound, t, random) {
    // Change to an independent stretch before the tap pattern repeats. A
    // short overlap keeps the noise floor continuous, even on a slow frame.
    if (sound.source && t < sound.nextTake) return;
    const source = this.ctx.createBufferSource(), fade = this.g(0);
    source.buffer = sound.buffer; source.loop = true;
    if (sound.source) {
      source.playbackRate.value = sound.source.playbackRate.value;
      sound.fade.gain.setValueAtTime(1, t);
      sound.fade.gain.linearRampToValueAtTime(0, t + .088);
      sound.source.stop(t + .09);
    }
    source.connect(fade); fade.connect(sound.filter);
    fade.gain.setValueAtTime(0, t); fade.gain.linearRampToValueAtTime(1, t + .088);
    source.onended = () => { source.disconnect(); fade.disconnect(); };
    source.start(t, random() * sound.buffer.duration);
    sound.source = source; sound.fade = fade;
    sound.nextTake = t + sound.buffer.duration * (.22 + .28 * random());
  },
  groundTexture(sound, level, hz, rate) {
    const t = this.ctx.currentTime;
    if (level > 0) {
      this.playTexture(sound, t, this.shoreRandom);
      this.P(sound.source.playbackRate, rate, .25);
      this.P(sound.filter.frequency, hz, .18);
      sound.last = t;
    } else {
      if (!sound.source) return;
      if (t - sound.last > 1.2) {
        sound.source.stop(t); sound.source = sound.fade = null;
        return;
      }
    }
    this.P(sound.gain, level, .16);
  },
  mixRain(amount, gust, gale, eddy, seaReach = 1, inland = 0) {
    const t = this.ctx.currentTime, wet = amount > .001;
    if (wet) this.lastRainTime = t;
    if (!wet && !this.rain.source) return;
    if (!wet && t - this.lastRainTime > 1.2) {
      for (const sound of this.rainLayers) {
        sound.source?.stop(t); sound.source = null; sound.fade = null;
      }
      return;
    }
    if (wet) for (const sound of this.rainLayers) this.playTexture(sound, t, rainRandom);
    const rain = wet ? clamp(amount, 0, 1) : 0, shower = smooth(.13, .82, rain);
    // Sparse drops arrive in pockets. A downpour fills in the spaces, but its
    // veil still passes across the sea in broad sheets.
    const pocket = vnJ(t * .38, this.windTravel * .031, 521);
    const sheet = lerp(.26, 1.19, smooth(.13, .85, pocket)) * (1 - .30*shower)
      + .30*shower + .12*(gust-.5);
    // The deck is a finite emitter. Sea patter recedes as the listener walks inland.
    const ship = Boat.ship, ear = M4.xform(Boat.inv, Cam.pos);
    const station = clamp(ear[2], -.46*ship.length, .46*ship.length);
    const side = Math.max(0, Math.abs(ear[0]) - hullData(ship).halfBeam(station) - ship.hullOffset);
    const distance = Math.hypot(side, ear[2]-station, ear[1]-hullData(ship).deck(station));
    const deck = (1-inland) * (Activity.temple ? .08 : 1) / (1 + (distance / 8)**1.55);
    const sea = (1 - .46*deck) / (1 + Math.max(0, Cam.pos[1]-Boat.y-4)/42);
    const cabin = this.cabinCover(ear);
    const open = seaReach * sea * (1-.78*cabin);
    this.P(this.deckRainPan.pan, .62 * (1-deck) * this.directionPan(Boat.x-Cam.pos[0], Boat.z-Cam.pos[2]), .18);
    const showerStart = smooth(.15, .37, rain), film = smooth(.73, .98, rain);
    const patter = showerStart * (1 - .58*smooth(.53, .82, rain));
    const downpour = smooth(.32, .93, rain) * (.90+.10*gale);
    const drizzle = smooth(.018, .29, rain) * (1-.97*downpour);
    this.P(this.seaRainLight.gain, .69*drizzle*open*(.55+.45*sheet), .20);
    this.P(this.seaRainLight.source.playbackRate, .90+.15*rain+.07*eddy, .30);
    this.P(this.seaRainHeavy.gain, (.78+.32*film)*downpour*open*(.42+.58*sheet), .22);
    this.P(this.seaRainHeavy.source.playbackRate, .90+.12*gust+.045*pocket, .33);
    this.P(this.seaRainHeavy.filter.frequency, 3300+1850*rain+550*gale, .22);
    // The sea drowns the first drops on the junk's cabin. In a quiet room ashore they are heard one by one.
    const onRoof = CampShore.active ? .62*Math.sqrt(smooth(0,.72,rain)) : smooth(.025,.72,rain);
    this.P(this.cabinRain.gain, .95*cabin*onRoof*(.66+.34*sheet), .18);
    this.P(this.cabinRain.source.playbackRate, .89+.19*rain, .32);
    this.P(this.cabinRain.filter.frequency, 1300+1460*rain, .24);
    const wetWood = smooth(.04, .62, rain);
    this.P(this.deckPatter.gain, (1.10+.89*film)*wetWood * deck * (.40 + .60*sheet) * (1-.83*cabin));
    this.P(this.deckPatter.source.playbackRate, .83 + .24*rain + .08*pocket, .27);
    this.P(this.deckPatter.filter.frequency, 1550 + 3100*deck + 1250*film, .22);
    const deckDetail = 1 - .46*wetWood;
    const openDeck = deck * (1-.72*cabin);
    this.P(this.deckRain.gain, deckDetail * .38 * smooth(0, .14, rain) * (1 - .62*shower) * openDeck * (.30 + .70*sheet));
    this.P(this.deckRain.source.playbackRate, (.61 + .87 * Math.sqrt(rain)) * (.88 + .24*pocket), .25);
    this.P(this.heavyDrops.gain, deckDetail * .97 * smooth(.39, .76, rain) * (1 - .70*film) * sheet * openDeck);
    this.P(this.heavyDrops.source.playbackRate, .57 + .79 * rain + .17 * rain * gust, .25);
    this.P(this.waterDrops.gain, (1.12*smooth(0,.13,rain)*(1-.81*showerStart) + .29*shower) * open * sheet);
    this.P(this.waterDrops.source.playbackRate, (.53 + .82*Math.sqrt(rain)) * (.87 + .24*eddy), .25);
    this.P(this.canvasRain.gain, deckDetail * .82 * patter * Math.sqrt(Boat.area) * openDeck * (.48+.52*sheet) * (1-.74*gale));
    this.P(this.canvasRain.source.playbackRate, .90 + .18*gust, .22);
    // Water spills from the rails in clumps during a downpour. The thin
    // windblown veil above the sea moves independently of those near drops.
    const spill = vnJ(t*1.23, this.windTravel*.046, 772);
    this.P(this.runoff.gain, 1.18 * film * openDeck * (.22+1.35*spill), .19);
    this.P(this.runoff.source.playbackRate, .80 + .36*pocket, .3);
    const driven = this.directionPan(-Boat.tw[0], -Boat.tw[1]);
    this.P(this.rainFront.pan, driven*(.16+.39*gale)*shower, .23);
    this.P(this.rain.gain, (.034*rain**1.55 + .155*film + .086*rain*gale*gust) * sheet * open);
    this.P(this.rain.filter.frequency, 1900 + 1400*rain + 2200*film + 510*gale);
  },
  mixDeckWater(ashore) {
    const bed = this.deckWater;
    if (!bed) return;
    const aboard = !ashore && !Activity.temple && DeckWash.ship === Boat.ship;
    let water = 0, inflow = 0, weighted = 0, x = 0, y = 0, z = 0;
    for (let i = 0; aboard && i < DeckWash.water.length; i++) {
      const weight = DeckWash.water[i] + 6*DeckWash.influx[i];
      const [railX, railY, railZ] = DeckWash.rails[i];
      water += DeckWash.water[i];
      inflow += DeckWash.influx[i];
      weighted += weight;
      x += weight*railX; y += weight*railY; z += weight*railZ;
    }
    if (weighted < .004) {
      this.groundTexture(bed, 0);
      return;
    }
    // Use the water that is actually moving over the deck. The wood can
    // stay visibly wet long after the free water has drained.
    const point = M4.xform(Boat.model, [.80*x/weighted, y/weighted, z/weighted]);
    const [distance, pan] = this.location(...point);
    const flow = smooth(.018, 1.30, water);
    const entry = smooth(.001, .050, inflow);
    const tilt = clamp(3*Math.abs(Boat.roll) + 2*Math.abs(Boat.pitch), 0, 1);
    const reach = 1 / (1 + (distance/8)**2);
    this.groundTexture(bed, reach*(.55*flow*(.51+.49*tilt) + .32*entry),
      780 + 1040*reach + 880*entry, .62 + .12*tilt + .26*entry);
    this.P(this.deckWaterPan.pan, pan, .10);
  },
  mixPeerWake(ashore) {
    const wake = underway && !ashore && !Activity.temple && EncounterVessel.wake(performance.now());
    const bed = this.peerWake;
    if (!wake) {
      this.P(bed.gain, 0, .14);
      return;
    }
    const ship = FLEET.find(ship => ship.id === wake.ship);
    const stern = .44*ship.length;
    const x = Boat.x + Globe.dx(wake.x-Weather.absX()) - stern*Math.sin(wake.heading);
    const z = wake.z-Waves.originZ - stern*Math.cos(wake.heading);
    const [distance, pan] = this.location(x, Waves.height(x,z), z);
    const reach = 1-smooth(4, 68, distance);
    this.P(bed.gain, .40 * reach**2 * smooth(.65, 5, wake.speed), .14);
    this.P(bed.filter.frequency, 510 + 870*reach, .20);
    this.P(bed.rate, .82 + .041*wake.speed, .26);
    this.P(this.peerWakePan.pan, pan, .15);
  },
  mixHarbour(waveH, sunHeight) {
    const bed = this.harbourLaps;
    const [x, y, z] = Cam.pos;
    let nearest = null, nearestPort = null, distance = 72;
    if (!Activity.temple) for (const port of collisionPiers) {
      const pier = port === homeBayBerth ? homeBayPier : harbourWorks[port.id];
      const cx = Globe.dx(port.x - Waves.originX - x) + x + pier.x;
      const cz = port.z - Waves.originZ + pier.z;
      const px = clamp(x, cx-pier.halfWidth, cx+pier.halfWidth);
      const pz = clamp(z, cz-pier.halfLength, cz+pier.halfLength);
      const d = Math.hypot(px-x, pz-z, y);
      if (d < distance) {
        nearest = [px, pz]; nearestPort = port;
        distance = d;
      }
    }
    if (!nearest) {
      this.harbourLoaded=false;
      this.harbourKitchenAt=0;
      if (bed) this.groundTexture(bed,0);
      return;
    }
    const [px, pz] = nearest, reach = 1-smooth(4, 72, distance);
    const lap = smooth(-.22, .36, (Waves.height(px, pz)-Tide.level)/(.23+waveH));
    const swell = smooth(.08, 2.2, waveH), now = this.ctx.currentTime;
    // A working harbour carries a little crockery from the shore end of its pier at dusk.
    if (nearestPort!==homeBayBerth && sunHeight<-.02 && distance<43 && this.ambientLevel) {
      const pier=harbourWorks[nearestPort.id];
      const xShore=Globe.dx(nearestPort.x-Waves.originX-x)+pier.x-pier.gangway;
      const zShore=nearestPort.z-Waves.originZ-z+pier.z;
      const level=.32*(1-smooth(4,50,Math.hypot(xShore,zShore,y)))*smooth(-.02,-.19,sunHeight);
      if (level>0) {
        if (!this.harbourKitchenAt) this.harbourKitchenAt=now+1.3+4*kitchenRandom();
        if (now>=this.harbourKitchenAt) {
          this.cookware(level,.78*this.directionPan(xShore,zShore),this.exterior);
          this.harbourKitchenAt=now+8+17*kitchenRandom();
        }
      } else this.harbourKitchenAt=0;
    } else this.harbourKitchenAt=0;
    if (!bed) return;
    this.P(this.harbourPan.pan, .82*this.directionPan(px-x, pz-z), .19);
    this.groundTexture(bed, .244*reach**2 * (.43+.37*lap+.20*swell),
      570+1080*reach, .74+.15*swell+.09*lap);
    // A plank takes the load once. Wait for the pier to settle between crests.
    if (lap < .36) this.harbourLoaded=false;
    if (lap > .72 && !this.harbourLoaded) {
      this.harbourLoaded=true;
      if (this.ambientLevel && now>=this.nextLap) {
        const cue=waterTake(this.foley,['pileLap','pileSlosh','pileSwirl'],this.lastLap);
        this.lastLap=cue;
        this.playFoley(cue,now,.79+.19*swell+.24*waterRandom(),
          reach**2*(.15+.19*swell)*(.78+.44*waterRandom()),this.harbourPan);
        this.nextLap=now+1.35+.80*waterRandom();
      }
      if (reach > .47 && swell > .10 && this.ambientLevel && now > this.harbourCreakAt) {
        this.playFoley(swell > .45 ? 'quayWoodB' : 'quayWoodA', now, .91+.12*swell,
          .39*reach*(.55+.45*swell), this.harbourPan);
        this.harbourCreakAt=now+6+5*audioRandom();
      }
    }
  },
  trackThunderHeads() {
    const now = this.ctx.currentTime;
    for (let i = this.thunderSources.length-1; i >= 0; i--) {
      const source = this.thunderSources[i];
      if (now >= source.until) this.thunderSources.splice(i, 1);
      else source.aim(now);
    }
  },
  update(dt, s) {
    if (!this.ready || this.ctx.state !== 'running') return;
    this.trackThunderHeads();
    const H = s.waveH, near = this.deckLevel();
    this.windTravel += dt * s.wind * s.gust;
    // Control-rate filters glide between updates; contacts still use each simulation frame.
    this.mixClock += dt;
    if (this.mixClock >= .040) {
      const camp=CampShore.fire;
      CampAudio.update(camp);
      const ashore=Boolean(camp) || CampShore.active;
      this.mixDeckWater(ashore);
      this.mixPeerWake(ashore);
      this.mixHarbour(H,s.sunHeight);
      const roof = camp?.listener.roof || 0;
      const cabin = this.cabinCover(M4.xform(Boat.inv, Cam.pos));
      const cover = Math.max(cabin, .38*roof);
      const openHz = Math.min(18000, this.ctx.sampleRate * .45);
      this.P(this.exterior.frequency, lerp(openHz, 1150, cover), .12);
      this.P(this.exteriorLevel.gain, 1-.47*cover, .16);
      this.P(this.cabinSend.gain, cabin, .15);
      const elapsed = this.mixClock;
      this.mixClock = 0;
      const swell = smooth(.06, 3.4, H), rise = clamp(s.vy / 2, -1, 1);
      const x = Cam.pos[0], z = Cam.pos[2];
      // Follow the wave train passing the ear. A still hull between sets
      // gets a low wash; there is no clock counting off the next wave.
      const surface = Waves.height(x, z);
      const crest = smooth(-.18, .37, surface / (.14 + H) + .10*near*rise);
      // Leave the slow swell and local creaks audible at a quiet anchorage.
      const quiet = (s.anchored ? 1-smooth(-.14, -.04, s.sunHeight) : 0)
        * (1-smooth(CALM_WIND, 5.5, s.wind)) * (1-smooth(.005, .12, s.rain));
      const inland = smooth(0, 8, -s.shore);
      const seaReach = 1 / (1 + (Math.min(0,s.shore)/11)**2);
      const waterNear = Math.sqrt(seaReach) / (1 + Math.max(0, Cam.pos[1]-surface-2) / 24);
      // Long, unbroken swells make a soft low lap. Only breaking wind waves add hiss.
      this.P(this.ocean.gain, waterNear * .48*swell * (.18 + .86*crest));
      this.P(this.ocean.filter.frequency, 95 + 140*swell + 36*crest);
      this.P(this.ocean.rate, .65 + .26*crest, .41);
      this.P(this.wash.gain, waterNear * Waves.foamAmount * (.073 + .35*swell) * (.085 + .94*crest**1.6) * (1-.74*quiet), .16);
      this.P(this.wash.filter.frequency, 340 + 1180*crest + 230*swell);
      this.P(this.wash.rate, .86 + .25*crest, .24);
      // The water the transom sheds sounds only while the wet stern moves through it.
      const speed = Boat.waterborne ? Math.max(0, Boat.u-Boat.waterFlow[5]) : 0, bubbles = smooth(.72, 3, speed);
      const wake = near * Boat.sectionWet[2] * smooth(.11, 1.75, speed);
      this.P(this.wake.gain, wake * (.025 + .135*bubbles) * (.54 + .46*crest));
      this.P(this.wake.filter.frequency, 330 + (1240 + 750*crest)*bubbles);
      this.P(this.wake.rate, .74 + .31*bubbles + .10*crest);
      const air = s.wind < CALM_WIND ? 0 : s.wind*s.gust;
      const breeze = smooth(CALM_WIND, 8, air), gale = smooth(9, 26, air);
      const gust = smooth(.82, 1.25, s.gust);
      // Turbulence travels with the air. Narrow eddies briefly excite the
      // rigging, while longer gusts move the lower band around the listener.
      const eddy = vnJ(this.windTravel / 19, .011*(Waves.originX+x+z+Waves.originZ), 103);
      const gustFront = vnJ(this.windTravel / 47, .007*(Waves.originZ+z), 211);
      const trees = this.canopy;
      sampleCanopy(trees, s.island, s.shore, Waves.originX+x, Cam.pos[1], Waves.originZ+z);
      const shelter = (1-.58*roof) * (1-.61*trees.cover);
      const foliage = trees.reach*(1-.42*roof);
      if (foliage) this.P(this.treePan.pan, (.87-.49*trees.cover)*this.directionPan(trees.dx,trees.dz), .15);
      this.groundTexture(this.treeWind, foliage*(.17*breeze+.16*gale)*(.29+.48*eddy+.64*gustFront),
        (s.island?.grove ? 1350 : 2020)+860*gust+580*gale, .71+.23*breeze+.21*eddy);
      const windBody = shelter * (.17*breeze + .29*gale) * (.32 + .55*gust + .58*gustFront) * (1-.62*quiet);
      this.P(this.wind.gain, windBody * (.32 + .52*eddy));
      this.P(this.wind.filter.frequency, 420 + 640 * breeze + 980 * gale + (110 + 350 * gale) * eddy);
      this.P(this.wind.rate, .87 + .37*eddy, .23);
      // Larger eddies move the body of the wind. The edge lifts only
      // on exposed gusts, at a different time scale from the deeper rush.
      this.P(this.windRush.gain, windBody*(.65+.65*gustFront), .12);
      this.P(this.windRush.filter.frequency, 165+230*breeze+310*gustFront+230*gale, .28);
      this.P(this.windRush.rate, .68+.18*gust+.24*gustFront, .33);
      const squall = smooth(18, 25, air), flutter = vnJ(this.windTravel/3.7, gustFront, 377);
      this.P(this.windBuffet.gain, gale*(.11 + .79*gust)*(.16 + .92*gustFront)
        * lerp(1, .28 + 2.27*flutter, squall) * shelter, .17 - .12*squall);
      this.P(this.windBuffet.filter.frequency, 85 + 92*gust + 80*gale - 123*squall);
      this.P(this.windBuffet.rate, .57 + .23*gustFront, .33);
      this.P(this.windPan.pan, .55 * this.directionPan(-Boat.tw[0], -Boat.tw[1]) + .24*gale*(eddy-.5), .22);
      // With a sustained crosswind the shrouds sing. In broken squalls that
      // narrow resonance gives way to short, broad splutters at lower pitch.
      const relativeWind = air > 0 ? Boat.aws*(1-inland) : 0;
      const crosswind = Math.abs(Boat.apparent[0]);
      const singing = smooth(5, 13, crosswind) * smooth(10, 16, relativeWind) * (1-smooth(19, 25, relativeWind));
      this.P(this.shroud.filter.Q, 4+22*singing, .18);
      this.P(this.shroud.filter.frequency, (245 + 31*relativeWind + 52*eddy)*this.hullPitch(), .26);
      this.P(this.shroud.gain, .92 * singing * near * (1-.78*s.rain)
        * smooth(.24,.74,eddy) * (.36+.64*gust), .19);
      this.P(this.rigWind.filter.Q, 6 + 25*singing, .18);
      this.P(this.rigWind.gain, (.34 + .75*singing) * smooth(4, 17, relativeWind) * near
        * (.12 + .92*smooth(.38,.76,eddy)) * (.43+.57*gust));
      this.P(this.rigWind.filter.frequency, (460 + 50 * relativeWind + 290 * eddy) * this.hullPitch(), .18);
      const beach = s.island?.sandCay || s.island?.kind === 'pines';
      const strand = beach ? .46*(1-smooth(0,14,Math.hypot(s.shore,Cam.pos[1]))) : 0;
      const sand = camp ? lerp(strand, camp.listener.sand, inland) : strand;
      const damp = camp ? camp.listener.wetness : 1;
      const patter = smooth(.01, .47, s.rain)*(.58+.42*eddy) + .58*smooth(.5,1,s.rain);
      // Open turf takes the drops more softly than sand. Among trees the leaves catch them first.
      const ground = sand + .8*inland*(1-sand)*(1-trees.reach);
      this.groundTexture(this.sandRain, 1.74*ground*patter*shelter*(.74+.33*damp),
        2350+2600*damp, .56+.69*s.rain+.12*gust);
      this.groundTexture(this.leafRain, 1.06*foliage*patter*(.63+.62*gustFront),
        2400+3100*trees.reach, .52+.71*s.rain+.22*eddy);
      this.mixRain(s.rain, gust, gale, eddy, seaReach*shelter, inland);
      // Small laps carry only along the beach. Large breakers reach listeners farther offshore.
      const runup = smooth(.045, .55, H*.5);
      let coast = s.island ? runup*Math.exp(-Math.abs(s.shore)/(14 + 145*runup)) : 0;
      let breaker = 0, rock = 0;
      if (coast > .001) {
        const dx = s.island.x-Waves.originX-x, dz = s.island.z-Waves.originZ-z;
        const distance = Math.hypot(dx, dz) || 1, swellDir = Waves.dir[0];
        const facing = (dx*swellDir[0] + dz*swellDir[1])/distance;
        coast *= .30 + .70*smooth(-.65, .80, facing);
        const reach = s.shore / distance;
        const shoreHeight = Waves.height(x + dx*reach, z + dz*reach)-Tide.level;
        rock = s.island.type === 1 || s.island.type === 3 ? 1 : 0;
        breaker = smooth(-.03, .33, shoreHeight / (.12+H)) ** (1 + rock);
        this.P(this.shorePan.pan, .77*clamp(s.shore/3,-1,1)*this.directionPan(dx,dz), .32);
      }
      this.swash += (breaker-this.swash) * -Math.expm1(-elapsed / (breaker > this.swash ? .34 : 1.7));
      const drawdown = Math.max(0, this.swash-breaker);
      // A rocky impact is short and bass-heavy. A beach spreads the same
      // crest out in time and has a longer, brighter retreat.
      const breakWeight = lerp(this.swash, breaker, .38+.62*rock);
      this.P(this.shoreBreak.gain, coast*(.16+.67*swell)*(.12+.88*breakWeight)*(.76+.52*rock), .18-.10*rock);
      this.P(this.shoreBreak.filter.frequency, 100+130*rock+85*breakWeight, .18);
      this.P(this.shoreBreak.rate, .66+.43*breakWeight+.14*drawdown, .22);
      this.P(this.shore.gain, coast * (.30 + .60*swell) * (.86 + .22*rock) * breakWeight, .14);
      this.P(this.shore.filter.frequency, 310 + (1580 + 680*rock)*breaker, .18);
      this.P(this.shore.rate, .64 + .28*breaker, .23);
      this.P(this.backwash.gain, coast*(.13+.24*swell)*drawdown*(1-.52*rock), .22);
      this.P(this.backwash.filter.frequency, 990 + 1750*drawdown, .30);
      if (Waves.surge) {
        const d = Waves.dir[SURGE_WAVE], k = Waves.k[SURGE_WAVE];
        const phase = k*(d[0]*Cam.pos[0] + d[1]*Cam.pos[2]) + Waves.ph[SURGE_WAVE];
        const crest = smooth(-.48, .88, Math.sin(phase)), rising = .5 - .5*Math.cos(phase);
        const energy = Waves.A[SURGE_WAVE] / 4, shallows = Math.exp(-Math.max(0, s.shore)/480);
        // As the crest passes, foam gives way to a thinner seaward draw in the shallows.
        const retreat = (1-rising)*(1-crest)*shallows;
        this.P(this.surgeRumble.gain, energy * (.23 + .72*rising), .35);
        this.P(this.surgeRumble.filter.frequency, 64 + 48*rising, .32);
        this.P(this.surgeRumble.rate, .52 + .26*rising, .47);
        const breakUp = vnJ(S.simT*1.8, phase, 631);
        const foam = (.08 + .95*shallows)*(.12 + .88*crest);
        this.P(this.surgeWash.gain, energy*(foam*(.48+1.05*breakUp) + .33*retreat), .19);
        this.P(this.surgeWash.filter.frequency, 260 + 1230*crest + 1530*retreat, .32);
        this.P(this.surgeWash.rate, .68 + .37*crest + .52*retreat, .30);
        this.P(this.surgePan.pan, (.82*crest - .48) * this.directionPan(d[0], d[1]), .4);
      } else if (this.surgeSoundActive) {
        this.P(this.surgeRumble.gain, 0, .15); this.P(this.surgeWash.gain, 0, .15);
      }
      this.surgeSoundActive = Boolean(Waves.surge);
      const submerged = Activity.temple;
      this.P(this.medium.frequency, submerged ? 490 : openHz, .10);
      this.P(this.deep.gain, submerged ? .61 : 0, .27);
      this.P(this.deep.filter.frequency, 82 + 39*crest, .32);
    }
    if (s.contact) this.slap(s.contact, s.rain);
    if (s.gybe) this.gybeSnd();
    this.updateCanvas(dt);
    this.updateRigStrain();
    if (CampAudio.visit===null) this.soundDeckMotion(near, s.rv);
    this.music();
  },
  updateRigStrain() {
    const strain=RigStrain.enabled?Boat.airRig?.strain:null, event=strain?.event;
    if (this.strainRig!==strain) {
      this.strainRig=strain;
      this.strainEventId=event?.id || 0;
      return;
    }
    if (!strain) return;
    this.soundOverdrive(strain);
    if (event.id===this.strainEventId) return;
    this.strainEventId=event.id;
    if (strain.time-event.time>.85 || Boat.area<.04) return;
    this.soundRigStrain(strain,event);
  },
  soundRigStrain(strain,event) {
    const mast=event.mast, y=lerp(mast.base,mast.top,.68);
    const shift=RigStrain.offset(strain,y,mast.z);
    const [distance,pan]=this.location(...M4.xform(Boat.model,[shift[0],y,mast.z+shift[1]]));
    const level=.37*event.level/(1+(distance/12)**1.35);
    const out=this.fxPan(pan, .04, this.exterior), t=this.ctx.currentTime, pitch=this.hullPitch();
    this.burst(this.pink,t,.093,750*pitch,1.4,level,'bandpass',out,.008,410*pitch,strain.random());
    const ring=this.tone(t+.011,.126,284*pitch,196*pitch,.22*level,out,'triangle',.004);
    ring.onended=()=>out.disconnect();
  },
  // Canvas worked past its strength complains again and again, quicker as it nears parting.
  soundOverdrive(strain) {
    const now=this.ctx.currentTime, warning=Boat.area<.04 ? 0 : Math.max(...strain.masts.map(mast=>RigStrain.warning(mast)));
    if (!warning) { this.nextGroan=now+.35; return; }
    if (now<(this.nextGroan ?? 0)) return;
    this.nextGroan=now+lerp(2.3,.55,warning)*(.8+.4*audioRandom());
    const mast=strain.masts.reduce((worst,m)=>m.fatigue>worst.fatigue ? m : worst);
    const [distance,pan]=this.location(...M4.xform(Boat.model,[0,lerp(mast.base,mast.top,.5),mast.z]));
    const level=(.30+.45*warning)/(1+(distance/14)**1.35), out=this.fxPan(pan,.05,this.exterior), pitch=this.hullPitch();
    // Timber under load, then the loose leech cracking.
    this.playFoley('creakLoad',now,(.82+.25*warning+.12*audioRandom())*Math.sqrt(pitch),level,out);
    const crack=now+.12+.2*audioRandom();
    this.playFoley('sailFlutter',crack,.95+.35*warning,1.1*level,out);
    this.tone(now,.34,(76+70*warning)*pitch,(66+48*warning)*pitch,.35*level,out,'triangle',.05);
    setTimeout(()=>out.disconnect(),4000);
  },
  // Stitches let go one after another, then the whole seam, then the ends flog.
  ripCanvas(panel) {
    if (!this.ready || this.ctx.state!=='running' || document.hidden) return;
    const t=this.ctx.currentTime, pitch=this.hullPitch(), {plan,sail}=panel;
    const [distance,pan]=this.location(...M4.xform(Boat.model,[0,plan.y,sail.z+plan.z]));
    const level=.95/(1+(distance/16)**1.35), out=this.fxPan(pan,.08,this.exterior);
    for (let i=0,at=0;i<9;i++) {
      this.burst(this.white,t+at,.045+.012*i,(1500+260*i)*pitch,1.1,(.25+.05*i)*level,'bandpass',out,.003,(2300+300*i)*pitch);
      at+=.075-.006*i;
    }
    this.burst(this.white,t+.44,.52,2900*pitch,.7,.85*level,'bandpass',out,.02,820*pitch);
    this.burst(this.brown,t+.46,.16,420*pitch,.8,1.1*level,'lowpass',out,.004,130*pitch);
    for (let i=0;i<4;i++) this.playFoley('sailFlutter',t+.8+.34*i,1.2-.07*i,(.75-.1*i)*level,out);
    setTimeout(()=>out.disconnect(),6000);
  },
  updateGrill(round, heat, reach, pan, contact=false) {
    if(contact)this.stopGrill();
    if(!this.ready || !this.ambientLevel || document.hidden || this.ctx.state!=='running')return;
    const ctx=this.ctx, now=ctx.currentTime;
    const wet=1/(1+1.35*round.faces[round.side]);
    let grill=this.grill;
    if(!grill){
      const gain=this.g(0), spatial=this.fxPan(pan);
      gain.connect(spatial);
      grill=this.grill={gain,spatial,next:now,sources:new Set()};
    }
    this.P(grill.spatial.pan,pan,.06);
    this.P(grill.gain.gain,reach*(.13+.57*heat)*(.38+.62*wet),contact ? .009 : .10);
    if(now+.30<grill.next)return;
    // Only schedule the next overlap. A stalled frame never replays missed pops.
    const source=ctx.createBufferSource();
    const {buffer,stride}=grillSizzle(ctx,this.foley,heat,wet,contact);
    source.buffer=buffer;
    source.connect(grill.gain);
    grill.sources.add(source);
    source.onended=()=>{
      source.disconnect(); grill.sources.delete(source);
      if(!grill.sources.size){
        grill.gain.disconnect(); grill.spatial.disconnect();
        if(this.grill===grill)this.grill=null;
      }
    };
    const start=Math.max(now,grill.next);
    source.start(start);
    grill.next=start+stride;
  },
  stopGrill() {
    const grill=this.grill;
    if(!grill)return;
    this.grill=null;
    const now=this.ctx.currentTime;
    grill.gain.gain.cancelAndHoldAtTime(now);
    grill.gain.gain.linearRampToValueAtTime(0,now+.045);
    for(const source of grill.sources)source.stop(now+.05);
  },
  cookware(level, pan=0, dest=this.amb) {
    if (!this.ready || this.ctx.state!=='running' || !this.ambientLevel) return;
    const t=this.ctx.currentTime, out=this.fxPan(pan,0,dest);
    const metal=kitchenRandom()>.48;
    const pitch=.88+.25*kitchenRandom(), gap=.062+.12*kitchenRandom();
    this.burst(this.pink,t,.067,metal?1540:920,1.3,.21*level,'bandpass',out,.002);
    this.tone(t+.003,metal?.34:.14,(metal?604:1210)*pitch,(metal?599:1208)*pitch,
      .18*level,out,'sine',.001);
    this.tone(t+.007,.15,(metal?1905:2470)*pitch,(metal?1890:2460)*pitch,.085*level,out,'sine',.002);
    this.burst(this.brown,t+gap,.078,488,.9,.32*level,'lowpass',out,.003,220);
    this.tone(t+gap,.30,800*pitch,791*pitch,.107*level,out,'sine',.002).onended=()=>out.disconnect();
  },
  resetDeckMotion() {
    this.deckShip = Boat.ship;
    this.loadedSide = Math.abs(Boat.roll) >= .20 ? Math.sign(Boat.roll) : 0;
    this.sheetMark = Boat.sheet; this.areaMark = Boat.area; this.spillMark = Boat.spill;
  },
  soundDeckMotion(near, rollRate) {
    if (this.deckShip !== Boat.ship) this.resetDeckMotion();
    const side = Math.sign(Boat.roll), heel = Math.abs(Boat.roll);
    // A joint takes the load once as the hull heels over. It releases near upright.
    if (heel < .10) this.loadedSide = 0;
    if (heel >= .20 && side !== this.loadedSide && side * rollRate > .12) {
      this.loadedSide = side;
      this.creak(near * (.20 + .80 * smooth(.12, .85, side * rollRate)));
    }

    // Measure net travel of each worked line. Automatic trim can hunt around its
    // mark for minutes without the crew hauling a single arm's length of rope.
    if (!input.sheet) this.sheetMark = Boat.sheet;
    if (!input.sail) this.areaMark = Boat.area;
    const sheet = Boat.sheet - this.sheetMark, halyard = this.areaMark - Boat.area;
    const eased = (Boat.spill - this.spillMark) * Boat.area * (Boat.ship.squareRig ? .76 : 1.57 - Boat.sheet);
    const sheetStroke = Math.abs(sheet) >= .21, halyardStroke = Math.abs(halyard) >= .15;
    const spillStroke = Math.abs(eased) >= .21;
    if (sheetStroke) this.sheetMark = Boat.sheet;
    if (halyardStroke) this.areaMark = Boat.area;
    if (spillStroke || Boat.spill === 0 || Boat.spill === 1) this.spillMark = Boat.spill;
    if (sheetStroke || halyardStroke || spillStroke) {
      const payingOut = (sheetStroke && sheet > 0) || (halyardStroke && halyard > 0) || (spillStroke && eased > 0);
      this.haul(near, payingOut);
    }
  },
  envelope(param, t, dur, peak, attack) {
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(peak, t + attack);
    param.exponentialRampToValueAtTime(Math.max(.000001, peak * .002), t + dur);
    param.linearRampToValueAtTime(0, t + dur + .009);
  },
  burst(buf, t, dur, f, q, vol, type = 'bandpass', dest = this.amb, attack = .012, endHz = f, offset = audioRandom()) {
    const s = this.ctx.createBufferSource(), fl = this.flt(type, f, q), gg = this.g(0);
    s.buffer = buf; s.loop = true;
    fl.frequency.setValueAtTime(f, t);
    if (endHz !== f) fl.frequency.exponentialRampToValueAtTime(endHz, t + dur);
    this.envelope(gg.gain, t, dur, Math.max(.000001, vol), attack);
    s.connect(fl); fl.connect(gg); gg.connect(dest);
    s.addEventListener('ended', () => { s.disconnect(); fl.disconnect(); gg.disconnect(); }, {once:true});
    s.start(t, offset * buf.duration); s.stop(t + dur + .012);
    return {s, fl, gg};
  },
  tone(t, dur, startHz, endHz, level, dest = this.amb, type = 'sine', attack = .008) {
    const voice = this.ctx.createOscillator(), gain = this.g(0);
    voice.type = type; voice.frequency.setValueAtTime(startHz, t);
    voice.frequency.exponentialRampToValueAtTime(endHz, t + dur);
    this.envelope(gain.gain, t, dur, Math.max(.000001, level), attack);
    voice.connect(gain); gain.connect(dest);
    voice.addEventListener('ended', () => { voice.disconnect(); gain.disconnect(); }, {once:true});
    voice.start(t); voice.stop(t + dur + .012);
    return voice;
  },
  slap({x, y, z, strength: impact, entry, side, landing}, rain) {
    const [distance, bearing] = this.location(x, y, z);
    const pan = bearing * (1-.66*smooth(10, 72, distance));
    const t = this.ctx.currentTime + distance/343;
    const pitch = landing ? clamp(1.35 / Math.sqrt(Math.cbrt(Boat.massKg / seaDensity)), .45, 1.25) : this.hullPitch();
    const weight = Math.pow(clamp(impact / 3, 0, 1), .62) / (1 + distance / 48);
    const speed = smooth(.3, 4.5, entry), hardHit = smooth(.75, 2.5, impact);
    const bed = this.weatherBed.gain;
    bed.cancelScheduledValues(t);
    bed.setTargetAtTime(1 - .32*weight*rain, t, .009);
    bed.setTargetAtTime(1, t+.095, .17);
    const out = this.fxPan(pan, 0, this.exterior);
    const heavy = hardHit > .30;
    const cue=heavy
      ? waterTake(this.foley,['heavySplash','brokenWater','deepWash'],this.lastBreaker)
      : waterTake(this.foley,['lightSplash','bowSpray','hullRipple'],this.lastRipple);
    if (heavy) this.lastBreaker=cue;
    else this.lastRipple=cue;
    // A fast entry sends spray clear. A landing leaves a slower, heavier wash.
    const rate=(.91+.24*speed+.14*waterRandom()-(landing ? .13 : 0))*Math.sqrt(pitch);
    const recording=this.playFoley(cue,t,clamp(rate,.76,1.30),weight*(.80+.34*hardHit),out);
    if (!recording) {
      const strike = this.burst(this.white, t, .13 + .14*weight, 1700 + 2300*speed, .78,
        (.58 + .52*hardHit)*weight, 'lowpass', out, .024 - .020*hardHit);
      strike.fl.frequency.exponentialRampToValueAtTime(530 + 180*speed, t + .095);
    }

    // Water brushes past the bow on a light contact. A hard entry also strikes the timbers.
    if (hardHit > 0) this.tone(t, .20+.24*weight, (143+25*speed)*pitch, (83-18*weight)*pitch,
      (recording ? .27 : .53)*weight*hardHit, out, 'triangle', .009);

    // A landing leaves a lower, longer wash around the hull as the displaced water spreads.
    const arrival = t + .043 + .068*speed + .024*Math.abs(side), duration = (.48 + .85*weight)/Math.sqrt(pitch);
    if (Boat.ship.hullOffset) {
      // The second float meets an oblique crest after the first has cut through.
      this.burst(this.pink, t+.033+.079*Math.abs(side), .12+.10*weight, 840+630*speed, .87,
        (recording ? .23 : .39)*weight, 'bandpass', out, .007, 375);
    }
    if (recording) {
      recording.onended = () => out.disconnect();
      return;
    }
    const wash = this.burst(this.white, arrival, duration, (1850 + 800*speed)*pitch, .73,
      .87*weight, 'bandpass', out, .065 + .055*weight, 560);
    wash.s.onended = () => out.disconnect();
  },
  thud(impact, slide = 0, pan = 0) {
    const t = this.ctx.currentTime, level = impact * this.deckLevel(), pitch = this.hullPitch();
    const hull = this.fxPan(.62*pan, .08), drag = smooth(.2, 3.2, slide);
    this.tone(t, .18+.19*impact, (99+24*impact)*pitch, 58*pitch, .43*level, hull, 'triangle', .005);
    this.tone(t+.013, .12+.09*impact, 257*pitch, 181*pitch, .12*level, hull);
    // A square strike dies into the hull; a grazing contact keeps scraping as it slides.
    const strokes = 1 + Math.round(3*drag);
    for (let i = 0; i < strokes; i++) {
      const at = t + .024 + i*(.07+.09*drag), bite = .83+.32*audioRandom();
      this.burst(this.pink, at, .13+.23*drag, (810+1000*drag)*bite, .86,
        (.26+.30*drag)*level*(1-.16*i), 'bandpass', hull, .012+.016*drag, 295*bite);
    }
  },
  gybeSnd() {
    const t = this.ctx.currentTime, level = this.deckLevel() * (.45+.55*Boat.area);
    const side = this.directionPan(Boat.lee*Math.cos(Boat.heading), -Boat.lee*Math.sin(Boat.heading));
    const boom = this.fxPan(-side*.48, .13), pitch = this.hullPitch();
    const load = smooth(1, 13, Boat.aws) * Boat.area;
    const travel = .10 + .10 * smooth(.14, 1.45, Boat.sheet) + .065*(1-load);
    const catchTime = t + travel;
    if (Boat.ship.squareRig) {
      // Opposing braces pay out and take up as a yard comes around. Their
      // running rasp and the check at the block replace the swinging boom.
      const turn = travel*(1.4+.30*load), check = t+turn;
      boom.pan.setValueAtTime(-side*.48, t);
      boom.pan.linearRampToValueAtTime(side*.48, check);
      const payOut = DeckFoley.cue(this, 'ease', t, 1.16+.14*load, .49*level, -side*.43);
      const takeUp = DeckFoley.cue(this, 'haul', check-.06, .90+.14*load, .45*level, side*.43);
      this.burst(this.pink, t, turn+.06, 550*pitch, 1.4, (payOut ? .19 : .52)*level, 'bandpass', boom, .05, 2130*pitch);
      this.burst(this.white, t+.38*turn, .62*turn, 1920*pitch, 1.6, (takeUp ? .09 : .22)*level, 'bandpass', boom, .03, 730*pitch);
      this.tone(check, .15+.12*load, 260*pitch, 199*pitch, .16*level, boom, 'triangle', .008)
        .addEventListener('ended', () => boom.disconnect(), {once: true});
      return;
    }
    boom.pan.setValueAtTime(-side*.48, t);
    boom.pan.linearRampToValueAtTime(side*.48, catchTime);
    const ease = DeckFoley.cue(this, 'ease', t, 1.20+.17*load, .32*level, -side*.32);
    this.burst(this.pink, t, travel+.04, 460, .64, (ease ? .16 : .36)*level, 'bandpass', boom, travel*.28, 1250+740*load);
    const knockDuration = .16+.06*load;
    const knock = this.tone(catchTime, knockDuration, 202*pitch, 101*pitch, (.14+.11*load)*level, boom, 'triangle', .004);
    this.burst(this.white, catchTime+.005, .08+.04*load, 1330+640*load, .9, .25*level, 'bandpass', boom, .005, 780);
    const echoDelay = .042+.036*(1-load);
    const echo = this.tone(catchTime+echoDelay, .12, 332*pitch, 253*pitch, .068*level, boom, 'triangle');
    const tail = knockDuration > echoDelay+.12 ? knock : echo;
    tail.addEventListener('ended', () => boom.disconnect(), {once: true});
  },
  updateCanvas(dt) {
    // A slack leech rustles when it breaks loose. Its visual flutter can then
    // cycle many times before the sail takes enough pressure to draw again.
    const rig = Boat.airRig;
    if (!rig) return;
    const now = this.ctx.currentTime;
    if (this.canvasRig !== rig) {
      this.canvasRig = rig;
      this.canvasVoices = rig.panels.map(p => ({
        loose: p.luff > .46, face: Math.abs(p.pressure) > 7 ? Math.sign(p.pressure) : 0,
        drawTime: 0
      }));
      this.lastCanvasSound = -Infinity;
      return;
    }
    let selected, best = 0, pan = 0, filling = false;
    for (let i = 0; i < rig.panels.length; i++) {
      const p = rig.panels[i], voice = this.canvasVoices[i];
      const air = p.appSpeed * p.windFactor;
      if (p.open < .035 || air < 1.4) {
        voice.loose = p.open < .035; voice.face = 0; voice.drawTime = 0;
        continue;
      }
      const pressure = Math.abs(p.pressure), face = Math.sign(p.pressure);
      const drawing = p.luff < .20 && pressure > Math.max(7, .13*air*air);
      voice.drawTime = drawing ? voice.drawTime + dt : 0;
      let strength = 0, fill = false;
      if (!voice.loose && p.luff > .46) {
        voice.loose = true;
        strength = (.38 + .32*p.luff) * smooth(1.4, 8, air);
      } else if (voice.drawTime >= .18) {
        fill = voice.loose || (voice.face !== 0 && face !== voice.face);
        voice.loose = false; voice.face = face;
        if (fill) strength = smooth(6, 42, pressure) * smooth(1.4, 7, air);
      }
      // Neighbouring sails often catch the same change of wind. Consume
      // every transition now, even if another panel owns the audible stroke.
      const separation = fill === this.lastCanvasFill ? .95 : .42;
      if (strength <= 0 || now - this.lastCanvasSound < separation) continue;
      const depth = p.billow * .20 * p.plan.chord;
      const point = M4.xform(Boat.model, [p.x + p.nx*depth, p.y, p.z + p.nz*depth]);
      const [distance, bearing] = this.location(...point);
      const reach = 11 + 2.1 * p.plan.chord;
      const weight = Math.min(1.55, Math.sqrt(p.plan.area * p.open) / 3.5);
      const level = strength * weight / (1 + (distance / reach)**1.45);
      if (level > Math.max(.013, best)) { best = level; selected = i; filling = fill; pan = bearing; }
    }
    if (selected === undefined) return;
    this.soundCanvas(rig.panels[selected], best, filling, pan);
    this.lastCanvasSound = now; this.lastCanvasFill = filling;
  },
  soundCanvas(panel, level, fill, pan) {
    const out = this.fxPan(pan, 0, this.canvasBus), t = this.ctx.currentTime;
    // A deep unsupported course moves more slowly than a short jib panel.
    // The junk's bamboo battens split the cloth into shorter vibrating spans.
    const span = panel.plan.chord * Math.sqrt(panel.open) * (Boat.ship.id === 'junk' ? .48 : 1);
    const pressure = smooth(3, 95, Math.abs(panel.pressure));
    const fold = .5+.5*Math.sin(panel.twist*3 + panel.phase*.47);
    const pitch = clamp(1.75 / Math.sqrt(Math.max(.65, span)), .52, 1.75) * (.90+.18*pressure);
    const recording = this.playFoley(fill ? 'sailFill' : 'sailFlutter', t,
      clamp(Math.sqrt(pitch)*(.94+.12*fold), .87, 1.40), level*.64*(.82+.18*pressure), out);
    if (recording) {
      recording.onended = () => out.disconnect();
      return;
    }
    const duration = (fill ? .21-.035*pressure : .18+.09*fold) / Math.sqrt(pitch);
    const body = this.burst(this.pink, t, duration, (fill ? 690 : 970)*pitch, .79,
      level*(fill ? .66 : .57), 'bandpass', out, fill ? .009 : .029, (fill ? 225 : 1870)*pitch);
    if (fill) {
      // The sheet checks the moving cloth in a single pressure stroke.
      this.burst(this.brown, t, .046/Math.sqrt(pitch), 610*pitch, .79,
        level*(.80+.22*pressure), 'lowpass', out, .002, 225*pitch);
      this.burst(this.white, t+.005, .054/Math.sqrt(pitch), 1870*pitch, 1.25,
        level*(.38+.24*pressure), 'bandpass', out, .002, 610*pitch);
      if (Boat.ship.id === 'junk') this.tone(t+.03, .043, 540*pitch, 405*pitch,
        .046*level*pressure, out, 'triangle', .009);
    } else {
      this.burst(this.white, t+duration*(.36+.15*fold), .069/Math.sqrt(pitch), 2540*pitch, .72,
        level*.23, 'bandpass', out, .013, 760*pitch);
    }
    body.s.onended = () => out.disconnect();
  },
  haul(level, easing) {
    const t = this.ctx.currentTime;
    const load = smooth(.5, 13, Boat.aws) * Math.abs(Boat.billow);
    // Keep the procedural draw stable whether the recording is available or not.
    const friction = audioRandom();
    const recording = DeckFoley.cue(this, easing ? 'ease' : 'haul', t,
      easing ? 1.12 + .16*(1-load) : 1.02 - .13*load,
      (.46 + .26*load)*level, -.12);
    if (recording) return;
    const line = this.fxPan(-.12);
    const lay = .5+.5*Math.sin(21*Boat.sheet+17*Boat.area);
    const hz = (790 + 350*load + 160*lay)*this.hullPitch();
    this.burst(this.pink, t, easing ? .14+.07*load : .12+.04*lay, hz, 1.1, .26*level,
      'bandpass', line, easing ? .012 : .035, hz*(easing ? 1.42 : .57), friction)
      .s.addEventListener('ended', () => line.disconnect(), {once: true});
    this.tone(t+.025+.026*lay, .064+.019*load, hz*.58, hz*(easing ? .69 : .44), (.022+.032*load)*level, line, 'triangle', .012);
  },
  creak(level) {
    const t = this.ctx.currentTime, pitch = this.hullPitch(), lashed = Boat.ship.hullOffset > 0;
    const strain = clamp(2*Math.abs(Boat.rv)+.35*Math.abs(Boat.billow), 0, 1);
    const joint = this.fxPan(.45*Math.sign(Boat.rv || Boat.roll)*this.directionPan(Boat.model[0],Boat.model[2]), .12);
    const recording = this.playFoley(strain > .56 ? 'creakLoad' : 'creakSoft', t,
      clamp(Math.sqrt(pitch)*(.91+.14*strain), .74, 1.30),
      level*(.66+.25*strain)*(lashed ? .76 : 1), joint);
    if (recording) {
      recording.onended = () => joint.disconnect();
      return;
    }
    const d = (.20+.29*strain)*(lashed ? .78 : 1);
    const f = (lashed ? 285 : 157+39*strain)*pitch;
    // Stick-slip friction changes the spacing of the little groans as the load releases.
    const slips = 2+Math.round(3*strain)+(lashed ? 1 : 0);
    for (let i = 0; i < slips; i++) {
      const at = t + d*(i/slips)**1.45, partial = level * Math.sin(Math.PI*(i+1)/(slips+1));
      this.tone(at, .062+i*.013, f + 8*i, f*.87, (lashed ? .036 : .083)*partial, joint, 'triangle', .012);
      this.burst(this.pink, at, lashed ? .054 : .095, f*(lashed ? 4 : 3.1), 2, (lashed ? .24 : .16)*partial, 'bandpass', joint, .012);
    }
  },
  ripple(x, y, z, spread, verticalSpeed = 2, school = null) {
    const [dist, pan] = this.location(x, y, z), t = this.ctx.currentTime;
    if (school) {
      // Feeding fry churn together. Only the patches closest to the listener carry.
      const near = 1 - smooth(3, 16, dist);
      if (near <= 0 || t < (school.nextSurfaceSound || 0)) return;
      const texture = vnJ(x*.72, z*.72, 613);
      school.nextSurfaceSound = t + .85 + .62*(1-near) + .48*texture;
      const water = this.fxPan(pan);
      this.burst(this.pink, t+dist/343, .13+.09*texture, 1080+610*texture, .58,
        .20*near*near, 'bandpass', water, .018+.015*texture, 440).s.onended = () => water.disconnect();
      return;
    }
    const reach = 44 + 22*spread;
    if (dist > reach*3 || (spread < 1 && t < this.nextRipple)) return;
    if (spread < 1) this.nextRipple = t+.12;
    const when = t+dist/343, level = Math.min(1.25, .3+spread*.23) / (1+(dist/reach)**2);
    const water = this.fxPan(pan, .10), f = 1620/(.8+spread*.28);
    const jet = smooth(.4, 5, verticalSpeed), drain = .045+.037*spread;
    this.burst(this.white, when, .13+.075*spread+.07*jet, f*(.86+.35*jet), .77, .29*level, 'bandpass', water, .005+.01*(1-jet), f*.46);
    this.tone(when+.013+.02*jet, .055+.025*spread, f*.47, f*.92, .092*level, water);
    if (jet > .25) this.burst(this.pink, when+drain, .055+.09*jet, f*.78, 1.3, .16*jet*level, 'bandpass', water, .009, f*.35);
  },
  gull(level, pan, kind, bird, random) {
    const t = this.ctx.currentTime, tern = kind === 'tern', goose = kind === 'goose';
    // At the hearth the birds remain out over the water.
    if (CampAudio.visit!==null) level*=.32;
    const throat = this.fxPan(pan, .16);
    bird.callRegister ??= .91+.18*random();
    const f = (goose ? 330 : tern ? 1590 : 825)*bird.callRegister;
    // Each bird keeps its register, but can answer with either of its other calls.
    const phrase = bird.callPhrase === undefined ? Math.floor(random()*3)
      : (bird.callPhrase + 1 + Math.floor(random()*2))%3;
    bird.callPhrase = phrase;
    const breath = .84 + .35*random(), inflection = .90 + .22*random();
    // A single carrying call, a clipped contact call and a repeated answer.
    const diving = bird.mode === 'hunt' && bird.dive > 0;
    const count = diving ? 1 : goose ? [1,2,2][phrase] : tern ? [2,1,3][phrase] : [1,3,2][phrase];
    let at = t;
    for (let i = 0; i < count; i++) {
      const last = i === count-1;
      const dur = (tern ? .13 : goose ? .26 : .36)*(last && !diving && phrase !== 1 ? 1.32 : .73)*breath;
      // A rasp starts with the rush of air. As the bill opens the
      // upper partials carry, then the call breaks up on the way down.
      const accent = f*(1+.044*i-.048*phrase)*inflection;
      const voice = this.ctx.createOscillator(), gain = this.g(0);
      const formant = this.flt('bandpass', accent*(goose ? 2.8 : 1.85), 1.45);
      voice.type = 'sawtooth';
      // Use the original breath offset as the local seed so that vocal
      // texture does not change the next caller or the gap between calls.
      const offset=random(), rasp=mulberry32(offset*0x100000000);
      const pulses = Math.ceil(dur*(goose ? 72 : tern ? 106 : 86));
      const fall = last && !diving ? .36 : .13;
      for (let j=0;j<=pulses;j++) {
        const u=j/pulses, time=at+dur*u;
        const lift = smooth(0,.19,u)*(goose ? .19 : .29);
        const pitch = .80+lift-fall*smooth(.34,1,u);
        const rough = (.014+.046*u)*Math.sin(2.41*j) + (rasp()-.5)*(tern ? .13 : .12);
        voice.frequency.linearRampToValueAtTime(accent*(pitch+rough), time);
        const pressure = smooth(0,.14,u)*(1-smooth(.49,1,u));
        gain.gain.linearRampToValueAtTime(.091*level*pressure*(.54+.66*rasp()),time);
      }
      formant.frequency.setTargetAtTime(accent*(goose ? 1.75 : 1.22), at+dur*.32, dur*.22);
      voice.connect(formant); formant.connect(gain); gain.connect(throat);
      voice.start(at); voice.stop(at+dur+.005);
      this.burst(this.pink, at, dur, accent*2.1, 1.85, .42*level, 'bandpass', throat, dur*.21, accent*1.4, offset);
      at += dur + ((phrase === 2 ? .17 : .068) + (goose ? .05 : 0))/breath;
    }
  },
  whaleRise(x, y, z, size) {
    // splash already voices the spray. Under it, the water rolls off the rising body.
    const [dist, pan] = this.location(x,y,z);
    const level = .82*size/(1+(dist/65)**2);
    this.playFoley('deepWash', this.ctx.currentTime+dist/343, .93/Math.sqrt(size), level, this.fxPan(pan,.18));
  },
  dolphinRise(x, y, z, speed) {
    const [dist, pan] = this.location(x,y,z), jet = smooth(.4,5,speed);
    const level = (.24+.24*jet)/(1+(dist/22)**2);
    this.playFoley('bowSpray', this.ctx.currentTime+dist/343, 1.12+.33*jet, level, this.fxPan(pan,.10));
  },
  dolphinBlow(x, y, z, size) {
    const [dist, pan] = this.location(x,y,z), t = this.ctx.currentTime+dist/343;
    const air = this.fxPan(pan,.08), level = size/(1+(dist/18)**2);
    // The same breath as the whale's, shorter and without its low rumble.
    this.burst(this.pink,t,.27*size,1850/size,.82,.46*level,'bandpass',air,.024,850);
    this.burst(this.white,t+.015,.19*size,3200/size,.70,.16*level,'bandpass',air,.032,1600);
  },
  blow(dist, pan = 0, breathFraction = 0, audibility = 1) {
    const t = this.ctx.currentTime + dist/343, level = audibility/(1+dist/85);
    const spout = this.fxPan(pan, .22);
    // The first breath after the dive is full; later surface breaths vent less air.
    const air = (1-.40*clamp(breathFraction, 0, 1))*(.86+.28*audioRandom());
    this.burst(this.brown, t, .72*air, 280, .8, .65*level*air, 'lowpass', spout, .035, 135);
    this.burst(this.pink, t+.018, 1.24*air, 910+380*air, .82, .93*level, 'bandpass', spout, .075*air, 430);
    this.burst(this.white, t+.17*air, .9*air, 2350, .70, .20*level*air, 'bandpass', spout, .14, 760);
    // The inhalation is shorter and drier, after the spray has cleared the blowhole.
    this.burst(this.pink, t+.58*air+.14*audioRandom(), .33*air, 690, .94, .56*level,
      'bandpass', spout, .058, 1250/air);
  },
  breach(dist, pan = 0, entrySpeed = 12, roll = 0) {
    const t = this.ctx.currentTime + dist/343, level = 1/(1+dist/128);
    const water = this.fxPan(pan, .41);
    this.tone(t, .8, 76, 34, .53*level, water, 'sine', .024);
    this.burst(this.brown, t, 1.8, 340, .7, .88*level, 'lowpass', water, .025, 90);
    const entry = smooth(3, 15, entrySpeed), flank = Math.abs(Math.sin(roll));
    this.burst(this.white, t+.034+.024*flank, .68+.34*entry, 1380+810*entry, .66, .52*level, 'bandpass', water, .033+.028*flank, 640);
    this.burst(this.pink, t+.17+.18*flank, 1.92+.65*flank, 1370, .62, .78*level, 'bandpass', water, .18+.12*flank, 395);
  },
  songStart(dist) { return this.ctx.currentTime + dist/1480; },
  song(dist, pan = 0, singer = this, audibility = 1, throughHull = false) {
    const t = this.songStart(dist), level = audibility/(1+dist/260);
    const throat = this.fxPan(pan*.82, .72);
    singer.songRegister ??= 112+audioRandom()*56;
    const base = singer.songRegister;
    const phrase = singer.songPhrase === undefined ? Math.floor(audioRandom()*3)
      : (singer.songPhrase + 1 + Math.floor(audioRandom()*2))%3;
    singer.songPhrase = phrase;
    const pace = .82+.33*audioRandom(), bend = .87+.28*audioRandom();
    const count = [2, 1, 3][phrase];
    const depthBelowSurface = smooth(1, 16, -(singer.y ?? -6));
    let at = t, stop = t;
    for (let i = 0; i < count; i++) {
      const d = (phrase === 1 ? 3.05 : phrase === 2 ? 1.26+.20*i : 2+.36*i)*(.91+.16*depthBelowSurface)*pace;
      const f = base*(phrase === 1 ? 1.13 : 1+.15*i), answering = phrase === 1 || i === count-1;
      const voice = this.ctx.createOscillator(), mod = this.ctx.createOscillator();
      const depth = this.g(f*(phrase === 2 ? .025 : .012)), gain = this.g(0);
      const formant = this.flt('lowpass', (throughHull?420:830-185*depthBelowSurface)*bend, .9);
      voice.type = 'triangle'; mod.frequency.value = (phrase === 2 ? 4.1 : 2.4)/pace;
      mod.connect(depth); depth.connect(voice.frequency);
      voice.frequency.setValueAtTime(f*(answering ? 1.12 : .78), at);
      voice.frequency.exponentialRampToValueAtTime(f*(answering ? .98 : 1.46)*bend, at+(answering ? .39 : .56)*d);
      voice.frequency.exponentialRampToValueAtTime(f*(answering ? .63 : 1.17), at+d);
      gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(.16*level, at+.31*d);
      gain.gain.linearRampToValueAtTime(.09*level, at+.72*d); gain.gain.linearRampToValueAtTime(0, at+d);
      voice.connect(formant); formant.connect(gain); gain.connect(throat);
      stop = at+d+.01;
      voice.start(at); mod.start(at); voice.stop(stop); mod.stop(stop);
      at += d + (phrase === 2 ? .24+.09*i : .58)*pace;
    }
    return stop;
  },
  thunder(delay, level, direction, wait = delay, kind, strokes) {
    if (!this.ready) return;
    // Story-only thunder has no discharge. Never consume the next weather event.
    kind ??= ['crack','double','roll','peel'][Math.floor(4*audioRandom())];
    strokes ??= lightningStrokes(kind, audioRandom);
    const t = this.ctx.currentTime + wait, near = 1-smooth(.45, 3.65, delay);
    const mass = .79 + .50*audioRandom(), air = .34 + .66*near;
    let origin = direction()*.84;
    const sky = this.fxPan(origin, .23 + .16*(1-near), this.exterior);
    const drift = (audioRandom() < .5 ? -1 : 1)*(.18+.27*audioRandom());
    const rolling = kind === 'roll';
    const place = () => {
      sky.pan.setValueAtTime(origin, t);
      if (!rolling) sky.pan.linearRampToValueAtTime(clamp(origin+drift,-.97,.97), t+1.1*mass);
    };
    place();
    // A short report commits at arrival. A cloud channel keeps radiating
    // through later swells, even after the visible flash has died away.
    const source = {until:t, aim(now) {
      const next = direction()*.84;
      if (next === origin) return;
      origin = next;
      if (now < t) place();
      else sky.pan.setTargetAtTime(origin, now, .045);
    }};
    this.thunderSources.push(source);

    const bed = this.thunderSpace.gain;
    bed.cancelScheduledValues(t);
    bed.setTargetAtTime(1-(.11+.33*near)*level, t, .027);
    bed.setTargetAtTime(1, t+strokes[strokes.length-1][0]+(kind==='roll' ? 1.15 : .45)*mass, .48);

    // The pressure front loses its sharp edge with distance. The middle band
    // remains audible through rain, even for a listener with little bass response.
    const reach = 1/(1 + .115*delay**1.7);
    const pressure = level * reach * (.88 + .68*audioRandom());
    const report = (at, weight, dur, hz) => {
      const attack = Math.min(dur*.25, .002+.041*(1-near));
      const force = pressure*weight;
      const edge = hz*air*(.78+.44*audioRandom());
      // A brief snap, the wider tearing sound, then the low pressure front.
      this.burst(this.white, at, dur, edge, .68, force, 'lowpass', sky, attack, edge*.21);
      this.burst(this.pink, at+.012, dur*1.48, edge*.43, .84,
        force*1.86, 'bandpass', sky, attack+.009, edge*.13);
      this.burst(this.brown, at+.005, dur*1.26, 148/mass, .8,
        force*1.5, 'bandpass', sky, attack+.005, 55/mass);
    };
    const rumble = (at, dur, weight, rise, hz) => {
      if (rolling) source.until = Math.max(source.until, at+dur+.009);
      const band = hz*(.53+.47*near)*(.86+.28*audioRandom()), onset = rise+.035*(1-near);
      const body = pressure * weight * (rolling ? 1.21 : 1);
      this.burst(this.brown, at, dur, band*.52, .72, 1.38*body, 'lowpass', sky, onset, 65);
      this.burst(this.pink, at, dur, band, .78, 2.05*body, 'bandpass', sky, onset, band*.40);
    };
    if (kind === 'crack') {
      // One explosive edge, a splinter returning off the water, and a short tail.
      report(t, 1.27, .27*mass, (4750+1300*audioRandom())/mass);
      report(t+.068+.096*audioRandom(), .38, .13*mass, 2100/mass);
      rumble(t+.018, 1.14*mass, 1.15, .043, 590/mass);
    } else if (kind === 'double') {
      // The first impact dies away before the second, deeper return stroke.
      for (const [i, [offset, strength]] of strokes.entries()) {
        report(t+offset, strength*1.24, (.16+.06*i)*mass, (3400-1050*i)/mass);
        rumble(t+offset+.012, (i ? 1.27 : .33)*mass, .94+.18*i, .034+.022*i, (830-290*i)/mass);
      }
    } else if (kind === 'roll') {
      // A long cloud channel reaches the ear in swells, building to a late crest.
      const swells = 3+Math.floor(3*audioRandom()), length = (2.86+.58*audioRandom())*mass;
      const crestAt = .38+.38*audioRandom();
      let at = t;
      rumble(t, 2.25*mass, .54, .24*mass, 750/mass);
      for (let i = 1; i <= swells; i++) {
        const along = i/swells, crest = 1-.66*Math.abs(crestAt-along);
        at += length/swells*(.70+.57*audioRandom());
        rumble(at, (1.58+1.04*along)*mass, (1.48+.22*audioRandom())*crest,
          (.20+.11*audioRandom())*mass, (685-248*along)/mass);
      }
    } else {
      // Each lit section unzips into a few short, uneven cracks. The last
      // section opens into the low boom that ends the tearing sound.
      for (const [i, [offset, strength]] of strokes.entries()) {
        let at = t+offset;
        const splinters = 2+Math.floor(3*audioRandom());
        for (let j = 0; j < splinters; j++) {
          report(at, strength*(j ? .72 : 1.14), (.068+.053*audioRandom())*mass,
            (2950+560*i+850*audioRandom())/mass);
          at += (.045+.051*audioRandom())*mass;
        }
      }
      const last = strokes[strokes.length-1][0];
      rumble(t+last+.20, 1.47*mass, 1.18, .105*mass, 435/mass);
    }
  },
  glassTap(lens = true, shock = .5) {
    if (!this.ready || this.ctx.state!=='running') return;
    const t=this.ctx.currentTime, out=this.fxPan(.34*Math.sin(Boat.roll)), strength=.035+.034*shock;
    const base=lens ? 1740 : 945, knock=t+.046+.064*(1-shock)+.024*audioRandom();
    // A solid lens ticks against the rack. A hollow float rings lower and longer.
    this.burst(this.brown,t,.065,530,.7,.25*strength,'lowpass',out,.002,210);
    this.tone(t,.14,base*2.27,base*2.25,.47*strength,out,'sine',.0018);
    this.tone(t,lens?.22:.36,base,base*.995,strength,out,'sine',.0025);
    this.tone(knock,lens?.10:.18,base*1.08,base*1.07,(.26+.36*shock)*strength,out,'sine',.002);
  },
  trialBell(gate, finish = false) {
    if (!this.ready || this.ctx.state !== 'running') return;
    const x=Boat.x+Globe.dx(gate.x-Weather.absX())+gate.dz*gate.half;
    const z=gate.z-Waves.originZ-gate.dx*gate.half;
    const [distance,pan]=this.location(x,Waves.height(x,z)+1.6,z);
    const t=this.ctx.currentTime + distance/343, level=.22/(1+(distance/34)**1.5);
    const bell=this.fxPan(pan);
    const swing=.84+.24*smooth(0,6,Math.abs(Boat.u))+.09*audioRandom();
    this.tone(t,.33,1295,1290,.37*swing*level,bell,'sine',.004);
    this.tone(t,.16,1987,1970,.17*level,bell,'sine',.003);
    this.tone(t,.81,579,574,level,bell,'sine',.006);
    const second=t+(finish?.28:.085)*swing, rebound=level*(finish?.78:.20);
    this.tone(second,.18,1303,1296,.45*rebound,bell,'sine',.003);
    this.tone(second,finish?.97:.81,579,574,rebound,bell,'sine',.005).onended=()=>bell.disconnect();
  },
  castOff() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime, hull = this.hullPitch();
    const run=(.22+.11*audioRandom())/Math.sqrt(hull);
    const lineOffset = audioRandom(), fiberOffset = audioRandom(), cleatOffset = audioRandom();
    if (DeckFoley.cue(this, 'release', t, clamp(Math.sqrt(hull), .85, 1.18), .64, -.23)) return;
    // The mooring line runs over the cleat, then the shackle taps the deck.
    const deck = this.fxPan(-.23);
    this.burst(this.pink,t,run,850*hull,1.2,.24,'bandpass',deck,.04,420*hull,lineOffset);
    this.burst(this.white,t+run*.46,run*.64,2100,.9,.081,'bandpass',deck,.024,1100,fiberOffset);
    this.burst(this.pink,t+run,.08,1650,1.5,.17,'bandpass',deck,.012,1650,cleatOffset);
    this.tone(t+run+.015,.09,2180,2140,.021,deck,'sine',.002);
    this.tone(t+run,.14,190*hull,116*hull,.09,deck,'triangle')
      .addEventListener('ended', () => deck.disconnect(), {once: true});
    // The first rope movement is immediate. A take decoded during that
    // movement can still add the texture of the cleat before we leave it.
    const started = performance.now();
    this.detailFoleyReady?.then(loaded => {
      if (!loaded || this.ctx !== ctx || !this.ambientLevel || ctx.state !== 'running' ||
          document.hidden || runtimeHalted || !underway || performance.now()-started > 180 ||
          ctx.currentTime-t > .16) return;
      DeckFoley.cue(this, 'release', Math.max(ctx.currentTime, t+.075), 1.14, .29, -.23);
    });
  },
  handTempo() {
    const now=this.ctx.currentTime, pause=now-(this.lastHandAt ?? -10);
    this.lastHandAt=now;
    return (.88+.24*audioRandom())*(.80+.20*smooth(.09,.9,pause));
  },
  unfoldPaper(chart, binding = 'manual') {
    if (!this.ready) return;
    const t=this.ctx.currentTime, pace=this.handTempo(), paper=this.fxPan(chart ? -.25 : .12);
    if (chart) {
      paper.pan.setValueAtTime(-.25,t); paper.pan.linearRampToValueAtTime(.29,t+.34*pace);
      this.burst(this.pink,t,.23*pace,810,.8,.28,'bandpass',paper,.041,2700);
      this.burst(this.white,t+.13*pace,.10,2870,1.1,.14,'bandpass',paper,.005,1210);
      this.burst(this.pink,t+.27*pace,.20,1400,.64,.19,'bandpass',paper,.028,420);
    } else if (binding==='letter') {
      this.burst(this.white,t,.14*pace,3100,1.2,.17,'bandpass',paper,.014,1380);
      this.burst(this.white,t+.11*pace,.065,4250,1.3,.10,'bandpass',paper,.005,2200);
    } else if (binding==='folio') {
      // Thumb through several stiff index leaves before the book falls open.
      for (const offset of [0,.050,.119]) this.burst(this.pink,t+offset*pace,.076,2150,1.2,.22,'bandpass',paper,.004,640);
      this.burst(this.brown,t+.21*pace,.10,580,.68,.34,'lowpass',paper,.004,220);
    } else {
      this.burst(this.brown,t,.10,460,.68,.30,'lowpass',paper,.008,180);
      this.burst(this.white,t+.074*pace,.16*pace,1370,.80,.13,'bandpass',paper,.029,2580);
    }
  },
  markChart(erase) {
    if (!this.ready) return;
    const t=this.ctx.currentTime, pencil=this.fxPan(.18), pace=this.handTempo();
    if (erase) {
      for (const offset of [0,.084,.162]) this.burst(this.pink,t+offset*pace,.073*pace,630,1.7,.24,'bandpass',pencil,.017,1030);
    } else {
      this.burst(this.white,t,.057*pace,3380,2,.12,'bandpass',pencil,.006,2240);
      this.burst(this.white,t+.073*pace,.13*pace,2390,1.6,.095,'bandpass',pencil,.016,3520);
    }
  },
  /* ----------------- instruments ----------------- */
  ksBuf(midi, dur, damp, bright) {
    const key = midi + '|' + dur + '|' + damp + '|' + bright; if (this.ks.has(key)) return this.ks.get(key);
    const C = this.ctx, sr = C.sampleRate, n = Math.floor(sr * dur);
    const period = sr / mtof(midi), length = Math.floor(period + 0.5);
    const fraction = period + 0.5 - length;
    const buf = C.createBuffer(1, n, sr), d = buf.getChannelData(0), ring = new Float32Array(length);
    let excitation = 0, sum = 0;
    for (let i = 0; i < length; i++) {
      excitation += bright * (audioRandom() * 2 - 1 - excitation);
      ring[i] = excitation; sum += excitation;
    }
    for (let i = 0; i < length; i++) ring[i] -= sum / length;
    let idx = 0, peak = 0, previousAverage = (ring[length - 1] + ring[0]) * 0.5;
    for (let i = 0; i < n; i++) {
      const next = idx + 1 === length ? 0 : idx + 1;
      const sample = ring[idx], average = (sample + ring[next]) * 0.5;
      // The two-tap reflection returns half a sample early. Interpolate the
      // remaining delay so the string keeps its pitch at every sample rate.
      ring[idx] = damp * (average + fraction * (previousAverage - average));
      d[i] = sample; peak = Math.max(peak, Math.abs(sample));
      previousAverage = average; idx = next;
    }
    const attack = Math.floor(sr * .002); for (let i = 0; i < attack; i++) d[i] *= i / attack;
    const fade = Math.floor(sr * 0.2); for (let i = 0; i < fade; i++) d[n - 1 - i] *= i / fade;
    for (let i = 0; i < n; i++) d[i] /= (peak || 1);
    this.ks.set(key, buf); return buf;
  },
  out(gain, pan, rev) {
    const gg = this.g(gain); const p = this.ctx.createStereoPanner(); p.pan.value = pan;
    gg.connect(p); p.connect(this.mus); const rs = this.g(rev); p.connect(rs); rs.connect(this.revIn); return gg;
  },
  harp(m, t, v, pan = 0) {
    const s = this.ctx.createBufferSource(); s.buffer = this.ksBuf(m, 4.5, 0.9985, 0.65);
    const lp = this.flt('lowpass', 2600 + v * 2400, 0.4); s.connect(lp); lp.connect(this.out(0.22 * v, pan, 0.6)); s.start(t);
  },
  tanpura(m, t, v) {
    const s = this.ctx.createBufferSource(); s.buffer = this.ksBuf(m, 6, 0.9996, 0.92);
    const bp = this.flt('peaking', 1800, 1.5); bp.gain.value = 9; s.connect(bp); bp.connect(this.out(0.09 * v, -0.35, 0.5)); s.start(t);
  },
  piano(m, t, v, dur, pan = 0) {
    const C = this.ctx, f = mtof(m), o = this.out(0.16 * v, pan, 0.75);
    const part = [[1, 1, 3.6], [2.002, 0.42, 2.4], [3.006, 0.2, 1.5], [4.012, 0.1, 1.0], [5.02, 0.05, 0.7]];
    const lp = this.flt('lowpass', 1500 + 3000 * v, 0.3); lp.connect(o);
    part.forEach(([r, a, dc]) => { const os = C.createOscillator(); os.frequency.value = f * r; const gg = this.g(0);
      const D = dc * (1.4 - Math.min(f / 1200, 0.8)) * (0.6 + 0.4 * Math.min(dur, 3));
      gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(a, t + 0.006); gg.gain.exponentialRampToValueAtTime(0.0008, t + D);
      os.connect(gg); gg.connect(lp); os.start(t); os.stop(t + D + 0.05); });
  },
  bell(m, t, v, pan = 0) {
    const C = this.ctx, f = mtof(m), o = this.out(0.11 * v, pan, 0.85);
    const car = C.createOscillator(); car.frequency.value = f; const mod = C.createOscillator(); mod.frequency.value = f * 3.5;
    const mg = this.g(0); mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 2.5);
    mod.connect(mg); mg.connect(car.frequency);
    const gg = this.g(0); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(1, t + 0.004); gg.gain.exponentialRampToValueAtTime(0.0008, t + 4.5);
    car.connect(gg); gg.connect(o); car.start(t); mod.start(t); car.stop(t + 4.6); mod.stop(t + 4.6);
  },
  cello(m, t, v, dur) {
    const C = this.ctx, f = mtof(m), o = this.out(0.1 * v, 0.1, 0.6);
    const lp = this.flt('lowpass', 900, 1); lp.connect(o);
    const gg = this.g(0); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(1, t + 0.4); gg.gain.setValueAtTime(1, t + dur * 0.8); gg.gain.linearRampToValueAtTime(0, t + dur + 0.8);
    gg.connect(lp);
    const vib = C.createOscillator(), depth = this.g(f * 0.004);
    vib.frequency.value = 5.2; vib.connect(depth); vib.start(t); vib.stop(t + dur + 1);
    [-5, 5].forEach(dt => { const os = C.createOscillator(); os.type = 'sawtooth'; os.frequency.value = f; os.detune.value = dt;
      depth.connect(os.frequency); os.connect(gg); os.start(t); os.stop(t + dur + 1); });
  },
  pad(notes, t, dur, bright, vol, trem) {
    const C = this.ctx; const o = this.out(vol, 0, 0.9);
    const env = this.g(0); env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(1, t + dur * 0.35); env.gain.setValueAtTime(1, t + dur * 0.75); env.gain.linearRampToValueAtTime(0, t + dur + 3);
    const lp = this.flt('lowpass', bright * 0.5, 0.4); lp.frequency.setValueAtTime(bright * 0.45, t); lp.frequency.linearRampToValueAtTime(bright, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(bright * 0.4, t + dur + 3);
    let last = lp;
    if (trem) { const tg = this.g(0.6); const lfo = C.createOscillator(); lfo.frequency.value = 7.5; const lg = this.g(0.4); lfo.connect(lg); lg.connect(tg.gain); lfo.start(t); lfo.stop(t + dur + 3); lp.connect(tg); last = tg; }
    last.connect(env); env.connect(o);
    const strings = this.g(0.05 / Math.sqrt(notes.length)); strings.connect(lp);
    notes.forEach((m, i) => [-7, 7].forEach(dt => { const os = C.createOscillator(); os.type = i === 0 ? 'triangle' : 'sawtooth'; os.frequency.value = mtof(m); os.detune.value = dt + (audioRandom() - 0.5) * 4;
      os.connect(strings); os.start(t); os.stop(t + dur + 3.1); }));
  },
  drum(t, v, low) {
    const C = this.ctx; const o = C.createOscillator(); const gg = this.g(0);
    o.frequency.setValueAtTime(low ? 95 : 140, t); o.frequency.exponentialRampToValueAtTime(low ? 42 : 70, t + 0.5);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.5 * v, t + 0.005); gg.gain.exponentialRampToValueAtTime(0.001, t + (low ? 1.1 : 0.5));
    o.connect(gg); gg.connect(this.out(1, (audioRandom() - .5) * .4, 0.35)); o.start(t); o.stop(t + 1.2);
    this.burst(this.pink, t, 0.18, low ? 300 : 600, 0.8, 0.18 * v, 'lowpass', this.mus);
  },
  /* ----------------- composer ----------------- */
  music() {
    const now = this.ctx.currentTime;
    if (!this.musicOn || this.musicLevel === 0 || now + 0.6 < this.phraseT) return;
    const mood = MOODS[Weather.mood] ? Weather.mood : 'sunset';
    if (mood !== this.mood) { this.mood = mood; this.ci = 0; this.motif = null; }
    // Keep a queued phrase when briefly muted. After a stalled frame or a
    // longer silence, start from the audio clock without replaying missed bars.
    const M = MOODS[this.mood], bd = 60 / M.bpm, t0 = Math.max(this.phraseT, now + .04), root = 62;
    this.phraseT = t0 + 8 * bd;
    const chord = CH[M.prog[this.ci % M.prog.length]]; this.ci++;
    // pad + bass
    if (M.pad > 0) this.pad(chord.map(x => root - 12 + x), t0, 8 * bd, M.padB, 0.5 * M.pad, M.trem);
    if (audioRandom() < 0.8) { const b = root - 24 + chord[0]; if (M.lead === 'cello') this.cello(b, t0, 0.8, 7 * bd); else this.piano(b, t0, 0.45, 8, -0.2); }
    // tanpura cycle: Pa  Sa' Sa' Sa
    if (M.tanpura > 0) { const pat = [7, 12, 12, 0]; for (let k = 0; k < 8 * bd / 1.35; k++) this.tanpura(root - 24 + pat[k % 4] + 12, t0 + k * 1.35, M.tanpura * (0.8 + audioRandom() * 0.3)); }
    // drums (storm)
    if (M.drums) { const pat = [[0, 1, 1], [1.5, .5, 0], [2, .8, 1], [3.5, .4, 0], [4, 1, 1], [5, .5, 0], [6, .9, 1], [6.75, .5, 0], [7.25, .6, 0]];
      pat.forEach(([b, v, l]) => { if (audioRandom() < 0.85) this.drum(t0 + b * bd, v, l); }); }
    // melody
    if (audioRandom() < 0.35 + M.density * 0.6) {
      const sc = M.scale, n = sc.length;
      const pcs = chord.map(x => ((x % 12) + 12) % 12);
      let motif;
      if (this.motif && audioRandom() < 0.55) { motif = this.motif.map(([b, d, s]) => [b, d, s + (audioRandom() < 0.3 ? (audioRandom() < .5 ? -1 : 1) : 0)]); }
      else {
        const rs = RHY[M.rhythm]; const r = rs[Math.floor(audioRandom() * rs.length)];
        let deg = this.lastDeg; motif = [];
        r.forEach(([b, d], i) => {
          if (i > 0) { const steps = [-2, -1, -1, 1, 1, 2, 0, 3, -3]; deg += steps[Math.floor(audioRandom() * steps.length)]; }
          deg = clamp(deg, 2, n * 2 + 2); motif.push([b, d, deg]);
        });
        this.motif = motif;
      }
      motif.forEach(([b, d, deg]) => {
        if (audioRandom() > 0.55 + M.density * 0.5) return;
        let m = root + M.oct - 12 + 12 * Math.floor(deg / n) + sc[((deg % n) + n) % n];
        if (b % 2 === 0 && !pcs.includes(((m - root) % 12 + 12) % 12)) { // snap strong beats to chord tones
          for (let k = 1; k < 3; k++) { if (pcs.includes(((m + k - root) % 12 + 12) % 12)) { m += k; break; } if (pcs.includes(((m - k - root) % 12 + 12) % 12)) { m -= k; break; } }
        }
        const t = t0 + b * bd + (audioRandom() - 0.5) * 0.02, v = 0.55 + audioRandom() * 0.35 - (b % 1 ? 0.12 : 0);
        const pan = (audioRandom() - 0.5) * 0.5;
        if (M.lead === 'piano') this.piano(m, t, v, d * bd, pan);
        else if (M.lead === 'harp') this.harp(m, t, v, pan);
        else if (M.lead === 'bell') { this.bell(m, t, v, pan); if (audioRandom() < 0.3) this.bell(m + 12, t + bd * 0.5, v * 0.5, -pan); }
        else if (M.lead === 'cello') this.cello(m, t, v, d * bd);
        this.lastDeg = deg;
      });
    }
    // arpeggio shimmer
    if (M.arp > 0 && audioRandom() < M.arp) {
      const notes = chord.map(x => root + x).sort((a, b) => a - b); const up = audioRandom() < 0.6;
      for (let i = 0; i < 8; i++) { const m = notes[(up ? i : 7 - i) % notes.length] + (i >= notes.length ? 12 : 0);
        this.harp(m + 12, t0 + 4 * bd + i * bd * 0.5, 0.35 + 0.15 * Math.sin(i), (i / 8 - 0.5) * 0.8); }
    }
  }
};

export { Snd };
