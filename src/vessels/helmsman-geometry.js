import { TAU, add3, dot3, lerp, mix3, norm3, scale3, smooth } from '../core/math.js';
import { vesselMaterial } from './materials.js';
import { agedCord } from './parts/aged-timber.js';
import { padCuts } from './parts/to-mesh.js';
import { boot, clotheLimb, coatSkirt, cuff, dressTorso } from './parts/sailor-clothes.js';
import { carving, cast, stamp } from './parts/casts.js';
import { closeHand, handFrame, restHand } from './parts/sailor-hands.js';
import { carveHead, eyeLevel, knitCap } from './parts/sailor-head.js';
import { bone, mottle, strut } from './parts/sculpt.js';

// The skipper is about sixty, once captain of a lost fleet: a captain's dark wool coat gone pale with salt at the
// seams, a cape of old sailcloth, a knitted cap and a grey beard. The boatmen he meets wear old brown oilskins.
const looks={
  skipper:{coat:[.054,.054,.056],cape:[.225,.198,.155],trousers:[.058,.051,.044],faded:[.135,.128,.118],edging:[.030,.027,.024],thread:[.21,.19,.155],
    wool:[.026,.041,.052],rub:[.135,.128,.118],skin:[.42,.225,.135],beard:[.225,.198,.162],grey:[.47,.425,.355],stubble:[.30,.262,.212],
    hair:[.165,.145,.120],iris:[.085,.115,.115],lined:1,growth:1,age:true,near:true,cap:[.125,.092,.066],capWear:[.235,.190,.145]},
  boatman:{coat:[.185,.122,.056],cape:[.150,.098,.045],trousers:[.050,.062,.090],faded:[.125,.142,.172],edging:[.075,.045,.022],thread:[.27,.20,.11],
    wool:[.030,.040,.066],rub:[.27,.195,.110],skin:[.508,.269,.153],beard:[.052,.032,.023],grey:[.075,.052,.040],stubble:[.115,.068,.044],
    hair:[.052,.032,.023],iris:[.085,.052,.028],lined:.45,growth:0,age:false,near:false}
};
// The same man overboard: the wool black with water, the salt gone from it, beard and hair flat against him.
const wet=(tone,left)=>tone.map(v=>v*left);
{
  const dry=looks.skipper;
  looks.swimmer={...dry,soaked:true,growth:.62,coat:wet(dry.coat,.42),rub:wet(dry.rub,.34),cape:wet(dry.cape,.13),edging:wet(dry.edging,.5),thread:wet(dry.thread,.5),wool:wet(dry.wool,.5),
    beard:wet(dry.beard,.42),grey:wet(dry.grey,.46),stubble:wet(dry.stubble,.42),hair:wet(dry.hair,.40),cap:wet(dry.cap,.34),capWear:wet(dry.capWear,.28),skin:wet(dry.skin,.86)};
}
const leather=[.062,.041,.027], brass=[.515,.337,.104];
const upper=.337, lower=.310;

/** The elbow of a bent arm, on the side the pole points to. */
function elbowOf(shoulder,wrist,pole) {
  const reach=add3(wrist,scale3(shoulder,-1)), far=Math.min(upper+lower-.002,Math.hypot(...reach)), axis=norm3(reach);
  const out=norm3(add3(pole,scale3(axis,-dot3(pole,axis)))), along=(far*far+upper*upper-lower*lower)/(2*far);
  return add3(shoulder,add3(scale3(axis,along),scale3(out,Math.sqrt(Math.max(0,upper*upper-along*along)))));
}

// Wool and skin are finer than sailcloth: their weave and pores read these metres, not the vessel's.
function weave(mesh,first) {
  padCuts(mesh);
  for(let i=first;i<mesh.count;i++){
    const cloth=mesh.m[i]===vesselMaterial.oilskin, fine=cloth?1.45:2.4, x=mesh.p[3*i], y=mesh.p[3*i+1], z=mesh.p[3*i+2];
    if(!cloth && mesh.m[i]!==vesselMaterial.skin)continue;
    mesh.cut[2*i]=fine*(.87*x+.52*z); mesh.cut[2*i+1]=fine*(y+.38*z)+20;
  }
}

