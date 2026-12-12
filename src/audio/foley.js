import { sideRandom } from '../core/voyage-seed.js';

// A take is a gesture, not a waveform. Rebuild the contacts on every stroke.
// Keep the excitation stream separate from navigation, weather and music.
const random=sideRandom(0x464f4c59);
const range=(a,b)=>a+(b-a)*random();
const rate=24000, rad=2*Math.PI/rate;

export function foleyBuffer(ctx,name) {
  let buffer, pcm, rms, loop;
  function begin(seconds,level,continuous=false) {
    buffer=ctx.createBuffer(1,Math.round(rate*seconds),rate);
    pcm=buffer.getChannelData(0); rms=level; loop=continuous;
  }

  // Damped modes excited by a strike (ceramic, wood, glass, hollow air).
  function ring(at,hz,decay,level) {
    const start=Math.round(at*rate), n=Math.ceil(6*decay*rate);
    const fall=Math.exp(-1/(rate*decay)), a=2*fall*Math.cos(rad*hz), b=fall*fall;
    let y=0, prior=-level*Math.sin(rad*hz)/fall;
    for(let i=0;i<n;i++){
      if(start+i>=pcm.length && !loop)break;
      const next=a*y-b*prior;
      pcm[(start+i)%pcm.length]+=y*Math.min(1,i/9);
      prior=y; y=next;
    }
  }

  // A finite noise impulse through a resonator. Low Q gives a broad pressure
  // wave, high Q gives friction with a moving centre, without a pure note.
  function rub(at,duration,hz,q,level,attack=.08) {
    const start=Math.round(at*rate), n=Math.round(duration*rate);
    const alpha=Math.sin(rad*hz)/(2*q), k=1/(1+alpha);
    const a=2*k*Math.cos(rad*hz), b=k*(alpha-1), scale=level*Math.sqrt(alpha)*k;
    let last=0, older=0, y=0, prior=0;
    for(let i=0;i<n;i++){
      if(start+i>=pcm.length && !loop)break;
      const x=2*random()-1, u=i/n;
      const next=scale*(x-older)+a*y+b*prior;
      pcm[(start+i)%pcm.length]+=next*Math.min(1,u/attack)*(1-u)**2;
      older=last; last=x; prior=y; y=next;
    }
  }

  function wood(at,hz,level) {
    rub(at,.065,hz*4,.64,level,.022);
    ring(at,hz,.031,.33*level);
    ring(at+.001,hz*2.31,.019,.18*level);
    ring(at+.003,hz*3.83,.009,.11*level);
  }
  function spray(at,span,count,level) {
    for(let i=0;i<count;i++){
      const t=at+span*random(), size=random();
      rub(t,.007+.027*size,5100-3600*size,.82,level*range(.12,.52));
      if(size>.72)ring(t,range(470,1450),.003+size*.002,.21*level);
    }
  }
  function splash(at,weight) {
    rub(at,.24,220/weight,.75,1,.045);
    rub(at+.014,.31,1460/weight,.57,.83,.15);
    rub(at+.048,.57*weight,590/weight,.68,.69,.29);
    spray(at+.02,.47*weight,Math.round(80*weight),.85);
    for(let i=0;i<30;i++)ring(at+range(.046,.38)*weight,range(185,950)/weight,range(.003,.012),.12);
  }
  function coals(at,span,count) {
    for(let i=0;i<count;i++){
      const t=at+random()*span, size=random()**3;
      rub(t,.004+.021*size,range(1300,5400),.71,.16+.42*size,.025);
      if(size>.55)rub(t+.008,.036,range(240,600),1.2,.36);
    }
  }

  const variant=name.endsWith('B') ? 1 : name.endsWith('C') ? 2 : 0;
  const pitch=range(.94,1.06);
  if(name.includes('Step')){
    const deck=name.startsWith('deck'), sand=name.startsWith('campSand'), pine=name.startsWith('campDry');
    const wet=name.startsWith('deckStepWet') || name.startsWith('campStep');
    const toe=range(.064,.104)+.008*variant, heel=(1-.066*variant)*pitch;
    begin(toe+.23,deck ? .104 : .084);
    for(const [t,weight] of [[0,1],[toe,.61]]){
      rub(t,.15,92*heel,.83,.95*weight,.06);
      if(deck)wood(t,156*heel,weight*(wet ? .47 : .82));
      else rub(t,.128,sand ? 420 : 740,.72,.52*weight,.18);
    }
    if(wet){
      spray(.008,toe+.085,37,.8);
      rub(toe+.014,.12,1670,1,.43,.23);
    }else{
      const grit=pine ? 62 : sand ? 108 : 14;
      for(let i=0;i<grit;i++){
        const t=range(.005,toe+.10);
        rub(t,range(.006,.033),range(950,sand ? 3600 : 6100),1.1,pine ? .34 : .13);
      }
      if(pine)for(let i=0;i<3;i++)wood(range(.03,toe+.043),range(540,980),.17);
      if(deck)rub(toe,.12,1050,1,.26,.28);
    }
  }else if(name.startsWith('rig') || name.startsWith('moor')){
    const release=name.startsWith('moor'), ease=name.startsWith('rigEase');
    const run=(release ? .47 : ease ? .24 : .20)*range(.93,1.07)+variant*.022;
    begin(run+(release ? .34 : .11),release ? .095 : .098);
    rub(0,run*1.35,release ? 380 : 805,.73,.54,.22);
    // Rope strands cross the block progressively faster when paying out.
    const ridges=release ? 37 : 15+variant*2;
    for(let i=0;i<ridges;i++){
      const u=i/ridges, travel=ease ? 1-(1-u)**1.3 : u**1.22;
      const hz=(ease ? 1110+1480*u : 1730-890*u)*pitch;
      rub(run*travel,.028,hz,1.25,range(.32,.74)*Math.sin(Math.PI*u));
      rub(run*travel+.004,.02,hz*2,.87,.24);
    }
    if(release){
      wood(run,152*pitch,.82);
      ring(run+.012,1380*pitch,.043,.12);
      rub(run+.051,.17,490,.75,.28);
    }else if(!ease)wood(run*.87,243*pitch,.27);
  }else if(name.startsWith('creak') || name.startsWith('quayWood')){
    const dock=name.startsWith('quay'), load=name==='creakLoad';
    const span=(load ? .53 : dock ? .42+variant*.22 : .31)*range(.84,1.17);
    const base=(dock ? 119 : load ? 143 : 218)*pitch;
    begin(span+.19,dock ? .073 : .087);
    // Stick, slip, then settle as the joint unloads.
    for(let t=0;t<span;){
      const u=t/span, force=Math.sin(Math.PI*u);
      const hz=base*(1+.43*force-.22*u)*range(.93,1.07);
      rub(t,.09,hz,4.8,.76*force);
      rub(t,.056,2.73*hz,3.4,.47*force);
      rub(t,.026,6.2*hz,.85,.16*force);
      t+=range(.008,.027)*(1.42-force);
    }
    if(dock)wood(span*.81,base*1.23,.41);
  }else if(name==='sailFlutter'){
    begin(.38,.092);
    for(let i=0;i<3;i++){
      const at=i*range(.073,.097), f=range(87,153);
      rub(at,.15,f,.79,1-i*.22,.11);
      rub(at+.005,.108,4*f,.59,.48,.03);
      rub(at+.016,.083,2250,.74,.26,.13);
    }
  }else if(name==='anchorDrop' || name==='anchorRaise'){
    const down=name==='anchorDrop';
    begin(1.56,.088);
    if(!down)splash(0,.63);
    for(let i=0;i<13;i++){
      const u=i/13, at=down ? .66*(1-(1-u)**1.51) : .16+u*1.05;
      const f=range(610,970), level=range(.28,.79);
      rub(at,.053,1940,.81,level,.02);
      for(const ratio of [1,1.54,2.87])ring(at,f*ratio,.037/ratio,.27*level/ratio);
      ring(at+range(.012,.023),f*2.16,.012,.085);
    }
    if(down)splash(.665,1.19);
    else{wood(1.24,124,.87);spray(.82,.65,42,.49);}
  }else if(name==='lightSplash' || name==='heavySplash' || name==='overboard'){
    const weight=name==='lightSplash' ? .68 : name==='overboard' ? 1.56 : 1.21;
    begin(.22+.66*weight,.061+.047*weight);
    splash(0,weight);
    if(name==='overboard')rub(.28,.80,117,.93,.66,.15);
  }else if(name==='reboard'){
    begin(1.14,.087);
    rub(0,.49,470,.61,.66,.19);
    wood(.16,182*pitch,.75);wood(.51,113*pitch,1);
    rub(.42,.33,830,.64,.49,.36);
    spray(.11,.95,155,.89);
  }else if(name==='bottleLift' || name==='cabinCup'){
    const glass=name==='bottleLift', at=glass ? .39 : .023;
    begin(glass ? 1.37 : .64,glass ? .067 : .063);
    if(glass){rub(0,.42,397,.86,.71);spray(.035,1.25,120,.65);}
    else wood(.008,214*pitch,.56);
    const root=(glass ? 811 : 1240)*pitch;
    for(const [ratio,level] of [[1,.19],[1.73,.12],[2.69,.066],[3.86,.044]]){
      ring(at,root*ratio,.099/ratio,level);
      ring(at+.061,root*ratio*1.004,.064/ratio,level*.44);
    }
    rub(at+.084,.26,glass ? 396 : 940,.97,.24,.2);
  }else if(name==='campLog' || name==='campLogB'){
    begin(.71,.081);
    wood(0,(variant ? 122 : 168)*pitch,1);
    wood(range(.056,.11),245*pitch,.52);
    rub(.065,.32,730,.7,.42,.09);
    coals(.04,.59,48);
  }else if(name==='campIgnite'){
    begin(.76,.074);
    rub(0,.095,3250,.92,.86,.027);
    rub(.057,.64,238,.74,.61,.24);
    rub(.101,.49,879,.74,.35,.12);
    coals(.11,.52,23);
  }else if(name==='campNight'){
    begin(13.81,.032,true);
    // Two insects at different distances, each calling in short pulse trains.
    for(const f of [3230,4390]){
      for(let t=random();t<buffer.duration;t+=range(.46,2.32)){
        const hz=f*range(.973,1.023), period=range(.019,.032);
        const count=Math.floor(range(4,11));
        for(let i=0;i<count;i++){
          const gain=Math.sin(Math.PI*(i+.4)/count)*(f>4000 ? .23 : .42);
          ring(t+period*i,hz,.0048,gain);
          rub(t+period*i,.019,hz,13,gain*.85,.24);
        }
      }
    }
  }else if(name==='campFire'){
    begin(8.93,.055,true);
    for(let i=0;i<122;i++){
      const t=random()*buffer.duration;
      rub(t,range(.29,.82),range(63,290),.68,range(.07,.31),.26);
      rub(t,.23,range(630,1210),.81,.064,.15);
    }
    coals(0,buffer.duration,180);
  }else if(name==='deckWater' || name==='quayWater'){
    const deck=name==='deckWater';
    begin(deck ? 4.87 : 7.13,deck ? .096 : .087,true);
    for(let i=0;i<56;i++){
      const at=random()*buffer.duration;
      rub(at,range(.33,.84),deck ? range(410,1050) : range(118,427),.67,.34,.23);
      spray(at,.36,24,deck ? .31 : .16);
      if(!deck)ring(at,range(93,178),.034,.14);
    }
  }else{
    throw Error('Unknown Foley cue: '+name);
  }

  // Match energy across variations. Ease isolated pressure spikes into headroom.
  let power=0;
  for(let i=0;i<pcm.length;i++)power+=pcm[i]*pcm[i];
  const gain=rms/Math.sqrt(power/pcm.length);
  for(let i=0;i<pcm.length;i++){
    const x=pcm[i]*gain;
    const sample=Math.abs(x)>.58 ? Math.sign(x)*(.58+.32*Math.tanh((Math.abs(x)-.58)/.32)) : x;
    pcm[i]=loop ? sample : sample*Math.min(1,i/36,(pcm.length-1-i)/240);
  }
  return buffer;
}
