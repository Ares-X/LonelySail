// The harbour the ship lies in, if any: a position test, so gameplay can ask it without the port office.
import { harbourNear } from '../world/geography.js';
import { Weather } from '../world/weather.js';

function harbourAt() {
  return harbourNear(Weather.absX(),Weather.absZ());
}
function requireHarbour(id) {
  const port=harbourAt();
  if (!port || port.id!==id) throw Object.assign(Error('Return to the original port.'),{code:'wrong-harbor'});
  return port;
}

export { harbourAt, requireHarbour };
