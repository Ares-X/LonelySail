// The harbour the ship lies in, if any: a position test, so gameplay can ask it without the port office.
import { HARBOURS, chartLeg } from '../world/geography.js';
import { Weather } from '../world/weather.js';

function harbourAt() {
  return HARBOURS.find(p=>chartLeg(Weather.absX(),Weather.absZ(),p.x,p.z).range<=p.radius) || null;
}
function requireHarbour(id) {
  const port=harbourAt();
  if (!port || port.id!==id) throw Error('回原来那座港再办。');
  return port;
}

export { harbourAt, requireHarbour };
