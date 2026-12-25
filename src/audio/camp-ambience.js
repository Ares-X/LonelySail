import { clamp, mulberry32, smooth } from '../core/math.js';
import { Snd } from './soundscape.js';
import { CampCooking, CampShore } from '../voyage/aboard.js';

// Local voices of a camping beach. Wind, breaking water, sea rain and thunder keep their voyage buses.
function makeCampSounds(ctx) {
  const rate=24000, random=mulberry32(163048);
  const buffer=seconds=>ctx.createBuffer(1,Math.round(seconds*rate),rate);
  const flame=buffer(4.71), embers=buffer(6.23), roof=buffer(4.37), wood=buffer(.43);
  const stepA=buffer(.30), stepB=buffer(.32);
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
  for (const [step,weight] of [[stepA,1],[stepB,.87]]) {
    grain(step,.008,185*weight,.017,.30*weight,1);
    for (let i=0;i<19;i++) {
      grain(step,.019+random()*.15,540+random()*1480,.002+.003*random(),.035+.10*random(),1.5);
    }
  }
  const tarp=buffer(5.87);
  for(let i=0;i<34;i++){
    const at=random()*tarp.duration;
    grain(tarp,at,76+random()*95,.025+random()*.038,.06+random()*.16,1.4);
    grain(tarp,at+.04+random()*.12,178+random()*98,.018,.085,1.7);
  }
  // A small owl on one note, drawn out and let fall at the end.
  const voiced=(seconds,at)=>{ const sound=buffer(seconds), out=sound.getChannelData(0); let phase=0;
    for (let i=0;i<out.length;i++) { const t=i/rate, [hz,level,rough]=at(t); phase+=2*Math.PI*hz/rate; out[i]=level*(Math.sin(phase)+.18*Math.sin(2*phase)+rough*(random()*2-1)); }
    return sound; };
  const owl=voiced(.62,t=>[1240-90*smooth(.34,.58,t),.5*smooth(0,.05,t)*(1-smooth(.36,.6,t)),.015]);
  // A petrel purrs in its burrow, and breaks the purr with a hiccup.
  const petrel=voiced(2.3,t=>{ const hiccup=smooth(1.62,1.66,t)*(1-smooth(1.80,1.92,t)), purr=smooth(0,.25,t)*(1-smooth(1.48,1.6,t));
    return [760+60*Math.sin(t*9)+900*hiccup,.34*purr*(.35+.65*Math.max(0,Math.sin(2*Math.PI*29*t)))+.42*hiccup,.22]; });
  // The ice wall settling: a long low groan under a run of small cracks.
  const groan=voiced(4.4,t=>[64-19*smooth(.3,3.6,t)+7*Math.sin(t*5.2),.62*smooth(0,.7,t)*(1-smooth(2.4,4.3,t))*(.72+.28*Math.sin(2*Math.PI*(7+3*t)*t)),.05]);
  for (let i=0;i<9;i++) grain(groan,.12+random()*2.2,210+random()*520,.004+random()*.011,.06+random()*.24,1.5);
  return {flame,embers,roof,wood,stepA,stepB,tarp,owl,petrel,groan};
}

const CAMP_SOUNDS={
  flame:{recording:'campFire',synth:'flame'}, embers:{synth:'embers'}, roof:{synth:'roof'},
  wood:{recording:'campLog',synth:'wood'}, woodB:{recording:'campLogB',alternate:'campLog',synth:'wood'},
  stepA:{recording:'campStepA',synth:'stepA'}, stepB:{recording:'campStepB',synth:'stepB'},
  pineStepA:{recording:'campDryStepA',alternate:'campStepA',synth:'stepA'},
  pineStepB:{recording:'campDryStepB',alternate:'campStepB',synth:'stepB'},
  sandStepA:{recording:'campSandStepA',alternate:'campStepA',synth:'stepA'},
  sandStepB:{recording:'campSandStepB',alternate:'campStepB',synth:'stepB'},
  ignite:{recording:'campIgnite'},
  night:{recording:'campNight'}, tarp:{synth:'tarp'},
  owl:{synth:'owl'}, petrel:{synth:'petrel'}, groan:{synth:'groan'}
};
// What is heard on each beach after dark: how thick the insects are, and who calls now and then, from how far.
const chance=mulberry32(90173);
const NIGHT={pine:{insects:1,call:'owl',every:[9,34],level:.075}, palm:{insects:.4}, basalt:{insects:0,call:'petrel',every:[4,15],level:.15},
  mangrove:{insects:1.3}, ice:{insects:0,call:'groan',every:[28,85],level:.42,allDay:true}};

