import sceneLabels from '../../core/scene-identifiers.js';
import { M4, clamp, lerp } from '../../core/math.js';
import { State, beginPass, bindTexture, drawFS, endPass, fullscreen, makeTarget, makeTexture, program, repeat, linear, setU, targetFormat, textureView } from '../gpu.js';
import { WGSL } from '../../shaders/wgsl/index.js';
import { graphics } from '../context.js';
import { HullWater } from '../../world/hull-water.js';
import { Waves } from '../../world/waves.js';
import { Weather } from '../../world/weather.js';
import { NW } from '../../shaders/sky.js';
import { bubbleRaft } from '../static-targets.js';
import { advanceSpray, sprayLanding } from './hull-spray.js';

// The water beside the hull, solved each frame on a tile of sea that repeats in the world: the hull's imprint of this
// step less the last one is the water it pushed, and one transform there and back moves every wave by its own speed.
const N = HullWater.texels;
const exact = {unfilterable:['uSource','uWave','uNow','uBefore','uLanding','uHeld','uClimb']};
const imprint = program(WGSL['hull-imprint'], 'hull imprint', exact), evolve = program(WGSL['hull-evolve'], 'hull evolve', exact);
const transform = program(WGSL['water-fft'], 'water transform', exact), spectrum = program(WGSL['hull-spectrum'], 'hull spectrum', exact);
const surface = program(WGSL['hull-surface'], 'hull surface', exact), whiten = program(WGSL['hull-froth'], 'hull froth', exact);
const climb = program(WGSL['hull-climb'], 'hull climb', exact), raise = program(WGSL['hull-raise'], 'hull raise', exact);
const tile = (name, format, filter) => {
  const texture = makeTexture({label:sceneLabels['foam-alongside'] + ' ' + name, size:[N, N], format, filter, target:true});
  return {texture, target:makeTarget({color:[textureView(texture)]})};
};
const nearest = {magFilter:'nearest', minFilter:'nearest'};
const imprints = [0, 1].map(i => tile('imprint ' + i, 'rgba32float', nearest));
const work = [0, 1].map(i => tile('waves ' + i, 'rgba32float', nearest));
const climbs = [0, 1].map(i => tile('climb ' + i, 'rgba16float', nearest)), raised = tile('raised', 'rgba32float', nearest);
const slopes = tile('slopes', 'rgba16float', {...linear, ...repeat});
// White water outlives the waves that made it, so its tile is twice as wide.
const F = 2*N;
const froths = [0, 1].map(i => {
  const [froth, drift] = [['froth', 'rgba16float'], ['drift', 'rg16float']].map(([name, format]) =>
    makeTexture({label:sceneLabels['foam-alongside'] + ' ' + name + ' ' + i, size:[F, F], format, filter:{...linear, ...repeat}, target:true}));
  return {froth, drift, target:makeTarget({color:[textureView(froth), textureView(drift)]})};
});
const exactTarget = targetFormat(['rgba32float']), softTarget = targetFormat(['rgba16float']);
export const hullWaterPipelines = () => [...[imprint, evolve, transform, spectrum, raise].map(P => [P, exactTarget, fullscreen, State.overlay]),
  [surface, softTarget, fullscreen, State.overlay], [climb, softTarget, fullscreen, State.overlay], [whiten, targetFormat(['rgba16float', 'rg16float']), fullscreen, State.overlay]];

