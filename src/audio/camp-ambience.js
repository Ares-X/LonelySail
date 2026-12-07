// Local voices for Pine Bay. Wind, breaking water, sea rain and thunder keep their voyage buses.
function makeCampSounds(ctx) {
  const rate=24000, random=mulberry32(163048);
  const buffer=seconds=>ctx.createBuffer(1,Math.round(seconds*rate),rate);
  const flame=buffer(4.71), embers=buffer(6.23), roof=buffer(4.37), wood=buffer(.43);
  const fire=flame.getChannelData(0);
  let slow=0, fast=0;
  for (let i=0;i<fire.length;i++) {
    const white=random()*2-1;
    slow+=.025*(white-slow);
    fast+=.15*(white-fast);
    const t=i/fire.length;
    const flicker=.74+.18*Math.sin(2*Math.PI*7*t)+.08*Math.sin(2*Math.PI*19*t);
    fire[i]=(slow*.72+(fast-slow)*.26)*flicker;
  }
  // Let the bed meet itself at zero. Individual grains wrap around loop boundaries.
  for (let i=0;i<120;i++) {
    fire[i]*=i/120;
    fire[fire.length-1-i]*=i/120;
  }
  function grain(sound,at,hz,decay,level,noise) {
    const out=sound.getChannelData(0), start=Math.floor(at*rate);
    const step=2*Math.PI*hz/rate, fall=Math.exp(-1/(rate*decay));
    let env=level, phase=0;
    for (let i=0; i<decay*rate*6; i++) {
      const t=i/rate;
      const strike=(random()*2-1)*noise*Math.exp(-t/.0018);
      const body=Math.sin(phase)+.32*Math.sin(2.17*phase);
      out[(start+i)%out.length]+=env*(body+strike)*Math.min(1,i/8);
      phase+=step*(.89+.18*Math.exp(-t/.006)); env*=fall;
    }
  }
  for(let i=0;i<65;i++)grain(flame,random()*flame.duration,480+random()*1250,.0012+random()*.003,.018+random()*.065,1.2);
  for(let i=0;i<26;i++)grain(embers,random()*embers.duration,720+random()*2300,.0018+random()*.005,.11+random()*.24,1.35);
  for(let i=0;i<130;i++)grain(roof,random()*roof.duration,165+random()*185,.007+random()*.011,.05+random()*.16,.38);
  grain(wood,0,162,.030,.58,.34);
  grain(wood,.038,285,.014,.25,.65);
  for(let i=0;i<12;i++)grain(wood,.062+random()*.24,800+random()*1600,.0012+random()*.003,.02+random()*.08,1.3);
  return {flame,embers,roof,wood};
}

const CampAudio = {
  fireOn:true, rainOn:true, visit:null, lastFeed:0, elapsed:0,
  buffers:null, loops:new Map(), transients:new Set(), woodEvents:0,

  voice(name,loop,level,pan,offset) {
    const ctx=Snd.ctx, now=ctx.currentTime;
    this.buffers??=makeCampSounds(ctx);
    const source=ctx.createBufferSource(), gain=Snd.g(loop?0:level), spatial=Snd.fxPan(pan);
    source.buffer=this.buffers[name]; source.loop=loop;
    source.connect(gain); gain.connect(spatial);
    const voice={source,gain,spatial,stopping:false,finish:stop=>{
      source.onended=null;
      if(stop)source.stop();
      source.disconnect(); gain.disconnect(); spatial.disconnect();
      if(loop) { if(this.loops.get(name)===voice)this.loops.delete(name); }
      else this.transients.delete(voice);
    }};
    if(loop)this.loops.set(name,voice);
    else this.transients.add(voice);
    source.onended=()=>voice.finish(false);
    source.start(now,offset%source.buffer.duration);
    return voice;
  },

  quiet(voice,immediate) {
    if(immediate){voice.finish(true);return;}
    if(voice.stopping)return;
    voice.stopping=true;
    const now=Snd.ctx.currentTime, gain=voice.gain.gain;
    gain.cancelScheduledValues(now); gain.setValueAtTime(gain.value,now);
    gain.linearRampToValueAtTime(0,now+.032);
    voice.source.stop(now+.035);
  },

  bed(name,level,pan,rate,elapsed) {
    let voice=this.loops.get(name);
    if(level<=.0001){if(voice)this.quiet(voice,false);return;}
    if(voice?.stopping){voice.finish(true);voice=null;}
    if(!voice)voice=this.voice(name,true,level,pan,elapsed);
    Snd.P(voice.gain.gain,level,.065);
    Snd.P(voice.spatial.pan,pan,.075);
    Snd.P(voice.source.playbackRate,rate,.14);
  },

  leave(immediate=false) {
    this.visit=null;
    for(const voice of this.loops.values())this.quiet(voice,immediate);
    for(const voice of this.transients)this.quiet(voice,immediate);
  },

  update(frame) {
    if(!frame){if(this.visit!==null)this.leave();return;}
    if(!Snd.ready || !Snd.ambientLevel || Snd.ctx.state!=='running' || document.hidden){
      this.leave(true); return;
    }
    const {visit,elapsed,fire,weather,listener,firePoint}=frame;
    const reset=visit!==this.visit || elapsed<this.elapsed || fire.feedId<this.lastFeed;
    if(reset)this.leave(true);
    const newLog=!reset && fire.feedId>this.lastFeed && fire.feedAge!==null && fire.feedAge<=.25;
    this.visit=visit; this.lastFeed=fire.feedId; this.elapsed=elapsed;

    const [distance,pan]=Snd.location(...firePoint);
    const reach=this.fireOn ? 1/(1+(distance/4)**1.7) : 0;
    const flutter=clamp(frame.light.height,0,1.6);
    this.bed('flame',reach*fire.flame*(.57+.20*flutter),pan,.9+.19*fire.heat,elapsed);
    this.bed('embers',reach*fire.embers*(.19+.08*fire.flame),pan,.84+.18*fire.heat,elapsed);
    const patter=this.rainOn ? weather.rain*listener.roof : 0;
    this.bed('roof',.61*patter,0,.80+.36*weather.rain,elapsed);
    if(newLog && reach>.006) {
      if(this.transients.size>=2)this.quiet(this.transients.values().next().value,true);
      this.voice('wood',false,reach*(.53+.26*fire.heat),pan,fire.feedAge);
      this.woodEvents++;
    }
  },

  setEnabled(layer,on) {
    this[layer]=on;
    const frame=CampLife.sample();
    if(layer==='fireOn'){
      this.lastFeed=frame?.fire.feedId ?? 0;
      if(!on)for(const voice of this.transients)this.quiet(voice,false);
    }
    this.update(frame);
  },

  stats() {
    const loops=this.loops.size, transients=this.transients.size;
    return {loops,transients,nodes:3*(loops+transients),woodEvents:this.woodEvents};
  }
};
