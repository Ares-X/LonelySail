// A shower heard at a distance consists mostly of overlapping splash crowns.
// Accumulate short, differently damped impacts in stereo instead of running an
// oscillator per drop. The mixer moves between unrelated stretches of each bed.
export function rainSheet(ctx, random, density, surface) {
  const rate = Math.min(24000, ctx.sampleRate);
  const roof = surface === 'roof', water = surface === 'sea';
  const seconds = roof ? 5.71 : water ? 4.83 : 4.31;
  const buffer = ctx.createBuffer(2, Math.ceil(seconds*rate), rate);
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
  for (let i = 0; i < density*seconds; i++) {
    const at = Math.floor(random()*left.length), size = random()**2;
    const pan = random(), l = Math.sqrt(1-pan), r = Math.sqrt(pan);
    const release = (water ? .002 : roof ? .008 : .004) * (1+size);
    const decay = Math.exp(-1/(rate*release));
    const colour = (water ? .72 : roof ? .12 : .35) * (1-.44*size);
    const level = (water ? .11 : .18)*(.18+.82*size);
    let low = 0, slow = 0, amp = level;
    for (let j = 0; j < rate*release*5; j++) {
      low += colour * (2*random()-1-low);
      slow += .052*(low-slow);
      const sample = amp * (low-slow) * Math.min(1, j/5);
      const k = (at+j)%left.length;
      left[k] += l*sample; right[k] += r*sample;
      amp *= decay;
    }
  }
  return buffer;
}
