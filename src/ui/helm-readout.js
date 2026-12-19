import { helmReadoutText, trimReadoutText } from '../navigation/text.js';
import { byId, setReadout, setReadoutAttribute } from './dom.js';

// Settings pauses sailing frames; relabel the numbers already on screen.
let lastReading, lastTrim;
function writeReading(id,text) {
  const readout=byId(id);
  setReadout(readout,text);
  setReadoutAttribute(readout,'lang',document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en');
}

export function localizeHelmReadout() {
  if (lastReading) writeReading('helm-read',helmReadoutText(lastReading));
  if (lastTrim) writeReading('trim-read',trimReadoutText(lastTrim));
}

export function showHelmReadout(rudder,percent,order) {
  lastReading={rudder,percent,order};
  writeReading('helm-read',helmReadoutText(lastReading));
}

export function showTrimReadout(key,reach,side) {
  lastTrim={key,reach,side};
  writeReading('trim-read',trimReadoutText(lastTrim));
}
