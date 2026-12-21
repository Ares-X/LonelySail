import { Activity } from '../voyage/activity.js';
import { getDeparturePassage } from './cover-state.js';
import { byId } from '../ui/dom.js';
import { QS, fromRlyeh, isVoyagePreview } from '../voyage/catalog.js';

import { NATURAL_PREVIEW, Weather } from '../world/weather.js';
import { Cam } from '../voyage/camera.js';
import { Storm } from '../world/storm.js';
import { lerp, smooth } from '../core/math.js';
import { underway } from '../voyage/state.js';

let harbourPassage=null;
// The distant water the start page is showing, or null at the player's own berth.
let titleSea=null, leaveTitleSea;

function showTitleSea(id,leave) { titleSea=id; leaveTitleSea=leave; }

function isDeparturePreview() {
  return !!harbourPassage && !titleSea && !underway && Activity.survival==='aboard';
}
function refreshDepartureWeather() {
  byId('departure-weather').hidden=!isDeparturePreview();
}
function finishDeparturePreview(restoring=false) {
  leaveTitleSea?.();
  if (!harbourPassage) return false;
  harbourPassage=null;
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
  return true;
}
function departureSailArea(wind) {
  return lerp(.8,.42,smooth(9,19,wind));
}

function beginDeparturePreview(resumeVoyage,companionDeparture) {
  // Saved voyages, shared destinations and invitations keep their own sky and position.
  harbourPassage=!underway && !resumeVoyage && !fromRlyeh && !companionDeparture &&
    !isVoyagePreview() && !QS.has('mark') && !location.hash ? getDeparturePassage() : null;
  return harbourPassage;
}

export {
  beginDeparturePreview, departureSailArea, finishDeparturePreview,
  isDeparturePreview, refreshDepartureWeather, showTitleSea, titleSea
};
