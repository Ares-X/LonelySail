import { isVoyagePreview } from '../voyage/catalog.js';

export function voyageProgressPrefix() {
  return isVoyagePreview()?'lone-sail.preview.':'lone-sail.';
}
