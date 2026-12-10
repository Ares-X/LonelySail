// A hardcore voyage has one life. The death is marked at once in localStorage, so closing
// the page cannot undo it, and the save is deleted before any ledger opens again.
import { localKeys, readLocal, removeLocal, slotPrefix, writeLocal } from './keys.js';

const prefix=slotPrefix('hardcore'), deadKey=prefix+'dead';

export const hardcoreDeathKey=deadKey;
export const markHardcoreDeath=()=>writeLocal(deadKey,String(Date.now()));

// IndexedDB runs requests for one database in order: a ledger opened after this call
// finds it already deleted. The marker stays until the deletion has finished.
export function buryHardcoreVoyage() {
  if (readLocal(deadKey)===null) return;
  for (const key of localKeys(prefix)) if (key!==deadKey) removeLocal(key);
  indexedDB.deleteDatabase(prefix+'harbour').onsuccess=()=>removeLocal(deadKey);
}
