// The head of a seafarer, carved from the inside out: skull, brow, sockets, cheekbones and nose are one blended field, and every
// ray from behind the eyes finds its skin. Wrinkles are cut into that skin; brows, beard and hair are laid on it lock by lock.
import { TAU, add3, clamp, dot3, lerp, mix3, norm3, scale3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { blend, bone, carve, egg, mottle, strut } from './sculpt.js';

// Head space: x to his left, y up from the point of the chin, z out through the nose. Metres.
const seat=[0,.165,-.005], eye=[.0315,.1185,.0690], ball=[.0150,.0122,.0124];
export const eyeLevel=[0,.122,.0712];

// The rounded masses of a skull, in the order they are laid on. The field is asked for hundreds of thousands of times, so they stand ready here.
const skull=[[0,.150,-.012],[.077,.088,.099]], jowl=[[0,.085,.022],[.060,.076,.066]], muzzle=[[0,.055,.074],[.031,.022,.023]], socket=[[0,.1175,0],[.0225,.0118,.0255]];
const nostril=[[.0138,.0785,.0985],[.0082,.0078,.0100]], besideNose=[[.0125,.0900,.0900],[.0100,.0150,.0130]];
const jaw=strut([.053,.046,-.004],[.015,.013,.064],.0150,.0165), chin=strut([0,.015,.070],[.007,.015,.069],.0165), cheek=strut([.043,.091,.061],[.060,.098,.036],.0165,.0135), brow=strut([.009,.1345,.0850],[.047,.1330,.0655],.0112,.0085);
const bridge=strut([0,.131,.0825],[0,.103,.1030],.0070,.0088), tip=strut([0,.103,.1025],[0,.0820,.1140],.0094,.0140), lip=strut([0,.0440,.0945],[.017,.0465,.0880],.0062,.0045), mouth=strut([0,.0515,.1015],[.024,.0495,.0880],.0020);
function flesh(px,y,z) {
  const x=Math.abs(px);
  let d=egg(x,y,z,skull[0],skull[1]);
  d=blend(d,egg(x,y,z,jowl[0],jowl[1]),.030);
  d=blend(d,bone(x,y,z,jaw),.024);
  d=blend(d,bone(x,y,z,chin),.014);
  d=blend(d,egg(x,y,z,muzzle[0],muzzle[1]),.016);
  d=blend(d,bone(x,y,z,cheek),.020);
  d=blend(d,bone(x,y,z,brow),.013);
  // The orbit is deeper towards the nose and opens outwards.
  const u=x-eye[0], w=z-.1005, turned=.94*w+.34*u, across=.94*u-.34*w;
  d=carve(d,egg(across,y,turned,socket[0],socket[1]),.013);
  d=blend(d,bone(x,y,z,bridge),.011);
  d=blend(d,bone(x,y,z,tip),.006);
  d=blend(d,egg(x,y,z,nostril[0],nostril[1]),.005);
  d=blend(d,egg(x,y,z,besideNose[0],besideNose[1]),.008);
  d=blend(d,bone(x,y,z,lip),.005);
  return carve(d,bone(x,y,z,mouth),.004);
}
function slope(x,y,z) {
  const h=.0009, a=flesh(x+h,y-h,z-h),b=flesh(x-h,y-h,z+h),c=flesh(x-h,y+h,z-h),d=flesh(x+h,y+h,z+h);
  return norm3([a-b-c+d,c-a-b+d,b-a-c+d]);
}
/** Skin met by a ray from the middle of the skull. */
function skin(dir,guess=.05) {
  let r=guess;
  for(let i=0;i<40;i++){
    const d=flesh(seat[0]+r*dir[0],seat[1]+r*dir[1],seat[2]+r*dir[2]);
    if(Math.abs(d)<.00012)break;
    r-=.85*d;
  }
  return add3(seat,scale3(dir,r));
}
/** Skin seen from straight ahead at x, y. */
function front(x,y) {
  let z=.150;
  for(let i=0;i<60;i++){ const d=flesh(x,y,z); if(d<.0002)break; z-=.75*d; }
  return z;
}
/** Skin at a turn round the head (0 at the nose) and a height. */
function around(turn,y) {
  let tilt=(y-seat[1])/.1, p;
  for(let i=0;i<9;i++){ p=skin(norm3([Math.sin(turn),tilt,Math.cos(turn)])); tilt+=(y-p[1])/Math.max(.05,Math.hypot(p[0],p[2]-seat[2])); }
  return p;
}

// Creases on one side, in metres across the face (turn × 9 cm) and up from the chin: [depth, width, points].
const creases=[
  [.0032,.0042,[.0225,.083],[.029,.072],[.035,.058],[.037,.045]], [.0016,.0021,[.015,.1085],[.024,.1020],[.035,.1005],[.047,.1050]],
  [.0013,.0024,[.019,.1010],[.029,.0940],[.042,.0950]], [.0014,.0015,[.050,.1200],[.060,.1265],[.067,.1300]],
  [.0016,.0015,[.051,.1175],[.063,.1185],[.071,.1180]], [.0014,.0015,[.050,.1145],[.060,.1105],[.068,.1060]],
  [.0011,.0016,[.048,.1110],[.056,.1035],[.061,.0960]], [.0022,.0017,[.0050,.1270],[.0068,.1370],[.0062,.1450]],
  [.0018,.0013,[0,.1255],[.009,.1275]], [.0015,.0015,[0,.1445],[.020,.1462],[.040,.1440],[.056,.1405]], [.0015,.0015,[0,.1520],[.024,.1535],[.050,.1500]],
  [.0014,.0034,[.055,.090],[.053,.078],[.048,.067]]
];
const offLine=(s,y,points)=>{
  let near=1;
  for(let i=1;i<points.length;i++){
    const [ax,ay]=points[i-1],[bx,by]=points[i], dx=bx-ax,dy=by-ay, t=clamp(((s-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy),0,1);
    near=Math.min(near,Math.hypot(s-ax-t*dx,y-ay-t*dy)*(1+.7*Math.abs(2*(i-1+t)/(points.length-1)-1)));
  }
  return near;
};
// 0 bare skin, 1 full growth of beard or moustache.
function bearded(s,y) {
  const edge=.0395+.0115*smooth(.010,.028,s)+.034*smooth(.036,.066,s)+.050*smooth(.070,.100,s);
  const lip=smooth(.052,.058,y)*(1-smooth(.068,.074,y))*(1-smooth(.030,.040,s));
  return Math.max(1-smooth(edge-.005,edge+.005,y),lip,smooth(.082,.094,s)*(1-smooth(.118,.128,y)));
}

// How far the growth stands off the skin: a full mass round the chin, close along the jaw, heavy over the lip.
const mass=(s,y)=>bearded(s,y)*(.0045+.0190*(1-smooth(.022,.062,s))*(1-smooth(.006,.046,y))+.0050*(1-smooth(.075,.098,s))+.0040*smooth(.050,.058,y)*(1-smooth(.030,.042,s)));
// Locks part and join again on their way down.
const strand=(s,y,side)=>{ const drift=s*330+side*7+2.6*mottle(s*60+side*3,y*45)+1.1*mottle(s*190,y*70+side); return .5+.5*Math.sin(drift*2.2); };

const lash=[.070,.045,.034], white=[.37,.31,.245], pupil=[.006,.006,.007];

/** at maps head space to the vessel. look: skin, stubble, beard, grey, hair, iris colours, cap when a cap covers his crown, lined (depth of the wrinkles), growth (length of the beard), soaked when wet hair lies flat, near when he is seen at arm's length. */
export function* carveHead(mesh,at,look) {
  const {skin:tone,stubble,lined,growth}=look, red=[.52,.165,.090], shade=[.15,.072,.052];
  // Close rows and columns where the features are; the back of the head lies under cap and collar.
  const columns=[], rows=[], step=look.near?1:1.7;
  for(let a=-180;a<180;){ columns.push(a); const f=Math.abs(a+.01); a+=f>98?8.2:f>50?3*step:1.25*step; }
  columns.push(180);
  for(let a=12;a<101;a+=a<42?2.6:a<84?.85*step:2.6)rows.push(a);
  const P=[],C=[];
  for(const [i,deg] of columns.entries()){
    if(i===columns.length-1){ P.push(P[0]); C.push(C[0]); break; }
    yield;
    const turn=deg*Math.PI/180, s=.09*Math.abs(turn), side=Math.sign(turn)||1, points=[], tones=[];
    let guess=.12;
    for(const tiltDeg of rows){
      const tilt=tiltDeg*Math.PI/180, dir=[Math.sin(tilt)*Math.sin(turn),-Math.cos(tilt),Math.sin(tilt)*Math.cos(turn)];
      let p=skin(dir,guess); guess=Math.hypot(...[0,1,2].map(k=>p[k]-seat[k]));
      const [x,y]=p, n=slope(...p);
      let cut=0, dark=0;
      if(s<.09){
        const uneven=.75+.5*mottle(s*60+(side>0?9:0),y*60);
        for(const [depth,width,...line] of creases){
          const q=offLine(s+.0012*(mottle(s*140+side,y*140)-.5),y,line)/width;
          if(q>5)continue;
          const groove=Math.exp(-q*q);
          cut+=depth*uneven*lined*(-groove+.26*Math.exp(-(((q-2.3)/1.2)**2)));
          dark=Math.max(dark,groove*Math.min(1,depth/.0017)*uneven);
        }
      }
      const open=((Math.abs(x)-eye[0])/.0175)**2+((y-eye[1])/.0115)**2, away=smooth(1,2.4,p[2]>0?open:9);
      cut*=away; dark*=away;
      const grown=bearded(s,y), pore=mottle(p[0]*330,y*330,p[2]*330)-.5;
      cut+=.0004*pore+.0011*lined*(mottle(p[0]*80,y*80,p[2]*80)-.5)*(1-grown);
      const fibre=growth?strand(s,y,side):.5, thick=growth*mass(s,y);
      cut+=thick*(1+.10*(mottle(s*90,y*40,side+4)-.5))+(thick>.002?.0034*(fibre-.6):0);
      const ex=(Math.abs(x)-eye[0])/.0175, ey=(y-eye[1])/.0088, pit=1-smooth(.62,1,ex*ex+ey*ey);
      p=add3(p,scale3(n,cut));
      if(p[2]>0)p[2]-=.010*pit;
      const flush=Math.max(.85*smooth(.022,.008,Math.hypot(s-.002,y-.083)),.72*smooth(.028,.006,Math.hypot((s-.052)*.8,y-.090)),.55*smooth(.075,.095,s));
      const hollow=Math.exp(-(((s-.031)/.017)**2+((y-.116)/.012)**2));
      let colour=scale3(tone,.86+.24*mottle(p[0]*70+4,y*70,p[2]*70)+.10*pore);
      colour=mix3(colour,red,flush*(.24+.20*mottle(p[0]*150,y*150,p[2]*150)));
      colour=mix3(colour,shade,.46*hollow+.52*dark*lined);
      colour=mix3(colour,[.24,.115,.060],lined*.36*smooth(.72,.80,mottle(p[0]*105+2,y*105,p[2]*105)));
      // Lips dry and pale from the wind.
      const lip=smooth(.0085,.0045,Math.hypot(Math.max(0,s-.013),(y-.0468)*1.15));
      colour=mix3(colour,[.30,.125,.088],.50*lip);
      const hair=Math.max(grown,smooth(.082,.100,s)*smooth(.045,.060,y));
      colour=mix3(colour,scale3(stubble,growth?.42+.80*fibre*(.6+.6*mottle(s*170,y*30,side)):.55+.6*mottle(s*420,y*140,side)),hair*(growth?.94:.50)*(1-lip));
      // Cropped hair runs up under the hat.
      if(!look.cap)colour=mix3(colour,scale3(look.hair,.7+.6*mottle(s*420,y*60,side)),.94*smooth(.100,.108,s+.006*mottle(y*160,side))*smooth(.070,.095,y));
      if(p[2]>.08 && y<.080)colour=mix3(colour,[.050,.022,.016],smooth(.0062,.0036,Math.hypot(Math.abs(x)-.0068,(p[2]-.108)*.7,(y-.0730)*1.6)));
      // The brim and the collar keep the light off.
      points.push(at(p)); tones.push(scale3(colour,1-.30*smooth(.143,.156,y)));
    }
    P.push(points); C.push(tones);
  }
  yield* mesh.gridRows(P,C,vesselMaterial.skin);
  for(const side of [-1,1]){ yield; setEye(mesh,at,look,side); ear(mesh,at,look,side); }
  yield* hairs(mesh,at,look);
}

// An eyeball under real lids. The opening is an almond; its rim is drawn out over the socket until it meets the skin again.
function setEye(mesh,at,look,side) {
  const [ex,ey,ez]=eye, {skin:tone,iris,lined}=look, n=28;
  const cover=(u,v)=>ez+.0135-u*u*34-Math.max(0,u)*.10-v*v*38;
  const place=(u,v,z)=>at([side*(ex+u),ey+v,z]);
  const rim=(a,out)=>{
    const c=Math.cos(a), s=Math.sin(a), up=s>0;
    const half=up?.0031-.0011*c:.0027, u=.0143*c, v=Math.sign(s)*half*Math.abs(s)**1.15-.0011*c;
    return [u+out*.80*c*(1-.35*Math.abs(s)),v+out*(s+.10*Math.sign(s||1)*(1-Math.abs(c)))];
  };
  const grid=[],tones=[];
  for(let i=0;i<=n;i++){
    const a=TAU*(i%n)/n, up=Math.max(0,Math.sin(a)), low=Math.max(0,-Math.sin(a)), column=[], tint=[];
    for(const [out,over,settle,colour] of [[-.0002,-.0024,0,[.36,.15,.11]],[0,0,0,mix3(tone,lash,.30+.55*up)],[.0014,.0007,0,mix3(tone,[.40,.17,.11],.35)],
      [.0042,.0018+.0014*up,.10,scale3(tone,.98)],[.0066,.0012+.0022*up,.42,scale3(tone,.80-.22*up*lined)],[.0088,.0004,.92,scale3(tone,.66+.12*low)],[.0102,.0001,1,scale3(tone,.80+.08*low)],[.0114,-.0014,1,scale3(tone,.90)]]){
      const [u,v]=rim(a,out), lid=cover(u,v)+over, face=settle?front(ex+u,ey+v)+over:0;
      column.push(place(u,v,lerp(lid,Math.max(face,settle<.9?lid-.004:face),settle))); tint.push(colour);
    }
    grid.push(column); tones.push(tint);
  }
  mesh.grid(grid,tones,vesselMaterial.skin,side>0);
  // He looks a little down the bow, both eyes at one mark.
  const look0=[.0006*side,-.0006], P=[],C=[];
  const rings=[[0,pupil],[.0017,pupil],[.0020,scale3(iris,.62)],[.0034,iris],[.0047,scale3(iris,.72)],[.0053,scale3(iris,.18)],[.0060,white],[.0090,scale3(white,.86)],[.0125,mix3(white,[.42,.15,.11],.5)],[.0148,[.36,.15,.11]]];
  for(let i=0;i<=20;i++){
    const a=TAU*(i%20)/20, column=[],tint=[];
    for(const [r,colour] of rings){
      const fade=1-smooth(.005,.012,r), u=Math.cos(a)*r+look0[0]*fade*side, v=Math.sin(a)*Math.min(r,.0112)+look0[1]*fade;
      const z=ez+ball[2]*Math.sqrt(Math.max(0,1-(u/ball[0])**2-(v/ball[1])**2))+(r<.0053?.0005:0);
      column.push(place(u,v,z)); tint.push(scale3(colour,(.86+.14*Math.cos(6*a+r*900))*(1-.40*smooth(.001,.005,v))));
    }
    P.push(column); C.push(tint);
  }
  mesh.grid(P,C,vesselMaterial.eye,side>0);
}

function ear(mesh,at,look,side) {
  // Each spoke runs from behind the shell over the rolled rim, the groove and the inner fold down into the hollow.
  const {skin:tone}=look, P=[],C=[], n=26;
  for(let i=0;i<=n;i++){
    const a=TAU*(i%n)/n, c=Math.cos(a), s=Math.sin(a), behind=smooth(-.5,.5,c), lobe=smooth(-.45,-.95,s), front=smooth(.45,1,-c)*(1-smooth(.5,.8,Math.abs(s)));
    const rimZ=-.013-.0155*c*(1-.25*Math.max(0,-s))-.004*s, rimY=.094+.0285*s-.003*c, column=[],tint=[];
    for(const [reach,out,colour] of [[.93,-.010,.50],[1.0,.0000+.004*behind,.74],[1.02,.0050+.006*behind,.98],[.95,.0072+.006*behind,1.04],[.84,.0052+.004*behind+.003*lobe,.76],
      [.68,.0068+.004*behind+.002*lobe+.004*front,.98],[.50,.0030+.004*lobe+.006*front,.66],[.30,-.0010+.004*lobe,.42],[0,-.0040,.26]]){
      column.push(at([side*(.0735+out),.092+(rimY-.092)*reach,-.012+(rimZ+.012)*reach])); tint.push(mix3(scale3(tone,colour),[.48,.15,.09],.15));
    }
    P.push(column); C.push(tint);
  }
  mesh.grid(P,C,vesselMaterial.skin,side<0);
}

// One lock of hair: a flat tapering strand bundle that leaves the skin and falls along `flow`.
function lock(mesh,at,root,normal,flow,length,width,colour,{lift=.35,sides=5,steps=4,curl=0}={}) {
  const across=norm3([normal[1]*flow[2]-normal[2]*flow[1],normal[2]*flow[0]-normal[0]*flow[2],normal[0]*flow[1]-normal[1]*flow[0]]);
  const spine=t=>add3(add3(root,scale3(normal,length*lift*(1.7*t-1.15*t*t)-.0015)),add3(scale3(flow,length*(.35*t+.65*t*t)),scale3(across,curl*length*Math.sin(3.4*t))));
  const P=[],C=[];
  for(let j=0;j<=sides;j++){
    const a=TAU*(j%sides)/sides, column=[],tones=[];
    for(let i=0;i<=steps;i++){
      const t=i/steps, w=width*(i===steps?.05:(.55+1.1*t)*(1-t*t*.70)), p=spine(t);
      column.push(at(add3(p,add3(scale3(across,w*Math.cos(a)),scale3(normal,.62*w*Math.sin(a))))));
      tones.push(scale3(colour,(.62+.42*Math.sqrt(t))*(.84+.24*((j*2)%5)/4)));
    }
    P.push(column); C.push(tones);
  }
  mesh.grid(P,C,vesselMaterial.skin);
}
const draw=n=>mottle(n*7.31+.5,n*3.17);

function* hairs(mesh,at,look) {
  const {beard,grey,hair,growth}=look, cling=look.soaked?.3:1;
  const pick=(k,tone=beard)=>mix3(scale3(tone,.72+.5*draw(k)),grey,.75*smooth(.45,.85,draw(k+31)));
  let k=1;
  const plant=(turn,y,flow,length,width,options,tone)=>{
    const bare=around(turn,y), n=slope(...bare), p=add3(bare,scale3(n,growth*mass(Math.abs(turn)*.09,y)+.0004)), run=norm3(add3(flow,scale3(n,-dot3(n,flow)*.8)));
    lock(mesh,at,p,n,run,length*(.82+.4*draw(k+5)),width*(.8+.4*draw(k+9)),pick(k,tone),{curl:.10*(draw(k+13)-.5),...options,lift:options.lift*cling}); k++;
  };
  for(const side of [-1,1]){
    yield;
    // Bristling brows, longest at the outer end.
    for(let i=0;i<15;i++){
      const f=i/14, s=.0075+.044*f, y=.1372+.0040*Math.sin(2.6*f)-.0030*f+.0030*(draw(k+3)-.5);
      plant(side*s/.09,y,[side*(.55+.5*f),.42-.95*f,.10],.0095+.0075*f*(growth?1:.4),.0021,{lift:.42,sides:4,steps:3},hair);
    }
    // Hair below the cap: temples, over the ears and down the nape.
    for(let row=look.cap?0:-4;row<3;row++,yield)for(let i=0;i<11;i++){
      const turn=1.36+1.72*(i+.5*(row%2))/10.5, y=lerp(.122,.090,smooth(1.4,2.4,turn))-.019*row;
      if(row===2 && turn<1.9 || turn>3.14)continue;
      plant(side*turn,y,[.15*side*Math.sin(turn),-1,.25*Math.cos(turn)],.027,.0062,{lift:.16,steps:3},hair);
    }
  }
  if(!growth)return;
  // Loose locks over the mass of the beard, laid from the throat upwards so each covers the roots of the one below.
  for(let row=0;row<9;row++){
    const step=.068+.003*row;
    yield;
    for(let turn=-1.20;turn<=1.20;turn+=step){
      const u=turn+(row%2?.5:0)*step+.05*(draw(k)-.5), s=Math.abs(u)*.09, y=-.002+.0092*row+.022*smooth(.030,.085,s)+.005*(draw(k+1)-.5);
      if(bearded(s,y)<.7 || y>.050 && s<.034)continue;
      const chin=1-smooth(.018,.075,s);
      plant(u,y,[.22*Math.sin(u),-1,.06*chin],lerp(.018,.034,chin),lerp(.0030,.0029,chin),{lift:lerp(.11,.17,chin),sides:4,steps:4,curl:.13*(draw(k+17)-.5)});
    }
  }
  // A heavy moustache, parted under the nose and hanging past the corners of the mouth.
  for(let row=0;row<3;row++,yield)for(const side of [-1,1])for(let i=0;i<12;i++){
    const f=i/11, s=.0018+.028*f;
    plant(side*s/.09,.0585+.0040*row-.0060*f*f,[side*(.55+.45*f),-.80-.15*f,.08],lerp(.0145,.026,f),.0032,{lift:.26,steps:4,curl:.2*(draw(k+17)-.5)});
  }
}

/** A thick ribbed watch cap, knitted in the round. Its turned-up edge sits on the brow and over the tops of the ears. */
export function* knitCap(mesh,at,wool,wear) {
  const ribs=44, round=ribs*4, centre=[0,.142,-.010];
  const reach=(turn,tilt)=>{
    // Skull without ears or brow: the wool bridges the hollows.
    let r=.08; const d=[Math.cos(tilt)*Math.sin(turn),Math.sin(tilt),Math.cos(tilt)*Math.cos(turn)];
    for(let i=0;i<22;i++){ const p=add3(centre,scale3(d,r)); r-=.8*egg(...p,[0,.146,-.010],[.0805,.090,.1015]); }
    return [r,d];
  };
  const rows=[[.012,-.0005],[.002,.0010],[-.003,.0050],[-.0015,.0090],[.003,.0096]];
  for(let i=1;i<=11;i++)rows.push([.003+.0036*i,.0100+.0014*Math.sin(i*.31)]);
  rows.push([.0455,.0092],[.0472,.0068],[.0460,.0042]);
  const band=rows.length;
  for(let i=1;i<=17;i++)rows.push([.0460,.0052,i/17]);
  const P=[],C=[];
  for(let j=0;j<=round;j++){
    if(j%6===0)yield;
    const turn=TAU*(j%round)/round, ahead=.5+.5*Math.cos(turn), column=[],tones=[];
    const hem=lerp(-.33,.055,smooth(0,1,ahead))-.10*Math.sin(turn)**2+.012*Math.sin(2*turn+.6), phase=(j%round)%4, crest=[1,.35,-1,.35][phase];
    for(const [i,[up,off,crown]] of rows.entries()){
      const start=hem+up/.098, tilt=crown===undefined?start:lerp(start,Math.PI/2,crown**.92), [r,d]=reach(turn,tilt);
      // Each round of stitches stands proud of the next; on the crown the ribs draw together.
      const stitch=(i%2?1:-1), close=crown===undefined?1:1-smooth(.45,.93,crown);
      const fold=crown===undefined?.0016*Math.sin(3*turn+1.1):close*(.0050*Math.sin(3*turn+4*crown)+.0032*Math.sin(5*turn-6*crown+1))*Math.sin(Math.PI*crown);
      const slack=crown===undefined?0:.005*Math.sin(Math.PI*crown**.8);
      const lift=off+slack+fold+close*(.00165*crest+.00055*stitch*Math.max(0,crest)*(i>4||i<2?1:0));
      const p=add3(centre,scale3(d,r+lift));
      if(crown!==undefined){ p[2]-=.016*crown*crown; p[1]-=.006*smooth(.7,1,crown); }
      const bare=mottle(d[0]*9+3,d[1]*9,d[2]*9), rub=smooth(.52,.80,bare)*(crown===undefined?1:.7);
      const inside=i<2||(i>=band-1&&i<band+1);
      column.push(at(p));
      tones.push(scale3(mix3(wool,wear,.50*rub+.10*Math.max(0,crest)),(inside?.45:1)*(.80+.19*crest+.10*stitch*Math.max(0,crest)+.16*(mottle(j*.8,i*.9)-.5))));
    }
    P.push(column); C.push(tones);
  }
  yield* mesh.gridRows(P,C,vesselMaterial.oilskin);
}
