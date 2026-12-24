import enSettings, {name as en} from './settings.en.js';
import zhSettings, {name as zh} from './settings.zh.js';
import enLighthouses from './lighthouses.en.js';
import zhLighthouses from './lighthouses.zh.js';
import enStorage from './storage.en.js';
import zhStorage from './storage.zh.js';
import enCommunity from './community.en.js';
import zhCommunity from './community.zh.js';
import enCamping from './camping.en.js';
import zhCamping from './camping.zh.js';
import enJournal from './journal.en.js';
import zhJournal from './journal.zh.js';
import enPage from './page.en.js';
import zhPage from './page.zh.js';
import enNavigation from './navigation.en.js';
import zhNavigation from './navigation.zh.js';
import enFishSales from './fish-sales.en.js';
import zhFishSales from './fish-sales.zh.js';
import enWeatherSurvey from './weather-survey.en.js';
import zhWeatherSurvey from './weather-survey.zh.js';
import enTowers from './towers.en.js';
import zhTowers from './towers.zh.js';
import enProvisions from './provisions.en.js';
import zhProvisions from './provisions.zh.js';
import enPortOffice from './port-office.en.js';
import zhPortOffice from './port-office.zh.js';
import enCabinNotebook from './cabin-notebook.en.js';
import zhCabinNotebook from './cabin-notebook.zh.js';
import enSwimRescue from './swim-rescue.en.js';
import zhSwimRescue from './swim-rescue.zh.js';
import enFleet from './fleet.en.js';
import zhFleet from './fleet.zh.js';
import enShipFittings from './ship-fittings.en.js';
import zhShipFittings from './ship-fittings.zh.js';
import enShipHistory from './ship-history.en.js';
import zhShipHistory from './ship-history.zh.js';
import enOldWrecks from './old-wrecks.en.js';
import zhOldWrecks from './old-wrecks.zh.js';
import enDeckStations from './deck-stations.en.js';
import zhDeckStations from './deck-stations.zh.js';
import enSeaSights from './sea-sights.en.js';
import zhSeaSights from './sea-sights.zh.js';
import enVoyageWarning from './voyage-warning.en.js';
import zhVoyageWarning from './voyage-warning.zh.js';

const messages = {
  en:{settings:enSettings, lighthouses:enLighthouses, towers:enTowers, storage:enStorage, community:enCommunity, camping:enCamping, journal:enJournal, page:enPage, navigation:enNavigation, 'fish-sales':enFishSales, 'weather-survey':enWeatherSurvey, provisions:enProvisions, 'port-office':enPortOffice, 'cabin-notebook':enCabinNotebook, 'swim-rescue':enSwimRescue, 'deck-stations':enDeckStations},
  zh:{settings:zhSettings, lighthouses:zhLighthouses, towers:zhTowers, storage:zhStorage, community:zhCommunity, camping:zhCamping, journal:zhJournal, page:zhPage, navigation:zhNavigation, 'fish-sales':zhFishSales, 'weather-survey':zhWeatherSurvey, provisions:zhProvisions, 'port-office':zhPortOffice, 'cabin-notebook':zhCabinNotebook, 'swim-rescue':zhSwimRescue, 'deck-stations':zhDeckStations}
};
messages.en.fleet = enFleet;
messages.zh.fleet = zhFleet;
messages.en['ship-fittings'] = enShipFittings;
messages.zh['ship-fittings'] = zhShipFittings;
messages.en['ship-history'] = enShipHistory;
messages.zh['ship-history'] = zhShipHistory;
messages.en['old-wrecks'] = enOldWrecks;
messages.zh['old-wrecks'] = zhOldWrecks;
messages.en['sea-sights'] = enSeaSights;
messages.zh['sea-sights'] = zhSeaSights;
messages.en['voyage-warning'] = enVoyageWarning;
messages.zh['voyage-warning'] = zhVoyageWarning;
const names = {en,zh};
let locale = 'en';

export {preferredLanguage} from './locale-choice.js';

export function languageName(language) {
  return language==='zh' && locale==='en' ? t('page','simplifiedChinese') : names[language];
}

// A reader who cannot read the current language still knows this name.
export function nativeLanguageName(language) {
  return names[language];
}

export function setLanguage(language) {
  locale = language;
}

export function t(module, key, values) {
  const text=messages[locale][module][key];
  return values ? text.replace(/\{(\w+)\}/g,(_,name)=>values[name]) : text;
}
