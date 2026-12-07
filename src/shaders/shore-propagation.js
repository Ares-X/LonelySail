// The surveyed islands share a fixed-size, linearly filtered atlas. Phase is in
// radians. Its frequency remains the offshore frequency of the incoming swell.
const SHORE_RAY_SIZE=64, SHORE_RAY_LAYERS=2;
const SHORE_WAVE_GLSL=`
uniform highp sampler2DArray uShoreTravel;
uniform vec4 uShoreRays[${SHORE_RAY_LAYERS}]; // floating-origin centre, inverse span, ready
vec2 shoreSwellControl(vec2 material,vec2 axis,float amplitude) {
  for(int layer=0;layer<${SHORE_RAY_LAYERS};layer++){
    vec4 region=uShoreRays[layer];
    vec2 d=(material-region.xy)*region.z;
    if(region.w==0. || any(greaterThan(abs(d),vec2(.67))))continue;
    vec2 uv=vec2(dot(d,axis),dot(d,vec2(axis.y,-axis.x)))+.5;
    float edge=.5-max(abs(uv.x-.5),abs(uv.y-.5));
    if(edge<=.035)continue;
    vec3 field=textureLod(uShoreTravel,vec3(uv,float(layer)),0.).rgb;
    float weight=region.w*smoothstep(.035,.19,edge);
    return vec2(field.x,min(field.y,field.z/max(.00001,amplitude))-1.)*weight;
  }
  return vec2(0.);
}
`;

export { SHORE_RAY_LAYERS, SHORE_RAY_SIZE, SHORE_WAVE_GLSL };
