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
