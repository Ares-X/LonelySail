// Raw WebGL2 and Three.WebGLRenderer compile these exact shader bodies. Values
// entering encodeDisplay are linear scene radiance; it is the single output transform.
export const shading = `
vec3 encodeDisplay(vec3 c) {
  c = max(c,vec3(0.0));
  return pow(clamp((c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14),0.0,1.0),vec3(1.0/2.2));
}
vec3 skyLight(vec3 dir, vec3 sun) {
  float up = clamp(dir.y,0.0,1.0);
  vec3 sky = mix(vec3(0.82,0.57,0.38),vec3(0.115,0.275,0.49),sqrt(up));
  float facing = max(dot(dir,sun),0.0);
  sky += vec3(0.78,0.39,0.14)*pow(facing,14.0);
  sky += vec3(3.4,2.55,1.56)*smoothstep(0.99986,0.99998,facing);
  float wisps = sin(10.0*dir.x+17.0*up+1.40*sin(6.0*dir.z))
              + 0.42*sin(26.0*up-3.0*dir.z);
  return mix(sky,vec3(1.00,0.77,0.61),0.23*smoothstep(0.42,1.18,wisps)*smoothstep(0.01,0.12,up));
}
vec3 waterLight(vec3 ray, vec2 xz, vec2 detail, float distanceToWater, float time, vec3 sun) {
  float swell = 0.115*cos(dot(xz,vec2(0.135,0.082))-0.73*time);
  float crossWave = 0.052*cos(dot(xz,vec2(-0.077,0.195))-0.61*time);
  vec2 slope = vec2(swell+crossWave*0.45,swell*0.66-crossWave)+0.74*detail;
  vec3 n = normalize(vec3(-slope.x,1.0,-slope.y));
  float fresnel = 0.033+0.967*pow(1.0-clamp(dot(n,-ray),0.0,1.0),5.0);
  vec3 reflection = reflect(ray,n);
  vec3 water = mix(vec3(0.018,0.128,0.123),skyLight(reflection,sun),fresnel);
  vec3 halfDir = normalize(sun-ray);
  water += vec3(1.6,0.86,0.38)*pow(max(dot(n,halfDir),0.0),125.0);
  float shoal = 1.0-smoothstep(4.0,19.0,length(xz-vec2(-12.0,-45.0)));
  water += vec3(0.022,0.112,0.078)*shoal*(1.0-fresnel);
  float haze = 1.0-exp(-0.00155*distanceToWater);
  return mix(water,skyLight(vec3(ray.x,0.0,ray.z),sun),haze);
}
vec3 objectLight(vec3 pos, vec3 normal, vec3 albedo, vec3 eye, vec3 sun) {
  vec3 n=normalize(normal);
  float diffuse=max(dot(n,sun),0.0), ambient=0.32+0.22*max(n.y,0.0);
  vec3 lit=albedo*(ambient+vec3(1.45,0.99,0.64)*diffuse);
  float haze=1.0-exp(-0.00155*distance(pos,eye));
  return mix(lit,vec3(0.82,0.57,0.38),haze);
}
`;

export const screenVertex = `
in vec3 position;
out vec2 ndc;
void main() {
  ndc=position.xy;
  gl_Position=vec4(position.xy,0.999,1.0);
}
`;
export const objectVertex = `
in vec3 position;
in vec3 normal;
in vec3 color;
uniform mat4 viewProjection;
out vec3 worldPos;
out vec3 worldNormal;
out vec3 vertexColor;
void main(){
  worldPos=position;
  worldNormal=normal;
  vertexColor=color;
  gl_Position=viewProjection*vec4(position,1.0);
}
`;
const literal = value => Number(value).toFixed(10);
const vector = values => 'vec'+values.length+'('+Array.from(values,literal).join(',')+')';
export function objectFragment(sceneData) {
  return `
in vec3 worldPos;
in vec3 worldNormal;
in vec3 vertexColor;
uniform vec3 origin;
const vec3 sunDirection=${vector(sceneData.sunDirection)};
out vec4 fragColor;
`+shading+`
void main() {
  if(worldPos.y<0.0) discard;
  fragColor=vec4(encodeDisplay(objectLight(worldPos,worldNormal,vertexColor,origin,sunDirection)),1.0);
}
`;
}
function detailSource(waves, variant) {
  if (variant === 'filtered' || variant === 'anisotropic') return `
uniform sampler2D slopeTile;
vec2 detailAt(vec2 uv) { return texture(slopeTile,uv).rg*2.0-1.0; }`;
  if (variant !== 'analytic') throw Error('Unknown sea variant: ' + variant);
  const terms = waves.map(([kx,kz,amplitude]) =>
    'vec2('+literal(kx)+','+literal(kz)+') * '+literal(amplitude/Math.hypot(kx,kz))+
    ' * cos(6.28318530718 * dot(vec2('+literal(kx)+','+literal(kz)+'),uv))');
  return 'vec2 detailAt(vec2 uv) { return '+terms.join('\n  + ')+'; }';
}
export function screenFragment(sceneData,variant) {
  return `
in vec2 ndc;
uniform vec3 origin,forward,right,up;
uniform float tanHalfFov,aspect,time;
const vec3 sunDirection=${vector(sceneData.sunDirection)};
const float tileMetres=${literal(sceneData.tileMetres)};
const vec2 drift=${vector(sceneData.drift)};
out vec4 fragColor;
`+shading+detailSource(sceneData.waves,variant)+`
void main() {
  vec3 ray=normalize(forward + right*ndc.x*aspect*tanHalfFov + up*ndc.y*tanHalfFov);
  vec3 light;
  if (ray.y>=-0.0001) {
    light=skyLight(ray,sunDirection);
  } else {
    float distanceToWater=min(2000.0,-origin.y/ray.y);
    vec2 xz=origin.xz+distanceToWater*ray.xz;
    vec2 uv=xz/tileMetres + time*drift;
    light=waterLight(ray,xz,detailAt(uv),distanceToWater,time,sunDirection);
  }
  fragColor=vec4(encodeDisplay(light),1.0);
}
`;
}
