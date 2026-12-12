// Depth-only caster: rasterization writes ship depth; there is no colour target.
diagnostic(off, derivative_uniformity);

@fragment
fn main() {}
