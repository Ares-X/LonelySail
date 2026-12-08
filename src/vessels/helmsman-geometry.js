import { TAU, clamp, cross3, mix3, norm3, scale3, smooth } from '../core/math.js';
import { vesselMaterial } from './materials.js';

export function addSeatedHelmsman(B, x, seatY, z, tiller, grip, tip) {
  // Tung-oiled cotton over indigo-dyed cotton: the coat, cape and hood keep the
  // amber of the oil, the lining, neck cloth and trousers the faded blue of the dye.
  const oilskin=[.150,.104,.050], shoulder=[.122,.084,.040], trousers=[.050,.062,.090];
  const leather=[.062,.041,.027], wool=[.030,.040,.066], skin=[.31,.205,.14];
  const seatPoint=(dx,dy,dz)=>[x+dx,seatY+dy,z+dz];
  let at=seatPoint;
  // Closed cross-sections keep an unbroken silhouette around elbows, coat and hood.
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
  function limb(rows,color) {
    const frames=rows.map((p,i)=>{
      const a=rows[Math.max(0,i-1)], b=rows[Math.min(rows.length-1,i+1)];
      const axis=norm3([b[0]-a[0],b[1]-a[1],b[2]-a[2]]);
      const up=norm3(cross3(axis,[1,0,0])), across=cross3(up,axis);
      return [across,up];
    });
    surface(rows,([px,py,pz,r],a,i)=>{
      const [u,v]=frames[i], c=r*Math.cos(a), s=r*Math.sin(a);
      return at(px+c*u[0]+s*v[0],py+c*u[1]+s*v[1],pz+c*u[2]+s*v[2]);
    },color);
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
  surface(lap,([y,rx,rz,dz],a)=>{
    const back=.5-.5*Math.cos(a), slack=Math.sin(Math.PI*clamp(y/.685,0,1));
    const pinch=(y-.18-.072*Math.sin(a+.6))/.027;
    const drag=(y-.303-.085*Math.sin(a-1.1))/.031;
    const fold=slack*(.012*Math.cos(4*a-8*y)+.007*Math.sin(7*a+13*y))
      +.030*Math.exp(-pinch*pinch)-.015*Math.exp(-((pinch-1.1)**2))
      +.021*Math.exp(-drag*drag)-.012*Math.exp(-((drag+.95)**2));
    const settling=.020*back*Math.sin(2*a+.4)*Math.max(0,1-y*3);
    return at((rx+fold)*Math.sin(a)+.035*y,y+settling,dz+(rz+fold)*Math.cos(a));
  },(i,a)=>scale3(oilskin,.93+.10*Math.cos(4*a-8*lap[i][0])+.05*Math.sin(7*a+i*.36)),false,vesselMaterial.oilskin,28);
  // A doubled storm cape has a dark underside, raised back yoke and a scalloped hem.
  const cape=[[.432,.223,.164,.023],[.433,.230,.170,.022],[.444,.237,.174,.021],
    [.465,.232,.173,.022],[.514,.236,.166,.032],[.564,.251,.157,.046],
    [.601,.234,.151,.057],[.640,.196,.128,.067],[.685,.120,.105,.073]];
  const capePoint=([y,rx,rz,dz],a)=>{
    const back=.5-.5*Math.cos(a), low=Math.max(0,(.66-y)/.23);
    const fold=(.010*Math.sin(5*a+3*y)+.007*Math.sin(9*a-7*y))*(.4+.6*back)*low;
    return at(.035*y+(rx+fold)*Math.sin(a),y+.042*(1-back)
      +low*(.018*Math.cos(3*a+.8)-.015*back*Math.cos(5*a)),dz+(rz+fold)*Math.cos(a));
  };
  surface(cape,capePoint,(i,a)=>scale3(i<2?wool:shoulder,.92+.11*Math.sin(5*a+3*cape[i][0])+.06*Math.cos(9*a)),false,vesselMaterial.oilskin,32);
  for(const sign of [-1,1]){
    let prev=capePoint(cape[7],Math.PI+sign*.19);
    for(let i=6;i>=3;i--){
      const p=capePoint(cape[i],Math.PI+sign*(.23+(7-i)*.17));
      B.cyl(prev,p,.0054,.005,5,oilskin,vesselMaterial.oilskin);prev=p;
    }
  }
  // His port hand rests on the forward knee. The steering sleeve is posed with the tiller below.
  limb([[-.165,.567,.051,.092],[-.216,.533,.057,.096],[-.235,.370,.060,.079],
    [-.242,.319,.084,.072],[-.194,.218,.261,.052]],oilskin);
  limb([[-.194,.218,.261,.053],[-.179,.203,.282,.042]],wool);
  body([[.148,.024,.029,.299,-.168],[.170,.041,.045,.303,-.168],
    [.197,.044,.049,.300,-.170],[.225,.024,.033,.299,-.173]],skin);
  // Close the shoulders under the neck cloth. The wearer can see this yoke
  // when looking down past the collar, including between the two upper arms.
  const neck=cape[cape.length-1];
  for(let i=0;i<32;i++) B.tri(at(.035*neck[0],neck[0]+.012,neck[3]),
    capePoint(neck,TAU*i/32),capePoint(neck,TAU*(i+1)/32),shoulder,vesselMaterial.oilskin,[0,1,0]);
  const headStart=B.m.length;
  // The neck cloth settles inside the cape while his head turns a little toward the helm.
  const cowl=[[.606,.163,.123,.056],[.628,.180,.145,.056],[.650,.147,.125,.057],
    [.672,.156,.140,.053],[.692,.129,.108,.062],[.715,.140,.123,.064],
    [.740,.125,.109,.062],[.765,.124,.110,.064]];
  surface(cowl,([y,rx,rz,dz],a,i)=>{
    const drape=(1-Math.cos(a))*.5;
    return at((rx+.008*Math.sin(3*a+i*.55))*Math.sin(a),y+(.022*Math.cos(2*a+.55)-.016)*drape,
      dz+rz*Math.cos(a));
  },(i,a)=>scale3(i%2?oilskin:wool,.89+.12*Math.sin(a*2+i*.45)));
  at=(dx,dy,dz)=>{
    const twist=.61*smooth(.635,.84,dy), c=Math.cos(twist), sn=Math.sin(twist);
    const lean=dy-.66, q=dz-.055+.11*lean;
    return seatPoint(.016+(dx-.016)*c+q*sn,dy-.077*q,.055-(dx-.016)*sn+q*c);
  };
  body([[.644,.078,.071,.065],[.711,.074,.071,.069],[.753,.081,.065,.071],
    [.836,.093,.070,.069],[.920,.090,.071,.068],[.962,.058,.059,.065]],wool);
  // Face spans stay recessed in the hood. Cheekbone, eyelids and split beard
  // have volume, so they read under low grazing light across the foredeck.
  const beard=[.117,.101,.079], stubble=[.183,.142,.108], lip=[.264,.154,.113];
  const profile=[[.740,.040,.131,.002,beard],[.755,.060,.145,.005,beard],[.768,.076,.148,.007,beard],
    [.780,.080,.154,.006,stubble],[.790,.082,.154,.009,lip],[.796,.084,.153,.007,stubble],
    [.803,.086,.157,.005,stubble],[.811,.088,.155,.011,skin],[.822,.091,.161,.038,skin],
    [.831,.092,.159,.042,skin],[.851,.093,.158,.029,skin],[.866,.095,.148,.021,skin],
    [.882,.094,.166,.015,skin],[.913,.091,.163,.005,skin],[.940,.080,.154,.002,skin],
    [.965,.061,.134,0,skin],[.979,.033,.106,0,skin]];
  const falloff=(v,center,radius)=>Math.exp(-(((v-center)/radius)**2));
  function facePoint(u,y,proud=0){
    let j=0;
    while(j<profile.length-2 && profile[j+1][0]<y)j++;
    const a=profile[j],b=profile[j+1];
    const prev=profile[Math.max(j-1,0)],next=profile[Math.min(j+2,profile.length-1)];
    const span=b[0]-a[0],t=clamp((y-a[0])/span,0,1),t2=t*t,t3=t2*t;
    const sample=k=>(2*t3-3*t2+1)*a[k]+(t3-2*t2+t)*span*(b[k]-prev[k])/(b[0]-prev[0])
      +(-2*t3+3*t2)*b[k]+(t3-t2)*span*(next[k]-a[k])/(next[0]-a[0]);
    const side=Math.abs(u), nose=sample(3)*falloff(u,0,.22+.08*falloff(y,.824,.012));
    const cheek=.016*falloff(side,.65,.27)*falloff(y,.842,.023);
    const socket=-.014*falloff(side,.46,.28)*falloff(y,.860,.013);
    const nostril=.007*falloff(side,.22,.095)*falloff(y,.821,.006);
    return at(.014+u*sample(1),y,sample(2)-.068*u*u+nose+nostril+cheek+socket+proud);
  }
  const face=[],complexion=[];
  const heights=profile.flatMap((row,j)=>j+1===profile.length?[row[0]]:[row[0],.5*(row[0]+profile[j+1][0])]);
  for(let k=0;k<=32;k++){
    const u=k/16-1,side=Math.abs(u);
    face.push(heights.map(y=>facePoint(u,y)));
    complexion.push(heights.map(y=>{
      const beardLine=.773+.017*side+.020*smooth(.66,.94,side);
      const jaw=1-smooth(beardLine-.012,beardLine+.012,y);
      const moustache=.54*falloff(y,.802,.005)*falloff(u,0,.37);
      let color=mix3(skin,stubble,Math.max(jaw,moustache));
      color=mix3(color,beard,.73*jaw);
      color=mix3(color,lip,.68*falloff(y,.79,.005)*falloff(u,0,.32));
      const hoodShade=1-.28*smooth(.66,.97,side)-.24*smooth(.897,.952,y);
      return scale3(color,hoodShade);
    }));
  }
  B.grid(face,complexion,vesselMaterial.skin,false);
  for(const side of [-1,1]){
    const eyelid=[],eyeShade=[];
    for(let k=0;k<=14;k++){
      const t=k/14,u=side*(.19+.53*t),arch=Math.sin(Math.PI*t),y=.862+.0018*t;
      const iris=falloff(t,.47,.115),eye=mix3([.186,.166,.125],[.041,.041,.032],iris);
      eyelid.push([facePoint(u,y-.004*arch,.0017),facePoint(u,y-.0024*arch,.0034),
        facePoint(u,y+.0027*arch,.0038),facePoint(u,y+.0043*arch,.0051),facePoint(u,y+.008*arch,.0011)]);
      eyeShade.push([skin,eye,eye,stubble,skin]);
    }
    B.grid(eyelid,eyeShade,vesselMaterial.skin,side<0);
    let last=facePoint(side*.19,.881,.003);
    for(let j=1;j<=4;j++){
      const t=j/4, p=facePoint(side*(.19+.55*t),.881+.004*Math.sin(Math.PI*t)-.004*t,.0025);
      B.cyl(last,p,.0055-.001*t,.0046-.002*t,5,beard,vesselMaterial.skin);last=p;
    }
  }
  let mouth=facePoint(-.33,.790,.0025);
  for(let j=1;j<=6;j++){
    const u=-.33+.11*j, p=facePoint(u,.791-.004*Math.abs(u)*3,.0025);
    B.cyl(mouth,p,.0031,.0028,5,[.118,.073,.058],vesselMaterial.skin);mouth=p;
  }
  // A two-piece hood is cut fuller at the nape than the face. The center seam
  // carries over the crown, so the back reads as folded cloth even at deck level.
  const hood=[[-.121,.846,.005,.016],[-.118,.849,.052,.080],[-.100,.851,.094,.126],
    [-.067,.854,.126,.160],[-.028,.857,.143,.175],[.016,.862,.149,.182],
    [.056,.864,.147,.178],[.093,.866,.144,.166],[.137,.867,.127,.149],
    [.159,.866,.119,.142],[.170,.867,.116,.137],[.164,.867,.108,.131],
    [.144,.865,.105,.123],[.100,.861,.095,.113]];
  // Oilcloth pulls taut over the brow, then gathers at the neck. The turned
  // lip stays defined around the opening while the outside drapes continuously.
  const cuts=hood.flatMap((row,i)=>{
    if(i>=10)return [row];
    const next=hood[i+1],before=hood[Math.max(0,i-1)],after=hood[i+2];
    return [row,...[1/3,2/3].map(t=>row.map((y,k)=>{
      const t2=t*t,t3=t2*t;
      return (2*t3-3*t2+1)*y+(t3-2*t2+t)*.5*(next[k]-before[k])
        +(-2*t3+3*t2)*next[k]+(t3-t2)*.5*(after[k]-y);
    }))];
  });
  const hoodPoint=([depth,cy,rx,ry],a,lift=0)=>{
    const crown=Math.cos(a),flank=Math.sin(a),arc=Math.acos(clamp(crown,-1,1));
    const span=clamp((depth+.12)/.29,0,1),loose=1-smooth(.72,1,span);
    const gather=smooth(.025,.25,span)*loose;
    const side=flank<0?-1:1;
    const crease=(mid,width)=>{
      const d=(arc-mid)/width;
      return Math.exp(-d*d)-.76*Math.exp(-((d+1.08)**2));
    };
    const folds=gather*(.019*crease(1.24+.58*span+.09*side,.20)
      +.024*crease(1.70+.90*span-.12*side,.17)+.015*crease(2.63-.55*span,.21));
    const ripple=loose*(.008*Math.sin(a*5-depth*19)+.005*Math.cos(a*3+depth*28));
    const sag=Math.max(-crown,0)*loose*(.030+.009*Math.sin(depth*32+a));
    return at(.011+depth*.06+(rx+ripple+folds+sag*.62+lift)*flank,
      cy+(ry+.4*ripple+folds+lift)*crown-sag,depth+.059*crown-.012*flank*flank*loose);
  };
  const hoodLip=cuts.indexOf(hood[10]), sides=52;
  surface(cuts,(r,a)=>hoodPoint(r,a),(i,a)=>scale3(i>hoodLip+1?wool:i===hoodLip?shoulder:oilskin,
    .96+.09*Math.sin(a*5-cuts[i][0]*19)+.06*Math.cos(a*3+cuts[i][0]*28)),true,vesselMaterial.oilskin,sides);
  const back=at(.004,.846,-.121);
  for(let i=0;i<sides;i++) B.tri(back,hoodPoint(cuts[0],TAU*i/sides),hoodPoint(cuts[0],TAU*(i+1)/sides),oilskin,vesselMaterial.oilskin);
  // A doubled seam lies on the cloth, following the crown around its folds.
  for(const a of [Math.PI,0]){
    const band=[],tones=[];
    for(let i=1;i<=hoodLip;i++){
      const r=cuts[i], turn=a+.022*Math.sin(r[0]*18), half=.0035/Math.max(r[2],.035);
      band.push([hoodPoint(r,turn-half,.0008),hoodPoint(r,turn,.0028),hoodPoint(r,turn+half,.0004)]);
      tones.push([oilskin,shoulder,oilskin]);
    }
    B.grid(band,tones,vesselMaterial.oilskin,false);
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
    [.025,-.018,.055,.044,.021],[.049,-.021,.051,.034,.017]];
  const palm=[],tones=[];
  for(let j=0;j<=12;j++){
    const a=j*TAU/12;
    palm.push(palmRows.map(([w,u,v,width,thick])=>hand(u+width*Math.sin(a),v+thick*Math.cos(a),w)));
    tones.push(palmRows.map(()=>skin));
  }
  tiller.grid(palm,tones,vesselMaterial.skin,true);
  const finger=(u,v,w)=>hand(Math.sin(u)*v,Math.cos(u)*v,w);
  for(let i=0;i<4;i++){
    const w=-.032+i*.020, r=.0093-(i===3?.0009:0), span=2.23-i*.095;
    let last=finger(.02,.046,w);
    for(let j=1;j<=5;j++){
      const p=finger(.02+span*j/5,.046,w+.003*Math.sin(j*.6));
      tiller.cyl(last,p,r,j===5?r*.76:r,7,skin,vesselMaterial.skin,j===5);last=p;
    }
  }
  let last=hand(-.060,.040,.021);
  for(const [a,v,w] of [[-.98,.047,.046],[-1.60,.047,.056],[-2.11,.047,.048],[-2.40,.046,.037]]){
    const p=finger(a,v,w);tiller.cyl(last,p,.013,.011,7,skin,vesselMaterial.skin,true);last=p;
  }
  return {headSpan:[headStart,B.m.length],neck:seatPoint(.016,.655,.055),eye:mix3(facePoint(-.45,.862),facePoint(.45,.862),.5),
    sleeve:{shoulder:seatPoint(.217,.545,.054),wrist,oilskin}};
}
