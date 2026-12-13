// Private #805 demonstration. Mirrors the Amos host-owned paint(seconds) shape, not an Ink command.
export function actorDesk(canvas,{playFoley=()=>{},reduced=false}={}){
 let active=null;
 function at(t){
  if(!Number.isFinite(t))throw new TypeError('Scene seconds must be finite');
  return Math.max(0,t);
 }
 function silence(slot){
  const stops=slot.stops.splice(0);
  for(const stop of stops)stop();
 }
 function release(){
  if(!active)return;
  const slot=active;active=null;
  try{silence(slot);}
  finally{try{slot.release?.();}finally{
   canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
  }}
 }
 return {
  use(actor){
   release();
   const {paint,cues,release:free}=actor.bind(canvas,{reduced});
   active={id:actor.id,paint,cues,release:free,t:0,paused:false,heard:new Set(),stops:[]};
   return paint(0);
  },
  sample(t){return active?.paint(at(t));},
  advance(t){
   const slot=active;if(!slot||slot.paused)return;
   t=at(t);if(t<slot.t)throw new RangeError('Use seek() for discontinuities');
   const previous=slot.t,pose=slot.paint(t);slot.t=t;
   if(!reduced&&t>previous)for(const cue of slot.cues?.(previous,t)??[]){
    if(active!==slot)break;
    const key=cue.id+':'+cue.at;if(slot.heard.has(key))continue;
    slot.heard.add(key);
    const stop=playFoley({...cue,actor:slot.id});
    if(typeof stop==='function'){if(active===slot)slot.stops.push(stop);else stop();}
   }
   return pose;
  },
  pause(){if(active){active.paused=true;silence(active);}},
  resume(){if(active)active.paused=false;},
  seek(t){
   if(!active)return;
   const cut=at(t);silence(active);const pose=active.paint(cut);active.t=cut;return pose;
  },
  replay(){
   if(!active)return;
   silence(active);const pose=active.paint(0);
   active.t=0;active.heard.clear();active.paused=false;return pose;
  },
  release
 };
}
