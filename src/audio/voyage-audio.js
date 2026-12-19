import { t } from '../i18n/language.js';
// Starting, resuming and syncing the voyage audio context. A click on any control may be the
// gesture that unlocks it, so gameplay modules call activateVoyageAudio before cueing a sound.
import { runtimeHalted } from '../startup/runtime-status.js';
import { bootRoot } from '../startup/cover-state.js';
import { byId } from '../ui/dom.js';
import { underway } from '../voyage/state.js';
import { Storm } from '../world/trail-and-storm.js';
import { Snd } from './soundscape.js';

function resumeVoyageAudio() {
  const ctx = Snd.ctx;
  if (!runtimeHalted && ctx && !document.hidden && ctx.state !== 'running' && ctx.state !== 'closed') {
    ctx.resume().catch(e => console.warn('audio resume', e));
  }
}

function syncVoyageAudio() {
  bootRoot.toggleAttribute('data-underway',underway);
  if (underway) {
    const hud=byId('hud');
    if (!hud.classList.contains('underway')) {
      hud.classList.add('underway');
      byId('sail-orders').prepend(byId('launch'));
    }
    const launch=byId('launch');
    launch.hidden = Snd.ctx?.state === 'running';
    if (!launch.hidden) { launch.textContent=t('page','turnOnSound'); launch.title=t('page','turnOnVoyageSound'); }
  }
  Storm.resumeThunder();
}

function applyVolume() {
  Snd.setVol(+byId('volM').value, +byId('volA').value);
  const music=byId('music-toggle');
  music.setAttribute('aria-pressed',String(Snd.musicOn));
}

function activateVoyageAudio(castOff=false) {
  if (runtimeHalted) return;
  try {
    if (!Snd.ready) {
      Snd.init();
      Snd.ctx.addEventListener('statechange', syncVoyageAudio);
    }
    resumeVoyageAudio(); applyVolume();
    if (castOff) Snd.castOff();
  } catch (e) { console.warn('audio',e); }
  syncVoyageAudio();
}

// A chart or letter can be the first gesture at the mooring.
function unfoldPaper(chart, binding) {
  if (!Snd.ready) activateVoyageAudio();
  Snd.unfoldPaper(chart, binding);
}

export { activateVoyageAudio, applyVolume, resumeVoyageAudio, syncVoyageAudio, unfoldPaper };
