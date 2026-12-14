// One clock per scene. The script owns beats, the painter only sees sampled poses.
export function ease(t,a,b) {
  const f=Math.min(1,Math.max(0,(t-a)/(b-a)));
  return f*f*(3-2*f);
}

export function channel(t,frames) {
  for(let i=1;i<frames.length;i++){
    const [a,x]=frames[i-1],[b,y]=frames[i];
    if(t<b)return x+(y-x)*ease(t,a,b);
  }
  return frames.at(-1)[1];
}

// Contact times are tied to the departure and landing of each step.
// The leading silence of the recordings is included in the offset.
export function beatsFor(q){
  if(!q.walk)return q.beats;
  const beats=q.beats.slice(),{steps,duration}=q.walk;
  for(let i=0;i<steps;i++){
    const right=i%2===0;
    if(right)beats.push([(i+.29)*duration/steps-.015,'caneTap']);
    beats.push([(i+(right?.94:.83))*duration/steps-.025,'woodStep']);
  }
  return beats.sort((a,b)=>a[0]-b[0]);
}

export function playTimeline({script,reduced,sound,render,dispose,fps=24}) {
  const origin=performance.now();
  let timer,beats,key,previous,start,carry=0;
  function frame() {
    const now=performance.now(),q=script[key];
    const t=reduced?q.length:(now-start)/1000;
    if(!reduced)for(const [at,cue] of beats)if(previous<at&&t>=at)sound(cue);
    render(key,t,reduced?0:(now-origin)/1000,carry);
    previous=t;
    if(!reduced)timer=setTimeout(frame,Math.max(1,1000/fps-(performance.now()-now)));
  }
  return {
    act(name) {
      clearTimeout(timer);
      if(script[key]?.nudge)carry=script[key].nudge;
      if(script[name].reset)carry=0;
      key=name;beats=beatsFor(script[key]);start=performance.now();previous=-1;frame();
    },
    close(){clearTimeout(timer);dispose();}
  };
}

// All facial channels are relative to the authored marks, even during scrubbing.
// Use separate lids and brow arches. A held gesture still allows refocusing.
export function reaction(q,t,clock) {
  const neutral={focus:0,alert:0,press:0,swallow:0,lower:0,avoid:0,
    blink:Math.max(0,1-Math.abs((clock+1.1)%4.3-3.4)/.115)};
  if(!q.eyes)return neutral;
  const [start,lock]=q.eyes, settle=q.rise[1], end=settle+q.hold;
  const after=t-end, h=(t-settle)/q.hold;
  const pulse=(u,a,b,c)=>ease(u,a,b)-ease(u,b,c);
  const strength=q.intensity??1;
  const focus=ease(t,start,lock)-ease(after,.07,.32);
  const alert=(pulse(t,start,lock+.11,settle+.21)*.68+.47*focus)*strength;
  const lower=(ease(t,lock+.1,settle+.2)-ease(after,0,.38))*strength;
  const press=(ease(t,lock+.22,settle+.58*q.hold)-ease(after,.03,.47))*strength;
  const swallow=pulse(h,.52,.66,.8)*strength;
  const avoid=ease(after,.06,.39);
  const blink=after>.55?neutral.blink:pulse(after,.01,.105,.31);
  return {focus,alert,lower,press,swallow,avoid,blink};
}
