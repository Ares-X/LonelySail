#version 300 es
#define SHADER_TYPE RawShaderMaterial
#define SHADER_NAME 
precision highp float;
precision highp int;
in vec3 position;
        uniform mat4 modelViewMatrix, projectionMatrix;
        void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}