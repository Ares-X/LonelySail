import sceneLabels from '../../core/scene-identifiers.js';
import { M4, add3, scale3 } from '../../core/math.js';
import { State, beginPass, bindTexture, draw, drawFS, endPass, fullscreen, makeTarget, makeTexture, program, setU, stripQuad, targetFormat, textureView } from '../gpu.js';
import { WGSL } from '../../shaders/wgsl/index.js';
import { HullWater } from '../../world/hull-water.js';
import { Waves } from '../../world/waves.js';
import { Cam } from '../../voyage/camera.js';
import { RT } from '../targets.js';

// The water the hull throws into the air. Each texel of two textures is one drop or blob; it starts where the shell
// strikes the water, flies, and gives its volume and its fall back to the hull's water where it lands.
const side = 256, count = side*side;
const exact = {unfilterable:['uPlace', 'uMotion', 'uWave', 'uNow', 'uBefore', 'uDepth', 'uBody', 'uFine', 'uClimb']};
const evolve = program(WGSL['spray-evolve'], 'spray evolve', exact), land = program(WGSL['spray-landing'], 'spray landing', exact);
const blobs = program(WGSL['spray-blobs'], 'spray blobs', exact), surface = program(WGSL['spray-surface'], 'spray surface', exact);
const label = sceneLabels['foam-alongside'] + ' spray ', nearest = {magFilter:'nearest', minFilter:'nearest'};
const image = (name, size, format) => makeTexture({label:label + name, size, format, filter:nearest, target:true});
const drops = [0, 1].map(i => {
  const place = image('place ' + i, [side, side], 'rgba32float'), motion = image('motion ' + i, [side, side], 'rgba32float');
  return {place, motion, target:makeTarget({color:[textureView(place), textureView(motion)]})};
});
const landing = image('landing', [HullWater.texels, HullWater.texels], 'rgba16float'), landingTarget = makeTarget({color:[textureView(landing)]});
const bodyFormats = ['rgba16float', 'rgba16float'];
export const sprayPipelines = sceneFormat => [[evolve, targetFormat(['rgba32float', 'rgba32float']), fullscreen, State.overlay],
  [land, targetFormat(['rgba16float']), stripQuad, State.additive], [blobs, targetFormat(bodyFormats), stripQuad, State.additive],
  [surface, sceneFormat, fullscreen, State.over]];

const state = {drift:[0, 0, 0], front:0, frame:0, before:null, originX:0, originZ:0, screen:null};
// The shape and place of the hull, for every pass that works out where its shell meets the water.
export function setHull(P, pose) {
  const ship = HullWater.ship;
  setU(P, 'uBoatInv', pose.inv); setU(P, 'uHullSize', [ship.beam/2.24, ship.depth, ship.length/7, ship.hullOffset]);
  setU(P, 'uAftTaper', ship.sternTaper); setU(P, 'uWaistRise', ship.waistRise || 0);
  setU(P, 'uBoatAt', [pose.x - pose.originX, pose.z - pose.originZ, pose.afloat ? pose.reach : 0]);
}
// water: the textures and the tile the hull's water was just solved in (passes/hull-water.js). elapsed: its seconds.
export function advanceSpray(water, pose, elapsed, start) {
  const ship = HullWater.ship, shiftX = state.originX - Waves.originX, shiftZ = state.originZ - Waves.originZ;
  // Where the hull was at the end of the last frame, seen from today's floating origin.
  const boat = M4.inv(pose.inv), before = start || !state.before ? boat : state.before.slice();
  if (before !== boat) { before[12] += shiftX; before[14] += shiftZ; }
  state.drift = [0, 1, 2].map(i => (boat[12 + i] - before[12 + i])/elapsed);
  setU(evolve, 'uBoat', boat); setU(evolve, 'uBoatBefore', before); setHull(evolve, pose);
  setU(evolve, 'uNearTile', water.tile);
  const line = (ship.hullOffset ? 4 : 2)*ship.length, area = (6.72*ship.beam/2.24 + 2*ship.hullOffset)*1.5*ship.length;
  state.frame = (state.frame + 1) % 4096;
  setU(evolve, 'uStep', [elapsed, state.frame, 1/water.dt, +(start || !pose.afloat)]);
  setU(evolve, 'uShift', [shiftX, shiftZ, line/count, area/count]);
  setU(evolve, 'uAir', [pose.wind[0], pose.wind[1], pose.t % 512, 0]);
  bindTexture(evolve, 'uPlace', drops[state.front].place); bindTexture(evolve, 'uMotion', drops[state.front].motion);
  bindTexture(evolve, 'uWave', water.waves); bindTexture(evolve, 'uClimb', water.climb); bindTexture(evolve, 'uNow', water.now); bindTexture(evolve, 'uBefore', water.before);
  state.front = 1 - state.front;
  beginPass(drops[state.front].target, {label:'spray evolve'}); drawFS(evolve); endPass();
  setU(land, 'uNearTile', water.tile);
  bindTexture(land, 'uPlace', drops[state.front].place); bindTexture(land, 'uMotion', drops[state.front].motion);
  beginPass(landingTarget, {clear:[0, 0, 0, 0], label:'spray landing'}); draw(land, stripQuad, State.additive, 0, 4, count); endPass();
  state.before = boat; state.originX = Waves.originX; state.originZ = Waves.originZ;
}
export const sprayLanding = landing;

function screenTargets() {
  if (state.screen?.w === RT.w && state.screen.h === RT.h) return state.screen;
  if (state.screen) { state.screen.body.texture.destroy(); state.screen.fine.texture.destroy(); }
  const [body, fine] = ['body', 'fine'].map((name, i) => image(name, [RT.w, RT.h], bodyFormats[i]));
  return state.screen = {w:RT.w, h:RT.h, body, fine, target:makeTarget({color:[body, fine].map(texture => textureView(texture))})};
}
// Between the scene's depth and the pass that draws over its colour.
export function gatherSpray() {
  if (!state.before) return;
  const screen = screenTargets();
  setU(blobs, 'uVP', Cam.vp); setU(blobs, 'uEye', Cam.pos);
  setU(blobs, 'uPixel', 2*Math.tan(Cam.fov/2)/RT.h);
  setU(blobs, 'uDrift', state.drift); setU(blobs, 'uRange', [.5*(1 - Cam.proj[10]), .5*Cam.proj[14]]);
  bindTexture(blobs, 'uPlace', drops[state.front].place); bindTexture(blobs, 'uMotion', drops[state.front].motion);
  bindTexture(blobs, 'uDepth', RT.sceneDepth);
  beginPass(screen.target, {clear:[0, 0, 0, 0], label:'spray blobs'}); draw(blobs, stripQuad, State.additive, 0, 4, count); endPass();
}
export function drawSpray(ambient, direct, key, water) {
  if (!state.before) return;
  const v = Cam.view, across = row => v[row]*key[0] + v[4 + row]*key[1] + v[8 + row]*key[2];
  setU(surface, 'uAmbient', ambient); setU(surface, 'uDirect', direct);
  setU(surface, 'uKeyView', [across(0), across(1), across(2)]);
  setU(surface, 'uWater', add3(scale3(ambient, .16), scale3(water, .5)));
  bindTexture(surface, 'uBody', state.screen.body); bindTexture(surface, 'uFine', state.screen.fine);
  drawFS(surface, State.over);
}
