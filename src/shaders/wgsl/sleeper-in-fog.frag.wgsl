// Hand-maintained sleeper in fog: the elder body, its wet hide and the mist around it. Frozen GLSL: 5d56a38, 065e1fea568d.
// Written from that GLSL, not from the machine translation, and compared with it on scene 17. Keep reflected names and layouts unchanged.
// Every query of the distance field (contactDistance) sits in a loop: GPU compilers inline each call
// site, and the translation's 26 copies kept the program compiling for 13 s on Metal and over a minute on D3D11.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uAnchor: vec3<f32>,
    uLocalEye: vec3<f32>,
    uTurn: vec2<f32>,
    uScale: f32,
    uMantlePulse: vec2<f32>,
    uHeadJoint: vec4<f32>,
    uWingFold: vec2<f32>,
    uArmStroke: vec4<f32>,
    uT: f32,
    uWeather: f32,
    uRain: f32,
    uFlash: f32,
    uFogDen: f32,
    uPassFade: f32,
    uFogReach: f32,
    uDrift: vec2<f32>,
    uMist: vec3<f32>,
    uOverhead: vec3<f32>,
    uReefAir: vec4<f32>,
}

struct MantleGrid {
    foldGrid: array<vec4<u32>, 1024>,
}

struct MantleSegments {
    foldSegments: array<vec4<u32>, 1024>,
}

struct SculptGrid {
    sculptGrid: array<vec4<u32>, 1024>,
}

struct SculptForms {
    sculptForms: array<vec4<u32>, 1024>,
}

struct FragmentOutput {
    @location(0) member: vec4<f32>,
    @builtin(frag_depth) member_1: f32,
}

@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(2) 
var<uniform> unnamed_1: MantleGrid;
@group(1) @binding(1) 
var<uniform> unnamed_2: MantleSegments;
@group(1) @binding(4) 
var<uniform> unnamed_3: SculptGrid;
@group(1) @binding(3) 
var<uniform> unnamed_4: SculptForms;

const veilMin: vec3f = vec3f(-1.75,-.22,-1.3); const veilMax: vec3f = vec3f(1.75,1.48,1.3);
fn veilWorld(p: vec3f) -> vec3f {

  return unnamed.uAnchor+unnamed.uScale*vec3f(unnamed.uTurn.x*p.x+unnamed.uTurn.y*p.z,p.y,unnamed.uTurn.x*p.z-unnamed.uTurn.y*p.x);
}

