import { angWrap, lerp, smooth } from '../core/math.js';
import { Globe } from './geography.js';
import { worldDatum } from './layout.js';

// Keep the four chart marks on the navigable side of the seam. The pilot
// stops at the mark; only a boat sailing outward can cross the pole.
const channelHalfWidth=220, channelDepth=-26;
const polarMouths=/* @__PURE__ */[1,-1].flatMap(side=>[0,180].map(longitude=>{
  const pole=side>0?Globe.zMax:Globe.zMin, north=side>0;
  return {id:(north?'north':'south')+'-polar-mouth-'+longitude,side,pole,
    kind:'sounding',symbol:'polar-drift',name:(north?'北':'南')+'极水道 '+longitude+'°（暂名）',
    description:'冰隙尽头雾重。循标到这里后，沿水道手动掌舵。',
    x:worldDatum.x-(longitude===0?0:Globe.width/2),z:pole-side*1400,R:8,radius:100};
}));

function mouthDistance(x) {
  const offset=Globe.dx(x-worldDatum.x);
  return Math.min(Math.abs(offset),Globe.width/2-Math.abs(offset));
}

function polarShelfBed(x,z,height) {
  const distance=Math.min(z-Globe.zMin,Globe.zMax-z);
  if(distance>=5100)return height;
  const across=mouthDistance(x);
  const cut=(1-smooth(channelHalfWidth,channelHalfWidth+190,across))*(1-smooth(4200,5100,distance));
  const bed=lerp(height,Math.min(height,channelDepth),cut);
  // The mouth and the physical bank share a bound. Near the rim the sloping
  // ice shoulders rise before a shallow sliver can let the keel miss its fold.
  const bank=smooth(channelHalfWidth-60,channelHalfWidth,across)*(1-smooth(0,115,distance));
  return lerp(bed,Math.max(bed,12),bank);
}

// The water ahead of a crossing bow and behind a trailing line is still
// wet just past the seam. The chart itself never plans beyond the pole.
function polarSeamWater(x,z) {
  const beyond=Math.max(z-Globe.zMax,Globe.zMin-z);
  return beyond>0 && beyond<=180 && mouthDistance(x)<channelHalfWidth;
}

function polarFogAt(x,z) {
  const distance=Math.min(z-Globe.zMin,Globe.zMax-z);
  if(distance>=1300)return 0;
  return (1-smooth(channelHalfWidth,510,mouthDistance(x)))*(1-smooth(440,1300,distance));
}

function crossingPole(x0,z0,x,z) {
  const pole=z>Globe.zMax && z0<=Globe.zMax?Globe.zMax:z<Globe.zMin && z0>=Globe.zMin?Globe.zMin:null;
  if(pole===null)return null;
  // Judge the path at the boundary, not a later point on the opposite bank.
  const crossX=x0+Globe.dx(x-x0)*(pole-z0)/(z-z0);
  return mouthDistance(crossX)<channelHalfWidth ? pole : null;
}

// A page can close before IndexedDB writes the ship and its cargo together.
// Prefer the prior complete pair over the tab's half-transferred ship fix.
function splitPolarCargo(boat,cargo) {
  return cargo && polarFogAt(boat.x,boat.z)>0 && polarFogAt(cargo.x,cargo.z)>0 &&
    Math.sign(boat.z-Globe.zCenter)===Math.sign(cargo.z-Globe.zCenter) &&
    Math.abs(Globe.dx(boat.x-cargo.x))>Globe.width/4;
}

// A chart point changes meridian and reflects through this pole. Rotate the
// world frame, not the body frame: forward/side speed and local wind stay put.
function foldPole({x,z,heading,u,v,wind},pole) {
  return {x:Globe.xNear(x+Globe.width/2,worldDatum.x),z:pole*2-z,
    heading:angWrap(heading+Math.PI),u,v,wind:[-wind[0],-wind[1]]};
}

export { crossingPole, foldPole, polarFogAt, polarMouths, polarSeamWater, polarShelfBed, splitPolarCargo };
