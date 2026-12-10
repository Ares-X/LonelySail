#version 300 es
precision highp float;
precision highp int;

uniform highp sampler2DArray uShoreTravel;
uniform vec4 uShoreRays[2]; // floating-origin centre, inverse span, ready
vec2 shoreSwellControl(vec2 material,vec2 axis,float amplitude) {
  for(int layer=0;layer<2;layer++){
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

uniform vec4 uW[33]; // dir.x, dir.z, k, A
uniform vec4 uW2[33]; // horizontal steepness, bound harmonic, phase, wavelength
uniform float uSetBound;
uniform vec3 uPassageWater; // floating-origin XZ, activity
uniform vec3 uPassageHull; // travel direction and attached shoulder height
uniform vec4 uPassageFront[6]; // emission XZ, radius, amplitude
uniform vec2 uPassageAxis[6];
uniform vec4 uStormSwell[2]; // travel direction, floating-origin phase, amplitude
// Pressure lip followed by a longer drawdown. Its height and derivative
// vanish continuously at both edges of a packet.
vec2 passageProfile(float a){
  float b=(a+1.35)*.64,lip=max(0.,1.-a*a),lee=max(0.,1.-b*b);
  return vec2(lip*lip*lip-.59*lee*lee*lee,6.*(.59*.64*b*lee*lee-a*lip*lip));
}
vec4 stormSwell(vec2 p,float age){
  vec4 result=vec4(0.);
  for(int i=0;i<2;i++){
    vec4 train=uStormSwell[i];
    if(train.w<=0.)continue;
    float phase=mod(dot(p,train.xy)+train.z+11.6*age+216.0*.5,
      216.0)-216.0*.5;
    float a=phase/14.0;
    if(a>1. || a< -3.)continue;
    vec2 profile=passageProfile(a)*train.w;
    result.x+=profile.x;
    result.yz+=profile.y*train.xy/14.0;
    result.w=max(result.w,max(profile.x,0.)/14.0);
  }
  return result;
}
// A heave of the submerged flank sheds a widening shoulder and a following
// drawdown. Return elevation, world-space gradient and lip steepness.
vec4 passageSwell(vec2 p,float age){
  vec4 result=stormSwell(p,age);
  if(uPassageWater.z<=0. || any(greaterThan(abs(p-uPassageWater.xy),vec2(2100.))))return result;
  vec2 fromBody=p-uPassageWater.xy, lateral=vec2(uPassageHull.y,-uPassageHull.x);
  float run=156.-dot(fromBody,uPassageHull.xy), across=dot(fromBody,lateral);
  if(run> -18. && run<355. && abs(across)<245.){
    // The submerged brow piles water against its flanks. The two shoulders
    // widen along the body, lose height and peel into the detached rolls.
    float span=65.+run*(.48-.00033*run), width=15.+.042*run;
    float a=(abs(across)-span)/width;
    float rise=clamp((run+18.)/70.,0.,1.),tail=clamp((run-152.)/203.,0.,1.);
    float lead=rise*rise*(3.-2.*rise),follow=1.-tail*tail*(3.-2.*tail);
    float amplitude=uPassageHull.z*lead*follow;
    vec2 profile=passageProfile(a);
    float slope=amplitude*profile.y/width;
    float edgeSlope=.48-.00066*run+.042*a;
    float along=uPassageHull.z*(6.*rise*(1.-rise)*follow/70.-lead*6.*tail*(1.-tail)/203.);
    result.x+=amplitude*profile.x;
    result.yz+=sign(across)*lateral*slope+uPassageHull.xy*(slope*edgeSlope-profile.x*along);
    result.w=max(result.w,amplitude*max(profile.x,0.)/width);
  }
  for(int i=0;i<6;i++){
    vec4 front=uPassageFront[i]; vec2 d=p-front.xy;
    float radius=front.z-17.5*age;
    float width=24.+.014*radius, dist=sqrt(dot(d,d)+16.);
    float a=(dist-radius)/width;
    if(radius<=0. || a>1. || a< -3.)continue;
    vec2 profile=passageProfile(a);
    vec2 radial=d/dist, axis=uPassageAxis[i];
    float facing=dot(radial,axis), spread=.5+.5*facing;
    float amplitude=front.w*(.20+.80*spread*spread);
    float slope=amplitude*profile.y/width;
    result.x+=amplitude*profile.x;
    result.yz+=slope*radial+front.w*profile.x*.80*spread*(axis-facing*radial)/dist;
    result.w=max(result.w,amplitude*max(profile.x,0.)/width);
  }
  return result;
}
bool inWindSet(int i){return i>=3 && i<12;}
// Sum-frequency bound waves rise where neighbouring crests meet, then dissolve
// as they disperse. sc holds the group's sine and cosine displacements in metres.
float boundSet(vec2 sc){return uSetBound*(.82*(sc.x*sc.x-sc.y*sc.y)-1.36*sc.x*sc.y);}
// Height and its phase derivative. The bound harmonic travels with its
// parent crest, sharpening the front and lengthening the rear shoulder.
vec2 waveProfile(float s,float c,float shape){
  return vec2(s+shape*(.82*(s*s-c*c)-1.36*s*c),
              c+shape*(3.28*s*c-1.36*(c*c-s*s)));
}
// Convert only the leading incoming band's elevation. Keep its horizontal
// particle map, including the inverse used for ship buoyancy, unchanged.
vec3 shoreSwell(vec2 q,float age,float lod,float harmonic){
  vec4 w=uW[0],b=uW2[0];
  vec2 field=shoreSwellControl(q,w.xy,w.w);
  if(field==vec2(0.))return vec3(0.);
  float phase=w.z*dot(w.xy,q)+b.z+sqrt(9.81*w.z)*age;
  float moved=phase+field.x,shape=b.y*harmonic;
  float correction=(1.+field.y)*waveProfile(sin(moved),cos(moved),shape).x-
    waveProfile(sin(phase),cos(phase),shape).x;
  return vec3(field,w.w*lod*correction);
}
// Position of the near-field mesh at contact. A positive age reconstructs a past wave phase.
vec3 nearWavePoint(vec2 q,float age){
  vec2 xz=q,packet=vec2(0.); float y=0.;
  y+=shoreSwell(q,age,smoothstep(1.,2.,uW2[0].w),smoothstep(2.,4.,uW2[0].w)).z;
  for(int i=0;i<17;i++){
    vec4 w=uW[i],b=uW2[i]; if(i==16 && w.w==0.)break;
    float th=w.z*dot(w.xy,q)+b.z+sqrt(9.81*w.z)*age;
    float s=sin(th),c=cos(th),a=w.w*smoothstep(1.,2.,b.w);
    if(inWindSet(i))packet+=a*vec2(s,c);
    xz+=b.x*a*c*w.xy;
    float shape=b.y*smoothstep(2.,4.,b.w);
    y+=a*waveProfile(s,c,shape).x;
  }
  return vec3(xz.x,y+boundSet(packet)+passageSwell(xz,age).x,xz.y);
}

      layout(location=0) in vec2 aGrid;layout(location=1) in vec4 aHead;layout(location=2) in vec4 aLife;
      uniform mat4 uVP;uniform vec2 uOffset; uniform float uTime;
      out vec3 vWater,vWaterN;flat out vec3 vCenter;flat out vec4 vLife;flat out float vRadius;
      void main(){
        float t=uTime, seed=aLife.x, r=aHead.z;
        vec2 anchor=uOffset+aHead.xy;
        vec2 drift=vec2(1.7*sin(seed+.084*t)+.38*sin(seed*2.+t*.22),1.25*cos(seed+.079*t));
        vec3 water=nearWavePoint(anchor+drift,0.);
        float cycle=t*aLife.y+seed, impulse=pow(.5+.5*cos(cycle),3.);
        // The squeeze pushes the animal up; the relaxed bell sinks back into the swell.
        float lift=.105*sin(cycle+.10)+.037*sin(2.*cycle-.24);
        vCenter=water-vec3(0.,aHead.w+r*(.75+.15*impulse-lift),0.);
        vLife=vec4(cycle,seed,impulse,aLife.w);vRadius=r;
        vec2 q=anchor+drift+aGrid*(3.7*r+1.25);
        vWater=nearWavePoint(q,0.);
        vec3 dx=nearWavePoint(q+vec2(.18,0.),0.)-vWater;
        vec3 dz=nearWavePoint(q+vec2(0.,.18),0.)-vWater;
        vWaterN=normalize(cross(dz,dx));
        gl_Position=uVP*vec4(vWater+vec3(0.,.045,0.),1.);
      }