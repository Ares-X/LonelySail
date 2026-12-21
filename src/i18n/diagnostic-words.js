import en from './diagnostic-words.en.js';
import zh from './diagnostic-words.zh.js';

export function diagnosticWord(key,values,language='zh') {
  const word=(language==='en'?en:zh)[key];
  return values ? word.replace(/\{(\w+)\}/g,(_,name)=>values[name]) : word;
}
