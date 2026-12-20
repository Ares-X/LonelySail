// Author-stage cue for the existing single performer specimen-case study.
// Does not change the timeline renderer, declare story state or register sound.
const cueNames=['touch','open','held','look','close','shut','release'];
const finite=x=>{
 if(!Number.isFinite(x))throw Error('Cue seconds must be finite');
 return x;
};
const bounded=(x,lo,hi)=>Math.max(lo,Math.min(finite(x),hi));
export function createEliCaseCue(api,{at=0}={}){
 finite(at);
 if(at<0||typeof api.eliSample!=='function'||typeof api.drawEli!=='function')throw Error('Invalid cue start or source actor');
 const duration=finite(api.duration),order=cueNames.map(name=>finite(api.action?.[name]));
 const times=[0,...order,duration],absolute=times.map(t=>t+at);
 if(!absolute.every(Number.isFinite)||absolute.some((t,i)=>i>0&&(t<=absolute[i-1]||times[i]<=times[i-1])))
   throw Error('Invalid or unrepresentable case cue marks');
 const [touch,open,held,look,close,shut,release]=order;
 const schedule=Object.freeze({start:at,end:at+duration,duration,
   ...Object.fromEntries(cueNames.map((name,i)=>[name,absolute[i+1]]))});
 const marks=Object.freeze(cueNames.map((name,i)=>Object.freeze({name,t:order[i],at:absolute[i+1]})));
 // Verified old author score: length in seconds plus registered sound
 // beats. This local cue deliberately has no beats and no host registration.
 const authorScore=Object.freeze({eli_inspect_specimen:Object.freeze({length:duration,beats:Object.freeze([])})});

 function offset(absoluteTime){
  const t=bounded(absoluteTime,at,schedule.end),i=absolute.indexOf(t);
  return i>=0?times[i]:t-at;
 }
 function phase(t){
  return t===0?'ready':t<touch?'reach':t<open?'take-weight':t<held?'raise':
   t<look?'held':t<close?'inspect':t<shut?'lower':t<release?'seated':t<duration?'return':'settled';
 }
 function view(t,{yaw}={}){
  const pose=api.eliSample(t,{yaw});
  return {local:t,absolute:t+at,phase:phase(t),pose,caseSupport:'table',
   rightOnHandle:pose.engaged,lidAngle:pose.angle};
 }
 function sample(t,options){return view(offset(t),options);}
 function draw(canvas,t,options={}){
  const result=sample(t,options);
  api.drawEli(canvas,result.local,options);
  return result;
 }
 function session(options={}){
  let local=0,mode='live',recoveringFrom=undefined,elapsed=0;
  const crossed=new Set();
  function state(markers=[]){return {mode,elapsed,recoveryDuration:recoveringFrom?.duration??0,frame:view(local,options),markers};}
  return {
   state:()=>state(),
   draw(canvas,extra={}){api.drawEli(canvas,local,{...extra,...options});return state();},
   seek(t){
    if(mode==='live')local=offset(t);
    return state(); // scrubbing changes only the local pose
   },
   advance(t){
    if(mode!=='live')return state();
    const next=offset(t);
    if(next<local)throw Error('Backwards edits must use seek');
    const emitted=marks.filter(m=>local<m.t&&m.t<=next&&!crossed.has(m.name));
    for(const m of emitted)crossed.add(m.name);
    local=next;
    return state(emitted); // editor markers, never project/audio events
   },
   cancel(){
    if(mode!=='live')return state();
    // If it is still closed, retrace the actual hand approach.
    // Once lifting has begun, finish along the one existing, continuous
    // 4.28 s path. No jumping ahead to a closed case / detached hand.
    const to=local<=open?0:duration;
    recoveringFrom={from:local,to,duration:Math.abs(to-local)};
    mode=recoveringFrom.duration===0?'settled':'recovering';
    return state();
   },
   recover(t){
    if(mode!=='recovering')return state();
    const next=bounded(t,0,recoveringFrom.duration);
    if(next<elapsed)throw Error('Recovery time must not move backwards');
    elapsed=next;
    const {from,to,duration:span}=recoveringFrom;
    if(next===span){local=to; mode='settled';}
    else local=from+(to>from?next:-next);
    return state(); // no newly crossed markers during recovery
   },
   replay(){
    local=0;elapsed=0;mode='live';recoveringFrom=undefined;crossed.clear();
    return state();
   }
  };
 }
 return {authorScore,schedule,marks,sample,draw,session};
}
