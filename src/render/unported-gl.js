// Stand-in for the WebGL2 context while passes move to WebGPU one by one. No WebGL context
// exists: every method here does nothing, so a pass that still issues gl.* calls runs its CPU
// side (poses, streaming, light matrices) and draws nothing. Delete this file with the last
// gl.* call site; `grep -rc "\bgl\." src` counts what is left.
const GL = WebGL2RenderingContext;
const answers = {
  isContextLost:() => false, getError:() => 0,
  checkFramebufferStatus:() => GL.FRAMEBUFFER_COMPLETE,
  clientWaitSync:() => GL.CONDITION_SATISFIED,
  getProgramParameter:() => 0, getShaderParameter:() => true, getQueryParameter:() => 0,
  getInternalformatParameter:() => new Int32Array(0),
  getParameter:pname => pname === GL.MAX_VIEWPORT_DIMS ? new Int32Array([16384, 16384]) : pname === GL.VIEWPORT ? new Int32Array(4) : 16384
};
const gl = {};
for (const name of Object.getOwnPropertyNames(GL.prototype)) {
  const {value} = Object.getOwnPropertyDescriptor(GL.prototype, name);
  if (typeof value === 'number') gl[name] = value;
  else if (typeof value === 'function' && name !== 'constructor')
    gl[name] = answers[name] ?? (name.startsWith('create') || name === 'fenceSync' ? () => ({}) : () => null);
}

export { gl };
