// Optical depth and scattering shared by the offshore atlas and the finite local rain path.
const SHOWER_INV_WIDTH=.435;
const NEAR_RAIN_LIMIT=220;
const NEAR_RAIN_PATH = `
// Complementary extinction weights let the local depth pass stop at a sail
// or wave while the panoramic atlas keeps the long extinction path.
float nearRainShare(float range){return 1.-clamp((range-80.)/(${NEAR_RAIN_LIMIT}.-80.),0.,1.);}
float nearRainLength(float range){
  float blend=clamp(range-80.,0.,${NEAR_RAIN_LIMIT}.-80.);
  return min(range,80.)+blend*(1.-.5*blend/(${NEAR_RAIN_LIMIT}.-80.));
}
`;
const RAIN_TRANSPORT = NEAR_RAIN_PATH + `
vec2 deckRainSegment(float eyeHeight,float slope,float from,float to){
  if(abs(slope)<.0001) return eyeHeight>=-8. && eyeHeight<=410. ? vec2(from,to) : vec2(from);
  vec2 edge=(vec2(-8.,410.)-eyeHeight)/slope;
  float first=clamp(min(edge.x,edge.y),from,to);
  return vec2(first,clamp(max(edge.x,edge.y),first,to));
}
mat2 showerWindFrame(vec2 cloudWind){
  vec2 wind=normalize(cloudWind+vec2(.0001,0.));
  return mat2(wind.x,wind.y,wind.y,-wind.x);
}
vec3 showerNoiseSeed(float radius,mat2 basis,vec2 cloudOff){
  vec3 seed=fract(radius*vec3(.0171,.0563,.0379));
  seed.xz-=basis*cloudOff*.16;
  return seed;
}
vec3 showerVolumeCoordinates(vec3 position){
  return (position-vec3(0.,.78,0.))*vec3(${SHOWER_INV_WIDTH},.66,${SHOWER_INV_WIDTH});
}
vec3 showerProfile(vec3 p,vec4 bulk,vec4 lobes){
  vec2 q=(p.xz-vec2(.39*(p.y-.68),0.))*vec2(.64,.84)+(bulk.ag-.5)*.48;
  float bank=1.-dot(q,q);
  vec2 tower=q-vec2(-.40,.28), shelf=q-vec2(.26,-.47);
  float lift=.73*exp(-3.5*dot(tower,tower))+.39*exp(-5.8*dot(shelf,shelf));
  float base=.68+.15*p.x+.42*(bulk.a-.5)+.23*(lobes.g-.5)-.14*lift;
  float crown=.87+.31*bank+lift+.78*(bulk.g-.5)+.40*(lobes.b-.5);
  return vec3(bank,base,crown);
}
// Rain shares the same fall path, evaporation and wind drift on both sides
// of the local/panoramic hand-off. Return density and the broad rain band.
vec2 showerRain(vec3 p,float radius,float base,float wind,vec3 seed,highp sampler3D noiseMap){
  if(p.y>=base+.18) return vec2(0.);
  float fall=max(.75-p.y,0.);
  vec2 foot=p.xz-vec2((.27+.76*wind)*fall,(.39*sin(radius*.0563)+.18*fall)*fall);
  vec3 uv=vec3(foot*vec2(.62,.94),p.y*.27)+seed.zxy;
  vec4 gust=textureLod(noiseMap,uv,0.);
  vec2 core=foot*vec2(.83,1.07)+(gust.ga-.5)*.50;
  float supply=1.-smoothstep(.28,1.20,length(core)+.15*(gust.b-.5));
  if(supply<=0.) return vec2(0.);
  vec3 trail=vec3(foot.x*.65+foot.y*.19,foot.y*2.65+fall*.32,p.y*.40);
  float streak=textureLod(noiseMap,trail+seed+gust.abg*.24,0.).g;
  float bands=smoothstep(.23,.76,streak*.62+gust.g*.38);
  float evaporation=mix(.16,.53,1.-supply)+.24*(gust.a-.5);
  float survives=mix(smoothstep(evaporation-.22,evaporation+.20,p.y),1.,supply);
  float density=supply*survives*(.41+1.31*bands)*(.73+.27*smoothstep(.015,.32,p.y))
                *(1.-smoothstep(base-.18,base+.18,p.y));
  return vec2(density,bands);
}
vec3 rainAirlight(vec3 fog,vec3 ambient,vec3 direct,vec3 ray,vec3 key){
  vec3 fill=mix(ambient,vec3(dot(ambient,vec3(.24,.62,.14))),.53);
  return fog*.59+fill*.20+direct*(.010+.17*pow(max(0.,dot(ray,key)),5.));
}
vec3 showerAirlight(vec3 light,vec3 fog,float bands,float height){
  float low=1.-smoothstep(.015,.32,height);
  return mix(light*(1.13-.46*bands),fog*.56,low*.37);
}
`;
