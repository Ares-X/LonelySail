// A seaman's shore-going wool, worn to sea for thirty years: pale with salt along every hem, rubbed at elbow and knee, and folded where he bends.
import { TAU, add3, clamp, cross3, lerp, mix3, norm3, scale3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { gather, limb, mottle } from './sculpt.js';

const cloth=vesselMaterial.oilskin, salt=[.300,.285,.250];
/** Salt dries out in tide lines above a wetted edge. wetted is metres above that edge. */
const salted=(colour,wetted,p,much=1)=>{
  const edge=wetted+.035*(mottle(p[0]*17,p[1]*17,p[2]*17)-.5)*2, line=Math.exp(-(((edge-.055)/.011)**2))+.6*Math.exp(-(((edge-.024)/.009)**2));
  return mix3(colour,salt,much*clamp(.42*line+.16*(1-smooth(0,.07,edge)),0,.6));
};
const soiled=(colour,p)=>scale3(colour,.80+.36*mottle(p[0]*11+3,p[1]*11,p[2]*11)+.12*(mottle(p[0]*47,p[1]*47,p[2]*47)-.5));

// Cloth crowds together inside a bend, and pulls into drawn lines over the outside of it.
const creased=({s,a,crook},seed,loose)=>{
  const inside=smooth(.05,.75,crook), outside=smooth(.05,.75,-crook), wander=1.7*Math.sin(a+seed)+.8*Math.sin(2*a+2.1*seed);
  const slide=mottle(s*9+seed,1.3*Math.cos(a)+4,1.3*Math.sin(a)+4);
  return .0170*inside*gather(s*170+wander)-.0045*inside+.0050*outside*gather(3*a+s*40+seed)
    +loose*(.0165*slide*gather(s*80+1.6*wander+6*slide)+.0085*gather(s*38-2*a+seed+4*slide));
};

/** Sleeve or trouser leg. worn marks where along it (metres) the cloth has rubbed pale; hem is its length. */
export function clotheLimb(mesh,at,stations,{colour,rub,worn=[],hem,seed=1,loose=1,rings=28,sides=22,press}) {
  return limb(mesh,at,stations,{rings,sides,mat:cloth,dress:f=>{
    const p=add3(f.p,scale3(f.out,f.p[3])), lift=creased(f,seed,loose*smooth(0,.06,f.s)*smooth(1,.93,f.t));
    const bald=Math.max(0,...worn.map(([s,wide,way])=>Math.exp(-(((f.s-s)/wide)**2))*smooth(.1,.8,f.out[0]*way[0]+f.out[1]*way[1]+f.out[2]*way[2])));
    let tone=mix3(soiled(colour,p),rub,clamp(.62*bald*(.5+mottle(p[0]*60,p[1]*60,p[2]*60))+18*Math.max(0,lift),0,.7));
    if(hem)tone=salted(tone,hem-f.s,p);
    return [lift+(press?press(p):0),scale3(tone,1-.45*smooth(.002,-.006,lift))];
  }});
}

export function boot(mesh,at,{top,ankle,toe,heel,sole=[0,-1,0],leather}) {
  const scuffed=(f,k)=>{
    const p=f.p, wear=smooth(.55,.85,mottle(p[0]*40+f.a,p[1]*40,p[2]*40));
    return salted(mix3(scale3(leather,.75+.4*mottle(f.a*2+k,f.s*30)),[.17,.13,.095],.45*wear),(k===1?.02:.12)+f.s*.4,[p[0],p[1],p[2]+f.a*.02],.7);
  };
  // The leg of the boot creases at the ankle; its top stands off the trouser.
  limb(mesh,at,[[...top,.070],[...add3(top,scale3(add3(ankle,scale3(top,-1)),.05)),.074],[...mix3(top,ankle,.5),.064],[...mix3(top,ankle,.82),.056],[...ankle,.052]],
    {rings:26,sides:28,mat:cloth,dress:f=>[.005*smooth(.45,.9,f.t)*gather(f.s*95+1.5*Math.sin(f.a+1))+.002*Math.sin(3*f.a+f.s*20),f.t<.04?scale3(leather,.35):scuffed(f,1)]});
  const along=norm3(add3(toe,scale3(heel,-1))), flat=out=>out[0]*sole[0]+out[1]*sole[1]+out[2]*sole[2];
  const line=t=>add3(heel,scale3(add3(toe,scale3(heel,-1)),t));
  // Foot: heel, instep, ball and a blunt toe, flat below.
  limb(mesh,at,[[...line(-.045),.0005],[...line(-.03),.020],[...line(.02),.040],[...line(.18),.050],[...line(.42),.053],[...line(.68),.050],[...line(.88),.042],[...line(.99),.024],[...line(1.012),.0005]],
    {rings:34,sides:36,mat:cloth,seed:norm3([along[2],0,-along[0]]),dress:f=>{
      const down=flat(f.out), r=f.p[3], high=smooth(.62,.20,f.t)*smooth(-.02,.10,f.t)*Math.min(.052,1.1*r)*Math.max(0,-down)**1.5;
      const under=down>.55?-(r*down-.034)/Math.max(.6,down)*smooth(.02,.1,f.t)*smooth(1,.9,f.t):0;
      return [Math.min(0,under)-.005*smooth(.2,.45,down)*smooth(.02,.1,f.t)*smooth(1,.9,f.t)+high+.0022*smooth(.45,.6,f.t)*smooth(.85,.7,f.t)*gather(f.t*60)*Math.max(0,-down),down>.62?scale3(leather,.45):scuffed(f,4)];
    }});
  // A sewn sole stands out all round as a welt. Under the arch it lifts between the heel and the ball.
  const across=norm3(cross3(sole,along)), rand=scale3(leather,.42), dust=[.150,.122,.090];
  const last=[[-.048,.004],[-.040,.018],[-.02,.032],[.03,.041],[.16,.047],[.38,.049],[.52,.050],[.70,.048],[.84,.043],[.94,.032],[1.0,.017],[1.022,.004]];
  const wide=t=>{ let i=0; while(i<last.length-2 && last[i+1][0]<t)i++; return lerp(last[i][1],last[i+1][1],clamp((t-last[i][0])/(last[i+1][0]-last[i][0]),0,1)); };
  const edge=(a,out,down)=>{
    const full=.487-.535*Math.cos(a), t=lerp(.487,full,Math.min(1.01,1+out)), w=wide(full)*(1+out)*Math.sign(Math.sin(a))*(1-Math.exp(-14*Math.abs(Math.sin(a))));
    const p=add3(line(t),add3(scale3(across,w),scale3(sole,down(t))));
    return at(...p);
  };
  const arch=t=>.007*smooth(.24,.29,t)*(1-smooth(.46,.60,t)), sprung=t=>.006*smooth(.80,1.02,t), bed=t=>.0345-arch(t)-sprung(t);
  const strip=(rows,tint)=>{
    const round=Array.from({length:49},(_,i)=>TAU*(i%48)/48);
    mesh.grid(round.map(a=>rows.map(([out,down])=>edge(a,out,down))),round.map(a=>rows.map((_,j)=>mix3(tint[j],dust,.35*mottle(a*5,j*3,2)))),cloth);
  };
  strip([[-.12,t=>.0205-sprung(t)],[.10,t=>.0215-sprung(t)]],[scale3(rand,.6),scale3(leather,.9)]);
  strip([[.10,t=>.0215-sprung(t)],[.12,t=>.0245-sprung(t)],[.05,bed]],[scale3(leather,.9),rand,rand]);
  strip([[.05,bed],[-.97,bed]],[rand,scale3(rand,.7)]);
}

// Rows of the coat from the lap up: [height, half width, half depth, how far forward]. The oilcloth spreads where he sits.
const coatRows=[[.006,.191,.179,-.014],[.024,.246,.215,-.023],[.048,.248,.211,-.021],[.098,.224,.183,-.016],[.127,.207,.162,-.012],[.159,.211,.165,-.011],
  [.196,.194,.151,-.007],[.261,.192,.150,-.003],[.310,.196,.154,.006],[.415,.208,.154,.022],[.485,.225,.167,.034],[.566,.243,.149,.049],[.637,.206,.136,.067],[.683,.114,.096,.075]];
const between=(rows,f)=>{ const i=clamp(Math.floor(f),0,rows.length-2); return rows[i].map((v,k)=>lerp(v,rows[i+1][k],f-i)); };

/** Coat, storm cape and neck cloth, in short steps. Returns the first vertex of what turns with the head. No salt shows on cloth that is soaked. */
export function* dressTorso(mesh,at,{coat,rub,cape:shoulder,wool,edging,thread,button,soaked}) {
  const dried=soaked ? colour=>colour : salted;
  const lap=Array.from({length:43},(_,i)=>between(coatRows,i/42*(coatRows.length-1)));
  const coatPoint=([y,rx,rz,dz],a)=>{
    const back=.5-.5*Math.cos(a), side=Math.abs(Math.sin(a)), slack=Math.sin(Math.PI*clamp(y/.685,0,1));
    // The belt of slack over the hips folds in on itself; long drags run from the armpits to the waist.
    const waist=smooth(.08,.15,y)*(1-smooth(.24,.33,y));
    const fold=slack*(.010*Math.cos(4*a-8*y)+.006*Math.sin(7*a+13*y))
      +waist*(.040*mottle(1.4*Math.cos(a)+3,1.4*Math.sin(a)+3,y*7)*gather(y*70+1.6*Math.sin(2*a+.6)+1.1*Math.sin(3*a))-.002)
      +.017*gather(9*y*(1+back)+3.4*a*(a>Math.PI?-1:1)+1)*side*smooth(.28,.36,y)*(1-smooth(.46,.56,y))
      +.012*gather(5*a-22*y+2)*smooth(.10,.02,y);
    const settling=.020*back*Math.sin(2*a+.4)*Math.max(0,1-y*3);
    return {p:[(rx+fold)*Math.sin(a)+.035*y,y+settling,dz+(rz+fold)*Math.cos(a)],fold};
  };
  const sides=52, P=[],C=[];
  for(let j=0;j<=sides;j++){
    const a=TAU*(j%sides)/sides, column=[],tones=[];
    for(const row of lap){
      const {p,fold}=coatPoint(row,a), tone=mix3(soiled(coat,p),rub,clamp(17*(fold-.004),0,.5)*mottle(p[0]*30,p[1]*30,p[2]*30));
      column.push(at(...p)); tones.push(scale3(dried(tone,row[0]-.02,p),1-.42*smooth(.004,-.012,fold)));
    }
    P.push(column); C.push(tones);
  }
  yield* mesh.gridRows(P,C,cloth);
  // The doubled storm cape: dark underside, raised back yoke, frayed and scalloped hem.
  const capeRows=[[.432,.245,.184,.023],[.433,.25,.19,.022],[.444,.255,.194,.021],[.465,.255,.191,.022],[.514,.284,.184,.034],[.564,.286,.176,.048],[.601,.256,.160,.057],[.640,.196,.14,.067],[.670,.123,.102,.07]];
  const capeCut=[0,1,2,2.5,3,3.33,3.67,4,4.33,4.67,5,5.33,5.67,6,6.5,7,7.5,8].map(f=>[f,between(capeRows,f)]);
  const capePoint=([y,rx,rz,dz],a)=>{
    const back=.5-.5*Math.cos(a), low=Math.max(0,(.66-y)/.23);
    const fold=(.012*gather(5*a+3*y+.6*Math.sin(2*a))+.007*Math.sin(9*a-7*y))*(.4+.6*back)*low
      +.009*gather(34*y+2.2*Math.cos(a)+Math.sin(3*a))*Math.abs(Math.sin(a))*smooth(.66,.61,y)*low;
    return {p:[.035*y+(rx+fold)*Math.sin(a),y+.033*(1-back)+low*(.018*Math.cos(3*a+.8)-.015*back*Math.cos(5*a)+.004*Math.sin(17*a)*Math.sin(5*a+1)),dz+(rz+fold)*Math.cos(a)],fold};
  };
  const wide=56, Q=[],D=[];
  for(let j=0;j<=wide;j++){
    const a=TAU*(j%wide)/wide, column=[],tones=[];
    for(const [f,row] of capeCut){
      const {p,fold}=capePoint(row,a), dirt=smooth(.42,.75,mottle(p[0]*13+5,p[1]*19,p[2]*13));
      let tone=f<2?wool:mix3(scale3(soiled(shoulder,p),1-.30*smooth(.004,-.008,fold)),scale3(shoulder,.40),.62*dirt*smooth(6,2,f));
      if(f>=2)tone=dried(tone,(row[0]-.44)*1.2,p,.8);
      column.push(at(...p)); tones.push(tone);
    }
    Q.push(column); D.push(tones);
  }
  yield* mesh.gridRows(Q,D,cloth);
  const piping=(rows,colour,radius)=>{ for(let j=1;j<rows.length;j++)mesh.cyl(rows[j-1],rows[j],radius,radius,5,colour,cloth); };
  const edge=(row,a,out=0)=>{ const {p}=capePoint(row,a); return at(p[0]+out*Math.sin(a),p[1],p[2]+out*Math.cos(a)); };
  piping(Array.from({length:57},(_,i)=>edge(capeRows[2],TAU*i/56)),edging,.0045);
  // The hem is sewn by hand, in stitches that show.
  for(let i=0;i<112;i+=2)mesh.cyl(edge(capeRows[3],TAU*i/112,.001),edge(capeRows[3],TAU*(i+1.1)/112,.001),.0021,.0021,4,thread,cloth);
  for(const sign of [-1,1])piping([7,6,5,4,3].map(i=>edge(capeRows[i],Math.PI+sign*(i===7?.19:.23+(7-i)*.17),.001)),edging,.0036);
  // Overlapping front with a turned edge; the buttons follow its folds.
  const front=lap.filter(([y])=>y>.115&&y<.60).map(row=>coatPoint(row,0).p);
  const columns=[-.031,.008,.019,.024].map((u,k)=>front.map(([x,y,z])=>at(x+u,y,z+[.003,.013,.0135,.002][k])));
  mesh.grid(columns,columns.map((column,k)=>column.map((_,i)=>k===3?edging:mix3(soiled(coat,[k,i*.02,0]),rub,k===2?.5:.12))),cloth);
  for(const t of [.05,.26,.47,.68]){
    const [x,y,z]=front[Math.round(t*(front.length-1))];
    mesh.cyl(at(x-.004,y,z+.008),at(x-.004,y,z+.0172),.0092,.0076,12,button,vesselMaterial.forgedIron,true);
  }
  // Close the shoulders under the neck cloth. The wearer sees this yoke when he looks down past his collar.
  const top=capeRows.at(-1);
  for(let i=0;i<32;i++)mesh.tri(at(.035*top[0],top[0]+.012,top[3]),at(...capePoint(top,TAU*i/32).p),at(...capePoint(top,TAU*(i+1)/32).p),shoulder,cloth,[0,1,0]);
  const headStart=mesh.m.length;
  yield;
  // A knitted neck cloth, wound twice and slack in front, where the beard falls into it.
  const cowl=[[.63,.105,.095,.062],[.660,.126,.111,.069],[.674,.137,.121,.070],[.685,.141,.127,.070],[.694,.134,.120,.070],[.699,.133,.118,.069],[.708,.138,.124,.068],[.722,.136,.123,.066],[.738,.130,.116,.064],[.752,.124,.111,.063],[.760,.119,.106,.063],[.760,.106,.094,.064],[.745,.088,.080,.066],[.720,.066,.066,.069]];
  const R=[],E=[], turns=76;
  for(let j=0;j<=turns;j++){
    const a=TAU*(j%turns)/turns, ahead=.5+.5*Math.cos(a), back=1-ahead, rib=[1,0,-1,0][(j%turns)%4], column=[],tones=[];
    for(const [i,[y,rx,rz,dz]] of cowl.entries()){
      const wind=smooth(1,4,i)*(.008*Math.sin(3*a+i*.55)+.0060*gather(2*a+i*1.1+1)), rise=smooth(.68,.76,y);
      const r=wind+.0012*rib+.012*rise*ahead;
      const p=[(rx+r)*Math.sin(a),y+(.013*Math.cos(2*a+.55)+.003)*back+.022*ahead*(1-rise)-.050*rise*ahead**2+.012*rise*back+.010*Math.sin(a)*rise,dz+(rz+r)*Math.cos(a)];
      column.push(at(...p)); tones.push(dried(scale3(wool,(i>10?.5:1)*(.84+.16*rib+.35*(mottle(p[0]*40,p[1]*60,p[2]*40)-.4))),.20-p[1]*.2,p,.25));
    }
    R.push(column); E.push(tones);
  }
  yield* mesh.gridRows(R,E,cloth);
  return headStart;
}

// The skirts of the coat on a standing man, over the seat of it: [height, half width, half depth, how far forward]. Last the turned hem and the dark inside.
const skirtRows=[[.150,.200,.158,-.010],[.110,.212,.168,-.010],[.060,.222,.180,-.010],[0,.230,.190,-.006],[-.070,.238,.197,-.002],[-.140,.246,.203,.002],[-.205,.253,.208,.005],[-.262,.258,.212,.007],[-.270,.254,.208,.007],[-.262,.246,.200,.007],[-.120,.225,.180,.002]];
/** The coat below the belt, hanging open a little behind and buttoned over in front. */
export function* coatSkirt(mesh,at,{coat,rub}) {
  const sides=72, rows=Array.from({length:34},(_,i)=>between(skirtRows,i/33*(skirtRows.length-1))), P=[], C=[];
  for(let j=0;j<=sides;j++){
    const a=TAU*(j%sides)/sides, back=.5-.5*Math.cos(a), column=[], tones=[];
    for(const [i,[y,rx,rz,dz]] of rows.entries()){
      const low=smooth(.12,-.24,y), inside=i>27;
      const pleat=low*(.017*Math.cos(5*a+.7+1.2*y)+.010*Math.sin(9*a-4*y)+.014*gather(3.5*a+3*y+1.3*Math.sin(2*a)))+.010*gather(2.2*a*(a>Math.PI?-1:1)+6*y)*smooth(-.02,.09,y);
      const open=low*(.020*Math.exp(-(((a-Math.PI)/.13)**2))-.012*Math.exp(-(((a-Math.PI-.22)/.09)**2)))+.007*smooth(.10,.02,Math.abs(a-.13));
      const p=[(rx+pleat+open)*Math.sin(a)+.035*Math.max(0,y),y+low*(.012*Math.cos(2*a+.4)-.010*back),dz+(rz+pleat+open)*Math.cos(a)];
      const tone=salted(mix3(soiled(coat,p),rub,clamp(13*pleat,0,.4)*mottle(p[0]*30,p[1]*30,p[2]*30)),y+.262,p);
      column.push(at(...p)); tones.push(scale3(tone,inside?.35:1-.42*smooth(.004,-.014,pleat)));
    }
    P.push(column); C.push(tones);
  }
  yield* mesh.gridRows(P,C,cloth);
}

/** A knitted cuff between sleeve and hand. */
export function cuff(mesh,at,from,to,wool,radius=.041) {
  limb(mesh,at,[[...from,radius+.006],[...mix3(from,to,.12),radius+.009],[...mix3(from,to,.45),radius],[...mix3(from,to,.85),radius-.004],[...to,radius-.005],[...mix3(from,to,.96),radius-.014]],
    {rings:12,sides:44,mat:cloth,dress:f=>{ const rib=[1,0,-1,0][Math.round(f.a/TAU*44)%4]; return [.0014*rib,scale3(wool,(f.t>.93?.5:1)*(.9+.22*rib))]; }});
}
