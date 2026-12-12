import { Activity } from '../voyage/activity.js';
import { getDeparturePassage, stopDeparturePassages } from './cover-state.js';
import { byId } from '../ui/dom.js';
import { QS, fromRlyeh, isVoyagePreview } from '../voyage/catalog.js';

import { NATURAL_PREVIEW, OVR, Weather } from '../world/weather.js';
import { Cam } from '../voyage/camera.js';
import { Storm } from '../world/trail-and-storm.js';
import { lerp, smooth } from '../core/math.js';
import { underway } from '../voyage/state.js';

let harbourPassage=null, harbourLight=null;

function isDeparturePreview() {
  return !!harbourPassage && !underway && Activity.survival==='aboard';
}
function refreshDepartureWeather() {
  byId('departure-weather').hidden=!isDeparturePreview();
}
function finishDeparturePreview(restoring=false) {
  if (!harbourPassage) return;
  stopDeparturePassages();
  document.removeEventListener('departurepassagechange',changePassage);
  harbourPassage=null; harbourLight=null;
  byId('departure-weather').hidden=true;
  Weather.setOverride(-1);
  byId('weather-mode').value='-1';
  if (restoring) {
    Object.assign(Weather.preview,NATURAL_PREVIEW);
    Object.assign(Weather.lead,NATURAL_PREVIEW);
    Storm.strike=null; Storm.flash=0;
    Cam.departureFraming=0; Cam.dist=16; Cam.pitch=.1;
    Cam.yawRest=Cam.yawOff=.45;
  }
}
function changePassage() {
  if (!isDeparturePreview()) return;
  harbourPassage=getDeparturePassage();
  // Use the shorter arc across midnight and start from the actual light on deck.
  const distance=(harbourPassage.hour-Weather.hour+36)%24-12;
  harbourLight={from:Weather.hour,distance,elapsed:0};
  Weather.setOverride(OVR.findIndex(p=>p.name===harbourPassage.weather));
  byId('weather-mode').value=String(Weather.ovr);
  Storm.departureTimer=2.3;
}
function advanceDepartureLight(dt) {
  if (!harbourLight) return;
  harbourLight.elapsed+=dt;
  const blend=smooth(0,2.4,harbourLight.elapsed);
  Weather.hour=(harbourLight.from+harbourLight.distance*blend+24)%24;
  if (blend===1) harbourLight=null;
}

function departureSailArea(wind) {
  return lerp(.8,.42,smooth(9,19,wind));
}

function beginDeparturePreview(resumeVoyage,companionDeparture,storyRain) {
  // Saved voyages, shared destinations and invitations keep their own sky and position.
  harbourPassage=!underway && !resumeVoyage && !fromRlyeh && !companionDeparture &&
    !storyRain && !isVoyagePreview() && !QS.has('mark') && !location.hash ? getDeparturePassage() : null;
  if (harbourPassage) document.addEventListener('departurepassagechange',changePassage);
  else stopDeparturePassages();
  return harbourPassage;
}

export {
  advanceDepartureLight, beginDeparturePreview, departureSailArea, finishDeparturePreview,
  isDeparturePreview, refreshDepartureWeather
};
