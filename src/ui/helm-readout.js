import { helmReadoutText, rigReadoutText, trimReadoutText } from '../navigation/text.js';
import { byId, setReadout, setReadoutAttribute } from './dom.js';

// Settings pauses sailing frames; relabel the numbers already on screen.
let lastReading, lastTrim, lastRig;
function writeReading(id,text) {
  const readout=byId(id);
  setReadout(readout,text);
  setReadoutAttribute(readout,'lang',document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en');
}

function writeRig() {
  const {gauge,mode,angles}=rigReadoutText(lastRig);
  setReadoutAttribute(byId('gauge'),'title',gauge);
  setReadout(byId('trim-mode'),mode);
  setReadout(byId('rig-read').lastElementChild,angles);
}

export function localizeHelmReadout() {
  if (lastReading) writeReading('helm-read',helmReadoutText(lastReading));
  if (lastTrim) writeReading('trim-read',trimReadoutText(lastTrim));
  if (lastRig) writeRig();
}

export function showHelmReadout(rudder,percent,order) {
  lastReading={rudder,percent,order};
  writeReading('helm-read',helmReadoutText(lastReading));
}

export function showTrimReadout(key,reach,side) {
  lastTrim={key,reach,side};
  writeReading('trim-read',trimReadoutText(lastTrim));
}

export function showRigReadout(auto,percent,square,angle,heel) {
  lastRig={auto,percent,square,angle,heel};
  writeRig();
}
