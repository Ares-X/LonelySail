import {poly,stroke,rect,seed,ramp} from './paint.js';

// A single cut of oilskin, fitted around the outside of the bend. Fold coordinates
// stay attached to the cloth through turns, including when the wrist rises over the elbow.
export function bentSleeve(p,shoulder,elbow,wrist,width,light) {
  const rand=seed(673), range=(a,b)=>a+(b-a)*rand();
  const vector=(a,b)=>[b[0]-a[0],b[1]-a[1]];
  const shift=([x,y],[u,v],n)=>[x+u*n,y+v*n];
  const mix=(a,b,t)=>shift(a,vector(a,b),t);
  const a=vector(shoulder,elbow), b=vector(elbow,wrist);
  const top=Math.atan2(a[1],a[0]), base=Math.atan2(b[1],b[0]);
  const sweep=Math.atan2(Math.sin(base-top),Math.cos(base-top));
  const tangent=q=>[Math.cos(q),Math.sin(q)], cross=q=>[Math.sin(q),-Math.cos(q)];
  const span=Math.hypot(...b), end=shift(wrist,tangent(base),-Math.min(11,span*.52));
  const hot=light?1:-1;
  const curve=(a,b,c,t)=>mix(mix(a,b,t),mix(b,c,t),t);
  const start=shift(shoulder,tangent(top),-width*.23);
  const A=mix(start,elbow,.57), B=mix(elbow,end,.44);
  // Leave the front of the bent arm intact. Its back edge gathers into a deep tucked fold.
  function sample(t,u) {
    const q=Math.min(1,Math.max(0,(t-.27)/.47));
    const angle=top+sweep*q;
    const w=width*(1-.278*t-.092*t*t+.028*Math.sin(26*t+u)+.034*Math.sin(43*t-u*2));
    const point=t<.27?mix(start,A,t/.27):t>.74?mix(B,end,(t-.74)/.26):curve(A,elbow,B,q);
    const outer=Math.max(0,u*Math.sin(sweep*.5));
    const offset=(.18+width*.19)*outer*Math.sin(Math.PI*q);
    return shift(point,cross(angle),w*u+offset*u);
  }
  // Trace the unbroken silhouette. The upper cap disappears beneath the shoulder cape.
  const left=[],right=[];
  for(let i=0;i<=45;i++) {
    const t=i/45;
    left.push(sample(t,-1+range(-.036,.032)));
    right.push(sample(t,1+range(-.037,.038)));
  }
  const cap=[];
  for(let i=0;i<=18;i++) {
    const k=Math.PI*i/18;
    cap.push(shift(shift(start,cross(top),width*Math.cos(k)),tangent(top),-width*.61*Math.sin(k)));
  }
  const cuff=[];
  for(let i=1;i<13;i++) {
    const u=i/6-1;
    cuff.push(shift(sample(1,u),tangent(base),-5*(1-u*u)));
  }
  const outline=[...left,...cuff,...right.slice().reverse(),...cap];
  const gold=light?'#df8938':'#b88048', glint=light?'#ffba61':'#b38b62';
  const shadow='#100f19', deep='#21161a';
  p.save(); p.lineJoin='round'; p.lineCap='round';
  const lo=sample(.38,-hot), hi=sample(.38,hot);
  // In a foreshortened pose the inner edge can turn back across itself. The
  // shadowed underside of the upper sleeve remains behind that tucked fabric.
  const compression=Math.max(0,Math.min(1,(Math.abs(sweep)-.74)/1.17));
  if(compression>0) {
    const under=ramp(p,...lo,...hi,['#171522','#231a20','#40261b','#624327']);
    stroke(p,[start,A,elbow],under,width*1.58*compression);
    stroke(p,[A,elbow,mix(elbow,end,.74)],under,width*1.23*compression);
  }
  poly(p,outline,ramp(p,...lo,...hi,['#17151f','#291a1c','#473022','#60391f','#37241e']));
  p.clip();
  p.globalAlpha=.71;
  function patch(coords,color) {
    poly(p,coords.map(([t,u])=>sample(t,u*hot)),color);
  }
  patch([[.06,-1],[.34,-.55],[.39,-.07],[.45,-.56],[.76,-.36],[.9,-.97],[.6,-1.15]],'#0c0d19a3');
  patch([[.04,.41],[.19,.87],[.39,.91],[.54,.78],[.33,.62],[.37,.23],[.28,.42]],'#9e622dc2');
  patch([[.01,-.24],[.17,-.4],[.32,-.19],[.21,-.21],[.07,.25]],'#171522a6');
  patch([[.08,-.89],[.22,-.59],[.39,-.73],[.33,-.42],[.26,-.28],[.1,-.66]],'#130e19a8');

  // Oblique tension ridges. Matt undersides, thin occlusion slits, and broken crests.
  function fold(t,from,to,bow,slant,depth,tint) {
    const ridge=[], underside=[], wash=[];
    const loc=(x,v)=>{
      const bend=4*x*(1-x);
      const u=from+(to-from)*x+.028*Math.sin(11*x+t);
      const z=t+bow*bend+slant*x+.009*Math.sin(x*12.4+t*21)+v*depth*bend;
      return sample(z,u*hot);
    };
    for(let i=0;i<=21;i++) {
      const x=i/21;
      ridge.push(loc(x,range(-.052,.043)));
      underside.push(loc(x,.77+.18*Math.cos(x*9)));
      wash.push(loc(x,-.83+.46*Math.sin(x*8)));
    }
    poly(p,[...ridge,...underside.reverse()],'#130f19d4');
    poly(p,[...ridge,...wash.reverse()],tint);
    stroke(p,ridge.slice(1,18),'#120f19bc',1.5);
    for(let i=0;i<19;i++) {
      const at=range(.03,.92);
      const lightLine=at<.33?glint:gold;
      const v=range(-.5,-.09);
      stroke(p,[loc(at,v),loc(at+.056,v)],lightLine+(i%3?'6b':'a6'),range(.66,2.2));
      const center=loc(at,v);
      for(let j=0;j<5;j++) rect(p,Math.round(center[0]+range(-5,4)),Math.round(center[1]+range(-3,3)),
        range(.8,3),range(.8,2.5),j%3?lightLine+'62':'#16101bae');
    }
  }
  fold(.288,1.07,-.66,-.036,-.13,.118,'#91542f80');
  fold(.413,.94,-.98,-.048,.033,.126,'#b66a2c6d');
  fold(.438,-.91,.48,.052,.083,.104,'#68432d86');
  fold(.61,1.21,-.92,-.078,.016,.149,'#a761279c');
  fold(.766,.98,-1.13,-.07,-.033,.125,'#925024bb');
  fold(.866,.81,-.6,-.042,-.043,.073,'#a96532a6');
  fold(.982,1.22,-1.13,-.052,-.017,.078,'#7c4824bd');

  // Small clusters of scuffed wax, never a uniform field of glitter.
  for(let i=0;i<135;i++) {
    const t=range(.04,.99),u=range(-.96,1)*hot;
    const [x,y]=sample(t,u), color=i%3===0?shadow+'72':u*hot>.27?gold+'50':'#9876693e';
    for(let j=0;j<5;j++) rect(p,Math.round(x+range(-3,3)),Math.round(y+range(-4,4)),
      range(.65,2.5),range(.65,3.5),color);
  }
  const rim=hot>0?right:left;
  stroke(p,outline,deep,3.2);
  for(let i=1;i<rim.length-1;i++) {
    if(i%7!==0) stroke(p,rim.slice(i-1,i+1),glint+(i%3?'b3':'6e'),range(.8,2.4));
    if(i%4===0) stroke(p,[sample(i/45,.87*hot),sample((i+.7)/45,.87*hot)],'#cf945970',1.3);
  }
  stroke(p,cuff,'#170e16',3.2);
  p.restore();
}