// His head turns a little towards the helm, and bows with it.
const towardsHelm=(x,y,z)=>{
  const twist=.61*smooth(.635,.84,y), c=Math.cos(twist), s=Math.sin(twist), q=z-.055+.11*(y-.66);
  return [.016+(x-.016)*c+q*s,y-.077*q,.055-(x-.016)*s+q*c];
};
/** What every pose has in common: coat, cape, neck cloth, head and cap. at and turned place the coat and the head. Returns the first vertex of what turns with the head. */
function* carveFigure(B,look,at=(...p)=>p,turned=towardsHelm) {
  const headStart=yield* dressTorso(B,at,{...look,button:brass});
  const head=([x,y,z])=>turned(.014+x,.740+y,.055+z);
  // The cords of an old neck, and the slack skin between them.
  const throat=[[.630,.080,.076,.064],[.675,.074,.071,.066],[.700,.072,.070,.067],[.715,.071,.070,.068],[.730,.070,.068,.067],[.745,.070,.067,.066],[.760,.070,.066,.065],[.780,.068,.062,.064],[.800,.065,.058,.062]];
  const cord=(a,y)=>look.lined*(.0055*Math.exp(-(((Math.abs(((a+Math.PI)%TAU)-Math.PI)-1.15+4*(y-.72))/.17)**2))-.0022*Math.exp(-(((mottle(3*Math.cos(a),3*Math.sin(a),y*46)-.5)/.08)**2)));
  const columns=Array.from({length:41},(_,i)=>throat.map(([y,rx,rz,dz])=>{ const a=TAU*(i%40)/40, out=cord(a,y); return turned((rx+out)*Math.sin(a)+.010,y,dz+(rz+out)*Math.cos(a)); }));
  B.grid(columns,columns.map((c,i)=>c.map((_,j)=>scale3(look.skin,.60+28*cord(TAU*(i%40)/40,throat[j][0])+.16*mottle(i*.4,j*.8)))),vesselMaterial.skin);
  yield* carveHead(B,head,look);
  if(look.cap)yield* knitCap(B,head,look.cap,look.capWear); else souWester(B,turned,look);
  weave(B,0);
  return headStart;
}
const neck=[.016,.655,.055], eye=towardsHelm(.014+eyeLevel[0],.740+eyeLevel[1],.055+eyeLevel[2]);
const figureOf=who=>['figure '+who,mesh=>carveFigure(mesh,looks[who])];
/** Stamps his figure into a mesh. Returns the span of what turns with the head. */
function addFigure(B,[x,y,z],who) {
  const start=B.count, figure=cast(...figureOf(who));
  stamp(B,figure,[x,y,z]);
  return [start+figure.mark,B.count];
}
function* carveFist(mesh,who,radius,wrist) { yield* closeHand(mesh,{radius,wrist,look:looks[who]}); weave(mesh,0); }
const fist=(who,radius,wrist)=>[['fist',who,radius,...wrist].join(' '),mesh=>carveFist(mesh,who,radius,wrist)];
const tillerHeel=[-.022,.051,-.090], tillerFist=who=>fist(who,.0325,tillerHeel);

// Sou'wester. The short peak leaves a clear sightline ahead while the wider back drains over the collar.
function souWester(B,at,{coat,cape,wool,edging,thread}) {
  const hat=([y,w,d,lip],a)=>{
    const back=(1-Math.cos(a))*.5, tilt=.017*Math.sin(a)-.065*back*back, fold=.004*Math.sin(a*5+.12)+.003*Math.cos(3*a-.7);
    return at(.014+(w+fold)*Math.sin(a),y+tilt*lip,.054+(d+fold+.043*back*lip)*Math.cos(a));
  };
  const brim=[[.921,.095,.112,.12],[.909,.156,.17,.97],[.912,.171,.187,1],[.922,.171,.187,1],[.927,.154,.17,.87],[.944,.11,.124,.16],
    [.95,.111,.126,.14],[.973,.106,.119,.12],[.983,.108,.12,.1],[1.021,.093,.1,.11],[1.047,.068,.076,.12],[1.052,.006,.006,0]];
  const paint=[wool,edging,wool,wool,thread,coat,edging,edging,thread,cape,coat,coat], P=[],C=[];
  for(let i=0;i<=36;i++){
    const a=TAU*(i%36)/36;
    P.push(brim.map(row=>hat(row,a))); C.push(paint.map(tone=>scale3(tone,.94+.07*Math.cos(8*a))));
  }
  B.grid(P,C,vesselMaterial.oilskin);
  for(let i=0;i<6;i++){
    const rows=brim.slice(8).map(row=>hat(row,(i+.5)*TAU/6));
    for(let j=1;j<rows.length;j++)B.cyl(rows[j-1],rows[j],.0022,.0022,5,edging,vesselMaterial.oilskin);
  }
}

