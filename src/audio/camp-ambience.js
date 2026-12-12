import { clamp, mulberry32, smooth } from '../core/math.js';
import { foleyBuffer } from './foley.js';
import { Snd } from './soundscape.js';
import { CampCooking, CampLife } from '../voyage/aboard.js';

// Local voices for Pine Bay. Wind, breaking water, sea rain and thunder keep their voyage buses.
function makeCampSounds(ctx) {
  const rate=24000, random=mulberry32(163048);
  const buffer=seconds=>ctx.createBuffer(1,Math.round(seconds*rate),rate);
  const embers=buffer(6.23), roof=buffer(4.37);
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
  for(let i=0;i<26;i++)grain(embers,random()*embers.duration,720+random()*2300,.0018+random()*.005,.11+random()*.24,1.35);
  for(let i=0;i<130;i++)grain(roof,random()*roof.duration,165+random()*185,.007+random()*.011,.05+random()*.16,.38);
  const tarp=buffer(5.87);
  for(let i=0;i<34;i++){
    const at=random()*tarp.duration;
    grain(tarp,at,76+random()*95,.025+random()*.038,.06+random()*.16,1.4);
    grain(tarp,at+.04+random()*.12,178+random()*98,.018,.085,1.7);
  }
  return {embers,roof,tarp};
}

const CAMP_SOUNDS={
  flame:'campFire', night:'campNight', wood:'campLog', woodB:'campLogB', ignite:'campIgnite',
  stepA:'campStepA', stepB:'campStepB', pineStepA:'campDryStepA', pineStepB:'campDryStepB',
  sandStepA:'campSandStepA', sandStepB:'campSandStepB'
};

const CampAudio = {
  fireOn:true, rainOn:true, visit:null, lastFeed:0, elapsed:0,
  buffers:null, loops:new Map(), transients:new Set(), woodEvents:0,

  voice(name,loop,level,pan,offset,rate=1) {
    const ctx=Snd.ctx, now=ctx.currentTime;
    this.buffers??=makeCampSounds(ctx);
    const buffer=loop ? (this.buffers[name]??=foleyBuffer(ctx,CAMP_SOUNDS[name])) : foleyBuffer(ctx,CAMP_SOUNDS[name]);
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
    if(this.visit!==null)Snd.stopGrill();
    this.visit=null;
    for(const voice of this.loops.values())this.quiet(voice,immediate);
    for(const voice of this.transients)this.quiet(voice,immediate);
  },

  mixSite({elapsed,weather,listener,pinesPoint,canvasPoint}) {
    const wind=Math.hypot(weather.windX,weather.windZ);
    const [pineDistance,pinePan]=Snd.location(...pinesPoint);
    const pineReach=1/(1+(pineDistance/15)**1.7);
    const gust=.81+.13*Math.sin(elapsed*1.54)+.09*Math.sin(elapsed*3.7);

    // The coast is quiet at dawn. Night insects carry from the brush when
    // neither the wind nor the rain drowns them out.
    const darkness=1-smooth(-.20,-.045,weather.sunElevation);
    const insectWeather=(1-smooth(.12,.58,weather.rain))*(1-smooth(6,15,wind));
    this.bed('night',.29*pineReach*darkness*insectWeather,pinePan,.98,elapsed);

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
    this.mixSite(frame);
    const cooking=CampCooking.round;
    if(cooking?.visit===visit && !cooking.serving && fireReach && fire.heat){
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
    const frame=CampLife.sample();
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
