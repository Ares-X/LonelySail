import { Boat } from '../vessels/boat-state.js';
import { DEPARTURE, Globe } from './geography.js';
import { setU } from '../render/gpu.js';
import { TAU, clamp, lerp, mulberry32, smooth } from '../core/math.js';
import { BAKED_RIPPLES, ND, NW, RIPPLE_TILE, SURGE_WAVE, SWELL_BANDS, WIND_SET_END } from '../shaders/sky.js';
import {
  PASSAGE_FRONTS, PASSAGE_WAVE_SPEED, STORM_WAVE_SPACING, STORM_WAVE_SPEED, STORM_WAVE_TRAINS,
  STORM_WAVE_WIDTH
} from '../shaders/ocean.js';
import { ihash } from '../core/noise.js';
import { SeaRisk, Weather, elderWeather } from './weather.js';
import { crestNotice, readStormCrest } from './crest-lookout.js';
import { Islands, SleeperPassage } from './coastlines.js';
import { ShorePropagation } from './shore-propagation.js';
import { shoalKeep } from './shoaling.js';
import { S } from '../voyage/state.js';
import { Tide } from './tide.js';

function rollSlot(id) {
  return ((id%PASSAGE_FRONTS)+PASSAGE_FRONTS)%PASSAGE_FRONTS;
}

// Keep both sets in phase with the world. Let the cross sea take
// over in the lull instead of swivelling a crest under the hull.
// The front's own clock also lets a boat join a storm halfway through.
const practiceCrest=3.35;
function swellAmplitude(height,severity,level,train,time,practice) {
  const phase=time/SeaRisk.window%1;
  const rest=smooth(.28,.37,phase)*(1-smooth(.42,.51,phase));
  const across=smooth(.36,.48,phase);
  const spent=smooth(.71,.94,phase);
  // Practice repeats indefinitely. Blend into its next set at the seam.
  const restart=practice ? smooth(.94,1,phase) : 0;
  const early=train===0 ? 1 : smooth(2,4,level)*.68;
  const late=train===0 ? .16 : .88;
  const gain=lerp(early,late,across)*(1-.88*rest)*(1-.9*spent);
  return height*smooth(.24,.78,severity)*lerp(gain,early,restart);
}

// A new wind sea builds over two periods. Both the visible surface and
// the lookout sample this envelope, including when entering a moving front.
function swellGrowth(age) {
  const period=STORM_WAVE_SPACING/STORM_WAVE_SPEED;
  return smooth(0,2*period,age)**2;
}

function rollAmplitude(amplitude,age) {
  return amplitude*smooth(0,3.7,age)*(1-smooth(69,80,age))/Math.sqrt(1+age*PASSAGE_WAVE_SPEED/180);
}