const state = {last:null, current:0, waves:0, froth:0, climb:0, strength:0};
function draw(P, to, label) { beginPass(to.target, {label}); drawFS(P); endPass(); }
// Three radix-8 passes along the rows, three along the columns. The result is in work[state.waves].
function transformTile(sign) {
  for (const columns of [0, 1]) for (const done of [1, 8, 64]) {
    setU(transform, 'uPass', [done, columns, sign, 0]);
    bindTexture(transform, 'uSource', work[state.waves].texture);
    state.waves = 1 - state.waves;
    draw(transform, work[state.waves], 'water transform');
  }
}
const inTile = (metres, span = HullWater.span) => ((metres % span) + span) % span;
// first: the step that takes in what fell out of the air since the last frame.
function step(pose, dt, lag, start, first) {
  const metres = HullWater.span/N, depth = HullWater.ship.depth;
  Waves.bind(imprint);
  setU(imprint, 'uLag', lag); setU(imprint, 'uBoatInv', pose.inv);
  setU(imprint, 'uHullSize', [HullWater.ship.beam/2.24, depth, HullWater.ship.length/7, HullWater.ship.hullOffset]);
  setU(imprint, 'uAftTaper', HullWater.ship.sternTaper);
  setU(imprint, 'uBoatAt', [pose.x - pose.originX, pose.z - pose.originZ, pose.afloat ? pose.reach : 0]);
  setU(imprint, 'uTile', [inTile(pose.x), inTile(pose.z), metres]);
  setU(imprint, 'uKeep', start ? 0 : Math.exp(-dt/.3)); bindTexture(imprint, 'uBefore', imprints[state.current].texture);
  state.current = 1 - state.current;
  draw(imprint, imprints[state.current], 'hull imprint');
  setU(evolve, 'uStep', [dt, metres, +start, +first]); bindTexture(evolve, 'uLanding', sprayLanding); setU(evolve, 'uEdge', [inTile(pose.centreX)/metres, inTile(pose.centreZ)/metres]);
  // Depths the push of the hull's side is felt from: its top .16 m, and the rest (hull-evolve.frag.wgsl).
  const shallow = .05, deep = .36*depth;
  setU(evolve, 'uFrothEdge', [inTile(pose.centreX, 2*HullWater.span)/metres, inTile(pose.centreZ, 2*HullWater.span)/metres,
    (pose.centreX % 4096)/metres, (pose.centreZ % 4096)/metres]);
  setU(evolve, 'uLayer', pose.t % 512); setU(evolve, 'uStand', .42*depth); bindTexture(evolve, 'uFroth', froths[state.froth].froth);
  bindTexture(evolve, 'uClimb', climbs[state.climb].texture);
  bindTexture(evolve, 'uWave', work[state.waves].texture);
  bindTexture(evolve, 'uNow', imprints[state.current].texture); bindTexture(evolve, 'uBefore', imprints[1 - state.current].texture);
  state.waves = 1 - state.waves;
  draw(evolve, work[state.waves], 'hull evolve');
  transformTile(-1);
  setU(spectrum, 'uStep', [dt, 2*Math.PI/HullWater.span, shallow, deep]); setU(spectrum, 'uChop', .9);
  bindTexture(spectrum, 'uSource', work[state.waves].texture);
  state.waves = 1 - state.waves;
  draw(spectrum, work[state.waves], 'hull spectrum');
  transformTile(1);
  climbShell(pose, dt, start);
  age(pose, dt, lag, start, first);
  state.dt = dt;
}
// What the plates throw up along the waterline, between where the hull was a step ago and where it is.
function climbShell(pose, dt, start) {
  const ship = HullWater.ship, boat = M4.inv(pose.inv), before = start ? boat : state.boat.slice();
  if (!start) { before[12] += state.originX - pose.originX; before[14] += state.originZ - pose.originZ; }
  setU(climb, 'uBoat', boat); setU(climb, 'uBoatBefore', before); setU(climb, 'uBoatInv', pose.inv);
  setU(climb, 'uHullSize', [ship.beam/2.24, ship.depth, ship.length/7, ship.hullOffset]);
  setU(climb, 'uAftTaper', ship.sternTaper); setU(climb, 'uWaistRise', ship.waistRise || 0);
  setU(climb, 'uBoatAt', [pose.x - pose.originX, pose.z - pose.originZ, pose.afloat ? pose.reach : 0]);
  setU(climb, 'uTile', [inTile(pose.x), inTile(pose.z), HullWater.span/N]); setU(climb, 'uStep', [dt, +start, pose.t % 512]);
  bindTexture(climb, 'uClimb', climbs[state.climb].texture); bindTexture(climb, 'uWave', work[state.waves].texture);
  bindTexture(climb, 'uNow', imprints[state.current].texture); bindTexture(climb, 'uBefore', imprints[1 - state.current].texture);
  state.climb = 1 - state.climb;
  draw(climb, climbs[state.climb], 'hull climb');
  state.boat = boat; state.originX = pose.originX; state.originZ = pose.originZ;
}
const bands = new Float32Array(4*NW), steepness = new Float32Array(4*Math.ceil(NW/4));
function age(pose, dt, lag, start, first) {
  const metres = HullWater.span/N, x = pose.centreX - Waves.originX, z = pose.centreZ - Waves.originZ;
  const slide = .012*Weather.cur.wind;
  setU(whiten, 'uStep', [dt, metres, +start, pose.t % 512]);
  setU(whiten, 'uEdge', [inTile(pose.centreX, 2*HullWater.span)/metres, inTile(pose.centreZ, 2*HullWater.span)/metres, .47*F, .5*N]);
  setU(whiten, 'uAir', [Math.sin(Waves.windAng)*slide, Math.cos(Waves.windAng)*slide, pose.centreX % 4096, pose.centreZ % 4096]);
  for (let i = 0; i < NW; i++) {
    const [dx, dz] = Waves.dir[i], k = Waves.k[i];
    bands.set([k*dx, k*dz, Waves.ph[i] + k*(dx*x + dz*z) + Waves.om[i]*lag, Waves.A[i]], 4*i);
    steepness[i] = Waves.Q[i]*k;
  }
  setU(whiten, 'uBands', bands); setU(whiten, 'uSteep', steepness);
  setU(whiten, 'uFront', [Waves.whitecapAmount, Math.max(.05, Waves.Hs*.5)]); setU(whiten, 'uLanded', +first); bindTexture(whiten, 'uLanding', sprayLanding);
  const old = froths[state.froth];
  bindTexture(whiten, 'uFroth', old.froth); bindTexture(whiten, 'uDrift', old.drift);
  bindTexture(whiten, 'uWave', work[state.waves].texture); bindTexture(whiten, 'uHeld', imprints[state.current].texture);
  bindTexture(whiten, 'uClimb', climbs[state.climb].texture);
  state.froth = 1 - state.froth;
  draw(whiten, froths[state.froth], 'hull froth');
}

