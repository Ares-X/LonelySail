import { showError } from './cover-state.js';

const voyageStop=new AbortController();
const voyageStopSignal=voyageStop.signal;
let runtimeHalted = false;
function haltVoyage(message, details, retry) {
  runtimeHalted = true;
  voyageStop.abort();
  showError(message, details, retry);
}

export { haltVoyage, runtimeHalted, voyageStopSignal };