const CampAudio = {
  fireOn:true, rainOn:true, visit:null, lastFeed:0, elapsed:0,
  nextCall:null, buffers:null, loops:new Map(), transients:new Set(), woodEvents:0,

  recording(name) {
    const {recording,alternate}=CAMP_SOUNDS[name];
    return Snd.foley?.[recording] ?? Snd.foley?.[alternate];
  },

  voice(name,loop,level,pan,offset,rate=1) {
    const ctx=Snd.ctx, now=ctx.currentTime;
    let buffer=this.recording(name);
    if (!buffer) {
      const {synth}=CAMP_SOUNDS[name];
      if(!synth)return;
      this.buffers??=makeCampSounds(ctx);
      buffer=this.buffers[synth];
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
    if(!CAMP_SOUNDS[name].synth && !this.recording(name))return;
    if(this.transients.size>=2)this.quiet(this.transients.values().next().value,true);
    this.voice(name,false,level,pan,offset,rate);
  },

  step(right,pace,wetness,sand) {
    if(!this.isAudible())return;
    const surface=sand>.58 ? 'sandStep' : wetness>.35 ? 'step' : 'pineStep';
    const name=surface+(right?'B':'A');
    const rate=.92+.11*pace-.08*wetness+.035*Math.sin(this.elapsed*24.73);
    this.transient(name,(.30+.15*pace)*(1-.16*wetness),right ? .18 : -.18,0,rate);
  },

  ignite(frame) {
    if(!this.isAudible() || !this.fireOn)return;
    const [distance,pan]=Snd.location(...frame.firePoint);
    const reach=1/(1+(distance/4)**1.7);
    this.transient('ignite',reach*.48,pan);
  },

  gather() {
    if(this.isAudible())this.transient('woodB',.17,.12,0,1.32);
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
    const recording=this.recording(name);
    // The fallback can start during the audio-unlock gesture. Retire it
    // through its normal fade, then start the recording on the next mix.
    if(voice && recording && voice.source.buffer!==recording){
      this.quiet(voice,false);return;
    }
    if(voice?.stopping){voice.finish(true);voice=null;}
    if(!voice)voice=this.voice(name,true,level,pan,elapsed);
    if(!voice)return;
    Snd.P(voice.gain.gain,level,.065);
    Snd.P(voice.spatial.pan,pan,.075);
    Snd.P(voice.source.playbackRate,rate,.14);
  },

  leave(immediate=false) {
    if(this.visit!==null)Snd.stopGrill();
    this.visit=null; this.nextCall=null;
    for(const voice of this.loops.values())this.quiet(voice,immediate);
    for(const voice of this.transients)this.quiet(voice,immediate);
  },

  mixSite({beach,elapsed,weather,listener,brushPoint,canvasPoint}) {
    const wind=Math.hypot(weather.windX,weather.windZ);
    const [pineDistance,pinePan]=Snd.location(...brushPoint);
    const pineReach=1/(1+(pineDistance/15)**1.7);
    const gust=.81+.13*Math.sin(elapsed*1.54)+.09*Math.sin(elapsed*3.7);

    // The coast is quiet at dawn. Night insects carry from the brush when
    // neither the wind nor the rain drowns them out.
    const darkness=1-smooth(-.20,-.045,weather.sunElevation);
    const insectWeather=(1-smooth(.12,.58,weather.rain))*(1-smooth(6,15,wind));
    // They sing through the evening. In the small hours only a few are left.
    const late=weather.hour<12 ? smooth(.5,3.5,weather.hour) : 0;
    const {insects,call,every,level,allDay}=NIGHT[beach];
    this.bed('night',.29*insects*pineReach*darkness*insectWeather*(1-.74*late),pinePan,.98,elapsed);
    if (call) {
      const wait=()=>elapsed+every[0]+(every[1]-every[0])*chance();
      this.nextCall??=wait();
      if (elapsed>=this.nextCall) {
        this.nextCall=wait();
        const heard=(allDay ? 1 : darkness)*(1-smooth(.2,.7,weather.rain))*(1-.8*smooth(8,18,wind));
        if (heard>.05 && !this.transients.size) this.transient(call,level*heard*(.55+.6*chance()),clamp(pinePan+1.2*(chance()-.5),-1,1),0,.92+.16*chance());
      }
    }

    const [canvasDistance,canvasPan]=Snd.location(...canvasPoint);
    const clothReach=1/(1+(canvasDistance/4)**2);
    const flutter=smooth(4.4,15,wind);
    this.bed('tarp',.42*clothReach*flutter*gust*(.68+.32*listener.roof),canvasPan,.75+.24*flutter+.14*gust,elapsed);
  },

  update(frame,contact=false) {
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
    if (!frame.hearth) this.mixSite(frame);
    const cooking=CampCooking.round;
    if(cooking?.visit===visit && !cooking.serving && !cooking.aloft && fireReach && fire.heat){
      Snd.updateGrill(cooking,fire.heat,fireReach,pan,contact);
    }else Snd.stopGrill();
    if(newLog && fireReach>.006) {
      const name=fire.feedId%2 ? 'woodB' : 'wood';
      this.transient(name,fireReach*(.53+.26*fire.heat),pan,fire.feedAge);
      this.woodEvents++;
    }
  },

  setEnabled(layer,on) {
    this[layer]=on;
    const frame=CampShore.fire;
    if(layer==='fireOn'){
      this.lastFeed=frame?.fire.feedId ?? 0;
      if(!on)for(const voice of this.transients)if(['wood','woodB','ignite'].includes(voice.name))this.quiet(voice,false);
    }
    this.update(frame);
  },

  stats() {
    const loops=this.loops.size, transients=this.transients.size;
    return {loops,transients,nodes:3*(loops+transients),woodEvents:this.woodEvents};
  }
};

export { CampAudio };
