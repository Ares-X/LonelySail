import { authoredWeather } from '../core/scene-identifiers.js';
import { sideRandom } from '../core/voyage-seed.js';
import { byId } from '../ui/dom.js';
import { Boat } from '../vessels/boat-state.js';
import { Spray } from '../vessels/sailing.js';
import { Activity } from '../voyage/activity.js';
import { Cam } from '../voyage/camera.js';
import { createObserverScene } from '../voyage/observer-scene.js';
import { S, underway } from '../voyage/state.js';
import { Birds } from '../wildlife/seabirds.js';
import { Fish } from '../wildlife/flying-fish.js';
import { Schools } from '../wildlife/schools.js';
import { Whales } from '../wildlife/whales.js';
import { Islands, nearTreeMeshes } from '../world/coastlines.js';
import { Storm } from '../world/storm.js';
import { advanceSeaState } from '../voyage/sea-state.js';
import { Waves } from '../world/waves.js';
import { WMap, Weather } from '../world/weather.js';
import { bootRoot, captionDeparture, graphicsRecoveryMode } from './cover-state.js';
import { refreshDepartureWeather, showTitleSea, titleSea } from './departure-preview.js';

// While the start page waits, it cuts between the finest water on the chart. The website's
// director sails every shot, so no step here reaches the log, the ledger or the story. The
// player's own boat, sky and clock are put back before anything can act on them.
const sky=key=>({fair:authoredWeather(key),wet:authoredWeather(key),blend:[0,0]});
const titleSeaShots={
  seaSunset:{route:'rose-swell',hour:17.7,...sky('freeWeatherClear'),orbit:4,distance:15,pitch:.07},
  seaAurora:{route:'polar-night',hour:23.05,...sky('freeWeatherLightBreeze'),orbit:-29,distance:14,pitch:.015},
  seaGale:{route:'roaring-westerlies',hour:16.6,...sky('freeWeatherStrongWind'),orbit:43,distance:14,pitch:.07},
  seaArch:{route:'06',hour:17.96,...sky('freeWeatherClear'),orbit:-37,distance:14,pitch:.04},
  seaGlow:{route:'star-tide',hour:.8,...sky('freeWeatherClear'),orbit:50,distance:12,pitch:.15},
  seaMirror:{route:'cloud-mirror',hour:8.15,...sky('freeWeatherCalm'),orbit:23,distance:14,pitch:.07},
  seaAtoll:{route:'verdant-atoll',hour:13,...sky('freeWeatherClear'),orbit:18,distance:14,pitch:.22},
  seaIce:{route:'north-ice-approach',hour:12,...sky('freeWeatherClear'),orbit:12,distance:15,pitch:0},
  seaPines:{route:'08',hour:7.5,...sky('freeWeatherMorningMist'),orbit:-60,distance:14,pitch:.07},
  seaCopper:{route:'copper-current',hour:17.6,...sky('freeWeatherLightBreeze'),orbit:43,distance:14,pitch:.07},
  seaMoonrise:{route:'south-ice-approach',hour:18.6,...sky('freeWeatherClear'),orbit:12,distance:14,pitch:.03},
  seaThunder:{route:'04',hour:19.7,...sky('freeWeatherThunderstorm'),orbit:44,distance:15,pitch:.06}
};
const hullState=['x','z','y','vy','heading','u','v','yawRate','pitch','pv','roll','rv','rudder','area','sheet','autoTrim','spill','shoal','ground','struck'];
const viewState=['mode','encounter','dist','pitch','yawRest','yawOff','idle','frameX','frameY','minFrameAspect','vistaRange','vistaEye','deckEye','helmFollow','departureFraming'];
const keep=(from,names)=>Object.fromEntries(names.map(name=>[name,from[name]]));
const random=sideRandom(0x5ea5);
let director, home=null, remaining=[], fade=null;

