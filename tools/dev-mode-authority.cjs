'use strict';
const crypto=require('node:crypto');
const PATHS=Object.freeze({story:'/',free:'/?voyage=free',hardcore:'/?voyage=hardcore'});
const STOCK=Object.freeze({
 'free-mode':{from:'story',to:'free'},
 'hardcore-mode':{from:'story',to:'hardcore'},
 'continue-hardcore':{from:'story',to:'hardcore'}
});
const DENY=Object.freeze({ok:false});
const matches=(actual,expected)=>typeof actual==='string'&&Buffer.byteLength(actual)===Buffer.byteLength(expected)&&crypto.timingSafeEqual(Buffer.from(actual),Buffer.from(expected));
const acceptedPath=path=>Object.keys(PATHS).find(mode=>PATHS[mode]===path)??null;
function createModeAuthority({checkProcess,checkFirstDocument,now=()=>performance.now(),
 mint=()=>crypto.randomBytes(32).toString('hex')}={}){
 // All callbacks are installed by the private native driver, never a page, UI
 // command, URL, environment entitlement or imported account. Failing absent.
 if(typeof checkProcess!=='function'||typeof checkFirstDocument!=='function')throw Error('Native Dev proof mechanisms missing');
 let stopped=false, current=null,intent=null,waitingConfirmation=null,serial=0;
 const issued=new Set();
 const alive=()=>{try{return !stopped&&checkProcess()===true;}catch{return false;}};
 function stop(){
  stopped=true;current=null;intent=null;waitingConfirmation=null;issued.clear();
 }
 const describe=d=>Object.freeze({generation:d.generation,mode:d.mode,path:PATHS[d.mode],frame:d.frame});
 function noteIsolatedStockGesture(event){ // Only driver calls this after isolated-world CDP provenance validation.
  if(!alive()||!['verified','leaving'].includes(current?.phase)||event?.frame!==current.frame||
     event.document!==current.document||event.trusted!==true)return DENY;
  const t=now();
  if(event.id==='practice-return'){
   if(event.liveHud!==true||event.path!=='/'||!['free','hardcore'].includes(current.mode))return DENY;
   waitingConfirmation=null;intent={to:'story',expires:t+3500};
   return Object.freeze({ok:true,queued:true});
  }
  if(event.titleShown!==true)return DENY;
  if(event.id==='decision-cancel'){
   waitingConfirmation=null;intent=null;return Object.freeze({ok:true,queued:false});
  }
  if(event.id==='decision-accept'){
   if(!waitingConfirmation || t>waitingConfirmation.expires || !event.exactHardcoreDialog)return DENY;
   waitingConfirmation=null;intent={to:'hardcore',expires:t+3500};return Object.freeze({ok:true,queued:true});
  }
  const item=STOCK[event.id], from=item?.from;
  if(!item||!(Array.isArray(from)?from.includes(current.mode):from===current.mode))return DENY;
  intent=null;waitingConfirmation=null;
  if(event.id==='hardcore-mode'&&event.needsExistingHardcoreConfirmation===true){
    waitingConfirmation={expires:t+120000};
    return Object.freeze({ok:true,queued:false});
  }
  intent={to:item.to,expires:t+3500};
  return Object.freeze({ok:true,queued:true});
 }
 function canBeginTopDocument({path,frame,mainFrame,method}={}){
  if(!alive()||mainFrame!==true||method!=='GET'||typeof frame!=='string'||!frame)return false;
  const mode=acceptedPath(path);
  if(!mode)return false;
  if(!current)return serial===0&&mode==='story';
  return ['verified','leaving'].includes(current.phase)&&current.frame===frame&&
    intent?.to===mode&&now()<=intent.expires;
 }
 function beginTopDocument({path,frame,mainFrame,method}={}){
  if(!alive())return stop(),DENY;
  const mode=acceptedPath(path);
  if(mainFrame!==true)return DENY;
  // This transition invalidates old server lease/header before *any* new
  // navigation is allowed. Wrong top-frame navigation latches quarantine.
  const prior=current;
  const previousIntent=intent;
  current=null;intent=null;waitingConfirmation=null;
  if(method!=='GET'||!mode||typeof frame!=='string'||!frame||
    (prior?(!['verified','leaving'].includes(prior.phase)||prior.frame!==frame||mode!==previousIntent?.to||now()>previousIntent.expires):serial!==0||mode!=='story')){
    stop();return DENY;
  }
  let token;
  try{token=mint(Object.freeze({generation:serial+1,mode,frame,path:PATHS[mode]}));}catch{}
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||issued.has(token)){stop();return DENY;}
  issued.add(token);
  current={generation:++serial,mode,frame,document:null,lease:null,token,phase:'pending'};
  return Object.freeze({ok:true,...describe(current),token}); // Returned only inside Node driver.
 }
 function consumeDocumentRequest({token,path,method}={}){
  if(!alive())return stop(),DENY;
  if(current?.phase!=='pending'||method!=='GET'||PATHS[current.mode]!==path||!matches(token,current.token))return DENY;
  current.phase='served';return Object.freeze({ok:true,...describe(current)});
 }
 function verifyNativeDocument({generation,document,frame,seal}={}){
  if(!alive())return stop(),DENY;
  if(current?.generation!==generation||current.phase!=='served'||frame!==current.frame||
     typeof document!=='string'||!document){stop();return DENY;}
  try{if(checkFirstDocument({...describe(current),document,seal})!==true){stop();return DENY;}}
  catch{stop();return DENY;}
  current.document=document;current.phase='verified';
  return Object.freeze({ok:true,...describe(current)});
 }
 function suspendOldDocument({frame,document}={}){
  if(current?.phase==='verified'&&current.frame===frame&&current.document===document){
   current.phase='leaving';return true;
  }
  return false;
 }
 function permitHeartbeat(token){
  if(!alive())return stop(),false;
  return current?.phase==='verified'&&matches(token,current.token);
 }
 return Object.freeze({canBeginTopDocument,beginTopDocument,consumeDocumentRequest,verifyNativeDocument,suspendOldDocument,permitHeartbeat,noteIsolatedStockGesture,stop});
}
module.exports={PATHS,createModeAuthority};
