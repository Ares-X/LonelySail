import { byId } from './dom.js';

let panels;
export const voyagePausePanels = () => panels ??= [
  'wreck-report', 'port-office', 'shore-visit', 'help', 'fleet', 'home-bay-panel',
  'fish-book', 'galley', 'decision', 'mail-paper', 'sea-bottles'
].map(byId);
export const voyageChartPanel = () => byId('chart');

// The chart stays live while the passage pilot is sailing to a target.
export function modalPaused(passageTarget) {
  return (voyageChartPanel().open && !passageTarget) || voyagePausePanels().some(panel => panel.open);
}
