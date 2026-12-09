import { isVoyagePreview } from '../voyage/catalog.js';

export function voyageProgressPrefix() {
  return isVoyagePreview()?'lone-sail.preview.':'lone-sail.';
}

export function readLocal(key, fallback = null) {
  try { const value = localStorage.getItem(key); return value === null ? fallback : value; }
  catch { return fallback; }
}

export function writeLocal(key, value) {
  try { localStorage.setItem(key, value); return true; }
  catch { return false; }
}

export function removeLocal(key) {
  try { localStorage.removeItem(key); return true; }
  catch { return false; }
}

// Text written by another tab, an older build or a hand-edited profile.
export function parseJSON(text, fallback = null) {
  if (text === null) return fallback;
  try { return JSON.parse(text); }
  catch { return fallback; }
}

export const readLocalJSON = (key, fallback = null) => parseJSON(readLocal(key), fallback);

export function localKeys(prefix) {
  try { return Object.keys(localStorage).filter(key => key.startsWith(prefix)).sort(); }
  catch { return []; }
}

// The history entry is this tab's last-resort store; a file:// page can refuse it.
export function replaceHistory(state, url) {
  try { history.replaceState(state, '', url); return true; }
  catch { return false; }
}

export function readSession(key, fallback = null) {
  try { const value = sessionStorage.getItem(key); return value === null ? fallback : value; }
  catch { return fallback; }
}

export function writeSession(key, value) {
  try { sessionStorage.setItem(key, value); return true; }
  catch { return false; }
}

export function removeSession(key) {
  try { sessionStorage.removeItem(key); return true; }
  catch { return false; }
}