// His seat on a thwart: hip, thigh, knee and shin on each side. The knees are separated and the outside foot is braced a little further forward.
const seatedLeg=side=>{
  const hip=side*.106, knee=side*.154, instep=side*.175, reach=side<0?.035:0;
  return [[hip,.056,-.045,.076],[hip,.085,.023,.106],[side*.132,.092,.17+reach*.5,.100],[knee,.086,.290+reach,.093],
    [knee,.058,.350+reach,.088],[side*.160,-.010,.362+reach,.084],[instep,-.090,.340+reach,.074],[instep,-.165,.312+reach,.070]];
};
const lap=seatedLeg(-1).slice(1,6), thigh=lap.slice(1).map((p,i)=>strut(lap[i],p,lap[i][3],p[3]));
function* carveKneeHand(mesh,who) {
  yield* restHand(mesh,{wrist:[-.186,.222,.276],knuckle:[-.176,.205,.372],ground:(x,y,z)=>Math.min(...thigh.map(b=>bone(x,y,z,b))),look:looks[who]});
  weave(mesh,0);
}
const kneeHand=who=>['knee hand '+who,mesh=>carveKneeHand(mesh,who)];

/** Seated on a thwart: one hand on his knee, the other on the tiller, whose hand and sleeve turn with it. */
export function addSeatedHelmsman(B, x, seatY, z, tiller, grip, tip, who='skipper') {
  const look=looks[who], start=B.count, at=(dx,dy,dz)=>[x+dx,seatY+dy,z+dz];
  for(const side of [-1,1]){
    const instep=side*.175, reach=side<0?.035:0;
    clotheLimb(B,at,seatedLeg(side),{colour:look.trousers,rub:look.faded,worn:[[.42,.085,norm3([0,.6,.8])],[.24,.10,[0,1,0]]],seed:2+side,loose:.9,rings:look.near?52:30,sides:look.near?24:18});
    boot(B,at,{top:[instep,-.106,.316+reach],ankle:[instep,-.290,.305+reach],heel:[instep,-.337,.262+reach],toe:[instep+side*.022,-.337,.512+reach],leather});
  }
  clotheLimb(B,at,[[-.150,.570,.050,.082],[-.206,.535,.056,.096],[-.236,.445,.055,.086],[-.247,.352,.066,.076],[-.240,.300,.110,.071],[-.215,.254,.185,.060],[-.194,.228,.252,.050]],
    {colour:look.coat,rub:look.rub,worn:[[.29,.055,norm3([-.3,-.5,-.8])]],hem:.475,seed:5,sides:look.near?22:18,rings:look.near?44:28});
  cuff(B,at,[-.197,.231,.243],[-.184,.219,.290],look.wool);
  weave(B,start);
  stamp(B,cast(...kneeHand(who)),at(0,0,0));
  const headSpan=addFigure(B,at(0,0,0),who);
  // The other hand is bound to the timber itself. The tiller can sweep across his lap in either
  // direction without doubling the palm back into the sleeve.
  const hold=handFrame(grip,[0,1,2].map(i=>tip[i]-grip[i]),[0,1,0]);
  padCuts(tiller);
  stamp(tiller,cast(...tillerFist(who)),hold.centre,hold.axes);
  return {headSpan,neck:at(...neck),eye:at(...eye),sleeve:{shoulder:at(.217,.545,.054),wrist:hold.frame(tillerHeel),oilskin:look.coat,rub:look.rub,wool:look.wool,upper,lower}};
}

