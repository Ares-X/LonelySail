/* ============================================================
   Shared wave and sky constants; the GLSL below is still linked by unported passes
   ============================================================ */
const SWELL_BANDS = 3, WIND_SET_END = 12, SURGE_WAVE = 16, NW = SURGE_WAVE + 1, ND = 16; // surface waves, then normal-only detail

const SKY_RADIANCE = `
uniform highp sampler2D uSkyReflection;
vec3 skyRadianceAt(vec2 uv,float lod){
  return textureLod(uSkyReflection,uv,lod).rgb;
}`;
const CLOUD_LIGHT = SKY_RADIANCE + `
uniform float uCloudBase;
vec2 skyProbeUV(vec3 d){
  float az=dot(d.xz,d.xz)>.00000001?atan(d.x,d.z):0.;
  return vec2(az/6.2831853+.5,asin(clamp(d.y,0.,1.))/1.5707963);
}
// Angular transmittance is stored alongside sky radiance. Intersect the
// illumination ray from this point with the deck before looking up its gap.
float deckTransmission(vec3 rel,vec3 key,float lod){
  float reach=max(0.,uCloudBase-rel.y)/max(key.y,.032);
  vec3 hit=rel+key*reach;
  return textureLod(uSkyReflection,skyProbeUV(normalize(hit)),lod).a;
}
vec2 cloudLightAt(vec3 rel,vec3 sun,vec3 moon,vec2 radiance){
  vec2 vis=vec2(1.);
  if(radiance.x>0.) vis.x=mix(.14,1.,deckTransmission(rel,sun,1.6));
  if(radiance.y>0.) vis.y=mix(.14,1.,deckTransmission(rel,moon,1.6));
  return vis;
}`;

const LIGHTNING_TRUNK_SEGMENTS=24, LIGHTNING_BRANCH_SEGMENTS=6;
const LIGHTNING_SEGMENTS=LIGHTNING_TRUNK_SEGMENTS+2*LIGHTNING_BRANCH_SEGMENTS;
const SHOWER_INV_WIDTH=.435;
const SHOWER_WIDTH=1536, SHOWER_HEIGHT=384, SHOWER_STRIPS=16;
const PREC = `#version 300 es\nprecision highp float;\nprecision highp int;\n`;
export { CLOUD_LIGHT, LIGHTNING_BRANCH_SEGMENTS, LIGHTNING_SEGMENTS, LIGHTNING_TRUNK_SEGMENTS, ND, NW, PREC, SHOWER_HEIGHT, SHOWER_INV_WIDTH, SHOWER_STRIPS, SHOWER_WIDTH, SURGE_WAVE, SWELL_BANDS, WIND_SET_END };
