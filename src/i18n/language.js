import enSettings, {name as en} from './settings.en.js';
import zhSettings, {name as zh} from './settings.zh.js';
import enLighthouses from './lighthouses.en.js';
import zhLighthouses from './lighthouses.zh.js';

const messages = {en:{settings:enSettings, lighthouses:enLighthouses}, zh:{settings:zhSettings, lighthouses:zhLighthouses}};
const names = {en,zh};
let locale = 'en';

export function preferredLanguage(saved, browser) {
  return Object.hasOwn(messages,saved) ? saved : /^zh(?:-|$)/i.test(browser) ? 'zh' : 'en';
}

export function languageName(language) {
  return names[language];
}

export function setLanguage(language) {
  locale = language;
}

export function t(module, key) {
  return messages[locale][module][key];
}