fn sleeperPose(p0: vec3f) -> vec3f {
  var p = p0;

  // Inverse skinning keeps the silhouette, incised surface and reflection on
  // the same moving bones. The shoulder stays planted while the wrist unfolds.
  var wing: f32 = smoothstep(.10,.38,p.x)*(1.-smoothstep(-.22,-.08,p.z));
  var wrist: f32 = smoothstep(.72,1.06,p.y+.12*(p.x-.39));
  var web: f32 = smoothstep(.24,1.16,p.x);
  p.y-=wing*(.115*unnamed.uWingFold.x*wrist+.080*unnamed.uWingFold.y*web);
  p.x+=wing*(.116*unnamed.uWingFold.x*wrist-.074*unnamed.uWingFold.y*web);
  p.z-=wing*.129*unnamed.uWingFold.y*(.35*wrist+.65*web);
  var pinion: f32 = smoothstep(.16,.46,p.x)*(1.-smoothstep(-.24,-.13,p.z));
  p.x-=max(0.,p.x-.24)*.22*pinion;
  p.y-=max(0.,p.y-.52)*.08*pinion;

  // The cranium turns around the collar. The cheek and the attached roots
  // follow together, and the weight falls away towards the grounded chest.
  const pivot: vec3f = vec3f(-0.075,0.63,-0.04);
  const sight: vec2f = vec2f(-0.6,0.8);
  var neck: vec3f = p-pivot;
  var rest: vec3f = neck;
  let yaw = vec2f(-unnamed.uHeadJoint.z*neck.z,unnamed.uHeadJoint.z*neck.x)-unnamed.uHeadJoint.w*neck.xz;
  rest.x += yaw.x; rest.z += yaw.y;
  var forward: f32 = dot(rest.xz,sight);
  let pitch = sight*(unnamed.uHeadJoint.x*rest.y-unnamed.uHeadJoint.y*forward);
  rest.x += pitch.x; rest.z += pitch.y;
  rest.y-=unnamed.uHeadJoint.x*forward+unnamed.uHeadJoint.y*rest.y+.025*unnamed.uMantlePulse.x;
  var head: f32 = (1.-smoothstep(-.20,.18,pivot.x+rest.x))
    *smoothstep(.07,.52,p.y+.32*max(-p.x-.21,0.)) * smoothstep(-.33,-.08,p.z);
  p+=head*(rest-neck);
  // The buccal mantle fills first, then the tissue over the near scapula
  // gives. The unsupported tips trail the throat by part of a breath.
  var throat: f32 = 1.-smoothstep(.12,1.,length((p-vec3f(-.36,.54,.22))/vec3f(.29,.31,.36)));
  var flank: f32 = 1.-smoothstep(.18,1.,length((p-vec3f(.09,.57,.10))/vec3f(.44,.34,.37)));
  p.z-=.032*throat*unnamed.uMantlePulse.x+.018*flank*unnamed.uMantlePulse.y;
  p.y-=.009*throat*unnamed.uMantlePulse.x+.006*flank*unnamed.uMantlePulse.y;
  var loose: f32 = (1.-smoothstep(.12,.51,p.y))*(1.-smoothstep(-.36,-.20,p.x))*smoothstep(.06,.19,p.z);
  p.x-=.029*loose*(unnamed.uMantlePulse.y-unnamed.uMantlePulse.x);
  return p;
}
// The near eye, hanging arms and deltoid face +Z. +X runs toward the far pinion.
fn slJoin(a: f32, b: f32, k: f32) -> f32 {

  var h: f32 = max(k-abs(a-b),0.)/k;
  return min(a,b)-.25*k*h*h;
}
fn slOval(p: vec3f, r: vec3f) -> f32 {

  var v: vec3f = p/r;
  var k: f32 = length(v);
  return (k-1.)*max(k,.00002)/max(length(v/r),.0001);
}
fn slBone(p: vec3f, a: vec3f, b: vec3f, ra: f32, rb: f32) -> f32 {

  var v: vec3f = b-a;
  var t: f32 = clamp(dot(p-a,v)/dot(v,v),0.,1.);
  return length(p-a-t*v)-mix(ra,rb,t);
}
fn slCurveOffset(p: vec3f, a: vec3f, b: vec3f, c: vec3f, e: vec3f, t: ptr<function, f32>) -> vec3f {

  var mid: vec3f = (a+3.*(b+c)+e)*.125; var l: vec3f = mid-a; var r: vec3f = e-mid;
  var u: f32 = clamp(dot(p-a,l)/dot(l,l),0.,1.);
  var v: f32 = clamp(dot(p-mid,r)/dot(r,r),0.,1.);
  var h: vec3f = p-a-u*l; var j: vec3f = p-mid-v*r;
  (*t)=select(.5+v*.5, u*.5, dot(h,h)<dot(j,j));
  var k1: vec3f = 3.*(b-a); var k2: vec3f = 3.*(c-2.*b+a); var k3: vec3f = e-3.*c+3.*b-a;
  var pos: vec3f = a+(*t)*(k1+(*t)*(k2+(*t)*k3)); var vel: vec3f = k1+(*t)*(2.*k2+3.*(*t)*k3);
  (*t)=clamp((*t)-clamp(dot(pos-p,vel)/max(dot(vel,vel),.0004),-.22,.22),0.,1.);
  return p-(a+(*t)*(k1+(*t)*(k2+(*t)*k3)));
}
fn slCurve(p: vec3f, a: vec3f, b: vec3f, c: vec3f, e: vec3f, ra: f32, rb: f32) -> f32 {

  var t: f32; var v: vec3f = slCurveOffset(p, a, b, c, e, &t);
  return length(v)-mix(ra,rb,smoothstep(.04,1.,t));
}
// Both the distance query and the hit-point chart visit these same curves.
struct slArmSample {
  distance: f32,
  arc: f32,
  along: vec3f,
  ventral: f32,
  radial: vec3f,
}
fn slArmArc(u: vec3f, v: vec3f, w: vec3f, t: f32) -> f32 {

  // Integrate the cubic speed twice on [0,t] (two-point Gaussian quadrature).
  var a: f32 = t*.2113249; var b: f32 = t*.7886751;
  return .5*t*(length(u+a*(v+a*w))+length(u+b*(v+b*w)));
}
fn slFeeler(best: ptr<function, slArmSample>, p: vec3f, a: vec3f, b: vec3f, c: vec3f, e: vec3f, ra: f32, rb: f32, roll: f32, arcBase: f32, chart: bool) -> f32 {

  var u: vec3f = 3.*(b-a); var dv: vec3f = 6.*(c-2.*b+a); var ddv: vec3f = 3.*(e-3.*c+3.*b-a);
  var nextArc: f32 = 0.;
  if(chart){nextArc=arcBase+slArmArc(u,dv,ddv,1.);}
  var lo: vec3f = min(min(a,b),min(c,e)); var hi: vec3f = max(max(a,b),max(c,e));
  var outside: vec3f = max(lo-p,p-hi);
  if(max(max(outside.x,outside.y),outside.z)-1.6*max(ra,rb)>(*best).distance) { return nextArc; }
  var t: f32;var v: vec3f = slCurveOffset(p, a, b, c, e, &t);
  var tangent: vec3f = normalize(u+t*(dv+t*ddv));
  var wide: vec3f = normalize(cross(vec3f(.05,0.,1.),tangent)); var face: vec3f = cross(tangent,wide);
  var turn: f32 = roll+.82*t+.66*t*t;
  var lateral: f32 = dot(v,wide)*cos(turn)+dot(v,face)*sin(turn);
  var deep: f32 = dot(v,face)*cos(turn)-dot(v,wide)*sin(turn);
  var contraction: f32 = sin(roll*1.7+6.2*t);
  var muscle: f32 = 1.+4.*t*(1.-t)*(.10*contraction-.065);
  var r: f32 = mix(ra,rb,smoothstep(0.,1.,t))*muscle;
  var distal: f32 = (1.-smoothstep(.348,.470,p.y))*smoothstep(.24,.76,1.-rb/ra);
  var blade: f32 = distal*(4.*t*(1.-t));
  lateral*=1.-.13*blade;
  deep*=1.+.32*blade;
  r*=1.-.13*blade*(.55+.45*contraction);
  var axial: f32 = dot(v,tangent);
  // The outer lip is rounder than the compressed belly. A long cleft passes
  // diagonally between the primary muscular slips as the arm turns.
  var side: f32 = lateral/max(r,.001); var belly: f32 = deep/max(r,.001);
  var fold: f32 = 1.-smoothstep(.02,.53,abs(side+.20+.24*t));
  var press: f32 = smoothstep(-.24,.67,belly);
  var sd: f32 = length(vec3f(lateral*.87,deep*select(1.39, 1.04, deep>0.),axial))-r+r*.21*fold*press;
  if(sd<(*best).distance){
    (*best).distance=sd;
    if(chart){
      (*best).arc=arcBase+slArmArc(u,dv,ddv,t);
      (*best).radial=v-tangent*axial;
      (*best).along=tangent;(*best).ventral=1.-smoothstep(-.63,.41,belly);
    }
  }
  return nextArc;
}
fn slArms(p: vec3f, chart: bool, limit: f32) -> slArmSample {

  var arm: slArmSample = slArmSample(limit,0.,vec3f(0.,-1.,0.),0.,vec3f(0.));
  var arc: f32;
  // A contraction runs down each muscular shaft. Both cubics at a joint
  // share its displacement; a lagging tip can curl back while the root opens.
  var foreJoint: vec3f = vec3f(.055,.014,.051)*unnamed.uArmStroke.x;
  var foreBend: vec3f = vec3f(.083,.069,.058)*unnamed.uArmStroke.y;
  var foreTip: vec3f = foreBend+vec3f(-.116,.077,-.038)*unnamed.uArmStroke.x;
  arc=slFeeler(&arm, p, vec3f(-.436,.653,.350), vec3f(-.409,.551,.426), vec3f(-.429,.450,.468)+.66*foreJoint, vec3f(-.429,.397,.451)+foreJoint, .037, .026, .36, 0., chart);
  arc=slFeeler(&arm, p, vec3f(-.429,.397,.451)+foreJoint, vec3f(-.429,.302,.421)+1.34*foreJoint, vec3f(-.394,.210,.427)+foreBend, vec3f(-.458,.171,.358)+foreBend, .026, .012, 1.84, arc, chart);
  slFeeler(&arm, p, vec3f(-.458,.171,.358)+foreBend, vec3f(-.487,.153,.327)+foreBend, vec3f(-.571,.163,.216)+foreTip, vec3f(-.569,.123,.186)+foreTip, .012, .0011, 3.32, arc, chart);

  var cheekJoint: vec3f = vec3f(-.058,.024,.044)*unnamed.uArmStroke.z;
  var cheekBend: vec3f = vec3f(-.096,.072,.045)*unnamed.uArmStroke.w;
  var cheekTip: vec3f = cheekBend+vec3f(.046,.090,.057)*unnamed.uArmStroke.z;
  arc=slFeeler(&arm, p, vec3f(-.494,.662,.307), vec3f(-.483,.583,.353), vec3f(-.527,.463,.426)+.64*cheekJoint, vec3f(-.569,.424,.374)+cheekJoint, .04, .027, 2.45, 0., chart);
  arc=slFeeler(&arm, p, vec3f(-.569,.424,.374)+cheekJoint, vec3f(-.600,.395,.335)+1.36*cheekJoint, vec3f(-.582,.313,.300)+cheekBend, vec3f(-.636,.237,.246)+cheekBend, .027, .01, 3.93, arc, chart);
  slFeeler(&arm, p, vec3f(-.636,.237,.246)+cheekBend, vec3f(-.657,.208,.225)+cheekBend, vec3f(-.705,.227,.182)+cheekTip, vec3f(-.743,.167,.148)+cheekTip, .010, .0011, 5.41, arc, chart);
  // Shorter cheek arm turned almost edge-on in front of the rear curtain.
  arc=slFeeler(&arm, p, vec3f(-.407,.656,.321), vec3f(-.356,.574,.398), vec3f(-.363,.519,.375), vec3f(-.377,.434,.297), .029, .018, 4.1, 0., chart);
  slFeeler(&arm, p, vec3f(-.377,.434,.297), vec3f(-.387,.369,.237), vec3f(-.424,.328,.197), vec3f(-.395,.270,.145), .018, .0035, 5.58, arc, chart);
  // The exposed outer filament falls in a hook, well behind the thick arm.
  arc=slFeeler(&arm, p, vec3f(-.520,.651,.246), vec3f(-.530,.567,.242), vec3f(-.639,.527,.278), vec3f(-.680,.484,.288), .021, .012, 2.8, 0., chart);
  arc=slFeeler(&arm, p, vec3f(-.680,.484,.288), vec3f(-.700,.463,.293), vec3f(-.711,.438,.285), vec3f(-.717,.417,.274), .012, .0088, 4.28, arc, chart);
  arc=slFeeler(&arm, p, vec3f(-.717,.417,.274), vec3f(-.721,.401,.266), vec3f(-.714,.396,.253), vec3f(-.712,.386,.250), .0088, .0043, 5.76, arc, chart);
  slFeeler(&arm, p, vec3f(-.712,.386,.250), vec3f(-.711,.382,.249), vec3f(-.710,.383,.248), vec3f(-.708,.381,.241), .0043, .0008, 7.24, arc, chart);
  // The rear skirt runs diagonally from the roots into the low spray.
  arc=slFeeler(&arm, p, vec3f(-.496,.677,.185), vec3f(-.400,.459,.260), vec3f(-.586,.345,.359), vec3f(-.617,.229,.283), .032, .013, 2.07, 0., chart);
  slFeeler(&arm, p, vec3f(-.617,.229,.283), vec3f(-.625,.200,.264), vec3f(-.695,.169,.228), vec3f(-.711,.130,.172), .013, .0014, 3.55, arc, chart);
  // The outer lip of the receding cheek turns behind the slender third arm.
  slFeeler(&arm, p, vec3f(-.404,.690,.236), vec3f(-.268,.573,.344), vec3f(-.256,.485,.208), vec3f(-.377,.386,.149), .029, .004, 4.72, 0., chart);
  // A lighter cord and two torn slips in the negative space below the snout.
  arc=slFeeler(&arm, p, vec3f(-.561,.609,.206), vec3f(-.576,.526,.211), vec3f(-.703,.398,.303), vec3f(-.704,.335,.232), .016, .0076, 1.12, 0., chart);
  slFeeler(&arm, p, vec3f(-.704,.335,.232), vec3f(-.705,.299,.192), vec3f(-.752,.295,.180), vec3f(-.774,.244,.161), .0076, .001, 2.60, arc, chart);
  slFeeler(&arm, p, vec3f(-.584,.535,.278), vec3f(-.632,.503,.293), vec3f(-.643,.458,.317), vec3f(-.644,.449,.290), .0062, .0013, .87, 0., chart);
  slFeeler(&arm, p, vec3f(-.558,.460,.359), vec3f(-.566,.436,.372), vec3f(-.588,.398,.349), vec3f(-.589,.386,.332), .0065, .0014, 2.43, 0., chart);
  var looseBounds: f32 = max(p.y-.505,p.x+.500);
  if(looseBounds<arm.distance+.025){
    // A band behind the two near arms turns edge-on and divides in the low spray.
    arc=slFeeler(&arm, p, vec3f(-.639,.462,.244), vec3f(-.667,.400,.154), vec3f(-.788,.354,.120), vec3f(-.810,.348,.145), .0113, .0082, 1.87, 0., chart);
    slFeeler(&arm, p, vec3f(-.810,.348,.145), vec3f(-.837,.340,.175), vec3f(-.887,.272,.106), vec3f(-.905,.254,.100), .0082, .00095, 3.35, arc, chart);
    slFeeler(&arm, p, vec3f(-.721,.386,.155), vec3f(-.747,.353,.177), vec3f(-.779,.333,.179), vec3f(-.792,.296,.144), .0046, .00085, 3.7, 0., chart);
    // Torn marginal slips trail the outer hook and the darker face of the main shaft.
    slFeeler(&arm, p, vec3f(-.678,.491,.285), vec3f(-.674,.474,.303), vec3f(-.663,.468,.307), vec3f(-.680,.465,.287), .0034, .0008, .91, 0., chart);
    slFeeler(&arm, p, vec3f(-.697,.454,.285), vec3f(-.690,.444,.305), vec3f(-.681,.435,.295), vec3f(-.700,.437,.277), .0028, .00065, 2.18, 0., chart);
    slFeeler(&arm, p, vec3f(-.532,.456,.389), vec3f(-.515,.423,.417), vec3f(-.542,.394,.396), vec3f(-.532,.383,.375), .0044, .0008, 1.31, 0., chart);
  }
  return arm;
}
fn slShaftFrame(posedPoint: vec3f, arc: ptr<function, f32>, along: ptr<function, vec3f>, innerFace: ptr<function, f32>, radial: ptr<function, vec3f>) -> f32 {

  (*arc)=0.;(*along)=vec3f(0.,-1.,0.);(*innerFace)=0.;(*radial)=vec3f(0.);
  if(posedPoint.x<-.94 || posedPoint.x>-.17 || posedPoint.y>.72 ||
     posedPoint.y<-.04 || posedPoint.z<.015 || posedPoint.z>.69) { return 0.; }
  var arm: slArmSample = slArms(posedPoint,true,2.);
  (*arc)=arm.arc;(*along)=arm.along;(*innerFace)=arm.ventral;(*radial)=arm.radial;
  return (1.-smoothstep(.007,.037,abs(arm.distance)))*(1.-smoothstep(.608,.700,posedPoint.y));
}
fn slSkullAxes(p: vec3f) -> vec3f {

  var q: vec3f = p-vec3f(-.301,.781,.146);
  return vec3f(dot(q,vec3f(.822,.528,-.211)),dot(q,vec3f(-.540,.842,0.)),
    dot(q,vec3f(.177,.114,.977)));
}
fn slOrbit(p: vec3f) -> vec3f {

  var o: vec3f = p-vec3f(-0.418,0.651,0.417);
  return vec3f(.947*o.x+.322*o.y,-.322*o.x+.947*o.y,o.z+.23*o.x-.10*o.y);
}
fn slWingZ(p: vec2f) -> f32 {

  return -.254-.163*(p.x-.25)-.106*(p.y-.59)-.065*abs(p.x-.52);
}
// Signed distance inside a ripped, bent slit in the local membrane.
fn slPinionRent(w: vec2f, centre: vec2f, extent: vec2f, lean: f32) -> f32 {

  var v: vec2f = w-centre;
  var y: f32 = v.y/extent.y;
  var cap: f32 = extent.y-abs(v.y);
  if(cap<-.035) { return cap; }
  var x: f32 = (v.x+lean*v.y+extent.x*.32*y*y)/extent.x;
  var uneven: f32 = .065*sin(dot(w,vec2f(162.,256.)))+.065*sin(dot(w,vec2f(-229.,92.)));
  var right: f32 = .88-.42*abs(y)-1.10*max(y-.20,0.)-.96*max(-y-.42,0.)+uneven;
  var left: f32 = .76-.62*abs(y+.18)-1.37*max(-y-.37,0.)-.72*max(y-.38,0.)-.5*uneven;
  return min(min(right-x,x+left)*extent.x,cap);
}
// True separation from the five curved finger rays that support the distal web.
fn slFingerGap(w: vec2f) -> f32 {

  var across: f32 = w.x-.391; var fall: f32 = 1.103-w.y; var bend: f32 = fall*fall;
  var ray: vec4f = across-fall*vec4f(.293,.657,.96,1.61)+bend*vec4f(-.032,.245,.44,.77);
  ray=abs(ray)*vec4f(.96,.85,.72,.54);
  return min(min(ray.x,ray.y),min(min(ray.z,ray.w),abs(across-2.48*fall+.82*bend)*.38));
}
fn slExposedDigit(p: vec3f, arc: vec2f, end: f32, z: f32) -> f32 {

  var drop: f32 = 1.103-p.y; var u: f32 = clamp((drop-.126)/(end-.126),0.,1.);
  var across: f32 = p.x-.391-drop*(arc.x+arc.y*drop);
  var pitch: f32 = arc.x+2.*arc.y*drop;
  var shoulder: f32 = across*inverseSqrt(1.+pitch*pitch);
  var radius: f32 = mix(.0082,.00115,u*u);
  var axial: f32 = max(max(.126-drop,drop-end),0.);
  return length(vec3f(shoulder,p.z-z,axial))-radius;
}
fn slWingLigament(w: vec2f, a: vec2f, b: vec2f, sag: f32, radius: f32) -> f32 {

  var ab: vec2f = b-a;
  var u: f32 = clamp(dot(w-a,ab)/dot(ab,ab),0.,1.);
  var bowed: vec2f = a+u*ab+vec2f(.12,1.)*sag*(4.*u*(1.-u));
  return length(w-bowed)-radius*(.74+.26*abs(2.*u-1.));
}
fn slHangingWeb(w: vec2f, root: vec2f, size: vec2f, rake: f32) -> f32 {

  var q: vec2f = w-root;
  var u: f32 = clamp(-q.y/size.y,0.,1.);
  var curl: f32 = q.x-rake*u-.006*u*(1.-u);
  var width: f32 = size.x*(1.-u*(.73+.27*u))*(1.+.07*sin(13.*u));
  return max(abs(curl)-width,max(q.y,-q.y-size.y));
}
fn slPinionSheet(xy0: vec2f) -> vec2f {
  var xy = xy0;

  var tip: f32 = smoothstep(.60,1.055,xy.y);
  xy.x+=.042*tip;
  xy.x-=.205*max(xy.x-.435,0.);
  xy.y-=.091*tip;
  xy.y+=.047*smoothstep(.465,.675,xy.x)+.030*smoothstep(.462,.534,xy.x)*(1.-smoothstep(.64,.846,xy.x));
  return xy;
}
fn contactDistance(p0: vec3f, time: f32) -> f32 {
  var p = p0;

  p=sleeperPose(p);
  // A prone thorax reaches past the receding wing. Each section cuts across the
  // animal's back: a deep shoulder blade rises behind the nearer load-bearing
  // ridge and both descend into a single broad flank as the back turns away.
  // Loaded bundles spread from the upper scapular blade. Their low
  // creases curve apart as the upper arm rotates forward beneath the mantle.
  var muscleZone: f32 = smoothstep(-.16,-.018,p.x)*(1.-smoothstep(.29,.49,p.x))
    *smoothstep(.025,.19,p.z)*smoothstep(.14,.34,p.y)*(1.-smoothstep(.69,.82,p.y));
  if(muscleZone>.0){
    var drop: f32 = .73-p.y;
    var stream: f32 = p.x+.19*drop+.47*drop*drop;
    var forward: f32 = (stream-.047+.025*drop)*33.; var middle: f32 = (stream-.139-.13*drop)*29.;
    var aft: f32 = (stream-.242-.26*drop)*25.; var crease: f32 = (stream-.089-.042*drop)*43.;
    var fascia: f32 = .049/(1.+forward*forward)+.043/(1.+middle*middle)
      +.030/(1.+aft*aft)-.013/(1.+crease*crease);
    p.z-=(fascia-.022)*muscleZone;
  }
  // Past the left summit the thorax settles down toward the distant pinion.
  // The shoulder blade, its connecting muscle and the arm descend together
  // so the surface stays closed through the broad concavity.
  var restY: f32 = p.y;
  var bend: f32 = (p.x-.137)*64.;
  var fall: f32 = .016*smoothstep(.021,.083,p.x)+.039*smoothstep(.072,.164,p.x)
    -.014*smoothstep(.178,.267,p.x)-.019*smoothstep(.270,.47,p.x)
    -.0033/(1.+bend*bend);
  p.y+=fall*smoothstep(.52,.744,p.y);
  var x: f32 = p.x+.09*p.z;
  // The thorax lies under the scapular blades. Its shallow saddle gives the
  // high, rearward crest and the lower, nearer arch separate silhouettes.
  var back: f32 = .654+.256*smoothstep(-.51,-.22,x);
  var neck: f32 = smoothstep(-.28,-.095,x)*(1.-smoothstep(.18,.42,x));
  back-=.062*neck+.035*smoothstep(-.20,-.025,x);
  back-=.071*smoothstep(.055,.37,x)+.203*smoothstep(.31,.85,x)+.123*smoothstep(.79,1.47,x);
  var zBack: f32 = -.109-.198*smoothstep(.08,1.10,x);
  var girth: f32 = .220+.119*smoothstep(-.22,.48,x);
  // Thick oblique fascia starts under the far scapula and fans into the
  // flank. Its lower course drops more steeply as it passes behind the arm.
  var sweep: f32 = p.y+.255*x+.09*max(x-.32,0.)+.046*sin(5.2*x);
  var roll: f32 = (sweep-.675)*11.; var skirt: f32 = (sweep-.463-.055*x)*8.;
  girth+=smoothstep(-.13,.38,x)*smoothstep(-.16,.015,p.z)*
    (.077/(1.+roll*roll)+.063/(1.+skirt*skirt));
  var span: f32 = .369+.165*smoothstep(-.49,-.003,x);
  var section: vec2f = vec2f((p.y-back+span)/span,(p.z-zBack)/girth);
  var d: f32 = (length(section)-1.)*min(span,girth);
  d=-slJoin(-d,-max(-.50-x,x-1.44),.133);
  // Beneath the mouth the loose pectoral curtain recedes behind the hanging
  // feelers. Its long slope carries the body into the sea on the left.
  var q: vec3f = p-vec3f(-.345,.232,-.024);
  q.x-=.27*q.y; q.z+=.26*q.y+.07;
  d=slJoin(d,slOval(q,vec3f(.230,.470,.175)),.103);
  var nearShoulder: f32 = max(max(-.515-p.x,p.x-.630),max(p.y-.990,-p.z-.278));
  if(nearShoulder<d+.13){
    var ridge: vec3f = p;
    var along: f32 = p.x+.05*p.z;
    // The blade nearer the far wing rises first. It continues past the near
    // shoulder and turns away, so the sky lights the edge before the flank.
    var crown: f32 = (along-.064)/.128;
    var posterior: f32 = .883+.058*exp(-crown*crown)-.215*max(along-.115,0.);
    ridge.y=p.y-posterior+.092;
    ridge.z=p.z+.196+.19*along;
    var blade: f32 = (length(ridge.yz/vec2f(.092,.126))-1.)*.090;
    blade=-slJoin(-blade,-max(-.217-along,along-.502),.072);
    d=slJoin(d,blade,.058);
    // The second scapular arch crosses the first in projection, with its
    // highest, broadest part farther aft and closer to the observer.
    crown=(along-.172)/.185;
    var middle: f32 = .798+.036*exp(-crown*crown)-.215*max(along-.210,0.);
    ridge.y=p.y-middle+.094;
    ridge.z=p.z+.015+.21*(along-.17);
    var mid: f32 = (length(ridge.yz/vec2f(.094,.114))-1.)*.092;
    mid=-slJoin(-mid,-max(-.198-along,along-.564),.098);
    d=slJoin(d,mid,.063);
    // The deltoid cap is low and wide. It rolls toward the neck on the left
    // before turning over the broad, downward-pulled anterior arm.
    var turn: f32 = along+.018;
    var anterior: f32 = .757-.88*turn*turn-.25*max(turn-.055,0.)-1.45*pow(max(turn-.096,0.),2.);
    ridge.y=p.y-anterior+.152;
    ridge.z=p.z-.208+.23*turn;
    var cap: f32 = (length(ridge.yz/vec2f(.152,.140))-1.)*.132;
    cap=-slJoin(-cap,-max(-.275-along,along-.377),.10);
    d=slJoin(d,cap,.097);
    // The anterior lip overhangs the upper arm. Its curved edge sees the sky
    // across the grain; underneath it, the humerus turns down into the water.
    ridge.y=p.y-anterior+.036;
    ridge.z=p.z-.243+.21*turn;
    var lip: f32 = (length(ridge.yz/vec2f(.039,.060))-1.)*.039;
    lip=-slJoin(-lip,-max(-.245-along,along-.315),.071);
    d=slJoin(d,lip,.038);
    // A continuous sheet of trapezius carries the three ridges. Its upper
    // surface follows the space between them as the neck turns into the back.
    var seat: f32 = mix(posterior-.010,middle+.006,smoothstep(-.198,-.008,p.z));
    seat=mix(seat,anterior-.009,smoothstep(.006,.202,p.z));
    var saddle: f32 = (p.z-.042)/.128;
    var bridge: f32 = (along-.082)/.224;
    seat+=.052*exp(-saddle*saddle-bridge*bridge);
    var deep: vec3f = vec3f(max(abs(along-.073)-.258,0.)/.202,(p.y-seat+.146)/.146,(p.z+.015)/.352);
    var trapezius: f32 = (length(deep)-1.)*.144;
    d=slJoin(d,trapezius,.037);
    var course: f32 = (.704-p.y)/.718;
    // A rounded turn through the top of the humerus keeps its cap tangent
    // to the loaded bundles beneath it as their centreline starts to bend.
    var u: f32 = slJoin(-slJoin(-course,0.,.18),1.,.14);
    var arch: f32 = 4.*u*(1.-u); var sag: f32 = .704-.718*u;
    var front: vec2f = mix(vec2f(.066,.172),vec2f(-.162,.181),u)+arch*vec2f(.006,.100);
    var v: vec3f = vec3f((p.x-front.x)*.89,p.y-sag,(p.z-front.y)*.91);
    var belly: f32 = length(v)-(mix(.041,.067,u)+.057*arch);
    var outer: vec2f = mix(vec2f(.137,.153),vec2f(.026,.167),u)+arch*vec2f(.040,.105);
    v=vec3f((p.x-outer.x)*.97,p.y-sag,(p.z-outer.y)*1.07);
    var lateral: f32 = length(v)-(mix(.042,.024,u)+.053*arch);
    var tail: vec2f = mix(vec2f(.224,.113),vec2f(.210,.089),u)+arch*vec2f(.077,.095);
    v=vec3f((p.x-tail.x)*.96,p.y-sag,(p.z-tail.y)*1.14);
    var rear: f32 = length(v)-(mix(.046,.023,u)+.051*arch);
    var muscle: f32 = slJoin(belly,lateral,.061);
    muscle=slJoin(muscle,rear,.079);
    d=slJoin(d,muscle,.091);
    // These swept sections use their shortest semi-axis for their distance
    // bound. Across the broad outer shoulder the residual is too conservative
    // for a grazing ray to traverse the two rounded caps in its allotted steps.
    var broad: f32 = smoothstep(-.19,-.075,p.x)*(1.-smoothstep(.21,.37,p.x))
      *smoothstep(.65,.76,p.y)*smoothstep(-.20,-.058,p.z);
    d+=broad*.59*min(max(d,0.),.029)*smoothstep(.0008,.0037,d);

  }
  p.y=restY;
  var nearHead: f32 = max(max(-.68-p.x,p.x-.093),max(.485-p.y,-.204-p.z));
  if(nearHead<d+.092){
    // The calvarium rises from a blunt nasal brow, turns over a broad
    // dorsal arc and shortens behind the parietal shelf.
    var h: vec3f = slSkullAxes(p-vec3f(0.0173,0.0003,0.));
    var section: vec2f = h.xy;
    h.x=section.x-0.2931*section.y;
    h.y=section.y+0.2931*section.x-0.1355*section.x*section.x;
    h.y+=.138*abs(h.z+.048)+.093*max(-h.x,0.);
    h.z-=.064*h.x;
    // The pressure hood overhangs the maxilla on the nearer side. A single
    // folded rim thickens as it turns from the brow toward the throat.
    var browHeight: f32 = h.y+.15*h.x-.35*h.z*h.z;
    var mantleLip: f32 = (browHeight+.027)*21.;
    var undercut: f32 = (browHeight+.102)*28.;
    h.z-=(.052/(1.+mantleLip*mantleLip)-.018/(1.+undercut*undercut))
        *smoothstep(.035,.156,h.z)*(1.-smoothstep(.032,.25,h.x));
    // Three imbricated scutes split on different lines across the crown. The
    // forward edge hooks down beside the face; the back breaks above the nape.
    var seam: f32 = h.x-.48*h.z+.72*h.z*h.z;
    var s0: f32 = abs(seam+.178)*28.; var s1: f32 = abs(seam+.056)*27.; var s2: f32 = abs(seam-.089)*22.;
    var crown: f32 = .018/(1.+s0*s0)+.022/(1.+s1*s1)+.018/(1.+s2*s2);
    h.y-=.43*crown*smoothstep(-.07,.07,h.y);
    h.z-=.48*crown*smoothstep(.05,.17,h.z);
    var course: f32 = h.y+.31*(h.z-.13)-.18*h.x+.63*h.x*h.x;
    var ridgeA: f32 = (course-.058)*56.; var ridgeB: f32 = (course-.106-.069*h.x)*48.;
    var keel: f32 = .023/(1.+ridgeA*ridgeA)+.018/(1.+ridgeB*ridgeB);
    var shell: f32 = smoothstep(.043,.16,h.z)*(1.-smoothstep(.095,.28,h.x));
    h.z-=keel*shell;h.y-=.44*keel*shell;
    // The posterior shield narrows and dives into the nuchal shelf. The front
    // orbit and the bearing surface of the forward scutes retain their position.
    var fold: f32 = h.y-.18*h.x+.19*h.z+.75*h.x*h.x;
    var hem: f32 = (fold-.092)*30.; var browSeam: f32 = (fold-.038-.15*h.x)*36.;
    var hood: f32 = smoothstep(.007,.162,h.z)*(1.-smoothstep(.094,.29,h.x));
    h.z-=hood*(.031/(1.+hem*hem)-.012/(1.+browSeam*browSeam));
    h.y-=hood*.014/(1.+hem*hem);
    var heel: f32 = smoothstep(.080,.342,h.x);
    h.y+=0.0657*heel;
    h.x+=.414*max(h.x-.083,0.)+heel*(.040+.30*h.y);
    h.x-=0.0900*max(-h.x-.153,0.);
    h.z*=1.+.110*heel;
    var skull: f32 = slOval(h,vec3f(0.3566,0.2196,.216));
    q=p-vec3f(-.464,.636,.173);
    q.x-=.39*q.y; q.z+=.39*q.y;
    skull=slJoin(skull,slOval(q,vec3f(.127,.104,.151)),.043);
    // The exposed side of the skull carries a smaller maxillary shield. A
    // raised upper rim overhangs a scooped, oblique orbit recessed into it.
    q=p-vec3f(-.419,.681,.247);
    q.y-=.24*q.x; q.z+=.21*q.x;
    skull=slJoin(skull,slOval(q,vec3f(.144,.086,.127)),.040);
    // The nasal flange turns under the cap and meets the outer row of arms.
    // The surface behind it withdraws, leaving an overhang rather than a bulb.
    var nose: f32 = -.557-p.x+.51*(.648-p.y)+1.8*(p.z-.286)*(p.z-.286);
    skull=-slJoin(-skull,-nose,.022);
    var faceRidge: f32 = slCurve(p,vec3f(-.529,.649,.298),vec3f(-.546,.750,.296),
        vec3f(-.430,.913,.209),vec3f(-.285,.990,.149),.017,.010);
    skull=slJoin(skull,faceRidge,.026);
    var brow: f32 = slCurve(p,vec3f(-.533,.640,.319),vec3f(-.537,.704,.363),
        vec3f(-.450,.752,.383),vec3f(-.370,.725,.347),.021,.019);
    skull=slJoin(skull,brow,.023);
    // The paranasal ridges widen toward the nose. They end above the
    // buccal web, leaving the rounded end of the brow visible in profile.
    skull=slJoin(skull,slCurve(p,vec3f(-.521,.635,.361),vec3f(-.522,.660,.391),
      vec3f(-.501,.749,.361),vec3f(-.463,.792,.323),.014,.006),.009);
    skull=slJoin(skull,slCurve(p,vec3f(-.512,.644,.367),vec3f(-.463,.631,.549),
      vec3f(-.457,.769,.316),vec3f(-.404,.773,.385),.017,.008),.012);
    skull=slJoin(skull,slCurve(p,vec3f(-.478,.646,.409),vec3f(-.483,.678,.448),
      vec3f(-.381,.731,.445),vec3f(-.375,.704,.420),.012,.006),.009);
    // The shallow eye lies under a heavy, slanting lid. The upper fold
    // disappears into the brow; the lower one runs into the malar pad.
    var orbit: vec3f = slOrbit(p);
    var hollow: vec3f = orbit-vec3f(.002,-.001,.012);
    hollow.y-=.18*hollow.x-1.9*hollow.x*hollow.x;
    hollow.z+=.24*hollow.x+.18*hollow.y;
    skull=-slJoin(-skull,slOval(hollow,vec3f(.046,.036,.060)),.014);
    var globe: vec3f = orbit-vec3f(.003,-.005,-.015);
    globe.y-=.15*globe.x;globe.z+=.21*globe.x;
    skull=slJoin(skull,slOval(globe,vec3f(.044,.032,.032)),.008);
    var upper: vec3f = orbit-vec3f(-.009,.034,.011);
    upper.y-=.19*upper.x-2.7*upper.x*upper.x;
    upper.z+=.19*upper.x+.14*upper.y;
    var upperFold: f32 = slOval(upper,vec3f(.067,.032,.025));
    var lidEdge: f32 = .015+.24*orbit.x-2.9*orbit.x*orbit.x-.15*(orbit.z-.024)-orbit.y;
    upperFold=-slJoin(-upperFold,-lidEdge,.016);
    skull=slJoin(skull,upperFold,.024);
    var malar: vec3f = orbit-vec3f(.025,-.038,.005);
    malar.y-=.40*malar.x+3.2*malar.x*malar.x;
    malar.z+=.16*malar.x-.15*malar.y;
    skull=slJoin(skull,slOval(malar,vec3f(.065,.028,.035)),.024);
    // Only the outside half of the lower fold turns up to meet the eye.
    // Behind it the cheek stays full and has no free, circular edge.
    var ledge: vec3f = orbit-vec3f(.005,-.036,.020);
    ledge.y-=.18*ledge.x+6.6*ledge.x*ledge.x;
    ledge.z+=.17*ledge.x-.010*smoothstep(-.038,.022,ledge.x);
    skull=slJoin(skull,slOval(ledge,vec3f(.044,.013,.021)),.014);
    var temple: f32 = slCurve(p,vec3f(-.388,.698,.351),vec3f(-.293,.780,.366),
      vec3f(-.194,.858,.314),vec3f(-.092,.896,.217),.035,.012);
    skull=slJoin(skull,temple,.021);
    d=slJoin(d,skull,.083);
  }

  var nearFace: f32 = max(max(-.95-p.x,p.x+.128),max(p.y-.775,-.011-p.z));
  if(nearFace<d+.075){
    // The buccal skirt recedes deeply between the two near arms. Only the
    // anterior cheek is full enough to conceal where the longest arm attaches.
    var palate: vec3f = p-vec3f(-.421,.575,.176);
    palate.x-=.30*palate.y;palate.z+=.39*palate.y;
    var mouth: f32 = slOval(palate,vec3f(.137,.122,.122));
    var cheek: vec3f = p-vec3f(-.401,.596,.280);
    cheek.x-=.24*cheek.y;cheek.z+=.32*cheek.y-.13*cheek.x;
    mouth=slJoin(mouth,slOval(cheek,vec3f(.092,.102,.062)),.052);
    var farCheek: vec3f = p-vec3f(-.486,.624,.242);
    farCheek.x-=.49*farCheek.y;farCheek.z-=.21*farCheek.y;
    mouth=slJoin(mouth,slOval(farCheek,vec3f(.077,.087,.065)),.035);
    // The continuous lower zygomatic fold bears the orbit. The nasal end
    // enters the first arm while its outer end returns beneath the cheek.
    var arcade: f32 = slCurve(p,vec3f(-.491,.642,.366),vec3f(-.456,.572,.452),
      vec3f(-.380,.614,.440),vec3f(-.382,.671,.378),.021,.014);
    mouth=slJoin(mouth,arcade,.023);
    mouth=slJoin(mouth,slCurve(p,vec3f(-.487,.640,.361),vec3f(-.477,.606,.379),
      vec3f(-.493,.597,.342),vec3f(-.504,.553,.363),.014,.008),.018);
    // Only curves within reach of the two smooth unions can change the surface.
    // The narrowest arm axis is .87 * .87, so enlarge the search bound by its reciprocal.
    var influence: f32 = min(mouth+.041,d+.100);
    var arms: slArmSample = slArms(p,false,min(2.,max(influence,1.323*influence)+.002));
    d=slJoin(d,slJoin(mouth,arms.distance,.041),.048);
    // Below the lid the near cheek turns back onto the eye. Form this
    // crease after the cheek has joined the skull, so the join cannot fill it.
    if(p.y>.575 && p.z>.36){
      var slit: vec3f = slOrbit(p)-vec3f(.002,-.007,.049);
      slit.y-=.20*slit.x-3.2*slit.x*slit.x;
      slit.z+=.19*slit.x+.12*slit.y;
      var underLid: f32 = slOval(slit,vec3f(.039,.020,.034));
      d=-slJoin(-d,underLid,.008);
    }
  }

  var nearWing: f32 = max(max(.13-p.x,p.x-1.292),max(.46-p.y,p.z+.154));
  if(nearWing<d+.069){
    var w: vec2f = p.xy;
    var root: vec2f = vec2f(.224,.805); var elbow: vec2f = vec2f(.438,.852);
    var knuckle: vec2f = vec2f(.488,1.016); var wrist: vec2f = vec2f(.391,1.103);
    var grip: f32;
    var margin: vec2f = slCurveOffset(vec3f(w,0.), vec3f(root,0.), vec3f(elbow,0.), vec3f(knuckle,0.), vec3f(wrist,0.), &grip).xy;
    var tangent: vec2f = mix(mix(elbow-root,knuckle-elbow,grip),mix(knuckle-elbow,wrist-knuckle,grip),grip);
    var side: f32 = dot(margin,normalize(vec2f(tangent.y,-tangent.x)));
    var span: vec2f = w-wrist;
    var tip: f32 = max(span.x,0.); var drop: f32 = -span.y;
    var top: f32 = 1.102-.263*tip-.539*tip*tip;
    // Wind pulls the leading finger out; the hanging fingers curve in under its load.
    var hem: f32 = .815+.067*smoothstep(.38,.462,w.x)-.032*smoothstep(.54,.737,w.x)
      -.047*smoothstep(.80,1.07,w.x);
    var bend: f32 = drop*drop;
    var rayA: f32 = (span.x-.293*drop-.032*bend)*74.;
    var rayB: f32 = (span.x-.657*drop+.245*bend)*90.;
    var rayC: f32 = (span.x-.96*drop+.44*bend)*68.;
    var rayD: f32 = (span.x-1.61*drop+.77*bend)*47.;
    var rayE: f32 = (span.x-2.48*drop+.82*bend)*37.;
    hem-=.026/(1.+rayA*rayA)+.091/(1.+rayB*rayB)+.072/(1.+rayC*rayC)
        +.090/(1.+rayD*rayD)+.059/(1.+rayE*rayE);
    var nick: f32 = (w.x-.585+.17*(w.y-.82))*147.; var tat: f32 = (w.x-.651+.23*(w.y-.81))*122.;
    hem-=.032/(1.+nick*nick)+.024/(1.+tat*tat);
    hem+=.008*sin(144.*w.x+24.*w.y)+.0043*sin(349.*w.x-77.*w.y);
    var fray: f32 = smoothstep(.37,.436,w.x);
    var hemEdge: f32 = mix(.48,hem,fray)-w.y;
    // At three surviving bays, the heavier radial cables support an extra
    // drape of skin below the hem. The rents also pierce these remnants.
    if(w.y<.914 && w.y>.760 && w.x>.408 && w.x<.828){
      var drape: f32 = slHangingWeb(w,vec2f(.451,.907),vec2f(.045,.076),.016);
      drape=min(drape,slHangingWeb(w,vec2f(.535,.897),vec2f(.047,.092),.031));
      drape=min(drape,slHangingWeb(w,vec2f(.651,.886),vec2f(.053,.093),.041));
      drape=min(drape,slHangingWeb(w,vec2f(.758,.879),vec2f(.045,.070),.035));
      hemEdge=min(hemEdge,drape);
    }
    var edge: f32 = max(max(-side-.002,w.x-1.02),max(w.y-top,hemEdge));
    // Thin scraps between the hanging fingers open into the torn lower margin.
    if(w.y<hem+.107){
      edge=max(edge,slPinionRent(w,vec2f(.422,.865),vec2f(.017,.033),.48));
      edge=max(edge,slPinionRent(w,vec2f(.462,.886),vec2f(.022,.024),.59));
      edge=max(edge,slPinionRent(w,vec2f(.504,.881),vec2f(.015,.023),1.25));
      edge=max(edge,slPinionRent(w,vec2f(.535,.839),vec2f(.009,.032),.71));
      edge=max(edge,slPinionRent(w,vec2f(.586,.865),vec2f(.022,.026),1.15));
      edge=max(edge,slPinionRent(w,vec2f(.648,.850),vec2f(.012,.022),.64));
      edge=max(edge,slPinionRent(w,vec2f(.694,.864),vec2f(.022,.014),1.08));
      edge=max(edge,slPinionRent(w,vec2f(.743,.823),vec2f(.015,.025),1.49));
      edge=max(edge,slPinionRent(w,vec2f(.802,.818),vec2f(.021,.017),1.76));
      edge=max(edge,slPinionRent(w,vec2f(.434,.885),vec2f(.009,.016),.19));
      edge=max(edge,slPinionRent(w,vec2f(.530,.880),vec2f(.011,.018),.91));
      edge=max(edge,slPinionRent(w,vec2f(.618,.865),vec2f(.015,.023),1.26));
      edge=max(edge,slPinionRent(w,vec2f(.770,.839),vec2f(.009,.017),1.58));
      // These adjacent oblique splits leave only a marred thread of skin
      // across their ends. The intact bases of the fingers stay load-bearing.
      var slit: vec2f = w+.0015*vec2f(sin(239.*w.y-78.*w.x),sin(275.*w.x+61.*w.y));
      if(w.x>.430 && w.x<.630){
        edge=max(edge,slPinionRent(slit,vec2f(.449,.889),vec2f(.008,.013),.61));
        edge=max(edge,slPinionRent(slit,vec2f(.476,.905),vec2f(.010,.012),.36));
        edge=max(edge,slPinionRent(slit,vec2f(.512,.890),vec2f(.008,.010),1.08));
        edge=max(edge,slPinionRent(slit,vec2f(.552,.885),vec2f(.009,.011),1.15));
        edge=max(edge,slPinionRent(slit,vec2f(.575,.855),vec2f(.007,.009),.65));
        edge=max(edge,slPinionRent(slit,vec2f(.605,.888),vec2f(.010,.010),1.15));
      }
      // Several tears run across each bay. The skewed windows overlap
      // the edge of the hanging skin in places, leaving forked ligaments.
      var knot: vec2f = w+.0025*vec2f(sin(210.*w.y+89.*w.x),sin(185.*w.x-69.*w.y));
      if(w.x<.537){
        edge=max(edge,slPinionRent(knot,vec2f(.419,.875),vec2f(.007,.012),-.26));
        edge=max(edge,slPinionRent(knot,vec2f(.445,.909),vec2f(.007,.010),.58));
        edge=max(edge,slPinionRent(knot,vec2f(.463,.853),vec2f(.016,.012),-.72));
        edge=max(edge,slPinionRent(knot,vec2f(.489,.909),vec2f(.011,.008),.75));
        edge=max(edge,slPinionRent(knot,vec2f(.503,.856),vec2f(.011,.011),-.37));
        edge=max(edge,slPinionRent(knot,vec2f(.523,.844),vec2f(.009,.010),.87));
      }else if(w.x<.683){
        edge=max(edge,slPinionRent(knot,vec2f(.545,.865),vec2f(.012,.008),-.48));
        edge=max(edge,slPinionRent(knot,vec2f(.552,.828),vec2f(.010,.010),.93));
        edge=max(edge,slPinionRent(knot,vec2f(.573,.889),vec2f(.008,.011),.84));
        edge=max(edge,slPinionRent(knot,vec2f(.605,.842),vec2f(.014,.011),.98));
        edge=max(edge,slPinionRent(knot,vec2f(.634,.879),vec2f(.008,.010),.64));
        edge=max(edge,slPinionRent(knot,vec2f(.663,.832),vec2f(.013,.012),1.24));
      }else{
        edge=max(edge,slPinionRent(knot,vec2f(.686,.834),vec2f(.012,.013),-.42));
        edge=max(edge,slPinionRent(knot,vec2f(.716,.883),vec2f(.016,.009),1.14));
        edge=max(edge,slPinionRent(knot,vec2f(.738,.858),vec2f(.011,.012),.72));
        edge=max(edge,slPinionRent(knot,vec2f(.774,.870),vec2f(.010,.009),1.07));
        edge=max(edge,slPinionRent(knot,vec2f(.791,.840),vec2f(.009,.010),1.32));
      }
    }
    var cut: vec2f = vec2f(w.x-.544,w.y-top+.013-.10*(w.x-.544));
    edge=max(edge,.0075-length(cut*vec2f(.35,2.8)));
    cut=vec2f(w.x-.716,w.y-top+.022-.19*(w.x-.716));
    edge=max(edge,.009-length(cut*vec2f(.38,2.3)));
    // The thick edge and membrane share their surface all along the bow. Short
    // ripped slits just inside it leave an occasional glimpse through the hide.
    var curls: f32 = .005*sin(24.*grip)*smoothstep(.2,.57,grip);
    var z: vec2f = vec2f(side-.023-curls,(grip-.61)*.16);
    edge=max(edge,.0040-length(z*vec2f(1.,.20)));
    z=vec2f(side-.029-curls,(grip-.35)*.16);
    edge=max(edge,.0044-length(z*vec2f(1.,.25)));
    var rootGap: f32 = min(min(abs(rayA)/74.,abs(rayB)/90.),min(abs(rayC)/75.,min(abs(rayD)/75.,abs(rayE)/76.)));
    var hanging: f32 = smoothstep(.090,.207,drop)*(1.-smoothstep(.39,.48,drop));
    var finger: f32 = mix(rootGap,slFingerGap(w),hanging);
    // Each panel bellies a different amount. The membrane runs continuously
    // over a finger, then falls away through the full width of the next bay.
    var angle: f32 = atan2(span.x, max(.003,drop));
    var bay: vec2f = select(select(select(select(select(vec2f(1.19,1.53), vec2f(1.01,1.19), angle<1.19), vec2f(.77,1.01), angle<1.01), vec2f(.57,.77), angle<.77), vec2f(.29,.57), angle<.57), vec2f(-.45,.29), angle<.29);
    var along: f32 = clamp((angle-bay.x)/(bay.y-bay.x),0.,1.);
    var billow: f32 = along*(1.-along)*length(span)*(.33+.08*sin(bay.y*3.));
    var layer: f32 = slWingZ(slPinionSheet(w))-billow;
    var fingerWidth: f32 = .010-.005*smoothstep(.11,.35,drop);
    var bone: f32 = 1.-smoothstep(.001,mix(.010,fingerWidth,hanging),finger);
    var curlBack: f32 = hanging*smoothstep(.011,.033,finger);
    var pull: f32 = sin(54.*drop+15.*tip+1.83*sin(15.*tip));
    layer+=hanging*.011*bone+.0036*curlBack*pull;
    var fingerBone: f32 = (.002+.005*(1.-smoothstep(.07,.43,drop+.27*tip)))*bone+.005*hanging*bone;
    var upperRim: f32 = (1.-smoothstep(.001,.021,abs(w.y-top)))*max(.003,.012-.014*tip);
    var wing: f32 = max(edge,abs(p.z-layer)-(.006+fingerBone+upperRim));
    if(w.y>.795 && w.y<.888 && w.x>.415 && w.x<.815){
      // Some cross fibres survive under a rent after the sheet on either side
      // has fallen away. Their ends run into a finger or an unbroken patch.
      var cord: f32 = slWingLigament(w,vec2f(.435,.870),vec2f(.475,.852),-.007,.0021);
      cord=min(cord,slWingLigament(w,vec2f(.472,.855),vec2f(.501,.870),-.005,.0018));
      cord=min(cord,slWingLigament(w,vec2f(.547,.842),vec2f(.617,.836),-.012,.0025));
      cord=min(cord,slWingLigament(w,vec2f(.575,.829),vec2f(.600,.852),-.004,.0018));
      cord=min(cord,slWingLigament(w,vec2f(.655,.835),vec2f(.694,.818),-.006,.0020));
      cord=min(cord,slWingLigament(w,vec2f(.742,.840),vec2f(.800,.826),-.008,.0019));
      var cordZ: f32 = mix(layer,slWingZ(slPinionSheet(w)),1.-smoothstep(.002,.019,finger));
      wing=min(wing,max(cord,abs(p.z-cordZ)-.0028));
    }
    if(drop>.109 && drop<.386 && tip>.045){
      // The hide is torn away from the last part of three fingers. The pale
      // sky can show on both sides of a tip even when it runs beyond the web.
      var baseZ: f32 = slWingZ(slPinionSheet(w));
      var curl: f32 = smoothstep(.225,.35,drop);
      var digit: f32 = slExposedDigit(p,vec2f(.657,-.245),.345,baseZ+.005+.018*curl);
      digit=min(digit,slExposedDigit(p,vec2f(.96,-.44),.350,baseZ-.003-.021*curl));
      digit=min(digit,slExposedDigit(p,vec2f(1.61,-.77),.323,baseZ+.003+.014*curl));
      wing=slJoin(wing,digit,.0065);
    }
    var knuckleZ: f32 = slWingZ(slPinionSheet(wrist));
    var beam: f32 = length(vec2f(length(margin),p.z-slWingZ(slPinionSheet(w))))-mix(.019,.010,grip);
    var spar: f32 = 1.;
    if(w.x<.52 && w.y>1.035){
      // The keratin point curls back under its root. A shorter process rises
      // from the opposite face of the wrist, leaving the notch between them.
      var hinge: vec3f = vec3f(wrist,knuckleZ);
      var base: vec3f = vec3f(.382,1.115,knuckleZ);
      spar=slBone(p,hinge,base,.011,.007);
      spar=min(spar,slCurve(p,base,vec3f(.377,1.120,knuckleZ-.001),
        vec3f(.371,1.104,knuckleZ-.002),vec3f(.373,1.096,knuckleZ),.0059,.0008));
      spar=min(spar,slCurve(p,base,vec3f(.384,1.119,knuckleZ-.002),
        vec3f(.389,1.129,knuckleZ-.004),vec3f(.395,1.125,knuckleZ-.005),.0062,.0007));
      // The first two articulations rise out of the leading finger and taper
      // into the membrane. Their axes turn away from the viewer with the wing.
      var first: vec3f = p-vec3f(.417,1.101,slWingZ(slPinionSheet(vec2f(.417,1.101))));
      first.y+=.18*first.x;
      var next: vec3f = p-vec3f(.455,1.084,slWingZ(slPinionSheet(vec2f(.455,1.084))));
      next.y+=.25*next.x;
      wing=slJoin(wing,min(slOval(first,vec3f(.018,.008,.016)),slOval(next,vec3f(.016,.005,.012))),.007);
    }
    d=slJoin(d,min(wing,min(beam,spar)),.036);
  }
  return max(d,-p.y-.195);
}

