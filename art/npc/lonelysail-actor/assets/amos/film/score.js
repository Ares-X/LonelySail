import {ease,channel,reaction} from './timeline.js';
// Seconds in the authored passage. Change the marks, not the drawing code.
export const score={
  amos_idle:{reset:true,length:3.2,walk:{from:383,to:629,steps:5,duration:2.95},beats:[],camera:[[0,1],[3.2,1.025]]},
  amos_broth:{reset:true,carry:[1.84,2.78],grip:[1.61,1.89],park:[1.59,1.81],travel:71,length:4.9,beats:[[.65,'brothPour'],[3.32,'bowlSet']],
    lift:[.04,.65], pour:[.68,1.62], turn:[1.78,2.84],lead:.16, set:[2.7,3.35], push:[3.53,4.58],
    camera:[[0,1.025],[1.75,1.12],[2.6,1],[4.8,1.04]]},
  amos_nudge:{nudge:19,length:1.05,beats:[],push:[.15,.8],camera:[[0,1.04],[1.05,1.05]]},
  amos_look:{length:3.65,beats:[],eyes:[.04,.25],rise:[.21,.72],hold:2,intensity:1,
    camera:[[0,1.04],[.72,1.245],[2.84,1.245],[3.65,1.085]]},
  amos_ledger:{length:6.8,beats:[[.12,'ledgerOpen'],[2.08,'penScratch']],
    page:[.1,.98],dipPen:[1,2.06],write:[2.08,3.88],hover:[3.88,4.34],
    camera:[[0,1],[3.9,1.065],[6.8,1.09]]},
  amos_fire:{length:3.6,beats:[[1.34,'stirFire']],turn:[.27,1.36],lead:.19,stir:[1.39,2.86],
    camera:[[0,1.085],[1.12,1.025],[2.86,1.055],[3.6,1]]}
};

export function sample(action,t,clock,extra=0,script=score) {
  const q=script[action],idle=!!q.walk,serve=!!q.pour;
  const fire=!!q.stir,look=!!q.rise;
  const at=times=>ease(t,...times);
  if(q.page)return {action,t,phase:'ledger',page:at(q.page),dipPen:at(q.dipPen),
    write:Math.min(1,Math.max(0,(t-q.write[0])/(q.write[1]-q.write[0]))),hover:at(q.hover),zoom:channel(t,q.camera)};
  const turn=q.turn?at(q.turn):0;
  const pivot=Math.sin(turn*Math.PI);
  const facing=fire?1-turn:serve?turn:idle?0:1;
  const back=facing<.5;
  const headProgress=q.turn?ease(t+q.lead,...q.turn):0;
  const headTurn=fire?1-headProgress:serve?headProgress:facing;
  const face=reaction(q,t,clock);
  const profile=headTurn>.18&&headTurn<.82;
  const hold=look&&t>=q.rise[1]&&t<q.rise[1]+q.hold;
  const snap=look?at(q.rise)-ease(t,q.rise[1]+q.hold,q.length):0;
  const release=look?ease(t,q.rise[1]+q.hold,q.length):fire?1:0;
  const breath=hold?0:Math.sin(clock*2.1)*(1-snap);
  const recoil=fire?Math.sin(2*Math.PI*at(q.stir)*1.5)*Math.sin(Math.PI*at(q.stir)):0;
  const dip=serve?at(q.lift)-at(q.pour):0;
  const rest=serve?at(q.set):1;
  const slide=serve?at(q.push):idle?0:1;
  const offset=q.nudge?q.nudge*at(q.push):extra;
  const x=546+77*facing-15*pivot-9*slide+7*recoil,y=130+3*facing+breath-9*snap+5*pivot;
  const tableX=520-(q.travel??script.amos_broth.travel)*slide-offset;
  const carried=serve?at(q.carry):1;
  const bowlX=idle?727:serve?727-(727-tableX)*carried:tableX;
  const bowlY=idle?239:serve?239+59*carried+65*rest-18*pivot:363;
  // Keep the same grip around the rim when the shoulder crosses the camera axis.
  const pickup=serve&&t>=q.grip[1];
  const contact=serve?at(q.grip):fire?1-ease(t,.11,1.18):idle?0:1;
  const reachX=bowlX+64-4*pivot+23*release;
  const reachY=bowlY-35-17*release-13*pivot;
  const stoveX=681-10*dip+15*recoil-39*pivot;
  const stoveY=209-52*dip-20*recoil+16*pivot;
  const hx=stoveX+(reachX-stoveX)*contact;
  const open=serve?ease(t,q.grip[0],q.grip[1]):fire?1-ease(t,.86,1.16):idle?0:1;
  const hy=stoveY+(reachY-stoveY)*contact-12*Math.sin(Math.PI*contact);
  const glance=serve?ease(t,q.turn[0]-.24,q.turn[1]):fire?1-ease(t,.02,.72):facing;
  // In the pouring beat, the painted pool rises only while the stream runs.
  const bowlFill=serve?Math.min(1,Math.max(0,(t-q.pour[0])/(q.pour[1]-q.pour[0]))):undefined;
  const headX=x+30-40*headTurn+10*pivot-8*snap;
  const yaw=(1-headTurn)*.995-.16*headTurn*(1-snap);
  return {yaw,profile,headTurn,snap,park:q.park,pour:serve,face,open,contact,release,walk:q.walk&&t<q.length?q.walk:null,t,facing,filled:!idle&&(!serve||t>=q.pour[0]),action,pickup,fire,back,turn:pivot,x,y,headX,hx,hy,
    tilt:.105-.196*headTurn+.345*snap+.08*recoil+.012*breath-.066*pivot,
    gaze:2.3*(1-glance)-.25-1.84*face.focus+2.9*release+.55*face.swallow,
    gazeY:1.45-.87*face.focus+.37*face.lower+.25*face.swallow-.8*release,
    blink:face.blink,bend:recoil*14-12*slide,
    tx:fire?790+recoil*34:793-64*dip,ty:fire?274+recoil*5:196-29*dip,
    bowlX,bowlY,...(serve?{bowlFill}:{}),stream:serve&&t>=q.pour[0]&&t<q.pour[1],bowl:true,
    hold,zoom:channel(t,q.camera),phase:q.walk&&t<q.length?'walk':hold?'hold':back?(fire?'stir':'pour'):look?'look':'serve'};
}
