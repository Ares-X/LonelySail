import {path,oval,rect,seed,halo,stroke} from './paint.js';

// Slow draughts modulate a quicker flutter. Use a common flame position
// for the wick, cast shadows, metal glints, reflected light and facial fill.
export function lightAt(t) {
  const gust=Math.sin(t*1.93)+.61*Math.cos(t*3.51+.1);
  const flutter=Math.sin(t*8.4+gust)+.47*Math.sin(17.6*t)+.19*Math.cos(25*t);
  const lean=gust*3.5+flutter*1.8;
  const power=.67+.16*flutter+.1*Math.sin(t*3.32)-.06*Math.abs(gust);
  return {lean,power,tip:316-31*power-2*flutter};
}

export function firelight(p,s,t,light) {
  const {lean,power}=light;
  p.save();p.globalCompositeOperation='screen';
  p.globalAlpha=.49+.18*Math.sin(t*6.6)+.15*Math.sin(t*11.5);
  halo(p,774,258,183,'#ff62093f');
  if(s.headTurn>0){
    p.globalAlpha=power*s.headTurn;
    halo(p,s.headX+36,s.y+8,68,'#ff96302b');
    halo(p,s.x+102,s.y+72,105,'#ff87152b');
    stroke(p,[[s.headX+32,s.y-17],[s.headX+31+lean*.2,s.y-9],[s.headX+29,s.y+1]],'#ffbb814a',1);
  }
  p.restore();
}

export function lamp(p,{lean,power,tip},raised=false) {
  p.save();
  const r=seed(9034);
  p.globalAlpha=.58-power*.28;
  if(!raised)oval(p,699+lean*1.9,407-lean*.52,76,7,'#0c090f',-.13);
  p.globalAlpha=power;
  p.globalCompositeOperation='screen';
  halo(p,864+lean,316,168,'#ff7e184c');
  halo(p,864+lean*.5,312,56,'#ffb128a8');
  if(!raised){
  halo(p,840+lean,404,73,'#ff7c1947');
  for(let i=0;i<79;i++) {
    const v=r()*34,x=860+(r()-.5)*(49+v)+lean*v*.06;
    rect(p,x,393+v,2+r()*9,1+r(),i%4?'#ffb45474':'#ffe294bd');
  }
  stroke(p,[[786,356],[785,370],[784,390]],'#ffc375bf',2);
  stroke(p,[[816,325],[820,342],[830,352]],'#ffce6dbe',1.7);
  }
  p.globalCompositeOperation='source-over';
  p.globalAlpha=1;
  path(p,`M860 329Q852 320 861 304Q${864+lean} 299 ${864+lean} ${tip}C${865+lean} 307 880 320 868 329Z`,'#ffb53c');
  path(p,`M860 329Q855 321 864 ${tip+7}Q876 322 867 329Z`,'#fff7b9');
  oval(p,864,324,3.6,6,'#fffeda');
  path(p,'M861 329Q864 321 867 329Z','#e88345');
  stroke(p,[[850,314],[868,319],[879,325]],'#532c1bbb',1.5);
  p.restore();
}
