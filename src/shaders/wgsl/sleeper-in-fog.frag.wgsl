// The sleeper's fog: the mist, the spray and the high cloud in front of a body drawn into an image of its own
// (sleeper-body), and that body seen through them. Lengths are in the sleeper's own frame, 270 m to one.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uAnchor: vec3<f32>,
    uLocalEye: vec3<f32>,
    uTurn: vec2<f32>,
    uScale: f32,
    uT: f32,
    uWeather: f32,
    uFlash: f32,
    uFogDen: f32,
    uPassFade: f32,
    uFogReach: f32,
    uDrift: vec2<f32>,
    uMist: vec3<f32>,
    uOverhead: vec3<f32>,
    uReefAir: vec4<f32>,
    uBodyShare: vec2<f32>, // pixels of that image to one of this pass
    uEyes: array<vec4<f32>, 2>, // where the two eyes are now, and how much of each shows
}

struct FragmentOutput {
    @location(0) member: vec4<f32>,
    @builtin(frag_depth) member_1: f32,
}

@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
// Light off the hide, and the distance along the ray in alpha; zero where there is only air.
@group(1) @binding(1) var uBody_image: texture_2d<f32>;

const veilMin: vec3f = vec3f(-1.75,-.22,-1.3); const veilMax: vec3f = vec3f(1.75,1.48,1.3);
fn veilWorld(p: vec3f) -> vec3f {
  return unnamed.uAnchor+unnamed.uScale*vec3f(unnamed.uTurn.x*p.x+unnamed.uTurn.y*p.z,p.y,unnamed.uTurn.x*p.z-unnamed.uTurn.y*p.x);
}

