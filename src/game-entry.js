import {startVoyage} from './startup/voyage.js';
import {boardVoyage} from './startup/aboard.js';
import {initializeLanguageSettings} from './i18n/player-settings.js';

initializeLanguageSettings();
boardVoyage();
startVoyage();
