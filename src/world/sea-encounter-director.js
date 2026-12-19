// The clock is seconds the player spends sailing, not wall time, render frames or the ship's hour.
const SAME_KIND_SECONDS = 600, FIRST_MIN = 50, FIRST_SPREAD = 19, BEAT_MIN = 164, BEAT_SPREAD = 41;
const RETRY_SECONDS = 12, CUE_SECONDS = 9, MAX_EVENT_SECONDS = 156;

function tryWeighted(kinds, sample, random, begin, last, now) {
  // One first meeting per watch. Retry a declined crossing on the next beat.
  const debut=kinds.find(k=>k.after && now>=k.after && !last.has(k.id));
  if(debut){
    const event=begin(debut.id,sample,(random()*0x100000000)>>>0);
    if(event)return {...event,debut:debut.id};
  }
  const pool = kinds.filter(kind => !kind.after && now - (last.get(kind.id) ?? -Infinity) >= SAME_KIND_SECONDS)
    .map(kind => ({kind, weight:kind.weight(sample)})).filter(x=>x.weight>0);
  while (pool.length) {
    let rank=random()*pool.reduce((sum, item)=>sum+item.weight,0);
    const i=pool.findIndex(item=>(rank-=item.weight)<0);
    const [{kind}]=pool.splice(i,1);
    const event=begin(kind.id, sample, (random()*0x100000000)>>>0);
    if(event) return {id:kind.id,...event};
  }
  return null;
}

export function makeSeaEncounterDirector(kinds, random, {begin, progress, finish}, saved) {
  let elapsed=saved?.elapsed ?? 0, examined=saved ? Math.floor(elapsed+1e-8) : -1, physicalAt=-1, active=null;
  let next=saved?.next ?? (FIRST_MIN+Math.floor(random()*FIRST_SPREAD));
  const last=new Map(saved?.last);
  function end() {
    if (!active) return;
    const prior=active; active=null;
    finish(prior);
  }
  function update(sailingSeconds, sample) {
    if (Number.isFinite(sailingSeconds) && sailingSeconds>0) elapsed+=sailingSeconds;
    else sailingSeconds=0;
    const now=Math.floor(elapsed+1e-8);
    const physicalSecond=Math.floor(sample.simT+1e-8);
    if(active && physicalSecond!==physicalAt) {
      physicalAt=physicalSecond;
      const age=now-active.started;
      if(age>=MAX_EVENT_SECONDS || !progress(active,sample,age)) end();
      else if(active.phase==='cue' && age>=CUE_SECONDS) active.phase='passing';
    }
    if(now===examined) return active;
    examined=now;
    if(active || !sailingSeconds || now<next) return active;
    const event=tryWeighted(kinds,sample,random,begin,last,now);
    if(!event) { next=now+RETRY_SECONDS; return null; }
    // Cool down from an actual appearance, never from a failed spawn. Time spent drifting or in a menu buys nothing.
    if(event.debut)last.set(event.debut,now);
    last.set(event.id,now);
    active={...event,started:now,phase:'cue'};
    next=now+BEAT_MIN+Math.floor(random()*BEAT_SPREAD);
    return active;
  }
  // Save only scheduling state. Passing actors belong to this document.
  return {update,end,get elapsed(){return elapsed;},get active(){return active;},checkpoint:()=>({elapsed,next,last:[...last]})};
}
