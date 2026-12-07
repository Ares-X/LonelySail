// The performance harness instantiates this only during a fixed-quality capture.
export class RenderPassProfiler {
  constructor(context, extension, passes) {
    this.gl = context;
    this.ext = extension;
    this.passes = passes;
    this.index = 0;
    this.selected = null;
    this.nextSample = 0;
    this.current = null;
    this.pending = [];
    this.samples = Object.create(null);
    this.disjoint = 0;
    this.dropped = 0;
  }

  frame(now, manualQuality) {
    if (!manualQuality || this.gl.isContextLost()) {
      this.discardPending();
      return null;
    }
    if (this.pending.length || now >= this.nextSample) this.poll();
    if (now < this.nextSample || this.pending.length >= 16 ||
        this.gl.getQuery(this.ext.TIME_ELAPSED_EXT, this.gl.CURRENT_QUERY)) return null;
    // Some drivers submit command buffers at query boundaries. Rotate a
    // single interval on sparse frames to limit that change to the workload.
    this.nextSample = now + 45;
    this.selected = this.passes[this.index];
    this.index = (this.index + 1) % this.passes.length;
    return this;
  }

  begin(pass) {
    if (pass!==this.selected) return;
    if (this.current) throw new Error('GPU pass timings must not overlap');
    const query = this.gl.createQuery();
    if (!query) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, query);
    this.current = { pass, query };
  }

  end(complete = true) {
    const entry = this.current;
    if (!entry) return;
    this.current = null;
    if (this.gl.isContextLost()) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    if (complete) this.pending.push(entry);
    else this.gl.deleteQuery(entry.query);
  }

  poll() {
    const gl = this.gl;
    // A disjoint invalidates every outstanding interval. Clear the latch
    // even before the first sample so an earlier reset doesn't taint it.
    if (gl.getParameter(this.ext.GPU_DISJOINT_EXT)) {
      this.disjoint++;
      this.discardPending();
      return;
    }
    while (this.pending.length) {
      const { pass, query } = this.pending[0];
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) break;
      const ns = gl.getQueryParameter(query, gl.QUERY_RESULT);
      gl.deleteQuery(query);
      this.pending.shift();
      if (ns >= 0 && Number.isFinite(ns)) (this.samples[pass] ??= []).push(ns / 1e6);
    }
  }

  discardPending() {
    if (!this.gl.isContextLost()) {
      for (const { query } of this.pending) this.gl.deleteQuery(query);
    }
    this.dropped += this.pending.length;
    this.pending.length = 0;
  }
}
