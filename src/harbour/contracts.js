import { SpecialtyFreight } from './freight.js';
import { Provisions } from './provisions.js';
import { WeatherSurvey } from './weather-survey.js';
import { OffshoreMail } from './offshore-mail.js';
import { FogVoyage } from './fog-voyage.js';
import { MailRelay } from './mail-relay.js';
import { createHarbourContracts } from './contract-catalog.js';

// Register harbour commissions here. Their station, save section, chart marks and
// voyage hooks travel together. Preserve section names when changing existing content.
const HarbourContracts=createHarbourContracts(()=>[FogVoyage,MailRelay,OffshoreMail,WeatherSurvey,Provisions,SpecialtyFreight]);

export { HarbourContracts };