/* ---------------- Waves (shared CPU/GPU model) ---------------- */
const Waves = {
  n: NW + ND, dir: [], bearing: [], k: [], L: [], om: [], phi0: [],
  transmission:1, offshore:new Float32Array(NW + ND),
  A: new Float32Array(NW + ND), Q: new Float32Array(NW + ND), shape: new Float32Array(NW + ND),
  nearBand: [], nearBound: [], crossingBand: [], crestBand: [],
  uW: new Float32Array((NW + ND) * 4), uW2: new Float32Array((NW + ND) * 4),
  ph: new Float64Array(NW + ND), setBound:0,
  originX: 0, originZ: 0, windAng: 0, Hs: 0, windSeaHeight: 0, steepness: 0, settled: false,
  weights: new Float64Array(NW),
  surge: null,
  // The longest swell's direction, wavenumber in cycles per metre and cycles elapsed at the origin.
  swash: new Float32Array(4),
  stormSwell:new Float32Array(STORM_WAVE_TRAINS*4),
  stormSwellCycles:new Float64Array(STORM_WAVE_TRAINS),
  stormSwellKey:'',
  passageWater:new Float32Array(3), passageHull:new Float32Array(3),
  passageFront:new Float32Array(PASSAGE_FRONTS*4),
  passageAxis:new Float32Array(PASSAGE_FRONTS*2),
  passageCrestIds:new Float64Array(PASSAGE_FRONTS),
  passageHistory:Array.from({length:PASSAGE_FRONTS},()=>({id:NaN,x:0,z:0,vx:0,vz:0})),
  init(seed) {
    const r = mulberry32(seed);
    // Neighbouring wavelengths and bearings build and release sets as each
    // component travels at its own deep-water speed. Nothing is tied to the camera.
    const swellLength = [156, 127, 187], swellBearing = [.28, -.024, .58];
    const windLength = [82, 65, 52, 38, 27, 20, 14.5, 10.5, 7.6, 5.6, 4.0, 2.8, 1.9];
    this.windAng = 0.0; this.settled = false;
    for (let i = 0; i < this.n; i++) {
      let L, a;
      if (i < SWELL_BANDS) {
        L = swellLength[i]; a = this.windAng + swellBearing[i];
        if (i === 2) { L *= .965 + .07*r(); a += (r() - .5)*.12; }
      }
      else if (i === SURGE_WAVE) { L = 850; a = 0; }
      else if (i < NW) {
        const band = i - SWELL_BANDS;
        L = windLength[band] * (.975 + .05*r());
        // Nearby components share a fetch; the shorter cross sea breaks up their ridges.
        const bearing = band % 4 === 2 ? (band < 6 ? -.53 : .94) : (band % 2 ? .25 : -.13);
        a = this.windAng + bearing + (r() - .5) * (band < 6 ? .34 : .91);
      } else {
        const j = i - NW;
        // Several bearings must survive inside each resolved wavelength band.
        // The last four are capillaries; finer structure belongs to the film.
        const variation = r(), turn = r();
        const k = j < 3 ? 2.14 + .80*j : 4.62 + 1.79*(j-3);
        L = j < 12 ? TAU / k : .186 * Math.pow(.62, j-12);
        L *= .965 + .07*variation;
        a = this.windAng + (2.399963*j + 2.3 + .19*(turn-.5)) % Math.PI - Math.PI/2;
      }
      let k = TAU / L;
      if (i >= NW && i - NW < BAKED_RIPPLES) {
        // The nearest wave vector that repeats over the ripple tile: at most a few degrees and per cent off.
        const step = TAU / RIPPLE_TILE, kx = Math.round(Math.sin(a) * k / step) * step, kz = Math.round(Math.cos(a) * k / step) * step;
        k = Math.hypot(kx, kz); L = TAU / k; a = Math.atan2(kx, kz);
      }
      // The inner mesh rings have a 0.4 m pitch, also used by buoyancy.
      this.nearBand[i] = smooth(1, 2, L); this.nearBound[i] = smooth(2, 4, L);
      this.crossingBand[i] = Math.exp(-.5 * (Math.log(L / 13) / .79) ** 2);
      this.crestBand[i] = smooth(1.8, 4.5, L) * (1 - smooth(22, 64, L));
      this.L[i] = L; this.k[i] = k; this.om[i] = Math.sqrt(9.81 * k) * (i < NW ? 1 : 1.0);
      this.bearing[i] = a - this.windAng;
      this.dir[i] = [Math.sin(a), Math.cos(a)]; this.phi0[i] = i === SURGE_WAVE ? 0 : r() * TAU;
    }
  },
  // Swell and wind sea are laid out around the wind the voyage begins in, so a
  // sailor heading into the wind also meets the sea. The baked ripples keep
  // their tile and the surge takes its bearing from the shore when it starts.
  aim(windAng) {
    this.windAng = windAng; this.settled = false;
    for (let i = 0; i < SURGE_WAVE; i++)
      this.dir[i] = [Math.sin(windAng + this.bearing[i]), Math.cos(windAng + this.bearing[i])];
  },
  get breakingWind() { return Math.sqrt(Math.max(this.windSeaHeight - .015, 0) / .021); },
  get foamAmount() { return smooth(1.5, 7, this.breakingWind); },
  get whitecapAmount() { return smooth(4, 13, this.breakingWind); },
  // Wind waves grow in the direction of the changing wind. Keep existing
  // crests travelling on their original bearings as the new waves build.
  setSea(wind, swell, chop, ripple, dt, transmission=1) {
    const immediate = !this.settled || dt === undefined;
    // Keep the offshore spectrum evolving independently while an island screens
    // the berth. Ease into and out of the lee without restarting wave phases.
    this.transmission=immediate ? transmission : lerp(this.transmission,transmission,-Math.expm1(-dt/2));
    const sheltered=Weather.sheltered();
    const peakLength = clamp(.78 * wind * wind, 3, 85);
    const targetHeight = Math.min(.021 * wind * wind, 5.2) + .015;
    const gale = smooth(6.8, 13, wind), breeze = smooth(1.5, 4.1, wind);
    const wx = Math.sin(this.windAng), wz = Math.cos(this.windAng);
    let weightPower = 0;
    for (let i = SWELL_BANDS; i < SURGE_WAVE; i++) {
      const ratio = this.L[i] / peakLength;
      const shape = ratio > 1 ? Math.exp(-(Math.log(ratio) ** 2) / (2 * .42 ** 2)) : ratio ** .85;
      const alongWind = this.dir[i][0] * wx + this.dir[i][1] * wz;
      // A shorter crossing wind sea cuts across the longer swell. Its existing
      // directional bands take energy only once a strong wind has developed.
      const weight = shape * (.52 + .48 * Math.max(0, alongWind))
        + .49 * gale * this.crossingBand[i] * (1 - .6 * alongWind * alongWind);
      this.weights[i] = weight; weightPower += weight * weight;
    }
    const scale = targetHeight / Math.sqrt(8 * weightPower);
    this.steepness = immediate ? chop : lerp(this.steepness, chop, -Math.expm1(-dt / 5));
    let windPower = 0, swellPower = 0, compression = 0;
    let setPower = 0, setK = 0, sumFourth = 0, boundCubic = 0;
    for (let i = 0; i < this.n; i++) {
      if (i === SURGE_WAVE) continue;
      let target, growTime, decayTime;
      if (i < SWELL_BANDS) {
        target = swell * (i === 0 ? .422 : i === 1 ? .251 : .16);
        growTime = .24*this.L[i]; decayTime = .50*this.L[i];
      } else if (i < NW) {
        target = Math.min(scale * this.weights[i], (.11 + .073 * gale * this.crestBand[i]) / this.k[i]);
        const period = TAU / this.om[i];
        growTime = 2 + 1.6 * period; decayTime = 6 + 3.2 * period;
      } else {
        // The longest ripples rise with the first air; the shorter ones wait for a steady breeze, about 4 m/s.
        const short = (i - NW) / ND;
        target = .075 / this.k[i] * ripple * breeze ** (5 * short) * (.6 + .4 * short);
        growTime = 1.4; decayTime = 3.2;
      }
      const response = target > this.offshore[i] ? growTime : sheltered ? Math.min(decayTime,1.8) : decayTime;
      const open = immediate ? target : lerp(this.offshore[i], target, -Math.expm1(-dt / response));
      this.offshore[i] = open;
      const a = open * this.transmission;
      this.A[i] = a;
      if (i < NW) {
        const ka = this.k[i] * a;
        // The bound harmonic leans each crest forward. Small sheltered ripples
        // stay round; a moderate wind already defines a steeper face and longer back.
        this.shape[i] = i < SWELL_BANDS ? .17 * smooth(.001, .050, ka)
          : .28 * smooth(.42, .83, this.steepness) * smooth(.010, .083, ka);
        if (i >= SWELL_BANDS && i < WIND_SET_END) {
          const a2 = a*a;
          setPower += a2; setK += a2*this.k[i]; sumFourth += a2*a2; boundCubic += a2*a*this.shape[i];
        }
        const power = a * a * (1 + 1.1348 * this.shape[i] ** 2);
        if (i < SWELL_BANDS) swellPower += power; else windPower += power;
        this.Q[i] = i < SWELL_BANDS ? .35 : this.steepness;
        compression += this.Q[i] * this.k[i] * a;
      }
    }
    if (compression > .92) for (let i = 0; i < NW; i++) this.Q[i] *= .92 / compression;
    // The second-order Stokes wave of the set's mean wavenumber, k/2 on cos 2θ, carried by
    // the leaning harmonic whose peak is 1.59. Its slope grows with the set's own steepness,
    // so a gale sea keeps faces a boat can climb rather than walls.
    this.setBound = setPower > 0 ? setK / setPower / (2 * 1.59) : 0;
    // Significant height is 4 × RMS displacement of the geometric spectrum.
    // Variance of the bound sum frequencies, including their overlap with each self harmonic.
    windPower += 1.1348 * this.setBound*(2*boundCubic + this.setBound*(2*setPower*setPower-sumFourth));
    this.windSeaHeight = Math.sqrt(8 * windPower);
    this.Hs = Math.sqrt(8 * (windPower + swellPower + this.A[SURGE_WAVE] ** 2));
    this.settled = true;
  },
  startSurge() {
    if (this.surge) return;
    const shore = Islands.nearestShore(Boat.x, Boat.z), x = Boat.x + this.originX, z = Boat.z + this.originZ;
    const angle = shore.I ? Math.atan2(shore.I.x - x, shore.I.z - z) : this.windAng;
    const dx = Math.sin(angle), dz = Math.cos(angle);
    this.dir[SURGE_WAVE] = [dx, dz];
    this.surge = {start: S.simT, anchor: dx*x + dz*z, peak: 1.3 + 2.7*Math.exp(-Math.max(shore.d, 0)/600)};
  },
  updatePassage(t) {
    const source=SleeperPassage, water=this.passageWater;
    // The six detached packets can also carry a group of crossing seas.
    // The sleeper always has priority and never shares an active packet.
    if(this.rogue && this.rogue.update(t))return;
    water[2]=source.strength>.001 ? source.strength : 0;
    // Keep tracking emitted fronts as the fog builds. The same positions
    // drive the forecast and, once visible, the surface displacement.
    if(!water[2] && (!this.stormEncounter || SeaRisk.current?.level!==4))return;
    water[0]=Globe.dx(source.x-this.originX); water[1]=source.z-this.originZ;
    const speed=Math.hypot(source.vx,source.vz);
    this.passageHull[0]=source.vx/Math.max(.001,speed);
    this.passageHull[1]=source.vz/Math.max(.001,speed);
    this.passageHull[2]=5.2*water[2]*smooth(.25,4.5,speed);
    // Keep the launch position of each roll. A change in course must not
    // swivel fronts that have already been travelling for half a minute.
    const period=14;
    const launchAt=id=>period*id+1.15*(1+Math.sin(id*2.38+.8));
    let latest=Math.floor(t/period);
    if(launchAt(latest)>t)latest--;
    for(let i=0;i<PASSAGE_FRONTS;i++){
      const id=latest-i, launch=launchAt(id), age=t-launch;
      const origin=this.passageHistory[rollSlot(id)];
      if(origin.id!==id){
        source.track(launch,origin);origin.id=id;
        const speed=Math.hypot(origin.vx,origin.vz), side=id%2===0?1:-1;
        const dx=origin.vx/Math.max(.001,speed), dz=origin.vz/Math.max(.001,speed);
        origin.x+=dx*44+side*dz*54; origin.z+=dz*44-side*dx*54;
        origin.axisX=.28*dx+side*.96*dz; origin.axisZ=.28*dz-side*.96*dx;
        origin.amplitude=(4.2+Math.min(speed,8)*.47)*smooth(.2,2.8,speed);
      }
      const k=i*4, radius=age*PASSAGE_WAVE_SPEED;
      this.passageCrestIds[i]=id;
      this.passageFront[k]=Globe.dx(origin.x-this.originX);
      this.passageFront[k+1]=origin.z-this.originZ;
      this.passageFront[k+2]=radius;
      this.passageFront[k+3]=rollAmplitude(origin.amplitude*water[2],age);
      this.passageAxis[2*i]=origin.axisX; this.passageAxis[2*i+1]=origin.axisZ;
    }
  },
  passageProfile(a) {
    const b=(a+1.35)*.64, lip=Math.max(0,1-a*a), lee=Math.max(0,1-b*b);
    return lip*lip*lip-.59*lee*lee*lee;
  },
  updateStormSwell(t) {
    const area=SeaRisk.current;
    const practice=Weather.stormPractice();
    const severity=Weather.sheltered() ? 0 : Math.max(practice,SeaRisk.severity*(1-Weather.preview.amount));
    const swell=this.stormSwell;
    if (!area || severity<=.24) {
      this.swellStart=null;
      swell[3]=swell[7]=0;
      return;
    }
    const slot=Math.floor(S.wt/SeaRisk.window), seed=area.seed ?? 97;
    const waveHeight=practice>0 ? practiceCrest : area.crest;
    const anchorX=area.x ?? DEPARTURE.x, anchorZ=area.z ?? DEPARTURE.z;
    const x=Globe.dx(this.originX-anchorX), z=this.originZ-anchorZ;
    const passage=area.id==='squall-passage';
    const travel=practice>0 ? 2.72 : passage ? Math.atan2(-area.cos,-area.sin) :
      .45+.90*(ihash(seed,slot,2107)-.5);
    const key=practice>0 ? 'practice' : seed+':'+slot;
    if (this.swellStart==null || this.stormSwellKey!==key || t<this.swellStart) this.swellStart=t;
    this.swellAge=practice>0 ? Infinity : t-this.swellStart;
    this.stormSwellKey=key;
    for (let i=0;i<STORM_WAVE_TRAINS;i++) {
      const k=i*4, angle=travel+i*1.32, dx=Math.sin(angle), dz=Math.cos(angle);
      const position=dx*x+dz*z-STORM_WAVE_SPEED*t+STORM_WAVE_SPACING*(.34+i*.42);
      const cycle=Math.floor(position/STORM_WAVE_SPACING+.5);
      this.stormSwellCycles[i]=cycle;
      swell[k]=dx;
      swell[k+1]=dz;
      swell[k+2]=position-cycle*STORM_WAVE_SPACING;
      swell[k+3]=swellAmplitude(waveHeight,severity,area.level,i,practice>0 ? t-this.swellStart : S.wt,practice)*swellGrowth(this.swellAge);
    }
  },
  stormPhase(k,x,z) {
    const wave=this.stormSwell;
    return wave[k]*x+wave[k+1]*z+wave[k+2];
  },
  stormHeight(x,z) {
    if (!this.stormSwell[3] && !this.stormSwell[7]) return 0;
    let y=0;
    for (let i=0;i<STORM_WAVE_TRAINS;i++) {
      const k=i*4, amplitude=this.stormSwell[k+3];
      if (amplitude<=0) continue;
      const phase=this.stormPhase(k,x,z);
      const crest=phase-STORM_WAVE_SPACING*Math.floor(phase/STORM_WAVE_SPACING+.5);
      const a=crest/STORM_WAVE_WIDTH;
      if (a<=1 && a>=-3) y+=amplitude*this.passageProfile(a);
    }
    return y;
  },
  passageHeight(x,z) {
    const water=this.passageWater;
    if(!water[2] || Math.abs(x-water[0])>2100 || Math.abs(z-water[1])>2100)return 0;
    let y=0;
    const hx=x-water[0],hz=z-water[1], hull=this.passageHull;
    const run=156-hx*hull[0]-hz*hull[1], across=Math.abs(hx*hull[1]-hz*hull[0]);
    if(run> -18 && run<355 && across<245){
      const span=65+run*(.48-.00033*run),a=(across-span)/(15+.042*run);
      y=hull[2]*smooth(-18,52,run)*(1-smooth(152,355,run))*this.passageProfile(a);
    }
    for(let i=0;i<PASSAGE_FRONTS;i++){
      const k=4*i, f=this.passageFront, dx=x-f[k], dz=z-f[k+1], radius=f[k+2];
      const dist=Math.sqrt(dx*dx+dz*dz+16), a=(dist-radius)/(24+.014*radius);
      if(radius<=0 || a>1 || a< -3)continue;
      const spread=.5+.5*(dx*this.passageAxis[2*i]+dz*this.passageAxis[2*i+1])/dist;
      y+=f[k+3]*(.20+.80*spread*spread)*this.passageProfile(a);
    }
    return y;
  },
  update(t) {
    this.updatePassage(t);
    this.updateStormSwell(t);
    const age = this.surge ? t - this.surge.start : 0;
    if (this.surge && age >= 48) this.surge = null;
    this.A[SURGE_WAVE] = this.surge ? this.surge.peak * smooth(0, 7, age) * (1 - smooth(24, 48, age)) : 0;
    for (let i = 0; i < this.n; i++) {
      const d = this.dir[i];
      let p = this.k[i] * (d[0] * this.originX + d[1] * this.originZ) - this.om[i] * t + this.phi0[i];
      if (i === SURGE_WAVE && this.surge) {
        // Anchor the first trough to the departure position even across floating-origin shifts.
        p = this.k[i] * (d[0]*this.originX + d[1]*this.originZ - this.surge.anchor) + .54 - this.om[i]*age;
      }
      // The beach counts whole swell cycles, so it keeps the phase before it wraps.
      if (i === 0) this.swash.set([d[0], d[1], this.k[0] / TAU, ((-p / TAU) % 4096 + 4096) % 4096]);
      p = p % TAU; this.ph[i] = p;
      const o = i * 4;
      this.uW[o] = d[0]; this.uW[o + 1] = d[1]; this.uW[o + 2] = this.k[i]; this.uW[o + 3] = this.A[i];
      this.uW2[o] = this.Q[i]; this.uW2[o + 1] = this.shape[i]; this.uW2[o + 2] = p; this.uW2[o + 3] = this.L[i];
    }
  },
  bind(P) {
    ShorePropagation.bind(P); Islands.bindShoals(P);
    setU(P, 'uTide', Tide.level);
    setU(P, 'uW', this.uW); setU(P, 'uW2', this.uW2);
    setU(P, 'uSetBound', this.setBound);
    setU(P, 'uStormSwell', this.stormSwell);
    setU(P, 'uPassageWater', this.passageWater);
    if(this.passageWater[2]){
      setU(P, 'uPassageHull', this.passageHull);
      setU(P, 'uPassageFront', this.passageFront);
      setU(P, 'uPassageAxis', this.passageAxis);
    }
  },
  heightBands: Array.from({length:NW},()=>({})),
  // Each hull section samples the same instantaneous spectrum. Keep its band
  // coefficients in double precision through all points of that hull solve.
  prepareHeightBands() {
    const bands=this.heightBands, count=this.surge ? NW : SURGE_WAVE;
    for (let i=0;i<count;i++) {
      const band=bands[i], direction=this.dir[i];
      const amplitude=this.A[i]*this.nearBand[i], displacement=this.Q[i]*amplitude;
      band.dx=direction[0]; band.dz=direction[1]; band.k=this.k[i]; band.phase=this.ph[i];
      band.amplitude=amplitude; band.shape=this.shape[i]*this.nearBound[i];
      band.offsetX=band.dx*displacement; band.offsetZ=band.dz*displacement;
      band.compression=displacement*band.k;
    }
    return bands;
  },
  // height of the displaced surface at local (x,z), the tide included
  height(x, z, materialXZ, bands=this.prepareHeightBands()) {
    let x0 = x, z0 = z, y = 0, setSin = 0, setCos = 0, keep = 1;
    const swell = this.passageHeight(x,z)+this.stormHeight(x,z);
    const count = this.surge ? NW : SURGE_WAVE;
    // Invert the displaced grid with its horizontal Jacobian. The compressed
    // front of a gale crest needs a more accurate inverse than a fixed offset.
    // Over a shoal the whole displacement shrinks by shoalKeep, as ocean.vert draws it.
    for (let it = 0; it < 5; it++) {
      let ox = 0, oz = 0, sxx = 0, szz = 0, sxz = 0;
      y = 0; setSin = 0; setCos = 0;
      for (let i = 0; i < count; i++) {
        const band=bands[i], a=band.amplitude, shape=band.shape;
        const th=band.k*(band.dx*x0+band.dz*z0)+band.phase;
        const s=Math.sin(th), c=Math.cos(th), squeeze=band.compression*s;
        ox+=band.offsetX*c; oz+=band.offsetZ*c;
        sxx+=squeeze*band.dx*band.dx; szz+=squeeze*band.dz*band.dz; sxz+=squeeze*band.dx*band.dz;
        if (i >= SWELL_BANDS && i < WIND_SET_END) { setSin += a*s; setCos += a*c; }
        y += a * (s + shape * (.82 * (s*s - c*c) - 1.36 * s*c));
      }
      y += ShorePropagation.correction(x0,z0) + swell + this.setBound*(.82*(setSin*setSin-setCos*setCos) - 1.36*setSin*setCos);
      keep = shoalKeep(y, Islands.shoalDepth(x0,z0));
      const dx = x0 - x + keep*ox, dz = z0 - z + keep*oz;
      if (dx*dx + dz*dz < .00000004) break;
      const jxx = 1 - keep*sxx, jzz = 1 - keep*szz, jxz = -keep*sxz, det = jxx * jzz - jxz * jxz;
      x0 -= (jzz * dx - jxz * dz) / det;
      z0 -= (jxx * dz - jxz * dx) / det;
    }
    if(materialXZ){ materialXZ[0]=x0; materialXZ[1]=z0; }
    return Tide.level + y*keep;
  }
};

