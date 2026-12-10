// Bounded sample rings and the statistics read from them. No DOM and no GPU: telemetry.js owns those.
// Rings are fixed typed arrays, scratch included, allocated once with the ring. Percentiles are computed only
// when a caller asks (a HUD refresh or a report), never per sample.

// A ring of (time, value) pairs: the newest `capacity` samples.
class Ring {
  constructor(capacity) {
    this.times = new Float64Array(capacity);
    this.values = new Float32Array(capacity);
    this.scratch = new Float32Array(capacity);
    this.head = 0;   // the slot the next sample takes
    this.size = 0;
  }
  push(time, value) {
    this.times[this.head] = time;
    this.values[this.head] = value;
    this.head = (this.head + 1) % this.times.length;
    if (this.size < this.times.length) this.size++;
  }
  clear() { this.head = this.size = 0; }
  // Slot of the i-th oldest sample (0 is the oldest).
  slot(i) { return (this.head - this.size + i + this.times.length) % this.times.length; }
  // Copies the values with time >= since into the scratch array, sorted ascending. Returns how many.
  sortedSince(since) {
    let n = 0;
    for (let i = 0; i < this.size; i++) {
      const s = this.slot(i);
      if (this.times[s] >= since) this.scratch[n++] = this.values[s];
    }
    this.scratch.subarray(0, n).sort();
    return n;
  }
}

// Nearest-rank percentile of the first n values of an ascending array: the smallest value with at least p of the
// samples at or below it.
function percentile(sorted, n, p) {
  return n ? sorted[Math.min(n - 1, Math.max(0, Math.ceil(p * n) - 1))] : null;
}

// Summary of the samples (milliseconds) at or after `since`.
//   p50, p95, p99: nearest-rank percentiles.
//   onePercentLow: frames per second of the slowest 1% of frames, that is 1000 divided by the mean of the slowest
//     ceil(1% of n) frame times (at least one frame). It averages the tail; it is not the 99th-percentile frame time.
//   over40, over100: counts of frames longer than 40 ms and than 100 ms.
// With no samples every figure is null (shown as N/A) and the counts are 0.
function summarize(ring, since) {
  const n = ring.sortedSince(since), sorted = ring.scratch;
  if (!n) return {count:0, p50:null, p95:null, p99:null, mean:null, max:null, onePercentLow:null, over40:0, over100:0};
  let sum = 0, over40 = 0, over100 = 0;
  for (let i = 0; i < n; i++) {
    sum += sorted[i];
    if (sorted[i] > 40) over40++;
    if (sorted[i] > 100) over100++;
  }
  const tail = Math.max(1, Math.ceil(n * .01));
  let tailSum = 0;
  for (let i = n - tail; i < n; i++) tailSum += sorted[i];
  return {count:n, p50:percentile(sorted, n, .5), p95:percentile(sorted, n, .95), p99:percentile(sorted, n, .99),
    mean:sum / n, max:sorted[n - 1], onePercentLow:tailSum > 0 ? 1000 / (tailSum / tail) : null, over40, over100};
}

export { Ring, percentile, summarize };
