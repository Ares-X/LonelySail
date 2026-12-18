'use strict';
const crypto=require('node:crypto'),assert=require('node:assert/strict');
function installStockGestureObserver(name){
 const send=globalThis[name];if(typeof send!=='function')throw Error('Missing private mode observer');
 function visibleHudLink(node,event){
  if(node.closest('[hidden],[inert]') || typeof node.checkVisibility!=='function' ||
     !node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true,contentVisibilityAuto:true}))return false;
  const inViewport=[...node.getClientRects()].some(r=>r.width>0&&r.height>0&&
    r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight);
  if(!inViewport)return false;
  if(event.detail===0)return document.activeElement===node;
  return !!node.contains(document.elementFromPoint(event.clientX,event.clientY));
 }
 addEventListener('click',event=>{
  if(!event.isTrusted || !(event.target instanceof Element))return;
  const button=event.target.closest('#free-mode,#hardcore-mode,#continue-hardcore,#practice-return,#decision-accept,#decision button[value=cancel]');
  if(!button || !button.getClientRects().length || button.hidden || button.disabled)return;
  const id=button.id || 'decision-cancel';
  const underway=document.documentElement.hasAttribute('data-underway');
  if(id==='practice-return'){
   // Original b467 live HUD link is not a title-screen button.
   if(!underway || !(button instanceof HTMLAnchorElement) ||
      button!==document.querySelector('#actions a#practice-return[data-startup-text="backToStart"]') ||
      location.pathname!=='/' || location.hash ||
      !['?voyage=free','?voyage=hardcore'].includes(location.search) ||
      button.href!==location.origin+'/' || !visibleHudLink(button,event))return;
   send(JSON.stringify({id,trusted:true,liveHud:true,path:'/'}));
   return;
  }
  const title=document.querySelector('#departure');
  if(!title || title.hidden || !title.getClientRects().length || underway)return;
  const dialog=document.querySelector('#decision[open]');
  const exactHardcoreDialog=!!dialog && button===dialog.querySelector('#decision-accept') &&
    /^(Restart Hardcore|重新开始硬核模式)$/.test(dialog.querySelector('#decision-title')?.textContent.trim()??'');
  send(JSON.stringify({id,trusted:true,titleShown:true,exactHardcoreDialog,
    needsExistingHardcoreConfirmation:!!button.querySelector('[data-startup-text="eraseCaption"]')}));
 },true);
}
// Attach after the actual guarded player has replaced the wrapper document.
// A listener installed before document.open could be discarded or stale.
async function observeStockModeChoices({cdp,frame,document:documentId,authority,readLiveMain}){
 assert.equal(typeof readLiveMain,'function');
 const world='LonelySailDevModes_'+crypto.randomBytes(12).toString('hex');
 const binding='report_'+crypto.randomBytes(12).toString('hex');
 const isCurrent=()=>{
  try{const v=readLiveMain();return v.frame===frame&&v.document===documentId;}
  catch{return false;}
 };
 assert(isCurrent(),'Dev mode observer is not bound to current main document');
 await cdp.send('Runtime.enable');
 await cdp.send('Runtime.addBinding',{name:binding,executionContextName:world});
 const {executionContextId}=await cdp.send('Page.createIsolatedWorld',{frameId:frame,worldName:world});
 assert(Number.isInteger(executionContextId));
 let finished=false;
 const handler=ev=>{
  if(finished||ev.name!==binding||ev.executionContextId!==executionContextId||!isCurrent())return;
  let data;
  try{data=JSON.parse(ev.payload);}catch{return;}
  if(!data||typeof data.id!=='string'||data.trusted!==true)return;
  authority.noteIsolatedStockGesture({...data,frame,document:documentId});
 };
 const destroyed=ev=>{
  if(ev?.executionContextId===executionContextId){
    authority.suspendOldDocument({frame,document:documentId});
    dispose();
  }
 };
 const clear=()=>{
  authority.suspendOldDocument({frame,document:documentId});
  dispose();
 };
 function dispose(){
  if(finished)return;finished=true;
  cdp.off('Runtime.bindingCalled',handler);
  cdp.off('Runtime.executionContextDestroyed',destroyed);
  cdp.off('Runtime.executionContextsCleared',clear);
  void cdp.send('Runtime.removeBinding',{name:binding}).catch(()=>{});
 }
 cdp.on('Runtime.bindingCalled',handler);
 cdp.on('Runtime.executionContextDestroyed',destroyed);
 cdp.on('Runtime.executionContextsCleared',clear);
 const install=String(installStockGestureObserver);
 try{
  const status=await cdp.send('Runtime.evaluate',{contextId:executionContextId,expression:'('+install+')('+JSON.stringify(binding)+')',returnByValue:true});
  assert(!status.exceptionDetails&&isCurrent(),'Private mode observer installation failed');
  return Object.freeze({dispose});
 }catch(e){dispose();throw e;}
}
module.exports={observeStockModeChoices,installStockGestureObserver};