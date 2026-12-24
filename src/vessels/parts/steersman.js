// The steersman of the double canoe, seated cross-legged at the quarter with the sweep in one hand and the sheet in the other.
import { TAU, add3, cross3, dot3, mix3, norm3, scale3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';

const flesh=[.177,.072,.034], warm=[.143,.055,.026], hair=[.022,.015,.010], cord=[.112,.063,.033];
const barkcloth=[.188,.086,.037], skinMat=vesselMaterial.skin;

/** Seat him at `sitting`: his right hand on the sweep's pivot, his left on the sheet at leadHand. Returns the corners of the space he fills. */
export function seatSteersman(hull,{sitting,leadHand,pivot}) {
  const at=(x,y,z)=>[sitting[0]+x,sitting[1]+y,sitting[2]+z];
  // A ring loft with tapered ends serves the torso, folded limbs and knotted
  // hair at seated human scale. The knees and ankles have distinct bends.
  const loft=(rings,point,color,mat,sides=16)=>{
    const shape=[],tones=[];
    for (let j=0;j<=sides;j++) {
      const a=TAU*(j%sides)/sides;
      shape.push(rings.map(row=>point(row,a)));
      tones.push(rings.map((row,i)=>typeof color==='function'?color(i,a):color));
    }
    hull.grid(shape,tones,mat,false);
  };
  const body=(rings,color,mat,point=(r,a)=>at(r[0]+r[3]*Math.sin(a),r[1],r[2]+r[4]*Math.cos(a)))=>loft(rings,point,color,mat);
  const limb=(rings,color,mat)=>{
    const shape=[],tones=[],curve=[]; let lastSide=null;
    for(let k=0;k<rings.length-1;k++)for(let step=0;step<3;step++){
      const a=rings[Math.max(0,k-1)],b=rings[k],c=rings[k+1],d=rings[Math.min(rings.length-1,k+2)],t=step/3;
      curve.push(b.map((v,l)=>.5*(2*v+(-a[l]+c[l])*t+(2*a[l]-5*v+4*c[l]-d[l])*t*t+(-a[l]+3*v-3*c[l]+d[l])*t*t*t)));
    }
    curve.push(rings[rings.length-1]);
    for (let i=0;i<curve.length;i++) {
      const p=curve[i],a=curve[Math.max(0,i-1)],b=curve[Math.min(curve.length-1,i+1)];
      const dir=norm3([b[0]-a[0],b[1]-a[1],b[2]-a[2]]);
      const seed=lastSide || (Math.abs(dir[0])>.92?[0,1,0]:[1,0,0]);
      const side=norm3(add3(seed,scale3(dir,-dot3(seed,dir)))), up=cross3(dir,side);
      lastSide=side;
      const band=[],colors=[];
      for(let j=0;j<=12;j++) {
        const t=TAU*(j%12)/12, sx=p[3]*Math.cos(t), sy=(p[4]||p[3])*Math.sin(t);
        band.push(at(p[0]+side[0]*sx+up[0]*sy,p[1]+side[1]*sx+up[1]*sy,p[2]+side[2]*sx+up[2]*sy));
        colors.push(color);
      }
      shape.push(band);tones.push(colors);
    }
    hull.grid(shape,tones,mat,false);
  };
  for (const side of [-1,1]) {
    limb([[side*.105,.13,-.02,.113],[side*.21,.137,.10,.127],
      [side*.31,.126,.26,.115],[side*.345,.10,.33,.080]],barkcloth,7);
    limb([[side*.345,.10,.33,.076],[side*.32,.081,.38,.083],
      [side*.22,.075,.43,.068],[side*.071,.048,.48,.047]],flesh,skinMat);
    body([[side*.056,.018,.49,.044,.073],[side*.042,.030,.50,.063,.093],
      [side*.055,.066,.48,.050,.076],[side*.072,.086,.47,.024,.040]],flesh,skinMat);
  }
  const wrap=[[0,.012,-.025,.170,.145],[0,.052,-.035,.222,.184],[0,.113,-.024,.217,.176],
    [0,.175,-.005,.177,.152],[0,.215,0,.174,.147],[0,.227,0,.160,.142]];
  body(wrap,(i,a)=>scale3(barkcloth,.91+.26*Math.sin(a*9+i*.6)),7,(r,a)=>{
    const pleat=.014*Math.sin(a*11-12*r[1]);
    return at((r[3]+pleat)*Math.sin(a),r[1]+.008*Math.sin(4*a+3.4*r[1]),r[2]+(r[4]+pleat)*Math.cos(a));
  });
  for (let i=0;i<2;i++) body([[0,.174+i*.022,-.003,.179,.153],
    [0,.189+i*.022,-.002,.178,.151]],i?cord:barkcloth,7);
  const torso=[[0,.198,.005,.155,.130],[0,.26,.011,.143,.138],[0,.32,.020,.152,.141],
    [-.009,.415,.034,.187,.145],[-.016,.51,.046,.214,.139],[-.018,.58,.059,.234,.128],
    [-.021,.619,.064,.212,.112],[-.026,.657,.069,.102,.090],[-.024,.683,.069,.072,.069]];
  body(torso,(i,a)=>scale3(flesh,.97+.045*Math.cos(2*a+.3)),skinMat,(r,a)=>{
    const back=Math.max(-Math.cos(a),0), shoulders=smooth(.31,.51,r[1])*(1-smooth(.59,.68,r[1]));
    const relief=.022*back*shoulders*(Math.cos(4*a)-.60*Math.cos(2*a));
    return at(r[0]+r[3]*Math.sin(a),r[1],r[2]+(r[4]+relief)*Math.cos(a));
  });
  body([[-.023,.635,.071,.076,.064],[-.026,.712,.082,.061,.063],[-.025,.762,.100,.071,.067]],flesh,skinMat);
  const head=[[-.020,.716,.111,.052,.066],[-.023,.750,.111,.086,.092],
    [-.025,.799,.110,.098,.104],[-.026,.849,.107,.103,.106],[-.026,.902,.101,.099,.103],
    [-.027,.940,.093,.075,.084],[-.027,.964,.089,.031,.044]];
  const face=(r,a)=>{
    const x=r[3]*Math.sin(a), z=r[4]*Math.cos(a);
    return at(r[0]+x*.967-z*.255,r[1],r[2]+x*.255+z*.967);
  };
  body(head,flesh,skinMat,face);
  body([[-.028,.848,.089,.105,.103],[-.028,.885,.081,.108,.107],[-.028,.928,.079,.095,.098],
    [-.029,.962,.073,.071,.076],[-.029,.977,.069,.031,.039]],hair,7,(r,a)=>{
      const p=face(r,a);p[1]-=.072*Math.max(-Math.cos(a),0)*(1-smooth(.848,.91,r[1]));return p;
    });
  body([[-.022,.932,-.006,.049,.045],[-.022,.964,-.016,.069,.063],
    [-.018,1.008,-.018,.060,.056],[-.019,1.035,-.021,.028,.026]],hair,7);
  for(const side of [-1,1]){
    body([[side*.085-.027,.796,.106,.012,.022],[side*.098-.026,.825,.102,.016,.030],
      [side*.086-.026,.847,.101,.010,.018]],warm,skinMat);
  }
  const nose=[[0,.784,.192,.023,.012],[0,.805,.203,.022,.024],
    [0,.823,.204,.016,.027],[0,.846,.194,.012,.018]];
  body(nose,warm,skinMat,(r,a)=>at(-.048+r[3]*Math.sin(a),r[1],r[2]+r[4]*Math.cos(a)));
  for (const sign of [-1,1]) {
    const outer=at(-.055+sign*.066,.843,.179), inner=at(-.055+sign*.023,.849,.203);
    hull.cyl(outer,inner,.007,.008,6,hair,7,true);
    hull.cyl(at(-.056+sign*.060,.833,.181),at(-.055+sign*.026,.835,.199),.003,.004,6,warm,skinMat,true);
  }
  hull.cyl(at(-.073,.771,.193),at(-.023,.772,.204),.004,.003,6,warm,skinMat,true);
  const stillArm=(side,end)=>{
    const elbow=side<0?[-.382,.408,-.019]:[.303,.409,.235];
    const shoulder=[side*.170-.018,.564,.066],w=[end[0]-sitting[0],end[1]-sitting[1],end[2]-sitting[2]];
    const mid=(a,b,f,r)=>[...mix3(a,b,f),r];
    limb([[...shoulder,.086],mid(shoulder,elbow,.34,.087),mid(shoulder,elbow,.72,.070),
      [...elbow,.060],mid(elbow,w,.33,.066),mid(elbow,w,.73,.047),[...w,.035]],flesh,skinMat);
  };
  stillArm(-1,add3(pivot,[0,.049,0]));
  stillArm(1,add3(leadHand,[-.015,.012,-.026]));
  body([[.34,.394,.49,.031,.039],[.34,.417,.49,.044,.046],[.34,.459,.49,.040,.044],
    [.34,.471,.488,.026,.034]],flesh,skinMat);
  return [at(-.8,.02,-.45),at(.55,1.1,.62)];
}

/** His fist, which turns with the loom. at(u,v,w) is a point in the sweep's own frame. */
export function gripSweep(blade,oarAt) {
  // The four fingertips and opposing thumb curl around the actual sweep shaft.
  const grip=(a,v,w)=>oarAt(v*Math.sin(a),v*Math.cos(a),w);
  const palm=[], palmTone=[];
  for(let j=0;j<=12;j++){
    const a=TAU*(j%12)/12;
    palm.push([[-.069,.022,.019],[-.049,.044,.025],[.022,.047,.026],[.048,.026,.018]]
      .map(([w,rx,ry])=>oarAt(rx*Math.sin(a),.042+ry*Math.cos(a),w)));
    palmTone.push([flesh,flesh,flesh,flesh]);
  }
  blade.grid(palm,palmTone,skinMat,false);
  for(let i=0;i<4;i++){
    const w=-.038+.021*i;
    for(let j=0;j<5;j++) blade.cyl(grip(.24+j*.46,.045,w),grip(.24+(j+1)*.46,.045,w),
      .010,.009,6,flesh,skinMat,j===4);
  }
  for(let j=0;j<5;j++) blade.cyl(grip(-.4-j*.39,.045,.036),grip(-.4-(j+1)*.39,.045,.040),
    .013,.011,6,flesh,skinMat,j===4);
}