function clearWater() {
  Spray.clear(); S.pendingHullSound=null;
  Fish.count=0;
  for (const life of [Fish,Schools,Birds,Whales]) life.list.length=0;
  Fish.rings.length=0; Birds.flocked.clear();
  Storm.strike=null; Storm.pending=null; Storm.flash=0;
}
function arriveAtTitleSea(id,wood) {
  home ??= {wood,boat:keep(Boat,hullState),cam:keep(Cam,viewState),x:Waves.originX,z:Waves.originZ,wt:S.wt,
    hour:Weather.hour,hourTgt:Weather.hourTgt,ovr:Weather.ovr,preview:{...Weather.preview},lead:{...Weather.lead}};
  showTitleSea(id,leaveTitleSeas);
  clearWater();
  director ??= createObserverScene(titleSeaShots);
  director.present({id,hour:titleSeaShots[id].hour,weather:0,phase:0});
  captionDeparture(id);
  byId('departure-weather').hidden=false;
}
async function nextSea() {
  if (bootRoot.dataset.boot!=='ready' || graphicsRecoveryMode || underway || Activity.survival!=='aboard' || Activity.fishing!=='off' || document.querySelector('dialog[open]')) return;
  const ids=Object.keys(titleSeaShots).filter(id=>id!==titleSea);
  if (!remaining.length) remaining=ids;
  const id=remaining.splice(Math.floor(random()*remaining.length),1)[0];
  const veil=byId('deck-veil'), cover=veil.animate([{opacity:0},{opacity:1}],{duration:700,easing:'ease-in',fill:'forwards'});
  fade=cover;
  await cover.finished.catch(()=>{});
  if (fade!==cover) return;
  arriveAtTitleSea(id);
  // Two drawn frames hide the cut and the first use of this water's materials.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if (fade!==cover) return;
    fade=veil.animate([{opacity:1},{opacity:0}],{duration:1100,easing:'ease-out'});
    cover.cancel();
  }));
}
function sailTitleSea(seconds) {
  const dt=Math.min(seconds,.12);
  director.tick(dt);
  Fish.update(dt,Weather.cur); Birds.update(dt,Weather.cur);
}
// Everything that acts on the player's boat calls this first.
function leaveTitleSeas() {
  const cut=fade;
  fade=null; cut?.cancel();
  if (!home) return;
  const {wood,boat,cam,x,z,wt,hour,hourTgt,ovr,preview,lead}=home;
  home=null; showTitleSea(null); captionDeparture(null);
  clearWater();
  Object.assign(Boat,boat,{waterShip:null,airRig:null});
  Waves.originX=x; Waves.originZ=z; S.wt=wt;
  Object.assign(Weather,{hour,hourTgt,ovr,lastSolarX:Weather.absX()});
  Object.assign(Weather.preview,preview);
  Weather.init();
  Object.assign(Weather.lead,lead);
  Islands.timer=0; Islands.update(0); WMap.build();
  if (wood) nearTreeMeshes(wood,true);
  Waves.aim(Weather.windBearing(Weather.cur.storm));
  advanceSeaState(0,Weather.cur,Waves.windAng,x,z); Waves.update(S.simT);
  Object.assign(Cam,cam,{first:true,ty:Boat.y});
  refreshDepartureWeather();
  byId('deck-veil').animate([{opacity:1},{opacity:0}],{duration:600,easing:'ease-out'});
}
function tourTitleSeas() {
  document.addEventListener('departurepassagechange',nextSea);
  // Controls and shortcuts read the boat, the camera and the sky, so they always find the berth.
  addEventListener('click',e=>{ if (e.target.closest?.('button:not(#departure-language)')) leaveTitleSeas(); },true);
  addEventListener('keydown',e=>{ if (!['Tab','Shift','Control','Alt','Meta'].includes(e.key)) leaveTitleSeas(); },true);
}

export { arriveAtTitleSea, leaveTitleSeas, sailTitleSea, titleSeaShots, tourTitleSeas };
