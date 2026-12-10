// What each save slot holds, and how one is given up. A hardcore voyage has one life: its
// death is marked at once in localStorage, so closing the page cannot undo it, and the
// save is deleted before any ledger opens again.
import { localKeys, readLocal, removeLocal, slotPrefix, writeLocal } from './keys.js';

const hardcore=slotPrefix('hardcore'), deadKey=hardcore+'dead';

export const hardcoreDeathKey=deadKey;
export const markHardcoreDeath=()=>writeLocal(deadKey,String(Date.now()));

// IndexedDB runs requests for one database in order: a ledger opened after this call
// finds it already deleted. The marker stays until the deletion has finished.
export function buryHardcoreVoyage() {
  if (readLocal(deadKey)===null) return;
  for (const key of localKeys(hardcore)) if (key!==deadKey) removeLocal(key);
  indexedDB.deleteDatabase(hardcore+'harbour').onsuccess=()=>removeLocal(deadKey);
}

// A slot has a save once its captain's account has been written. Looking must not create one.
export async function hasSave(slot) {
  if (slot==='hardcore' && readLocal(deadKey)!==null) return false;
  const name=slotPrefix(slot)+'harbour';
  if (!(await indexedDB.databases()).some(db=>db.name===name)) return false;
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open(name);
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      if (!db.objectStoreNames.contains('accounts')) { db.close(); resolve(false); return; }
      const read=db.transaction('accounts').objectStore('accounts').count('captain');
      read.onsuccess=()=>{db.close(); resolve(read.result>0);};
      read.onerror=()=>{db.close(); reject(read.error);};
    };
  });
}
