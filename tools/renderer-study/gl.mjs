// Two submission paths for the same WebGL2 workload. Both allocate once, use
// the same GLSL and read the same explicit mip chain. No readback in draw().
import {
  BufferAttribute, BufferGeometry, Camera, DataTexture, DoubleSide, GLSL3,
  LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NoColorSpace,
  RawShaderMaterial, RepeatWrapping, RGBAFormat, REVISION, Scene,
  UnsignedByteType, Vector3, WebGLRenderer
} from 'three';
import {GL_COMPLETION_METHOD, measureGLFrames, waitForGLCompletion} from './timer.mjs';
import {objectFragment, objectVertex, screenFragment, screenVertex} from './gl-shaders.mjs';

const screen = new Float32Array([-1,-1,0, 3,-1,0, -1,3,0]);
const precision = 'precision highp float;\nprecision highp int;\n';

function requireAnisotropy(gl) {
  const extension=gl.getExtension('EXT_texture_filter_anisotropic');
  const maximum=extension ? gl.getParameter(extension.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 0;
  if(maximum<8) throw Error('8× anisotropic filtering unavailable (max '+maximum+')');
  const report={requested:8,actual:null,maximum};
  function verify() {
    report.actual=gl.getTexParameter(gl.TEXTURE_2D,extension.TEXTURE_MAX_ANISOTROPY_EXT);
    if(report.actual!==report.requested) throw Error('Unexpected texture anisotropy '+report.actual);
  }
  return {extension,report,verify};
}

function makeRaw(gl,sceneData,variant,anisotropy) {
  const programs=[],vaos=[],buffers=[];
  let texture;
  function dispose() {
    for(const vao of vaos) gl.deleteVertexArray(vao);
    for(const buffer of buffers) gl.deleteBuffer(buffer);
    for(const program of programs) gl.deleteProgram(program);
    if(texture) gl.deleteTexture(texture);
  }
  function pipeline(vertex,fragment,attributes,uniformNames) {
    const program=gl.createProgram();
    programs.push(program);
    for (const [stage,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader=gl.createShader(stage);
      gl.shaderSource(shader,'#version 300 es\n'+precision+source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
        const message=gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw Error('GL shader: '+message);
      }
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('GL program: '+gl.getProgramInfoLog(program));
    const vao=gl.createVertexArray();
    vaos.push(vao);
    gl.bindVertexArray(vao);
    for (const [name,data,size] of attributes) {
      const loc=gl.getAttribLocation(program,name), buffer=gl.createBuffer();
      buffers.push(buffer);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc,size,gl.FLOAT,false,0,0);
    }
    const uniforms=Object.fromEntries(uniformNames.map(name=>[name,gl.getUniformLocation(program,name)]));
    return {program,vao,uniforms};
  }
  try {
    const geometry=sceneData.geometry;
    const sea=pipeline(screenVertex,screenFragment(sceneData,variant),[['position',screen,3]],
      ['origin','forward','right','up','tanHalfFov','aspect','time','slopeTile']);
    const object=pipeline(objectVertex,objectFragment(sceneData),[
      ['position',geometry.positions,3],['normal',geometry.normals,3],['color',geometry.colors,3]
    ],['viewProjection','origin']);
    gl.useProgram(sea.program);
    if(variant==='filtered' || anisotropy) {
      texture=gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      const levels=sceneData.mips;
      gl.texStorage2D(gl.TEXTURE_2D,levels.length,gl.RGBA8,levels[0].width,levels[0].height);
      for(const [level,{width,height,data}] of levels.entries()) {
        gl.texSubImage2D(gl.TEXTURE_2D,level,0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
      }
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      if(anisotropy) {
        gl.texParameterf(gl.TEXTURE_2D,anisotropy.extension.TEXTURE_MAX_ANISOTROPY_EXT,anisotropy.report.requested);
        anisotropy.verify();
      }
      gl.uniform1i(sea.uniforms.slopeTile,0);
    }
    gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    gl.depthFunc(gl.LEQUAL); gl.clearColor(0,0,0,1);
    const vertexCount=geometry.positions.length/3;
    return {
      draw(frame) {
        gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
        gl.depthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.depthMask(false); gl.disable(gl.DEPTH_TEST);
        gl.useProgram(sea.program); gl.bindVertexArray(sea.vao);
        const u=sea.uniforms;
        gl.uniform3fv(u.origin,frame.origin); gl.uniform3fv(u.forward,frame.forward);
        gl.uniform3fv(u.right,frame.right); gl.uniform3fv(u.up,frame.up);
        gl.uniform1f(u.tanHalfFov,frame.tanHalfFov); gl.uniform1f(u.aspect,frame.aspect);
        gl.uniform1f(u.time,frame.time);
        gl.drawArrays(gl.TRIANGLES,0,3);
        gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
        gl.useProgram(object.program); gl.bindVertexArray(object.vao);
        gl.uniformMatrix4fv(object.uniforms.viewProjection,false,frame.viewProjection);
        gl.uniform3fv(object.uniforms.origin,frame.origin);
        gl.drawArrays(gl.TRIANGLES,0,vertexCount);
      },
      dispose
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

function makeThreeGL(gl,canvas,sceneData,variant,anisotropy) {
  const renderer=new WebGLRenderer({canvas,context:gl});
  const scene=new Scene(), camera=new Camera();
  renderer.debug.onShaderError=(context,program,vertex,fragment)=>{
    throw Error([context.getProgramInfoLog(program),context.getShaderInfoLog(vertex),
      context.getShaderInfoLog(fragment)].filter(Boolean).join('\n') || 'WebGLRenderer shader failed');
  };
  renderer.setSize(canvas.width,canvas.height,false);
  renderer.setClearColor(0,1);
  const uniform=value=>({value});
  const u={
    origin:uniform(new Vector3()),forward:uniform(new Vector3()),
    right:uniform(new Vector3()),up:uniform(new Vector3()),
    tanHalfFov:uniform(1),aspect:uniform(1),time:uniform(0),viewProjection:uniform(new Matrix4())
  };
  let texture;
  if (variant==='filtered' || anisotropy) {
    const levels=sceneData.mips, base=levels[0];
    texture=new DataTexture(base.data,base.width,base.height,RGBAFormat,UnsignedByteType);
    texture.mipmaps=levels;
    texture.colorSpace=NoColorSpace;
    texture.wrapS=texture.wrapT=RepeatWrapping;
    texture.minFilter=LinearMipmapLinearFilter; texture.magFilter=LinearFilter;
    texture.generateMipmaps=false; texture.flipY=false; texture.needsUpdate=true;
    if(anisotropy) {
      if(renderer.capabilities.getMaxAnisotropy()<anisotropy.report.requested)
        throw Error('WebGLRenderer cannot provide the requested anisotropy');
      texture.anisotropy=anisotropy.report.requested;
      // Read the actual GL texture parameter in the upload callback while the
      // sampler is bound. This happens before timing and uses public APIs.
      texture.onUpdate=anisotropy.verify;
    }
    u.slopeTile=uniform(texture);
  }
  function add(vertex,fragment,attributes,order) {
    const geometry=new BufferGeometry();
    for(const [name,data,size] of attributes) geometry.setAttribute(name,new BufferAttribute(data,size));
    const material=new RawShaderMaterial({
      glslVersion:GLSL3,vertexShader:precision+vertex,fragmentShader:precision+fragment,
      uniforms:u,side:DoubleSide,depthTest:order>0,depthWrite:order>0,toneMapped:false
    });
    const mesh=new Mesh(geometry,material);
    mesh.frustumCulled=false; mesh.renderOrder=order;
    scene.add(mesh);
  }
  const {positions,normals,colors}=sceneData.geometry;
  add(screenVertex,screenFragment(sceneData,variant),[['position',screen,3]],0);
  add(objectVertex,objectFragment(sceneData),[['position',positions,3],['normal',normals,3],['color',colors,3]],1);
  let first=true;
  return {
    draw(frame) {
      u.origin.value.fromArray(frame.origin); u.forward.value.fromArray(frame.forward);
      u.right.value.fromArray(frame.right); u.up.value.fromArray(frame.up);
      u.aspect.value=frame.aspect; u.tanHalfFov.value=frame.tanHalfFov; u.time.value=frame.time;
      u.viewProjection.value.fromArray(frame.viewProjection);
      renderer.render(scene,camera);
      if(first) {
        first=false;
        if(anisotropy && anisotropy.report.actual!==anisotropy.report.requested)
          throw Error('WebGLRenderer did not upload the requested anisotropic texture');
        if(renderer.info.render.calls!==2 || renderer.info.render.triangles!==1+positions.length/9)
          throw Error('Three.js did not submit the two study meshes');
      }
    },
    dispose() {
      for(const mesh of scene.children){mesh.geometry.dispose();mesh.material.dispose();}
      texture?.dispose();
      renderer.dispose();
    }
  };
}

export async function createGL({canvas,backend,variant,sceneData,profileGPU=false}) {
  if (!['raw','three-gl'].includes(backend)) throw Error('Unknown GL pipeline: '+backend);
  const gl=canvas.getContext('webgl2',{
    antialias:false,alpha:false,depth:true,stencil:false,preserveDrawingBuffer:false,powerPreference:'high-performance'
  });
  if(!gl) throw Error('WebGL2 unavailable');
  const anisotropy=variant==='anisotropic' ? requireAnisotropy(gl) : null;
  const adapter=backend==='raw' ? makeRaw(gl,sceneData,variant,anisotropy) : makeThreeGL(gl,canvas,sceneData,variant,anisotropy);
  const debug=gl.getExtension('WEBGL_debug_renderer_info');
  const adapterName=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  const api={
    ...adapter,backend,gl,adapter:adapterName,
    capabilities:{
      completionMethod:GL_COMPLETION_METHOD,
      api:'webgl2',engine:backend==='raw'?'native':'WebGLRenderer',threeRevision:backend==='raw'?null:REVISION,
      adapter:adapterName,
      features:gl.getSupportedExtensions().sort(),maxTextureDimension2D:gl.getParameter(gl.MAX_TEXTURE_SIZE),
      antialias:gl.getContextAttributes().antialias,
      ...(anisotropy ? {anisotropy:anisotropy.report} : {}),
      drawCalls:2,triangles:1+sceneData.geometry.positions.length/9
    },
    dispose(){
      // The runner replaces dozens of canvases in one document. Release this
      // study-owned context now so the browser does not evict one during timing.
      try { adapter.dispose(); }
      finally { gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    },
    // Used only to drain a completed batch; the harness does not label this GPU timestamp data.
    finish(){ return waitForGLCompletion(gl); }
  };
  if(profileGPU) api.measureGPU=(frameAt,count=90)=>measureGLFrames(gl,api.draw,frameAt,count);
  return api;
}