/** Cross-legged on a deck, the right hand on a sweep and the left on the sheet. sheet and sweep: {at, along, radius}; the sweep's hand goes into its own mesh, in the frame of its pivot. */
export function addCrossLeggedHelmsman(B,{sitting,sheet,sweep,hand}) {
  const look=looks.skipper, start=B.count, at=(x,y,z)=>[sitting[0]+x,sitting[1]+y,sitting[2]+z], from=p=>p.map((v,i)=>v-sitting[i]);
  const wear={colour:look.trousers,rub:look.faded,loose:1,rings:54,sides:24};
  // The left foot is tucked under the right shin.
  clotheLimb(B,at,[[.095,.100,-.040,.090],[.150,.118,.030,.108],[.245,.120,.130,.102],[.322,.108,.215,.090],[.340,.096,.275,.084],[.290,.084,.312,.078],[.205,.076,.322,.071],[.130,.070,.322,.066]],
    {...wear,seed:3,worn:[[.40,.08,norm3([.5,.8,.3])]]});
  boot(B,at,{top:[.175,.073,.322],ankle:[-.035,.058,.318],heel:[-.070,.052,.292],toe:[-.215,.044,.415],sole:norm3([-.75,-.55,-.35]),leather});
  clotheLimb(B,at,[[-.095,.100,-.040,.090],[-.150,.118,.035,.108],[-.240,.122,.140,.102],[-.318,.110,.240,.090],[-.340,.100,.310,.084],[-.292,.094,.360,.078],[-.205,.088,.384,.071],[-.130,.082,.392,.066]],
    {...wear,seed:6,worn:[[.42,.08,norm3([-.5,.8,.3])]]});
  boot(B,at,{top:[-.175,.086,.388],ankle:[.030,.066,.412],heel:[.066,.056,.392],toe:[.200,.046,.535],sole:norm3([.75,-.55,-.35]),leather});
  // His left fist closes on the sheet; what is left of the rope hangs to the deck beside his boot.
  const shoulder=[.217,.545,.054], held=handFrame(from(sheet.at),sheet.along,[.62,.78,0]), heel=[-.030,.050,-.082], wrist=held.frame(heel);
  const elbow=elbowOf(shoulder,wrist,[.5,-.85,-.15]), arm=[[.150,.570,.050,.082],[.206,.535,.058,.096],[...mix3(shoulder,elbow,.45),.088],[...mix3(shoulder,elbow,.84),.077],[...mix3(elbow,wrist,.14),.072],[...mix3(elbow,wrist,.50),.060],[...mix3(elbow,wrist,.84),.050]];
  clotheLimb(B,at,arm,{colour:look.coat,rub:look.rub,worn:[[.31,.055,norm3([.3,-.7,-.6])]],hem:.55,seed:9,sides:22,rings:44});
  cuff(B,at,mix3(elbow,wrist,.80),mix3(elbow,wrist,.99),look.wool);
  const tail=held.frame([0,0,-.02]), foot=.012;
  agedCord(B,{points:[tail,held.frame([.004,-.010,-.065]),[tail[0]+.01,.24,tail[2]-.07],[tail[0]+.055,.08,tail[2]-.06],[tail[0]+.10,foot,tail[2]],[tail[0]+.03,foot,tail[2]+.07],[tail[0]-.06,foot,tail[2]+.03]].map(p=>at(...p)),
    radius:sheet.radius*.85,segments:26,sides:6,tint:[.24,.17,.102]});
  weave(B,start);
  stamp(B,cast(...fist('skipper',sheet.radius,heel)),at(...held.centre),held.axes);
  const headSpan=addFigure(B,at(0,0,0),'skipper');
  const grip=handFrame([0,0,0],sweep.along,[-.92,.10,-.10],true), root=[-.060,.040,-.046];
  padCuts(hand);
  stamp(hand,cast(...fist('skipper',sweep.radius,root)),grip.centre,grip.axes);
  return {headSpan,crewSpan:[start,B.count],sleeve:{shoulder:at(-.217,.545,.054),wrist:grip.frame(root),pole:[-.55,-.80,-.35],oilskin:look.coat,rub:look.rub,wool:look.wool,upper,lower}};
}

