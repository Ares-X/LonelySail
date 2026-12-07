import { departurePassage, departurePassages } from './cover-state.js';
import { byId } from '../ui/dom.js';
import { QS, fromRlyeh, isVoyagePreview } from '../voyage/catalog.js';
import { underway } from '../voyage/routes.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { NATURAL_PREVIEW, OVR, Weather } from '../world/weather.js';
import { Cam } from '../voyage/camera.js';
import { scenePresented } from './frame-loop.js';

let harbourPassage=null;

function isDeparturePreview() {
  return !!harbourPassage && !underway && VoyageSurvival.phase==='aboard';
}
function refreshDepartureWeather() {
  const button=byId('departure-weather');
  button.hidden=!isDeparturePreview() || !scenePresented;
  if (button.hidden) return;
  const {hour,weather}=harbourPassage;
  const period=hour<9?'清晨':hour<16?'午后':hour<19?'黄昏':'夜航';
  button.textContent=period+' · '+weather+'　↻';
  button.setAttribute('aria-label','当前为'+period+weather+'，切换首屏的天气与时段');
}
function finishDeparturePreview(restoring=false) {
  if (!harbourPassage) return;
  harbourPassage=null;
  byId('departure-weather').hidden=true;
  Weather.setOverride(-1);
  byId('weather-mode').value='-1';
  if (restoring) {
    Object.assign(Weather.preview,NATURAL_PREVIEW);
    Object.assign(Weather.lead,NATURAL_PREVIEW);
    Cam.departureFraming=0; Cam.dist=16; Cam.pitch=.1;
    Cam.yawRest=Cam.yawOff=.45;
  }
}
function beginDeparturePreview(resumeVoyage,companionDeparture) {
  // Shared bearings, invitations and recovered boats retain their original starting position.
  harbourPassage=!underway && !resumeVoyage && !fromRlyeh && !companionDeparture &&
    !isVoyagePreview() && !QS.has('mark') && !location.hash ? departurePassage : null;
  byId('departure-weather').onclick=()=>{
    if (!isDeparturePreview()) return;
    harbourPassage=departurePassages[(departurePassages.indexOf(harbourPassage)+1)%departurePassages.length];
    Weather.hour=harbourPassage.hour;
    Weather.setOverride(OVR.findIndex(p=>p.name===harbourPassage.weather));
    byId('weather-mode').value=String(Weather.ovr);
    refreshDepartureWeather();
  };
  return harbourPassage;
}

export { beginDeparturePreview, finishDeparturePreview, isDeparturePreview, refreshDepartureWeather };
