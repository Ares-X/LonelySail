// Local voices for Pine Bay. Wind, breaking water, sea rain and thunder keep their voyage buses.
function makeCampSounds(ctx) {
  const rate=24000, random=mulberry32(163048);
  const buffer=seconds=>ctx.createBuffer(1,Math.round(seconds*rate),rate);
  const flame=buffer(4.71), embers=buffer(6.23), roof=buffer(4.37), wood=buffer(.43);
  const sizzle=buffer(3.13), stepA=buffer(.30), stepB=buffer(.32);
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
  for (let i=0;i<210;i++) {
    grain(sizzle,random()*sizzle.duration,1250+random()*2800,.0015+.003*random(),.028+.12*random(),1.45);
  }
  for (const [step,weight] of [[stepA,1],[stepB,.87]]) {
    grain(step,.008,185*weight,.017,.30*weight,1);
    for (let i=0;i<19;i++) {
      grain(step,.019+random()*.15,540+random()*1480,.002+.003*random(),.035+.10*random(),1.5);
    }
  }
  return {flame,embers,roof,wood,sizzle,stepA,stepB};
}

const CAMP_FOLEY_NAMES={
  flame:'campFire', roof:'campRoof', wood:'campLog', sizzle:'campSizzle',
  stepA:'campStepA', stepB:'campStepB'
};

const CampAudio = {
  fireOn:true, rainOn:true, visit:null, lastFeed:0, elapsed:0,
  buffers:null, loops:new Map(), transients:new Set(), woodEvents:0,

  voice(name,loop,level,pan,offset,rate=1) {
    const ctx=Snd.ctx, now=ctx.currentTime;
    let buffer=Snd.foley?.[CAMP_FOLEY_NAMES[name]];
    if (!buffer) {
      this.buffers??=makeCampSounds(ctx);
      buffer=this.buffers[name];
    }
    const source=ctx.createBufferSource(), gain=Snd.g(loop?0:level), spatial=Snd.fxPan(pan);
    source.buffer=buffer; source.loop=loop; source.playbackRate.value=rate;
    source.connect(gain); gain.connect(spatial);
    const voice={name,source,gain,spatial,stopping:false,finish:stop=>{
      source.onended=null;
      if(stop)source.stop();
      source.disconnect(); gain.disconnect(); spatial.disconnect();
      if(loop) { if(this.loops.get(name)===voice)this.loops.delete(name); }
      else this.transients.delete(voice);
    }};
    if(loop)this.loops.set(name,voice);
    else this.transients.add(voice);
    source.onended=()=>voice.finish(false);
    source.start(now,loop ? offset%buffer.duration : Math.min(offset,buffer.duration));
    return voice;
  },

  isAudible() {
    return Snd.ready && Snd.ambientLevel && Snd.ctx.state==='running' && !document.hidden;
  },

  transient(name,level,pan,offset=0,rate=1) {
    if(this.transients.size>=2)this.quiet(this.transients.values().next().value,true);
    this.voice(name,false,level,pan,offset,rate);
  },

  step(right,pace,wetness) {
    if(!this.isAudible())return;
    this.transient(right ? 'stepB' : 'stepA',.30+.15*pace,right ? .18 : -.18,0,.92+.11*pace-.07*wetness);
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
    const recording=Snd.foley?.[CAMP_FOLEY_NAMES[name]];
    // The fallback can start during the audio-unlock gesture. Retire it
    // through its normal fade, then start the recording on the next mix.
    if(voice && recording && voice.source.buffer!==recording){
      this.quiet(voice,false);return;
    }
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
    if(!this.isAudible()){
      this.leave(true); return;
    }
    const {visit,elapsed,fire,weather,listener,firePoint}=frame;
    const reset=visit!==this.visit || elapsed<this.elapsed || fire.feedId<this.lastFeed;
    if(reset)this.leave(true);
    const newLog=!reset && fire.feedId>this.lastFeed && fire.feedAge!==null && fire.feedAge<=.25;
    this.visit=visit; this.lastFeed=fire.feedId; this.elapsed=elapsed;

    const [distance,pan]=Snd.location(...firePoint);
    const reach=1/(1+(distance/4)**1.7), fireReach=this.fireOn ? reach : 0;
    const flutter=clamp(frame.light.height,0,1.6);
    this.bed('flame',fireReach*fire.flame*(.57+.20*flutter),pan,.9+.19*fire.heat,elapsed);
    this.bed('embers',fireReach*fire.embers*(.19+.08*fire.flame),pan,.84+.18*fire.heat,elapsed);
    const patter=this.rainOn ? weather.rain*listener.roof : 0;
    this.bed('roof',.61*patter,0,.80+.36*weather.rain,elapsed);
    // The wet side spits more than the browned side. Leaving the grill
    // or taking the fish off fades the sizzle even when the fire stays lit.
    const cooking=CampCooking.round;
    const cookingHeat=cooking?.visit===visit && !cooking.serving ? fire.heat : 0;
    const sizzle=cookingHeat>0 ? .44*reach*cookingHeat/(1+.9*cooking.faces[cooking.side]) : 0;
    this.bed('sizzle',sizzle,pan,.84+.24*cookingHeat,elapsed);
    if(newLog && fireReach>.006) {
      this.transient('wood',fireReach*(.53+.26*fire.heat),pan,fire.feedAge);
      this.woodEvents++;
    }
  },

  setEnabled(layer,on) {
    this[layer]=on;
    const frame=CampLife.sample();
    if(layer==='fireOn'){
      this.lastFeed=frame?.fire.feedId ?? 0;
      if(!on)for(const voice of this.transients)if(voice.name==='wood')this.quiet(voice,false);
    }
    this.update(frame);
  },

  stats() {
    const loops=this.loops.size, transients=this.transients.size;
    return {loops,transients,nodes:3*(loops+transients),woodEvents:this.woodEvents};
  }
};
