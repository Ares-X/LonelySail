import { harbourTrip } from './voyage-trips.js';

// The office opens with cargo, a meal, tackle and the boatyard. The other desks deal with
// skippers the quay has seen come back, so a first landfall is not a wall of ledgers.
const returnsNeeded={mail:1,longRoutes:1,trade:2,finance:2,'weather-survey':3};

// Business already on the books always keeps its desk.
const inHand={
  mail:account=>!!account.offshoreMail?.active || !!account.mailRelay?.active,
  'weather-survey':account=>!!account.weatherSurvey?.active,
  finance:({coins,finance,shipyard})=>coins<20 || finance.debt>0 || !!finance.share ||
    Object.values(shipyard).some(fit=>fit.policy)
};

export function deskOpen(account,desk) {
  return harbourTrip(account).count>=(returnsNeeded[desk] ?? 0) || !!inHand[desk]?.(account);
}

export const desksOpenedBy=returns=>Object.keys(returnsNeeded).filter(desk=>returnsNeeded[desk]===returns);
