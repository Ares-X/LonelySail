import { showError } from './cover-state.js';

const voyageStop=new AbortController();
const voyageStopSignal=voyageStop.signal;
let runtimeHalted = false;
function haltVoyage(message, cause, retry) {
  runtimeHalted = true;
  voyageStop.abort();
  showError(message, cause, retry);
}

export { haltVoyage, runtimeHalted, voyageStopSignal };
