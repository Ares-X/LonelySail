#version 300 es
precision highp float;
precision highp int;

      layout(location=0) in vec4 reach; layout(location=1) in vec4 mark;
      uniform float uScale; out vec2 uv; flat out vec4 tag;
      const vec2 corner[6]=vec2[6](vec2(0,-1),vec2(1,-1),vec2(1,1),vec2(0,-1),vec2(1,1),vec2(0,1));
      void main(){
        uv=corner[gl_VertexID]; tag=mark;
        vec2 axis=reach.zw-reach.xy;
        vec2 side=vec2(-axis.y,axis.x)/max(.0001,length(axis));
        gl_Position=vec4((mix(reach.xy,reach.zw,uv.x)+side*uv.y*mark.x)*uScale,0,1);
      }