// A played voyage installs the forecast and warnings; the Wiki only draws their waves.
function installStormLookout() {
  Waves.stormEncounter=function stormEncounter(result,watch) {
    const x=Boat.x,z=Boat.z, fwdX=Math.sin(Boat.heading), fwdZ=Math.cos(Boat.heading);
    const vx=fwdX*Boat.u+fwdZ*Boat.v,vz=fwdZ*Boat.u-fwdX*Boat.v;
    let found=false;
    const headway=Math.max(Boat.ship.hullSpeed,Math.hypot(vx,vz));
    if (watch) watch.closing=STORM_WAVE_SPEED+headway;
    for (let i=0;i<STORM_WAVE_TRAINS;i++) {
      const k=i*4,wave=this.stormSwell,height=1.48*wave[k+3];
      if (!height) continue;
      const dx=wave[k],dz=wave[k+1],speed=STORM_WAVE_SPEED-dx*vx-dz*vz;
      const phase=this.stormPhase(k,x,z),cycle=Math.floor((phase+2)/STORM_WAVE_SPACING);
      const crest=phase-cycle*STORM_WAVE_SPACING;
      const reach=.39*Boat.ship.length*Math.abs(dx*fwdX+dz*fwdZ)+2;
      const train='swell:'+this.stormSwellKey+':'+i+':', index=this.stormSwellCycles[i]+cycle;
      // Two trains cross the strait. Judge every impact, but do not
      // order a turn broadside to the high set for a smaller crossing
      // crest when the helm cannot complete both turns in the gap.
      const other=4-k;
      if (crest>reach && wave[other+3]>wave[k+3]) {
        // Going astern can stretch the main period without giving the
        // helm any more time before the crossing crest. Check each leg.
        const eta=(crest-reach)/Math.max(.8,speed);
        const ox=wave[other],oz=wave[other+1];
        const closing=Math.max(.8,STORM_WAVE_SPEED-ox*vx-oz*vz);
        const edge=.39*Boat.ship.length*Math.abs(ox*fwdX+oz*fwdZ)+2;
        // Distance to the nearest main crest when the crossing sea arrives.
        const offset=this.stormPhase(other,x,z)-edge-closing*eta;
        const gap=Math.abs(offset-STORM_WAVE_SPACING*Math.round(offset/STORM_WAVE_SPACING))/closing;
        const cross={ship:Boat.ship,heading:Math.atan2(-dx,-dz),u:Boat.u,tw:Boat.tw};
        if (gap<crestNotice(cross,Math.atan2(-ox,-oz))) continue;
      }
      const forecast=eta=>{
        const practice=Weather.stormPractice();
        if (practice>0) return 1.48*swellAmplitude(practiceCrest,practice,SeaRisk.current.level,i,S.simT-this.swellStart+eta,practice);
        const sx=this.originX+x+vx*eta,sz=this.originZ+z+vz*eta;
        const t=S.wt+(Weather.paused ? 0 : eta*Weather.timeFlow*60);
        const area=SeaRisk.current;
        if (SeaRisk.at(sx,sz)!==area || Math.floor(t/SeaRisk.window)!==Math.floor(S.wt/SeaRisk.window)) return 0;
        const severity=SeaRisk.forecast(sx,sz,t,area)*(1-Weather.preview.amount);
        return 1.48*swellAmplitude(area.crest,severity,area.level,i,t,false)*swellGrowth(this.swellAge+eta);
      };
      found=readStormCrest(result,found,train+index,dx,dz,crest,reach,speed,height,Boat,1.65,forecast,watch);
      // At speed the next crest can be less than 15 seconds behind a
      // shoulder which will still be too low to break at contact.
      if (!found && watch?.fast) {
        found=readStormCrest(result,false,train+(index-1),dx,dz,crest+STORM_WAVE_SPACING,reach,speed,height,Boat,1.65,forecast,watch);
      }
    }
    if (!this.rogue && SeaRisk.current?.level!==4) return found ? result : null;
    if (watch) watch.closing=PASSAGE_WAVE_SPEED+headway;
    for (let i=0;i<PASSAGE_FRONTS;i++) {
      const k=i*4, packet=this.passageFront;
      const xFrom=x-packet[k],zFrom=z-packet[k+1],distance=Math.sqrt(xFrom*xFrom+zFrom*zFrom+16);
      let dx=xFrom/distance,dz=zFrom/distance;
      const spread=.5+.5*(dx*this.passageAxis[2*i]+dz*this.passageAxis[2*i+1]);
      if(this.rogue){
        // The two fronts focus into one crest. Hold the bisector while
        // they overlap, and follow the first face out on the shoulders.
        const other=k^4, u=x-packet[other], v=z-packet[other+1];
        const gap=Math.hypot(u,v,4)-distance;
        if(gap<0 || (!gap && i%2))continue;
        const weight=1-smooth(0,24,gap);
        dx+=weight*u/distance; dz+=weight*v/distance;
        const length=Math.hypot(dx,dz)||1;
        dx/=length; dz/=length;
      }
      const height=1.48*packet[k+3]*(.20+.80*spread*spread);
      const crest=distance-packet[k+2],speed=PASSAGE_WAVE_SPEED-dx*vx-dz*vz;
      const reach=.39*Boat.ship.length*Math.abs(dx*fwdX+dz*fwdZ)+3;
      const front=this.passageCrestIds[i], id=(this.rogue?'rogue:':'abyss:')+front;
      found=readStormCrest(result,found,id,dx,dz,crest,reach,speed,height,Boat,1.9,eta=>{
        if(this.rogue)return height;
        // The mist can thicken as a ring travels. Sample it at the projected meeting point.
        const px=xFrom+vx*eta,pz=zFrom+vz*eta;
        const sx=this.originX+x+vx*eta,sz=this.originZ+z+vz*eta;
        const hours=Weather.paused ? 0 : eta*Weather.timeFlow;
        const strength=lerp(elderWeather(Weather.forecastAt(sx,sz,S.wt+60*hours,(Weather.hour+hours)%24)),
          elderWeather(Weather.cur),Weather.ovr<0 ? 0 : Weather.preview.amount);
        const origin=this.passageHistory[rollSlot(front)];
        const ahead=.5+.5*(px*origin.axisX+pz*origin.axisZ)/Math.hypot(px,pz,4);
        return 1.48*rollAmplitude(origin.amplitude*strength,packet[k+2]/PASSAGE_WAVE_SPEED+eta)*(.20+.80*ahead*ahead);
      },watch);
    }
    return found ? result : null;
  };
}

export { Waves, installStormLookout };
