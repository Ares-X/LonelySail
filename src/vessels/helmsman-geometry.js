import { TAU, clamp, cross3, mix3, norm3, scale3, smooth } from '../core/math.js';
import { vesselMaterial } from './materials.js';

// The skipper is about sixty, once captain of a lost fleet: a captain's dark wool coat gone pale with salt at the
// seams, a cape of old sailcloth, a knitted cap and a grey beard. The boatmen he meets wear old brown oilskins.
const looks={
  skipper:{coat:[.054,.054,.056],cape:[.225,.198,.155],trousers:[.058,.051,.044],edging:[.030,.027,.024],thread:[.21,.19,.155],
    wool:[.026,.041,.052],skin:[.42,.225,.135],beard:[.215,.204,.188],stubble:[.205,.168,.140],hair:[.130,.122,.113],cap:[.125,.092,.066]},
  boatman:{coat:[.185,.122,.056],cape:[.150,.098,.045],trousers:[.050,.062,.090],edging:[.075,.045,.022],thread:[.27,.20,.11],
    wool:[.030,.040,.066],skin:[.508,.269,.153],beard:[.052,.032,.023],stubble:[.18,.096,.056]}
};

export function addSeatedHelmsman(B, x, seatY, z, tiller, grip, tip, who='skipper') {
  const {coat:oilskin,cape:shoulder,trousers,edging,thread:flax,wool,skin,beard,stubble,hair=beard,cap}=looks[who];
  const leather=[.062,.041,.027], brass=[.515,.337,.104];
  const seatPoint=(dx,dy,dz)=>[x+dx,seatY+dy,z+dz];
  let at=seatPoint;
  // Closed cross-sections keep an unbroken silhouette around elbows, coat and hat.
  function surface(rows, point, color, flip=false, mat=vesselMaterial.oilskin, sides=16) {
    const positions=[], colors=[];
    for(let i=0;i<=sides;i++){
      const a=TAU*(i%sides)/sides;
      positions.push(rows.map((row,j)=>point(row,a,j)));
      colors.push(rows.map((row,j)=>typeof color==='function'?color(j,a):color));
    }
    B.grid(positions,colors,mat,flip);
  }
  function body(rows,color) {
    surface(rows,([y,rx,rz,dz,dx=0],a)=>at(dx+rx*Math.sin(a),y,dz+rz*Math.cos(a)),color,false,color===skin?vesselMaterial.skin:7);
  }
  function limb(rows,color,mat=vesselMaterial.oilskin,sides=16) {
    const frames=rows.map((p,i)=>{
      const a=rows[Math.max(0,i-1)], b=rows[Math.min(rows.length-1,i+1)];
      const axis=norm3([b[0]-a[0],b[1]-a[1],b[2]-a[2]]);
      const up=norm3(cross3(axis,[1,0,0])), across=cross3(up,axis);
      return [across,up];
    });
    surface(rows,([px,py,pz,r],a,i)=>{
      const [u,v]=frames[i], c=r*Math.cos(a), s=r*Math.sin(a);
      return at(px+c*u[0]+s*v[0],py+c*u[1]+s*v[1],pz+c*u[2]+s*v[2]);
    },color,false,mat,sides);
  }
  // The knees are separated and the outside foot is braced a little further forward.
  for(const side of [-1,1]){
    const hip=side*.106, knee=side*.154, instep=side*.175, reach=side<0?.035:0;
    limb([[hip,.052,-.045,.076],[hip,.085,.023,.108],[knee,.090,.28+reach,.094],
      [knee,.065,.36+reach,.088],[instep,-.030,.345+reach,.081],
      [instep,-.206,.302+reach,.061]],trousers);
    body([[-.371,.066,.129,.349+reach,instep],[-.353,.079,.149,.365+reach,instep],
      [-.315,.073,.129,.350+reach,instep],[-.27,.061,.083,.308+reach,instep],
      [-.119,.072,.072,.30+reach,instep],[-.108,.076,.074,.30+reach,instep],
      [-.106,.059,.061,.30+reach,instep]],leather);
  }
  // The oilcloth spreads where the fisher sits on it; the skirt hangs past the
  // edge of the seat and the back rises under the forward-leaning shoulders.
  const coat=[[.006,.191,.179,-.014],[.024,.246,.215,-.023],[.048,.248,.211,-.021],
    [.098,.224,.183,-.016],[.127,.207,.162,-.012],[.159,.211,.165,-.011],
    [.196,.194,.151,-.007],[.261,.192,.150,-.003],[.310,.196,.154,.006],
    [.415,.208,.154,.022],[.485,.225,.167,.034],[.566,.243,.149,.049],
    [.637,.206,.136,.067],[.683,.114,.096,.075]];
  const lap=coat.flatMap((row,i)=>i+1<coat.length?[row,row.map((n,j)=>(n+coat[i+1][j])*.5)]:[row]);
  const coatPoint=([y,rx,rz,dz],a)=>{
    const back=.5-.5*Math.cos(a), slack=Math.sin(Math.PI*clamp(y/.685,0,1));
    const pinch=(y-.18-.072*Math.sin(a+.6))/.027;
    const drag=(y-.303-.085*Math.sin(a-1.1))/.031;
    const fold=slack*(.012*Math.cos(4*a-8*y)+.007*Math.sin(7*a+13*y))
      +.030*Math.exp(-pinch*pinch)-.015*Math.exp(-((pinch-1.1)**2))
      +.021*Math.exp(-drag*drag)-.012*Math.exp(-((drag+.95)**2));
    const settling=.020*back*Math.sin(2*a+.4)*Math.max(0,1-y*3);
    return at((rx+fold)*Math.sin(a)+.035*y,y+settling,dz+(rz+fold)*Math.cos(a));
  };
  surface(lap,coatPoint,(i,a)=>scale3(oilskin,.93+.10*Math.cos(4*a-8*lap[i][0])+.05*Math.sin(7*a+i*.36)),false,vesselMaterial.oilskin,28);
  // A doubled storm cape has a dark underside, raised back yoke and a scalloped hem.
  const cape=[[.432,.245,.184,.023],[.433,.25,.19,.022],[.444,.255,.194,.021],
    [.465,.255,.191,.022],[.514,.268,.182,.032],[.564,.270,.174,.046],
    [.601,.246,.160,.057],[.640,.196,.14,.067],[.670,.123,.102,.07]];
  const capePoint=([y,rx,rz,dz],a)=>{
    const back=.5-.5*Math.cos(a), low=Math.max(0,(.66-y)/.23);
    const fold=(.010*Math.sin(5*a+3*y)+.007*Math.sin(9*a-7*y))*(.4+.6*back)*low;
    return at(.035*y+(rx+fold)*Math.sin(a),y+.033*(1-back)
      +low*(.018*Math.cos(3*a+.8)-.015*back*Math.cos(5*a)),dz+(rz+fold)*Math.cos(a));
  };
  surface(cape,capePoint,(i,a)=>scale3(i<2?wool:shoulder,.92+.11*Math.sin(5*a+3*cape[i][0])+.06*Math.cos(9*a)),false,vesselMaterial.oilskin,32);
  // A bound edge casts a thin shadow over the front storm flap.
  function piping(rows,colour,radius,mat=vesselMaterial.oilskin) {
    for(let j=1;j<rows.length;j++) B.cyl(rows[j-1],rows[j],radius,radius,6,colour,mat);
  }
  piping(Array.from({length:41},(_,i)=>capePoint(cape[2],TAU*i/40)),edging,.006);
  piping(Array.from({length:41},(_,i)=>capePoint(cape[3],TAU*i/40)),flax,.003);
  for(const sign of [-1,1]){
    let prev=capePoint(cape[7],Math.PI+sign*.19);
    for(let i=6;i>=3;i--){
      const p=capePoint(cape[i],Math.PI+sign*(.23+(7-i)*.17));
      B.cyl(prev,p,.0054,.005,5,edging,vesselMaterial.oilskin);prev=p;
    }
  }
  // Overlap the placket and let the buttons follow the folds at the waist.
  const placket=lap.slice(4,19).map(row=>coatPoint(row,0));
  const cols=[-.031,.011,.023].map(u=>placket.map(([x,y,z])=>[x+u,y,z+.007-Math.abs(u)*.15]));
  B.grid(cols,cols.map((c,i)=>c.map(()=>i===2?edging:oilskin)),vesselMaterial.oilskin);
  for(const i of [2,6,10,14]){
    const [x,y,z]=placket[i];
    B.cyl([x,y,z-.007],[x,y,z+.013],.012,.010,9,brass,vesselMaterial.forgedIron,true);
  }
  // His port hand rests on the forward knee. The steering sleeve is posed with the tiller below.
  limb([[-.165,.567,.051,.092],[-.216,.533,.057,.096],[-.235,.370,.060,.079],
    [-.242,.319,.084,.072],[-.194,.218,.261,.052]],oilskin);
  limb([[-.194,.218,.261,.053],[-.179,.203,.282,.042],
    [-.178,.201,.283,.027]],wool);
  limb([[-.189,.208,.261,.025],[-.178,.2,.29,.028],[-.172,.19,.322,.031]],skin,vesselMaterial.skin);
  // Flatten the palm along the knee. Fingers curl independently over
  // the knuckle with the thumb folded around the inner side of the thigh.
  body([[.159,.014,.033,.337,-.165],[.18,.039,.055,.331,-.168],
    [.202,.046,.063,.323,-.174],[.218,.031,.047,.318,-.178],
    [.223,.017,.024,.305,-.18]],skin);
  for(let j=0;j<4;j++){
    const dx=-.204+j*.019, reach=.406+.008*Math.sin(.8+j*1.14);
    limb([[dx,.202,.349,.011],[dx+.006,.189,.379,.010],
      [dx+.012,.159,reach,.0096],[dx+.015,.136,reach+.005,.008],
      [dx+.017,.131,reach,.003]],skin,vesselMaterial.skin,8);
  }
  limb([[-.15,.20,.31,.016],[-.124,.189,.342,.015],[-.109,.173,.36,.011],
    [-.108,.162,.365,.005]],skin,vesselMaterial.skin,8);
  // Close the shoulders under the neck cloth. The wearer can see this yoke
  // when looking down past the collar, including between the two upper arms.
  const neck=cape[cape.length-1];
  for(let i=0;i<32;i++) B.tri(at(.035*neck[0],neck[0]+.012,neck[3]),
    capePoint(neck,TAU*i/32),capePoint(neck,TAU*(i+1)/32),shoulder,vesselMaterial.oilskin,[0,1,0]);
  const headStart=B.m.length;
  // The neck cloth settles inside the cape while his head turns a little toward the helm.
  const cowl=[[.63,.105,.095,.062],[.660,.126,.111,.069],[.685,.140,.126,.07],
    [.687,.146,.132,.07],[.697,.141,.126,.071],[.72,.129,.119,.066],
    [.744,.123,.11,.062],[.763,.12,.109,.064],[.764,.09,.09,.064],[.736,.064,.064,.07]];
  surface(cowl,([y,rx,rz,dz],a,i)=>{
    const drape=(1-Math.cos(a))*.5;
    return at((rx+.008*Math.sin(3*a+i*.55))*Math.sin(a),y+(.013*Math.cos(2*a+.55)+.003)*drape,
      dz+rz*Math.cos(a));
  },(i,a)=>scale3(i===3?flax:wool,.84+.19*Math.sin(a*2+i*.45)));
  at=(dx,dy,dz)=>{
    const twist=.61*smooth(.635,.84,dy), c=Math.cos(twist), sn=Math.sin(twist);
    const lean=dy-.66, q=dz-.055+.11*lean;
    return seatPoint(.016+(dx-.016)*c+q*sn,dy-.077*q,.055-(dx-.016)*sn+q*c);
  };
  body([[.644,.073,.069,.065],[.732,.072,.071,.069],[.8,.065,.058,.062]],skin);
  // As on the quay, shape the eye sockets, cheekbones and nose on the
  // same sections, and tint the landmarks independently of the sun.
  const lip=[.38,.121,.072];
  const profile=[[.740,.040,.131,.002],[.755,.060,.145,.005],[.768,.076,.148,.007],
    [.780,.080,.154,.006],[.790,.082,.154,.009],[.796,.084,.153,.007],
    [.803,.086,.157,.005],[.811,.088,.155,.011],[.822,.091,.161,.038],
    [.831,.092,.159,.042],[.851,.093,.158,.029],[.866,.095,.148,.021],
    [.882,.094,.166,.015],[.913,.091,.163,.005],[.940,.080,.154,.002],
    [.965,.061,.134,0],[.979,.033,.106,0]];
  const falloff=(v,center,radius)=>Math.exp(-(((v-center)/radius)**2));
  function faceSection(u,y,proud=0){
    let j=0;
    while(j<profile.length-2 && profile[j+1][0]<y)j++;
    const a=profile[j],b=profile[j+1];
    const prev=profile[Math.max(j-1,0)],next=profile[Math.min(j+2,profile.length-1)];
    const span=b[0]-a[0],t=clamp((y-a[0])/span,0,1),t2=t*t,t3=t2*t;
    const sample=k=>(2*t3-3*t2+1)*a[k]+(t3-2*t2+t)*span*(b[k]-prev[k])/(b[0]-prev[0])
      +(-2*t3+3*t2)*b[k]+(t3-t2)*span*(next[k]-a[k])/(next[0]-a[0]);
    const side=Math.abs(u), nose=sample(3)*(cap?.8:1)*falloff(u,0,.22+.08*falloff(y,.824,.012));
    const cheek=.016*falloff(side,.65,.27)*falloff(y,.842,.023);
    const socket=-.014*falloff(side,.46,.28)*falloff(y,.860,.013);
    const nostril=.007*falloff(side,.22,.095)*falloff(y,.821,.006);
    return [.014+u*sample(1),y,sample(2)-.068*u*u+nose+nostril+cheek+socket+proud];
  }
  const facePoint=(u,y,proud)=>at(...faceSection(u,y,proud));
  const face=[],complexion=[];
  const heights=profile.flatMap((row,j)=>j+1===profile.length?[row[0]]:[row[0],.5*(row[0]+profile[j+1][0])]);
  for(let k=0;k<=32;k++){
    const u=k/16-1,side=Math.abs(u);
    const beardLine=(cap?.784:.773)+.017*side+.020*smooth(.66,.94,side);
    const jaw=y=>1-smooth(beardLine-.012,beardLine+.012,y);
    // The skipper's beard stands off the jaw; the boatman is merely unshaven.
    face.push(heights.map(y=>facePoint(u,y,cap?(.034*(1-.6*side)+.003*Math.sin(23*u+60*y))*jaw(y)+.009*falloff(y,.803,.006)*falloff(u,0,.42):0)));
    complexion.push(heights.map(y=>{
      const moustache=(cap?.95:.54)*falloff(y,.803,cap?.007:.005)*falloff(u,0,cap?.44:.37);
      let color=mix3(skin,stubble,Math.max(jaw(y),moustache));
      color=mix3(color,beard,Math.max(.73*jaw(y),cap?.8*moustache:0));
      color=mix3(color,lip,.68*falloff(y,.79,.005)*falloff(u,0,.32));
      const cheek=(cap?.14:.36)*falloff(side,.67,.28)*falloff(y,.84,.016);
      color=mix3(color,[.61,.162,.095],cheek+(cap?.05:.14)*falloff(u,0,.21)*falloff(y,.83,.011));
      if(cap) color=scale3(color,1+.20*jaw(y)*Math.sin(31*u+90*y));
      return scale3(color,1-.15*smooth(.66,.97,side)-.24*smooth(.897,.952,y));
    }));
  }
  // Carry the face sections around the temples, narrowing at the nape.
  for(let k=1;k<20;k++){
    const a=Math.PI*(.5+k/20);
    face.push(heights.map(y=>{
      const [x,,z]=faceSection(1,y);
      return at(.014+(x-.014)*Math.sin(a),y,z+Math.cos(a)*(.055+.093*smooth(.74,.835,y)-.069*smooth(.918,.979,y)));
    }));
    complexion.push(heights.map(y=>y<.791+.07*Math.cos(a)?stubble:scale3(hair,1+.16*Math.sin(19*a+70*y))));
  }
  face.push(face[0]); complexion.push(complexion[0]);
  B.grid(face,complexion,vesselMaterial.skin,false);
  for(const side of [-1,1]){
    const eyelid=[],eyeShade=[];
    for(let k=0;k<=14;k++){
      const t=k/14,u=side*(.19+.53*t),arch=Math.sin(Math.PI*t),y=.862+.0018*t;
      const iris=falloff(t,.47,.115),eye=mix3([.408,.318,.231],[.015,.017,.013],iris);
      eyelid.push([facePoint(u,y-.004*arch,.0017),facePoint(u,y-.0024*arch,.0034),
        facePoint(u,y+.0027*arch,.0038),facePoint(u,y+.0043*arch,.0051),facePoint(u,y+.008*arch,.0011)]);
      eyeShade.push([skin,eye,eye,stubble,skin]);
    }
    B.grid(eyelid,eyeShade,vesselMaterial.skin,side<0);
    let last=facePoint(side*.19,.881,.003);
    for(let j=1;j<=4;j++){
      const t=j/4, p=facePoint(side*(.19+.55*t),.881+.004*Math.sin(Math.PI*t)-.004*t,.0025);
      B.cyl(last,p,.0055-.001*t,.0046-.002*t,5,hair,vesselMaterial.skin);last=p;
    }
  }
  let mouth=facePoint(-.33,.790,.0025);
  for(let j=1;j<=6;j++){
    const u=-.33+.11*j, p=facePoint(u,.791-.004*Math.abs(u)*3,.0025);
    B.cyl(mouth,p,.0031,.0028,5,[.118,.073,.058],vesselMaterial.skin);mouth=p;
  }
  for(const side of [-1,1]){
    const dx=.014+side*.091;
    body([[.8,.004,.008,.059,dx],[.807,.011,.014,.06,dx],[.832,.016,.019,.057,dx],
      [.852,.014,.018,.053,dx],[.858,.005,.01,.055,dx]],skin);
    if(!cap) piping([at(dx,.846,.072),at(dx,.841,.085),at(dx,.809,.093),at(.014+side*.047,.744,.114)],edging,.003);
  }
  if(cap){
    // A knitted watch cap: ribbed band turned up over the ears, crown settled to the back of the head.
    const knit=[[.889,.094,.113],[.884,.104,.126],[.890,.110,.133],[.912,.112,.135],[.932,.110,.132],[.938,.102,.123],
      [.958,.101,.121],[.984,.092,.109],[1.006,.073,.086],[1.020,.045,.052],[1.025,.006,.006]];
    surface(knit,([y,w,d],a)=>{
      const back=(1-Math.cos(a))*.5, rib=.0016*Math.cos(18*a);
      return at(.014+(w+rib)*Math.sin(a),y+.010-.044*back+.004*Math.sin(2*a),.054+(d+rib)*Math.cos(a)-.22*Math.max(0,y-.95));
    },(i,a)=>scale3(cap,(i<5?1.12:.94)*(.93+.10*Math.cos(18*a))),false,7,36);
  } else {
  // Sou'wester. The short peak leaves a clear sightline ahead while
  // the wider back drains over the collar. Edge binding closes the brim.
  const hat=(r,a)=>{
    const [y,w,d,lip]=r, back=(1-Math.cos(a))*.5;
    const tilt=.017*Math.sin(a)-.065*back*back;
    const fold=.004*Math.sin(a*5+.12)+.003*Math.cos(3*a-.7);
    return at(.014+(w+fold)*Math.sin(a),y+tilt*lip,.054+(d+fold+.043*back*lip)*Math.cos(a));
  };
  const brim=[[.921,.095,.112,.12],[.909,.156,.17,.97],[.912,.171,.187,1],
    [.922,.171,.187,1],[.927,.154,.17,.87],[.944,.11,.124,.16],
    [.95,.111,.126,.14],[.973,.106,.119,.12],[.983,.108,.12,.1],
    [1.021,.093,.1,.11],[1.047,.068,.076,.12],[1.052,.006,.006,0]];
  const paint=[wool,edging,wool,wool,flax,oilskin,edging,edging,flax,shoulder,oilskin,oilskin];
  surface(brim,hat,(i,a)=>scale3(paint[i],.94+.07*Math.cos(8*a)),false,vesselMaterial.oilskin,36);
  for(let i=0;i<6;i++){
    const a=(i+.5)*TAU/6;
    piping(brim.slice(8).map(row=>hat(row,a)),edging,.0022);
  }
  }

  // Bind the hand to the timber itself. Fingers wrap across the grain, and
  // the opposing thumb passes under the grip; the cuff terminates at the wrist.
  const shaft=norm3([tip[0]-grip[0],tip[1]-grip[1],tip[2]-grip[2]]);
  const across=norm3(cross3([0,1,0],shaft)), up=cross3(shaft,across);
  const hand=(u,v,w)=>[0,1,2].map(i=>grip[i]+across[i]*u+up[i]*v+shaft[i]*w);
  // His wrist approaches from abaft the grip. The tiller can sweep across his lap
  // in either direction without doubling the palm back into his sleeve.
  const wrist=hand(-.022,.051,-.090);
  const palmRows=[[-.100,-.022,.050,.032,.023],[-.074,-.019,.051,.038,.026],
    [-.046,-.015,.055,.045,.024],[-.013,-.016,.057,.047,.023],
    [.025,-.018,.055,.044,.021],[.049,-.021,.051,.034,.017],
    [.058,-.021,.044,.023,.009],[.063,-.022,.04,.004,.002]];
  const palm=[],tones=[];
  for(let j=0;j<=12;j++){
    const a=j*TAU/12;
    palm.push(palmRows.map(([w,u,v,width,thick])=>hand(u+width*Math.sin(a),v+thick*Math.cos(a),w)));
    tones.push(palmRows.map((_,i)=>scale3(skin,.85+.17*Math.sin(i*.51)+.048*Math.cos(3*a))));
  }
  tiller.grid(palm,tones,vesselMaterial.skin,true);
  const finger=(u,v,w)=>hand(Math.sin(u)*v,Math.cos(u)*v,w);
  function curl(path) {
    const flesh=[], colour=[];
    for(let i=0;i<=8;i++){
      const a=TAU*i/8;
      flesh.push(path.map(([angle,r,w,size])=>finger(angle,r+size*Math.cos(a),w+size*Math.sin(a))));
      colour.push(path.map((_,j)=>scale3(skin,.89+.067*Math.sin(j*2.7)+.1*Math.cos(a))));
    }
    tiller.grid(flesh,colour,vesselMaterial.skin,path[1][0]<path[0][0]);
  }
  for(let i=0;i<4;i++){
    const w=-.032+i*.020, r=.0097-(i===3?.0009:0), span=2.29-i*.095;
    curl([[-.17,.052,w,.012],[.21,.051,w,.012],[.48,.05,w,.0104],[.77,.046,w,r],
      [1.12,.046,w,r*1.07],[1.34,.044,w,r],[span-.21,.043,w,r*.92],
      [span,.042,w,r*.74],[span+.12,.041,w,.003]]);
  }
  curl([[-.72,.063,.026,.017],[-.98,.054,.04,.015],[-1.27,.048,.052,.014],
    [-1.60,.047,.056,.014],[-2.11,.047,.048,.012],[-2.40,.045,.037,.01],[-2.46,.044,.035,.004]]);
  return {headSpan:[headStart,B.m.length],neck:seatPoint(.016,.655,.055),eye:mix3(facePoint(-.45,.862),facePoint(.45,.862),.5),
    sleeve:{shoulder:seatPoint(.217,.545,.054),wrist,oilskin,upper:.337,lower:.310}};
}