fn veilHash(p0: vec3f) -> f32 {
  var p = p0;

  p=fract(p*vec3f(.1031,.1030,.0973)); p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
fn veilNoise(p: vec3f) -> f32 {

  var i: vec3f = floor(p); var f: vec3f = fract(p); f=f*f*(3.-2.*f);
  var v: vec4f = mix(vec4f(veilHash(i),veilHash(i+vec3f(0,1,0)),veilHash(i+vec3f(0,0,1)),veilHash(i+vec3f(0,1,1))),
             vec4f(veilHash(i+vec3f(1,0,0)),veilHash(i+vec3f(1,1,0)),veilHash(i+vec3f(1,0,1)),veilHash(i+1.)),f.x);
  return mix(mix(v.x,v.y,f.y),mix(v.z,v.w,f.y),f.z);
}
fn veilInterval(ro: vec3f, dir: vec3f, lo: vec3f, hi: vec3f) -> vec2f {

  var safeDir: vec3f = select(vec3f(.00001), dir, ((abs(dir)) > (vec3f(.00001))));
  var a: vec3f = (lo-ro)/safeDir; var b: vec3f = (hi-ro)/safeDir;
  var near: vec3f = min(a,b); var far: vec3f = max(a,b);
  return vec2f(max(0.,max(near.x,max(near.y,near.z))),min(far.x,min(far.y,far.z)));
}
// x = opacity; y = source radiance relative to unnamed.uMist; z = extinction-weighted ray distance.
fn sleeperSpindrift(ro: vec3f, rd: vec3f, start: f32, end: f32, wind: vec2f, time: f32, nearReef: f32) -> vec3f {

  var span: vec2f = veilInterval(ro,rd,vec3f(-1.38,-.009,-1.02),vec3f(1.46,.139,1.05));
  var a: f32 = max(start,span.x); var b: f32 = min(end,span.y);
  if(b<=a) { return vec3f(0.); }
  var sum: vec3f = vec3f(0.);
  for (var j: i32 = 0;j<6;j++) {
    var k: f32 = f32(j); var angle: f32 = 1.0472*k+.23*sin(k*3.2+.4);
    var radial: vec2f = vec2f(cos(angle),sin(angle)); var tangent: vec2f = vec2f(-radial.y,radial.x);
    var swell: f32 = .5+.5*sin(time*.37+k*2.67);
    var foot: vec2f = vec2f(.075,-.02)+radial*vec2f(.85,.59)+wind*(.015+.044*swell);
    var height: f32 = .026+.023*swell+.008*sin(k*1.7);
    // A wind shear bends high spray inland without moving the place the swell breaks.
    var o: vec2f = ro.xz-foot-wind*(ro.y-height)*1.46; var d: vec2f = rd.xz-wind*rd.y*1.46;
    var axes: vec3f = vec3f(.45+.09*sin(k*3.1),height+.013,.17+.048*swell);
    var q: vec3f = vec3f(dot(o,tangent),ro.y-height,dot(o,radial))/axes;
    var v: vec3f = vec3f(dot(d,tangent),rd.y,dot(d,radial))/axes;
    var vv: f32 = dot(v,v); var t: f32 = -dot(q,v)/vv;
    var nearest: vec3f = q+t*v;
    var chord: f32 = 1.-dot(nearest,nearest);
    if(chord<=0.) { continue; }
    var halfSpan: f32 = sqrt(chord/vv); var lo: f32 = max(a,t-halfSpan); var hi: f32 = min(b,t+halfSpan);
    if(hi<=lo) { continue; }
    var mid: f32 = .5*(lo+hi); var len: f32 = hi-lo;
    var p: vec3f = ro+rd*mid; var m: vec3f = q+mid*v;
    // Integral of the parabolic extinction profile over the clipped chord.
    var depth: f32 = len*max(0.,1.-dot(m,m)-vv*len*len/12.);
    var cell: vec3f = vec3f(dot(p.xz,tangent)*9.-time*.18, p.y*24.-time*.09,
                   dot(p.xz,radial)*12.-time*.13+k*6.);
    var curl: f32 = veilNoise(cell);
    var torn: f32 = veilNoise(cell*2.17+vec3f(.85*curl,-1.6*curl,k));
    var spray: f32 = smoothstep(.19,.74,.66*curl+.34*torn);
    var crest: f32 = (1.-smoothstep(.07,.34,abs(m.y-.50+.32*m.x+.72*(curl-.5))))
               *smoothstep(.40,.76,torn);
    var dm: f32 = depth*(.18+.82*spray+.46*crest)*(.82+.35*swell);
    var silver: f32 = .71+.37*smoothstep(-.48,.74,m.y)+.40*crest;
    if(nearReef>.001){
      // When a swell breaks, the crest blows into a brief fan of drops. The
      // foot stays at the reef while the finest droplets outrun the foam.
      var burst: f32 = smoothstep(.28,.87,swell);
      var plume: vec2f = vec2f(dot(p.xz-foot,tangent),p.y+.016*sin(14.*p.x-3.1*k));
      var shred: vec3f = vec3f(plume.x*52.-time*.24,(plume.y-.51*plume.x)*86.-time*.37,
                     dot(p.xz-foot,radial)*36.+k);
      var wisps: f32 = veilNoise(shred+vec3f(1.4*curl,1.8*torn,-1.6*curl));
      var droplets: f32 = veilNoise(2.4*shred+vec3f(wisps*2.,k,2.4*torn));
      var sprayTip: f32 = smoothstep(.38,.79,.55*wisps+.45*droplets)
                    *smoothstep(-.4,.60,m.y+1.15*(curl-.5));
      // A breaker has a narrow jet at its foot, and a broader fan where
      // the wind tears it apart. The finest drops catch light high in the fan.
      var heightInFan: f32 = clamp(p.y/(2.*height+.013),0.,1.);
      var along: f32 = dot(p.xz-foot,tangent)-(.22+.18*curl)*p.y;
      var fanWidth: f32 = .042+.094*heightInFan;
      var spread: f32 = (along+.026*(wisps-.5))/fanWidth;
      var jet: f32 = exp(-2.2*spread*spread)*(1.-smoothstep(.62,.98,heightInFan+.20*(.5-wisps)));
      var grains: f32 = veilNoise(shred*4.7+vec3f(3.1*droplets,-1.3*torn,k));
      var atomized: f32 = smoothstep(.43,.74,.48*droplets+.52*grains);
      dm+=nearReef*depth*burst*jet*(2.6+4.2*wisps);
      silver+=nearReef*burst*jet*(1.9+7.8*atomized)*(.51+.78*heightInFan);
      dm*=1.+nearReef*burst*.90*sprayTip;
      silver+=nearReef*burst*sprayTip*1.2*crest;
    }
    sum+=dm*vec3f(1.,silver,mid);
  }
  if(sum.x<=.0001) { return vec3f(0.); }
  return vec3f(1.-exp(-2.1*sum.x),sum.yz/sum.x);
}

fn reefAxes(v: vec2f) -> vec2f {

  return vec2f(unnamed.uReefAir.z*v.x+unnamed.uReefAir.w*v.y,unnamed.uReefAir.z*v.y-unnamed.uReefAir.w*v.x);
}
fn saltMist(p0: vec3f) -> f32 {
  var p = p0;

  // Salt fog travels over the stationary reef while the body passes through.
  let reef = reefAxes(p.xz)+unnamed.uReefAir.xy;
  p.x = reef.x; p.z = reef.y;
  var shear: f32 = p.y-.32*p.x+.08*p.z-.052*sin(2.7*p.x+3.2*p.z);
  var q: vec3f = vec3f(p.x*3.43+p.z*.61, shear*7.7, p.z*3.74);
  let wind = reefAxes(unnamed.uDrift)*unnamed.uT*.056;
  q.x -= wind.x; q.z -= wind.y; q.y-=unnamed.uT*.027+.71*sin(p.z*2.57+.8*p.x);
  var roll: f32 = veilNoise(q*.52+vec3f(4.6,-.81,2.49));
  q+=vec3f(.94,1.69,-.71)*roll;
  var core: f32 = veilNoise(q);
  var skin: f32 = veilNoise(q*2.39+vec3f(core*1.54,-roll*1.89,unnamed.uT*.018));
  var fray: f32 = veilNoise(q*6.13+vec3f(-skin*2.,core*1.7,roll));
  return .51*core+.31*skin+.18*fray;
}
// Wind shear turns the tops of the billows over their slower bases. The
// projected thickness, transmitted light and underside shade share one field.
fn sleeperRoll(p: vec3f, field: f32, time: f32) -> vec2f {

  var down: f32 = p.x+.13*p.z;
  var flow: vec3f = vec3f(3.65*down-.033*time,4.1*p.z+.023*time,5.8*(p.y-.18*down)-.042*time);
  var eddy: f32 = veilNoise(flow+vec3f(2.6,5.1,-2.3));
  var swing: f32 = .029*sin(3.4*down+.42*p.z-.042*time)+.22*(eddy-.5);
  var slope: f32 = p.y-.23*down+.11*down*down-swing-.21*(field-.50);
  var bow: f32 = .115*sin(3.1*down+.051*time)+.065*sin(7.7*down-.25*time);
  // Air follows the outer hanging arms, lifts around the near shoulder,
  // then loses height as it spills into the hollow on the far side.
  var lift: f32 = .082+.077*exp(-pow(abs((down+.58)/.22),2.))+.060*exp(-pow(abs((down+.11)/.23),2.));
  var shoulderLee: f32 = .084*exp(-pow(abs((down-.09)/.39),2.))-lift;
  var upper: vec2f = vec2f((slope-.392+shoulderLee-.024*sin(3.*down+.04*time))/.106,
                  (p.z-.43-bow)/.32);
  var lower: vec2f = vec2f((slope-.232+.025*cos(3.85*down))/.12,
                  (p.z-.64+.7*bow)/.37);
  // The shear tears the condensate into ribbons several metres thick. Its
  // transverse displacement is shared by the dense core and the sunlit lip.
  var thread: vec3f = vec3f(12.*down+.61*p.z,29.*slope,9.2*p.z)
              +vec3f(.86*eddy,1.9*field,-.8*eddy)-vec3f(.104,.033,.070)*time;
  var fray: f32 = veilNoise(thread);
  var lint: f32 = veilNoise(thread*2.05+vec3f(1.5*fray,-.84*eddy,1.42*field));
  var billow: f32 = .58*eddy+.31*fray+.11*lint;
  var top: f32 = max(0.,1.-dot(upper,upper)+1.64*(billow-.50));
  var low: f32 = max(0.,1.-dot(lower,lower)+1.05*(billow-.48));
  var rayUp: vec2f = upper+vec2f(1.,-.18);
  var rayLow: vec2f = lower+vec2f(.86,-.17);
  var shade: f32 = top*max(0.,1.-dot(rayUp,rayUp))+.65*low*max(0.,1.-dot(rayLow,rayLow));
  var diffuse: f32 = exp(-2.7*shade);
  var crown: f32 = smoothstep(-.26,1.1,upper.x+.44*(fray-.46));
  var rim: f32 = smoothstep(.13,.82,fray+.43*(lint-.49));
  var tuft: f32 = smoothstep(.22,.70,.57*field+.24*fray+.19*lint);
  var heel: f32 = exp(-pow(abs((p.z-.66+.13*p.x)/.44),2.))*(1.-smoothstep(.01,.31,p.y-.12*down+.115*(fray-.48)));
  // The forelimb shelters a strip of air from blown water
  // near the skin. Higher spray can still cross in front of the shoulder.
  var foreLee: vec3f = vec3f((p.x-.045-.065*p.z)/.275,(p.y+.31*p.z-.685)/.24,(p.z-.57)/.52);
  var shelter: f32 = exp(-dot(foreLee,foreLee));
  var leeDepth: f32 = (down+.049)/.45;
  var hollow: f32 = exp(-leeDepth*leeDepth)*smoothstep(.25,.53,p.y+.13*max(0.,p.z-.22)+.24*(.52-field));
  var density: f32 = (3.5*top*top+3.8*low*low+3.3*heel)*(.078+1.23*tuft)*(1.-.94*hollow);
  // The low sun exposes the top of each roll while its undercut stays dark.
  var right: f32 = smoothstep(-.18,.74,down);
  var light: f32 = .20+.32*eddy+.21*tuft+(.29+.74*crown*rim+.21*right)*diffuse+.46*right;
  var western: f32 = exp(-pow(abs((down+.65)/.40),2.))*(1.-smoothstep(.29,.51,p.y));
  light+=.38*right*crown*diffuse*rim+.20*lint*diffuse*tuft+western*(.17+.52*rim)*(.25+.75*diffuse);
  // The high opening behind the scapula only illuminates air with a
  // clear path past the head. A broad source leaves a soft penumbra in
  // the descending spray; the tips of the lit eddies can cross it.
  var shadowCoord: vec3f = (p-vec3f(-.34,.81,.12))/vec3f(.31,.32,.42);
  var skyRay: vec3f = vec3f(.35,.67,-.66)/vec3f(.31,.32,.42);
  var toBrow: f32 = clamp(-dot(shadowCoord,skyRay)/dot(skyRay,skyRay),0.,.95);
  var miss: vec3f = shadowCoord+skyRay*toBrow;
  var penumbra: f32 = (1.-smoothstep(.57,1.58,dot(miss,miss)))*smoothstep(.03,.25,toBrow);
  light*=1.-.51*penumbra*(1.-.23*rim*crown);
  density*=(1.-.23*penumbra*(1.-tuft))*(1.-.50*shelter);
  light*=1.-.21*shelter;
  // At the seaward edge, spray crosses the opening below the pinion.
  // Light penetrates its blowing tops; the hollow beneath stays shaded.
  var access: f32 = smoothstep(-.27,.50,down+.17*(eddy-.5));
  var slit: f32 = exp(-4.8*(p.z-.45)*(p.z-.45));
  light+=access*slit*(.72+.28*tuft)*(.73+.36*diffuse);
  // A separate upwind break lets the low cloud tongue cross the outer arms.
  var driftLip: vec3f = vec3f((down+.72)/.24,(p.z-.49)/.37,(p.y-.29-.22*(field-.5))/.18);
  var sunward: f32 = exp(-dot(driftLip,driftLip));
  light+=sunward*(.94+.53*tuft)*(.53+.47*diffuse);
  density+=sunward*tuft*(1.25+.80*rim);
  return vec2f(density,light);
}

@fragment
fn main(@location(0) vBound: vec3f, @builtin(position) pixel: vec4<f32>) -> FragmentOutput {
  var o: vec4f;

  var ro: vec3f = unnamed.uLocalEye; var dir: vec3f = normalize(vBound-ro);
  var air: vec2f = veilInterval(ro,dir,veilMin,veilMax);
  if(air.y<=air.x) { discard; }
  let size = vec2<i32>(textureDimensions(uBody_image));
  let at = pixel.xy*unnamed.uBodyShare-.5; let corner = vec2<i32>(floor(at)); let f = fract(at);
  var body: vec4f = vec4f(0.); var solid: f32 = 0.;
  for (var i: i32 = 0;i<4;i++) {
    let step = vec2<i32>(i&1,i>>1u);
    let texel = textureLoad(uBody_image, clamp(corner+step,vec2(0i),size-1i), 0i);
    let weight = select(1.-f.x,f.x,step.x==1i)*select(1.-f.y,f.y,step.y==1i);
    if(texel.w>0.) { body+=weight*texel; solid+=weight; }
  }
  let hit = solid>.004; body=body/max(solid,.004);
  let t = body.w;
  // Integrate only the mist between the viewer and the first solid surface.
  var end: f32 = mix(air.y, min(t,air.y), solid); var stride: f32 = (end-air.x)/12.;
  var optical: f32 = 0.; var moment: f32 = 0.; var scatterLight: f32 = 0.;
  var localBody: f32 = (1.-smoothstep(695.,900.,length(ro.xz)*unnamed.uScale))*(1.-unnamed.uFogReach);
  var highMist: vec3f = vec3f(0.); // optical mass, incident light, first moment
  var bankThrough: f32 = 1.; var bankLight: f32 = 0.; var bankDepth: f32 = 0.;
  for (var j: i32 = 0;j<12;j++){
    var at: f32 = air.x+(f32(j)+.5)*stride;
    var p: vec3f = ro+dir*at;
    var edge: f32 = 1.-smoothstep(.58,1.,length(vec3f(p.x/1.72,(p.y-.4)/1.07,p.z/1.28)));
    if(edge<.003) { continue; }
    var field: f32 = saltMist(p);
    var shear: f32 = p.y-.43*p.x+.09*p.z-.073*sin(3.8*p.z+2.2*p.x+unnamed.uT*.030);
    var front: f32 = 1.-smoothstep(.18,1.02,abs(p.z-.28+.09*sin(3.2*p.x)));
    var lift: f32 = shear-.25-.51*(field-.5);
    var shelf: f32 = exp(-lift*lift/.0083)*front;
    var wake: f32 = shear-.44+.062*sin(4.21*p.x-1.3*p.z)+.26*(field-.5);
    var trailing: f32 = exp(-wake*wake/.0038)*smoothstep(-.23,.48,p.x+.28*p.z);
    var fibres: f32 = veilNoise(vec3f(7.3*p.x+.64*p.z-unnamed.uT*.07,28.*shear+3.56*field,5.41*p.z));
    var torn: f32 = smoothstep(.25,.68,.63*field+.37*fibres);
    var crown: f32 = 1.-smoothstep(.40,.89,p.y);
    var lower: f32 = 1.-smoothstep(.02,.67,p.y+.26*(field-.51));
    var density: f32 = edge*(.017+.31*lower+(2.29*shelf+1.09*trailing)*crown)*torn;
    var dm: f32 = stride*density;
    var lee: f32 = exp(-((p.x-.04-.20*p.z)/.55)*((p.x-.04-.20*p.z)/.55)-((p.z+.17)/.66)*((p.z+.17)/.66));
    var lip: f32 = shelf*smoothstep(.36,.77,.66*field+.34*fibres);
    scatterLight+=dm*(.37+.64*fibres+.43*field-.32*lee+.94*lip);
    optical+=dm; moment+=dm*at;
    // The seawind lifts two rolls off the bank. Their cores travel along the
    // swell, while shallower wisps blow through the gaps on the near side.
    if(localBody>.001 && p.y<.85){
      var roll: vec2f = sleeperRoll(p,field,unnamed.uT);
      var mass: f32 = stride*edge*localBody*roll.x;
      var through: f32 = exp(-mass);
      bankLight+=bankThrough*(1.-through)*roll.y;
      bankDepth+=bankThrough*(1.-through)*at;
      bankThrough*=through;
    }
    if(p.y>.54 && p.y<1.24){
      // Air crosses the brow at a different depth from the wisps that wrap the
      // back of the skull and the broken pinion. The rock clips each light path.
      var floatY: f32 = .039*sin(unnamed.uT*.091+3.3*p.z)+.027*sin(4.8*p.x-unnamed.uT*.073);
      var brow: f32 = p.y-.79-.19*p.x+.10*p.z-floatY;
      var crownLayer: f32 = p.y-.97-.14*p.x+.17*p.z-.081*sin(2.6*p.x+p.z)+floatY;
      var wingLayer: f32 = p.y-.67-.25*p.x+.095*p.z+.094*sin(3.1*p.x-2.6*p.z+unnamed.uT*.032);
      var face: f32 = exp(-((p.x+.38)/.48)*((p.x+.38)/.48)-((p.z-.43)/.36)*((p.z-.43)/.36)
                     -((brow-.23*(field-.49))/.091)*((brow-.23*(field-.49))/.091));
      var crownHaze: f32 = exp(-((p.x+.06)/.62)*((p.x+.06)/.62)-((p.z-.16)/.48)*((p.z-.16)/.48)
                          -((crownLayer+.29*(field-.49))/.111)*((crownLayer+.29*(field-.49))/.111));
      var pinion: f32 = exp(-((p.x-.78)/.69)*((p.x-.78)/.69)-((p.z+.21)/.55)*((p.z+.21)/.55)
                       -((wingLayer-.31*(field-.49))/.108)*((wingLayer-.31*(field-.49))/.108));
      var braid: vec3f = vec3f(8.1*p.x-unnamed.uT*.084,19.*(p.y-.31*p.x+.083*p.z),6.7*p.z-unnamed.uT*.053);
      var eddy: f32 = veilNoise(braid+vec3f(field*1.8,-1.5*field,fibres*.9));
      var filigree: f32 = veilNoise(braid*2.41+vec3f(2.*eddy,field,0.));
      var thread: f32 = smoothstep(.32,.68,.51*eddy+.31*field+.18*filigree);
      // The open lee beneath the brow stays in shadow. Behind the ear a
      // receding skein crosses the nape and scatters the cloud opening.
      var nearBrow: f32 = smoothstep(.17,.42,p.z)*(1.-smoothstep(-.21,-.04,p.x));
      var slip: f32 = p.y-.746-.12*p.x+.21*(p.z-.36)+.035*sin(3.*p.x-.039*unnamed.uT);
      var pocket: vec3f = vec3f((p.x+.055)/.177,(p.z-.39)/.32,
                       (slip-.20*(field-.5)-.035*(filigree-.5))/.097);
      var nape: f32 = exp(-dot(pocket,pocket));
      var amount: f32 = stride*edge*thread*(.97*face*(1.-.86*localBody*nearBrow)
         +1.61*crownHaze*(1.-.67*localBody*nearBrow)+1.53*pinion*(1.-.63*localBody*smoothstep(.64,.96,p.y)));
      // A window in front of the collar exposes the weighted shoulder and
      // cheeks; the higher skein still crosses behind the skull.
      var leeWindow: f32 = exp(-pow(abs((p.x+.08)/.32),2.))*smoothstep(.13,.35,p.z)
                         *(1.-smoothstep(.72,.89,p.y+.18*(field-.5)));
      amount*=1.-.69*localBody*leeWindow;
      var leeScud: f32 = stride*edge*localBody*nape*(.73+4.4*thread);
      highMist+=amount*vec3f(1.,.69+.65*filigree+.39*eddy,at)
               +leeScud*vec3f(1.,.30+.66*eddy+.39*filigree,at);
    }
  }
  var strength: f32 = unnamed.uWeather*unnamed.uPassFade*(1.-.68*unnamed.uFogReach);
  var mist: f32 = (1.-exp(-optical*1.16))*strength*.77;
  var elevation: f32 = smoothstep(.015,.48,dir.y);
  var vapour: vec3f = mix(unnamed.uMist*vec3f(.51,.60,.61),unnamed.uOverhead*vec3f(.46,.57,.60),elevation*.89)+vec3f(.17,.21,.25)*unnamed.uFlash;
  var incident: f32 = scatterLight/max(.001,optical);
  var airSource: vec3f = vapour*mix(1.,incident,smoothstep(.001,.07,optical));
  var rgb: vec3f = airSource*mist; var alpha: f32 = mist;
  var depth: f32 = select(end, moment/max(optical,.00001), mist>.001);
  if(hit){
    var p: vec3f = ro+t*dir;
    var field: f32 = saltMist(p+vec3f(.13,.08,.21));
    var sling: f32 = p.y-.29*p.x-.18*sin(p.z*3.7+p.x+unnamed.uT*.027);
    var lift: f32 = (sling-.32-.37*(field-.5))/.15;
    var tongue: f32 = exp(-lift*lift);
    // The gaps climb and close slowly; dense spray hides the chest at sea level.
    var drift: f32 = .52+.28*sin(.088*unnamed.uT+.67)+.20*sin(.157*unnamed.uT-1.31);
    var band: f32 = p.y+.14*p.x+.16*(field-.52);
    var gap: f32 = smoothstep(.23,.74,.83*drift+.76*(.72-field));
    var above: f32 = smoothstep(-.08,.58,band);
    var clarify: f32 = clamp((.23+.77*gap)*(.14+.86*above)*(1.-.47*smoothstep(.49,.75,field))+.20*unnamed.uFlash,0.,1.);
    var range: f32 = exp(-max(0.,t*unnamed.uScale-260.)*unnamed.uFogDen*mix(.22,.07,above));
    var opening: f32 = smoothstep(.44,.77,p.y+.11*p.x)*gap*(.72+.28*(1.-field));
    var transmission: f32 = exp(-optical*.83)*range*mix(clarify,1.,opening*.81)*(1.-.47*tongue);
    // The distant membrane and rear flank sit behind the near shoulder's cloud shadow.
    var behind: f32 = smoothstep(.05,.77,p.x)*(1.-smoothstep(-.10,.26,p.z));
    transmission*=1.-behind*(.42+.36*field)*(1.-.51*smoothstep(.65,1.05,p.y));
    var nearShoulder: f32 = smoothstep(-.12,.12,p.z)*(1.-smoothstep(.27,.52,abs(p.x-.13)));
    transmission=mix(transmission,max(transmission,.79*gap),nearShoulder*smoothstep(.32,.67,p.y)*.70);
    // The body stops the light of the sky behind it however thick the air before it is; the air only takes its colour. The
    // gap in the cloud is so bright that a few hundredths of it would still show as a streak across a wing. Its foot is lost
    // in the spray, and once it is back in the even fog of the offing whole parts of it come and go.
    let offing = smoothstep(.25,.85,unnamed.uFogReach);
    let present = smoothstep(0.,.6,unnamed.uWeather*unnamed.uPassFade);
    var coverage: f32 = present*(1.-.42*unnamed.uFogReach)*smoothstep(.02,.52,band)*(.22+.78*smoothstep(.01,.16,transmission));
    coverage = mix(present*smoothstep(-.02,.36,band),coverage,offing);
    // Banks as wide as a wing cross in front of it and hide the wings by turns. They lay the colour of the air over it: the
    // body still stands between the ship and the light of the sky. Only from afar, in even fog, does a wing fade out.
    let bankAt = p*vec3f(1.25,1.9,1.25)+vec3f(unnamed.uT*.021,-unnamed.uT*.004,unnamed.uT*.013);
    let drifting = .7*veilNoise(bankAt)+.3*veilNoise(bankAt*2.7+field);
    let aside = smoothstep(.16,.62,length(vec2f(p.x,.8*(p.y-.42))));
    let shrouded = smoothstep(.62-.34*aside,.80-.26*aside,drifting+.10*(field-.5));
    coverage *= 1.-.86*shrouded*aside*offing;
    if(coverage>.002){
      var skin: vec3f = body.xyz;
      var ambient: f32 = dot(unnamed.uMist,vec3f(.2126,.7152,.0722));
      skin*=clamp(ambient*2.65,.012,.74)+.77*unnamed.uFlash;
      // The traced mist already ends at the skin. Composite its in-scattering
      // in front of the filled silhouette, including when the body is in shade.
      var lit: vec3f = mix(vapour*(.67+.18*field),skin,smoothstep(.035,.73,transmission));
      lit=mix(lit,unnamed.uMist*vec3f(.22,.24,.23)*(.89+.20*field),.66*unnamed.uFogReach);
      // Close to, it is a shape darker than the air, with the hide showing only where a gap opens.
      lit=mix(lit,mix(unnamed.uMist*vec3f(.20,.23,.24),skin,(.20+.34*gap*(1.-shrouded))*(1.-.62*smoothstep(460.,720.,t*unnamed.uScale))),mix(.86,localBody*.86,offing));
      lit=mix(lit,unnamed.uMist*vec3f(.37,.41,.42)*(.72+.56*field),mix(.52,.88,aside)*shrouded*localBody);
      coverage*=solid;
      rgb+=(1.-mist)*coverage*lit; alpha+=(1.-mist)*coverage; depth=t;
    }
  }
  if(highMist.x>.0003){
    var cover: f32 = (1.-exp(-2.83*highMist.x))*strength*.76;
    var scatter: vec3f = mix(unnamed.uMist*vec3f(.55,.60,.60),unnamed.uOverhead*vec3f(.98,1.07,1.05),.18)
                *(highMist.y/highMist.x)+unnamed.uFlash*vec3f(.15,.19,.22);
    rgb=mix(rgb,scatter,cover);
    var combined: f32 = alpha*(1.-cover)+cover;
    depth=(depth*alpha*(1.-cover)+highMist.z/highMist.x*cover)/combined;
    alpha=combined;
  }
  var bankCover: f32 = (1.-bankThrough)*strength;
  if(bankCover>.001){
    var source: vec3f = mix(unnamed.uMist*vec3f(.67,.71,.71),unnamed.uOverhead,.14)*(bankLight/(1.-bankThrough));
    // At the optically visible depth, wind combs the exposed cloud edge
    // into fine streamers. They advect with the cloud and cross the arms.
    var cloudPoint: vec3f = ro+dir*(bankDepth/(1.-bankThrough));
    var lift: f32 = cloudPoint.y-.43*cloudPoint.x+.07*cloudPoint.z;
    var filament: vec3f = vec3f(49.*cloudPoint.x+9.8*cloudPoint.z,97.*lift,41.*cloudPoint.z)
                 -vec3f(.23,-.045,.16)*unnamed.uT;
    var curl: f32 = veilNoise(filament*.195);
    filament+=vec3f(curl,3.9*curl-.71*sin(4.3*cloudPoint.x),-.7*curl);
    var fibre: f32 = veilNoise(filament);
    var droplets: f32 = veilNoise(filament*3.1+vec3f(1.8*fibre,curl,1.6*fibre));
    var skin: f32 = smoothstep(.10,.53,bankCover)*(1.-smoothstep(.79,.99,bankCover));
    source*=1.+skin*(.45*(fibre-.5)+.24*(droplets-.5));
    rgb=mix(rgb,source+vec3f(.12,.15,.16)*unnamed.uFlash,bankCover);
    var combined: f32 = alpha*(1.-bankCover)+bankCover;
    depth=(depth*alpha*(1.-bankCover)+bankDepth*strength)/combined;
    alpha=combined;
  }
  var spray: vec3f = sleeperSpindrift(ro,dir,air.x,end,unnamed.uDrift,unnamed.uT,localBody);
  var sprayAlpha: f32 = spray.x*strength;
  if(sprayAlpha>.001){
    var source: vec3f = (unnamed.uMist*vec3f(.91,.96,1.04)+vec3f(.13,.16,.19)*unnamed.uFlash)*spray.y;
    rgb=mix(rgb,source,sprayAlpha);
    var combined: f32 = alpha*(1.-sprayAlpha)+sprayAlpha;
    depth=(depth*alpha*(1.-sprayAlpha)+spray.z*sprayAlpha)/combined;
    alpha=combined;
  }
  // Two dull lamps far back in the mist: what reaches the ship is mostly the glow round each.
  for (var i: i32 = 0;i<2;i++) {
    let eye = unnamed.uEyes[i];
    if(eye.w<.002) { continue; }
    let along = max(0.,dot(eye.xyz-ro,dir));
    let off = length(ro+along*dir-eye.xyz);
    let thick = 1.-exp(-optical*1.6-.9*highMist.x-(1.-bankThrough));
    let halo = .13*exp(-pow(off/.015,2.))+(.012+.05*thick)*exp(-off/.060);
    // In the dark the same light carries further, so there is less of it.
    let shown = eye.w*strength*exp(-.42*optical)*(.45+.55*bankThrough)*(.5+.5*smoothstep(.01,.25,dot(unnamed.uMist,vec3f(.33))));
    rgb+=vec3f(.95,.115,.045)*halo*shown;
  }
  if(alpha<.002 || depth<=0.) { discard; }
  o=vec4f(rgb,alpha);
  var clip: vec4f = unnamed.uVP*vec4f(veilWorld(ro+depth*dir),1.);
  return FragmentOutput(o, clamp(.5+.5*clip.z/clip.w,0.,1.));
}
