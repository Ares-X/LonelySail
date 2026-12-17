import enSettings, {name as en} from './settings.en.js';
import zhSettings, {name as zh} from './settings.zh.js';

const messages = {en:{settings:enSettings}, zh:{settings:zhSettings}};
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
