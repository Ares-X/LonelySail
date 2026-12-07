import { WeatherSurvey } from './weather-survey.js';
import { OffshoreMail } from './offshore-mail.js';
import { createHarbourContracts } from './contract-catalog.js';

// Register harbour commissions here. Their station, save section, chart marks and
// voyage hooks travel together. Preserve section names when changing existing content.
const HarbourContracts=createHarbourContracts([OffshoreMail,WeatherSurvey]);

export { HarbourContracts };
