// Impact decay (s), brightness and excitation at each surface.
const materials = {
  sea: [.002, .72, .11], roof: [.006, .20, .16], deck: [.004, .35, .18],
  sand: [.0016, .32, .15], leaves: [.004, .55, .23]
};

// A shower heard at a distance consists mostly of overlapping splash crowns.
// Accumulate short, differently damped impacts in stereo instead of running an
// oscillator per drop. The mixer moves between unrelated stretches of each bed.
export function rainSheet(ctx, random, density, surface) {
  const rate = Math.min(24000, ctx.sampleRate);
  const roof = surface === 'roof', water = surface === 'sea';
  const [duration, brightness, strength] = materials[surface];
  const seconds = roof ? 5.71 : water ? 4.83 : 4.31;
  const buffer = ctx.createBuffer(2, Math.ceil(seconds*rate), rate);
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
  for (let i = 0; i < density*seconds; i++) {
    const at = Math.floor(random()*left.length), size = random()**2;
    const pan = random(), l = Math.sqrt(1-pan), r = Math.sqrt(pan);
    // Sand absorbs the impact almost immediately. A loaded leaf flexes,
    // then sheds a second, softer spray onto foliage below.
    const release = duration * (1+size);
    const decay = Math.exp(-1/(rate*release));
    const colour = brightness * (1-.44*size);
    const level = strength*(.18+.82*size);
    const spill = surface === 'leaves' && size>.50 ? Math.floor(rate*(.042+.23*random())) : 0;
    const bend = spill ? 2*Math.PI*(880-560*size+250*random())/rate : 0;
    // A heavy drop flexes the panel and leaves a short, pitched wooden knock.
    const wood = roof ? 2*Math.PI*(170+185*(1-size)+100*random())/rate : 0;
    let low = 0, slow = 0, amp = level;
    for (let j = 0; j < rate*release*5; j++) {
      low += colour * (2*random()-1-low);
      slow += .052*(low-slow);
      const panel = wood ? (.10+.52*size)*(Math.sin(wood*j)+.33*Math.sin(2.37*wood*j)) : 0;
      const sample = amp * (low-slow+panel) * Math.min(1, j/(roof ? 18 : 5));
      const k = (at+j)%left.length;
      left[k] += l*sample; right[k] += r*sample;
      if (spill) {
        const below = (k+spill)%left.length;
        const flex = .24*Math.sin(bend*j/(1+j/(rate*.048)));
        const drip = amp*(.48*low+slow+flex)*Math.min(1,j/15);
        left[below] += l*drip; right[below] += r*drip;
      }
      amp *= decay;
    }
  }
  return buffer;
}

// Small groups of leaves brush together in short overlapping sweeps.
// Each side has its own timing. The mixer supplies the slow gust envelope.
export function rustle(ctx, random) {
  const rate = Math.min(24000, ctx.sampleRate);
  const buffer = ctx.createBuffer(2, Math.ceil(5.37*rate), rate);
  for (let ch=0; ch<2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i=0; i<154; i++) {
      const at = Math.floor(random()*data.length);
      const length = Math.floor(rate*(.026+.19*random()**2));
      const strength = .08+.34*random()**2, colour = .18+.52*random();
      let low = 0, slow = 0;
      for (let j=0; j<length; j++) {
        low += colour*(2*random()-1-low);
        slow += .065*(low-slow);
        const u = j/length;
        data[(at+j)%data.length] += strength*(low-.85*slow)*6.75*u*(1-u)**2;
      }
    }
  }
  return buffer;
}