// A WebGL2 device that cannot draw into 32-bit floats keeps the open sea as it is.
const solvable = graphics.api !== 'webgl2' || !!graphics.gl.getExtension('EXT_color_buffer_float');
// Call outside a pass, before the sea is drawn.
export function advanceHullWater(timer) {
  const poses = HullWater.poses, newest = poses.at(-1);
  if (!newest || !solvable) return;
  timer?.begin('hullWater');
  const {last} = state;
  const elapsed = poses.reduce((sum, pose) => sum + pose.dt, 0);
  // A fast passage, a long sleep or a new place leaves no water to carry on from. It fills in again within a second.
  const start = !last || last.reset !== HullWater.resetId || elapsed > .3;
  if (start) { step(newest, .01, 0, true, false); state.strength = 0; }
  else {
    let from = last, dt = 0, first = true;
    for (const pose of poses) {
      dt += pose.dt;
      if (dt < .009 && pose !== newest) continue;
      if (dt <= 0) continue;
      const parts = Math.ceil(dt/.035);
      for (let i = 1; i <= parts; i++) {
        const t = i/parts, mix = key => lerp(from[key], pose[key], t);
        // Both poses as seen from one origin, so their matrices can be blended.
        const inv = pose.inv.map((v, c) => c < 12 ? lerp(from.inv[c], v, t) : v);
        const at = [mix('x'), 0, mix('z')];
        if (parts > 1 && t < 1) {
          const fromY = originHeight(from), y = lerp(fromY, originHeight(pose), t);
          for (let row = 0; row < 3; row++) inv[12 + row] = -(inv[row]*(at[0] - pose.originX) + inv[4 + row]*y + inv[8 + row]*(at[2] - pose.originZ));
        }
        step({...pose, inv, x:at[0], z:at[2], centreX:mix('centreX'), centreZ:mix('centreZ')}, dt/parts, newest.t - (pose.t - dt*(1 - t)), false, first);
        first = false;
      }
      from = pose; dt = 0;
    }
    state.strength = clamp(state.strength + elapsed*1.6, 0, 1);
  }
  state.last = {...newest, reset:HullWater.resetId};
  poses.length = 0;
  if (elapsed > 0) advanceSpray({waves:work[state.waves].texture, climb:climbs[state.climb].texture, now:imprints[state.current].texture, before:imprints[1 - state.current].texture,
    dt:state.dt, tile:nearTile()}, newest, elapsed, start);
  setU(surface, 'uStep', [0, HullWater.span/N, 0, 0]);
  const {ship} = HullWater;
  setU(raise, 'uBoatInv', newest.inv); setU(raise, 'uHullSize', [ship.beam/2.24, ship.depth, ship.length/7, ship.hullOffset]);
  setU(raise, 'uAftTaper', ship.sternTaper); setU(raise, 'uWaistRise', ship.waistRise || 0);
  setU(raise, 'uBoatAt', [newest.x - newest.originX, newest.z - newest.originZ, newest.afloat ? newest.reach : 0]);
  setU(raise, 'uTile', [inTile(newest.x), inTile(newest.z), HullWater.span/N]); setU(raise, 'uStand', [newest.t % 512, .45*ship.depth]);
  bindTexture(raise, 'uNow', imprints[state.current].texture);
  bindTexture(raise, 'uWave', work[state.waves].texture); bindTexture(raise, 'uClimb', climbs[state.climb].texture);
  draw(raise, raised, 'hull raise');
  bindTexture(surface, 'uWave', raised.texture);
  draw(surface, slopes, 'hull surface');
  timer?.end();
}
// Where the hull's own origin is in the world: the inverse matrix turned around.
function originHeight({inv}) { return -(inv[4]*inv[12] + inv[5]*inv[13] + inv[6]*inv[14]); }

// Texels from the floating origin to the tile's corner, texels per metre, and how far the solved water counts.
function nearTile() {
  const perMetre = N/HullWater.span;
  return [inTile(Waves.originX)*perMetre, inTile(Waves.originZ)*perMetre, perMetre, state.strength];
}
export function bindHullWater(P) {
  bindTexture(P, 'uHullWave', raised.texture); bindTexture(P, 'uHullSlope', slopes.texture);
  bindTexture(P, 'uFroth', froths[state.froth].froth); bindTexture(P, 'uFrothDrift', froths[state.froth].drift);
  bindTexture(P, 'uBubbleRaft', bubbleRaft);
  const perMetre = N/HullWater.span, newest = state.last;
  const x = newest ? newest.centreX - Waves.originX : 0, z = newest ? newest.centreZ - Waves.originZ : 0;
  setU(P, 'uNearTile', nearTile());
  // The foam's pattern repeats a whole number of times over its tile.
  setU(P, 'uFrothTile', [inTile(Waves.originX, 2*HullWater.span)*perMetre/F, inTile(Waves.originZ, 2*HullWater.span)*perMetre/F, perMetre/F, Math.round(2*HullWater.span/2.048)]);
  setU(P, 'uNearCentre', [x, z, .5*HullWater.span]);
}
