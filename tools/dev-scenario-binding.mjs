const DENIED=Object.freeze({ok:false,reason:'write-isolation-unverified'});
const blocked=()=>DENIED;
// This factory is called only by private compiled code. The trusted proof
// provider is lexical, not a UI command, URL, storage value or game global.
export function createScenarioBinding({prove=()=>false,connect,base,readActual,onExit,connectPlacement}){
  let active=null, closed=false;
  const valid=()=>{try{return !closed && prove()===true;}catch{return false;}};
  const revoke=()=>{
    if(closed)return;
    closed=true;
    const old=active;active=null;
    old?.placement?.close(); old?.editor?.close();
  };
  function leaseRead(){
    if(!valid()){revoke();return null;}
    return active?.lease??null;
  }
  function activate(event){
    if(event?.isTrusted!==true || !valid() || !base.canOpen() || active)return DENIED;
    const lease=Symbol(), slot={lease,editor:null};
    active=slot;
    try{
      const editor=connect({lease,writableSession:leaseRead});
      if(!editor || leaseRead()!==lease){editor?.close();revoke();return DENIED;}
      slot.editor=editor;
      slot.placement=connectPlacement?.(()=>leaseRead()===lease);
      return Object.freeze({ok:true,applied:false});
    }catch{revoke();return DENIED;}
  }
  function view(){
    const current=active;
    if(!current?.editor || leaseRead()!==current.lease)return null;
    const s=current.editor.preview();
    if(!s.ok)return null;
    let effective=null;
    try{effective=readActual?.()??null;}catch{}
    if(leaseRead()!==current.lease)return null;
    const r=current.editor.preview({lease:current.lease,revision:s.view.revision,effective});
    return r.ok?r.view:null;
  }
  function run(method,...args){
    if(!base.canOpen() || !active?.editor || !leaseRead())return DENIED;
    const result=active.editor[method](...args);
    if(!result.ok)return result;
    return Object.freeze({...result,view:view()});
  }
  const adapter=Object.freeze({
    canOpen:base.canOpen,
    getState(){
      const stock=base.getState(), measured=view();
      return Object.freeze({...stock,active:measured!==null,editable:measured!==null,canPick:false,chartPicking:false,
        selectedPosition:null,...(measured && active?.placement?.state()),view:measured,...(active?{windSpeed:null,windFrom:null}:{})});
    },
    subscribe:base.subscribe,
    apply:patch=>run('apply',patch),
    restoreNatural:()=>run('restoreNatural'),
    armChartPick:()=>base.canOpen() && leaseRead() && active?.placement ? active.placement.armChartPick() : blocked(),
    searchNearby(event){
      if(event?.isTrusted!==true || !base.canOpen() || !leaseRead() || !active?.placement)return blocked();
      return active.placement.searchNearby();
    },
    chooseNearby(event,point,use){
      if(event?.isTrusted!==true || !base.canOpen() || !leaseRead() || !active?.placement)return blocked();
      return active.placement.chooseNearby(point,use);
    },
    placeSelected(){
      if(!base.canOpen() || !leaseRead() || !active?.placement)return blocked();
      return active.placement.placeSelected().then(result=>result?.ok ? {...result,view:view()} : result);
    },
    leaveTest(){
      if(!active?.editor || !leaseRead() || !base.canOpen())return DENIED;
      revoke(); // Deny old store/frames before leaving the disposable realm.
      try{onExit();}catch{}
      return Object.freeze({ok:true,applied:true,view:null,ended:true});
    }
  });
  return Object.freeze({adapter,activate,revoke,canActivate:()=>valid()&&!active&&base.canOpen()});
}
