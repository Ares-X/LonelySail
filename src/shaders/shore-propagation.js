// An opt-in replacement for the vertical part of the leading swell band.
const shorePropagationEnabled=new URLSearchParams(location.search).has('shore-waves');
const SHORE_RAY_SIZE=64, SHORE_RAY_LAYERS=2;
const SHORE_WAVE_GLSL=shorePropagationEnabled?`
uniform highp sampler2DArray uShoreTravel;
uniform vec4 uShoreRays[${SHORE_RAY_LAYERS}]; // local centre, metres per square, active
vec4 shoreSwellControl(vec2 material,vec2 axis) {
  for(int layer=0;layer<${SHORE_RAY_LAYERS};layer++){
    vec4 field=uShoreRays[layer];
    if(field.w<.5)continue;
    vec2 d=material-field.xy;
    vec2 uv=vec2(dot(d,axis),dot(d,vec2(axis.y,-axis.x)))/field.z+.5;
    float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
    if(edge<=.035)continue;
    vec2 samplePos=clamp(uv*float(${SHORE_RAY_SIZE})-.5,vec2(0.),vec2(${SHORE_RAY_SIZE-1}.));
    ivec2 ip=min(ivec2(samplePos),ivec2(${SHORE_RAY_SIZE-2}));
    vec2 f=samplePos-vec2(ip);
    vec4 a=mix(texelFetch(uShoreTravel,ivec3(ip,layer),0),
               texelFetch(uShoreTravel,ivec3(ip+ivec2(1,0),layer),0),f.x);
    vec4 b=mix(texelFetch(uShoreTravel,ivec3(ip+ivec2(0,1),layer),0),
               texelFetch(uShoreTravel,ivec3(ip+1,layer),0),f.x);
    return vec4(mix(a,b,f.y).xyz,smoothstep(.035,.19,edge));
  }
  return vec4(0.,1.,512.,0.);
}
`: `
vec4 shoreSwellControl(vec2 material,vec2 axis) { return vec4(0.,1.,512.,0.); }
`;