// He swims low, his coat trailing under him and his chin just clear. Metres from the water over his neck, z the way he goes.
const afloat=(lean,[x,y,z])=>{
  const c=Math.cos(lean), s=Math.sin(lean), up=y-neck[1], out=z-neck[2];
  return [x-.02,.002+up*c-out*s,up*s+out*c];
};
const prone=(...p)=>afloat(.42,p), chinUp=(x,y,z)=>afloat(lerp(.42,.02,smooth(.635,.755,y)),[x,y,z]);
const palmHeel=[0,.030,0];
function* carvePaddle(mesh) {
  // The hand presses on the water, a little cupped.
  yield* restHand(mesh,{wrist:palmHeel,knuckle:[0,.016,.096],ground:(x,y,z)=>y+1.6*(z-.10)**2-.6*x*x-.004,look:looks.swimmer});
  weave(mesh,0);
}

/** The skipper overboard, in short steps. arms are his left and his right: each hand in its own mesh. Returns the sleeves that join them to the shoulders. */
export function* addSwimmer(body,arms) {
  const {coat:oilskin,rub,wool}=looks.swimmer;
  const figure=yield* carving('figure swimmer',mesh=>carveFigure(mesh,looks.swimmer,prone,chinUp)), paddle=yield* carving('paddling hand',carvePaddle);
  padCuts(body);
  stamp(body,figure,[0,0,0]);
  return arms.map((mesh,i)=>{
    const side=i ? -1 : 1;
    padCuts(mesh);
    stamp(mesh,paddle,[0,0,0],[[-side,0,0],[0,1,0],[0,0,1]]);
    return {shoulder:prone(side*.185+.02,.555,.060),wrist:palmHeel,pole:[side*.9,-.55,-.30],oilskin,rub,wool,soaked:true,upper,lower};
  });
}

/** Carves in short steps what addSeatedHelmsman keeps of a man. */
export function* carveSeated(who) {
  for(const piece of [figureOf(who),kneeHand(who),tillerFist(who)])yield* carving(...piece);
}

