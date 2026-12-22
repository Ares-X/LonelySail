// Free sailing: any hull, any weather and hour, and a passage straight to a mark on the chart.
import { byId, toast } from '../ui/dom.js';
import { t } from '../i18n/language.js';
import { voyageSlot } from '../storage/keys.js';
import { Chart } from '../navigation/chart.js';
import { ChartSurvey } from '../navigation/chart-survey.js';
import { Globe } from '../world/geography.js';
import { Islands } from '../world/coastlines.js';
import { OVR, Weather } from '../world/weather.js';
import { Boat } from '../vessels/boat-state.js';
import { VoyageSurvival } from './survival.js';

// Harbours and landmarks stand on the shore: arrive in the nearest deep water, facing them.
function openWater({x,z}) {
  for (let radius=0; radius<=1200; radius+=60) for (let i=0; i<16; i++) {
    const angle=i*Math.PI/8, px=x+Math.sin(angle)*radius, pz=z+Math.cos(angle)*radius;
    if (Islands.chartDepth(px,pz)<=-4 && Globe.clearLeg(px,pz,px,pz))
      return {x:px,z:pz,heading:radius ? Math.atan2(x-px,z-pz) : Boat.heading};
  }
  return null;
}
async function teleport() {
  const mark=Chart.target, spot=mark && openWater(mark);
  if (!spot) { toast(t('settings','freeTeleportNoWater')); return; }
  try { await VoyageSurvival.relocate(spot); toast(t('settings','freeTeleportArrived',{place:ChartSurvey.name(mark)})); }
  catch (error) { toast(error.message); }
}

const clock=hour=>String(Math.floor(hour)).padStart(2,'0')+':'+String(Math.floor(hour%1*60)).padStart(2,'0');

export function initFreeSail() {
  if (voyageSlot!=='free') return;
  const panel=byId('free-sail'), weather=byId('free-weather'), hour=byId('free-hour'), pause=byId('free-pause');
  OVR.forEach(({labelKey},i)=>{
    const option=new Option(t('settings',labelKey),i);
    option.dataset.weatherLabel=labelKey;
    weather.add(option);
  });
  const showHour=()=>{byId('free-clock').textContent=clock(Number(hour.value));};
  byId('free-open').hidden=false;
  byId('free-open').onclick=()=>{
    weather.value=String(Weather.ovr); pause.checked=Weather.paused;
    hour.value=String(Math.floor(Weather.hour*2)/2); showHour();
    // A side sheet, not a modal: the sea behind it shows each change of weather and hour.
    panel.show(); weather.focus();
  };
  // Back to the helm: a focus ring left on the toolbar would follow the captain out to sea.
  panel.querySelector('.panel-close').onclick=()=>{panel.close(); document.activeElement?.blur();};
  panel.onkeydown=event=>{ if (event.key==='Escape') { event.preventDefault(); panel.close(); byId('free-open').focus(); } };
  weather.onchange=()=>Weather.setOverride(Number(weather.value));
  hour.oninput=()=>{Weather.hour=Number(hour.value); Weather.hourTgt=null; showHour();};
  pause.onchange=()=>{Weather.paused=pause.checked;};
  byId('free-fleet').onclick=()=>{panel.close(); byId('fleet-open').click();};
  byId('free-chart').onclick=()=>{panel.close(); byId('chart-open').click();};
  byId('chart-teleport').onclick=teleport;
}
