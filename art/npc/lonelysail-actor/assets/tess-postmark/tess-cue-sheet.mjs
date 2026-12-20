// A production cue sample, not story content or an Actor Desk plug-in.
// Existing V7 APIs are injected so the original actor, mesh, ink,
// bag, table, audio registration and renderer are all left alone.
const marks=Object.freeze([
 Object.freeze({name:'observe',at:.06,attack:.24,hold:.29,release:.37}),
 Object.freeze({name:'hesitate',at:.61,attack:.30,hold:.22,release:.38,weight:.89}),
 Object.freeze({name:'decide',at:1.14,attack:.27,hold:.45,release:.34,weight:.94}),
]);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const time=(v)=>{
 if(!Number.isFinite(v))throw Error('Cue time must be finite');
 return v;
};

export function createTessCue(api){
 const postmarkAt=1.65,handoffAt=postmarkAt+api.duration,end=handoffAt+api.handoffDuration;
 // V7's surface contact begins at the exact source cue time. Store the
 // absolute mark to avoid binary rounding creating a premature cue.
 const hit=api.stampContact(0,api.duration)[0],hitAt=postmarkAt+hit.t;
 const holdAt=handoffAt+.43,offerAt=handoffAt+api.bagContact.offer;
 const contactTimes=Object.values(api.bagContact);
 const local=(absolute,start,exact)=>exact.find(v=>absolute===start+v)??absolute-start;
 const contactNames=Object.keys(api.bagContact);
 const handMarks=Object.fromEntries(contactNames.map(k=>[k,handoffAt+api.bagContact[k]]));
 const schedule=Object.freeze({start:0,face:marks,postmarkAt,hitAt,handoffAt,holdAt,end,...handMarks});
 // Verified in the public author kit: seconds and [seconds, registered
 // sound name] tuples. This draft has no registered Tess sounds.
 const authorScore=Object.freeze({tess_dispatch:Object.freeze({length:end,beats:Object.freeze([])})});

 function sample(seconds,{yaw}={}){
  const t=clamp(time(seconds),0,end),face=api.tessFaceWeights(t,marks);
  const stage=t>=handoffAt?'handoff':'postmark';
  const offset=stage==='handoff'?local(t,handoffAt,contactTimes):Math.max(0,local(t,postmarkAt,[hit.t]));
  const pose=stage==='handoff'?api.handoffSample(offset,{fromPostmark:true,yaw}):api.guardSample(offset,{yaw});
  const ready=stage==='handoff';
  return {t,stage,phase:t<postmarkAt?'appraise':stage,offset,face,pose,stampCommitted:t>=hitAt,
   inkVisible:ready||pose.impressionVisible,
   offer:ready?(t>=handMarks.offer?(t>=handMarks.replace?'on-table':'retracting-without-transfer'):'on-actor-side'):'on-table',
   transfer:false};
 }
 function draw(canvas,seconds,options={}){
  const view=sample(seconds,options),opts={yaw:options.yaw,scene:options.scene,face:view.face};
  if(view.stage==='handoff')api.drawTessHandoff(canvas,view.offset,{...opts,fromPostmark:true});
  else api.drawTess(canvas,view.offset,opts);
  return view;
 }
 function requestTransfer(receiver){
  // No receiver exists in this single-performer authoring study. Even
  // a named token cannot assert a contact or mutate story/inventory.
  return {accepted:false,reason:receiver?'recipient-handoff-unimplemented':'recipient-required'};
 }

 function session({yaw}={}){
  let t=0,consumed=false,mode='live',plan,elapsed=0;
  const state=(events=[])=>({mode,elapsed,view:sample(t,{yaw}),events});
  return {
   state:()=>state(),
   seek(seconds){
    if(mode!=='live')return state();
    t=clamp(time(seconds),0,end);
    return state(); // no audio or contact dispatch on an editor seek
   },
   forward(seconds){
    if(mode!=='live')return state();
    const next=clamp(time(seconds),0,end);
    if(next<t)throw Error('Use seek for a backwards edit');
    const fire=!consumed&&t<hitAt&&next>=hitAt;
    if(fire)consumed=true;
    t=next;
    return state(fire?[{at:hitAt,cue:hit.cue,kind:'author-contact-only'}]:[]);
   },
   cancel(){
    if(mode!=='live')return state();
    const target=t<hitAt?0:t<holdAt?holdAt:t<offerAt?holdAt:end;
    plan={from:t,target,length:Math.abs(target-t)};
    mode=plan.length?'recovering':'settled';
    return state();
   },
   recover(sinceCancel){
    if(mode!=='recovering')return state();
    const next=Math.min(plan.length,time(sinceCancel));
    if(next<elapsed)throw Error('Cancellation clock must be monotonic');
    elapsed=next;
    if(next===plan.length){t=plan.target;mode='settled';}
    else t=plan.from+Math.sign(plan.target-plan.from)*next;
    return state(); // same support trajectory, no events during recovery
   },
   replay(){
    t=0;consumed=false;mode='live';elapsed=0;plan=undefined;
    return state(); // explicit fresh author preview, not a game reset
   },
  };
 }
 return {schedule,authorScore,sample,draw,requestTransfer,session};
}
