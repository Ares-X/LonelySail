import { sideRandom } from '../core/voyage-seed.js';

// Render many short pressure releases into one buffer, never one audio node per pop.
const random=sideRandom(0x53697a7a);
const overlap=.08;

export function grillSizzle(ctx, foley, heat, wet, contact) {
  const rate=foley.campSizzle?.sampleRate ?? 24000;
  const stride=.56+.20*random();
  const buffer=ctx.createBuffer(1,Math.round(rate*(stride+overlap)),rate);
  const pcm=buffer.getChannelData(0);
  // Use a different part of the fat crackle on each overlap. Keep the
  // wetter steam and the steel contact independent of this texture.
  const oil=foley.campSizzle?.getChannelData(0);
  if(oil){
    const start=Math.floor(random()*(oil.length-pcm.length));
    for(let i=0;i<pcm.length;i++)pcm[i]=.76*oil[start+i];
  }
  // Each patch of skin hisses for a different time. The shortest grains are fat
  // breaking through the skin, with a few quieter spits from the same spot.
  function grain(at, seconds, level, brightness) {
    const start=Math.floor(at*rate), n=Math.round(rate*seconds);
    let fast=0, slow=0;
    for(let i=0;i<n && start+i<pcm.length;i++){
      fast+=brightness*(2*random()-1-fast);
      slow+=.24*(fast-slow);
      const tail=1-i/n;
      pcm[start+i]+=level*(fast-slow)*Math.min(1,i/(.04*n))*tail*tail;
    }
  }
  for(let i=0;i<(oil ? 38 : 88);i++){
    grain(random()*(stride+overlap),.034+.12*random(),.021+.042*random(),.42+.46*random());
  }
  const activity=heat*(.26+.74*wet);
  for(let i=0;i<(oil ? 12+activity*22 : 32+activity*105);i++){
    const at=random()*(stride+overlap), size=random()**3;
    const level=(.08+.43*size)*(.68+.32*heat);
    grain(at,.002+.008*size,level,.96-.43*size);
    if(size>.3){
      grain(at,.018+.063*random(),.11*size,.64);
      for(let j=0;j<4;j++) grain(at+random()*.056,.002+.005*random(),level*random()*.65,.87);
    }
  }
  // Drips hit the coals below the grate in uneven, softer flares.
  for(let i=0;i<Math.floor(random()+activity*1.9);i++){
    const at=random()*stride;
    grain(at,.046,.54,.19);
    for(let j=0;j<9;j++) grain(at+random()*.087,.09+.14*random(),.086,.47);
  }
  if(contact){
    // The fish settles against the grate, followed by a flush of escaping steam.
    const strike=foley[contact]?.getChannelData(0);
    if(strike){
      for(let i=0;i<strike.length;i++)pcm[i]+=.72*strike[i];
    }else grain(0,.084,.78,.13);
    for(let i=0;i<28;i++) grain(.018+.23*random()**2,.09+.29*random(),.038+.064*wet,.36+.36*random());
  }
  for(let i=0;i<rate*overlap;i++){
    const fade=Math.sin(Math.PI*.5*i/(rate*overlap));
    if(!contact)pcm[i]*=fade;
    pcm[pcm.length-1-i]*=fade;
  }
  return {buffer,stride};
}
