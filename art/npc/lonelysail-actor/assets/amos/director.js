import {express} from './film/expression.js';
import {sample} from './film/score.js';
import {ease} from './film/timeline.js';
import marks from './hut/marks.json';
const mix=(a,b,t)=>a+t*(b-a);
// The same cubic timing as the RML source. Invert X before evaluating Y.
export function track(rows,f){
  for(let i=1;i<rows.length;i++){
    const [a,x,y]=rows[i-1],[b,u,v]=rows[i];
    if(f<=a)return [x,y];
    if(f>=b)continue;
    const target=(f-a)/(b-a);
    let lo=0,hi=1;
    for(let j=0;j<20;j++){
      const t=(lo+hi)*.5;
      if(t*(1.26+t*(-.78+.52*t))<target)lo=t;else hi=t;
    }
    const d=ease((lo+hi)/2,0,1);
    return [mix(x,u,d),mix(y,v,d)];
  }
  return rows.at(-1).slice(1);
}
// Bend the forearm beneath the wrist, in the same plane as the Rive study.
export function solve([x,y],[u,v],a,b){
  const dx=u-x,dy=v-y,r=Math.hypot(dx,dy);
  const along=(r*r+a*a-b*b)/(2*r),h=Math.sqrt(Math.max(0,a*a-along*along));
  return [x+(along*dx+h*dy)/r,y+(along*dy-h*dx)/r];
}
export function direct(t){
  const f=t*24,read=name=>track(marks[name],f);
  const [lampX,lampY]=read('Lamp'),[focus,alert]=read('Eyes');
  const [snap,press]=read('Face'),[blink,lower]=read('Lids'),[zoom]=read('Camera');
  const [,weight]=read('Release');
  const s=sample('amos_fire',0,0);
  const still=t>=4&&t<=6;
  const breath=(1-snap)*Math.sin((t-4)*2.3)*(1-weight);
  const shoulder=[515,192],hinge=solve(shoulder,[lampX,lampY],104,101);
  const turn=ease(t,7.965,8.995),look=ease(t,7.68,8.73);
  const curl=ease(t,8.745,9.025),free=ease(t,190/24,8.185);
  const fingers=free*(1-curl);
  const draw=ease(t,9.015,9.205),push=ease(t,9.2,9.59),settle=ease(t,9.6,10);
  const dip=8*draw+9*push-6*settle;
  const lean=ease(t,8.34,9.02);
  s.lift={shoulder,hinge,weight,contact:curl,fingers};
  s.swing=still?0:.053*Math.sin((t-.68)*5.25)*ease(t,.68,1.54)*(1-ease(t,1.52,3.78))
    -.046*Math.sin((t-6)*6)*ease(t,6,6.51)*(1-ease(t,7.25,7.9));
  s.lampX=lampX;s.lampY=lampY;
  s.hx=lampX;s.hy=lampY;
  s.stick=[736,255];
  s.headX=604-8*snap;
  s.y=133-9*snap+breath;
  s.tilt=-.026+.279*snap+.008*breath;
  if(t>7.56) {
    // Eyes find the hearth first. The spine inclines over the right hip.
    s.lookRight=look;
    s.facing=1-.765*turn;
    s.back=s.facing<.5;s.turn=Math.sin((1-s.facing)*Math.PI);
    s.headTurn=1-.63*look;
    const base=614-98*turn;
    const drift=13*lean+9*push-5*settle;
    s.x=base+drift;
    s.y+=11*lean+dip*.44+6*s.turn;
    s.headX=s.x-10+32*look+26*lean+4*push;
    s.neck=look*9+lean*2-4*push;
    s.tilt+=.141*look+.187*lean+.042*push-.035*settle;
    s.stick=[736-200*turn,255-23*s.turn+10*lean];
    s.stickTip=724-192*ease(t,8.22,8.82);
    // Park the poker on its fork. Keep grip and tip on a single rigid rod.
    const angle=.307-.115*draw+.071*push+.055*settle;
    const gx=684-10*draw+31*push-16*settle;
    const gy=242+6*draw+7*push-7*settle;
    s.iron={x:gx,y:gy,angle};
    s.tx=gx+110*Math.cos(angle);s.ty=gy+110*Math.sin(angle);
    const reach=ease(t,190/24,8.96);
    s.hx=mix(lampX,gx,reach);
    s.hy=mix(lampY,gy,reach)+35*Math.sin(Math.PI*reach)-6*Math.sin(free*Math.PI);
    const tuck=ease(t,7.925,8.435);
    const extend=ease(t,8.25,8.98);
    shoulder[0]=515-17*tuck+69*extend+drift*.66;
    shoulder[1]=192+14*turn+dip*.38;
    // A bent elbow sweeps past the viewer. Project the two segments
    // separately while their depth order changes at the side silhouette.
    const end=solve([gx,gy],shoulder,101,104);
    // The elbow catches up below the hand as the forearm comes out of depth.
    const follow=ease(t,8.20,8.955);
    hinge[0]=mix(mix(hinge[0],448,tuck),end[0],follow);
    hinge[1]=mix(mix(hinge[1],271,tuck),end[1],follow);
  }
  // The small yaw towards the visitor begins after the eyes have moved.
  s.yaw=-.23+.23*(ease(t,2.735,3.91)-ease(t,6.23,7.31))+1.23*(s.lookRight||0);
  s.snap=snap;s.hold=still;
  s.face={focus,alert,press,lower,swallow:0,avoid:0};
  s.blink=Math.max(blink,ease(t,7.49,7.59)*(1-ease(t,7.59,7.735))*.82);
  s.gaze=mix(-.39-1.19*focus,2.98,ease(t,7.56,7.83));
  s.gazeY=mix(1.8-1.51*focus,1.82,look);
  s.bowlX=538;s.bowlY=371;
  s.open=0;s.fire=true;
  s.zoom=zoom;
  s.phase=t<2.5?'raise':t<4?'recognise':still?'hold':f<190?'lower':'return';
  // Cut on the eye movement. Return to the wide shot as the gaze breaks.
  s.close=f>=60&&f<151;
  if(s.close)s.zoom=zoom*1.56;
  // His glance escapes before he turns his head. After reaching the fire,
  // the eyelids settle and the tension in the lower face releases.
  const dodge=ease(t,6.05,6.32)*(1-ease(t,6.46,7.05));
  const weary=ease(t,9.19,9.91);
  const calm=1-ease(t,1.5,2.35);
  if(dodge)return express(s,'avert',dodge);
  if(weary)return express(s,'tired',weary*.73);
  if(calm)return express(s,'calm',calm*.55);
  return s;
}
