import enSettings, {name as en} from './settings.en.js';
import zhSettings, {name as zh} from './settings.zh.js';
import enLighthouses from './lighthouses.en.js';
import zhLighthouses from './lighthouses.zh.js';
import enStorage from './storage.en.js';
import zhStorage from './storage.zh.js';

const messages = {
  en:{settings:enSettings, lighthouses:enLighthouses, storage:enStorage},
  zh:{settings:zhSettings, lighthouses:zhLighthouses, storage:zhStorage}
};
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

export function t(module, key, values) {
  const text=messages[locale][module][key];
  return values ? text.replace(/\{(\w+)\}/g,(_,name)=>values[name]) : text;
}
