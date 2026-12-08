'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');

// Mock only the context boundary. Import the real production context module
// once per case, like a new page after a context loss/reload.
test('coast anisotropy is probed once on context creation and preserves the quality cap', async()=>{
  const previousWindow=globalThis.window, previousDocument=globalThis.document;
  try {
    globalThis.window={LoneSailCover:{showError:message=>{throw Error(message);}}};
    for(const max of [16,2,null]){
      const calls=[], ext={TEXTURE_MAX_ANISOTROPY_EXT:34046,MAX_TEXTURE_MAX_ANISOTROPY_EXT:34047};
      const gl={
        getExtension(name){
          calls.push(['extension',name]);
          if(name==='EXT_color_buffer_float')return {};
          if(name==='EXT_texture_filter_anisotropic')return max===null?null:ext;
          return null;
        },
        getParameter(pname){
          calls.push(['parameter',pname]);
          assert.equal(pname,ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
          return max;
        }
      };
      globalThis.document={getElementById:()=>({getContext:type=>{
        assert.equal(type,'webgl2'); return gl;
      }})};
      const context=await import('../src/render/context.js?coast-anisotropy='+max);
      assert.equal(context.gl,gl);
      assert.equal(calls.filter(call=>call[1]==='EXT_texture_filter_anisotropic').length,1);
      assert.equal(calls.filter(call=>call[0]==='parameter').length,max===null?0:1);
      if(max===null)assert.equal(context.coastAnisotropy,null);
      else {
        assert.deepEqual(context.coastAnisotropy,{pname:ext.TEXTURE_MAX_ANISOTROPY_EXT,level:Math.min(4,max)});
        assert.ok(Object.isFrozen(context.coastAnisotropy));
        assert.ok(calls.findIndex(call=>call[0]==='parameter')<calls.findIndex(call=>call[1]==='KHR_parallel_shader_compile'));
      }
    }
  } finally {
    if(previousWindow===undefined)delete globalThis.window;else globalThis.window=previousWindow;
    if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
  }
});
