import { t } from '../i18n/language.js';
import en from '../i18n/storage.en.js';
import zh from '../i18n/storage.zh.js';

// Existing save recovery has a Japanese fallback for a player who has not set the game language.
const japanese={
  version:'このバージョンでは古いセーブデータを読み込めません。',
  versionRecovery:'このバージョンで作成したバックアップを使うか、タイトル画面に戻って新しく始めてください。',
  unreadable:'このセーブデータを読み込めません。',
  restart:'新しく始めるとこのセーブデータが置き換わります。他のモードの進行状況は変わりません。',
  start:'新しく始める'
};

export function saveMessage(key,language) {
  if (language!==undefined) {
    const base=language?.split('-')[0];
    return (base==='ja' ? japanese : base==='en' ? en : zh)[key];
  }
  if (/^ja(?:-|$)/i.test(globalThis.navigator?.language)) {
    // Keep schema validation importable without booting the browser and its renderer.
    let saved;
    try { saved=globalThis.localStorage?.getItem('lone-sail.language'); }
    catch { saved=null; }
    if (saved!=='en' && saved!=='zh') return japanese[key];
  }
  return t('storage',key);
}

export class SaveVersionError extends Error {
  constructor() { super(saveMessage('version')); }
}
