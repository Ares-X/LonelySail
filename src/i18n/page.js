import { t } from './language.js';

export function applyPageText(root,tag) {
  const style=(root.ownerDocument ?? root).documentElement?.style;
  for (const kind of ['Success','Notice','Danger'])
    style?.setProperty('--toast-'+kind.toLowerCase(),JSON.stringify(t('page','toast'+kind)));
  for (const node of root.querySelectorAll('[data-page-copy],[data-page-aria],[data-page-title],[data-page-placeholder]')) {
    const {pageCopy,pageAria,pageTitle,pagePlaceholder}=node.dataset;
    node.lang=tag;
    if (pageCopy) {
      // Controls may also contain an icon, an input, a shortcut or live text.
      // Replace just the annotated element's own static text node.
      const text=Array.from(node.childNodes).find(child=>child.nodeType===3 && child.nodeValue.trim());
      text.nodeValue=text.nodeValue.replace(/^(\s*)[\s\S]*?(\s*)$/u,(_,before,after)=>before+t('page',pageCopy)+after);
    }
    if (pageAria) node.setAttribute('aria-label',t('page',pageAria));
    if (pageTitle) node.title=t('page',pageTitle);
    if (pagePlaceholder) node.placeholder=t('page',pagePlaceholder);
  }
}

export function addWeatherPresets(select,presets,create=(label,value)=>new Option(label,value)) {
  presets.forEach(({labelKey},i)=>{
    const option=create(t('settings',labelKey),i);
    option.dataset.weatherLabel=labelKey;
    select.add(option);
  });
}
export function localizeWeatherPresets(select,tag) {
  select.lang=tag;
  for (const option of select.options) {
    if (!option.dataset.weatherLabel) continue;
    option.textContent=t('settings',option.dataset.weatherLabel);
  }
}