fn slHash(p0: vec3f) -> f32 {
  var p = p0;

  p=fract(p*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
fn slGrain(p: vec3f) -> f32 {

  var i: vec3f = floor(p); var f: vec3f = fract(p); f=f*f*(3.-2.*f);
  var lo: vec4f = vec4f(slHash(i),slHash(i+vec3f(0,1,0)),slHash(i+vec3f(0,0,1)),slHash(i+vec3f(0,1,1)));
  var hi: vec4f = vec4f(slHash(i+vec3f(1,0,0)),slHash(i+vec3f(1,1,0)),slHash(i+vec3f(1,0,1)),slHash(i+1.));
  var a: vec4f = mix(lo,hi,f.x);
  return mix(mix(a.x,a.y,f.y),mix(a.z,a.w,f.y),f.z);
}
// Object-space ridge controls follow the skull, facial arms and shoulder around
// their surface. They store geometry only. Illumination is evaluated per view.
fn foldWord(i: i32) -> u32 {
return unnamed_1.foldGrid[i>>2][i&3];}
fn foldPair(v: u32) -> vec2f {
return vec2f(vec2u(v&65535u,v>>16u))*(4./65535.)-2.;}
fn mantleRelief(p: vec3f, n: vec3f) -> vec4f {

  var cell: vec2i = vec2i(floor((p.xy-vec2f(-1.1,-.1))*vec2f(10.,18./1.26)));
  if(any(((cell) < (vec2i(0))))||any(((cell) >= (vec2i(24,18))))){ return vec4f(0.); }
  var header: u32 = foldWord(cell.x+cell.y*24);
  var first: i32 = i32(header&65535u); var count: i32 = i32(header>>16u);
  var gradient: vec3f = vec3f(0.); var sum: f32 = 0.; var height: f32 = 0.;
  for (var j: i32 = 0;j<count;j++){
    var i: i32 = j+first;
    var packedId: u32 = foldWord(432+(i>>1));
    var id: u32 = (packedId>>u32((i&1)*16))&65535u;
    var segment: vec4u = unnamed_2.foldSegments[i32(id)];
    var xy: vec2f = foldPair(segment.x); var zx: vec2f = foldPair(segment.y); var yz: vec2f = foldPair(segment.z);
    var a: vec3f = vec3f(xy,zx.x); var axis: vec3f = vec3f(zx.y,yz)-a;
    var u: f32 = clamp(dot(p-a,axis)/max(.00000001,dot(axis,axis)),0.,1.);
    var delta: vec3f = p-a-axis*u;
    var width: f32 = f32(segment.w&65535u)/65535.;
    var rise: f32 = .75+f32(segment.w>>16u)*(.45/65535.);
    var inward: f32 = dot(delta,n);
    var side: vec3f = delta-n*inward;
    var radius2: f32 = dot(side,side)/(width*width);
    if(radius2>6.3 || abs(inward)>.016+width*1.4){ continue; }
    var bell: f32 = exp(-1.43*radius2)*rise*(1.-smoothstep(.009+width*.9,.016+width*1.4,abs(inward)));
    var bump: f32 = width*.78*bell;
    var slope: vec3f = -2.86*side/(width*width)*bump;
    height=max(height,bump);
    gradient+=slope*bell;sum+=bell;
  }
  return vec4f(gradient/max(sum,.30),height);
}

// Value and object-space gradient. Stretching the noise along a muscle creates
// torn parallel fibres on the same tissue when the boat sails around it.
fn tissueNoise(p: vec3f, axis: vec3f, across: f32, along: f32) -> vec4f {

  var q: vec3f = p*across+axis*(dot(p,axis)*(along-across));
  var i: vec3f = floor(q); var r: vec3f = fract(q); var f: vec3f = r*r*(3.-2.*r); var df: vec3f = 6.*r*(1.-r);
  var a: vec4f = vec4f(slHash(i),slHash(i+vec3f(0,1,0)),slHash(i+vec3f(0,0,1)),slHash(i+vec3f(0,1,1)));
  var b: vec4f = vec4f(slHash(i+vec3f(1,0,0)),slHash(i+vec3f(1,1,0)),slHash(i+vec3f(1,0,1)),slHash(i+1.));
  var m: vec4f = mix(a,b,f.x); var dx: vec4f = b-a;
  var z: vec2f = mix(m.xz,m.yw,f.y);
  var g: vec3f = df*vec3f(mix(mix(dx.x,dx.y,f.y),mix(dx.z,dx.w,f.y),f.z),
    mix(m.y-m.x,m.w-m.z,f.z),z.y-z.x);
  return vec4f(g*across+axis*(dot(g,axis)*(along-across)),mix(z.x,z.y,f.z));
}
fn tissueAxis(p: vec3f) -> vec3f {

  var skull: vec3f = normalize(vec3f(.86,.43+.22*p.x,-.16));
  var arm: vec3f = normalize(vec3f(.27+.28*sin(p.y*7.+p.z*3.),.90,-.22));
  var shoulder: vec3f = normalize(vec3f(-.20+1.65*(p.x-.13),.81,.10+.55*(p.z-.17)));
  var wing: vec3f = normalize(vec3f(p.x-.49,p.y-.99,-.13));
  var head: f32 = (1.-smoothstep(-.14,.03,p.x))*smoothstep(.58,.76,p.y);
  var face: f32 = 1.-smoothstep(-.35,-.12,p.x);
  var axis: vec3f = normalize(mix(shoulder,arm,face));
  axis=normalize(mix(axis,skull,head));
  return normalize(mix(axis,wing,smoothstep(.28,.53,p.x)*smoothstep(.60,.82,p.y)));
}
// Signed, surface-attached folds fitted to the living mantle. Centres, axes and
// curvature are 3-D anatomy. No camera-space coordinate enters the query.
fn sculptWord(i: i32) -> u32 {
 return unnamed_3.sculptGrid[i>>2][i&3]; }
fn sculptOct(p: u32) -> vec3f {

  var q: vec2f = vec2f(vec2u(p&255u,(p>>8u)&255u))*(2./255.)-1.;
  var n: vec3f = vec3f(q,1.-abs(q.x)-abs(q.y));
  if(n.z<0.) { n = vec3f((1.-abs(n.yx))*sign(n.xy+vec2f(.000001)), n.z); }
  return normalize(n);
}
fn mantleSculpt(p: vec3f, surfaceNormal: vec3f) -> vec4f {

  var cell: vec2i = vec2i(floor((p.xy-vec2f(-1.1,-.1))*vec2f(10.,18./1.26)));
  if(any(((cell) < (vec2i(0))))||any(((cell) >= (vec2i(24,18))))){ return vec4f(0.); }
  var head: u32 = sculptWord(cell.x+24*cell.y);
  var first: i32 = i32(head&65535u); var count: i32 = i32(head>>16u);
  var slope: vec3f = vec3f(0.);var height: f32 = 0.;
  for (var j: i32 = 0;j<count;j++){
    var i: i32 = first+j;
    var link: u32 = sculptWord(432+(i>>1));
    var v: vec4u = unnamed_4.sculptForms[i32((link>>u32((i&1)*16))&65535u)];
    var centre: vec3f = vec3f(vec3u(v.x&65535u,v.x>>16u,v.y&65535u))*(4./65535.)-2.;
    var d: vec3f = p-centre;
    var su: f32 = f32(v.w&1023u)*(.17/1023.); var sv: f32 = f32((v.w>>10u)&1023u)*(.075/1023.);
    if(dot(d,d)>6.8*su*su+.0012) { continue; }
    var n: vec3f = sculptOct(v.y>>16u);
    var facing: f32 = dot(n,surfaceNormal); var off: f32 = abs(dot(d,n));
    var thickness: f32 = .011+.30*su;
    if(facing<.26||off>thickness){ continue; }
    var t: vec3f = sculptOct(v.z&65535u);
    t=normalize(t-n*dot(t,n));
    var b: vec3f = cross(n,t);
    var x: f32 = dot(d,t)/su;
    if(abs(x)>2.45){ continue; }
    var bend: f32 = (f32((v.z>>16u)&255u)/255.*2.-1.)*.80;
    var x2: f32 = x*x; var denom: f32 = 1.+.6*x2; var offset: f32 = bend*x2/denom;
    var y: f32 = dot(d,b)/sv-offset;
    var q: f32 = x2+y*y;
    if(q>=5.8) { continue; }
    // Compact C1 support avoids seams between cells or at the ends of a fold.
    var k: f32 = 1.-q/5.8; var shape: f32 = k*k*k;
    var amplitude: f32 = (f32(v.w>>20u)/4095.*2.-1.)*.043;
    var value: f32 = amplitude*smoothstep(.26,.74,facing)*(1.-smoothstep(.56*thickness,thickness,off));
    height+=value*shape;
    var bendDx: f32 = 2.*bend*x/(denom*denom);
    var gradient: vec3f = (x-y*bendDx)*t/su+y*b/sv;
    slope+=(-6./5.8)*value*k*k*gradient;
  }
  return vec4f(slope-surfaceNormal*dot(slope,surfaceNormal),height);
}

// Shadow rays stop after the forearm, brow or shoulder has blocked a cloud opening.
fn hideLight(p: vec3f, normal: vec3f, light: vec3f, t: f32) -> f32 {

  if(dot(normal,light)<-.17){ return 0.; }
  var origin: vec3f = p+normal*.009;
  var travel: f32 = .021; var visible: f32 = 1.;
  for (var i: i32 = 0;i<6;i++){
    var clearance: f32 = contactDistance(origin+light*travel,t);
    visible=min(visible,5.6*clearance/travel);
    if(visible<.012 || travel>.56){ break; }
    travel+=clamp(clearance*.98,.024,.173);
  }
  return smoothstep(0.,.92,visible);
}
// Integrated microfacet response of an opening in the cloud deck. Its angular
// size softens the highlight, while the wet film brightens only when viewed at grazing incidence.
fn wetReflection(n: vec3f, v: vec3f, l: vec3f, rough: f32, solidAngle: f32) -> f32 {

  var nv: f32 = max(.018,dot(n,v)); var nl: f32 = max(0.,dot(n,l));
  if(nl<.001){ return 0.; }
  var h: vec3f = normalize(l+v);
  var nh: f32 = max(dot(n,h),0.); var vh: f32 = max(dot(v,h),0.);
  var a2: f32 = pow(rough,4.)+solidAngle*solidAngle;
  var denom: f32 = 1.+nh*nh*(a2-1.);
  var D: f32 = a2/(3.14159*denom*denom);
  var smith: f32 = .5/(nl*sqrt(a2+(1.-a2)*nv*nv)+nv*sqrt(a2+(1.-a2)*nl*nl));
  var F: f32 = .025+.975*pow(1.-vh,5.);
  return nl*D*smith*F;
}
// Two sides of a compressed fold: a steep incision, then a round bank on the
// loaded side. Integrating this same profile gives both the height and slope.
fn hidePleat(x: f32, width: f32) -> vec2f {

  var a: f32 = x/width; var b: f32 = (x-1.32*width)/(1.4*width);
  var incision: f32 = exp(-a*a); var bank: f32 = exp(-b*b);
  return vec2f(.54*bank-incision,(2.*a*incision-.77*b*bank)/width);
}
// A sparse bed of flattened dermal papillae. A few develop a depressed
// centre. Four neighbouring tetrahedron vertices suffice for compact support.
fn hidePapilla(x: vec3f, id: vec3f) -> vec4f {

  var seed: f32 = slHash(id+vec3f(9.,37.,-17.));
  var support: f32 = .17+.23*seed;
  var bell: f32 = max(1.-dot(x,x)/support,0.);
  var b2: f32 = bell*bell; var b3: f32 = b2*bell;
  var pore: f32 = .94*smoothstep(.68,.94,seed);
  var grown: f32 = smoothstep(.20,.67,seed);
  return grown*vec4f((-2./support)*x*b2*(3.-5.*pore*b2),b3*(1.-pore*b2));
}
fn hideGrain(p: vec3f, axis: vec3f) -> vec4f {

  var q: vec3f = 92.*p-39.*axis*dot(p,axis);
  var cell: vec3f = floor(q+dot(q,vec3f(1./3.)));
  var x: vec3f = q-cell+dot(cell,vec3f(1./6.));
  var a: vec3f = step(x.yzx,x); var b: vec3f = 1.-a;
  var i: vec3f = min(a,b.zxy); var j: vec3f = max(a,b.zxy);
  var grit: vec4f = hidePapilla(x,cell)+hidePapilla(x-i+1./6.,cell+i)
           +hidePapilla(x-j+1./3.,cell+j)+hidePapilla(x-.5,cell+1.);
  grit = vec4f(92.*grit.xyz-39.*axis*dot(grit.xyz,axis), grit.w);
  return grit;
}
// Water collects on exposed fascia. Project the cubic ridge through the
// local tangent plane so the film keeps its width as the surface turns.
fn saltRidge(p: vec3f, normal: vec3f, a: vec3f, b: vec3f, c: vec3f, d: vec3f, width: f32) -> f32 {

  var u: f32;
  var q: vec3f = slCurveOffset(p, a, b, c, d, &u);
  var depth: f32 = dot(q,normal);
  var sideways: vec3f = q-normal*depth;
  var ends: f32 = smoothstep(.0,.085,u)*(1.-smoothstep(.89,1.,u));
  return exp(-dot(sideways,sideways)/(width*width))*ends*
    (1.-smoothstep(.014,.033,abs(depth)));
}
// Linear brine films spread across a fibre and remain sharp along its
// axis. Their highlight slides across the surface as the boat circles it.
fn fibreReflection(n: vec3f, v: vec3f, light: vec3f, strand: vec3f, spread: vec2f) -> f32 {

  var h: vec3f = normalize(light+v); var t: vec3f = strand-n*dot(strand,n);
  t*=inverseSqrt(max(dot(t,t),.0001));
  var slope: vec2f = vec2f(dot(h,t),dot(h,cross(n,t)))/spread;
  var nh: f32 = max(0.,dot(n,h)); var denom: f32 = dot(slope,slope)+nh*nh;
  var fresnel: f32 = .024+.976*pow(1.-max(0.,dot(v,h)),5.);
  return fresnel*smoothstep(.0,.24,dot(n,light))/
   max(.035,12.566*spread.x*spread.y*denom*denom*max(.18,dot(n,v)));
}
// Long fibres move with each curved shaft. Sampling a circle in noise
// space joins both sides at the same angle without a texture seam.
fn shaftStrand(ring: vec2f, arc: f32, bands: f32, drift: f32, offset: f32) -> vec4f {

  var q: vec3f = vec3f(ring*bands,arc*drift)+vec3f(1.32,-3.7,.54)*offset;
  var value: vec4f = tissueNoise(q,vec3f(0.,0.,1.),1.,1.);
  return vec4f(dot(value.xy,vec2f(-ring.y,ring.x))*bands,value.z*drift,0.,value.w);
}
// Distance to the nearest dividing crease and its orientation
// in the two tissue directions. Weak end walls let neighbouring folds merge.
fn slipCrease(q: vec2f) -> vec3f {

  var cell: vec2f = floor(q); var f: vec2f = fract(q); var first: vec2f = vec2f(0.); var second: vec2f = vec2f(0.);
  var a: f32 = 8.; var b: f32 = 8.;
  for (var j: i32 = -1;j<=1;j++){ for (var i: i32 = -1;i<=1;i++){
    var id: vec2f = vec2f(vec2i(i,j));
    var jitter: vec2f = vec2f(slHash(vec3f(cell+id,.37)),slHash(vec3f(cell+id,9.17)));
    var delta: vec2f = id+.13+.74*jitter-f;
    var dist: f32 = dot(delta,delta);
    if(dist<a){b=a;second=first;a=dist;first=delta;}
    else if(dist<b){b=dist;second=delta;}
  } }
  var span: vec2f = first-second;
  var inv: f32 = inverseSqrt(max(dot(span,span),.00001));
  return vec3f(span*inv,.5*(b-a)*inv);
}
fn sleeperSurface(objectPoint: vec3f, normal: vec3f, viewDir: vec3f, t: f32, flash: f32, reliefHeight: ptr<function, f32>) -> vec3f {

  var p: vec3f = sleeperPose(objectPoint); var g: vec3f = normalize(normal); var v: vec3f = normalize(viewDir);
  var axis: vec3f = tissueAxis(p);
  var arc: f32; var ventral: f32;
  var alongArm: vec3f; var radial: vec3f;
  var arm: f32 = slShaftFrame(p, &arc, &alongArm, &ventral, &radial);
  axis=normalize(mix(axis,select(alongArm, -alongArm, dot(axis,alongArm)<0.),arm));
  var wing: f32 = smoothstep(.22,.46,p.x)*smoothstep(.53,.78,p.y)*(1.-smoothstep(-.22,-.12,p.z));
  var mottling: f32 = slGrain(p*12.+vec3f(2.1,-.4,4.3));
  var samplePos: vec3f = p-vec3f(-.16,.60,.22);
  var grain: vec4f = tissueNoise(samplePos,axis,35.,9.);
  // The finer creases split and rejoin the longer folds. Their gradients
  // follow the warp as well as the original muscle direction.
  var drift: vec3f = vec3f(.010,-.008,.012);
  var branch: vec4f = tissueNoise(samplePos+drift*(grain.w-.5),axis,72.,21.);
  branch += vec4f(grain.xyz*dot(branch.xyz,drift), 0.);
  var pores: vec4f = tissueNoise(samplePos,axis,183.,109.);
  var papilla: vec4f = hideGrain(samplePos+drift*(branch.w-.5),axis);
  papilla += vec4f(branch.xyz*dot(papilla.xyz,drift), 0.);
  var gritH: f32 = .0021*(.43+.57*smoothstep(.29,.67,grain.w))*(1.-.77*wing);
  var ridge: f32 = grain.w+.21*(branch.w-.5)-.45;
  var broad: vec2f = hidePleat(ridge,.104);
  var fine: vec2f = hidePleat(branch.w+.13*(pores.w-.5)-.50,.085);
  var broadH: f32 = mix(.0046,.0025,arm)*(1.-.55*wing);
  var fineH: f32 = .00122*(.65+.35*mottling);
  var wrinkled: vec3f = broadH*broad.y*(grain.xyz+.21*branch.xyz)
               +fineH*fine.y*(branch.xyz+.13*pores.xyz);
  var cords: vec4f = mantleRelief(p,g); var pad: vec4f = mantleSculpt(p,g);
  // A contracting shaft buckles on its inner arc and stretches on its
  // outside. Follow that shaft's centreline, even where two arms cross.
  var twist: f32 = 31.*arc+1.35*grain.w;
  var phase: f32 = 217.*arc+103.*arc*arc+2.4*sin(twist)+3.6*grain.w+3.1*branch.w;
  var furrow: f32 = exp(-3.9*(1.-cos(phase)));
  var rim: f32 = exp(-2.1*(1.-cos(phase-.93)));
  var compressed: f32 = arm*(.14+.86*ventral)*smoothstep(.23,.68,.64*grain.w+.36*branch.w);
  var ringH: f32 = .00235*compressed;
  var phaseGrad: vec3f = (217.+206.*arc+74.4*cos(twist))*alongArm
                 +(3.24*cos(twist)+3.6)*grain.xyz+3.1*branch.xyz;
  var ringSlope: vec3f = ringH*(3.9*furrow*sin(phase)-.86*rim*sin(phase-.93))*phaseGrad;
  // The skin stretched over the crest splits lengthwise. The banks fray
  // into shorter wrinkles where they pass behind the leading hood.
  var hood: f32 = (1.-smoothstep(-.17,.045,p.x))*smoothstep(.63,.78,p.y);
  var seamHeight: f32 = 0.; var seamLip: f32 = 0.; var crownInk: f32 = 0.;
  var folded: f32 = (1.-smoothstep(-.11,.04,p.x))*smoothstep(.16,.32,p.z)*
    smoothstep(.46,.62,p.y)*(1.-.87*arm);
  folded*=smoothstep(.72,1.21,length(slOrbit(p).xy/vec2f(.104,.073)));
  var crossCut: f32 = 0.; var crossBank: f32 = 0.; var wristPad: f32 = 0.;
  var creaseSlope: vec3f = vec3f(0.);
  var seamSlope: vec3f = vec3f(0.);
  if(hood>.001){
    var crownAxis: vec3f = normalize(vec3f(.82,.47+.19*p.x,-.32+.53*(p.y-.76)));
    var strand: vec4f = tissueNoise(samplePos+drift*(branch.w-.5),crownAxis,65.,8.);
    strand += vec4f(branch.xyz*dot(strand.xyz,drift), 0.);
    var crease: vec2f = hidePleat(strand.w+.22*grain.w-.62,.12);
    var rise: f32 = hood*(.0036+.0023*mottling);
    seamHeight=rise*crease.x;
    seamSlope=rise*crease.y*(strand.xyz+.22*grain.xyz);
    var split: vec4f = tissueNoise(samplePos+.009*strand.w*vec3f(.4,-.7,.3),crownAxis,108.,11.);
    var cut: vec2f = hidePleat(split.w+.20*strand.w-.55,.118);
    seamSlope+=.00115*hood*cut.y*(split.xyz+.20*strand.xyz);
    crownInk=hood*clamp(-.72*crease.x-.36*cut.x,0.,1.);
    seamLip=hood*smoothstep(.18,.75,crease.y*.10)*smoothstep(.34,.72,split.w);
  }
  if(folded>.001){
    var h: vec3f = p-vec3f(-.31,.73,.36);
    var u: vec3f = vec3f(.86,.46,-.23); var w: vec3f = vec3f(-.45,.84,.28);
    var x: f32 = dot(h,u); var y: f32 = dot(h,w)+1.12*h.x*h.x-.72*h.x*h.z;
    w+=vec3f(2.24*h.x-.72*h.z,0.,-.72*h.x);
    var sweep: f32 = 31.*x+12.*y;
    var twist: f32 = 48.*x-17.*y+.37*sin(sweep);
    var q: vec2f = vec2f(17.*x+.37*sin(29.*y),62.*y+1.25*sin(sweep)+.36*sin(twist));
    var gradX: vec3f = 17.*u+10.73*cos(29.*y)*w;
    var gradY: vec3f = 62.*w+1.25*cos(sweep)*(31.*u+12.*w)+
      .36*cos(twist)*(48.*u-17.*w+.37*cos(sweep)*(31.*u+12.*w));
    var split: vec3f = slipCrease(q);
    var sd: f32 = split.z; var wid: f32 = .075+.047*mottling;
    var trench: f32 = exp(-sd*sd/(wid*wid));
    var bevel: f32 = (sd-1.72*wid)/(1.26*wid);
    var bank: f32 = exp(-bevel*bevel);
    var extent: f32 = folded*(.31+.69*smoothstep(.60,.76,p.y))*(.16+.84*smoothstep(.10,.65,abs(split.y)))*
      (.32+.68*smoothstep(.23,.72,.58*grain.w+.42*branch.w));
    crossCut=extent*trench;crossBank=extent*bank;
    var slope: f32 = 2.*sd/(wid*wid)*trench-.78*bevel/(1.26*wid)*bank;
    creaseSlope=.0011*extent*slope*(gradX*split.x+gradY*split.y);
    // Transverse wrinkles stop and fork at the walls of the longer folds.
    var crossAxis: vec3f = normalize(vec3f(-.44,.78,.34));
    var crossField: vec4f = tissueNoise(h+.006*grain.w*vec3f(.3,-.6,.5),crossAxis,43.,12.);
    var wrinkle: vec2f = hidePleat(crossField.w+.16*branch.w-.57,.115);
    var crossed: f32 = folded*smoothstep(.29,.71,grain.w)*(1.-smoothstep(.50,.78,branch.w))*
      (1.-smoothstep(.30,.64,split.z));
    creaseSlope+=.00118*crossed*wrinkle.y*(crossField.xyz+.16*branch.xyz);
    crossCut=clamp(crossCut-.54*crossed*min(wrinkle.x,0.),0.,1.);
    crossBank=max(crossBank,.76*crossed*smoothstep(.14,.78,wrinkle.y*.1));
  }
  // Wet patches retain the wide tissue folds but bridge the finest pores.
  var large: vec3f = .72*cords.xyz+.78*pad.xyz/(1.+.68*length(pad.xyz));
  large-=arm*.81*alongArm*dot(large,alongArm);
  large-=g*dot(g,large);
  var shaftInk: f32 = 0.; var shaftLip: f32 = 0.;
  var scapula: f32 = smoothstep(-.18,.01,p.x)*(1.-smoothstep(.29,.49,p.x))*smoothstep(.015,.20,p.z);
  var fasciaInk: f32 = 0.; var fasciaLip: f32 = 0.; var soaked: f32 = 0.; var freckles: f32 = .5;
  var strings: vec3f = vec3f(0.);
  if(arm>.001){
    var right: vec3f = normalize(cross(vec3f(.05,0.,1.),alongArm)); var front: vec3f = cross(alongArm,right);
    var radius: f32 = max(length(radial),.008);
    var ring: vec2f = vec2f(dot(radial,right),dot(radial,front))/radius;
    var crossArm: vec3f = cross(alongArm,radial/radius);
    var ramp: f32 = clamp((arc-.08)*5.,0.,1.);
    var crimp: f32 = ramp*ramp*(3.-2.*ramp);
    var wind: f32 = .19*sin(10.5*arc)+.33*arc+.12*crimp*sin(24.*arc+.76);
    ring=mat2x2f(cos(wind),sin(wind),-sin(wind),cos(wind))*ring;
    var bundle: vec4f = shaftStrand(ring,arc,3.8,4.2,1.);
    var thread: vec4f = shaftStrand(ring,arc,8.8,9.2,2.);
    var skinGrain: vec4f = shaftStrand(ring,arc,22.,84.,4.);
    freckles=skinGrain.w;
    var cord: vec2f = hidePleat(bundle.w+.14*thread.w-.51,.14+.038*crimp);
    var slit: vec2f = hidePleat(thread.w+.19*bundle.w-.57,.11);
    var twistRate: f32 = 2.*cos(10.5*arc)+.33+2.88*crimp*cos(24.*arc+.76)+
      3.6*ramp*(1.-ramp)*sin(24.*arc+.76);
    var grade: vec2f = .030*cord.y*(bundle.xy+.11*thread.xy)+.009*slit.y*(thread.xy+.19*bundle.xy);
    grade+=.0029*(skinGrain.w-.27)*skinGrain.xy*smoothstep(.011,.034,radius);
    strings=arm*(crossArm*grade.x+alongArm*(grade.y+grade.x*twistRate)*radius);
    // Short oblique compression lines end at the next longitudinal bundle.
    var flex: f32 = arm*(.30+.59*ventral)*smoothstep(.28,.68,bundle.w)*(1.-smoothstep(.35,.73,thread.w));
    var slack: f32 = 172.*arc+3.7*ring.x+2.3*thread.w;
    var crease: f32 = exp(-2.9*(1.-cos(slack)));
    strings+=alongArm*(.00142*flex*2.9*crease*sin(slack)*172.);
    var drape: f32 = 17.*arc+1.8*ring.y;
    var pressure: f32 = 322.*arc+133.*arc*arc+4.5*ring.x+1.8*ring.y+2.3*thread.w+1.36*sin(drape);
    var roll: f32 = exp(-1.85*(1.-cos(pressure)));
    var shortFold: f32 = arm*smoothstep(.18,.70,bundle.w+.19*thread.w)*
      smoothstep(.09,.67,.46+.44*ring.y+.17*skinGrain.w);
    var foldId: f32 = floor(pressure/6.283185+.5);
    var end: f32 = slHash(vec3f(foldId,12.3,7.7));
    var side: f32 = ring.x*cos(6.283185*end)+ring.y*sin(6.283185*end);
    shortFold*=(.20+.80*smoothstep(-.63,.65,side+.39*end))*(.55+.52*end);
    wristPad=shortFold*roll;
    strings+=alongArm*(.00148*shortFold*1.85*roll*sin(pressure)*(322.+266.*arc+23.12*cos(drape)));
    shaftInk=arm*clamp(-.76*cord.x-.31*slit.x,0.,1.)+.27*flex*crease;
    shaftLip=arm*smoothstep(.18,.75,cord.y*.12+.36*slit.y*.1);
  }
  if(scapula>.001){
    var drop: f32 = .72-p.y;
    var chart: vec3f = vec3f(p.x+.27*drop+.61*drop*drop,p.z-.22*drop+.16*drop*drop,p.y);
    var layers: vec4f = tissueNoise(chart,vec3f(0.,0.,1.),26.,5.8);
    var contact: vec2f = vec2f((chart.x-.068)/.083,(p.y-.625)/.13);
    soaked=scapula*(1.-smoothstep(.19,1.57,length(contact)))*smoothstep(.18,.32,p.z);
    var shreds: vec4f = tissueNoise(chart+.003*layers.w*vec3f(1.,-.6,.4),vec3f(0.,0.,1.),118.,15.);
    var rimFold: vec2f = hidePleat(layers.w+.14*shreds.w-.54,.148);
    var torn: vec2f = hidePleat(shreds.w+.19*layers.w-.57,.123);
    var grad: vec3f = .0025*rimFold.y*(layers.xyz+.14*shreds.xyz)+.00076*torn.y*(shreds.xyz+.19*layers.xyz);
    strings+=scapula*vec3f(grad.x,grad.z-grad.x*(.27+1.22*drop)+grad.y*(.22-.32*drop),grad.y);
    fasciaInk=scapula*clamp(-.83*rimFold.x-.25*torn.x,0.,1.);
    fasciaLip=scapula*smoothstep(.21,.82,rimFold.y*.125+.29*torn.y*.1);
  }
  large*=1.-.76*scapula;
  var small: vec3f = seamSlope+creaseSlope+wrinkled*(1.-.68*arm)*(1.-.47*scapula)+strings
            +ringSlope*(.16+.49*ventral)*smoothstep(.26,.72,grain.w)
            +gritH*papilla.xyz*(1.-.38*arm)+.00085*(pores.w-.15)*pores.xyz;
  small-=g*dot(g,small);
  var poreLOD: f32 = smoothstep(.04,.40,dot(g,v));
  var drop: f32 = .73-p.y; var stripe: f32 = p.x+.29*drop+.62*drop*drop;
  var bins: vec3f = (stripe-vec3f(.043+.03*drop,.162-.08*drop,.276-.11*drop))/vec3f(.058,.056,.080);
  var lobes: vec3f = exp(-1.15*bins*bins);
  var muscle: f32 = clamp(dot(lobes,vec3f(1.,.55,.39)),0.,1.);
  var gutter: f32 = scapula*(1.-muscle)*smoothstep(.26,.43,p.y);
  // The broad fascia rolls around each loaded belly; fine pores perturb that
  // continuous surface without making each individual fold a flat plate.
  var slope: f32 = dot(lobes,bins)/max(.14,lobes.x+lobes.y+lobes.z);
  var dome: vec3f = normalize(vec3f(.88*slope+.08,1.78*(p.y-.58)-slope*(.28+1.14*drop),.83));
  var belly: f32 = scapula*smoothstep(.18,.53,g.z)*smoothstep(.24,.53,p.y)*(1.-smoothstep(.75,.82,p.y));
  var macroNormal: vec3f = normalize(mix(g,dome,.82*belly));
  var n: vec3f = normalize(macroNormal-large-small*mix(.45,.89,poreLOD));
  // Water drains along the larger creases; exposed pore walls break a
  // continuous highlight up into much smaller glints on the films between them.
  var poreSlope: vec3f = pores.xyz-g*dot(g,pores.xyz);
  var filmN: vec3f = normalize(macroNormal-large-small*mix(.32,.60,poreLOD)-.0028*poreSlope*poreLOD);
  (*reliefHeight)=clamp(.66*cords.w+seamHeight+pad.w+broadH*broad.x+fineH*fine.x+ringH*(.41*rim-furrow)+gritH*papilla.w,-.025,.032);

  var west: vec3f = normalize(vec3f(-.33,.67,-.67)); var east: vec3f = normalize(vec3f(.11,.76,-.64));
  // Every distance query below goes through a loop: GPU compilers inline each call of
  // contactDistance, and one copy per query made this program take a minute to compile.
  var hollows: f32 = 0.;
  for (var i: i32 = 0;i<2;i++){
    var clearance: f32 = contactDistance(objectPoint+select(.210, .079, i==0)*g,t);
    hollows+=select(max(0.,.164-clearance)*4.2, max(0.,.063-clearance)*7.6, i==0);
  }
  var cavity: f32 = exp(-2.45*hollows);
  var deep: f32 = smoothstep(.19,.88,-broad.x)*(.52+.48*smoothstep(.13,.85,-fine.x));
  var lip: f32 = smoothstep(.20,.82,broad.y*.07)*smoothstep(.27,.75,branch.w);
  var orbit: vec3f = slOrbit(p);
  var eyeUV: vec2f = orbit.xy-vec2f(.003,-.005);
  eyeUV.y-=.19*eyeUV.x-2.9*eyeUV.x*eyeUV.x;
  var socket: f32 = (1.-smoothstep(.63,1.23,length(eyeUV/vec2f(.045,.033))))*
    (1.-smoothstep(.010,.025,eyeUV.y))*smoothstep(.29,.36,p.z);
  // The pigmented dorsal mantle thickens over the skull. Softer tissue on
  // the hanging arms and the near scapula is thinner and transmits more skylight.
  var headFrame: vec3f = slSkullAxes(p);
  var dorsal: f32 = (1.-smoothstep(-.17,.07,p.x))*smoothstep(.60,.81,p.y);
  var cheek: f32 = smoothstep(.16,.33,p.z)*(1.-smoothstep(.54,.73,p.y))*(1.-smoothstep(-.34,-.15,p.x));
  var shoulder: f32 = smoothstep(-.19,.12,p.x)*(1.-smoothstep(.29,.58,p.x))*smoothstep(.02,.22,p.z);
  var flesh: f32 = max(cheek,shoulder);
  // The cheek wall beneath the supraorbital shelf sits in its penumbra.
  var underBrow: f32 = 1.-smoothstep(.43,1.58,length((orbit.xy-vec2f(-.026,-.014))/vec2f(.061,.036)));
  underBrow*=smoothstep(.25,.35,p.z)*mix(1.,smoothstep(.49,.59,p.y),arm);
  var age: f32 = slGrain(vec3f(headFrame.x*19.+grain.w,headFrame.y*31.,headFrame.z*23.)+vec3f(4.,2.,5.));
  var stain: f32 = .48*mottling+.23*grain.w+.16*branch.w+.13*age;
  var pools: f32 = smoothstep(.36,.68,.38*stain+.29*pores.w+.38*grain.w+.16*lip-.11*deep);
  var hide: vec3f = mix(vec3f(.022,.029,.026),vec3f(.101,.118,.108),smoothstep(.25,.79,stain));
  hide*=mix(.76,1.19,pores.w)*(1.-.49*deep)*(1.-.42*pools)*(1.-.34*socket);
  hide*=(.96+.34*papilla.w)*(1.-.42*underBrow);
  hide*=mix(1.,.47+.17*age,dorsal);
  hide*=mix(vec3f(1.),mix(vec3f(1.20,1.26,1.23),vec3f(1.62,1.70,1.68),arm),flesh);
  // Dark pigment persists inside compressed sets of folds. The high side
  // carries thicker, more opaque tissue than the recessed translucent wall.
  var innerFold: f32 = smoothstep(.22,.82,-fine.x)*(.29+.71*deep);
  hide*=mix(vec3f(1.),vec3f(.34,.42,.41),innerFold);
  var ringValley: f32 = .19*compressed*furrow;
  hide*=1.-.29*underBrow;
  hide*=(1.-.29*shaftInk)*(1.-.36*crownInk)*(1.-.23*ringValley);
  hide*=mix(vec3f(1.),vec3f(.93,.98,.97),shoulder)*(1.-.33*fasciaInk);
  // A break in the overhead cloud projects obliquely across the scapula.
  // Its footprint is fixed to the reef, so tissue moves through the light.
  var cloud: vec3f = normalize(vec3f(-.09,.935,.34));
  var ground: vec2f = objectPoint.xz-objectPoint.y*cloud.xz/cloud.y;
  var aperture: f32 = 1.-smoothstep(.42,1.64,length((ground-vec2f(.107,.107))/vec2f(.175,.115)));
  var cloudFill: f32 = aperture*cavity;
  var crestFill: f32 = max(dot(n,cloud),0.)*cloudFill;
  var side: vec3f = normalize(vec3f(-.932,.30,.20));
  var cut: vec2f = objectPoint.yz-(objectPoint.x+.50)*side.yz/side.x;
  var opening: vec2f = vec2f(.645,.352-.35*(cut.x-.645));
  var width: f32 = mix(.068,.049,smoothstep(.46,.65,cut.x));
  var windowLight: f32 = 1.-smoothstep(.45,1.48,length((cut-opening)/vec2f(.22,width)));
  var reveal: f32 = windowLight*cavity*(1.-.92*underBrow);
  var shoulderSky: vec3f = normalize(vec3f(.77,.58,.23));
  var crestEdge: f32 = 0.; var muscleEdge: f32 = 0.;
  // Saltwater gathers on the two exposed scapular lips. The deep
  // interruption between them follows the change in surface depth.
  if(p.x>-.13 && p.x<.32 && p.y>.43 && p.y<.835 && p.z>.053){
    var w: f32 = .0022+.0019*grain.w;
    crestEdge=saltRidge(p,g,vec3f(-.0695,.7224,.3252),vec3f(-.0279,.7721,.2882),
      vec3f(-.0062,.7700,.2404),vec3f(.0321,.7709,.2271),w);
    crestEdge=max(crestEdge,saltRidge(p,g,vec3f(.0390,.8155,.1040),vec3f(.0826,.8027,.1088),
      vec3f(.1341,.7990,.0684),vec3f(.1771,.7704,.0775),.94*w));
    muscleEdge=saltRidge(p,g,vec3f(0.043,0.671,0.341),vec3f(0.024,0.641,0.402),
      vec3f(-0.011,0.556,0.393),vec3f(-0.051,0.498,0.373),1.04*w);
  }
  crestEdge*=.32+.68*smoothstep(-.059,.014,p.x);
  var exposed: f32 = scapula*muscle*smoothstep(.23,.69,g.z)*(.18+.48*cloudFill);
  var skyGap: f32 = exposed*soaked*(.05+.74*muscleEdge+.40*fasciaLip);
  var reflected: vec3f = reflect(-v,filmN);
  var overhead: vec3f = normalize(vec3f(.27,.86,-.39));
  var ridgeLight: f32 = .28+.72*max(dot(n,overhead),0.);
  var wetCrest: f32 = crestEdge*ridgeLight*(.50+.50*smoothstep(-.12,.70,reflected.y));
  // Five shadow rays share one march. Each gate needs only unshadowed terms.
  var lights = array<vec3f, 5>(west,east,side,shoulderSky,overhead);
  var lit = array<bool, 5>(true,true,reveal>.015,skyGap>.018,wetCrest>.025);
  var shade = array<f32, 5>(1.,1.,1.,1.,1.);
  for (var i: i32 = 0;i<5;i++){
    if(lit[i]) { shade[i]=hideLight(objectPoint,g,lights[i],t); }
  }
  var left: f32 = shade[0]; var right: f32 = shade[1];
  reveal*=shade[2];
  skyGap*=shade[3];
  wetCrest=select(wetCrest, wetCrest*(.29+.71*shade[4]), lit[4]);
  var hemi: f32 = .25+.45*smoothstep(-.55,.91,n.y);
  var backA: f32 = max(0.,dot(n,west))*left; var backB: f32 = max(0.,dot(n,east))*right;
  var skim: vec3f = normalize(vec3f(-.60,.59,.53));
  var front: f32 = max(0.,dot(n,skim));
  var crownShade: f32 = 1.-.91*dorsal*smoothstep(.705,.875,p.y);
  var dampShade: f32 = (1.-.39*deep)*(1.-.22*ringValley);
  var illumination: vec3f = vec3f(.86,.98,.97)*hemi*cavity*1.38
    +vec3f(1.02,1.00,.92)*(backA*.83+backB*1.17)*crownShade
    +vec3f(.87,.97,.97)*front*cavity*.66+vec3f(.89,.96,.85)*crestFill*1.62
    +vec3f(.94,.98,.96)*reveal*max(dot(n,side),0.)*mix(.70,8.5,smoothstep(.52,.696,p.y));
  // Diffuse transmission falls into shadow beneath the loaded folds.
  var backscatter: f32 = .12+.88*max(0.,dot(-g,west));
  var scattered: vec3f = vec3f(.052,.064,.061)*flesh*backscatter*(.48+.52*age)*(.28+.72*cavity);
  var leftSky: vec3f = normalize(vec3f(-.53,.83,-.17));
  // Wetness on the hood follows the rim and the two raised oblique banks.
  var crownSide: f32 = 1.-smoothstep(.09,.48,dot(g,v));
  var cape: f32 = p.y-.62*(p.x+.39)+.23*(p.z-.35)+.009*(grain.w-.5);
  var crownOffsets: vec2f = (cape-vec2f(.776+.046*(p.x+.42),.842-.086*(p.x+.36)))/vec2f(.0068,.0062);
  var crownBanks: vec2f = exp(-crownOffsets*crownOffsets);
  var coating: f32 = clamp(.72*crownSide+.69*crownBanks.x+.55*crownBanks.y,0.,1.);
  coating*=.69+.31*smoothstep(.22,.69,branch.w);
  var cranial: f32 = hood*smoothstep(-.01,.54,-g.x)*coating;
  var innerArm: f32 = arm*(.12+.88*ventral)*(1.-.89*underBrow);
  illumination+=vec3f(.95,.98,.96)*((2.1*cranial+1.50*innerArm)*max(0.,dot(n,leftSky))+
     (1.75*exposed+1.64*soaked)*max(0.,dot(n,skim))*(1.-.45*fasciaInk))*cavity;
  hide*=(1.-.25*arm*(1.-ventral))*(1.-.22*scapula*(1.-soaked));
  hide*=1.-.76*gutter;
  hide*=1.-.53*hood*(1.-coating);
  var skin: vec3f = (hide*illumination+scattered)*dampShade;
  // Broken patches of brine catch the two openings in the real cloud deck.
  // The intervening rough hide scatters light over a much wider solid angle.
  var rough: f32 = mix(.56,.36,pools)+wing*.055;
  var sheen: f32 = wetReflection(filmN,v,west,rough,.15)*left*1.62
             +wetReflection(filmN,v,east,rough,.16)*right*2.55;
  sheen*=crownShade;
  sheen+=wetReflection(filmN,v,skim,rough+.022,.225)*cavity*.61;
  sheen+=wetReflection(filmN,v,cloud,rough*.93,.133)*cloudFill*(2.9+2.65*soaked);
  var streak: f32 = wetReflection(filmN,v,side,rough,.13)*reveal*9.0;
  streak+=wetReflection(filmN,v,skim,rough,.13)*shaftLip*cavity*(1.-underBrow)*16.;
  var runoff: f32 = smoothstep(.41,.66,.57*branch.w+.25*mottling+.18*pores.w+.09*papilla.w);
  var wetCover: f32 = mix(.085,1.08,pools)*(.71+.29*pores.w)*(1.-.57*deep);
  // Thin irregular films remain in the troughs; raised pads drain water.
  wetCover*=mix(.80+.34*lip,1.23,flesh)*(.81+.19*age);
  wetCover*=.13+1.28*runoff;
  // Brine beads on loaded fold banks and the outer rims of flexing shafts.
  var foldBank: f32 = max(lip*(1.-.76*arm),shaftLip);
  var bead: f32 = smoothstep(.12,.79,foldBank+.43*(1.-dot(filmN,g))+.18*runoff);
  wetCover*=mix(1.,.39+1.65*bead+.92*shaftLip*runoff,max(flesh,reveal));
  wetCover*=(1.-.64*underBrow)*(1.-.27*arm*(1.-ventral));
  wetCover+=.39*seamLip+.19*fasciaLip;
  wetCover+=.43*arm*(.18+.82*shaftLip)*smoothstep(.48,.76,freckles);
  var rearHide: f32 = smoothstep(-.1,.13,p.x)*smoothstep(.64,.74,p.y)*
    (1.-smoothstep(.11,.22,p.z))*(1.-wing);
  wetCover*=1.-rearHide*(.85-.37*crownSide);
  wetCover*=mix(1.,.045+.74*coating+.29*seamLip,hood);
  wetCover*=1.-.67*gutter;
  var filmBreak: f32 = smoothstep(.24,.76,.69*pores.w+.22*branch.w+.19*papilla.w);
  wetCover*=.24+1.22*filmBreak;
  var nv: f32 = max(0.,dot(filmN,v));
  var fresnel: f32 = .021+.979*pow(1.-nv,5.);
  var sky: f32 = .065+.43*smoothstep(.08,.78,reflected.y);
  sheen=sheen/(1.+.76*sheen)+streak/(1.+.51*streak);
  wetCover*=1.-.53*scapula*(1.-soaked);
  skin+=vec3f(1.,.990,.965)*(sheen+.30*fresnel*sky)*wetCover*(1.-.61*socket);
  // Overcast sky scatters across the exposed membrane under the upper lid.
  var eyeSky: f32 = .38+.62*smoothstep(-.55,.52,reflect(-v,g).y);
  skin=mix(skin,vec3f(.026,.035,.032)*eyeSky,.70*socket);
  // The nasal fold reflects a strip of overcast sky above its buried corner.
  var bank: vec2f = orbit.xy-vec2f(-.032,.019);
  bank.x-=.61*bank.y+5.2*bank.y*bank.y;
  var bankWet: f32 = (1.-smoothstep(.31,1.06,length(bank/vec2f(.027,.049))))*
    smoothstep(.012,.044,orbit.z)*(1.-socket);
  var lidSky: f32 = .21+.79*max(dot(filmN,normalize(vec3f(-.73,.59,.34))),0.);
  skin+=vec3f(.17,.18,.17)*bankWet*lidSky*(.35+.65*runoff);
  // A thick upper lid continues the side of the forehead. Veiled skylight
  // reaches this swelling while the narrow opening beneath it stays in shade.
  var lidPad: vec2f = orbit.xy-vec2f(.003,.031);
  lidPad.y-=.27*lidPad.x-2.6*lidPad.x*lidPad.x;
  var lidFlesh: f32 = (1.-smoothstep(.38,1.28,length(lidPad/vec2f(.074,.033))))*
    smoothstep(.010,.035,orbit.z)*(1.-.95*socket);
  var grainDamp: f32 = .50+.50*smoothstep(.23,.77,.58*papilla.w+.42*pores.w);
  skin+=vec3f(.068,.076,.069)*lidFlesh*(.53+.47*lidSky)*grainDamp;
  // The lower membrane edge emerges for a short stretch by the temporal
  // corner. A soaked fold breaks its reflection before it reaches the nose.
  var edgeCourse: f32 = orbit.y+.034-.20*orbit.x-6.4*orbit.x*orbit.x;
  var lowerTurn: f32 = (1.-smoothstep(.002,.012,abs(edgeCourse)))*
    smoothstep(-.028,.006,orbit.x)*(1.-smoothstep(.032,.054,orbit.x))*
    smoothstep(.017,.042,orbit.z);
  skin+=vec3f(.042,.050,.046)*lowerTurn*(.12+.88*smoothstep(.35,.76,.43*pores.w+.57*branch.w))*(.38+.62*lidSky);
  var tissueDirection: vec3f = axis;
  var wristEnd: f32 = arm*smoothstep(.085,.27,arc);
  var grainLight: f32 = fibreReflection(filmN,v,leftSky,tissueDirection,mix(vec2f(.13,.28),vec2f(.185,.35),wristEnd));
  var forward: f32 = arm*(.42+.58*smoothstep(.25,.75,grain.w))*(1.-.75*underBrow);
  var flankLight: f32 = 0.;
  if(skyGap>.005){
    var grainlet: vec4f = tissueNoise(samplePos,axis,356.,244.);
    var micro: vec3f = grainlet.xyz-filmN*dot(filmN,grainlet.xyz);
    var wetNormal: vec3f = normalize(filmN-.0011*micro);
    var drops: f32 = smoothstep(.48,.78,.52*grainlet.w+.26*pores.w+.22*branch.w+.15*fasciaLip);
    flankLight=fibreReflection(wetNormal,v,shoulderSky,axis,vec2f(.115,.225))*drops;
  }
  var line: f32 = grainLight*(forward*(.30+.70*ventral)*(.36+.82*shaftLip)+cranial*(.34+.85*seamLip))*11.5;
  line+=flankLight*skyGap*(.08+1.95*fasciaLip)*29.;
  var droplets: f32 = .34+.91*smoothstep(.24,.76,.51*pores.w+.30*papilla.w+.30*branch.w);
  droplets*=mix(1.,.66+.74*smoothstep(.28,.75,freckles),arm);
  skin+=vec3f(.97,.99,.98)*(line/(1.+.46*line))*droplets*cavity;
  var saltBreak: f32 = .22+.78*smoothstep(.25,.78,.56*branch.w+.26*pores.w+.18*mottling);
  var muscleLight: f32 = .22+.78*max(dot(n,skim),0.);
  var beadBreak: f32 = smoothstep(.37,.70,.30*grain.w+.31*branch.w+.39*pores.w);
  var skyMirror: f32 = smoothstep(-.05,.82,dot(reflected,normalize(vec3f(-.21,.84,-.38))));
  var sideMirror: f32 = smoothstep(.16,.86,dot(reflected,shoulderSky));
  skin+=vec3f(.92,.98,.97)*cavity*(6.8*wetCrest*(.09+.91*beadBreak)*(.20+.80*skyMirror)+
    2.5*muscleEdge*muscleLight*(.04+.96*beadBreak)*(.08+.92*sideMirror));
  var shelter: f32 = cavity*(1.-.81*underBrow);
  // The leeward walls receive weak reflected sky. Their bevels remain
  // distinguishable in the shadow of the crown and buccal folds.
  var facing: f32 = max(0.,dot(n,normalize(vec3f(-.58,.69,.44))));
  var facet: f32 = clamp(.4+.64*dot(n,normalize(vec3f(-.45,.62,.64))),0.,1.);
  skin*=1.-.36*crossCut;
  var cheekRoll: f32 = (1.-smoothstep(-.31,-.16,p.x))*(1.-smoothstep(.73,.83,p.y));
  skin+=vec3f(.86,.96,.92)*folded*cavity*((.009+(.060+.035*smoothstep(.685,.729,p.y))*cheekRoll)*facet*(1.-.56*crossCut)+
    .088*crossBank*(.23+.77*facing));
  var acrossPad: vec3f = normalize(mix(filmN,g,.76));
  var satin: f32 = fibreReflection(acrossPad,v,skim,axis,vec2f(.21,.31))*24.;
  skin+=vec3f(.91,.98,.95)*wristPad*shelter*
    (.070*(.29+.71*max(dot(n,skim),0.))+satin/(1.+.88*satin));
  skin*=1.-.30*arm*(.26+.74*smoothstep(.06,.21,arc))*(1.-.68*wristPad);
  var velvet: f32 = arm*shelter*(.41+.59*max(dot(n,skim),0.))*(1.-.56*shaftInk);
  skin+=vec3f(.045,.055,.052)*velvet;
  skin+=vec3f(.034,.043,.039)*hood*(1.-.67*crownInk)*max(.14,dot(n,leftSky));
  var wrap: f32 = clamp(.27+.73*dot(macroNormal,normalize(vec3f(-.28,.64,.72))),0.,1.);
  skin+=vec3f(.89,1.,.95)*.215*scapula*cavity*wrap*(.18+.82*muscle)*(1.-.44*fasciaInk);
  skin*=1.-.58*gutter;
  // Parallel slips leave the curved anterior section and stretch down the
  // humerus. Their recessed side darkens while the exposed side holds brine.
  var descent: f32 = .73-p.y; var course: f32 = p.x+.19*descent+.47*descent*descent;
  var traction: f32 = scapula*smoothstep(.25,.334,p.z)*smoothstep(.26,.44,p.y)*
    (1.-smoothstep(.619,.695,p.y))*(1.-smoothstep(.073,.126,abs(course-.084)));
  if(traction>.002){
    var row: f32 = floor(course/.022);
    var fold: f32 = 0.; var wet: f32 = 0.; var slope: f32 = 0.;
    for (var i: i32 = -1;i<=1;i++){
      var lane: f32 = row+f32(i); var seed: f32 = slHash(vec3f(lane,2.17,-.89)); var phi: f32 = 6.283185*seed;
      var bend: f32 = .0051*sin(17.*descent+phi)+.0018*sin(39.*descent+2.63*phi);
      var across: f32 = (course-(lane+.21+.58*seed)*.022-bend)/(.0028*(.77+.53*seed));
      var tip: f32 = smoothstep(.04,.59,.34+.32*sin(36.*descent+1.83*phi)+.42*branch.w);
      var hollow: f32 = exp(-across*across); var rim: f32 = across-1.55;
      var bead: f32 = exp(-.78*rim*rim);
      fold=max(fold,hollow*tip);
      wet=max(wet,bead*tip*(.42+.58*seed));
      slope+=tip*(1.10*across*hollow-.48*rim*bead);
    }
    var torn: f32 = slGrain(vec3f(86.*course-27.*descent,133.*descent+48.*course,15.*p.z));
    var pieces: f32 = smoothstep(.30,.75,.42*torn+.26*branch.w+.32*pores.w);
    var anterior: f32 = (course-.066-.055*descent)/.043;
    var middle: f32 = (course-.135-.11*descent)/.032;
    var mass: f32 = exp(-anterior*anterior); var secondary: f32 = exp(-middle*middle);
    var peak: f32 = (descent-.106)/.048;
    var loading: f32 = .18+.76*mass+.22*secondary+2.04*mass*exp(-peak*peak);
    var across: vec3f = vec3f(1.,-.19-.94*descent,0.);
    var dampNormal: vec3f = normalize(filmN-.52*slope*(across-filmN*dot(across,filmN)));
    var outer: f32 = max(dot(dampNormal,skim),0.);
    var mirror: f32 = smoothstep(-.16,.72,dot(reflect(-v,dampNormal),shoulderSky));
    var spray: f32 = smoothstep(.33,.73,.48*pores.w+.22*papilla.w+.28*torn+.17*branch.w);
    skin*=1.-traction*(.26+.49*fold);
    skin+=vec3f(.88,.95,.92)*traction*sqrt(cavity)*loading*wet*
       (.37*(.15+.85*outer)+1.36*mirror*(.09+.91*pieces)*(.21+1.42*spray))*(.19+.81*pieces);
  }
  skin*=1.-.40*scapula*smoothstep(.606,.678,p.y)*smoothstep(.25,.334,p.z);
  // The moist cheek rolls inward under the orbit. Its two narrow rims cut
  // the recessed wall, leaving the eyelids and the depths in shadow.
  var buccal: f32 = smoothstep(-.53,-.43,p.x)*(1.-smoothstep(-.24,-.13,p.x))
    *smoothstep(.24,.36,p.z)*(.30+.70*smoothstep(.53,.65,p.y))*(1.-socket);
  var oblique: f32 = p.y+.30*(p.x+.37)-1.22*(p.x+.36)*(p.x+.36)+.12*(p.z-.36);
  var cheekOff: vec2f = (oblique-vec2f(.596,.642+.14*(p.x+.38)))/vec2f(.006,.008);
  var cheekRims: vec2f = exp(-cheekOff*cheekOff);
  var cheekWet: f32 = buccal*dot(cheekRims,vec2f(.59,.41))*(.24+.76*max(dot(n,skim),0.));
  skin+=vec3f(.31,.36,.34)*1.45*cheekWet*saltBreak*cavity;
  var cheekShelf: f32 = buccal*smoothstep(.48,.58,p.y)*(1.-smoothstep(.65,.71,p.y));
  var bounce: f32 = fibreReflection(filmN,v,skim,axis,vec2f(.24,.37));
  skin+=vec3f(.79,.86,.83)*cheekShelf*(.22+.58*lip)*saltBreak*cavity*
        min(.30,3.0*bounce);
  if(wing>.001){
    var sheet: vec2f = slPinionSheet(p.xy); var span: vec2f = sheet-vec2f(.457,1.001);
    var drop: f32 = -span.y; var spread: f32 = span.x; var radial: f32 = length(span);
    var ribs: f32 = min(abs(spread-.41*drop),min(abs(spread-.98*drop)*.80,abs(spread-1.83*drop)*.62));
    var angle: f32 = atan2(span.y, span.x);
    var frond: f32 = angle*(26.+9.*radial)+.59*sin(13.*angle+radial*20.)+3.1*branch.w;
    var vein: f32 = 1.-smoothstep(.018,.14,abs(sin(frond)));
    var web: f32 = smoothstep(.007,.030,ribs)*smoothstep(.018,.085,radial);
    var transmitted: f32 = exp(-1.8*(.52+.72*vein+.65*(1.-web)+.55*(mottling-.34)));
    var incidence: f32 = abs(dot(g,east));
    var membrane: vec3f = wing*web*transmitted*(.20+1.05*incidence)*vec3f(.238,.270,.245);
    // The web thins between the actual fingers; the bones block the sky.
    // Its finer creases branch from the bone and run out through the rents.
    var fall: f32 = 1.103-p.y;
    var distal: f32 = smoothstep(.080,.20,fall)*(1.-smoothstep(.39,.47,fall))
                 *smoothstep(.385,.425,p.x);
    var gap: f32 = slFingerGap(p.xy); var fingerWidth: f32 = .013-.006*smoothstep(.12,.36,fall);
    var bone: f32 = 1.-smoothstep(.002,fingerWidth,gap);
    var radialAngle: f32 = atan2(p.x-.391, max(.003,fall));
    var fibre: f32 = sin(radialAngle*(78.+19.*fall)+17.*fall+2.4*branch.w);
    var weft: f32 = smoothstep(.80,.995,abs(fibre))*(.43+.57*pores.w);
    skin*=1.-distal*(.59*bone+.22*weft);
    membrane*=mix(1.,(.75+.28*branch.w)*(1.-.91*bone)*(1.-.54*weft),distal);
    // Moist stretched hide still picks up the backlight between opaque
    // fingers. Only the facets that actually turn across an open tear glint.
    var webNormal: vec3f = normalize(vec3f(.15,.11,1.));
    var cutSide: f32 = smoothstep(.30,.80,1.-abs(dot(g,webNormal)));
    var cloudy: f32 = smoothstep(.32,.69,.47*grain.w+.32*branch.w+.21*pores.w);
    var streaked: f32 = distal*(1.-bone)*(.35+.65*cloudy)*(.62+.38*abs(fibre));
    var through: vec3f = vec3f(.084,.099,.092)*streaked*(.30+.70*incidence);
    var edgeWet: vec3f = vec3f(.18,.21,.20)*distal*cutSide*(.16+.84*max(dot(g,west),0.))*(.36+.64*cloudy);
    skin+=membrane+through+edgeWet;
    if(p.y>1.080 && p.x<.464){
      // The cloud opening catches only the exposed curve of the horn and the
      // upper facet of its first joint as the viewing angle changes.
      var horn: f32 = (1.-smoothstep(.391,.414,p.x))*smoothstep(1.084,1.103,p.y);
      var plateN: vec3f = normalize(mix(g,n,.16));
      var glance: f32 = max(0.,dot(plateN,normalize(vec3f(-.76,.54,.32))));
      var wet: f32 = pow(glance,5.)*(.71+.29*saltBreak);
      var rim: f32 = 1.-smoothstep(.32,.91,max(0.,dot(plateN,v)));
      skin+=vec3f(.53,.60,.58)*wet*rim*(.10+.90*horn);
    }
  }
  return skin*(1.+.22*flash)+vec3f(.036,.044,.045)*flash*(.23+.77*backB);
}

// Predict the first plate on the tangent patch. A second exact material height
// is needed only when the ray runs along a bank which can hide the next fold.
fn firstMantleFold(base: vec3f, ray: vec3f, normal: vec3f, time: f32, invGradient: f32, incidence: f32) -> f32 {

  var anchor: vec3f = sleeperPose(base);
  var plate: vec4f = mantleSculpt(anchor,normal);
  var guess: f32 = clamp(-plate.w/incidence,-.078,.058);
  if(incidence>.64) { return guess; }
  var slope: f32 = dot(plate.xyz,ray);
  if(incidence>.38 && abs(plate.w)<.007 && abs(slope)<.5*incidence){ return guess; }

  // Only the part of a view ray tangent to the mantle crosses adjoining plates.
  // Walk from the eye inward through the raised side of the relief envelope.
  var slide: vec3f = ray+normal*dot(normal,-ray);
  var start: f32 = -min(.080,.031/incidence); var last: f32 = start; var prev: f32 = .031;
  var end: f32 = max(.002,guess+.004/incidence); var hit: f32 = guess;
  for (var i: i32 = 1;i<=3;i++){
    var at: f32 = mix(start,end,f32(i)/3.);
    var h: f32 = mantleSculpt(sleeperPose(base+slide*at),normal).w;
    var gap: f32 = -at*incidence-h;
    if(gap<=0.){
      hit=mix(last,at,prev/max(.000001,prev-gap));
      break;
    }
    last=at;prev=gap;
  }
  // Check the predicted lip against the actual curved body and its complete
  // skin (rings and pores included) before evaluating outgoing radiance.
  var point: vec3f = base+ray*hit;
  var separation: f32 = contactDistance(point,time)*invGradient; var height: f32;
  sleeperSurface(point-normal*separation, normal, -ray, time, 0., &height);
  return hit+clamp((separation-height)/max(.24,incidence+slope),-.015,.015);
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
fn curtain(p: vec3f) -> f32 {

  // Veils move across the anatomy in metres, including through the negative
  // spaces between the spars and tendrils. Rain shears the banks nearly vertical.
  var q: vec3f = p*mix(vec3f(1.8,4.7,1.7),vec3f(3.8,1.6,2.8),unnamed.uRain);
  let wind = unnamed.uDrift*unnamed.uT*.047;
  q.x -= wind.x; q.z -= wind.y;
  q.x+=p.y*unnamed.uRain*.87;
  return .70*veilNoise(q)+.30*veilNoise(2.19*q+vec3f(5.,unnamed.uT*.019,1.));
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

fn sleeper(vBound: vec3f) -> FragmentOutput {
  var o: vec4f;

  var ro: vec3f = unnamed.uLocalEye; var dir: vec3f = normalize(vBound-ro);
  var air: vec2f = veilInterval(ro,dir,veilMin,veilMax);
  if(air.y<=air.x) { discard; }
  // The raised wrist extends above the skull when the pinion straightens.
  var core: vec2f = veilInterval(ro,dir,vec3f(-1.49,-.075,-.80),vec3f(1.54,1.30,.88));
  var t: f32 = core.x;
  var footprint: f32 = clamp(t*.00039,.00083,.0025);
  var hit: bool = false;
  for (var i: i32 = 0;i<69;i++){
    if(t>=core.y) { break; }
    var sd: f32 = contactDistance(ro+t*dir,unnamed.uT);
    if(sd<footprint){hit=true;break;}
    t+=clamp(sd*.84,.002,.36);
  }
  // Integrate only the mist between the viewer and the first solid surface.
  var end: f32 = select(air.y, t, hit); var stride: f32 = (end-air.x)/12.;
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
    // Within the reef, a hit closes the ray. Extinction belongs to the air in
    // front of it; an unlit facet still occludes the sky behind the animal.
    var coverage: f32 = mix(strength*smoothstep(-.055,.21,band)*smoothstep(.025,.25,transmission),
                       unnamed.uWeather*unnamed.uPassFade,localBody);
    if(coverage>.002){
      // Estimate the signed-distance gradient only at the visible interface.
      // The four gradient taps and the hit itself share one call site.
      var h: vec2f = vec2f(.0024,-.0024);
      var taps = array<vec3f, 5>(h.xyy,h.yyx,h.yxy,h.xxx,vec3f(0.));
      var n: vec3f = vec3f(0.); var here: f32 = 0.;
      for (var i: i32 = 0;i<5;i++){
        var d: f32 = contactDistance(p+taps[i],unnamed.uT);
        if(i<4) { n+=taps[i]*d; } else { here=d; }
      }
      var invGradient: f32 = clamp((4.*h.x*h.x)/max(length(n),.000001),.55,3.0);
      n=normalize(n+vec3f(.000001));
      // Correct the interface before resolving relief. Changing the viewpoint
      // exposes the ridges at a different depth and under a different light.
      var incidence: f32 = max(.17,dot(n,-dir));
      coverage*=1.-unnamed.uFogReach*(.10+.48*smoothstep(.32,1.12,p.x)+.18*(1.-smoothstep(.05,.65,incidence)));
      t+=clamp(here*invGradient/incidence,-.012,.028);
      var base: vec3f = ro+dir*t;
      var offset: f32 = firstMantleFold(base,dir,n,unnamed.uT,invGradient,incidence);
      t+=offset;
      var surface: vec3f = ro+dir*t;
      var separation: f32 = contactDistance(surface,unnamed.uT)*invGradient;
      p=surface-n*separation;
      var displacement: f32;
      var skin: vec3f = sleeperSurface(p, n, -dir, unnamed.uT, unnamed.uFlash, &displacement);
      // Correct the remaining subpixel residual inside this fold.
      var correction: f32 = mix(.0025,.012,smoothstep(.36,.62,incidence));
      t+=clamp((separation-displacement)/incidence,-correction,correction);
      var ambient: f32 = dot(unnamed.uMist,vec3f(.2126,.7152,.0722));
      skin*=clamp(ambient*2.65,.012,.74)+.77*unnamed.uFlash;
      // The traced mist already ends at the skin. Composite its in-scattering
      // in front of the filled silhouette, including when the body is in shade.
      var lit: vec3f = mix(vapour*(.67+.18*field),skin,smoothstep(.035,.73,transmission));
      lit=mix(lit,unnamed.uMist*vec3f(.22,.24,.23)*(.89+.20*field),.66*unnamed.uFogReach);
      if(localBody>.001){
        // The broad spray has already been integrated down to the first hit.
        // Probe the backlight from its optical centre; spray in the lee of the
        // brow, chest and arms receives less sky than a tongue blowing clear.
        if(optical>.012){
          var fogPoint: vec3f = ro+dir*(moment/optical);
          var backlight: vec3f = vec3f(-.55,.64,-.54);
          var gap: f32 = 1e9;
          for (var i: i32 = 0;i<2;i++) { gap=min(gap,contactDistance(fogPoint+select(.36, .13, i==0)*backlight,unnamed.uT)); }
          var exposure: f32 = smoothstep(-.055,.12,gap);
          rgb*=mix(1.,.42+.58*exposure,localBody);
        }
        lit=mix(lit,skin,localBody);
      }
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
  if(alpha<.002 || depth<=0.) { discard; }
  o=vec4f(rgb,alpha);
  var clip: vec4f = unnamed.uVP*vec4f(veilWorld(ro+depth*dir),1.);
  return FragmentOutput(o, clamp(.5+.5*clip.z/clip.w,0.,1.));
}


@fragment
fn main(@location(0) vBound: vec3f) -> FragmentOutput {
  return sleeper(vBound);
}
