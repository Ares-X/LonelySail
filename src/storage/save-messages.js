const messages={
  zh:{
    version:'这个版本读不了旧存档。',
    unreadable:'这份存档无法读取。',
    restart:'开始新游戏会替换这份存档，其他模式的进度不变。',
    start:'开始新游戏'
  },
  en:{
    version:'This version cannot read older saves.',
    unreadable:'This save cannot be read.',
    restart:'Starting a new game will replace this save. Progress in other modes will not change.',
    start:'Start a new game'
  },
  ja:{
    version:'このバージョンでは古いセーブデータを読み込めません。',
    unreadable:'このセーブデータを読み込めません。',
    restart:'新しく始めるとこのセーブデータが置き換わります。他のモードの進行状況は変わりません。',
    start:'新しく始める'
  }
};

export function saveMessage(key,language=globalThis.navigator?.language) {
  return (messages[language?.split('-')[0]] ?? messages.zh)[key];
}

export class SaveVersionError extends Error {
  constructor() { super(saveMessage('version')); }
}
