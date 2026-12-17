import { t } from '../i18n/language.js';

export const campText=(key,values)=>t('camping',key,values);

export function applyCampText(panel) {
  if (panel.dataset.campAria) panel.setAttribute('aria-label',campText(panel.dataset.campAria));
  for (const node of panel.querySelectorAll('[data-camp-text]')) node.textContent=campText(node.dataset.campText);
  for (const node of panel.querySelectorAll('[data-camp-aria]')) node.setAttribute('aria-label',campText(node.dataset.campAria));
}
