import * as T from 'three';
import { scattering } from './mist.js';
// Ink and ochre stops from the project's local landing study 56cdada6.
// The painted grade interpolates the ramps and preserves lamp highlights.
const stops = {
  rain: [
    '0a1418',
    '11232a',
    '1a3239',
    '24454c',
    '33606a',
    '4f8388',
    '7fa9a4',
    '2b1f17',
    '4a3526',
    '74563a',
    'a58058',
    'cfb185',
    'ece0c2',
  ],
  day: [
    '152429',
    '22383f',
    '304d55',
    '43666c',
    '628787',
    '93aeaa',
    'c3d0cb',
    '3b2b1f',
    '5e4632',
    '876a48',
    'b39470',
    'd8c3a0',
    'f2ead6',
  ],
};
const colors = (keys) => keys.map((k) => new T.Color('#' + k).convertLinearToSRGB());
const rain = colors(stops.rain),
  day = colors(stops.day);
const vertexShader = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const post = (count) => `
varying vec2 v;
uniform sampler2D frame,glow,depth;
uniform vec2 res;
uniform float mode,night;
uniform vec3 palette[13];
${scattering(count)}
float luma(vec3 c){return dot(c,vec3(.28,.6,.12));}
float eyeZ(vec2 p){return .12/(1.000546-texture2D(depth,p).r);}
float occ(vec2 p,float z){
 float ao=0.;
 for(int i=0;i<8;i++){
   float t=float(i)*2.39996;
   vec2 offset=vec2(cos(t),sin(t))*(.005+float(i)*.0029)*res.y/res;
   float d=(z-eyeZ(p+offset))/z;
   ao+=smoothstep(.001,.024,d)*(1.-smoothstep(.035,.139,d));
 }
 return 1.-ao*.078;
}
vec3 film(vec2 p){
 vec3 raw=texture2D(frame,p).rgb;
 if(mode>.5){
   vec2 h=vec2(.236/768.*res.y/res.x,.236/768.);
   raw=(texture2D(frame,p+h).rgb+texture2D(frame,p-h).rgb+texture2D(frame,p+vec2(h.x,-h.y)).rgb+texture2D(frame,p+vec2(-h.x,h.y)).rgb)*.25;
 }
 float z=eyeZ(p);
 vec3 c=scatter(raw*occ(p,z),p,z);
 c+=texture2D(glow,p).rgb*.259;
 c*=1.19-1.03*dot(v-.5,v-.5);
 c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
 c=pow(clamp(c,0.,1.),vec3(.4545));
 c=mix(vec3(luma(c)),c,.84); c=c*.965+.022+vec3(-.003,.004,.009)*night;
 return c;
}
float dither(vec2 cell){
 const float b[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
 return (b[int(mod(cell.x,4.))+4*int(mod(cell.y,4.))]-7.5)/16.;
}
void main(){
 vec2 grid=round((mode>1.5?360.:768.)*res/res.y);
 vec2 cell=floor(v*grid);
 vec2 p=mode>.5?(cell+.5)/grid:v;
 vec3 c=film(p);
 if(mode>.5){
   float pattern=dither(cell);
   float l=luma(c);
   vec3 q=c+pattern*(mode>1.5?.029+.095*night:.009+.013*night);
   float err=100.; vec3 best=palette[0];
   for(int i=0;i<13;i++){
     vec3 d=(q-palette[i])*vec3(.55,.77,.33);
     if(dot(d,d)<err){err=dot(d,d);best=palette[i];}
   }
   if(mode>1.5)c=best;
   else{
     vec3 paint=floor(q*32.+.5)/32.;
     c=mix(paint,best,.112);
     c+=max(vec3(0.),paint-.74)*.19;
   }
   float z=eyeZ(p);
   vec2 px=1./grid;
   float back=max(eyeZ(p+vec2(px.x,0)),eyeZ(p+vec2(0,px.y)));
   if(back>z*1.14&&l<.61)c=mode>1.5?palette[0]:c*.79;
 }else{
   c+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5)*.024;
 }
 gl_FragColor=vec4(c,1.);
}`;
export function finish(renderer, env, antialias = true) {
  const make = (d = true) => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: d });
  const main = make(),
    a = make(false),
    b = make(false);
  // Resolve thin plank gaps before the paint grade quantizes their edges.
  // Check the actual HDR and depth formats, not just the canvas sample limit.
  if (antialias) {
    const gl = renderer.getContext();
    const counts = (format) => gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES);
    const color = counts(gl.RGBA16F);
    const depth = counts(gl.DEPTH_COMPONENT24);
    main.samples = [4, 2].find((n) => color.includes(n) && depth.includes(n)) ?? 0;
  }
  main.depthTexture = new T.DepthTexture(1, 1);
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)),
    cam = new T.Camera();
  quad.frustumCulled = false;
  const glow = new T.ShaderMaterial({
    uniforms: { source: { value: null }, axis: { value: new T.Vector2() }, bright: { value: 1 } },
    vertexShader,
    fragmentShader: `varying vec2 v;uniform sampler2D source;uniform vec2 axis;uniform float bright;
   void main(){vec3 c=vec3(0.);float total=0.;
     for(int i=-7;i<=7;i++){
       float t=float(i);float w=exp(-t*t*.072);
       vec3 s=texture2D(source,v+t*axis).rgb;
       c+=w*max(vec3(0.),s-vec3(.39)*bright);total+=w;
     }
     gl_FragColor=vec4(c/total,1.);
   }`,
  });
  const final = new T.ShaderMaterial({
    uniforms: {
      frame: { value: main.texture },
      emitters: env.pools,
      wet: env.wet,
      seconds: env.time,
      cameraWorld: { value: new T.Matrix4() },
      inverseProjection: { value: new T.Matrix4() },
      glow: { value: b.texture },
      depth: { value: main.depthTexture },
      res: { value: new T.Vector2() },
      mode: { value: 0 },
      night: { value: 1 },
      palette: { value: colors(stops.rain) },
    },
    vertexShader,
    fragmentShader: post(env.pools.value.length),
  });
  function draw(scene, camera, mode, night) {
    const u = final.uniforms;
    renderer.getDrawingBufferSize(u.res.value);
    const { x, y } = u.res.value;
    main.setSize(x, y);
    a.setSize(Math.ceil(x / 5), Math.ceil(y / 5));
    b.setSize(a.width, a.height);
    renderer.setRenderTarget(main);
    renderer.render(scene, camera);
    quad.material = glow;
    const g = glow.uniforms;
    g.source.value = main.texture;
    g.axis.value.set(4.8 / x, 0);
    g.bright.value = 1;
    renderer.setRenderTarget(a);
    renderer.render(quad, cam);
    g.source.value = a.texture;
    g.axis.value.set(0, 4.8 / y);
    g.bright.value = 0;
    renderer.setRenderTarget(b);
    renderer.render(quad, cam);
    quad.material = final;
    u.cameraWorld.value.copy(camera.matrixWorld);
    u.inverseProjection.value.copy(camera.projectionMatrixInverse);
    u.mode.value = mode;
    u.night.value = night;
    u.palette.value.forEach((c, i) => c.copy(day[i]).lerp(rain[i], night));
    renderer.setRenderTarget(null);
    renderer.render(quad, cam);
  }
  return { draw };
}
