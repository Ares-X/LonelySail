// The hot surface gives a continuous fine fry with short, clustered wet pops.
export function grillSizzle(ctx, random) {
  const rate=Math.min(24000,ctx.sampleRate);
  const buffer=ctx.createBuffer(1,Math.round(rate*4.43),rate), pcm=buffer.getChannelData(0);
  let low=0, slow=0;
  for (let i=0; i<pcm.length; i++) {
    low+=.58*(2*random()-1-low); slow+=.09*(low-slow);
    const u=i/pcm.length;
    pcm[i]=.095*(low-slow)*(.65-.24*Math.cos(4*Math.PI*u))*Math.min(1,i/64,(pcm.length-1-i)/64);
  }
  for (let cluster=0; cluster<37; cluster++) {
    const start=Math.floor(random()*pcm.length);
    const pops=2+Math.floor(random()*5);
    for (let pop=0; pop<pops; pop++) {
      const at=start+Math.floor(rate*(.002+.12*random()));
      const size=random(), duration=.005+.014*size, phase=2*Math.PI*(3700-2600*size)/rate;
      const level=.12+.43*size*size;
      for (let j=0; j<rate*duration; j++) {
        const u=j/(rate*duration);
        const ring=Math.sin(phase*j*(1-.48*u));
        const spit=.52*(2*random()-1)*(1-u)**3;
        pcm[(at+j)%pcm.length]+=level*(ring+spit)*Math.min(1,j/6)*(1-u)**3;
      }
    }
  }
  return buffer;
}
