const byId = id => document.getElementById(id);
function setReadout(el, text) {
  if (el.textContent !== text) el.textContent = text;
}
function setReadoutAttribute(el, name, value) {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}
// UI.update runs the clock down and fades the line.
// Kinds: '' note, 'success', 'warn' (an action was refused), 'danger' (loss or failure), 'landmark'.
const toastClock = {left: 0};
const toastHold = {warn: 3.6, danger: 5};
function showToast(c,kind) {
  c.style.opacity=1;
  c.setAttribute('role',kind==='danger'?'alert':'status');
  toastClock.left=toastHold[kind] ?? 2.4;
}
function toast(s,kind='') {
  const c=byId('toast'); c.dataset.kind=kind; c.textContent=s;
  showToast(c,kind);
}
export function localizedToast(s,lang,kind='') {
  const c=byId('toast'), text=document.createElement('span');
  text.lang=lang; text.textContent=s;
  c.dataset.kind=kind; c.replaceChildren(text);
  showToast(c,kind);
}
function deckToolsOpen() {
  const menu=byId('deck-tools');
  return menu.hasAttribute('popover') ? menu.matches(':popover-open') : menu.classList.contains('menu-open');
}
function closeDeckTools() {
  const menu=byId('deck-tools');
  if (menu.hasAttribute('popover')) menu.hidePopover?.();
  else {
    menu.classList.remove('menu-open');
    byId('deck-tools-toggle').setAttribute('aria-expanded','false');
  }
}
function confirmAction(title,message,accept) {
  const dialog=byId('decision');
  byId('decision-title').textContent=title;
  byId('decision-message').textContent=message;
  byId('decision-accept').textContent=accept;
  dialog.returnValue='';
  dialog.showModal();
  return new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue==='accept'),{once:true}));
}
function officeIcon(name) {
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg'), use=document.createElementNS(ns,'use');
  svg.setAttribute('class','office-icon'); svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true'); svg.setAttribute('focusable','false');
  use.setAttribute('href','#pi-'+name); svg.append(use);
  return svg;
}

export { byId, closeDeckTools, confirmAction, deckToolsOpen, officeIcon, setReadout, setReadoutAttribute, toast, toastClock };

// Content that changed in place settles in, matching the panel entrances in hud.css.
export function settle(element) {
  if (calmInterface()) return;
  element.animate([{opacity:0,translate:'0 4px'},{opacity:1,translate:'0 0'}],{duration:180,easing:'cubic-bezier(.22,.8,.24,1)'});
}

// The player can calm the interface in settings; the system preference calms it too.
export function calmInterface() {
  return document.documentElement.dataset.motion==='calm' || matchMedia('(prefers-reduced-motion:reduce)').matches;
}
