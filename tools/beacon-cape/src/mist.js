// Reconstruct the eye ray from the linear depth of the opaque pass.
// Clip each lamp's scattering column against the first solid surface.
export function scattering(count) {
  return `
 uniform vec4 emitters[${count}];
 uniform mat4 cameraWorld, inverseProjection;
 uniform float wet,seconds;
 float scatterHash(vec2 p){
   vec3 v=fract(p.xyx*vec3(.111,.097,.171));
   v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);
 }
 float vapour(vec2 p){
   vec2 q=floor(p),f=fract(p); f=f*f*(3.-2.*f);
   return mix(mix(scatterHash(q),scatterHash(q+vec2(1,0)),f.x),
     mix(scatterHash(q+vec2(0,1)),scatterHash(q+1.),f.x),f.y);
 }
 vec3 scatter(vec3 radiance,vec2 uv,float depthZ){
   vec3 ray=normalize((inverseProjection*vec4(uv*2.-1.,1.,1.)).xyz);
   float limit=depthZ/max(.1,-ray.z);
   vec3 direction=mat3(cameraWorld)*ray;
   vec3 camera=cameraWorld[3].xyz;
   float ground=1.-smoothstep(6.,31.,camera.y);
   float fog=0.;
   float wind=seconds*.077;
   // Distant salt mist, with a lower, denser bank following the harbour.
   for(int i=0;i<4;i++){
     float t=(float(i)+.56)*.25*min(42.,limit);
     vec3 pos=camera+direction*t;
     vec2 p=(pos.xy+.42*pos.z)*vec2(.16,.32)-vec2(wind,wind*.18);
     float density=.64*vapour(p)+.26*vapour(p*2.21)+.1*vapour(p*5.63);
     fog+=smoothstep(.21,.83,density)*(.41+.59*exp(-abs(pos.y-1.4)*.19));
   }
   float layer=smoothstep(4.,34.,limit)*(.072+.18*fog)*wet*ground;
   radiance=mix(radiance,vec3(.056,.092,.137)*(1.23-.38*night),layer);
   float haze=0.;
   for(int i=0;i<${count};i++){
     vec4 light=emitters[i];
     vec3 offset=light.xyz-camera;
     float t=dot(offset,direction);
     vec3 axis=offset-t*direction;
     float r2=dot(axis,axis);
     float radius=sqrt(r2+.019);
     float visibility=smoothstep(-1.,.83,(limit-t)/radius)*smoothstep(.05,.65,t);
     // Two widths approximate the bright core and lower-density outer mist.
     float lobe=.054/(.037+r2*5.)+.51/(1.+r2*2.8);
     haze+=light.w*visibility*lobe*(1.-smoothstep(2.,8.,r2))*exp(-.041*t);
   }
   return radiance+vec3(1.,.408,.135)*haze*.015*(.28+.72*wet)*(.87+.12*fog);
 }`;
}
