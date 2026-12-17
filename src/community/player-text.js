import { t } from '../i18n/language.js';

export const communityText=key=>t('community',key);

export function applyCommunityText(panel) {
  for (const node of panel.querySelectorAll('[data-community-text]')) node.textContent=communityText(node.dataset.communityText);
  for (const node of panel.querySelectorAll('[data-community-aria]')) node.setAttribute('aria-label',communityText(node.dataset.communityAria));
}