// Standing, his soles are the ground of his own space. feet: [across, ahead, how far the toe turns out], left then right. hip is where
// his weight has moved from upright, lean how far he leans back from the waist, nod how far he bows his head to look level again.
const stature=.83;
const stances={
  wheel:{feet:[[.190,.045,.045],[-.180,-.055,.050]],hip:[0,0,0],lean:-.05,turn:-.52,nod:-.02},
  tiller:{feet:[[.245,.105,.055],[-.245,-.020,.055]],hip:[0,-.03,.03],lean:.20,turn:-.40,nod:.16}
};
/** From the space his figure is carved in to where he stands: the seat of the coat drawn in under its skirts, the head turned, the back bent. Returns a place and its two angles. */
function standing({hip,lean,turn,nod}) {
  return (x,y,z,inHead)=>{
    const narrow=lerp(.80,1,smooth(.02,.135,y));
    x*=narrow; z*=narrow;
    let yaw=0, bow=0;
    if(inHead){
      yaw=turn*smooth(.635,.80,y); bow=nod*smooth(.655,.76,y);
      const c=Math.cos(yaw), k=Math.sin(yaw), u=x-neck[0], q=z-neck[2], h=u*c+q*k, f=q*c-u*k, v=y-neck[1], cb=Math.cos(bow), sb=Math.sin(bow);
      x=neck[0]+h; y=neck[1]+v*cb-f*sb; z=neck[2]+f*cb+v*sb;
    }
    const back=lean*smooth(.02,.34,y), c=Math.cos(back), k=Math.sin(back), v=y-.05;
    return {p:[x+hip[0],stature+hip[1]+.05+v*c+z*k,hip[2]+z*c-v*k],yaw,tilt:bow-back};
  };
}
/** The skipper on his feet, in short steps, without his arms. Returns what turns with the head, and in his own space his shoulders, neck and hips. */
export function* addStandingHelmsman(B,name) {
  const look=looks.skipper, stance=stances[name], place=standing(stance), at=(...p)=>place(...p).p, own=(...p)=>p;
  for(const [i,side] of [1,-1].entries()){
    const [x,z,out]=stance.feet[i], hx=stance.hip[0]+side*.102, hz=stance.hip[2]-.004, up=(t,ahead=0)=>[lerp(x,hx,t),lerp(z,hz,t)+ahead];
    const row=(y,ahead,radius)=>{ const [a,b]=up(smooth(.12,.90,y),ahead); return [a,y+stance.hip[1]*smooth(.2,.9,y),b,radius]; };
    clotheLimb(B,own,[row(.90,0,.092),row(.80,.004,.106),row(.66,.020,.100),row(.51,.034,.086),row(.40,.022,.083),row(.315,.006,.078),row(.268,.002,.062),row(.22,0,.050)],
      {colour:look.trousers,rub:look.faded,worn:[[.40,.085,norm3([0,.2,1])]],seed:12+side,loose:1.1,rings:46,sides:24});
    boot(B,own,{top:[x,.268,z],ankle:[x,.085,z-.010],heel:[x-side*out*.2,.034,z-.052],toe:[x+side*out,.034,z+.196],leather});
    yield;
  }
  yield* coatSkirt(B,at,look);
  weave(B,0);
  const figure=yield* carving(...figureOf('skipper')), start=B.count;
  stamp(B,figure,[0,0,0]);
  for(let i=start;i<B.count;i++){
    const k=3*i, {p,yaw,tilt}=place(B.p[k],B.p[k+1],B.p[k+2],i>=start+figure.mark), [a,b,d]=[B.n[k],B.n[k+1],B.n[k+2]];
    const x=a*Math.cos(yaw)+d*Math.sin(yaw), f=d*Math.cos(yaw)-a*Math.sin(yaw), c=Math.cos(tilt), q=Math.sin(tilt);
    B.p[k]=p[0]; B.p[k+1]=p[1]; B.p[k+2]=p[2]; B.n[k]=x; B.n[k+1]=b*c-f*q; B.n[k+2]=f*c+b*q;
    if(i%6000===0)yield;
  }
  return {headSpan:[start+figure.mark,B.count],shoulders:[1,-1].map(side=>at(side*.205+.010,.545,.054)),neck:at(...neck),hip:at(0,.05,0)};
}

// How each hand holds on. On a wheel the bar is the spoke, pointing away from the hub, and the thumb lies along it. On the tiller the
// palm comes down from above; the other hand lies over the bow of the roof. bar and back are in the frame the hand is placed in.
const wheelHeel=[-.022,.051,-.090], tillerPalm=[-.080,.058,-.030], bowHeel=[0,.070,-.088];
function* carveBowHand(mesh) {
  const bow=strut([-.2,0,0],[.2,0,0],.046);
  yield* restHand(mesh,{wrist:bowHeel,knuckle:[0,.066,.012],ground:(x,y,z)=>bone(x,y,z,bow),look:looks.skipper});
  weave(mesh,0);
}
const holds={
  spoke:side=>({piece:fist('skipper',.040,wheelHeel),heel:wheelHeel,frame:handFrame([0,0,0],[0,1,0],[side*.45,0,-1],side<0),pole:[side*.75,-.65,-.40]}),
  tiller:()=>({piece:fist('skipper',.057,tillerPalm),heel:tillerPalm,frame:handFrame([0,0,0],[0,.555,.832],[.25,1,-.5],true),pole:[-.10,-1,.05]}),
  bow:()=>({piece:['hand on the roof',carveBowHand],heel:bowHeel,frame:handFrame([0,0,0],[0,-.12,1],[.55,.80,0]),pole:[.8,-.5,-.5]})
};
/** One arm for a standing man, in short steps: a hand in its own mesh and the sleeve that joins it to the shoulder. */
export function* addHoldingArm(mesh,hold,side,shoulder) {
  const {coat:oilskin,rub,wool}=looks.skipper, {piece,heel,frame,pole}=holds[hold](side), carved=yield* carving(...piece);
  padCuts(mesh);
  stamp(mesh,carved,[0,0,0],frame.axes);
  return {shoulder,wrist:frame.frame(heel),pole,oilskin,rub,wool,upper,lower};
}
