import { helmReadoutText } from '../navigation/text.js';
import { byId, setReadout, setReadoutAttribute } from './dom.js';

// Settings pauses sailing frames; relabel the numbers already on screen.
let lastReading;
export function localizeHelmReadout() {
  if (!lastReading) return;
  const readout=byId('helm-read');
  setReadout(readout,helmReadoutText(lastReading));
  setReadoutAttribute(readout,'lang',document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en');
}

export function showHelmReadout(rudder,percent,order) {
  lastReading={rudder,percent,order};
  localizeHelmReadout();
}
