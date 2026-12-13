// LonelySail · close harbour sounds. Original synthesis. Run with Node and ffmpeg (libmp3lame).
// No source recordings. All units seconds, Hz, linear amplitude. Deterministic mono renders.
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const rate = 44100, samples = seconds => Math.round(rate * seconds), turn = 2 * Math.PI;
let seed, track;
const uniform = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const range = (a, b) => a + (b - a) * uniform();
const white = () => range(-1, 1);
const zero = length => new Float64Array(length);
function add(at, length, sample) {
  const first = samples(at), count = samples(length);
  assert(first >= 0 && first + count <= track.length);
  for (let n = 0; n < count; n++) track[first + n] += sample(n / rate, n / count);
}
// Narrow resonances of a cavity, moving liquid, grain or rough surface. RBJ bandpass
// gain normalized for white noise power, independent of the width of the passband.
function band(hz, q) {
  const phase = turn * hz / rate, alpha = Math.sin(phase) / (2 * q);
  const c = Math.sqrt(alpha / (1 + alpha)), a = 2 * Math.cos(phase) / (1 + alpha);
  const b = (1 - alpha) / (1 + alpha);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x => {
    const y = c * (x - x2) + a * y1 - b * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}
function noise(at, length, level, envelope, colours) {
  const modes = colours.map(([hz, q, amplitude]) => [band(hz, q), amplitude]);
  add(at, length, (t, u) => {
    let n = 0;
    const air = white();
    for (const [response, amplitude] of modes) n += amplitude * response(air);
    return level * n * envelope(u, t);
  });
}
const round = u => Math.sin(Math.PI * u);
const swell = u => 6.75 * u * (1 - u) ** 2;
const fast = u => (1 - Math.exp(-120 * u)) * Math.exp(-7 * u);
function strike(at, level, modes, pitch = 1, decay = 1) {
  for (const [hz, amplitude, life] of modes) {
    const tau = life * decay;
    const freq = turn * hz * pitch;
    add(at, 6 * tau, t => level * amplitude * Math.sin(t * freq) * Math.exp(-t / tau));
  }
}
const wood = [[185, .74, .025], [318, .72, .017], [603, .52, .014], [1191, .35, .008], [2437, .32, .003]];
const grit = [[1200, 1.1, .33], [3600, 1.6, .88], [7100, 2, .55]];
const grain = [[490, 1.1, .5], [1110, 1.7, .86], [2680, 1.9, .58], [5600, 1.4, .31]];
function amosMatch() {
  // Cardboard sleeve shifts; a small wooden knock, then one accelerating scratch.
  noise(.018, .137, .032, round, grain);
  strike(.092, .066, wood, 1.84, .63);
  strike(.197, .21, wood, 1.56, .54);
  noise(.195, .143, .30, (u, t) => (0.42 + .58 * u) * round(u) ** .44 *
    (.74 + .21 * Math.cos(turn * (29 * t + 224 * t * t)) + .05 * Math.sin(turn * 223 * t)), grit);
  for (let i = 0; i < 81; i++) {
    const u = Math.sqrt(uniform());
    noise(.198 + u * .136, range(.002, .011), range(.09, .37) * round(u) ** .38, fast, grain);
  }
  // A small ignition pop, brighter sulfur fizz, a breath as the flame settles.
  noise(.306, .054, .37, fast, grit);
  noise(.309, .337, .154, (u, t) => (1 - Math.exp(-170 * t)) * Math.exp(-4.2 * u),
    [[1610, 1.4, .57], [3700, 1, .54], [7660, 1.1, .75]]);
  noise(.318, .665, .119, u => 8 * u * (1 - u) ** 3,
    [[170, .7, .56], [410, .79, .77], [710, 1, .32], [1640, 1, .20]]);
  for (let i = 0; i < 41; i++) {
    const u = uniform() ** 2;
    noise(.324 + u * .65, range(.004, .019), range(.018, .21) * (1 - .81 * u), fast, grit);
  }
  noise(.49, .58, .024, swell, [[740, .9, .74], [3580, .8, .57]]);
}
// Unglazed earthenware, already damped by a hand on its rim.
const crock = [[617, .31, .024], [1047, .77, .035], [1739, .62, .043], [2947, .4, .016], [4483, .28, .01]];
const water = [[327, 1.7, .51], [746, 1.4, .55], [2270, .92, .35], [5260, 1.7, .16]];
function bubble(at, freq, level, life) {
  const rise = range(.016, .078);
  add(at, 6 * life, t => {
    const phase = turn * freq * t * (1 + rise * t / life);
    return level * (1 - Math.exp(-8 * t / life)) * Math.exp(-t / life) *
      (Math.sin(phase) + .18 * Math.sin(2.04 * phase));
  });
}
function brothPour() {
  // The stream strikes bare clay. The resonant cavity shrinks as the bowl fills.
  strike(.04, .058, crock);
  const flow = u => (1 - Math.exp(-33 * u)) * (1 - u ** 3) ** .69 *
    (.89 + .093 * Math.sin(23 * u) + .027 * Math.sin(85 * u));
  noise(.04, .84, .073, flow, water);
  noise(.04, .234, .102, swell, [[263, 3, .65], [617, 9, .52], [1047, 9, .51]]);
  for (let j = 0; j < 1770; j++) {
    const u = uniform(), hz = (512 + 564 * u) * 2 ** range(-1.02, 2.34);
    const size = (715 / hz) ** .36;
    bubble(.04 + .84 * u, hz, range(.013, .146) * size * flow(u), range(.0012, .006) * size);
  }
  for (const [at, freq, strength] of [[.066, 409, .19], [.14, 344, .163], [.362, 451, .138],
    [.82, 739, .147], [.935, 1011, .156], [1.077, 1272, .105]]) {
    noise(at, .054, strength * .51, fast, water);
    bubble(at + .003, freq, strength, .009);
    bubble(at + .013, freq * 1.67, strength * .43, .005);
  }
}
function bowlSet() {
  // The foot first catches at one edge, settles onto the plank and slides a finger's width.
  const oak = [[98, .55, .052], [159, .94, .038], [227, .59, .027], [356, .36, .024], [531, .36, .012]];
  for (const [t, force] of [[.03, 1], [.049, .48], [.061, .193]]) {
    strike(t, force * .218, oak, 1, .87);
    strike(t, force * .211, wood, .967);
    strike(t, force * .224, crock, .958);
    noise(t, .051, force * .21, fast, grain);
  }
  noise(.082, .181, .034, swell, [[173, 3, .71], [412, 7, .68], [1190, 3, .51], [4190, 1.4, .21]]);
  for (let i = 0; i < 25; i++) {
    const u = uniform();
    strike(.09 + u * .162, .024 * swell(u), wood, range(.89, 1.07), .47);
  }
  // Liquid takes another fraction of a second to settle.
  noise(.148, .24, .015, round, water);
  for (let i = 0; i < 76; i++) bubble(range(.152, .31), range(435, 1082), range(.003, .018), .005);
}
function stirFire() {
  // An iron against the lip, then two beds of clinker crumble at different speeds.
  const iron = [[287, .45, .054], [614, .31, .046], [1452, .39, .063], [3201, .27, .047], [5217, .21, .028]];
  const coal = [[672, .47, .009], [1386, .65, .008], [2895, .4, .0035], [4262, .31, .0027]];
  strike(.05, .17, iron);
  noise(.05, .209, .082, swell, [[317, 6, .71], [875, 5, .56], [2162, 4, .54], [5914, 2, .25]]);
  for (const [start, length] of [[.19, .336], [.456, .264]]) {
    noise(start, length, .088, swell, [[356, 2, .74], [681, 2, .67], [1897, 1.1, .54], [3740, 2, .11]]);
    for (let i = 0; i < 65; i++) {
      const u = uniform(), t = start + u * length;
      const force = range(.035, .195) * swell(u);
      strike(t, force, coal, range(.41, 1.38), range(.52, 1.8));
      noise(t, range(.01, .051), force * .63, fast, grit);
    }
  }
  strike(.687, .104, iron, 1, .61);
  noise(.389, .966, .088, swell, [[126, 1.21, .58], [297, 1.07, .71], [716, .74, .48], [2420, .9, .23]]);
  // Newly exposed embers spit, then die back to leave room for the next line.
  for (let i = 0; i < 94; i++) {
    const u = uniform(), at = .428 + .909 * u;
    const level = range(.035, .369) * (1 - u * .68);
    noise(at, range(.003, .022), level, fast, grit);
    if (i % 5 === 0) noise(at + .008, .009, level * .41, fast, grain);
  }
}
// The cane and boot hit the same loose board. The boot muffles its upper modes.
const boards = [[83, .67, .037], [142, .85, .028], [265, .48, .021], [417, .32, .012], [716, .21, .011]];
function woodStep() {
  noise(.007, .077, .046, round, grain);
  strike(.025, .34, boards);
  noise(.025, .135, .23, fast, [[156, 1.4, .9], [491, 1.1, .55], [1377, 1, .26], [2931, 2, .17]]);
  strike(.031, .12, wood, .85, .72);
  noise(.051, .161, .07, round, [[197, 3, .8], [417, 4, .51], [1125, 2, .58], [3610, 1.9, .33]]);
  strike(.108, .16, boards, .98, .71);
  noise(.108, .115, .085, fast, grain);
  // Leather settles on a plank, then a short creak as his weight shifts.
  for(let j=0;j<42;j++) {
    const u=uniform();
    strike(.112+.133*u, range(.014,.063)*round(u), wood, .72+u*.34, .22);
  }
  noise(.15, .107, .043, swell, [[401, 9, .64], [738, 13, .72], [1165, 7, .44]]);
}
function caneTap() {
  const shaft = [[478, .62, .012], [1103, .85, .012], [2204, .36, .006], [3938, .28, .004]];
  strike(.015, .164, boards, 1, .72);
  strike(.015, .22, wood);
  strike(.015, .264, shaft);
  noise(.015, .037, .28, fast, grit);
  noise(.017, .065, .181, fast, [[586, 2, .67], [1120, 3, .95], [2110, 1, .46]]);
  strike(.027, .057, shaft, 1, .53);
  noise(.033, .077, .032, swell, grain);
}
function ledgerOpen() {
  // A thumb catches the edge. The leather hinge pulls taut under a sheaf of rag paper.
  const rag = [[727, 1.4, .53], [1381, 2, .54], [2883, 2, .45], [5670, 1, .41], [8350, 2, .19]];
  noise(.016, .126, .067, swell, rag);
  noise(.061, .348, .066, swell, [[236, 4, .61], [584, 5, .73], [1017, 3, .52]]);
  for (let i=0;i<36;i++) {
    const u=uniform();
    noise(.057+.217*u, range(.005,.039), .061*round(u), fast, grain);
  }
  // Neighbouring sheets lag behind the cover and separate with staggered, soft slaps.
  for(const [at, length, gain] of [[.128,.211,.074],[.223,.309,.108],[.315,.24,.097],[.416,.148,.074],[.548,.154,.049]]) {
    noise(at, length, gain, u=>swell(1-u), rag);
    noise(at+length-.037, .085, gain*1.35, fast, [[311, 2, .83], [770, 1, .71], [2240, 1.8, .4]]);
    for(let j=0;j<27;j++) {
      const u=uniform();
      noise(at+length*u, range(.004,.029), gain*range(.35,1.1)*round(u), fast, grit);
    }
  }
  strike(.53, .171, boards, 1.12, .74);
  noise(.529, .099, .182, fast, grain);
  noise(.622, .164, .039, round, rag);
}
function penScratch() {
  // Three lines. The nib flexes on the pull, glides back and lifts between words.
  const nib = [[927, 3, .54], [1850, 5, .38], [3437, 3, .47], [5620, 4, .35], [8648, 1.9, .23]];
  for(const [at, rhythm] of [
    [.03, [68,49,93,58,41,81,57]], [.633, [45,91,55,34,67,51,98]], [1.248, [82,55,74,47,65]]
  ]) {
    let pos=at;
    strike(pos, .039, wood, 2.15, .42);
    for(const [i, ms] of rhythm.entries()) {
      const length=ms*.001, force=range(.126,.219)*(i%2 ? .54 : 1);
      const pressure=u=>round(u)**.6*(.77+.17*Math.cos(17*u+1)+.13*Math.sin(26*u));
      noise(pos, length, force, pressure, nib);
      noise(pos, length, force*.73, round, [[659, 9, .38], [range(1215,1720), 12, .53], [range(3790,4640), 11, .46]]);
      for(let j=0;j<31;j++) {
        const u=uniform();
        noise(pos+u*length, range(.0009,.0051), force*range(.23,1.14)*pressure(u), fast, grit);
      }
      pos+=length+(i===2 ? .045 : range(.001,.009));
    }
    noise(pos+.012, .023, .065, fast, nib);
  }
}
function render(sound, length, key, target) {
  seed = key;
  track = zero(samples(length));
  sound();
  // Close, small wooden room. Short damped reflections, no ambient loop or music.
  const dry = track.slice();
  for (let tap = 0; tap < 52; tap++) {
    const delay = samples(.0045 + .0021 * tap + uniform() * .002);
    const level = (uniform() > .5 ? 1 : -1) * .135 * Math.exp(-tap / 12);
    let filtered = 0;
    for (let i = delay; i < track.length; i++) {
      filtered += .48 * (dry[i - delay] - filtered);
      track[i] += filtered * level;
    }
  }
  const rms = power(track);
  let dc = 0;
  const low = 1 - Math.exp(-turn * 32 / rate);
  return Float32Array.from(track, (x, i) => {
    const value = .79 * Math.tanh(x * target / (.79 * rms));
    dc += low * (value - dc);
    return (value - dc) * Math.min(1, i / 220, (track.length - 1 - i) / 1323);
  });
}
const power = arr => Math.sqrt(arr.reduce((sum, x) => sum + x * x, 0) / arr.length);
const peak = arr => arr.reduce((p, x) => Math.max(p, Math.abs(x)), 0);
const db = level => +(20 * Math.log10(Math.max(level, 1e-7))).toFixed(2);
const raw = ['-f','f32le','-ac','1','-ar', String(rate)];
function encode(file, bytes, flags) {
  execFileSync('ffmpeg', ['-y','-v','error',...raw,'-i','pipe:0',...flags,file], { input: bytes });
}
const clips = [
  [amosMatch, 1.17, 13521, .102],
  [brothPour, 1.26, 6523, .091],
  [bowlSet, .68, 46290, .106],
  [stirFire, 1.49, 91507, .083],
  [woodStep, .34, 15491, .098],
  [caneTap, .20, 73002, .106],
  [ledgerOpen, .87, 60358, .094],
  [penScratch, 1.80, 62979, .077]
];
const cues = {}, pad = Buffer.alloc(samples(.12) * 4), chunks = [pad];
let position = pad.length / 4;
for (const [sound, duration, key, level] of clips) {
  const clip = render(sound, duration, key, level);
  const bytes = Buffer.from(clip.buffer);
  encode(sound.name + '.wav', bytes, ['-c:a','pcm_s16le']);
  cues[sound.name] = [+(position / rate).toFixed(8), duration, 1];
  chunks.push(bytes, pad);
  position += clip.length + pad.length / 4;
}
const bank = 'amos-match.mp3';
encode(bank, Buffer.concat(chunks), ['-c:a','libmp3lame','-b:a','96k','-write_xing','1']);
writeFileSync('cues.json', JSON.stringify(cues, null, 2) + '\n');
const decoded = execFileSync('ffmpeg', ['-v','error','-i',bank,...raw,'pipe:1'], {maxBuffer: 16 << 20});
const audio = new Float32Array(decoded.buffer, decoded.byteOffset, decoded.byteLength / 4);
console.log(bank, readFileSync(bank).length, 'bytes,', audio.length / rate, 'seconds');
assert.equal(audio.length, position);
for (const [name, [offset, duration]] of Object.entries(cues)) {
  const start = samples(offset), count = samples(duration);
  const clip = audio.subarray(start, start + count);
  const gaps = [audio.subarray(start - pad.length / 4, start), audio.subarray(start + count, start + count + pad.length / 4)];
  const peakDb = db(peak(clip)), rmsDb = db(power(clip)), silenceDb = db(Math.max(...gaps.map(peak)));
  const dc = clip.reduce((a, b) => a + b, 0) / count;
  console.log(name, {offset, duration, peakDb, rmsDb, silenceDb, dc: dc.toFixed(6)});
  assert(peakDb < -.5 && peakDb > -12 && rmsDb < -16 && rmsDb > -24 && silenceDb < -58 && Math.abs(dc) < .001);
}
